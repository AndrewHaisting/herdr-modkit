// Daily Driver sidebar: spaces (from spaces-worktrees) with each space's agents, and
// their sub-agents, listed right under it.
//
// Workspace spaces: stable colored avatars, worktrees under their checkout,
// and under each space, the git worktrees its terminals are in right now (so
// worktrees an agent made and moved into show up without a space of their own).
// grouped by machine when more than one is known. After a space's name, only
// "main is N behind origin" when local main lags origin's (fetched every 5 minutes);
// under each agent, its branch and drift from local main. Agent state lives in the agents list, not here. Click to
// fold or open it, right-click for its menu, drag to reorder.

import { View, div, svg, image, PathBuilder } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { home, checking, readTextFile, spaces, machines, panes, agents, terminals, focused, setAgentOrder, run, openOverlay, exec, hc, theme, shared, setShared, watchFolder, window, layout } from "herdr";

// + buttons: this computer asks for the space's folder (mods/daily-driver-new-space); other machines as before.
const newSpace = (m) => m ? run("space.new", { machine: m }) : openOverlay({ mod: "daily-driver-new-space", kind: "dialog", width: 260, height: 56, props: { local: true } });

// Text scale for the whole sidebar: bump this to make everything bigger or smaller.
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
    # A local TUI can hold both its conversation and an approval review.
    # Forks share titles and folders, so resolve the process-owned logs first.
    case "$t" in *'
'*)
      if [ "$0" = local-sidebar ]; then
        t=$(printf '%s\\n' "$t" | python3 -I -c '
import json, sys
chats = []
for line in sys.stdin:
    path = line.rstrip("\\n")
    try:
        with open(path, "rb") as stream:
            header = json.loads(stream.readline())
    except (OSError, ValueError):
        continue
    meta = header.get("payload") or {}
    if (header.get("type") == "session_meta" and meta.get("source") == "cli"
            and meta.get("thread_source", "user") == "user"):
        chats.append(path)
if len(chats) == 1:
    print(chats[0])
')
      else
        t=
      fi ;;
    esac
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
    helper="\${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods/daily-driver-sidebar/codex-worktree.py"
    if [ "$0" = local-sidebar ] && [ -n "$t" ] && [ -f "$helper" ]; then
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
    return image(`mods/daily-driver-sidebar/${kind}.svg`).w(side).h(side).flex_none();
  }
  if (kind === "codex") return svg("mods/daily-driver-sidebar/codex.svg").size(Math.min(size, 22)).flex_none().text_color("#ffffff").opacity(0.8);
  const p = agent.program;
  if (!p?.icon) return null;
  if (p.icon.endsWith("/opencode.svg")) {
    return svg(p.icon).size(size * 0.8).flex_none().text_color(color).opacity(0.8);
  }
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}
// A shared Codex daemon can leave helpers pointing at an exited terminal.
// Recover only unambiguous local matches, without changing core ownership.
function recoverHelpers(all, list, ps, trees) {
  const live = new Set(all.filter(k => k.state === "live").map(k => k.address));
  const visible = new Set(ps.map(p => p.terminal));
  const owners = new Map();
  for (const a of list) {
    if (a.address.includes("/") || ctxKind(a) !== "codex") continue;
    const cwd = ps.find(p => p.terminal === a.address)?.cwd;
    for (const path of new Set([cwd, trees[a.address]?.root])) {
      if (path) owners.set(path, owners.has(path) ? null : a.address);
    }
  }
  return all.map(k => {
    if (k.state !== "live" || !k.parent || live.has(k.parent) || visible.has(k.address)
        || k.address.includes("/") || k.parent.includes("/")) return k;
    const parent = owners.get(k.cwd);
    return parent ? { ...k, parent } : k;
  });
}

// Live sub-agents of `addr`, depth first, each with the tree lines in front of it.
function agentTree(all, addr, lead = []) {
  const kids = all.filter((k) => k.parent === addr && k.state === "live");
  return kids.flatMap((k, i) => {
    const last = i === kids.length - 1;
    return [{ t: k, lines: [...lead, last ? "└" : "├"] }, ...agentTree(all, k.address, [...lead, last ? "" : "│"])];
  });
}
function agentStatus(t, st) {
  if (st === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).mx(1).flex_none().text_color(t.working).spin(900);
  if (st === "blocked") return div().flex_none().px(6).h(18).rounded(5).bg(t.blocked + "26").text_size(10.5 * FS).font_semibold().text_color(t.blocked).flex().items_center().child("Needs you");
  if (st === "idle") return div().size(7).mx(3).flex_none().rounded(4).border(1.5).border_color(t.idle ?? t.dim);
  return div().size(7).mx(3).flex_none().rounded(4).bg(st === "done" ? (t.done ?? t.dim) : t.dim + "00");
}
function worktreeTip(git, cwd, evidence, useOverride, kind) {
  const root = git?.top ?? (git === undefined ? "Checking…" : "Unknown");
  const lines = [`Worktree: ${root}`];
  if (!useOverride && cwd) lines.push("Source: Terminal working directory");
  if (evidence) {
    const provider = kind === "codex" ? "Codex session" : "Antigravity hook";
    lines.push(useOverride ? `Source: ${provider}` : `${provider} candidate could not be verified: ${evidence.root}`);
    if (evidence.path) lines.push(`${evidence.source}: ${evidence.path}`);
  }
  lines.push(`Terminal cwd: ${cwd || "Unavailable"}`);
  return lines.join("\n");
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

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// Where a space is now: its first terminal's live folder, else where it was made.
// `ps`: panes(), read once by the caller (each read copies every pane).
function place(s, ps) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  return ps.find((p) => tabs.has(p.tab) && p.cwd)?.cwd || s.folder;
}
const rowHeight = ({ tree }) => (tree ? 28 : 30);
const RAIL_CELL = 32;
// A space's name and its git tail never shrink below this, so a short one ("api")
// stays readable instead of turning into an ellipsis next to a long branch.
const SIDE_MIN = 48;
const railCell = (el) => h_flex().flex_none().justify_center().child(el);
const where = (s, ps) => JSON.stringify([s.machine ?? null, place(s, ps)]);
// Every place a space's terminals are in now, keyed like where().
function paneWheres(s, ps, overrides) {
  const tabs = new Set((s.tabs ?? []).map((c) => c.id));
  const out = [];
  for (const p of ps) {
    if (!tabs.has(p.tab) || !p.terminal) continue;
    if (p.cwd) out.push({ p, key: JSON.stringify([s.machine ?? null, p.cwd]) });
    const ov = !s.machine ? overrides?.[p.terminal] : null;
    if (ov && ov !== p.cwd) out.push({ p, key: JSON.stringify([null, ov]) });
  }
  return out;
}
// Most urgent first, as SpaceInfo.status ranks them.
const URGENCY = ["blocked", "done", "working", "idle"];
const urgent = (a, b) => (!a ? b : !b ? a : URGENCY.indexOf(a) <= URGENCY.indexOf(b) ? a : b);
const base = (path) => path.replace(/\/+$/, "").split("/").pop();
// A repo's name from its git folder: the folder holding .git, a bare repo's own
// name, or the folder holding a hidden bare repo (<project>/.bare).
const repoName = (common) => {
  if (common.endsWith("/.git")) return base(common.slice(0, -5));
  const own = base(common);
  return own === ".bare" ? base(common.slice(0, -own.length - 1)) : own.replace(/\.git$/, "");
};
// Changes made outside Herdr (an editor's save, a commit in another app): looked
// for this often, in repos the list shows, while the window is in front.
const FALLBACK = 60000;
// Places looked at together (two git runs each). All at once, a few hundred spaces
// run out of the app's open files (256 when started from the Dock on macOS) or
// past a machine core's 16 running execs, and those spaces wait for FALLBACK.
const AT_ONCE = 6;
// How often each repo's origin is fetched in the background, so "main is N behind
// origin" counts what origin has now, not what it had at the last manual fetch.
const FETCH_EVERY = 5 * 60000;

