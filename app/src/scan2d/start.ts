// The 2D scan system's wiring (`dec_scan_part`): the one thing the app calls. It may use every layer, as `main.ts` does.
import { t } from "../shared/i18n.ts";
import { typedLength, lengthTypedText } from "../shared/units.ts";
import type { Session } from "../interaction/session.ts";
import { createScanPanel, type ScanShown, type ScanAs, type ScanBox, type PatternSeen } from "./ui/scanpanel.ts";
import { cropPhoto, readPhoto, type Photo } from "../platform/photo.ts";
import { CLEANUPS, makeScanSketch, makeLineSketch, type ScanResult, type LineResult, type RepeatResult, scanPlacing, scanSpot } from "./interaction/scan.ts";
import { createScanTracer } from "./async.ts";
import type { PatternSettings } from "./worker.ts";
import type { Sheet } from "./interaction/scan.ts";
import { photoTrace } from "./interaction/enginefiles.ts";
import { run, scene as sceneOf, selection } from "../interaction/session.ts";
import type { Part, Plane } from "../operation/part.ts";
import type { TrialPart } from "../ui/view/trial.ts";
import { packScan, unpackScan, bytesOfDataUrl, newScanId } from "../compiler/scansaved.ts";
import { createScanKeeper, thumbOf } from "../platform/scan-shelf.ts";

/** What the 2D system needs of the app: the work as it is, and somewhere to put the work with the new sketch in it. */
export interface Scan2dHost {
  /** a part drawn in the world in place of the model; null: the model again */ show(part: TrialPart | null): void;
  /** the view looks at this upright box from the front; `under`: how far down the page a window covers it, to stay clear of (0: none) */ lookAt(lo: [number, number, number], hi: [number, number, number], under: number): void;
  /** how far along `u` and `v` from `at` a place on the page lies, on that flat plane; null: none */ onPlane(x: number, y: number, at: [number, number, number], u: [number, number, number], v: [number, number, number]): [number, number] | null;
  /** the camera as it is now, to be had back */ eye(): () => void;
  /** the sketch is opened to be drawn in, undo going no further back than step `from`; null: left */ sketch(id: string | null, from?: number): void;
  /** how near each pixel of the picture is, by the depth model, at the picture's own size; null: it cannot be read */ depth(picture: { data: Uint8ClampedArray; w: number; h: number }): Promise<Float32Array | null>;
  /** the press is on the world view itself */ inView(target: EventTarget | null): boolean; session(): Session; made(session: Session): void }

/** The longest side a part's outline is read at. */
const FINE_SIDE = 1600;

/** A scan as "Your scans" keeps it (`dec_scan_reopen`): the picture and every setting; the width in mm. */
type V = [number, number];
type Map2 = (p: V) => V;
/** The projective map (a flat thing seen at a slant) that best takes each `from` to its `to`; null with too little to go on. */
function fit(from: V[], to: V[]): Map2 | null {
  if (from.length < 4) return null;
  const norm = (points: V[]) => {
    const cx = points.reduce((t, p) => t + p[0], 0) / points.length, cy = points.reduce((t, p) => t + p[1], 0) / points.length;
    const s = points.reduce((t, p) => t + Math.hypot(p[0] - cx, p[1] - cy), 0) / points.length || 1;
    return { cx, cy, s };
  };
  const a = norm(from), b = norm(to), M = Array.from({ length: 8 }, () => new Array<number>(9).fill(0));
  from.forEach((p, i) => {
    const x = (p[0] - a.cx) / a.s, y = (p[1] - a.cy) / a.s, X = (to[i]![0] - b.cx) / b.s, Y = (to[i]![1] - b.cy) / b.s;
    for (const [row, value] of [[[x, y, 1, 0, 0, 0, -x * X, -y * X], X], [[0, 0, 0, x, y, 1, -x * Y, -y * Y], Y]] as const) {
      for (let r = 0; r < 8; r++) { for (let c = 0; c < 8; c++) M[r]![c]! += row[r]! * row[c]!; M[r]![8]! += row[r]! * value; }
    }
  });
  for (let c = 0; c < 8; c++) {
    let best = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[best]![c]!)) best = r;
    [M[c], M[best]] = [M[best]!, M[c]!];
    if (Math.abs(M[c]![c]!) < 1e-9) return null;
    for (let r = 0; r < 8; r++) if (r !== c) { const f = M[r]![c]! / M[c]![c]!; for (let k = c; k < 9; k++) M[r]![k]! -= f * M[c]![k]!; }
  }
  const h = M.map((row, i) => row[8]! / row[i]!);
  return ([px, py]) => {
    const x = (px - a.cx) / a.s, y = (py - a.cy) / a.s, w = h[6]! * x + h[7]! * y + 1;
    return [(h[0]! * x + h[1]! * y + h[2]!) / w * b.s + b.cx, (h[3]! * x + h[4]! * y + h[5]!) / w * b.s + b.cy];
  };
}

