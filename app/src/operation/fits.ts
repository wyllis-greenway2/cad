// Surface clearances (`dec_clearance_tool`): the model stays at its true size; groups of faces are paired with a modifier, a number in mm (positive adds material) that has a value in each set the person makes.
// Pure data and pure functions; every change gives a new value (the `setFits` command keeps the whole of it, so undo and the file have it). A face is held by its lasting name (`dec_stable_reference_mechanism`).

export interface FitGroup {
  name: string;
  /** the modifier's name ("": none chosen) */ modifier: string;
  /** the faces' lasting names */ faces: string[];
}
export interface Fits {
  groups: FitGroup[];
  /** set name → modifier name → mm of material added, per side; every set has the same modifier names */
  sets: Record<string, Record<string, number>>;
  set: string;
}
/** a modifier is never further from nothing than this (mm) */
const MOST_MM = 5;

export const noFits = (): Fits => ({ groups: [], sets: { "Set 1": {} }, set: "Set 1" });
/** nothing has been made: a file need not hold it */
export const isUnused = (c: Fits): boolean =>
  !c.groups.length && Object.keys(c.sets).length === 1 && c.set === "Set 1" && !Object.keys(c.sets["Set 1"] ?? {}).length;

const clamp = (mm: number): number => (Number.isFinite(mm) ? Math.max(-MOST_MM, Math.min(MOST_MM, mm)) : 0);
const names = (c: Fits): string[] => Object.keys(c.sets[c.set] ?? {});
export const modifierNames = names;
export const setNames = (c: Fits): string[] => Object.keys(c.sets);

/** the group a face is in, by any of the names it answers to */
export const groupOf = (c: Fits, ...names: readonly string[]): FitGroup | undefined =>
  c.groups.find((g) => g.faces.some((f) => names.includes(f)));
/** what a group adds now, in mm */
export const valueOf = (c: Fits, g: FitGroup | undefined): number => (g ? (c.sets[c.set]?.[g.modifier] ?? 0) : 0);

export function addGroup(c: Fits, name: string): Fits {
  const n = name.trim();
  if (!n || c.groups.some((g) => g.name === n)) return c;
  return { ...c, groups: [...c.groups, { name: n, modifier: names(c)[0] ?? "", faces: [] }] };
}
export const removeGroup = (c: Fits, name: string): Fits => ({ ...c, groups: c.groups.filter((g) => g.name !== name) });
export const setModifier = (c: Fits, group: string, modifier: string): Fits => ({
  ...c,
  groups: c.groups.map((g) => (g.name === group ? { ...g, modifier } : g)),
});
/** put faces in a group (null: in none). A face is in one group at most */
export function assign(c: Fits, faces: readonly string[], group: string | null): Fits {
  const taken = (f: string) => faces.includes(f);
  return {
    ...c,
    groups: c.groups.map((g) => {
      const kept = g.faces.filter((f) => !taken(f));
      return { ...g, faces: g.name === group ? [...kept, ...faces] : kept };
    }),
  };
}

/** a new modifier, with its value in the set in use; the other sets get it at nothing */
export function addModifier(c: Fits, name: string, mm: number): Fits {
  const n = name.trim();
  if (!n || names(c).includes(n)) return c;
  const sets = Object.fromEntries(Object.entries(c.sets).map(([s, v]) => [s, { ...v, [n]: s === c.set ? clamp(mm) : 0 }]));
  // a group that had no modifier takes the first there is
  return { ...c, sets, groups: c.groups.map((g) => (g.modifier ? g : { ...g, modifier: n })) };
}
export function setValue(c: Fits, modifier: string, mm: number): Fits {
  if (!names(c).includes(modifier)) return c;
  return { ...c, sets: { ...c.sets, [c.set]: { ...c.sets[c.set], [modifier]: clamp(mm) } } };
}
/** a new set (a machine, a material), starting as a copy of the one in use, and in use */
export function addSet(c: Fits, name: string): Fits {
  const n = name.trim();
  if (!n || n in c.sets) return c;
  return { ...c, sets: { ...c.sets, [n]: { ...c.sets[c.set] } }, set: n };
}
export const useSet = (c: Fits, name: string): Fits => (name in c.sets ? { ...c, set: name } : c);

/** how many of a group's faces are not on any body now */
export const lostFaces = (g: FitGroup, present: readonly string[]): number => g.faces.filter((f) => !present.includes(f)).length;

/** clearances out of a file's data or a command; null when it is not them */
export function fromData(v: unknown): Fits | null {
  const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
  if (!obj(v) || !Array.isArray(v.groups) || !obj(v.sets) || typeof v.set !== "string" || !(v.set in v.sets)) return null;
  const okGroup = (g: unknown) =>
    obj(g) &&
    typeof g.name === "string" &&
    typeof g.modifier === "string" &&
    Array.isArray(g.faces) &&
    g.faces.every((f) => typeof f === "string");
  const okSet = (s: unknown) => obj(s) && Object.values(s).every((n) => typeof n === "number" && Number.isFinite(n));
  if (!v.groups.every(okGroup) || !Object.values(v.sets).every(okSet)) return null;
  return v as unknown as Fits;
}
