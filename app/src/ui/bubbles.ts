// The constraint bubbles (`in_058`..`in_061`, `in_118`): a small bubble sits ON the part it belongs to (the line, the vertex, between two lines, at the angle), not next to the
// pointer. A dimension is just its number and a little lock; any other constraint is its icon. Click the number to type a new one, click the lock to lock or unlock it (the lock on the
// corner of an icon takes its constraint away, `in_3499`), click the bubble to open it and click again to close it. Several constraints at one spot are laid side by side. The words are in tooltips.
import { roundedText, angleShown, angleMark, angleBoxText, typedNumber, decimals } from "../shared/numbers.ts";
import { badge, bubbleCss, squareHover, COARSE, MENU, MENU_ROW } from "./look.ts";
import { typedLength, lengthText, lengthBoxText, areaText, unitAfter, units } from "../shared/units.ts";

/** A bubble's number as the person reads it in the number system in use (`in_661`) and at the places of the Decimals choice (`dec_feature_tolerances_decimals`): a length, an area and an angle follow them; a number with no unit does not. */
const shownNumber = (a: { value: number | null; unit: string | null }): string => (a.unit === "mm" ? lengthText(a.value ?? 0) : a.unit === "mm²" ? areaText(a.value ?? 0) : a.unit === "deg" ? angleShown(a.value ?? 0) : roundedText(a.value ?? 0));
/** The same number as the text its box opens with: it is read back on Enter, so it is never coarser than Standard (`boxText`). */
const boxNumber = (a: { value: number | null; unit: string | null }): string => (a.unit === "mm" ? lengthBoxText(a.value ?? 0) : a.unit === "deg" ? angleBoxText(a.value ?? 0) : shownNumber(a));
import type { Vec3 } from "../interaction/api.ts";
import type { Annotation } from "../interaction/annotations.ts";
import { iconKey, iconSvg } from "./icons.ts";
import { settings } from "../shared/settings.ts";
import { placeBubbles, stackOffset } from "../interaction/bubbleplace.ts";
import type { Memory } from "../interaction/bubbleplace.ts";
import { C, CONTROL, alpha, mix, LAYER, SPACE, TEXT_SIZE, WEIGHT, fontOf, SPACE_PX } from "../shared/style.ts";
import { plainField } from "./plainfield.ts";
import { paintLock, lockTitle } from "./lockmark.ts";

const ink = settings.theme.sketch;

/** What is on offer, and a mate that is not opened, is 26 high under a finger too: the placing takes a bubble to be 26 high (`interaction/bubbleplace.ts`). */
const LOW = `height:${CONTROL.small}px`;
/** The room at each side of a constraint's icon under a finger. Not a step of room: it is what gives the bubble its finger's width (the 15 px icon, this twice, two 1 px edges). */
const FINGER_SIDE = 10;
/** A bubble that is only an icon: the small round pill, 26 wide, so a circle with a mouse (a finger: 26 by 40, so the icons of what is selected, 30 px apart, do not overlap). It widens for what it grows: its x. `pad`: the room at each side once it is wider. */
const iconPill = (edge: string, extra: string, pad: number = SPACE_PX.tight): string => bubbleCss(edge, `position:absolute;left:0;top:0;justify-content:center;min-width:${CONTROL.small}px;padding:0 ${pad}px;${extra}`);

export interface BubbleHandlers {
  focus(id: string): void;
  /** a constraint on offer was clicked: make it (the action's id) */
  offer(id: string): void;
  /** the pointer is over this constraint's bubble (null: over none) */
  hover(id: string | null): void;
  remove(id: string): void;
  lock(id: string): void;
  /** the way a distance between two points is taken (straight, across, up) goes on to the next (`in_2116`) */
  axis(id: string): void;
  /** a new number for a constraint */
  set(id: string, value: number): void;
  /** the value of a name or a formula of the model's parameters (millimetres, degrees), or why it has none (`dec_named_parameters`, `in_2691` question 12 a) */
  formula?(text: string, angle?: boolean): number | string;
  /** a dimension's number is tied to the name or formula typed into its box; with no id, the measure of the selection is locked at it and tied */
  link?(id: string | null, text: string): void;
  /** lock the measure of the selection at a number */
  measure(value: number, id?: string): void;
  /** a bubble was moved by hand: draw again */
  moved(): void;
  /** the bubble of a length was dragged this much further, in pixels: its arrow goes with it (`in_1910`) */
  shift(id: string, dx: number, dy: number): void;
  /** a button of what is selected was clicked (`in_1952`): run its action, on `part` for a row of the gear's list */
  act(id: string, part?: string): void;
  /** a finger held on a bubble for the long press time without moving: the ring menu opens there, as on the picture (`in_2661`) */
  longPress?(x: number, y: number): void;
}

interface Entry { el: HTMLElement; sig: string; editing: boolean; a: Annotation; tinted: boolean; /** where it is from the spot it belongs to, on its way to where it should stand */ off?: [number, number]; /** where the person dragged it to, from its spot (`in_1900`): it stays there, following the view, until the bubble goes away */ held?: [number, number] }
/** which measure a typed or locked number is of: a measure with a name of its own (an arc's angle, beside its radius) says it, or the number went to the radius */
const measureOf = (a: { id: string; measureId?: string }): string | undefined => a.measureId ?? (a.id.startsWith("measure:") ? a.id : undefined);

