// The gesture shown on a tag's little stage (`dec_learn_guide`): a pointer that moves, the mouse beside it with the button that is down lit, and a small picture of what the gesture does, all drawn as one SVG each picture from a `Demo` (`interaction/guide/lessons.ts`) and the time.
// The ring is drawn from the real items of the ring (`interaction/control/pointer.ts`, through `ring()` of the host), so a tool that moves or is renamed moves in the demonstration too. Only the mouse is drawn so far; a trackpad's and a finger's `hand` are the next ones.
import { iconSvg, iconKey } from "./icons.ts";
import type { RingItem } from "./ring.ts";
import type { Button, Demo, KeyPress } from "../interaction/api.ts";
import { settings } from "../interaction/api.ts";
import { FONT, C } from "../shared/style.ts";
import { forDevice } from "../shared/words.ts";
import { PICTURES } from "./lessonpics.ts";
import { keyDid } from "../interaction/guide/said.ts";

const W = settings.learn.stagePx[0],
  H = settings.learn.stagePx[1],
  TEAL = settings.learn.teal,
  INK = C.ink, // (the app's ink on a pale stage)
  DIM = C.line,
  ON_BODY = C.onBright; // (the outlines of a body of a picture: a body stays light in both themes, so its edge stays dark)
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const ease = (x: number) => x * x * (3 - 2 * x);
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const f1 = (x: number) => Math.round(x * 10) / 10;

/** the keys of the picture that were pressed for real (`in_2897`): drawn green with a check, still in the picture so the rest are asked for; said by `learn.ts` each picture */
let ticked: ReadonlySet<string> = new Set();
export const setKeyTicks = (labels: readonly string[]): void => { if (labels.length !== ticked.size || labels.some((l) => !ticked.has(l))) ticked = new Set(labels); };
export const isTicked = (label: string): boolean => ticked.has(label);
/** a key cap drawn green with a check mark at its corner, for a key that was pressed */
export const tickMark = (w: number, r = 9): string => `<circle cx="${f1(w - 4)}" cy="4" r="${r}" fill="${C.green}" stroke="${C.paper}" stroke-width="1.5"/><path d="M${f1(w - 8)} 4 l3 3 l5.5 -6" fill="none" stroke="${C.onBright}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`;

export interface DemoHost {
  /** the items of the ring at a level (`root`, or a group's id), as the page's ring has them */
  ring(level: string): RingItem[];
}
function at(track: Demo["track"], t: number): [number, number] {
  for (let i = 1; i < track.length; i++) {
    const a = track[i - 1]!,
      b = track[i]!;
    if (t <= b[0]) return [lerp(a[1], b[1], ease(prog(t, a[0], b[0]))), lerp(a[2], b[2], ease(prog(t, a[0], b[0])))];
  }
  const l = track[track.length - 1]!;
  return [l[1], l[2]];
}
const held = (d: Demo, t: number): Button | null => d.hold?.find((h) => t >= h.from && t <= h.to)?.button ?? null;
const pulse = (ms: number) => 0.5 - 0.5 * Math.cos((2 * Math.PI * ms) / settings.learn.pulseMs);
const glow = (ms: number) => settings.learn.pulseLow + (settings.learn.pulseHigh - settings.learn.pulseLow) * pulse(ms);

const line = (x1: number, y1: number, x2: number, y2: number, o = "") => `<line x1="${f1(x1)}" y1="${f1(y1)}" x2="${f1(x2)}" y2="${f1(y2)}" stroke="${INK}" stroke-width="1.6" stroke-linecap="round" ${o}/>`;
const arrow = (x: number, y: number, dx: number, dy: number, len: number, col = INK, k = 1, width = 2.4) => {
  const ux = dx / Math.hypot(dx, dy),
    uy = dy / Math.hypot(dx, dy),
    tx = x + ux * len,
    ty = y + uy * len;
  return `<g stroke="${col}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="${k}"><line x1="${f1(x)}" y1="${f1(y)}" x2="${f1(tx)}" y2="${f1(ty)}"/><path d="M${f1(tx - ux * 7 - uy * 4.5)} ${f1(ty - uy * 7 + ux * 4.5)} L${f1(tx)} ${f1(ty)} L${f1(tx - ux * 7 + uy * 4.5)} ${f1(ty - uy * 7 - ux * 4.5)}"/></g>`;
};
/** An arrow that lies partly over a picture's body, which stays light in both themes: dark, with a light rim that shows it where it stands out over a dark stage. */
const bodyArrow = (x: number, y: number, dx: number, dy: number, len: number, k = 1) => `<g opacity="${k}">${arrow(x, y, dx, dy, len, C.demoBodyTop, 1, 5)}${arrow(x, y, dx, dy, len, ON_BODY)}</g>`;
const icon = (name: string, x: number, y: number, color: string) => `<g transform="translate(${f1(x - 7.5)} ${f1(y - 7.5)})" style="color:${color}">${iconSvg(name)}</g>`;

function cursor(x: number, y: number): string {
  return `<path transform="translate(${f1(x)} ${f1(y)})" d="M0 0 L0 15 L4 11.4 L6.8 17.6 L9.2 16.6 L6.4 10.6 L11.4 10.4 Z" fill="${C.paper}" stroke="${C.ink}" stroke-width="1" stroke-linejoin="round"/>`;
}
/** the mouse, bottom right, with the button that is down lit and the wheel's chevrons while it turns */
function mouse(b: Button | null, wheel: 0 | 1 | -1): string {
  const on = (k: Button) => (b === k ? TEAL : "none");
  return `<g transform="translate(${W - 34} ${H - 46})"><rect x="0" y="0" width="24" height="36" rx="11" fill="none" stroke="${INK}" stroke-opacity=".7" stroke-width="1.4"/>
    <path d="M11.4 .7V14H.7V11.4A10.7 10.7 0 0 1 11.4 .7Z" fill="${on("left")}"/><path d="M12.6 .7V14h10.7V11.4A10.7 10.7 0 0 0 12.6 .7Z" fill="${on("right")}"/>
    <line x1="0.7" y1="14" x2="23.3" y2="14" stroke="${INK}" stroke-opacity=".5"/>
    <rect x="10" y="3.6" width="4" height="8.4" rx="2" fill="${on("middle") === "none" ? (wheel ? TEAL : "none") : TEAL}" stroke="${INK}" stroke-opacity=".7"/>
    ${wheel ? `<path d="M12 ${wheel < 0 ? -3 : 41} l-4 ${wheel < 0 ? 4 : -4} M12 ${wheel < 0 ? -3 : 41} l4 ${wheel < 0 ? 4 : -4}" stroke="${TEAL}" stroke-width="2" stroke-linecap="round" fill="none"/>` : ""}</g>`;
}

// ---- the pictures ----
const CUBE: [number, number, number][] = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
  EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]] as const;
