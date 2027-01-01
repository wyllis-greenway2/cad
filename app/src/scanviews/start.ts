// The wiring of Views to 3D model (`dec_scan_views`): the one thing the app calls. It may use every layer, as `main.ts` does.
import { typedLength, lengthTypedText, unitName } from "../shared/units.ts";
import { t } from "../shared/i18n.ts";
import { webFiles } from "../platform/web-files.ts";
import { readPhoto, type Photo } from "../platform/photo.ts";
import type { Session } from "../interaction/session.ts";
import { scene as sceneOf } from "../interaction/session.ts";
import { putScan } from "../interaction/scanstep.ts";
import { packScan, unpackScan, bytesOfDataUrl, newScanId } from "../compiler/scansaved.ts";
import { keepScan, thumbOf } from "../platform/scan-shelf.ts";
import { stlBytes } from "../compiler/stl.ts";
import { objectIn, drawingIn, flatGround, nearOf, type Shape, type Pixels, type Heights } from "./compiler/cut.ts";
import type { Job, Made, View } from "./compiler/solid.ts";
import type { Reply } from "./worker.ts";
import { WHOLE, LEVEL, linedUp, turnedSize, turnedDepth, within, standOf, placeOn, onStand, withoutStub, type Crop, type Stand, type Lines } from "./compiler/setup.ts";
import { autoLines, type Seen } from "./compiler/autolines.ts";
import { createLineUp } from "./ui/lineup.ts";
import { createCropBox } from "./ui/cropbox.ts";
import { createViewsPanel, WHICH, type Which, type Slot } from "./ui/viewspanel.ts";
import { USUAL_TOOL, type Tool } from "./ui/brushrows.ts";
import { retouched, seenFrom, outOf, pick, type Mark, type Ridge, type Spot, type V3, type Mesh, type Box } from "./compiler/retouch.ts";
import type { TrialPart } from "../ui/view/trial.ts";

/** What the tool needs of the app. */
export interface ScanViewsHost {
  session(): Session; made(session: Session): void;
  /** the solid drawn in the world view in place of the model; null gives the model back */ show(part: TrialPart | null): void;
  /** the view comes to a part of this radius round this point, from the front or from the side named */ lookAt(at: [number, number, number], radius: number, from?: "front" | "back" | "left" | "right" | "top" | "bottom"): void;
  /** where on the page a point of the world is */ project(p: [number, number, number]): [number, number];
  /** the line of sight under a place on the page */ ray(x: number, y: number): { o: readonly [number, number, number]; d: readonly [number, number, number] };
  wait(label: string): () => void;
  /** the corners of the part shown are moved (while a stroke is made) */ move(positions: Float32Array): void;
  /** Impression's brush ring and pointer, and its drawing of a picture's strokes over the surface (`main.ts` lends them) */
  paintBrush(say: { at(x: number, y: number): Touch | null; rim(touch: Touch): [number, number][]; trail(): [number, number][]; begin(): void; dab(touch: Touch): void; end(): void }): { set(on: boolean): void };
  lineMarks(): { show(data: Drawn): void; hide(): void };
  /** the thin dark strokes of an object in a picture, their points in shares of its box */
  lines(picture: Pixels, box: [number, number, number, number]): Stroke[];
  /** the surface Impression would make of this object of a picture, with its knobs (`main.ts` lends it) */
  impress(picture: Pixels, shape: Shape, depth: Depth, knobs: Knobs): Heights;
  /** the depth model's reading of a whole picture, quick (enough to cut the object out) or sharpened (for the model made) (`main.ts` lends
   *  Scan to Impression's); null: it could not run */
  depth(picture: Pixels, sharp: boolean): Promise<{ data: Float32Array; w: number; h: number } | null>;
}

type Depth = { data: Float32Array; w: number; h: number };
/** A place on the solid under the pointer, and the brush's radius there in millimetres. */
export interface Touch { spot: Spot; r: number }
export interface Stroke { points: [number, number][]; push: number; width: number; gone: boolean }
interface Drawn {
  strokes: ({ places: V3[]; changed: boolean; out: V3 } | null)[];
  chosen: number; mm(by: number): number; words(mm: number): string; choose(stroke: number): void; pulled(stroke: number, by: number): void;
}
/** One of a picture's strokes the person has pushed, pulled or removed: `push` and `width` in shares of the model's height. */
interface LineEdit { face: Which; points: [number, number][]; push: number; width: number; gone: boolean }
/** Impression's knobs: how much fine detail of the picture's light, how many times as deep the relief within each area, how much all is
 *  smoothed, how deep the thin dark lines are cut. */
