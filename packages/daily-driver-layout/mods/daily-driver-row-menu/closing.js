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

// What closing should do: { command, confirm }, confirm being the question's props or null; null
// when there's nothing to close.
// - scope: "pane", or "tab" for everything in the pane's tab
// - panes, terminals, spaces: Herdr's lists. A pin is a label on the terminal.
export function closeRequest({ scope, pane, panes, terminals, spaces = [] }) {
  const own = panes.find((p) => p.pane === pane);
  if (!own) return null;
  const inTab = (tab) => panes.filter((p) => p.tab === tab);
  const closing = scope === "tab" ? inTab(own.tab) : [own];
  const direct = new Set(closing.map((p) => p.terminal).filter(Boolean));
  const ends = ending(direct, terminals);
  const pinned = terminals.filter((k) => ends.has(k.address) && k.labels?.["herdr.pinned"]);
  const plain = scope === "tab" ? { name: "tab.close", args: { id: own.tab } } : { name: "pane.close", args: { pane } };
  if (!pinned.length) return { command: plain, confirm: null };

  // Closing a space's last pane or tab makes Herdr ask too: once is enough. Anywhere else a pane
  // closes as just that pane, so a split added while the question is open is left alone.
  const space = spaces.find((s) => (s.tabs ?? []).some((c) => c.id === own.tab));
  const last = space?.tabs.length === 1 && closing.length === inTab(own.tab).length;
  const command = scope === "tab" || last ? { name: "tab.close", args: { id: own.tab, confirmed: true } } : plain;

  // Called what the sidebar calls it: a tab's name says which terminal only when it's alone there.
  const [k] = pinned;
  const at = panes.find((p) => p.terminal === k.address);
  const tab = at && spaces.flatMap((s) => s.tabs ?? []).find((c) => c.id === at.tab);
  const name = at?.name || (tab?.named && inTab(at.tab).length === 1 && tab.name) || at?.title || k.name || k.address;
  const which = pinned.length > 1 ? "" : direct.has(k.address) ? `"${name}" is pinned. ` : `"${name}" is pinned and ends with the terminal that started it. `;
  return {
    command,
    confirm: {
      title: pinned.length > 1 ? `Close ${pinned.length} pinned terminals?` : "Close pinned terminal?",
      detail: which + (last ? "This closes the space and ends everything in it."
        : scope === "tab" && closing.length > 1 ? "This closes the whole tab and ends every terminal in it."
          : "This ends its terminal."),
      command,
    },
  };
}

// Every shown pane header gets the close shortcuts, so they agree on the one that acts. A pane is
// closed only when it really has the focus. A tab also closes while something else has it (a
// layout terminal, a window): then the zoomed or first pane acts.
export function closingPane({ scope, panes, focus, activeTab }) {
  const shown = panes.filter((p) => p.tab === (focus?.tab ?? activeTab));
  const at = shown.find((p) => p.pane === focus?.pane);
  if (scope === "pane") return at?.pane ?? null;
  return (shown.find((p) => p.zoomed) ?? at ?? shown[0])?.pane ?? null;
}
