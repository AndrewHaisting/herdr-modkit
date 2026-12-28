// What the menus offer. Pure, so test/ can run it.

// Shared state: addresses of the terminals marked unread. daily-driver-sidebar shows and clears them.
export const UNREAD = "daily-driver.unread";

// `live`: the terminals there are now. Closed local ones drop out; another machine's may only be away.
export const setUnread = (list, address, unread, live) => {
  const rest = (Array.isArray(list) ? list : []).filter((a) => a !== address && (a.includes("/") || live.has(a)));
  return unread ? [...rest, address] : rest;
};

const closeItem = (label, key) => ({ label, icon: "x", close: true, divider: true, key });

// Inside a terminal: Herdr's own menu (mods/menu, its "pane" items), except that closing goes
// through closing.js. `key` is the shortcut's action where it isn't the command itself.
export function terminalMenuItems({ pane, terminal } = {}, { panes, terminals }) {
  const term = terminals.find((k) => k.address === terminal);
  const parent = term?.parent && terminals.find((k) => k.address === term.parent);
  const toProgram = term?.labels?.["herdr.right-click"] === "program";
  // A terminal shown outside a tab has no pane to rename, split, zoom or close.
  const inTab = panes.some((p) => p.pane === pane);
  return [
    ...(inTab ? [
      { label: "Rename", icon: "square-pen", command: "pane.rename", args: { pane } },
      { label: "Split right", icon: "panel-right", command: "pane.split", args: { direction: "right", pane } },
      { label: "Split down", icon: "panel-bottom", command: "pane.split", args: { direction: "down", pane } },
      { label: "Zoom", icon: "square", command: "pane.zoom", args: { pane } },
    ] : []),
    ...(term ? [{
      label: toProgram ? "Use Herdr right-click menu" : "Send right-clicks to pane", icon: "terminal",
      command: "terminal.right_click", args: { terminal, to: toProgram ? "menu" : "program" },
    }] : []),
    ...(parent ? [{ label: `Send back to ${parent.name || parent.address}`, icon: "terminal", command: "terminal.park", args: { terminal } }] : []),
    ...(inTab ? [closeItem("Close pane", "daily-driver-pane.close-pane")] : []),
  ];
}

const MODIFIERS = [["ctrl", "⌃", "Ctrl "], ["alt", "⌥", "Alt "], ["shift", "⇧", "⇧ "], ["cmd", "⌘", "Super "]];

// The shortcut bound to an item, for the hint on its right; the layout's own bindings win.
export function shortcut({ command, args, key }, bindings, layout, mac) {
  const actions = [key ?? command, ...(args?.direction ? [`${command}:${args.direction}`] : [])];
  const bound = [`layout:${layout}`, "global"]
    .map((section) => bindings.find((b) => b.section === section && actions.includes(b.action))).find(Boolean)?.keys;
  if (!bound) return "";
  const parts = bound.split("-");
  const last = parts.pop() || "-";
  const held = parts.map((p) => (p === "super" || p === "win" ? "cmd" : p === "secondary" ? (mac ? "cmd" : "ctrl") : p));
  return MODIFIERS.filter(([name]) => held.includes(name)).map(([, sign, word]) => (mac ? sign : word)).join("")
    + last[0].toUpperCase() + last.slice(1);
}

export function menuItems(target) {
  const { pane, terminal, pinned = false, unread = false, status = null } = target ?? {};
  // Working, blocked and finished agents already have a mark of their own.
  const quiet = !status || status === "idle";
  return [
    { label: pinned ? "Unpin" : "Pin", icon: pinned ? "pin-off" : "pin", command: "terminal.pin", args: { terminal, pinned: !pinned } },
    ...(unread ? [{ label: "Mark read", icon: "check", unread: false }]
      : quiet ? [{ label: "Mark unread", unread: true }] : []),
    { label: "Rename", icon: "square-pen", command: "pane.rename", args: { pane } },
    closeItem("Close"),
  ];
}
