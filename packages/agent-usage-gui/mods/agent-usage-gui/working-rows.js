// Working-agent rows adapted from the custom Herdr sidebar.
// Keep the row dimensions, context dials, worktree discovery and local diff calculation.
// This view does not change sidebar ordering, watch repositories or fetch remotes.
import { div, svg, image, PathBuilder } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, terminals, focused, spaces, panes, exec, hc, appHome, home, readTextFile, checking, run, closeOverlay } from "herdr";

const FS = 1.08;

// ---- Agents (adapted from Herdr's agents mod) ----

// Drops a status glyph or spinner an agent puts before its title.
const clean = (s) => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]\uFE0F?(?=\s)|(?!(?:\p{Emoji}\uFE0F|[#*]\u20E3))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();
const AG_RANK = { blocked: 4, done: 3, working: 2, idle: 1 };
// A sub-agent without a pane isn't in agents(): its raw word, error counting as blocked, never done.
const kidStatus = (k, listed) => {
  if (listed.has(k.address)) return listed.get(k.address);
  const st = k.status;
  return st === "error" ? "blocked" : st === "done" ? "idle" : st;
};
function duration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}
// ---- Context size (Claude Code, Codex, OpenCode, Antigravity) ----
// Arguments are "<kind>:<pid>" (Codex also includes thread ID and cwd). Prints "<pid> <json>", the json being the last
// line in that agent's transcript that says how big its context was.
// claude: its session (~/.claude/sessions/<pid>.json), that session's transcript,
//   the last main-thread "usage" line. The first sessionId is the live one
//   (formerNames lists earlier ones after it).
// agy: the conversation folder it holds open (~/.gemini/antigravity-cli/brain/<id>),
//   the last PLANNER_RESPONSE in its transcript.
// printf, not echo: sh's echo would expand the \\n escapes inside the JSON.
const CTX_SCRIPT = `for arg in "$@"; do
  kind=\${arg%%:*}; pid=\${arg#*:}; u=
  if [ "$kind" = codex ]; then
    sid=\${pid#*:}; pid=\${pid%%:*}; cwd=\${sid#*:}; sid=\${sid%%:*}
    t=$(lsof -nP -p "$pid" -Fn 2>/dev/null | sed -n '/^n.*\\/rollout-[^/]*[.]jsonl$/s/^n//p' | sort -u)
    case "$t" in *'
'*) t=;; esac
    if [ -z "$t" ]; then
      if [ -z "$scanned" ]; then
        scanned=1
        open=$(lsof -nP -c codex -Fn 2>/dev/null | sed -n '/rollout-.*[.]jsonl$/s/^n//p' | sort -u)
        codex_dirs=$(lsof -nP -a -c codex -d cwd -Fpn 2>/dev/null)
      fi
      if [ -n "$sid" ]; then
        t=$(printf '%s\\n' "$open" | grep -F -- "-$sid.jsonl" | head -1)
      elif [ -n "$cwd" ]; then
        peers=$(printf '%s\\n' "$codex_dirs" | awk -v pid="$pid" '
          /^p/ { own = ($0 == "p" pid) }
          own && /^n/ { cwd = $0 }
          /^n/ { count[$0]++ }
          END { print count[cwd] + 0 }')
        if [ "$peers" = 1 ]; then
          t=$(printf '%s\\n' "$open" | while IFS= read -r file; do
            [ -n "$file" ] || continue
            meta=$(head -n 1 "$file" 2>/dev/null)
            printf '%s\\n' "$meta" | grep -Fq '"originator":"codex-tui"' || continue
            printf '%s\\n' "$meta" | grep -Fq -e "$cwd," -e "$cwd}" || continue
            # Codex's own helper threads (approval reviewer, side chats) share the cwd.
            case "$meta" in
              (*'"thread_source":"user"'*) ;;
              (*'"thread_source":'*|*'"source":{"subagent"'*) continue ;;
            esac
            printf '%s\\n' "$file"
          done)
          # One TUI here, so after /new the thread written last is the live one.
          [ -n "$t" ] && t=$(printf '%s\\n' "$t" | tr '\\n' '\\0' | xargs -0 ls -t | head -n 1)
        fi
      fi
    fi
    helper="$0"
    if [ "$0" != sh ] && [ -n "$t" ] && [ -f "$helper" ]; then
      python3 -I "$helper" "$pid" "$t" 2>/dev/null
    fi
    [ -n "$t" ] && u=$(tail -c 4000000 "$t" 2>/dev/null | grep '"type":"token_count"' | grep '"last_token_usage":{' | tail -1)
  elif [ "$kind" = opencode ]; then
    match=\${pid#*:}; pid=\${pid%%:*}
    db="\${XDG_DATA_HOME:-$HOME/.local/share}/opencode/opencode.db"
    # Session totals accumulate across calls. Only the latest assistant usage measures context.
    u=$(sqlite3 -readonly "$db" "
      SELECT json_object('opencode', json_extract(data,'$.tokens'))
      FROM session_message
      WHERE session_id = (SELECT min(id) FROM session_v2
        WHERE parent_id IS NULL AND time_archived IS NULL AND $match HAVING count(*) = 1)
        AND type = 'assistant' AND json_extract(data,'$.tokens.input') IS NOT NULL
      ORDER BY seq DESC LIMIT 1" 2>/dev/null)
  elif [ "$kind" = agy ]; then
    d=$(lsof -p "$pid" -Fn 2>/dev/null | sed -n 's#^n\\(.*/brain/[0-9a-f-]\\{36\\}\\)$#\\1#p' | head -1)
    [ -n "$d" ] && u=$(tail -c 4000000 "$d/.system_generated/logs/transcript.jsonl" 2>/dev/null | grep '"PLANNER_RESPONSE"' | tail -1)
  else
    sid=$(grep -o '"sessionId":"[^"]*"' "$HOME/.claude/sessions/$pid.json" 2>/dev/null | head -1 | cut -d'"' -f4)
    t=; [ -n "$sid" ] && t=$(ls "$HOME"/.claude/projects/*/"$sid".jsonl 2>/dev/null | head -1)
    [ -n "$t" ] && u=$(tail -c 4000000 "$t" | grep -e '"type":"assistant"' -e '"subtype":"compact_boundary"' | grep -e '"usage"' -e '"subtype":"compact_boundary"' | grep -v '"isSidechain":true' | grep -v '"isApiErrorMessage":true' | grep -v '"model":"<synthetic>"' | tail -1)
  fi
  printf '%s %s\\n' "$pid" "$u"
done`;
// Identify the transcript format from Herdr’s agent or program metadata.
function ctxKind(a) {
  const name = `${a.app ?? a.report?.app ?? ""} ${a.program?.key ?? ""} ${a.program?.name ?? ""}`;
  if (/opencode/i.test(name) || a.program?.icon?.endsWith("/opencode.svg")) return "opencode";
  if (/codex/i.test(name)) return "codex";
  if (/claude/i.test(name)) return "claude";
  if (/antigravity|\bagy\b/i.test(name)) return "agy";
  return null;
}
// The one number shown for every provider: all input of the last main-thread model
// call (system prompt, tools, history, cached or not) plus its output (with
// thinking). Null when that isn't recorded, e.g. Claude right after a compaction
// (its postTokens leaves out the system prompt and tools, so it isn't comparable).
function contextTokens(line) {
  try {
    const o = JSON.parse(line);
    if (o.opencode) {
      const { input, output, reasoning, cache } = o.opencode;
      const n = input + (output ?? 0) + (reasoning ?? 0) + (cache?.read ?? 0) + (cache?.write ?? 0);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    if (o.type === "event_msg" && o.payload?.type === "token_count") {
      const info = o.payload.info;
      const tokens = info?.last_token_usage?.total_tokens;
      return Number.isFinite(tokens) && tokens > 0 ? tokens : null;
    }
    if (o.type === "PLANNER_RESPONSE") {
      const n = (o.input_tokens ?? 0) + (o.cache_read_tokens ?? 0) + (o.output_tokens ?? 0) + (o.thinking_tokens ?? 0);
      return n || null;
    }
    const u = o.message?.usage;
    if (!u) return null;
    const n = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.output_tokens ?? 0);
    return n || null;
  } catch { return null; }
}
const kTokens = (n) => (n == null || Math.round(n / 1000) === 0 ? "" : `${Math.round(n / 1000)}k`);
// Looked at again this often while an agent works, and once when its status changes.
const CTX_EVERY = 8000;
// Every dial has the same scale and colors, by tokens, whatever the model's window:
// full at 200k, green, yellow from 150k, red from 180k, dim when unknown.
const ctxColor = (t, n) => (n == null ? t.dim : n >= 180000 ? t.ansi1 : n >= 150000 ? t.ansi3 : t.ansi2);
const ctxShare = (n) => (n == null ? 0 : Math.min(1, n / 200000));
// An agent row's icon, beside its title and branch lines, and the context dial's scale.
const AGENT_ICON = 27.5;
const AGENT_ICON_SM = 17;
const DIAL = 1.25;
const SUB_DIAL = 1;

function agentIcon(agent, size, color) {
  const kind = ctxKind(agent);
  if (kind === "claude" || kind === "agy") {
    const side = Math.min(size, kind === "claude" ? 24 : 22);
    return image(`mods/agent-usage-gui/${kind}.svg`).w(side).h(side).flex_none();
  }
  if (kind === "codex") return svg("mods/agent-usage-gui/codex.svg").size(Math.min(size, 22)).flex_none().text_color("#ffffff").opacity(0.8);
  const p = agent.program;
  if (!p?.icon) return null;
  if (p.icon.endsWith("/opencode.svg")) {
    return svg(p.icon).size(size * 0.8).flex_none().text_color(color).opacity(0.8);
  }
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}
function agentStatus(t, st) {
  if (st === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).mx(1).flex_none().text_color(t.working).spin(900);
  if (st === "blocked") return div().flex_none().px(6).h(18).rounded(5).bg(t.blocked + "26").text_size(10.5 * FS).font_semibold().text_color(t.blocked).flex().items_center().child("Needs you");
  if (st === "idle") return div().size(7).mx(3).flex_none().rounded(4).border(1.5).border_color(t.idle ?? t.dim);
  return div().size(7).mx(3).flex_none().rounded(4).bg(st === "done" ? (t.done ?? t.dim) : t.dim + "00");
}
// Keep raw thread IDs for session lookup, never as the provisional label.
// This only filters native titles. Explicit tab and pane names still win.
function codexPlaceholder(title) {
  return /^[^\p{L}\p{N}]*(?:codex\s*(?:[|:·–—-]\s*)?)?[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}(?:\s*\|.*)?$/iu.test(title);
}

// What an agent row says: a named tab or pane, else the agent's own title, else its program.
function agentLabel(a, tab, many) {
  if (a.pane_name) return a.pane_name;
  const prog = a.program?.name;
  const live = clean(a.title);
  const path = /^[~/]|^[A-Za-z]:\\/.test((a.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== a.address && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== a.program?.key;
  if (tab?.named && !many && tab.name !== prog) return tab.name;
  if (ctxKind(a) === "codex" && codexPlaceholder(live)) return "Codex";
  if (telling) return live;
  return prog || a.title || a.address;
}

export default class WorkingRows {
  constructor(overlay, cx) {
    this.overlay = overlay;
    this.ctx = {};
    this.ctxSeen = {};
    this.codexTrees = {};
    this.cwdOverride = {};
    this.cwdDir = `${home()}/.local/state/herdr-agent-cwd`;
    this.dials = new Map();
    this.agFolded = new Set();
    this.git = {};
    this.checked = {};
    this.pending = new Set();
    this.hovered = new Set();
    if (!checking()) cx.timer.every(10000, cx => {
      if (this.hovered.size) this.refresh(cx);
    });
  }

  hover(part, over, cx) {
    if (!over) return this.hovered.delete(part);
    this.hovered.add(part);
    if (!checking() && (!this.lastRefresh || Date.now() - this.lastRefresh > 9000)) this.refresh(cx);
  }

  refresh(cx) {
    this.lastRefresh = Date.now();
    this.refreshContext(cx);
    this.loadOverrides(cx);
    this.checkNew(cx);
  }

  gitKeys() {
    const folders = new Map(panes().map(p => [p.terminal, p.cwd]));
    const machines = new Map(spaces().map(s => [s.id, s.machine]));
    const result = new Map();
    for (const a of agents()) {
      if (a.status !== "working") continue;
      const cwd = this.agentTreePath(a) || folders.get(a.address);
      if (cwd) result.set(a.address, JSON.stringify([machines.get(a.space) ?? null, cwd]));
    }
    return result;
  }

  checkNew(cx) {
    const keys = [...this.gitKeys().values()].filter(key => Date.now() - (this.checked[key] ?? 0) > 9000);
    if (keys.length) this.refreshGit(keys, cx);
  }

  jump(row) {
    if (this.overlay) closeOverlay(this.overlay);
    run(row.command, { terminal: row.address });
  }

  render(rows, t) {
    this.focusNow = focused();
    this.shownAgent = this.focusNow?.agent;
    this.listed = new Map(rows.map(a => [a.address, a.status]));
    const keys = this.gitKeys();
    const workspaces = spaces();
    const tabs = new Map(workspaces.flatMap(s => s.tabs ?? []).map(tab => [tab.id, tab]));
    const ps = panes();
    const headings = new Map(workspaces.map(s => {
      const ids = new Set((s.tabs ?? []).map(tab => tab.id));
      const cwd = ps.find(p => ids.has(p.tab) && p.cwd)?.cwd || s.folder;
      const dir = this.git[JSON.stringify([s.machine ?? null, cwd])]?.top || cwd;
      return [s.id, dir ? "/" + dir.split("/").filter(Boolean).pop() : s.name];
    }));
    const groups = new Map();
    let group, folded;
    for (const [i, row] of rows.entries()) {
      if (!row.lines.length) {
        const id = row.space || row.parent || "background";
        const title = headings.get(id) || row.space_name || (row.parent ? "Under " + row.context : "Background");
        if (!groups.has(id)) groups.set(id, { title, items: [] });
        group = groups.get(id);
        folded = this.agFolded.has(row.address);
        const subs = [];
        for (let j = i + 1; j < rows.length && rows[j].lines.length; j++) subs.push({ t: rows[j] });
        const label = row.parent ? row.name : agentLabel(row, tabs.get(row.tab), false) || row.name;
        group.items.push(this.agentRow({ ag: { ...row, label, gitKey: keys.get(row.address) }, subs }, t));
      } else if (!folded) {
        const lines = row.lines.map((last, j) => j === row.lines.length - 1 ? (last ? "└" : "├") : last ? "" : "│");
        group.items.push(this.subRow({ sub: { t: row, lines } }, t));
      }
    }
    return [...groups.values()].flatMap(({ title, items }) => [
      h_flex().h(30).px(8).flex_none().items_center().text_size(15).font_medium()
        .child(div().truncate().child(title)), ...items,
    ]);
  }

  refreshContext(cx) {
    if (this.ctxBusy) return;
    const now = Date.now();
    const agList = agents();
    const listed = new Map(agList.map((a) => [a.address, a.status]));
    const machineOf = new Map(spaces().map((s) => [s.id, s.machine ?? null]));
    const seenAddr = new Set();
    const list = [];
    for (const a of agList) {
      if (a.status !== "working") continue;
      const kind = ctxKind(a);
      if (!kind) continue;
      seenAddr.add(a.address);
      list.push({ address: a.address, kind, status: a.status, on: machineOf.get(a.space) ?? null });
    }
    for (const k of terminals()) {
      if (k.state !== "live" || kidStatus(k, listed) !== "working" || !k.parent || seenAddr.has(k.address)) continue;
      const kind = ctxKind(k);
      if (!kind) continue;
      seenAddr.add(k.address);
      const on = k.address.includes("/") ? k.address.split("/")[0] : null;
      list.push({ address: k.address, kind, status: kidStatus(k, listed), on });
    }
    const live = new Set(list.map((a) => a.address));
    for (const k of Object.keys(this.ctx)) if (!live.has(k)) delete this.ctx[k];
    for (const k of Object.keys(this.ctxSeen)) if (!live.has(k)) delete this.ctxSeen[k];
    const codex = new Set(list.filter(a => a.kind === "codex").map(a => a.address));
    for (const key of Object.keys(this.codexTrees)) if (!codex.has(key)) delete this.codexTrees[key];
    const due = list.filter((a) => {
      const seen = this.ctxSeen[a.address];
      if (!seen || seen.kind !== a.kind || seen.status !== a.status) return true;
      if (a.status === "working" || a.kind === "opencode") return now - seen.at > CTX_EVERY;
      return a.kind === "codex" && !a.on && now - seen.at > 30000;
    });
    if (!due.length) return;
    for (const a of due) this.ctxSeen[a.address] = { kind: a.kind, status: a.status, at: now };
    this.ctxBusy = true;
    cx.spawn(async (cx) => {
      try {
        const byMachine = new Map();
        await Promise.all(due.map(async (a) => {
          try {
            const r = await hc(["get", a.address, "--json"]);
            const info = r.code === 0 ? JSON.parse(r.stdout) : null;
            const pid = info?.foreground?.pid ?? info?.pid ?? null;
            if (!pid) return;
            if (!byMachine.has(a.on)) byMachine.set(a.on, []);
            byMachine.get(a.on).push({ a, pid: String(pid), title: clean(info.title), cwd: info.foreground?.cwd });
          } catch {}
        }));
        let changed = false;
        await Promise.all([...byMachine].map(async ([on, items]) => {
          try {
            // Shared Codex daemons own the rollouts. Prefer a thread ID or
            // unique thread name, then look for an unambiguous cwd match.
            const names = new Map();
            if (items.some(i => i.a.kind === "codex")) {
              const index = await exec("sh", ["-c", 'tail -n 1000 "${CODEX_HOME:-$HOME/.codex}/session_index.jsonl"'], { on });
              for (const line of index.stdout.split("\n")) {
                try {
                  const { id, thread_name } = JSON.parse(line);
                  if (/^[a-f0-9-]{36}$/.test(id) && thread_name) names.set(id, thread_name);
                } catch {}
              }
            }
            const args = items.map(({ a, pid, title, cwd }) => {
              if (a.kind === "opencode") {
                const quote = (s) => "'" + s.replace(/'/g, "''") + "'";
                const name = title.replace(/^OC \| /, "");
                return "opencode:" + pid + ":directory=" + quote(cwd ?? "") + " AND title=" + quote(name);
              }
              if (a.kind !== "codex") return a.kind + ":" + pid;
              const parts = title.split(" | ");
              const matches = [...names].filter(([, name]) => parts.includes(name));
              const id = parts.find(part => /^[a-f0-9-]{36}$/.test(part));
              const sid = id ?? (matches.length === 1 ? matches[0][0] : "");
              return "codex:" + pid + ":" + sid + ":" + (cwd ? '"cwd":' + JSON.stringify(cwd) : "");
            });
            const r = await exec("sh", ["-c", CTX_SCRIPT, on ? "sh" : `${appHome()}/mods/agent-usage-gui/codex-worktree.py`, ...args], { on });
            const trees = new Map();
            for (const line of r.stdout.split("\n")) {
              if (!line.startsWith("wt-")) continue;
              const sp = line.indexOf(" ");
              try { trees.set(line.slice(3, sp), JSON.parse(line.slice(sp + 1))); } catch {}
            }
            const byPid = new Map(r.stdout.split("\n").filter(Boolean).map((l) => {
              const sp = l.indexOf(" ");
              return sp < 0 ? [l, null] : [l.slice(0, sp), contextTokens(l.slice(sp + 1))];
            }));
            for (const { a, pid } of items) {
              if (!on && a.kind === "codex") {
                const tree = trees.get(pid) || null;
                if ((this.codexTrees[a.address] || null) !== tree) {
                  this.codexTrees[a.address] = tree;
                  changed = true;
                }
              }
              const n = byPid.get(pid) ?? null;
              if (n == null) {
                if (this.ctx[a.address] != null) {
                  delete this.ctx[a.address];
                  changed = true;
                }
                continue;
              }
              if (this.ctx[a.address] !== n) { this.ctx[a.address] = n; changed = true; }
            }
          } catch {}
        }));
        if (changed) { this.checkNew(cx); cx.notify(); }
      } finally {
        this.ctxBusy = false;
      }
    });
  }

  // Reads ~/.local/state/herdr-agent-cwd/<terminal> for every live local terminal.
  loadOverrides(cx) {
    if (checking()) return;
    const addrs = agents().filter(a => a.status === "working" && ctxKind(a) === "agy" && !a.address.includes("/")).map(a => a.address);

    cx.spawn(async (cx) => {
      let changed = false;
      const live = new Set(addrs);
      for (const a of Object.keys(this.cwdOverride)) {
        if (!live.has(a)) { delete this.cwdOverride[a]; changed = true; }
      }
      await Promise.all(addrs.map(async (a) => {
        const safe = a.replace(/[^a-zA-Z0-9._-]/g, "_");
        const raw = await readTextFile(`${this.cwdDir}/${safe}`).catch(() => null);
        const val = raw?.trim() || null;
        if (val && this.cwdOverride[a] !== val) { this.cwdOverride[a] = val; changed = true; }
        else if (!val && a in this.cwdOverride) { delete this.cwdOverride[a]; changed = true; }
      }));
      if (changed) {
        this.checkNew(cx);
        cx.notify();
      }
    });
  }
  refreshGit(keys, cx) {
    for (const k of keys) this.pending.add(k);
    if (this.refreshing) return;
    this.refreshing = true;
    cx.spawn(async (cx) => {
      while (this.pending.size) {
        const keys = [...this.pending];
        this.pending.clear();
        let next = 0;
        await Promise.all(Array.from({ length: Math.min(3, keys.length) }, async () => {
          while (next < keys.length) await this.check(keys[next++], cx);
        }));
      }
      this.refreshing = false;
      cx.notify();
    });
  }

  async check(key) {
    const [on, cwd] = JSON.parse(key);
    this.checked[key] = Date.now();
    try {
      const branch = await exec("git", ["rev-parse", "--show-toplevel", "--abbrev-ref", "HEAD"], { cwd, on });
      if (branch.code !== 0) return;
      const [top, name] = branch.stdout.trim().split("\n");
      this.git[key] = { top, branch: name === "HEAD" ? "(detached)" : name, ...await this.vsMain(cwd, on) };
    } catch { /* Keep the prior result while a machine is offline. */ }
  }

  async vsMain(cwd, on) {
    const git = (args) => exec("git", ["--no-optional-locks", ...args], { cwd, on });
    // origin/HEAD names the default branch; without it, main then master.
    const names = [];
    const head = await git(["symbolic-ref", "-q", "refs/remotes/origin/HEAD"]);
    if (head.code === 0 && head.stdout.trim()) names.push(head.stdout.trim().replace(/^refs\/remotes\/origin\//, ""));
    names.push("main", "master");
    let base = null;
    for (const b of names) {
      if ((await git(["rev-parse", "--verify", "-q", `refs/heads/${b}`])).code === 0) { base = b; break; }
    }
    if (!base) return {};
    const mb = await git(["merge-base", `refs/heads/${base}`, "HEAD"]);
    const out = { drift: null };
    if (mb.code !== 0 || !mb.stdout.trim()) return out;
    // From where this checkout left local main to the files on disk, so a branch's
    // commits and its uncommitted edits both count, and main's own later commits don't.
    const d = await git(["diff", "--no-ext-diff", "--shortstat", mb.stdout.trim()]);
    if (d.code !== 0) return out;
    // Lines in new files git doesn't track yet (git diff can't see them), as a commit
    // would count them. Ignored files and binary ones (grep -I) are left out.
    const fresh = await exec("sh", ["-c", "git --no-optional-locks ls-files --others --exclude-standard -z | xargs -0 grep -I -H -c '' --"], { cwd, on });
    const newLines = fresh.stdout.split("\n").reduce((sum, l) => sum + (Number(l.slice(l.lastIndexOf(":") + 1)) || 0), 0);
    out.drift = {
      added: Number(/(\d+) insertion/.exec(d.stdout)?.[1] ?? 0) + newLines,
      removed: Number(/(\d+) deletion/.exec(d.stdout)?.[1] ?? 0),
    };
    return out;
  }
  agentTreePath(a) {
    const kind = ctxKind(a);
    if (kind === "codex") return this.codexTrees[a.address];
    if (kind === "agy") return this.cwdOverride[a.address];
    return null;
  }

  agentRow({ ag: a, w, tree, subs }, t) {
    const g = a.gitKey ? this.git[a.gitKey] : null;
    const iconSize = g ? AGENT_ICON : AGENT_ICON_SM;
    const pic = agentIcon(a, iconSize, t.foreground) ?? div().size(iconSize).flex_none();
    const n = this.ctx[a.address];
    const idle = a.status === "idle" && !a.focused;
    const open = !this.agFolded.has(a.address);
    const toggle = (_e, cx) => {
      cx.stop_propagation();
      open ? this.agFolded.add(a.address) : this.agFolded.delete(a.address);
      cx.notify();
    };
    // Folded: the chevron says how many helpers, colored by the most urgent.
    const top = subs.map((s) => kidStatus(s.t, this.listed)).reduce((m, st) => ((AG_RANK[st] ?? 0) > (AG_RANK[m] ?? 0) ? st : m), null);
    const machine = a.address.includes("/") ? a.address.split("/")[0] : null;
    const line = h_flex()
      .h(24)
      .flex_none()
      .items_center()
      .gap(8)
      .child(this.ctxBadge(a.address, n, t))
      .child(div().flex_1().min_w(0).truncate().text_color(idle ? t.muted : t.foreground).child(a.label))
      .when(Boolean(machine), (el) => el.child(div().flex_none().text_size(10 * FS).text_color(t.dim).child(machine)))
      .when(subs.length > 0, (el) => el.child(div().id(`ag-fold-${a.address}`).h(18).px(3).gap(3).flex().flex_none().items_center().rounded(4)
        .text_size(11 * FS).text_color(open ? t.dim : (t[top] ?? t.dim)).hover((s) => s.bg(t.hover).text_color(t.foreground))
        // Keep the press from starting a drag.
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_mouse_up("left", (_e, cx) => cx.stop_propagation())
        .on_click(toggle)
        .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(11).flex_none())
        .when(!open, (el) => el.child(String(subs.length)))))
      .when(Boolean(a.since), (el) => el.child(div().flex_none().text_size(11 * FS).text_color(t.dim).child(duration(Date.now() - a.since))))
      .child(agentStatus(t, a.status));
    // The one selected row: the focused pane (falling back to agent/tab if no pane is focused).
    const f = this.focusNow;
    const sel = Boolean(f) && (f.pane ? f.pane === a.pane : f.agent ? f.agent === a.address : f.tab === a.tab);
    return v_flex().id(`ag-${a.address}`)
      .pl(tree ? 38 : 20)
      .pr(8)
      .h(g ? 42 : 26)
      .py(g ? 2 : 1)
      .flex_none()
      .rounded(8)
      .text_size(12.5 * FS)
      .cursor_pointer()
      .when(sel, (s) => s.bg(t.selected))
      .when(!sel, (s) => s.hover((x) => x.bg(t.hover)))
      .on_click(() => this.jump(a))
      // The icon sits in a fixed-width slot so context gauges and titles line up
      // across rows with and without branch info.
      .child(h_flex().h_full().gap(10).items_center()
        .child(h_flex().w(AGENT_ICON).flex_none().items_center().justify_center().child(pic))
        .child(v_flex().flex_1().min_w(0).justify_center()
          .child(line)
          .when(Boolean(g), (el) => el.child(this.gitLine(a.address, g, 0, t)))));
  }

  // Context gauge: a needle over a half circle for how full its context is, then
  // the tokens, both colored by ctxColor.
  ctxBadge(address, n, t, scale = DIAL) {
    const share = ctxShare(n);
    const c = ctxColor(t, n);
    const d = this.dial(share, scale);
    const label = kTokens(n);
    const paint = (path, color) => globalThis.window.paint_path(path, color).absolute().top(0).left(0).size_full();
    return h_flex()
      .id(`ag-ctx-${address}`)
      .flex_none()
      .items_center()
      .gap(scale < DIAL ? 3 : 4)
      .tooltip(n == null ? "Context size not known yet" : `${n.toLocaleString()} tokens in context`)
      .child(div().relative().flex_none().w(d.w).h(d.h).mb(2 * scale)
        .child(paint(d.track, t.dim + "40"))
        .child(paint(d.needle, c))
        .child(div().absolute().left(d.cx - 1.5 * scale).top(d.cy - 1.5 * scale).size(3 * scale).rounded_full().bg(c)))
      .when(Boolean(label), (el) => el.child(div().font_family("Menlo").text_size(9 * FS * scale).text_color(c).child(label)));
  }

  // The dial's paths for a needle position, one of 41 per scale, made once each:
  // making paths on every draw fills the memory all mods share.
  dial(share, scale = DIAL) {
    const q = Math.round(share * 40);
    const key = `${scale}:${q}`;
    if (this.dials.has(key)) return this.dials.get(key);
    const R = 7 * scale, sw = 1.5 * scale, cx = R + sw / 2, cy = cx;
    const a = Math.PI - (q / 40) * Math.PI, r = R - 2.5 * scale;
    const d = {
      w: 2 * cx, h: cy + sw / 2, cx, cy,
      track: PathBuilder.stroke(sw).move_to(cx - R, cy).arc_to(R, R, 0, false, true, cx + R, cy).build(),
      needle: PathBuilder.stroke(1.5 * scale).move_to(cx, cy).line_to(cx + r * Math.cos(a), cy - r * Math.sin(a)).build(),
    };
    this.dials.set(key, d);
    return d;
  }
  gitLine(id, g, indent, t) {
    const d = g.drift;
    const hasDrift = Boolean(d && (d.added > 0 || d.removed > 0));
    return h_flex()
      .id(`ag-git-${id}`)
      .pl(indent)
      .mt(-4)
      .pb(2)
      .gap(5)
      .items_center()
      .text_size(11 * FS)
      .text_color(t.dim)
      .child(svg("mods/workspace-chrome/branch.svg").size(11).flex_none().text_color(t.accent))
      .child(div().min_w(0).flex_initial().truncate().text_size(11.5 * FS).font_medium().text_color(t.accent).child(g.branch ?? "detached"))
      .when(hasDrift, (el) => el.child(h_flex().flex_none().gap(4)
        .child(div().child("\u00b7"))
        .when(d.added > 0, (row) => row.child(div().text_color(t.ansi2).child(`+${d.added}`)))
        .when(d.removed > 0, (row) => row.child(div().text_color(t.ansi1).child(`\u2212${d.removed}`)))));
  }

  subRow({ sub: s, tree }, t) {
    const k = s.t;
    const st = kidStatus(k, this.listed);
    const pic = agentIcon(k, 13, t.foreground);
    const on = k.address === this.shownAgent;
    const n = this.ctx[k.address];
    return h_flex()
      .id(`ag-sub-${k.address}`)
      .pl(tree ? 58 : 40)
      .pr(8)
      .h(24)
      .flex_none()
      .rounded(8)
      .items_center()
      .text_size(12 * FS)
      .cursor_pointer()
      .hover((x) => x.bg(t.hover))
      .on_click(() => this.jump(k))
      .children(s.lines.map((l) => div().self_start().mt(-4).w(9).h(16).mr(4).flex_none()
        .when(Boolean(l), (el) => el.border_l(1.5).border_color(t.input))
        .when(l === "└" || l === "├", (el) => el.border_b(1.5).rounded_bl(6))))
      .when(Boolean(pic), (el) => el.child(div().mr(7).child(pic)))
      .child(div().flex_1().min_w(0).truncate().text_color(on ? t.foreground : t.muted).child(k.name || k.template || k.program?.name || k.address))
      .when(n != null, (el) => el.child(div().ml(6).mr(6).flex_none().child(this.ctxBadge(k.address, n, t, SUB_DIAL))))
      .child(agentStatus(t, st));
  }
}