export interface Knobs { fine: number; boost: number; smooth: number; carved: number }
interface Held {
  photo: Photo; tolerance: number; shape: Shape | null;
  /** the shape as it was cut, and what `tidy` last made `shape` from */ whole?: Shape | null; tidied?: [Shape, Shape | null];
  /** how the person set it up: turned (degrees, clockwise), what is kept of it, and the picture as turned */ turn: number; crop: Crop; shown: Photo;
  /** a line drawing: cut by its outline, and no depth is read */ drawing?: boolean;
  /** the depth model's quick reading of the whole picture; undefined: not read yet; null: could not be */ depth?: Depth | null;
  /** its sharpened reading, made when a model is */ fine?: Depth | null;
  /** what is made of the shape and the reading, until either changes, or a knob */ surface?: { near: Float32Array; knobs: string; relief: Heights } | null;
}
/** The scan as its step keeps it (`dec_scan_reopen`). The depth is not kept: it is read again. */
interface Saved { v: 1; method: "views"; id?: string; views: Partial<Record<Which, { photo: string; tolerance: number; turn?: number; crop?: Crop }>>; set: Settings; /** brush strokes, their lengths in shares of the height */ marks?: Mark[]; edits?: LineEdit[] }
interface Settings extends Knobs { height: number; /** below 0: not set by the person */ round: number; /** how deep the surface detail stands, mm */ deep: number; flip: boolean; /** level lines of the front and side pictures */ lines: Lines }
const USUAL: Settings = { height: 200, round: -1, flip: false, deep: 20, fine: 0.2, boost: 1, smooth: 0.1, carved: 0, lines: LEVEL };

