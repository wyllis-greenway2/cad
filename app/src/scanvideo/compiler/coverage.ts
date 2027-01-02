// What has been filmed (the dome's cells) and what the person is told to do next (`dec_scan_fresh_link`).
/** The three rows of the dome: the angle is how far the phone looks down. */
export const BANDS = [{ from: 5, to: 38 }, { from: 38, to: 56 }, { from: 56, to: 80 }] as const;
export const SECTORS = 12, PER_CELL = 2, BARE_NEEDS = 12;
export const DARK = 55, MOVING = 14, DIFFERENT = 3, BLURRY = 0.6;

/** how far the phone looks down to count as straight down, and how many such pictures are asked for */
export const TOP_FROM = 72, TOP_NEEDS = 2;

export interface Coverage { bare: number; sides: number[][]; top: number }
export const noCoverage = (): Coverage => ({ bare: 0, top: 0, sides: BANDS.map(() => Array<number>(SECTORS).fill(0)) });
export const sectorOf = (turnedDeg: number): number => Math.floor((((turnedDeg % 360) + 360) % 360) / (360 / SECTORS)) % SECTORS;
export const missing = (c: Coverage, row: number): number => c.sides[row]!.filter((n) => n < PER_CELL).length;
export const left = (c: Coverage): number => BANDS.reduce((sum, _, row) => sum + missing(c, row), 0);
/** The row the phone is in: -1 between nothing (too flat or straight down); `chosen` when the phone says no tilt. */
export const bandOf = (down: number | null, chosen: number): number => (down == null ? chosen : BANDS.findIndex((b) => down >= b.from && down < b.to));

export type Advice = "dark" | "slower" | "blurry" | "showPage" | "lookDown" | "gotPage" | "covered" | "lower" | "raise" | "hold" | "turn" | "higher" | "lowerNow" | "lookStraight";
export interface Picture { /** mean brightness */ light: number; /** how much it differs from the one before */ motion: number; sharp: number; /** the usual sharpness of late */ usual: number; /** how much it differs from the last one kept */ change: number }

/** What to say about a picture, and the row to count it in (null: not kept; 0 for the empty page). */
export function advise(c: Coverage, stage: "bare" | "object", p: Picture, down: number | null, chosen: number, turnedDeg: number): { say: Advice; keep: number | null; /** kept as a view straight down */ top?: boolean } {
  if (p.light < DARK) return { say: "dark", keep: null };
  if (p.motion > MOVING) return { say: "slower", keep: null };
  if (p.sharp < BLURRY * p.usual) return { say: "blurry", keep: null };
  if (stage === "bare") {
    if (c.bare >= BARE_NEEDS) return { say: "gotPage", keep: null };
    if (down != null && down < 35) return { say: "lookDown", keep: null };
    return { say: "showPage", keep: p.change > 1 ? 0 : null };
  }
  const row = bandOf(down, chosen), sector = sectorOf(turnedDeg);
  const full = row >= 0 && c.sides[row]![sector]! >= PER_CELL;
  const keep = row >= 0 && !full && p.change > DIFFERENT ? row : null;
  const want = BANDS.findIndex((_, i) => missing(c, i) > 0);
  // the top of the dome is filled whenever the phone looks straight down, whatever else is still missing
  const above = down != null && down >= TOP_FROM && c.top < TOP_NEEDS, top = above && p.change > DIFFERENT;
  if (!left(c)) {
    // (all round is done: the top is asked for, where the phone says its tilt)
    if (down == null || c.top >= TOP_NEEDS) return { say: "covered", keep };
    return above ? { say: "hold", keep: null, top } : { say: "lookStraight", keep };
  }
  if (row < 0) return { say: above ? "hold" : down! > 50 ? "lower" : "raise", keep, top };
  if (!full) return { say: "hold", keep, top };
  if (missing(c, row)) return { say: "turn", keep, top };
  return { say: want > row ? "higher" : "lowerNow", keep, top };
}
