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
import { objectIn, nearOf, finerOf, type Shape, type Pixels, type Heights, type Pressed } from "./compiler/cut.ts";
import type { Job, Made, View } from "./compiler/solid.ts";
import type { Reply } from "./worker.ts";
import { WHOLE, turnedSize, turnedDepth, within, standOf, placeOn, onStand, type Crop, type Stand } from "./compiler/setup.ts";
import { createCropBox } from "./ui/cropbox.ts";
import { createViewsPanel, WHICH, type Which, type Slot } from "./ui/viewspanel.ts";
import type { TrialPart } from "../ui/view/trial.ts";

/** What the tool needs of the app. */
export interface ScanViewsHost {
  session(): Session; made(session: Session): void;
  /** the solid drawn in the world view in place of the model; null gives the model back */ show(part: TrialPart | null): void;
  /** the view comes to a part of this radius round this point, from the front or from the side named */ lookAt(at: [number, number, number], radius: number, from?: "front" | "back" | "left" | "right" | "top" | "bottom"): void;
  /** where on the page a point of the world is */ project(p: [number, number, number]): [number, number];
  /** the line of sight under a place on the page */ ray(x: number, y: number): { o: readonly [number, number, number]; d: readonly [number, number, number] };
  wait(label: string): () => void;
  /** the surface Impression would make of this object of a picture, with its knobs (`main.ts` lends it) */
  impress(picture: Pixels, shape: Shape, depth: Depth, knobs: Knobs): Heights;
  /** the depth model's reading of a whole picture, sharpened (`main.ts` lends Scan to Impression's); null: it could not run */
  depth(picture: Pixels): Promise<{ data: Float32Array; w: number; h: number } | null>;
}

type Depth = { data: Float32Array; w: number; h: number };
/** Impression's knobs: how much fine detail of the picture's light, how many times as deep the relief within each area, how much all is
 *  smoothed, how deep the thin dark lines are cut. */
export interface Knobs { fine: number; boost: number; smooth: number; carved: number }
interface Held {
  photo: Photo; tolerance: number; shape: Shape | null;
  /** how the person set it up: turned (degrees, clockwise), what is kept of it, and the picture as turned */ turn: number; crop: Crop; shown: Photo;
  /** the depth model's reading of the whole picture; undefined: not read yet; null: could not be */ depth?: Depth | null;
  /** what is made of the shape and the reading, until either changes, or a knob */ surface?: { near: Float32Array; knobs: string; relief: Pressed } | null;
}
/** The scan as its step keeps it (`dec_scan_reopen`). The depth is not kept: it is read again. */
interface Saved { v: 1; method: "views"; id?: string; views: Partial<Record<Which, { photo: string; tolerance: number; turn?: number; crop?: Crop }>>; set: Settings }
interface Settings extends Knobs { height: number; round: number; /** how deep the surface detail stands, mm */ deep: number; flip: boolean }
const USUAL: Settings = { height: 200, round: 60, flip: false, deep: 20, fine: 0, boost: 1, smooth: 0.1, carved: 0 };

