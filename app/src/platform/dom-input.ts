// The web implementation of the platform's input (`dec_platform_web_portable`): DOM pointer, wheel, gesture and key events become plain RawInput records on the bus.
// It knows nothing about parts, selection or the camera. A desktop or mobile wrapper provides its own version of this file.
import type { Bus } from "../shared/events.ts";
import type { RawInput, Mods, Device } from "../shared/input.ts";

export type InputBus = Bus<{ input: RawInput }>;

const modsOf = (e: { shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean }): Mods => ({ shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey });
const deviceOf = (t: string): Device => (t === "touch" ? "touch" : t === "pen" ? "pen" : "mouse");
import { settings } from "../shared/settings.ts";
const TICK_MS = 50;
const GAME_TICK_MS = 16;

/**
 * Report the device events of `el` (and the keyboard) on the bus. Returns a function that stops reporting. `typing` says a number or a formula is being typed by the keys: Space then begins no game mode
 * (`dec_game_mode_hold_space` point 6: Space does nothing while a number or name box is open; a box of the page that has the focus keeps its keys in any case).
 * Game mode is this file's to begin and end, since it is what holds the pointer, and it says so on the bus (a `game` record) so the recogniser is never in a game mode the pointer is not held for: Space held
 * (or pressed, by `settings.input.spaceFly`), the View menu, Esc, the window losing focus, the hold on the pointer lost (`in_2696`, `in_2698`).
 */