export function createScanViews(host: ScanViewsHost): { open(): void; close(): void; edit(stepId: string): Promise<void>; again(scan: string): Promise<void>; drop(file: File): void; frame(): void; box(): { lo: [number, number, number]; hi: [number, number, number] } | null; readonly active: boolean } {
  let active = false;
  const held: Record<Which, Held | null> = { front: null, side: null, back: null, other: null, top: null, bottom: null };
  const set: Settings = { ...USUAL };
  let part: (TrialPart & { made: Made }) | null = null, trouble: string | null = null;
  /** what the person has done on the solid: brush strokes and line edits, in shares of its height */
  let marks: Mark[] = [], edits: LineEdit[] = [];
  const tool: Tool = { ...USUAL_TOOL };
  /** editing lines: whether it is on, the face whose lines are shown, the one chosen there, and the width new edits take (mm) */
  let editing = false, face: Which | null = null, chosenLine = -1, lineWidth = 3;
  /** the step opened again, what was there before it, and whether anything has been changed since */
  let redoing: string | null = null, parked: { held: typeof held; set: typeof set; marks: Mark[]; edits: LineEdit[] } | null = null, changed = false;
  /** the name in "Your scans" of the scan opened again */
  let scanId: string | null = null;
  /** the list's name for the pictures in hand once they have made a model: the same one until another front picture is given, so closing and making again keeps one entry */
  let draftId: string | null = null;
  /** setting the pictures up, and the one worked on */
  let setup = true, chosen: Which | null = null;
  /** the pictures as they stand in the world, built again when one changes */
  let sheets: { key: string; part: TrialPart } | null = null;
  const box = createCropBox(document.body), lineUp = createLineUp(document.body);
  /** the lines belong to the front and side pictures as they are cut: another picture, turn or crop starts them again */
  const relevel = (which: Which): void => { if (which === "front" || which === "side") set.lines = LEVEL; };
  /** a view's object as pixels, for setting the lines */
  function seenAs(h: Held): Seen {
    const [bx, by, w, height] = h.shape!.box, canvas = document.createElement("canvas");
    canvas.width = w; canvas.height = height;
    const g = canvas.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(h.shown.picture, bx, by, w, height, 0, 0, w, height);
    return { rgba: g.getImageData(0, 0, w, height).data, mask: h.shape!.mask, w, h: height };
  }
  /** Lines nobody has set yet (`LEVEL` itself) are set from what the front and side pictures show. */
  function autoLevel(): void {
    const { front, side } = held;
    if (set.lines === LEVEL && front?.shape && side?.shape) set.lines = autoLines(seenAs(front), seenAs(side));
  }
  /** each photo as it was written into a step, so that it is not compressed again and again */
  const urls = new WeakMap<Photo, string>();
  /** counts up at each change: an answer for an older one is not taken */
  let job = 0, sent = 0, worker: Worker | null = null, done: (() => void) | null = null, reading: Promise<unknown> = Promise.resolve();

  /** A picture dropped or uploaded takes the first empty place. */
  function addOne(file: File): void {
    const which = WHICH.find((w) => !held[w]);
    if (which) void file.arrayBuffer().then((b) => take(which, new Uint8Array(b)));
  }

  const panel = createViewsPanel(document.body, {
    choose: (which) => void webFiles.pick("image/*").then((file) => (file ? take(which, file.bytes) : undefined)),
    upload: (file) => addOne(file),
    remove: (which) => { held[which] = null; changed = true; if (chosen === which) chosen = WHICH.find((w) => held[w]) ?? null; if (!held.front || !held.side) setup = true; build(); look(); },
    pick: (which) => { if (!held[which]) return; const enter = !setup || chosen !== which; setup = true; chosen = which; show(); if (enter) look(); },
    make: () => { setup = false; chosen = null; part = null; build(); },
    setup: () => { setup = true; chosen ??= WHICH.find((w) => held[w]) ?? null; show(); look(); },
    turn: (which, deg) => { const h = held[which]; if (!h) return; relevel(which); h.turn = deg; h.crop = [...WHOLE]; changed = true; turn(h); build(); },
    reset: (which) => { const h = held[which]; if (!h) return; relevel(which); h.turn = 0; h.crop = [...WHOLE]; h.tolerance = 35; changed = true; turn(h); build(); },
    tolerance: (which, value) => {
      const h = held[which];
      if (!h) return;
      h.tolerance = value; changed = true; cut(h);
      build();
    },
    lineUp: () => {
      const { front, side } = held;
      if (!front?.shape || !side?.shape) return;
      autoLevel();
      const shown = (h: Held): Slot => ({ picture: h.shown.picture, box: h.shape!.box, mask: h.shape!.mask, tolerance: h.tolerance });
      lineUp.open(shown(front), shown(side), set.lines, (lines) => { set.lines = lines; changed = true; build(); });
    },
    height: (text) => {
      const mm = typedLength(text);
      if (mm === null || !(mm > 0)) { trouble = "Type a size above 0."; return show(); }
      set.height = mm; changed = true; build();
    },
    round: (value) => { set.round = value; changed = true; build(); },
    knob: (which, value) => { set[which] = value; changed = true; build(); },
    flip: (on) => { set.flip = on; changed = true; build(); },
    add: () => void add(),
    close: () => close(),
    brush: (change) => {
      Object.assign(tool, change);
      if (change.on) editing = false;
      show();
    },
    undo: () => { marks = marks.slice(0, -1); changed = true; dress(); },
    clear: () => { marks = []; changed = true; dress(); },
    lines: (on) => { editing = on; chosenLine = -1; if (on) tool.on = false; face = on ? facing() : null; show(); },
    lineWidth: (mm) => {
      lineWidth = mm;
      // (the chosen line takes it, or all the edited ones)
      const only = edited(chosenLine);
      edits = edits.map((e) => (!only || e === only ? { ...e, width: mm / set.height } : e));
      changed = true; dress();
    },
    lineFlat: () => change(chosenLine, { push: 0 }),
    lineGone: () => { change(chosenLine, { gone: true }); chosenLine = -1; show(); },
  });

  // ---- the brush and the lines on the made solid ----
  const boxNow = (): Box => ({ width: part!.made.width, depth: part!.made.depth, height: set.height, flip: set.flip });
  /** the pictures' strokes, found once for a picture and its cut */
  const found = new WeakMap<Shape, Stroke[]>();
  function strokesOf(which: Which): Stroke[] {
    const h = held[which];
    if (!h?.shape) return [];
    let all = found.get(h.shape);
    if (!all) found.set(h.shape, (all = host.lines(h.shown, h.shape.box)));
    return all;
  }
  const same = (a: Stroke["points"], b: Stroke["points"]): boolean => a.length === b.length && a.every((p, i) => Math.abs(p[0] - b[i]![0]) < 1e-3 && Math.abs(p[1] - b[i]![1]) < 1e-3);
  /** the edit of the shown face's line `at`, if it has one */
  const edited = (at: number): LineEdit | undefined => {
    const line = face ? strokesOf(face)[at] : undefined;
    return line && edits.find((e) => e.face === face && same(e.points, line.points));
  };
  function change(at: number, how: Partial<LineEdit>): void {
    const line = face ? strokesOf(face)[at] : undefined;
    if (!line || !face) return;
    const was = edited(at) ?? { face, points: line.points.map((p): [number, number] => [Math.round(p[0] * 1e4) / 1e4, Math.round(p[1] * 1e4) / 1e4]), push: 0, width: lineWidth / set.height, gone: false };
    edits = [...edits.filter((e) => e !== was && !(e.face === face && same(e.points, was.points))), { ...was, ...how }];
    changed = true; dress();
  }
  /** A line of a picture as places on the solid, walked finely enough to follow the surface; broken where nothing is seen. */
  function onSolid(which: Which, points: [number, number][], seen: (u: number, v: number) => V3 | null): Spot[][] {
    const out = outOf(which, set.flip), runs: Spot[][] = [];
    let run: Spot[] = [];
    const end = (): void => { if (run.length > 1) runs.push(run); run = []; };
    for (let i = 0; i + 1 < points.length; i++) {
      const [a, b] = points[i]!, [c, d] = points[i + 1]!, steps = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) * 100));
      for (let k = 0; k <= (i + 2 === points.length ? steps : steps - 1); k++) {
        const p = seen(a + ((c - a) * k) / steps, b + ((d - b) * k) / steps);
        if (p) run.push([...p, ...out]); else end();
      }
    }
    end();
    return runs;
  }
  /** The solid as made, with the line edits and the brush strokes on it. */
  function worked(): Mesh {
    const made = part!.made, mm = set.height, base = { positions: made.positions, triangles: made.triangles };
    const maps = new Map<Which, (u: number, v: number) => V3 | null>();
    const ridges: Ridge[] = edits.filter((e) => e.push && !e.gone && held[e.face]?.shape).flatMap((e) => {
      let seen = maps.get(e.face);
      if (!seen) maps.set(e.face, (seen = seenFrom(base, e.face, boxNow())));
      return onSolid(e.face, e.points, seen).map((path) => ({ push: e.push * mm, width: e.width * mm, path }));
    });
    const big = (s: number[]): number[] => s.map((v, i) => (i < 3 || i === 6 ? v * mm : v));
    const scaled = marks.map((m): Mark => ("paths" in m
      ? { ...m, width: m.width * mm, depth: m.depth * mm, paths: m.paths.map((p) => p.map((s) => big(s) as Spot)) }
      : { ...m, dabs: m.dabs.map((d) => big(d) as typeof d) }));
    return retouched(base, scaled, ridges, set.deep || USUAL.deep);
  }
  /** The strokes put on the solid anew, and the window with it. */
  function dress(): void {
    if (!part) return show();
    const mesh = worked();
    part = { positions: mesh.positions, triangles: mesh.triangles, uvs: new Float32Array((2 * mesh.positions.length) / 3), picture: null, made: part.made };
    show();
  }

  /** the stroke being made: the places touched, and the part as shown while it is */
  let stroke: { touches: Touch[]; live: Float32Array; from: Float32Array } | null = null;
  const chisel = (): boolean => tool.kind === "vee" || tool.kind === "gouge";
  function touchAt(x: number, y: number): Touch | null {
    if (!part) return null;
    const { o, d } = host.ray(x, y), spot = pick(part, o, d);
    if (!spot) return null;
    const [a, b, c] = spot, [px, py] = host.project([a, b, c]), long = (p: V3): number => { const q = host.project(p); return Math.hypot(q[0] - px, q[1] - py); };
    const pixels = Math.max(long([a + 1, b, c]), long([a, b + 1, c]), long([a, b, c + 1]), 1e-3);
    return { spot, r: chisel() && !tool.along ? tool.width / 2 : tool.size / pixels };
  }
  /** A ring lying on the surface. */
  function rim({ spot: [x, y, z, nx, ny, nz], r }: Touch): [number, number][] {
    const [ax, ay, az] = Math.abs(nz) < 0.9 ? [-ny, nx, 0] : [0, -nz, ny], long = Math.hypot(ax, ay, az) || 1;
    const a = [ax / long, ay / long, az / long], b = [ny * a[2]! - nz * a[1]!, nz * a[0]! - nx * a[2]!, nx * a[1]! - ny * a[0]!];
    return Array.from({ length: 32 }, (_, k) => {
      const c = r * Math.cos((k * Math.PI) / 16), s = r * Math.sin((k * Math.PI) / 16);
      return host.project([x + c * a[0]! + s * b[0]!, y + c * a[1]! + s * b[1]!, z + c * a[2]! + s * b[2]!]);
    });
  }
  const brush = host.paintBrush({
    at: touchAt,
    rim,
    trail: () => (stroke && chisel() ? stroke.touches.map(({ spot }) => host.project([spot[0], spot[1], spot[2]])) : []),
    begin: () => {
      if (!part) return;
      stroke = { touches: [], from: part.positions, live: part.positions.slice() };
      // (the same solid, its corners free to move while the stroke is made)
      host.show({ ...part, positions: stroke.live, moves: true });
    },
    dab: (touch) => {
      if (!stroke || !part) return;
      const last = stroke.touches.at(-1);
      // (places closer than a quarter of the brush say nothing new)
      if (last && Math.hypot(touch.spot[0] - last.spot[0], touch.spot[1] - last.spot[1], touch.spot[2] - last.spot[2]) < Math.max(0.5, 0.25 * touch.r)) return;
      stroke.touches.push(touch);
      if (tool.kind !== "push" && tool.kind !== "pull") return;
      // (push and pull show as they are made; the rest when let go)
      const { live, from } = stroke, [x, y, z, nx, ny, nz] = touch.spot, by = (tool.kind === "pull" ? 1 : -1) * 0.15 * tool.strength * (set.deep || USUAL.deep);
      for (let i = 0; i < live.length; i += 3) {
        const k = Math.hypot(from[i]! - x, from[i + 1]! - y, from[i + 2]! - z) / touch.r;
        if (k >= 1) continue;
        const felt = by * (1 - k * k) ** 2;
        for (const [j, n] of [nx, ny, nz].entries()) { const to = from[i + j]! + n * felt; if (n * felt > 0 ? to > live[i + j]! : to < live[i + j]!) live[i + j] = to; }
      }
      host.move(live);
    },
    end: () => {
      const made = stroke;
      stroke = null;
      if (made?.touches.length) put(made.touches);
    },
  });
  /** The stroke made through these places is kept, and the solid made with it. */
  function put(touches: Touch[]): void {
    if (!part) return;
    const mm = set.height, small = (v: number): number => Math.round((v / mm) * 1e5) / 1e5;
    const kept = ([x, y, z, nx, ny, nz]: Spot): Spot => [small(x), small(y), small(z), Math.round(nx * 100) / 100, Math.round(ny * 100) / 100, Math.round(nz * 100) / 100];
    if (tool.kind !== "vee" && tool.kind !== "gouge") marks = [...marks, { kind: tool.kind, strength: tool.strength, dabs: touches.map((t_) => [...kept(t_.spot), small(t_.r)] as [number, number, number, number, number, number, number]) }];
    else {
      let paths: Spot[][] = [touches.map((t_) => t_.spot)];
      if (tool.along) {
        // the pictures' own lines, where the brush went over them
        const base = { positions: part.made.positions, triangles: part.made.triangles };
        const under = ([x, y, z]: Spot): boolean => touches.some(({ spot, r }) => Math.hypot(x - spot[0], y - spot[1], z - spot[2]) <= r);
        paths = WHICH.filter((w) => held[w]?.shape).flatMap((which) => {
          const seen = seenFrom(base, which, boxNow());
          return strokesOf(which).flatMap((line) => onSolid(which, line.points, seen).flatMap((path) => {
            const runs: Spot[][] = [[]];
            for (const s of path) if (under(s)) runs.at(-1)!.push(s); else runs.push([]);
            return runs.filter((r) => r.length > 2);
          }));
        });
        if (!paths.length) { trouble = "No lines were found here."; return dress(); }
      }
      marks = [...marks, { kind: tool.kind, width: tool.width / mm, depth: tool.deep / mm, taper: tool.taper, paths: paths.map((p) => p.map(kept)) }];
    }
    trouble = null; changed = true; dress();
  }

  const lineMarks = host.lineMarks();
  /** the face with a picture that the eye looks at most squarely */
  function facing(): Which | null {
    const { d } = host.ray(innerWidth / 2, innerHeight / 2);
    let best: Which | null = null, most = -Infinity;
    for (const which of WHICH) {
      if (!held[which]?.shape) continue;
      const out = outOf(which, set.flip), towards = -(out[0] * d[0] + out[1] * d[1] + out[2] * d[2]);
      if (towards > most) { most = towards; best = which; }
    }
    return best;
  }
  /** While lines are edited, they follow the eye round the solid. */
  let watching = 0;
  function watch(): void {
    watching = editing && active ? requestAnimationFrame(watch) : 0;
    const now = watching ? facing() : face;
    if (now !== face) { face = now; chosenLine = -1; show(); }
  }
  /** what was drawn last, so that the places are not found again for nothing */
  let drawn: unknown[] = [];
  function drawLines(): void {
    const which = face;
    if (!editing || !active || setup || !part || !which) { drawn = []; return lineMarks.hide(); }
    const key = [part.positions, which, chosenLine, edits, held[which]?.shape];
    if (key.every((k, i) => drawn[i] === k)) return;
    drawn = key;
    const seen = seenFrom(part, which, boxNow()), out = outOf(which, set.flip), deep = set.deep || USUAL.deep;
    lineMarks.show({
      strokes: strokesOf(which).map((line, i) => {
        const e = edits.find((x) => x.face === which && same(x.points, line.points));
        if (e?.gone) return null;
        const places = onSolid(which, line.points, seen).sort((a, b) => b.length - a.length)[0];
        return places ? { places: places.map(([x, y, z]): V3 => [x, y, z]), changed: !!e?.push || i === chosenLine, out } : null;
      }),
      chosen: chosenLine,
      mm: (by) => by * deep,
      words: (v) => `${v > 0 ? "+" : ""}${lengthTypedText(Math.round(v * 10) / 10)} ${unitName("mm")}`,
      choose: (i) => { chosenLine = i; show(); },
      pulled: (i, by) => {
        chosenLine = i;
        const was = (edited(i)?.push ?? 0) * set.height;
        change(i, { push: Math.min(deep, Math.max(-deep, was + by * deep)) / set.height });
      },
    });
  }

  /** The object found in a picture again. */
  function cut(h: Held): void {
    const found = h.drawing ? drawingIn(h.shown, h.tolerance) : objectIn(h.shown, h.depth ? turnedDepth(h.depth, h.turn) : null, h.tolerance);
    h.shape = h.whole = found && within(found, h.crop, h.shown.w, h.shown.h); delete h.surface; delete h.tidied;
  }
  /** On a busy background, what the cut kept under an upright view's object, and another view does not have, is taken off (`withoutStub`). */
  function tidy(): void {
    for (const which of ["front", "side", "back", "other"] as const) {
      const h = held[which], other = held[which === "front" ? "side" : "front"]?.whole ?? null;
      if (!h?.whole || (h.tidied?.[0] === h.whole && h.tidied[1] === other)) continue;
      h.tidied = [h.whole, other];
      const shape = other && !h.drawing && !flatGround(h.shown) ? withoutStub(h.whole, other, h.shown.w, h.shown.h) : h.whole;
      if (shape !== h.shape) { h.shape = shape; delete h.surface; }
    }
  }
  /** The picture turned as it is set, and its object found in it. */
  function turn(h: Held): void {
    const { photo } = h;
    if (!h.turn) h.shown = photo;
    else {
      const [w, height] = turnedSize(photo.w, photo.h, h.turn), picture = document.createElement("canvas");
      picture.width = w; picture.height = height;
      const g = picture.getContext("2d", { willReadFrequently: true })!;
      // (what the turned picture leaves bare takes the colour of its corner)
      g.fillStyle = `rgb(${photo.data[0]},${photo.data[1]},${photo.data[2]})`;
      g.fillRect(0, 0, w, height);
      g.translate(w / 2, height / 2); g.rotate((h.turn * Math.PI) / 180);
      g.drawImage(photo.picture, -photo.w / 2, -photo.h / 2);
      h.shown = { data: g.getImageData(0, 0, w, height).data, w, h: height, picture };
    }
    h.drawing = !!drawingIn(h.shown);
    cut(h);
  }

  /** The model's width, depth and height as far as the pictures say. */
  function size(): [number, number, number] {
    const across = (h: Held | null): number => (h?.shape ? (set.height * h.shape.box[2]) / h.shape.box[3] : 0.6 * set.height);
    return [across(held.front), across(held.side), set.height];
  }
  const standFor = (which: Which): Stand => { const h = held[which]!; return standOf(which, h.shown.w, h.shown.h, h.shape?.box ?? null, size(), set.flip); };
  /** The view faces the picture worked on. */
  function look(): void {
    if (!active || !setup || !chosen || !held[chosen]) return;
    const stand = standFor(chosen), side = (chosen === "side") !== set.flip ? "right" : "left";
    const from = chosen === "side" || chosen === "other" ? side : chosen;
    // (a little to the right of the middle of the view: the window stands on the left)
    host.lookAt(placeOn(stand, 0.32, 0.5), Math.max(0.85 * Math.hypot(...stand.u), 0.65 * Math.hypot(...stand.v)), from);
  }

  /** The pictures as flat sheets in the world, all in one texture side by side. The one facing the chosen one from behind the eye is left out. */
  function standing(): TrialPart | null {
    const facing: Partial<Record<Which, Which>> = { front: "back", back: "front", side: "other", other: "side", top: "bottom", bottom: "top" };
    const list = WHICH.filter((w) => held[w] && w !== (chosen && facing[chosen])).map((which) => ({ which, h: held[which]!, stand: standFor(which) }));
    if (!list.length) return null;
    const key = list.map((s) => `${s.which}:${s.h.turn}:${s.h.photo.picture.width}:${urlOf(s.h.photo).length}:${[...s.stand.o, ...s.stand.u, ...s.stand.v]}`).join("|");
    if (sheets?.key === key) return sheets.part;
    const atlas = document.createElement("canvas");
    atlas.width = list.reduce((sum, s) => sum + s.h.shown.w + 2, 0); atlas.height = Math.max(...list.map((s) => s.h.shown.h));
    const g = atlas.getContext("2d")!;
    const positions: number[] = [], uvs: number[] = [], triangles: number[] = [];
    let x = 0;
    for (const { h, stand } of list) {
      const { w, h: tall, picture } = h.shown, at = positions.length / 3;
      g.drawImage(picture, x, 0);
      for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]] as const) { positions.push(...placeOn(stand, a, b)); uvs.push((x + a * w) / atlas.width, (b * tall) / atlas.height); }
      triangles.push(at, at + 2, at + 1, at, at + 3, at + 2);
      x += w + 2;
    }
    sheets = { key, part: { positions: Float32Array.from(positions), uvs: Float32Array.from(uvs), triangles: Uint32Array.from(triangles), picture: atlas } };
    return sheets.part;
  }

  function words(): string | null {
    if (trouble) return trouble;
    // (while a picture is still being read, its cut is not the last word)
    const uncut = WHICH.find((w) => held[w] && !held[w]!.shape && held[w]!.depth !== undefined);
    if (uncut) return "No plain background was found. Try the slider under the picture.";
    if (WHICH.some((w) => held[w] && !held[w]!.drawing && held[w]!.depth === undefined)) return "Reading the pictures";
    if (!held.front || !held.side) return "Add a front and a side picture.";
    if (!part) return setup ? null : "Making the model";
    if (part.made.apart.back > 0.1) return "Front and back do not match. Are they straight on?";
    if (part.made.apart.side > 0.1) return "The two sides do not match. Are they straight on?";
    if (part.made.apart.ends > 0.12) return "The top or bottom does not match. Are they straight on?";
    return null;
  }
  function show(): void {
    if (!active) return;
    tidy();
    const slot = (h: Held | null): Slot | null => h && { picture: h.shown.picture, box: h.shape?.box ?? null, mask: h.shape?.mask ?? null, tolerance: h.tolerance };
    const note = words();
    // (no Done while the model is being made: it would add what the window no longer shows)
    const stage = { setup, chosen, turn: (chosen && held[chosen]?.turn) || 0, can: !!held.front?.shape && !!held.side?.shape };
    panel.show(Object.fromEntries(WHICH.map((w) => [w, slot(held[w])])) as Record<Which, Slot | null>, { ...set, round: set.round >= 0 ? set.round : Math.round(100 * (part?.made.round ?? 0.6)), height: lengthTypedText(set.height), deepText: `${lengthTypedText(set.deep)} ${unitName("mm")}` }, note && t(note), !setup && !!part && !done, stage, { tool, strokes: marks.length, editing, lineWidth: (edited(chosenLine)?.width ?? 0) * set.height || lineWidth, chosen: chosenLine >= 0 });
    brush.set(tool.on && !setup && !!part && !done);
    if (editing && !watching) watching = requestAnimationFrame(watch);
    drawLines();
    // (the pictures stay standing until there is a model to show)
    host.show(setup || !part ? standing() : part);
    const h = setup && chosen ? held[chosen] : null;
    if (!h) return box.hide();
    const stand = standFor(chosen!);
    box.show({ at: (a, b) => host.project(placeOn(stand, a, b)), under: (x, y) => onStand(stand, host.ray(x, y)), crop: h.crop, set: (crop) => { relevel(chosen!); h.crop = crop; changed = true; cut(h); build(); } });
  }
  const busy = (on: boolean): void => {
    if (!on) { done?.(); done = null; }
    else done ??= host.wait("Making the model");
  };

  async function take(which: Which, bytes: Uint8Array): Promise<void> {
    const photo = await readPhoto(bytes);
    if (!active) return;
    if (!photo) { trouble = "This picture cannot be read."; return show(); }
    if (which === "front") draftId = null; // (another object: its own entry)
    const h: Held = { photo, tolerance: 35, shape: null, turn: 0, crop: [...WHOLE], shown: photo };
    held[which] = h; changed = true; relevel(which); turn(h);
    if (setup) chosen = which;
    build();
    if (setup) look();
  }

  /** What the depth reading says of a view's object: its broad shape and its fine relief. */
  function surfaceOf(h: Held): NonNullable<Held["surface"]> | null {
    const { shown, shape } = h, depth = h.fine ?? h.depth;
    if (!shape || !depth) return null;
    const { fine, boost, smooth, carved } = set, knobs = JSON.stringify([fine, boost, smooth, carved]);
    if (h.surface?.knobs === knobs) return h.surface;
    const seen = turnedDepth(depth, h.turn);
    return (h.surface = { near: h.surface?.near ?? nearOf(shape, shown.w, shown.h, seen), knobs, relief: host.impress(shown, shape, seen, { fine, boost, smooth, carved }) });
  }

  /** The solid made again from what there is now. */
  function build(): void {
    const mine = ++job;
    trouble = null;
    // (while the pictures are set up there is no sign over the view: the window says they are being read)
    busy(!setup);
    show();
    reading = reading.then(async () => {
      for (const which of WHICH) {
        const h = held[which];
        if (mine !== job) return;
        if (!h || h.depth !== undefined) continue;
        const depth = h.drawing ? null : await host.depth(h.photo, false);
        h.depth = depth; cut(h); show();
      }
      // (the slow, sharp reading waits until a model is asked for)
      if (!setup && held.front?.shape && held.side?.shape) for (const which of WHICH) {
        const h = held[which];
        if (mine !== job) return;
        if (!h?.depth || h.fine !== undefined) continue;
        const sharp = await host.depth(h.photo, true);
        h.fine = sharp; delete h.surface;
      }
      if (mine !== job) return;
      // (while the pictures are being set up no model is made: that waits for "Make 3D")
      if (!setup && held.front?.shape && held.side?.shape) return send(mine);
      part = null; busy(false); show();
    }).catch((why) => { console.warn("Views to 3D model:", why); if (mine === job) { trouble = "The model could not be made."; busy(false); show(); } }); // i18n:ok only logged
  }

  function send(mine: number): void {
    const view = (h: Held | null): View | null => (h?.shape ? { mask: h.shape.mask, w: h.shape.box[2], h: h.shape.box[3], relief: surfaceOf(h)?.relief ?? null, near: surfaceOf(h)?.near ?? null, drawn: !!h.drawing } : null);
    tidy(); autoLevel();
    const ask: Job = { front: view(held.front)!, side: linedUp(view(held.side)!, set.lines), back: view(held.back), other: view(held.other), top: view(held.top), bottom: view(held.bottom), height: set.height, flip: set.flip, round: set.round < 0 ? null : set.round / 100, deep: set.deep, smooth: set.smooth };
    const failed = (why: unknown): void => { console.warn("Views to 3D model:", why); part = null; trouble = "The model could not be made."; busy(false); show(); }; // i18n:ok only logged
    worker?.terminate();
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    sent = mine;
    worker.onerror = (e) => failed(e.message);
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.id !== job || data.id !== sent) return;
      if (!data.made) return failed(data.error);
      const first = !part;
      part = { positions: data.made.positions, triangles: data.made.triangles, uvs: new Float32Array((2 * data.made.positions.length) / 3), picture: null, made: data.made };
      busy(false);
      dress();
      // in "Your scans" as soon as there is a model, not only once it is added: a window closed without Done lost it (`in_4232`)
      if (first && !redoing && !scanId) keep((draftId ??= newScanId()));
      if (first) frame();
    };
    worker.postMessage({ id: mine, job: ask });
  }

  function frame(): void {
    if (setup) return look();
    if (part) host.lookAt([0, part.made.depth / 2, set.height / 2], Math.max(part.made.width, part.made.depth, set.height) * 0.75);
  }
  /** The window shut; after a step opened again, what was there before comes back. */
  function close(): void {
    if (parked) { Object.assign(held, parked.held); Object.assign(set, parked.set); ({ marks, edits } = parked); parked = null; part = null; }
    redoing = null; scanId = null;
    box.hide(); lineUp.close();
    tool.on = false; editing = false; face = null; chosenLine = -1; stroke = null;
    brush.set(false); lineMarks.hide(); drawn = [];
    if (!active) return;
    active = false; job++;
    worker?.terminate(); worker = null;
    busy(false);
    panel.close();
    host.show(null);
  }
  /** A photo as it is kept in a step. */
  function urlOf(photo: Photo): string {
    let url = urls.get(photo);
    if (!url) urls.set(photo, (url = photo.picture.toDataURL("image/jpeg", 0.85)));
    return url;
  }
  /** The scan as it stands, to be written into its step. */
  function written(id: string): string {
    const views: Saved["views"] = {};
    for (const which of WHICH) {
      const h = held[which];
      if (!h) continue;
      views[which] = { photo: urlOf(h.photo), tolerance: h.tolerance, turn: h.turn, crop: h.crop };
    }
    return packScan({ v: 1, method: "views", id, views, set, marks, edits } satisfies Saved);
  }

  /** The scan as it stands, put in "Your scans" under `id` (again: in its place). */
  function keep(id: string, scan = written(id)): void {
    void keepScan({ id, method: "views", at: Date.now(), thumb: thumbOf(held.front!.shown.picture), scan });
  }

  async function add(): Promise<void> {
    // (opened again and nothing changed: the step stays exactly as it is)
    if (redoing && !changed) return close();
    if (!part || done) return;
    const id = scanId ?? draftId ?? newScanId(), scan = written(id);
    const put = await putScan(host.session(), redoing, { stl: stlBytes(part.positions, part.triangles, "views"), label: "Cross Impression", scan });
    if (!put) { trouble = "The model could not be added."; return show(); }
    keep(id, scan);
    draftId = null;
    close();
    host.made({ ...put.session, message: !put.replaced ? "Model added" : put.sculpted ? "Later sculpting may still show the old shape" : "The model was updated" });
  }

  /** The scan kept in a step, put back as it was when its model was added. */
  const edit = (stepId: string): Promise<void> => reopen(sceneOf(host.session()).steps.find((s) => s.id === stepId)?.params.scan, stepId);
  /** A kept scan put back: into its step, or (`stepId` null) to be added to the model anew. */
  async function reopen(text: unknown, stepId: string | null): Promise<void> {
    const saved = typeof text === "string" ? unpackScan<Saved>(text) : null;
    const back: typeof held = { front: null, side: null, back: null, other: null, top: null, bottom: null };
    let whole = saved?.v === 1;
    if (whole) for (const which of WHICH) {
      const view = saved!.views[which];
      if (!view) continue;
      const photo = await readPhoto(bytesOfDataUrl(view.photo));
      if (!photo) { whole = false; continue; }
      urls.set(photo, view.photo);
      back[which] = { photo, tolerance: view.tolerance, shape: null, turn: view.turn ?? 0, crop: view.crop ?? [...WHOLE], shown: photo };
      turn(back[which]!);
    }
    close();
    active = true; panel.open();
    if (!whole) { trouble = "This scan cannot be opened."; return show(); }
    parked = { held: { ...held }, set: { ...set }, marks, edits };
    Object.assign(held, back); Object.assign(set, USUAL, { lines: [...LEVEL] }, saved!.set);
    marks = saved!.marks ?? []; edits = saved!.edits ?? [];
    redoing = stepId; scanId = saved!.id ?? null; changed = false; part = null; setup = false; chosen = null;
    build();
  }

  return {
    // (opened from the menu, the pictures stand to be set up: no model is made until "Make 3D")
    open(): void { close(); active = true; panel.open(); setup = true; chosen = WHICH.find((w) => held[w]) ?? null; part = null; build(); frame(); },
    close,
    edit,
    again: (scan) => reopen(scan, null),
    drop: addOne,
    frame,
    box() {
      if (setup || !part) return null;
      const { width, depth } = part.made;
      return { lo: [-width / 2, 0, 0], hi: [width / 2, depth, set.height] };
    },
    get active(): boolean { return active; },
  };
}