interface Saved { v: 1; id: string; photo: string; as: ScanAs; level: number; /** false: the camera's slant is left as photographed (absent in scans kept before) */ tilt?: boolean; sheet?: Sheet | null; detail: number; dark: number; area: ScanBox | null; erased: { x: number; y: number; r: number }[]; removed: number[]; patterns: PatternSettings | null; width: number; /** the depth reading changed the outline */ deep?: boolean }

export function createScan2d(host: Scan2dHost): { open(): void; /** the screen is up */ readonly active: boolean; /** a picture dropped on the page */ drop(file: File): void; /** put away */ close(): void; /** the view brought back to the picture */ frame(): void; /** the box round the picture as it stands; null: none does */ box(): { lo: [number, number, number]; hi: [number, number, number] } | null; /** a scan from "Your scans" */ again(text: string, sketch?: string | null): Promise<void> } {
  // Scan part (`dec_scan_part`, `dec_scan_line_art`): the picture and what was made of it are kept while the window is up; how to scan (kind, cleanup) while the page is
  const scan: { photo: Photo | null; result: ScanResult | LineResult | RepeatResult | null; /** the copies of a repeated shape left out by hand */ removed: number[]; as: ScanAs; level: number; tilt: boolean; sheet: Sheet | null; /** a scan opened again keeps the length it was made with */ ownLength: boolean; /** the depth reading changed the outline */ deep: boolean; detail: number; dark: number; /** only this box of the picture is traced */ area: ScanBox | null; erased: { x: number; y: number; r: number }[]; width: string; note: string | null; /** the trace is being worked out */ busy: boolean; /** patterns asked for in line art: which are used and how far (`dec_scan_compose`) */ patterns: PatternSettings | null } = { photo: null, result: null, removed: [], as: "part", level: 1, tilt: true, sheet: null, ownLength: false, deep: false, detail: 30, dark: 50, area: null, erased: [], width: "", note: null, busy: false, patterns: null };
  const scanTracer = createScanTracer(); // (in a thread of its own: the page is never held)
  /** the name in "Your scans" of the one opened again, and what was on the screen before it */
  let parked: typeof scan | null = null, showing = false;
  /** each picture's name in "Your scans" (another picture is another entry), and the picture as it was written, so that it is not compressed again and again */
  const ids = new WeakMap<Photo, string>(), urls = new WeakMap<HTMLCanvasElement, string>();
  /** The scan as it stands, to be kept; none without a picture. */
  function written(): { id: string; text: string } | null {
    const photo = scan.photo;
    if (!photo) return null;
    let id = ids.get(photo);
    if (!id) ids.set(photo, (id = newScanId()));
    const { as, level, tilt, sheet, detail, dark, area, erased, removed, patterns } = scan, of = (as === "part" ? sourceOf(photo) : photo).picture;
    let url = urls.get(of);
    if (!url) urls.set(of, (url = of.toDataURL("image/jpeg", 0.92)));
    const saved: Saved = { v: 1, id, photo: url, as, level, tilt, sheet, detail, dark, area, erased, removed, patterns, width: lengthNow(), ...(as === "part" && scan.deep ? { deep: true } : {}) };
    return { id, text: packScan(saved) };
  }
  const keeper = createScanKeeper(() => { const w = showing ? written() : null; return w && { id: w.id, method: "sketch", scan: w.text, thumb: () => thumbOf(scan.photo!.picture) }; });
  const NOT_MADE = "The sketch could not be made.";
  const SCAN_HELP = "A flat part on a plain background, shot from above.";
  const FAINT_HELP = "The part is close in colour to what it lies on. Try a sheet of a very different colour.";
  const SHEET_HELP = "Lay the part on the sheet, with all four corners in the picture, on a surface of another colour.";
  const NO_SHEET = "No sheet was found. Show all four corners, on a surface of another colour.";
  const ERASE_HELP = "Paint over the picture to erase lines.";
  const repeatOf = (): RepeatResult | null => (scan.result && "copies" in scan.result ? scan.result : null);
  function scanHelp(): string | null {
    if (scan.as === "part") return !scan.result ? (scan.sheet ? SHEET_HELP : SCAN_HELP) : "noSheet" in scan.result && scan.result.noSheet ? NO_SHEET : "faint" in scan.result && scan.result.faint ? FAINT_HELP : null;
    if (scan.as !== "repeat") return scan.result ? ERASE_HELP : null;
    if (!scan.area) return "Choose area round one copy of the shape.";
    const r = repeatOf();
    return !r ? null : r.why === "few" ? "Too few copies to combine: this is one copy alone." : r.why === "disagree" ? "The copies do not agree well enough to combine: this is one copy alone." : "Press a box on the picture to leave that copy out or put it back.";
  }
  /** The dabs are kept on the whole picture; the tracer works on the area. */
  const scanErased = () => scan.erased.map((d) => ({ x: d.x - (scan.area?.[0] ?? 0), y: d.y - (scan.area?.[1] ?? 0), r: d.r }));
  const scanSettings = () => (scan.as === "repeat" ? { as: scan.as, box: scan.area!, removed: scan.removed, dark: scan.dark } : scan.as === "part" ? { as: scan.as, level: scan.level, tilt: scan.tilt, sheet: scan.sheet } : scan.as === "filled" ? { as: scan.as, dark: scan.dark, erased: scanErased() } : { as: scan.as, detail: scan.detail, erased: scanErased(), ...(scan.patterns ? { patterns: scan.patterns } : {}) });
  const patternsOf = (): PatternSeen[] | null => (scan.result && "patterns" in scan.result ? (scan.result.patterns as PatternSeen[]) : null);
  /** What was traced, set back where its area lies on the picture. */
  const scanLines = (): [number, number][][] => { const [x, y] = scan.area ?? [0, 0]; const k = scan.photo ? sourceOf(scan.photo).w / scan.photo.w : 1; const paper = scan.result && "sheet" in scan.result ? scan.result.sheet : undefined;
    return [...(scan.result?.lines ?? []), ...(paper ? [[...paper, paper[0]!]] : [])].map((l) => l.map(([px, py]): [number, number] => [px / k + x, py / k + y])); };
  const scanShown = (): ScanShown => (keeper.soon(), { length: typed, by: sizeBy(),  picture: scan.photo?.picture ?? null, lines: scanLines(), area: scan.area, note: scan.note ? t(scan.note) : null, as: scan.as, erased: scan.erased.length > 0, repeat: scanRepeat(), patterns: scan.patterns && patternsOf(), perfect: scan.patterns?.perfect ?? 0, strict: scan.patterns?.strict ?? 0, sheet: scan.sheet, measured: scan.as === "part" && !scan.ownLength && scan.result && "length" in scan.result && scan.result.length ? lengthTypedText(Math.round(scan.result.length * 10) / 10) : null, tilt: scan.as === "part" && !scan.sheet && !!scan.result && (!scan.tilt || ("tilted" in scan.result && scan.result.tilted)) ? scan.tilt : null, sketched: !!live, asks });
  // Any one line or circle of the sketch can set the size of all of it (`dec_scan_size_by_part`): which one, counted among the sketch's
  // lines and circles, so that it is the same one after the sketch is made anew at another size.
  let anchor: number | null = null;
  function drawnParts(): { all: Record<string, Part>; drawn: Part[] } {
    const all = sceneOf(host.session()).parts as Record<string, Part>;
    const sketchOf = (ref: string): string | undefined => { const c = all[ref]; return c && "sketch" in c ? c.sketch : undefined; };
    return { all, drawn: Object.values(all).filter((p) => (p.kind === "line" && sketchOf(p.a) === live) || (p.kind === "circle" && sketchOf(p.center) === live)) };
  }
  /** The size of the one chosen: a circle across, an arc's radius, a straight line's length, millimetres. */
  function sizeOfAnchor(): { what: "Diameter" | "Radius" | "Length"; mm: number } | null {
    if (!live || anchor === null) return null;
    const { all, drawn } = drawnParts(), p = drawn[anchor];
    if (p?.kind === "circle") return { what: "Diameter", mm: 2 * p.radius };
    if (p?.kind !== "line" || p.spline || p.exact) return null;
    const at = (ref: string | undefined) => { const c = ref ? all[ref] : undefined; return c?.kind === "corner" ? c.at : null; };
    const a = at(p.a), b = at(p.b), centre = at(p.center);
    if (!a || !b) return null;
    const apart = (x: readonly number[], y: readonly number[]) => Math.hypot(x[0]! - y[0]!, x[1]! - y[1]!, x[2]! - y[2]!);
    if (centre) return { what: "Radius", mm: apart(a, centre) };
    return p.bulge ? { what: "Radius", mm: apart(a, b) * (0.25 + p.bulge ** 2) / (2 * Math.abs(p.bulge)) } : { what: "Length", mm: apart(a, b) };
  }
  const sizeBy = (): ScanShown["by"] => { const got = sizeOfAnchor(); return got && { what: got.what, text: lengthTypedText(Math.round(got.mm * 1000) / 1000) }; };
  /** A press in the view has chosen in the sketch: one line or circle (or a circle's middle) sets the size; anything else, the longest length again. */
  function picked(): void {
    if (!showing || !live) return;
    const chosen = selection(host.session()), { drawn } = drawnParts(), only = chosen.length === 1 ? chosen[0] : undefined;
    const i = only ? drawn.findIndex((p) => p.ref === only || (p.kind === "circle" && p.center === only)) : -1;
    anchor = i < 0 ? null : i;
    scanPanel.show(scanShown());
  }
  function scanRepeat(): ScanShown["repeat"] {
    const r = repeatOf();
    return r && scan.area ? { copies: r.copies, combined: r.combined, count: r.count, one: r.one, unit: r.unit, lines: r.lines, size: [scan.area[2], scan.area[3]] } : null;
  }
  /** The picture, or its chosen area, handed to the tracer; a repeated shape looks for its copies in the whole picture, once one is boxed. */
  /** A part's outline is traced on the larger reading of the picture, where the file has one: small holes and fine edges. */
  const sourceOf = (photo: Photo): Photo => (scan.as === "part" && photo.fine ? photo.fine : photo);
  function scanTrace(): void {
    scan.result = null;
    if (scan.photo && !(scan.as === "repeat" && !scan.area)) {
      const source = sourceOf(scan.photo), k = source.w / scan.photo.w;
      const area = scan.area?.map((v) => Math.round(v * k)) as ScanBox | undefined;
      if (area) { area[2] = Math.min(area[2], source.w - area[0]); area[3] = Math.min(area[3], source.h - area[1]); }
      const shot = scan.as !== "repeat" && area ? cropPhoto(source, area) : source;
      return void (scan.as === "part" && !scan.sheet ? traceDeeply(shot) : scanAwait(scanTracer.trace(shot, scanSettings())));
    }
    Object.assign(scan, { busy: false, note: scan.photo ? scanHelp() : scan.note });
    refresh();
  }
  // A part lying on something is traced at once from the picture alone, then the depth model is asked which side of the outline is part and
  // which shadow (`dec_scan_depth_shadow`). A scan kept with that reading in it is read so from the start, to stand as it was left.
  async function traceDeeply(shot: { data: Uint8ClampedArray; w: number; h: number }): Promise<void> {
    const of = picture, mine = () => showing && of === picture && scan.as === "part" && !scan.sheet;
    if (scan.deep) {
      Object.assign(scan, { busy: true, note: "Tracing the photo…" });
      scanPanel.show(scanShown());
      const depth = await host.depth(shot);
      if (mine()) await scanAwait(scanTracer.trace(depth ? { ...shot, depth } : shot, scanSettings()));
      return;
    }
    await scanAwait(scanTracer.trace(shot, scanSettings()));
    if (!mine()) return;
    const depth = await host.depth(shot);
    if (!depth || !mine()) return;
    const result = await scanTracer.deepen(depth, scanSettings());
    if (!result || !mine() || !("pieces" in result) || ("unchanged" in result && result.unchanged)) return;
    Object.assign(scan, { busy: false, result, deep: true, note: scanHelp() });
    refresh();
  }
  // The sketch is made for real as soon as there is a trace and stands open over its picture, which is laid on the sketch's plane and bent
  // to lie under the traced lines (`dec_scan_live_sketch`).
  /** the picture lies this far behind its plane: a hair, or from a slant the sketch would seem to be beside it */
  const BEHIND = 0.01;
  type Vec = [number, number, number];
  let standing: { at: Vec; u: Vec; v: Vec; flat: boolean; back: Map2; lo: Vec; hi: Vec; of: HTMLCanvasElement; kind: string } | null = null;
  /** before the window changed anything; the sketch it made or opened; the history as the window left it (null: edited from the start); what the sketch was made from */
  let base: Session | null = null, live: string | null = null, mark: Mark | null = null, built = "", asks = false, typed = "", picture = 0;
  type Mark = { cursor: number; count: number; last: unknown };
  const markOf = (s: Session): Mark => ({ cursor: s.history.cursor, count: s.history.commands.length, last: s.history.commands[s.history.commands.length - 1] });
  const edited = (): boolean => { if (!live) return false; const now = markOf(host.session()); return !mark || now.cursor !== mark.cursor || now.count !== mark.count || now.last !== mark.last; };
  const lengthNow = (): number => { const mm = typedLength(typed); return mm !== null && mm > 0 ? mm : 100; };
  /** what stands in the length box cannot be read as a size above 0 (`in_4151`: it is said, not taken as 100) */
  const lengthBad = (text: string): boolean => { const mm = typedLength(text); return mm === null || !(mm > 0); };
  const BAD_LENGTH = "Type a size above 0.";
  /** the length a sheet measured, while it stands in the box, and what stood there before it (`in_4151`) */
  let sheetLength = "", handLength = "";
  const traced = (): ScanResult | LineResult | RepeatResult | null => (scan.busy || !scan.result || ("noSheet" in scan.result && scan.result.noSheet) ? null : scan.result);
  /** Pairs of a place in the picture and the place on the plane it belongs to, from the traced lines. */
  function pairs(before: Session): { plane: Plane; free: boolean; from: V[]; to: V[] } | null {
    // (the last trace stands while the next is made)
    const result = scan.result && !("noSheet" in scan.result && scan.result.noSheet) ? scan.result : null;
    const placing = result && scanPlacing(before, result, lengthNow(), from);
    if (!result || !placing) return null;
    const lines = scanLines(), out = { plane: placing.plane, free: placing.free, from: [] as V[], to: [] as V[] };
    const own = "curves" in result ? result.lines : result.pieces.map((p) => photoTrace.sample(p, 64) as V[]);
    own.forEach((line, i) => line.forEach((p, j) => { const px = lines[i]?.[j]; if (px && j % 4 === 0) { out.from.push(px); out.to.push("curves" in result ? placing.to(result.lines[i]![j]!) : placing.to(p)); } }));
    return out;
  }
  function stand(canvas: HTMLCanvasElement | null, seen: { opacity: number; front: boolean } = { opacity: 1, front: false }): void {
    const photo = scan.photo;
    if (!showing) return; // (an answer that comes after the window is shut draws nothing)
    if (!canvas || !photo) { standing = null; host.show(null); return; }
    const got = pairs(base ?? host.session());
    let plane: { at: Vec; u: Vec; v: Vec }, flat = true, ahead: Map2, back: Map2;
    const fitted = got && fit(got.from, got.to), unfitted = got && fit(got.to, got.from);
    if (got && fitted && unfitted) { plane = got.plane as unknown as { at: Vec; u: Vec; v: Vec }; flat = got.free; ahead = fitted; back = unfitted; }
    else { // (nothing traced yet: the whole picture, upright on ZX, as long as the length typed)
      const mm = lengthNow() / Math.max(canvas.width, canvas.height);
      plane = { at: [0, 0, 0], u: [1, 0, 0], v: [0, 0, 1] };
      const left = scanSpot(base ?? host.session(), canvas.width * mm, from); // (clear of what is drawn already)
      ahead = ([x, y]) => [left + x * mm, (canvas.height - y) * mm];
      back = ([x, y]) => [(x - left) / mm, canvas.height - y / mm];
    }
    const { at, u, v } = plane, n: Vec = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const origin = at.map((c, i) => c - n[i]! * BEHIND) as Vec;
    const N = 24, positions = new Float32Array((N + 1) * (N + 1) * 3), uvs = new Float32Array((N + 1) * (N + 1) * 2), triangles = new Uint32Array(N * N * 6);
    const lo: Vec = [Infinity, Infinity, Infinity], hi: Vec = [-Infinity, -Infinity, -Infinity];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i, [a, b] = ahead([canvas.width * i / N, canvas.height * j / N]);
      for (let c = 0; c < 3; c++) { const value = origin[c]! + u[c]! * a + v[c]! * b; positions[3 * k + c] = value; lo[c] = Math.min(lo[c]!, value); hi[c] = Math.max(hi[c]!, value); }
      uvs.set([i / N, j / N], 2 * k);
      if (i < N && j < N) triangles.set([k, k + N + 1, k + N + 2, k, k + N + 2, k + 1], 6 * (j * N + i));
    }
    const size = (low: Vec, high: Vec): number => Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]);
    const kind = `${scan.as} ${!!got}`, fresh = standing?.of !== photo.picture || standing.kind !== kind || Math.abs(size(lo, hi) / size(standing.lo, standing.hi) - 1) > 0.2;
    standing = { at: origin, u, v, flat, back, lo, hi, of: photo.picture, kind };
    host.show({ positions, uvs, triangles, picture: canvas, beside: true, ...seen });
    // (looked at again for a new picture, its first trace, another way of scanning and another size)
    if (fresh && flat) requestAnimationFrame(frame); // (the window has its height by then)
  }
  function frame(): void {
    if (standing) host.lookAt(standing.lo, standing.hi, scanPanel.covers());
  }
  const keyNow = (): string => JSON.stringify([picture, scanSettings(), scan.area, lengthNow(), scan.deep]);
  /** The trace made into the sketch, or made anew; one edited by hand only when the person says so (`force`). */
  function draw(force = false): void {
    const result = traced();
    if (!showing || !result) return;
    const key = keyNow();
    base ??= host.session();
    if (!force && key === built) return;
    if (!force && live && !mark && !built) { built = key; host.sketch(live, base.history.cursor); return; } // (a scan opened again stands as it was left)
    if (!force && edited()) { asks = true; return; }
    const keep = { replace: force ? live : from }, on = force ? host.session() : base;
    const done = "curves" in result ? makeLineSketch(on, result, lengthNow(), keep) : makeScanSketch(on, result, lengthNow(), keep);
    asks = false;
    if (!done.made || !done.sketch) { scan.note = NOT_MADE; return; }
    built = key;
    if (scan.note === NOT_MADE) scan.note = scanHelp();
    live = done.sketch;
    host.made(done.session);
    mark = markOf(done.session);
    host.sketch(live, base.history.cursor);
  }
  /** Nothing traced as things stand (no part, no sheet, no copy boxed): a sketch of an earlier setting does not stay, unless edited by hand. */
  function undraw(): void {
    if (scan.busy || traced() || !base || !live || edited()) return;
    host.sketch(null);
    host.made(base);
    live = mark = null; built = "";
  }
  /** Shown as it is now: the sketch first, so the picture is not drawn under lines that are not there. */
  function refresh(): void {
    undraw();
    draw();
    scanPanel.show(scanShown());
  }
  const scanPanel = createScanPanel(document.body, CLEANUPS, {
    world: (canvas, _typed, seen) => stand(canvas, seen),
    spot: (x, y) => { const at = standing && host.onPlane(x, y, standing.at, standing.u, standing.v); return at ? standing!.back(at) : null; },
    inView: (target) => host.inView(target),
    sized: (width) => {
      scan.ownLength = true; sheetLength = "";
      // (a length that cannot be read is said, and the sketch stays at the last one that could; an empty box is still being typed, `in_4151`)
      if (lengthBad(width)) { if (width.trim()) scan.note = BAD_LENGTH; return scanPanel.show(scanShown()); }
      typed = width;
      if (scan.note === BAD_LENGTH) scan.note = scan.busy ? "Tracing the photo…" : scanHelp();
      refresh();
    },
    picked,
    sizedBy: (text) => {
      const got = sizeOfAnchor(), mm = typedLength(text);
      if (!got || !(got.mm > 0)) return;
      if (mm === null || !(mm > 0)) { scan.note = BAD_LENGTH; return scanPanel.show(scanShown()); }
      scan.ownLength = true; sheetLength = "";
      typed = lengthTypedText(lengthNow() * mm / got.mm);
      if (scan.note === BAD_LENGTH) scan.note = scanHelp();
      refresh();
    },
    keep: () => { built = keyNow(); asks = false; scanPanel.show(scanShown()); },
    replace: () => { draw(true); scanPanel.show(scanShown()); },
    take: (file) => void scanTake(file),
    as: (what) => { scan.as = what; scan.patterns = null; scanTrace(); },
    find: () => { scan.patterns = { on: null, perfect: 60, strict: 45 }; scanAgain(); },
    pattern: (i, on) => { const seen = patternsOf(); if (!scan.patterns || !seen) return; scan.patterns = { ...scan.patterns, on: seen.map((p, k) => (k === i ? on : p.on)) }; scanAgain(); },
    perfect: (value) => { if (scan.patterns) { scan.patterns = { ...scan.patterns, perfect: value }; scanAgain(); } },
    strict: (value) => { if (scan.patterns) { scan.patterns = { ...scan.patterns, strict: value }; scanAgain(); } },
    cleanup: (level) => { scan.level = level; scanAgain(); },
    tilt: (on) => { scan.tilt = on; scanAgain(); },
    sheet: (sheet) => { Object.assign(scan, { sheet, ownLength: false }); if (scan.photo) scanTrace(); else { scan.note = scanHelp(); scanPanel.show(scanShown()); } },
    detail: (value) => { scan.detail = value; scanAgain(); },
    dark: (value) => { scan.dark = value; scanAgain(); },
    area: (box) => { if (!scan.photo) return; Object.assign(scan, { area: box, removed: [], patterns: null }); scanTrace(); },
    press: (x, y) => {
      const i = repeatOf()?.copies.findIndex((c, k) => k > 0 && x >= c.box[0] && x < c.box[0] + c.box[2] && y >= c.box[1] && y < c.box[1] + c.box[3]) ?? -1;
      if (i < 0) return;
      scan.removed = scan.removed.includes(i) ? scan.removed.filter((k) => k !== i) : [...scan.removed, i];
      scanAgain();
    },
    erase: (x, y, r) => { scan.erased.push({ x, y, r }); },
    unerase: () => { scan.erased = []; scanAgain(); },
    make: (width) => scanMake(width),
    close: () => cancel(),
  });
  /** Cancel: the project as it was before the window changed it. */
  function cancel(): void {
    host.sketch(null);
    if (base) host.made(base);
    eyeBack?.();
    shut();
  }
  let eyeBack: (() => void) | null = null;
  /** The screen shut; after a scan opened again, what was there before comes back. */
  function shut(): void {
    keeper.now(); // (however it is left: nothing of the work is lost)
    scanPanel.close();
    stand(null);
    showing = false;
    base = live = mark = null; anchor = null; built = ""; asks = false; typed = ""; sheetLength = handLength = "";
    from = null; eyeBack = null;
    picture++; // (an answer still on its way is for no one)
    // what was scanned is done with: its sketch holds the picture now, so the next scan starts empty
    Object.assign(scan, { photo: null, result: null, removed: [], ownLength: false, deep: false, area: null, erased: [], width: "", note: null, busy: false, patterns: null });
    if (parked) { Object.assign(scan, parked, { busy: false }); parked = null; }
  }
  /** the sketch the window was opened from, to be made anew */
  let from: string | null = null;
  async function again(text: string, sketch: string | null = null): Promise<void> {
    keeper.now();
    const saved = unpackScan<Saved>(text);
    const photo = saved?.v === 1 ? await readPhoto(bytesOfDataUrl(saved.photo), FINE_SIDE) : null;
    if (!saved || !photo) { scanOpen(); scan.note = "This scan cannot be opened."; return scanPanel.show(scanShown()); }
    parked ??= { ...scan };
    from = sketch;
    live = sketch; mark = null; built = ""; base = null;
    typed = lengthTypedText(saved.width);
    ids.set(photo, saved.id);
    const { as, level, tilt = true, sheet = null, deep = false, detail, dark, area, erased, removed, patterns } = saved;
    Object.assign(scan, { photo, result: null, as, level, tilt, sheet, deep, ownLength: true, detail, dark, area, erased, removed, patterns, width: lengthTypedText(saved.width), note: null, busy: false });
    scanOpen();
    keeper.seen();
    scanTrace();
  }
  function scanOpen(): void {
    eyeBack ??= host.eye();
    showing = true;
    typed ||= scan.width || lengthTypedText(100);
    scan.note = scan.busy ? "Tracing the photo…" : scanHelp();
    scanPanel.open(scan.level, scan.detail, scan.dark, scan.width || lengthTypedText(100));
    scanPanel.show(scanShown());
  }
  async function scanTake(file: File): Promise<void> {
    const photo = await readPhoto(new Uint8Array(await file.arrayBuffer()), FINE_SIDE);
    if (!showing) return;
    if (!photo) { scan.note = "This picture cannot be read."; return scanPanel.show(scanShown()); }
    picture++;
    keeper.now();
    Object.assign(scan, { photo, result: null, tilt: true, ownLength: false, deep: false, erased: [], removed: [], area: null, patterns: null });
    scanTrace();
  }
  /** A dial or the eraser moved: choose again (the drawing shown stays until the new one is ready). */
  function scanAgain(): void {
    if (scan.result || scan.busy) void scanAwait(scanTracer.again(scanSettings()));
  }
  /** Say the work is going on, then show what came of it, unless a later question has taken its place. */
  async function scanAwait(answer: Promise<ScanResult | LineResult | RepeatResult | null | undefined>): Promise<void> {
    Object.assign(scan, { busy: true, note: "Tracing the photo…" });
    scanPanel.show(scanShown());
    const of = picture, result = await answer;
    if (result === undefined || of !== picture) return;
    Object.assign(scan, { busy: false, result });
    scan.note = result ? scanHelp() : scan.as === "part" ? "No part was found. Try a plainer background." : scan.as === "filled" ? "No shapes were found. Try another darkness." : "No lines were found. Try another picture.";
    // (the length the sheet under the part measured is the one the sketch is made with)
    const measured = scan.as === "part" && !scan.ownLength && result && "length" in result && result.length ? lengthTypedText(Math.round(result.length * 10) / 10) : "";
    if (measured) { if (!sheetLength) handLength = typed; typed = sheetLength = measured; }
    else { if (sheetLength && !scan.ownLength && typed === sheetLength) typed = handLength; sheetLength = ""; } // (no sheet in this picture: the other one's measure does not size it, `in_4151`)
    refresh();
  }
  /** Done: the sketch stays as it stands, and keeps its scan so that it can be opened again. */
  function scanMake(width: string): void {
    if (scan.busy) return;
    // (Done makes nothing at a length that cannot be read: the window stays; with the box not shown, nothing traced, it closes at the last length as before, `in_4151`)
    if (lengthBad(width)) { if (scan.photo && scanLines().length) { scan.note = BAD_LENGTH; return scanPanel.show(scanShown()); } width = typed; }
    typed = width;
    draw();
    const s = host.session(), part = live && Object.values(sceneOf(s).parts).find((p) => p.kind === "corner" && p.sketch === live);
    const made = live && part ? written() : null;
    if (made && part) {
      scan.width = width;
      keeper.now();
      host.sketch(null);
      host.made({ ...run(s, { type: "sketchScan", ref: part.ref, scan: made.text }), message: "Sketch made from the photo" });
    } else host.sketch(null);
    shut();
  }
  return {
    get active() { return showing; },
    close: () => { if (showing) { if (live && !scan.busy) scanMake(typed); else shut(); } }, // (left for another thing: what was made stays)
    frame,
    box: () => standing && { lo: standing.lo, hi: standing.hi },
    drop: (file) => void scanTake(file), open: () => { if (parked) shut(); scanOpen(); }, again };
}
