// Daily Driver sidebar: the directories things are running in, with the agents (and their
// sub-agents) and terminals in each listed right under it.
//
// Rows come from live folders, not from Herdr's spaces: a terminal that changes directory
// moves under the one it's now in, and a directory goes when nothing runs there. Inside Git
// all worktrees share the main checkout’s row.
// The terminals' real spaces and tabs don't change (see directories.js).
// Grouped by machine when more than one is known; drag a machine's header to reorder. After a directory's name,
// "N behind origin" when local main lags origin's (fetched every 5 minutes); under each
// agent, its context, model and effort, then its branch and drift from local main. Click to
// fold or open a directory, drag to reorder, right-click for its space's menu when it is
// exactly one space. Right-click an agent or terminal to pin it, mark it unread, rename or
// close it (mods/daily-driver-row-menu).

import { View, div, svg, image, PathBuilder } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { home, checking, readTextFile, spaces, machines, panes, agents, terminals, focused, setAgentOrder, nextCommand, run, openOverlay, exec, hc, theme, shared, setShared, watchFolder, window, layout } from "herdr";
import { arrangeItems, base, folderLabel, groupByDirectory, keepOrder, moveTo, orderDirectories, orderMachines, placeKey, projectRoot, reportedRoots } from "./directories.js";
import { modelInfo, modelLabel, nextModel } from "./models.js";
import { lookedAt, pickSidebarTarget, withUnread } from "./navigation.js";

// + buttons: this computer asks for a folder (mods/daily-driver-new-space); other machines as before.
const newSpace = (m) => m ? run("space.new", { machine: m }) : openOverlay({ mod: "daily-driver-new-space", kind: "dialog", width: 260, height: 56, props: { local: true } });

