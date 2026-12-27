// Scan 3's wiring (`dec_scan3d`): the one thing the app calls. It may use every layer, as `main.ts` does.
import { typedLength, lengthTypedText } from "../shared/units.ts";
import { webFiles } from "../platform/web-files.ts";
import { readPhoto, cropPhoto, type Photo } from "../platform/photo.ts";
import type { Session } from "../interaction/session.ts";
import { importAny, IMPORT_DEFAULTS } from "../interaction/importfile.ts";
import { findPanel, reliefOf, panelMesh, type Found, type PanelMesh, type Depth, type Pixels } from "./compiler/relief.ts";
import { stlOf, glbOf } from "./compiler/files.ts";
import { straighten, over, type Corners } from "./compiler/straighten.ts";
import { inputOf } from "./compiler/depth.ts";
import { createDepthFrame } from "./platform/depthframe.ts";
import { createReliefPanel, type ReliefTyped } from "./ui/reliefpanel.ts";
import type { Light } from "../ui/lightcontrol.ts";
import type { TrialPart } from "../ui/view/trial.ts";

/** What Scan 3 needs of the app: the work as it is, and somewhere to put the work with the panel in it. */
export interface Scan3dHost {
  session(): Session; made(session: Session): void;
  /** The panel drawn in the world view in place of the model; null gives the model back. */
  show(part: TrialPart | null): void;
  rise(k: number): void;
  /** The view comes to a part of this half size standing on the floor. */
  lookAt(height: number, radius: number): void;
  light: Light;
}

// cells along the longer side: the most for the screen and the model, and for the saved file
const SHOWN = 480, SAVED = 700;
// a mesh body holds 500,000 triangles; a panel with its background cut away has a back as fine as its face, and gets coarser cells to fit
const TRIANGLES = 470000;
// points on the longer side of what the depth model is given: finer finds more, and takes far more memory and time
const MODEL = 770;
const START_HELP = "Choose a photo of a carving, taken straight on, on a plain background.";
const SETUP_HELP = "Drag the four round marks around the part you want, then press Make 3D.";

