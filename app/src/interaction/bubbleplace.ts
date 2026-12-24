// Where the constraint and measure bubbles stand on the screen (`in_061`, `in_151`, `in_259`): each stands above the spot it belongs to, or in the first free place round it, clear of the drawn lines and corners, of the bubbles already put
// down, and of anything higher up that is in the way (`rects`); bubbles of one spot each take a place of their own round it (`in_1915`). Pure: pixels in, pixels out, so it can be tested without a page.
// (`in_2084`: only other bubbles and what comes first are avoided, not the drawn lines and corners.)
// A bubble keeps the place it had while that place is still clear (`memory`): the search for a clear place used to start again every frame, so a bubble jumped between the places round its spot as the camera turned.

export const GAP = 4;
/** The places round a bubble's spot, in the order they are tried (degrees, 90 is up the page), and how far out, px (the rebuild's `settings.marks.slotAnglesDeg` and `slotRadiiPx`). */
const ANGLES = [90, 45, 135, 0, 180, 315, 225, 270];
const RADII = [62, 82, 104, 128, 154, 182]; // (further out than they were, 30 to 134: a bubble stands clear of the drawing and points in to its spot with its dashed arrow, `in_2664`) // (a crowd spreads out to a point: further out rather than shifting among the near places, `in_2132`)

export interface Want { id: string; /** where the thing it belongs to is on the page */ x: number; y: number; /** how wide the bubble is */ w: number; /** it stands on its spot when that is free (a number on its own dashed arrow), not beside it */ onSpot?: boolean }
export interface Obstacles {
  /** the drawn lines (a bubble keeps off them) */
  lines: [[number, number], [number, number]][];
  /** the drawn corners */
  dots: [number, number][];
  /** boxes of things that come before the bubbles (left, top, right, bottom): the ring of the menu, the number being typed */
  rects?: [number, number, number, number][];
}
/** Where each bubble went last time: its offset from where it belongs. */
/** [x, y, how many frames in a row its own place (up and to the right) has been clear while it stands elsewhere] */
export type Memory = Map<string, [number, number, number]>;
/** A bubble that gave way goes back to its own place once that has been clear for this many frames in a row (`in_264`): not at the first clear frame, or it would hop as a line sweeps past. */
const BACK_AFTER = 10;
/** `faded`: no clear place within reach, and it is still under something that comes first (it is shown faint and takes no clicks until a place clears, `in_260`) */
export interface Put { id: string; left: number; top: number; faded: boolean }

/** The place of every bubble, in the order given; `memory` is read and updated. */
export function placeBubbles(want: readonly Want[], obs: Obstacles, memory: Memory): Put[] {
  const taken: [number, number, number, number][] = [];
  // `in_2084`: a bubble stands at its own place and gives way to nothing but another bubble or what comes first (the ring, the number being typed): drawn lines and corners are no longer dodged,
  // because the dodging made bubbles hop as a line moved under them and carried a dimension's bubble off from under the hand that dragged it
  /** How badly a box is in the way: a bubble already there, something that comes first. 0 is clear. */
  const hits = (r: [number, number, number, number]) => {
    let n = 0;
    for (const t of taken) if (r[0] < t[2] + 3 && r[2] > t[0] - 3 && r[1] < t[3] + 3 && r[3] > t[1] - 3) n += 3;
    for (const t of obs.rects ?? []) if (r[0] < t[2] + 3 && r[2] > t[0] - 3 && r[1] < t[3] + 3 && r[3] > t[1] - 3) n += 5; // (the ring and the number being typed come first: a bubble gives way to them)
    return n;
  };
  const out: Put[] = [];
  const seen = new Set<string>();
  // every bubble is placed by itself (`in_1650`, `in_1915`: no pills; bubbles of one spot stand round it, each in the first free place, as the rebuild's `dec_mark_placement` has it)
  for (const p of [...want.filter((w) => w.onSpot), ...want.filter((w) => !w.onSpot)]) { // (a number on its own arrow is put first: the others give way to it, so it stays under the hand that drags it)
    const rectAt = (x: number, y: number): [number, number, number, number] => { const left0 = p.x - p.w / 2 + x; return [left0, p.y + y - 13, left0 + p.w, p.y + y + 13]; };
    // the place it had last time, kept while it is still clear: it moves only when something comes to be in the way
    const home: [number, number] = p.onSpot ? [0, 0] : [0, -RADII[0]!];
    const before = memory.get(p.id);
    let [ox, oy] = before ?? home;
    let worst = hits(rectAt(ox, oy));
    let clear = 0;
    if (before && (before[0] !== home[0] || before[1] !== home[1])) {
      // it is somewhere else because something was in the way: back to its own place once that is clear for a while
      clear = hits(rectAt(home[0], home[1])) === 0 ? before[2] + 1 : 0;
      if (clear >= BACK_AFTER) { [ox, oy] = home; worst = 0; clear = 0; }
    }
    if (worst > 0) {
      // the first free of the places round its spot: up, up and right, up and left, right, left, down and right, down and left, down, then further out (a candidate must be clearer than the place it has, to be moved to)
      search: for (const R of p.onSpot ? [0, ...RADII] : RADII) {
        for (const deg of R === 0 ? [0] : ANGLES) {
          const x = Math.round(Math.cos((deg * Math.PI) / 180) * R);
          const y = -Math.round(Math.sin((deg * Math.PI) / 180) * R);
          const n = hits(rectAt(x, y));
          if (n < worst) { worst = n; [ox, oy] = [x, y]; }
          if (n === 0) break search;
        }
      }
    }
    const r = rectAt(ox, oy);
    const faded = (obs.rects ?? []).some((t) => r[0] < t[2] + 3 && r[2] > t[0] - 3 && r[1] < t[3] + 3 && r[3] > t[1] - 3);
    taken.push(r);
    memory.set(p.id, [ox, oy, clear]);
    seen.add(p.id);
    out.push({ id: p.id, left: r[0], top: r[1], faded });
  }
  for (const id of [...memory.keys()]) if (!seen.has(id)) memory.delete(id); // (a bubble that is gone forgets where it was)
  return out;
}

