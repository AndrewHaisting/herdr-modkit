// Cmd+Shift+T (keys.json: "mod.open:fork-session").
// If the focused terminal runs Claude Code or Codex, opens a new tab that
// forks its conversation (claude --resume <id> --fork-session / codex fork <id>).
// Anything else: a plain new tab, as Cmd+Shift+T did before.
// It closes itself as soon as the new tab is started.

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { hc, exec, readTextFile, home, focused, spaces, run, props, closeOverlay, notify, theme, checking } from "herdr";

async function forkArgv(fg, on) {
  const prog = (fg.argv?.[0] ?? "").split("/").pop();
  if (prog === "claude") {
    // Claude Code writes ~/.claude/sessions/<pid>.json with its live sessionId.
    const text = await readTextFile(`${home()}/.claude/sessions/${fg.pid}.json`, { on });
    const id = text && JSON.parse(text).sessionId;
    if (!id) throw new Error("Couldn't find this Claude session's ID.");
    return ["claude", "--resume", id, "--fork-session"];
  }
  if (prog === "codex") {
    // Codex writes ~/.codex/sessions/**/rollout-<time>-<uuid>.jsonl; find the one it has open.
    const r = await exec("lsof", ["-p", String(fg.pid), "-Fn"], { on });
    const m = r.stdout.match(/rollout-[^\n]*?([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl/);
    if (!m) throw new Error("Couldn't find this Codex session's ID (send it a message first).");
    return ["codex", "fork", m[1]];
  }
  return null;
}

export default class ForkSession extends View {
  init(_props, cx) {
    if (checking()) return;
    const f = focused();
    cx.spawn(async () => {
      const close = () => closeOverlay(props()?.overlay);
      try {
        const t = f?.terminal;
        const space = spaces().find((s) => s.id === f?.space);
        const on = space?.machine ?? null;
        if (!t) { close(); run("tab.new", {}); return; }
        const info = JSON.parse((await hc(["get", t, "--json"])).stdout);
        const fg = info.foreground ?? {};
        const argv = await forkArgv(fg, on);
        close();
        if (!argv) { run("tab.new", {}); return; }
        const title = (info.title || "").trim();
        run("tab.new", { argv, folder: fg.cwd ?? info.cwd, name: title ? `${title} (fork)`.slice(0, 60) : "fork" });
      } catch (e) {
        close();
        notify({ title: "Couldn't fork session", body: String(e?.message ?? e), level: "error" });
      }
    });
  }

  render() {
    const t = theme();
    return h_flex().size_full().items_center().justify_center().bg(t.popover).text_color(t.muted).text_size(13).child(div().child("Forking session…"));
  }
}