function cube(move: "orbit" | "pan" | "zoom", d: Demo, t: number): string {
  const h = d.hold?.[0],
    from = h ? at(d.track, h.from) : ([0, 0] as [number, number]),
    now = at(d.track, h ? Math.min(t, h.to) : t),
    dx = h && t >= h.from ? now[0] - from[0] : 0,
    dy = h && t >= h.from ? now[1] - from[1] : 0;
  let zoom = 0;
  for (const w of d.wheel ?? []) zoom += (d.wheelReversed ? 1 : -1) * w.dir * prog(t, w.from, w.to); // (the wheel turned round in Settings: the same notch zooms the other way)
  const yaw = 0.7 + (move === "orbit" ? dx * 0.03 : 0),
    pitch = clamp(-0.5 + (move === "orbit" ? dy * 0.02 : 0), -1.2, 1.2),
    S = 24 * (1 + (move === "zoom" ? 0.5 * zoom : 0)),
    cx = 100 + (move === "pan" ? dx : 0),
    cy = 62 + (move === "pan" ? dy : 0);
  const P = CUBE.map(([x, y, z]) => {
    const x1 = x * Math.cos(yaw) + z * Math.sin(yaw),
      z1 = -x * Math.sin(yaw) + z * Math.cos(yaw),
      y1 = y * Math.cos(pitch) - z1 * Math.sin(pitch);
    return [cx + x1 * S, cy + y1 * S] as const;
  });
  return `<g stroke="${INK}" stroke-width="1.6" stroke-linecap="round" opacity=".9">${EDGES.map(([a, b]) => line(P[a]![0], P[a]![1], P[b]![0], P[b]![1])).join("")}</g>`;
}
function panes(t: number, ms: number): string {
  const o = [130, 63],
    X = [26, 13],
    Y = [-26, 13],
    Z = [0, -30],
    q = (a: number[], b: number[], lo: number, hi: number) =>
      [[lo, lo], [hi, lo], [hi, hi], [lo, hi]].map(([i, j]) => `${f1(o[0]! + a[0]! * i! + b[0]! * j!)},${f1(o[1]! + a[1]! * i! + b[1]! * j!)}`).join(" ");
  const click = t > 0.5 ? 1 : 0;
  return `<g stroke="${DIM}" stroke-width="1.4">${line(o[0]!, o[1]!, o[0]! + X[0]! * 1.4, o[1]! + X[1]! * 1.4)}${line(o[0]!, o[1]!, o[0]! + Y[0]! * 1.4, o[1]! + Y[1]! * 1.4)}${line(o[0]!, o[1]!, o[0]!, o[1]! + Z[1]! * 1.3)}</g>
    <polygon points="${q(Y, Z, 0.3, 1)}" fill="${C.paper}" fill-opacity=".1" stroke="${DIM}"/><polygon points="${q(X, Z, 0.3, 1)}" fill="${C.paper}" fill-opacity=".1" stroke="${DIM}"/>
    <polygon points="${q(X, Y, 0.3, 1)}" fill="${TEAL}" fill-opacity="${click ? 0.8 : glow(ms)}" stroke="${TEAL}" stroke-width="1.6"/>`;
}
const BACK: RingItem = { id: "back", label: "Back", icon: "cross", enabled: true, why: null };
function ring(host: DemoHost, s: { level: string; pick?: string; open: number; then?: string }, t: number, ms: number): { svg: string; tip: [number, number] | null; /** where the first of two picks is */ first?: [number, number] } {
  const cx = 120,
    cy = 66,
    k = s.open > 0 ? ease(prog(t, s.open, s.open + 0.14)) : 1;
  if (k <= 0) return { svg: "", tip: null };
  const inner = s.then && t > 0.74 ? host.ring(s.level).find((i) => i.id === s.pick)?.children : undefined; // (the second pick of two: the ring the first one opened)
  const items = inner ?? host.ring(s.level),
    wanted = inner ? s.then : s.pick,
    slots = s.level === "root" && !inner ? items : [BACK, ...items],
    R = 44,
    pos = (i: number): [number, number] => {
      const a = -Math.PI / 2 + (i / slots.length) * Math.PI * 2;
      return [cx + Math.cos(a) * R * k, cy + Math.sin(a) * R * k];
    };
  let tip: [number, number] | null = null,
    out = "";
  slots.forEach((it, i) => {
    const [x, y] = pos(i),
      lit = it.id === wanted && t > (inner ? 0.8 : Math.max(0.25, s.open + 0.1));
    if (it.id === wanted) tip = pos(i);
    out += `<g opacity="${k}"><circle cx="${f1(x)}" cy="${f1(y)}" r="13" fill="${lit ? C.tealSelected : C.paper}" stroke="${lit ? TEAL : C.line}" stroke-width="${lit ? 2.2 : 1}" ${lit ? `style="filter:drop-shadow(0 0 ${f1(3 + 6 * pulse(ms))}px ${TEAL})"` : ""}/>${icon(iconKey(it.icon), x, y, C.ink)}</g>`;
  });
  if (!inner) return { svg: out, tip };
  const outer = host.ring(s.level), a = -Math.PI / 2 + (outer.findIndex((i) => i.id === s.pick) / outer.length) * Math.PI * 2;
  return { svg: out, tip, first: [cx + R * Math.cos(a), cy + R * Math.sin(a)] };
}
function circleScene(fill: boolean, d: Demo, t: number, ms: number, around = false): string {
  const grid = Array.from({ length: 6 }, (_, i) => Array.from({ length: 11 }, (_, j) => `<circle cx="${20 + j * 20}" cy="${16 + i * 20}" r="1" fill="${DIM}"/>`).join("")).join("");
  if (fill) {
    const sel = t > 0.55;
    return `${grid}<circle cx="120" cy="66" r="34" fill="${TEAL}" fill-opacity="${sel ? 0.75 : glow(ms)}" stroke="${INK}" stroke-width="1.8"/>`;
  }
  const c = around ? [120, 66] : [100, 66],
    cur = at(d.track, t),
    placed = t >= 0.28,
    done = t >= 0.7,
    r = done ? Math.abs(at(d.track, 0.68)[0] - c[0]!) : Math.abs(cur[0] - c[0]!);
  const outer = around ? `<circle cx="120" cy="66" r="52" fill="${C.pale}" stroke="${INK}" stroke-width="1.8"/>${t > 0.1 && t < 0.78 ? `<g stroke="${C.amber}" stroke-width="1.4" stroke-dasharray="5 4" opacity=".9"><line x1="58" y1="66" x2="182" y2="66"/><line x1="120" y1="4" x2="120" y2="128"/></g>` : ""}` : ""; // (a circle there already: the guide lines come as the pointer is on its middle, and the new circle is round the same point)
  return `${grid}${outer}${placed ? `<circle cx="${c[0]}" cy="${c[1]}" r="3" fill="${INK}"/>` : ""}${placed && !done ? line(c[0]!, c[1]!, cur[0], c[1]!, 'stroke-dasharray="3 3" opacity=".7"') : ""}${placed ? `<circle cx="${c[0]}" cy="${c[1]}" r="${f1(r)}" fill="none" stroke="${INK}" stroke-width="2"/>` : ""}`;
}
function cylinder(cx: number, cy: number, rx: number, h: number, wall: number, ms: number): string {
  const ry = 11;
  return `<path d="M${f1(cx - rx)} ${f1(cy)} V${f1(cy - h)} A${f1(rx)} ${ry} 0 0 0 ${f1(cx + rx)} ${f1(cy - h)} V${f1(cy)} A${f1(rx)} ${ry} 0 0 1 ${f1(cx - rx)} ${f1(cy)}Z" fill="${C.demoBody}" stroke="${ON_BODY}" stroke-width="1.4"/>
    <path d="M${f1(cx - rx)} ${f1(cy)} V${f1(cy - h)} A${f1(rx)} ${ry} 0 0 0 ${f1(cx + rx)} ${f1(cy - h)} V${f1(cy)} A${f1(rx)} ${ry} 0 0 1 ${f1(cx - rx)} ${f1(cy)}Z" fill="${TEAL}" fill-opacity="${f1(wall * glow(ms) * 1.2)}"/>
    <ellipse cx="${f1(cx)}" cy="${f1(cy - h)}" rx="${f1(rx)}" ry="${ry}" fill="${C.demoBodyTop}" stroke="${ON_BODY}" stroke-width="1.4"/>`;
}
function pull(what: "extrude" | "push" | "diameter" | "through" | "side" | "top", d: Demo, t: number, ms: number): { svg: string; tip: [number, number] | null } {
  const h0 = d.hold?.[d.hold.length - 1],
    p = h0 ? ease(prog(t, h0.from, h0.to)) : 0;
  if (what === "extrude") {
    const h = 50 * p,
      cx = 120,
      cy = 98,
      top = cy - h;
    return {
      svg: `${h > 1 ? cylinder(cx, cy, 34, h, 0, ms) : ""}<ellipse cx="${cx}" cy="${cy}" rx="34" ry="11" fill="${h > 1 ? "none" : TEAL}" fill-opacity="${h > 1 ? 0 : glow(ms)}" stroke="${h > 1 ? ON_BODY : INK}" stroke-width="1.8"/>${arrow(cx, top, 0, -1, 22, TEAL, t < 0.2 ? 0.4 + 0.6 * pulse(ms) : 1)}`,
      tip: [cx, top - 22],
    };
  }
  if (what === "push") {
    const cx = 120,
      cy = 98,
      top = cy - 50 + 34 * p;
    return { svg: `${cylinder(cx, cy, 34, cy - top, 0, ms)}${arrow(cx, top, 0, 1, 22, TEAL, t < 0.2 ? 0.4 + 0.6 * pulse(ms) : 1)}`, tip: [cx, top + 22] };
  }
  if (what === "diameter") {
    // the arrow is there from the start, on the side of the body, and is pulled out (the body grows) and a little back (`in_2902`: it was only drawn after the first click, so the pull was not seen)
    const out = ease(prog(t, 0.15, 0.5)),
      back = ease(prog(t, 0.55, 0.9)),
      rx = 30 + 18 * out - 8 * back,
      cx = 110,
      cy = 96,
      y = cy - 22;
    return { svg: `<ellipse cx="${cx}" cy="${cy}" rx="30" ry="9" fill="none" stroke="${C.line}" stroke-width="1.5" stroke-dasharray="3 4"/>${cylinder(cx, cy, rx, 44, 0.9, ms)}${arrow(cx + rx, y, 1, 0, 24, TEAL, 1)}`, tip: [cx + rx + 24, y] };
  }
  if (what === "side") {
    const clicked = t >= 0.5;
    return {
      svg: `${cylinder(110, 98, 34, 52, clicked ? 1.4 : 0.8, ms)}${clicked ? arrow(144, 72, 1, 0, 24, TEAL, 1) : ""}`,
      tip: null,
    };
  }
  if (what === "top") {
    const clicked = t >= 0.5;
    return {
      svg: `${cylinder(120, 98, 34, 52, 0.8, ms)}${clicked ? `<ellipse cx="120" cy="46" rx="34" ry="11" fill="${TEAL}" fill-opacity="0.45" stroke="${ON_BODY}" stroke-width="1.8"/>${arrow(120, 46, 0, -1, 24, TEAL, 1)}` : ""}`,
      tip: null,
    };
  }
  // through: a section of the body seen from the side, a circle on its top face, the arrow down into the body
  const xl = 76,
    xr = 164,
    yt = 44,
    yb = 100,
    y = lerp(yt, yb + 6, p);
  return {
    svg: `<rect x="${xl}" y="${yt}" width="${xr - xl}" height="${yb - yt}" fill="${C.demoBody}" stroke="${ON_BODY}" stroke-width="1.4"/>
      ${p > 0 ? `<rect x="106" y="${yt}" width="28" height="${f1(Math.min(yb, y) - yt)}" fill="${C.pale}"/>` : ""}
      <ellipse cx="120" cy="${yt}" rx="14" ry="4.5" fill="${p > 0 ? "none" : TEAL}" fill-opacity="${glow(ms)}" stroke="${ON_BODY}" stroke-width="1.8"/>
      ${arrow(120, y - 22, 0, 1, 26, TEAL, t < 0.2 ? 0.4 + 0.6 * pulse(ms) : 1)}`,
    tip: [120, y + 4],
  };
}
function rimScene(t: number, ms: number, way?: "pick" | "in" | "out", done?: boolean): { svg: string; tip: [number, number] | null } {
  const cornerX = 170,
    cornerY = 40;
  if (way === "pick") { // the click on the edge: the pointer goes to the corner of the body, presses, and the edge lights (`in_2906`: the picture of this step showed the round)
    const k = ease(prog(t, 0.1, 0.5)),
      lit = t >= 0.52,
      rp = prog(t, 0.5, 0.8),
      edge = `M${cornerX - 100} ${cornerY}H${cornerX}`;
    return {
      svg: `<path d="M70 110 V40 H${cornerX} V110Z" fill="${C.demoBody}" stroke="${ON_BODY}" stroke-width="1.5" stroke-linejoin="round"/>${lit ? `<path d="M${cornerX - 100} ${cornerY - 1}H${cornerX} V110" fill="none" stroke="${TEAL}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>` : `<path d="${edge}" stroke="${TEAL}" stroke-width="3" stroke-opacity="${f1(0.25 + 0.25 * pulse(ms))}" fill="none"/>`}${rp > 0 && rp < 1 ? `<circle cx="${cornerX - 30}" cy="${cornerY}" r="${f1(4 + 14 * rp)}" fill="none" stroke="${TEAL}" stroke-width="2" opacity="${f1(1 - rp)}"/>` : ""}`,
      tip: [lerp(200, cornerX - 30, k), lerp(90, cornerY, k)],
    };
  }
  const first = way === "out" ? 1 : 0, // (out: the round, in: the chamfer, none: the chamfer and then the round)
    a = done ? 1 : way ? ease(prog(t, 0.15, 0.85)) : ease(prog(t, 0.1, 0.45)) * (t < 0.5 ? 1 : 0),
    b = way ? a : ease(prog(t, 0.55, 0.9)),
    s = 26 * (way ? a : t < 0.5 ? a : b),
    fillet = way ? first === 1 : t >= 0.5,
    body = (cut: string) => `<path d="M70 110 V40 H${cornerX - s} ${cut} V110Z" fill="${C.demoBody}" stroke="${ON_BODY}" stroke-width="1.5" stroke-linejoin="round"/>`;
  const cut = s < 0.5 ? `L${cornerX} ${cornerY}` : fillet ? `A${f1(s)} ${f1(s)} 0 0 1 ${cornerX} ${f1(cornerY + s)}` : `L${cornerX} ${f1(cornerY + s)}`;
  const off = way ? (fillet ? 20 : -20) * a : t < 0.5 ? -a * 20 : b * 20,
    tip: [number, number] = [cornerX + (24 + off) * 0.707, cornerY - (24 + off) * 0.707];
  const edgeLit = t < 0.1 ? glow(ms) : 0,
    note = way ? `<text x="40" y="26" font-size="11" fill="${INK}" font-family="${FONT}">${way === "in" ? "in: chamfer" : "out: round"}</text>` : `<text x="40" y="26" font-size="11" fill="${INK}" font-family="${FONT}" opacity="${t < 0.5 ? 1 : 0.35}">in: chamfer</text><text x="40" y="40" font-size="11" fill="${INK}" font-family="${FONT}" opacity="${t >= 0.5 ? 1 : 0.35}">out: round</text>`;
  return {
    svg: `${body(cut)}${edgeLit && !done ? `<circle cx="${cornerX}" cy="${cornerY}" r="6" fill="${TEAL}" fill-opacity="${edgeLit + 0.2}"/>` : ""}${done ? "" : arrow(cornerX + 6 * 0.707 + off * 0.707, cornerY - 6 * 0.707 - off * 0.707, 0.707, -0.707, 18, TEAL, 1)}
      ${note}`,
    tip: done ? null : tip,
  };
}
/** the mover of a body (its straight arrows and the round icon on its orb) and the pointer clicking the icon: it goes lit and glows once pressed; nothing turns yet */
function orbIconScene(t: number, ms: number): string {
  const bx = 110, by = 66, pressed = t >= 0.5, lit = t < 0.5 ? 0.5 + 0.5 * pulse(ms) : 1;
  return `<polygon points="${[[-34, -22], [34, -22], [34, 22], [-34, 22]].map(([x, y]) => `${f1(bx + x!)},${f1(by + y!)}`).join(" ")}" fill="${C.demoBody}" stroke="${ON_BODY}" stroke-width="1.4"/>${bodyArrow(bx, by, 1, 0, 44, 0.5)}${bodyArrow(bx, by, -0.2, 1, 38, 0.5)}${bodyArrow(bx, by, 0, -1, 32, 0.5)}
    <circle cx="${bx}" cy="${by}" r="${pressed ? 14 : 13}" fill="${pressed ? TEAL : C.paper}" stroke="${TEAL}" stroke-width="2.2" opacity="${f1(lit)}"/><g style="color:${C.ink}">${icon("rotate", bx, by, C.ink)}</g>`;
}
/** a body whose side is clicked twice: the side lights at the first click, the whole body at the second (a double click picks the whole body) */
function pickBodyScene(t: number, ms: number): string {
  const cx = 110, cy = 98, rx = 34, h = 52, ry = 11,
    first = t >= 0.4, whole = t >= 0.54,
    ring = (from: number): string => { const k = prog(t, from, from + 0.2); return k > 0 && k < 1 ? `<circle cx="112" cy="84" r="${f1(4 + 14 * k)}" fill="none" stroke="${TEAL}" stroke-width="2" opacity="${f1(1 - k)}"/>` : ""; };
  const outline = `M${cx - rx} ${cy} V${cy - h} A${rx} ${ry} 0 0 1 ${cx + rx} ${cy - h} V${cy} A${rx} ${ry} 0 0 1 ${cx - rx} ${cy}Z`;
  return `${cylinder(cx, cy, rx, h, first && !whole ? 1.4 : t < 0.35 ? 0.8 : 0, ms)}${whole ? `<path d="${outline}" fill="${TEAL}" fill-opacity=".18" stroke="${TEAL}" stroke-width="3" stroke-linejoin="round"/><ellipse cx="${cx}" cy="${cy - h}" rx="${rx}" ry="${ry}" fill="${TEAL}" fill-opacity=".18" stroke="${TEAL}" stroke-width="2"/>` : ""}${ring(0.4)}${ring(0.54)}${t > 0.36 && t < 0.92 ? `<g transform="translate(112 22)"><rect x="-52" y="-14" width="104" height="26" rx="13" fill="${C.paper}" stroke="${TEAL}" stroke-width="2"/><text y="4" text-anchor="middle" font-size="13" font-weight="700" fill="${C.ink}" font-family="${FONT}">${forDevice("Double click")}</text></g>` : ""}`; // (the words of the gesture, as the picture over the model has them: two quick clicks)
}
function historyScene(t: number, ms: number): string {
  const open = t >= 0.5;
  return `<g><circle cx="26" cy="24" r="14" fill="${C.paper}" stroke="${C.line}"/><g style="color:${C.ink}">${icon("history", 26, 24, C.ink)}</g>
    ${!open && t > 0.1 ? `<circle cx="26" cy="24" r="17" fill="none" stroke="${TEAL}" stroke-width="2.4" opacity="${f1(glow(ms) + 0.2)}"/>` : ""}</g>
    ${open ? `<g><rect x="10" y="44" width="124" height="76" rx="9" fill="${C.paper}"/>${[["Sketch", 63], ["Extrude", 85], ["Round", 107]].map(([n, y]) => `<text x="22" y="${y as number}" font-size="11" fill="${C.ink}" font-family="${FONT}" font-weight="${n === "Extrude" ? 700 : 400}">${n}</text>`).join("")}</g>` : ""}`;
}
const GRID = Array.from({ length: 6 }, (_, i) => Array.from({ length: 11 }, (_, j) => `<circle cx="${20 + j * 20}" cy="${16 + i * 20}" r="1" fill="${DIM}"/>`).join("")).join("");
/** the sketch bar's round buttons and Exit sketch; the one the step is about is lit, pressed and changes what is seen (the body cut open, the plane turned square) */
function barScene(s: { button: "cut" | "offset" | "normalTo"; on: boolean }, t: number, ms: number): { svg: string; tip: [number, number] } {
  const pressed = t >= 0.5,
    state = s.on !== pressed, // (what the button says after the press)
    at: Record<string, number> = { cut: 46, offset: 78, normalTo: 110 },
    bx = at[s.button]!,
    btn = (name: string, x: number, key: string) => {
      const mine = key === s.button,
        lit = mine && state,
        down = mine && t > 0.5 && t < 0.62;
      return `<circle cx="${x}" cy="108" r="13" fill="${down || lit ? C.tealSelected : C.paper}" stroke="${mine && t < 0.5 ? TEAL : lit ? TEAL : C.line}" stroke-width="${mine && t < 0.5 ? f1(1.4 + 1.8 * pulse(ms)) : 1}"/>${icon(name, x, 108, lit ? C.tealStrong : INK)}`;
    };
  let pic = "";
  if (s.button === "cut") {
    const cx = 120, cy = 66, rx = 30, h = 34;
    pic = cylinder(cx, cy, rx, h, 0, ms) + (state ? `<path d="M${cx - rx} ${cy} V${cy - h} A${rx} 11 0 0 1 ${cx} ${cy - h - 11} V${cy + 11} A${rx} 11 0 0 1 ${cx - rx} ${cy}Z" fill="${C.pale}" stroke="${ON_BODY}" stroke-width="1.4"/><circle cx="${cx}" cy="${cy - h / 2}" r="7" fill="none" stroke="${TEAL}" stroke-width="1.8" opacity="0.85"/>` : "");
  } else if (s.button === "offset") {
    const cx = 120, cy = 66, rx = 30, h = 34;
    pic = cylinder(cx, cy, rx, h, 0, ms) + (state ? `<ellipse cx="${cx}" cy="${cy - h - 16}" rx="${rx + 14}" ry="14" fill="${C.pale}" fill-opacity="0.6" stroke="${TEAL}" stroke-width="1.4"/>` : "");
  } else {
    const k = state ? ease(prog(t, 0.55, 0.85)) : 1 - ease(prog(t, 0.55, 0.85)), // (the plane's four corners, from a slanted view to a square one)
      sq = (a: [number, number], b: [number, number]): string => `${f1(lerp(a[0], b[0], k))},${f1(lerp(a[1], b[1], k))}`;
    pic = `<polygon points="${sq([62, 40], [90, 20])} ${sq([180, 30], [150, 20])} ${sq([196, 76], [150, 76])} ${sq([76, 84], [90, 76])}" fill="${C.pale}" stroke="${INK}" stroke-width="1.4"/><circle cx="${f1(lerp(128, 120, k))}" cy="${f1(lerp(58, 48, k))}" r="${f1(lerp(18, 18, k))}" fill="none" stroke="${INK}" stroke-width="1.6"/>`;
  }
  return {
    svg: `${pic}<rect x="22" y="90" width="196" height="36" rx="18" fill="${C.paper}" stroke="${C.line}"/>${btn("section", 46, "cut")}${btn("offsetplane", 78, "offset")}${btn("normalTo", 110, "normalTo")}<rect x="144" y="96" width="66" height="24" rx="12" fill="${C.pale}" stroke="${C.line}"/><text x="177" y="112" text-anchor="middle" font-size="10.5" font-weight="600" fill="${INK}" font-family="${FONT}">Exit sketch</text>`,
    tip: [bx, 108],
  };
}
/** two circles of the sketch with what the step does to them */
function pairScene(what: "offer" | "pick" | "choose" | "line", t: number, ms: number): { svg: string; tip: [number, number] } {
  const ring = (x: number, y: number, r: number, on: boolean) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" fill="none" stroke="${on ? TEAL : INK}" stroke-width="${on ? 2.6 : 1.8}"/>`,
    bubble = (x: number, y: number, w: number, label: string, down: boolean) => `<g opacity="${f1(down ? 0.6 : 1)}"><rect x="${x - w / 2}" y="${y - 10}" width="${w}" height="20" rx="10" fill="${C.amberRing}" stroke="${C.amber}" stroke-width="${f1(1.2 + (t < 0.45 ? 1.6 * pulse(ms) : 0))}"/>${label ? `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${C.ink}" font-family="${FONT}">${label}</text>` : `<circle cx="${x}" cy="${y}" r="5" fill="none" stroke="${C.ink}" stroke-width="1.4"/><circle cx="${x}" cy="${y}" r="2" fill="${C.ink}"/>`}</g>`;
  if (what === "offer") { // the amber icon beside the circles, clicked: they are concentric, the icon goes
    const done = t >= 0.5;
    return { svg: `${GRID}${ring(120, 66, 34, false)}${ring(120, 66, 18, false)}${done ? `<circle cx="120" cy="66" r="2.6" fill="${TEAL}"/>` : bubble(172, 36, 20, "", t > 0.45)}`, tip: [172, 36] };
  }
  if (what === "pick") { // the bigger circle clicked, the smaller one Shift-clicked
    const second = t >= 0.58,
      tip: [number, number] = second ? [lerp(74, 152, 1) , 72] : [74, 66],
      k = ease(prog(t, 0.4, 0.55));
    return { svg: `${GRID}${ring(108, 66, 34, t >= 0.28)}${ring(136, 72, 16, second)}${t >= 0.4 ? `<g transform="translate(20 100)"><rect width="46" height="20" rx="6" fill="${C.paper}" stroke="${TEAL}" stroke-width="1.6"/><text x="23" y="14" text-anchor="middle" font-size="11" font-weight="700" fill="${C.ink}" font-family="${FONT}">Shift</text></g>` : ""}`, tip: [lerp(74, tip[0], k), lerp(66, tip[1], k)] };
  }
  if (what === "choose") { // the Concentric entry of the list, clicked: the smaller circle slides to the middle of the bigger
    const k = ease(prog(t, 0.55, 0.85));
    return { svg: `${GRID}${ring(108, 66, 34, true)}${ring(lerp(136, 108, k), lerp(72, 66, k), 16, true)}${t < 0.62 ? bubble(176, 30, 76, "Concentric", t > 0.45) : ""}`, tip: [176, 30] };
  }
  // line: the bigger circle's line clicked, its diameter appears in a box
  const hit = t >= 0.5;
  return { svg: `${GRID}${ring(120, 66, 34, hit)}${ring(120, 66, 18, false)}${hit ? `<g><rect x="150" y="14" width="64" height="24" rx="12" fill="${C.paper}" stroke="${C.line}"/><text x="182" y="30" text-anchor="middle" font-size="12" font-weight="700" fill="${C.ink}" font-family="${FONT}">Ø 68</text></g>` : ""}`, tip: [154, 66] };
}
/** the History list's three buttons: Sketches pressed, the sketches listed */
function tabsScene(t: number, ms: number, pressed: "Sketches" | "Bodies"): { svg: string; tip: [number, number] } {
  const open = t >= 0.5,
    tabs = ["History", "Sketches", "Bodies"],
    tab = (n: string, i: number) => {
      const lit = open ? n === pressed : n === "History",
        mine = n === pressed && t < 0.5;
      return `<rect x="${24 + i * 64}" y="24" width="60" height="26" rx="8" fill="${lit ? C.tealSelected : C.pale}" stroke="${mine ? TEAL : lit ? TEAL : C.line}" stroke-width="${mine ? f1(1 + 1.8 * pulse(ms)) : 1}"/><text x="${54 + i * 64}" y="41" text-anchor="middle" font-size="11" font-weight="600" fill="${C.ink}" font-family="${FONT}">${n}</text>`;
    };
  return { svg: `<rect x="14" y="12" width="212" height="112" rx="10" fill="${C.paper}"/>${tabs.map(tab).join("")}${open ? `<rect x="24" y="64" width="192" height="30" rx="8" fill="${C.pale}" stroke="${C.line}"/><text x="36" y="83" font-size="11" fill="${C.ink}" font-family="${FONT}">${pressed === "Bodies" ? "Body 1" : "Sketch 1"}</text>` : [["Sketch", 72], ["Extrude", 94], ["Round", 116]].map(([n, y]) => `<text x="36" y="${y as number}" font-size="11" fill="${C.ink}" font-family="${FONT}">${n}</text>`).join("")}`, tip: [pressed === "Bodies" ? 182 : 118, 37] };
}
function exitScene(t: number, ms: number): string {
  const down = t > 0.5 && t < 0.62;
  return `<rect x="60" y="86" width="120" height="30" rx="15" fill="${down ? C.tealSelected : C.pale}" stroke="${t < 0.5 ? TEAL : C.line}" stroke-width="${t < 0.5 ? f1(1.4 + 1.8 * pulse(ms)) : 1}"/><text x="120" y="106" text-anchor="middle" font-size="13" font-weight="600" fill="${C.ink}" font-family="${FONT}">Exit sketch</text>`;
}
/** the Sketches list with one sketch's row: the icon the step is about (the eye, or the pencil) lights and is pressed; the pencil's press marks the row open, the eye's shows the sketch (`in_3045`: the eye's steps drew the pencil) */
function sketchRowScene(t: number, ms: number, what: "eye" | "pencil", body = false, off = false): string {
  const opened = t >= 0.5,
    at = what === "eye" ? 150 : 174,
    lit = (name: "eye" | "eyeOff" | "pencil", x: number, on: boolean) => icon(name, x, 71, on ? TEAL : INK);
  return `<rect x="40" y="26" width="160" height="78" rx="10" fill="${C.paper}"/><text x="54" y="46" font-size="12" font-weight="700" fill="${C.ink}" font-family="${FONT}">${body ? "Bodies" : "Sketches"}</text>
    <rect x="48" y="56" width="144" height="30" rx="8" fill="${opened && what === "pencil" ? C.tealHover : C.pale}" stroke="${opened && what === "pencil" ? TEAL : C.line}"/>
    <text x="58" y="75" font-size="11" fill="${C.ink}" font-family="${FONT}">${body ? "Body 1" : "Sketch 1"}</text>${opened && what === "pencil" ? `<text x="108" y="75" font-size="10" fill="${TEAL}" font-family="${FONT}" font-weight="700">open</text>` : ""}
    ${t < 0.45 ? `<circle cx="${at}" cy="71" r="12" fill="none" stroke="${TEAL}" stroke-width="2.2" opacity="${f1(glow(ms) + 0.2)}"/>` : ""}${lit(what === "eye" && opened !== off ? "eyeOff" : "eye", 150, what === "eye" && opened)}${lit("pencil", 174, what === "pencil" && opened)}`;
}
/** a name in the history, double-clicked: it becomes a box with the new name typed in */
function renameScene(t: number, ms: number): string {
  const edit = t >= 0.5,
    typed = t >= 0.7 ? "Bracket" : t >= 0.6 ? "Brac" : "";
  return `<rect x="50" y="34" width="140" height="64" rx="10" fill="${C.paper}"/><text x="62" y="54" font-size="12" font-weight="700" fill="${C.ink}" font-family="${FONT}">Sketch</text>
    ${edit ? `<rect x="58" y="62" width="124" height="24" rx="6" fill="${C.paper}" stroke="${TEAL}" stroke-width="1.6"/><text x="68" y="78" font-size="12" fill="${C.ink}" font-family="${FONT}">${typed}${Math.floor(ms / 400) % 2 ? "|" : ""}</text>`
      : `<rect x="58" y="62" width="124" height="24" rx="6" fill="${C.pale}" stroke="${t < 0.45 ? TEAL : C.line}" stroke-width="${t < 0.45 ? f1(1 + 1.6 * pulse(ms)) : 1}"/><text x="68" y="78" font-size="12" fill="${C.ink}" font-family="${FONT}">Sketch 1</text>`}`;
}
/** a diameter's number with the lock beside it: the lock is pressed and closes */
function lockScene(t: number, ms: number): string {
  const closed = t >= 0.5;
  return `<rect x="56" y="54" width="128" height="32" rx="16" fill="${C.paper}" stroke="${C.line}"/><text x="76" y="75" font-size="13" font-weight="700" fill="${C.ink}" font-family="${FONT}">Ø 30</text>
    ${t < 0.45 ? `<circle cx="150" cy="70" r="13" fill="none" stroke="${TEAL}" stroke-width="2.2" opacity="${f1(glow(ms) + 0.2)}"/>` : ""}${icon(closed ? "lock" : "unlock", 150, 70, closed ? TEAL : INK)}`;
}
function pillScene(t: number, ms: number): string {
  const edit = t >= 0.5 && t < 0.9,
    typed = t >= 0.66,
    val = t >= 0.9 ? "30" : typed ? "30" : "20";
  return `<rect x="62" y="30" width="116" height="72" rx="10" fill="${C.paper}"/><text x="74" y="52" font-size="12" font-weight="700" fill="${C.ink}" font-family="${FONT}">Sketch</text>
    <rect x="72" y="62" width="96" height="24" rx="12" fill="${edit ? C.tealHover : C.paper}" stroke="${t < 0.45 ? TEAL : C.line}" stroke-width="${t < 0.45 ? f1(1 + 1.6 * pulse(ms)) : 1}"/>
    <text x="84" y="78" font-size="11" fill="${C.ink}" opacity=".65" font-family="${FONT}">Diameter</text><text x="140" y="78" font-size="12" font-weight="700" fill="${C.ink}" font-family="${FONT}">${val}${edit && Math.floor(ms / 400) % 2 ? "|" : ""}</text>`;
}
/** whether key `i` of `n` is down at `t` of the loop, by how the picture's keys are pressed (`KeyPress`, `interaction/guide/lessons.ts`): a chord goes down and up together; a held first key stays down while the others take turns; `turns` has every key take its turn; `released` is a key down, then let go */
export function keyDown(i: number, n: number, t: number, press?: KeyPress): boolean {
  const turn = (j: number, m: number): boolean => { const each = 0.7 / Math.max(1, m), from = 0.15 + each * j; return t > from && t < from + each * 0.8; };
  if (press === "held") return i === 0 ? t > 0.08 && t < 0.94 : turn(i - 1, n - 1);
  if (press === "turns") return turn(i, n);
  if (press === "released") return t < 0.45;
  return t > 0.25 && t < 0.7;
}
/** the first key of a held or released picture is a long bar under the others (the Space bar under W A S D) */
export const keyBar = (press?: KeyPress): boolean => press === "held" || press === "released";
/** A pointing hand in outline, black on white (`in_3144`): a long index finger out, three knuckles curled beside it, the thumb out to the left and a cuff below. The tip of the finger is at (0, 0). Drawn at `size` times its own measure. */
export const pointingHand = (size: number): string => {
  const ink = `fill="${C.paper}" stroke="${C.ink}" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="round"`;
  return `<g transform="scale(${size})"><path d="M-5 5 a5 5 0 0 1 10 0 V27 C5 20 14 20 14 27 C14 23 23 23 23 29 C23 25 31 26 31 33 V39 C31 45 27 47 26 52 H-3 C-8 46 -13 42 -18 34 C-20 29 -15 27 -11 30 L-5 35 Z" ${ink}/><path d="M5 27 V33 M14 27 V34 M23 29 V35" ${ink}/><path d="M-4 52 H27 V61 H-4 Z" ${ink}/></g>`;
};
/** a finger on a key (`in_2902`, `in_2906`; a hand in black and white, `in_2928`): the hand comes in slanted from below with its index finger on the key, and a ring spreads under the tip where it presses; lifted it hangs a little above with the ring gone */
function finger(x: number, y: number, down: boolean): string {
  const dy = down ? 0 : 14;
  return `<g transform="translate(${f1(x)} ${f1(y)})">${down ? `<ellipse rx="22" ry="8" fill="${TEAL}" fill-opacity=".18" stroke="${TEAL}" stroke-width="1.5"/>` : ""}<g transform="translate(0 ${f1(dy - 2)}) rotate(-20)">${pointingHand(0.95)}</g></g>`;
}
/** whether the Space bar's finger is down at `t`: on it while it is held, and lifting off it when it is let go (`released`) */
const fingerDown = (t: number, press?: KeyPress): boolean => (press === "released" ? t < 0.45 : keyDown(0, 1, t, "held"));
/** Turning the view in game mode (`in_2766`, `in_2902`): at the top a crosshair with a pointer sweeping across it (a mouse), under it the four arrow keys that turn the view too, each green with a check once pressed, and the Space bar held with a finger on it. */
function lookScene(t: number, press: KeyPress | undefined, warn: boolean, pointer: boolean): string {
  const turn = Math.sin(t * Math.PI * 2),
    cx = W / 2,
    cy = pointer ? 18 : 18,
    px = cx + 40 * turn,
    py = cy - 6 * Math.cos(t * Math.PI * 2),
    ring = `<circle cx="${cx}" cy="${cy}" r="10" fill="none" stroke="${INK}" stroke-width="1.5"/><path d="M${cx - 16} ${cy}h8M${cx + 8} ${cy}h8M${cx} ${cy - 16}v8M${cx} ${cy + 8}v8" stroke="${INK}" stroke-width="1.5" stroke-linecap="round"/>`,
    track = `<path d="M${cx - 42} ${cy + 14}h84" stroke="${TEAL}" stroke-width="2" stroke-dasharray="3 5" stroke-linecap="round"/>`,
    n = ARROW_CAPS.length,
    kw = 46,
    gap = 8,
    x0 = cx - (n * kw + (n - 1) * gap) / 2,
    y0 = pointer ? 38 : 20,
    each = 0.7 / n,
    caps = ARROW_CAPS.map((label, i) => {
      const down = t > 0.15 + each * i && t < 0.15 + each * (i + 0.8), ok = isTicked(label), x = x0 + i * (kw + gap);
      return `<g transform="translate(${f1(x)} ${f1(y0 + (down ? 3 : 0))})"><rect width="${kw}" height="40" rx="8" fill="${ok ? C.greenSelected : down ? TEAL : C.paper}" stroke="${ok ? C.green : down ? TEAL : C.line}" stroke-width="2"/><text x="${kw / 2}" y="30" text-anchor="middle" font-size="26" font-weight="700" fill="${C.ink}" font-family="${FONT}">${label}</text>${ok ? tickMark(kw, 7) : ""}</g>`;
    }).join(""),
    by = pointer ? 90 : 76,
    down = keyDown(0, 1, t, "held"),
    bar = press === "held" ? `${spaceBar(down, warn, by, 28)}${warn ? "" : finger(W / 2 + 56, by + 10, down)}` : "";
  return `${pointer ? `${ring}${track}${cursor(px, py)}` : ""}${caps}${bar}`;
}
/** the labels of the arrow keys of the look step's picture, in the order of the flight's `arrows` (`flight.ts`) */
const ARROW_CAPS: readonly string[] = ["←", "↑", "↓", "→"];
/** the long Space bar, down or up, and red while it is let go too soon */
function spaceBar(down: boolean, warn: boolean, y = 90, h = 30): string {
  const col = warn ? C.red : down ? TEAL : C.line;
  return `<g transform="translate(${f1(W / 2 - 75)} ${y + (down || warn ? 4 : 0)})"><rect width="150" height="${h}" rx="8" fill="${warn ? C.redSelected : down ? TEAL : C.paper}" stroke="${col}" stroke-width="2"/><text x="75" y="${h / 2 + 5}" text-anchor="middle" font-size="13" font-weight="700" fill="${INK}">${warn ? "Hold Down" : "Space"}</text></g>`;
}
function keysScene(keys: readonly string[], t: number, ms: number, press?: KeyPress, warn = false): string {
  const bar = keyBar(press),
    row = bar ? keys.slice(1) : keys,
    n = row.length,
    gap = 14,
    kw = Math.min(56, (W - 16 - (n - 1) * gap) / Math.max(1, n)), // (as many keys as the stage is wide: four letters and their gaps are wider than it at the usual size)
    x0 = W / 2 - (n * kw + (n - 1) * gap) / 2,
    chord = press === undefined,
    y0 = bar ? (n ? 26 : 46) : 42,
    flash = warn && Math.floor(ms / 400) % 2 === 0, // (the Space bar flashes red: let go too soon, or game mode has to begin again)
    cap = (label: string, x: number, y: number, w: number, h: number, down: boolean): string => {
      const red = flash && label === "Space", ok = isTicked(label);
      return `<g transform="translate(${f1(x)} ${f1(y + (down && !red ? 4 : 0))})"><rect width="${f1(w)}" height="${h}" rx="8" fill="${red ? C.redSelected : ok ? C.greenSelected : down ? TEAL : C.paper}" stroke="${red ? C.red : ok ? C.green : down ? TEAL : C.line}" stroke-width="2"/><text x="${f1(w / 2)}" y="${h / 2 + 6}" text-anchor="middle" font-size="14" font-weight="700" fill="${C.ink}" font-family="${FONT}">${label}</text>${ok ? tickMark(w, 8) : ""}</g>`;
    },
    anyDown = keys.some((_, i) => keyDown(i, keys.length, t, press)),
    did = chord ? keyDid(keys, settings.input) : null; // (the icon of what the keys do, undo or redo, as they are set; any other key has none)
  return `${row.map((k, i) => `${cap(k, x0 + i * (kw + gap), y0, kw, 40, keyDown(bar ? i + 1 : i, keys.length, t, press))}${chord && i < n - 1 ? `<text x="${f1(x0 + i * (kw + gap) + kw + gap / 2)}" y="68" text-anchor="middle" font-size="13" fill="${INK}">+</text>` : ""}`).join("")}
    ${bar && keys[0] !== undefined ? (flash ? spaceBar(false, true, n ? y0 + 54 : y0, 34) : `${cap(keys[0], W / 2 - 75, n ? y0 + 54 : y0, 150, 34, fingerDown(t, press))}${finger(W / 2 + 56, (n ? y0 + 54 : y0) + (fingerDown(t, press) ? 10 : 8), fingerDown(t, press))}`) : ""}
    ${did && anyDown ? icon(did, 120, 106, INK) : ""}`;
}
function moverScene(what: "one" | "several" | "turn", d: Demo, t: number, ms: number): { svg: string; tip: [number, number] | null } {
  const second = what === "one" && t >= 0.55,
    p1 = ease(prog(t, 0.1, 0.4)),
    p2 = ease(prog(t, 0.65, 0.95)),
    turn = what === "turn" ? ease(prog(t, 0.15, 0.8)) : 0;
  let ox = 0,
    oy = 0;
  if (what === "one") {
    ox = second ? 40 * (1 - 0) + 24 * p2 : 40 * p1;
    oy = second ? 20 * p2 : 0;
  }
  const bx = 90 + ox,
    by = 66 + oy,
    ang = turn * 0.9,
    c = Math.cos(ang),
    s = Math.sin(ang),
    box = [[-22, -14], [22, -14], [22, 14], [-22, 14]].map(([x, y]) => `${f1(bx + x! * c - y! * s)},${f1(by + x! * s + y! * c)}`).join(" ");
  const moveArrow = (dx: number, dy: number, len: number, on: boolean, k: number) => (on ? arrow(bx, by, dx, dy, len, TEAL, k) : bodyArrow(bx, by, dx, dy, len, k)),
    pul = t < 0.1 || (second && t < 0.65) ? 0.5 + 0.5 * pulse(ms) : 1;
  let svg = `<polygon points="${box}" fill="${C.demoBody}" stroke="${ON_BODY}" stroke-width="1.4"/>`;
  let tip: [number, number] | null = null;
  if (what === "turn") {
    svg += `<path d="M${f1(bx + 36)} ${f1(by - 30)} A46 22 0 0 1 ${f1(bx + 20)} ${f1(by + 26)}" fill="none" stroke="${TEAL}" stroke-width="2.6" stroke-linecap="round" opacity="${f1(t < 0.15 ? 0.4 + 0.6 * pulse(ms) : 1)}"/>` + arrow(bx + 20, by + 26, -0.4, 1, 1, TEAL, 1);
    tip = [bx + 36 + 4 * turn, by - 30 + 40 * turn];
  } else {
    svg += `${moveArrow(1, 0, 40, !second, pul)}${moveArrow(-0.2, 1, 36, second, second ? pul : 1)}${bodyArrow(bx, by, 0, -1, 30, 0.5)}`;
    tip = second ? [bx + 36, by + 36] : [bx + 40, by];
    if (second) svg += `<g transform="translate(14 14)"><rect width="46" height="22" rx="6" fill="${C.paper}" stroke="${TEAL}" stroke-width="1.6"/><text x="23" y="15" text-anchor="middle" font-size="11" font-weight="700" fill="${C.ink}" font-family="${FONT}">Shift</text></g>`;
  }
  return { svg, tip };
}

