// The guide on the page (`dec_learn_guide`): the tag (a white card, with a little stage that shows the gesture, an x, and draggable anywhere), the teal pulse over the real part to use, the bar at the top (Pause / Start, the way of working,
// what has been learned, a mark that can be dragged), and the card that asks how the person works. It draws what `learn.ts` says and decides nothing: a press is reported, and the wire changes the record.
import { drawDemo, type DemoHost } from "./guidedemo.ts";
import { iconSvg } from "./icons.ts";
import { roundButton, ICON_AT, pillCss, pillShape, squareButton, BAR_BTN } from "./look.ts";
import { SLOT } from "./slot.ts";
import { ENVS, settings, type Demo, type Env } from "../interaction/api.ts";
import { PRESETS, type PresetId } from "../interaction/presets.ts";
import { LANGUAGES, type LanguageCode } from "../shared/i18n.ts";
import { C, CONTROL, SHADOW as SHADOWS, LAYER, PAD, RADIUS, SPACE, SPACE_PX, TEXT_SIZE, WEIGHT, fontOf, halfOf, lineOf } from "../shared/style.ts";

const FIXED = "position:fixed",
  COLUMN = "display:flex;flex-direction:column",
  ROW = "display:flex;align-items:center",
  NO_SELECT = "user-select:none;-webkit-user-select:none";

export type Shape =
  | { kind: "rect"; x: number; y: number; w: number; h: number; radius?: number }
  | { kind: "dot"; x: number; y: number; r: number }
  | { kind: "halo"; x: number; y: number; r: number } // a round part (an icon of the ring) lit by a ring of light round it, not a box
  | { kind: "poly"; pts: readonly (readonly [number, number])[][] } // filled parts (a face, a closed drawing)
  | { kind: "line"; pts: readonly (readonly [number, number])[][] }; // strokes (an edge, an arrow)
export interface GuideHandlers {
  skip(): void;
  moved(at: { x: number; y: number }): void;
  pause(): void;
  /** Close Tutorial */
  close(): void;
  /** a lesson picked in the bar's list */
  lesson(id: string): void;
  /** the practice part is built again for the step the bar is at (`in_2640`) */
  mark(k: number): void;
  /** the sticker by the ⋯ button: learning is started again */
  restart(): void;
  /** the dragger is being moved to a mark (null: let go): the tag shows the lesson there */
  preview(k: number | null): void;
  chooseEnv(env: Env): void;
  /** the first-setup question answered: which CAD program the person knows (`dec_first_setup_presets`) */
  choosePreset(id: PresetId): void;
  /** the first visit's first question: whether the language has been chosen, and the choice */
  languageAsked(): boolean;
  chooseLanguage(code: LanguageCode): Promise<void>;
  changeEnv(): void;
  /** the Tutorial button: the bar is shown or put away */
  barToggle(): void;
  /** a press on the bar: it no longer closes by itself */
  barTouched(): void;
  later(): void;
}
export interface TagView {
  id: string;
  title: string;
  say: string;
  demo: Demo;
  /** which step this is, of how many */ step: { n: number; total: number; /** say the number only, not "of" the total */ bare?: true };
  /** the little stage is drawn (false: the gesture is drawn in the world) */ stage: boolean;
  /** the tag says it was done, for a moment, and goes */ thanks: boolean;
  /** the Space bar of its picture is drawn red for a moment: Space was let go too soon (`in_2766`) */ warn?: boolean;
  /** where the person put it (null: the corner it begins in) */ at: { x: number; y: number } | null;
}
export interface BarView {
  /** the bar is open; shut, only the Tutorial button stands */
  shown: boolean;
  paused: boolean;
  /** the tutorial paused itself: the Start lesson button pulses a few times (`in_3130`) */
  nudge?: boolean;
  env: Env | null;
  done: number;
  total: number;
  /** every step of the lesson is done: it waits for another to be picked, or the close */ complete?: boolean;
  /** the lesson picked, and all there are to pick (`courses.ts`) */
  course: string;
  courses: readonly { id: string; name: string; group: string }[];
  /** the name of each lesson on the line, in order */ names: readonly string[];
}
const L = settings.learn,
  DARK = C.paper, // (white like the page's windows and buttons: `WINDOW` in `ui/look.ts`)
  TEXT = C.ink,
  EDGE = lineOf(C.line),
  SHADOW = SHADOWS.control;
/** a little picture of each way of working, for the bar (a mouse, a trackpad, a hand on a screen, a pen) */
const ENV_ICON: Record<Env, string> = {
  mouse: '<svg width="14" height="18" viewBox="0 0 14 18" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1" y="1" width="12" height="16" rx="6"/><path d="M7 1v6M1 7h12"/></svg>',
  trackpad: '<svg width="20" height="16" viewBox="0 0 20 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1" y="1" width="18" height="14" rx="3"/><path d="M1 11h18"/></svg>',
  touch: '<svg width="16" height="18" viewBox="0 0 16 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M6 9V3a1.5 1.5 0 0 1 3 0v5l4 1.3c.8.3 1.2 1 1.1 1.8l-.6 4.4c-.1.8-.7 1.5-1.6 1.5H7.5c-.6 0-1.1-.3-1.4-.8L3 11.8a1.2 1.2 0 0 1 1.9-1.4L6 11.5"/></svg>',
  pen: '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M2 14l1-4 8-8 3 3-8 8z"/><path d="M9.5 3.5l3 3"/></svg>',
};
const f1 = (x: number) => Math.round(x * 10) / 10;
/** a phone-wide screen (`in_2871`): the tag is a bar across the foot of the page with words only, and the gesture is drawn in the world; the page measures it, the setting of the way of working is not asked */
const PHONE_MQ = "(max-width:600px)";
export const phoneWide = (): boolean => typeof matchMedia === "function" && matchMedia(PHONE_MQ).matches;

