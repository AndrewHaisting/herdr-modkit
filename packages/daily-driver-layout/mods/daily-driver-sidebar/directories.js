// Groups what's running by the directory it's running in. Pure, so test/ can run it.

// Most urgent first, as SpaceInfo.status ranks them.
const URGENCY = ["blocked", "done", "working", "idle"];
export const urgent = (a, b) => (!a ? b : !b ? a : URGENCY.indexOf(a) <= URGENCY.indexOf(b) ? a : b);

export const base = (path) => path.replace(/\/+$/, "").split("/").pop();

// A folder and the machine it's on, as one string: the same path on two machines is two places.
export const placeKey = (machine, dir) => JSON.stringify([machine ?? null, dir || ""]);

// "~" at home (and where no folder is known: terminals start there), "/" at the root, else "/<folder>".
export function folderLabel(dir, home) {
  if (!dir || dir === home) return "~";
  return `/${base(dir)}`;
}

// Linked checkouts share the main checkout's .git directory. A bare repository
// has no main checkout to launch in, so keep the usable checkout in that case.
export function projectRoot(top, common) {
  return common.endsWith("/.git") ? common.slice(0, -5) || "/" : top;
}

// One directory per repository, or per folder outside Git.
//
// items:    [{ address, space, place, status }] top-level agents and terminals, in pane order.
//           `place` is a placeKey.
// git:      place -> { top, root, repo, ... }, null (not a repo), or undefined (not looked at yet)
// before:   address -> the directory it was in at the last look. It stays there until git
//           has answered for its new folder, so a cd doesn't flash a row of its own.
// overdue:  (address) => whether a new item has waited long enough for git to show without it
// kept:     [{ space, root }] panes drawn under an agent `root` that may be in another space
//
// Returns { dirs, placed, held }: `placed` is the next `before`, `held` the items left out for now.
export function groupByDirectory({ spaces, items, git, before = new Map(), overdue = () => true, kept = [] }) {
  const dirs = new Map();
  const placed = new Map();
  const held = [];
  const put = (id, machine, dir, g) => {
    if (!dirs.has(id)) dirs.set(id, { id, machine, dir, g, items: [], spaces: new Set(), status: null, active: false, whole: null });
    return dirs.get(id);
  };
  const resolve = (place) => {
    const [machine, folder] = JSON.parse(place);
    const g = folder ? git[place] : null;
    const dir = g?.root ?? g?.top ?? folder;
    return { id: placeKey(machine, dir), machine, dir, g };
  };
  const order = new Map(spaces.map((s, i) => [s.id, i]));
  const bySpace = new Map(spaces.map((s) => [s.id, []]));
  for (const item of items) bySpace.get(item.space)?.push(item);
  for (const s of spaces) {
    const own = bySpace.get(s.id);
    for (const item of own) {
      let at = resolve(item.place);
      if (at.g === undefined) {
        const last = before.get(item.address);
        if (last) at = last;
        else if (!overdue(item.address)) { held.push(item); continue; }
      }
      const d = put(at.id, at.machine, at.dir, at.g ?? null);
      if (at.g?.top === at.dir) d.g = at.g;
      d.items.push(item);
      d.spaces.add(s.id);
      d.status = urgent(d.status, item.status);
      placed.set(item.address, at);
    }
  }
  // The space a directory stands for, only when each holds exactly the other: closing
  // that space then ends nothing that's drawn somewhere else.
  const heldIn = new Set(held.map((i) => i.space));
  const homes = new Map();
  for (const d of dirs.values()) for (const s of d.spaces) homes.set(s, (homes.get(s) ?? 0) + 1);
  for (const d of dirs.values()) {
    const [only] = d.spaces;
    const here = new Set(d.items.map((i) => i.address));
    if (d.spaces.size === 1 && homes.get(only) === 1 && !heldIn.has(only)
        && kept.every((k) => (k.space === only) === here.has(k.root))) d.whole = only;
    d.items.sort((a, b) => order.get(a.space) - order.get(b.space));
  }
  return { dirs: [...dirs.values()], placed, held };
}

// Known directories keep their place, even while they're gone; new ones follow.
export const keepOrder = (known, ids) => [...known, ...ids.filter((id) => !known.includes(id))];

// `order` with `from` where `to` is.
export function moveTo(order, from, to) {
  const out = [...order];
  const fi = out.indexOf(from), ti = out.indexOf(to);
  if (fi < 0 || ti < 0 || fi === ti) return out;
  out.splice(ti, 0, out.splice(fi, 1)[0]);
  return out;
}

// This computer (null) and the other machines by the saved order. Any not in it follow: this
// computer first, then by name.
export const orderMachines = (saved, others) => {
  const names = [null, ...[...others].sort()];
  return keepOrder(saved.filter((m) => names.includes(m)), names);
};

// Items by the saved address order, new ones after in the order given; pinned ones first.
export function arrangeItems(items, saved) {
  const rank = new Map((Array.isArray(saved) ? saved : []).map((address, i) => [address, i]));
  const at = (x) => rank.get(x.address) ?? rank.size;
  return [...items].sort((x, y) => Number(Boolean(y.pinned)) - Number(Boolean(x.pinned)) || at(x) - at(y));
}

// Directory order is independent of which other checkouts are visible.
export function orderDirectories(dirs, order) {
  const rank = new Map(order.map((id, i) => [id, i]));
  return [...dirs].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity));
}

// A row can still show the previous checkout while Git checks the reported root.
export function reportedRoots(dirs) {
  const roots = {};
  for (const d of dirs) for (const i of d.items) {
    if (i.reported) roots[i.address] = { cwd: i.cwd, dir: JSON.parse(i.place)[1] };
  }
  return roots;
}
