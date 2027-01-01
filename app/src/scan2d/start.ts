// The 2D scan system's wiring (`dec_scan_part`): the one thing the app calls. It may use every layer, as `main.ts` does.
import { t } from "../shared/i18n.ts";
import { typedLength, lengthTypedText } from "../shared/units.ts";
import type { Session } from "../interaction/session.ts";
import { createScanPanel, type ScanShown, type ScanAs, type ScanBox, type PatternSeen } from "./ui/scanpanel.ts";
import { cropPhoto, readPhoto, type Photo } from "../platform/photo.ts";
import { CLEANUPS, makeScanSketch, makeLineSketch, type ScanResult, type LineResult, type RepeatResult, scanSpot } from "./interaction/scan.ts";
import { createScanTracer } from "./async.ts";
import type { PatternSettings } from "./worker.ts";
import type { Sheet } from "./interaction/scan.ts";
import type { TrialPart } from "../ui/view/trial.ts";
import { packScan, unpackScan, bytesOfDataUrl, newScanId } from "../compiler/scansaved.ts";
import { keepScan, thumbOf } from "../platform/scan-shelf.ts";

/** What the 2D system needs of the app: the work as it is, and somewhere to put the work with the new sketch in it. */
export interface Scan2dHost {
  /** a part drawn in the world in place of the model; null: the model again */ show(part: TrialPart | null): void;
  /** the view looks at this upright box from the front; `under`: how far down the page a window covers it, to stay clear of (0: none) */ lookAt(lo: [number, number, number], hi: [number, number, number], under: number): void;
  /** the x and z of the upright plane at `y` under a place on the page; null: none */ onWall(x: number, y: number, at: number): [number, number] | null;
  /** the press is on the world view itself */ inView(target: EventTarget | null): boolean; session(): Session; made(session: Session): void }

/** The longest side a part's outline is read at. */
const FINE_SIDE = 1600;

/** A scan as "Your scans" keeps it (`dec_scan_reopen`): the picture and every setting; the width in mm. */
interface Saved { v: 1; id: string; photo: string; as: ScanAs; level: number; /** false: the camera's slant is left as photographed (absent in scans kept before) */ tilt?: boolean; sheet?: Sheet | null; detail: number; dark: number; area: ScanBox | null; erased: { x: number; y: number; r: number }[]; removed: number[]; patterns: PatternSettings | null; width: number }

