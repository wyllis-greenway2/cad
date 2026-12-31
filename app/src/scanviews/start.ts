// The wiring of Views to 3D model (`dec_scan_views`): the one thing the app calls. It may use every layer, as `main.ts` does.
import { typedLength, lengthTypedText } from "../shared/units.ts";
import { t } from "../shared/i18n.ts";
import { webFiles } from "../platform/web-files.ts";
import { readPhoto, type Photo } from "../platform/photo.ts";
import type { Session } from "../interaction/session.ts";
import { scene as sceneOf } from "../interaction/session.ts";
import { putScan } from "../interaction/scanstep.ts";
import { packScan, unpackScan, bytesOfDataUrl } from "../compiler/scansaved.ts";
import { stlBytes } from "../compiler/stl.ts";
import { objectIn, nearOf, reliefOf, type Shape, type Pixels } from "./compiler/cut.ts";
import type { Job, Made, View } from "./compiler/solid.ts";
import type { Reply } from "./worker.ts";
import { createViewsPanel, WHICH, type Which, type Slot } from "./ui/viewspanel.ts";
import type { TrialPart } from "../ui/view/trial.ts";

/** What the tool needs of the app. */
export interface ScanViewsHost {
  session(): Session; made(session: Session): void;
  /** the solid drawn in the world view in place of the model; null gives the model back */ show(part: TrialPart | null): void;
  /** the view comes to a part of this radius round this point */ lookAt(at: [number, number, number], radius: number): void;
  wait(label: string): () => void;
  /** the depth model's reading of a whole picture (`main.ts` lends Scan to Impression's); null: it could not run */
  depth(picture: Pixels): Promise<{ data: Float32Array; w: number; h: number } | null>;
}

type Depth = { data: Float32Array; w: number; h: number };
interface Held {
  photo: Photo; tolerance: number; shape: Shape | null;
  /** the depth model's reading of the whole picture; undefined: not read yet; null: could not be */ depth?: Depth | null;
  /** what is made of the shape and the reading, until either changes */ surface?: { near: Float32Array; relief: Float32Array } | null;
}
/** The scan as its step keeps it (`dec_scan_reopen`). The depth is not kept: it is read again. */
interface Saved { v: 1; method: "views"; views: Partial<Record<Which, { photo: string; tolerance: number }>>; set: { height: number; round: number; detail: number; flip: boolean } }

