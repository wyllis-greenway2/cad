// Scan 3's wiring (`dec_scan3d`): the one thing the app calls. It may use every layer, as `main.ts` does.
import { typedLength, lengthTypedText, unitName } from "../shared/units.ts";
import { webFiles } from "../platform/web-files.ts";
import { readPhoto, cropPhoto, type Photo } from "../platform/photo.ts";
import type { Session } from "../interaction/session.ts";
import { scene as sceneOf } from "../interaction/session.ts";
import { putScan } from "../interaction/scanstep.ts";
import { packScan, unpackScan, bytesOfDataUrl, newScanId } from "../compiler/scansaved.ts";
import { createScanKeeper, thumbOf } from "../platform/scan-shelf.ts";
import { findPanel, reliefOf, panelMesh, type Found, type PanelMesh, type Depth, type Pixels, type Relief } from "./compiler/relief.ts";
import { cornered, TRIANGLES, type Fine, type Work } from "./compiler/build.ts";
import { createPanelThread } from "./thread.ts";
import { NO_FILTERS, type Filters } from "./compiler/filters.ts";
import { stlOf, glbOf } from "./compiler/files.ts";
import { straighten, over, type Corners } from "../compiler/straighten.ts";
import { inputOf, largeSide, halves, fineShape, resized } from "./compiler/depth.ts";
import { type Shapes, type Zone } from "./compiler/shapes.ts";
import { USUAL_WIDTH, type Line } from "./compiler/lines.ts";
import { t } from "../shared/i18n.ts";
import { createDepthFrame } from "./platform/depthframe.ts";
import { createDetail } from "./platform/detail.ts";
import { createReliefPanel, type ReliefTyped, type ShapeSeen } from "./ui/reliefpanel.ts";
import { createCropMarks, type Seen } from "./ui/cropmarks.ts";
import { createLineMarks } from "./ui/linemarks.ts";
import { createPaintBrush } from "./ui/paintbrush.ts";
import { STEP, felt, type Stroke, type Brushing, type Chisel, type Setting } from "./compiler/paint.ts";
import type { LookSlider } from "../ui/lookmenu.ts";
import type { TrialPart } from "../ui/view/trial.ts";

interface Light { lightTurnDeg: number | null; lightUpDeg: number | null; lightBright: number; lightSoft: number }

/** What Scan 3 needs of the app: the work as it is, somewhere to put the work with the panel in it, and the world view. */
export interface Scan3dHost extends Seen {
  session(): Session; made(session: Session): void;
  /** The part drawn in the world view in place of the model; null gives the model back. */
  show(part: TrialPart | null): void;
  /** The corners of the part shown are moved. */
  move(positions: Float32Array): void;
  /** How much of the photo is seen on the part, 0 to 1, and its finish, 0 matte to 1 glossy. */
  look(photo: number, finish: number): void;
  /** The finish a part with no photo has when none is chosen for it here. */
  usualFinish(): number;
  /** The rows of the light and `finish`, with their button back to the default, which calls `reset` too. */
  rows(finish: LookSlider, reset: () => void, before: (slider: string) => void): { els: HTMLElement[]; sync(): void };
  /** The light as it is set, and set back to what it was. */
  light(): Light; setLight(light: Light): void;
  /** The app's one wait sign, until the function returned is called. */
  wait(label: string): () => void;
  /** Whether this is the world view itself, not a window or a button over it. */
  inView(el: EventTarget | null): boolean;
  /** The view comes to a part of this half size round this point. */
  lookAt(at: [number, number, number], radius: number): void;
}

// cells along the longer side: the most for the screen and the model, for the saved file, and for the shape that moves while the depth is read
const SHOWN = 1400, SAVED = 1600, LOADING = 240;
// Fine detail as a new panel has it
const USUAL_DETAIL = 0.2;
// the longest side the photo is read at: a panel is no finer than its picture
const SEEN = 1800;
// points on the longer side of what the depth model is given: finer finds more, and takes far more memory and time
const MODEL = 770;
// (less when the halves are read after it: only its broad shape is kept then)
const FIRST = 518;
// (a half's larger reading has the size `largeSide`, `compiler/depth.ts`)
/** A scan as its step keeps it (`dec_scan_reopen`). */
interface Saved { v: 1; id?: string; photo: string; corners: Corners | null; cut: boolean; sizes: [number, number, number]; smoothing: number; detail: number; boost: number; carved: number; share: number; filters: Filters; shapes: Shapes | null; much: number; sharp: number; lines: Line[] | null; paint: Stroke[] | null; colour: boolean; finish: { photo: number; plain: number | null } }
const MARK_HELP = "Drag the four round marks around the part you want, then press Make 3D.";

/** The stretches of `lines` under the places touched, each place a middle in shares and a radius as a share of the longer side. */
function within(lines: [number, number][][], dabs: [number, number, number][], nx: number, ny: number): [number, number][][] {
  const side = Math.max(nx, ny), out: [number, number][][] = [];
  const under = (u: number, v: number): boolean => dabs.some(([a, b, r]) => Math.hypot((u - a) * nx, (v - b) * ny) <= r * side);
  for (const line of lines) {
    let run_: [number, number][] = [];
    const ends = (): void => { if (run_.length > 2) out.push(run_); run_ = []; };
    // (a line's points are far apart where it runs straight: it is walked a few cells at a time)
    for (let i = 0; i + 1 < line.length; i++) {
      const [a, b] = line[i]!, [c, d] = line[i + 1]!, steps = Math.max(1, Math.ceil(Math.hypot((c - a) * nx, (d - b) * ny) / 3));
      for (let k = 0; k < steps; k++) {
        const u = a + ((c - a) * k) / steps, v = b + ((d - b) * k) / steps;
        if (under(u, v)) run_.push([u, v]); else ends();
      }
    }
    const last = line.at(-1)!;
    if (under(last[0], last[1])) run_.push(last);
    ends();
  }
  return out;
}

