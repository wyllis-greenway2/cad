// The spray paint tool (`dec_spray_paint`), all of it in this folder; its README says how to take it out. This file is the wiring: the tool in hand (`interaction/inhand.ts`), its pointer and keys, and what it shows.
import type { Hand } from "../interaction/inhand.ts";
import type { RawInput } from "../shared/input.ts";
import type { Scene } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import type { Session } from "../interaction/session.ts";
import { sculptTarget } from "../interaction/sculpt.ts";
import { basis, projector, type Camera } from "../interaction/camera.ts";
import { webFiles } from "../platform/web-files.ts";
import { t } from "../shared/i18n.ts";
import { blend, drawOut, grab, hitSkin, paste, patchAt, skinOf, spray, type Grab, type Hit, type Patch, type Skin, type Stamp, type V3 } from "./compiler/skin.ts";
import { SIZE, createPalette } from "./ui/palette.ts";

export const PAINT_ID = "tool:paint";
const NAME = "Spray paint"; // i18n:ok experimental paint tool, translated if it is kept
const LEAVE = "Leave painting and lose what was painted now?"; // i18n:ok experimental paint tool, translated if it is kept

export interface PaintHost {
  session(): Session;
  scene(): Scene;
  selection(): readonly Ref[];
  camera(): Camera;
  size(): { w: number; h: number };
  /** draw this in place of the model (`null`: the model again) */
  show(mesh: { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; colors: Uint8Array } | null): void;
  /** these corners have these colours now */
  recolour(ids: Iterable<number>, colors: Uint8Array): void;
  listOpen(): boolean;
  /** a press that turned out to be the view's after all (a second finger came) */
  gesture(raw: RawInput): void;
  say(message: string): void;
  redraw(): void;
}

const BASE: [number, number, number] = [205, 204, 200];
const TEAL = [0, 190, 180];

interface Change { ids: Int32Array; before: Uint8Array; after: Uint8Array }
interface Job { body: string; skin: Skin; opened: Uint8Array; done: Change[]; undone: Change[] }
type Stroke = { id: number; x: number; y: number; touched: Map<number, [number, number, number]>; grab?: Grab; hit?: Hit };

