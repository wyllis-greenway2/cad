// The gesture shown in the world itself (`dec_learn_guide`): a ghost pointer, a trail and arrows drawn over the real model and the real parts, in step with the lesson, instead of on the little stage of the tag (`ui/guidedemo.ts`, which stays as the other way).
// `learn.ts` says where things are on the screen this picture (`WorldFrame`); this draws one SVG from that and the time. The picture of the input (a mouse with the button that is down lit, or a trackpad with its fingers) follows the pointer; no words are drawn here, they are on the tag.
import { settings, type Env, type WorldAnim } from "../interaction/api.ts";
import type { Shape } from "./guide.ts";
import { isTicked, keyBar, keyDown, pointingHand, tickMark } from "./guidedemo.ts";
import { iconKey, iconSvg } from "./icons.ts";
import type { RingItem } from "./ring.ts";
import { FONT, C } from "../shared/style.ts";
import { forDevice } from "../shared/words.ts";

type P2 = readonly [number, number];
export interface WorldFrame {
  /** what is in the hand: the little picture of it beside the gesture is drawn for this */ env: Env;
  /** the diameter of the circle that is drawn, in mm (its number is shown as the app's own number bubble) */ circleMm: number;
  /** the size of the page */ w: number;
  h: number;
  /** where the model is on the screen (its middle) */ center: P2;
  /** about how big it is, px (the gesture is drawn at that size) */ size: number;
  /** a circle lying on the plane that is on, as it looks from here (a drawing is shown on it); null: out of sight */ circle: readonly P2[] | null;
  /** the guide lines the app draws when a circle's centre comes onto another's (the two axes of its plane through that centre, as they look from here); null: none */ snap?: readonly (readonly [P2, P2])[] | null;
  /** the items of the page's ring at a level (the ring that opens in the world is drawn from them) */ ringItems(level: string): readonly RingItem[];
  /** the real parts the lesson points at, when it has found them */ shapes: readonly Shape[];
  /** a place on the screen to draw a press that is not aimed at anything: `at`, or the nearest place with nothing of the model or the page under it, nor under `at` moved by each of `also`, kept `inset` px inside the view */ clear(at: P2, also?: readonly P2[], inset?: number): P2;
  /** the circle drawn in the gesture is where the lesson wants it (the middle of a face): it is not moved off what is under it */ aimed?: boolean;
}
const TEAL = settings.learn.teal,
  clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
  prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a)),
  ease = (x: number) => x * x * (3 - 2 * x),
  lerp = (a: number, b: number, k: number) => a + (b - a) * k,
  f1 = (x: number) => Math.round(x * 10) / 10;

/** what is in the hand for the picture being drawn (`drawWorld` sets it): the ghost pointer is an arrow for a mouse or a trackpad, a fingertip for a finger, a pen for a pen */
let inHand: Env = "mouse",
  sideButton = false; // (a pen's side button is the one pressed: the right click)
const arrow = (x: number, y: number, down: boolean): string =>
  `<g transform="translate(${f1(x)} ${f1(y)}) scale(${down ? 0.92 : 1})"><path d="M0 0 L0 17 L4.6 12.8 L7.8 20 L10.6 18.8 L7.4 11.8 L13 11.6 Z" fill="${C.paper}" stroke="${C.ink}" stroke-width="1.1" stroke-linejoin="round"/></g>`;
/** a finger on the glass: a teal spot, a little larger and fuller while it presses (the trackpad's picture has the same spots) */
const fingertip = (x: number, y: number, down: boolean): string =>
  `<circle cx="${f1(x)}" cy="${f1(y)}" r="${down ? 14 : 12}" fill="${TEAL}" fill-opacity="${down ? 0.6 : 0.3}" stroke="${TEAL}" stroke-width="2"/>`;
/** a pen with its tip at the point: leaning up and to the right, the side button on the barrel (lit while it is the one pressed, `side`), the tip's contact shown by a small ring while it presses */
const pen = (x: number, y: number, down: boolean, side = false): string =>
  `<g transform="translate(${f1(x)} ${f1(y)})"><path d="M0 0 L22 -64" stroke="${C.paper}" stroke-width="10" stroke-linecap="round"/><path d="M0 0 L22 -64" stroke="${C.ink}" stroke-width="1.6" stroke-linecap="round" fill="none"/><path d="M0 0 L3.6 -10.4" stroke="${C.ink}" stroke-width="10" stroke-linecap="round"/><rect x="10.8" y="-38" width="5" height="14" rx="2.5" transform="rotate(19 13.3 -31)" fill="${side ? TEAL : C.paper}" stroke="${side ? TEAL : C.ink}" stroke-width="1.2"/>${down ? `<circle r="7" fill="none" stroke="${TEAL}" stroke-width="2.4"/>` : ""}</g>`;