export function createScan3d(host: Scan3dHost): { open(): void; close(): void; /** closed, and the part being made dropped */ cancel(): void; /** a picture dropped on the page */ drop(file: File): void; /** the scan kept in this step, opened again (`dec_scan_reopen`) */ edit(stepId: string): Promise<void>; /** a scan from "Your scans" */ again(scan: string): Promise<void>; sync(): void; /** Undo and redo, while Scan 3 is open */ step(which: "undo" | "redo"): void; /** the view brought back to the panel */ frame(): void; /** the box round what is shown; null: nothing is */ box(): { lo: [number, number, number]; hi: [number, number, number] } | null; readonly active: boolean } {
  // a panel not yet begun
  const fresh = () => ({ photo: null, source: null, found: null, picture: null, corners: null, marking: null, cut: false, typed: null, sizes: [300, 20, 8] as [number, number, number], smoothing: 0.1, detail: USUAL_DETAIL, boost: 1, carved: 0, share: 50, filters: NO_FILTERS, mesh: null, loading: null, note: null, depth: null, reading: false, failed: false, shapes: null, much: 1, fine: null, sharp: 1, lines: null, paint: null });
  const kept: {
    photo: Photo | null;
    /** what the relief is made from: the photo, or the panel laid flat by its corners */
    source: Pixels | null; found: Found | null; picture: HTMLCanvasElement | null;
    /** the corners the panel was made from; null: the whole photo */
    corners: Corners | null;
    /** the corners as they are being marked; null: not marking */
    marking: Corners | null;
    /** cut a plain background away: only when the person ticks it */
    cut: boolean;
    typed: ReliefTyped | null; sizes: [number, number, number]; smoothing: number; detail: number; /** how many times as deep the relief within each area is */ boost: number; /** Mesh detail: the share of the triangles the panel could have */ share: number; /** how far each of the three filters is applied */ filters: Filters; mesh: PanelMesh | null;
    /** the coarse shape that moves while the depth is read, and since when */ loading: (PanelMesh & { since: number }) | null; note: string | null;
    /** the model's depth of this panel, once read */ depth: Depth | null; reading: boolean; failed: boolean;
    /** how deep the photo's thin dark lines are cut in, 1 the usual */ carved: number;
    /** what was found on the panel, and how far it is rebuilt, 0 to 1; null: not looked for */ shapes: Shapes | null; much: number; /** what the larger readings add to the depth, at the panel's own size; and how strongly it is used, 0 to 2 */ fine: Fine | null; sharp: number;
    /** the photo's strokes as the person has edited them; null: never looked at. Changed by replacing, so Undo keeps the old ones */ lines: Line[] | null;
    /** the brush's strokes, in the order made. Changed by replacing */ paint: Stroke[] | null;
  } = fresh();
  const model = createDepthFrame();
  /** the fine shape from the surface-direction model, where the server has one */
  const surface = createDetail();
  /** the step whose scan is open again (null: a new panel), and the unfinished new one set aside meanwhile */
  let redoing: string | null = null, parked: typeof kept | null = null;
  /** the scan shown was opened again, from its step or from "Your scans" */
  let again = false;
  /** each photo's name in "Your scans" (another photo is another entry) */
  const ids = new WeakMap<Photo, string>();
  const idOf = (photo: Photo): string => { let id = ids.get(photo); if (!id) ids.set(photo, (id = newScanId())); return id; };
  const keeper = createScanKeeper(() => {
    const photo = kept.photo;
    if (!active || !photo) return null;
    const id = idOf(photo);
    return { id, method: "three", scan: written(id), thumb: () => thumbOf(kept.picture ?? photo.picture) };
  });
  /** each photo as it was written into a step, so that it is not compressed again and again */
  const urls = new WeakMap<Photo, string>();
  const thread = createPanelThread();
  /** the surface of the mesh shown, for the strokes to lie on */
  let shown: Relief | null = null;
  const marks = createCropMarks(document.body, host);
  const strokes = createLineMarks(document.body, (p) => host.project(p));
  /** whether the strokes are shown to be edited, the one chosen (-1: none), and the width given to new changes */
  let editing = false, chosen = -1, lineWidth = USUAL_WIDTH;
  /** the brush: whether it is out, what it does, its radius on the screen (px) and its strength */
  const tool: { on: boolean; kind: Brushing; /** the slider being brushed, and whether more of it or less */ setting: Setting; sign: 1 | -1; size: number; strength: number; /** the chisels': width and depth in mm, thinning ends, and only along the photo's lines */ width: number; deep: number; taper: boolean; along: boolean } = { on: false, kind: "push", setting: "depth", sign: 1, size: 40, strength: 0.5, width: 3, deep: 1.4, taper: true, along: false };
  const chisel = (): Chisel | null => (tool.kind === "vee" || tool.kind === "gouge" ? tool.kind : null);
  /** the finish chosen here for the part with its photo (matte to start with) and without (null: the usual) */
  const finish: { photo: number; plain: number | null } = { photo: 0, plain: null };
  /** how much of the photo is seen now; it goes towards 1 or 0 by `fade` */
  let seen = 1, fading = 0;
  const finishNow = (amount: number): number => { const plain = finish.plain ?? host.usualFinish(); return plain + (finish.photo - plain) * amount; };
  const worn = (amount: number): void => host.look(amount, finishNow(amount));
  /** the photo is to fade once the panel's surface is built: building it holds the page, and a fade begun before would be skipped over */
  let fadeDue = false;
  /** The photo goes over `ms` to be seen (1) or not (0), after `wait` ms. */
  function fade(to: number, ms: number, wait = 0): void {
    const mine = ++fading, from = seen, start = performance.now() + wait;
    const tick = (now: number): void => {
      if (mine !== fading) return;
      const k = Math.min(1, Math.max(0, (now - start) / ms));
      seen = from + (to - from) * k;
      if (active && !kept.marking) worn(seen);
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  /** the box Show photo */
  let active = false, colour = true, framed: HTMLCanvasElement | null = null, lying: TrialPart | null = null;
  /** counts up when a panel is dropped: what was being read for it is not taken */
  let job = 0;
  /** counts up when the moving shape is to stop moving */
  let run = 0;
  // Undo and redo in Scan 3 are its own: the work as it was before each thing the person did. The photos and depths are kept by reference.
  interface Then { work: typeof kept; colour: boolean; finish: typeof finish; /** kept only by a step that moved the light */ light: Light | null }
  const past: Then[] = [], future: Then[] = [], depths = new WeakMap<Pixels, Depth | null>(), fines = new WeakMap<Pixels, Fine>();
  let lastKey = "", lastAt = 0;
  const corneredCopy = (c: Corners | null): Corners | null => c && (c.map((p) => [...p]) as Corners);
  const now_ = (light: boolean): Then => ({ work: { ...kept, marking: corneredCopy(kept.marking) }, colour, finish: { ...finish }, light: light ? host.light() : null });
  /** Called before a change. Changes of one `key` close together (a slider being dragged) are one step. */
  function remember(key = "", light = false): void {
    const at = performance.now(), same = !!key && key === lastKey && at - lastAt < 1000;
    lastKey = key; lastAt = at;
    if (same) return;
    past.push(now_(light));
    if (past.length > 100) past.shift();
    future.length = 0;
  }
  function step(which: "undo" | "redo"): void {
    const then = (which === "undo" ? past : future).pop();
    if (!active || !then) return;
    (which === "undo" ? future : past).push(now_(!!then.light));
    lastKey = "";
    chosen = -1;
    run++; fading++; fadeDue = false;
    const { reading } = kept;
    Object.assign(kept, then.work, { marking: corneredCopy(then.work.marking), reading, mesh: kept.mesh, loading: null });
    const read_ = kept.source ? depths.get(kept.source) : undefined;
    Object.assign(kept, { depth: read_ ?? null, failed: read_ === null, fine: (kept.source && fines.get(kept.source)) ?? null });
    colour = then.colour; seen = colour ? 1 : 0;
    Object.assign(finish, then.finish);
    if (!kept.lines) editing = false;
    if (then.light) host.setLight(then.light);
    const [width, depth, thickness] = kept.sizes;
    panel.sharp(kept.sharp);
    panel.carved(kept.carved);
    panel.set(kept.typed ?? { width: lengthTypedText(width), depth: lengthTypedText(depth), thickness: lengthTypedText(thickness) }, kept.smoothing, kept.detail, kept.boost, kept.share, kept.filters, colour);
    if (kept.marking) return mark();
    marks.hide();
    if (!kept.source) { framed = null; return show(null); }
    make();
    void read();
  }
  const panel = createReliefPanel(document.body, {
    step: (which) => step(which),
    take: (file) => void file.arrayBuffer().then((b) => take(new Uint8Array(b))),
    change: (typed, smoothing, detail, boost, share, filters) => {
      const mm = [typed.width, typed.depth, typed.thickness].map((x) => typedLength(x));
      if (mm.some((v) => v === null || !(v > 0))) return show("Type a size above 0.");
      if (smoothing !== kept.smoothing || detail !== kept.detail || boost !== kept.boost || share !== kept.share || (Object.keys(filters) as (keyof Filters)[]).some((k) => filters[k] !== kept.filters[k]) || mm.some((v, i) => v !== kept.sizes[i])) remember();
      Object.assign(kept, { typed, smoothing, detail, boost, share, filters, sizes: mm as [number, number, number] });
      // (while the photo is adjusted it takes the new size; the panel takes the rest at Make 3D)
      if (kept.marking) mark(); else make();
    },
    find: () => void find(),
    shape: (index, on) => {
      if (!kept.shapes) return;
      remember();
      kept.shapes = { ...kept.shapes, zones: kept.shapes.zones.map((z, i) => (i === index ? { ...z, on } : z)) };
      make();
    },
    pick: (index, choice) => {
      if (!kept.shapes) return;
      remember();
      kept.shapes = { ...kept.shapes, zones: kept.shapes.zones.map((z, i) => (i === index && z.zone.kind === "border" && z.zone.carved ? { ...z, zone: { ...z.zone, carved: { ...z.zone.carved, pick: choice } } } : z)) };
      make();
    },
    much: (share) => { remember("much"); kept.much = share; make(); },
    carved: (amount) => { remember("carved"); kept.carved = amount; make(); },
    sharp: (amount) => { remember("sharp"); kept.sharp = amount; make(); void read(); },
    lines: (on) => {
      editing = on; chosen = -1;
      if (on) tool.on = false;
      if (!on || !kept.source || !kept.found) return make();
      if (kept.lines) return make();
      void readLines();
    },
    lineWidth: (width) => {
      if (!kept.lines) return;
      remember("width");
      lineWidth = width;
      kept.lines = kept.lines.map((l, i) => (chosen < 0 || i === chosen ? { ...l, width } : l));
      make();
    },
    lineGone: () => { if (changeLine(chosen, { gone: true })) { chosen = -1; make(); } },
    lineFlat: () => { if (changeLine(chosen, { push: 0 })) make(); },
    brush: (change) => {
      // (the Brush button after a slider's brush takes out the plain brush again)
      if (change.on && !change.kind && tool.kind === "local") tool.kind = "push";
      Object.assign(tool, change);
      if (change.on) { editing = false; chosen = -1; }
      drawLines();
      drawBrush();
    },
    brushClear: () => {
      if (!kept.paint) return;
      remember();
      // (a slider's brush clears its own strokes only)
      const left = tool.kind === "local" ? kept.paint.filter((s) => !(s.kind === "local" && s.setting === tool.setting)) : [];
      kept.paint = left.length ? left : null;
      make();
    },
    add: () => void add(),
    save: () => void save(),
    select: () => { remember(); mark(); },
    make: () => made(),
    cut: (on) => { remember(); kept.cut = on; kept.source = null; if (kept.marking) marks.patches(on ? removed(kept.marking) : []); },
    colour: (on) => { remember(); fadeDue = false; colour = on; fade(on ? 1 : 0, 600); },
    close: () => cancel(),
  }, host.rows(
    { label: "Matte or gloss", min: 0, max: 100, step: 5,
      now: () => Math.round((colour ? finish.photo : finish.plain ?? host.usualFinish()) * 100),
      set: (v) => { remember("finish"); if (colour) finish.photo = v / 100; else finish.plain = v / 100; if (!kept.marking) worn(seen); },
      words: (v) => `${v}%` },
    () => { finish.photo = 0; finish.plain = null; if (!kept.marking) worn(seen); },
    (slider) => remember(slider, true),
  ));
  async function readLines(): Promise<void> {
    const { source } = kept, mine = job, done = host.wait("Finding the lines");
    const lines = await thread.ask("lines", workNow()).finally(done);
    if (!lines || mine !== job || !active || kept.source !== source || !editing || kept.lines) return;
    kept.lines = lines;
    make();
  }
  function changeLine(at: number, change: Partial<Line>): boolean {
    if (!kept.lines?.[at]) return false;
    remember();
    kept.lines = kept.lines.map((l, i) => (i === at ? { ...l, ...change } : l));
    return true;
  }
  /** The strokes over the panel, each lying on its surface; put away when they are not being edited. */
  function drawLines(): void {
    const all = kept.lines;
    const [, , bw, bh] = kept.found?.box ?? [0, 0, 1, 1];
    panel.editing(editing, all?.[chosen]?.width ?? lineWidth, chosen >= 0, (kept.sizes[0] * Math.max(bw, bh)) / bw);
    if (!editing || !all || !active || kept.marking || kept.loading || !kept.mesh || !shown) return strokes.hide();
    const { nx, ny, height } = shown, [, depth, thickness] = kept.sizes, w = nx + 1;
    const { left, foot, step } = lies();
    const place = ([u, v]: [number, number]): [number, number, number] => [(u * nx - left) * step, -(thickness + depth * height[Math.round(v * ny) * w + Math.round(u * nx)]!), (foot - v * ny) * step];
    strokes.show({
      strokes: all.map((l) => (l.gone ? null : { places: l.points.map(place), changed: l.push !== 0 })),
      chosen,
      mm: (by) => by * depth,
      words: (mm) => `${mm > 0 ? "+" : ""}${lengthTypedText(Math.round(mm * 10) / 10)} ${unitName("mm")}`,
      choose: (i) => { chosen = i; drawLines(); },
      pulled: (i, by) => {
        chosen = i;
        const l = kept.lines?.[i];
        if (l && changeLine(i, { push: Math.min(0.5, Math.max(-0.5, l.push + by)) })) make();
      },
    });
  }
  /** Where the panel shown lies over its grid: cells left out at the left, the lowest row, and a cell's size. */
  function lies(): { left: number; foot: number; step: number } {
    const { nx, ny, inside } = shown!, w = nx + 1;
    let left = nx, foot = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) if (inside[j * w + i]) { left = Math.min(left, i); foot = Math.max(foot, j); }
    return { left, foot, step: kept.sizes[0] / nx };
  }
  /** A place on the carving: across and down it in shares, the point of it in the world, and the brush's radius there in millimetres. */
  interface Spot { u: number; v: number; at: [number, number, number]; r: number }
  /** the stroke being made: the places touched, the mesh as it was (for push and pull), and the way gone in the world (for a chisel) */
  let stroke: { dabs: [number, number, number][]; from: Float32Array | null; way: [number, number, number][] } | null = null;
  function spotAt(x: number, y: number): Spot | null {
    if (!shown || !kept.mesh) return null;
    const { nx, ny, height, inside } = shown, [, depth, thickness] = kept.sizes, { left, foot, step } = lies();
    // (the surface under the pointer: the pointer's line is met with an upright plane, and the plane moved to the surface's height there, a few times)
    let out = thickness + depth / 2, found: Spot | null = null;
    for (let again = 0; again < 6; again++) {
      const p = host.onWall(x, y, -out);
      if (!p) return null;
      const u = (p[0] / step + left) / nx, v = (foot - p[1] / step) / ny;
      if (u < 0 || u > 1 || v < 0 || v > 1) return null;
      const i = Math.round(v * ny) * (nx + 1) + Math.round(u * nx);
      found = inside[i] ? { u, v, at: [p[0], -out, p[1]], r: 0 } : null;
      out = (out + thickness + depth * height[i]!) / 2;
    }
    if (!found) return null;
    const [px, py] = host.project(found.at), long = (d: [number, number, number]): number => { const q = host.project(d); return Math.hypot(q[0] - px, q[1] - py); };
    const [a, b, c] = found.at, pixels = Math.max(long([a + 1, b, c]), long([a, b, c + 1]), 1e-3);
    return { ...found, r: chisel() && !tool.along ? tool.width / 2 : tool.size / pixels };
  }
  /** The stroke shown on the mesh as it is while it is made (smoothing shows when it is let go). */
  function preview(spot: Spot): void {
    if (!stroke?.from || stroke.from.length !== kept.mesh?.positions.length) return; // (the mesh was made anew under the stroke)
    const [, depth, thickness] = kept.sizes, { from } = stroke, at = kept.mesh!.positions, by = (tool.kind === "pull" ? -1 : 1) * STEP * tool.strength * depth;
    for (let i = 0; i < from.length; i += 3) {
      if (from[i + 1]! > -thickness + 1e-4) continue; // (the back and the plate's sides stay)
      const [a, , c] = spot.at, far = Math.hypot(from[i]! - a, from[i + 2]! - c);
      if (far >= spot.r) continue;
      const to = Math.min(-thickness, from[i + 1]! + by * felt(far / spot.r));
      // (the strongest touch of the stroke counts)
      if (by > 0 ? to > at[i + 1]! : to < at[i + 1]!) at[i + 1] = to;
    }
    host.move(at);
  }
  const brush = createPaintBrush<Spot>(document.body, (el) => host.inView(el), {
    at: spotAt,
    rim: ({ at: [a, b, c], r }) => Array.from({ length: 32 }, (_, k) => host.project([a + r * Math.cos((k * Math.PI) / 16), b, c + r * Math.sin((k * Math.PI) / 16)])),
    // (a slider's brush shows only when it is let go, so its way is drawn meanwhile)
    trail: () => (stroke && (chisel() || tool.kind === "local") ? stroke.way.map((p) => host.project(p)) : []),
    begin: () => { stroke = { dabs: [], from: (tool.kind === "push" || tool.kind === "pull") && kept.mesh ? kept.mesh.positions.slice() : null, way: [] }; },
    dab: (spot) => {
      if (!stroke || !shown) return;
      const { nx, ny } = shown, share = spot.r / (lies().step * Math.max(nx, ny)), last = stroke.dabs.at(-1);
      // (places closer than a quarter of the brush say nothing new)
      if (last && Math.hypot((spot.u - last[0]) * nx, (spot.v - last[1]) * ny) < Math.max(1, 0.25 * share * Math.max(nx, ny))) return;
      stroke.dabs.push([spot.u, spot.v, share]);
      stroke.way.push(spot.at);
      preview(spot);
    },
    end: () => {
      const made = stroke;
      stroke = null;
      if (made?.dabs.length) void put(made.dabs);
    },
  });
  /** the photo's strokes, found once for a panel, for the chisels to go along */
  const found_ = new WeakMap<Pixels, Line[]>();
  /** The stroke made from these places is kept, and the panel made with it. */
  async function put(dabs: [number, number, number][]): Promise<void> {
    const { source } = kept, kind = chisel(), mine = job;
    if (!source || !shown) return;
    let made: Stroke;
    if (tool.kind === "local") made = { kind: "local", setting: tool.setting, sign: tool.sign, strength: tool.strength, dabs };
    else if (!kind) made = { kind: tool.kind as "push" | "pull" | "smooth", strength: tool.strength, dabs };
    else {
      const { nx, ny } = shown, long = lies().step * Math.max(nx, ny);
      const cut = { kind, width: tool.width / long, depth: tool.deep / kept.sizes[1], taper: tool.taper };
      let paths: [number, number][][] = [dabs.map(([u, v]) => [u, v])];
      if (tool.along) {
        let lines = kept.lines ?? found_.get(source);
        if (!lines) {
          const done = host.wait("Finding the lines");
          const got = await thread.ask("lines", workNow()).finally(done);
          if (!got || mine !== job || kept.source !== source) return;
          found_.set(source, (lines = got));
        }
        paths = within(lines.filter((l) => !l.gone).map((l) => l.points), dabs, nx, ny);
        if (!paths.length) return show("No lines were found here.");
      }
      made = { ...cut, paths };
    }
    remember();
    kept.paint = [...(kept.paint ?? []), made];
    make();
    void read(); // (Sharp detail brushed on needs the larger readings)
  }
  /** The brush's rows and ring as things stand. */
  function drawBrush(): void {
    const out = tool.on && active && !kept.marking && !kept.loading && !!kept.mesh && !!shown;
    brush.set(out);
    panel.brushing(tool.on, tool.kind, tool.along, tool.kind === "local" ? !!kept.paint?.some((s) => s.kind === "local" && s.setting === tool.setting) : !!kept.paint?.length, tool.setting, tool.sign);
  }
  /** The photo as it stands in the world view, at the panel's back plate's face, its lower left corner at the origin. */
  function flatPhoto(): { part: TrialPart; size: [number, number] } {
    const { photo, sizes: [width, , z] } = kept, size: [number, number] = [width, (width * photo!.h) / photo!.w];
    const positions = Float32Array.of(0, -z, size[1], 0, -z, 0, size[0], -z, 0, size[0], -z, size[1]);
    if (!lying || lying.picture !== photo!.picture || lying.positions.some((v, i) => v !== positions[i])) lying = { positions, uvs: Float32Array.of(0, 0, 0, 1, 1, 1, 1, 0), triangles: Uint32Array.of(0, 1, 2, 0, 2, 3), picture: photo!.picture };
    return { part: lying, size };
  }
  const frame = (): void => {
    const mesh = kept.marking ? flatPhoto().part : kept.loading ?? kept.mesh;
    if (!mesh) return;
    let right = 0, top = 0;
    for (let i = 0; i < mesh.positions.length; i += 3) { right = Math.max(right, mesh.positions[i]!); top = Math.max(top, mesh.positions[i + 2]!); }
    host.lookAt([right / 2, -kept.sizes[2], top / 2], Math.max(right, top) * 0.7);
  };
  /** What the panel is made of now. */
  function workNow(): Work {
    const { source, found, depth, fine, sharp, shapes, much, smoothing, detail, boost, filters, carved, lines, paint, sizes, share } = kept;
    return { source: source!, found: found!, depth, fine, sharp, shapes, much, smoothing, detail, boost, filters, carved, lines, paint, sizes, share };
  }
  /** Shapes are looked for on a whole rectangle only: a panel cut to its outline has no frames to speak of. */
  const rectangle = (): boolean => !!kept.found && kept.found.mask.every((m) => m === 1);
  function seenAs({ rails, zones }: Shapes): ShapeSeen[] {
    const box = (i: number): [number, number, number, number] => { const [top, right, bottom, left] = rails[i]!; return [left, top, 1 - right, 1 - bottom]; };
    const words = (z: Zone): string => {
      if (z.kind === "rim") return t("Round rim");
      if (z.kind === "repeat") return t("Repeated pattern, {0} times", z.times);
      if (z.kind === "mirror") return z.axis === "across" ? t("Left-right mirror") : t("Top-bottom mirror");
      return z.kind === "border" ? t("Even border, {0} by {1}", z.counts![0], z.counts![1]) : t("Straight frame");
    };
    // (a repeat is outlined copy by copy)
    const cells = (z: Extract<Zone, { kind: "repeat" }>): [number, number, number, number][] => {
      const [x0, y0, x1, y1] = box(z.rail);
      return Array.from({ length: z.times }, (_, i) => (z.axis === "across"
        ? [x0 + ((x1 - x0) * i) / z.times, y0, x0 + ((x1 - x0) * (i + 1)) / z.times, y1]
        : [x0, y0 + ((y1 - y0) * i) / z.times, x1, y0 + ((y1 - y0) * (i + 1)) / z.times]));
    };
    return zones.map(({ zone, on }) => ({
      words: words(zone), on,
      ...(zone.kind === "border" && zone.carved ? { choices: { pictures: zone.carved.carving.choices.map((c) => pictured(c, zone.carved!.carving.size)), pick: zone.carved.pick } } : {}),
      boxes: zone.kind === "frame" || zone.kind === "border" ? [box(zone.outer), box(zone.inner)] : zone.kind === "repeat" ? cells(zone) : [],
      circles: zone.kind === "rim" ? [zone.r0, zone.r1].map((r): [number, number, number] => [zone.cx, zone.cy, r]) : [],
      axis: zone.kind === "mirror" ? zone.axis : null,
    }));
  }
  /** A unit's carving as a small grey picture: raised light, cut dark. */
  function pictured(relief: Float32Array, size: number): HTMLCanvasElement {
    const canvas = document.createElement("canvas"), data = new Uint8ClampedArray(size * size * 4);
    canvas.width = canvas.height = size;
    relief.forEach((v, i) => data.set([128 + 110 * v, 128 + 110 * v, 128 + 110 * v, 255], 4 * i));
    canvas.getContext("2d")!.putImageData(new ImageData(data, size, size), 0, 0);
    return canvas;
  }
  const listShapes = (): void => panel.shapes(kept.shapes && seenAs(kept.shapes), kept.picture, kept.much, !!kept.depth && rectangle());
  async function find(): Promise<void> {
    const { source } = kept, mine = job;
    if (!kept.depth || !source) return;
    const done = host.wait("Looking for shapes");
    const shapes = await thread.ask("shapes", workNow()).finally(done);
    if (!shapes || mine !== job || !active || kept.source !== source || !kept.depth) return;
    remember();
    kept.shapes = shapes;
    if (kept.marking) show(MARK_HELP); else make();
    if (!shapes.zones.length) show("No shapes were found.");
  }
  /** ends the app's wait sign, while it is up for the depth */
  let reading_: (() => void) | null = null;
  function waits(on: boolean): void {
    const label = on ? (kept.loading ? "Reading the depth" : "Sharpening the detail") : null;
    if (label === waiting_) return;
    reading_?.();
    waiting_ = label;
    reading_ = label === null ? null : host.wait(label);
  }
  let waiting_: string | null = null;
  /** Whether the larger readings are still being made for the panel shown. */
  const sharpening = (): boolean => kept.reading && !!kept.depth && !kept.fine && wantsSharp();
  /** Sharp detail is up somewhere: on its slider, or brushed on. */
  const wantsSharp = (): boolean => kept.sharp > 0 || !!kept.paint?.some((s) => s.kind === "local" && s.setting === "sharp" && s.sign > 0);
  function show(note: string | null): void {
    kept.note = note;
    if (!active) return;
    keeper.soon();
    const mesh = kept.loading ?? kept.mesh;
    waits(!kept.marking && (!!kept.loading || sharpening()));
    panel.show(note, kept.marking ? "marking" : kept.loading ? "waiting" : mesh ? "made" : "none", kept.cut, !!mesh);
    listShapes();
    drawLines();
    drawBrush();
    if (kept.marking) { host.show(flatPhoto().part); return worn(1); }
    if (!mesh || !kept.picture) return host.show(null);
    host.show({ positions: mesh.positions, uvs: mesh.uvs, triangles: mesh.triangles, picture: kept.picture, moves: !!kept.loading });
    worn(seen);
    if (framed !== kept.picture) { framed = kept.picture; frame(); }
  }
  /** Put away: a new panel waits where it is; a scan opened again is left as its step has it. */
  function close(): void {
    if (again) cancel();
    else shut();
  }
  function shut(): void {
    keeper.now(); // (however it is left: nothing of the work is lost)
    active = false;
    run++;
    waits(false);
    marks.hide();
    strokes.hide();
    brush.set(false);
    panel.close();
    host.show(null);
  }
  /** Cancel, or the panel added to the model: the part and its history are dropped and the model stops reading it, so the next one starts clean. */
  function cancel(): void {
    shut();
    const back = parked;
    redoing = null; parked = null; again = false;
    job++;
    model.stop();
    surface.stop();
    thread.stop();
    shown = null;
    fading++; fadeDue = false;
    Object.assign(kept, fresh());
    past.length = future.length = 0;
    lastKey = "";
    editing = false; chosen = -1; lineWidth = USUAL_WIDTH;
    tool.on = false; stroke = null;
    Object.assign(finish, { photo: 0, plain: null });
    colour = true; seen = 1; framed = null; lying = null;
    const [width, depth, thickness] = kept.sizes;
    panel.set({ width: lengthTypedText(width), depth: lengthTypedText(depth), thickness: lengthTypedText(thickness) }, kept.smoothing, kept.detail, kept.boost, kept.share, kept.filters, colour);
    panel.sharp(kept.sharp);
    panel.carved(kept.carved);
    if (back) Object.assign(kept, back); // (the new panel that was set aside)
  }
  /** Whether the depth model's answer is still to come. */
  const pending = (): boolean => !!kept.source && !kept.depth && !kept.failed;
  /** The shape's corners go from `from` towards `to` by `k`. */
  function between(from: Float32Array, to: Float32Array, k: number): void {
    const at = kept.loading!.positions;
    for (let i = 0; i < at.length; i++) at[i] = from[i]! + (to[i]! - from[i]!) * k;
    host.move(at);
  }
  /** Run `step` with the milliseconds since now, some ten times a second or as told, until it says it is done or the shape is stopped. */
  function moving(every: number, step: (ms: number) => boolean): void {
    const mine = ++run, from = performance.now();
    let last = 0;
    const tick = (now: number): void => {
      if (mine !== run || !active || !kept.loading) return;
      if (now - last >= every) { last = now; if (step(now - from)) return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  /** While the depth is read: the flat photo, and the light and shade's guess slowly coming up in it, to half its height at most. */
  function load(): void {
    const since = kept.loading?.since ?? performance.now();
    const relief = reliefOf(kept.source!, kept.found!, LOADING, kept.smoothing);
    const guess = cornered(panelMesh(relief, ...kept.sizes));
    relief.height.fill(0);
    const flat = cornered(panelMesh(relief, ...kept.sizes));
    kept.loading = { positions: flat.positions.slice(), uvs: flat.uvs, triangles: flat.triangles, since };
    const rise = (): void => between(flat.positions, guess.positions, 0.5 * (1 - Math.exp(-(performance.now() - since) / 10000)));
    rise();
    moving(100, () => { rise(); return false; });
  }
  /** The depth has come (or cannot): the moving shape goes over into it, and then the fine panel takes its place. */
  async function settle(): Promise<void> {
    const mine = run, { source } = kept, made = await thread.ask("panel", workNow(), LOADING, 0);
    // (something else has been asked for meanwhile: it sets the panel itself)
    if (!made || mine !== run || kept.source !== source || !kept.loading) return;
    const from = kept.loading.positions.slice(), to = made.mesh.positions;
    if (to.length !== from.length) return make();
    moving(0, (ms) => {
      const k = Math.min(1, ms / 1400);
      between(from, to, k * k * (3 - 2 * k));
      if (k < 1) return false;
      make();
      return true;
    });
  }
  function readingWords(): string {
    const how = took.get(kept.source!);
    if (!how) return "Drag to turn. The depth comes from the depth model.";
    if (how.local) return t("Read by the local server in {0} seconds. Drag to turn.", how.seconds);
    if (how.gpu) return t("Read on the graphics card in {0} seconds. Drag to turn.", how.seconds);
    return how.why ? t("Read on the processor in {0} seconds. Graphics card not used: {1}", how.seconds, how.why) : t("Read on the processor in {0} seconds. Drag to turn.", how.seconds);
  }
  function make(): void {
    if (kept.marking) return listShapes();
    if (!kept.source) return;
    run++;
    if (pending()) {
      kept.mesh = null;
      load();
      return show("Reading the depth. This can take a minute.");
    }
    void rebuild();
  }
  /** how many builds have been asked for, and the one now at work: changes made while it works are built together after it */
  let wanted = 0, building: Promise<void> | null = null;
  function rebuild(): Promise<void> {
    wanted++;
    return (building ??= (async () => {
      let done = 0;
      await null;
      while (done !== wanted && active && kept.source && !kept.marking && !pending()) {
        done = wanted;
        const mine = job, { source } = kept, made = await thread.ask("panel", workNow(), SHOWN);
        if (!made || mine !== job || kept.source !== source || kept.marking || pending()) continue;
        kept.loading = null;
        kept.mesh = made.mesh;
        shown = made.relief;
        panel.count(made.mesh.triangles.length / 3);
        if (sharpening()) show("Sharpening the detail");
        else if (kept.depth) show(readingWords());
        else show("The depth model could not run. The depth is guessed from light and shade.");
        if (fadeDue) { fadeDue = false; if (!colour) fade(0, 4000, 300); }
      }
      building = null;
    })().catch((e) => { building = null; console.warn("Scan to Impression:", e); }));
  }
  /** Ask the model for this panel's depth, once: the whole of it, then, if Sharp detail is up, its two halves again, larger, to sharpen it. */
  /** how long this panel's readings took, and where they were made: said to the person */
  const took = new WeakMap<Pixels, { seconds: number; gpu: boolean; why: string; local: boolean }>();
  async function read(): Promise<void> {
    const { source, found } = kept;
    if (!source || !found || kept.reading || kept.failed || (kept.depth && (kept.fine || !wantsSharp()))) return;
    kept.reading = true;
    const mine = job, began = performance.now();
    let depth = kept.depth, gpu = false, why = "", local = false;
    if (!depth) {
      depth = await model.read(inputOf(source, found.box, kept.sharp ? FIRST : MODEL));
      if (mine !== job) return; // (dropped meanwhile)
      gpu = !!depth && "gpu" in depth && depth.gpu === true;
      why = depth && "why" in depth ? String(depth.why) : "";
      local = !!depth && "local" in depth && depth.local === true;
      depths.set(source, depth ?? null);
      if (kept.source === source) {
        Object.assign(kept, { depth, failed: !depth });
        if (!kept.marking) { if (active && kept.loading) void settle(); else { kept.loading = null; make(); } }
      }
    }
    const first = !kept.depth || !took.has(source);
    if (depth && active && kept.source === source && wantsSharp()) {
      const sharp = await sharpen(source, found, depth);
      if (sharp) ({ gpu, why, local } = sharp);
    }
    if (mine !== job) return;
    if (first && depth && (kept.fine || !wantsSharp()) && kept.source === source) took.set(source, { seconds: Math.max(1, Math.round((performance.now() - began) / 1000)), gpu, why, local });
    kept.reading = false;
    if (kept.source !== source) return void read(); // (another photo or other corners were chosen meanwhile)
    // (the wait sign and the words are put right)
    if (active && !kept.marking && kept.depth) { if (kept.loading) waits(true); else make(); }
  }
  /** The panel read again, in two larger halves, for the finer shape. */
  async function sharpen(source: Pixels, found: Found, depth: Depth): Promise<{ gpu: boolean; why: string; local: boolean } | undefined> {
    const mine = job, [bx, by, bw, bh] = found.box, whole = resized(depth, bw, bh), shape = fineShape(whole);
    // (the surface-direction model where there is one: what it adds to the first reading is what Sharp detail sets; else the depth model's halves)
    const [width, rise] = kept.sizes, carvedIn = await surface.read(source, found.box, whole, rise / width);
    if (mine !== job || kept.source !== source) return;
    if (carvedIn) {
      fines.set(source, (kept.fine = { whole, add: carvedIn.data.map((v, i) => v - whole.data[i]!) }));
      // (the photo's light adds grain that this surface does not want: Fine detail, left as it came, goes to nothing)
      if (!again && kept.detail === USUAL_DETAIL) {
        kept.detail = 0;
        const [w, d, z] = kept.sizes;
        panel.set(kept.typed ?? { width: lengthTypedText(w), depth: lengthTypedText(d), thickness: lengthTypedText(z) }, kept.smoothing, kept.detail, kept.boost, kept.share, kept.filters, colour);
      }
      return { gpu: false, why: "", local: true };
    }
    let used = { gpu: false, why: "", local: false };
    for (const box of halves(bw, bh)) {
      if (kept.source === source && !kept.marking && !kept.loading) show("Sharpening the detail");
      const got = await model.read(inputOf(source, [bx + box[0], by + box[1], box[2], box[3]], largeSide(box[2], box[3])));
      if (mine !== job || !got || kept.source !== source) return;
      shape.add(box, got);
      used = { gpu: got.gpu, why: got.why, local: !!got.local };
    }
    const fine = { whole, add: shape.done() };
    fines.set(source, fine);
    kept.fine = fine;
    return used;
  }
  const wholePhoto = ({ w, h }: Photo): Corners => [[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]];
  /** The pixels the relief is made from, and which of them are panel. */
  function taken(corners: Corners | null, cut: boolean): { source: Pixels; found: Found } {
    const source: Pixels = corners ? straighten(kept.photo!, corners) : kept.photo!;
    return { source, found: cut ? findPanel(source) : { box: [0, 0, source.w, source.h], mask: new Uint8Array(source.w * source.h).fill(1) } };
  }
  /** What removing the background would take away, as four-cornered patches on the photo, to shade: a patch for each run along a row. */
  function removed(corners: Corners): [number, number][][] {
    const { source, found: { box: [x, y, w, h], mask } } = taken(corners, true), at = over(corners), patches: [number, number][][] = [];
    const cell = Math.max(2, Math.ceil(Math.max(source.w, source.h) / 160));
    const gone = (i: number, j: number): boolean => { const mx = i + (cell >> 1) - x, my = j + (cell >> 1) - y; return !(mx >= 0 && my >= 0 && mx < w && my < h && mask[my * w + mx]); };
    for (let j = 0; j < source.h; j += cell) for (let i = 0; i < source.w; i += cell) {
      if (!gone(i, j)) continue;
      const from = i;
      while (i + cell < source.w && gone(i + cell, j)) i += cell;
      const right = Math.min(source.w, i + cell), foot = Math.min(source.h, j + cell);
      patches.push([[from, j], [right, j], [right, foot], [from, foot]].map(([px, py]) => at(px! / source.w, py! / source.h)));
    }
    return patches;
  }
  /** The photo in the world view with its four marks, for the person to choose the part. Nothing is made until they say so. */
  function mark(): void {
    const { photo } = kept;
    if (!photo) return;
    run++;
    kept.loading = null;
    const corners = (kept.marking ?? kept.corners ?? wholePhoto(photo)).map((c) => [...c]) as Corners;
    kept.marking = corners;
    show(MARK_HELP);
    const { size } = flatPhoto();
    marks.show({
      photo: [photo.w, photo.h], size, y: -kept.sizes[2], corners, patches: kept.cut ? removed(corners) : [],
      grabbed: () => remember(),
      moved: (now) => { kept.marking = now; },
      set: () => { if (kept.cut && kept.marking) marks.patches(removed(kept.marking)); },
    });
    if (framed !== photo.picture) { framed = photo.picture; frame(); }
  }
  /** Make the panel from the part marked. */
  function made(): void {
    const { photo, marking } = kept;
    if (!photo || !marking) return;
    remember();
    const corners = marking.every(([x, y], i) => x === wholePhoto(photo)[i]![0] && y === wholePhoto(photo)[i]![1]) ? null : marking;
    kept.marking = null;
    marks.hide();
    // (the photo goes once the shape is there; Show photo brings it back)
    fading++; colour = false; panel.photo(false); seen = 1; fadeDue = true;
    // (the same choice as before keeps the depth already read; a change of Remove background forgets the source)
    if (kept.source && JSON.stringify(corners) === JSON.stringify(kept.corners)) make();
    else use(corners);
    // (the photo goes as the shape comes up; Show photo brings it back)
    void read();
  }
  /** The part of the photo the panel wears. */
  function pictureOf(source: Pixels, found: Found): HTMLCanvasElement {
    const [, , w, h] = found.box, picture = document.createElement("canvas");
    picture.width = w; picture.height = h;
    picture.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(cropPhoto(source, found.box).data), w, h), 0, 0);
    return picture;
  }
  function use(corners: Corners | null): void {
    const { source, found } = taken(corners, kept.cut);
    Object.assign(kept, { corners, source, found, picture: pictureOf(source, found), mesh: null, depth: null, fine: null, failed: false, loading: null, shapes: null, lines: null, paint: null });
    editing = false; chosen = -1;
    make();
  }
  async function take(bytes: Uint8Array): Promise<void> {
    const read_ = await readPhoto(bytes, SEEN), photo = read_?.fine ?? read_;
    if (!active) return;
    if (!photo) return show("This picture cannot be read.");
    keeper.now();
    remember();
    Object.assign(kept, { photo, source: null, found: null, picture: null, mesh: null, loading: null, corners: null, marking: null, cut: false, depth: null, failed: false, shapes: null, lines: null, paint: null });
    editing = false; chosen = -1;
    fading++; fadeDue = false; seen = 1; colour = true; panel.photo(true);
    mark();
  }
  /** The scan as it stands, to be written into its step. */
  function written(id: string): string {
    const photo = kept.photo!;
    let url = urls.get(photo);
    if (!url) urls.set(photo, (url = photo.picture.toDataURL("image/jpeg", 0.92)));
    const { corners, cut, sizes, smoothing, detail, boost, carved, share, filters, shapes, much, sharp, lines, paint } = kept;
    const saved: Saved = { v: 1, id, photo: url, corners, cut, sizes, smoothing, detail, boost, carved, share, filters, shapes, much, sharp, lines, paint, colour, finish: { ...finish } };
    return packScan(saved);
  }
  async function add(): Promise<void> {
    // (opened again and nothing changed: the step stays exactly as it is)
    if (redoing && !past.length) return cancel();
    // (not before its finer detail is back: the step would get a coarser panel than it has)
    if (again && sharpening()) return show("Sharpening the detail");
    await building;
    if (!kept.mesh) return;
    const scan = written(idOf(kept.photo!));
    const put = await putScan(host.session(), redoing, { stl: stlOf(kept.mesh), label: "Impression", scan });
    // (a change the model does not take leaves the panel open, so nothing is lost)
    if (!put) return show("The panel could not be added to the model.");
    cancel(); // (which keeps it in "Your scans")
    host.made({ ...put.session, message: !put.replaced ? "Panel added to the model" : put.sculpted ? "Later sculpting may still show the old shape" : "The panel was updated" });
  }
  /** The scan kept in a step, put back as it was when its panel was added. */
  const edit = (stepId: string): Promise<void> => reopen(sceneOf(host.session()).steps.find((s) => s.id === stepId)?.params.scan, stepId);
  /** A kept scan put back: into its step, or (`stepId` null) to be added to the model anew. */
  async function reopen(text: unknown, stepId: string | null): Promise<void> {
    const saved = typeof text === "string" ? unpackScan<Saved>(text) : null;
    const held = saved?.v === 1 ? await readPhoto(bytesOfDataUrl(saved.photo), SEEN) : null, photo = held?.fine ?? held;
    if (again) cancel();
    if (!saved || !photo) { api.open(); return show("This scan cannot be opened."); }
    const aside = kept.photo ? { ...kept, reading: false, loading: null } : null;
    cancel();
    parked = aside;
    active = true; framed = null;
    const [width, depth, thickness] = saved.sizes;
    panel.open({ width: lengthTypedText(width), depth: lengthTypedText(depth), thickness: lengthTypedText(thickness) });
    redoing = stepId; again = true;
    if (saved.id) ids.set(photo, saved.id);
    urls.set(photo, saved.photo);
    const { corners, cut, sizes, smoothing, detail, boost, carved, share, filters, shapes, much, sharp, lines, paint } = saved;
    Object.assign(kept, { photo, corners, cut, sizes, smoothing, detail, boost, carved, share, filters, much, sharp });
    const { source, found } = taken(corners, cut);
    Object.assign(kept, { source, found, picture: pictureOf(source, found), shapes, lines, paint });
    colour = saved.colour; seen = colour ? 1 : 0;
    Object.assign(finish, saved.finish);
    panel.sharp(sharp);
    panel.carved(carved);
    panel.set({ width: lengthTypedText(width), depth: lengthTypedText(depth), thickness: lengthTypedText(thickness) }, smoothing, detail, boost, share, filters, colour);
    keeper.seen();
    make();
    void read();
  }
  async function save(): Promise<void> {
    await building;
    if (!kept.picture || !kept.mesh) return;
    const blob = await new Promise<Blob | null>((done) => kept.picture!.toBlob(done, "image/jpeg", 0.92));
    if (!blob) return;
    const made = await thread.ask("panel", workNow(), SAVED, TRIANGLES);
    if (!made) return;
    webFiles.saveBytes("panel.glb", glbOf(made.mesh, new Uint8Array(await blob.arrayBuffer()), "image/jpeg"), "model/gltf-binary");
  }
  const api = {
    step,
    /** The sliders show what is set now (another window may have moved the light). */
    sync: () => { if (active) panel.sync(); },
    edit,
    /** A scan from "Your scans". */
    again: (scan: string): Promise<void> => reopen(scan, null),
    open(): void {
      if (again) cancel();
      const [width, depth, thickness] = kept.sizes;
      active = true; framed = null;
      panel.open(kept.typed ?? { width: lengthTypedText(width), depth: lengthTypedText(depth), thickness: lengthTypedText(thickness) });
      if (kept.photo && (kept.marking || !kept.source)) mark();
      else if (kept.source) { if (kept.mesh) show(kept.note); make(); void read(); }
      else show(null);
    },
    close,
    cancel,
    drop: (file: File) => void file.arrayBuffer().then((b) => take(new Uint8Array(b))),
    frame,
    box() {
      const mesh = kept.marking ? flatPhoto().part : kept.loading ?? kept.mesh;
      if (!mesh) return null;
      const lo: [number, number, number] = [Infinity, Infinity, Infinity], hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < mesh.positions.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k]!, mesh.positions[i]!); hi[k] = Math.max(hi[k]!, mesh.positions[i]!); }
      return { lo, hi };
    },
    get active(): boolean { return active; },
  };
  return api;
}
