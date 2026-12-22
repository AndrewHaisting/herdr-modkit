// Cmd+T (keys.json: "mod.open:daily-driver-root-shell").
// New tab with a plain shell at the root of the directory the focused terminal is listed
// under in the sidebar: the worktree its agent reported, else its checkout's top, else its
// folder. It closes itself as soon as the new tab is started.

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, focused, run, exec, shared, props, closeOverlay, theme, checking } from "herdr";

async function directory(at, space) {
  if (!at?.cwd) return space?.folder;
  // Published by daily-driver-sidebar; only good while the terminal is where it was then.
  const reported = shared("daily-driver.agent-directories")?.[at.terminal];
  if (reported?.dir && reported.cwd === at.cwd) return reported.dir;
  try {
    const r = await exec("git", ["rev-parse", "--path-format=absolute", "--show-toplevel"], { cwd: at.cwd, on: space?.machine ?? null, timeout: 3000 });
    if (r.code === 0) return r.stdout.replace(/\n$/, "") || at.cwd;
  } catch {}
  return at.cwd;
}

export default class RootShell extends View {
  init(_props, cx) {
    if (checking()) return;
    const at = focused();
    const space = spaces().find((s) => s.id === at?.space) ?? spaces().find((s) => s.active);
    cx.spawn(async () => {
      const folder = await directory(at, space);
      closeOverlay(props()?.overlay);
      run("tab.new", folder ? { folder } : {});
    });
  }

  render() {
    const t = theme();
    return h_flex().size_full().items_center().justify_center().bg(t.popover).text_color(t.muted).text_size(13).child(div().child("Opening terminal…"));
  }
}
