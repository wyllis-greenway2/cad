// Scan 3's wiring (`dec_scan3d`): the one thing the app calls. It may use every layer, as `main.ts` does.
import { typedLength, lengthTypedText } from "../shared/units.ts";
import { webFiles } from "../platform/web-files.ts";
import { readPhoto, cropPhoto, type Photo } from "../platform/photo.ts";
import type { Session } from "../interaction/session.ts";
import { importAny, IMPORT_DEFAULTS } from "../interaction/importfile.ts";
import { findPanel, lightGround, reliefOf, panelMesh, type Found, type PanelMesh, type Depth, type Pixels } from "./compiler/relief.ts";
import { stlOf, glbOf } from "./compiler/files.ts";
import { straighten, type Corners } from "./compiler/straighten.ts";
import { inputOf } from "./compiler/depth.ts";
import { createDepthFrame } from "./platform/depthframe.ts";
import { createReliefPanel, type ReliefTyped } from "./ui/reliefpanel.ts";

/** What Scan 3 needs of the app: the work as it is, and somewhere to put the work with the panel in it. */
export interface Scan3dHost { session(): Session; made(session: Session): void }

// cells along the longer side: the most for the screen and the model, and for the saved file
const SHOWN = 480, SAVED = 700;
// a mesh body holds 500,000 triangles; a panel with its background cut away has a back as fine as its face, and gets coarser cells to fit
const TRIANGLES = 470000;
// points on the longer side of what the depth model is given: finer finds more, and takes far more memory and time
const MODEL = 770;
const START_HELP = "Choose a photo of a carving, taken straight on, on a plain background.";

export function createScan3d(host: Scan3dHost): { open(): void } {
  const kept: {
    photo: Photo | null;
    /** what the relief is made from: the photo, or the panel laid flat by its corners */
    source: Pixels | null; found: Found | null; picture: HTMLCanvasElement | null;
    /** the corners the person set; null: the panel is found by itself */
    corners: Corners | null;
    /** cut a plain background away (on by itself only for a light one) */
    cut: boolean;
    typed: ReliefTyped | null; sizes: [number, number, number]; smoothing: number; detail: number; /** how many times as deep the relief within each area is */ boost: number; mesh: PanelMesh | null; /** the photo as a flat panel, shown while its depth is read */ flat: PanelMesh | null; note: string | null;
    useModel: boolean; /** the model's depth of this panel, once read */ depth: Depth | null; reading: boolean; failed: boolean;
  } = { photo: null, source: null, found: null, picture: null, corners: null, cut: false, typed: null, sizes: [300, 20, 8], smoothing: 0.4, detail: 0, boost: 1, mesh: null, flat: null, note: START_HELP, useModel: true, depth: null, reading: false, failed: false };
  const model = createDepthFrame();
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
    corners: () => {
      const { photo } = kept;
      if (!photo) return;
      const [x, y, w, h] = kept.cut ? findPanel(photo).box : [0, 0, photo.w, photo.h];
      show("Drag the four round marks to the corners of the panel.");
      panel.pick(photo.picture, kept.corners ?? [[x, y], [x + w - 1, y], [x + w - 1, y + h - 1], [x, y + h - 1]], (set) => { use(set); });
    },
    cut: (on) => { kept.cut = on; use(null); },
    close: () => panel.close(),
  });
  const show = (note: string | null): void => {
    kept.note = note;
    const mesh = waiting() ? kept.flat : kept.mesh;
    panel.show(note, mesh && kept.picture ? { mesh, picture: kept.picture, width: kept.sizes[0], waiting: waiting() } : null, { on: kept.cut, offered: !kept.corners });
  };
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
  /** Make the panel from the photo: by these corners, or found by itself. */
  function use(corners: Corners | null): void {
    const photo = kept.photo!;
    const source: Pixels = corners ? straighten(photo, corners) : photo;
    const whole = (): Found => ({ box: [0, 0, source.w, source.h], mask: new Uint8Array(source.w * source.h).fill(1) });
    const found: Found = !corners && kept.cut ? findPanel(photo) : whole();
    const [, , w, h] = found.box;
    const picture = document.createElement("canvas");
    picture.width = w; picture.height = h;
    picture.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(cropPhoto(source, found.box).data), w, h), 0, 0);
    Object.assign(kept, { corners, source, found, picture, depth: null, failed: false });
    make();
    void read();
  }
  async function choose(): Promise<void> {
    const file = await webFiles.pick("image/*");
    if (!file) return;
    const photo = await readPhoto(file.bytes);
    if (!photo) return show("This picture cannot be read.");
    Object.assign(kept, { photo, cut: lightGround(photo) });
    use(null);
  }
  async function add(): Promise<void> {
    if (!kept.mesh) return;
    const done = await importAny(host.session(), "panel.stl", stlOf(kept.mesh), { ...IMPORT_DEFAULTS, units: "mm", place: "floor", repair: false, as: "mesh" });
    if (!done.ok) return show("The panel could not be added to the model.");
    host.made({ ...done.session, message: "Panel added to the model" });
    panel.close();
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
      panel.open(kept.typed ?? { width: lengthTypedText(width), depth: lengthTypedText(depth), thickness: lengthTypedText(thickness) });
      if (kept.source) make(); else show(kept.note);
    },
  };
}
