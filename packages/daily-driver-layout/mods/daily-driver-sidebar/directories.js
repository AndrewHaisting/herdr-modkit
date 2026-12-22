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

// One directory per checkout (its top, from a subfolder), or per folder outside Git.
//
// items:    [{ address, space, place, status }] top-level agents and terminals, in pane order.
//           `place` is a placeKey.
// git:      place -> { top, repo, linked, ... }, null (not a repo), or undefined (not looked at yet)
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
    const dir = g?.top ?? folder;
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
      d.g ??= at.g ?? null;
      d.items.push(item);
      d.spaces.add(s.id);
      d.status = urgent(d.status, item.status);
      placed.set(item.address, at);
    }
    // Nothing of its own to list (only mod panes, or still starting): its folder keeps it reachable.
    if (!own.length && !kept.some((k) => k.space === s.id)) {
      const at = resolve(placeKey(s.machine, s.folder));
      const d = put(at.id, at.machine, at.dir, at.g ?? null);
      d.g ??= at.g ?? null;
      d.spaces.add(s.id);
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

// Rows in `order`, each worktree under its main checkout when that's listed too.
export function nestWorktrees(dirs, order) {
  const rank = new Map(order.map((id, i) => [id, i]));
  const list = [...dirs].sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || 0);
  const mains = new Set(list.filter((d) => d.g && !d.g.linked).map((d) => d.g.repo));
  const nested = (d) => Boolean(d.g?.linked && mains.has(d.g.repo));
  return list.filter((d) => !nested(d)).flatMap((d) => {
    const kids = d.g && !d.g.linked ? list.filter((k) => nested(k) && k.g.repo === d.g.repo) : [];
    return [{ d, tree: null }, ...kids.map((k, n) => ({ d: k, tree: n === kids.length - 1 ? "└─" : "├─" }))];
  });
}

// A row can still show the previous checkout while Git checks the reported root.
export function reportedRoots(dirs) {
  const roots = {};
  for (const d of dirs) for (const i of d.items) {
    if (i.reported) roots[i.address] = { cwd: i.cwd, dir: JSON.parse(i.place)[1] };
  }
  return roots;
}