/** the hand that opens the circle menu without a mouse: a finger pressed and held (a ring fills round it), a pen with its side button pressed, or a trackpad clicked with two fingers */
function handScene(hand: "trackpad" | "touch" | "pen", [x, y]: [number, number], b: Button | null, d: Demo, t: number): string {
  if (hand === "touch") {
    const h = d.hold?.[0],
      held = b === "right" && h ? prog(t, h.from, h.to) : 0;
    return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${b ? 9 : 7}" fill="${TEAL}" fill-opacity="${b ? 0.6 : 0.3}" stroke="${TEAL}" stroke-width="2"/>${held ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="15" fill="none" stroke="${TEAL}" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="${f1(2 * Math.PI * 15 * held)} 999" transform="rotate(-90 ${f1(x)} ${f1(y)})"/>` : ""}`;
  }
  if (hand === "pen") {
    const side = b === "right";
    return `<g transform="translate(${f1(x)} ${f1(y)})"><path d="M0 0 L16 -46" stroke="${INK}" stroke-width="8" stroke-linecap="round"/><path d="M0 0 L16 -46" stroke="${C.paper}" stroke-width="5" stroke-linecap="round"/><rect x="7.6" y="-28" width="5" height="12" rx="2.5" transform="rotate(19 10 -22)" fill="${side ? TEAL : C.paper}" stroke="${side ? TEAL : INK}" stroke-width="1.2"/>${b ? `<circle r="6" fill="none" stroke="${TEAL}" stroke-width="2"/>` : ""}</g>`;
  }
  const spot = (dx: number): string => `<circle cx="${dx}" cy="14" r="${b ? 5 : 4}" fill="${TEAL}" fill-opacity="${b ? 0.9 : 0.35}" stroke="${TEAL}"/>`;
  return `${cursor(x, y)}<g transform="translate(${W - 58} ${H - 40})"><rect width="50" height="32" rx="7" fill="none" stroke="${INK}" stroke-opacity=".7" stroke-width="1.4"/><path d="M0 25H50M25 25V32" stroke="${INK}" stroke-opacity=".5"/>${b === "left" ? spot(25) : spot(18) + spot(32)}</g>`;
}

