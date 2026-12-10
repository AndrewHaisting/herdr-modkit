// Cmd-click (Ctrl-click) on a Markdown file or an OpenSpec change folder in a
// terminal opens it in a viewer pane beside that terminal. If the tab already
// has a viewer, or the layout's OpenSpec panel is showing, that one switches
// to the new file instead.
import { run, panes, setShared, layout } from "herdr";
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

  const request = (to) => {
    setShared(`${MOD}.request`, { ...target, to, nonce: `${Date.now()}-${Math.random()}` });
    run(`${MOD}.open`);
    return "handled";
  };
  if (panes().some((p) => p.mod === MOD && p.tab === source.tab)) return request("pane");
  if (panelShowing(layout())) return request("panel");
  if (source.pane) {
    run("pane.split", { direction: "right", pane: source.pane, mod: MOD, props: target });
  } else {
    run("tab.new", { mod: MOD, props: target });
  }
  return "handled";
}

/** Whether the layout shows the viewer as a panel ({panel: true}) right now. */
function panelShowing(node) {
  if (!node || node.hidden) return false;
  if (node.content?.mod === MOD && node.content?.props?.panel) return true;
  const kids = node.children ?? [];
  if (node.type === "stack") return panelShowing(kids.find((c) => c.id === node.active));
  return kids.some(panelShowing);
}