// Terminals marked unread, written by mods/daily-driver-row-menu and cleared here once looked at.
const UNREAD = "daily-driver.unread";
const unreadList = () => { const list = shared(UNREAD); return Array.isArray(list) ? list : []; };
const markRead = (address) => {
  const list = unreadList();
  if (list.includes(address)) setShared(UNREAD, list.filter((a) => a !== address));
};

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
// Codex keeps its model and effort on another line, the last "turn_context", printed as
//   "md-<pid> <json>". Claude's usage line has both already.
// "id-<pid> <session>" tells one session from the next in the same terminal.
// printf, not echo: sh's echo would expand the \\n escapes inside the JSON.
const CTX_SCRIPT = `for arg in "$@"; do
  kind=\${arg%%:*}; pid=\${arg#*:}; u=; terminal_dir=; t=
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
    if [ -n "$t" ]; then
      m=$(tail -c 4000000 "$t" 2>/dev/null | grep '"type":"turn_context"' | tail -1)
      # It's written as a turn starts, so a long turn can push it out of the tail.
      [ -n "$m" ] || m=$(grep '"type":"turn_context"' "$t" 2>/dev/null | tail -1)
      printf 'md-%s %s\\nid-%s %s\\n' "$pid" "$m" "$pid" "$t"
    fi
    [ -n "$t" ] && u=$(tail -c 4000000 "$t" 2>/dev/null | grep '"type":"token_count"' | grep '"last_token_usage":{' | tail -1)
  elif [ "$kind" = opencode ]; then
    match=\${pid#*:}; pid=\${pid%%:*}
    db="\${XDG_DATA_HOME:-$HOME/.local/share}/opencode/opencode.db"
    # Session totals accumulate across calls. Only the latest assistant usage measures context.
    u=$(sqlite3 -readonly "$db" "
      SELECT json_object('opencode', json_extract(data,'$.tokens'), 'model', json_extract(data,'$.model.id'))
      FROM session_message
      WHERE session_id = (SELECT min(id) FROM session_v2
        WHERE parent_id IS NULL AND time_archived IS NULL AND $match HAVING count(*) = 1)
        AND type = 'assistant' AND json_extract(data,'$.tokens.input') IS NOT NULL
      ORDER BY seq DESC LIMIT 1" 2>/dev/null)
  elif [ "$kind" = agy ]; then
    d=$(lsof -p "$pid" -Fn 2>/dev/null | sed -n 's#^n\\(.*/brain/[0-9a-f-]\\{36\\}\\)$#\\1#p' | head -1)
    [ -n "$d" ] && printf 'id-%s %s\\n' "$pid" "$d"
    [ -n "$d" ] && u=$(tail -c 4000000 "$d/.system_generated/logs/transcript.jsonl" 2>/dev/null | grep '"PLANNER_RESPONSE"' | tail -1)
  else
    terminal_dir=\${pid#*:}; pid=\${pid%%:*}
    config="\${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
    sid=$(grep -o '"sessionId":"[^"]*"' "$config/sessions/$pid.json" 2>/dev/null | head -1 | cut -d'"' -f4)
    [ -n "$sid" ] && printf 'id-%s %s\\n' "$pid" "$sid"
    [ -n "$sid" ] && t=$(ls -t "$config"/projects/*/"$sid".jsonl 2>/dev/null | head -1)
    [ -n "$t" ] && u=$(tail -c 4000000 "$t" | grep -e '"type":"assistant"' -e '"subtype":"compact_boundary"' | grep -e '"usage"' -e '"subtype":"compact_boundary"' | grep -v '"isSidechain":true' | grep -v '"isApiErrorMessage":true' | grep -v '"model":"<synthetic>"' | tail -1)
  fi
  helper="\${HERDR_APP_HOME:-$HOME/.config/herdr-app}/mods/daily-driver-sidebar/session-worktree.py"
  if [ "$0" = local-sidebar ] && [ -n "$t" ] && [ -f "$helper" ]; then
    # An empty Claude directory means the sidebar already checked for Git.
    if [ "$kind" = claude ] && [ -z "$terminal_dir" ]; then
      printf 'wt-%s null\\n' "$pid"
    elif [ -n "$terminal_dir" ] && [ -d "$terminal_dir/.git" ] && [ ! -d "$terminal_dir/.git/worktrees" ]; then
      printf 'wt-%s null\\n' "$pid"
    else
      python3 -IS "$helper" "$pid" "$t" "$kind" "$terminal_dir" 2>/dev/null
    fi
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
// An agent row's icon, beside its title and detail lines, with the same space on both sides.
const AGENT_ICON = 27.5;
const AGENT_PAD = 14;
// An agent row: its title and context lines, and a branch line inside Git.
const DETAIL_H = 17;
const agentHeight = (g) => 42 + (g ? DETAIL_H : 0);
// A sub-agent's: its name, and a context line where its log can be read.
const subHeight = (k) => 24 + (ctxKind(k) ? DETAIL_H : 0);
// The context dial and the branch icon share a slot, so the text after them lines up.
const DETAIL_ICON = 16;
const DETAIL_GAP = 5;
// Context and model text.
const CTX_TEXT = 11.25 * FS;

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
const pinMark = (t) => svg("mods/workspace-chrome/pin.svg").size(11).flex_none().text_color(t.dim);
function sessionKind(kind) { return kind === "codex" || kind === "claude"; }

function worktreeTip(git, cwd, evidence, useOverride, kind) {
  const root = git?.top ?? (git === undefined ? "Checking…" : "Unknown");
  const lines = [`Worktree: ${root}`];
  if (!useOverride && cwd) lines.push("Source: Terminal working directory");
  if (evidence) {
    const provider = kind === "codex" ? "Codex session" : kind === "claude" ? "Claude session" : "Antigravity hook";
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

const RAIL_CELL = 32;
// A directory's name never shrinks below this, so a short one ("api") stays readable.
const SIDE_MIN = 48;
// One corner radius for every row and highlight in the list.
const ROW_RADIUS = 8;
// A directory's own row.
const DIR_H = 30;
// How a computer's header is told apart from a directory's id in `hovered`; "" is this computer.
const machineKey = (m) => `machine:${m ?? ""}`;
const FOLD_MS = 220;
// Slides `el` between its full height and nothing. It has to stay drawn while shut to animate.
const sliding = (el, open, height) => el
  .flex_none()
  .overflow_hidden()
  .h(open ? height : 0)
  .opacity(open ? 1 : 0)
  .transition("height", { duration: FOLD_MS, easing: "ease-in-out" })
  .transition("opacity", { duration: 180, easing: open ? "ease-in" : "ease-out" });
const railCell = (el) => h_flex().flex_none().justify_center().child(el);
// Every place terminals and agents are in now: [{ id, key }], key being a placeKey. `id` is
// the terminal, so a move is noticed; `root` marks a worktree an agent reported.
function livePlaces(sp, ps, list, evidence) {
  const out = [];
  const spaceOf = new Map(sp.flatMap((s) => (s.tabs ?? []).map((c) => [c.id, s])));
  const seen = new Set();
  for (const p of ps) {
    const s = spaceOf.get(p.tab);
    if (!s || !p.terminal) continue;
    seen.add(p.terminal);
    out.push({ id: p.terminal, pane: p.pane, key: placeKey(s.machine, p.cwd || s.folder) });
  }
  const spaceById = new Map(sp.map((s) => [s.id, s]));
  const cwds = list.some((a) => !seen.has(a.address)) ? new Map(terminals().map((k) => [k.address, k.cwd])) : null;
  for (const a of list) {
    const s = spaceById.get(a.space);
    if (!s) continue;
    if (!seen.has(a.address)) out.push({ id: a.address, pane: a.pane, key: placeKey(s.machine, cwds.get(a.address) || s.folder) });
    const root = evidence(a)?.root;
    if (root) out.push({ id: `${a.address} root`, pane: a.pane, key: placeKey(s.machine, root) });
  }
  return out;
}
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
    this.git = {}; // placeKey -> { name, branch, repo, linked, top, base, mainBehind, drift }, null: not a repo
    this.checked = {}; // placeKey -> when it was last looked at
    this.unsure = new Set(); // placeKeys git couldn't answer for (a machine away)
    this.pending = new Set(); // placeKeys to look at next
    this.busy = {}; // pane -> an agent working or a program in front of its shell
    this.ready = {}; // machine -> its layout was readable at the last look
    this.at = {}; // terminal -> its placeKey at the last look
    this.watching = new Map(); // local repos' pending folder watches
    this.fetched = {}; // repo -> when its background fetch last started
    this.cwdOverride = {}; // local terminal address -> worktree evidence (from agy hook)
    this.sessionTrees = {};
    this.cwdSeen = new Set(); // terminal addresses checked for an override file
    this.cwdDir = `${home()}/.local/state/herdr-agent-cwd`;
    // New terminals wait (at most a moment) for their git, so one in a subfolder
    // or worktree appears in its place instead of jumping there.
    this.born = {}; // address -> when it was first held back
    this.placed = new Map(); // address -> the directory it was last drawn in
    this.heldOn = new Set(); // machines with terminals held back right now
    this.rowIds = []; // directories as drawn, top to bottom
    this.published = null;
    // Directory order set by dragging. Directories found since follow, in space order.
    this.dirOrder = [];
    try {
      const saved = JSON.parse(localStorage.getItem("directories.order") ?? "[]");
      if (Array.isArray(saved)) this.dirOrder = saved.filter((id) => typeof id === "string");
    } catch {}
    this.pressed = null;
    this.over = null;
    this.hovered = null; // the directory (its id) or computer (see machineKey) whose header the pointer is on
    this.agFolded = new Set(); // agents whose sub-agents are folded away
    try { this.dirFolded = new Set(JSON.parse(localStorage.getItem("directories.folded") ?? "[]")); } catch { this.dirFolded = new Set(); }
    // Agent/terminal order within each directory, set by dragging: directory id -> [address, ...].
    try {
      this.agOrder = JSON.parse(localStorage.getItem("agents.order") ?? "{}");
      if (!this.agOrder || typeof this.agOrder !== "object" || Array.isArray(this.agOrder)) this.agOrder = {};
    } catch { this.agOrder = {}; }
    this.agShown = new Map(); // directory id -> its top-level agent/terminal addresses, as drawn
    this.agPressed = null; // { dir, address } of the agent row being dragged
    this.agOver = null; // address of the agent row it would land on
    if (!checking()) cx.timer.every(30000, (cx) => cx.notify()); // keeps the "5m" ages fresh
    this.ctx = {}; // agent address -> tokens in its context window
    this.models = {}; // agent address -> its last turn's model (see nextModel)
    this.ctxSeen = {}; // agent address -> { status, at } at the last look
    this.dials = new Map(); // needle step -> the context dial's paths
    if (!checking()) {
      this.refreshContext(cx);
      cx.timer.every(2000, (cx) => this.refreshContext(cx));
    }
    this.scroll = ScrollHandle.new(); // the list's position: the active directory is brought into view through it
    this.activeAt = -1; // the active directory's place among the list's children (headers and rows), -1 when not drawn
    this.machines = [];
    try {
      this.reconnecting = JSON.parse(localStorage.getItem("machines.reconnecting") ?? "{}");
      if (!this.reconnecting || typeof this.reconnecting !== "object" || Array.isArray(this.reconnecting)) this.reconnecting = {};
      for (const state of Object.values(this.reconnecting)) state.busy = false;
    } catch { this.reconnecting = {}; }
    // Machine order set by dragging, null being this computer. Kept for machines that are gone.
    try {
      const saved = JSON.parse(localStorage.getItem("machines.order") ?? "[]");
      this.machineOrder = Array.isArray(saved) ? saved.filter((m) => m === null || typeof m === "string") : [];
    } catch { this.machineOrder = []; }
    this.machinePressed = undefined; // the machine whose header is being dragged; null is this computer
    this.machineOver = undefined; // the machine it would land on
    try { this.folded = new Set(JSON.parse(localStorage.getItem("machines.folded") ?? "[]")); } catch { this.folded = new Set(); }
    if (checking()) return;
    cx.spawn(async (cx) => {
      for (;;) {
        const cmd = await nextCommand();
        if (this.handleCommand(cmd, cx)) cx.notify();
      }
    });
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
    for (const k of Object.keys(this.models)) if (!live.has(k)) delete this.models[k];
    const tracked = new Set(list.filter(a => sessionKind(a.kind)).map(a => a.address));
    for (const key of Object.keys(this.sessionTrees)) if (!tracked.has(key)) delete this.sessionTrees[key];
    const due = list.filter((a) => {
      const seen = this.ctxSeen[a.address];
      if (!seen || seen.kind !== a.kind || seen.status !== a.status) return true;
      if (a.status === "working" || a.kind === "opencode") return now - seen.at > CTX_EVERY;
      return !a.on && (a.kind === "codex" || this.sessionTrees[a.address]) && now - seen.at > 30000;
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
            byMachine.get(a.on).push({ a, pid: String(pid), title: clean(info.title), cwd: info.foreground?.cwd ?? info.cwd });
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
              if (a.kind === "claude") {
                const git = this.git[placeKey(on, cwd)];
                const dir = git === null ? "" : git?.top ?? cwd ?? "";
                return "claude:" + pid + ":" + dir;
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
            const models = new Map();
            const sessions = new Map();
            const byPid = new Map(r.stdout.split("\n").filter(Boolean).map((l) => {
              const sp = l.indexOf(" ");
              if (l.startsWith("id-")) sessions.set(l.slice(3, sp), l.slice(sp + 1));
              const info = sp < 0 ? null : modelInfo(l.slice(sp + 1));
              if (info) models.set(l.slice(0, sp).replace(/^md-/, ""), info);
              return sp < 0 ? [l, null] : [l.slice(0, sp), contextTokens(l.slice(sp + 1))];
            }));
            for (const { a, pid, title } of items) {
              if (!on && sessionKind(a.kind)) {
                const prior = this.sessionTrees[a.address];
                const session = sessions.get(pid);
                // A missing reply is different from a confirmed return to the terminal.
                const same = prior?.pid === pid && session && prior.session === session;
                const evidence = trees.get(pid);
                const tree = evidence ? { ...evidence, pid, session } : same && !trees.has(pid) ? prior : null;
                if (JSON.stringify(prior ?? null) !== JSON.stringify(tree)) {
                  this.sessionTrees[a.address] = tree;
                  changed = true;
                }
              }
              // OpenCode's session is looked up by its title.
              const session = sessions.get(pid) ?? (a.kind === "opencode" ? title : "");
              const last = this.models[a.address];
              const model = nextModel(last, { kind: a.kind, pid, session, info: models.get(pid) });
              if (modelLabel(model) !== modelLabel(last)) changed = true;
              if (model) this.models[a.address] = model;
              else delete this.models[a.address];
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
    const due = this.due(now, sp, ps);
    if (due.size) this.refreshGit(due, cx);
    if (this.heldOn.size) cx.notify();
  }

  // Places whose git could have changed: new ones (a new terminal, a cd), where a
  // command or an agent's turn just ended (a checkout, a commit, edits), those on
  // a machine that is back, and repos in view whose fallback is due.
  due(now, sp, ps) {
    // Moved there: what it knew of that place may be old.
    const at = {};
    const inPane = {};
    for (const { id, pane, key } of livePlaces(sp, ps, agents(), (a) => this.agentTreeEvidence(a))) {
      if (!JSON.parse(key)[1]) continue;
      at[id] = key;
      if (pane) (inPane[pane] ??= []).push(key);
    }
    const keys = new Set(Object.values(at));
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
    for (const [id, k] of Object.entries(at)) if (this.at[id] && this.at[id] !== k) due.add(k);
    this.at = at;
    const busy = {};
    for (const p of ps) {
      if (!inPane[p.pane]) continue;
      busy[p.pane] = p.status === "working" || !(p.program?.shell || p.program?.agent);
      if (this.busy[p.pane] && !busy[p.pane]) for (const key of inPane[p.pane]) this.sameRepo(key, keys).forEach((k) => due.add(k));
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
      const info = { name, branch: branch.code === 0 ? branch.stdout.trim().replace(/^refs\/heads\//, "") : "(detached)", repo: JSON.stringify([on, repo]), root: projectRoot(top, repo), top };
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

  // Its space's menu, unless closing that space would end terminals drawn elsewhere.
  menu(w) {
    if (!w.whole) return;
    // A popup is as tall as its items; height is only the most.
    openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: w.whole } } });
  }

  rowMenu({ pane, address, pinned, unread, status }) {
    openOverlay({ mod: "daily-driver-row-menu", kind: "popup", width: 180, height: 200,
      props: { target: { pane, terminal: address, pinned, unread, status } } });
  }

  // Focusing a terminal reads it. Marking the focused one unread holds until it's focused again.
  // No focus at all (a popup has the keyboard) isn't leaving it.
  readFocused(items) {
    if (!this.focusNow || checking()) return;
    const now = lookedAt(items, this.focusNow)?.address ?? null;
    if (this.lastFocus !== undefined && now !== this.lastFocus && now) markRead(now);
    this.lastFocus = now;
  }

  // Directories in saved order.
  ordered() {
    const { items, kept } = this.running();
    const now = Date.now();
    const { dirs, placed, held } = groupByDirectory({
      spaces: spaces(), items, kept, git: this.git, before: this.placed,
      overdue: (address) => now - (this.born[address] ??= now) > 1500,
    });
    this.placed = placed;
    for (const address of Object.keys(this.born)) if (!held.some((i) => i.address === address)) delete this.born[address];
    const machineOf = new Map(spaces().map((s) => [s.id, s.machine ?? null]));
    this.heldOn = new Set(held.map((i) => machineOf.get(i.space)));
    this.dirOrder = keepOrder(this.dirOrder, dirs.map((d) => d.id));
    this.markActive(dirs);
    const rows = orderDirectories(dirs, this.dirOrder).map((w, i) => ({ w, i, g: w.g }));
    this.rowIds = rows.map((r) => r.w.id);
    this.publish(dirs);
    return rows;
  }

  // The active directory holds the focused terminal, else something in the shown tab, else the shown space.
  markActive(dirs) {
    const f = this.focusNow;
    const s = spaces().find((x) => x.active);
    const has = (test) => dirs.find((d) => d.items.some(test));
    const active = (f && has((i) => (f.pane ? i.pane === f.pane : i.address === f.terminal)))
      ?? (f && has((i) => i.tab === f.tab)) ?? (s && dirs.find((d) => d.spaces.has(s.id)));
    if (active) active.active = true;
    this.activeId = active?.id;
  }

  // Worktrees agents reported, for daily-driver-root-shell: a terminal's folder doesn't say.
  publish(dirs) {
    if (checking()) return;
    const roots = reportedRoots(dirs);
    const next = JSON.stringify(roots);
    if (next === this.published) return;
    this.published = next;
    setShared("daily-driver.agent-directories", roots);
  }

  // The other machines with a header in the list.
  remoteMachines(rows) {
    return [...new Set([...rows.map(r => r.w.machine).filter(Boolean), ...this.machines.map(m => m.name), ...Object.keys(this.reconnecting)])];
  }

  // Every machine with a header, in the order drawn; empty when there's only this computer.
  machineNames(rows) {
    const remote = this.remoteMachines(rows);
    return remote.length ? orderMachines(this.machineOrder, remote) : [];
  }

  // Directories in the order drawn: by machine once there are headers.
  byMachine(rows) {
    const names = this.machineNames(rows);
    return names.length ? names.flatMap((m) => rows.filter((r) => (r.w.machine ?? null) === m)) : rows;
  }

  // Marks a header so that pointing at it lights up everything under it too (see `hovered`).
  lights(el, key) {
    return el.on_hover((over, cx) => {
      if (over ? this.hovered === key : this.hovered !== key) return;
      this.hovered = over ? key : null;
      cx.notify();
    });
  }

  // Rows have no height yet when a computer starts to open, so look for the active one again once they do.
  revealOnceOpen(m, cx) {
    cx.timer.after(FOLD_MS + 40, (cx) => {
      if (!this.activeId || (JSON.parse(this.activeId)[0] ?? null) !== m) return;
      this.revealedAt = null;
      cx.notify();
    });
  }

  // Makes everything drawn for machine `m` a place to drop a dragged machine header.
  // `shown` counts the ones not folded away: the drop line and the highlight end at the last of them.
  machineTarget(els, m, names, t, shown = els.length) {
    const from = names.indexOf(this.machinePressed), me = names.indexOf(m);
    const target = this.machinePressed !== undefined && from >= 0 && from !== me && this.machineOver === m;
    const line = () => div().absolute().left(0).right(0).h(2).bg(t.accent);
    const lit = !narrow() && this.hovered === machineKey(m);
    return els.map((el, i) => el
      .relative()
      // One highlight over the header and everything under it, rounded only at its outer corners.
      .when(lit, (el) => el.bg(t.hover))
      .when(lit && i === 0, (el) => el.rounded_t(ROW_RADIUS))
      .when(lit && (i === shown - 1 || i === els.length - 1), (el) => el.rounded_b(ROW_RADIUS))
      .when(this.machinePressed === m && this.machineOver !== undefined && this.machineOver !== m, (el) => el.opacity(0.5))
      .when(target && from > me && i === 0, (el) => el.child(line().top(0)))
      .when(target && from < me && i === shown - 1, (el) => el.child(line().bottom(0)))
      .on_mouse_move((_e, cx) => {
        if (this.machinePressed === undefined || this.machineOver === m) return;
        this.machineOver = m;
        cx.notify();
      })
      .on_mouse_up("left", (_e, cx) => {
        const from = this.machinePressed;
        const over = this.machineOver;
        this.machinePressed = this.machineOver = undefined;
        if (from === undefined) return;
        if (over === m && from !== m) {
          // Machines that are away keep their place in the saved order.
          this.machineOrder = moveTo(keepOrder(this.machineOrder, names), from, m);
          localStorage.setItem("machines.order", JSON.stringify(this.machineOrder));
        }
        cx.notify();
      }));
  }

  handleCommand(cmd, cx) {
    if (cmd === "prev") return this.navigate("prev", false, cx);
    if (cmd === "next") return this.navigate("next", false, cx);
    if (cmd === "prev-attention") return this.navigate("prev", true, cx);
    if (cmd === "next-attention") return this.navigate("next", true, cx);
    return false;
  }

  navigate(direction, attentionOnly, cx) {
    const dirRows = this.ordered();
    const rows = this.byMachine(dirRows).map((r) => ({ dirId: r.w.id, machine: r.w.machine ?? null, items: this.arranged(r.w) }));
    const target = pickSidebarTarget({
      rows,
      focus: this.focusNow,
      direction,
      attentionOnly,
      foldedDirs: this.dirFolded,
      foldedMachines: this.folded,
    });
    if (!target) return false;
    if (target.unfoldMachine) {
      this.folded.delete(target.machine);
      this.revealOnceOpen(target.machine, cx);
      localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
    }
    if (target.unfoldDir) {
      this.dirFolded.delete(target.dirId);
      localStorage.setItem("directories.folded", JSON.stringify([...this.dirFolded]));
    }
    if (target.item.pane) run("pane.focus", { pane: target.item.pane });
    else if (target.item.address) run("agent.focus", { terminal: target.item.address });
    return true;
  }

  // The rows, under a header per machine once one isn't this computer.
  grouped(t, collapsed) {
    const dirRows = this.ordered();
    // agent.next / agent.prev / agent.select follow the sidebar's order.
    const order = this.byMachine(dirRows).flatMap((r) => this.arranged(r.w).filter((a) => !a.shell).map((a) => a.address));
    setAgentOrder(order);
    // One entry per directory; what sits under it travels with it (see dirBlock).
    const rows = collapsed ? dirRows : dirRows.map((r) => {
      r.children = this.agentEntries(r);
      // How many things are tucked under it, for the fold control.
      r.kids = r.children.filter((k) => !k.sub).length;
      return r;
    });
    const draw = (r) => (collapsed ? this.compact(r, t) : this.dirBlock(r, t));
    // Where the active directory's row lands among the children this returns: the list scrolls by its direct
    // children, and machine headers, login notes and loading rows count too.
    this.activeAt = -1;
    let before = 0;
    const machineNames = this.machineNames(rows);
    const loading = m => {
      const layout = machines().find(k => k.name === m)?.layout;
      return layout === "loading" || (!layout && this.machines.some(k => k.name === m && k.state === "connected"))
        || this.heldOn.has(m);
    };
    const loadingRow = m => h_flex().id(`machine-loading-${m ?? "local"}`).h(28).flex_none().px(collapsed ? 0 : 8).items_center().when(collapsed, el => el.justify_center()).text_size(12 * FS).text_color(t.dim).child(collapsed ? "…" : "Loading…");
    if (!machineNames.length) {
      if (loading(null) && !rows.length) return [loadingRow(null)];
      this.activeAt = rows.findIndex(r => r.w.active && !r.ag && !r.sub && !r.sh);
      return rows.map(draw);
    }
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
        .cursor_pointer()
        .when(collapsed, el => el.hover(s => s.bg(t.hover)))
        .when(!collapsed, el => this.lights(el, machineKey(m)))
        .on_mouse_down("left", () => { this.machinePressed = m; this.machineOver = m; })
        .on_click((_e, cx) => {
          if (collapsed && login) { run("app.settings", { section: "machines" }); return; }
          folded ? this.folded.delete(m) : this.folded.add(m);
          localStorage.setItem("machines.folded", JSON.stringify([...this.folded]));
          if (folded) this.revealOnceOpen(m, cx);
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
      const empty = h_flex().id(`machine-new-${m ?? "local"}`).h(28).flex_none().px(collapsed ? 0 : 8).gap(7).items_center().rounded(ROW_RADIUS)
        .text_size(12 * FS).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
        .on_click(() => newSpace(m))
        .when(collapsed, el => el.w(RAIL_CELL).rounded(6).justify_center().tooltip(`Open directory on ${m ?? "this computer"}`)
          .child(h_flex().size(18).rounded(5).border_1().border_color(t.dim).items_center().justify_center()
            .child(svg("mods/workspace-chrome/plus.svg").size(10))))
        .when(!collapsed, el => el.child(svg("mods/workspace-chrome/plus.svg").size(12)).child("Open directory there"));
      if (!collapsed && rebuilt) { before += 1; return this.machineTarget([head], m, machineNames, t); }
      const cell = collapsed ? railCell : (el) => el;
      const guidance = !collapsed && login ? [v_flex().px(8).pb(6).gap(3).flex_none()
        .child(div().text_size(11 * FS).text_color(t.blocked).child("needs a login: run"))
        .child(h_flex().gap(5).items_center()
          .child(div().flex_1().min_w(0).truncate().tooltip(login).text_size(11 * FS).text_color(t.muted).child(login))
          .child(div().id(`machine-login-copy-${m}`).flex_none().px(5).py(2).rounded(4)
            .text_size(11 * FS).text_color(t.foreground).bg(t.raised).cursor_pointer().hover(s => s.bg(t.hover))
            .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(login); this.copiedLogin = login; cx.notify(); })
            .child(this.copiedLogin === login ? "Copied" : "Copy")))] : [];
      // The rail drops folded rows. The full list keeps them at height 0, so the fold can animate both ways.
      const under = collapsed
        ? (folded ? [] : mine.length ? mine.map(draw) : [loading(m) ? loadingRow(m) : cell(empty)])
        : mine.length ? mine.map((r) => this.dirBlock(r, t, folded))
        : [sliding(v_flex().id(`machine-none-${m ?? "local"}`), !folded, 28).child(loading(m) ? loadingRow(m) : empty)];
      const items = [cell(head), ...guidance, ...under];
      const first = folded ? -1 : mine.findIndex(r => r.w.active && !r.ag && !r.sub && !r.sh);
      if (first >= 0) this.activeAt = before + 1 + guidance.length + first;
      before += items.length;
      return this.machineTarget(items, m, machineNames, t, folded ? 1 + guidance.length : items.length);
    });
  }

  // After a checkout's name: "3 behind origin" when local main has fallen behind origin's.
  gitTail(g, t) {
    const n = g.base ? g.mainBehind : 0;
    return h_flex()
      .flex_1()
      .min_w(0)
      .justify_end()
      .text_size(11.5 * FS)
      .gap(6)
      .when(n > 0, (el) => el.child(div().flex_none().text_color(t.ansi3).tooltip(`${n} behind origin`).child(`${n} behind`)));
  }

  // The worktree an agent says it's in, when its provider tells.
  agentTreeEvidence(a) {
    const kind = ctxKind(a);
    if (sessionKind(kind)) return this.sessionTrees[a.address];
    if (kind === "agy") return this.cwdOverride[a.address];
    return null;
  }

  // Agents and plain terminals in pane order, each with the place it's in. A kept sub-agent
  // (one with a pane) shows under its parent, not again on its own: `kept` lists those.
  running() {
    const list = agents();
    this.listed = new Map(list.map((a) => [a.address, a.status]));
    const ps = panes();
    this.allTerms = recoverHelpers(terminals(), list, ps, this.sessionTrees);
    this.focusNow = focused();
    this.shownAgent = this.focusNow?.agent;
    const rootOf = new Map(); // sub-agent -> the listed agent it's drawn under
    for (const a of list) for (const s of agentTree(this.allTerms, a.address)) rootOf.set(s.t.address, a.address);
    for (const [k, root] of rootOf) {
      let top = root;
      for (const seen = new Set([k]); rootOf.has(top) && !seen.has(top); top = rootOf.get(top)) seen.add(top);
      rootOf.set(k, top);
    }
    const nested = rootOf;
    const cwds = new Map(this.allTerms.map((k) => [k.address, k.cwd]));
    const folderOf = new Map(spaces().map((s) => [s.id, s.folder]));
    const tabs = new Map(spaces().flatMap((s) => s.tabs ?? []).map((tab) => [tab.id, tab]));
    const perTab = new Map();
    for (const a of list) perTab.set(a.tab, (perTab.get(a.tab) ?? 0) + 1);
    const machineOf = new Map(spaces().map((s) => [s.id, s.machine ?? null]));
    const spaceOfTab = new Map(spaces().flatMap((s) => (s.tabs ?? []).map((tab) => [tab.id, s.id])));
    const agentOfPane = new Map(list.map((a) => [a.pane, a]));
    const keyOf = (space, cwd) => (cwd ? placeKey(machineOf.get(space), cwd) : null);
    const placeOf = (space, cwd) => placeKey(machineOf.get(space), cwd || folderOf.get(space));
    const items = [];
    const kept = [];
    const placed = new Set();
    // Pane order, so agents and plain terminals sit in the order their tabs and splits do.
    for (const p of ps) {
      if (!p.terminal) continue;
      if (nested.has(p.terminal)) {
        if (spaceOfTab.has(p.tab)) kept.push({ space: spaceOfTab.get(p.tab), root: nested.get(p.terminal) });
        continue;
      }
      const a = agentOfPane.get(p.pane);
      if (a) {
        placed.add(a.address);
        const evidence = this.agentTreeEvidence(a);
        const ovKey = evidence?.root && keyOf(a.space, evidence.root);
        const useOverride = ovKey && this.git[ovKey] !== null;
        a.gitKey = useOverride ? ovKey : keyOf(a.space, p.cwd);
        a.worktreeTip = worktreeTip(a.gitKey ? this.git[a.gitKey] : null, p.cwd, evidence, useOverride, ctxKind(a));
        a.label = agentLabel(a, tabs.get(a.tab), perTab.get(a.tab) > 1);
        a.cwd = p.cwd;
        a.reported = Boolean(useOverride);
        a.place = a.gitKey ?? placeOf(a.space, p.cwd);
        items.push(a);
        continue;
      }
      const space = spaceOfTab.get(p.tab);
      if (!space) continue;
      // A plain shell is called by its folder; a program in front (nvim, htop) keeps its name.
      const plain = Boolean(p.program?.shell);
      const label = p.name || (plain ? (p.cwd ? folderLabel(p.cwd, machineOf.get(space) ? null : home()) : "Terminal") : p.program?.name || p.title);
      items.push({ shell: true, space, tab: p.tab, pane: p.pane, address: p.terminal, program: p.program, focused: p.focused, label, cwd: p.cwd, status: null, place: placeOf(space, p.cwd) });
    }
    // Agents panes() didn't place.
    for (const a of list) {
      if (placed.has(a.address) || nested.has(a.address)) continue;
      a.label = agentLabel(a, tabs.get(a.tab), perTab.get(a.tab) > 1);
      a.place = placeOf(a.space, cwds.get(a.address));
      items.push(a);
    }
    const pinned = new Set(this.allTerms.filter((k) => k.labels?.["herdr.pinned"]).map((k) => k.address));
    this.readFocused(items);
    const unread = new Set(unreadList());
    for (const i of items) {
      i.pinned = Boolean(i.pinned) || pinned.has(i.address);
      withUnread(i, unread);
    }
    return { items, kept };
  }

  // A directory's items: pinned ones first, each group in the order dragged into place.
  arranged(d) {
    return arrangeItems(d.items, this.agOrder[d.id]);
  }

  // Moves agent/terminal `from` to where `to` is, within one directory, and remembers it.
  dropAgent(dir, from, to) {
    this.agOrder[dir] = moveTo(this.agShown.get(dir) ?? [], from, to);
    const ids = new Set(this.rowIds);
    for (const id of Object.keys(this.agOrder)) if (!ids.has(id)) delete this.agOrder[id];
    localStorage.setItem("agents.order", JSON.stringify(this.agOrder));
  }

  // Drag handling and the drop line for an agent or terminal row under directory `w`.
  draggable(el, w, address, t) {
    const p = this.agPressed;
    const list = this.agShown.get(w.id) ?? [];
    const fi = p && p.dir === w.id ? list.indexOf(p.address) : -1;
    const me = list.indexOf(address);
    const target = p && this.agOver === address && p.address !== address && fi >= 0;
    return el
      .relative()
      .when(p?.address === address && this.agOver !== null && this.agOver !== address, (el) => el.opacity(0.5))
      .when(target, (el) => el.child(div().absolute().left(0).right(0).h(2).bg(t.accent)
        .when(fi < me, (line) => line.bottom(0))
        .when(fi > me, (line) => line.top(0))))
      .on_mouse_down("left", () => {
        this.agPressed = { dir: w.id, address };
        this.agOver = address;
      })
      .on_mouse_move((_e, cx) => {
        if (!this.agPressed) return;
        const over = this.agPressed.dir === w.id ? address : null;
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
        if (from && from.dir === w.id && over === address && from.address !== address) this.dropAgent(w.id, from.address, address);
        cx.notify();
      });
  }

  // A directory's rows: agents (each followed by its sub-agents unless folded) and terminals.
  agentEntries(r) {
    const top = this.arranged(r.w);
    this.agShown.set(r.w.id, top.map((a) => a.address));
    return top.flatMap((a) => {
      if (a.shell) return [{ sh: a, w: r.w }];
      const subs = agentTree(this.allTerms, a.address);
      const entry = { ag: a, w: r.w, subs };
      if (this.agFolded.has(a.address)) return [entry];
      return [entry, ...subs.map((s) => ({ sub: s, w: r.w }))];
    });
  }

  agentRow({ ag: a, w, subs }, t) {
    const g = a.gitKey ? this.git[a.gitKey] : null;
    const pic = agentIcon(a, AGENT_ICON, t.foreground) ?? div().size(AGENT_ICON).flex_none();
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
      .child(div().flex_1().min_w(0).truncate().text_color(idle ? t.muted : t.foreground).child(a.label))
      .when(a.pinned, (el) => el.child(pinMark(t)))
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
      .pl(AGENT_PAD)
      .pr(8)
      .h(agentHeight(g))
      .py(2)
      .flex_none()
      .rounded(ROW_RADIUS)
      .text_size(12.5 * FS)
      .cursor_pointer()
      .when(sel, (s) => s.bg(t.selected))
      .when(!sel, (s) => s.hover((x) => x.bg(t.hover)))
      .tooltip(a.worktreeTip ?? "Worktree unknown · Terminal cwd unavailable")
      .on_mouse_down("right", () => this.rowMenu(a))
      .on_click(() => { markRead(a.address); run("pane.focus", { pane: a.pane }); })
      // The icon sits in a fixed-width slot so titles line up whichever icon it is.
      .child(h_flex().h_full().gap(AGENT_PAD).items_center()
        .child(h_flex().w(AGENT_ICON).flex_none().items_center().justify_center().child(pic))
        .child(v_flex().flex_1().min_w(0).justify_center()
          .child(line)
          .child(this.contextLine(a.address, t))
          .when(Boolean(g), (el) => el.child(this.gitLine(a.address, g, t)))));
  }

  // Under an agent's or sub-agent's name: its context gauge, model and effort.
  contextLine(address, t) {
    const model = modelLabel(this.models[address]);
    return h_flex().h(DETAIL_H).mt(-3).flex_none().gap(8).items_center()
      .child(this.ctxBadge(address, this.ctx[address], t))
      .when(Boolean(model), (el) => el.child(div().flex_1().min_w(0).truncate().font_family("Menlo").text_size(CTX_TEXT).text_color(t.ansi5).child(model)));
  }

  // Context gauge: a needle over a half circle for how full its context is, then
  // the tokens, all colored by ctxColor.
  ctxBadge(address, n, t) {
    const share = ctxShare(n);
    const c = ctxColor(t, n);
    const d = this.dial(share);
    const label = kTokens(n);
    const paint = (path, color) => globalThis.window.paint_path(path, color).absolute().top(0).left(0).size_full();
    return h_flex()
      .id(`ag-ctx-${address}`)
      .flex_none()
      .items_center()
      .gap(DETAIL_GAP)
      .tooltip(n == null ? "Context size not known yet" : `${n.toLocaleString()} tokens in context`)
      .child(h_flex().w(DETAIL_ICON).flex_none().justify_center().child(div().relative().flex_none().w(d.w).h(d.h).mb(2)
        .child(paint(d.track, n == null ? t.dim + "40" : c))
        .child(paint(d.needle, c))
        .child(div().absolute().left(d.cx - 1.5).top(d.cy - 1.5).size(3).rounded_full().bg(c))))
      .when(Boolean(label), (el) => el.child(div().font_family("Menlo").text_size(CTX_TEXT).text_color(c).child(label)));
  }

  // The dial's paths for a needle position, one of 41, made once each:
  // making paths on every draw fills the memory all mods share.
  dial(share) {
    const q = Math.round(share * 40);
    if (this.dials.has(q)) return this.dials.get(q);
    const R = 7, sw = 1.5, cx = R + sw / 2, cy = cx;
    const a = Math.PI - (q / 40) * Math.PI, r = R - 2.5;
    const d = {
      w: 2 * cx, h: cy + sw / 2, cx, cy,
      track: PathBuilder.stroke(sw).move_to(cx - R, cy).arc_to(R, R, 0, false, true, cx + R, cy).build(),
      needle: PathBuilder.stroke(sw).move_to(cx, cy).line_to(cx + r * Math.cos(a), cy - r * Math.sin(a)).build(),
    };
    this.dials.set(q, d);
    return d;
  }

  // A terminal with no agent in it: dimmer than an agent.
  shellRow({ sh, w }, t) {
    const pic = sh.program?.icon && !sh.program.shell
      ? agentIcon(sh, 14, t.muted)
      : svg("mods/workspace-chrome/terminal.svg").size(14).flex_none().text_color(t.dim);
    const f = this.focusNow;
    const sel = Boolean(f) && (f.pane ? f.pane === sh.pane : f.terminal === sh.address);
    return this.draggable(v_flex().id(`sh-${sh.address}`), w, sh.address, t)
      .pl(34)
      .pr(8)
      .h(26)
      .py(1)
      .flex_none()
      .rounded(ROW_RADIUS)
      .text_size(12.5 * FS)
      .cursor_pointer()
      .when(sel, (s) => s.bg(t.selected))
      .when(!sel, (s) => s.hover((x) => x.bg(t.hover)))
      .when(Boolean(sh.cwd), (s) => s.tooltip(sh.cwd))
      .on_mouse_down("right", () => this.rowMenu(sh))
      .on_click(() => { markRead(sh.address); run("pane.focus", { pane: sh.pane }); })
      .child(h_flex().h(24).flex_none().items_center().gap(8)
        .child(pic)
        .child(div().flex_1().min_w(0).truncate().text_color(sel || sh.unread ? t.foreground : t.muted).child(sh.label))
        .when(sh.pinned, (el) => el.child(pinMark(t)))
        .when(sh.unread, (el) => el.child(agentStatus(t, sh.status))));
  }

  // Under an agent: "⑂ feature-login · +120 −45" (diff vs local base),
  // omitting zero counts and hiding the suffix when both are 0.
  gitLine(id, g, t) {
    const d = g.drift;
    const hasDrift = Boolean(d && (d.added > 0 || d.removed > 0));
    return h_flex()
      .id(`ag-git-${id}`)
      .h(DETAIL_H)
      .flex_none()
      .gap(DETAIL_GAP)
      .items_center()
      .text_size(11 * FS)
      .text_color(t.dim)
      .child(h_flex().w(DETAIL_ICON).flex_none().justify_center()
        .child(svg("mods/workspace-chrome/branch.svg").size(14).flex_none().text_color(t.accent)))
      .child(div().min_w(0).flex_initial().truncate().text_size(11.5 * FS).font_medium().text_color(t.accent).child(g.branch ?? "detached"))
      .when(hasDrift, (el) => el.child(h_flex().flex_none().gap(4)
        .child(div().child("\u00b7"))
        .when(d.added > 0, (row) => row.child(div().text_color(t.ansi2).child(`+${d.added}`)))
        .when(d.removed > 0, (row) => row.child(div().text_color(t.ansi1).child(`\u2212${d.removed}`)))));
  }

  subRow({ sub: s }, t) {
    const k = s.t;
    const st = kidStatus(k, this.listed);
    const h = subHeight(k);
    const pic = agentIcon(k, h > 24 ? 18 : 13, t.foreground);
    const on = k.address === this.shownAgent;
    return h_flex()
      .id(`ag-sub-${k.address}`)
      .pl(40)
      .pr(8)
      .h(h)
      .flex_none()
      .rounded(ROW_RADIUS)
      .items_center()
      .text_size(12 * FS)
      .cursor_pointer()
      .hover((x) => x.bg(t.hover))
      .on_click(() => (this.listed.has(k.address) ? run("pane.focus", { terminal: k.address }) : run("terminal.peek", { terminal: k.address })))
      // A branch meets the middle of its row; one with more below it runs on down. Each piece
      // ends where the next starts: the color is see-through, so an overlap would show.
      .children(s.lines.map((l) => div().relative().w(9).h(h).mr(4).flex_none()
        .when(l === "├" || l === "│", (el) => el.child(div().absolute().left(0).top(-4).w(1.5).h(h).bg(t.input)))
        .when(l === "├", (el) => el.child(div().absolute().left(1.5).top(h / 2 - 1.5).w(7.5).h(1.5).bg(t.input)))
        .when(l === "└", (el) => el.child(div().absolute().left(0).top(-4).w(9).h(h / 2 + 4)
          .border_l(1.5).border_b(1.5).border_color(t.input).rounded_bl(6)))))
      .when(Boolean(pic), (el) => el.child(div().mr(8).child(pic)))
      .child(v_flex().flex_1().min_w(0).justify_center()
        .child(h_flex().h(24).flex_none().gap(8).items_center()
          .child(div().flex_1().min_w(0).truncate().text_color(on ? t.foreground : t.muted).child(k.name || k.template || k.program?.name || k.address))
          .child(agentStatus(t, st)))
        .when(h > 24, (el) => el.child(this.contextLine(k.address, t))));
  }

  // Every row under a directory has a fixed height, so the fold can animate to an exact size.
  kidHeight(k) {
    if (k.ag) return agentHeight(k.ag.gitKey && this.git[k.ag.gitKey]);
    return k.sub ? subHeight(k.sub.t) : 26;
  }

  // A directory's row, then what's under it in a box that slides open and shut.
  // The box stays drawn when folded (height 0) so the change can animate both ways.
  // `away` folds the whole block, row included: its computer is folded.
  dirBlock(r, t, away = false) {
    const open = !this.dirFolded.has(r.w.id);
    const full = r.children.reduce((sum, k) => sum + this.kidHeight(k), 0);
    const kids = r.children.map((k) => (k.ag ? this.agentRow(k, t) : k.sh ? this.shellRow(k, t) : this.subRow(k, t)));
    return sliding(v_flex().id(`dir-block-${r.w.id}`), !away, DIR_H + (open ? full : 0))
      .rounded(this.hovered === r.w.id ? ROW_RADIUS : 0)
      .when(this.hovered === r.w.id, (el) => el.bg(t.hover))
      .child(this.row(r, t))
      .child(sliding(v_flex().id(`dir-kids-${r.w.id}`), open, full).children(kids));
  }

  // A directory's chevron: folds away its agents and terminals. Folded, it
  // says how many, and the most urgent agent state shows beside it.
  foldControl(w, kids, t) {
    const folded = this.dirFolded.has(w.id);
    const loud = folded && (w.status === "blocked" || w.status === "done" || w.status === "working");
    return h_flex()
      .id(`dir-fold-${w.id}`)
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
      // Keep the press from starting a drag or folding the directory twice.
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_mouse_up("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => {
        cx.stop_propagation();
        folded ? this.dirFolded.delete(w.id) : this.dirFolded.add(w.id);
        localStorage.setItem("directories.folded", JSON.stringify([...this.dirFolded]));
        cx.notify();
      })
      .when(loud, (el) => el.child(agentStatus(t, w.status === "blocked" ? "blocked" : w.status)))
      .when(folded, (el) => el.child(String(kids)))
      .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(11).flex_none());
  }

  row({ w, i, g, kids = 0 }, t) {
    const fromIndex = this.pressed === null ? -1 : this.rowIds.indexOf(this.pressed);
    const label = folderLabel(w.dir, w.machine ? null : home());
    return this.lights(v_flex().id(`dir-${w.id}`), w.id)
      .relative()
      .px(8)
      .h(DIR_H)
      .flex_none()
      .justify_center()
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
        const over = this.pressed !== null && JSON.parse(this.pressed)[0] === w.machine ? w.id : null;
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
          this.dirOrder = moveTo(this.dirOrder, from, w.id);
          localStorage.setItem("directories.order", JSON.stringify(this.dirOrder.filter((id) => this.rowIds.includes(id))));
        } else if (from === w.id && kids > 0) {
          // A click folds or opens it; switching tabs is done from its agents.
          this.dirFolded.has(w.id) ? this.dirFolded.delete(w.id) : this.dirFolded.add(w.id);
          localStorage.setItem("directories.folded", JSON.stringify([...this.dirFolded]));
        } else if (from === w.id) this.open(w);
        cx.notify();
      })
      .on_mouse_down("right", () => this.menu(w))
      .child(
        h_flex()
          .gap(9)
          .items_center()
          .child(div().flex_initial().min_w(SIDE_MIN).truncate().text_color(t.foreground).tooltip(w.dir || "~").child(label))
          .child(g ? this.gitTail(g, t) : div().flex_1())
          .child(div().id(`launch-${w.id}`).flex_none().px(4).rounded(4).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
            .tooltip(`New terminal or agent in ${w.dir || "~"}`)
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_mouse_up("left", (_e, cx) => cx.stop_propagation())
            .on_click(() => {
              const active = spaces().find(s => s.active && w.spaces.has(s.id));
              openOverlay({ mod: "daily-driver-root-shell", kind: "popup", width: 220, height: 320,
                props: { launch: { folder: w.dir, machine: w.machine, space: active?.id ?? w.items[0].space } } });
            }).child("+"))
          .when(kids > 0, (el) => el.child(this.foldControl(w, kids, t))),
      );
  }

  // Shows something in it: what's in the shown space if it can, else the first.
  open(w) {
    const s = spaces().find((x) => x.active)?.id;
    const item = w.items.find((i) => i.space === s) ?? this.arranged(w)[0];
    if (item) run("pane.focus", { pane: item.pane });
    else run("space.select", { id: [...w.spaces][0] });
  }

  // On the rail: the first letters of its name. Not a number, which would read as Ctrl+1–9 (spaces).
  compact({ w }, t) {
    const label = folderLabel(w.dir, w.machine ? null : home());
    return railCell(h_flex()
      .id(`dir-${w.id}`)
      .relative()
      .w(RAIL_CELL)
      .h(26)
      .rounded(6)
      .justify_center()
      .items_center()
      .when(w.active, (el) => el.bg(t.selected))
      .when(!w.active, (el) => el.hover((s) => s.bg(t.hover)))
      .tooltip(w.dir || "~")
      .on_click(() => { if (!w.active) this.open(w); })
      .child(div().text_color(w.active ? t.foreground : t.muted).text_size(11 * FS).child(label.replace(/^\/[._-]*(?=.)/, "").slice(0, 2)))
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
    // Bring the active directory into view when it, or its place in the list, changes; a row already in view stays put.
    const active = this.activeId;
    if (active !== this.revealed || this.activeAt !== this.revealedAt) {
      this.revealed = active;
      this.revealedAt = this.activeAt;
      if (this.activeAt >= 0) this.scroll.scroll_to_item(this.activeAt);
    }
    return v_flex().size_full().min_h(0).bg(t.chrome).text_size(13 * FS)
      // Let go anywhere but on a row (over a terminal, outside the window): the drag is over.
      // A drop is handled before the next move, so it isn't lost.
      .on_window_mouse_move((e, cx) => {
        if (e.pressed_button === "left") return;
        if (this.pressed === null && this.agPressed === null && this.machinePressed === undefined) return;
        this.pressed = this.over = this.agPressed = this.agOver = null;
        this.machinePressed = this.machineOver = undefined;
        cx.notify();
      })
      .child(h_flex().h(31).pl(16).pr(10).items_center().justify_between().text_size(11.5 * FS).text_color(t.dim)
        .when(collapsed, el => el.pl(0).pr(0).justify_center())
        .when(!collapsed, el => el.child("Directories"))
        .child(div().id("space-new").size(26).flex_none().flex().items_center().justify_center().rounded(6).hover(s => s.bg(t.hover).text_color(t.foreground))
          .on_click(() => run("mod.open", { name: "daily-driver-new-space" })).child(svg("mods/workspace-chrome/folder-plus.svg").size(14))))
      .child(v_flex().flex_1().min_h(0).px(collapsed ? 0 : 8).pb(14).overflow_y_scrollbar().mode("always").track_scroll(this.scroll)
        // A block above (another mod's) growing, or the window resizing, shrinks this list and can push the active directory out.
        .on_size_change((_size, cx) => { if (this.activeAt >= 0) { this.scroll.scroll_to_item(this.activeAt); cx.notify(); } })
        .on_mouse_up("left", (_e, cx) => { this.pressed = null; this.agPressed = null; this.agOver = null; this.machinePressed = this.machineOver = undefined; cx.notify(); })
        .children(list));
  }
}
