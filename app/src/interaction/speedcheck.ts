// The speed check (`dec_speed_check`, `in_3488` answer 10): how long the frames the app draws anyway take, and when they are slow the help that is offered. Nothing is measured apart, nothing is kept or sent, and
// no setting is changed here: the page changes them only when the person says yes in the box described below.
import type { Dialog } from "./transfer.ts";

export interface SpeedLimits { /** how many of the last frames are judged */ frames: number; /** the middle one of them this long or longer is slow, ms */ slowMs: number; /** a longer gap was not drawing (the tab was away, a long job), ms */ ignoreAboveMs: number; /** nothing is measured this long after the page starts, ms */ warmupMs: number }

export function createSpeedWatch(limits: SpeedLimits) {
  let last: number[] = [], slow = false;
  return {
    /** Found slow; it stays so until `reset`. */
    get slow(): boolean { return slow; },
    /** `ms`: from a frame that drew to the next one; `now`: the time since the page started. True the one time it is found slow. */
    add(ms: number, now: number): boolean {
      if (slow || now < limits.warmupMs || ms <= 0 || ms > limits.ignoreAboveMs) return false;
      last.push(ms);
      if (last.length > limits.frames) last.shift();
      if (last.length < limits.frames) return false;
      slow = [...last].sort((a, b) => a - b)[Math.floor(last.length / 2)]! >= limits.slowMs;
      if (slow) last = [];
      return slow;
    },
    reset(): void { last = []; slow = false; },
  };
}

/** The name the browser gives its graphics says it draws without the graphics card (acceleration off, or none). */
export const drawsInSoftware = (name: string): boolean => /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);

export interface SpeedState { /** Light graphics is off */ sharp: boolean; /** Plain surfaces is off */ glossy: boolean; software: boolean }
/** There is something to offer: a quality setting to lower, or graphics acceleration to turn on. */
export const speedHelpUseful = (s: SpeedState): boolean => s.sharp || s.glossy || s.software;

/** The box of the help: the tick for the quality settings (only while one of them can be lowered) and plain advice. A finger's device has no acceleration setting to name, unless it draws in software. */
export function speedDialog(s: SpeedState, touch: boolean): Dialog {
  const lower = s.sharp || s.glossy;
  const advice = (id: string, label: string, value: string) => ({ id, label, type: "text" as const, readonly: true, multiline: true, value });
  return {
    title: "Speed help", ok: lower ? "Apply" : "Done",
    fields: [
      ...(lower ? [{ id: "lower", label: "Performance", type: "check" as const, value: true, note: "Lower the picture quality (Settings, Performance)" }] : []),
      ...(s.software ? [advice("browser", "Browser", "Graphics acceleration looks off. Turn it on in the browser's settings.")] : touch ? [] : [advice("browser", "Browser", "Turn on graphics acceleration in the browser's settings.")]),
      advice("device", "Device", "Close other tabs and apps. Let a hot device cool."),
    ],
  };
}