export function createScanViews(host: ScanViewsHost): { open(): void; close(): void; edit(stepId: string): Promise<void>; drop(file: File): void; frame(): void; box(): { lo: [number, number, number]; hi: [number, number, number] } | null; readonly active: boolean } {
  let active = false;
  const held: Record<Which, Held | null> = { front: null, side: null, back: null, other: null, top: null, bottom: null };
  const set = { height: 200, round: 60, detail: 40, flip: false };
  let part: (TrialPart & { made: Made }) | null = null, trouble: string | null = null;
  /** the step opened again, what was there before it, and whether anything has been changed since */
  let redoing: string | null = null, parked: { held: typeof held; set: typeof set } | null = null, changed = false;
  /** each photo as it was written into a step, so that it is not compressed again and again */
  const urls = new WeakMap<Photo, string>();
  /** counts up at each change: an answer for an older one is not taken */
  let job = 0, sent = 0, worker: Worker | null = null, done: (() => void) | null = null, reading: Promise<unknown> = Promise.resolve();

  const panel = createViewsPanel(document.body, {
    choose: (which) => void webFiles.pick("image/*").then((file) => (file ? take(which, file.bytes) : undefined)),
    remove: (which) => { held[which] = null; changed = true; build(); },
    tolerance: (which, value) => {
      const h = held[which];
      if (!h) return;
      h.tolerance = value; changed = true; cut(h);
      build();
    },
    height: (text) => {
      const mm = typedLength(text);
      if (mm === null || !(mm > 0)) { trouble = "Type a size above 0."; return show(); }
      set.height = mm; changed = true; build();
    },
    round: (value) => { set.round = value; changed = true; build(); },
    detail: (value) => { set.detail = value; changed = true; build(); },
    flip: (on) => { set.flip = on; changed = true; build(); },
    add: () => void add(),
    close: () => close(),
  });

  /** The object found in a picture again. */
  function cut(h: Held): void { h.shape = objectIn(h.photo, h.depth ?? null, h.tolerance); delete h.surface; }

  function words(): string | null {
    if (trouble) return trouble;
    // (while a picture is still being read, its cut is not the last word)
    const uncut = WHICH.find((w) => held[w] && !held[w]!.shape && held[w]!.depth !== undefined);
    if (uncut) return "No plain background was found. Try the slider under the picture.";
    if (!held.front || !held.side) return "Add a front and a side picture.";
    if (!part) return null;
    if (part.made.apart.back > 0.1) return "Front and back do not match. Are they straight on?";
    if (part.made.apart.side > 0.1) return "The two sides do not match. Are they straight on?";
    if (part.made.apart.ends > 0.12) return "The top or bottom does not match. Are they straight on?";
    return null;
  }
  function show(): void {
    if (!active) return;
    const slot = (h: Held | null): Slot | null => h && { picture: h.photo.picture, box: h.shape?.box ?? null, mask: h.shape?.mask ?? null, tolerance: h.tolerance };
    const note = words();
    // (no Done while the model is being made: it would add what the window no longer shows)
    panel.show(Object.fromEntries(WHICH.map((w) => [w, slot(held[w])])) as Record<Which, Slot | null>, { ...set, height: lengthTypedText(set.height) }, note && t(note), !!part && !done);
    host.show(part);
  }
  const busy = (on: boolean): void => {
    if (!on) { done?.(); done = null; }
    else done ??= host.wait("Making the model");
  };

  async function take(which: Which, bytes: Uint8Array): Promise<void> {
    const photo = await readPhoto(bytes);
    if (!active) return;
    if (!photo) { trouble = "This picture cannot be read."; return show(); }
    const h: Held = { photo, tolerance: 35, shape: null };
    held[which] = h; changed = true; cut(h);
    build();
  }

  /** What the depth reading says of a view's object: its broad shape and its fine relief. */
  function surfaceOf(h: Held): NonNullable<Held["surface"]> | null {
    const { photo, shape, depth } = h;
    if (!shape || !depth) return null;
    const near = nearOf(shape, photo.w, photo.h, depth);
    return (h.surface ??= { near, relief: reliefOf(shape, { data: near, w: shape.box[2], h: shape.box[3] }) });
  }

  /** The solid made again from what there is now. */
  function build(): void {
    const mine = ++job;
    trouble = null;
    busy(true);
    show();
    reading = reading.then(async () => {
      for (const which of WHICH) {
        const h = held[which];
        if (mine !== job) return;
        if (!h || h.depth !== undefined) continue;
        const depth = await host.depth(h.photo);
        h.depth = depth; cut(h);
      }
      if (mine !== job) return;
      if (held.front?.shape && held.side?.shape) return send(mine);
      part = null; busy(false); show();
    }).catch((why) => { console.warn("Views to 3D model:", why); if (mine === job) { trouble = "The model could not be made."; busy(false); show(); } }); // i18n:ok only logged
  }

  function send(mine: number): void {
    const view = (h: Held | null): View | null => (h?.shape ? { mask: h.shape.mask, w: h.shape.box[2], h: h.shape.box[3], relief: surfaceOf(h)?.relief ?? null, near: surfaceOf(h)?.near ?? null } : null);
    const ask: Job = { front: view(held.front)!, side: view(held.side)!, back: view(held.back), other: view(held.other), top: view(held.top), bottom: view(held.bottom), height: set.height, flip: set.flip, round: set.round / 100, detail: set.detail / 100 };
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
      show();
      if (first) frame();
    };
    worker.postMessage({ id: mine, job: ask });
  }

  function frame(): void {
    if (part) host.lookAt([0, part.made.depth / 2, set.height / 2], Math.max(part.made.width, part.made.depth, set.height) * 0.75);
  }
  /** The window shut; after a step opened again, what was there before comes back. */
  function close(): void {
    if (parked) { Object.assign(held, parked.held); Object.assign(set, parked.set); parked = null; part = null; }
    redoing = null;
    if (!active) return;
    active = false; job++;
    worker?.terminate(); worker = null;
    busy(false);
    panel.close();
    host.show(null);
  }
  /** The scan as it stands, to be written into its step. */
  function written(): string {
    const views: Saved["views"] = {};
    for (const which of WHICH) {
      const h = held[which];
      if (!h) continue;
      let url = urls.get(h.photo);
      if (!url) urls.set(h.photo, (url = h.photo.picture.toDataURL("image/jpeg", 0.85)));
      views[which] = { photo: url, tolerance: h.tolerance };
    }
    return packScan({ v: 1, method: "views", views, set } satisfies Saved);
  }

  async function add(): Promise<void> {
    // (opened again and nothing changed: the step stays exactly as it is)
    if (redoing && !changed) return close();
    if (!part || done) return;
    const put = await putScan(host.session(), redoing, { stl: stlBytes(part.positions, part.triangles, "views"), label: "Cross Impression", scan: written() });
    if (!put) { trouble = "The model could not be added."; return show(); }
    close();
    host.made({ ...put.session, message: !put.replaced ? "Model added" : put.sculpted ? "Later sculpting may still show the old shape" : "The model was updated" });
  }

  /** The scan kept in a step, put back as it was when its model was added. */
  async function edit(stepId: string): Promise<void> {
    const text = sceneOf(host.session()).steps.find((s) => s.id === stepId)?.params.scan;
    const saved = typeof text === "string" ? unpackScan<Saved>(text) : null;
    const back: typeof held = { front: null, side: null, back: null, other: null, top: null, bottom: null };
    let whole = saved?.v === 1;
    if (whole) for (const which of WHICH) {
      const view = saved!.views[which];
      if (!view) continue;
      const photo = await readPhoto(bytesOfDataUrl(view.photo));
      if (!photo) { whole = false; continue; }
      urls.set(photo, view.photo);
      back[which] = { photo, tolerance: view.tolerance, shape: null };
      cut(back[which]!);
    }
    close();
    active = true; panel.open();
    if (!whole) { trouble = "This scan cannot be opened."; return show(); }
    parked = { held: { ...held }, set: { ...set } };
    Object.assign(held, back); Object.assign(set, saved!.set);
    redoing = stepId; changed = false; part = null;
    build();
  }

  return {
    open(): void { close(); active = true; panel.open(); if (held.front && held.side) { build(); frame(); } else show(); },
    close,
    edit,
    drop: (file) => {
      // (a dropped picture takes the first empty place)
      const which = WHICH.find((w) => !held[w]);
      if (which) void file.arrayBuffer().then((b) => take(which, new Uint8Array(b)));
    },
    frame,
    box() {
      if (!part) return null;
      const { width, depth } = part.made;
      return { lo: [-width / 2, 0, 0], hi: [width / 2, depth, set.height] };
    },
    get active(): boolean { return active; },
  };
}
