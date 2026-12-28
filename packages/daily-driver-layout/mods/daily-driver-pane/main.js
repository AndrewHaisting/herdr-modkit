// Split panes share the tab title but keep their own sidebar icons.
import { paneTitle } from "./title.js";
import { closeRequest, closingPane } from "./closing.js";
import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { window, settings, spaces, panes, props, run, theme, home, layout, terminals, focused, nextCommand, openOverlay, checking } from "herdr";

// Match the first visible tab frame, including the active child of a stack.
function paneFrame(node) {
  if (!node || node.hidden) return null;
  if (node.content?.tab && node.content.pane) return node.content.pane;
  let children = node.children ?? [];
  if (node.type === "stack") {
    const visible = children.filter(child => !child.hidden);
    children = [visible.find(child => child.id === node.active) ?? visible[0]];
  }
  for (const child of children) {
    const frame = paneFrame(child);
    if (frame) return frame;
  }
  return null;
}

// Keep these rules in sync with daily-driver-sidebar.
function ctxKind(a) {
  const name = `${a.app ?? a.report?.app ?? ""} ${a.program?.key ?? ""} ${a.program?.name ?? ""}`;
  if (/opencode/i.test(name) || a.program?.icon?.endsWith("/opencode.svg")) return "opencode";
  if (/codex/i.test(name)) return "codex";
  if (/claude/i.test(name)) return "claude";
  if (/antigravity|\bagy\b/i.test(name)) return "agy";
  return null;
}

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

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

export default class Pane extends View {
  init(_props, cx) {
    this.hovered = false;
    if (checking()) return;
    // Cmd+W and Cmd+Shift+W (keys.json). Here and not in the sidebar, which can be hidden.
    cx.spawn(async () => {
      for (;;) {
        const scope = { "close-tab": "tab", "close-pane": "pane" }[await nextCommand()];
        const pane = props()?.pane;
        const activeTab = spaces().find((s) => s.active)?.tabs?.find((c) => c.active)?.id;
        if (scope && pane && closingPane({ scope, panes: panes(), focus: focused(), activeTab }) === pane) this.close(scope, pane);
      }
    });
  }

  // Closes a pane or its whole tab, asking first when something in it is pinned.
  close(scope, pane) {
    const request = closeRequest({ scope, pane, panes: panes(), terminals: terminals(), spaces: spaces() });
    if (request?.confirm) openOverlay({ mod: "confirm", kind: "dialog", width: 400, height: 170, props: request.confirm });
    else if (request) run(request.command.name, request.command.args);
  }

  me() {
    return panes().find((p) => p.pane === props()?.pane);
  }

  button(t, id, icon, command, args) {
    return div()
      .id(id)
      .p(3)
      .rounded(4)
      .text_color(t.dim)
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        if (command === "pane.close") this.close("pane", args.pane);
        else run(command, args);
      })
      .child(svg(icon.startsWith("mods/") ? icon : `mods/pane/${icon}.svg`).size(14));
  }

  render(cx) {
    const t = theme();
    const p = this.me();
    if (!p) return div();
    const tab = spaces().flatMap(s => s.tabs ?? []).find(c => c.id === p.tab);
    const siblings = panes().filter(other => other.tab === p.tab);
    const lead = siblings.find(other => other.program?.agent) ?? siblings[0] ?? p;
    const name = paneTitle(tab ?? {}, lead, p);
    const root = layout(), w = window();
    const sidebar = root?.children?.find(node => node.id === "sidebar");
    const width = sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0;
    const padding = w?.platform === "macos" && !w.fullscreen && root?.traffic_lights
      ? Math.max(10, (root.traffic_lights[0] + 64) / settings().zoom - width) : 10;
    // Keep one set of window controls accessible on hidden or saved narrow rails.
    const controls = w?.buttons && width < 136 && (p.zoomed || siblings[0]?.pane === p.pane);
    const control = (action, icon) => this.button(t, "window-" + action,
      "mods/daily-driver-chrome/win-" + icon + ".svg", "window." + action);
    const pic = p.program?.agent
      ? agentIcon(p, 17, t.foreground)
      : p.program?.icon && !p.program.shell
        ? agentIcon(p, 14, t.muted)
        : svg("mods/workspace-chrome/terminal.svg").size(14).flex_none().text_color(t.dim);
    const st = p.status;
    const pane = p.pane;
    const bottom = paneFrame(root)?.header?.position === "bottom";
    return h_flex()
      .id(`pane-head-${pane}`)
      .size_full()
      .pl(padding).pr(10)
      .gap(8)
      .items_center()
      .bg(t.background)
      .when(bottom, el => el.border_t(1))
      .when(!bottom, el => el.border_b(1))
      .border_color(t.border)
      .text_size(12)
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .when(Boolean(pic), (el) => el.child(pic))
      .child(div().min_w(0).truncate().max_w(260).font_medium().text_color(t.foreground).child(name))
      .child(div().flex_1().truncate().text_color(t.dim).child(folder(p.cwd)))
      .when(st === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
      .when(st === "blocked", el => el.child(div().flex_none().px(6).h(18).flex().items_center().rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).child("Needs you")))
      .when(st === "done", el => el.child(div().size(7).flex_none().rounded(4).bg(t.done)))
      .when(this.hovered, el => el
        .child(this.button(t, `ph-r-${pane}`, "split-right", "pane.split", { direction: "right", pane }))
        .child(this.button(t, `ph-d-${pane}`, "split-down", "pane.split", { direction: "down", pane }))
        .child(this.button(t, `ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", "pane.zoom", { pane }))
        .child(this.button(t, `ph-x-${pane}`, "close", "pane.close", { pane })))
      .when(controls, el => el
        .child(control("minimize", "min"))
        .child(control("maximize", w.maximized ? "restore" : "max"))
        .child(control("close", "close")));
  }
}
