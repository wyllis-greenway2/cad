// The adaptive ceiling (`dec_render_ladder`): how much the bodies drawn may cost together, found by watching the frames. A pure counter: it is given the time between pictures while the view is worked, and says the ceiling; it knows no page, no clock and no storage.
export interface CeilingSettings {
  /** the smallest and largest the ceiling is let be (triangles) */
  min: number;
  max: number;
  /** how many pictures are looked at before it decides */
  window: number;
  /** a mean time between pictures over this is too slow: the ceiling is cut (ms) */
  slowMs: number;
  /** a mean under this, with something drawn lower because of the ceiling, is fast: the ceiling creeps up (ms) */
  fastMs: number;
  /** by how much it is cut, and by how much it creeps */
  cut: number;
  creep: number;
  /** a gap longer than this is not a slow picture but a stop (a hidden tab, a file being read): it is not counted (ms) */
  stallMs: number;
}
export function createCeiling(start: number, s: CeilingSettings) {
  let value = Math.min(s.max, Math.max(s.min, start)),
    sum = 0,
    n = 0;
  return {
    value: (): number => value,
    /** one picture, `ms` after the one before it while the view was worked; `limited`: something was drawn lower because of the ceiling */
    frame(ms: number, limited: boolean): void {
      if (!(ms > 0) || ms > s.stallMs) return;
      sum += ms;
      if (++n < s.window) return;
      const mean = sum / n;
      sum = n = 0;
      if (mean > s.slowMs) value = Math.max(s.min, Math.round(value * s.cut));
      else if (mean < s.fastMs && limited) value = Math.min(s.max, Math.round(value * s.creep));
    },
    /** the ceiling is set from outside (a setting changed, or one remembered): what was counted is dropped */
    set(v: number): void {
      value = Math.min(s.max, Math.max(s.min, v));
      sum = n = 0;
    },
  };
}
