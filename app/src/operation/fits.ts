// Surface clearances (`dec_clearance_tool`): the model stays at its true size; a clearance group is faces, held by their lasting names (`dec_stable_reference_mechanism`), paired with a clearance.
// A clearance is a named parameter (`dec_named_parameters`): its number in mm, positive adds material. These groups are not the selection groups (`groups.ts`): picking one face picks that face only.
// Pure data and pure functions; every change gives a new value (the `setFits` command keeps the whole of it, so undo and the file have it).

export interface FitGroup {
  name: string;
  /** the parameter that is its clearance ("": none) */ clearance: string;
  /** the faces' lasting names */ faces: string[];
}
export interface Fits {
  /** the parameters that are offered as clearances */ clearances: string[];
  groups: FitGroup[];
  /** the words a clearance is listed by after its number, where they were changed (by the parameter's name) */ labels?: Record<string, string>;
}

export const noFits = (): Fits => ({ clearances: [], groups: [] });
export const isUnused = (c: Fits): boolean => !c.groups.length && !c.clearances.length;

/** the group a face is in, by any of the names it answers to */
export const groupOf = (c: Fits, ...names: readonly string[]): FitGroup | undefined => c.groups.find((g) => g.faces.some((f) => names.some((n) => n === f || n.replace(/#\d+$/, "") === f))); // (the halves a kernel makes of one round wall, `…#1`, are the wall)

/** `stem 1`, `stem 2`, ...: the first that is not taken */
export function freeName(stem: string, taken: readonly string[]): string {
  let n = 1;
  while (taken.includes(`${stem}${n}`)) n++;
  return `${stem}${n}`;
}
export function addGroup(c: Fits, name: string, clearance = ""): Fits {
  const n = name.trim();
  if (!n || c.groups.some((g) => g.name === n)) return c;
  return { ...c, groups: [...c.groups, { name: n, clearance, faces: [] }] };
}
export const removeGroup = (c: Fits, name: string): Fits => ({ ...c, groups: c.groups.filter((g) => g.name !== name) });
export function renameGroup(c: Fits, from: string, to: string): Fits {
  const n = to.trim();
  if (!n || c.groups.some((g) => g.name === n)) return c;
  return { ...c, groups: c.groups.map((g) => (g.name === from ? { ...g, name: n } : g)) };
}
export const setClearanceOf = (c: Fits, group: string, clearance: string): Fits => ({ ...c, groups: c.groups.map((g) => (g.name === group ? { ...g, clearance } : g)) });
/** the words of a clearance ("": the usual ones again) */
export function labelled(c: Fits, name: string, label: string): Fits {
  const { [name]: was, ...rest } = c.labels ?? {};
  const to = label.trim();
  if ((was ?? "") === to) return c;
  const { labels: _old, ...bare } = c;
  const labels = to ? { ...rest, [name]: to } : rest;
  return Object.keys(labels).length ? { ...bare, labels } : bare;
}
/** put faces in a group (null: in none). A face is in one group at most */
export function assign(c: Fits, faces: readonly string[], group: string | null): Fits {
  return {
    ...c,
    groups: c.groups.map((g) => {
      const kept = g.faces.filter((f) => !faces.includes(f));
      return { ...g, faces: g.name === group ? [...kept, ...faces] : kept };
    }),
  };
}
export const addClearance = (c: Fits, name: string): Fits => (c.clearances.includes(name) ? c : { ...c, clearances: [...c.clearances, name] });
export const removeClearance = (c: Fits, name: string): Fits => ({ ...labelled(c, name, ""), clearances: c.clearances.filter((x) => x !== name), groups: c.groups.map((g) => (g.clearance === name ? { ...g, clearance: "" } : g)) });
export const renameClearance = (c: Fits, from: string, to: string): Fits => ({ ...labelled(labelled(c, from, ""), to, c.labels?.[from] ?? ""), clearances: c.clearances.map((x) => (x === from ? to : x)), groups: c.groups.map((g) => (g.clearance === from ? { ...g, clearance: to } : g)) });

/** clearances out of a file's data or a command; null when it is not them (the first trial's shape, with its own modifiers and sets, is not) */
export function fromData(v: unknown): Fits | null {
  const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
  const texts = (x: unknown): boolean => Array.isArray(x) && x.every((t) => typeof t === "string");
  if (!obj(v) || !texts(v.clearances) || !Array.isArray(v.groups)) return null;
  if (!v.groups.every((g) => obj(g) && typeof g.name === "string" && typeof g.clearance === "string" && texts(g.faces))) return null;
  return v as unknown as Fits;
}
