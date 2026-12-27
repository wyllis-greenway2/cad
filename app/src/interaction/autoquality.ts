// The Automatic picture quality (`dec_look_controls`): from the time between the frames the app draws anyway, a step down while they are slow and a step back up while they are fast again.
import { createSpeedWatch, type SpeedLimits } from "./speedcheck.ts";

const TOP = 3;
/** Frames at least this quick, the middle one of them, leave room for a step up, ms. */
const QUICK_MS = 20;

export function createAutoQuality(limits: SpeedLimits) {
  const watch = createSpeedWatch(limits);
  let step = TOP, quick: number[] = [], tries = 2; // (a model that is slow at a step would go down and up for ever: it goes up twice a visit at most)
  return {
    get step(): number { return step; },
    reset(): void { step = TOP; quick = []; tries = 2; watch.reset(); },
    /** True when the step changes. */
    add(ms: number, now: number): boolean {
      if (watch.add(ms, now)) {
        watch.reset(); quick = [];
        if (step === 0) return false;
        step--;
        return true;
      }
      if (step === TOP || tries === 0 || ms <= 0 || ms > limits.ignoreAboveMs) return false;
      quick.push(ms);
      if (quick.length < limits.frames * 3) return false;
      const middle = [...quick].sort((a, b) => a - b)[Math.floor(quick.length / 2)]!;
      quick = [];
      if (middle > QUICK_MS) return false;
      step++; tries--;
      return true;
    },
  };
}
