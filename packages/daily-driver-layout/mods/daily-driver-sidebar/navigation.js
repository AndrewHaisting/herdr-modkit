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

// Picks the next/previous sidebar item to focus.
// - rows: ordered [{ dirId, machine, items }] in visual top-to-bottom order
// - direction: "next" | "prev"
// - attentionOnly: when true, searches all rows (including folded directories/machines)
//   for items where needsAttention(item) is true; when false, steps through visible rows only.
export function pickSidebarTarget({
  rows,
  focus = null,
  direction = "next",
  attentionOnly = false,
  foldedDirs = new Set(),
  foldedMachines = new Set(),
}) {
  const step = direction === "prev" ? -1 : 1;
  const entries = [];
  for (const row of rows ?? []) {
    const machine = row.machine ?? null;
    const machineFolded = foldedMachines.has(machine);
    const dirFolded = foldedDirs.has(row.dirId);
    if (!attentionOnly && (machineFolded || dirFolded)) continue;
    for (const item of row.items ?? []) {
      entries.push({ item, dirId: row.dirId, machine, unfoldDir: dirFolded, unfoldMachine: machineFolded });
    }
  }
  if (!entries.length) return null;

  const current = entries.findIndex((e) => isFocusedItem(e.item, focus));

  if (!attentionOnly) {
    const targetIndex = current === -1
      ? (step > 0 ? 0 : entries.length - 1)
      : (current + step + entries.length) % entries.length;
    if (targetIndex === current) return null;
    return entries[targetIndex];
  }

  const start = current === -1
    ? (step > 0 ? 0 : entries.length - 1)
    : (current + step + entries.length) % entries.length;

  for (let offset = 0; offset < entries.length; offset++) {
    const idx = (start + offset * step + entries.length * 2) % entries.length;
    if (idx === current) continue;
    if (needsAttention(entries[idx].item)) return entries[idx];
  }
  return null;
}
