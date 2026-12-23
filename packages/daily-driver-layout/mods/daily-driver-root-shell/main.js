// Cmd+T (keys.json: "mod.open:daily-driver-root-shell").
import { View, div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { knownAgents, spaces, focused, run, exec, shared, props, closeOverlay, theme, checking } from "herdr";

async function directory(at, space) {
  if (!at?.cwd) return space?.folder;
  // Published by daily-driver-sidebar; only good while the terminal is where it was then.
  const reported = shared("daily-driver.agent-directories")?.[at.terminal];
  const cwd = reported?.dir && reported.cwd === at.cwd ? reported.dir : at.cwd;
  try {
    const r = await exec("git", ["worktree", "list", "--porcelain", "-z"], { cwd, on: space?.machine ?? null, timeout: 3000 });
    // Git lists the main checkout first. NUL delimiters preserve unusual paths.
    const [first, state] = r.stdout.split("\0", 2);
    if (r.code === 0 && first.startsWith("worktree ") && state !== "bare") return first.slice(9);
  } catch {}
  return cwd;
}

export default class RootShell extends View {
  init(_props, cx) {
    if (checking()) return;
    this.launch = props()?.launch;
    if (this.launch) {
      cx.spawn(async () => {
        try {
          const agents = await knownAgents({ on: this.launch.machine ?? undefined });
          this.agents = agents.filter(a => a.installed);
        } catch { this.failed = true; }
        cx.notify();
      });
      return;
    }
    const at = focused();
    const space = spaces().find((s) => s.id === at?.space) ?? spaces().find((s) => s.active);
    cx.spawn(async () => {
      const folder = await directory(at, space);
      closeOverlay(props()?.overlay);
      run("tab.new", { space: space?.id, folder });
    });
  }

  render() {
    const t = theme();
    if (this.launch) {
      const { space, folder } = this.launch;
      const row = (key, name, argv) => h_flex().id(key).h(31).flex_none().items_center().rounded(6).px(9)
        .hover(s => s.bg(t.selected)).on_click(() => {
          closeOverlay(props().overlay);
          run("tab.new", { space, folder, argv });
        }).child(name);
      return v_flex().id("launch").w_full().max_h(310).overflow_y_scrollbar().bg(t.popover).p(5).text_size(13).text_color(t.foreground)
        .child(row("shell", "Terminal"))
        .children((this.agents ?? []).map(a => row(a.key, a.name, a.run)))
        .when(!this.agents?.length, el => el.child(div().p(8).text_color(t.dim).child(
          this.failed ? "Could not check agents" : this.agents ? "No installed agents" : "Checking agents…")));
    }
    return h_flex().size_full().items_center().justify_center().bg(t.popover).text_color(t.muted).text_size(13).child(div().child("Opening terminal…"));
  }
}
