// Closing a pinned agent or terminal asks first. Pure, so test/ can run it.
// Mods can't import from each other: daily-driver-pane and daily-driver-row-menu have the same copy.

// The terminals that end when `addresses` do: themselves and the live ones they started, except
// those known to outlive their parent.
function ending(addresses, terminals) {
  const out = new Set(addresses);
  for (const address of out) {
    for (const k of terminals) {
      if (k.parent === address && k.state !== "finished" && k.die_with_parent !== false) out.add(k.address);
    }
  }
  return out;
}

// Each visible header receives the same shortcut. Never guess when focus is elsewhere.
export function shouldClosePane(command, pane, focus) {
  // Linked installs update the mod on git pull but keep the previous Cmd+W binding.
  const close = command === "close-pane" || command === "close-tab";
  return close && Boolean(pane) && focus?.pane === pane;
}

export function closeRequest({ pane, panes, terminals }) {
  const own = panes.find((p) => p.pane === pane);
  if (!own) return null;
  // Keep confirmation scoped to this pane even if a new split opens while we ask.
  const command = { name: "pane.close", args: { pane } };
  const ends = ending(own.terminal ? [own.terminal] : [], terminals);
  const pinned = terminals.filter((k) => ends.has(k.address) && k.labels?.["herdr.pinned"]);
  if (!pinned.length) return { command, confirm: null };

  const [k] = pinned;
  const at = panes.find((p) => p.terminal === k.address);
  const name = at?.name || at?.title || k.name || k.address;
  const detail = pinned.length > 1 ? "Closing this pane also ends pinned terminals."
    : k.address === own.terminal ? `"${name}" is pinned. Closing this pane ends its terminal.`
    : `"${name}" is pinned and ends with the terminal that started it.`;
  return {
    command,
    confirm: {
      title: pinned.length > 1 ? `Close ${pinned.length} pinned terminals?` : "Close pinned terminal?",
      detail,
      command,
    },
  };
}
