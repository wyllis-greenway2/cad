// The guide's wiring (`dec_learn_guide`): it reads the app into facts each picture (`interaction/guide/read.ts`), takes the intents the person's hands make (a drag of the view, the wheel, undo) as the actions the lessons wait for, keeps what the person has learned
// (in the browser's storage), picks the one tag to show and tells `ui/guide.ts` what to draw; it also finds where the real parts a lesson points at are on the screen. It changes nothing in the app: it only reads, and says (`notify`) when a way of working has no tips yet.
import type { LanguageCode } from "./shared/i18n.ts";
import type { AppState } from "./interaction/control/state.ts";
import type { Session } from "./interaction/session.ts";
import type { Intent } from "./shared/input.ts";
import type { Notice } from "./interaction/notice.ts";
import { ENVS, ringDemo, leaveFor, LEAVE_SEQ, gameAgain, flyLabels, ARROWS as ARROW_LABELS, letGo, lessonAsSet, type Env, type Lesson, type Sequence, isScreen, type Target } from "./interaction/guide/lessons.ts";
import { observe, type ActionId, type Facts } from "./interaction/guide/facts.ts";
import { did as didP, known, learnedCount, load, markStands, pick, save, setMark, skip, type PickCtx, type Progress } from "./interaction/guide/progress.ts";
import { BEGINNER, isCourse, lessonList, modelOf, mustOf, mustSay, sequencesOfCourse, teaches } from "./interaction/guide/courses.ts";
import { factsOf } from "./interaction/guide/read.ts";
import { NOTICE_SEQ, isNotice, noticeFor, stuckFor } from "./interaction/guide/notice.ts";
import { passSet, PASS_NONE, type Pass } from "./interaction/guide/pass.ts";
import { NONE as RIM_NONE, rimSet, type RimSeen } from "./interaction/guide/rim.ts";
import { GROUNDED, flightDid, flightSet, type Flight } from "./interaction/guide/flight.ts";
import { exact, NEEDS, needOf, type Fixture } from "./interaction/guide/fixtures.ts";
import { saidText } from "./interaction/guide/said.ts";
import { gizmoOf } from "./interaction/control/handles.ts";
import { explodeHandles } from "./interaction/control/assembly.ts";
import { valueOf } from "./interaction/operations.ts";
import { projector, gizmoScale } from "./interaction/camera.ts";
import { paneCorners, type WorldName } from "./interaction/panes.ts";
import { candidatesAt } from "./interaction/picking.ts";
import { scene } from "./interaction/session.ts";
import { normalOfPlane } from "./operation/part.ts";
import type { Plane, Curved, Circle } from "./operation/part.ts";
import { FINALE_MS, createGuide, phoneWide, type Shape } from "./ui/guide.ts";
type GuideCalls = Parameters<typeof createGuide>[2];
import type { PresetId } from "./interaction/presets.ts";
import { setKeyTicks } from "./ui/guidedemo.ts";
import { drawWorld, type WorldFrame } from "./ui/guideworld.ts";
import type { RingItem } from "./ui/ring.ts";
import { settings } from "./shared/settings.ts";
import type { Vec3 } from "./math/vec.ts";
import { C, LAYER, MONO, RADIUS, SPACE, fontOf, lineOf } from "./shared/style.ts";

const L = settings.learn;
const DONE_DEMO: Lesson["demo"] = { track: [[0, 120, 66], [1, 120, 66]], scene: { kind: "keys", keys: [] } };
type P2 = readonly [number, number];

export interface LearnParts {
  host: HTMLElement;
  state(): AppState;
  /** the ring on the page: whether it is open, and which ring it shows (`root` or a group's id) */
  ring(): { open: boolean; level: string };
  /** game mode is on (`dec_game_mode_hold_space`): the page's, as the ring is; the lessons on it read it (`dec_game_mode_lesson`) */
  game(): boolean;
  /** the items of the ring at a level, as the page's ring has them (the demonstration draws them) */
  ringItems(level: string): RingItem[];
  viewSize(): { w: number; h: number };
  notify(text: string): void;
  /** while a file is being read, a promise of the read's end, else null: what would change the project waits for it (`in_3488`) */
  reading?(): Promise<void> | null;
  /** an intent made by the guide itself (an undo to get back to a step) */
  dispatch(i: Intent): void;
  /** the project being worked on is the guide's own practice project */
  inPractice(): boolean;
  /** the view goes back, smoothly, to one held before */
  restoreView(to: AppState["cam"]): void;
  /** the tutorial is paused: the person's own project is put back on the page if the practice project is on it (`in_3130`) */
  aside(): Promise<void>;
  /** the tutorial plays again: null when nothing was put aside, else the practice project is being opened again (false: there is none, one is to be made) */
  back(): Promise<boolean> | null;
  /** what stands in the practice project becomes a project of the person's own */
  keep(): void;
  /** the tutorial was closed or finished: the project the person had open when it began is put back on the page (`in_3086`) */
  leave(): void;
  /** the practice part is made in a project of its own (the one that was open is kept, as for any project opened), and it is the one on the page */
  practice(kind: Fixture | { build(base: Session): Session; view?: "top" }): void;
  /** the icon of the tool or operation that stands in the bottom bar (null: none) */
  bar(): string | null;
  /** the person's own model, with something in it, is put away while the practice project is on the page */
  hidden(): boolean;
  storage: { get(key: string): string | null; set(key: string, value: string): void };
  /** the first-setup question, which CAD program the person knows, has been answered once (`dec_first_setup_presets`): until then it stands before the question of how the person works, on the same card */
  presetAsked(): boolean;
  /** its answer: the page sets the ordinary settings of that preset */
  preset(id: PresetId): void;
  /** the first visit's first question, the language: whether it has been chosen, and the choice */
  languageAsked(): boolean;
  chooseLanguage(code: LanguageCode): Promise<void>;
}

