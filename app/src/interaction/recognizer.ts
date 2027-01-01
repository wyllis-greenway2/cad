// The input recogniser (`prin_input_agnostic`): raw device records in, intents out. One table of gestures per device kind (`input/`); nothing after this mentions a device.
//   mouse and pen: click (double and triple counted by time and place), right click = menu, right-drag or Alt + left-drag orbit, the left button held still for a while then dragged draws a selection rectangle, middle-drag or Shift + right-drag
//     or Space + drag pan, left-drag on empty space orbits, wheel zooms, trackpad two-finger scroll pans (automatic classifier), pinch zooms.
//   finger: one-finger drag orbits, two fingers pan and pinch, tap, double tap, triple tap, long press = menu. While a figure is being drawn a finger has a cursor like a mouse's pointer (a handle that drags it, a tap on the handle sets the point).
import type { Intent, RawInput } from "../shared/input.ts";
import { settings } from "../shared/settings.ts";
import { fineGain } from "../shared/fine.ts";
import { createClickCounter } from "./input/clicks.ts";
import { createScroll } from "./input/scroll.ts";
import { createMouse } from "./input/mouse.ts";
import { createTouch } from "./input/touch.ts";
import { keyIntents } from "./input/keys.ts";
import { flyAction } from "./keymap.ts";

/** The keys that move the view in game mode (`settings.input.keys`, set in Settings like the others, `in_2698`): how much each goes forward and to the right. */
const FLY: Record<string, readonly [number, number]> = { flyForward: [1, 0], flyBack: [-1, 0], flyLeft: [0, -1], flyRight: [0, 1] };

