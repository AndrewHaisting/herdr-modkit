// New space (Cmd+N and the sidebar's +): asks for a folder, which becomes the
// space's root (where Cmd+T opens), and names the space after it.
// props.local: make it on this computer even if a remote space is focused.

import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { pickFolder, spaces, focused, run, props, closeOverlay, notify, theme, checking } from "herdr";

export default class NewSpace extends View {
  init(_props, cx) {
    if (checking()) return;
    const remote = !props()?.local && spaces().find((s) => s.id === focused()?.space)?.machine;
    cx.spawn(async () => {
      const close = () => closeOverlay(props()?.overlay);
      try {
        // The system picker only browses this computer.
        if (remote) { close(); run("space.new", { machine: remote }); return; }
        const folder = await pickFolder({ prompt: "Create space" });
        close();
        if (!folder) return;
        const name = folder.replace(/\/+$/, "").split("/").pop();
        run("space.new", { folder, machine: "", ...(name ? { name } : {}) });
      } catch (e) {
        close();
        notify({ title: "Couldn't create space", body: String(e?.message ?? e), level: "error" });
      }
    });
  }

  render() {
    const t = theme();
    return h_flex().size_full().items_center().justify_center().bg(t.popover).text_color(t.muted).text_size(13).child(div().child("Choose the space's folder…"));
  }
}