// Both runs, finished: a place isn't done while one of its runs still holds a slot.
async function both(a, b) {
  const done = await Promise.allSettled([a, b]);
  const failed = done.find((d) => d.status === "rejected");
  if (failed) throw failed.reason;
  return done.map((d) => d.value);
}

// A space speaks up only when something in it needs you.
export function glyph(status) {
  return status === "blocked" || status === "done" ? "●" : "·";
}

export function tone(t, status) {
  return t[status] ?? t.unknown;
}

export default class Spaces extends View {
  init(_props, cx) {
    this.git = {}; // where() -> { name, branch, repo, linked, top, base, mainBehind, drift }, null: not a repo
    this.checked = {}; // where() -> when it was last looked at
    this.unsure = new Set(); // where()s git couldn't answer for (a machine away)
    this.pending = new Set(); // where()s to look at next
    this.busy = {}; // pane -> an agent working or a program in front of its shell
    this.ready = {}; // machine -> its layout was readable at the last look
    this.at = {}; // space -> its where() at the last look
    this.watching = new Map(); // local repos' pending folder watches
    this.fetched = {}; // repo -> when its background fetch last started
    this.cwdOverride = {}; // local terminal address -> worktree evidence (from agy hook)
    this.codexTrees = {};
    this.cwdSeen = new Set(); // terminal addresses checked for an override file
    this.cwdDir = `${home()}/.local/state/herdr-agent-cwd`;
    // Spaces made while this runs wait (at most a moment) for their git, so a
    // worktree appears under its repo instead of jumping there.
    this.shown = new Set(spaces().map((s) => s.id));
    this.born = {};
    this.pressed = null;
    this.over = null;
    this.agFolded = new Set(); // agents whose sub-agents are folded away
    try { this.spFolded = new Set(JSON.parse(localStorage.getItem("spaces.folded") ?? "[]")); } catch { this.spFolded = new Set(); }
    // Agent/terminal order within each space, set by dragging: space id -> [address, ...].
    try {
      this.agOrder = JSON.parse(localStorage.getItem("agents.order") ?? "{}");
      if (!this.agOrder || typeof this.agOrder !== "object" || Array.isArray(this.agOrder)) this.agOrder = {};
    } catch { this.agOrder = {}; }
    this.agShown = new Map(); // space id -> its top-level agent/terminal addresses, as drawn
    this.agPressed = null; // { space, address } of the agent row being dragged
    this.agOver = null; // address of the agent row it would land on
    if (!checking()) cx.timer.every(30000, (cx) => cx.notify()); // keeps the "5m" ages fresh
    this.ctx = {}; // agent address -> tokens in its context window
    this.ctxSeen = {}; // agent address -> { status, at } at the last look
    this.dials = new Map(); // needle step -> the context dial's paths
    if (!checking()) {
      this.refreshContext(cx);
      cx.timer.every(2000, (cx) => this.refreshContext(cx));
    }
    this.scroll = ScrollHandle.new(); // the list's position: the active space is brought into view through it
    this.activeAt = -1; // the active space's place among the list's children (headers and rows), -1 when not drawn
    this.machines = [];
    try {
      this.reconnecting = JSON.parse(localStorage.getItem("machines.reconnecting") ?? "{}");
      if (!this.reconnecting || typeof this.reconnecting !== "object" || Array.isArray(this.reconnecting)) this.reconnecting = {};
      for (const state of Object.values(this.reconnecting)) state.busy = false;
    } catch { this.reconnecting = {}; }
    try { this.folded = new Set(JSON.parse(localStorage.getItem("machines.folded") ?? "[]")); } catch { this.folded = new Set(); }
    if (checking()) return;
    this.refreshMachines(cx);
    cx.timer.every(15000, cx => this.refreshMachines(cx));
    // Refresh only when the refs could have changed (see `due`).
    cx.timer.every(250, (cx) => this.checkNew(cx));
    this.loadOverrides(cx);
    this.watchOverrides(cx);
  }