export function createScan2d(host: Scan2dHost): { open(): void; /** the screen is up */ readonly active: boolean; /** a picture dropped on the page */ drop(file: File): void; /** put away */ close(): void; /** the view brought back to the picture */ frame(): void; /** the box round the picture as it stands; null: none does */ box(): { lo: [number, number, number]; hi: [number, number, number] } | null; /** a scan from "Your scans" */ again(text: string, sketch?: string | null): Promise<void> } {
  // Scan part (`dec_scan_part`, `dec_scan_line_art`): the picture and what was made of it are kept while the page is, so the screen comes back as it was left
  const scan: { photo: Photo | null; result: ScanResult | LineResult | RepeatResult | null; /** the copies of a repeated shape left out by hand */ removed: number[]; as: ScanAs; level: number; tilt: boolean; sheet: Sheet | null; /** a scan opened again keeps the length it was made with */ ownLength: boolean; detail: number; dark: number; /** only this box of the picture is traced */ area: ScanBox | null; erased: { x: number; y: number; r: number }[]; width: string; note: string | null; /** the trace is being worked out */ busy: boolean; /** patterns asked for in line art: which are used and how far (`dec_scan_compose`) */ patterns: PatternSettings | null } = { photo: null, result: null, removed: [], as: "part", level: 1, tilt: true, sheet: null, ownLength: false, detail: 30, dark: 50, area: null, erased: [], width: "", note: null, busy: false, patterns: null };
  const scanTracer = createScanTracer(); // (in a thread of its own: the page is never held)
  /** the name in "Your scans" of the one opened again, and what was on the screen before it */
  let scanId: string | null = null, parked: typeof scan | null = null, showing = false;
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
  const scanShown = (): ScanShown => ({ picture: scan.photo?.picture ?? null, lines: scanLines(), area: scan.area, note: scan.note ? t(scan.note) : null, as: scan.as, erased: scan.erased.length > 0, repeat: scanRepeat(), patterns: scan.patterns && patternsOf(), perfect: scan.patterns?.perfect ?? 0, strict: scan.patterns?.strict ?? 0, sheet: scan.sheet, measured: scan.as === "part" && !scan.ownLength && scan.result && "length" in scan.result && scan.result.length ? lengthTypedText(Math.round(scan.result.length * 10) / 10) : null, tilt: scan.as === "part" && !scan.sheet && !!scan.result && (!scan.tilt || ("tilted" in scan.result && scan.result.tilted)) ? scan.tilt : null });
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
      return void scanAwait(scanTracer.trace(scan.as !== "repeat" && area ? cropPhoto(source, area) : source, scanSettings()));
    }
    Object.assign(scan, { busy: false, note: scan.photo ? scanHelp() : scan.note });
    scanPanel.show(scanShown());
  }
  // the picture stood upright on the ZX plane (`dec_scan_world`), its traced part's lower left corner at the origin or beside what is drawn and as long as the size typed
  /** just in front of the plane, so the axes do not cut through it */
  const WALL = -0.5;
  let standing: { part: TrialPart; mm: number; corner: [number, number]; x: number; lo: [number, number, number]; hi: [number, number, number]; of: HTMLCanvasElement; kind: string } | null = null, framed = 0;
  function stand(picture: HTMLCanvasElement | null, typed: string): void {
    const photo = scan.photo;
    if (!showing) return; // (an answer that comes after the window is shut draws nothing)
    if (!picture || !photo) { if (standing) { standing = null; framed = 0; host.show(null); } return; }
    // (the part's own lines, not the sheet's edge, which comes last)
    const all = scanLines(), lines = scan.result && "sheet" in scan.result && scan.result.sheet ? all.slice(0, -1) : all;
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const line of lines) for (const [x, y] of line) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    if (x0 >= x1) [x0, y0, x1, y1] = [0, 0, picture.width, picture.height];
    const length = typedLength(typed), mm = (length !== null && length > 0 ? length : 100) / Math.max(x1 - x0, y1 - y0, 1); // (mm to a pixel)
    // (the traced part's lower left corner where the sketch's will be, `dec_scan_placing`)
    const corner: [number, number] = [x0, y1], at = scanSpot(host.session(), (x1 - x0) * mm, from);
    const left = at - x0 * mm, right = at + (picture.width - x0) * mm, top = y1 * mm, foot = (y1 - picture.height) * mm;
    const part: TrialPart = { positions: Float32Array.of(left, WALL, top, left, WALL, foot, right, WALL, foot, right, WALL, top), uvs: Float32Array.of(0, 0, 0, 1, 1, 1, 1, 0), triangles: Uint32Array.of(0, 1, 2, 0, 2, 3), picture };
    const kind = `${scan.as} ${lines.length > 0}`, fresh = standing?.of !== photo.picture || standing.kind !== kind;
    standing = { part, mm, corner, x: at, lo: [left, WALL, foot], hi: [right, WALL, top], of: photo.picture, kind };
    host.show(part);
    // (looked at again for a new picture, its first trace, another way of scanning, and a size typed that changes it much)
    const across = Math.max(right - left, top - foot);
    if (fresh || Math.abs(across - framed) > 0.2 * framed) { framed = across; requestAnimationFrame(frame); } // (the window has its height by then)
  }
  function frame(): void {
    if (!standing) return;
    host.lookAt(standing.lo, standing.hi, scanPanel.covers());
  }
  const scanPanel = createScanPanel(document.body, CLEANUPS, {
    world: (picture, typed) => stand(picture, typed),
    spot: (x, y) => { const at = standing && host.onWall(x, y, WALL); return at ? [(at[0] - standing!.x) / standing!.mm + standing!.corner[0], standing!.corner[1] - at[1] / standing!.mm] : null; },
    inView: (target) => host.inView(target),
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
    close: () => shut(),
  });
  /** The screen shut; after a scan opened again, what was there before comes back. */
  function shut(): void {
    scanPanel.close();
    stand(null, "");
    showing = false;
    scanId = null;
    from = null;
    if (parked) { Object.assign(scan, parked, { busy: false }); parked = null; }
  }
  /** the sketch the window was opened from, to be made anew */
  let from: string | null = null;
  async function again(text: string, sketch: string | null = null): Promise<void> {
    const saved = unpackScan<Saved>(text);
    const photo = saved?.v === 1 ? await readPhoto(bytesOfDataUrl(saved.photo), FINE_SIDE) : null;
    if (!saved || !photo) { scanOpen(); scan.note = "This scan cannot be opened."; return scanPanel.show(scanShown()); }
    parked ??= { ...scan };
    from = sketch;
    scanId = saved.id;
    const { as, level, tilt = true, sheet = null, detail, dark, area, erased, removed, patterns } = saved;
    Object.assign(scan, { photo, result: null, as, level, tilt, sheet, ownLength: true, detail, dark, area, erased, removed, patterns, width: lengthTypedText(saved.width), note: null, busy: false });
    scanOpen();
    scanTrace();
  }
  function scanOpen(): void {
    showing = true;
    scan.note = scan.busy ? "Tracing the photo…" : scanHelp();
    scanPanel.open(scan.level, scan.detail, scan.dark, scan.width || lengthTypedText(100));
    scanPanel.show(scanShown());
  }
  async function scanTake(file: File): Promise<void> {
    const photo = await readPhoto(new Uint8Array(await file.arrayBuffer()), FINE_SIDE);
    if (!showing) return;
    if (!photo) { scan.note = "This picture cannot be read."; return scanPanel.show(scanShown()); }
    Object.assign(scan, { photo, result: null, tilt: true, ownLength: false, erased: [], removed: [], area: null, patterns: null });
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
    const result = await answer;
    if (result === undefined) return;
    Object.assign(scan, { busy: false, result });
    scan.note = result ? scanHelp() : scan.as === "part" ? "No part was found. Try a plainer background." : scan.as === "filled" ? "No shapes were found. Try another darkness." : "No lines were found. Try another picture.";
    scanPanel.show(scanShown());
  }
  function scanMake(width: string): void {
    if (!scan.result || scan.busy || ("noSheet" in scan.result && scan.result.noSheet)) return; // (with no sheet found there is nothing to draw)
    const mm = typedLength(width);
    if (mm === null || !(mm > 0)) { scan.note = "Type the width of the part."; return scanPanel.show(scanShown()); }
    scan.width = width;
    const id = scanId ?? newScanId(), { as, level, tilt, sheet, detail, dark, area, erased, removed, patterns } = scan, picture = scan.photo!.picture;
    const saved: Saved = { v: 1, id, photo: (as === "part" ? sourceOf(scan.photo!).picture : picture).toDataURL("image/jpeg", 0.92), as, level, tilt, sheet, detail, dark, area, erased, removed, patterns, width: mm };
    const text = packScan(saved), keep = { scan: text, replace: from };
    const done = "curves" in scan.result ? makeLineSketch(host.session(), scan.result, mm, keep) : makeScanSketch(host.session(), scan.result, mm, keep);
    if (!done.made) { scan.note = "The sketch could not be made."; return scanPanel.show(scanShown()); }
    host.made({ ...done.session, message: "Sketch made from the photo" });
    void keepScan({ id, method: "sketch", at: Date.now(), thumb: thumbOf(picture), scan: text });
    const box = standing && { lo: standing.lo, hi: standing.hi };
    shut();
    if (box) host.lookAt(box.lo, box.hi, 0); // (the sketch stands where its picture did, perhaps beside what was in view)
  }
  return {
    get active() { return showing; },
    close: () => { if (showing) shut(); },
    frame,
    box: () => standing && { lo: standing.lo, hi: standing.hi },
    drop: (file) => void scanTake(file), open: () => { if (parked) shut(); scanOpen(); }, again };
}