/** A refused change while it flashes: how far through it is, what it would have broken (red, fading) and what tried it (it shakes). */
export interface Flash { t: number; victims: readonly string[]; culprits: readonly string[]; /** constraints that already held when asked for again: mild green, fading (`in_1103`) */ green?: readonly string[]; /** constraints that went with a deleted part: red, they swell and fade (`in_1168`) */ popped?: readonly string[] }

export function createBubbles(host: HTMLElement, h: BubbleHandlers) {
  const root = document.createElement("div");
  root.style.cssText = `position:fixed;left:0;top:0;width:0;height:0;z-index:${LAYER.bubble};font:${fontOf("body")};color:${ink.bubbleInk};user-select:none;-webkit-user-select:none;touch-action:none`;
  host.appendChild(root);
  let over: Entry | null = null; // the bubble the pointer is over (a mouse only: a finger opens it with a tap)
  const entries = new Map<string, Entry>();
  const memory: Memory = new Map(); // where each bubble stood last time
  // the arrow from the bubble that is pointed at to the exact spot it is about (`in_1650`, `in_1915`; the rebuild's `dec_mark_placement`): thin, dashed, grey, amber for a constraint on offer; not drawn when the bubble stands on its spot
  const NS = "http://www.w3.org/2000/svg";
  const pointer = document.createElementNS(NS, "svg");
  pointer.setAttribute("style", "position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;overflow:visible;display:none");
  // one dashed arrow for every bubble that stands off its spot, not only the one pointed at (`in_2664`): the bubbles stand further out and each points in to its spot; the pointed one is drawn fully, the others lighter
  const arrows: { shaft: SVGLineElement; tip: SVGPolylineElement }[] = [];
  const arrowOf = (k: number) => {
    let a = arrows[k];
    if (!a) {
      const shaft = document.createElementNS(NS, "line"), tip = document.createElementNS(NS, "polyline");
      for (const el of [shaft, tip]) { el.setAttribute("fill", "none"); el.setAttribute("stroke-width", "1.2"); el.setAttribute("stroke-linecap", "round"); pointer.appendChild(el); }
      shaft.setAttribute("stroke-dasharray", "4 3");
      a = { shaft, tip }; arrows[k] = a;
    }
    return a;
  };
  root.appendChild(pointer);
  /** `box`: the bubble (left, top, right, bottom); `spot`: where the thing it is about is. Draws arrow number `k`; false (and the arrow hidden) when the bubble stands on its spot. */
  const pointTo = (k: number, box: [number, number, number, number], spot: [number, number], offer: boolean, strong: boolean): boolean => {
    const { shaft, tip } = arrowOf(k);
    const c: [number, number] = [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2];
    const inside = spot[0] > box[0] - settings.sketch.spotArrowMinPx && spot[0] < box[2] + settings.sketch.spotArrowMinPx && spot[1] > box[1] - settings.sketch.spotArrowMinPx && spot[1] < box[3] + settings.sketch.spotArrowMinPx;
    if (inside) { shaft.style.display = tip.style.display = "none"; return false; }
    // from the edge of the bubble (where the line from its middle to the spot leaves it) to the spot
    const [dx, dy] = [spot[0] - c[0], spot[1] - c[1]];
    const kk = Math.min(Math.abs(dx) > 1e-6 ? (box[2] - box[0]) / 2 / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-6 ? (box[3] - box[1]) / 2 / Math.abs(dy) : Infinity);
    const from: [number, number] = [c[0] + dx * kk, c[1] + dy * kk];
    const len = Math.hypot(spot[0] - from[0], spot[1] - from[1]) || 1;
    const [ux, uy] = [(spot[0] - from[0]) / len, (spot[1] - from[1]) / len];
    const h = settings.sketch.arrowHeadPx * 0.75;
    const wing = (sg: number) => `${(spot[0] - ux * h + sg * -uy * h * 0.5).toFixed(1)},${(spot[1] - uy * h + sg * ux * h * 0.5).toFixed(1)}`;
    const colour = offer ? ink.bubbleOffer : ink.bubbleArrow;
    shaft.setAttribute("x1", from[0].toFixed(1)); shaft.setAttribute("y1", from[1].toFixed(1)); shaft.setAttribute("x2", spot[0].toFixed(1)); shaft.setAttribute("y2", spot[1].toFixed(1));
    tip.setAttribute("points", `${wing(1)} ${spot[0].toFixed(1)},${spot[1].toFixed(1)} ${wing(-1)}`);
    shaft.setAttribute("stroke", colour); tip.setAttribute("stroke", colour);
    shaft.setAttribute("opacity", strong ? "1" : "0.55"); tip.setAttribute("opacity", strong ? "1" : "0.55");
    shaft.style.display = tip.style.display = "";
    return true;
  };
  const hideArrowsFrom = (k: number) => { for (let i = k; i < arrows.length; i++) arrows[i]!.shaft.style.display = arrows[i]!.tip.style.display = "none"; pointer.style.display = k === 0 && !arrows.some((q) => q.shaft.style.display !== "none") ? "none" : "block"; };

  /** A bubble can be dragged off to where it reads better (`in_1900`): a press that moves further than a click does carries the bubble, and the click that would follow does nothing. */
  let pull: { e: Entry; x: number; y: number; from: [number, number]; id: number; going: boolean; last: [number, number] } | null = null;
  let swallow = false; // the click that ends a drag is not a click on the bubble
  const press = (e: Entry, ev: PointerEvent) => {
    if (ev.button !== 0 || e.editing || pull) return;
    swallow = false;
    pull = { e, x: ev.clientX, y: ev.clientY, from: e.held ?? e.off ?? [0, 0], id: ev.pointerId, going: false, last: [ev.clientX, ev.clientY] };
    const move = (m: PointerEvent) => {
      if (!pull || m.pointerId !== pull.id) return;
      const d: [number, number] = [m.clientX - pull.x, m.clientY - pull.y];
      if (!pull.going && Math.hypot(d[0], d[1]) <= settings.sketch.bubbleDragPx) return;
      const slides = !!pull.e.a.span?.off; // (a length: the bubble stands on its dashed arrow, so the arrow is what is moved, and the bubble with it)
      if (slides) { const from = pull.going ? pull.last : [pull.x, pull.y]; h.shift(pull.e.a.id, m.clientX - from[0]!, m.clientY - from[1]!); pull.last = [m.clientX, m.clientY]; }
      else pull.e.held = [pull.from[0] + d[0], pull.from[1] + d[1]];
      if (!pull.going && menuOf === pull.e) closeMenu();
      pull.going = true;
      pull.e.el.style.cursor = "grabbing";
      h.moved();
    };
    const held = ev.pointerType !== "mouse" && h.longPress ? setTimeout(() => { if (pull && !pull.going) { const p = pull; pull = null; swallow = true; setTimeout(() => { swallow = false; }, 400); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", end); window.removeEventListener("pointercancel", end); h.longPress!(p.x, p.y); } }, settings.input.longPressMs) : 0;
    const end = (m: PointerEvent) => {
      if (!pull || m.pointerId !== pull.id) return;
      clearTimeout(held);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
      if (pull.going) { swallow = true; pull.e.el.style.cursor = pull.e.a.relationId || pull.e.a.offer || pull.e.a.act ? "pointer" : "default"; setTimeout(() => { swallow = false; }, 0); }
      pull = null;
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  };

  /** One lock, three states (`in_1916`, the rebuild's marks): made and holding is green with a closed lock; on offer is amber with an open lock; one that held a change back flashes red. A number that is only measured is neither: grey, its lock open. */
  const applied = (a: Annotation): boolean => !!a.relationId && (a.value === null || a.locked);
  const borderOf = (a: Annotation): string => (a.clash ? C.red : a.broken ? ink.bubbleBroken : a.offer ? ink.bubbleOffer : applied(a) ? ink.bubbleHeld : ink.bubbleBorder);
  /** The little lock on the corner of a bubble that is only an icon: the one badge, filled, closed on green when the constraint holds, open on amber when it is on offer. */
  const cornerLock = (closed: boolean): HTMLElement => badge(closed ? "green" : "amber", { icon: closed ? "lock" : "unlock", css: "position:absolute;right:-6px;top:-6px" });
  // the short list of a button that has one (the gear's): under its bubble, closed by a click anywhere else, by a row of it, or when the bubble is dragged or drawn again
  let menuOf: Entry | null = null;
  const closeMenu = () => { if (menuOf) { menuOf.el.querySelector("[data-menu]")?.remove(); menuOf = null; } };
  document.addEventListener("pointerdown", (ev) => { if (menuOf && !menuOf.el.contains(ev.target as Node)) closeMenu(); });
  const openMenu = (e: Entry) => {
    const menu = e.a.act?.menu;
    if (!menu) return;
    const list = document.createElement("div");
    list.dataset.menu = "1";
    list.style.cssText = `position:absolute;left:0;top:100%;margin-top:${SPACE.tight};display:flex;flex-direction:column;${MENU};min-width:150px;z-index:${LAYER.window};cursor:default`;
    for (const ev of ["pointerdown", "click"]) list.addEventListener(ev, (x) => x.stopPropagation()); // (a press in the list neither drags the bubble nor presses it)
    for (const it of menu.items) {
      const item = document.createElement("div");
      item.style.cssText = `${MENU_ROW};${it.enabled ? "cursor:pointer" : `color:${C.faded};cursor:default`}`;
      item.innerHTML = `${iconSvg(it.icon)}<span>${it.label}</span>`;
      item.title = it.enabled ? "" : it.why ?? "";
      item.dataset.guideItem = it.id; // (the guide points at it, `dec_mini_lessons`)
      if (it.enabled) {
        squareHover(item);
        item.addEventListener("click", () => { closeMenu(); h.act(it.id, menu.part); });
      }
      list.appendChild(item);
    }
    e.el.appendChild(list);
    if (list.getBoundingClientRect().bottom > window.innerHeight) { list.style.top = "auto"; list.style.bottom = "100%"; list.style.marginTop = "0"; list.style.marginBottom = SPACE.tight; } // (no room under the icon: the list opens over it, or its last rows are off the screen)
    e.el.style.zIndex = LAYER.bubbleOpen;
    menuOf = e;
  };
  /** A button of what is selected was clicked: its list opens or closes, or its action is run (the icon pops, `in_1177`). */
  const pressAct = (e: Entry) => {
    const act = e.a.act!;
    if (act.menu) { if (menuOf === e) closeMenu(); else { closeMenu(); openMenu(e); } return; }
    (e.el.firstElementChild as HTMLElement | null)?.animate?.([{ transform: "scale(1)" }, { transform: "scale(1.4)" }, { transform: "scale(1)" }], { duration: 260, easing: "ease-out" });
    h.act(act.id);
  };
  /** A click on this lock takes the constraint away (`in_3499`). */
  const undoes = (lock: HTMLElement, relation: string): HTMLElement => {
    lock.title = "Delete this constraint";
    lock.dataset.guidePart = "relLock"; // (the guide points at it)
    lock.style.cursor = "pointer";
    lock.style.pointerEvents = "auto"; // (a badge takes no click by itself)
    lock.addEventListener("click", (ev) => { ev.stopPropagation(); h.remove(relation); });
    return lock;
  };
  const make = (a: Annotation, e: Entry) => {
    const el = e.el;
    e.a = a;
    el.replaceChildren();
    el.title = `${a.label}${a.value !== null ? ` ${shownNumber(a)}${a.unit === "deg" ? angleMark() : ` ${unitAfter(a.unit ?? "")}`}${a.locked ? (a.kind.startsWith("mate:") && a.broken ? "" : " (locked)") : a.driven ? " (read-only: follows the drawing)" : a.readOnly ? " (measured: it belongs to the body)" : " (measured: click the number to type one and lock it)"}${a.formula !== undefined ? `, follows ${a.formula}` : ""}` : ""}${a.broken && !a.kind.startsWith("mate:") ? ": a part it used is gone" : ""}`; // (a mate says why in its label)
    const relation = a.relationId;
    const isMate = a.kind.startsWith("mate:");
    const cursor = `cursor:${relation ? "pointer" : "default"}`;
    // a mate is only its icon until it is clicked; then it has its number (with the word for it, to type over) and the cross (`in_345`)
    const iconOnly = a.value === null || (isMate && !a.open);
    // (a constraint's icon keeps its finger's width, 37; a mouse: a circle)
    el.style.cssText = iconOnly ? iconPill(borderOf(a), isMate ? `${cursor};${LOW}` : cursor, COARSE && !isMate ? FINGER_SIDE : SPACE_PX.tight) : bubbleCss(borderOf(a), `position:absolute;left:0;top:0;${cursor}`);
    if (a.toggle) { // the green "⋯" that puts the applied constraints away and brings them back (`in_3499`)
      el.title = a.label;
      el.style.cssText = iconPill(ink.bubbleHeld, `cursor:pointer;color:${ink.bubbleHeld}`);
      const ic = document.createElement("span");
      ic.innerHTML = iconSvg(iconKey(a.kind));
      ic.style.cssText = "display:inline-flex";
      el.appendChild(ic);
      return;
    }
    if (a.act) { // a button of what is selected (`in_1952`): only its icon; teal while what it switches is on, amber for a constraint on offer; a click runs it, or opens its short list
      const act = a.act;
      el.dataset.guideAct = act.id; // (the guide points at it, `dec_mini_lessons`)
      if (menuOf === e) menuOf = null; // (it is drawn again: its list is gone with what was in it)
      el.title = a.label;
      el.style.cssText = iconPill(act.on ? C.teal : act.amber ? ink.bubbleOffer : ink.bubbleBorder, `cursor:pointer${act.on ? `;background:${C.tealSelected}` : ""}`);
      const ic = document.createElement("span");
      ic.innerHTML = iconSvg(act.icon);
      ic.style.cssText = "display:inline-flex";
      el.appendChild(ic);
      if (act.amber && act.id.startsWith("mate:")) el.appendChild(cornerLock(false)); // (a mate on offer for the face that is selected carries the open lock of an offer, `in_1916`: bare, it read as a stray mark of a hidden sketch, and a finger has no title to read, `in_2689`, `f360-stray-constraint-badge`)
      return;
    }
    if (a.offer) { // on offer, not made: only its icon, edged amber; a click makes it (`in_1899`)
      el.title = `${a.label}: click to apply`;
      el.dataset.guidePart = "offer"; // (the guide points at an offered constraint, `dec_learn_guide`)
      el.dataset.guideOffer = a.offer; // (which one: `recent:snap|concentric|…`, `concentric`, `offers:all` for the "more that fit" chip)
      el.style.cssText = a.stage ? bubbleCss(ink.bubbleOffer, `position:absolute;left:0;top:0;cursor:pointer;gap:${SPACE.tight};${LOW}`) : iconPill(ink.bubbleOffer, `cursor:pointer;${LOW}`); // (one with its name beside the icon is as wide as that)
      const ic = document.createElement("span");
      ic.innerHTML = iconSvg(a.offer === "fixed" ? "unlock" : iconKey(a.kind)); // (Fix in place offered: an open padlock to close, `in_292`)
      ic.style.cssText = "display:inline-flex";
      el.appendChild(ic);
      if (a.stage) { // an alignment of two bodies (`dec_body_alignment` section 4, `in_2662`): its name beside its icon; the padlock only at the second stage, where a click keeps what was applied (at the first a click only moves the body)
        el.title = a.stage === "move" ? `${a.label}: click to move the body so (nothing is locked)` : a.offer === "align:lockAll" ? "Lock all: click to keep every one of these so" : `${a.label}: click to keep it so (lock)`;
        const name = document.createElement("span");
        name.textContent = a.label;
        name.style.cssText = `font-size:${TEXT_SIZE.note}`;
        el.appendChild(name);
        if (a.stage === "lock") el.appendChild(cornerLock(false));
        return;
      }
      el.appendChild(cornerLock(false));
      return;
    }
    el.dataset.guideRel = a.kind; // (the guide points at a bubble by what it is, `dec_mini_lessons`)
    if (!iconOnly) {
      if (a.symbol) { const sym = document.createElement("span"); sym.textContent = a.symbol; sym.style.cssText = `font-weight:${WEIGHT.strong};opacity:.6`; el.appendChild(sym); } // Ø or R: what the number is the size of
      if (a.tag) { const tag = document.createElement("span"); tag.textContent = a.tag; tag.style.cssText = `font-size:${TEXT_SIZE.small};opacity:.65;margin-right:${SPACE.hair}`; el.appendChild(tag); } // (gap, distance, offset, angle: which number of a mate this is, `in_320`)
      const num = document.createElement("span");
      if (a.kind === "diameter" && a.value !== null) num.dataset.guidePart = "dimNumber"; // (the guide points at the box of a diameter)
      num.textContent = a.driven ? `(${shownNumber(a)})` : shownNumber(a);
      num.dataset.guideNumber = a.label; // (the guide finds a number by its English name: titles are translated)
      num.style.cssText = `font-weight:${WEIGHT.strong};${a.editable ? "cursor:text;" : ""}`;
      if (a.editable) {
        num.dataset.guideEditable = "1"; // (a number that can be typed over, pointed at by the guide in any language)
        num.addEventListener("click", (ev) => { ev.stopPropagation(); edit(a, e, num); });
        num.title = a.formula !== undefined ? `Follows ${a.formula}: type another formula, or a number to let it go` : "Type a new number";
      }
      if (a.axis && relation) { // (straight, across or up: one button for the three, `in_2116`)
        const way = document.createElement("span");
        way.innerHTML = iconSvg(a.axis === "distance" ? "dimension" : a.axis);
        way.style.cssText = `display:inline-flex;padding:${SPACE.hair};cursor:pointer;opacity:.8`;
        way.dataset.guidePart = "dimAxis"; // (the guide points at it)
        way.title = a.axis === "distance" ? "Straight between the two points: click for across" : a.axis === "hdistance" ? "Across: click for up" : "Up: click for straight";
        way.addEventListener("click", (ev) => { ev.stopPropagation(); h.axis(relation); });
        el.appendChild(way);
      }
      el.appendChild(num);
      if ((a.tag && !isMate) || a.unit === "deg") { const unit = document.createElement("span"); unit.textContent = a.unit === "deg" ? angleMark() : unitAfter(a.unit ?? ""); /* (every degree value has its mark, the angle of a constraint too, `in_434`) */ unit.style.cssText = `font-size:${TEXT_SIZE.small};opacity:.65`; el.appendChild(unit); }
      const lock = document.createElement("span");
      if (a.kind === "tape" || a.kind.startsWith("mate:")) { lock.innerHTML = iconSvg(a.kind === "tape" ? "tape" : iconKey(a.kind)); lock.style.cssText = `display:inline-flex;padding:${SPACE.hair};cursor:${a.editable ? "pointer" : "default"};opacity:${a.locked ? 1 : 0.8};color:${a.locked ? ink.bubbleHeld : "inherit"}`; } // (the tape measure shows the measuring stick: it is the one place it belongs, `in_338`; a mate shows what it is, not a padlock, `in_338`)
      else paintLock(lock, !!a.locked, !!a.editable || !!a.driven); // (a read-only one's padlock locks it, so it drives)
      // (a closed padlock when locked, an open one when it is only a measurement, `in_290`; drawn by the one piece of code the value bubble of an operation uses too, `in_2913`)
      if (a.value !== null) lock.dataset.guidePart = "dimLock";
      lock.title = a.measureId ? "Make the mate at this number (type another to change it)" : a.readOnly ? (a.locked ? lockTitle(true) : "A measurement of the body: it cannot be locked") : lockTitle(!!a.locked);
      if (relation && !a.editable && !a.driven && !isMate) undoes(lock, relation); // (nothing to unlock: the lock takes the constraint away, `in_3499`)
      else if ((a.editable || a.driven) && !a.kind.startsWith("mate:")) lock.addEventListener("click", (ev) => { ev.stopPropagation(); relation ? h.lock(relation) : h.measure(a.value!, measureOf(a)); });
      el.appendChild(lock);
      if (isMate && relation) el.appendChild(undoes(cornerLock(true), relation)); // (a mate's number shows what it is, not a padlock: its lock is on the corner, `in_3499`)
    } else {
      const ic = document.createElement("span");
      ic.innerHTML = iconSvg(iconKey(a.kind));
      ic.style.cssText = "display:inline-flex";
      el.appendChild(ic);
      if (relation && (applied(a) || a.broken || isMate)) el.appendChild(undoes(cornerLock(true), relation)); // (a click on the lock undoes it, `in_3499`)
    }
    if (a.unsure) el.appendChild(badge("amber", { text: "?", css: "position:absolute;left:-6px;top:-6px" }));
  };

  /** The number becomes a box you type in; Enter or clicking away keeps it (when it is a good number), Escape puts it back. */
  /** What was typed in a dimension's box as a size in the model's units, or null: a number, a sum, a decimal comma, and for a length a unit after it (`2in`, `20 mm`). */
  const typedSize = (text: string, length: boolean): number | null => {
    return length ? typedLength(text.trim()) : typedNumber(text.trim()); // (the units are read in one place, `shared/units.ts`)
  };
  const edit = (a: Annotation, e: Entry, num: HTMLElement) => {
    e.editing = true;
    const input = document.createElement("input");
    input.type = "text"; // (a sum, a decimal comma and a unit are read: 40,5 and 20*2 and 2in; anything else is refused in view, `in_2578`)
    plainField(input, "text"); // (a name, a unit or a sum can be typed here, so the letter keyboard, plain: the number pad has no letters, `in_2811`)
    input.value = a.formula ?? boxNumber(a); // (a dimension that follows a formula opens with the formula, `dec_named_parameters`)
    input.style.cssText = `field-sizing:content;width:${Math.max(input.value.length, 2) + 1}ch;min-width:2ch;padding:0;margin:0;font:${fontOf("body", "strong")};border:none;outline:none;background:transparent;text-align:left` + (COARSE ? ";height:100%;min-height:36px" : "");
    num.replaceWith(input);
    input.focus();
    input.select();
    let done = false;
    // A parameter's name or a formula of names in place of the number (`dec_named_parameters`, `in_2691` question 12 a): the dimension is tied to it and follows when the parameter changes. For a dimension of a sketch
    // and for the measure that would become one; not a mate's number nor the tape's. Its value (millimetres or degrees, as the parameters are), why it has none, or null when the box holds no name.
    const ties = !!h.formula && !!h.link && (a.relationId ? !a.kind.startsWith("mate:") : a.id === "measure" && !a.measureId);
    const named = (text: string): number | string | null => (ties && typedSize(text, a.unit === "mm") === null && /[A-Za-z_]|^\s*=/.test(text) ? h.formula!(text, a.unit === "deg") : null);
    const finish = (keep: boolean) => {
      if (done) return;
      done = true;
      e.editing = false;
      const f = keep ? named(input.value) : null;
      if (typeof f === "string") { done = false; e.editing = true; input.style.color = C.red; input.title = `${f} (a number, with mm cm m in after a length, or the name of a parameter or a formula of names)`; return; } // (a name nobody gave, a mistake in the formula: said where it is typed, and the box stays open)
      const v = typeof f === "number" ? f : typedSize(input.value, a.unit === "mm"); // (a plain number is in the number system in use; the model keeps millimetres)
      if (keep && v === null) { done = false; e.editing = true; input.style.color = C.red; input.title = "not a number: use digits, a point or comma, + - * / and brackets, and mm cm m in"; return; } // (refused where it is typed: the box stays open, `in_2578`)
      const bad = keep && v !== null ? (a.unit === "deg" ? (v <= 0 || v >= 360 ? "an angle is above 0 and below 360 degrees" : null) : v < 0 || (v === 0 && !a.kind.startsWith("mate:")) ? "a size is above 0 (a number below 1 starts with 0, as 0.5)" : a.unit === "mm" && v > 0 && v < 0.01 ? "that is under 0.01 mm: a size that small cannot be told from none" : a.unit === "mm" && v > 1e6 ? "that is over a kilometre: type a size the model can show" : null) : null;
      if (bad) { done = false; e.editing = true; input.style.color = C.red; input.title = bad; input.value = input.value; return; } // (said where it is typed, and the box stays open: it was ignored without a word, `constraints-05`, `-07`, `-10`, `in_2590`)
      if (keep && typeof f === "number" && v !== null && v > 0) h.link!(a.relationId, input.value);
      else if (keep && v !== null && (v > 0 || (a.kind.startsWith("mate:") && v >= 0))) (a.relationId ? h.set(a.relationId, v) : h.measure(v, measureOf(a)));
      make(a, e); // back to showing the number (a refused change leaves the old one; an accepted one is redrawn with the new)
    };
    input.addEventListener("keydown", (ev) => { ev.stopPropagation(); if (ev.key === "Enter") finish(true); else if (ev.key === "Escape") finish(false); });
    const first = input.value; // (what the box held when it was opened)
    input.addEventListener("blur", () => { const f = named(input.value); const v = typeof f === "number" ? f : typedSize(input.value, a.unit === "mm"); finish(input.value !== first && v !== null && (v > 0 || (a.kind.startsWith("mate:") && v >= 0)) && !(a.unit === "deg" && v >= 360) && !(a.unit === "mm" && v > 1e6)); }); // (clicking away keeps a number that was typed over and is good, and puts back one that is not or was not changed: a click into the box alone locks nothing, `in_2681`; Enter always applies, and so does the lock)
    input.addEventListener("click", (ev) => ev.stopPropagation());
  };

  return {
    /** The circle menu is open (`in_2129`): the bubbles behind it fade, so they do not clutter it, and the pointer passes through them. */
    fade(on: boolean): void { root.style.transition = "opacity .15s"; root.style.opacity = on ? "0.22" : "1"; root.style.pointerEvents = on ? "none" : ""; },
    /** The boxes of the bubbles that are shown and take clicks (what the suggestion row gives way to, `in_264`). */
    /** The box of one constraint's bubble, if it is shown. */
    rectOf(id: string): DOMRect | null { const e = entries.get(id); return e ? e.el.getBoundingClientRect() : null; },
    rects(): DOMRect[] { return [...entries.values()].filter((e) => e.el.style.pointerEvents !== "none").map((e) => e.el.getBoundingClientRect()); },
    /** The box of every bubble that is drawn, those the pointer passes through too (what a sketch's name keeps off). */
    shownRects(): DOMRect[] { return [...entries.values()].map((e) => e.el.getBoundingClientRect()); },
    /** `project`: a point of the scene to a point on the page, in pixels. Called every frame the view changes. */
    /** Returns whether a bubble is still sliding to its place (the page should draw another frame). `before`: boxes of what comes before the bubbles, in page pixels. */
    update(list: Annotation[], project: (p: Vec3, a?: Annotation) => [number, number], flash: Flash | null = null, avoid: { segs: [Vec3, Vec3][]; pts: Vec3[] } = { segs: [], pts: [] }, before: [number, number, number, number][] = []): boolean {
      const seen = new Set<string>();
      const placed: { a: Annotation; e: Entry; x: number; y: number }[] = [];
      for (const a of list) {
        seen.add(a.id);
        let e = entries.get(a.id);
        const sig = JSON.stringify([units.system, decimals.places, a.kind, a.value, a.unit, a.locked, a.driven, a.clash, a.editable, a.readOnly, a.broken, a.unsure, a.open, a.symbol, a.tag, a.toggle, a.offer, a.act, a.axis, a.stage, a.stage ? a.label : null, a.formula]);
        if (!e) {
          const entry: Entry = { el: document.createElement("div"), sig: "", editing: false, a, tinted: false };
          // listeners on the bubble itself are added once (the contents are rebuilt when it changes, the bubble is not), and read the current annotation
          entry.el.addEventListener("click", () => { if (entry.a.relationId) h.focus(entry.a.relationId); else if (entry.a.offer) h.offer(entry.a.offer); else if (entry.a.act) pressAct(entry); else if (entry.a.toggle) h.act("view:applied"); }); // click the bubble: open it; click again: close it
          entry.el.addEventListener("pointerenter", (ev) => { if (ev.pointerType === "mouse") { over = entry; h.hover(entry.a.id); } entry.el.style.zIndex = LAYER.bubbleHover; }); // (raised, so its corner lock is not covered by a neighbouring bubble)
          entry.el.addEventListener("pointerleave", () => { if (over === entry) { over = null; h.hover(null); } entry.el.style.zIndex = ""; });
          entry.el.addEventListener("pointerdown", (ev) => press(entry, ev));
          entry.el.addEventListener("click", (ev) => { if (swallow) { swallow = false; ev.stopPropagation(); ev.preventDefault(); } }, true); // (before the number, the lock and the cross hear it)
          // (a measurement that has just been locked is a constraint's bubble now, with another name: it stays where the measurement was put by hand, `in_3471`)
          const was = a.relationId ? entries.get("measure") : undefined;
          if (was?.held && was.a.kind === a.kind && !list.some((q) => q.id === "measure")) entry.held = was.held;
          root.appendChild(entry.el);
          entries.set(a.id, entry);
          e = entry;
        }
        const fresh = e.sig === "";
        if (e.sig !== sig && !e.editing) { e.sig = sig; make(a, e); }
        if (fresh && a.offer) e.el.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: settings.sketch.offerFadeMs, easing: "ease-out" }); // (an offer comes in softly: it was not there a moment ago, `in_1908`)
        const [x, y] = project(a.at, a); // (a button of what is selected is put by the page, in its row beside the part: `a` says which)
        placed.push({ a, e, x, y });
      }
      for (const [id, e] of entries) if (!seen.has(id) && !e.editing) { if (over === e) { over = null; h.hover(null); } if (menuOf === e) menuOf = null; e.el.remove(); entries.delete(id); }
      // where each stands (`bubbleplace.ts`: clear of lines, corners and what comes first; keeps its place while that is clear), and the way there is eased, so a bubble that has to give way slides
      // (a bubble put somewhere by hand stays there and comes first: the others are placed clear of it, as they are of the ring, `in_1912`)
      const byHand = placed.filter((p) => p.e.held).map((p): [number, number, number, number] => { const [l, t] = [p.x + p.e.held![0], p.y + p.e.held![1]]; return [l, t, l + (p.e.el.offsetWidth || 40), t + (p.e.el.offsetHeight || 26)]; });
      const put = placeBubbles(
        placed.filter((p) => !p.e.held).map((p) => {
          // (a column of numbers of one mate: each a step lower than the one before, so they are not laid side by side in a row, `in_320`; or a step higher each, when the column would run off the bottom, `in_327`)
          const column = p.a.stack === undefined ? [] : placed.filter((q) => q.a.stack !== undefined && q.x === p.x && Math.abs(q.y - p.y) < 1e-6);
          return { id: p.a.id, x: p.x, y: p.y + (p.a.stack === undefined ? 0 : stackOffset(p.y, p.a.stack, Math.max(column.length, p.a.stack + 1), window.innerHeight)), w: p.e.el.offsetWidth || 40, ...(p.a.span || p.a.act ? { onSpot: true } : {}) };
        }),
        { lines: avoid.segs.map(([p, q]) => [project(p), project(q)] as [[number, number], [number, number]]), dots: avoid.pts.map((p) => project(p)), rects: [...before, ...byHand] },
        memory,
      );
      let moving = [...memory.values()].some((m) => m[2] > 0); // (one waiting to go back to its own place needs the frames that count the wait)
      let nArrows = 0;
      placed.forEach((q) => {
        const to = put.find((u) => u.id === q.a.id);
        const e = q.e;
        const target: [number, number] = e.held ?? (to ? [to.left - q.x, to.top - q.y] : [0, 0]); // (moved by hand: there, not where the placing would put it)
        const now = e.held ?? e.off ?? target;
        const next: [number, number] = Math.hypot(target[0] - now[0], target[1] - now[1]) < 0.6 ? target : [now[0] + (target[0] - now[0]) * 0.4, now[1] + (target[1] - now[1]) * 0.4];
        if (next !== target) moving = true;
        e.off = next;
        // a refused change: what it would have broken goes mild red and fades back; what tried it shakes for a moment
        let dx = 0;
        if (flash && flash.victims.includes(q.a.id)) { const k = 1 - flash.t; e.el.style.background = mix("paper", "redRing", k); e.el.style.borderColor = alpha("red", k); e.tinted = true; }
        else if (flash?.popped?.includes(q.a.id)) { const k = 1 - flash.t; e.el.style.background = mix("paper", "redRing", k); e.el.style.borderColor = alpha("red", k); e.tinted = true; }
        else if (flash?.green?.includes(q.a.id)) { const k = 1 - flash.t; e.el.style.background = mix("paper", "greenRing", k); e.el.style.borderColor = alpha("green", k); e.tinted = true; }
        else if (q.a.clash) { e.el.style.background = mix("paper", "redRing", 1); e.el.style.borderColor = alpha("red", 1); e.tinted = true; }
        else if (e.tinted) { e.el.style.background = C.paper; e.el.style.borderColor = borderOf(q.a); e.tinted = false; }
        if (flash && flash.culprits.includes(q.a.id)) { const phase = (flash.t * settings.flash.ms) / settings.flash.shakeMs; if (phase < 1) dx = Math.sin(phase * Math.PI * 6) * 7 * (1 - phase); }
        const pop = flash?.popped?.includes(q.a.id) ? flash.t : -1; // (the pop: it swells as it fades, and is gone with the flash)
        e.el.style.transform = `translate(${Math.round(q.x + next[0] + dx)}px, ${Math.round(q.y + next[1])}px)${pop >= 0 ? ` scale(${(1 + 0.7 * Math.sin(Math.min(1, pop * 2.5) * Math.PI / 2)).toFixed(3)})` : ""}`;
        // under something that comes first with no room to go: faint, and clicks go through (`in_260`)
        const faded = !!to?.faded && !e.held; // (one put somewhere by hand is never the one that gives way)
        e.el.style.opacity = pop >= 0 ? String(Math.max(0, 1 - pop * pop).toFixed(3)) : faded ? "0.3" : over && over !== e && !pull && over.a.offer !== "offers:all" && !over.a.act ? String(settings.sketch.bubbleDimOpacity * (q.a.alpha ?? 1)) : q.a.alpha !== undefined && over !== e ? String(q.a.alpha.toFixed(3)) : ""; // (one pointed at: the others stand back, so it is clear which one the lit parts belong to, `in_1912`)
        e.el.style.pointerEvents = faded || (q.a.through && !e.editing) ? "none" : ""; // (one the detailed display alone shows is drawn only: the click goes to the sketch under it, `dec_detailed_display`)
        // every bubble that stands off its spot points in to it with a dashed arrow (a number on its own dashed arrow stands on its spot and needs none)
        if (!q.a.span && !q.a.act && !q.a.toggle && !faded && pop < 0) { const [l, t] = [q.x + next[0] + dx, q.y + next[1]]; if (pointTo(nArrows, [l, t, l + (e.el.offsetWidth || 40), t + (e.el.offsetHeight || 26)], [q.x, q.y], !!q.a.offer, over === e || !over)) nArrows++; }
      });
      hideArrowsFrom(nArrows);
      return moving;
    },
  };
}
