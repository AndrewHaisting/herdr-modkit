// Right-click menu for an agent or terminal row in daily-driver-sidebar, opened as a popup with
// props { target: { pane, terminal, pinned, unread, status } }. Also the layout's terminal_menu,
// for right-clicks inside a terminal: Herdr opens it with { tab: "pane", target: { pane, terminal } }.
// ↑/↓ move, Enter runs, Esc closes. Nothing is highlighted until the pointer or a key picks an item.

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { run, props, keys, window, closeOverlay, openOverlay, panes, theme, shared, setShared, spaces, terminals } from "herdr";
import { closeRequest } from "./closing.js";
import { menuItems, setUnread, shortcut, terminalMenuItems, UNREAD } from "./items.js";

export default class RowMenu extends View {
  init(_props, cx) {
    this.at = -1;
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  choose(item) {
    const target = props()?.target;
    closeOverlay(props()?.overlay);
    if (!item || !target) return;
    if (item.unread !== undefined) {
      const live = new Set(terminals().filter((k) => k.state === "live").map((k) => k.address));
      setShared(UNREAD, setUnread(shared(UNREAD), target.terminal, item.unread, live));
    } else if (item.close) {
      const request = closeRequest({ scope: "pane", pane: target.pane, panes: panes(), terminals: terminals(), spaces: spaces() });
      if (request?.confirm) openOverlay({ mod: "confirm", kind: "dialog", width: 400, height: 170, props: request.confirm });
      else if (request) run(request.command.name, request.command.args);
    } else run(item.command, item.args);
  }

  render() {
    const t = theme();
    const p = props();
    const inside = p?.tab === "pane";
    const list = inside ? terminalMenuItems(p.target, { panes: panes(), terminals: terminals() }) : menuItems(p?.target);
    const hint = (item) => (inside ? shortcut(item, keys(), shared("layout"), window()?.platform === "macos") : "");
    return v_flex()
      .id("row-menu")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(5)
      .bg(t.popover)
      .text_size(12.8)
      .on_key_down((e, cx) => {
        if (e.key === "down") this.at = (this.at + 1) % list.length;
        else if (e.key === "up") this.at = (this.at < 1 ? list.length : this.at) - 1;
        else if (e.key === "enter") { if (list[this.at]) this.choose(list[this.at]); }
        else if (e.key === "escape") closeOverlay(props()?.overlay);
        else return;
        cx.notify();
      })
      .children(list.map((item, i) => v_flex()
        .when(Boolean(item.divider), (el) => el.child(div().mx(7).my(4).h(1).bg(t.border)))
        .child(h_flex()
          .id(`row-menu-${i}`)
          .h(31)
          .px(8)
          .gap(9)
          .rounded(7)
          .items_center()
          .text_color(t.foreground)
          .when(i === this.at, (el) => el.bg(t.selected))
          .on_hover((over, cx) => {
            if (over) this.at = i;
            else if (this.at === i) this.at = -1;
            cx.notify();
          })
          .on_click(() => this.choose(item))
          // Mark unread shows the dot it puts on the row.
          .child(item.icon ? svg(`mods/workspace-chrome/${item.icon}.svg`).size(14).flex_none().text_color(t.muted)
            : div().size(7).mx(3.5).flex_none().rounded(4).bg(t.done ?? t.dim))
          .child(div().flex_1().child(item.label))
          .child(div().text_size(11).text_color(t.dim).child(hint(item))))));
  }
}
