// Clearances (`dec_clearance_tool`): the model stays at its true size; groups of faces are paired with a modifier, a number in mm (positive adds material) that has a value in each set the person makes.
// Pure data and pure functions; every change gives a new value (undo keeps whole values). Faces are held by the ids the steps use, and a face that split is found by its pieces.
import { isPieceOf, type Id } from "../engine/kernel/id.ts";

export interface Group {
  name: string;
  /** the modifier's name ("": none chosen) */ modifier: string;
  faces: Id[];
}
export interface Clearances {
  groups: Group[];
  /** set name → modifier name → mm of material added, per side; every set has the same modifier names */
  sets: Record<string, Record<string, number>>;
  set: string;
}
/** a modifier is never further from nothing than this (mm) */
export const MOST_MM = 5;

export const noClearances = (): Clearances => ({ groups: [], sets: { "Set 1": {} }, set: "Set 1" });
/** nothing has been made: a file need not hold it */
export const isUnused = (c: Clearances): boolean =>
  !c.groups.length && Object.keys(c.sets).length === 1 && c.set === "Set 1" && !Object.keys(c.sets["Set 1"] ?? {}).length;

const clamp = (mm: number): number => (Number.isFinite(mm) ? Math.max(-MOST_MM, Math.min(MOST_MM, mm)) : 0);
const names = (c: Clearances): string[] => Object.keys(c.sets[c.set] ?? {});
export const modifierNames = names;
export const setNames = (c: Clearances): string[] => Object.keys(c.sets);

/** the group a face is in (a piece of a face in a group is in it) */
export const groupOf = (c: Clearances, face: Id): Group | undefined =>
  c.groups.find((g) => g.faces.some((f) => isPieceOf(face, f)));
/** what a group adds now, in mm */
export const valueOf = (c: Clearances, g: Group | undefined): number => (g ? (c.sets[c.set]?.[g.modifier] ?? 0) : 0);

export function addGroup(c: Clearances, name: string): Clearances {
  const n = name.trim();
  if (!n || c.groups.some((g) => g.name === n)) return c;
  return { ...c, groups: [...c.groups, { name: n, modifier: names(c)[0] ?? "", faces: [] }] };
}
export const removeGroup = (c: Clearances, name: string): Clearances => ({ ...c, groups: c.groups.filter((g) => g.name !== name) });
export const setModifier = (c: Clearances, group: string, modifier: string): Clearances => ({
  ...c,
  groups: c.groups.map((g) => (g.name === group ? { ...g, modifier } : g)),
});
/** put faces in a group (null: in none). A face is in one group at most */
export function assign(c: Clearances, faces: readonly Id[], group: string | null): Clearances {
  const taken = (f: Id) => faces.some((x) => isPieceOf(x, f) || isPieceOf(f, x));
  return {
    ...c,
    groups: c.groups.map((g) => {
      const kept = g.faces.filter((f) => !taken(f));
      return { ...g, faces: g.name === group ? [...kept, ...faces] : kept };
    }),
  };
}

/** a new modifier, with its value in the set in use; the other sets get it at nothing */
export function addModifier(c: Clearances, name: string, mm: number): Clearances {
  const n = name.trim();
  if (!n || names(c).includes(n)) return c;
  const sets = Object.fromEntries(Object.entries(c.sets).map(([s, v]) => [s, { ...v, [n]: s === c.set ? clamp(mm) : 0 }]));
  // a group that had no modifier takes the first there is
  return { ...c, sets, groups: c.groups.map((g) => (g.modifier ? g : { ...g, modifier: n })) };
}
export function setValue(c: Clearances, modifier: string, mm: number): Clearances {
  if (!names(c).includes(modifier)) return c;
  return { ...c, sets: { ...c.sets, [c.set]: { ...c.sets[c.set], [modifier]: clamp(mm) } } };
}
/** a new set (a machine, a material), starting as a copy of the one in use, and in use */
export function addSet(c: Clearances, name: string): Clearances {
  const n = name.trim();
  if (!n || n in c.sets) return c;
  return { ...c, sets: { ...c.sets, [n]: { ...c.sets[c.set] } }, set: n };
}
export const useSet = (c: Clearances, name: string): Clearances => (name in c.sets ? { ...c, set: name } : c);

/** how many of a group's faces are not on any body now */
export const lostFaces = (g: Group, present: readonly Id[]): number => g.faces.filter((f) => !present.some((p) => isPieceOf(p, f))).length;

/** clearances out of a file's data; null when it is not them */
export function fromData(v: unknown): Clearances | null {
  const obj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
  if (!obj(v) || !Array.isArray(v.groups) || !obj(v.sets) || typeof v.set !== "string" || !(v.set in v.sets)) return null;
  const okGroup = (g: unknown) =>
    obj(g) &&
    typeof g.name === "string" &&
    typeof g.modifier === "string" &&
    Array.isArray(g.faces) &&
    g.faces.every((f) => obj(f) && typeof f.step === "string" && typeof f.role === "string" && Array.isArray(f.of) && Array.isArray(f.pieces));
  const okSet = (s: unknown) => obj(s) && Object.values(s).every((n) => typeof n === "number" && Number.isFinite(n));
  if (!v.groups.every(okGroup) || !Object.values(v.sets).every(okSet)) return null;
  return v as unknown as Clearances;
}
