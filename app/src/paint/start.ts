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
import { age, around, blend, passesOf, suited, cageWarp, drawOut, fill, grab, heightFade, hitSkin, lay, paste, patchAt, reachOf, reliefOf, reshape, skinOf, spray, topLight, treeOf, type Grab, type Hit, type Patch, type Rgb as Colour, type Skin, type Stamp, type V3 } from "./compiler/skin.ts";
import { createHandles } from "./ui/handles.ts";
import { createGpuBrush, type Dab, type GpuBrush } from "./ui/gpu.ts";
import { cardFailed } from "../shared/compute.ts";
import type * as THREE from "three";
import { packPaint, paintOnto } from "./compiler/keep.ts";
import type { Command } from "../operation/commands.ts";
import { onPress, textButton } from "../ui/look.ts";
import { SIZE, createPalette, type Effect } from "./ui/palette.ts";

export const PAINT_ID = "tool:paint";
export interface Coat { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; colors: Uint8Array }
const NAME = "Spray paint"; // i18n:ok experimental paint tool, translated if it is kept
const LEAVE = "Leave painting and lose what was painted now?"; // i18n:ok experimental paint tool, translated if it is kept

export interface PaintHost {
  session(): Session;
  scene(): Scene;
  selection(): readonly Ref[];
  camera(): Camera;
  size(): { w: number; h: number };
  /** the model takes a step; false when it was refused */
  apply(command: Command): boolean;
  /** something was painted: the kept project takes it (`dec_tool_drafts`) */
  painted(): void;
  /** the tool is put down: no draft of it is kept */
  ended(): void;
  /** the painted bodies are not to be drawn now: something else has the view (a preview, another tool, the section, the exploded view) */
  bare(): boolean;
  /** draw these painted bodies over the model */
  coats(list: (Coat & { picked: boolean })[], unpainted: readonly number[]): void;
  /** what the brush on the graphics card needs, or null where the card is not to be used (software drawing) */
  graphics(): { renderer: THREE.WebGLRenderer; material: THREE.ShaderMaterial } | null;
  /** the paint in hand faded by this much, so the body's shape shows through it */
  ghost(amount: number, unpainted: readonly number[]): void;
  /** where the view stands on the page */
  origin(): [number, number];
  /** draw this in place of the model (`null`: the model again) */
  show(mesh: { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; colors: Uint8Array } | null): void;
  /** these corners have these colours now */
  recolour(ids: Iterable<number>, colors: Uint8Array): void;
  listOpen(): boolean;
  /** a press that turned out to be the view's after all (a second finger came) */
  gesture(raw: RawInput): void;
  say(message: string): void;
  redraw(): void;
  /** more than the colours changed (Undo can now be pressed, a button came or went): the page is worked out again */
  stale(): void;
}

const BASE: [number, number, number] = [205, 204, 200];
const TEAL = [0, 190, 180];

interface Change { ids: Int32Array; before: Uint8Array; after: Uint8Array }
interface Job { body: string; skin: Skin; opened: Uint8Array; done: Change[]; undone: Change[]; /** the mean length of a triangle's side, mm: no brush is finer */ fine: number }
type Stroke = {
  id: number; x: number; y: number; grab?: Grab; hit?: Hit;
  /** the colours as the stroke found them, the corners it has been over, and how much it has covered each */
  before: Uint8Array; over: Uint8Array; ids: number[]; cover: Float32Array;
  /** where the pointer has been since the last frame: painted together at the next */
  path: [number, number][];
  /** the stroke is being made on the graphics card (`ui/gpu.ts`) */
  card?: "spray" | "blend";
};
/** A sticker just put down, or a piece of the paint held in a cage: it can still be moved, sized, turned and pulled, until it is set. */
interface Live {
  hit: Hit; right: V3; radius: number; angle: number; size: number; n: number; pull: Float32Array;
  patch: Patch; before: Uint8Array;
  /** the sticker; without one it is the paint under the cage */
  stamp: Stamp | null; held?: Grab; opacity: number; soft: number;
}
type Drag = { id: number; point: number } | { id: number; point: null; off: [number, number] };