/** a chapter's own picture and the hand on it: it comes to the place and presses (or drags), and what the lesson makes is shown; a press on an empty spot goes to the lower left */
function lessonScene(s: { pic: string; act: "click" | "dblclick" | "drag" | "menu" | "apply" }, d: Demo, t: number): { svg: string; tip: [number, number] } {
  const pic = PICTURES[s.pic],
    empty = s.act === "menu" || s.act === "apply",
    at: readonly [number, number] = empty ? [22, 116] : pic?.at ?? [120, 66],
    h = d.hold?.[0],
    drag = s.act === "drag" && h !== undefined,
    start = h?.from ?? 0.5,
    k = ease(prog(t, 0.08, Math.max(0.2, start - 0.04))),
    moved = drag ? ease(prog(t, h.from, h.to)) : 0,
    to = pic?.to ?? [at[0], at[1] - 40],
    tip: [number, number] = [lerp(lerp(60, at[0], k), to[0], moved), lerp(lerp(112, at[1], k), to[1], moved)],
    p = drag ? moved : s.act === "menu" ? 0 : s.act === "apply" ? 1 : ease(prog(t, (d.hold?.[d.hold.length - 1]?.to ?? 0.6), 0.8));
  return { svg: pic?.draw(p) ?? "", tip };
}

