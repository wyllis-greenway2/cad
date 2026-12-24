// The right-click menu (`in_133`, `in_143`): the operations as little round bubbles in the style of the constraint bubbles, laid in a ring around the click point. Each shows its icon, the
// words are in the tooltip; none is drawn faded (`in_2106`): one that cannot start from what is selected says what it needs when pressed. A bubble with sub-items opens them as a new ring that unfolds from it (and the bubble itself turns into a ✕
// that closes them again); the rings are all the same size and share a centre. It displays what the interaction layer says and reports which was chosen.
import { iconKey } from "./icons.ts";
import { t } from "../shared/i18n.ts";
import { roundButton, BAR_BTN, COARSE } from "./look.ts";
import { C as COLOR, LAYER, RING_BLUR, SPACE_PX } from "../shared/style.ts"; // (`C` is the ring's centre in this file)

export interface RingItem { id: string; label: string; icon: string; enabled: boolean; why: string | null; dim?: boolean; children?: RingItem[] }
const SIZE = BAR_BTN; // (the round pill: 34, a finger 44)
const GAP = SPACE_PX.row;
const MS = 280; // the unfolding
const STAGGER = 22;
/** A ring has at most fifteen options (`in_2106`, the cap of `in_1922`) and a Back bubble: the circle is as wide as its bubbles need, one round, never a second row. */
const ROW = SIZE + GAP;
const BACK: RingItem = { id: "back", label: "Back", icon: "cross", enabled: true, why: null };

const depthN = (items: RingItem[]): number => Math.max(items.length + 1, ...items.map((i) => (i.children ? depthN(i.children) : 0)));