export function createPaint(host: PaintHost) {
  let job: Job | null = null;
  let stroke: Stroke | null = null;
  let press: RawInput | null = null;
  let stamp: Stamp | null = null;
  let live: Live | null = null;
  let drag: Drag | null = null;
  const handles = createHandles(document.body);
  const setButton = textButton("Set sticker", {}); // i18n:ok experimental paint tool
  setButton.style.display = "none"; setButton.style.flex = "none"; setButton.style.whiteSpace = "nowrap";
  onPress(setButton, () => { commit(); cursor(); });
  let pointer: [number, number] | null = null;
  let under: number[] = []; // (the corners the cursor has coloured on the screen, not on the skin)
  let card: { brush: GpuBrush; material: THREE.ShaderMaterial; masked: Float32Array | null } | null = null;
  let look = new Uint8Array(0); // (the colours as shown: the skin's, with the cursor over them)
  let ghosted = 0; // (how far the paint is faded now)
  let asked = 0; // (the cursor is worked out once a frame, however often the pointer says it moved)
  let resting: ReturnType<typeof setTimeout> | null = null;
  let ctrl = false, turning = false;
  let seen: Camera | null = null;
  /** the painted bodies as drawn, cut once for each shape and paint */
  let cut: { shape: unknown; body: string; skin: Skin } | null = null; // (the last body cut, for taking the tool up again at once)
  const coated = new Map<string, { shape: unknown; data: string; coat: Coat | null }>();

  const palette = createPalette(document.body, {
    effect: (which) => effect(which),
    changed: () => follow(),
    exit: () => { done(); },
    open: () => void openPicture(),
    copied: (s) => { commit(); stamp = s; cursor(); },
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

  const keyOf = (body: string): Ref => `b/${body}/o` as Ref;
  /** The corners of a body's triangles in the kernel's mesh, or null when it has none. */
  function trianglesOf(body: string): number[] | null {
    const answer = host.session().outcome.kernel;
    const index = answer?.bodies?.findIndex((b) => b.id === body) ?? -1;
    if (!answer?.mesh || index < 0) return null;
    const mine = (answer.faces ?? []).filter((f) => answer.bodies!.length === 1 || (f.body ?? 0) === index);
    const all = answer.mesh, list: number[] = [];
    for (const f of mine) for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = g.start; i < g.start + g.count; i++) list.push(all.triangles[i]!);
    return list.length ? list : null;
  }
  /** The painted bodies, as they are to be drawn while the tool is not in hand. */
  function coats(): void {
    const answer = host.session().outcome.kernel, scene = host.scene(), paint = scene.bodyPaint ?? {};
    const list: (Coat & { picked: boolean })[] = [];
    if (!job && !host.bare() && answer?.mesh && !answer.stale) {
      const hidden = new Set<string>(scene.hiddenBodies ?? []);
      const picked = new Set(host.selection().map((r) => { const p = scene.parts[r]; return p?.kind === "body" ? p.ref : p?.origin === "body" ? p.of : undefined; }));
      for (const [key, data] of Object.entries(paint)) {
        const id = /^b\/(.+)\/o$/.exec(key)?.[1];
        if (!id || hidden.has(key)) continue;
        let had = coated.get(key);
        if (!had || had.shape !== answer.mesh.vertices || had.data !== data) {
          const corners = trianglesOf(id);
          let coat: Coat | null = null;
          if (corners) { const s = skinOf(answer.mesh.vertices, corners, BASE); if (paintOnto(s, data)) coat = { vertices: s.P, normals: s.N, triangles: s.T, colors: s.C }; }
          coated.set(key, (had = { shape: answer.mesh.vertices, data, coat }));
        }
        if (had.coat) list.push({ ...had.coat, picked: picked.has(key as Ref) });
      }
    }
    host.coats(list, BASE);
  }
  /** The step that keeps what is painted now, or null when nothing differs from what the tool was opened with. */
  function made(): Command | null {
    if (!job || job.skin.C.every((v, i) => v === job!.opened[i])) return null;
    return { type: "paintBody", ref: keyOf(job.body), data: packPaint(job.skin) };
  }

  let opening = false;
  /** Take the tool up. A large mesh takes a while to make ready: that is said first, and the work starts once the words are on the screen. `then` runs when the tool is in hand. */
  function open(then: () => void): void {
    if (opening) return;
    opening = true;
    host.say("Preparing paint…"); // i18n:ok experimental paint tool
    requestAnimationFrame(() => setTimeout(() => { opening = false; enter(); if (job) then(); }, 0));
  }
  function enter(): void {
    const answer = host.session().outcome.kernel;
    if (!answer?.mesh || answer.stale) return host.say("Paint: wait for the model to be worked out, then try again"); // i18n:ok experimental paint tool
    const target = sculptTarget(host.scene(), host.selection());
    if (!target.ok) return host.say(t(target.why));
    const list = trianglesOf(target.body);
    if (!list) return host.say("Paint: this body has no surface to paint"); // i18n:ok experimental paint tool
    const skin = cut && cut.shape === answer.mesh.vertices && cut.body === target.body ? cut.skin : skinOf(answer.mesh.vertices, list, BASE);
    cut = { shape: answer.mesh.vertices, body: target.body, skin };
    for (let i = 0; i < skin.C.length; i += 3) skin.C.set(BASE, i);
    const data = host.scene().bodyPaint?.[keyOf(target.body)];
    if (data && !paintOnto(skin, data)) host.say("The body has changed shape since it was painted: the paint starts afresh"); // i18n:ok experimental paint tool
    let long = 0;
    for (let t = 0; t < skin.T.length; t += 3) long += Math.hypot(skin.P[3 * skin.T[t]!]! - skin.P[3 * skin.T[t + 1]!]!, skin.P[3 * skin.T[t]! + 1]! - skin.P[3 * skin.T[t + 1]! + 1]!, skin.P[3 * skin.T[t]! + 2]! - skin.P[3 * skin.T[t + 1]! + 2]!);
    job = { body: target.body, skin, opened: skin.C.slice(), done: [], undone: [], fine: long / Math.max(1, skin.T.length / 3) };
    host.coats([], BASE);
    host.show({ vertices: skin.P, normals: skin.N, triangles: skin.T, colors: skin.C });
    under = []; seen = null; ghosted = 0;
    treeOf(skin); // (made on the way in, with the rest of the entering, not at the first move of the pointer)
    card = null;
    palette.show();
    // (the graphics card is made ready once the tool is up: a stroke begun before then is painted on the processor)
    const mine = job;
    setTimeout(() => {
      if (job !== mine || card) return;
      if (stroke) return void setTimeout(() => readyCard(mine), 500);
      readyCard(mine);
    }, 100);
  }

  function readyCard(mine: typeof job): void {
    if (job !== mine || !job || card || stroke) return;
    const graphics = host.graphics(), brush = graphics && createGpuBrush(graphics.renderer, job.skin);
    card = brush ? { brush, material: graphics!.material, masked: null } : null;
    if (card) { if (under.length) { host.recolour(under, job.skin.C); under = []; } cursor(); host.redraw(); }
  }

  /** The cursor, at the next frame. */
  function cursorSoon(): void { asked ||= requestAnimationFrame(() => { asked = 0; flush(); cursor(); }); }

  // ---------- the stroke on the graphics card ----------

  /** A colour of the palette as the material works with it (light, not screen numbers). */
  const linear = (c: readonly number[]): [number, number, number] => c.map((v) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  const everywhere = (): Float32Array => new Float32Array(job!.skin.P.length / 3).fill(1);
  function beginOnCard(s: Stroke, kind: "spray" | "blend"): void {
    const u = card!.material.uniforms, c = palette.choice;
    s.card = kind;
    u.ringFilled!.value = 0;
    if (kind === "spray") {
      const mask = reach();
      if (mask !== card!.masked || !u.maskMap!.value) { card!.brush.setMask(mask ?? everywhere()); card!.masked = mask; }
      card!.brush.beginSpray();
      u.coverMap!.value = card!.brush.cover; u.maskMap!.value = card!.brush.mask;
      u.strokeColour!.value.set(c.colour[0] / 255, c.colour[1] / 255, c.colour[2] / 255); u.strokeOpacity!.value = c.strength;
      u.stroke!.value = 1;
    } else {
      u.colourMap!.value = card!.brush.beginBlend(job!.skin.C);
      u.stroke!.value = 2;
    }
  }
  /** What the card painted is taken back into the skin's own colours, which Undo, saving and the other tools work on. */
  function endOnCard(s: Stroke, keep: boolean): void {
    if (!card) return;
    card.material.uniforms.stroke!.value = 0;
    host.redraw();
    if (!keep) return;
    const out = card.brush.read(s.card === "spray" ? "cover" : "colours");
    if (!out) { cardFailed("paint", "it stopped in a stroke"); return host.say("Paint: the graphics card stopped, and the last stroke is lost"); } // i18n:ok experimental paint tool
    const C = job!.skin.C, c = palette.choice, mask = card.masked;
    for (let i = 0; i < s.before.length / 3; i++) {
      let changed = false;
      const a = s.card === "spray" ? (c.strength * out[4 * i]! * (mask ? mask[i]! : 1)) / 255 : 0;
      for (let k = 0; k < 3; k++) {
        const was = s.before[3 * i + k]!, v = s.card === "spray" ? Math.round(was + (c.colour[k]! - was) * a) : out[4 * i + k]!;
        if (v !== was) { C[3 * i + k] = v; changed = true; }
      }
      if (changed) s.ids.push(i);
    }
    host.recolour(s.ids, C);
  }

  // ---------- painting from the shape ----------

  let relief: { skin: Skin; of: Float32Array } | null = null;
  let mask: { key: string; skin: Skin; of: Float32Array } | null = null;
  const shape = (): Float32Array => { if (relief?.skin !== job!.skin) relief = { skin: job!.skin, of: reliefOf(job!.skin) }; return relief.of; };
  /** What the brush may paint: null, everywhere. */
  function reach(): Float32Array | null {
    const c = palette.choice;
    if (!c.depth) return null;
    const key = `${c.depth} ${c.soft}`;
    if (mask?.key !== key || mask.skin !== job!.skin) mask = { key, skin: job!.skin, of: reachOf(shape(), c.depth, c.soft) };
    return mask.of;
  }
  /** Something done to the whole body at once, one step of Undo. */
  function effect(which: Effect): void {
    if (!job || stroke || drag) return;
    commit();
    const s = job.skin, c = palette.choice, was = s.C.slice();
    if (which === "fill") { fill(s, c.colour, c.strength, reach()); palette.remember(c.colour); }
    else if (which === "age") age(s, shape(), c.strength);
    else if (which === "light") topLight(s, c.strength);
    else heightFade(s, c.colour, palette.other(), c.strength);
    const changed: number[] = [];
    for (let i = 0; i < s.P.length / 3; i++) if (s.C[3 * i] !== was[3 * i] || s.C[3 * i + 1] !== was[3 * i + 1] || s.C[3 * i + 2] !== was[3 * i + 2]) changed.push(i);
    if (changed.length) {
      const ids = Int32Array.from(changed), before = new Uint8Array(3 * ids.length), after = new Uint8Array(3 * ids.length);
      ids.forEach((i, n) => { before.set(was.subarray(3 * i, 3 * i + 3), 3 * n); after.set(s.C.subarray(3 * i, 3 * i + 3), 3 * n); });
      push({ ids, before, after });
      host.recolour(ids, s.C);
    }
    cursor();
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
    return Math.max(0.9 * job!.fine, palette.choice.size / Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]))); // (finer than the triangles it would miss every corner)
  }
  const patchUnder = (hit: Hit, scale = 1): Patch => patchAt(job!.skin, hit, basis(host.camera()).right as V3, radiusAt(hit.at) * scale);
  /** What the brush in hand is over: laid flat for a picture, only the distances for a round brush. */
  const reached = (hit: Hit): Patch => (palette.choice.tool === "sticker" ? patchUnder(hit) : around(job!.skin, hit, radiusAt(hit.at)));

  /** The circle on the surface under the pointer, with the sticker or the colour inside it, shown and not painted. */
  function cursor(): void {
    if (!job) return;
    const skin = job.skin, touched = new Set<number>(under);
    under = [];
    const hit = pointer && !host.listOpen() ? rayAt(...pointer) : null;
    // (on the graphics card the circle is drawn by the material itself: nothing of the surface is worked out here. A sticker still to be put down is shown on the processor, which lays it flat)
    const flat = palette.choice.tool === "sticker" && !!stamp && !stroke && !live;
    if (card) {
      const u = card.material.uniforms, c = palette.choice;
      u.ringRadius!.value = 0;
      if (!flat) {
        if (hit) {
          const radius = radiusAt(hit.at), n = 3 * hit.corner;
          u.ringAt!.value.set(...hit.at); u.ringNormal!.value.set(skin.N[n]!, skin.N[n + 1]!, skin.N[n + 2]!);
          u.ringRadius!.value = radius; u.ringWidth!.value = radius * Math.max(0.03, Math.min(0.2, 2.5 / c.size));
          u.ringFill!.value.set(...linear(c.colour)); u.ringSoft!.value = c.soft; u.ringFilled!.value = !stroke && !live && c.tool === "spray" && !c.depth ? Math.min(0.45, c.strength) : 0;
        }
        if (touched.size) host.recolour(touched, skin.C); // (what the processor's circle had coloured is taken back)
        host.redraw();
        return;
      }
    }
    if (look.length !== skin.C.length) look = skin.C.slice();
    const shown = look, from = (i: number): void => { shown[3 * i] = skin.C[3 * i]!; shown[3 * i + 1] = skin.C[3 * i + 1]!; shown[3 * i + 2] = skin.C[3 * i + 2]!; };
    for (const i of touched) from(i);
    if (hit) {
      const c = palette.choice, p = reached(hit);
      for (const i of p.ids) from(i);
      if (!stroke && !live) {
        if (c.tool === "sticker" && stamp) paste(shown, p, suited(stamp, (job!.fine * stamp.size) / (2 * p.radius)), c.angle, c.strength, c.soft);
        else if (c.tool === "spray") spray(shown, p, c.colour, Math.min(0.45, c.strength), c.soft, reach());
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

  // ---------- what was just put down: moved, pulled, then set ----------

  const colourAt = (i: number): Colour => { const C = job!.skin.C; return [C[3 * i]!, C[3 * i + 1]!, C[3 * i + 2]!]; };
  const restore = (l: Live): void => { l.patch.ids.forEach((i, n) => job!.skin.C.set(l.before.subarray(3 * n, 3 * n + 3), 3 * i)); };
  const keep = (patch: Patch): Uint8Array => { const b = new Uint8Array(3 * patch.ids.length); patch.ids.forEach((i, n) => b.set(job!.skin.C.subarray(3 * i, 3 * i + 3), 3 * n)); return b; };
  /** The patch round the live one's spot, wide enough for a pull beyond its rim. */
  const spread = (hit: Hit, right: V3, radius: number): Patch => patchAt(job!.skin, hit, right, radius * 1.7);

  function render(l: Live): void {
    restore(l);
    const warp = cageWarp(l.n, l.pull);
    if (l.stamp) paste(job!.skin.C, l.patch, suited(l.stamp, (job!.fine * l.stamp.size) / (2 * l.radius)), l.angle, l.opacity, l.soft, l.radius, warp);
    else reshape(job!.skin, l.held!, l.radius, warp);
    host.recolour(l.patch.ids, job!.skin.C);
    net();
    host.redraw();
  }
  function place(hit: Hit, sticker: Stamp | null): void {
    const c = palette.choice, right = basis(host.camera()).right as V3, radius = radiusAt(hit.at), patch = spread(hit, right, radius);
    const n = sticker ? 4 : 5;
    live = { hit, right, radius, angle: c.angle, size: c.size, n, pull: new Float32Array(2 * n * n), patch, before: keep(patch), stamp: sticker, opacity: c.strength, soft: c.soft };
    if (!sticker) live.held = grab(job!.skin, patch, radius);
    setButton.style.display = "inline-flex";
    host.stale();
    render(live);
  }
  function rehome(l: Live, hit: Hit, radius: number): void {
    restore(l);
    host.recolour(l.patch.ids, job!.skin.C);
    l.hit = hit; l.radius = radius; l.patch = spread(hit, l.right, radius); l.before = keep(l.patch);
    if (!l.stamp) l.held = grab(job!.skin, l.patch, radius);
    render(l);
  }
  /** Set: it is paint from now on, one step of Undo. */
  function commit(): void {
    const l = live;
    live = null; drag = null;
    setButton.style.display = "none"; handles.hide();
    if (!l || !job) return;
    host.stale();
    const changed: number[] = [];
    l.patch.ids.forEach((i, n) => { const c = colourAt(i); if (c.some((v, k) => v !== l.before[3 * n + k])) changed.push(n); });
    if (!changed.length) return;
    const ids = Int32Array.from(changed, (n) => l.patch.ids[n]!), before = new Uint8Array(3 * ids.length), after = new Uint8Array(3 * ids.length);
    changed.forEach((n, m) => { before.set(l.before.subarray(3 * n, 3 * n + 3), 3 * m); after.set(colourAt(l.patch.ids[n]!), 3 * m); });
    push({ ids, before, after });
  }
  function discard(): void {
    const l = live;
    if (!l || !job) return;
    restore(l);
    host.recolour(l.patch.ids, job.skin.C);
    live = null; drag = null;
    setButton.style.display = "none"; handles.hide();
    host.stale();
    cursor();
  }
  /** The palette was changed: what is still live follows its size, turn, opacity and edge; another tool sets it. */
  function follow(): void {
    const c = palette.choice, l = live;
    if (l) {
      if (c.tool !== (l.stamp ? "sticker" : "cage")) commit();
      else if (l.stamp) {
        l.angle = c.angle; l.opacity = c.strength; l.soft = c.soft;
        const size = c.size / l.size;
        l.size = c.size;
        if (size !== 1) rehome(l, l.hit, l.radius * size); else render(l);
      }
    }
    cursor();
  }

  // the net's points: where each stands (mm from the live one's middle), on the surface, on the page
  const rest = (l: Live, k: number): [number, number] => [-1 + (2 * (k % l.n)) / (l.n - 1), -1 + (2 * Math.floor(k / l.n)) / (l.n - 1)];
  const movable = (l: Live, i: number, j: number): boolean => !!l.stamp || (i > 0 && j > 0 && i < l.n - 1 && j < l.n - 1); // (the paint's cage keeps its rim, so it joins what is round it)
  function onPage(l: Live, k: number): [number, number] | null {
    const [bx, by] = rest(l, k), x = (bx + l.pull[2 * k]!) * l.radius, y = (by + l.pull[2 * k + 1]!) * l.radius, p = l.patch;
    let best = -1, near = (0.35 * l.radius) ** 2;
    for (let n = 0; n < p.ids.length; n++) { const d = (p.x[n]! - x) ** 2 + (p.y[n]! - y) ** 2; if (d < near) { near = d; best = n; } }
    if (best < 0) return null;
    const i = 3 * p.ids[best]!, P = job!.skin.P, at = projector(host.camera(), host.size().w, host.size().h).project([P[i]!, P[i + 1]!, P[i + 2]!]), o = host.origin();
    return [at[0] + o[0], at[1] + o[1]];
  }
  function net(): void {
    const l = live;
    if (!l) return handles.hide();
    handles.show(Array.from({ length: l.n * l.n }, (_, k) => onPage(l, k)), l.n, (i, j) => movable(l, i, j));
  }
  /** The patch's flat place under a point of the view, in radii; null off the patch. */
  function flatAt(l: Live, x: number, y: number): [number, number] | null {
    const hit = rayAt(x, y);
    if (!hit) return null;
    const P = job!.skin.P, p = l.patch;
    let best = -1, near = (4 * job!.fine) ** 2;
    for (let n = 0; n < p.ids.length; n++) { const i = 3 * p.ids[n]!, d = (P[i]! - hit.at[0]) ** 2 + (P[i + 1]! - hit.at[1]) ** 2 + (P[i + 2]! - hit.at[2]) ** 2; if (d < near) { near = d; best = n; } }
    return best < 0 ? null : [p.x[best]! / l.radius, p.y[best]! / l.radius];
  }
  /** A press while something is live: on a point of the net, or on it; false when it is neither. */
  function takeHold(id: number, x: number, y: number): boolean {
    const l = live!, o = host.origin();
    for (let k = 0; k < l.n * l.n; k++) {
      if (!movable(l, k % l.n, Math.floor(k / l.n))) continue;
      const at = onPage(l, k);
      if (at && Math.hypot(at[0] - o[0] - x, at[1] - o[1] - y) < 14) { drag = { id, point: k }; return true; }
    }
    const flat = flatAt(l, x, y);
    if (!flat || Math.hypot(...flat) > 1) return false;
    const middle = projector(host.camera(), host.size().w, host.size().h).project(l.hit.at);
    drag = { id, point: null, off: [middle[0] - x, middle[1] - y] };
    return true;
  }
  function pullTo(x: number, y: number): void {
    const l = live!, d = drag!;
    if (d.point === null) { // (the whole of it, moved)
      const hit = rayAt(x + d.off[0], y + d.off[1]);
      if (hit) rehome(l, hit, l.radius);
      return;
    }
    const flat = flatAt(l, x, y);
    if (!flat) return;
    const base = rest(l, d.point);
    for (let k = 0; k < 2; k++) l.pull[2 * d.point + k] = Math.max(-0.7, Math.min(0.7, flat[k]! - base[k]!));
    render(l);
  }

  // ---------- strokes ----------

  function note(s: Stroke, ids: Int32Array): void {
    for (const i of ids) if (!s.over[i]) { s.over[i] = 1; s.ids.push(i); }
  }
  /** The kept copy of an unfinished painting is written in a pause, not after each stroke: on a large mesh writing it holds the page. */
  function later(): void {
    if (resting !== null) clearTimeout(resting);
    resting = setTimeout(() => { resting = null; if (job) host.painted(); }, 5000);
  }
  function push(change: Change): void {
    host.stale();
    job!.done.push(change);
    if (job!.done.length > 100) job!.done.shift();
    job!.undone = [];
    later();
  }
  function dab(s: Stroke, x: number, y: number): void {
    const hit = rayAt(x, y), c = palette.choice;
    if (!hit) return;
    if (s.card && card) {
      const n = 3 * hit.corner, N = job!.skin.N;
      const d: Dab = { at: hit.at, normal: [N[n]!, N[n + 1]!, N[n + 2]!], radius: radiusAt(hit.at), soft: c.soft };
      if (s.card === "spray") card.brush.spray(d, c.build);
      else card.material.uniforms.colourMap!.value = card.brush.blend(d, c.strength, passesOf(c.spread));
      host.redraw();
      return;
    }
    const p = around(job!.skin, hit, radiusAt(hit.at));
    note(s, p.ids);
    if (c.tool === "spray") lay(job!.skin.C, p, s.before, s.cover, c.colour, c.strength, c.soft, c.build, reach());
    else if (c.tool === "blend") blend(job!.skin, p, c.strength, c.soft, passesOf(c.spread));
    host.recolour(p.ids, job!.skin.C);
  }
  function finish(keep: boolean): void {
    const s = stroke;
    if (s && keep) flush(); // (what the pointer passed since the last frame is painted too)
    if (s?.card) endOnCard(s, keep);
    stroke = null; press = null;
    if (!s || !job || !s.ids.length) return;
    const C = job.skin.C, ids = Int32Array.from(s.ids), before = new Uint8Array(3 * ids.length), after = new Uint8Array(3 * ids.length);
    ids.forEach((i, n) => { before.set(s.before.subarray(3 * i, 3 * i + 3), 3 * n); after.set(C.subarray(3 * i, 3 * i + 3), 3 * n); });
    if (!keep) { write(ids, before); return; }
    push({ ids, before, after });
  }
  function write(ids: Int32Array, from: Uint8Array): void {
    ids.forEach((i, n) => job!.skin.C.set(from.subarray(3 * n, 3 * n + 3), 3 * i));
    host.recolour(ids, job!.skin.C);
    host.redraw();
  }
  function step(which: "undo" | "redo"): void {
    if (!job || stroke || drag) return;
    if (live) { if (which === "undo") return discard(); commit(); } // (Undo takes away what is still live)
    const change = (which === "undo" ? job.done : job.undone).pop();
    if (!change) return;
    (which === "undo" ? job.undone : job.done).push(change);
    write(change.ids, which === "undo" ? change.before : change.after);
    host.stale();
    later();
    cursor();
  }

  function begin(raw: Extract<RawInput, { id: number }>): boolean {
    palette.raise(false); // (a press on the view puts an open card away)
    const hit = rayAt(raw.x, raw.y), c = palette.choice;
    if (live) {
      if (takeHold(raw.id, raw.x, raw.y)) { press = raw; return true; }
      if (!hit) return false; // (beside the model: the view turns, and it stays live)
      commit(); // (a press elsewhere sets it, and does what a press does)
      cursor();
    }
    if (!hit) return false; // (beside the model: the view turns)
    if (c.tool === "pick" || raw.mods.alt) {
      const i = 3 * hit.corner, C = job!.skin.C;
      palette.pickColour([C[i]!, C[i + 1]!, C[i + 2]!]);
      if (c.tool === "pick") c.tool = "spray";
      palette.refresh();
      return true;
    }
    if (c.tool === "sticker" && !stamp) { host.say("Paint: first copy a sticker from a picture"); palette.raise(true); return true; } // i18n:ok experimental paint tool
    host.recolour(under, job!.skin.C); under = [];
    if (c.tool === "sticker" || c.tool === "cage") { place(hit, c.tool === "sticker" ? stamp : null); return true; }
    press = raw;
    const count = job!.skin.P.length / 3;
    stroke = { id: raw.id, x: raw.x, y: raw.y, before: job!.skin.C.slice(), over: new Uint8Array(count), ids: [], cover: new Float32Array(count), path: [] };
    if (c.tool === "stretch") {
      const p = patchUnder(hit, 2);
      note(stroke, p.ids);
      stroke.grab = grab(job!.skin, p, p.radius / 2);
      stroke.hit = hit;
    } else {
      if (c.tool === "spray") palette.remember(c.colour);
      if (card) beginOnCard(stroke, c.tool === "spray" ? "spray" : "blend");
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
    } else if (c.tool === "spray" || c.tool === "blend") s.path.push([x, y]);
  }
  /** The dabs along the way the pointer came since the last frame: once a frame, however often the pointer says it moved. */
  function flush(): void {
    const s = stroke;
    if (!s || !s.path.length) return;
    const gap = Math.max(1.5, palette.choice.size * 0.3);
    for (const [x, y] of s.path.splice(0)) {
      const far = Math.hypot(x - s.x, y - s.y), steps = Math.min(30, Math.floor(far / gap));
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
        pointer = [raw.x, raw.y];
        palette.refresh();
        follow();
        return true;
      } else {
        if (!raw.mods.ctrl) ctrl = false;
        if (!ctrl) return false;
        palette.choice.size = Math.max(SIZE.least, Math.min(SIZE.most, palette.choice.size * Math.exp(-Math.max(-150, Math.min(150, px)) * 0.0015)));
      }
      pointer = [raw.x, raw.y];
      palette.refresh();
      follow();
      return true;
    }
    if (raw.kind === "key") {
      if (!raw.down || listOpen) return false;
      if (raw.mods.ctrl && (raw.key.toLowerCase() === "z" || raw.key.toLowerCase() === "y")) { step(raw.key.toLowerCase() === "y" || raw.mods.shift ? "redo" : "undo"); return true; }
      if (raw.key === "Delete" || raw.key === "Backspace") { discard(); return true; }
      return false;
    }
    if (raw.kind === "leave") { pointer = null; cursor(); return false; }
    if (raw.kind !== "down" && raw.kind !== "move" && raw.kind !== "up" && raw.kind !== "cancel") return false;
    if (drag && raw.id !== drag.id) { drag = null; if (press) host.gesture(press); press = null; return false; }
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
      if (drag) pullTo(raw.x, raw.y);
      else if (stroke) move(stroke, raw.x, raw.y);
      cursorSoon();
      if (resting !== null) later();
      return !!(stroke || drag);
    }
    if (drag) { drag = null; press = null; cursor(); return true; }
    if (!stroke) return false;
    finish(true);
    if (raw.device === "touch") pointer = null;
    cursor();
    return true;
  }
  const wrapped = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

  /** Done: what was painted is a step of the model, and the tool is put down. */
  function done(): boolean {
    commit();
    const command = made();
    if (command && !host.apply(command)) return false;
    // (the coat is what is on the screen already: it is not cut a second time)
    const s = job?.skin, answer = host.session().outcome.kernel;
    if (command?.type === "paintBody" && command.data && s && answer?.mesh) coated.set(command.ref, { shape: answer.mesh.vertices, data: command.data, coat: { vertices: s.P, normals: s.N, triangles: s.T, colors: s.C.slice() } });
    close();
    return true;
  }
  function close(): void {
    card?.brush.dispose(); card = null;
    if (resting !== null) clearTimeout(resting);
    resting = null; cancelAnimationFrame(asked); asked = 0; look = new Uint8Array(0);
    job = null; stroke = null; press = null; pointer = null; under = []; turning = false;
    palette.hide();
    host.show(null);
    host.ended();
    host.stale();
    host.redraw();
  }
  function cancel(): void {
    if (!job) return;
    commit();
    if (job.done.length && !confirm(LEAVE)) return;
    close();
  }

  const hand: Hand = {
    bar: () => ({ kind: "spray", label: NAME }),
    covers: true,
    stays: true,
    escape: () => palette.raise(false), // (Esc puts an open card away; painting is left by its own button)
    done,
    cancel,
    drop: () => { live = null; drag = null; setButton.style.display = "none"; handles.hide(); coated.clear(); cut = null; close(); },
    draft: () => made(),
    changed: () => !!job?.done.length || !!live,
    step,
    canStep: () => ({ undo: !!job?.done.length || !!live, redo: !!job?.undone.length }),
    busy: () => !!stroke || !!drag,
    input,
  };

  return {
    els: [...palette.els, setButton],
    open,
    hand,
    get active(): boolean { return !!job; },
    /** each frame: the view turned or zoomed, and the circle keeps its size on the screen */
    sync(): void {
      if (job && host.camera() !== seen) { seen = host.camera(); cursor(); net(); }
      // (a sticker or a cage still to be set is seen through, to set it by the body's own shape and not the picture's)
      const fade = !job ? 0 : live ? 0.4 : palette.choice.see ? 0.6 : 0;
      if (job && fade !== ghosted) { ghosted = fade; host.ghost(fade, BASE); host.redraw(); }
      coats();
    },
  };
}