const cursor = (x: number, y: number, down: boolean): string => (inHand === "touch" ? fingertip(x, y, down) : inHand === "pen" ? pen(x, y, down, sideButton) : arrow(x, y, down));
const ripple = (x: number, y: number, k: number, right = false): string =>
  k > 0 && k < 1 ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(6 + 26 * k)}" fill="none" stroke="${right ? C.amber : TEAL}" stroke-width="3" opacity="${f1(1 - k)}"/>` : "";
const trail = (pts: readonly P2[]): string =>
  pts.length > 1 ? `<path d="M${pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join("L")}" fill="none" stroke="${TEAL}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".55"/>` : "";
const head = (a: P2, b: P2): string => {
  const d = Math.atan2(b[1] - a[1], b[0] - a[0]),
    s = 11;
  return `<path d="M${f1(b[0] - Math.cos(d - 0.5) * s)} ${f1(b[1] - Math.sin(d - 0.5) * s)} L${f1(b[0])} ${f1(b[1])} L${f1(b[0] - Math.cos(d + 0.5) * s)} ${f1(b[1] - Math.sin(d + 0.5) * s)}" fill="none" stroke="${TEAL}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
};
/** a start for the pointer, `dx` and `dy` away from where it is going, kept on the screen (below the bar at the top): it comes from the other side when that side is off */
function startOf(to: P2, dx: number, dy: number, w: number, h: number): P2 {
  const m = 28,
    top = 70,
    okX = (v: number) => v >= m && v <= w - m,
    okY = (v: number) => v >= top && v <= h - m,
    x = okX(to[0] - dx) ? to[0] - dx : okX(to[0] + dx) ? to[0] + dx : to[0],
    y = okY(to[1] + dy) ? to[1] + dy : okY(to[1] - dy) ? to[1] - dy : to[1];
  return [Math.min(w - m, Math.max(m, x)), Math.min(h - m, Math.max(top, y))];
}
/** the middle of what the lesson points at, or null */
function aim(shapes: readonly Shape[]): P2 | null {
  const dot = shapes.find((s) => s.kind === "dot"); // (a dot is an exact place to go to: a point on a line, the tip of an arrow)
  if (dot && dot.kind === "dot") return [dot.x, dot.y];
  const pts: P2[] = [];
  for (const s of shapes) {
    if (s.kind === "rect") pts.push([s.x + s.w / 2, s.y + s.h / 2]);
    else if (s.kind === "dot" || s.kind === "halo") pts.push([s.x, s.y]);
    else for (const l of s.pts) for (const p of l) pts.push(p);
  }
  if (!pts.length) return null;
  return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
}
/** the first line of the shapes, as its points (the pull arrow, a mover's arrow) */
const firstLine = (shapes: readonly Shape[]): readonly P2[] | null => {
  for (const s of shapes) if (s.kind === "line" && s.pts[0] && s.pts[0].length > 1) return s.pts[0];
  return null;
};

const HINT = 0.55; // (how faded a shape of a demonstration is)
const INK = C.ink; // (the app's sketch ink: `theme.sketch.dot` and the pencil of the axes)
const SK = settings.theme.sketch;

/** the app's own number bubble (`bubbleCss` in `ui/look.ts`: a white pill with a thin grey edge), in SVG */
const bubble = (x: number, y: number, text: string): string =>
  `<g transform="translate(${f1(x)} ${f1(y)})"><rect x="0" y="-13" width="${f1(text.length * 7.4 + 16)}" height="26" rx="13" fill="${C.paper}" stroke="${SK.bubbleBorder}"/><text x="8" y="5" font-size="12.5" font-weight="600" fill="${SK.bubbleInk}" font-family="${FONT}">${text}</text></g>`;

type Hand = { at: P2; /** the button or finger is down */ down: boolean; /** how long it has been down: 0 at the press to 1 a moment later (the press pops, then settles, as a ring fades) */ press?: number; /** how far a drag or slide has gone (0 to 1) */ k: number; /** the circle menu: the press is the click on an item, not the right click that opened it */ left?: boolean };
/** the little picture of what is in the hand, drawn in the world beside the gesture: a mouse with the button that is down lit, or a trackpad with the fingers on it */
function device(env: Env, a: WorldAnim, h: Hand, t: number): string {
  const [x, y] = [h.at[0] + 22, h.at[1] + 6],
    ink = `stroke="${INK}" stroke-width="1.8"`;
  if (a.kind === "keys") return "";
  if (env === "touch" || env === "pen") {
    // the ghost pointer (`cursor`) is the first finger or the pen; a second finger slides beside it for a pan, and a pinch is two fingers closing and opening (the one-finger pan and pinch of a pen are the screen's fingers: `inHand`)
    const [px, py] = h.at;
    if (a.kind === "pan") return fingertip(px + 42, py + 10, h.down);
    if (a.kind === "zoom") {
      const gap = lerp(52, 16, 0.5 - 0.5 * Math.cos(t * Math.PI * 2));
      return fingertip(px - gap * 0.8, py - gap * 0.6, true) + fingertip(px + gap * 0.8, py + gap * 0.6, true);
    }
    // a press and hold is the right click of a finger: a ring fills round the finger while it stays down
    if (env === "touch" && h.down && !h.left && (a.kind === "rightclick" || a.kind === "ring")) return `<circle cx="${f1(px)}" cy="${f1(py)}" r="24" fill="none" stroke="${TEAL}" stroke-width="3" stroke-linecap="round" stroke-dasharray="${f1(2 * Math.PI * 24 * ease(h.press ?? 1))} 999" transform="rotate(-90 ${f1(px)} ${f1(py)})"/>`;
    return "";
  }
  if (env === "trackpad") {
    const two = a.kind === "zoom" || a.kind === "rightclick" || (a.kind === "ring" && !h.left),
      pinch = a.kind === "zoom",
      slide = a.kind === "pan" ? h.k : a.kind === "orbit" || a.kind === "pull" ? h.k : 0,
      gap = pinch ? lerp(30, 14, 0.5 + 0.5 * Math.cos(t * Math.PI * 2)) : 20,
      fx = 36 + (a.kind === "pan" || a.kind === "orbit" || a.kind === "pull" ? lerp(-10, 10, slide) : 0),
      fy = 26 + (a.kind === "pan" ? lerp(8, -8, slide) : 0),
      dots = two ? (pinch ? [[fx - gap / 2, fy - gap / 3], [fx + gap / 2, fy + gap / 3]] : [[fx - gap / 2, fy], [fx + gap / 2, fy]]) : [[fx, fy]];
    // the touches (teal spots, no fingers; a line across the bottom and one down it make the two buttons of a trackpad, `in_2769`; the spot is lit teal where it touches; the contact swells as it lands), and for a pan the Alt key held under the pad (`in_2640`)
    const swell = h.down ? 1 + 0.45 * (1 - ease(h.press ?? 1)) : 1,
      lit = h.down || pinch || a.kind === "pan",
      finger = (dx: number, dy: number): string => `<circle cx="${f1(dx)}" cy="${f1(dy)}" r="${f1(6 * swell)}" fill="${TEAL}" fill-opacity="${lit ? 0.9 : 0.4}" stroke="${TEAL}"/>`,
      space = heldCaps(a.mods, 6, 60);
    return `<g transform="translate(${f1(x)} ${f1(y)}) scale(.8)"><rect x="0" y="0" width="72" height="52" rx="9" fill="${C.paper}" ${ink}/><path d="M0 42H72M36 42V52" fill="none" ${ink}/>${dots.map(([dx, dy]) => finger(dx!, dy!)).join("")}${h.down && (a.kind === "click" || a.kind === "circle" || a.kind === "rightclick" || a.kind === "ring") ? `<circle cx="${f1(dots[0]![0]!)}" cy="${f1(dots[0]![1]!)}" r="13" fill="none" stroke="${TEAL}" stroke-width="2"/>` : ""}${space}</g>`;
  }
  // a mouse
  const btn = a.button ?? (a.kind === "pan" ? "middle" : a.kind === "rightclick" || (a.kind === "ring" && !h.left) ? "right" : "left"),
    lit = (b: string) => (h.down && btn === b ? TEAL : C.paper),
    wheel = a.kind === "zoom";
  // the button that is pressed jumps (a size over the usual that settles back) with a teal ring that grows and fades (`in_2631`)
  const e = h.down ? ease(h.press ?? 1) : 1,
    pop = 1 + 0.45 * (1 - e),
    ringAt = (cx: number, cy: number) => (h.down ? `<circle cx="${cx}" cy="${cy}" r="${f1(9 + 24 * e)}" fill="none" stroke="${TEAL}" stroke-width="3" opacity="${f1(1 - e)}"/>` : ""),
    jump = (name: string, cx: number, cy: number, inner: string) => (h.down && btn === name ? `<g transform="translate(${cx} ${cy}) scale(${f1(pop)}) translate(${-cx} ${-cy})">${inner}</g>${ringAt(cx, cy)}` : inner);
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(.8)"><rect x="0" y="0" width="38" height="58" rx="19" fill="${C.paper}" ${ink}/>
    ${jump("left", 10, 11, `<path d="M18.4 1V22H1V19A18 18 0 0 1 18.4 1Z" fill="${lit("left")}" stroke="${INK}" stroke-width="1.2"/>`)}${jump("right", 28, 11, `<path d="M19.6 1V22H37V19A18 18 0 0 0 19.6 1Z" fill="${lit("right")}" stroke="${INK}" stroke-width="1.2"/>`)}
    ${jump("middle", 19, 12.5, `<rect x="15.5" y="6" width="7" height="13" rx="3.5" fill="${wheel || (h.down && btn === "middle") ? TEAL : C.paper}" stroke="${INK}" stroke-width="1.2"/>`)}
    ${wheel ? `<path d="M19 -6 l-5 6 M19 -6 l5 6 M19 64 l-5 -6 M19 64 l5 -6" stroke="${TEAL}" stroke-width="2.4" stroke-linecap="round" opacity="${f1(0.5 + 0.5 * Math.sin(t * Math.PI * 4))}"/>` : ""}${heldCaps(a.mods, -6, 74)}</g>`;
}