/** The height of one step of a column of numbers (a bubble and a gap), px. */
const STACK_STEP = 38;
/**
 * How far down (px; up when negative) the bubble at `index` of a column of `count` stands from where the column begins, `y` px from the top of a page `height` px high (`in_320`, `in_327`):
 * a column goes down, but when it would run off the bottom and there is room above, it goes up.
 */
export function stackOffset(y: number, index: number, count: number, height: number): number {
  const down = y + (count - 1) * STACK_STEP + 30 > height; // (the last bubble's bottom is past the page)
  const room = y - (count - 1) * STACK_STEP >= 0; // (and the column fits above)
  return (down && room ? 0 - index : index) * STACK_STEP;
}

/**
 * Where a value bubble of an operation stands so that it is clear of what a finger must reach (`in_2808`: the fillet and chamfer numbers stood over the thin arrow, on the finger's drag icon, on each other and past the
 * screen's edge): `want` is the centre it would stand at, `avoid` the boxes it must keep off (left, top, right, bottom: the tips of the arrows, the drag icons, the bubbles already put down). The place wanted is kept
 * while it is clear; otherwise the nearest clear one, found by stepping away from it in rows and columns, and always kept inside the screen. Pure: pixels in, the top left corner out.
 */
export function standClear(want: readonly [number, number], w: number, h: number, avoid: readonly (readonly [number, number, number, number])[], screen: { w: number; h: number }, margin = 4): [number, number] {
  const fit = (cx: number, cy: number): [number, number] => [Math.round(Math.max(margin, Math.min(screen.w - w - margin, cx - w / 2))), Math.round(Math.max(margin, Math.min(screen.h - h - margin, cy - h / 2)))];
  const hits = (p: readonly [number, number]): number => avoid.reduce((n, r) => n + (p[0] < r[2] + GAP && p[0] + w > r[0] - GAP && p[1] < r[3] + GAP && p[1] + h > r[1] - GAP ? 1 : 0), 0);
  // (a spot far off the screen: the steps below start from the edge it is past, or every one of them would be clamped back to the same place, over what is to be kept clear)
  const on = (v: number, size: number, max: number): number => (Number.isFinite(v) ? Math.max(margin + size / 2, Math.min(max - size / 2 - margin, v)) : max / 2);
  want = [on(want[0], w, screen.w), on(want[1], h, screen.h)];
  const first = fit(want[0], want[1]);
  if (hits(first) === 0) return first;
  const sx = (w + 8) / 2, sy = h + 8; // (a step across is half a bubble and a gap, a step down a whole bubble and a gap)
  let best = first, worst = hits(first);
  for (let k = 1; k <= 6; k++) {
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]] as const) {
      const p = fit(want[0] + dx * k * sx, want[1] + dy * k * sy);
      const n = hits(p);
      if (n === 0) return p;
      if (n < worst) { worst = n; best = p; }
    }
  }
  return best;
}
