// Pane agents have better labels and status. Core terminals also include
// background helpers, including children whose parent is no longer working.
export function workingRoster(agents, terminals) {
  const byAddress = new Map(terminals.filter(t => t.state === "live").map(t => [t.address, t]));
  for (const agent of agents) {
    byAddress.set(agent.address, { ...byAddress.get(agent.address), ...agent });
  }
  const label = a => a.pane_name || a.name || a.tab_name || a.title || a.template || a.program?.name || a.address;
  const roots = [], children = new Map();
  let helpers = 0;
  for (const a of byAddress.values()) {
    if (a.status !== "working") continue;
    if (a.parent) helpers++;
    if (byAddress.get(a.parent)?.status === "working") {
      if (!children.has(a.parent)) children.set(a.parent, []);
      children.get(a.parent).push(a);
    } else {
      roots.push(a);
    }
  }

  const rows = [];
  function visit(a, lines) {
    const parent = byAddress.get(a.parent);
    const context = a.parent ? (parent ? label(parent) : a.parent) : a.space_name;
    rows.push({
      ...a, name: label(a), context, lines,
      command: a.pane ? "pane.focus" : "terminal.peek",
    });
    const kids = children.get(a.address) ?? [];
    kids.forEach((kid, i) => visit(kid, [...lines, i === kids.length - 1]));
  }
  roots.forEach(a => visit(a, []));
  return { rows, helpers, total: rows.length };
}
