// WHICH BUTTONS OF THE BAR STAY WHEN THERE IS NOT ROOM FOR ALL (`in_2949`, `dec_bar_overflow`). Every control of the bottom bar has a starting priority (a guess, in `toolchip.ts`), and the presses are counted: the more a
// button is pressed, the higher it stands, so what most people reach for stays in the bar and the rest goes behind the "…" button. The counts are kept on this device (`localStorage`); `SHARED` is where counts of
// every user, collected elsewhere, would be put at build time so a new user starts from what people expect (there is no server that gathers them: nothing is sent from here).
const KEY = "cad.barUse.v1";
/** presses of every user, by control id (empty until there is a way to gather them) */
const SHARED: Record<string, number> = {};
/** how far the presses can lift a control above its starting priority */
const LIFT = 40;
/** below this many presses in all, the starting guesses count for more than the presses */
const WARM = 30;

let mine: Record<string, number> = {};
try { const raw = typeof localStorage === "object" ? localStorage.getItem(KEY) : null; if (raw) mine = JSON.parse(raw) as Record<string, number>; } catch { mine = {}; }
/** the counts as they were when the page was opened: the bar does not shuffle under a finger while it is used, it learns for the next visit */
const frozen: Record<string, number> = { ...mine };
let saving: ReturnType<typeof setTimeout> | null = null;

const count = (id: string): number => (frozen[id] ?? 0) + (SHARED[id] ?? 0);

/** one press of a control */
export function pressed(id: string): void {
  mine[id] = (mine[id] ?? 0) + 1;
  saving ??= setTimeout(() => { saving = null; try { localStorage.setItem(KEY, JSON.stringify(mine)); } catch { /* (no room, or no storage: the counts stay for this visit) */ } }, 400);
}
/** the priority of a control now: its starting one, and up to `LIFT` more by how much it is pressed beside the others */
export function priority(id: string, start: number): number {
  const ids = new Set([...Object.keys(frozen), ...Object.keys(SHARED)]);
  let total = 0, top = 0;
  for (const k of ids) { const n = count(k); total += n; if (n > top) top = n; }
  if (!top) return start;
  return start + LIFT * (count(id) / top) * Math.min(1, total / WARM);
}
