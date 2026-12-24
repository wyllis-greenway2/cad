// The wheel and the trackpad (`in_079`): a wheel notch zooms, a trackpad's two-finger scroll pans like a phone screen, a pinch zooms; Safari's pinch comes as gestures.
import type { Intent, RawInput } from "../../shared/input.ts";
import { settings } from "../../shared/settings.ts";

import { scrollPans, wheelSign } from "../bindings.ts"; // (the rules the lessons read too)

type Wheel = Extract<RawInput, { kind: "wheel" }>;
type Gesture = Extract<RawInput, { kind: "gesture" }>;
type Mode = typeof settings.input.scrollMode;

export function createScroll(I: typeof settings.input) {
  let lastScroll = { t: -1e9, pans: false };
  let lastWheel = -1e9;
  let gestureScale = 1;

  /** A wheel notch, not a trackpad's fine step: a big whole number (a multiple of 120 in wheelDeltaY) or counted in lines. */
  const isNotch = (e: Wheel): boolean => e.unit === 1 || (e.dx === 0 && Number.isInteger(e.dy) && Math.abs(e.dy) >= 50 && (e.wheelDeltaY === null || e.wheelDeltaY % 120 === 0));
  /** Does this scroll pan (a trackpad's two-finger scroll, Shift + scroll) or zoom (a wheel notch, a pinch)? */
  function pans(e: Wheel, key: boolean): boolean {
    const set = scrollPans(I.scrollMode, e.mods, key); // (Ctrl is a pinch; the pan key, Alt, or Shift pans; the scrolling setting)
    if (set !== null) return set;
    // auto: a wheel notch is a big whole number (a multiple of 120 in wheelDeltaY) or counted in lines; a trackpad sends small, fine steps, often with a sideways part.
    // A gesture keeps its kind while its events (and their inertia) keep arriving.
    if (e.t - lastScroll.t < I.scrollNotchMs) return (lastScroll = { t: e.t, pans: lastScroll.pans }).pans;
    const notch = isNotch(e);
    lastScroll = { t: e.t, pans: !notch };
    return !notch;
  }

  return {
    /** `key`: the pan key (Alt, Option on a Mac) is held: two fingers pan in every direction, the way they slide (nothing swaps the axes as Shift does in the browser); the hand's one finger pans the same way, `recognizer.ts` */
    wheel(e: Wheel, key = false): Intent[] {
      const unit = e.unit === 1 ? 33 : 1;
      if (pans(e, key)) {
        // the view follows the fingers, like a phone screen
        const k = isNotch(e) ? 1 : I.trackpadPanScale; // (a wheel, counted in lines or in whole notches, is not a trackpad: a notch moves the view by its pixels, `touch-pans-mode-wheel-step`)
        const free = key || (e.mods.shift && e.dx !== 0 && e.dy !== 0); // (a browser that swaps the axes under Shift leaves one of them 0: that is a sideways pan; one that does not gives both)
        const px = (e.mods.shift && !free ? e.dx || e.dy : e.dx) * unit * k;
        const py = (e.mods.shift && !free ? 0 : e.dy) * unit * k;
        return [{ type: "pan", dx: -px, dy: -py }];
      }
      // zoom, with a speed limit: a single gesture can never fling the view to the limits
      const dt = Math.min(0.12, Math.max(0.008, (e.t - lastWheel) / 1000));
      lastWheel = e.t;
      const wanted = e.dy * unit * (e.mods.ctrl ? I.pinchZoomPerWheel : settings.view.zoomPerWheel) * wheelSign(I, e.mods, isNotch(e)); // (the wheel's direction is a choice in Settings, `in_2691` question 26: a wheel's notch only, a pinch and a trackpad's scroll are not turned round)
      const limit = Math.log(I.maxZoomFactorPerSecond) * dt;
      return [{ type: "zoom", factor: Math.exp(Math.min(limit, Math.max(-limit, wanted))), x: e.x, y: e.y }];
    },
    gesture(e: Gesture): Intent[] {
      if (e.phase === "start") { gestureScale = 1; return []; }
      if (e.phase === "end") return [];
      const k = gestureScale / (e.scale || 1);
      gestureScale = e.scale || 1;
      return [{ type: "zoom", factor: k, x: e.x, y: e.y }];
    },
    // the one value of the scrolling setting is `I.scrollMode`: the Settings page, the drawing sheet and the lessons read what is set here
    setMode: (m: Mode) => { I.scrollMode = m; },
    get mode() { return I.scrollMode; },
  };
}
