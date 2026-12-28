// The catalog of mouldings (`dec_moulding_catalog`): the app's own sections by what they are for, each with the size its stock is sold in, and the ones the person drew and saved in this browser.
import { MORE_SHAPES, packSection, unpackSection, type Profile } from "../math/molding.ts";
import { builtIn, INCHES, type TrimPick } from "./molding.ts";

export interface Moulding {
  /** the built-in section's name, the catalog's, or a saved one's */ id: string;
  /** what it is called: a key of the translations, or the person's own words */ name: string;
  profile: Profile;
  /** the line along its top, kept by a trim made from it (not for a built-in one) */ shape?: string;
  points: (readonly [number, number])[];
  /** face width and thickness as sold or as drawn, mm */ width: number; depth: number;
}
export interface Group { title: string; mouldings: Moulding[] }

const MM = 25.4;
const NAMES: Record<Exclude<Profile, "own">, string> = { round: "Trim: round", bead: "Trim: bead", ogee: "Trim: ogee", cove: "Trim: cove", quarter: "Trim: quarter round", bevel: "Trim: bevel", steps: "Trim: steps", reeds: "Trim: reeded", crown: "Trim: crown", dentil: "Trim: dentil", rope: "Trim: rope" };

const own = (id: Exclude<Profile, "own">): Moulding => ({ id, name: NAMES[id], profile: id, points: builtIn(id), width: INCHES[id][0] * MM, depth: INCHES[id][1] * MM });
/** (sizes as such stock is commonly sold, inches) */
const more = (id: keyof typeof MORE_SHAPES, name: string, wide: number, thick: number): Moulding => ({ id, name, profile: "own", shape: packSection(MORE_SHAPES[id]), points: [...MORE_SHAPES[id]], width: wide * MM, depth: thick * MM });

export const CATALOG: readonly Group[] = [
  { title: "Crown moulding", mouldings: [more("ogeeCrown", "Trim: ogee crown", 37 / 8, 9 / 16), own("crown"), own("cove"), more("ovolo", "Trim: ovolo", 1, 1 / 2)] },
  { title: "Casing", mouldings: [more("colonial", "Trim: colonial casing", 9 / 4, 11 / 16), more("fluted", "Trim: fluted casing", 13 / 4, 11 / 16), own("reeds"), own("bevel"), own("steps")] },
  { title: "Baseboard", mouldings: [more("ogeeBase", "Trim: ogee base", 13 / 4, 9 / 16), own("ogee")] },
  { title: "Small trim", mouldings: [own("round"), own("quarter"), own("bead"), more("scotia", "Trim: scotia", 5 / 4, 11 / 16)] },
  { title: "Decorative", mouldings: [own("dentil"), own("rope")] },
];

/** The saved ones as kept in the browser; what cannot be read is left out. */
export function savedMouldings(text: string | null): Moulding[] {
  let list: unknown;
  try { list = JSON.parse(text ?? "[]"); } catch { return []; }
  if (!Array.isArray(list)) return [];
  return list.flatMap((m: { id?: unknown; name?: unknown; shape?: unknown; width?: unknown; depth?: unknown }) => {
    const points = unpackSection(String(m?.shape ?? "")), width = Number(m?.width), depth = Number(m?.depth);
    return points && width > 0 && depth > 0 ? [{ id: String(m.id), name: String(m.name), profile: "own" as const, shape: String(m.shape), points: [...points], width, depth }] : [];
  });
}

export const mouldingsText = (list: readonly Moulding[]): string => JSON.stringify(list.map(({ id, name, shape, width, depth }) => ({ id, name, shape, width, depth })));

/** A drawn section (`drawnSection`) as a moulding of one's own under a name. */
export function mouldingOf(list: readonly Moulding[], name: string, pick: TrimPick): Moulding {
  const n = list.reduce((top, m) => Math.max(top, Number(m.id.slice(3)) || 0), 0) + 1;
  return { id: `my-${n}`, name, profile: "own", shape: pick.shape!, points: [...unpackSection(pick.shape!)!], width: pick.width!, depth: pick.depth! };
}

/** What a trim takes from one: at its stock size, or as deep for the width there is. */
export function mouldingPick(m: Moulding, stock: boolean): TrimPick {
  return { profile: m.profile, ...(m.shape ? { shape: m.shape, name: m.name } : {}), ...(stock ? { width: Number(m.width.toFixed(3)), depth: Number(m.depth.toFixed(3)) } : { ratio: m.depth / m.width }) };
}