export function createRing(host: HTMLElement, onChoose: (id: string) => void, onBlocked: (id: string) => void = () => {}, onOpen: (id: string) => void = () => {}) {
  const root = document.createElement("div");
  root.style.cssText = `position:fixed;left:0;top:0;width:0;height:0;display:none;z-index:${LAYER.ring};user-select:none;-webkit-user-select:none`;
  // while the ring is open everything behind it is faded, so nothing competes with it; it stands above every other layer of the page (`in_2681`)
  const scrim = document.createElement("div");
  scrim.style.cssText = `position:fixed;inset:0;display:none;z-index:${LAYER.ringScrim};pointer-events:none;backdrop-filter:blur(0px);-webkit-backdrop-filter:blur(0px);transition:backdrop-filter ${RING_BLUR.ms}ms ease,-webkit-backdrop-filter ${RING_BLUR.ms}ms ease`;
  let scrimOff = 0;
  /** The blur comes in and goes out smoothly: it is shown at no blur first and then eased in, and put away only when it has eased out. */
  const blur = (on: boolean): void => {
    clearTimeout(scrimOff);
    const to = on ? `blur(${RING_BLUR.px}px)` : "blur(0px)";
    if (on) { scrim.style.display = "block"; void scrim.offsetWidth; }
    scrim.style.backdropFilter = to; scrim.style.setProperty("-webkit-backdrop-filter", to);
    if (!on) scrimOff = window.setTimeout(() => { scrim.style.display = "none"; }, RING_BLUR.ms);
  };
  host.appendChild(scrim);
  host.appendChild(root);
  root.addEventListener("contextmenu", (e) => e.preventDefault());

  let C = { x: 0, y: 0, R: 0 };
  /** the rings opened so far: each is its items and the angle it starts from */
  let path: { items: RingItem[]; /** the bubble that opened this ring (`root` has none): the guide reads which ring is showing */ id?: string; start: number; /** where the bubble that opened it stands: Back is there, and the ring folds back to it */ at?: { left: number; top: number } }[] = [];
  let shown: HTMLElement[] = [];
  const acts = new Map<HTMLElement, { live: boolean; id: string; label: string; go: () => void }>(); // (what each bubble does, for a pointer that is not the page's own: the game mode's crosshair, `in_441`)

  let sel: number | null = null; // the option lit by the wheel or the turning mouse (game mode, `in_467`)
  let vx = 0, vy = 0;
  let keepSel = false;
  const light = (k: number): void => {
    sel = k;
    shown.forEach((b, i) => {
      const a = acts.get(b);
      const on = i === k;
      b.style.transform = on ? "scale(1.22)" : "scale(1)";
      b.style.boxShadow = on ? `0 0 0 3px ${COLOR.tealGlow}` : "";
      if (a?.live) b.style.borderColor = on ? (a.id === "back" ? COLOR.red : COLOR.teal) : a.id === "back" ? COLOR.red : COLOR.line;
    });
  };
  const pos = (a: number) => { const r = C.R; return { left: Math.round(C.x + Math.cos(a) * r - SIZE / 2), top: Math.round(C.y + Math.sin(a) * r - SIZE / 2) }; };
  const bubble = (it: RingItem, at: { left: number; top: number }, from: { left: number; top: number } | null, k: number, go: () => void) => {
    const live = it.enabled; // (what pressing it does: it runs, or the ring goes and the bar says what it needs; no bubble is drawn faded, `in_2106`: every one looks the same, and the reason comes when it is pressed)
    const start = from ?? at;
    // (the same round button as every other, standing where the ring puts it; the reason an option cannot be used is said when it is pressed, `in_538`)
    const b = roundButton({ icon: iconKey(it.icon), size: SIZE, tone: it.id === "back" ? "danger" : "light", title: t(it.label) }); // (in the language chosen, `dec_languages`)
    b.dataset.menuItem = it.id; // (the guide points at a bubble by this, `dec_learn_guide`)
    b.style.cssText += `;position:absolute;left:${start.left}px;top:${start.top}px;opacity:${from ? 0 : 1};transform:scale(${from ? 0.4 : 1})`;
    let downAt = 0;
    b.addEventListener("pointerdown", () => { downAt = performance.now(); });
    const held = (e: PointerEvent): boolean => e.pointerType !== "mouse" && downAt > 0 && performance.now() - downAt > 600; // (a finger held on a bubble is reading its name, not choosing it, `touch-ring-hold-fires-action`)
    // (`in_2808`: a press takes the topmost thing alone. The bubble is taken away or the ring closed on the pointer's release, and the click that follows it then fell on whatever stood under the finger, the X Y Z row or Undo and Redo: it is swallowed, for a finger only: a mouse click is left alone)
    const alone = (): void => { const stop = (ev: Event): void => { ev.stopPropagation(); ev.preventDefault(); }; window.addEventListener("click", stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener("click", stop, true), 500); };
    if (live) b.addEventListener("pointerup", (e) => { e.stopPropagation(); if (e.pointerType !== "mouse") alone(); if (held(e)) return; go(); });
    else b.addEventListener("pointerup", (e) => { e.stopPropagation(); if (e.pointerType !== "mouse") alone(); if (held(e)) return; onBlocked(it.id); }); // (a dimmed option: the page puts the ring away and says why it cannot be used, `in_3176`)
    acts.set(b, { live, id: it.id, label: it.label, go });
    root.appendChild(b);
    if (from) {
      void b.offsetWidth; // (so the start is drawn before the move)
      b.style.transition = `left ${MS}ms cubic-bezier(.2,.8,.2,1) ${k * STAGGER}ms,top ${MS}ms cubic-bezier(.2,.8,.2,1) ${k * STAGGER}ms,opacity ${MS}ms ${k * STAGGER}ms,transform ${MS}ms cubic-bezier(.2,.8,.2,1) ${k * STAGGER}ms`;
      b.style.left = `${at.left}px`; b.style.top = `${at.top}px`; b.style.opacity = "1"; b.style.transform = "scale(1)";
    }
    return b;
  };

  /** Draw the ring at `depth` of the path, unfolding from the bubble at `from` (null: appear in place). */
  const draw = (depth: number, from: { left: number; top: number } | null) => {
    const old = shown;
    old.forEach((b) => { b.style.pointerEvents = "none"; if (from) { b.style.transition = `left ${MS}ms,top ${MS}ms,opacity ${MS * 0.7}ms,transform ${MS}ms`; b.style.left = `${from.left}px`; b.style.top = `${from.top}px`; b.style.opacity = "0"; b.style.transform = "scale(.4)"; } });
    setTimeout(() => old.forEach((b) => b.remove()), from ? MS : 0);
    const { items, start, at: opener } = path[depth]!;
    sel = null; vx = vy = 0;
    const slots = depth ? [BACK, ...items] : items;
    shown = slots.map((it, k) => {
      const a = start + (k / slots.length) * Math.PI * 2;
      const go = () => {
        if (it.id === "back") { const at = opener ?? pos(start); path.length = depth; draw(depth - 1, at); return; }
        if (it.children) {
          onOpen(it.id); // (a bubble that opens a ring of its own: the pencil turns the view to the surface at once)
          const idx = slots.indexOf(it);
          path.length = depth + 1;
          const at = pos(start + (idx / slots.length) * Math.PI * 2);
          path.push({ items: it.children, id: it.id, start: start + (idx / slots.length) * Math.PI * 2, at });
          draw(depth + 1, at);
        } else onChoose(it.id);
      };
      return bubble(it, pos(a), from, k, go);
    });
    if (keepSel) light(0); // (a ring opened by choosing in game mode has its first option lit)
  };

  return {
    /** which ring is showing: `root`, or the id of the bubble that opened it (the guide asks) */
    level: (): string => path[path.length - 1]?.id ?? "root",
    show(x: number, y: number, items: RingItem[], free = false) {
      root.replaceChildren();
      root.style.transform = "";
      shown = [];
      if (!items.length) return;
      const most = depthN(items);
      const REST = COARSE ? 112 : 0; // (a finger: the bar at the bottom and the row of Undo, X Y Z and Redo above it stay clear of the ring, `in_2682`)
      const roomy = (ROW * most) / (2 * Math.PI);
      const R = Math.max(SIZE + 14, COARSE ? Math.min(roomy, Math.max((innerHeight - REST - SIZE - 12) / 2, ((SIZE + 2) * most) / (2 * Math.PI))) : roomy); // (a short view, a phone on its side: the ring closes up to where its bubbles just do not touch) // far enough out that neighbours do not touch, the same for every ring
      // the whole ring is kept on the screen the centre moves in from an edge
      const m = R + SIZE / 2 + 6;
      C = free ? { x, y, R } : { x: Math.max(m, Math.min(window.innerWidth - m, x)), y: Math.max(m, Math.min(window.innerHeight - m - (COARSE && window.innerHeight > 2 * m + 90 ? REST : 0), y)), R }; // (on a touch screen the ring stays above the Undo, X Y Z, Redo row at the bottom when there is room, `touch-ring-overlaps-view-buttons`) (a ring that stands in the world is not kept on the screen: it goes out of view, `in_463`)
      path = [{ items, start: -Math.PI / 2 }];
      draw(0, null);
      root.style.display = "block";
      blur(true);
    },
    /** The box round all the bubbles of the ring while it is open (what the bubbles of constraints give way to, `in_260`). */
    rect(): DOMRect | null {
      if (root.style.display === "none" || !root.children.length) return null;
      const rs = Array.from(root.children).map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0);
      if (!rs.length) return null;
      const [l, t] = [Math.min(...rs.map((r) => r.left)), Math.min(...rs.map((r) => r.top))];
      return new DOMRect(l, t, Math.max(...rs.map((r) => r.right)) - l, Math.max(...rs.map((r) => r.bottom)) - t);
    },
    /** The whole ring moved so that its middle is at this point: a ring that stands in the world while the view moves (`in_463`, `in_471`). */
    moveTo(x: number, y: number): void { root.style.transform = `translate(${Math.round(x - C.x)}px, ${Math.round(y - C.y)}px)`; },
    /** Where the mouse's little stick points, as a place on the page: the ring's middle moved by the stick, so that the cap of the stick is the ring's radius. The view tilts to this smoothly; the lit option is a separate, stepped thing (`in_518`). Null with no ring. */
    stickOffset(): [number, number] | null {
      if (!path.length) return null;
      const cap = 90;
      return [(vx / cap) * C.R, (vy / cap) * C.R];
    },
    turn(dx: number, dy: number): void {
      const n = shown.length;
      if (!n || !path.length) return;
      vx += dx; vy += dy;
      const len = Math.hypot(vx, vy);
      const cap = 90; // (the little stick that the mouse pushes: it cannot go further, so the selection goes round with the mouse, not away from it)
      if (len > cap) { vx = (vx / len) * cap; vy = (vy / len) * cap; }
      if (len < 18) return; // (a dead place in the middle)
      const a = Math.atan2(vy, vx);
      const { start } = path[path.length - 1]!;
      const gap = (Math.PI * 2) / n;
      let best = 0, bd = Infinity;
      for (let k = 0; k < n; k++) { const d = Math.abs(Math.atan2(Math.sin(a - (start + k * gap)), Math.cos(a - (start + k * gap)))); if (d < bd) { bd = d; best = k; } }
      if (sel === null || (best !== sel && bd < gap * 0.35)) light(best); // (it keeps the one it is on until the next is clearly nearer: a click from one to the next)
    },
    /** Light the next (1) or the previous (-1) option, the keyboard's way round the ring (`in_2672`); the first press lights the first. */
    step(dir: 1 | -1): void {
      const n = shown.length;
      if (!n) return;
      light(sel === null ? (dir > 0 ? 0 : n - 1) : (sel + dir + n) % n);
    },
    /** The name of the lit option, or null: the keyboard has no hover, so no tooltip ever says it; the bar does (`in_2689`, `laptop-ring-keyboard-focus-has-no-name`). No words are drawn on the ring (`in_2106`). */
    lit(): string | null { return sel === null ? null : acts.get(shown[sel]!)?.label ?? null; },
    /** Choose the lit option; false when none is lit. One that cannot run says what it needs, as a press on it does. */
    pickSelected(): boolean {
      if (sel === null) return false;
      const a = acts.get(shown[sel]!);
      if (!a) return false;
      if (!a.live) { onBlocked(a.id); return true; }
      keepSel = true;
      a.go();
      keepSel = false;
      return true;
    },
    hide() { root.style.display = "none"; blur(false); sel = null; vx = vy = 0; },
    get open() { return root.style.display !== "none"; },
  };
}
