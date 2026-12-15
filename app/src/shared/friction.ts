// Friction found by rule (`dec_feedback_and_friction` point 4, `in_2780`): patterns in the events that say a person is looking for something and not finding it, or repeating what does not work, found with no one reading a session.
// Pure: `signalsAtEnd` looks at the events up to the newest and says which patterns it completes; `watchFriction` listens to a recorder and records each as a `friction` event (one for an episode: a signal is not told again
// for `COOLDOWN_MS`). The thresholds are first guesses to be tuned on real use; each is a number in `RULES` and nothing else.
import type { Recorder, Stamped } from "./usage.ts";

export type FrictionName = "repeated_unbound_key" | "repeated_unhandled_gesture" | "repeated_error" | "undo_redo_loop" | "undo_right_after" | "tools_tried_and_dropped" | "menu_hunting" | "rapid_clicks" | "idle_with_tool" | "step_removed_soon" | "help_after_trouble";

/** Each rule's window and count, ms. */
export const RULES = {
  unboundKey: { ms: 30_000, n: 3 }, unhandledGesture: { ms: 15_000, n: 3 }, error: { ms: 60_000, n: 3 },
  undoRedo: { ms: 20_000, n: 4 }, undoRightAfter: { ms: 120_000, n: 3, gapMs: 3_000 }, toolDropped: { ms: 40_000, n: 3, gapMs: 5_000 },
  menuHunting: { ms: 30_000, n: 4 }, rapidClicks: { ms: 2_000, n: 5 }, helpAfter: { ms: 60_000 },
  /** a step taken away within `gapMs` of one made, `n` times in `ms` */ stepRemoved: { ms: 120_000, n: 2, gapMs: 10_000 },
} as const;
export const COOLDOWN_MS = 30_000;
export interface Signal { name: FrictionName; detail: string }

const intents = (ev: Stamped[]): (Stamped & { kind: "intent" })[] => ev.filter((e): e is Stamped & { kind: "intent" } => e.kind === "intent");
const since = (ev: Stamped[], ms: number): Stamped[] => { const to = ev[ev.length - 1]!.t - ms; let i = ev.length; while (i > 0 && ev[i - 1]!.t >= to) i--; return ev.slice(i); };
/** Intents that are only looking, not doing: a menu or the ring being opened and shut, a click that picks. */
const LOOKING = new Set(["menu", "escape", "click", "menuTurn", "hoverEnd", "panel"]);

/** The patterns the newest event completes (the events end at it). */
export function signalsAtEnd(ev: Stamped[]): Signal[] {
  const last = ev[ev.length - 1];
  if (!last) return [];
  const out: Signal[] = [];
  const R = RULES;
  if (last.kind === "key_unbound") {
    const n = since(ev, R.unboundKey.ms).filter((e) => e.kind === "key_unbound" && e.chord === last.chord).length;
    if (n >= R.unboundKey.n) out.push({ name: "repeated_unbound_key", detail: `${last.chord} x${n}` });
  }
  if (last.kind === "gesture_unhandled") {
    const n = since(ev, R.unhandledGesture.ms).filter((e) => e.kind === "gesture_unhandled" && e.gesture === last.gesture).length;
    if (n >= R.unhandledGesture.n) out.push({ name: "repeated_unhandled_gesture", detail: `${last.gesture} x${n}` });
  }
  if (last.kind === "error") {
    const n = since(ev, R.error.ms).filter((e) => e.kind === "error").length;
    if (n >= R.error.n) out.push({ name: "repeated_error", detail: `${n} errors` });
  }
  if (last.kind === "intent") {
    const win = intents(since(ev, R.undoRedo.ms)).filter((e) => e.name === "undo" || e.name === "redo");
    if ((last.name === "undo" || last.name === "redo") && win.length >= R.undoRedo.n && win.some((e) => e.name === "undo") && win.some((e) => e.name === "redo")) out.push({ name: "undo_redo_loop", detail: `${win.length} undo and redo` });
    if (last.name === "undo") { // undone right after something was done, again and again: the result was not what was meant
      const its = intents(since(ev, R.undoRightAfter.ms));
      const n = its.filter((e, i) => e.name === "undo" && i > 0 && its[i - 1]!.name !== "undo" && its[i - 1]!.name !== "redo" && e.t - its[i - 1]!.t <= R.undoRightAfter.gapMs).length;
      if (n >= R.undoRightAfter.n) out.push({ name: "undo_right_after", detail: `${n} times` });
    }
    if (last.name === "escape") { // a tool begun and given up within seconds, again and again: looking for the right one
      const its = intents(since(ev, R.toolDropped.ms));
      const n = its.filter((e, i) => e.name === "escape" && i > 0 && its[i - 1]!.name.startsWith("begin:") && e.t - its[i - 1]!.t <= R.toolDropped.gapMs).length;
      if (n >= R.toolDropped.n) out.push({ name: "tools_tried_and_dropped", detail: `${n} tools` });
    }
    if (last.name === "menu" || last.name === "escape") { // a menu or the ring opened again and again and nothing done from it
      const its = intents(since(ev, R.menuHunting.ms));
      let from = its.length; while (from > 0 && LOOKING.has(its[from - 1]!.name)) from--; // (the run of looking at the end: what was done before it does not count)
      const menus = its.slice(from).filter((e) => e.name === "menu").length;
      if (menus >= R.menuHunting.n) out.push({ name: "menu_hunting", detail: `${menus} menus` });
    }
    if (last.name === "click") {
      const n = intents(since(ev, R.rapidClicks.ms)).filter((e) => e.name === "click").length;
      if (n >= R.rapidClicks.n) out.push({ name: "rapid_clicks", detail: `${n} in ${R.rapidClicks.ms / 1000} s` });
    }
  }
  if (last.kind === "idle") out.push({ name: "idle_with_tool", detail: `${last.context} ${last.secs} s` }); // (the stillness is told once, at its threshold: one is a sign)
  if (last.kind === "step" && last.change === "removed") { // a step made and taken away at once, again: the result was not what was meant
    const steps = since(ev, R.stepRemoved.ms).filter((e): e is Stamped & { kind: "step" } => e.kind === "step");
    const n = steps.filter((e, i) => e.change === "removed" && i > 0 && steps[i - 1]!.change === "made" && e.t - steps[i - 1]!.t <= R.stepRemoved.gapMs).length;
    if (n >= R.stepRemoved.n) out.push({ name: "step_removed_soon", detail: `${n} times` });
  }
  if (last.kind === "help" && last.step === "open") { // the path to a request: trouble just before it
    const before = since(ev, R.helpAfter.ms).filter((e) => e.kind === "friction" || e.kind === "error" || e.kind === "key_unbound" || e.kind === "gesture_unhandled");
    if (before.length) out.push({ name: "help_after_trouble", detail: `${before.length} signs before` });
  }
  return out;
}

/**
 * Listen to a recorder and record a `friction` event for each pattern found; the same signal is not told again within `COOLDOWN_MS`. `context` names the tool open. Returns the way to stop.
 * (`friction` events do not feed the rules, but `help_after_trouble` reads them.)
 */
export function watchFriction(rec: Recorder, context: () => string): () => void {
  const told = new Map<FrictionName, number>();
  return rec.listen((ev) => {
    const last = ev[ev.length - 1]!;
    if (last.kind === "friction") return;
    for (const s of signalsAtEnd(ev)) {
      const was = told.get(s.name);
      if (was !== undefined && last.t - was < COOLDOWN_MS) continue;
      told.set(s.name, last.t);
      rec.record({ kind: "friction", signal: `${s.name} ${s.detail}`.trim(), context: context() });
    }
  });
}
