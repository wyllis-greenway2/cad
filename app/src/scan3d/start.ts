// Scan 3's wiring (`dec_scan3d`): the one thing the app calls. It may use every layer, as `main.ts` does.
import { typedLength, lengthTypedText } from "../shared/units.ts";
import { webFiles } from "../platform/web-files.ts";
import { readPhoto, cropPhoto, type Photo } from "../platform/photo.ts";
import type { Session } from "../interaction/session.ts";
import { importAny, IMPORT_DEFAULTS } from "../interaction/importfile.ts";
import { findPanel, reliefOf, panelMesh, type Found, type PanelMesh } from "./compiler/relief.ts";
import { stlOf, glbOf } from "./compiler/files.ts";
import { createReliefPanel, type ReliefTyped } from "./ui/reliefpanel.ts";

/** What Scan 3 needs of the app: the work as it is, and somewhere to put the work with the panel in it. */
export interface Scan3dHost { session(): Session; made(session: Session): void }

// cells along the longer side: for the screen and the model (a mesh body holds 500,000 triangles; this makes about 250,000), and for the saved file
const SHOWN = 360, SAVED = 700;
const START_HELP = "Choose a photo of a carving, taken straight on, on a plain background.";

export function createScan3d(host: Scan3dHost): { open(): void } {
  const kept: { photo: Photo | null; found: Found | null; picture: HTMLCanvasElement | null; typed: ReliefTyped | null; sizes: [number, number, number]; smoothing: number; mesh: PanelMesh | null; note: string | null } =
    { photo: null, found: null, picture: null, typed: null, sizes: [300, 20, 8], smoothing: 0.4, mesh: null, note: START_HELP };
  const panel = createReliefPanel(document.body, {
    choose: () => void choose(),
    change: (typed, smoothing) => {
      const mm = [typed.width, typed.depth, typed.thickness].map((x) => typedLength(x));
      if (mm.some((v) => v === null || !(v > 0))) return show("Type a size above 0.");
      Object.assign(kept, { typed, smoothing, sizes: mm as [number, number, number] });
      make();
    },
    add: () => void add(),
    save: () => void save(),
    close: () => panel.close(),
  });
  const show = (note: string | null): void => {
    kept.note = note;
    panel.show(note, kept.mesh && kept.picture ? { mesh: kept.mesh, picture: kept.picture, width: kept.sizes[0] } : null);
  };
  const built = (long: number): PanelMesh => panelMesh(reliefOf(kept.photo!, kept.found!, long, kept.smoothing), ...kept.sizes);
  function make(): void {
    if (!kept.photo) return;
    kept.mesh = built(SHOWN);
    show("Drag to turn. The depth is guessed from light and shade.");
  }
  async function choose(): Promise<void> {
    const file = await webFiles.pick("image/*");
    if (!file) return;
    const photo = await readPhoto(file.bytes);
    if (!photo) return show("This picture cannot be read.");
    const found = findPanel(photo), [, , w, h] = found.box;
    const picture = document.createElement("canvas");
    picture.width = w; picture.height = h;
    picture.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(cropPhoto(photo, found.box).data), w, h), 0, 0);
    Object.assign(kept, { photo, found, picture });
    make();
  }
  async function add(): Promise<void> {
    if (!kept.mesh) return;
    const done = await importAny(host.session(), "panel.stl", stlOf(kept.mesh), { ...IMPORT_DEFAULTS, units: "mm", place: "floor", repair: false, as: "mesh" });
    if (!done.ok) return show("The panel could not be added to the model.");
    host.made({ ...done.session, message: "Panel added to the model" });
    panel.close();
  }
  async function save(): Promise<void> {
    if (!kept.picture) return;
    const blob = await new Promise<Blob | null>((done) => kept.picture!.toBlob(done, "image/jpeg", 0.92));
    if (!blob) return;
    webFiles.saveBytes("panel.glb", glbOf(built(SAVED), new Uint8Array(await blob.arrayBuffer()), "image/jpeg"), "model/gltf-binary");
  }
  return {
    open(): void {
      const [width, depth, thickness] = kept.sizes;
      panel.open(kept.typed ?? { width: lengthTypedText(width), depth: lengthTypedText(depth), thickness: lengthTypedText(thickness) });
      show(kept.note);
    },
  };
}
