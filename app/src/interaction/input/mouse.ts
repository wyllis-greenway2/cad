// A mouse or a pen: click, right click = menu, right-drag or Alt + left-drag orbit, middle-drag or Shift + right-drag or Space + drag pan, left-drag on empty space orbits.
// The left button held down on one spot for a while (`in_235`) makes the intent `hold`: the cursor changes and the drag that follows, without letting up, draws a selection rectangle.
import type { Intent, RawInput } from "../../shared/input.ts";
import { settings } from "../../shared/settings.ts";
import { pressAction, type PressAction } from "../bindings.ts"; // (what each button does: the one list of controls, which the lessons read too)
import type { ClickCounter } from "./clicks.ts";

type Pointer = Extract<RawInput, { kind: "down" | "move" | "up" | "cancel" }>;
type Action = PressAction | "chord";
interface Drag { button: number; x0: number; y0: number; x: number; y: number; t0: number; moved: boolean; held: boolean; action: Action; shift: boolean; /** Ctrl or Cmd held (without Shift): a click adds like Shift, a rectangle takes out (`in_257`) */ ctrl: boolean }

export function createMouse(countClick: ClickCounter, spaceHeld: () => boolean, slopPx: () => number = () => settings.view.clickMovePx, holdMs: () => number = () => settings.input.boxHoldMs, /** the recogniser's settings of the controls (what each button does) */ I: typeof settings.input = settings.input) {
  let g: Drag | null = null;
  // A release in the middle of a drag that is followed at once by a press of the same button is a bounce, not a release (`in_1933`: the human's file showed a drag ended, and 70 to 110 ms later a press,
  // while the button was held all along; the line in hand was dropped and the view or a circle taken instead). The end of a drag is held back for `settings.input.bounceMs`: a press within it goes on with
  // the same drag from where the pointer is now; with none, the drag ends then (the tick says when).
  let bounced: { g: Drag; t: number } | null = null;
  let middle = { t: -1e9, x: 0, y: 0 }; // (the last click of the middle button)
  const flush = (): Intent[] => { if (!bounced) return []; bounced = null; return [{ type: "dragEnd" }]; };
  const feed = (e: Pointer): Intent[] => {
    if (bounced && e.kind === "down" && e.button === bounced.g.button && e.t - bounced.t < settings.input.bounceMs) { g = bounced.g; bounced = null; return []; } // (the same drag goes on)
    if (bounced && e.kind === "move" && e.t - bounced.t < settings.input.bounceMs) return []; // (not yet known whether it let go: the pointer's moves are neither the drag's nor a hover's)
    const ended = flush(); // (anything else, or later: it did let go)
    if (ended.length) return [...ended, ...feed(e)];
    if (e.kind === "down") {
      // both the left and the right button down together (one pressed while the other is held, still): a drag select begins at once, as a held left button does (`in_1281`); neither button then clicks or opens the menu
      if (g && !g.moved && g.action !== "chord" && g.button !== e.button && (g.button === 0 || g.button === 2) && (e.button === 0 || e.button === 2) && !spaceHeld()) {
        g = { ...g, button: 0, x0: e.x, y0: e.y, x: e.x, y: e.y, action: "chord", held: true, shift: e.mods.shift, ctrl: e.mods.ctrl && !e.mods.shift };
        return [{ type: "hold", x: e.x, y: e.y, shift: e.mods.shift, ...(e.mods.ctrl && !e.mods.shift ? { remove: true } : {}) }];
      }
      const lost = g?.moved && g.action !== "pan" ? [{ type: "dragEnd" } as Intent] : []; // a press while one is still down: the release of the first never came
      g = { button: e.button, x0: e.x, y0: e.y, x: e.x, y: e.y, t0: e.t, moved: false, held: false, action: pressAction(e.button, e.mods, spaceHeld(), I), shift: e.mods.shift, ctrl: e.mods.ctrl && !e.mods.shift };
      // Ctrl and the wheel's button: the round brush is there at the press, so the wheel sizes it before it moves; where there can be none, the button pans as ever
      if (e.button === 1 && g.ctrl) { g.held = true; return [...lost, { type: "hold", x: e.x, y: e.y, shift: false, remove: true, shape: "round" }]; }
      return lost;
    }
    if (e.kind === "move") {
      if (!g) return [{ type: "hover", x: e.x, y: e.y }];
      if (!g.moved && Math.hypot(e.x - g.x0, e.y - g.y0) < slopPx()) return [];
      const cont = g.moved;
      g.moved = true;
      const [dx, dy] = [e.x - g.x, e.y - g.y];
      g.x = e.x;
      g.y = e.y;
      // Ctrl and the right button draws a loop free
      if (!cont && g.button === 2 && g.ctrl && !g.held) return [{ type: "hold", x: g.x0, y: g.y0, shift: false, remove: true, shape: "free" }, { type: "orbit", dx, dy, x: e.x, y: e.y, view: true }];
      // Ctrl (Cmd) and a drag draws the selection rectangle at once, with no wait; where there can be none (a tool or an operation running, a handle) the drag goes on as it was
      const box: Intent[] = !cont && g.action === "click" && g.button === 0 && g.ctrl && !g.held ? [{ type: "hold", x: g.x0, y: g.y0, shift: false, remove: true }] : [];
      return [...box, g.action === "pan" ? { type: "pan", dx, dy } : { type: "orbit", dx, dy, x: e.x, y: e.y, ...(g.button !== 0 ? { view: true } : {}), ...(cont ? { cont: true } : {}) }];
    }
    const cur = g;
    g = null;
    if (cur?.action === "chord" || (cur?.button === 1 && cur.held)) return [{ type: "dragEnd" }]; // the rectangle is let go (a press that never moved picks nothing)
    if (cur?.moved && cur.action !== "pan") { bounced = { g: cur, t: e.t }; return []; } // the drag (of the camera, of a handle or of a rectangle) is over, unless the button is down again at once (a bounce)
    if (e.kind === "cancel" || !cur || cur.moved) return [];
    if (cur.action === "menu") return [{ type: "menu", x: e.x, y: e.y }];
    if (cur.action === "click") return [{ type: "click", x: e.x, y: e.y, count: countClick(e.x, e.y, e.t, false), shift: cur.shift || cur.ctrl }];
    if (cur.button === 1) { // (the middle button clicked twice on one spot: the view comes to the whole model, `in_2691` question 25, `in_2689`, `f360-typed-size-off-screen-no-fit`; counted apart from the left button's clicks, which it must not make double)
      const twice = e.t - middle.t < settings.input.multiClickMs && Math.hypot(e.x - middle.x, e.y - middle.y) < settings.input.multiClickPx;
      middle = twice ? { t: -1e9, x: 0, y: 0 } : { t: e.t, x: e.x, y: e.y };
      return twice ? [{ type: "fitAll" }] : [];
    }
    return [];
  };
  /** Time passes while a button is down: held still long enough, it is a hold. */
  feed.tick = (t: number): Intent[] => {
    if (bounced && t - bounced.t >= settings.input.bounceMs) return flush();
    if (!g || g.action !== "click" || g.moved || g.held || t - g.t0 < holdMs()) return [];
    g.held = true;
    return [{ type: "hold", x: g.x0, y: g.y0, shift: g.shift, ...(g.ctrl ? { remove: true } : {}) }];
  };
  return feed;
}
