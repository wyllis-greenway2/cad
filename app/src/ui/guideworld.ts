// The gesture shown in the world itself (`dec_learn_guide`): a ghost pointer, a trail and arrows drawn over the real model and the real parts, in step with the lesson, instead of on the little stage of the tag (`ui/guidedemo.ts`, which stays as the other way).
// `learn.ts` says where things are on the screen this picture (`WorldFrame`); this draws one SVG from that and the time. It is the mouse that is drawn so far: a pointer, with the button that is down named in the caption.
import { settings, type Env, type WorldAnim } from "../interaction/api.ts";
import type { Shape } from "./guide.ts";

type P2 = readonly [number, number];
export interface WorldFrame {
  /** what is in the hand: the little picture of it beside the gesture is drawn for this */ env: Env;
  /** the diameter of the circle that is drawn, in mm (its number is shown as the app's own number bubble) */ circleMm: number;
  /** the size of the page */ w: number;
  h: number;
  /** where the model is on the screen (its middle) */ center: P2;
  /** about how big it is, px (the gesture is drawn at that size) */ size: number;
  /** a circle lying on the plane that is on, as it looks from here (a drawing is shown on it); null: out of sight */ circle: readonly P2[] | null;
  /** the real parts the lesson points at, when it has found them */ shapes: readonly Shape[];
}
const BLUE = settings.learn.blue,
  clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x)),
  prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a)),
  ease = (x: number) => x * x * (3 - 2 * x),
  lerp = (a: number, b: number, k: number) => a + (b - a) * k,
  f1 = (x: number) => Math.round(x * 10) / 10;

const cursor = (x: number, y: number, down: boolean): string =>
  `<g transform="translate(${f1(x)} ${f1(y)}) scale(${down ? 0.92 : 1})"><path d="M0 0 L0 17 L4.6 12.8 L7.8 20 L10.6 18.8 L7.4 11.8 L13 11.6 Z" fill="#fff" stroke="#111" stroke-width="1.1" stroke-linejoin="round"/></g>`;
const ripple = (x: number, y: number, k: number, right = false): string =>
  k > 0 && k < 1 ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(6 + 26 * k)}" fill="none" stroke="${right ? "#ffd166" : BLUE}" stroke-width="3" opacity="${f1(1 - k)}"/>` : "";
const caption = (x: number, y: number, text: string): string =>
  text
    ? `<g transform="translate(${f1(x)} ${f1(y)})"><rect x="-6" y="-14" width="${f1(text.length * 6.6 + 12)}" height="22" rx="11" fill="#fff" stroke="#cfd0d4"/><text x="0" y="1" font-size="12" fill="#2b2b2d" font-family="system-ui,sans-serif">${text}</text></g>`
    : "";
const trail = (pts: readonly P2[]): string =>
  pts.length > 1 ? `<path d="M${pts.map((p) => `${f1(p[0])} ${f1(p[1])}`).join("L")}" fill="none" stroke="${BLUE}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".55"/>` : "";