export function createScanViews(host: ScanViewsHost): { open(): void; close(): void; edit(stepId: string): Promise<void>; again(scan: string): Promise<void>; drop(file: File): void; frame(): void; box(): { lo: [number, number, number]; hi: [number, number, number] } | null; readonly active: boolean } {
  let active = false;
  const held: Record<Which, Held | null> = { front: null, side: null, back: null, other: null, top: null, bottom: null };
  const set: Settings = { ...USUAL };
  let part: (TrialPart & { made: Made }) | null = null, trouble: string | null = null;
  /** the step opened again, what was there before it, and whether anything has been changed since */
  let redoing: string | null = null, parked: { held: typeof held; set: typeof set } | null = null, changed = false;
  /** the name in "Your scans" of the scan opened again */
  let scanId: string | null = null;
  /** setting the pictures up, and the one worked on */
  let setup = true, chosen: Which | null = null;
  /** the pictures as they stand in the world, built again when one changes */
  let sheets: { key: string; part: TrialPart } | null = null;
  const box = createCropBox(document.body);
  /** each photo as it was written into a step, so that it is not compressed again and again */
  const urls = new WeakMap<Photo, string>();
  /** counts up at each change: an answer for an older one is not taken */
  let job = 0, sent = 0, worker: Worker | null = null, done: (() => void) | null = null, reading: Promise<unknown> = Promise.resolve();

  const panel = createViewsPanel(document.body, {
    choose: (which) => void webFiles.pick("image/*").then((file) => (file ? take(which, file.bytes) : undefined)),
    remove: (which) => { held[which] = null; changed = true; if (chosen === which) chosen = WHICH.find((w) => held[w]) ?? null; if (!held.front || !held.side) setup = true; build(); look(); },
    pick: (which) => { if (!held[which]) return; const enter = !setup || chosen !== which; setup = true; chosen = which; show(); if (enter) look(); },
    make: () => { setup = false; chosen = null; part = null; build(); },
    setup: () => { setup = true; chosen ??= WHICH.find((w) => held[w]) ?? null; show(); look(); },
    turn: (which, deg) => { const h = held[which]; if (!h) return; h.turn = deg; h.crop = [...WHOLE]; changed = true; turn(h); build(); },
    reset: (which) => { const h = held[which]; if (!h) return; h.turn = 0; h.crop = [...WHOLE]; h.tolerance = 35; changed = true; turn(h); build(); },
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
    knob: (which, value) => { set[which] = value; changed = true; build(); },
    flip: (on) => { set.flip = on; changed = true; build(); },
    add: () => void add(),
    close: () => close(),
  });

  /** The object found in a picture again. */
  function cut(h: Held): void {
    const found = objectIn(h.shown, h.depth ? turnedDepth(h.depth, h.turn) : null, h.tolerance);
    h.shape = found && within(found, h.crop, h.shown.w, h.shown.h); delete h.surface;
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
    if (!held.front || !held.side) return "Add a front and a side picture.";
    if (!part) return setup ? null : "Making the model";
    if (part.made.apart.back > 0.1) return "Front and back do not match. Are they straight on?";
    if (part.made.apart.side > 0.1) return "The two sides do not match. Are they straight on?";
    if (part.made.apart.ends > 0.12) return "The top or bottom does not match. Are they straight on?";
    return null;
  }
  function show(): void {
    if (!active) return;
    const slot = (h: Held | null): Slot | null => h && { picture: h.shown.picture, box: h.shape?.box ?? null, mask: h.shape?.mask ?? null, tolerance: h.tolerance };
    const note = words();
    // (no Done while the model is being made: it would add what the window no longer shows)
    const stage = { setup, chosen, turn: (chosen && held[chosen]?.turn) || 0, can: !!held.front?.shape && !!held.side?.shape };
    panel.show(Object.fromEntries(WHICH.map((w) => [w, slot(held[w])])) as Record<Which, Slot | null>, { ...set, height: lengthTypedText(set.height), deepText: `${lengthTypedText(set.deep)} ${unitName("mm")}` }, note && t(note), !setup && !!part && !done, stage);
    // (the pictures stay standing until there is a model to show)
    host.show(setup || !part ? standing() : part);
    const h = setup && chosen ? held[chosen] : null;
    if (!h) return box.hide();
    const stand = standFor(chosen!);
    box.show({ at: (a, b) => host.project(placeOn(stand, a, b)), under: (x, y) => onStand(stand, host.ray(x, y)), crop: h.crop, set: (crop) => { h.crop = crop; changed = true; cut(h); build(); } });
  }
  const busy = (on: boolean): void => {
    if (!on) { done?.(); done = null; }
    else done ??= host.wait(setup ? "Reading the pictures" : "Making the model");
  };

  async function take(which: Which, bytes: Uint8Array): Promise<void> {
    const photo = await readPhoto(bytes);
    if (!active) return;
    if (!photo) { trouble = "This picture cannot be read."; return show(); }
    const h: Held = { photo, tolerance: 35, shape: null, turn: 0, crop: [...WHOLE], shown: photo };
    held[which] = h; changed = true; cut(h);
    if (setup) chosen = which;
    build();
    if (setup) look();
  }

  /** What the depth reading says of a view's object: its broad shape and its fine relief. */
  function surfaceOf(h: Held): NonNullable<Held["surface"]> | null {
    const { shown, shape, depth } = h;
    if (!shape || !depth) return null;
    const { fine, boost, smooth, carved } = set, knobs = JSON.stringify([fine, boost, smooth, carved]);
    if (h.surface?.knobs === knobs) return h.surface;
    const seen = turnedDepth(depth, h.turn);
    return (h.surface = { near: h.surface?.near ?? nearOf(shape, shown.w, shown.h, seen), knobs, relief: finerOf(host.impress(shown, shape, seen, { fine, boost, smooth, carved })) });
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
      // (while the pictures are being set up no model is made: that waits for "Make 3D")
      if (!setup && held.front?.shape && held.side?.shape) return send(mine);
      part = null; busy(false); show();
    }).catch((why) => { console.warn("Views to 3D model:", why); if (mine === job) { trouble = "The model could not be made."; busy(false); show(); } }); // i18n:ok only logged
  }

  function send(mine: number): void {
    const view = (h: Held | null): View | null => (h?.shape ? { mask: h.shape.mask, w: h.shape.box[2], h: h.shape.box[3], relief: surfaceOf(h)?.relief ?? null, near: surfaceOf(h)?.near ?? null } : null);
    const ask: Job = { front: view(held.front)!, side: view(held.side)!, back: view(held.back), other: view(held.other), top: view(held.top), bottom: view(held.bottom), height: set.height, flip: set.flip, round: set.round / 100, deep: set.deep };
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
    if (setup) return look();
    if (part) host.lookAt([0, part.made.depth / 2, set.height / 2], Math.max(part.made.width, part.made.depth, set.height) * 0.75);
  }
  /** The window shut; after a step opened again, what was there before comes back. */
  function close(): void {
    if (parked) { Object.assign(held, parked.held); Object.assign(set, parked.set); parked = null; part = null; }
    redoing = null; scanId = null;
    box.hide();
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
    return packScan({ v: 1, method: "views", id, views, set } satisfies Saved);
  }

  async function add(): Promise<void> {
    // (opened again and nothing changed: the step stays exactly as it is)
    if (redoing && !changed) return close();
    if (!part || done) return;
    const id = scanId ?? newScanId(), scan = written(id), thumb = thumbOf(held.front!.shown.picture);
    const put = await putScan(host.session(), redoing, { stl: stlBytes(part.positions, part.triangles, "views"), label: "Cross Impression", scan });
    if (!put) { trouble = "The model could not be added."; return show(); }
    close();
    void keepScan({ id, method: "views", at: Date.now(), thumb, scan });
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
    parked = { held: { ...held }, set: { ...set } };
    Object.assign(held, back); Object.assign(set, USUAL, saved!.set);
    redoing = stepId; scanId = saved!.id ?? null; changed = false; part = null; setup = false; chosen = null;
    build();
  }

  return {
    // (opened from the menu, the pictures stand to be set up: no model is made until "Make 3D")
    open(): void { close(); active = true; panel.open(); setup = true; chosen = WHICH.find((w) => held[w]) ?? null; part = null; build(); frame(); },
    close,
    edit,
    again: (scan) => reopen(scan, null),
    drop: (file) => {
      // (a dropped picture takes the first empty place)
      const which = WHICH.find((w) => !held[w]);
      if (which) void file.arrayBuffer().then((b) => take(which, new Uint8Array(b)));
    },
    frame,
    box() {
      if (setup || !part) return null;
      const { width, depth } = part.made;
      return { lo: [-width / 2, 0, 0], hi: [width / 2, depth, set.height] };
    },
    get active(): boolean { return active; },
  };
}