  // Claude Code, Codex, OpenCode and Antigravity agents (and their live sub-agents) whose context
  // may have grown: new ones, ones whose status changed, and working ones every
  // CTX_EVERY. One exec per machine.
  refreshContext(cx) {
    if (this.ctxBusy) return;
    const now = Date.now();
    const agList = agents();
    const listed = new Map(agList.map((a) => [a.address, a.status]));
    const machineOf = new Map(spaces().map((s) => [s.id, s.machine ?? null]));
    const seenAddr = new Set();
    const list = [];
    for (const a of agList) {
      const kind = ctxKind(a);
      if (!kind) continue;
      seenAddr.add(a.address);
      list.push({ address: a.address, kind, status: a.status, on: machineOf.get(a.space) ?? null });
    }
    for (const k of terminals()) {
      if (k.state !== "live" || !k.parent || seenAddr.has(k.address)) continue;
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
            const r = await exec("sh", ["-c", CTX_SCRIPT, on ? "sh" : "local-sidebar", ...args], { on });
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
                if (JSON.stringify(this.codexTrees[a.address] ?? null) !== JSON.stringify(tree)) {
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
    const addrs = [...new Set(panes().map((p) => p.terminal).filter((a) => a && !a.includes("/")))];
    for (const a of addrs) this.cwdSeen.add(a);
    cx.spawn(async (cx) => {
      let changed = false;
      const live = new Set(addrs);
      for (const a of Object.keys(this.cwdOverride)) {
        if (!live.has(a)) { delete this.cwdOverride[a]; changed = true; }
      }
      await Promise.all(addrs.map(async (a) => {
        const safe = a.replace(/[^a-zA-Z0-9._-]/g, "_");
        const raw = await readTextFile(`${this.cwdDir}/${safe}`).catch(() => null);
        const root = raw?.trim();
        let val = root ? { root } : null;
        if (root) {
          try {
            const detail = JSON.parse(await readTextFile(`${this.cwdDir}-evidence/${safe}`));
            if (detail.root === root) val = detail;
          } catch {} // Older hooks only recorded the root.
        }
        if (val && JSON.stringify(this.cwdOverride[a]) !== JSON.stringify(val)) { this.cwdOverride[a] = val; changed = true; }
        else if (!val && a in this.cwdOverride) { delete this.cwdOverride[a]; changed = true; }
      }));
      if (changed) {
        this.checkNew(cx);
        cx.notify();
      }
    });
  }

  watchOverrides(cx) {
    if (this.watchingOverrides) return;
    this.watchingOverrides = true;
    cx.spawn(async (cx) => {
      try {
        for (;;) {
          await watchFolder(this.cwdDir);
          this.loadOverrides(cx);
        }
      } catch {}
      this.watchingOverrides = false;
    });
  }

  checkNew(cx) {
    const now = Date.now();
    const sp = spaces();
    const ps = panes();
    if (!checking() && ps.some((p) => p.terminal && !p.terminal.includes("/") && !this.cwdSeen.has(p.terminal))) {
      this.loadOverrides(cx);
    }
    for (const s of sp) if (!this.shown.has(s.id)) this.born[s.id] ??= now;
    const due = this.due(now, sp, ps);
    if (due.size) this.refreshGit(due, cx);
    if (sp.some((s) => !this.shown.has(s.id)) || this.orderingDue(now)) cx.notify();
  }

  // Places whose git could have changed: new ones (a new space, a cd), where a
  // command or an agent's turn just ended (a checkout, a commit, edits), those on
  // a machine that is back, and repos in view whose fallback is due.
  due(now, sp, ps) {
    // Moved there: what it knew of that place may be old.
    const at = {};
    for (const s of sp) at[s.id] = where(s, ps);
    const keys = new Set(Object.values(at).filter((k) => JSON.parse(k)[1]));
    const overrides = {};
    for (const a of agents()) overrides[a.address] = this.agentTreeEvidence(a)?.root;
    for (const s of sp) for (const { key } of paneWheres(s, ps, overrides)) keys.add(key);
    for (const k of Object.keys(this.git)) if (!keys.has(k)) {
      delete this.git[k];
      delete this.checked[k];
      this.unsure.delete(k);
    }
    const repos = new Set(Object.values(this.git).filter(Boolean).map((g) => g.repo));
    for (const [repo, pending] of this.watching) if (!repos.has(JSON.stringify([null, repo]))) {
      this.watching.delete(repo);
      pending.cancel();
    }
    const due = new Set([...keys].filter((k) => !(k in this.git)));
    for (const [id, k] of Object.entries(at)) if (this.at[id] && this.at[id] !== k && keys.has(k)) due.add(k);
    this.at = at;
    const spaceOf = {};
    for (const s of sp) for (const t of s.tabs ?? []) spaceOf[t.id] = s;
    const busy = {};
    for (const p of ps) {
      if (!p.terminal || !spaceOf[p.tab]) continue;
      busy[p.pane] = p.status === "working" || !(p.program?.shell || p.program?.agent);
      if (this.busy[p.pane] && !busy[p.pane]) this.sameRepo(at[spaceOf[p.tab].id], keys).forEach((k) => due.add(k));
    }
    this.busy = busy;
    for (const m of machines()) {
      const ready = m.layout === "ready";
      if (ready && this.ready[m.name] === false) for (const k of keys) if (JSON.parse(k)[0] === m.name) due.add(k);
      this.ready[m.name] = ready;
    }
    if (window().active) {
      for (const k of keys) {
        const asks = this.git[k] || this.unsure.has(k);
        if (asks && !this.folded.has(JSON.parse(k)[0]) && now - (this.checked[k] ?? 0) > FALLBACK) due.add(k);
      }
    }
    return due;
  }

  // `key` and the other places in its repo (a commit there moves their ahead/behind).
  sameRepo(key, keys) {
    const repo = this.git[key]?.repo;
    return [key, ...(repo ? [...keys].filter((k) => this.git[k]?.repo === repo) : [])];
  }

  refreshMachines(cx) {
    cx.spawn(async cx => {
      try { const r = await hc(["machine", "ls", "--json"]); if (r.code === 0) this.machines = (JSON.parse(r.stdout).machines ?? []).filter((m) => !m.temporary); } catch {}
      cx.notify();
    });
  }

  rebuilt(machine) {
    return machine?.state === "unreachable" && /^a different core answers there \("[^"]+"\)$/.test(machine.why ?? "");
  }

  reconnect(machine, cx) {
    const name = machine.name;
    if (this.reconnecting[name]?.busy) return;
    const state = this.reconnecting[name] ??= { machine, removed: false };
    state.busy = true;
    state.error = null;
    localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
    cx.notify();
    cx.spawn(async cx => {
      try {
        const ask = async args => {
          const r = await hc([...args, "--json"]);
          if (r.code !== 0) {
            let error;
            try { error = JSON.parse(r.stdout || r.stderr).error?.message; } catch {}
            throw new Error(error || r.stderr || r.stdout || "Couldn't connect.");
          }
        };
        if (!state.removed) {
          await ask(["machine", "rm", name]);
          state.removed = true;
          localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
        }
        const args = ["machine", "add"];
        if (machine.via) args.push("--via", machine.target);
        else args.push(machine.target);
        args.push("--name", name);
        if (machine.session) args.push("--session", machine.session);
        if (machine.temporary) args.push("--temp");
        await ask(args);
        this.folded.delete(name);
        localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
        delete this.reconnecting[name];
      } catch (e) {
        state.error = String(e.message ?? e);
        state.busy = false;
      }
      localStorage.setItem("machines.reconnecting", JSON.stringify(this.reconnecting));
      this.refreshMachines(cx);
      cx.notify();
    });
  }

  // One look at a time, each place once however often it was asked for meanwhile.
  refreshGit(keys, cx) {
    for (const k of keys) this.pending.add(k);
    if (this.refreshing) return;
    this.refreshing = true;
    cx.spawn(async (cx) => {
      while (this.pending.size) {
        const keys = [...this.pending];
        this.pending.clear();
        let next = 0;
        await Promise.all(Array.from({ length: Math.min(AT_ONCE, keys.length) }, async () => {
          while (next < keys.length) await this.check(keys[next++], cx);
        }));
      }
      this.refreshing = false;
      cx.notify();
    });
  }

  // One place's git: branch, its repo, and how it stands against local main.
  async check(key, cx) {
    const [on, cwd] = JSON.parse(key);
    this.checked[key] = Date.now();
    this.unsure.delete(key);
    try {
      // Ref-only reads avoid scanning the worktree or waking its index watch.
      // Two reads: a folder name may itself contain a newline.
      const [r, common] = await both(
        exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel"], { cwd, on }),
        exec("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], { cwd, on }),
      );
      if (r.code !== 0 || common.code !== 0) {
        // Only git's own "no" is remembered as no repo; anything else is asked again.
        if (!/not a git repository/i.test(r.code !== 0 ? r.stderr : common.stderr)) {
          this.unsure.add(key);
          this.git[key] ??= null;
        } else this.git[key] = null;
        return;
      }
      // The repo's own .git folder names it; a worktree's top differs from it.
      const top = r.stdout.replace(/\n$/, ""), repo = common.stdout.replace(/\n$/, "");
      const branch = await exec("git", ["symbolic-ref", "-q", "HEAD"], { cwd, on });
      const name = repoName(repo);
      const info = { name, branch: branch.code === 0 ? branch.stdout.trim().replace(/^refs\/heads\//, "") : "(detached)", repo: JSON.stringify([on, repo]), linked: repo !== `${top}/.git`, top };
      Object.assign(info, await this.vsMain(cwd, on));
      this.git[key] = info;
      if (!on) this.watch(repo, cx);
      if (info.base) this.fetchOrigin(info.repo, info.base, cwd, on, cx);
    } catch {
      // Couldn't ask (the machine is away): keep what it showed, look again later.
      this.git[key] ??= null;
      this.unsure.add(key);
    }
  }

  // How this checkout compares to the local default branch (main, or master):
  // lines added and removed since it left local main, committed, uncommitted and
  // untracked; and how many commits origin's copy has that local main doesn't.
  // {} when there's no local main.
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
    const local = `refs/heads/${base}`, remote = `refs/remotes/origin/${base}`;
    const [behind, mb] = await both(
      git(["rev-list", "--count", `${local}..${remote}`]),
      git(["merge-base", local, "HEAD"]),
    );
    // No origin/<base> (no remote, or never fetched): nothing to say about it.
    const out = { base, mainBehind: behind.code === 0 ? Number(behind.stdout.trim()) || 0 : 0, drift: null };
    if (mb.code !== 0 || !mb.stdout.trim()) return out;
    // From where this checkout left local main to the files on disk, so a branch's
    // commits and its uncommitted edits both count, and main's own later commits don't.
    const d = await git(["diff", "--shortstat", mb.stdout.trim()]);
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

  // Fetches origin's default branch now and then, then looks at the repo's places again.
  fetchOrigin(repo, base, cwd, on, cx) {
    if (Date.now() - (this.fetched[repo] ?? 0) < FETCH_EVERY) return;
    this.fetched[repo] = Date.now();
    cx.spawn(async (cx) => {
      try {
        // No prompts: a remote that wants a password is skipped, not waited on.
        const r = await exec("env", ["GIT_TERMINAL_PROMPT=0", "git", "fetch", "--quiet", "--no-tags", "origin", base], { cwd, on, timeout: 60000 });
        if (r.code === 0) this.refreshGit(Object.keys(this.git).filter((k) => this.git[k]?.repo === repo), cx);
      } catch {}
    });
  }

  watch(repo, cx) {
    if (this.watching.has(repo)) return;
    const pending = watchFolder(repo);
    this.watching.set(repo, pending);
    cx.spawn(async (cx) => {
      let current = pending;
      try {
        for (;;) {
          await current;
          if (this.watching.get(repo) !== current) return;
          const mine = JSON.stringify([null, repo]);
          const keys = Object.keys(this.git).filter((k) => this.git[k]?.repo === mine);
          if (!keys.length) break;
          this.refreshGit(keys, cx);
          current = watchFolder(repo);
          this.watching.set(repo, current);
        }
      } catch {}
      if (this.watching.get(repo) === current) this.watching.delete(repo);
    });
  }

  menu(w) {
    // A popup is as tall as its items; height is only the most.
    openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: w.id } } });
  }

  orderingDue(now) {
    return this.ordering && now - this.ordering.at >= 1000
      && this.ordering.machines.every(name => machines().some(m => m.name === name && m.layout === "ready"));
  }

  // Spaces in order, each worktree space moved under its main checkout's.
  ordered() {
    const sp = spaces(), ps = panes();
    const ready = (w) => this.shown.has(w.id) || where(w, ps) in this.git || Date.now() - (this.born[w.id] ??= Date.now()) > 1500;
    for (const w of sp) if (!this.shown.has(w.id) && ready(w)) this.shown.add(w.id);
    const list = sp.map((w, i) => {
      const cwd = place(w, ps);
      return { w, i, cwd, g: this.git[JSON.stringify([w.machine ?? null, cwd])] ?? null };
    });
    const mains = new Set(list.filter((r) => r.g && !r.g.linked).map((r) => r.g.repo));
    const nested = (r) => r.g?.linked && mains.has(r.g.repo);
    const out = [];
    const placed = new Set(); // repos whose worktrees are listed (under the first of its spaces)
    for (const r of list) {
      if (nested(r)) continue;
      out.push({ ...r, tree: null });
      if (!r.g || r.g.linked || placed.has(r.g.repo)) continue;
      placed.add(r.g.repo);
      const kids = list.filter((k) => nested(k) && k.g.repo === r.g.repo);
      kids.forEach((k, n) => out.push({ ...k, tree: n === kids.length - 1 ? "└─" : "├─" }));
    }
    // Simulate the batch so later indexes include earlier moves. An attempted
    // write can lose a sync conflict: allow the echo to settle before retrying.
    const order = sp.map(w => w.id);
    const target = out.map(r => r.w.id);
    const key = JSON.stringify([order, target, machines()]);
    if (order.every((id, i) => id === target[i])) {
      this.ordering = null;
    } else if (this.ordering?.key !== key || this.orderingDue(Date.now())) {
      const moved = new Set();
      this.ordering = { key, at: Date.now(), machines: [] };
      for (let i = 0; i < out.length; i++) {
        const from = order.indexOf(out[i].w.id);
        if (from === i) continue;
        run("space.move", { id: out[i].w.id, index: i + 1 });
        moved.add(out[i].w.machine ?? null);
        order.splice(i, 0, order.splice(from, 1)[0]);
      }
      this.ordering.machines = [...moved];
    }
    return out.filter(r => this.shown.has(r.w.id));
  }

  // The rows, under a header per machine once one isn't this computer.
  grouped(t, collapsed) {
    const spaceRows = this.ordered();
    const ps = panes();
    const ag = this.agentsBySpace(collapsed);
    // agent.next / agent.prev / agent.select follow the sidebar's order.
    const order = spaceRows.flatMap((r) => (ag.get(r.w.id) ?? []).filter((a) => !a.shell).map((a) => a.address));
    setAgentOrder(order);
    // One entry per space; what sits under it travels with it (see spaceBlock).
    const rows = collapsed ? spaceRows : spaceRows.map((r) => {
      r.children = this.agentEntries(r, ag);
      // How many things are tucked under it, for the fold control.
      r.kids = r.children.filter((k) => !k.sub).length;
      return r;
    });
    const draw = (r) => (collapsed ? this.compact(r, t) : this.spaceBlock(r, t));
    // Where the active space's row lands among the children this returns: the list scrolls by its direct
    // children, and machine headers, login notes and loading rows count too.
    this.activeAt = -1;
    let before = 0;
    const remote = [...new Set([...rows.map(r => r.w.machine).filter(Boolean), ...this.machines.map(m => m.name), ...Object.keys(this.reconnecting)])].sort();
    const loading = m => {
      const layout = machines().find(k => k.name === m)?.layout;
      return layout === "loading" || (!layout && this.machines.some(k => k.name === m && k.state === "connected"))
        || spaces().some(s => (s.machine ?? null) === m && !this.shown.has(s.id));
    };
    const loadingRow = m => h_flex().id(`machine-loading-${m ?? "local"}`).h(28).flex_none().px(collapsed ? 0 : 8).items_center().when(collapsed, el => el.justify_center()).text_size(12 * FS).text_color(t.dim).child(collapsed ? "…" : "Loading…");
    if (!remote.length) {
      if (loading(null) && !rows.length) return [loadingRow(null)];
      this.activeAt = rows.findIndex(r => r.w.active && !r.ag && !r.sub && !r.sh);
      return rows.map(draw);
    }
    const machineNames = [null, ...remote];
    return machineNames.flatMap((m) => {
      const mine = rows.filter((r) => (r.w.machine ?? null) === m);
      const repair = this.reconnecting[m];
      const machine = this.machines.find(k => k.name === m) ?? repair?.machine;
      const connected = !m || machine?.state === "connected";
      const rebuilt = this.rebuilt(machine) || !!repair;
      const login = machine?.state === "needs_login" ? `hc machine login ${m}` : null;
      const folded = this.folded.has(m);
      const icon = svg(`mods/workspace-chrome/${m ? "server" : "monitor"}.svg`).size(13).flex_none();
      const badge = div().absolute().right(-3).bottom(-2).size(6).rounded(3).border_1().border_color(t.chrome).bg(connected ? t.ansi2 : t.dim);
      const head = h_flex().id(`machine-${m ?? "local"}`).h(26).flex_none().px(collapsed ? 0 : 8).gap(7).items_center().text_size(11 * FS).text_color(t.dim)
        .when(collapsed, el => el.mt(4).w(RAIL_CELL).justify_center().rounded(6).tooltip(login ? `${m} needs a login: run ${login}. Click for Copy.` : m ? `${m} · ${connected ? "connected" : (machine?.state ?? "asleep").replace(/_/g, " ")}` : "This computer"))
        .cursor_pointer().hover(s => s.bg(t.hover))
        .on_click((_e, cx) => {
          if (collapsed && login) { run("app.settings", { section: "machines" }); return; }
          folded ? this.folded.delete(m) : this.folded.add(m);
          localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
          cx.notify();
        })
        .when(machine?.keeps_running_after_logout === false, el => el.child(div().id(`machine-logout-${m}`)
          .flex_none().text_color(t.blocked).tooltip("Agents stop when you disconnect. Click for the fix.")
          .on_click((_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "machine-add", kind: "dialog", width: 560 }); }).child("⚠")))
        .when(!collapsed, el => el.child(icon))
        .when(collapsed, el => el.child(div().relative().flex_none().child(icon).when(Boolean(m), el => el.child(badge))))
        .when(!collapsed, el => el.child(div().flex_1().truncate().child(m ?? "This computer"))
          .when(!connected && !rebuilt && !login, el => el.child(div().flex_none().child((machine?.state ?? "asleep").replace(/_/g, " "))))
          .when(rebuilt, el => el.child(h_flex().flex_none().gap(3).items_center()
            .child(div().max_w(140).truncate().child(repair?.error || "rebuilt ·"))
            .child(div().id(`machine-connect-${m}`).text_color(repair?.error ? t.blocked : t.muted)
              .hover(s => s.text_color(t.foreground))
              .tooltip(repair?.error || "This machine was rebuilt or replaced. Click to connect to the new one.")
              .on_click((_e, cx) => { cx.stop_propagation(); this.reconnect(machine, cx); })
              .child(repair?.busy ? "Connecting…" : "Connect"))))
          .when(connected, el => el.child(div().id(`machine-add-${m ?? "local"}`).flex_none().px(4).rounded(4).hover(s => s.bg(t.hover).text_color(t.foreground))
            .on_click((_e, cx) => { cx.stop_propagation(); newSpace(m); }).child("+")))
          .child(div().size(6).rounded(3).flex_none().bg(connected ? t.ansi2 : t.dim))
          .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none()));
      const empty = h_flex().id(`machine-new-${m ?? "local"}`).h(28).flex_none().px(collapsed ? 0 : 8).gap(7).items_center().rounded(7)
        .text_size(12 * FS).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => newSpace(m))
        .when(collapsed, el => el.w(RAIL_CELL).rounded(6).justify_center().tooltip(`New space on ${m ?? "this computer"}`)
          .child(h_flex().size(18).rounded(5).border_1().border_color(t.dim).items_center().justify_center()
            .child(svg("mods/workspace-chrome/plus.svg").size(10))))
        .when(!collapsed, el => el.child(svg("mods/workspace-chrome/plus.svg").size(12)).child("New space there"));
      if (!collapsed && rebuilt) { before += 1; return [head]; }
      const cell = collapsed ? railCell : (el) => el;
      const guidance = !collapsed && login ? [v_flex().px(8).pb(6).gap(3).flex_none()
        .child(div().text_size(11 * FS).text_color(t.blocked).child("needs a login: run"))
        .child(h_flex().gap(5).items_center()
          .child(div().flex_1().min_w(0).truncate().tooltip(login).text_size(11 * FS).text_color(t.muted).child(login))
          .child(div().id(`machine-login-copy-${m}`).flex_none().px(5).py(2).rounded(4)
            .text_size(11 * FS).text_color(t.foreground).bg(t.raised).cursor_pointer().hover(s => s.bg(t.hover))
            .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(login); this.copiedLogin = login; cx.notify(); })
            .child(this.copiedLogin === login ? "Copied" : "Copy")))] : [];
      const items = [cell(head), ...guidance, ...(folded ? [] : mine.length ? mine.map(draw) : [loading(m) ? loadingRow(m) : cell(empty)])];
      const first = folded ? -1 : mine.findIndex(r => r.w.active && !r.ag && !r.sub && !r.sh);
      if (first >= 0) this.activeAt = before + 1 + guidance.length + first;
      before += items.length;
      return items;
    });
  }

  // After a checkout's name, only when local main has fallen behind origin's:
  // "3 behind origin". Worktree rows leave it to their checkout's row.
  gitTail(g, tree, t) {
    const n = !tree && g.base ? g.mainBehind : 0;
    return h_flex()
      .flex_1()
      .min_w(0)
      .justify_end()
      .text_size(11.5 * FS)
      .text_color(t.ansi3)
      .when(n > 0, (el) => el.child(div().min_w(0).truncate().child(`${n} behind origin`)));
  }

  // Agents and plain terminals grouped by space id, in pane order. A kept sub-agent
  // (one with a pane) shows under its parent, not again on its own.
  agentTreeEvidence(a) {
    const kind = ctxKind(a);
    if (kind === "codex") return this.codexTrees[a.address];
    if (kind === "agy") return this.cwdOverride[a.address];
    return null;
  }

  agentsBySpace(collapsed) {
    const list = agents();
    this.listed = new Map(list.map((a) => [a.address, a.status]));
    const ps = collapsed ? [] : panes();
    this.allTerms = collapsed ? [] : recoverHelpers(terminals(), list, ps, this.codexTrees);
    this.focusNow = focused();
    this.shownAgent = this.focusNow?.agent;
    const nested = new Set(collapsed ? [] : list.flatMap((a) => agentTree(this.allTerms, a.address).map((s) => s.t.address)));
    const tabs = new Map(spaces().flatMap((s) => s.tabs ?? []).map((tab) => [tab.id, tab]));
    const perTab = new Map();
    for (const a of list) perTab.set(a.tab, (perTab.get(a.tab) ?? 0) + 1);
    const machineOf = new Map(spaces().map((s) => [s.id, s.machine ?? null]));
    const spaceOfTab = new Map(spaces().flatMap((s) => (s.tabs ?? []).map((tab) => [tab.id, s.id])));
    const agentOfPane = new Map(list.map((a) => [a.pane, a]));
    const keyOf = (space, cwd) => (cwd ? JSON.stringify([machineOf.get(space) ?? null, cwd]) : null);
    const by = new Map();
    const add = (space, item) => {
      if (!by.has(space)) by.set(space, []);
      by.get(space).push(item);
    };
    const placed = new Set();
    // Pane order, so agents and plain terminals sit in the order their tabs and splits do.
    for (const p of ps) {
      if (!p.terminal || nested.has(p.terminal)) continue;
      const a = agentOfPane.get(p.pane);
      if (a) {
        placed.add(a.address);
        const evidence = this.agentTreeEvidence(a);
        const ovKey = evidence?.root && keyOf(a.space, evidence.root);
        const useOverride = ovKey && this.git[ovKey] !== null;
        a.gitKey = useOverride ? ovKey : keyOf(a.space, p.cwd);
        a.worktreeTip = worktreeTip(a.gitKey ? this.git[a.gitKey] : null, p.cwd, evidence, useOverride, ctxKind(a));
        a.label = agentLabel(a, tabs.get(a.tab), perTab.get(a.tab) > 1);
        add(a.space, a);
        continue;
      }
      const space = spaceOfTab.get(p.tab);
      if (!space) continue;
      // A plain shell is just "Terminal"; a program in front (nvim, htop) keeps its name and branch line.
      const plain = Boolean(p.program?.shell);
      const label = p.name || (plain ? "Terminal" : p.program?.name || p.title);
      add(space, { shell: true, pane: p.pane, address: p.terminal, program: p.program, focused: p.focused, label, gitKey: plain ? null : keyOf(space, p.cwd) });
    }
    // Agents panes() didn't place (and every agent on the rail, which only needs the order).
    for (const a of list) {
      if (placed.has(a.address) || nested.has(a.address)) continue;
      a.label = agentLabel(a, tabs.get(a.tab), perTab.get(a.tab) > 1);
      add(a.space, a);
    }
    // The order dragged into place; ones not placed yet (new agents) follow in pane order.
    for (const [space, items] of by) {
      const saved = this.agOrder[space];
      if (!Array.isArray(saved) || !saved.length) continue;
      const rank = new Map(saved.map((addr, i) => [addr, i]));
      const at = (x) => (rank.has(x.address) ? rank.get(x.address) : saved.length);
      items.sort((x, y) => at(x) - at(y));
    }
    return by;
  }

  // Moves agent/terminal `from` to where `to` is, within one space, and remembers it.
  dropAgent(space, from, to) {
    const list = [...(this.agShown.get(space) ?? [])];
    const fi = list.indexOf(from), ti = list.indexOf(to);
    if (fi < 0 || ti < 0 || fi === ti) return;
    list.splice(ti, 0, list.splice(fi, 1)[0]);
    this.agOrder[space] = list;
    const ids = new Set(spaces().map((s) => s.id));
    for (const id of Object.keys(this.agOrder)) if (!ids.has(id)) delete this.agOrder[id];
    localStorage.setItem("agents.order", JSON.stringify(this.agOrder));
  }

  // Drag handling and the drop line for an agent or terminal row under space `w`.
  draggable(el, w, address, t) {
    const p = this.agPressed;
    const list = this.agShown.get(w.id) ?? [];
    const fi = p && p.space === w.id ? list.indexOf(p.address) : -1;
    const me = list.indexOf(address);
    const target = p && this.agOver === address && p.address !== address && fi >= 0;
    return el
      .relative()
      .when(p?.address === address && this.agOver !== null && this.agOver !== address, (el) => el.opacity(0.5))
      .when(target, (el) => el.child(div().absolute().left(0).right(0).h(2).bg(t.accent)
        .when(fi < me, (line) => line.bottom(0))
        .when(fi > me, (line) => line.top(0))))
      .on_mouse_down("left", () => {
        this.agPressed = { space: w.id, address };
        this.agOver = address;
      })
      .on_mouse_move((_e, cx) => {
        if (!this.agPressed) return;
        const over = this.agPressed.space === w.id ? address : null;
        if (this.agOver !== over) {
          this.agOver = over;
          cx.notify();
        }
      })
      .on_mouse_up("left", (_e, cx) => {
        const from = this.agPressed;
        const over = this.agOver;
        this.agPressed = null;
        this.agOver = null;
        if (from && from.space === w.id && over === address && from.address !== address) this.dropAgent(w.id, from.address, address);
        cx.notify();
      });
  }

  // A space's rows: agents (each followed by its sub-agents unless folded) and terminals.
  agentEntries(r, ag) {
    const top = ag.get(r.w.id) ?? [];
    this.agShown.set(r.w.id, top.map((a) => a.address));
    return top.flatMap((a) => {
      if (a.shell) return [{ sh: a, w: r.w, tree: r.tree }];
      const subs = agentTree(this.allTerms, a.address);
      const entry = { ag: a, w: r.w, tree: r.tree, subs };
      if (this.agFolded.has(a.address)) return [entry];
      return [entry, ...subs.map((s) => ({ sub: s, w: r.w, tree: r.tree }))];
    });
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
    return this.draggable(v_flex().id(`ag-${a.address}`), w, a.address, t)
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
      .tooltip(a.worktreeTip ?? "Worktree unknown · Terminal cwd unavailable")
      .on_click(() => run("pane.focus", { pane: a.pane }))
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

  // A terminal with no agent in it: dimmer than an agent; a branch line only with a program in front.
  shellRow({ sh, w, tree }, t) {
    const pic = sh.program?.icon && !sh.program.shell
      ? agentIcon(sh, 14, t.muted)
      : svg("mods/workspace-chrome/terminal.svg").size(14).flex_none().text_color(t.dim);
    const g = sh.gitKey ? this.git[sh.gitKey] : null;
    const f = this.focusNow;
    const sel = Boolean(f) && (f.pane ? f.pane === sh.pane : f.terminal === sh.address);
    return this.draggable(v_flex().id(`sh-${sh.address}`), w, sh.address, t)
      .pl(tree ? 52 : 34)
      .pr(8)
      .h(g ? 42 : 26)
      .py(g ? 2 : 1)
      .flex_none()
      .rounded(8)
      .text_size(12.5 * FS)
      .cursor_pointer()
      .when(sel, (s) => s.bg(t.selected))
      .when(!sel, (s) => s.hover((x) => x.bg(t.hover)))
      .on_click(() => run("pane.focus", { pane: sh.pane }))
      .child(h_flex().h(24).flex_none().items_center().gap(8)
        .child(pic)
        .child(div().flex_1().min_w(0).truncate().text_color(sel ? t.foreground : t.muted).child(sh.label)))
      .when(Boolean(g), (el) => el.child(this.gitLine(sh.address, g, 22, t)));
  }

  // Under an agent: "⑂ feature-login · +120 −45" (diff vs local base),
  // omitting zero counts and hiding the suffix when both are 0.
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
      .on_click(() => (this.listed.has(k.address) ? run("pane.focus", { terminal: k.address }) : run("terminal.peek", { terminal: k.address })))
      .children(s.lines.map((l) => div().self_start().mt(-4).w(9).h(16).mr(4).flex_none()
        .when(Boolean(l), (el) => el.border_l(1.5).border_color(t.input))
        .when(l === "└" || l === "├", (el) => el.border_b(1.5).rounded_bl(6))))
      .when(Boolean(pic), (el) => el.child(div().mr(7).child(pic)))
      .child(div().flex_1().min_w(0).truncate().text_color(on ? t.foreground : t.muted).child(k.name || k.template || k.program?.name || k.address))
      .when(n != null, (el) => el.child(div().ml(6).mr(6).flex_none().child(this.ctxBadge(k.address, n, t, SUB_DIAL))))
      .child(agentStatus(t, st));
  }

  // Every row under a space has a fixed height, so the fold can animate to an exact size.
  kidHeight(k) {
    if (k.ag) return k.ag.gitKey && this.git[k.ag.gitKey] ? 42 : 26;
    if (k.sh) return k.sh.gitKey && this.git[k.sh.gitKey] ? 42 : 26;
    return k.sub ? 24 : 26;
  }

  // A space's row, then what's under it in a box that slides open and shut.
  // The box stays drawn when folded (height 0) so the change can animate both ways.
  spaceBlock(r, t) {
    const open = !this.spFolded.has(r.w.id);
    const full = r.children.reduce((sum, k) => sum + this.kidHeight(k), 0);
    const kids = r.children.map((k) => (k.ag ? this.agentRow(k, t) : k.sh ? this.shellRow(k, t) : this.subRow(k, t)));
    return v_flex()
      .id(`space-block-${r.w.id}`)
      .flex_none()
      .child(this.row(r, t))
      .child(v_flex()
        .id(`space-kids-${r.w.id}`)
        .flex_none()
        .overflow_hidden()
        .h(open ? full : 0)
        .opacity(open ? 1 : 0)
        .transition("height", { duration: 220, easing: "ease-in-out" })
        .transition("opacity", { duration: 180, easing: open ? "ease-in" : "ease-out" })
        .children(kids));
  }

  // A space's chevron: folds away its agents and terminals. Folded, it
  // says how many, and the most urgent agent state shows beside it.
  foldControl(w, kids, t) {
    const folded = this.spFolded.has(w.id);
    const loud = folded && (w.status === "blocked" || w.status === "done" || w.status === "working");
    return h_flex()
      .id(`space-fold-${w.id}`)
      .flex_none()
      .h(18)
      .px(3)
      .gap(4)
      .items_center()
      .rounded(4)
      .text_size(11 * FS)
      .text_color(t.dim)
      .cursor_pointer()
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip(folded ? "Show agents and terminals" : "Hide agents and terminals")
      // Keep the press from starting a drag or folding the space twice.
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_mouse_up("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        folded ? this.spFolded.delete(w.id) : this.spFolded.add(w.id);
        localStorage.setItem("spaces.folded", JSON.stringify([...this.spFolded]));
        cx.notify();
      })
      .when(loud, (el) => el.child(agentStatus(t, w.status === "blocked" ? "blocked" : w.status)))
      .when(folded, (el) => el.child(String(kids)))
      .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none());
  }

  row({ w, i, cwd, g, tree, kids = 0 }, t) {
    const fromIndex = this.pressed === null ? -1 : spaces().findIndex(s => s.id === this.pressed);
    // A space stands for its folder: the checkout it's in (its top, from a subfolder), else its live folder (or where it was made).
    const dir = g?.top ?? cwd ?? w.folder ?? null;
    return v_flex()
      .relative()
      .id(`space-${w.id}`)
      .px(8)
      .h(rowHeight({ tree }))
      .flex_none()
      .justify_center()
      .rounded(8)
      .hover((s) => s.bg(t.hover))
      .when(this.pressed === w.id && this.over !== w.id, (el) => el.opacity(0.5))
      .when(this.pressed !== null && this.over === w.id && this.pressed !== w.id, (el) => el.child(
        div().absolute().left(0).right(0).h(2).bg(t.accent)
          .when(fromIndex < i, line => line.bottom(0))
          .when(fromIndex > i, line => line.top(0)),
      ))
      .on_mouse_down("left", () => {
        this.pressed = w.id;
        this.over = w.id;
      })
      .on_mouse_move((_e, cx) => {
        const source = spaces().find(s => s.id === this.pressed);
        const over = source && (source.machine ?? null) === (w.machine ?? null) ? w.id : null;
        if (this.pressed !== null && this.over !== over) {
          this.over = over;
          cx.notify();
        }
      })
      .on_mouse_up("left", (_e, cx) => {
        const from = this.pressed;
        const over = this.over;
        this.pressed = null;
        this.over = null;
        if (from !== null && over === w.id && from !== w.id) {
          const index = spaces().findIndex(s => s.id === w.id);
          if (index !== -1) run("space.move", { id: from, index: index + 1 });
        } else if (from === w.id && kids > 0) {
          // A click folds or opens the space; switching tabs is done from its agents.
          this.spFolded.has(w.id) ? this.spFolded.delete(w.id) : this.spFolded.add(w.id);
          localStorage.setItem("spaces.folded", JSON.stringify([...this.spFolded]));
        }
        cx.notify();
      })
      .on_mouse_down("right", () => this.menu(w))
      .child(
        h_flex()
          .gap(9)
          .items_center()
          .when(Boolean(tree), el => el.pl(22))
          .child(div().flex_initial().min_w(SIDE_MIN).truncate().text_color(t.foreground).tooltip(dir ?? w.name).child(dir ? `/${base(dir)}` : w.name))
          .child(g ? this.gitTail(g, tree, t) : div().flex_1())
          .when(kids > 0, (el) => el.child(this.foldControl(w, kids, t))),
      );
  }

  compact({ w, i }, t) {
    return railCell(h_flex()
      .id(`space-${w.id}`)
      .relative()
      .w(RAIL_CELL)
      .h(26)
      .rounded(6)
      .justify_center()
      .items_center()
      .when(w.active, (el) => el.bg(t.selected))
      .when(!w.active, (el) => el.hover((s) => s.bg(t.hover)))
      .on_click(() => run("space.select", { id: w.id }))
      .child(div().text_color(w.active ? t.foreground : t.muted).child(String(i + 1)))
      .child(div().absolute().right(5).text_color(tone(t, w.status)).child(glyph(w.status))));
  }

  render() {
    const t = theme();
    const collapsed = narrow();
    const palette = ["ansi6", "ansi3", "ansi4", "ansi5", "ansi2", "ansi1"];
    const sp = spaces();
    const ids = new Set(sp.map(p => p.id));
    const kept = Object.fromEntries(Object.entries(shared("space.colors") ?? {}).filter(([id]) => ids.has(id)));
    let changed = Object.keys(kept).length !== Object.keys(shared("space.colors") ?? {}).length;
    for (const p of sp) {
      if (kept[p.id] || p.name === "~") continue;
      const uses = c => Object.values(kept).filter(v => v === c).length;
      kept[p.id] = palette.reduce((best, c) => uses(c) < uses(best) ? c : best);
      changed = true;
    }
    if (changed) setShared("space.colors", kept);
    const list = this.grouped(t, collapsed);
    // Bring the active space into view when it, or its place in the list, changes; a row already in view stays put.
    const active = sp.find(p => p.active)?.id;
    if (active !== this.revealed || this.activeAt !== this.revealedAt) {
      this.revealed = active;
      this.revealedAt = this.activeAt;
      if (this.activeAt >= 0) this.scroll.scroll_to_item(this.activeAt);
    }
    return v_flex().size_full().min_h(0).bg(t.chrome).text_size(13 * FS)
      .child(h_flex().h(31).pl(16).pr(10).items_center().justify_between().text_size(11.5 * FS).text_color(t.dim)
        .when(collapsed, el => el.pl(0).pr(0).justify_center())
        .when(!collapsed, el => el.child("Spaces"))
        .child(div().id("space-new").size(26).flex_none().flex().items_center().justify_center().rounded(6).hover(s => s.bg(t.hover).text_color(t.foreground))
          .on_click(() => run("mod.open", { name: "daily-driver-new-space" })).child(svg("mods/workspace-chrome/plus.svg").size(14))))
      .child(v_flex().flex_1().min_h(0).px(collapsed ? 0 : 8).pb(14).overflow_y_scrollbar().mode("always").track_scroll(this.scroll)
        // A block above (another mod's) growing, or the window resizing, shrinks this list and can push the active space out.
        .on_size_change((_size, cx) => { if (this.activeAt >= 0) { this.scroll.scroll_to_item(this.activeAt); cx.notify(); } })
        .on_mouse_up("left", (_e, cx) => { this.pressed = null; this.agPressed = null; this.agOver = null; cx.notify(); })
        .children(list));
  }
}