export function attachInput(el: HTMLElement, bus: InputBus, typing?: () => boolean): (() => void) & { toggleGame(): void } {
  const now = () => performance.now();
  const at = (e: { clientX: number; clientY: number }) => {
    const r = el.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const down = new Set<number>();
  let lastUp = -Infinity;
  let spaceDown = false; // (Space held: game mode is on while it is, `in_2696`. With the choice "toggle" in Settings a drag with it pans, so only a Space pressed and let go alone turns game mode on or off, `in_383`)
  let freed = false; // (Alt held in game mode: the pointer is let go to use the bubbles and icons, and taken back when it is let go, `in_391`)
  let spaceUsed = false;
  let spaceWas = false; // (Space was down, as this file saw it, when it was last let go)
  const arrows = new Set<string>(); // (the arrow keys that are down: time must pass while one is, for the view to turn smoothly, `in_2697`)
  let lastFly = -Infinity; // (when game mode ended or the last arrow was let go: time goes on passing a little longer, for the view to come to rest)
  const locked = () => document.pointerLockElement === el;
  let game = false; // (game mode, `in_302`, `in_304`: on while Space is held, or switched by it, with no time limit (`in_383`, `in_2696`): time must pass for the view to move and turn, at a finer step)
  let timer: ReturnType<typeof setInterval> | null = null;
  let tickMs = 0;
  let lockTries = 0;
  const takeLock = (): void => { try { void (el.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => retryLock()); } catch { /* no lock: the pointer moves as it does, and the mode still works */ } };
  // a lock the browser refused (asked again too soon after the last was let go, as when Space is pressed over and over) is asked for again a moment later, while the mode is still on, so the mode is not left running with the pointer free (the crosshair and the teal circle apart)
  const retryLock = (): void => { if (game && !freed && !locked() && lockTries++ < 20) setTimeout(() => { if (game && !freed && !locked()) takeLock(); }, 60); };
  const startGame = () => { if (game) return; game = true; freed = false; lockTries = 0; bus.emit("input", { kind: "game", on: true, t: now() }); takeLock(); ticking(); };
  const endGame = () => { if (!game) return; game = false; freed = false; lastFly = now(); bus.emit("input", { kind: "game", on: false, t: now() }); if (locked()) document.exitPointerLock(); ticking(); };
  const ticking = () => {
    const want = game || arrows.size || now() - lastFly < settings.input.flyEaseSec * 6000 /* (six times the easing: at rest to within half a hundredth of full speed) */ ? GAME_TICK_MS : down.size || now() - lastUp < 400 ? TICK_MS : 0; // (and for a moment after a release: the end of a drag is held back a little, to see whether the button only bounced, `in_1933`)
    if (want !== tickMs) { if (timer) clearInterval(timer); timer = want ? setInterval(() => { bus.emit("input", { kind: "tick", t: now() }); if (game) syncHover(); ticking(); }, want) : null; tickMs = want; }
  };
  const listeners: [EventTarget, string, (e: never) => void, AddEventListenerOptions?][] = [];
  const on = <E extends Event>(t: EventTarget, type: string, fn: (e: E) => void, o?: AddEventListenerOptions) => {
    t.addEventListener(type, fn as EventListener, o);
    listeners.push([t, type, fn as (e: never) => void, o]);
  };

  // game mode's crosshair works the bubbles, icons and fields of the page as a pointer does (`in_467`): what is under the middle of the view is hovered, pressed and clicked with the events a mouse would give it
  let chain: Element[] = [];
  let pressed: Element | null = null;
  const underCrosshair = (): Element | null => {
    const r = el.getBoundingClientRect();
    const t = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return t && t !== el && !el.contains(t) && t !== document.body && t !== document.documentElement ? t : null;
  };
  const fire = (t: Element, type: string, extra: { bubbles?: boolean; button?: number } = {}): void => {
    const r = el.getBoundingClientRect();
    const init = { bubbles: extra.bubbles ?? true, cancelable: true, composed: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, button: extra.button ?? 0, buttons: type.endsWith("down") ? 1 << (extra.button ?? 0) : 0, view: window };
    t.dispatchEvent(type.startsWith("pointer") ? new PointerEvent(type, { ...init, pointerId: 1, pointerType: "mouse", isPrimary: true }) : new MouseEvent(type, init));
  };
  const syncHover = (): void => {
    if (!game || !locked()) { if (chain.length) { for (const a of chain) { fire(a, "pointerleave", { bubbles: false }); fire(a, "mouseleave", { bubbles: false }); } chain = []; } return; }
    const t = underCrosshair();
    const now: Element[] = [];
    for (let a: Element | null = t; a && a !== document.body; a = a.parentElement) now.push(a);
    for (const a of chain) if (!now.includes(a)) { fire(a, "pointerleave", { bubbles: false }); fire(a, "mouseleave", { bubbles: false }); }
    for (const a of [...now].reverse()) if (!chain.includes(a)) { fire(a, "pointerenter", { bubbles: false }); fire(a, "mouseenter", { bubbles: false }); }
    if (t) { fire(t, "pointermove"); fire(t, "mousemove"); }
    chain = now;
  };
  const centre = (): [number, number] => { const r = el.getBoundingClientRect(); return [r.width / 2, r.height / 2]; };
  const pointer = (kind0: "down" | "move" | "up" | "cancel") => (e: PointerEvent) => {
    // A second mouse button pressed or let go while one is held is not a pointerdown or a pointerup in a browser: it comes as a move whose `button` says which one changed (-1 on a real move). It is told on as
    // the press or the release it is, so both buttons together are seen (`in_2030`: the drag select of both buttons, `in_1281`, was in the recogniser but never got the second press).
    const chord = kind0 === "move" && e.pointerType === "mouse" && e.button >= 0 && e.buttons !== 0;
    const kind: "down" | "move" | "up" | "cancel" = chord ? (e.buttons & [1, 4, 2][e.button]! ? "down" : "up") : kind0;
    if (game && locked() && e.pointerType === "mouse" && !freed) { // (what the crosshair is over in the page takes the press, not the view, `in_467`)
      if (kind === "move") syncHover();
      const t = kind === "down" ? underCrosshair() : kind === "up" ? pressed : null;
      if (kind === "down" && t) {
        pressed = t;
        fire(t, "pointerdown", { button: e.button }); fire(t, "mousedown", { button: e.button });
        if (t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) t.focus();
        return;
      }
      if (kind === "up" && t) {
        pressed = null;
        fire(t, "pointerup", { button: e.button }); fire(t, "mouseup", { button: e.button });
        if (e.button === 0) fire(t, "click", { button: 0 });
        return;
      }
    }
    const held = game && locked() && e.pointerType === "mouse"; // (game mode: the pointer is held at the middle of the screen and only its movement counts, `in_304`)
    const [x, y] = held ? centre() : at(e);
    // a mouse button released where the page could not see it (over the menu, a context menu, another window): the drag it began is over, not carried on by every later move (`in_144`)
    if (kind === "move" && e.pointerType === "mouse" && e.buttons === 0 && down.has(e.pointerId)) {
      down.delete(e.pointerId);
      bus.emit("input", { kind: "cancel", id: e.pointerId, device: "mouse", x, y, button: 0, mods: modsOf(e), t: now() });
    }
    if (kind === "down" && spaceDown) spaceUsed = true;
    if (kind === "down") {
      try { el.setPointerCapture(e.pointerId); } catch { /* a synthetic event has nothing to capture */ }
      down.add(e.pointerId);
    } else if ((kind === "up" && !chord) || kind === "cancel") { down.delete(e.pointerId); lastUp = now(); } // (one of two buttons let go: the pointer is still down)
    ticking();
    bus.emit("input", { kind, id: e.pointerId, device: deviceOf(e.pointerType), x, y, ...(held && kind === "move" ? { dx: e.movementX, dy: e.movementY } : {}), button: e.button, mods: modsOf(e), t: now() });
  };
  on<PointerEvent>(el, "pointerdown", pointer("down"));
  // a second finger that lands on a button, a bubble or the bottom bar while one is on the view still pinches and pans with it (`touch-gestures-dead-on-overlays`, `in_2680`): its press is the view's, and the view keeps its moves, as a finger on the view has
  on<PointerEvent>(window, "pointerdown", (e) => { if (e.pointerType === "touch" && down.size >= 1 && !down.has(e.pointerId) && e.target instanceof Node && !el.contains(e.target)) pointer("down")(e); }, { capture: true });
  on<PointerEvent>(el, "pointermove", pointer("move"));
  on<PointerEvent>(el, "pointerup", pointer("up"));
  on<PointerEvent>(el, "pointercancel", pointer("cancel"));
  on<PointerEvent>(el, "pointerleave", (e) => { if (!down.has(e.pointerId)) bus.emit("input", { kind: "leave", t: now() }); });
  on<Event>(el, "contextmenu", (e) => e.preventDefault());
  // the pointer held at the middle (`in_304`): when it is let go (Esc, or the page lost focus) game mode is over; when it is taken, the recogniser is told where the middle is
  on<Event>(document, "pointerlockchange", () => {
    if (locked() && !game) { document.exitPointerLock(); return; } // (a lock granted after the mode was already over: let it go, or the pointer stays held with nothing using it)
    if (locked()) { lockTries = 0; const [x, y] = centre(); bus.emit("input", { kind: "move", id: 1, device: "mouse", x, y, dx: 0, dy: 0, button: 0, mods: { shift: false, ctrl: false, alt: false }, t: now() }); }
    else if (game && !freed && lockTries < 20 && lockTries > 0) retryLock(); // (let go at once after being taken: asked for again)
    else if (game && !freed) { bus.emit("input", { kind: "key", key: "Escape", down: true, mods: { shift: false, ctrl: false, alt: false }, t: now() }); endGame(); } // (the hold on the pointer is lost: flying is over, `dec_game_mode_hold_space` point 6. The browser may keep the Esc that let it go to itself, so the key is told on here: a ring that is open ends with it, `in_542`; flying, it is nothing else's)
  });
  // the window loses focus: flying is over, and every key that was down is taken as let go, since its release will not be seen (`dec_game_mode_hold_space` point 6)
  on<Event>(window, "blur", () => { endGame(); if (spaceDown) bus.emit("input", { kind: "key", key: " ", down: false, mods: { shift: false, ctrl: false, alt: false }, t: now() }); /* (Space too: the recogniser would else go on taking it as held, and every drag would pan) */ spaceDown = spaceWas = spaceUsed = false; for (const k of arrows) bus.emit("input", { kind: "key", key: k, down: false, mods: { shift: false, ctrl: false, alt: false }, t: now() }); if (arrows.size) { arrows.clear(); lastFly = now(); } for (const id of down) bus.emit("input", { kind: "cancel", id, device: "mouse", x: 0, y: 0, button: 0, mods: { shift: false, ctrl: false, alt: false }, t: now() }); down.clear(); ticking(); });
  on<WheelEvent>(el, "wheel", (e) => {
    e.preventDefault();
    const [x, y] = at(e);
    const legacy = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY;
    bus.emit("input", { kind: "wheel", x, y, dx: e.deltaX, dy: e.deltaY, unit: e.deltaMode === 1 ? 1 : e.deltaMode === 2 ? 2 : 0, wheelDeltaY: legacy === undefined ? null : legacy, mods: modsOf(e), t: now() });
  }, { passive: false });
  // the wheel over a button, a bubble or the bottom bar zooms the view as it does anywhere else (`touch-gestures-dead-on-overlays`): not over a list that scrolls, a box that is typed in or a dialog
  on<WheelEvent>(window, "wheel", (e) => {
    const target = e.target as HTMLElement | null;
    if (!target || el.contains(target) || target.closest?.("input,textarea,select,dialog,[role=dialog]")) return;
    for (let n: HTMLElement | null = target; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if ((o === "auto" || o === "scroll") && n.scrollHeight > n.clientHeight) return; }
    e.preventDefault();
    const [x, y] = at(e);
    const legacy = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY;
    bus.emit("input", { kind: "wheel", x, y, dx: e.deltaX, dy: e.deltaY, unit: e.deltaMode === 1 ? 1 : e.deltaMode === 2 ? 2 : 0, wheelDeltaY: legacy === undefined ? null : legacy, mods: modsOf(e), t: now() });
  }, { passive: false });
  // Safari reports a trackpad pinch as gesture events, not as ctrl + wheel
  for (const [type, phase] of [["gesturestart", "start"], ["gesturechange", "change"], ["gestureend", "end"]] as const) {
    on<Event>(el, type, (e) => {
      e.preventDefault();
      const g = e as Event & { scale?: number; clientX?: number; clientY?: number };
      const [x, y] = at({ clientX: g.clientX ?? 0, clientY: g.clientY ?? 0 });
      bus.emit("input", { kind: "gesture", phase, scale: g.scale ?? 1, x, y, t: now() });
    });
  }
  const key = (down: boolean) => (e: KeyboardEvent) => {
    const t = e.target as HTMLElement | null;
    const inBox = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
    const hold = settings.input.spaceFly === "hold";
    // a box of the page keeps its keys: typing always goes to an open box (`in_2696`). Space held for flying, with the crosshair's click in a box (`in_467`), types no spaces into it. (A key let go there is `released`'s, below.)
    if (inBox) { if (down && e.key === " " && hold && game && spaceDown) e.preventDefault(); return; }
    if ((e.ctrlKey || e.metaKey) && (e.key === "s" || e.key === "o" || e.key === "g" || e.key === "a" || e.key === "A" || e.key === "d" || e.key === "D")) e.preventDefault(); // save and open are ours, not the browser's; Ctrl + A would select the words on the page (the letters of the axes), which are not things to select (`in_1950`)
    // Ctrl with a digit that is a key of the app's (the standard views at first, `in_2705`) is not the browser's too. Most browsers keep Ctrl+1 to Ctrl+8 for their tabs and never ask the page: this holds only where
    // they do ask. A digit no action has is left to the browser (Ctrl+0 puts its zoom back).
    if ((e.ctrlKey || e.metaKey) && /^Digit[0-9]$/.test(e.code) && Object.values(settings.input.keys).some((l) => l.some((s) => { const parts = s.toLowerCase().split("+"); return parts.includes("mod") && parts[parts.length - 1] === e.code.slice(5); }))) e.preventDefault();
    if (e.key === "Alt") e.preventDefault(); // (Alt pans with a trackpad: let go alone it must not take the browser's menu bar)
    if (e.key === " " || e.key === "Tab" || e.key === "Backspace" || e.key.startsWith("Arrow")) e.preventDefault(); // Space + drag pans, Tab moves between typed fields: the page must not scroll, change focus or go back
    // Space (`dec_game_mode_hold_space`, `in_2696`, `in_2698`). "hold": game mode is on while it is down, and over when it is let go, which gives back the pointer, the window's buttons and the letters. "toggle": pressed and
    // let go alone it switches game mode on, and again off (`in_383`). It begins nothing while a number or a formula is being typed (point 6); it always ends a game mode that is on. No letter begins game mode any more
    // (it was W A S D, `in_469`): they move the view while it is on, which is the recogniser's.
    if (e.key === " " && down) {
      if (!spaceDown) { spaceUsed = false; if (hold && !typing?.()) startGame(); }
      spaceDown = true;
    }
    if (e.key === " " && !down && !hold && spaceWas && !spaceUsed && (game || !typing?.())) { if (game) endGame(); else startGame(); }
    if (e.key === " " && !down) spaceWas = false;
    // the arrow keys are held keys (`in_2697`, `in_2698`): time passes while one is down and until the view is at rest again
    if (down && e.key.startsWith("Arrow") && !e.ctrlKey && !e.metaKey) { arrows.add(e.key); ticking(); } // (with Alt too: Alt + the arrows pan)
    if (e.key === "Alt" && game && down && !freed) { freed = true; if (locked()) document.exitPointerLock(); }
    if (!down) return; // (told on by `released`)
    bus.emit("input", { kind: "key", key: e.key, code: e.code, down, mods: modsOf(e), t: now() });
    if (e.key === "Escape") endGame(); // (after the key is told on: in game mode it ends the mode and is nothing else's)
  };
  // A key let go is told on wherever it is let go: in a box of the page, and under a page or a question that keeps the keys to itself (this listens on the way down to them, so their stopping the key does not hide it).
  // A key that was down when the box or the page took the keys would else never be seen let go: game mode would stay on with Space up, and the view would fly or turn for ever.
  const released = (e: KeyboardEvent): void => {
    if (e.key === " ") { spaceWas = spaceDown; spaceDown = false; if (settings.input.spaceFly === "hold") endGame(); } // (Space let go: flying is over, `in_2696`)
    if (arrows.delete(e.key)) { lastFly = now(); ticking(); }
    if (e.key === "Alt" && game && freed) { freed = false; takeLock(); }
    bus.emit("input", { kind: "key", key: e.key, code: e.code, down: false, mods: modsOf(e), t: now() });
  };
  on<KeyboardEvent>(window, "keyup", released, { capture: true });
  on<KeyboardEvent>(window, "keydown", key(true));
  on<KeyboardEvent>(window, "keyup", key(false));

  const stop = () => {
    for (const [t, type, fn, o] of listeners) t.removeEventListener(type, fn as EventListener, o);
    if (timer) clearInterval(timer);
  };
  /** Game mode on or off from outside (the View menu, `in_391`; a view that became straight ends it): it stays as it is put until Space, Esc or this again. */
  const toggleGame = () => { if (game) endGame(); else startGame(); };
  return Object.assign(stop, { toggleGame });
}
