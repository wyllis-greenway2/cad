// The Automatic picture quality (`dec_look_controls`): from the time between the frames the app draws anyway, a step down while they are slow and a step back up while they are fast again.
import { createSpeedWatch, type SpeedLimits } from "./speedcheck.ts";

const TOP = 3;
// Speed and beauty are weighed against each other (`dec_look_controls`): each further step down asks for a slower picture than the one before, so the slower it is the more it leans to speed.
/** Leaving step 3, 2, 1 downward takes a middle frame this many times `slowMs` (33, 50, 80 ms: 30, 20, 12 frames a second). */
const DOWN = [Infinity, 2.4, 1.5, 1];
/** A step up to 1, 2, 3 takes a middle frame at least this quick, ms (well under what would step it down again). */
const UP = [0, 45, 28, 18];

export function createAutoQuality(limits: SpeedLimits) {
  let step = TOP;
  const watch = createSpeedWatch({ ...limits, get slowMs() { return limits.slowMs * DOWN[step]!; } });
  let quick: number[] = [], tries = 2; // (a model that is slow at a step would go down and up for ever: it goes up twice a visit at most)
  let effects = true; // (the fade of a changed body: given up first, before any sharpness)
  return {
    get step(): number { return step; },
    get effects(): boolean { return effects; },
    reset(): void { step = TOP; effects = true; quick = []; tries = 2; watch.reset(); },
    /** True when the step or the effects change. */
    add(ms: number, now: number): boolean {
      if (watch.add(ms, now)) {
        watch.reset(); quick = [];
        if (step === 0) return false;
        if (step === TOP && effects) effects = false; else step--;
        return true;
      }
      if ((step === TOP && effects) || tries === 0 || ms <= 0 || ms > limits.ignoreAboveMs) return false;
      quick.push(ms);
      if (quick.length < limits.frames * 3) return false;
      const middle = [...quick].sort((a, b) => a - b)[Math.floor(quick.length / 2)]!;
      quick = [];
      if (middle > UP[Math.min(TOP, step + 1)]!) return false;
      if (step === TOP) effects = true; else step++;
      tries--;
      return true;
    },
  };
}