/** the picture of a demonstration at `ms` of its loop */
export function drawDemo(host: DemoHost, d: Demo, ms: number, warn = false): string {
  const t = (ms % settings.learn.demoMs) / settings.learn.demoMs,
    s = d.scene;
  let body = "",
    tip: [number, number] | null = null,
    ringTip: [number, number] | null = null,
    ringFirst: [number, number] | undefined;
  switch (s.kind) {
    case "lesson": {
      const r = lessonScene(s, d, t);
      body = r.svg;
      tip = r.tip;
      break;
    }
    case "cube":
      body = cube(s.move, d, t);
      break;
    case "panes":
      body = panes(t, ms);
      break;
    case "ring": {
      const r = ring(host, s, t, ms);
      body = r.svg;
      ringTip = r.tip;
      ringFirst = r.first;
      break;
    }
    case "circle":
      body = circleScene(!!s.fill, d, t, ms, !!s.around);
      break;
    case "pull": {
      const r = pull(s.what, d, t, ms);
      body = r.svg;
      tip = s.what === "extrude" || s.what === "push" || s.what === "through" || s.what === "diameter" ? r.tip : null;
      break;
    }
    case "pickBody":
      body = pickBodyScene(t, ms);
      break;
    case "orbIcon":
      body = orbIconScene(t, ms);
      break;
    case "rim": {
      const r = rimScene(t, ms, s.way, s.done);
      body = r.svg;
      tip = t >= 0.1 ? r.tip : null;
      break;
    }
    case "history":
      body = historyScene(t, ms);
      break;
    case "exit":
      body = exitScene(t, ms);
      break;
    case "bar": {
      const r = barScene(s, t, ms);
      body = r.svg;
      tip = t >= 0.1 ? r.tip : null;
      break;
    }
    case "pair": {
      const r = pairScene(s.what, t, ms);
      body = r.svg;
      tip = t >= 0.1 ? r.tip : null;
      break;
    }
    case "tabs": {
      const r = tabsScene(t, ms, s.tab ?? "Sketches");
      body = r.svg;
      tip = t >= 0.1 ? r.tip : null;
      break;
    }
    case "sketchRow":
      body = sketchRowScene(t, ms, s.what ?? "pencil", s.body, s.off);
      break;
    case "rename":
      body = renameScene(t, ms);
      break;
    case "lock":
      body = lockScene(t, ms);
      break;
    case "pill":
      body = pillScene(t, ms);
      break;
    case "keys":
      body = s.look ? lookScene(t, s.press, warn, true) : s.keys.includes("↑") && s.press === "held" ? lookScene(t, s.press, warn, false) : keysScene(s.keys, t, ms, s.press, warn);
      break;
    case "mover": {
      const r = moverScene(s.what, d, t, ms);
      body = r.svg;
      tip = t >= 0.1 ? r.tip : null;
      break;
    }
  }
  const b = held(d, t),
    wheel = d.wheel?.find((w) => t >= w.from && t <= w.to)?.dir ?? 0;
  let pos = at(d.track, t);
  if (tip) pos = tip;
  if (ringTip && ringFirst) { // (the second pick of two: from the item just clicked to the next one)
    const k = ease(prog(t, 0.74, 0.83));
    pos = [lerp(ringFirst[0], ringTip[0], k), lerp(ringFirst[1], ringTip[1], k)];
  } else if (ringTip) {
    const k = ease(prog(t, 0.36, 0.6)); // (the pointer goes to the item that is to be pressed)
    pos = [lerp(pos[0], ringTip[0], k), lerp(pos[1], ringTip[1], k)];
  }
  // a press shows a ripple where the pointer is (the first moments of it)
  const press = d.hold?.find((h) => t >= h.from && t < h.from + 0.1),
    k = press ? (t - press.from) / 0.1 : 0,
    ripple = press ? `<circle cx="${f1(pos[0])}" cy="${f1(pos[1])}" r="${f1(3 + 16 * k)}" fill="none" stroke="${TEAL}" stroke-width="2" opacity="${f1(1 - k)}"/>` : "";
  const showMouse = !d.noMouse && (d.hold !== undefined || d.wheel !== undefined),
    hand = s.kind === "ring" ? s.hand : undefined;
  if (hand) return `${body}${ripple}${handScene(hand, pos, b, d, t)}`;
  const caps = (d.mods ?? []).map((m, i) => `<g transform="translate(${8 + i * 46} ${H - 32})"><rect width="42" height="24" rx="6" fill="${TEAL}"/><text x="21" y="17" text-anchor="middle" font-size="12" font-weight="700" fill="${C.ink}" font-family="${FONT}">${m}</text></g>`).join("");
  return `${body}${ripple}${caps}${showMouse ? mouse(b, wheel as 0 | 1 | -1) : ""}${s.kind === "keys" ? "" : cursor(pos[0], pos[1])}`;
}
