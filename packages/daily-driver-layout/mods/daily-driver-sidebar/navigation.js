// Slack-style sidebar navigation: stepping through visible rows (Option+Up/Down)
// and jumping to rows that need attention (Option+Shift+Up/Down).

export function needsAttention(item) {
  return Boolean(item) && (item.status === "blocked" || item.status === "done");
}

// An idle agent or a terminal marked unread looks like one that just finished, so its row, its
// folded directory and the attention shortcuts all treat it that way. Louder states stay.
export function withUnread(item, unread) {
  item.unread = unread.has(item.address);
  if (item.unread && (!item.status || item.status === "idle")) item.status = "done";
  return item;
}

export function isFocusedItem(item, focus) {
  if (!item || !focus) return false;
  if (focus.pane) return item.pane === focus.pane;
  if (item.shell) return focus.terminal === item.address;
  return focus.agent ? focus.agent === item.address : focus.tab === item.tab;
}

// The item whose terminal is really in front of the person, or null: what a pane shows for now
// (terminal.show) counts, sharing a tab with the focus doesn't.
export function lookedAt(items, focus) {
  const address = focus?.shown ?? focus?.terminal ?? focus?.agent;
  return (address && items.find((i) => i.address === address)) || null;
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
  hasMachineHeaders = true,
}) {
  const entries = [];
  for (const row of rows ?? []) {
    const machine = row.machine ?? null;
    // The local-only rail shows every directory even when the wide sidebar is folded.
    const unfoldMachine = hasMachineHeaders && foldedMachines.has(machine);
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
