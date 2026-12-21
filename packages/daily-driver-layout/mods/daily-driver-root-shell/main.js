// Cmd+T (keys.json: "mod.open:daily-driver-root-shell").
// New tab with a plain shell in the space's folder (its root, set when the
// space is created). It closes itself as soon as the new tab is started.

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { spaces, focused, run, props, closeOverlay, theme, checking } from "herdr";

export default class RootShell extends View {
  init(_props, cx) {
    if (checking()) return;
    const space = spaces().find((s) => s.id === focused()?.space) ?? spaces().find((s) => s.active);
    cx.spawn(async () => {
      closeOverlay(props()?.overlay);
      run("tab.new", space?.folder ? { folder: space.folder } : {});
    });
  }

  render() {
    const t = theme();
    return h_flex().size_full().items_center().justify_center().bg(t.popover).text_color(t.muted).text_size(13).child(div().child("Opening terminal…"));
  }
}
