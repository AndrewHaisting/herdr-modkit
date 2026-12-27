// Slack-style sidebar navigation: stepping through visible rows (Option+Up/Down)
// and jumping to agents that need attention (Option+Shift+Up/Down).

export function needsAttention(item) {
  return Boolean(item) && !item.shell && (item.status === "blocked" || item.status === "done");
}

export function isFocusedItem(item, focus) {
  if (!item || !focus) return false;
  if (focus.pane) return item.pane === focus.pane;
  if (item.shell) return focus.terminal === item.address;
  return focus.agent ? focus.agent === item.address : focus.tab === item.tab;
}

// Picks the next/previous sidebar item to focus, wrapping at the ends; null when there is
// no other one to go to.
// - rows: ordered [{ dirId, machine, items }] in visual top-to-bottom order
// - direction: "next" | "prev"
// - attentionOnly: when true, searches all rows (including folded directories/machines)
//   for items where needsAttention(item) is true; when false, steps through visible rows only.
// A focused item that is folded away still marks where the search starts.
export function pickSidebarTarget({
  rows,
  focus = null,
  direction = "next",
  attentionOnly = false,
  foldedDirs = new Set(),
  foldedMachines = new Set(),
}) {
  const entries = [];
  for (const row of rows ?? []) {
    const machine = row.machine ?? null;
    const unfoldMachine = foldedMachines.has(machine);
    const unfoldDir = foldedDirs.has(row.dirId);
    for (const item of row.items ?? []) {
      entries.push({ item, dirId: row.dirId, machine, unfoldDir, unfoldMachine });
    }
  }

  const n = entries.length;
  const step = direction === "prev" ? -1 : 1;
  const current = entries.findIndex((e) => isFocusedItem(e.item, focus));
  const start = current !== -1 ? current : step > 0 ? -1 : n;
  for (let offset = 1; offset <= n; offset++) {
    const i = (start + offset * step + n) % n;
    if (i === current) continue;
    const e = entries[i];
    if (attentionOnly ? needsAttention(e.item) : !(e.unfoldDir || e.unfoldMachine)) return e;
  }
  return null;
}