const head = (a: P2, b: P2): string => {
  const d = Math.atan2(b[1] - a[1], b[0] - a[0]),
    s = 11;
  return `<path d="M${f1(b[0] - Math.cos(d - 0.5) * s)} ${f1(b[1] - Math.sin(d - 0.5) * s)} L${f1(b[0])} ${f1(b[1])} L${f1(b[0] - Math.cos(d + 0.5) * s)} ${f1(b[1] - Math.sin(d + 0.5) * s)}" fill="none" stroke="${BLUE}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`;
};
/** the middle of what the lesson points at, or null */
function aim(shapes: readonly Shape[]): P2 | null {
  const pts: P2[] = [];
  for (const s of shapes) {
    if (s.kind === "rect") pts.push([s.x + s.w / 2, s.y + s.h / 2]);
    else if (s.kind === "dot") pts.push([s.x, s.y]);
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

const INK = "#2b2b2d", // (the app's sketch ink: `theme.sketch.dot` and the pencil of the axes)
  NOTE = "#55575c"; // (`theme.sketch.note`: the lines that go with a mark)
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
const SK = settings.theme.sketch;

/** the app's own number bubble (`bubbleCss` in `ui/look.ts`: a white pill with a thin grey edge), in SVG */
const bubble = (x: number, y: number, text: string): string =>
  `<g transform="translate(${f1(x)} ${f1(y)})"><rect x="0" y="-13" width="${f1(text.length * 7.4 + 16)}" height="26" rx="13" fill="#fff" stroke="${SK.bubbleBorder}"/><text x="8" y="5" font-size="12.5" font-weight="600" fill="${SK.bubbleInk}" font-family="system-ui,sans-serif">${text}</text></g>`;

type Hand = { at: P2; /** the button or finger is down */ down: boolean; /** how far a drag or slide has gone (0 to 1) */ k: number };
/** the little picture of what is in the hand, drawn in the world beside the gesture: a mouse with the button that is down lit, or a trackpad with the fingers on it */
function device(env: Env, a: WorldAnim, h: Hand, t: number): string {
  const [x, y] = h.at,
    ink = `stroke="${INK}" stroke-width="1.8"`;
  if (a.kind === "keys") return "";
  if (env === "trackpad") {
    const two = a.kind === "pan" || a.kind === "zoom" || a.kind === "rightclick",
      pinch = a.kind === "zoom",
      slide = a.kind === "pan" ? h.k : a.kind === "orbit" || a.kind === "pull" ? h.k : 0,
      gap = pinch ? lerp(26, 8, 0.5 + 0.5 * Math.cos(t * Math.PI * 2)) : 10,
      fx = 36 + (a.kind === "pan" || a.kind === "orbit" || a.kind === "pull" ? lerp(-10, 10, slide) : 0),
      fy = 26 + (a.kind === "pan" ? lerp(8, -8, slide) : 0),
      dots = two ? (pinch ? [[fx - gap / 2, fy - gap / 3], [fx + gap / 2, fy + gap / 3]] : [[fx - gap / 2, fy], [fx + gap / 2, fy]]) : [[fx, fy]];
    return `<g transform="translate(${f1(x)} ${f1(y)})"><rect x="0" y="0" width="72" height="52" rx="9" fill="#fff" ${ink}/>${dots.map(([dx, dy]) => `<circle cx="${f1(dx!)}" cy="${f1(dy!)}" r="7" fill="${BLUE}" fill-opacity="${h.down || pinch || a.kind === "pan" ? 0.9 : 0.35}" stroke="${BLUE}"/>`).join("")}${h.down && (a.kind === "click" || a.kind === "circle" || a.kind === "rightclick") ? `<circle cx="${f1(dots[0]![0]!)}" cy="${f1(dots[0]![1]!)}" r="13" fill="none" stroke="${BLUE}" stroke-width="2"/>` : ""}</g>`;
  }
  // a mouse
  const btn = a.kind === "pan" ? "middle" : a.kind === "rightclick" ? "right" : "left",
    lit = (b: string) => (h.down && btn === b ? BLUE : "#fff"),
    wheel = a.kind === "zoom";
  return `<g transform="translate(${f1(x)} ${f1(y)})"><rect x="0" y="0" width="38" height="58" rx="19" fill="#fff" ${ink}/>
    <path d="M18.4 1V22H1V19A18 18 0 0 1 18.4 1Z" fill="${lit("left")}" stroke="${INK}" stroke-width="1.2"/><path d="M19.6 1V22H37V19A18 18 0 0 0 19.6 1Z" fill="${lit("right")}" stroke="${INK}" stroke-width="1.2"/>
    <rect x="15.5" y="6" width="7" height="13" rx="3.5" fill="${wheel || (h.down && btn === "middle") ? BLUE : "#fff"}" stroke="${INK}" stroke-width="1.2"/>
    ${wheel ? `<path d="M19 -6 l-5 6 M19 -6 l5 6 M19 64 l-5 -6 M19 64 l5 -6" stroke="${BLUE}" stroke-width="2.4" stroke-linecap="round" opacity="${f1(0.5 + 0.5 * Math.sin(t * Math.PI * 4))}"/>` : ""}</g>`;
}

/** the picture at `ms` of its loop (the same length as the stage's) */
export function drawWorld(a: WorldAnim, fr: WorldFrame, ms: number): string {
  const t = (ms % settings.learn.demoMs) / settings.learn.demoMs,
    [cx, cy] = fr.center,
    R = clamp(fr.size * 0.5, 70, 180);
  let svg = "",
    hand: Hand = { at: [cx + R * 0.9, cy - R * 0.9], down: false, k: 0 };
  switch (a.kind) {
    case "orbit": {
      const k = ease(prog(t, 0.15, 0.8)),
        ang = (k: number) => lerp(Math.PI * 1.2, Math.PI * 1.8, k),
        at = (k: number): P2 => [cx + Math.cos(ang(k)) * R, cy + Math.sin(ang(k)) * R * 0.45],
        n = Math.max(2, Math.round(k * 24)),
        pts = Array.from({ length: n }, (_, i) => at((i / Math.max(1, n - 1)) * k)),
        p = at(k);
      svg = `${trail(pts)}${k > 0.05 ? head(pts[pts.length - 2]!, p) : ""}${ripple(...at(0), prog(t, 0.05, 0.15))}${cursor(p[0], p[1], t > 0.1 && t < 0.85)}${caption(cx - R, cy + R * 0.75, a.label ?? "")}`;
      hand = { at: [cx + R * 0.9, cy - R * 0.2], down: t > 0.1 && t < 0.85, k };
      break;
    }
    case "pan": {
      const k = ease(prog(t, 0.15, 0.8)),
        from: P2 = [cx - R * 0.6, cy + R * 0.2],
        to: P2 = [cx + R * 0.6, cy - R * 0.2],
        p: P2 = [lerp(from[0], to[0], k), lerp(from[1], to[1], k)];
      svg = `${trail([from, p])}${k > 0.05 ? head(from, p) : ""}${ripple(from[0], from[1], prog(t, 0.05, 0.15))}${cursor(p[0], p[1], t > 0.1 && t < 0.85)}${caption(cx - R, cy + R * 0.7, a.label ?? "")}`;
      hand = { at: [cx + R * 0.9, cy - R * 0.2], down: t > 0.1 && t < 0.85, k };
      break;
    }
    case "zoom": {
      const k = 0.5 - 0.5 * Math.cos(t * Math.PI * 2),
        r1 = R * 0.75,
        r = lerp(r1, R * 0.35, k),
        arrows = [0, 1, 2, 3].map((i) => {
          const d = (i * Math.PI) / 2 + Math.PI / 4,
            out: P2 = [cx + Math.cos(d) * r1, cy + Math.sin(d) * r1],
            inn: P2 = [cx + Math.cos(d) * r, cy + Math.sin(d) * r];
          return `<path d="M${f1(out[0])} ${f1(out[1])}L${f1(inn[0])} ${f1(inn[1])}" stroke="${BLUE}" stroke-width="5" stroke-linecap="round" stroke-opacity=".7"/>${head(out, inn)}`;
        });
      svg = `${arrows.join("")}${cursor(cx + 4, cy + 4, false)}${caption(cx - R, cy + R * 0.95, a.label ?? "")}`;
      hand = { at: [cx + R * 1.0, cy - R * 0.3], down: false, k };
      break;
    }
    case "click":
    case "rightclick": {
      const to = aim(fr.shapes) ?? [cx, cy],
        from: P2 = [to[0] - 90, to[1] + 70],
        k = ease(prog(t, 0.1, 0.5)),
        p: P2 = [lerp(from[0], to[0], k), lerp(from[1], to[1], k)],
        down = t > 0.55 && t < 0.66;
      svg = `${ripple(to[0], to[1], prog(t, 0.55, 0.8), a.kind === "rightclick")}${cursor(p[0], p[1], down)}${caption(to[0] + 22, to[1] + 34, a.label ?? "")}`;
      hand = { at: [clamp(to[0] + 60, 10, fr.w - 90), clamp(to[1] - 100, 60, fr.h - 100)], down, k };
      break;
    }
    case "circle": {
      // drawn as the app's own circle tool draws it: a charcoal line, a dark dot at the middle, a thin dashed radius, and the diameter in the app's number bubble
      const c = fr.circle;
      if (!c) {
        svg = caption(cx - R, cy, a.label ?? "");
        break;
      }
      const mid = aim([{ kind: "poly", pts: [c as P2[]] }])!,
        k = ease(prog(t, 0.3, 0.8)),
        shown = c.slice(0, Math.max(2, Math.round(k * c.length))),
        rim = shown[shown.length - 1]!,
        into = ease(prog(t, 0.05, 0.25)),
        p: P2 = t < 0.25 ? [lerp(mid[0] - 80, mid[0], into), lerp(mid[1] + 60, mid[1], into)] : t < 0.8 ? [c[Math.min(c.length - 1, Math.round(k * (c.length - 1)))]![0], c[Math.min(c.length - 1, Math.round(k * (c.length - 1)))]![1]] : rim,
        placed = t >= 0.28,
        done = t >= 0.8,
        r0 = c[0]!,
        down = (t > 0.25 && t < 0.35) || (t > 0.78 && t < 0.88);
      svg = `${placed ? `<circle cx="${f1(mid[0])}" cy="${f1(mid[1])}" r="3.5" fill="${SK.dot ? hex(SK.dot) : INK}"/>` : ""}${placed && !done ? `<line x1="${f1(mid[0])}" y1="${f1(mid[1])}" x2="${f1(p[0])}" y2="${f1(p[1])}" stroke="${NOTE}" stroke-width="1.4" stroke-dasharray="4 4"/>` : ""}<path d="M${shown.map((q) => `${f1(q[0])} ${f1(q[1])}`).join("L")}" fill="${done ? INK : "none"}" fill-opacity="${settings.theme.sketchFillOpacity}" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>${placed ? bubble(mid[0] + Math.hypot(r0[0] - mid[0], r0[1] - mid[1]) * 0.15, mid[1] - 10, `Ø ${f1(fr.circleMm * k)}`) : ""}${ripple(mid[0], mid[1], prog(t, 0.26, 0.4))}${cursor(p[0], p[1], down)}${caption(mid[0] + 24, mid[1] + 56, a.label ?? "")}`;
      hand = { at: [clamp(mid[0] + 90, 10, fr.w - 90), clamp(mid[1] - 130, 60, fr.h - 100)], down, k };
      break;
    }
    case "pull": {
      const ln = firstLine(fr.shapes),
        base = aim(fr.shapes) ?? [cx, cy],
        tip: P2 = ln ? ln[ln.length - 1]! : base,
        prev: P2 = ln ? ln[Math.max(0, ln.length - 2)]! : [tip[0] - 30, tip[1] + 30],
        d = Math.hypot(tip[0] - prev[0], tip[1] - prev[1]) || 1,
        u: P2 = [(tip[0] - prev[0]) / d, (tip[1] - prev[1]) / d],
        k = ease(prog(t, 0.25, 0.75)),
        to: P2 = [tip[0] + u[0] * 90, tip[1] + u[1] * 90],
        p: P2 = [lerp(tip[0], to[0], k), lerp(tip[1], to[1], k)],
        down = t > 0.2 && t < 0.8;
      svg = `${ripple(tip[0], tip[1], prog(t, 0.15, 0.3))}${trail([tip, p])}${k > 0.05 ? head(tip, p) : ""}${cursor(p[0] + 2, p[1] + 2, down)}${caption(tip[0] + 24, tip[1] + 40, a.label ?? "")}`;
      hand = { at: [clamp(tip[0] + 70, 10, fr.w - 90), clamp(tip[1] - 120, 60, fr.h - 100)], down, k };
      break;
    }
    case "keys": {
      const keys = a.keys ?? [],
        down = t > 0.25 && t < 0.7,
        w = 66,
        x0 = cx - (keys.length * w + (keys.length - 1) * 14) / 2;
      svg = keys
        .map((kk, i) => `<g transform="translate(${f1(x0 + i * (w + 14))} ${f1(cy - 24 + (down ? 4 : 0))})"><rect width="${w}" height="46" rx="9" fill="${down ? BLUE : "#fff"}" stroke="${BLUE}" stroke-width="2.5"/><text x="${w / 2}" y="30" text-anchor="middle" font-size="16" font-weight="700" fill="${down ? "#06312f" : "#34363b"}" font-family="system-ui,sans-serif">${kk}</text></g>`)
        .join("");
      break;
    }
  }
  return svg + device(fr.env, a, hand, t);
}