/** how long "Tutorial complete" stands over the view: written, held, then faded */
export const FINALE_MS = 3200;
export function createGuide(host: HTMLElement, demoHost: DemoHost, on: GuideHandlers) {
  const stop = (el: HTMLElement) => {
    el.addEventListener("pointerdown", (e) => e.stopPropagation());
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  };
  const sheet = document.createElement("style"); // (the check mark of Got it flashes green, `theme.sketch.held`)
  sheet.textContent = `@keyframes guideGot{0%{transform:scale(.4);opacity:0;text-shadow:0 0 0 transparent}30%{transform:scale(1.5);opacity:1;text-shadow:0 0 10px ${C.greenGlow}}55%{transform:scale(1);text-shadow:0 0 6px ${C.greenGlow}}75%{opacity:.4}100%{opacity:1;text-shadow:0 0 0 transparent}}`;
  // the success flash: a green check in the middle of the screen that swells, then blurs away as the next step comes
  sheet.textContent += `@keyframes guideFlash{0%{transform:scale(.6);opacity:0;filter:blur(0)}22%{transform:scale(1);opacity:1;filter:blur(0)}62%{transform:scale(1);opacity:1;filter:blur(0)}100%{transform:scale(1.18);opacity:0;filter:blur(12px)}}@keyframes guideTick{0%,12%{stroke-dashoffset:34}38%,100%{stroke-dashoffset:0}}@keyframes guideRing{0%{transform:scale(.8);opacity:.55}100%{transform:scale(1.7);opacity:0}}`;
  document.head.appendChild(sheet);
  let finaleEl: HTMLElement | null = null;
  const flashEl = document.createElement("div");
  flashEl.setAttribute("aria-hidden", "true");
  // a plain green disc with a thin white check that draws itself, and a soft ring that spreads out from it
  flashEl.style.cssText = `${FIXED};left:50%;top:50%;margin:-44px 0 0 -44px;width:88px;height:88px;z-index:${LAYER.guidePulse};pointer-events:none;display:none`;
  flashEl.innerHTML = `<div style="position:absolute;inset:0;border-radius:${RADIUS.circle};border:${lineOf(C.green, "bold")};animation:guideRing ${L.thanksMs}ms ease-out forwards"></div><div style="position:absolute;inset:0;border-radius:${RADIUS.circle};background:${C.green};box-shadow:0 8px 28px ${C.greenGlow}"></div><svg viewBox="0 0 88 88" width="88" height="88" style="position:absolute;inset:0"><path d="M28 45.5 L39.5 57 L61 33" fill="none" stroke="${C.onBright}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="34" style="animation:guideTick ${L.thanksMs}ms ease-out forwards"/></svg>`;
  document.body.appendChild(flashEl);
  const flash = (): void => {
    flashEl.style.display = "none";
    void flashEl.offsetWidth; // (restart the animations)
    flashEl.style.display = "block";
    flashEl.style.animation = `guideFlash ${L.thanksMs}ms ease-out forwards`;
    flashEl.querySelectorAll<HTMLElement | SVGElement>("*").forEach((n) => { const a = n.style.animation; n.style.animation = "none"; void (n as HTMLElement).getBoundingClientRect(); n.style.animation = a; });
  };
  // ---- the pulse over real parts ----
  const NS = "http://www.w3.org/2000/svg";
  const pulses = document.createElementNS(NS, "svg");
  pulses.dataset.guide = "pulse";
  pulses.setAttribute("style", `${FIXED};left:0;top:0;width:100%;height:100%;z-index:${LAYER.guidePulse};pointer-events:none;overflow:visible;filter:drop-shadow(0 0 7px ${L.teal})`);
  host.appendChild(pulses);

  const worldLayer = document.createElementNS(NS, "svg");
  worldLayer.dataset.guide = "world";
  worldLayer.setAttribute("style", `${FIXED};left:0;top:0;width:100%;height:100%;z-index:${LAYER.guidePulse};pointer-events:none;overflow:visible;filter:drop-shadow(${SHADOWS.knob})`);
  host.appendChild(worldLayer);
  let worldLit = false;

  // ---- the tag ----
  const tag = document.createElement("div");
  tag.dataset.guide = "tag";
  tag.style.cssText = `${FIXED};z-index:${LAYER.guideTag};left:${L.tagPad}px;bottom:calc(${L.tagPad + 40}px + var(--keypad-h, 0px));width:${L.tagWidthPx}px;box-sizing:border-box;padding:${SPACE.loose};border-radius:${RADIUS.window};background:${DARK};color:${TEXT};border:${EDGE};font:${fontOf("body", undefined, "hint")};box-shadow:${SHADOW};opacity:0;pointer-events:none;transition:opacity ${L.fadeMs}ms,left 220ms ease-out,top 220ms ease-out;cursor:grab;touch-action:none;${NO_SELECT};${COLUMN};gap:${SPACE.close}`;
  const head = document.createElement("div"),
    title = document.createElement("div"),
    x = roundButton({ icon: "cross", size: 24, tone: "light", title: "Close" }),
    stepEl = document.createElement("div"),
    say = document.createElement("div"),
    stage = document.createElementNS(NS, "svg");
  head.style.cssText = `${ROW};justify-content:space-between;gap:${SPACE.row};pointer-events:none`;
  title.style.cssText = `font-weight:${WEIGHT.heavy};font-size:${TEXT_SIZE.page}`;
  stepEl.style.cssText = `font-size:${TEXT_SIZE.small};font-weight:${WEIGHT.strong};color:${C.faded};letter-spacing:.02em;margin-bottom:-2px`;
  x.dataset.guide = "skip";
  x.style.cursor = "pointer";
  x.addEventListener("pointerdown", (e) => e.stopPropagation());
  x.addEventListener("click", (e) => {
    e.stopPropagation();
    on.skip();
  });
  say.style.cssText = `opacity:.92;font-size:${TEXT_SIZE.notice}`;
  stage.setAttribute("viewBox", `0 0 ${L.stagePx[0]} ${L.stagePx[1]}`);
  stage.setAttribute("width", String(L.stagePx[0]));
  stage.setAttribute("height", String(L.stagePx[1]));
  stage.style.cssText = `display:block;background:${C.pale};border:${lineOf(C.line)};border-radius:${RADIUS.card};align-self:center;max-width:100%`;
  head.append(title, x);
  tag.append(stepEl, head, say, stage);
  stop(tag);
  host.appendChild(tag);
  let drag: { dx: number; dy: number } | null = null,
    moved: { x: number; y: number } | null = null,
    shown: TagView | null = null,
    lastPaint = -1e9,
    lit = false; // (the pulse layer has something in it)
  tag.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || phoneWide()) return; // (the bar on a phone stays where it is)
    const r = tag.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    tag.setPointerCapture(e.pointerId);
    tag.style.cursor = "grabbing";
    tag.style.transition = "none";
  });
  tag.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const r = tag.getBoundingClientRect(),
      px = Math.max(0, Math.min(innerWidth - r.width, e.clientX - drag.dx)),
      py = Math.max(0, Math.min(innerHeight - r.height, e.clientY - drag.dy));
    placeTag(px, py);
    moved = { x: px, y: py };
  });
  const release = () => {
    if (!drag) return;
    drag = null;
    tag.style.cursor = "grab";
    tag.style.transition = `opacity ${L.fadeMs}ms,left 220ms ease-out,top 220ms ease-out`;
    if (moved) on.moved(moved);
  };
  tag.addEventListener("pointerup", release);
  tag.addEventListener("pointercancel", release);
  let phoneSet: boolean | null = null,
    lineNow: { text: string; thanks: boolean } | null = null;
  /** the tag as a full-width bar above the keypad and the status line, or as the card it is elsewhere */
  const phoneLook = (ph: boolean): void => {
    if (ph === phoneSet) return;
    phoneSet = ph;
    tag.style.width = ph ? "auto" : `${L.tagWidthPx}px`;
    tag.style.right = ph ? "0" : "auto";
    tag.style.borderRadius = ph ? `${RADIUS.window} ${RADIUS.window} 0 0` : RADIUS.window;
    tag.style.padding = ph ? `${SPACE.row} ${SPACE.loose}` : SPACE.loose;
    tag.style.maxHeight = ph ? "34vh" : "";
    tag.style.overflowY = ph ? "auto" : "";
    tag.style.cursor = ph ? "default" : "grab";
    if (ph) { tag.style.left = "0"; tag.style.top = "auto"; tag.style.bottom = "calc(var(--status-h, 0px) + var(--keypad-h, 0px))"; }
    else tag.style.bottom = `calc(${L.tagPad + 40}px + var(--keypad-h, 0px))`;
  };
  function placeTag(px: number, py: number) {
    tag.style.left = `${px}px`;
    tag.style.top = `${py}px`;
    tag.style.bottom = "auto";
  }

  // ---- the bar ----
  // a strip across the whole top, above the History icon and the ⋯ button (they stand below it while it is on, so the windows they open never cover it): Pause / Start learning, the dragger, and the way of working, the two buttons the same width
  const BAR_H = 48,
    ROW2 = 30, // (a phone: the slider's own row under the buttons, or it was some 60 px wide between them)
    TOP = SPACE_PX.loose; // (a phone: room above the buttons, which stood against the top edge)
  const barHeight = (): number => BAR_H + (phoneWide() ? ROW2 + TOP : 0);
  const bar = document.createElement("div");
  bar.dataset.guide = "bar";
  bar.style.cssText = `${FIXED};z-index:${LAYER.guideBar};top:0;left:0;right:0;height:${BAR_H}px;box-sizing:border-box;padding:0 ${SPACE.loose};background:${DARK};color:${TEXT};border-bottom:${EDGE};font:${fontOf("note")};box-shadow:${SHADOW};${ROW};gap:${SPACE.loose};display:none;${NO_SELECT}`;
  const closeBtn = document.createElement("div"),
    playBtn = document.createElement("div"),
    lessonSel = document.createElement("select"),
    envBtn = document.createElement("div"),
    track = document.createElement("div"),
    fillEl = document.createElement("div"),
    handle = document.createElement("div"),
    tip = document.createElement("div");
  let nudged = false;
  const BTN = "width:156px;flex:none;box-sizing:border-box;";
  closeBtn.dataset.guide = "close";
  closeBtn.innerHTML = iconSvg("cross");
  closeBtn.setAttribute("aria-label", "Close Tutorial");
  closeBtn.setAttribute("role", "button");
  closeBtn.title = "Put the tutorial away (⋯ then Open tutorial brings it back)";
  const ICON_BTN = pillShape({ circle: true }, "cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation");
  closeBtn.style.cssText = ICON_BTN;
  closeBtn.addEventListener("click", () => on.close());
  playBtn.dataset.guide = "pause";
  playBtn.setAttribute("role", "button");
  playBtn.style.cssText = ICON_BTN;
  playBtn.addEventListener("click", () => on.pause());
  lessonSel.dataset.guide = "lesson";
  lessonSel.title = "Choose a lesson";
  lessonSel.setAttribute("aria-label", "Choose a lesson");
  lessonSel.style.cssText = `flex:0 1 190px;min-width:92px;box-sizing:border-box;height:${BAR_BTN}px;border:${lineOf(C.line)};border-radius:${halfOf(BAR_BTN)};background:${C.paper};color:${C.ink};font:${fontOf("body", "strong")};cursor:pointer;text-overflow:ellipsis`;
  lessonSel.addEventListener("change", () => { const id = lessonSel.value; lessonSel.blur(); on.lesson(id); }); // (blurred: the app's keys are not typed into the list)
  lessonSel.addEventListener("keydown", (e) => e.stopPropagation());
  // the browser's own arrow stands against the round end: the list's box draws one, clear of it
  lessonSel.style.cssText += `;appearance:none;-webkit-appearance:none;flex:1 1 0;width:100%;min-width:0;padding:0 38px 0 ${SPACE.wide}`; // (the list fills its box: at a width of its own it ended short of the box, and the arrow hung off it)
  const lessonBox = document.createElement("div");
  lessonBox.style.cssText = "position:relative;display:flex;flex:0 1 210px;min-width:92px";
  const lessonArrow = document.createElement("span");
  lessonArrow.style.cssText = `position:absolute;right:16px;top:50%;transform:translateY(-50%);display:flex;pointer-events:none;color:${C.ink}`;
  lessonArrow.innerHTML = iconSvg("chevronDown");
  lessonBox.append(lessonSel, lessonArrow);
  envBtn.dataset.guide = "env";
  envBtn.style.cssText = `${BTN}${pillCss("light")}`;
  envBtn.title = "How you work with the app: change it";
  track.dataset.guide = "track";
  track.style.cssText = `position:relative;flex:1;min-width:60px;height:24px;cursor:pointer;touch-action:none`;
  const rail = document.createElement("div");
  rail.style.cssText = `position:absolute;left:0;right:0;top:9px;height:6px;border-radius:${halfOf(6)};background:${C.line}`;
  fillEl.style.cssText = `position:absolute;left:0;top:9px;height:6px;border-radius:${halfOf(6)};background:${L.teal}`;
  handle.style.cssText = `position:absolute;top:4px;width:16px;height:16px;margin-left:-8px;border-radius:${RADIUS.box};background:${C.paper};border:${lineOf(L.teal)};box-shadow:${SHADOWS.knob};box-sizing:border-box`;
  tip.style.cssText = pillShape({ size: "small", height: CONTROL.small, pad: SPACE_PX.loose, shadow: true }, `${FIXED};pointer-events:none;display:none;z-index:${LAYER.guideTip}`); // (a tip is the small pill, `in_2878`, `dec_control_styles`)
  track.append(rail, fillEl, handle);
  bar.append(closeBtn, lessonBox, playBtn, track, envBtn);
  // a bar that has not the room for the words of its buttons shows the icons alone, whatever the page is (`in_2773`): the bar measures itself, the page does not say what it is
  bar.style.containerType = "inline-size"; bar.style.containerName = "guidebar";
  const narrow = document.createElement("style");
  narrow.textContent = `@keyframes cadTutorial { 0% { box-shadow: 0 0 0 0 ${C.tealGlow} } 70% { box-shadow: 0 0 0 10px transparent } 100% { box-shadow: 0 0 0 0 transparent } } @media (prefers-reduced-motion: reduce) { [data-guide="toggle"] { animation: none !important } }` +
    `@container guidebar (max-width: 720px) { [data-guide="env"] > span { display: none } [data-guide="env"] { min-width: ${BAR_BTN}px !important; width: ${BAR_BTN}px !important; padding: 0 !important } }` +
    `@media (max-width:600px),(max-height:700px){[data-guide=env-card]{width:min(340px,calc(100vw - 16px))!important;top:calc(${BAR_H + 52 + 8}px + (100% - ${BAR_H + 52 + 8}px) / 2)!important;max-height:calc(100% - ${BAR_H + 52 + 16}px);overflow-y:auto}}` +
    `@media (max-width:600px){[data-guide=env-card]{top:calc(${BAR_H + ROW2 + TOP + 52 + 8}px + (100% - ${BAR_H + ROW2 + TOP + 52 + 8}px) / 2)!important;max-height:calc(100% - ${BAR_H + ROW2 + TOP + 52 + 16}px)}}` +
    `@media (min-width:601px) and (min-height:701px){[data-guide=tongues]{max-height:min(45vh,calc(72vh - 300px))!important}}`; // (the card is centred at 36%: a list this high keeps its head below the Tutorial button, which covered the title on a window under some 1080 px high, `in_4148`)
  document.head.appendChild(narrow);
  stop(bar);
  bar.addEventListener("pointerdown", () => on.barTouched(), true);
  // the Tutorial button, in the middle of the row of the History and ⋯ buttons: it shows and hides the bar, and pulses
  const toggle = document.createElement("div");
  toggle.dataset.guide = "toggle";
  toggle.setAttribute("role", "button");
  toggle.title = "Show or hide the tutorial bar";
  toggle.style.cssText = `${pillCss("light")};${FIXED};z-index:${LAYER.guideBar};left:50%;transform:translateX(-50%);display:none;animation:cadTutorial 1.8s ease-out infinite`;
  const toggleWord = document.createElement("span");
  toggleWord.textContent = "Tutorial";
  const toggleCap = document.createElement("span");
  toggleCap.style.cssText = "display:flex";
  toggleCap.innerHTML = iconSvg("gradcap");
  const toggleArrow = document.createElement("span");
  toggleArrow.style.cssText = "display:flex";
  // the x on it closes the tutorial itself, without opening the bar
  const toggleX = document.createElement("span");
  toggleX.dataset.guide = "toggle-close";
  toggleX.setAttribute("role", "button");
  toggleX.setAttribute("aria-label", "Close Tutorial");
  toggleX.title = "Put the tutorial away (⋯ then Open tutorial brings it back)";
  toggleX.style.cssText = `display:flex;align-items:center;justify-content:center;align-self:stretch;width:${BAR_BTN - 8}px;margin-left:-10px;opacity:.7;border-right:${lineOf(C.line)}`;
  toggleX.innerHTML = iconSvg("cross");
  toggleX.addEventListener("click", (e) => { e.stopPropagation(); on.close(); });
  toggle.append(toggleX, toggleCap, toggleWord, toggleArrow);
  toggle.addEventListener("click", () => on.barToggle());
  stop(toggle);
  host.append(bar, tip, toggle);
  envBtn.addEventListener("click", () => on.changeEnv());
  // the page's own things that stand at the top (the History icon, the ⋯ button, the windows they open) move down by the bar's height while it is on
  const lower = document.createElement("style");
  document.head.appendChild(lower);
  let lowered = 0,
    lastClose: DOMRect | null = null;
  const layout = (on: boolean) => {
    const d = on ? barHeight() : 0;
    if (d === lowered) return;
    lowered = d;
    ICON_AT.top = 12 + d;
    SLOT.top = 12 + d;
    lower.textContent = on ? `[style*=" top: 12px"]{top:${12 + d}px!important}[style*=" top: 14px"]{top:${14 + d}px!important}` : "";
  };
  let barView: BarView | null = null,
    dragging: number | null = null;
  const place = (k: number) => {
    const total = barView?.total ?? 0,
      share = total ? k / total : 0;
    fillEl.style.width = `${share * 100}%`;
    handle.style.left = `${share * 100}%`;
  };
  const words = (k: number) => (!barView ? "" : k <= 0 ? "Start over" : k >= barView.total ? "All learned" : `Next: ${barView.names[k] ?? ""}`);
  const markAt = (e: PointerEvent): number => {
    const r = track.getBoundingClientRect();
    return Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * (barView?.total ?? 0));
  };
  /** the tip under the dragger while it is dragged, and under the pointer while it only passes over the line (`x`) */
  const showTip = (k: number, x?: number) => {
    const r = handle.getBoundingClientRect(),
      cx = x ?? r.left + r.width / 2;
    tip.textContent = words(k);
    tip.style.display = "inline-flex";
    tip.style.left = `${Math.max(4, Math.min(innerWidth - tip.offsetWidth - 4, cx - tip.offsetWidth / 2))}px`;
    tip.style.top = `${track.getBoundingClientRect().bottom + 6}px`;
  };
  track.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    track.setPointerCapture(e.pointerId);
    dragging = markAt(e);
    place(dragging);
    showTip(dragging);
    on.preview(dragging);
  });
  track.addEventListener("pointermove", (e) => {
    if (dragging === null) { if (e.pointerType !== "touch") showTip(markAt(e), e.clientX); return; } // (on hover, not on a press: what the line holds there, `in_2878`)
    dragging = markAt(e);
    place(dragging);
    showTip(dragging);
    on.preview(dragging);
  });
  const finish = () => {
    if (dragging === null) return;
    const k = dragging;
    dragging = null;
    tip.style.display = "none";
    on.preview(null);
    on.mark(k);
  };
  track.addEventListener("pointerleave", () => { if (dragging === null) tip.style.display = "none"; });
  track.addEventListener("pointerup", finish);
  track.addEventListener("pointercancel", () => { dragging = null; tip.style.display = "none"; on.preview(null); }); // (a press the system took back is no choice: a mark starts the lesson over)

  // ---- the card that asks how the person works ----
  const card = document.createElement("div");
  card.dataset.guide = "env-card";
  card.style.cssText = `${FIXED};z-index:${LAYER.guideCard};left:50%;top:36%;transform:translate(-50%,-50%);width:340px;box-sizing:border-box;padding:${PAD.card};border-radius:${RADIUS.window};background:${DARK};color:${TEXT};font:${fontOf("body", undefined, "note")};box-shadow:${SHADOWS.frame};border:${EDGE};${COLUMN};gap:${SPACE.loose};${NO_SELECT};display:none`; // (display:none last: ${COLUMN} sets display:flex, which showed this card empty and white while the page loaded, `in_2814`);
  stop(card);
  host.appendChild(card);
  let leaving = false;
  /** the answered card shrinks into the way-of-working button in the bar, which flashes, so it is plain where the choice lives */
  const fly = (el: HTMLElement): void => {
    const from = el.getBoundingClientRect(),
      to = envBtn.getBoundingClientRect();
    const flash = () => (envBtn as { animate?: HTMLElement["animate"] }).animate?.([{ boxShadow: `0 0 0 0 transparent`, background: C.pale }, { boxShadow: `0 0 0 6px ${C.tealGlow}`, background: C.tealRing }, { boxShadow: `0 0 0 12px transparent`, background: C.pale }], { duration: 900, iterations: 2, easing: "ease-in-out" });
    const anim = (el as { animate?: HTMLElement["animate"] }).animate;
    if (!anim || from.width === 0 || to.width === 0) { el.style.display = "none"; flash(); return; }
    leaving = true;
    const dx = to.left + to.width / 2 - (from.left + from.width / 2),
      dy = to.top + to.height / 2 - (from.top + from.height / 2),
      k = Math.max(0.05, to.width / from.width);
    const run = anim.call(el, [{ transform: "translate(-50%,-50%) translate(0,0) scale(1)", opacity: 1 }, { transform: `translate(-50%,-50%) translate(${Math.round(dx)}px,${Math.round(dy)}px) scale(${k.toFixed(3)})`, opacity: 0.2 }], { duration: 550, easing: "ease-in", fill: "forwards" });
    run.onfinish = () => { leaving = false; el.style.display = "none"; run.cancel(); flash(); };
  };


  return {
    /** on a phone: the words of the step, for the page's bottom line (null: none, or not a phone) */
    line: (): { text: string; thanks: boolean } | null => lineNow,
    /** the tag now (null: none), after `fade` of it is to be seen */
    tag(v: TagView | null, visible: boolean): void {
      const ph = phoneWide();
      phoneLook(ph);
      // a phone: the words are said in the page's own bottom line (`line()`, put there by `main.ts`), not in a card of their own over the X Y Z buttons
      lineNow = ph && v && visible ? { text: v.thanks ? "✓ Got it" : `${v.step.total > 1 ? (v.step.bare ? `${v.step.n}. ` : `${v.step.n}/${v.step.total} `) : ""}${v.title}: ${v.say}`, thanks: v.thanks } : null;
      tag.style.display = ph ? "none" : "";
      if (v?.thanks && !(shown?.thanks && shown.id === v.id)) flash();
      if (ph) { shown = v; return; }
      if (v && (!shown || shown.id !== v.id || shown.thanks !== v.thanks || shown.title !== v.title || shown.stage !== v.stage || shown.step.n !== v.step.n || shown.say !== v.say || !!shown.warn !== !!v.warn)) {
        stepEl.textContent = v.thanks || v.step.total < 2 ? "" : v.step.bare ? `Step ${v.step.n}` : `Step ${v.step.n} of ${v.step.total}`;
        stepEl.style.display = v.thanks ? "none" : "block";
        if (v.thanks) title.innerHTML = `<span style="display:inline-block;color:${C.green};animation:guideGot ${L.thanksMs}ms ease-out">✓</span> Got it`;
        else title.textContent = v.title;
        say.textContent = v.say;
        say.style.display = v.thanks ? "none" : "block";
      }
      if (v) stage.style.display = v.thanks || !v.stage || ph ? "none" : "block"; // (no box on a phone: the gesture is in the world)
      if (v) {
        shown = v;
        if (!drag && !ph) {
          const at = v.at ?? moved,
            r = tag.getBoundingClientRect(),
            w = r.width || L.tagWidthPx,
            h = r.height || 200,
            top = BAR_H + 4;
          let px = at ? Math.min(at.x, Math.max(0, innerWidth - w)) : Math.max(0, innerWidth - w - L.tagPad), // (by default at the upper right, under the bar)
            py = at ? Math.min(at.y, Math.max(top, innerHeight - 60)) : top + L.tagPad + 52; // (below the ⋯ button)
          // a window that opens (History, the ⋯ list) pushes the tag aside: to its right, else its left, else under or over it (where the person put the tag is kept, and it comes back when the window goes)
          for (const o of Array.from(document.querySelectorAll("[data-guide-window]"))) {
            const q = o.getBoundingClientRect();
            if (q.width < 4 || q.height < 4 || px + w <= q.left || px >= q.right || py + h <= q.top || py >= q.bottom) continue;
            if (q.right + 12 + w <= innerWidth) px = q.right + 12;
            else if (q.left - 12 - w >= 0) px = q.left - 12 - w;
            else if (q.bottom + 12 + h <= innerHeight) py = q.bottom + 12;
            else py = Math.max(top, q.top - 12 - h);
          }
          placeTag(px, py);
        }
      }
      tag.style.opacity = v && visible ? "1" : "0";
      head.style.pointerEvents = v && visible ? "auto" : "none"; // (only its header, the grip and the x, takes the pointer: the picture and the words never stand in the way of what is drawn under them, `in_2681`)
    },
    /** the gesture's picture, at `now` (about thirty times a second is enough for it) */
    stage(now: number): void {
      const w = performance.now();
      if (!shown || !shown.stage || phoneWide() || tag.style.opacity === "0" || shown.thanks || w - lastPaint < 33) return;
      lastPaint = w;
      stage.innerHTML = drawDemo(demoHost, shown.demo, now, !!shown.warn);
    },
    /** the gesture drawn over the real model (an SVG; null: none) */
    world(svg: string | null): void {
      if (svg === null && !worldLit) return;
      worldLit = svg !== null;
      worldLayer.innerHTML = svg ?? "";
    },
    /** where the Pause button stands on the page: the notice by the ⋯ button slides in from there */
    closeAt(): [number, number] | null { const r = lastClose; return r && r.width > 0 ? [r.left + r.width / 2, r.top + r.height / 2] : null; },
    /** words written across the middle of the view, then faded (null: taken away at once) */
    finale(text: string | null): void {
      finaleEl?.remove();
      finaleEl = null;
      if (text === null) return;
      const el = document.createElement("div");
      el.setAttribute("role", "status");
      el.style.cssText = `${FIXED};left:50%;top:45%;transform:translate(-50%,-50%);z-index:${LAYER.guideCard};pointer-events:none;white-space:nowrap;padding:${SPACE.wide} ${SPACE.section};border-radius:${RADIUS.window};background:${DARK};color:${TEXT};border:${EDGE};box-shadow:${SHADOWS.frame};font:${fontOf("body")};font-size:min(40px, 7vw);font-weight:${WEIGHT.heavy}`;
      const words = document.createElement("span");
      words.style.display = "inline-block";
      words.textContent = text; // i18n:ok the easing of the next line is CSS, not words (the check counts it here)
      el.appendChild(words);
      document.body.appendChild(el);
      (words as { animate?: HTMLElement["animate"] }).animate?.([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: FINALE_MS * 0.35, easing: `steps(${Math.max(1, text.length)}, end)`, fill: "backwards" });
      (el as { animate?: HTMLElement["animate"] }).animate?.([{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: FINALE_MS, fill: "forwards" });
      finaleEl = el;
    },
    /** the pulse over real parts: the shapes now, and how strong it is (0 to 1) */
    pulse(shapes: readonly Shape[], strength: number): void {
      if (!shapes.length && !lit) return;
      lit = shapes.length > 0;
      const fill = f1(strength * 0.5),
        edge = f1(Math.min(1, strength + 0.3));
      pulses.innerHTML = shapes
        .map((s) => {
          if (s.kind === "rect")
            return `<rect x="${f1(s.x - 4)}" y="${f1(s.y - 4)}" width="${f1(s.w + 8)}" height="${f1(s.h + 8)}" rx="${f1(Math.min((s.radius ?? 10) + 4, (s.h + 8) / 2))}" fill="${L.teal}" fill-opacity="${fill}" stroke="${L.teal}" stroke-opacity="${edge}" stroke-width="3"/>`;
          if (s.kind === "halo") return `<circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="${f1(s.r + 3)}" fill="${L.teal}" fill-opacity="${f1(strength * 0.25)}" stroke="${L.teal}" stroke-opacity="${edge}" stroke-width="3.5"/>`;
          if (s.kind === "dot") return `<circle cx="${f1(s.x)}" cy="${f1(s.y)}" r="${f1(s.r)}" fill="${L.teal}" fill-opacity="${fill}" stroke="${L.teal}" stroke-opacity="${edge}" stroke-width="3"/>`;
          const d = s.pts.map((l) => `M${l.map((p) => `${f1(p[0])} ${f1(p[1])}`).join("L")}${s.kind === "poly" ? "Z" : ""}`).join("");
          return s.kind === "poly"
            ? `<path d="${d}" fill="${L.teal}" fill-opacity="${f1(strength * 0.85)}" stroke="none"/>`
            : `<path d="${d}" fill="none" stroke="${L.teal}" stroke-opacity="${edge}" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/>`;
        })
        .join("");
    },
    /** the bar (null: learn mode is off, no bar) */
    bar(v: BarView | null): void {
      barView = v;
      bar.style.display = v?.shown ? "flex" : "none";
      toggle.style.display = v ? "flex" : "none";
      toggle.style.top = `${12 + (v?.shown ? barHeight() : 0)}px`;
      toggle.setAttribute("aria-pressed", String(!!v?.shown));
      const way = v?.shown ? "chevronUp" : "chevronDown";
      if (toggleArrow.dataset.k !== way) { toggleArrow.dataset.k = way; toggleArrow.innerHTML = iconSvg(way); }
      const two = phoneWide();
      bar.style.height = `${barHeight()}px`;
      bar.style.paddingTop = two ? `${TOP}px` : "";
      bar.style.flexWrap = two ? "wrap" : "nowrap";
      bar.style.alignContent = two ? "center" : "";
      bar.style.rowGap = two ? SPACE.close : "";
      track.style.order = two ? "1" : "";
      track.style.flexBasis = two ? "100%" : "";
      // the first row holds the cross, the list, pause and the way of working: the list takes what is left of it (its own 190 pushed the last button onto a third row, out of the bar)
      lessonBox.style.flex = two ? "1 1 0" : "0 1 210px";
      bar.style.columnGap = two ? SPACE.row : SPACE.loose;
      layout(!!v?.shown);
      if (!v) return;
      lastClose = (v.shown ? closeBtn : toggleX).getBoundingClientRect(); // (where the closing was pressed: the notice flies from there)
      const key = v.paused ? "play" : "pause";
      if (playBtn.dataset.k !== key) { // (one icon: pause while it plays, play while it is paused; the tags and the animations are hidden while it is)
        playBtn.dataset.k = key;
        playBtn.innerHTML = iconSvg(key);
        playBtn.setAttribute("aria-label", v.paused ? "Start lesson" : "Pause lesson");
        playBtn.title = v.paused ? "Show the tags and the animations for this stage" : "Hide the tags and the animations";
      }
      const listed = v.courses.map((c) => `${c.id}:${c.name}`).join("|");
      if (lessonSel.dataset.listed !== listed) { // (made again only when it changes: rewritten every picture, an open list shut)
        lessonSel.dataset.listed = listed;
        let group: HTMLOptGroupElement | null = null;
        lessonSel.replaceChildren();
        for (const c of v.courses) {
          const o = document.createElement("option");
          o.value = c.id;
          o.textContent = c.name;
          if (!c.group) { lessonSel.append(o); continue; }
          if (group?.dataset.name !== c.group) { group = document.createElement("optgroup"); group.dataset.name = c.group; group.label = c.group; lessonSel.append(group); }
          group.append(o);
        }
      }
      if (lessonSel.value !== v.course && document.activeElement !== lessonSel) lessonSel.value = v.course;
      if (!!v.nudge !== nudged) { nudged = !!v.nudge; if (nudged) (playBtn as { animate?: HTMLElement["animate"] }).animate?.([{ transform: "scale(1)", boxShadow: `0 0 0 0 ${C.greenGlow}` }, { transform: "scale(1.12)", boxShadow: `0 0 0 8px transparent` }, { transform: "scale(1)", boxShadow: `0 0 0 0 transparent` }], { duration: 800, iterations: 5 }); }
      const envHtml = `${ENV_ICON[v.env ?? "mouse"]}<span>${ENVS.find((e) => e.id === v.env)?.label ?? "Choose"}</span>`;
      if (envBtn.dataset.html !== envHtml) { envBtn.dataset.html = envHtml; envBtn.innerHTML = envHtml; } // (only when it changed: rewritten every picture, a press on it lost its target and the click never came)
      if (dragging === null) place(v.done);
    },
    /**
     * the question of how the person works (null: not asked now); `guess` is the one to lean on. `preset`: the first-setup question, which CAD program the person knows, has not been answered yet and
     * stands first on the same card, in the same look; its answer brings this question (`dec_first_setup_presets`, `in_2693`, `in_2694`)
     */
    ask(show: boolean, guess: Env, current: Env | null, preset = false): void {
      if (leaving) return; // (the answer is flying to the button: let it)
      card.style.display = show ? "flex" : "none";
      if (!show || (card.dataset.shown === "1" && card.childElementCount > 0)) return; // (a card with nothing in it is made again, not shown empty)
      card.dataset.shown = "1";
      const later = document.createElement("div");
      later.textContent = "Not now";
      later.dataset.guide = "later";
      later.style.cssText = `align-self:flex-end;opacity:.7;cursor:pointer;text-decoration:underline;font-size:${TEXT_SIZE.note}`;
      later.addEventListener("click", () => {
        card.dataset.shown = "";
        on.later();
      });
      const head = (text: string): HTMLElement => { const h = document.createElement("div"); h.style.cssText = `font-weight:${WEIGHT.heavy};font-size:${TEXT_SIZE.heading}`; h.textContent = text; return h; };
      /** the question's head with an arrow to the question before it */
      const headBack = (text: string, back: () => void): HTMLElement => {
        const row = document.createElement("div");
        row.style.cssText = `${ROW};gap:${SPACE.row}`;
        const arrow = document.createElement("div");
        arrow.dataset.guide = "back";
        arrow.setAttribute("role", "button");
        arrow.setAttribute("aria-label", "Back");
        arrow.title = "Back";
        arrow.style.cssText = pillShape({ circle: true, bare: true }, "cursor:pointer");
        arrow.innerHTML = iconSvg("back");
        arrow.addEventListener("click", back);
        row.append(arrow, head(text));
        return row;
      };
      const envs = (back?: () => void): void => {
        card.replaceChildren();
        const h = back ? headBack("How will you use the app?", back) : head("How will you use the app?");
        const grid = document.createElement("div");
        grid.style.cssText = `display:grid;grid-template-columns:1fr 1fr;gap:${SPACE.row}`;
        for (const e of ENVS) {
          const b = document.createElement("div");
          b.dataset.guideEnv = e.id;
          squareButton(b, { state: e.id === (current ?? guess) ? "lit" : "pale", size: "body" }, `height:auto;flex-direction:column;padding:${SPACE.loose} ${SPACE.loose} ${SPACE.row};white-space:normal;text-align:center`); // (squarer and borderless, as every choice of a dialog, `dec_control_styles`)
          b.innerHTML = `<span style="display:flex;height:40px;align-items:center;zoom:2">${ENV_ICON[e.id]}</span><span style="font-weight:${WEIGHT.heavy}">${e.label}</span>`;
          b.addEventListener("click", () => {
            card.dataset.shown = "";
            fly(card);
            on.chooseEnv(e.id);
          });
          grid.append(b);
        }
        card.append(h, grid);
        card.append(later);
      };
      if (!preset) { envs(); return; }
      // the first-setup question (`dec_first_setup_presets`): the answer sets ordinary settings close to that program, and the card goes on to how the person works
      const programs = (): void => {
      card.replaceChildren();
      const grid = document.createElement("div");
      grid.style.cssText = `display:grid;grid-template-columns:1fr 1fr;gap:${SPACE.row}`;
      for (const x of PRESETS) {
        const b = document.createElement("div");
        b.dataset.guidePreset = x.id;
        squareButton(b, { state: "pale", size: "body", strong: true }, `height:auto;padding:${SPACE.loose};white-space:normal;text-align:center`);
        b.textContent = x.label;
        b.addEventListener("click", () => {
          on.choosePreset(x.id);
          envs(programs);
        });
        grid.append(b);
      }
      const why = document.createElement("div");
      why.style.cssText = `font-size:${TEXT_SIZE.note};opacity:.8`;
      why.textContent = "This will set key bindings to what you are familiar with. You can always change them in settings";
      card.append(headBack("Which CAD program do you know?", languages), grid, why, later);
      };
      // the language first, so the questions after it are read in it
      const languages = (): void => {
      card.replaceChildren();
      const tongues = document.createElement("div");
      tongues.style.cssText = `display:grid;grid-template-columns:1fr 1fr;gap:${SPACE.row};max-height:45vh;overflow-y:auto`;
      tongues.dataset.guide = "tongues";
      for (const l of LANGUAGES) {
        const b = document.createElement("div");
        b.lang = l.code;
        b.setAttribute("translate", "no");
        squareButton(b, { state: "pale", size: "body", strong: true }, `height:auto;padding:${SPACE.row} ${SPACE.loose};white-space:normal;text-align:center`);
        b.textContent = l.name;
        b.addEventListener("click", () => {
          // a ring while the language is fetched, then the next question in it
          const ring = document.createElement("div");
          ring.style.cssText = `align-self:center;margin:${SPACE.section} 0;box-sizing:border-box;width:28px;height:28px;border-radius:${RADIUS.circle};border:${lineOf(C.line, "bold")};border-top-color:${C.teal};animation:cadSpin .8s linear infinite`;
          card.replaceChildren(ring);
          void on.chooseLanguage(l.code).finally(programs);
        });
        tongues.append(b);
      }
      card.append(head("Choose your language"), tongues, later);
      };
      if (on.languageAsked()) programs(); else languages();
    },
    /** the circle menu is open while the guide runs: its words (the card, or on a phone the bottom line) stand over the menu's blur */
    sharp(on: boolean): void {
      tag.style.zIndex = on ? LAYER.guideSharp : LAYER.guideTag;
      document.documentElement.toggleAttribute("data-guide-sharp", on && phoneWide() && lineNow !== null);
    },
    /** where the tag stands on the screen (the guide keeps its pulse off it) */
    tagRect: (): DOMRect => tag.getBoundingClientRect(),
  };
}