export function createPaint(host: PaintHost) {
  let job: Job | null = null;
  let stroke: Stroke | null = null;
  let press: RawInput | null = null;
  let stamp: Stamp | null = null;
  let pointer: [number, number] | null = null;
  let under: number[] = []; // (the corners the cursor has coloured on the screen, not on the skin)
  let ctrl = false, turning = false;
  let seen: Camera | null = null;
  /** what was painted on each body, for as long as the page is open: the tool taken up again goes on from it (no History step holds it yet) */
  const kept = new Map<string, Skin>();

  const palette = createPalette(document.body, {
    changed: () => cursor(),
    exit: () => close(),
    open: () => void openPicture(),
    copied: (s) => { stamp = s; cursor(); },
  });
  addEventListener("blur", () => { ctrl = turning = false; });

  async function openPicture(): Promise<void> {
    const file = await webFiles.pick("image/*");
    if (!file) return;
    try {
      const bmp = await createImageBitmap(new Blob([file.bytes as BlobPart])), k = Math.min(1, 4096 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas");
      c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
      palette.setPicture(c);
    } catch { host.say(t("This picture cannot be read.")); }
  }

  function open(): void {
    const answer = host.session().outcome.kernel;
    if (!answer?.mesh || answer.stale) return host.say("Paint: wait for the model to be worked out, then try again"); // i18n:ok experimental paint tool
    const target = sculptTarget(host.scene(), host.selection());
    if (!target.ok) return host.say(t(target.why));
    const index = answer.bodies?.findIndex((b) => b.id === target.body) ?? -1;
    const mine = (answer.faces ?? []).filter((f) => answer.bodies!.length === 1 || (f.body ?? 0) === index);
    const all = answer.mesh, list: number[] = [];
    for (const f of mine) for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = g.start; i < g.start + g.count; i++) list.push(all.triangles[i]!);
    if (index < 0 || !list.length) return host.say("Paint: this body has no surface to paint"); // i18n:ok experimental paint tool
    let skin = skinOf(all.vertices, list, BASE);
    // (painted before, and the body as it was then: the paint goes on)
    const was = kept.get(target.body);
    if (was && was.P.length === skin.P.length && was.P.every((v, i) => Math.abs(v - skin.P[i]!) < 1e-3)) skin = was;
    job = { body: target.body, skin, opened: skin.C.slice(), done: [], undone: [] };
    host.show({ vertices: skin.P, normals: skin.N, triangles: skin.T, colors: skin.C });
    under = []; seen = null;
    palette.show();
  }

  // ---------- the cursor, and what is about to be done ----------

  function rayAt(x: number, y: number): Hit | null {
    const { o, d } = projector(host.camera(), host.size().w, host.size().h).ray(x, y);
    return hitSkin(job!.skin, o as V3, d as V3);
  }
  /** The brush's radius on the model at a point of it. */
  function radiusAt(at: V3): number {
    const pj = projector(host.camera(), host.size().w, host.size().h), side = basis(host.camera()).right;
    const a = pj.project(at), b = pj.project([at[0] + side[0], at[1] + side[1], at[2] + side[2]]);
    return palette.choice.size / Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const patchUnder = (hit: Hit, scale = 1): Patch => patchAt(job!.skin, hit, basis(host.camera()).right as V3, radiusAt(hit.at) * scale);

  /** The circle on the surface under the pointer, with the sticker or the colour inside it, shown and not painted. */
  function cursor(): void {
    if (!job) return;
    const skin = job.skin, touched = new Set<number>(under);
    under = [];
    const hit = pointer && !host.listOpen() ? rayAt(...pointer) : null;
    let shown: Uint8Array = skin.C;
    if (hit) {
      const c = palette.choice, p = patchUnder(hit);
      shown = skin.C.slice();
      if (!stroke) {
        if (c.tool === "sticker" && stamp) paste(shown, p, stamp, c.angle, c.strength, c.soft);
        else if (c.tool === "spray") spray(shown, p, c.colour, 0.45, c.soft);
      }
      const rim = p.radius * Math.max(0.03, Math.min(0.2, 2.5 / c.size));
      for (let n = 0; n < p.ids.length; n++) {
        const i = p.ids[n]!;
        if (Math.hypot(p.x[n]!, p.y[n]!) > p.radius - rim) shown.set(TEAL, 3 * i);
        under.push(i); touched.add(i);
      }
    }
    host.recolour(touched, shown);
    host.redraw();
  }

  // ---------- strokes ----------

  /** Remember what these corners were before the stroke first touched them. */
  function note(s: Stroke, ids: Int32Array): void {
    const C = job!.skin.C;
    for (const i of ids) if (!s.touched.has(i)) s.touched.set(i, [C[3 * i]!, C[3 * i + 1]!, C[3 * i + 2]!]);
  }
  function dab(s: Stroke, x: number, y: number): void {
    const hit = rayAt(x, y), c = palette.choice;
    if (!hit) return;
    const p = patchUnder(hit);
    note(s, p.ids);
    if (c.tool === "spray") spray(job!.skin.C, p, c.colour, 0.35 * c.strength, c.soft);
    else if (c.tool === "blend") blend(job!.skin, p, c.strength, c.soft);
    host.recolour(p.ids, job!.skin.C);
  }
  function finish(keep: boolean): void {
    const s = stroke;
    stroke = null; press = null;
    if (!s || !job || !s.touched.size) return;
    const C = job.skin.C, ids = Int32Array.from(s.touched.keys()), before = new Uint8Array(3 * ids.length), after = new Uint8Array(3 * ids.length);
    ids.forEach((i, n) => { before.set(s.touched.get(i)!, 3 * n); after.set(C.subarray(3 * i, 3 * i + 3), 3 * n); });
    if (!keep) { write(ids, before); return; }
    job.done.push({ ids, before, after });
    if (job.done.length > 100) job.done.shift();
    job.undone = [];
    kept.set(job.body, job.skin);
  }
  function write(ids: Int32Array, from: Uint8Array): void {
    ids.forEach((i, n) => job!.skin.C.set(from.subarray(3 * n, 3 * n + 3), 3 * i));
    host.recolour(ids, job!.skin.C);
    host.redraw();
  }
  function step(which: "undo" | "redo"): void {
    if (!job || stroke) return;
    const change = (which === "undo" ? job.done : job.undone).pop();
    if (!change) return;
    (which === "undo" ? job.undone : job.done).push(change);
    write(change.ids, which === "undo" ? change.before : change.after);
    cursor();
  }

  function begin(raw: Extract<RawInput, { id: number }>): boolean {
    const hit = rayAt(raw.x, raw.y), c = palette.choice;
    if (!hit) return false; // (beside the model: the view turns)
    if (c.tool === "pick" || raw.mods.alt) {
      const i = 3 * hit.corner, C = job!.skin.C;
      palette.pickColour([C[i]!, C[i + 1]!, C[i + 2]!]);
      if (c.tool === "pick") c.tool = "spray";
      palette.refresh();
      return true;
    }
    if (c.tool === "sticker" && !stamp) { host.say("Paint: first press on the picture to copy a sticker"); palette.raise(true); return true; } // i18n:ok experimental paint tool
    press = raw;
    stroke = { id: raw.id, x: raw.x, y: raw.y, touched: new Map() };
    host.recolour(under, job!.skin.C); under = [];
    if (c.tool === "sticker") {
      const p = patchUnder(hit);
      note(stroke, p.ids);
      paste(job!.skin.C, p, stamp!, c.angle, c.strength, c.soft);
      host.recolour(p.ids, job!.skin.C);
    } else if (c.tool === "stretch") {
      const p = patchUnder(hit, 2);
      note(stroke, p.ids);
      stroke.grab = grab(job!.skin, p, p.radius / 2);
      stroke.hit = hit;
    } else {
      if (c.tool === "spray") palette.remember(c.colour);
      dab(stroke, raw.x, raw.y);
    }
    host.redraw();
    return true;
  }
  function move(s: Stroke, x: number, y: number): void {
    const c = palette.choice;
    if (c.tool === "stretch" && s.grab) {
      const now = rayAt(x, y);
      if (!now) return;
      // (where the pointer is now, in the flat places of the patch: the nearest of its corners)
      const P = job!.skin.P, p = s.grab.patch;
      let best = -1, near = Infinity;
      for (let n = 0; n < p.ids.length; n++) { const i = 3 * p.ids[n]!, d = (P[i]! - now.at[0]) ** 2 + (P[i + 1]! - now.at[1]) ** 2 + (P[i + 2]! - now.at[2]) ** 2; if (d < near) { near = d; best = n; } }
      if (best < 0) return;
      drawOut(job!.skin, s.grab, p.x[best]!, p.y[best]!);
      host.recolour(p.ids, job!.skin.C);
    } else if (c.tool === "spray" || c.tool === "blend") {
      const gap = Math.max(3, c.size * 0.25), far = Math.hypot(x - s.x, y - s.y), steps = Math.min(12, Math.floor(far / gap));
      for (let i = 1; i <= steps; i++) dab(s, s.x + ((x - s.x) * i) / steps, s.y + ((y - s.y) * i) / steps);
      if (steps) { s.x = x; s.y = y; }
    }
  }

  function input(raw: RawInput): boolean {
    if (!job) return false;
    const listOpen = host.listOpen();
    // (the picture over the window: the keys are not the model's, and Esc closes it)
    if (palette.viewing() && raw.kind === "key" && raw.key !== "Control" && raw.key !== "Meta") { if (raw.down && raw.key === "Escape") palette.shutViewer(); return true; }
    // (Ctrl and the wheel size the circle; a trackpad's pinch also says Ctrl, with no key down, and goes on zooming)
    if (raw.kind === "key" && (raw.key === "Control" || raw.key === "Meta")) { ctrl = raw.down; return false; }
    if (raw.kind === "key" && raw.key.toLowerCase() === "r" && !raw.mods.ctrl) { turning = raw.down; return true; }
    if (raw.kind === "wheel") {
      if (listOpen || stroke) return false;
      const px = raw.dy * [1, 33, 300][raw.unit]!;
      if (turning) {
        if (px) palette.choice.angle = wrapped(palette.choice.angle + (Math.sign(px) * Math.PI) / 36);
      } else {
        if (!raw.mods.ctrl) ctrl = false;
        if (!ctrl) return false;
        palette.choice.size = Math.max(SIZE.least, Math.min(SIZE.most, palette.choice.size * Math.exp(-Math.max(-150, Math.min(150, px)) * 0.0015)));
      }
      pointer = [raw.x, raw.y];
      palette.refresh();
      cursor();
      return true;
    }
    if (raw.kind === "key") {
      if (!raw.down || listOpen) return false;
      if (raw.mods.ctrl && (raw.key.toLowerCase() === "z" || raw.key.toLowerCase() === "y")) { step(raw.key.toLowerCase() === "y" || raw.mods.shift ? "redo" : "undo"); return true; }
      return raw.key === "Delete" || raw.key === "Backspace";
    }
    if (raw.kind === "leave") { pointer = null; cursor(); return false; }
    if (raw.kind !== "down" && raw.kind !== "move" && raw.kind !== "up" && raw.kind !== "cancel") return false;
    if (stroke && raw.id !== stroke.id) { // (a second finger: it was not a stroke, and the two are the view's)
      finish(false);
      pointer = null; cursor();
      if (press) host.gesture(press);
      press = null;
      return false;
    }
    if (raw.kind === "down") {
      if (listOpen || raw.button !== 0) return false;
      pointer = [raw.x, raw.y];
      return begin(raw);
    }
    if (raw.kind === "move") {
      pointer = [raw.x, raw.y];
      if (stroke) move(stroke, raw.x, raw.y);
      cursor();
      return !!stroke;
    }
    if (!stroke) return false;
    finish(true);
    if (raw.device === "touch") pointer = null;
    cursor();
    return true;
  }
  const wrapped = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

  function close(): void {
    job = null; stroke = null; press = null; pointer = null; under = []; turning = false;
    palette.hide();
    host.show(null);
    host.redraw();
  }
  function cancel(): void {
    if (!job) return;
    if (job.done.length && !confirm(LEAVE)) return;
    job.skin.C.set(job.opened);
    close();
  }

  const hand: Hand = {
    bar: () => ({ kind: "spray", label: NAME }),
    covers: true,
    stays: true,
    escape: () => palette.raise(false), // (Esc lowers the palette; painting is left by its own button)
    done: () => { close(); return true; },
    cancel,
    drop: () => { kept.clear(); close(); },
    changed: () => !!job?.done.length,
    step,
    canStep: () => ({ undo: !!job?.done.length, redo: !!job?.undone.length }),
    busy: () => !!stroke,
    input,
  };

  return {
    els: palette.els,
    open,
    hand,
    get active(): boolean { return !!job; },
    /** each frame: the view turned or zoomed, and the circle keeps its size on the screen */
    sync(): void { if (job && host.camera() !== seen) { seen = host.camera(); cursor(); } },
  };
}