export function createScan3d(host: Scan3dHost): { open(): void; close(): void; /** the view brought back to the panel */ frame(): void; readonly active: boolean } {
  const kept: {
    photo: Photo | null;
    /** what the relief is made from: the photo, or the panel laid flat by its corners */
    source: Pixels | null; found: Found | null; picture: HTMLCanvasElement | null;
    /** the corners the person set; null: the whole photo */
    corners: Corners | null;
    /** cut a plain background away: only when the person ticks it */
    cut: boolean;
    typed: ReliefTyped | null; sizes: [number, number, number]; smoothing: number; detail: number; /** how many times as deep the relief within each area is */ boost: number; mesh: PanelMesh | null; /** the photo as a flat panel, shown while its depth is read */ flat: PanelMesh | null; note: string | null;
    useModel: boolean; /** the model's depth of this panel, once read */ depth: Depth | null; reading: boolean; failed: boolean;
  } = { photo: null, source: null, found: null, picture: null, corners: null, cut: false, typed: null, sizes: [300, 20, 8], smoothing: 0.4, detail: 0, boost: 1, mesh: null, flat: null, note: START_HELP, useModel: true, depth: null, reading: false, failed: false };
  const model = createDepthFrame();
  let active = false, colour = true, flatShown = false, framed: HTMLCanvasElement | null = null;
  const panel = createReliefPanel(document.body, {
    choose: () => void choose(),
    change: (typed, smoothing, detail, boost) => {
      const mm = [typed.width, typed.depth, typed.thickness].map((x) => typedLength(x));
      if (mm.some((v) => v === null || !(v > 0))) return show("Type a size above 0.");
      Object.assign(kept, { typed, smoothing, detail, boost, sizes: mm as [number, number, number] });
      make();
    },
    add: () => void add(),
    save: () => void save(),
    useModel: (on) => { kept.useModel = on; kept.failed = false; make(); void read(); },
    select: () => setup(),
    colour: (on) => { colour = on; show(kept.note); },
    close: () => close(),
  }, host.light);
  const frame = (): void => { if (kept.mesh || kept.flat) host.lookAt(kept.sizes[2], kept.sizes[0] * 0.7); };
  /** The relief comes up out of the flat panel, when the depth has arrived. */
  function rise(): void {
    const from = performance.now();
    host.rise(0);
    const step = (now: number): void => {
      if (!active || flatShown) return;
      const k = Math.min(1, Math.max(0, (now - from) / 900));
      host.rise(k * k * (3 - 2 * k));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  const show = (note: string | null): void => {
    kept.note = note;
    const wait = waiting(), mesh = wait ? kept.flat : kept.mesh;
    panel.show(note, mesh ? { waiting: wait } : null);
    if (!active || !mesh || !kept.picture) return host.show(null);
    // (the flat panel wears the photo whatever Colour says: grey and flat it would show nothing)
    host.show({ positions: mesh.positions, uvs: mesh.uvs, triangles: mesh.triangles, picture: colour || wait ? kept.picture : null });
    if (framed !== kept.picture) { framed = kept.picture; frame(); }
    const arrived = flatShown && !wait;
    flatShown = wait;
    if (arrived) rise();
  };
  function close(): void {
    active = false;
    panel.close();
    host.show(null);
  }
  const built = (long: number): PanelMesh => panelMesh(reliefOf(kept.source!, kept.found!, long, kept.smoothing, kept.useModel ? kept.depth : null, kept.detail, kept.boost), ...kept.sizes);
  /** Whether the depth model's answer is still to come: nothing is made meanwhile. */
  const waiting = (): boolean => !!kept.source && kept.useModel && !kept.depth && !kept.failed;
  /** The cells the screen's panel can have and still be a mesh body. */
  function fitting(): number {
    const { box: [, , w, h], mask } = kept.found!, on = mask.reduce((a, b) => a + b, 0) / mask.length, faces = on === 1 ? 2 : 4;
    return Math.min(SHOWN, Math.floor(Math.sqrt(TRIANGLES / (faces * on * (Math.min(w, h) / Math.max(w, h))))));
  }
  /** The panel with nothing raised: the photo alone, coarse, for while the depth is read. */
  function flat(): PanelMesh {
    const relief = reliefOf(kept.source!, kept.found!, 200, 0);
    relief.height.fill(0);
    return panelMesh(relief, ...kept.sizes);
  }
  function make(): void {
    if (!kept.source) return;
    kept.mesh = waiting() ? null : built(fitting());
    kept.flat = waiting() ? flat() : null;
    if (waiting()) show("Reading the depth. This can take a minute.");
    else if (kept.useModel && kept.depth) show("Drag to turn. The depth comes from the depth model.");
    else if (kept.useModel && kept.failed) show("The depth model could not run. The depth is guessed from light and shade.");
    else show("Drag to turn. The depth is guessed from light and shade.");
  }
  /** Ask the model for this panel's depth, once; the flat photo is shown meanwhile. */
  async function read(): Promise<void> {
    const { source, found } = kept;
    if (!source || !found || !kept.useModel || kept.depth || kept.reading || kept.failed) return;
    kept.reading = true;
    make();
    const depth = await model.read(inputOf(source, found.box, MODEL));
    kept.reading = false;
    if (kept.source !== source) return void read(); // (another photo or other corners were chosen meanwhile)
    Object.assign(kept, { depth, failed: !depth });
    make();
  }
  const wholePhoto = ({ w, h }: Photo): Corners => [[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]];
  /** The pixels the relief is made from, and which of them are panel. */
  function taken(corners: Corners | null, cut: boolean): { source: Pixels; found: Found } {
    const source: Pixels = corners ? straighten(kept.photo!, corners) : kept.photo!;
    return { source, found: cut ? findPanel(source) : { box: [0, 0, source.w, source.h], mask: new Uint8Array(source.w * source.h).fill(1) } };
  }
  /** What removing the background would take away, as four-cornered patches on the photo, to shade. */
  function removed(corners: Corners): [number, number][][] {
    const { source, found: { box: [x, y, w, h], mask } } = taken(corners, true), at = over(corners), patches: [number, number][][] = [];
    const cell = Math.max(2, Math.ceil(Math.max(source.w, source.h) / 160));
    for (let j = 0; j < source.h; j += cell) for (let i = 0; i < source.w; i += cell) {
      const right = Math.min(source.w, i + cell), foot = Math.min(source.h, j + cell), mx = ((i + right) >> 1) - x, my = ((j + foot) >> 1) - y;
      if (mx >= 0 && my >= 0 && mx < w && my < h && mask[my * w + mx]) continue;
      patches.push([[i, j], [right, j], [right, foot], [i, foot]].map(([px, py]) => at(px! / source.w, py! / source.h)));
    }
    return patches;
  }
  /** The photo, for the person to choose the part and whether to remove the background. Nothing is made until they say so. */
  function setup(): void {
    const { photo } = kept;
    if (!photo) return;
    show(SETUP_HELP);
    panel.pick(photo.picture, kept.corners ?? wholePhoto(photo), kept.cut, removed, (set, cut) => {
      const corners = set.every(([x, y], i) => x === wholePhoto(photo)[i]![0] && y === wholePhoto(photo)[i]![1]) ? null : set;
      // (the same choice as before keeps the depth already read)
      if (kept.source && cut === kept.cut && JSON.stringify(corners) === JSON.stringify(kept.corners)) make();
      else use(corners, cut);
    });
  }
  /** Make the panel from the part chosen. */
  function use(corners: Corners | null, cut: boolean): void {
    const { source, found } = taken(corners, cut);
    const [, , w, h] = found.box;
    const picture = document.createElement("canvas");
    picture.width = w; picture.height = h;
    picture.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(cropPhoto(source, found.box).data), w, h), 0, 0);
    Object.assign(kept, { corners, cut, source, found, picture, depth: null, failed: false });
    make();
    void read();
  }
  async function choose(): Promise<void> {
    const file = await webFiles.pick("image/*");
    if (!file) return;
    const photo = await readPhoto(file.bytes);
    if (!photo) return show("This picture cannot be read.");
    Object.assign(kept, { photo, source: null, found: null, picture: null, mesh: null, flat: null, corners: null, cut: false, depth: null, failed: false });
    setup();
  }
  async function add(): Promise<void> {
    if (!kept.mesh) return;
    const done = await importAny(host.session(), "panel.stl", stlOf(kept.mesh), { ...IMPORT_DEFAULTS, units: "mm", place: "floor", repair: false, as: "mesh" });
    if (!done.ok) return show("The panel could not be added to the model.");
    close();
    host.made({ ...done.session, message: "Panel added to the model" });
  }
  async function save(): Promise<void> {
    if (!kept.picture || !kept.mesh) return;
    const blob = await new Promise<Blob | null>((done) => kept.picture!.toBlob(done, "image/jpeg", 0.92));
    if (!blob) return;
    webFiles.saveBytes("panel.glb", glbOf(built(SAVED), new Uint8Array(await blob.arrayBuffer()), "image/jpeg"), "model/gltf-binary");
  }
  return {
    open(): void {
      const [width, depth, thickness] = kept.sizes;
      active = true; framed = null; flatShown = false;
      panel.open(kept.typed ?? { width: lengthTypedText(width), depth: lengthTypedText(depth), thickness: lengthTypedText(thickness) });
      if (kept.source) make(); else if (kept.photo) setup(); else show(kept.note);
    },
    close,
    frame,
    get active(): boolean { return active; },
  };
}