function circleAt(c: Vec3, n: Vec3, r: number): Vec3[] {
        const a: Vec3 = Math.abs(n[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0],
          u: Vec3 = [n[1] * a[2] - n[2] * a[1], n[2] * a[0] - n[0] * a[2], n[0] * a[1] - n[1] * a[0]],
          lu = Math.hypot(...u) || 1,
          uu: Vec3 = [u[0] / lu, u[1] / lu, u[2] / lu],
          vv: Vec3 = [n[1] * uu[2] - n[2] * uu[1], n[2] * uu[0] - n[0] * uu[2], n[0] * uu[1] - n[1] * uu[0]];
        return Array.from({ length: 49 }, (_, i) => {
          const t = (i / 48) * Math.PI * 2;
          return [c[0] + (uu[0] * Math.cos(t) + vv[0] * Math.sin(t)) * r, c[1] + (uu[1] * Math.cos(t) + vv[1] * Math.sin(t)) * r, c[2] + (uu[2] * Math.cos(t) + vv[2] * Math.sin(t)) * r] as Vec3;
        });
      }

/** The contract of a model target (`lessons.ts`, `Target`): a line to click on has a dot on it, an exact place for the pointer, or the pointer would go to the middle of the outline. One that comes without is given one on its own first point, and said once. */
const warned = new Set<string>();
function aimed(shapes: Shape[]): Shape[] {
  if (shapes.some((s) => s.kind === "dot") || !shapes.some((s) => s.kind === "line")) return shapes;
  const l = shapes.find((s): s is Extract<Shape, { kind: "line" }> => s.kind === "line")!,
    q = l.pts[0]?.[0];
  if (!warned.has("line")) { warned.add("line"); console.warn("[guide] a model target came without an exact place to go to"); }
  return q ? [...shapes, { kind: "dot", x: q[0], y: q[1], r: 9 }] : shapes;
}

export function createLearn(p: LearnParts) {
  const params = new URLSearchParams(location.search);
  const raw0 = params.get("learn") === "reset" ? null : p.storage.get(L.storageKey);
  let progress: Progress = load(raw0);
  let entering = raw0 === null; // (a first visit: nothing of the guide is kept yet, `in_2691` question 30c)
  // `?learn=off` and `?learn=on` say it outright; a page driven by a script (the page checks) has the guide off unless it asks for it, so the card and the tags are not in front of what the script clicks
  if (params.get("learn") === "off" || (navigator.webdriver === true && params.get("learn") !== "on" && params.get("learn") !== "reset")) progress = { ...progress, on: false };
  else if (params.get("learn") === "on") progress = { ...progress, on: true };
  // a first visit enters the tutorial outright: it is not paused, so the question of how the person works comes by itself and the lessons follow its answer (`in_2691`, question 30c; `in_2689`, `print-empty-start-nothing-to-go-on`: the empty start gave a newcomer nothing to go on)
  if (progress.on && !entering) progress = { ...progress, paused: true }; // (a later visit: the page opens with the lesson paused, however it came to be on (saved so, `?learn=on`, a fresh start): the bar is there, the tags and animations wait for Start lesson, `in_2629`, `in_2634`)
  let saved = progress,
    prev: Facts | null = null,
    current: Lesson | null = null,
    currentSeq: Sequence | null = null, // (the sequence of the step on show)
    ran = new Set<string>(), // (steps done in this run of their sequence that the state cannot tell from an earlier one: `once`)
    backSince = null as number | null,
    acted = new Set<string>(), // (what was done since the step on show came)
    remake: { q: Sequence; say: string } | null = null, // (a part that did not fit: its model is made again with the next picture, not under the hand's own intent)
    held: { action: ActionId; at: number } | null = null, // (a mini lesson's finishing action, kept until the operation is applied and can be looked at: `Chapter.must`; `at` the history's cursor then)
    shownAt = 0,
    thanks: { lesson: Lesson; until: number } | null = null,
    gapUntil = 0,
    lastActivity = 0,
    viewMovedAt = -1e9, // (the last time the person turned, moved or zoomed the view: the step on show is held through it and a moment after, `in_2634`)
    down = false,
    asking = false,
    questionUp = false,
    lostSince = null as number | null, // (since when no step fits the page, `notice.ts`)
    scrolledFor = "", // (the step whose box was last scrolled to its number)
    scrollStep = "",
    scrolls = 0,
    scrolledAt = 0,
    quiet = false, // (the guide is acting itself: what it does is not counted as the person's)
    previewK: number | null = null, // (the dragger of the bar is being moved to this mark: the tag shows the lesson there)
    previewId = "",
    previewAt = 0,
    awake = false, // (the bar and the tags stay off the page, for someone who has learned some, until a state comes that they have not learned; the ⋯ list's Learn mode wakes them at once)
    orbit = 0,
    pan = 0,
    zoom = 0,
    suspended = false; // (the page is in a context the lessons are not about, a drawing's sheet: the bar and the tags are off and nothing there counts as learned, `in_2711`)
  // `?learn=debug`: what the guide sees and why it shows what it shows, in the corner (for finding out why a tag does not come)
  const debug = params.get("learn") === "debug" ? document.body.appendChild(Object.assign(document.createElement("pre"), { style: `position:fixed;right:8px;bottom:8px;z-index:${LAYER.record};max-width:46vw;max-height:60vh;overflow:auto;margin:0;padding:${SPACE.row};font:${fontOf("small", undefined, "record", MONO)};background:${C.paperVeil};border:${lineOf(C.line)};border-radius:${RADIUS.box};pointer-events:none;white-space:pre-wrap` })) : null;
  if (!isCourse(progress.course)) progress = { ...progress, course: BEGINNER, taught: false }; // (a lesson kept by a page that had it, gone now)
  /** the sequences of the lesson picked (`courses.ts`) */
  const list = (): readonly Sequence[] => sequencesOfCourse(progress.course, progress.env ?? "mouse");
  const mini = (): boolean => progress.course !== BEGINNER;
  let setFor: string | null = null; // (a mini lesson's chapter whose practice model was made: the next chapter needs its own)
  const unfinished = (): Sequence | undefined => list().find((q) => !progress.learned.includes(q.id) && !progress.skipped.includes(q.id));
  /** a lesson's words and picture as the person's settings have the mouse (the middle button, the wheel's direction: Settings or a preset, `dec_first_setup_presets`) */
  const asSet = <T extends Pick<Lesson, "id" | "say" | "demo" | "world" | "act" | "mm" | "shows">>(l: T): T => lessonAsSet(l, progress.env ?? "mouse", { ...settings.input, flown: flight.keys, arrowed: flight.arrows });
  /** a line of a lesson that is not on the tag (a part to be made again) as it is to be said: the keys, the hand and the units as they are now (`said.ts`) */
  const said = (w: { say?: string; mm?: readonly (number | string)[] } | undefined): string | undefined => (w?.say === undefined ? undefined : saidText(w.say, progress.env ?? "mouse", settings.input, w));
  /** `text` is one of the lines that say a part of this course was made wrong */
  const saysWrong = (text: string | null | undefined): boolean => list().some((q) => said(q.wrong) === text || said(q.astray) === text || said(mustSay(progress.course, q.id)) === text);
  for (const ev of ["pointerdown", "keydown", "wheel"] as const) addEventListener(ev, (e) => { if (!(e instanceof KeyboardEvent && e.repeat)) lastActivity = performance.now(); }, { capture: true, passive: true }); // (a key held down repeats: that is one press, not the hands busy, or no tag could come while Space is held to fly, `dec_game_mode_lesson`)
  addEventListener("pointerdown", () => (down = true), { capture: true, passive: true });
  addEventListener("pointerup", () => (orbit = pan = 0), { capture: true, passive: true }); // (a drag counts as one: twitches over an afternoon do not add up)
  for (const ev of ["pointerup", "pointercancel", "blur"] as const) addEventListener(ev, () => (down = false), { capture: true, passive: true });
  // what the person works with is found out, not asked: a finger or a pen says so by its first press, a wheel of fine steps is a trackpad, the rest is a mouse (the ⋯ bar's name of it can change it)
  // a way of working found that is not the one chosen asks once, and takes the answer: each is asked about once (kept in the page's store)
  const askedKey = "cad.learn.asked";
  const asked = new Set<string>((() => { try { return JSON.parse(p.storage.get(askedKey) ?? "[]") as string[]; } catch { return []; } })());
  let notched = false; // (a wheel of whole notches turned: a real mouse, which a press alone cannot say)
  function noticed(): void {
    if (seen === "mouse" && progress.env === "trackpad" && !notched) return; // (a trackpad's press is a mouse's to the browser: the first drag the Trackpad lesson asks for put the question up again, over the view, `in_2689`, `laptop-tutorial-trackpad-chooser-reopens-on-first-drag`)
    if (seen === null || progress.env === null || seen === progress.env || asked.has(seen) || !progress.on) return;
    if (seen === "touch" || seen === "pen") { // (a finger or a pen: a small notice at the bar's button, once the hands are still, `in_2875`; it counts as asked when it is shown, not before)
      if ((presses[seen] ?? 0) >= OFFER_PRESSES) offer = seen;
      return;
    }
    asked.add(seen);
    p.storage.set(askedKey, JSON.stringify([...asked]));
    asking = true;
  }
  const OFFER_PRESSES = 3, // (a few real presses of the new kind, not one stray touch or a hover)
    presses: Record<string, number> = { touch: 0, pen: 0 };
  let offer: Env | null = null,
    offerSince: number | null = null,
    offerHeld = 0,
    offerShown = false,
    offerFlip = false;
  const offerOff = (): void => {
    if (offerShown) offerFlip = true;
    offer = null;
    offerSince = null;
    offerShown = false;
  }
  let seen: Env | null = matchMedia?.("(pointer: coarse)").matches ? "touch" : null;
  addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" || e.pointerType === "pen") presses[e.pointerType]!++; if (e.pointerType === "touch" || e.pointerType === "pen") seen = e.pointerType === "pen" ? "pen" : "touch"; else if (e.pointerType === "mouse" && seen === null) seen = "mouse"; noticed(); }, { capture: true, passive: true });
  addEventListener("wheel", (e) => {
    const we = e as WheelEvent & { wheelDeltaY?: number },
      fine = e.deltaMode === 0 && (e.deltaX !== 0 || (we.wheelDeltaY !== undefined ? we.wheelDeltaY % 120 !== 0 : !Number.isInteger(e.deltaY))); // (a wheel's notch is a whole step of 120; a trackpad's scroll is fine and often sideways too)
    if (fine && seen !== "touch" && seen !== "pen") seen = "trackpad";
    else if (!fine && seen === null) seen = "mouse";
    if (!fine && e.deltaY !== 0) notched = true;
    noticed();
  }, { capture: true, passive: true });
  const ringOf = (level: string): RingItem[] => p.ringItems(level);
  let spaceDownAt = 0, nudgeUntil = 0, gameSince: number | null = null; // (Space held long enough, or let go too soon: the first step of game mode waits for a hold, `in_2766`)
  addEventListener("keydown", (e) => { if (e.code === "Space" && !e.repeat) spaceDownAt = performance.now(); }, { capture: true, passive: true });
  // a flying or looking key let go almost at once (a tap, not a hold): the step says to keep it held (`in_3045`: taps of 100 to 150 ms counted for nothing and the words did not say why)
  let tapUntil = 0;
  const downAt = new Map<string, number>();
  addEventListener("keydown", (e) => { if (!e.repeat) downAt.set(e.code, performance.now()); }, { capture: true, passive: true });
  addEventListener("keyup", (e) => { const t = performance.now(), at = downAt.get(e.code); downAt.delete(e.code); if (at !== undefined && t - at < L.flySec * 1000 && (current?.id === "gameFly" || current?.id === "gameLook") && flight.on && (current?.id === "gameLook" ? /^Arrow/ : /^(Arrow|Key[WASD])/).test(e.code)) tapUntil = t + 2200; }, { capture: true, passive: true });
  addEventListener("keyup", (e) => { const t = performance.now(); if (e.code === "Space" && settings.input.spaceFly === "hold" && current?.id === "gameOn" && !flight.held && t - spaceDownAt < L.holdMs) nudgeUntil = t + 1800; }, { capture: true, passive: true });
  let flight: Flight = GROUNDED; // (game mode and what this flight has done: said by the page and by the intents of the hands, `flight.ts`)
  let tookOff: AppState["cam"] | null = null, // (the view as game mode found it)
    taught = false; // (a step of the game mode lesson was on show in this flight)
  const flying = (): Flight => (flight = flightSet(flight, p.game()));
  /** the flying keys of the picture that this flight has used: ticked green in it (`in_2897`) */
  const ticks = (look: boolean): string[] => { if (look) return flight.on || flight.looked ? ARROW_LABELS.filter((_, k) => flight.arrows[k]) : []; const ls = flyLabels(settings.input); return flight.on || flight.flew ? ls.filter((_, k) => flight.keys[k]) : []; };
  let rimSeen: RimSeen = RIM_NONE; // (which ways the open fillet or chamfer was pulled, `rim.ts`)
  let dragFrom: string | null = null; // (the drawn points as they were when the drag under way began)
  let pass: Pass = PASS_NONE; // (how far the history lesson has come through its two visits to the lists, `pass.ts`)
  const fnow = () => {
    const st = p.state();
    if (!scene(st.session).steps.some((x) => x.type === "edgeMod") && !(st.op && st.op.kind === "edge")) rimSeen = RIM_NONE; // (every round undone, and none open: the ways pulled are forgotten, so the lesson asks for them again)
    rimSeen = rimSet(rimSeen, st.op);
    const rg = p.ring(),
      ringUp = rg.open || Array.from(document.querySelectorAll("[data-menu-item]")).some((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && +getComputedStyle(e).opacity > 0.5; }), // (what the person sees is what counts: a ring left on the page after fast right clicks with a pen stood there while the page said it was shut, and the step asked to open it, `in_3045`)
      f = factsOf(st, ringUp && !rg.open ? { open: true, level: rg.level } : rg, flying(), rimSeen);
    if (progress.on && !progress.paused) pass = passSet(pass, f); // (not from the person's own model, which is on the page while the tutorial is paused or closed)
    const form = Object.fromEntries(Array.from(document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-veil="1"] input, [data-veil="1"] select, [data-hole-field]')).map((e, i) => [e.dataset.holeField ? `hole.${e.dataset.holeField}` : e.dataset.field ?? String(i), e.value])); // i18n:ok selectors // (what a question's fields say, for the lessons that have the person fill them in)
    const holes = document.querySelector<HTMLElement>('[data-slot-window="holes"]'); // i18n:ok a selector
    for (const [k, v] of Object.entries(holes?.dataset ?? {})) if (k.startsWith("guide")) form[`hole.${k.slice(5).toLowerCase()}`] = v ?? ""; // (the fastener panel's holes: how many, one picked, one moved)
    return { ...f, form, pass, bar: p.bar(), offered: Array.from(document.querySelectorAll<HTMLElement>('[data-guide-offer]'), (e) => e.dataset.guideOffer ?? ""), asking: Array.from(document.querySelectorAll<HTMLElement>('[data-veil="1"]')).some((e) => e.style.display !== "none"), holesOpen: (document.querySelector<HTMLElement>('[data-slot-window="holes"]')?.getClientRects().length ?? 0) > 0, bodyEyes: (Array.from(document.querySelectorAll('[data-guide-part="bodyEye"]')) as HTMLElement[]).filter((e) => getComputedStyle(e).visibility !== "hidden").length, offers: (Array.from(document.querySelectorAll('[data-guide-part="offer"][data-guide-offer*="concentric"], [data-guide-part="offer"][data-guide-offer="offers:all"]')) as HTMLElement[]).filter((e) => getComputedStyle(e).visibility !== "hidden" && e.getBoundingClientRect().width > 0).length, tabs: (Array.from(document.querySelectorAll('[data-guide-part="pullTab"]')) as HTMLElement[]).filter((e) => e.style.display !== "none").length, eyes: (Array.from(document.querySelectorAll('[data-guide-part="sketchEye"]')) as HTMLElement[]).filter((e) => getComputedStyle(e).visibility !== "hidden").length };
  };
  /** The model is put where the sequence begins (`in_2623`). In the practice project: undone back to that state (the undone steps stay to be redone), as far as it goes. Otherwise, or if that does not reach it: the practice part is made, in a project of its own. */
  function doSetup(q: Sequence, fresh = false, strict = false): void {
    const model = modelOf(progress.course, q.id);
    if (model) { // (a mini lesson's chapter has a model of its own, always built afresh)
      quiet = true;
      try {
        p.practice(model);
      } finally {
        quiet = false;
      }
      setFor = q.id;
      resetRun();
      lastActivity = performance.now();
      return;
    }
    setFor = null;
    const need = needOf(list().map((x) => x.id), q.id);
    if (!need) return;
    const act = (i: Intent): void => {
      quiet = true;
      try {
        p.dispatch(i);
      } finally {
        quiet = false;
      }
    };
    let ok = false;
    {
      // in the practice project along the history one way, then the other, until the model stands at the start (what was passed over stays to be redone or undone); put back where it was if that never happens
      const walk = (way: "undo" | "redo"): boolean => {
        let n = 0,
          at = p.state().session.history.cursor;
        while (!exact(need.fixture, fnow(), strict) && n < 15) {
          act({ type: way });
          const c = p.state().session.history.cursor;
          if (c === at) break;
          at = c;
          n++;
        }
        if (exact(need.fixture, fnow(), strict)) return true;
        for (let k = 0; k < n; k++) act({ type: way === "undo" ? "redo" : "undo" });
        return false;
      };
      // (in the person's own project only a redo: a step they undid is put back; nothing of theirs is undone)
      ok = !fresh && (exact(need.fixture, fnow(), strict) || (p.inPractice() && walk("undo")) || walk("redo")); // (a reset builds the part again, whatever stands)
    }
    if (!ok) {
      quiet = true;
      try {
        p.practice(need.fixture);
      } finally {
        quiet = false;
      }
    }
    if (need.reopen && !fnow().editing) {
      const k = Object.values(scene(p.state().session).parts).map((q2) => (q2.kind === "circle" && q2.origin === "drawn" ? (q2 as { sketch?: string }).sketch : undefined)).find((x) => !!x);
      if (k) act({ type: "panelRow", id: `sk:${k}`, act: "edit" });
    }
    resetRun();
    lastActivity = performance.now();
  }
  /** Everything remembered about the run of lessons is let go: after the bar is moved or the practice part is put back, a step must be asked for and done again, not held as already done. */
  function resetRun(): void {
    ran.clear();
    held = null;
    remake = null;
    runs.clear();
    lastRun = "";
    acted = new Set();
    current = null;
    currentSeq = null;
    thanks = null;
    prev = null; // (the next picture is not compared with the one before the change: an undone sketch is not a sketch left)
    backSince = lostSince = null;
    gapUntil = 0;
    rimSeen = RIM_NONE;
    pass = PASS_NONE;
    wallFrom = null;
    wallDragged = false;
    orbit = pan = zoom = 0;
    armed = false; // (the bar dragged to the end is not the course finished)
    tookOff = null;
    taught = false;
    tapUntil = nudgeUntil = 0;
    finaleSince = null;
    draw.finale(null);
    if (!flight.on) flight = GROUNDED; // (a flight that ended keeps what it did, `flight.ts`: the bar dragged over game mode starts it clean)
  }
  /** `f` now, or, while a file is being read, when it has been: a lesson set up during the read would be put over by it (`in_3488`) */
  function whenRead(f: () => void): void {
    const wait = p.reading?.();
    if (wait) void wait.then(f);
    else f();
  }
  function gated(calls: GuideCalls, names: readonly (keyof GuideCalls)[]): GuideCalls {
    const out = { ...calls };
    for (const k of names) {
      const f = calls[k] as (...a: unknown[]) => void;
      Object.assign(out, { [k]: (...a: unknown[]) => whenRead(() => f(...a)) });
    }
    return out;
  }
  const draw = createGuide(
    p.host,
    { ring: ringOf },
    gated({
      skip() {
        if (!current) { if (over()) shut(); return; } // (the x of "Complete!": the tutorial is closed)
        if (!isNotice(current)) progress = skip(progress, currentSeq?.id ?? current.id); // (a notice is no lesson: the x puts it away for a while only)
        if (!isNotice(current) && currentSeq?.id === "history" && p.inPractice() && fnow().hiddenBodies > 0) { // (the history lesson put away with the body still hidden: the lessons after it point at it, so the part is made again)
          const next = list().find((q) => !progress.learned.includes(q.id) && !progress.skipped.includes(q.id));
          if (next) doSetup(next, true);
        }
        gapUntil = performance.now() + L.afterSkipMs;
        current = null;
      },
      moved: (at) => {
        progress = { ...progress, tag: at };
      },
      pause() {
        if (progress.env === null) {
          asking = true;
          progress = { ...progress, paused: false };
        } else if (progress.paused) play();
        else void pauseNow();
      },
      close: () => shut(),
      lesson: (id) => { if (id !== progress.course || over()) choose(id, false); },
      mark: (k) => {
        const on = currentSeq, same = markStands(progress, list(), k); // (a press where the mark stands, lessons learned out of order: nothing is learned or forgotten, the lesson on show is set up again, `in_4148`)
        resetRun();
        if (!same) progress = setMark(progress, list(), k);
        const rq = same ? list().find((q) => q.id === on?.id) ?? list().find((q) => !progress.learned.includes(q.id) && !progress.skipped.includes(q.id)) : list()[Math.round(k)];
        // the bar says where the person wants to be: the practice part is made again as that lesson begins, so what was drawn, hidden or changed since is gone and is asked for again (`in_3154`)
        if (rq && k < list().length) returned(() => doSetup(rq, true));
        if (progress.paused && k < list().length) progress = { ...progress, paused: false }; // (a mark moved is a wish to learn from there)
      },
      restart: () => restartLearning(),
      preview: (k) => {
        previewK = k;
      },
      chooseEnv: (env) => chooseEnv(env),
      choosePreset: (id) => p.preset(id),
      languageAsked: () => p.languageAsked(),
      chooseLanguage: (code) => p.chooseLanguage(code),
      barToggle() {
        barChoice = barShown() ? "shut" : "open";
        p.storage.set(BAR_KEY, barChoice);
      },
      barTouched() {
        barPressed = true;
      },
      changeEnv() {
        asking = !asking; // (the button opens the question and, pressed again, puts it away; the way chosen stays until another is)
      },
      later() {
        asking = false;
        if (progress.env === null) void pauseNow(); // (paused as the bar's pause does it: the person's own model is put back, and was left hidden with no line saying so, `in_3130`)
      },
    }, ["skip", "pause", "close", "lesson", "mark", "restart", "chooseEnv", "later"]),
  );
  /** every sequence of the lesson picked is done or put away */
  const over = (): boolean => list().every((q) => progress.learned.includes(q.id) || progress.skipped.includes(q.id));
  /** the tutorial is closed: the person's own project comes back */
  function shut(from: [number, number] | null = draw.closeAt(), said: "Tutorial closed" | "Tutorial complete" = "Tutorial closed"): void {
    closed = true;
    barAnew();
    closedText = said;
    closedFrom = from;
    progress = { ...progress, on: false, paused: false, ...(progress.taught ? { course: BEGINNER, taught: false } : {}) }; // (a lesson from Teach me is left behind: the list opens on the course the person was in)
    setFor = null;
    current = null;
    thanks = null;
    armed = false;
    p.leave();
  }
  /** a lesson picked in the bar's list, or by a Teach me button (`taught`, at its chapter `at`): it starts, on its own practice model */
  function choose(id: string, taught: boolean, at = 0): void {
    if (!isCourse(id)) return;
    const was = progress.course;
    progress = { ...progress, course: id, taught, on: true, paused: false, env: progress.env ?? guess() };
    if (id !== BEGINNER || over()) progress = setMark(progress, list(), at); // (a mini lesson, or a finished course, is taken from the start)
    resetRun();
    setFor = null;
    awake = true;
    closed = false;
    entering = false;
    returned((lost) => resume(lost || id !== BEGINNER || was !== BEGINNER, was !== id && id === BEGINNER));
  }
  // the notice by the ⋯ button while learning is paused: the app's own `done` notice (`ui/notices.ts`), so it fades after a while, holds while the pointer is on it and flashes the ⋯ icon as the History icon is flashed
  let stickerSince: number | null = null,
    stickerHeld = 0,
    stickerFrom: [number, number] | null = null,
    stickerShown = false,
    stickerFlip = false;
  // the bar: open when the tutorial begins and put away by itself if nothing on it is pressed; the Tutorial button's choice is kept until the tutorial is closed
  const BAR_KEY = "cad.learn.bar", BAR_STAYS_MS = 8000;
  let barChoice: string | null = p.storage.get(BAR_KEY) || null, barShut = false, barPressed = false, barSince: number | null = null;
  const barShown = (): boolean => (barChoice ? barChoice === "open" : !barShut);
  const barAnew = (): void => { barChoice = null; barShut = false; barPressed = false; barSince = null; p.storage.set(BAR_KEY, ""); };
  let closed = false, // (the tutorial was just closed: a notice by the ⋯ button says where it can be opened again)
    closedFrom: [number, number] | null = null,
    closedText: "Tutorial closed" | "Tutorial complete" = "Tutorial closed", // (the same notice says that the tutorial was finished, when the last lesson was learned, `in_3086`)
    armed = false; // (a step was shown in this run: an empty list of lessons left is then the end of the course, not only a page that opens with everything learned)
  const stickerOn = (now: number): void => {
    if (stickerSince === null) { stickerSince = now; stickerHeld = now; stickerFrom = closedFrom; }
    const show = now - stickerHeld < settings.sketch.hiddenStayMs;
    if (show !== stickerShown) { stickerShown = show; stickerFlip = true; }
  };
  const stickerOff = (): void => {
    if (stickerSince === null && !stickerShown) return;
    stickerSince = null;
    if (stickerShown) { stickerShown = false; stickerFlip = true; }
  };
  /** playing: the tag and the animations are there at once, for the stage the bar is at, with the model put where that stage begins (`in_2628`) */
  /** `open`: the tutorial is opened (the ⋯ list's Open tutorial, the notice's button, a first visit), not only started again by the bar's button: over a project of the person's own that has anything in it, it moves to the practice project, whatever the stage (`in_2691`, question 30d: over an open project the lessons ran on the person's model and jumped to a Redo step with Redo greyed, `in_2689`, `print-empty-start-nothing-to-go-on`) */
  // Playing shows the practice part, paused shows the person's own work (`in_3130`): while one project is being swapped for the other, the guide shows and counts nothing
  let swapping = false,
    nudge = false, // (the tutorial paused itself: the Start lesson button pulses)
    extras = false, // (more than one body in the practice project: the part a step points at may be hidden among them)
    extrasFlip = false;
  function returned(then: (lost: boolean) => void): void {
    nudge = false;
    const back = p.back();
    if (!back) return then(false);
    swapping = true;
    void back.then((ok) => {
      swapping = false;
      prev = null;
      then(!ok);
    });
  }
  async function pauseNow(): Promise<void> {
    progress = { ...progress, paused: true };
    current = null;
    thanks = null;
    swapping = true;
    try {
      await p.aside();
    } finally {
      swapping = false;
      prev = null;
    }
  }
  function play(open = false): void {
    progress = { ...progress, on: true, paused: false };
    returned((lost) => resume(open || lost));
  }
  function resume(open: boolean, remake = false): void {
    closed = false;
    progress = { ...progress, on: true, paused: false };
    if (!flight.on) flight = GROUNDED; // (an ended flight's record does not carry into a new run of the game mode section)
    const sc = scene(p.state().session),
      own = open && !p.inPractice() && (sc.steps.length > 0 || Object.values(sc.parts).some((q) => q.origin === "drawn"));
    const stage = list().find((q) => !progress.learned.includes(q.id) && !progress.skipped.includes(q.id) && q.after.every((a) => progress.learned.includes(a) || progress.skipped.includes(a))),
      nd = stage && !mini() ? (own ? needOf(list().map((x) => x.id), stage.id) : NEEDS[stage.id]) : undefined; // (Start lesson sets the model up only for a stage that stands on one; the bar dragged, or Reset step, for any)
    if (mini()) { const next = unfinished(); if (next && (setFor !== next.id || !p.inPractice())) doSetup(next, true); }
    else if (stage && nd && (own || remake || !exact(nd.fixture, fnow()) || (nd.reopen && !fnow().editing))) doSetup(stage, own || remake);
    current = null;
    thanks = null;
    gapUntil = 0;
    lastActivity = 0;
    backSince = null;
  }
  function restartLearning(): void {
    awake = true;
    play(true);
  }
  const guess = (): Env => seen ?? "mouse";
  function chooseEnv(env: Env): void {
    const built = ENVS.find((e) => e.id === env)?.built ?? false;
    asking = false;
    asked.add(env); // (a way of working picked by hand is never offered)
    p.storage.set(askedKey, JSON.stringify([...asked]));
    offerOff();
    progress = { ...progress, env, paused: !built };
    if (built && entering && progress.on) play(true); // (a first visit, its way of working just said: the lessons begin, in the practice project if a model is already open)
    entering = false;
    if (!built) p.notify(`The tips for ${ENVS.find((e) => e.id === env)?.label.toLowerCase()} are not written yet. Choose Mouse to see the mouse tips.`);
  }
  const strength = (now: number) => L.pulseLow + (L.pulseHigh - L.pulseLow) * (0.5 - 0.5 * Math.cos((2 * Math.PI * now) / L.pulseMs));
  /** the number of the step on show: the steps shown so far in this run of its sequence, of the steps there are less those passed over (an optional step that did not come), so it never jumps (`in_3075`) */
  let lastRun = "";
  let wallDragged = false; // (the arrow of the wall pull was dragged, whether or not the pull was kept, `in_3086`)
  let wallFrom: number | null = null; // (the history's cursor when a round wall's pull opened: a pull kept leaves it further on, `in_3082`)
  const runs = new Map<string, Map<string, number>>(); // (per sequence: the number each step was given when it first came)
  const stepOf = (q: Sequence, st: Lesson): { n: number; total: number; bare?: true } => {
    if (lastRun !== q.id) runs.delete(q.id); // (a lesson come back to from another, by the bar or after being put away, begins its count again)
    lastRun = q.id;
    let r = runs.get(q.id);
    if (!r) runs.set(q.id, (r = new Map()));
    if (!r.has(st.id)) r.set(st.id, r.size + 1); // (a step keeps its number: one come back to after a click elsewhere is not counted again, so the numbers never run on in a loop, `in_3086`)
    return { n: r.get(st.id)!, total: q.steps.length, bare: true }; // (the number only: the steps that come depend on what the person does, so a total would move)
  };
  /** the finished part of the mini lesson's chapter on the page is looked at: true when the action may count */
  const fits = (a: ActionId, f: Facts): boolean => {
    const must = mini() && progress.on && !progress.paused && p.inPractice() && setFor ? mustOf(progress.course, setFor, a) : undefined,
      q = must ? list().find((x) => x.id === setFor) : undefined;
    if (!must || !q || progress.learned.includes(q.id)) return true;
    if (f.pending || f.dragging) { held = { action: a, at: f.cursor }; return false; } // (not applied yet: looked at when it is)
    if (must.ok(f)) return true;
    if (must.say) remake = { q, say: said(must)! };
    return false;
  };
  const did = (a: ActionId): void => {
    if (mini() && setFor && mustOf(progress.course, setFor, a) && !fits(a, fnow())) return;
    acted.add(a);
    if (current?.once && current.done.includes(a as never)) ran.add(current.id);
    const before = progress.learned;
    progress = didP(progress, mini() ? list().filter((q) => q.id === setFor) : list(), a); // (two chapters of a mini lesson may end on the same action: only the one on its model is done by it)
    if (progress.learned !== before) for (const q of list()) if (progress.learned.includes(q.id)) { runs.delete(q.id); for (const st of q.steps) ran.delete(st.id); } // (a sequence that ended starts clean next time)
    if (!before.includes("history") && progress.learned.includes("history") && p.inPractice() && fnow().hiddenBodies > 0) { // (the sketch left by another way than the lesson's, the body still hidden: the lessons after it point at it)
      quiet = true;
      try {
        p.dispatch({ type: "runAction", id: "view:showhidden" });
      } finally {
        quiet = false;
      }
    }
  };
  const ctx = (): PickCtx => ({ ran, canShow: (l) => !!l.stay || !l.target?.length || l.target.some((t) => resolve(t).length > 0), active: currentSeq?.id ?? null });

  // ---- where the real parts are on the screen ----
  const resolveRaw = (t: Target): Shape[] => {
    const s = p.state(),
      { w, h } = p.viewSize(),
      pg = p.host.getBoundingClientRect(),
      pj = projector(s.cam, w, h),
      toScreen = (q: Vec3): P2 | null => {
        const ahead = (q[0] - pj.eye[0]) * pj.forward[0] + (q[1] - pj.eye[1]) * pj.forward[1] + (q[2] - pj.eye[2]) * pj.forward[2];
        if (ahead <= 1e-6 && !pj.ortho) return null;
        const a = pj.project(q);
        return [a[0] + pg.left, a[1] + pg.top];
      },
      path = (pts: readonly Vec3[]): P2[] | null => {
        const l = pts.map(toScreen);
        return l.every((x) => x) ? (l as P2[]) : null;
      },
      line = (pts: readonly Vec3[]): Shape[] => {
        const l = path(pts);
        return l ? [{ kind: "line", pts: [l] }] : [];
      },
      /** a curve to click on: its line, and an exact place on it to go to (a point of the real curve the eye is nearest to, the rightmost of those), so the pointer lands on the edge, never in the middle of the ring it makes (`in_2636`) */
      edge = (pts: readonly Vec3[]): Shape[] => {
        const l = path(pts);
        if (!l) return [];
        const d = pts.map((q) => Math.hypot(q[0] - pj.eye[0], q[1] - pj.eye[1], q[2] - pj.eye[2])),
          near = Math.min(...d) * 1.02;
        let at = -1;
        const closed = l.length > 8 && Math.hypot(pts[0]![0] - pts[pts.length - 1]![0], pts[0]![1] - pts[pts.length - 1]![1], pts[0]![2] - pts[pts.length - 1]![2]) < 1e-6,
          [from, to] = closed ? [Math.floor(l.length * 0.1), Math.ceil(l.length * 0.9)] : [0, l.length]; // (a ring begins and ends at one point, the corner the kernel keeps: a click there takes the corner, not the edge)
        for (let i = from; i < to; i++) if (d[i]! <= near * 1.1 && (at < 0 || l[i]![0] > l[at]![0])) at = i;
        if (at < 0) at = from;
        return [{ kind: "line", pts: [l] }, { kind: "dot", x: l[at]![0], y: l[at]![1], r: 9 }];
      },
      poly = (pts: readonly Vec3[]): Shape[] => {
        const l = path(pts);
        return l ? [{ kind: "poly", pts: [l] }] : [];
      },
      rectOf = (el: Element): Shape | null => {
        const r = el.getBoundingClientRect();
        if (!(r.width > 0 && r.height > 0)) return null;
        const round = Math.abs(r.width - r.height) < 2 && (getComputedStyle(el).borderRadius.includes("%") || parseFloat(getComputedStyle(el).borderRadius) >= r.width / 2 - 1);
        // the box round it has the thing's own corners; a button or bar with none of its own is taken for a pill, as the buttons are (`in_3147`)
        return round ? { kind: "halo", x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 } : { kind: "rect", x: r.left, y: r.top, w: r.width, h: r.height, radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || (r.height > 60 ? 10 : r.height / 2) }; // (a round button is lit by a ring round it, not by a box)
      },
      dom = (sels: readonly string[]): Shape[] => {
        for (const q of sels) {
          const found = Array.from(document.querySelectorAll(q)).map(rectOf).filter((x): x is Shape => x !== null);
          if (found.length) return found;
        }
        return [];
      },
      sc = scene(s.session),
      parts = Object.values(sc.parts),
      /** the one round column's parts: the side (a curved face), the rim (the circle edge at the top of its axis), and every end circle from the highest down (`rims`: a step that points at the top takes the first of them that is in the picture, `in_3086`) */
      column = (): { side: Plane | null; rim: { center: Vec3; normal: Vec3; radius: number } | null; rims: { center: Vec3; normal: Vec3; radius: number }[]; caps: { center: Vec3; normal: Vec3; radius: number }[] } => {
        const sides = parts.filter((q): q is Plane => q.kind === "plane" && q.origin === "body" && !!q.curved),
          side = sides[sides.length - 1] ?? null,
          ends = parts.filter((q): q is Extract<typeof q, { kind: "line" }> & { circle: NonNullable<Extract<typeof q, { kind: "line" }>["circle"]> } => q.kind === "line" && q.origin === "body" && !!q.circle),
          cv: Curved | undefined = side?.curved;
        let list: { center: Vec3; normal: Vec3; radius: number; z: number }[] = [];
        if (cv) list = ends.filter((q) => Math.abs(q.circle.radius - cv.radius) < 1e-3 * Math.max(1, cv.radius)).map((q) => ({ center: q.circle.center, normal: q.circle.normal, radius: q.circle.radius, z: cv.dir ? q.circle.center[0] * cv.dir[0] + q.circle.center[1] * cv.dir[1] + q.circle.center[2] * cv.dir[2] : q.circle.center[cv.axis] })); // (a turned body's axis is a direction, not a world axis)
        // a turned body's side is a rounded face with no axis to read, and a rounded top has no circle of the side's size: the end circles are there still, and the higher one is the top (`in_3082`)
        if (!list.length && ends.length >= 2) list = ends.map((q) => ({ center: q.circle.center, normal: q.circle.normal, radius: q.circle.radius, z: q.circle.center[2] }));
        list.sort((x, y) => y.z - x.z);
        const rims = list.map(({ center, normal, radius }) => ({ center, normal, radius }));
        // the flat ends: the circles that lie on a flat face, the highest first (on one face the outer circle, not a hole's). A chamfer or a round takes the side's own circle off the top, and the circle left at the side's size is under it (`in_3119`)
        const flats = parts.filter((q): q is Plane => q.kind === "plane" && q.origin === "body" && !q.curved && !q.round && !q.rounded),
          caps = ends
            .filter((q) => flats.some((f) => {
              const n = normalOfPlane(f),
                c = q.circle.center,
                m = q.circle.normal;
              return Math.abs(m[0] * n[0] + m[1] * n[1] + m[2] * n[2]) > 0.999 && Math.abs((c[0] - f.at[0]) * n[0] + (c[1] - f.at[1]) * n[1] + (c[2] - f.at[2]) * n[2]) < 1e-2;
            }))
            .map((q) => ({ center: q.circle.center, normal: q.circle.normal, radius: q.circle.radius }))
            .sort((x, y) => (Math.abs(x.center[2] - y.center[2]) > 1e-3 ? y.center[2] - x.center[2] : y.radius - x.radius));
        return { side, rim: rims[0] ?? null, rims, caps };
      };
    if ("dom" in t) return dom(t.dom);
    if ("spot" in t) {
      const l = path(t.spot);
      if (!l?.length) return [];
      const a = l[Math.floor((l.length - 1) / 2)]!, b = l[Math.ceil((l.length - 1) / 2)]!,
        dot: Shape = { kind: "dot", x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, r: 9 };
      return l.length > 1 ? [{ kind: "line", pts: [l] }, dot] : [dot];
    }
    if ("ringItem" in t) return dom([`[data-menu-item="${t.ringItem}"]`]);
    if ("tab" in t) {
      // a finger's pull tab: the pointer stands on it and goes the way it is pulled (along the arrow for an arrow's tab, away from the figure's other points for a point's)
      const els = (Array.from(document.querySelectorAll('[data-guide-part="pullTab"]')) as HTMLElement[]).filter((e) => e.style.display !== "none" && e.dataset.guideKind === t.tab),
        el = t.tab === "handle" ? els[0] : els.find((e) => e.dataset.guideLast === "1");
      if (!el) return [];
      const r = el.getBoundingClientRect(),
        c: P2 = [r.x + r.width / 2, r.y + r.height / 2];
      let dx = c[0] - Number(el.dataset.guideAx), dy = c[1] - Number(el.dataset.guideAy);
      if (t.tab === "handle") {
        const a = gizmoOf(s)?.handles.find((x) => x.kind === "arrow"),
          p0 = a ? toScreen(a.points[Math.max(0, a.points.length - 2)]!) : null,
          p1 = a ? toScreen(a.points[a.points.length - 1]!) : null;
        if (p0 && p1) { dx = p1[0] - p0[0]; dy = p1[1] - p0[1]; }
      }
      const d = Math.hypot(dx, dy) || 1,
        u: P2 = [dx / d, dy / d],
        far: P2 = [c[0] + u[0] * 44, c[1] + u[1] * 44],
        near: P2 = [c[0] - u[0] * 44, c[1] - u[1] * 44];
      return [{ kind: "line", pts: [t.in ? [c, far] : [near, c]] }, { kind: "dot", x: c[0], y: c[1], r: 9 }];
    }
    if ("pane" in t) {
      if (s.cam.straight || s.worldHidden) return dom([`[data-guide-part="lookZ"]`]); // (the panes are gone in a straight view: the X, Y and Z buttons do the same)
      const name = (["YZ", "XZ", "XY"] as WorldName[])[t.pane]!;
      const shown = poly(paneCorners(name, gizmoScale(s.cam)));
      const c = shown[0]?.kind === "poly" ? shown[0].pts[0]! : [];
      return c.some((q) => q[0] >= pg.left && q[0] <= pg.left + w && q[1] >= pg.top && q[1] <= pg.top + h) ? shown : []; // (a pane flown out of the picture is not there to click: the notice says how to bring it back, `in_3068`)
    }
    if ("region" in t) {
      const faces = parts.filter((q) => q.kind === "face" && q.origin === "drawn" && !!q.disk);
      if (factsOf(s, { open: false, level: "root" }, flight).region) return []; // (it is picked already: nothing to point at)
      const f = faces[faces.length - 1];
      if (!f || f.kind !== "face" || !f.disk) return [];
      const c = sc.parts[f.disk];
      if (!c || c.kind !== "circle") return [];
      const ctr = sc.parts[c.center],
        pl = c.plane ? sc.parts[c.plane] : null;
      if (!ctr || ctr.kind !== "corner" || !pl || pl.kind !== "plane") return [];
      return poly(circleAt(ctr.at, normalOfPlane(pl), c.radius));
    }
    if ("handle" in t) {
      const h = gizmoOf(s)?.handles.find((x) => x.id === t.handle);
      if (!h) return [];
      if (h.kind === "ring") return edge(h.points);
      const tip = toScreen(h.points[h.points.length - 1]!);
      return [...line(h.points), ...(tip ? ([{ kind: "dot", x: tip[0], y: tip[1], r: 9 }] as Shape[]) : [])];
    }
    if ("arrow" in t) {
      const g = gizmoOf(s),
        a = g?.handles.find((x) => x.kind === "arrow");
      if (!a) return [];
      const tip = toScreen(a.points[a.points.length - 1]!);
      return [...line(a.points), ...(tip ? ([{ kind: "dot", x: tip[0], y: tip[1], r: 9 }] as Shape[]) : [])];
    }
    if ("face" in t) {
      if (t.face === "top") { // (the flat top: the circle of the rim, outlined; a body turned over may have the end that was the top out of the picture: the other end is a flat circle to pick as well, `in_3086`)
        const { caps, rims } = column(),
          shown = (caps.length ? caps : rims).map((r) => poly(circleAt(r.center, r.normal, r.radius)));
        return shown.find((x) => x[0] && inView(x[0])) ?? shown[0] ?? [];
      }
      if (t.face !== "side") return [];
      // the curved side as the eye sees it: the half of the top circle and of the bottom circle that faces the eye, joined (a band)
      const { side } = column(),
        cv = side?.curved;
      if (!cv || cv.dir) return [];
      const ax = cv.axis,
        others = [0, 1, 2].filter((i) => i !== ax) as [0 | 1 | 2, 0 | 1 | 2],
        at = (z: number, a: number): Vec3 => {
          const q: [number, number, number] = [cv.center[0], cv.center[1], cv.center[2]];
          q[ax] = z;
          q[others[0]] = cv.center[others[0]] + Math.cos(a) * cv.radius;
          q[others[1]] = cv.center[others[1]] + Math.sin(a) * cv.radius;
          return q;
        },
        eye = pj.eye,
        facing = (a: number): boolean => {
          const n: [number, number] = [Math.cos(a), Math.sin(a)];
          return pj.ortho ? -(n[0] * pj.forward[others[0]] + n[1] * pj.forward[others[1]]) > 0.05 : n[0] * (eye[others[0]] - cv.center[others[0]]) + n[1] * (eye[others[1]] - cv.center[others[1]]) > cv.radius;
        },
        angles = Array.from({ length: 48 }, (_, i) => (i / 48) * Math.PI * 2),
        on = angles.map(facing),
        start = on.findIndex((v, i) => v && !on[(i + 47) % 48]), // (the arc that faces the eye can wrap past the angle 0: it begins where the one before it does not face)
        vis = on.every(Boolean) ? angles : start < 0 ? [] : Array.from({ length: 48 }, (_, i) => angles[(start + i) % 48]!).filter((_, i) => on[(start + i) % 48]),
        // a fillet or chamfer still open is on the page and not yet in the model: the band stops short of it (`in_3119`), and a little of it is kept when the cut takes the whole side
        open = s.op?.kind === "edge" && !s.op.roundStep ? Math.abs(valueOf(s.op) ?? 0) : 0,
        hi = Math.max(cv.hi - open, cv.lo + (cv.hi - cv.lo) * 0.1),
        top = vis.map((a) => at(hi, a)),
        bottom = vis.map((a) => at(cv.lo, a)).reverse();
      return vis.length > 2 ? poly([...top, ...bottom]) : [];
    }
    if ("circleEdge" in t) {
      // the line of the biggest (or smallest) drawn circle, and a point on it (its rightmost spot as it looks now): the click goes exactly there
      const cs = parts.filter((q) => q.kind === "circle" && q.origin === "drawn" && !(q as { derived?: boolean }).derived) as Circle[],
        big = cs.sort((a, b) => (t.circleEdge === "big" ? b.radius - a.radius : a.radius - b.radius))[0];
      const ctr = big ? sc.parts[big.center] : undefined,
        pl = big?.plane ? sc.parts[big.plane] : undefined;
      if (!big || ctr?.kind !== "corner" || pl?.kind !== "plane") return [];
      return edge(circleAt(ctr.at, normalOfPlane(pl), big.radius));
    }
    if ("rim" in t) {
      const { rim } = column();
      return rim ? edge(circleAt(rim.center, rim.normal, rim.radius)) : [];
    }
    if ("round" in t) {
      // the face of a fillet or chamfer as the eye sees it: the corner of its mesh nearest the eye and the corners about it, outlined
      const rounds = parts.filter((q): q is Plane => q.kind === "plane" && q.origin === "body" && !!(q as { rounded?: string }).rounded && !q.curved && !!(q as { mesh?: number[] }).mesh?.length),
        face = rounds[rounds.length - 1];
      if (!face) return [];
      const m = (face as unknown as { mesh: number[] }).mesh,
        v: Vec3[] = Array.from({ length: Math.floor(m.length / 3) }, (_, i) => [m[3 * i]!, m[3 * i + 1]!, m[3 * i + 2]!] as Vec3),
        dist = (q: Vec3) => Math.hypot(q[0] - pj.eye[0], q[1] - pj.eye[1], q[2] - pj.eye[2]),
        near = v.reduce((a, b) => (dist(b) < dist(a) ? b : a), v[0]!),
        reach = Math.max(...v.map((q) => Math.hypot(q[0] - near[0], q[1] - near[1], q[2] - near[2]))) / 3,
        pts = v.filter((q) => Math.hypot(q[0] - near[0], q[1] - near[1], q[2] - near[2]) <= reach).map(toScreen).filter((q): q is P2 => !!q);
      if (pts.length < 3) return [];
      const cross = (o: P2, a: P2, b: P2) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]),
        sorted = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]),
        hull: P2[] = [];
      for (const q of [...sorted, ...[...sorted].reverse()]) { // (the outline of those corners on the screen)
        while (hull.length >= 2 && cross(hull[hull.length - 2]!, hull[hull.length - 1]!, q) <= 0) hull.pop();
        hull.push(q);
      }
      return hull.length > 2 ? [{ kind: "poly", pts: [hull] }] : [];
    }
    if ("mover" in t) {
      const g = explodeHandles(s) ?? gizmoOf(s); // (in the exploded view the handles on the picked body are that view's own)
      if (!g) return [];
      return g.handles
        .filter((x) => x.kind === (t.mover === "arrows" ? "arrow" : "ring"))
        .flatMap((x) => (x.kind === "arrow" ? [...line(x.points), ...(toScreen(x.points[x.points.length - 1]!) ? ([{ kind: "dot", x: toScreen(x.points[x.points.length - 1]!)![0], y: toScreen(x.points[x.points.length - 1]!)![1], r: 9 }] as Shape[]) : [])] : edge(x.points))) // (an arrow is gone to at its tip, a turning ring at a place on it: never the middle of the handles)
        .slice(0, 12);
    }
    const never: never = t; // (every kind of target is handled above: a new kind that is not is a compile error)
    return never;
  };
  /** a target of the page is where the page puts it; a target of the model comes with an exact place to go to (`aimed`) */
  /** a part of the model is a target only while some of it is in the picture: an arrow panned out of sight is not there to drag (`in_3085`) */
  const inView = (sh: Shape): boolean => {
    const { w, h } = p.viewSize(),
      pg = p.host.getBoundingClientRect(),
      ok = (x: number, y: number): boolean => x >= pg.left && x <= pg.left + w && y >= pg.top && y <= pg.top + h;
    if (sh.kind === "dot" || sh.kind === "halo") return ok(sh.x, sh.y);
    if (sh.kind === "rect") return !(sh.x > pg.left + w || sh.x + sh.w < pg.left || sh.y > pg.top + h || sh.y + sh.h < pg.top);
    return sh.pts.some((part) => part.some((q) => ok(q[0], q[1])));
  };
  const resolve = (t: Target): Shape[] => (isScreen(t) ? resolveRaw(t) : aimed(resolveRaw(t).filter(inView)));
  /** what a step points at exists (it may be out of sight): not a part of the page that is not on it, and not the drawn circle once it is no plain disc (another figure cuts it). Every other part of the model counts as there, as before (`in_4148`) */
  const there = (l: Lesson): boolean => !l.target?.length || l.target.some((t) => (isScreen(t) ? resolveRaw(t).length > 0 : !("region" in t) || Object.values(scene(p.state().session).parts).some((q) => q.kind === "face" && q.origin === "drawn" && !!q.disk)));

  // ---- a place for a press that is not aimed at anything ----
  // the ghost pointer must not be seen to click a thing the step does not ask for: the origin, a plane by it, a handle of the orb, a pull arrow, a number bubble, a body, a drawn point. A place is clear when the page
  // has only the view there and the model has nothing within reach of a press (`candidatesAt`, as a press of the person's is answered; the endless world planes are the background and count as empty)
  const spots = new Map<string, P2>(); // (the place found for each request: kept while it stays clear, so the pointer does not jump about)
  const none = new Map<string, number>(); // (and when none was found: the whole search is not made again at every picture)
  const taken = (s: AppState): ((q: P2) => boolean) => {
    const { w, h } = p.viewSize(),
      pg = p.host.getBoundingClientRect(),
      pj = projector(s.cam, w, h),
      sc = scene(s.session),
      on = (q: Vec3): P2 => { const a = pj.project(q); return [a[0] + pg.left, a[1] + pg.top]; },
      card = draw.tagRect(),
      origin = on([0, 0, 0]),
      g = explodeHandles(s) ?? gizmoOf(s),
      lines: P2[][] = [...(g?.handles ?? []).map((x) => x.points.map(on)), ...resolveRaw({ arrow: true }).flatMap((x) => (x.kind === "line" ? x.pts.map((l) => l.map(([a, b]): P2 => [a, b])) : []))],
      middles: P2[] = [origin, ...(g ? [on(g.centre)] : [])],
      panes: P2[][] = s.sketchOn ? [] : ([0, 1, 2] as const).flatMap((n) => resolveRaw({ pane: n }).flatMap((x) => (x.kind === "poly" ? x.pts.map((l) => l.map(([a, b]): P2 => [a, b])) : []))),
      toLine = ([x, y]: P2, a: P2, b: P2): number => {
        const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k);
      },
      inside = ([x, y]: P2, poly: readonly P2[]): boolean => poly.reduce((c, a, i) => { const b = poly[(i + 1) % poly.length]!; return (a[1] > y) !== (b[1] > y) && x < a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) ? !c : c; }, false),
      page = ([x, y]: P2): boolean => {
        const el = document.elementFromPoint(x, y);
        return !(el instanceof HTMLCanvasElement) || (card.width > 0 && x > card.left && x < card.right && y > card.top && y < card.bottom);
      },
      model = ([x, y]: P2, reach: number): boolean => candidatesAt(sc, pj.view(x - pg.left, y - pg.top), { pointTol: reach, lineTol: reach, axes: true }).some((c) => {
        const q = sc.parts[c.ref];
        return !(q?.kind === "plane" && ((q.origin === "world" && q.infinite) || c.ref === s.sketchOn?.ref));
      });
    return (q: P2): boolean => {
      const round: P2[] = [q, [q[0] + 22, q[1]], [q[0] - 22, q[1]], [q[0], q[1] + 22], [q[0], q[1] - 22]];
      return middles.some((m) => Math.hypot(q[0] - m[0], q[1] - m[1]) < 44) || lines.some((l) => l.some((a, i) => i > 0 && toLine(q, l[i - 1]!, a) < 26)) || panes.some((poly) => round.some((r) => inside(r, poly))) || round.some(page) || model(q, 20) || round.slice(1).some((r) => model(r, 2));
    };
  };
  const clearSpot = (s: AppState) => {
    const { w, h } = p.viewSize(),
      pg = p.host.getBoundingClientRect();
    let is: ((q: P2) => boolean) | null = null; // (made when first asked: a picture with no press asks nothing)
    return (at: P2, also: readonly P2[] = [], inset = 28): P2 => {
      is ??= taken(s);
      const test = is,
        free = (q: P2): boolean =>
          q[0] >= pg.left + inset && q[0] <= pg.left + w - inset && q[1] >= pg.top + Math.max(inset, 70) && q[1] <= pg.top + h - inset && !test(q) && also.every((d) => !test([q[0] + d[0], q[1] + d[1]])),
        key = `${current?.id}|${Math.round(at[0] / 8)},${Math.round(at[1] / 8)}|${also.length}|${Math.round(inset)}`,
        was = spots.get(key);
      if (was && free(was)) return was;
      if (!free(at) && performance.now() - (none.get(key) ?? -Infinity) < 700) return at;
      let found: P2 | null = free(at) ? at : null;
      for (let r = 24; !found && r < Math.max(w, h); r += 24)
        for (let i = 0, n = Math.min(32, Math.round(r / 8) + 6); !found && i < n; i++) {
          const a = (i / n) * Math.PI * 2 - Math.PI / 6,
            q: P2 = [at[0] + Math.cos(a) * r, at[1] + Math.sin(a) * r];
          if (free(q)) found = q;
        }
      if (spots.size > 40) spots.clear();
      if (none.size > 40) none.clear();
      if (found) { spots.set(key, found); none.delete(key); } else { spots.delete(key); none.set(key, performance.now()); }
      return found ?? at;
    };
  };

  /** the item the next steps of a sequence ask for in the circle menu: what the right click's pictures pick (`ui/guideworld.ts`, `ui/guidedemo.ts`) */
  const ringPicks = (q: Sequence | null, step: Lesson, f: Facts): string[] => {
    const root = new Set(p.ringItems("root").map((i) => i.id)),
      asked = (q?.steps ?? []).flatMap((x) => (x === step ? [] : (x.target ?? []).flatMap((t) => ("ringItem" in t && root.has(t.ringItem) ? [{ x, id: t.ringItem }] : []))));
    const at: Facts = { ...f, ring: { open: true, level: "root" } }; // (a sequence that takes two items from the menu: the one of the step that would come once it is open)
    const pick = new Set(asked.map((a) => a.id)).size > 1 ? asked.find((a) => a.x.when(at)) ?? asked[0] : asked[0];
    return pick ? [pick.id] : [];
  };

  /** where the model is and where a drawing would go, for the gesture drawn in the world */
  const worldFrame = (shapes: readonly Shape[], onDrawn = false): WorldFrame => {
    const s = p.state(),
      { w, h } = p.viewSize(),
      pg = p.host.getBoundingClientRect(),
      pj = projector(s.cam, w, h),
      at = (q: Vec3): P2 => {
        const a = pj.project(q);
        return [a[0] + pg.left, a[1] + pg.top];
      },
      sc = scene(s.session),
      on = s.sketchOn ? sc.parts[s.sketchOn.ref] : undefined,
      // (the sketch on a face has no plane of its own until something is drawn in it: till then it is the face of the body itself, or the gesture went to the middle of a circle drawn before, `in_3119`)
      face = on?.kind === "plane" && (on.origin === "body" || !!on.face) ? on : Object.values(sc.parts).filter((q): q is Plane => q.kind === "plane" && !!q.face && q.origin !== "body").pop(),
      axes: Record<string, Vec3> = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] },
      r = s.cam.distance * 0.14,
      tg = s.cam.target;
    let o: Vec3, u: Vec3, v: Vec3;
    if (face && p.state().tool?.kind === "circle") ({ at: o, u, v } = face);
    else {
      u = axes[s.world[0]!]!;
      v = axes[s.world[1]!]!;
      o = [u[0] !== 0 || v[0] !== 0 ? tg[0] : 0, u[1] !== 0 || v[1] !== 0 ? tg[1] : 0, u[2] !== 0 || v[2] !== 0 ? tg[2] : 0];
    }
    // a circle that is in the model already: the gesture is drawn on its middle, a smaller one on the same centre. In a sketch on the top of a cylinder that is the circle round the top (its rim), not a circle drawn before: the new one is concentric with it (`in_3086`)
    const onFace = !!face && p.state().tool?.kind === "circle",
      fn = face ? normalOfPlane(face) : null,
      rimC = onFace && face && fn ? Object.values(sc.parts).filter((q): q is Extract<typeof q, { kind: "line" }> & { circle: NonNullable<Extract<typeof q, { kind: "line" }>["circle"]> } => q.kind === "line" && q.origin === "body" && !!q.circle && Math.abs(q.circle.normal[0] * fn[0] + q.circle.normal[1] * fn[1] + q.circle.normal[2] * fn[2]) > 0.999 && Math.abs((q.circle.center[0] - face.at[0]) * fn[0] + (q.circle.center[1] - face.at[1]) * fn[1] + (q.circle.center[2] - face.at[2]) * fn[2]) < 1e-3 * Math.max(1, q.circle.radius)).sort((x, y) => Math.hypot(x.circle.center[0] - face.at[0], x.circle.center[1] - face.at[1], x.circle.center[2] - face.at[2]) - Math.hypot(y.circle.center[0] - face.at[0], y.circle.center[1] - face.at[1], y.circle.center[2] - face.at[2]))[0] : undefined,
      drawnC = onDrawn && !onFace ? Object.values(sc.parts).filter((q) => q.kind === "circle" && q.origin === "drawn" && !(q as { derived?: boolean }).derived).pop() as Circle | undefined : undefined,
      dCtr = drawnC ? sc.parts[drawnC.center] : undefined,
      dPl = drawnC?.plane ? sc.parts[drawnC.plane] : undefined,
      about: { at: Vec3; n: Vec3; radius: number; u: Vec3; v: Vec3 } | null = rimC && face ? { at: rimC.circle.center, n: rimC.circle.normal, radius: rimC.circle.radius, u: face.u, v: face.v } : drawnC && dCtr?.kind === "corner" && dPl?.kind === "plane" ? { at: dCtr.at, n: normalOfPlane(dPl), radius: drawnC.radius, u: dPl.u, v: dPl.v } : null,
      dRing = about ? circleAt(about.at, about.n, about.radius * 0.5) : null;
    const ring = dRing ?? Array.from({ length: 49 }, (_, i) => {
      const t = (i / 48) * Math.PI * 2;
      const m = (k: 0 | 1 | 2) => o[k] + (u[k] * Math.cos(t) + v[k] * Math.sin(t)) * r;
      return [m(0), m(1), m(2)] as Vec3;
    });
    const l = ring.map(at);
    // the guide lines the app draws for a concentric snap (`concentricGuides`): the two axes of the plane through the centre, 1.25 radii each way
    const snapLines: [P2, P2][] = about ? [about.u, about.v].map((d) => [at([about.at[0] - d[0] * about.radius * 1.25, about.at[1] - d[1] * about.radius * 1.25, about.at[2] - d[2] * about.radius * 1.25]), at([about.at[0] + d[0] * about.radius * 1.25, about.at[1] + d[1] * about.radius * 1.25, about.at[2] + d[2] * about.radius * 1.25])]) : [];
    return { ringItems: p.ringItems, env: progress.env ?? guess(), circleMm: about && dRing ? about.radius : 2 * r, w, h, center: at(tg), clear: clearSpot(s), aimed: onFace, size: Math.min(w, h) * 0.4, snap: about ? snapLines : null, circle: l.every((q) => Number.isFinite(q[0]) && Number.isFinite(q[1])) ? l : null, shapes };
  };

  let finaleSince: number | null = null; // (the last lesson is learned: "Tutorial complete" is written over the middle of the view before the tutorial goes, `in_3147`)
  let lineWas = ""; // (the words of the step in a phone's bottom line: a frame is drawn when they change)
  return {
    on: (): boolean => progress.on,
    /** some lesson teaches the operation with this icon, and it is not the one running: its Teach me button shows */
    teaches: (kind: string): boolean => { const t = teaches(kind); return !!t && !(progress.on && !progress.paused && p.inPractice() && progress.course === t.course); },
    teach: (kind: string): void => { const t = teaches(kind); if (t) whenRead(() => choose(t.course, true, t.at)); },
    /** the bottom line is saying that a part was done the wrong way: it stands over the lesson's line and the hidden-model note, or the block was made again with nothing to say why */
    correcting: (text: string): boolean => progress.on && saysWrong(text),
    /** while the person's own model is put away: the words of the bottom bar, with the way back (`in_3149`) */
    hiddenNote: (): Notice | null => progress.on && !progress.paused && p.inPractice() && p.hidden() && !saysWrong(p.state().session.message) ? { kind: "status", text: "Your model is hidden while in tutorial. Close tutorial to", keep: true, whole: true, action: { label: "Return to model", title: "Close the tutorial and show your model", run: () => whenRead(() => shut()) } } : null,
    /** a phone: the words of the step, said in the page's bottom line (null: none) */
    line: (): { text: string; thanks: boolean } | null => draw.line(),
    /** the page is in a context the lessons do not cover (a drawing's sheet, `dec_drawings`): the guide is held, shows nothing and counts nothing, and goes on where it was when this is lifted */
    suspend: (on: boolean): void => { suspended = on; },
    /** the notice by the ⋯ button (learning is paused), or null; `live()` says a frame must be drawn for it (it is up, or just went) */
    /** the tutorial is on and paused */
    paused: (): boolean => progress.on && progress.paused,
    /** the page has just opened what it had: a paused tutorial leaves the practice project */
    async settle(): Promise<void> { if (progress.on && progress.paused) await pauseNow(); },
    /** a file is coming in or another project is opening: a running tutorial pauses first, so it never lands in the practice project (`in_3130`) */
    async interrupt(): Promise<void> {
      if (!progress.on || progress.paused) return;
      nudge = true;
      await pauseNow();
      p.notify("Tutorial paused");
    },
    /** one of the first visit\'s questions (or the way of working, asked again) is on the page */
    questionUp: (): boolean => questionUp,
    notice: (): Notice | null => extras && !(offerShown && offer) ? { kind: "done", side: "menu", text: "Extra bodies may hide the practice part", action: { label: "Reset step", title: "Reset step", run: () => whenRead(() => { const q = currentSeq ?? list().find((x) => !progress.learned.includes(x.id) && !progress.skipped.includes(x.id)); if (q) doSetup(q, true); }) }, also: { label: "Keep as my project", title: "Keep as my project", run: () => whenRead(() => { nudge = true; extras = false; progress = { ...progress, paused: true }; current = null; p.keep(); }) } } : offerShown && offer ? { kind: "done", side: "env", text: `Switch to ${(ENVS.find((e) => e.id === offer)?.label ?? offer).toLowerCase()}?`, action: { label: "Switch", title: "Teach the tips for this way of working", run: () => { if (offer) chooseEnv(offer); }, hold: { type: "learnHold" } } } : stickerShown ? { kind: "done", side: "menu", text: closedText, ...(stickerFrom ? { fromPage: stickerFrom } : {}), action: { label: "Open tutorial", title: "Show the bar and the tips again", intent: { type: "learnRestart" }, hold: { type: "learnHold" } } } : null,
    live: (): boolean => { const f = stickerFlip || offerFlip || extrasFlip, l = draw.line()?.text ?? ""; stickerFlip = offerFlip = extrasFlip = false; const lineMoved = l !== lineWas; lineWas = l; return finaleSince !== null || stickerShown || offerShown || f || lineMoved; },
    restart: (): void => restartLearning(),
    hold: (now: number): void => { if (stickerSince !== null) stickerHeld = now; if (offerSince !== null) offerHeld = now; },
    /** the ⋯ list's Learn mode is lit while the guide runs (on and not paused) */
    running: (): boolean => progress.on,
    /** the ⋯ list's Learn mode: running, it is turned off; off or paused, it is turned on again, with the bar across the top */
    toggle(): void {
      if (progress.on) {
        closed = true;
        closedText = "Tutorial closed";
        closedFrom = null;
        progress = { ...progress, on: false, paused: false };
        current = null;
        thanks = null;
        armed = false;
        p.leave();
      } else {
        awake = true;
        play(true);
      }
    },
    /** an intent the person's hands made, said on the way to the app: the ones the lessons wait for are counted (a drag of the view must be a real one, not a twitch) */
    tap(i: Intent): void {
      if (quiet) return;
      if (i.type === "orbit") {
        viewMovedAt = performance.now();
        orbit += Math.hypot(i.dx, i.dy);
        const d = p.state().drag;
        if (orbit > L.scrollPx && (!d || "camera" in d)) did("view.orbit");
      } else if (i.type === "pan") {
        viewMovedAt = performance.now();
        pan += Math.hypot(i.dx, i.dy);
        if (pan > L.scrollPx) did("view.pan");
      } else if (i.type === "zoom") {
        viewMovedAt = performance.now();
        zoom += Math.abs(Math.log(i.factor));
        if (zoom > L.zoomLog) did("view.zoom");
      } else if (i.type === "undo") { if (p.state().session.history.cursor > 0 || p.state().op) did("undo.used"); const h = p.state().session.history, last = h.commands[h.cursor - 1]; /* (the hollow lesson: the hollow itself, or a change of it, taken back by the person; one the kernel refused is no undo) */ if ((!p.state().op || p.state().op!.auto) && last) { if (last.type === "addStep" && last.step.type === "hollow") did("undone:hollow"); else if (last.type === "setStepParams" && h.scene.steps.some((x) => x.id === last.id && x.type === "hollow")) did("undone:hollowedit"); else if (last.type === "addStep" && last.step.type === "combine") did("undone:combine"); else if (last.type === "setStepParams" && h.scene.steps.some((x) => x.id === last.id && x.type === "combine")) did("undone:keep"); else if (last.type === "batch" && last.commands.some((x) => x.type === "addStep" && x.step.params.fcut !== undefined)) did("undone:holes"); } } // (an undo with nothing to take back, or a redo with nothing to bring back, is not learning them, `in_3033`)
      else if (i.type === "redo") { if (fnow().redoable) did("redo.used"); }
      else if (i.type === "rename") did("history.rename");
      else if (i.type === "stepSet") did("history.number");
      else if (i.type === "swivel" || i.type === "turn" || i.type === "walk") flight = flightDid(flying(), i, { turnPx: L.scrollPx, radPerPx: settings.view.orbitRadPerPx, flySec: L.flySec }, { look: !thanks && current?.counts === "look", pointer: progress.env === "mouse" || progress.env === undefined, fly: !thanks && current?.counts === "fly" }); // (game mode's looking and flying: each counted only while the step that asks for it is on show, so neither is passed in the second between Space going down and its tag coming; read as facts by the next picture, `dec_game_mode_lesson`)
    },
    /** each picture */
    frame(now: number): void {
      if (suspended || swapping) { // (a context the guide does not know: no tag, no bar, no pointing, and what the page shows is not read as what the lessons wait for)
        draw.bar(null);
        draw.tag(null, false);
        draw.pulse([], 0);
        draw.world(null);
        draw.ask(false, guess(), progress.env);
        questionUp = false; // (no question is on the page: the ring is not held back by one, `main.ts`)
        offerOff();
        current = null;
        prev = null;
        return;
      }
      { // Space held for a moment is a hold (or, switched on, game mode is on): a tap starts game mode and ends it at once, which passes nothing
        const g = flying();
        // a flight made for the lesson ends where it began: it left the person looking away from the model, and the lessons after it point at the model (`in_3119`)
        if (g.on) {
          tookOff ??= p.state().anim?.to ?? p.state().cam;
          if (current?.seq === "game" && progress.on) taught = true;
        } else {
          if (tookOff && taught && progress.on) p.restoreView(tookOff);
          tookOff = null;
          taught = false;
        }
        if (g.on) { if (gameSince === null) gameSince = now; if (!g.held && (settings.input.spaceFly !== "hold" || now - gameSince >= L.holdMs)) flight = { ...g, held: true }; } else gameSince = null;
      }
      if (remake) { const { q, say } = remake; doSetup(q, true); p.notify(say); return; }
      draw.sharp(progress.on && !progress.paused && p.ring().open);
      // the model is read only while a lesson is open: closed or paused, nothing is watched and nothing done counts as learned (`in_3827`)
      let facts!: ReturnType<typeof fnow>;
      if (!progress.on || progress.paused) {
        prev = null; held = null; dragFrom = null; wallFrom = null; wallDragged = false;
        if (extras) { extras = false; extrasFlip = true; }
      } else {
        facts = fnow();
        if (debug)
          debug.textContent = `${JSON.stringify(facts)}\nenv ${progress.env} on ${progress.on} paused ${progress.paused} awake ${awake} quiet ${Math.round(now - lastActivity)} down ${down}\ncurrent ${current?.id ?? "-"}  next ${pick(progress, list(), facts, ctx())?.step.id ?? "-"}\n` + list().map((l) => `${progress.learned.includes(l.id) ? "L" : "."}${progress.skipped.includes(l.id) ? "S" : "."}${l.steps.filter((x) => x.when(facts)).map((x) => x.id).join(",") || "."} ${l.id}`).join("\n");
        if (held && !facts.pending && !facts.dragging) {
          const { action, at } = held;
          held = null;
          if (facts.cursor >= at) did(action); // (taken back before it was applied: nothing to look at)
        }
        const seen = observe(prev, facts);
        for (const a of seen) did(a);
        const wrong = mini() && progress.on && !progress.paused && p.inPractice() ? list().find((q) => q.id === setFor && !progress.learned.includes(q.id) && q.wrong && seen.includes(q.wrong.action)) : undefined;
        if (wrong) { doSetup(wrong, true); p.notify(said(wrong.wrong)!); return; } // (a mini lesson's part finished the wrong way, a chamfer where a round was asked: the model is made again and the part asked for once more)
        const off = mini() && progress.on && !progress.paused && p.inPractice() && !facts.dragging ? list().find((q) => q.id === setFor && !progress.learned.includes(q.id) && q.astray?.when(facts)) : undefined;
        if (off) { doSetup(off, true); p.notify(said(off.astray)!); return; }
        if (facts.dragging) dragFrom ??= (prev ?? facts).draw?.at ?? null; // (a drawn point, circle or spline point dragged: told from where it was before the drag, once the drag ends, `mini/sketch.ts`)
        else if (dragFrom !== null) { if (facts.draw && facts.draw.at !== dragFrom) did("draw:moved"); dragFrom = null; }
        if (facts.wallPull && wallFrom === null) { wallFrom = facts.cursor; wallDragged = false; } // (a round wall's pull opens: the cursor now; when it ends, a pull kept leaves the history further on)
        if (facts.wallPull) { const d = p.state().drag; if (d && "handle" in d) wallDragged = true; } // (the arrow was dragged)
        else if (wallFrom !== null) { if ((facts.cursor > wallFrom || wallDragged) && !facts.sketching) did("face.pulled"); wallFrom = null; wallDragged = false; } // (pulled and kept, or pulled and then given up by a click elsewhere: the person did what the step asked, so it is not asked again for ever, `in_3086`)
        prev = facts;
        { const many = progress.on && !progress.paused && p.inPractice() && !mini() && facts.bodies >= 2; /* (a mini lesson's own model may have several) */ if (many !== extras) { extras = many; extrasFlip = true; } }
        if (progress.on && !progress.paused && p.inPractice()) progress = known(progress, list(), facts); // (only the practice part says what is known: the person's own solid, on the page before the lessons move to their project, marked Extrude learned and the lesson then said "Your solid is gone")
      }
      if (progress !== saved) {
        saved = progress;
        p.storage.set(L.storageKey, save(progress));
      }
      if (finaleSince !== null && (!progress.on || progress.paused)) { finaleSince = null; draw.finale(null); }
      if (!progress.on) {
        draw.bar(null);
        draw.tag(null, false);
        draw.pulse([], 0);
        draw.world(null);
        draw.ask(false, guess(), progress.env);
        questionUp = false;
        offerOff();
        if (closed) stickerOn(now);
        else stickerOff();
        current = null;
        return;
      }
      stickerOff();
      closed = false;
      const lessons = list(),
        total = lessons.length;
      // (the time runs only while no question is over the page)
      if (barChoice || barPressed || barShut || questionUp || progress.env === null) barSince = null;
      else if (barSince === null) barSince = now;
      else if (now - barSince > BAR_STAYS_MS) barShut = true;
      draw.bar({ shown: barShown(), course: progress.course, courses: lessonList(), complete: over() && !progress.paused, nudge: nudge && progress.paused, paused: progress.paused, env: progress.env, done: learnedCount(progress, lessons), total, names: lessons.map((q) => q.name) });
      // the small notice "Switch to touch?" under the bar's button (`in_2875`): shown once the hands are still, for as long as the app's other notices stay, then gone; each kind is offered once
      if (offer && (progress.env === null || progress.env === offer || asked.has(offer) && offerSince === null)) offerOff();
      else if (offer && barShown() && offerSince === null && !asking && now - lastActivity >= L.quietMs && !down) {
        offerSince = now;
        offerHeld = now;
        asked.add(offer);
        p.storage.set(askedKey, JSON.stringify([...asked]));
      }
      if (offerSince !== null) {
        const show = !asking && now - offerHeld < settings.sketch.hiddenStayMs;
        if (show !== offerShown) { offerShown = show; offerFlip = true; }
        if (!show && !asking) offerOff();
      }
      // not asked yet how the person works: ask once, after a moment, unless they put it off
      const ask = asking || (progress.env === null && !progress.paused && now > 1500); // (the page cannot know which of a mouse and a trackpad is in the hand, nor whether both are plugged in: it asks, with its guess lit)
      questionUp = ask;
      draw.ask(ask, guess(), progress.env, progress.env === null && !p.presetAsked()); // (a first visit: which CAD program the person knows is asked first, on the same card, `dec_first_setup_presets`, `in_2693`)
      if (ask || progress.paused || !lessons.length || progress.env === null) { // (not said yet how the person works: no lesson before the question, so a mouse lesson does not show for the moment before the card comes, `in_2689`, `print-empty-start-nothing-to-go-on`)
        draw.tag(null, false);
        draw.pulse([], 0);
        draw.world(null);
        current = null;
        thanks = null;
        return;
      }
      if (current && !thanks) armed = true;
      if (finaleSince === null && armed && !thanks && !current && previewK === null && lessons.length && over() && lessons.some((q) => progress.learned.includes(q.id))) { // (the comment on the condition: the course is over only when a step was shown and something of it was learned)
        finaleSince = now;
        draw.finale(mini() ? "Lesson complete" : "Tutorial complete");
      }
      if (finaleSince !== null) {
        draw.tag(null, false);
        draw.pulse([], 0);
        draw.world(null);
        current = null;
        thanks = null;
        if (now - finaleSince < FINALE_MS) return;
        finaleSince = null;
        draw.finale(null);
        armed = false;
        if (progress.taught) shut(draw.closeAt(), "Tutorial complete"); // (opened by a Teach me button: it ends by itself and the person's model comes back, `in_3154`)
        return;
      }
      if (over() && previewK === null && !thanks && !current) { // (complete: it stays, and asks for another lesson or for the close, `in_3154`)
        draw.tag({ id: "complete", title: "Complete!", say: "Pick another lesson in the list at the top, or close the tutorial with the X.", demo: DONE_DEMO, step: { n: 1, total: 1 }, stage: false, thanks: false, at: progress.tag }, true);
        draw.pulse(now % 2400 < 1600 ? ['[data-guide="lesson"]', '[data-guide="close"]'].flatMap((q) => resolve({ dom: [q] })) : [], strength(now));
        draw.world(null);
        setKeyTicks([]);
        return;
      }
      if (previewK !== null) {
        const all = lessons,
          q = all[Math.max(0, Math.min(all.length - 1, previewK))],
          l = q?.steps[0];
        if (q && l) {
          if (previewId !== l.id) {
            previewId = l.id;
            previewAt = now;
          }
          draw.tag({ id: l.id, title: l.title, say: asSet(l).say, demo: asSet(l).demo, step: { n: 1, total: q.steps.length }, stage: true, thanks: false, at: progress.tag }, true);
          draw.stage(now - previewAt);
          draw.pulse([], 0);
          draw.world(null);
          return;
        }
      }
      previewId = "";
      const found = pick(progress, lessons, facts, ctx()) ?? (facts.sketching && facts.tool === null && !facts.ring.open && !facts.arrow ? { seq: LEAVE_SEQ, step: leaveFor(progress.env ?? "mouse") } : null); // (an open sketch always has its way out offered: nothing else fits, `in_2849`, `in_2850`)
      if (found) lostSince = null;
      else if (lostSince === null) lostSince = now;
      // nothing fits what the page shows and it has stayed so for a moment (not the gap between two steps, or a model still being made): the guide says what is wrong and the way back, never nothing (`in_3028`, `notice.ts`)
      const lone = !found && lostSince !== null && now - lostSince > L.noticeMs && !suspended ? (mini() ? stuckFor(facts, progress.env ?? "mouse") : noticeFor(facts, progress.env ?? "mouse", lessons.filter((q) => !progress.learned.includes(q.id) && !progress.skipped.includes(q.id)), lessons.map((q) => q.id), there)) : null,
        got = found ?? (lone ? { seq: NOTICE_SEQ, step: lone } : null),
        want = got?.step ?? null;
      // a step that falls back to an earlier one of its sequence (its part of the page is gone for a moment: a pan, a turn of the view) keeps its place for a little, so a moving view does not throw the lesson back and forth
      const back = !!(current && currentSeq && got && got.seq.id === currentSeq.id && got.seq.steps.indexOf(got.step) < currentSeq.steps.indexOf(current));
      if (!back) backSince = null;
      else if (backSince === null) backSince = now;
      // a step stays through a turn of the view and a moment after (the offer's bubble, a pointed part and the like go while the view moves and come back): it is left only for what the person does, not for what the picture does while it moves (and at once when the step's own action is done: a turn of the view that the step asked for is not held, `in_2667`)
      const holding = !!current && !thanks && !current.done.some((a) => acted.has(a)) && (now - viewMovedAt < L.viewHoldMs || "camera" in (p.state().drag ?? {}));
      if (current && want?.id !== current.id && !holding && !(back && now - (backSince ?? now) < 600)) {
        if (current.done.some((a) => acted.has(a))) {
          thanks = { lesson: current, until: now + L.thanksMs };
          gapUntil = thanks.until + L.afterDoneMs;
        }
        current = null;
      }
      if (thanks && now > thanks.until) thanks = null;
      if (mini() && !current && !thanks && now >= gapUntil) { const next = unfinished(); if (next && setFor !== next.id) { doSetup(next, true); return; } } // (the chapter is done: the next one's model is made)
      if (!current && !thanks && got && now >= gapUntil && now - lastActivity >= L.quietMs && !down && !facts.dragging) {
        current = got.step;
        currentSeq = got.seq;
        acted = new Set();
        shownAt = now;
      }
      const shown = thanks?.lesson ?? current,
        shownSeq = shown ? lessons.find((q) => q.steps.some((x) => x.id === shown.id)) ?? currentSeq : null;
      const phone = phoneWide(), // (a phone shows the gesture in the world only, `in_2871`)
        inWorld = (phone || progress.view !== "stage") && !!shown?.world,
        bare = shown?.demo.scene.kind === "keys" && !shown.demo.scene.keys.length, // (a notice with no key to show has no picture: an empty box stood under its words)
        onStage = !phone && !bare && (progress.view !== "world" || !shown?.world);
      const regame = !!shown && !thanks && shown.id === "gameOn" && letGo(facts), // (game mode was let go midway: the first step is shown again, the Space bar flashing red, `dec_game_mode_lesson`)
        warnGame = regame || (shown?.id === "gameOn" && now < nudgeUntil);
      // (the right click that opens the circle menu: both pictures open it and click the item the step after asks for)
      const opening = shown && !thanks && shown.world?.kind === "ring" ? shown.world.picks ?? ringPicks(shownSeq ?? null, shown, facts) : null,
        way = progress.env ?? "mouse",
        demo = shown ? (opening ? ringDemo(opening, way) : asSet(shown).demo) : null;
      draw.tag(shown ? { id: shown.id, title: shown.title, say: (regame ? gameAgain(settings.input) : shown.id === "gameOn" && now < nudgeUntil ? "Hold Down: keep the Space bar pressed. " : (shown.id === "gameFly" || shown.id === "gameLook") && now < tapUntil ? "Keep the key held down a moment: a tap is not enough. " : "") + asSet(shown).say, ...(warnGame ? { warn: true } : {}), demo: demo!, step: shownSeq && shownSeq.steps.indexOf(shown!) >= 0 ? stepOf(shownSeq, shown!) : { n: 1, total: 1 }, stage: onStage, thanks: !!thanks, at: progress.tag } : null, !!shown);
      setKeyTicks(thanks ? [] : shown?.id === "gameFly" ? ticks(false) : shown?.id === "gameLook" ? ticks(true) : []);
      draw.stage(now - shownAt);
      let shapes: Shape[] = [];
      if (current && scrollStep !== current.id) { scrollStep = current.id; scrolls = 0; scrolledFor = ""; }
      if (current && !thanks && scrolledFor !== current.id) // (a number of a long box that is scrolled out of sight is brought into it, as a step begins)
        for (const q of (current.target ?? []).flatMap((t) => ("dom" in t ? t.dom : []))) {
          const el = document.querySelector<HTMLElement>(q), box = el?.closest(".cad-window");
          if (!el || !box) continue;
          const a = el.getBoundingClientRect(), b = box.getBoundingClientRect();
          if (a.height === 0) continue; // (a row not shown yet: looked at again next picture)
          const out = (r: DOMRect): boolean => r.top < b.top + 40 || r.bottom > b.bottom - 60;
          if (out(a) && now - scrolledAt > 700) { el.scrollIntoView({ block: "center" }); scrolledAt = now; if (++scrolls >= 3) scrolledFor = current.id; } // (up to three times: the box is redrawn as the step begins and can put its old place back)
          break;
        }
      if (current && !thanks) // (found at once: the pointer in the world starts at the part it goes to, not at the middle of the screen until the pulse comes)
        for (const t of current.target ?? []) {
          const got = resolve(t);
          if (current.world?.kind === "pick2") shapes = [...shapes, ...got]; // (two clicks: both targets)
          else if (got.length) {
            shapes = got;
            break;
          }
        }
      const lost = !!current?.target?.length && !shapes.length; // (what it points at is not there at the moment: nothing is shown, rather than a click in free space)
      draw.pulse(now - shownAt > 350 ? shapes : [], strength(now));
      draw.world(current && !thanks && inWorld && current.world && !lost ? drawWorld({ ...(asSet(current).world ?? current.world), ...(opening && current === shown ? { picks: opening } : {}), ...(warnGame && current.id === "gameOn" ? { warn: true as const } : {}) }, worldFrame(shapes, current.world.on === "drawn"), now - shownAt) : null);
    },
  };
}