export function createRecognizer(opts: { input?: typeof settings.input; /** the open operation takes a name or a formula for its number: letters are typed into it (not keys of the keymap or game mode) */ formula?: () => boolean; /** a number is being typed by the keys: a letter is typed into it too (a unit after a length; any other is refused there in words), not a tool's letter nor game mode (`in_2696`: typing always goes to an open box) */ typing?: () => boolean } = {}) {
  const I = opts.input ?? settings.input;
  const countClick = createClickCounter(I);
  const scroll = createScroll(I);
  let straight = false;
  let menuOn = false; // a menu is open in game mode: the view is fixed and the mouse and the wheel go round it (`in_467`)
  let drawing = false; // a drawing tool is armed: a click may wander more before it counts as turning the view
  const touch = createTouch(I, countClick, () => (drawing ? I.drawTouchSlopPx : I.touchSlopPx), () => drawing);
  let space = false;
  let spaceUsed = false; // (Space was held for a pan or for game mode: letting it go types no space)
  // Game mode (`in_300`, `in_302`; `dec_game_mode_hold_space`, `in_2696`, `in_2698`): the platform says when it begins and ends (a `game` record: it is on while Space is held, or Space switches it, by the choice in Settings; Esc, a window
  // that lost focus and a lost hold on the pointer end it). No letter begins it. While it is on the flying keys move the view, and the pointer, with no key needed and no button down, turns the view about the eye; the arrow keys turn it too.
  // All are smoothed over the ticks (the keys ease up to speed and down again, the pointer's movement is let out over a few ticks), so none is chunky.
  const fly = new Map<string, string>(); // (the flying keys that are down: the key, and which way it flies)
  // A key that was flying when game mode ended and is still down (`in_2702`: a flying key may be another action's key outside game mode, D is Dimension): the keyboard goes on repeating it, and those repeats must not
  // begin that other action (Space let go a moment before D would open the Dimension tool). It is spent until it is let go; a press that comes later than a repeat would (the key's release was never seen: the
  // window lost focus) is a new press. The key, and when it was last seen down.
  const spent = new Map<string, number>();
  // the arrow keys that are down (`in_2697`, `in_2698`): read as held keys at each tick and eased as the flying keys are, in game mode (the eye looks round) and outside it (the view goes round what it looks at, `in_2672`)
  const arrows = new Set<string>();
  const turn = { h: 0, v: 0 };
  const panArrows = new Set<string>(); // (the arrow keys that are down with Alt (Option): they pan the view, eased as the turning arrows are, `in_2894`)
  const pan = { h: 0, v: 0 };
  let game = false;
  let freed = false; // (Alt held in game mode: the pointer is let go, `in_391`)
  let dragged = 0;
  let gameDragged = false;
  let centre: [number, number] | null = null; // (where the pointer is held in game mode: the middle of the screen)
  let flyAt = 0;
  const vel = { f: 0, r: 0 };
  const pend = { x: 0, y: 0 };
  let last: [number, number] | null = null;
  let buttons = 0;
  const ease = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);
  const moving = (): boolean => game || arrows.size > 0 || panArrows.size > 0 || pan.h !== 0 || pan.v !== 0 || vel.f !== 0 || vel.r !== 0 || turn.h !== 0 || turn.v !== 0;
  const mouse = createMouse(countClick, () => space && !game /* (Space held is the flying itself: a press then is a click at the crosshair, not a pan, `in_2696`) */, () => (drawing ? (straight ? settings.view.leaveStraightPx : settings.view.drawClickMovePx) : settings.view.clickMovePx), () => I.boxHoldMs, I);

  function feed(e: RawInput): Intent[] {
    switch (e.kind) {
      case "key":
        // (a flying key still held when game mode ended: its repeats are nothing, neither a letter typed nor the action the key has outside game mode, until it is let go)
        if (!e.down) spent.delete(e.key.toLowerCase());
        else if (!game && spent.has(e.key.toLowerCase())) { const k = e.key.toLowerCase(); if (e.t - spent.get(k)! <= I.keyRepeatGapMs) { spent.set(k, e.t); return []; } spent.delete(k); }
        if (e.down && !game && !e.mods.ctrl && !e.mods.alt && /^[A-Za-z_=]$/.test(e.key) && opts.formula?.()) return [{ type: "typed", key: e.key, shift: e.mods.shift }]; // (a parameter's name for the number of a step, `history-parameters-cannot-drive-steps`)
        if (e.down && !game && !e.mods.ctrl && !e.mods.alt && /^[A-Za-z"']$/.test(e.key) && opts.typing?.()) return [{ type: "typed", key: e.key, shift: e.mods.shift }]; // (`1e1` and `10mm` typed for a size fired E, M and C: the figure was dropped and another extruded, `in_2689`, `precise-hotkeys-fire-inside-typed-number`; the foot mark too, `5'`, `dec_length_formats`, `in_4151`)
        if (e.key === "Alt") { freed = e.down && game; if (!e.down) panArrows.clear(); return []; } // (Alt let go: the arrows stop panning)
        if (e.key === " ") { // (held, a drag pans, outside game mode; whether it begins or ends game mode is the platform's to say, below. In a number being typed it is the space of `1 1/2` and `5' 3` as well, `dec_length_formats`, `in_4151`: written when the key is let go, and only when it was not held for a pan or for game mode, so a pan in the middle of a number writes nothing into it)
          if (e.down) { if (!space) spaceUsed = false; space = true; return []; }
          space = false;
          return !spaceUsed && !game && !e.mods.ctrl && !e.mods.alt && opts.typing?.() ? [{ type: "typed", key: " ", shift: false }] : [];
        }
        if (/^Arrow(Left|Right|Up|Down)$/.test(e.key)) {
          if (!e.down) { arrows.delete(e.key); panArrows.delete(e.key); }
          else if (!game && e.mods.alt && !e.mods.ctrl) { // (Alt or Option with an arrow pans the view, `in_2894`)
            if (!moving()) flyAt = e.t;
            panArrows.add(e.key);
            return [];
          } else if (!e.mods.ctrl && !e.mods.alt) {
            if (!moving()) flyAt = e.t; // (from rest: time is counted from this press)
            arrows.add(e.key);
            if (game) return []; // (while flying the arrows look around and nothing else, `in_2698`; outside it the press is still told on below: the numbers of an operation, a menu and the ring are stepped by it)
          }
        }
        // no letter begins game mode (`in_2696`, `in_2698`; it was `in_469`, `in_2639`): the flying keys move the view only while it is on. Shift held with one (a selection being added to) does not stop it flying, and that holds when
        // Shift with that key is another action's outside game mode (a preset's Shift+W, Revolve, or a key the person set, `in_2705`): in game mode a flying key flies and is nothing else, with Shift as without
        // A flying key may be another action's key too (`in_2702`): in game mode it flies and is nothing else, outside it the flying is not asked and the key is the other action's (`keyAction` never answers a flying).
        if (game && !e.down && fly.delete(e.key.toLowerCase())) return [];
        if (game && e.down) { const a = flyAction(e.key, e.mods, I.keys, e.code) ?? (e.mods.shift ? flyAction(e.key, { ...e.mods, shift: false }, I.keys, e.code) : null); if (a) { fly.set(e.key.toLowerCase(), a); return []; } }
        if (game && e.down && e.key === "Escape") return []; // (the key ends game mode, which the platform says next, and does nothing more)
        return e.down ? keyIntents(e, I, !!opts.typing?.() || !!opts.formula?.()) : [];
      case "game": // (`dec_game_mode_hold_space`: Space held or let go, Space pressed, the View menu, Esc, a window that lost focus, a lost hold on the pointer)
        if (e.on) spaceUsed = true;
        if (e.on === game) return [];
        if (!moving()) flyAt = e.t;
        spent.clear();
        if (!e.on) for (const k of fly.keys()) spent.set(k, e.t); // (the flying keys still down: their repeats are not presses of what they are outside game mode)
        game = e.on; freed = false; gameDragged = false; fly.clear(); pend.x = pend.y = 0; panArrows.clear(); pan.h = pan.v = 0;
        turn.h = turn.v = 0; // (an arrow still down turns the other way round from here, about the eye or about what is looked at: it comes up to speed again, it does not carry on)
        return [];
      case "wheel": return scroll.wheel(e, e.mods.alt && !game); // (Alt (Option) held: two fingers pan every way)
      case "gesture": return scroll.gesture(e);
      case "leave": return [{ type: "hoverEnd" }];
      case "tick": {
        const out: Intent[] = [];
        if (menuOn && game) { fly.clear(); vel.f = vel.r = 0; turn.h = turn.v = 0; pend.x = pend.y = 0; return [...touch.tick(e.t), ...mouse.tick(e.t)]; } // (the view is fixed while the menu is open, `in_467`)
        if (moving()) {
          const dt = Math.min(0.1, Math.max(0, (e.t - flyAt) / 1000));
          flyAt = e.t;
          const k = ease(dt, settings.input.flyEaseSec);
          const unit = (x: number): number => Math.max(-1, Math.min(1, x));
          let [f, r] = [0, 0];
          for (const a of fly.values()) { f += FLY[a]![0]; r += FLY[a]![1]; }
          vel.f += (unit(f) - vel.f) * k;
          vel.r += (unit(r) - vel.r) * k;
          if (Math.abs(vel.f) < 0.005) vel.f = 0;
          if (Math.abs(vel.r) < 0.005) vel.r = 0;
          if (vel.f || vel.r) out.push({ type: "walk", forward: vel.f, right: vel.r, dt });
          // Alt + the arrow keys pan, eased the same way (`in_2894`): the model moves the way the arrow points, as a drag in that direction would
          pan.h += ((panArrows.has("ArrowRight") ? 1 : 0) - (panArrows.has("ArrowLeft") ? 1 : 0) - pan.h) * k;
          pan.v += ((panArrows.has("ArrowDown") ? 1 : 0) - (panArrows.has("ArrowUp") ? 1 : 0) - pan.v) * k;
          if (Math.abs(pan.h) < 0.005) pan.h = 0;
          if (Math.abs(pan.v) < 0.005) pan.v = 0;
          if (pan.h || pan.v) out.push({ type: "pan", dx: pan.h * I.arrowPanPxPerSec * dt, dy: pan.v * I.arrowPanPxPerSec * dt });
          // the arrow keys, eased the same way (`in_2697`: "the pan is really not smooth with arrow keys"; `in_2698`): what the view turns by is the speed times the time held, so a tap is still a small nudge
          const fromRest = !turn.h && !turn.v;
          turn.h += ((arrows.has("ArrowRight") ? 1 : 0) - (arrows.has("ArrowLeft") ? 1 : 0) - turn.h) * k;
          turn.v += ((arrows.has("ArrowUp") ? 1 : 0) - (arrows.has("ArrowDown") ? 1 : 0) - turn.v) * k;
          if (Math.abs(turn.h) < 0.005) turn.h = 0;
          if (Math.abs(turn.v) < 0.005) turn.v = 0;
          if (turn.h || turn.v) out.push({ type: "turn", right: turn.h * (game ? I.arrowTurnGameRadPerSec : I.arrowTurnRadPerSec) * dt, up: turn.v * (game ? I.arrowTurnGameRadPerSec : I.arrowTurnRadPerSec) * dt, eye: game, ...(fromRest ? { start: true as const } : {}) });
          const m = ease(dt, settings.input.flyLookSec);
          const [dx, dy] = [pend.x * m, pend.y * m];
          pend.x -= dx; pend.y -= dy;
          if (Math.abs(dx) > 0.01 || Math.abs(dy) > 0.01) out.push({ type: "swivel", dx, dy });
          if (out.length && game && centre && !freed) out.push(gameDragged ? { type: "orbit", dx: 0, dy: 0, x: centre[0], y: centre[1] } : { type: "hover", x: centre[0], y: centre[1] }); // (the view moved under the pointer that is held at the middle: what it is over changes, and a drag in hand follows the crosshair, `in_391`)
        }
        return [...out, ...touch.tick(e.t), ...mouse.tick(e.t)];
      }
      default: {
        if (e.kind === "down" && space) spaceUsed = true;
        if (e.device === "touch") return touch.pointer(e);
        if (freed) { last = [e.x, e.y]; return mouse(e); } // (Alt: the pointer is free to use the bubbles and icons, `in_391`)
        if (e.kind === "down") buttons++; else if ((e.kind === "up" || e.kind === "cancel") && buttons > 0) buttons--;
        if (e.kind === "move" && game && e.dx !== undefined && menuOn) return [{ type: "menuTurn", dx: e.dx, dy: e.dy! }]; // (the mouse turns the menu's selection, not the view, `in_467`)
        if (e.kind === "move" && game && e.dx !== undefined) { // (the pointer is held at the middle, `in_304`)
          centre = [e.x, e.y];
          { const g = fineGain(Math.hypot(e.dx, e.dy!)); pend.x += e.dx * I.flyLookScale * g; pend.y += e.dy! * I.flyLookScale * g; } // (the mouse turns the view, with a button down too: what is being worked follows the crosshair)
          if (buttons > 0) {
            dragged += Math.abs(e.dx) + Math.abs(e.dy!);
            if (dragged > 3 || gameDragged) { gameDragged = true; return [{ type: "orbit", dx: 0, dy: 0, x: e.x, y: e.y }]; } // (a drag begun at the crosshair: the same drag as outside the mode, worked from where the crosshair is)
            return [];
          }
          return [{ type: "hover", x: e.x, y: e.y }];
        }
        if (e.kind === "down" && game) { dragged = 0; gameDragged = false; }
        if ((e.kind === "up" || e.kind === "cancel") && game && gameDragged) { gameDragged = false; dragged = 0; mouse({ ...e, kind: "cancel" }); return [{ type: "dragEnd" }]; } // (a drag is over; it is no click)
        if (e.kind === "move" && game && !buttons && last) { const g = fineGain(Math.hypot(e.x - last[0], e.y - last[1])); pend.x += (e.x - last[0]) * I.flyLookScale * g; pend.y += (e.y - last[1]) * I.flyLookScale * g; last = [e.x, e.y]; return []; }
        // Alt (Option) held and one finger (or the mouse) gliding with no button down: the view follows it, in every direction (a trackpad's two fingers reach the page as scrolls the browser may lock to one way; one finger is live x and y, `in_2648`)
        if (e.kind === "move" && e.mods.alt && !buttons && !game && last) { const [dx, dy] = [e.x - last[0], e.y - last[1]]; last = [e.x, e.y]; return dx || dy ? [{ type: "pan", dx, dy }] : []; }
        last = [e.x, e.y];
        return mouse(e);
      }
    }
  }
  return { feed, get game() { return game; }, setDrawing: (on: boolean, flat = false) => { drawing = on; straight = flat; }, setMenu: (on: boolean) => { menuOn = on; }, setTouchHelper: touch.setHelper, touchHeld: touch.held, setScrollMode: scroll.setMode, get scrollMode() { return scroll.mode; } };
}
