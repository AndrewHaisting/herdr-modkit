// Cmd-click (Ctrl-click) on a Markdown file or an OpenSpec change folder in a
// terminal opens it in a viewer pane beside that terminal. If the tab already
// has a viewer, that one switches to the new file instead.
import { run, panes, setShared } from "herdr";
import { changeDirOf } from "./parse.js";

const MOD = "cellar-openspec-gui";

export async function handleLink({ link, source }) {
  if (link.kind !== "file" || !link.path) return "pass";
  const path = link.path.replace(/\/+$/, "");
  const target = {
    path,
    change: changeDirOf(path),
    terminal: source.terminal,
    tab: source.tab,
    line: link.line ?? null,
  };

  const open = panes().find((p) => p.mod === MOD && p.tab === source.tab);
  if (open) {
    setShared(`${MOD}.request`, { ...target, nonce: `${Date.now()}-${Math.random()}` });
    run(`${MOD}.open`);
    return "handled";
  }
  if (source.pane) {
    run("pane.split", { direction: "right", pane: source.pane, mod: MOD, props: target });
  } else {
    run("tab.new", { mod: MOD, props: target });
  }
  return "handled";
}
