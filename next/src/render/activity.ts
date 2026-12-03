// Whether the view is being worked (`dec_render_ladder`): from a press (or a wheel) until a short settle after the release, so the drawing drops to its lower budget at once and climbs back only after the hand has stopped (no flicker between levels). The time is given, not read, so a test can say it.
export interface Activity {
  press(now: number): void;
  release(now: number): void;
  wheel(now: number): void;
  active(now: number): boolean;
}
export function createActivity(settleMs: number): Activity {
  let held = 0;
  let until = -Infinity;
  return {
    press(now) {
      held++;
      until = Math.max(until, now);
    },
    release(now) {
      held = Math.max(0, held - 1);
      until = Math.max(until, now + settleMs);
    },
    wheel(now) {
      until = Math.max(until, now + settleMs);
    },
    active: (now) => held > 0 || now < until,
  };
}