/** the keys held all through a gesture, as caps under the picture of the hand */
function heldCaps(mods: readonly string[] | undefined, x: number, y: number): string {
  return (mods ?? []).map((m, i) => `<g transform="translate(${x + i * 56} ${y})"><rect width="50" height="22" rx="6" fill="${TEAL}" stroke="${TEAL}"/><text x="25" y="15" text-anchor="middle" font-size="12" font-weight="700" fill="${C.ink}" font-family="${FONT}">${m}</text></g>`).join("");
}
let wasDown = false,
  downAt = 0; // (when the pointer of the picture last went down: the press pops from there)
/** the picture at `ms` of its loop (the same length as the stage's) */
const arrowKey = (label: string): boolean => /^[←↑↓→]$/.test(label);
/** a hand on a key, black and white, its index finger on it: slanted, a ring where it presses; lifted it hangs a little above with no ring (`in_2906`, `in_2928`) */
function fingerOn(x: number, y: number, down: boolean): string {
  const dy = down ? 0 : 24;
  return `<g transform="translate(${f1(x)} ${f1(y)})">${down ? `<ellipse rx="34" ry="12" fill="${TEAL}" fill-opacity=".18" stroke="${TEAL}" stroke-width="2"/>` : ""}<g transform="translate(0 ${f1(dy - 3)}) rotate(-20)">${pointingHand(1.6)}</g></g>`;
}
export function drawWorld(a: WorldAnim, fr: WorldFrame, ms: number): string {
  inHand = fr.env === "pen" && (a.kind === "pan" || a.kind === "zoom") ? "touch" : fr.env; // (a pen pans and pinches with the fingers of the other hand)
  sideButton = fr.env === "pen" && (a.kind === "rightclick" || a.kind === "ring");
  const t = (ms % settings.learn.demoMs) / settings.learn.demoMs,
    [cx, cy] = fr.center,
    R = clamp(fr.size * 0.5, 70, 180);
  let svg = "",
    hand: Hand = { at: [cx + R * 0.9, cy - R * 0.9], down: false, k: 0 };
  switch (a.kind) {
    case "orbit": {
      const k = ease(prog(t, 0.15, 0.8)),
        ang = (k: number) => lerp(Math.PI * 1.2, Math.PI * 1.8, k),
        arc = (k: number): P2 => [cx + Math.cos(ang(k)) * R, cy + Math.sin(ang(k)) * R * 0.45],
        a0 = arc(0),
        s0 = fr.clear(a0), // (the drag begins on an empty place: the whole arc is moved there)
        at = (k: number): P2 => [arc(k)[0] + s0[0] - a0[0], arc(k)[1] + s0[1] - a0[1]],
        n = Math.max(2, Math.round(k * 24)),
        pts = Array.from({ length: n }, (_, i) => at((i / Math.max(1, n - 1)) * k)),
        p = at(k);
      svg = `${trail(pts)}${k > 0.05 ? head(pts[pts.length - 2]!, p) : ""}${ripple(...at(0), prog(t, 0.05, 0.15))}${cursor(p[0], p[1], t > 0.1 && t < 0.85)}`;
      hand = { at: p, down: t > 0.1 && t < 0.85, k };
      break;
    }
    case "pan": {
      const k = ease(prog(t, 0.15, 0.8)),
        from: P2 = fr.clear([cx - R * 0.6, cy + R * 0.2]),
        to: P2 = [from[0] + R * 1.2, from[1] - R * 0.4],
        p: P2 = [lerp(from[0], to[0], k), lerp(from[1], to[1], k)];
      svg = `${trail([from, p])}${k > 0.05 ? head(from, p) : ""}${ripple(from[0], from[1], prog(t, 0.05, 0.15))}${cursor(p[0], p[1], t > 0.1 && t < 0.85)}`;
      hand = { at: p, down: t > 0.1 && t < 0.85, k };
      break;
    }
    case "zoom": {
      const k = 0.5 - 0.5 * Math.cos(t * Math.PI * 2),
        rest = fr.clear([cx + 4, cy + 4]),
        r1 = R * 0.75,
        r = lerp(r1, R * 0.35, k),
        arrows = [0, 1, 2, 3].map((i) => {
          const d = (i * Math.PI) / 2 + Math.PI / 4,
            out: P2 = [cx + Math.cos(d) * r1, cy + Math.sin(d) * r1],
            inn: P2 = [cx + Math.cos(d) * r, cy + Math.sin(d) * r];
          return `<path d="M${f1(out[0])} ${f1(out[1])}L${f1(inn[0])} ${f1(inn[1])}" stroke="${TEAL}" stroke-width="5" stroke-linecap="round" stroke-opacity=".7"/>${head(out, inn)}`;
        });
      svg = `${arrows.join("")}${inHand === "touch" || inHand === "pen" ? "" : cursor(rest[0], rest[1], false)}`; // (a finger and a pen pinch with two fingers, drawn with the picture of the hand)
      hand = { at: rest, down: false, k };
      break;
    }
    case "click":
    case "dblclick":
    case "rightclick": {
      // putting a tool away: the pointer goes from the model out to free space with the tool's icon on it, the right button is pressed there, and the icon is gone
      const free: P2 = ([[fr.w - 110, fr.h - 110], [110, fr.h - 110], [fr.w - 110, 140], [110, 140]] as P2[]).reduce((best, q) => (Math.hypot(q[0] - cx, q[1] - cy) > Math.hypot(best[0] - cx, best[1] - cy) ? q : best)), // (the corner of the screen farthest from the model: free space)
        to = a.drop || a.free ? fr.clear(free) : aim(fr.shapes) ?? fr.clear([cx, cy]),
        from: P2 = a.drop || a.free ? [cx, cy] : startOf(to, 90, 70, fr.w, fr.h),
        k = ease(prog(t, 0.1, 0.5)),
        p: P2 = [lerp(from[0], to[0], k), lerp(from[1], to[1], k)],
        long = fr.env === "touch" && a.kind === "rightclick", // (a finger holds longer, the ring round it filling slowly)
        down = a.kind === "dblclick" ? (t > 0.52 && t < 0.6) || (t > 0.66 && t < 0.74) : long ? t > 0.5 && t < 0.74 : t > 0.55 && t < 0.66, // (a double click: two presses close together, a ripple at each)
        gone = ease(prog(t, long ? 0.74 : 0.62, long ? 0.92 : 0.8)),
        tool = a.drop && gone < 1 ? `<g opacity="${f1(1 - gone)}" transform="translate(${f1(p[0] + 20)} ${f1(p[1] + 20)}) scale(${f1(1 - 0.4 * gone)})"><circle r="15" fill="${C.paper}" stroke="${C.line}"/><g transform="translate(-7.5 -7.5)" style="color:${C.ink}">${iconSvg(iconKey(a.drop))}</g></g>` : "";
      svg = `${ripple(to[0], to[1], prog(t, a.kind === "dblclick" ? 0.52 : long ? 0.74 : 0.55, a.kind === "dblclick" ? 0.72 : long ? 0.95 : 0.8), a.kind === "rightclick")}${a.kind === "dblclick" ? ripple(to[0], to[1], prog(t, 0.66, 0.86), false) : ""}${a.kind === "dblclick" && t > 0.4 && t < 0.92 ? `<g transform="translate(${f1(to[0])} ${f1(to[1] - 44)})"><rect x="-52" y="-14" width="104" height="26" rx="13" fill="${C.paper}" stroke="${TEAL}" stroke-width="2"/><text y="4" text-anchor="middle" font-size="13" font-weight="700" fill="${C.ink}" font-family="${FONT}">${forDevice("Double click")}</text></g>` : ""}${cursor(p[0], p[1], down)}${tool}`;
      hand = { at: p, down, k };
      break;
    }
    case "pick2": {
      // two circles picked: the pointer clicks the first, then holds Shift and clicks the second
      const dots = fr.shapes.filter((s) => s.kind === "dot") as { kind: "dot"; x: number; y: number }[];
      if (dots.length < 2) {
        svg = "";
        break;
      }
      const d1: P2 = [dots[0]!.x, dots[0]!.y],
        d2: P2 = [dots[1]!.x, dots[1]!.y],
        from: P2 = startOf(d1, 90, 70, fr.w, fr.h),
        k1 = ease(prog(t, 0.08, 0.34)),
        k2 = ease(prog(t, 0.5, 0.72)),
        p: P2 = t < 0.45 ? [lerp(from[0], d1[0], k1), lerp(from[1], d1[1], k1)] : [lerp(d1[0], d2[0], k2), lerp(d1[1], d2[1], k2)],
        down = (t > 0.36 && t < 0.46) || (t > 0.74 && t < 0.84),
        shift = t > 0.46 && t < 0.9;
      svg = `${ripple(d1[0], d1[1], prog(t, 0.36, 0.6))}${ripple(d2[0], d2[1], prog(t, 0.74, 0.98))}${shift ? `<g transform="translate(${f1(p[0] - 56)} ${f1(p[1] - 34)})"><rect width="46" height="22" rx="6" fill="${C.paper}" stroke="${INK}" stroke-width="1.4"/><text x="23" y="15" text-anchor="middle" font-size="11" font-weight="700" fill="${INK}" font-family="${FONT}">Shift</text></g>` : ""}${cursor(p[0], p[1], down)}`;
      hand = { at: p, down, k: k2 };
      break;
    }
    case "circle": {
      // drawn as the app's own circle tool draws it (a dot at the middle, a thin dashed radius, the diameter in the app's number bubble), but in the tutorial's teal and faded, so it is not taken for a circle the person has drawn
      const c = fr.circle;
      if (!c) {
        svg = "";
        break;
      }
      // two clicks, as the tool is used: the first sets the middle, the pointer then moves straight out and the circle follows it, the second click sets the edge
      const centre = aim([{ kind: "poly", pts: [c as P2[]] }])!,
        out: P2 = [c[0]![0] - centre[0], c[0]![1] - centre[1]],
        mid = a.on === "drawn" || fr.aimed ? centre : fr.clear(centre, [out]), // (a circle anywhere: not begun on the origin or on anything else that is there)
        into = ease(prog(t, 0.05, 0.25)),
        k = ease(prog(t, 0.38, 0.7)),
        p: P2 = t < 0.25 ? [lerp(mid[0] - 80, mid[0], into), lerp(mid[1] + 60, mid[1], into)] : [mid[0] + out[0] * k, mid[1] + out[1] * k],
        placed = t >= 0.28,
        done = t >= 0.74,
        pts = c.map((q) => [mid[0] + (q[0] - centre[0]) * k, mid[1] + (q[1] - centre[1]) * k] as P2),
        down = (t > 0.25 && t < 0.33) || (t > 0.72 && t < 0.8);
      // on a circle that is there: the guide lines the app shows as the pointer comes onto its centre (a cross through it, and a ring), amber, since they only suggest
      const lines = fr.snap && fr.snap.length ? fr.snap.map(([a1, b1]) => `<line x1="${f1(a1[0])}" y1="${f1(a1[1])}" x2="${f1(b1[0])}" y2="${f1(b1[1])}"/>`).join("") : `<line x1="${f1(mid[0] - fr.size * 0.55)}" y1="${f1(mid[1])}" x2="${f1(mid[0] + fr.size * 0.55)}" y2="${f1(mid[1])}"/><line x1="${f1(mid[0])}" y1="${f1(mid[1] - fr.size * 0.55)}" x2="${f1(mid[0])}" y2="${f1(mid[1] + fr.size * 0.55)}"/>`,
        snap = a.on === "drawn" && t > 0.12 && t < 0.78 ? `<g stroke="${C.amber}" stroke-width="1.4" stroke-dasharray="5 4" fill="none" opacity="${f1(0.9 * Math.min(1, prog(t, 0.12, 0.2)))}">${lines}<circle cx="${f1(mid[0])}" cy="${f1(mid[1])}" r="9" stroke-dasharray="none" stroke-width="2"/></g>` : "";
      svg = `${snap}<g opacity="${HINT}">${placed ? `<circle cx="${f1(mid[0])}" cy="${f1(mid[1])}" r="3.5" fill="${TEAL}"/>` : ""}${placed && !done ? `<line x1="${f1(mid[0])}" y1="${f1(mid[1])}" x2="${f1(p[0])}" y2="${f1(p[1])}" stroke="${TEAL}" stroke-width="1.4" stroke-dasharray="4 4"/>` : ""}${placed && k > 0.02 ? `<path d="M${pts.map((q) => `${f1(q[0])} ${f1(q[1])}`).join("L")}Z" fill="${done ? TEAL : "none"}" fill-opacity="${settings.world.paneOpacity}" stroke="${TEAL}" stroke-width="2.2" stroke-linejoin="round"/>${bubble(mid[0] + 10, mid[1] - Math.hypot(out[0], out[1]) * k - 20, `Ø ${f1(fr.circleMm * k)}`)}` : ""}</g>${ripple(mid[0], mid[1], prog(t, 0.26, 0.4))}${done ? ripple(p[0], p[1], prog(t, 0.73, 0.9)) : ""}${cursor(p[0], p[1], down)}`;
      hand = { at: p, down, k };
      break;
    }
    case "ring": {
      // the right click opens the ring, as the app opens it: the bubbles of the real ring come out from the click, the item wanted is lit, and the pointer goes to it and clicks it (a second one where the step names two: the ring it opens)
      const long = fr.env === "touch", // (a finger holds longer: the ring round it fills slowly, so it is clear that it is a long press)
        picks = a.picks ?? [],
        root = fr.ringItems("root"),
        most = (function depthN(list: readonly RingItem[]): number { return Math.max(list.length + 1, ...list.map((i) => (i.children ? depthN(i.children) : 0))); })(root),
        R2 = Math.max(36 + 14, ((36 + 8) * most) / (2 * Math.PI)), // (the page's own ring: bubbles of 36 px, 8 apart, on a circle as wide as the deepest ring needs, `ui/ring.ts`)
        at: P2 = fr.clear([cx, cy], [], R2 + 24),
        opens = long ? 0.3 : 0.2,
        bloom = ease(prog(t, opens + 0.02, opens + 0.18)),
        two = picks.length > 1 && !!root.find((i) => i.id === picks[0])?.children,
        click1 = two ? 0.6 : 0.74,
        place = (ang: number, r: number): P2 => [at[0] + Math.cos(ang) * r, at[1] + Math.sin(ang) * r],
        angleOf = (start: number, i: number, n: number): number => start + (i / n) * Math.PI * 2,
        level = (items: readonly RingItem[], start: number, grow: number, lit: string | undefined, litFrom: number): string => items.map((it, i) => {
          const [x, y] = place(angleOf(start, i, items.length), R2 * grow),
            on = it.id === lit && t > litFrom;
          return `<g opacity="${f1(grow)}"><circle cx="${f1(x)}" cy="${f1(y)}" r="17.5" fill="${on ? C.tealSelected : C.paper}" stroke="${on ? TEAL : C.line}" stroke-width="${on ? 2.6 : 1}"${on ? ` style="filter:drop-shadow(0 0 ${f1(4 + 5 * (0.5 + 0.5 * Math.sin(ms / 300)))}px ${TEAL})"` : ""}/><g transform="translate(${f1(x - 7.5)} ${f1(y - 7.5)})" style="color:${C.ink}">${iconSvg(iconKey(it.icon))}</g></g>`;
        }).join(""),
        n1 = root.findIndex((i) => i.id === picks[0]),
        a1 = angleOf(-Math.PI / 2, Math.max(0, n1), root.length),
        item1: P2 = n1 < 0 ? at : place(a1, R2),
        sub2 = two ? [{ id: "back", label: "Back", icon: "cross", enabled: true, why: null } as RingItem, ...root[n1]!.children!] : [],
        n2 = sub2.findIndex((i) => i.id === picks[1]),
        item2: P2 = n2 < 0 ? item1 : place(angleOf(a1, n2, sub2.length), R2),
        from: P2 = startOf(at, 90, 70, fr.w, fr.h),
        into = ease(prog(t, 0.05, opens - 0.02)),
        go1 = ease(prog(t, opens + 0.22, click1 - 0.03)),
        go2 = two ? ease(prog(t, click1 + 0.12, 0.82)) : 0,
        mix = (u: P2, v: P2, k: number): P2 => [lerp(u[0], v[0], k), lerp(u[1], v[1], k)],
        p: P2 = go2 > 0 ? mix(item1, item2, go2) : go1 > 0 ? mix(at, item1, go1) : mix(from, at, into),
        first = t > opens && t < opens + (long ? 0.18 : 0.1),
        press = (from_: number) => t > from_ && t < from_ + 0.08,
        second = n1 >= 0 && (press(click1) || (two && press(0.84)));
      // (after the first pick of two, the ring it opens stands in the first one's place)
      const shown = two && t > click1 + 0.06 ? level(sub2, a1, ease(prog(t, click1 + 0.06, click1 + 0.16)), picks[1], 0.78) : level(root, -Math.PI / 2, bloom, picks[0], opens + 0.22);
      svg = `${ripple(at[0], at[1], prog(t, opens, opens + 0.2), true)}${shown}${n1 >= 0 ? ripple(item1[0], item1[1], prog(t, click1, click1 + 0.18)) : ""}${two ? ripple(item2[0], item2[1], prog(t, 0.84, 0.98)) : ""}${cursor(p[0], p[1], first || second)}`;
      hand = { at: p, down: first || second, k: go1, left: second };
      break;
    }
    case "pull": {
      // a round pulled out starts at the arrow's outer tip and goes on outward; a chamfer (`way: "in"`) starts at its inner tip and goes on inward, as far as the person has to go to turn the round into a chamfer
      const ln = firstLine(fr.shapes),
        inward = a.way === "in",
        through = a.way === "through", // (a cut through the part: the arrow's end is taken and dragged back along it, down through its base and on into the part, `in_3086`)
        base = aim(fr.shapes) ?? [cx, cy];
      if (through && !ln) { // (the first of its two steps, the click inside the circle: a click, not a pull)
        const kk = ease(prog(t, 0.1, 0.5)),
          pp: P2 = [lerp(base[0] - 90, base[0], kk), lerp(base[1] + 70, base[1], kk)],
          dn = t > 0.55 && t < 0.66;
        svg = `${ripple(base[0], base[1], prog(t, 0.55, 0.8))}${cursor(pp[0], pp[1], dn)}`;
        hand = { at: pp, down: dn, k: kk };
        break;
      }
      const tip: P2 = ln ? (inward ? ln[0]! : ln[ln.length - 1]!) : base,
        next: P2 = ln ? (through ? ln[0]! : inward ? ln[Math.min(1, ln.length - 1)]! : ln[Math.max(0, ln.length - 2)]!) : [tip[0] - 30, tip[1] + 30],
        d = Math.hypot(tip[0] - next[0], tip[1] - next[1]) || 1,
        u: P2 = through ? [(next[0] - tip[0]) / d, (next[1] - tip[1]) / d] : [(tip[0] - next[0]) / d, (tip[1] - next[1]) / d], // (away from the arrow's middle, past the tip it starts at; a cut through goes the other way, towards the arrow's foot and on)
        k = ease(prog(t, 0.25, 0.75)),
        reach = through ? 130 : 90,
        to: P2 = [Math.min(fr.w - 28, Math.max(28, tip[0] + u[0] * reach)), Math.min(fr.h - 28, Math.max(through ? 28 : 70, tip[1] + u[1] * reach))],
        p: P2 = [lerp(tip[0], to[0], k), lerp(tip[1], to[1], k)],
        down = t > 0.2 && t < 0.8;
      svg = `${ripple(tip[0], tip[1], prog(t, 0.15, 0.3))}${trail([tip, p])}${k > 0.05 ? head(tip, p) : ""}${cursor(p[0] + 2, p[1] + 2, down)}`;
      hand = { at: [p[0] + 2, p[1] + 2], down, k };
      break;
    }
    case "keys": {
      // the keys of the lesson, over the middle of the view. A held (or let go) first key is a long bar under the others, as the Space bar is under W A S D (`dec_game_mode_lesson`)
      const keys = a.keys ?? [],
        bar = keyBar(a.press),
        row = bar ? keys.slice(1) : keys,
        w = 66,
        gap = 14,
        x0 = cx - (row.length * w + (row.length - 1) * gap) / 2,
        ky = a.press ? Math.min(fr.h - 110, cy + R + 40) : cy, // (the keys of game mode stand under the middle of the view, clear of the crosshair that is there while flying; a chord, pressed with the view at rest, stands on the middle as before)
        flash = !!a.warn && Math.floor(ms / 400) % 2 === 0, // (Space flashes red while game mode has to be begun again)
        cap = (label: string, x: number, y: number, kw: number, down: boolean): string => {
          const red = flash && label === "Space", ok = isTicked(label); // (a key this flight has pressed: green with a check, `in_2897`)
          return `<g transform="translate(${f1(x)} ${f1(y + (down && !red ? 4 : 0))})"><rect width="${kw}" height="46" rx="9" fill="${red ? C.redSelected : ok ? C.greenSelected : down ? TEAL : C.paper}" stroke="${red ? C.red : ok ? C.green : TEAL}" stroke-width="2.5"/><text x="${kw / 2}" y="${arrowKey(label) ? 36 : 30}" text-anchor="middle" font-size="${arrowKey(label) ? 32 : 16}" font-weight="700" fill="${C.ink}" font-family="${FONT}">${red ? (a.press ? "Hold Space" : "Press Space") : label}</text>${ok ? tickMark(kw, 10) : ""}</g>`;
        };
      svg = row.map((kk, i) => cap(kk, x0 + i * (w + gap), ky - 24 - (bar ? 30 : 0), w, keyDown(bar ? i + 1 : i, keys.length, t, a.press))).join("") + (bar && keys[0] !== undefined ? cap(keys[0], cx - (3 * w + 2 * gap) / 2, ky - 24 + (row.length ? 30 : 0), 3 * w + 2 * gap, keyDown(0, keys.length, t, a.press)) + fingerOn(cx + 1.2 * w, ky - 24 + (row.length ? 30 : 0) + 22, keyDown(0, keys.length, t, a.press)) : "");
      break;
    }
  }
  if (hand.down && !wasDown) downAt = ms;
  wasDown = hand.down;
  if (hand.left) sideButton = false; // (the item is clicked with the pen's tip)
  hand.press = hand.down ? clamp((ms - downAt) / (fr.env === "touch" && (a.kind === "rightclick" || a.kind === "ring") ? 800 : 380)) : 1; // (the ring round a finger fills in 0.8 s: a long press)
  return svg + device(fr.env, a, hand, t);
}
