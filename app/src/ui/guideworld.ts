// The gesture shown in the world itself (`dec_learn_guide`): a ghost pointer, a trail and arrows drawn over the real model and the real parts, in step with the lesson, instead of on the little stage of the tag (`ui/guidedemo.ts`, which stays as the other way).
// `learn.ts` says where things are on the screen this picture (`WorldFrame`); this draws one SVG from that and the time. It is the mouse that is drawn so far: a pointer, with the button that is down named in the caption.
import { settings, type WorldAnim } from "../interaction/api.ts";
import type { Shape } from "./guide.ts";

type P2 = readonly [number, number];
export interface WorldFrame {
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
    ? `<g transform="translate(${f1(x)} ${f1(y)})"><rect x="-6" y="-14" width="${f1(text.length * 6.6 + 12)}" height="22" rx="11" fill="rgba(32,34,38,.92)"/><text x="0" y="1" font-size="12" fill="#fff" font-family="system-ui,sans-serif">${text}</text></g>`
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

/** the picture at `ms` of its loop (the same length as the stage's) */
export function drawWorld(a: WorldAnim, fr: WorldFrame, ms: number): string {
  const t = (ms % settings.learn.demoMs) / settings.learn.demoMs,
    [cx, cy] = fr.center,
    R = clamp(fr.size * 0.5, 70, 180);
  switch (a.kind) {
    case "orbit": {
      const k = ease(prog(t, 0.15, 0.8)),
        ang = (k: number) => lerp(Math.PI * 1.2, Math.PI * 1.8, k),
        at = (k: number): P2 => [cx + Math.cos(ang(k)) * R, cy + Math.sin(ang(k)) * R * 0.45],
        pts = Array.from({ length: Math.max(2, Math.round(k * 24)) }, (_, i) => at((i / Math.max(1, Math.round(k * 24) - 1)) * k)),
        p = at(k);
      return `${trail(pts)}${k > 0.05 ? head(pts[pts.length - 2]!, p) : ""}${ripple(...at(0), prog(t, 0.05, 0.15))}${cursor(p[0], p[1], t > 0.1 && t < 0.85)}${caption(cx - R, cy + R * 0.75, a.label ?? "")}`;
    }
    case "pan": {
      const k = ease(prog(t, 0.15, 0.8)),
        from: P2 = [cx - R * 0.6, cy + R * 0.2],
        to: P2 = [cx + R * 0.6, cy - R * 0.2],
        p: P2 = [lerp(from[0], to[0], k), lerp(from[1], to[1], k)];
      return `${trail([from, p])}${k > 0.05 ? head(from, p) : ""}${ripple(from[0], from[1], prog(t, 0.05, 0.15))}${cursor(p[0], p[1], t > 0.1 && t < 0.85)}${caption(cx - R, cy + R * 0.7, a.label ?? "")}`;
    }
    case "zoom": {
      const k = 0.5 - 0.5 * Math.cos(t * Math.PI * 2), // in, then out
        r0 = R * 0.35,
        r1 = R * 0.75,
        r = lerp(r1, r0, k),
        arrows = [0, 1, 2, 3].map((i) => {
          const d = (i * Math.PI) / 2 + Math.PI / 4,
            out: P2 = [cx + Math.cos(d) * r1, cy + Math.sin(d) * r1],
            inn: P2 = [cx + Math.cos(d) * r, cy + Math.sin(d) * r];
          return `<path d="M${f1(out[0])} ${f1(out[1])}L${f1(inn[0])} ${f1(inn[1])}" stroke="${BLUE}" stroke-width="5" stroke-linecap="round" stroke-opacity=".7"/>${head(out, inn)}`;
        });
      return `${arrows.join("")}${cursor(cx + 4, cy + 4, false)}${caption(cx - R, cy + R * 0.95, a.label ?? "")}`;
    }
    case "click":
    case "rightclick": {
      const to = aim(fr.shapes) ?? [cx, cy],
        from: P2 = [to[0] - 90, to[1] + 70],
        k = ease(prog(t, 0.1, 0.5)),
        p: P2 = [lerp(from[0], to[0], k), lerp(from[1], to[1], k)];
      return `${ripple(to[0], to[1], prog(t, 0.55, 0.8), a.kind === "rightclick")}${cursor(p[0], p[1], t > 0.55 && t < 0.62)}${caption(to[0] + 22, to[1] + 34, a.label ?? "")}`;
    }
    case "circle": {
      const c = fr.circle;
      if (!c) return caption(cx - R, cy, a.label ?? "");
      const mid = aim([{ kind: "poly", pts: [c as P2[]] }])!,
        n = c.length,
        k = ease(prog(t, 0.3, 0.8)),
        shown = c.slice(0, Math.max(2, Math.round(k * n))),
        rim = shown[shown.length - 1]!,
        p: P2 = t < 0.25 ? [lerp(mid[0] - 80, mid[0], ease(prog(t, 0.05, 0.25))), lerp(mid[1] + 60, mid[1], ease(prog(t, 0.05, 0.25)))] : rim;
      return `<circle cx="${f1(mid[0])}" cy="${f1(mid[1])}" r="4" fill="${BLUE}" opacity="${t > 0.28 ? 1 : 0}"/>${trail(shown)}${ripple(mid[0], mid[1], prog(t, 0.26, 0.4))}${cursor(p[0], p[1], t < 0.35)}${caption(mid[0] + 24, mid[1] + 40, a.label ?? "")}`;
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
        p: P2 = [lerp(tip[0], to[0], k), lerp(tip[1], to[1], k)];
      return `${ripple(tip[0], tip[1], prog(t, 0.15, 0.3))}${trail([tip, p])}${k > 0.05 ? head(tip, p) : ""}${cursor(p[0] + 2, p[1] + 2, t > 0.2 && t < 0.8)}${caption(tip[0] + 24, tip[1] + 40, a.label ?? "")}`;
    }
    case "keys": {
      const keys = a.keys ?? [],
        down = t > 0.25 && t < 0.7,
        w = 66,
        x0 = cx - (keys.length * w + (keys.length - 1) * 14) / 2;
      return keys
        .map((kk, i) => `<g transform="translate(${f1(x0 + i * (w + 14))} ${f1(cy - 24 + (down ? 4 : 0))})"><rect width="${w}" height="46" rx="9" fill="${down ? "#3b5fa8" : "#fff"}" stroke="${BLUE}" stroke-width="2.5"/><text x="${w / 2}" y="30" text-anchor="middle" font-size="16" font-weight="700" fill="${down ? "#fff" : "#34363b"}" font-family="system-ui,sans-serif">${kk}</text></g>`)
        .join("");
    }
  }
}
