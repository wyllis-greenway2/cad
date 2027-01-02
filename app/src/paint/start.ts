// The spray paint tool (`dec_spray_paint`), all of it in this folder; its README says how to take it out. This file is the wiring: the tool in hand (`interaction/inhand.ts`), its pointer and keys, and what it shows.
import type { Hand } from "../interaction/inhand.ts";
import type { RawInput } from "../shared/input.ts";
import type { Scene } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import type { Session } from "../interaction/session.ts";
import type { Decal } from "../ui/view.ts";
import { sculptTarget } from "../interaction/sculpt.ts";
import { basis, projector, type Camera } from "../interaction/camera.ts";
import { webFiles } from "../platform/web-files.ts";
import { t } from "../shared/i18n.ts";
import { cageWarp, hitSkin, passesOf, patchAt, thrownOn, squareOn, reachOf, reliefOf, skinOf, suited, treeOf, type Hit, type Patch, type Rgb as Colour, type Stamp, type V3 } from "./compiler/skin.ts";
import { ROWS, age, blend, detailed, drawOut, fill, grab, heightFade, lay, paste, pickAt, put, reshape, remember, restore, same, texelsOf, topLight, type Grab, type Kept, type Stroke as Sprayed, type Texels } from "./compiler/texels.ts";
import { cardColours } from "./pincard.ts";
import { createHandles } from "./ui/handles.ts";
import { createMatcher } from "./ui/matcher.ts";
import { fitPoints, type Fit, type Pt } from "./compiler/match.ts";
import { packPaint, paintOnto } from "./compiler/keep.ts";
import type { Command } from "../operation/commands.ts";
import { onPress, textButton } from "../ui/look.ts";
import { SIZE, createPalette, type Effect } from "./ui/palette.ts";

export const PAINT_ID = "tool:paint";
/** A painted body as it is drawn: the shape, its triangles' dots of colour, and where each triangle's dots are and in how many steps (`compiler/texels.ts`). */
export interface Coat { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; colors: Uint8Array; at: Uint32Array; rows: number }
/** The brush's circle on the surface: where, which way it faces, how wide (mm), and the colour shown inside it. */
export interface Ring { at: V3; normal: V3; radius: number; width: number; fill: Colour; filled: number; soft: number }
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
  /** the paint in hand faded by this much, so the body's shape shows through it */
  /** a picture laid on the paint by the graphics card, the paint itself untouched */
  decal(d: Decal | null): void;
  /** the shadows glow through the paint */
  neon(on: boolean): void;
  ghost(amount: number, unpainted: readonly number[]): void;
  /** where the view stands on the page */
  origin(): [number, number];
  /** draw this in place of the model (`null`: the model again) */
  show(mesh: Coat | null): void;
  /** these triangles have other colours now */
  recolour(triangles: Iterable<number>, colors: Uint8Array): void;
  ring(ring: Ring | null): void;
  /** the app's wait sign with these words; the answer ends it */
  wait(label: string): () => void;
  listOpen(): boolean;
  /** a press that turned out to be the view's after all (a second finger came) */
  gesture(raw: RawInput): void;
  say(message: string): void;
  redraw(): void;
  /** more than the colours changed (Undo can now be pressed, a button came or went): the page is worked out again */
  stale(): void;
}

const MOST_PINS = 16; // (as many bends as the graphics card is told)
const BASE: [number, number, number] = [205, 204, 200];

/** A step of Undo: the triangles it changed, and their dots before and after. */
interface Change { triangles: number[]; before: Uint8Array[]; after: Uint8Array[] }
/** how much the steps of Undo may hold between them, bytes */
const UNDO_ROOM = 250e6;
interface Job { body: string; tex: Texels; done: Change[]; undone: Change[]; /** a step too old to undo was let go: there is paint to keep even with none left */ dropped: boolean; /** the mean length of a triangle's side, mm */ fine: number }
type Stroke = {
  id: number; x: number; y: number; paint: Sprayed; grab?: Grab;
  /** where the pointer has been since the last frame: painted together at the next */
  path: [number, number][];
};
/** A sticker just put down, or a piece of the paint held in a cage: it can still be moved, sized, turned and pulled, until it is set. */
interface Live {
  hit: Hit; right: V3; radius: number; angle: number; size: number; n: number; pull: Float32Array;
  patch: Patch; kept: Kept;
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
  /** A picture held for pinning, with its own pins: they stay when the tool is put down and taken up again. */
  interface Pinned {
    picture: HTMLCanvasElement; small: string;
    pairs: { on: Pt; hit: Hit }[];
    /** how far round the pins the picture goes on, out of how far apart they are */
    reach: number;
    opacity: number;
    /** what it last put on the paint, and the body its pins are on */
    set: Change | null; of: Texels["skin"] | null;
    /** it has been made paint at least once */
    used?: boolean;
  }
  /** pictures deleted, the latest last: Undo gives one back while nothing has been painted since */
  const binned: { one: Pinned; k: number; done: number }[] = [];
  const pictures: Pinned[] = [];
  let current = 0;
  /** the pin tool in hand: a picture's point or a spot of the body waiting for its partner, the number chosen, and how it was when taken up */
  let matching: { next: Pt | null; spot: Hit | null; sel: number; right: V3; was: { pairs: Pinned["pairs"]; reach: number; opacity: number } } | null = null;
  /** the current picture's paint, taken off while its pins may move */
  let lifted: { change: Change; inDone: boolean } | null = null;
  /** a number on the model under the pointer's press */
  let pin: { id: number; i: number; x: number; y: number; moved: boolean } | null = null;
  let redo = 0; // (dragged points are shown once a frame)
  /** a press on the model while matching: a spot if let go where it was, else the view turned */
  let mark: { id: number; x: number; y: number } | null = null;
  const entry = (): Pinned | null => pictures[current] ?? null;
  const matcher = createMatcher(document.body, {
    picked: (on) => {
      const e = entry();
      if (!matching || !e) return;
      if (matching.spot) { pair(on, matching.spot); matching.spot = null; } else matching.next = on;
      matching.sel = -1;
      preview();
    },
    moved: (i, on) => {
      const e = entry();
      if (!matching || !e) return;
      const one = e.pairs[i];
      if (one) one.on = on; else matching.next = on;
      previewSoon();
    },
    select: (i) => { if (matching) { matching.sel = i; preview(); } },
    remove: (i) => remove(i),
    choose: (k) => { if (!matching || k === current) return; settle(); current = k; takeUp(); library(); },
    add: () => void addPictures(),
    copy: () => copyPicture(),
    discard: () => discardPicture(current),
    opacity: (v) => { const e = entry(); if (e) { e.opacity = v; preview(); } },
    done: () => donePins(),
    cancel: () => { cancelPins(); cursor(); host.stale(); },
    area: (px) => { if (!ctrl || !matching) return false; resizePart(px); return true; },
  });
  /** A wheel's way as a size: fine steps, so that a sticker can be fitted. */
  const grown = (px: number): number => Math.exp(-Math.max(-150, Math.min(150, px)) * 0.0005);
  function resizePart(px: number): void {
    const e = entry();
    if (e) e.reach = Math.max(1.1, Math.min(12, e.reach * grown(px)));
    preview();
  }
  function pair(on: Pt, hit: Hit): void {
    const e = entry()!;
    if (e.pairs.length >= MOST_PINS) return host.say("Paint: that is as many pins as one picture takes"); // i18n:ok experimental paint tool
    e.pairs.push({ on, hit });
  }
  /** A number taken away, with both its ends. */
  function remove(i: number): void {
    const e = entry();
    if (!matching || !e || i < 0) return;
    if (i < e.pairs.length) e.pairs.splice(i, 1); else matching.next = matching.spot = null;
    matching.sel = -1;
    preview();
  }
  /** A picture added to those held (or found among them), and shown. */
  function hold(picture: HTMLCanvasElement): void {
    let k = pictures.findIndex((p) => p.picture === picture);
    if (k < 0) {
      const small = document.createElement("canvas"), m = 88 / Math.max(picture.width, picture.height);
      small.width = Math.max(1, Math.round(picture.width * m)); small.height = Math.max(1, Math.round(picture.height * m));
      small.getContext("2d")!.drawImage(picture, 0, 0, small.width, small.height);
      k = pictures.push({ picture, small: small.toDataURL(), pairs: [], reach: 1.6, opacity: 0.5, set: null, of: null }) - 1;
    }
    current = k;
  }
  /** the wheel is held down: the paint is all but taken away */
  let peeking = false;
  function startMatching(): void {
    if (!job) return;
    untry();
    palette.raise(false);
    const shown = palette.picture();
    if (!pictures.length && shown) hold(shown);
    matching = { next: null, spot: null, sel: -1, right: across(), was: { pairs: [], reach: 1.6, opacity: 0.5 } };
    takeUp();
  }
  /** The current picture is in hand: its pins come back, and what it had put on is taken off to be moved (when nothing was painted over it since). */
  function takeUp(): void {
    const m = matching!, e = entry(), x = job!.tex;
    m.next = m.spot = null; m.sel = -1;
    if (e) {
      if (e.of !== x.skin) { e.pairs = []; e.set = null; e.of = x.skin; } // (pins are spots of one body's surface)
      m.was = { pairs: e.pairs.map((p) => ({ ...p })), reach: e.reach, opacity: e.opacity };
      const set = e.set;
      if (set && set.triangles.every((t, i) => same(x, t, set.after[i]!))) {
        const at = job!.done.indexOf(set);
        if (at >= 0) job!.done.splice(at, 1);
        lifted = { change: set, inDone: at >= 0 };
        e.set = null;
        write(set.triangles, set.before);
      }
    }
    matcher.open({ picture: e?.picture ?? null, held: pictures.map((p) => p.small), now: current, opacity: e?.opacity ?? 0.5 });
    preview();
    host.stale();
  }
  /** The pins' picture is made paint: one step of Undo. */
  function settle(): void {
    const e = entry(), plan = planned(), m = matching, off = lifted;
    lifted = null; // (made afresh from the pins, or gone with them)
    host.decal(null);
    if (!job || !m || !e || !plan) return;
    // (pins only looked at, and paint since put over theirs: it is left so; taken back by Undo it is put on again)
    const set = e.set, was = m.was, as = (l: Pinned["pairs"]): string => JSON.stringify(l.map((p) => [p.on, p.hit.at]));
    if (!off && set && was.reach === e.reach && as(was.pairs) === as(e.pairs) && !set.triangles.every((t, i) => same(job!.tex, t, set.before[i]!))) return;
    untry();
    const { anchor, from, right, radius, wide, fit, circle } = plan;
    const patch = thrownOn(job.tex.skin, anchor, from, right, wide);
    const kept: Kept = new Map(), last = job.done[job.done.length - 1];
    // (the card's opacity is for seeing through while pinning: what goes on is whole)
    const stamp = cutOut(e.picture, circle);
    shown(paste(job.tex, kept, patch, stamp, 0, 1, palette.choice.soft, radius, fit.warp, 0, fit.zoom, cardColours(stamp, fit, palette.choice.soft)));
    push(kept);
    const made = job.done[job.done.length - 1];
    e.set = made && made !== last ? made : null;
    if (e.set) e.used = true;
    host.redraw();
  }
  /** Done: the picture goes on, and the tool is put down. */
  function finishPins(): void {
    if (!matching) return;
    settle(); endMatching();
    if (palette.choice.tool === "pin") { palette.choice.empty = true; palette.refresh(); }
  }
  /** The card's Done: the words first, on the screen (the picture stays as previewed until the paint is under it), then the work. */
  function donePins(): void {
    const m = matching;
    if (!m) return;
    const end = host.wait("Painting the picture on"); // i18n:ok experimental paint tool
    requestAnimationFrame(() => setTimeout(() => { try { if (matching === m) { finishPins(); cursor(); host.stale(); } } finally { end(); } }, 0));
  }
  /** Cancel: the picture and its pins as they were when taken up. */
  function cancelPins(): void {
    const e = entry(), m = matching;
    if (!m) return;
    if (e) { e.pairs = m.was.pairs; e.reach = m.was.reach; e.opacity = m.was.opacity; }
    if (lifted && job) {
      write(lifted.change.triangles, lifted.change.after);
      if (lifted.inDone) job.done.push(lifted.change);
      if (e) e.set = lifted.change;
    }
    lifted = null;
    endMatching();
    palette.choice.empty = true; palette.refresh();
  }
  /** how strongly a sticker is shown before it is set, out of its own opacity */
  const faint = (): number => (peeking ? 0.08 : palette.choice.see ? 0.3 : palette.choice.placing);
  /** The paint faded as far as it is now to be: nearly gone while the wheel is held down, part way to see the shape. */
  function fadeNow(): void {
    // (pinning with the card's opacity at full shows it solid, a point waiting or the eye on; the wheel held down still looks through)
    const solid = !!matching && (entry()?.opacity ?? 0) >= 0.999;
    const fade = !job ? 0 : peeking ? 0.92 : solid ? 0 : matching?.next ? 0.8 : palette.choice.see ? 0.55 : 0;
    if (job && fade !== ghosted) { ghosted = fade; host.ghost(fade, BASE); host.redraw(); }
    if (job && palette.choice.neon !== neoned) { neoned = palette.choice.neon; host.neon(neoned); host.redraw(); }
  }
  /** What is not yet set is drawn afresh. */
  function again(): void { if (live) render(live); cursor(); }
  let tried: Kept = new Map(); // (the dots a sticker not yet put down is shown on: put back before anything else is done)
  let ghosted = 0; // (how far the paint is faded now)
  let neoned = false;
  let asked = 0; // (the cursor is worked out once a frame, however often the pointer says it moved)
  let resting: ReturnType<typeof setTimeout> | null = null;
  let ctrl = false, turning = false;
  let seen: Camera | null = null;
  /** the last body cut, for taking the tool up again at once */
  let cut: { shape: unknown; body: string; tex: Texels } | null = null;
  const coated = new Map<string, { shape: unknown; data: string; coat: Coat | null }>();

  const palette = createPalette(document.body, {
    effect: (which) => effect(which),
    changed: () => { follow(); host.stale(); }, // (the icon by the pointer may be another)
    detail: () => { if (!job) return; commit(); untry(); shown(detailed(job.tex, palette.choice.detail)); cursor(); },
    exit: () => { done(); },
    open: () => void addPictures(),
    look: (k) => { if (!pictures[k]) return; if (matching && k !== current) { settle(); current = k; takeUp(); } else current = k; library(); palette.view(); },
    discard: (k) => discardPicture(k),
    pin: () => pinPicture(),
    copied: (s) => { commit(); stamp = s; cursor(); host.stale(); },
  });
  addEventListener("blur", () => { ctrl = turning = peeking = false; });

  /** The pictures held, shown on the palette: its cards, and the button that pins the current one. */
  function library(): void { palette.setLibrary(pictures.map((p) => p.small), current, entry()?.picture ?? null); }
  /** The picture in hand goes to the card of pins. */
  function pinPicture(): void {
    const p = palette.picture();
    if (matching && entry()?.picture === p) return;
    commit();
    if (matching) settle();
    if (p && entry()?.picture !== p) hold(p);
    palette.choice.tool = "pin"; palette.choice.empty = false;
    if (matching) takeUp();
    palette.refresh(); follow(); host.stale();
  }
  /** Picture files, as many as are chosen, added to those held; the first of them is taken in hand. */
  async function addPictures(): Promise<void> {
    const files = await webFiles.pickMany("image/*");
    const read: HTMLCanvasElement[] = [];
    for (const file of files) {
      try {
        const bmp = await createImageBitmap(new Blob([file.bytes as BlobPart])), k = Math.min(1, 4096 / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas");
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
        read.push(c);
      } catch { host.say(t("This picture cannot be read.")); }
    }
    if (!read.length) return;
    const pinning = !!matching;
    if (pinning) settle();
    const before = pictures.length;
    for (const c of read) hold(c);
    current = before;
    if (pinning) takeUp();
    library();
    if (palette.choice.tool === "pick") palette.view(); // (to pick a colour it is opened full screen)
    else if (!pinning && job) pinPicture(); // (else it goes straight to the card of pins)
  }
  /** The current picture once more, as a layer of its own with no pins yet; what was pinned goes on first. */
  function copyPicture(): void {
    const e = entry();
    if (!matching || !e) return;
    settle();
    pictures.splice(current + 1, 0, { ...e, pairs: [], set: null, of: null, used: false });
    current++;
    takeUp(); library();
  }
  /** A picture let go of. What it has painted stays (Undo takes that back). */
  function discardPicture(k: number): void {
    const one = pictures[k];
    if (!one) return;
    if (one.used ? !confirm("This picture is on the model. Delete it? Its paint stays.") : one.pairs.length > 1 && !confirm("This picture has pins. Delete it?")) return; // i18n:ok experimental paint tool (one pinned but never set down has no paint to stay, `in_4151`)
    const inHand = !!matching && k === current;
    if (inHand) {
      host.decal(null);
      if (lifted && job) { // (its paint, taken off to move the pins, is put back)
        write(lifted.change.triangles, lifted.change.after);
        if (lifted.inDone) job.done.push(lifted.change);
        one.set = lifted.change;
      }
      lifted = null;
    }
    pictures.splice(k, 1);
    binned.push({ one, k, done: job?.done.length ?? 0 });
    if (k < current || current >= pictures.length) current = Math.max(0, current - 1);
    if (matching) {
      if (!pictures.length) { endMatching(); palette.choice.empty = true; palette.refresh(); }
      else if (inHand) takeUp();
      else matcher.open({ picture: entry()!.picture, held: pictures.map((p) => p.small), now: current, opacity: entry()!.opacity });
    }
    library(); cursor(); host.stale();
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
          if (corners) { const x = texelsOf(skinOf(answer.mesh.vertices, corners), BASE); if (paintOnto(x, data)) coat = coatOf(x, x.C); }
          coated.set(key, (had = { shape: answer.mesh.vertices, data, coat }));
        }
        if (had.coat) list.push({ ...had.coat, picked: picked.has(key as Ref) });
      }
    }
    host.coats(list, BASE);
  }
  const coatOf = (x: Texels, colors: Uint8Array): Coat => ({ vertices: x.skin.P, normals: x.skin.N, triangles: x.skin.T, colors, at: x.at, rows: ROWS });
  /** These triangles have other dots now (or more of them). */
  function shown(triangles: Iterable<number>): void {
    const moved = job!.tex.moved;
    host.recolour(moved.size ? new Set([...triangles, ...moved]) : triangles, job!.tex.C);
    moved.clear();
  }
  /** What was only being shown is taken off again. */
  function untry(): void {
    if (!tried.size) return;
    shown(restore(job!.tex, tried));
    tried = new Map();
  }
  /** The step that keeps what is painted now, or null when nothing differs from what the tool was opened with. */
  function made(): Command | null {
    if (!job || (!job.done.length && !job.dropped && !live && !lifted)) return null;
    untry();
    if (live) shown(restore(job.tex, live.kept)); // (what is not yet set is not kept)
    if (lifted) write(lifted.change.triangles, lifted.change.after); // (paint taken off only to move its pins is still the model's)
    const data = packPaint(job.tex, BASE);
    if (lifted) write(lifted.change.triangles, lifted.change.before);
    if (live) render(live);
    return { type: "paintBody", ref: keyOf(job.body), data };
  }

  let opening = false;
  /** Take the tool up. A large mesh takes a while to make ready: that is said first, and the work starts once the words are on the screen. `then` runs when the tool is in hand. */
  function open(then: () => void): void {
    if (opening) return;
    opening = true;
    const end = host.wait("Preparing paint"); // i18n:ok experimental paint tool
    requestAnimationFrame(() => setTimeout(() => { try { enter(); if (job) then(); } finally { opening = false; end(); } }, 0));
  }
  function enter(): void {
    const answer = host.session().outcome.kernel;
    if (!answer?.mesh || answer.stale) return host.say("Paint: wait for the model to be worked out, then try again"); // i18n:ok experimental paint tool
    const target = sculptTarget(host.scene(), host.selection());
    if (!target.ok) return host.say(t(target.why));
    const list = trianglesOf(target.body);
    if (!list) return host.say("Paint: this body has no surface to paint"); // i18n:ok experimental paint tool
    const had = cut && cut.shape === answer.mesh.vertices && cut.body === target.body ? cut.tex : null;
    const tex = had ?? texelsOf(skinOf(answer.mesh.vertices, list), BASE);
    cut = { shape: answer.mesh.vertices, body: target.body, tex };
    if (had) new Uint32Array(tex.C.buffer).fill((BASE[2] << 16) | (BASE[1] << 8) | BASE[0]);
    detailed(tex, palette.choice.detail);
    const data = host.scene().bodyPaint?.[keyOf(target.body)];
    if (data && !paintOnto(tex, data)) host.say("The body has changed shape since it was painted: the paint starts afresh"); // i18n:ok experimental paint tool
    const { P, T } = tex.skin;
    let long = 0;
    for (let t = 0; t < T.length; t += 3) long += Math.hypot(P[3 * T[t]!]! - P[3 * T[t + 1]!]!, P[3 * T[t]! + 1]! - P[3 * T[t + 1]! + 1]!, P[3 * T[t]! + 2]! - P[3 * T[t + 1]! + 2]!);
    job = { body: target.body, tex, done: [], undone: [], dropped: false, fine: long / Math.max(1, T.length / 3) };
    host.coats([], BASE);
    tex.moved.clear();
    host.show(coatOf(tex, tex.C));
    tried = new Map(); seen = null; ghosted = 0; neoned = false;
    treeOf(tex.skin); // (made on the way in, with the rest of the entering, not at the first move of the pointer)
    palette.show();
    follow(); // (the pins' card comes up with its tool)
    host.say("Ctrl and scroll changes the brush size"); // i18n:ok experimental paint tool
  }

  /** The cursor, at the next frame. */
  function cursorSoon(): void { asked ||= requestAnimationFrame(() => { asked = 0; flush(); cursor(); }); }

  // ---------- painting from the shape ----------

  let relief: { skin: Texels["skin"]; of: Float32Array } | null = null;
  let mask: { key: string; skin: Texels["skin"]; of: Float32Array } | null = null;
  const shape = (): Float32Array => { const s = job!.tex.skin; if (relief?.skin !== s) relief = { skin: s, of: reliefOf(s) }; return relief.of; };
  /** What the brush may paint: null, everywhere. */
  function reach(): Float32Array | null {
    const c = palette.choice;
    if (!c.depth) return null;
    const key = `${c.depth} ${c.soft}`;
    if (mask?.key !== key || mask.skin !== job!.tex.skin) mask = { key, skin: job!.tex.skin, of: reachOf(shape(), c.depth, c.soft) };
    return mask.of;
  }
  /** Something done to the whole body at once, one step of Undo. */
  function effect(which: Effect): void {
    if (!job || stroke || drag) return;
    commit();
    untry();
    const x = job.tex, c = palette.choice, kept: Kept = new Map();
    let changed: number[];
    if (which === "fill") { changed = fill(x, kept, c.colour, c.strength, reach()); palette.remember(c.colour); }
    else if (which === "age") changed = age(x, kept, shape(), c.strength);
    else if (which === "light") changed = topLight(x, kept, c.strength);
    else changed = heightFade(x, kept, c.colour, palette.other(), c.strength);
    push(kept);
    shown(changed);
    cursor();
  }

  // ---------- the cursor, and what is about to be done ----------

  function rayAt(x: number, y: number): Hit | null {
    const { o, d } = projector(host.camera(), host.size().w, host.size().h).ray(x, y);
    return hitSkin(job!.tex.skin, o as V3, d as V3);
  }
  /** The brush's radius on the model at a point of it. */
  function radiusAt(at: V3): number {
    const pj = projector(host.camera(), host.size().w, host.size().h), side = basis(host.camera()).right;
    const a = pj.project(at), b = pj.project([at[0] + side[0], at[1] + side[1], at[2] + side[2]]);
    return Math.max(job!.fine / 32, palette.choice.size / Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]))); // (finer than the dots it would miss every one)
  }
  /** The surface round a spot laid flat, `radius` mm and the triangles that reach past it. */
  const laid = (hit: Hit, right: V3, radius: number): Patch => patchAt(job!.tex.skin, hit, right, radius + 2 * job!.tex.long);
  const across = (): V3 => basis(host.camera()).right as V3;

  /** The circle on the surface under the pointer; a sticker in hand and not yet put down is shown in it, and not painted. */
  function cursor(): void {
    if (!job) return;
    untry();
    const c = palette.choice, placing = !c.empty && c.tool === "sticker" && !!stamp;
    if (matching) { host.ring(null); return; } // (nothing of it follows the pointer: nothing is drawn again)
    const hit = !c.empty && pointer && !host.listOpen() ? rayAt(...pointer) : null;
    if (!hit) { host.ring(null); host.redraw(); return; }
    const radius = radiusAt(hit.at), skin = job.tex.skin, n = 3 * hit.corner;
    host.ring({ at: hit.at, normal: [skin.N[n]!, skin.N[n + 1]!, skin.N[n + 2]!], radius, width: radius * Math.max(0.03, Math.min(0.2, 2.5 / c.size)),
      fill: c.colour, filled: !stroke && !live && c.tool === "spray" && !c.depth ? Math.min(0.45, c.strength) : 0, soft: c.soft });
    if (placing && !stroke && !live) {
      shown(paste(job.tex, tried, laid(hit, across(), radius), onScreen(stamp!), c.angle, c.strength * faint(), c.soft, radius, undefined, radius / c.size));
    }
    host.redraw();
  }
  /** A sticker while it is only shown: no more of its pixels than the screen has under it (the whole of it goes on when it is set). */
  const onScreen = (s: Stamp): Stamp => suited(s, s.size / (2 * palette.choice.size));

  // ---------- what was just put down: moved, pulled, then set ----------

  /** The patch round the live one's spot, wide enough for a pull beyond its rim. */
  const spread = (hit: Hit, right: V3, radius: number): Patch => laid(hit, right, radius * 1.7);

  function render(l: Live, solid = false): void {
    const back = restore(job!.tex, l.kept), warp = cageWarp(l.n, l.pull);
    const changed = l.stamp ? paste(job!.tex, l.kept, l.patch, solid ? l.stamp : onScreen(l.stamp), l.angle, l.opacity * (solid ? 1 : faint()), l.soft, l.radius, warp, solid ? 0 : l.radius / palette.choice.size) : reshape(job!.tex, l.kept, l.held!, l.radius, warp);
    shown(new Set([...back, ...changed]));
    net();
    host.redraw();
  }
  function place(hit: Hit, sticker: Stamp | null): void {
    const c = palette.choice, right = across(), radius = radiusAt(hit.at), patch = spread(hit, right, radius);
    const n = sticker ? 4 : 5;
    live = { hit, right, radius, angle: c.angle, size: c.size, n, pull: new Float32Array(2 * n * n), patch, kept: new Map(), stamp: sticker, opacity: c.strength, soft: c.soft };
    if (!sticker) live.held = grab(job!.tex, patch, radius);
    setButton.style.display = "inline-flex";
    host.stale();
    render(live);
  }
  function rehome(l: Live, hit: Hit, radius: number): void {
    shown(restore(job!.tex, l.kept));
    l.hit = hit; l.radius = radius; l.patch = spread(hit, l.right, radius); l.kept = new Map();
    if (!l.stamp) l.held = grab(job!.tex, l.patch, radius);
    render(l);
  }
  /** Set: it is paint from now on, one step of Undo. */
  function commit(): void {
    const l = live;
    if (l?.stamp && job) render(l, true); // (full strength from now)
    live = null; drag = null;
    setButton.style.display = "none"; handles.hide();
    if (!l || !job) return;
    host.stale();
    push(l.kept);
  }
  function discard(): void {
    const l = live;
    if (!l || !job) return;
    shown(restore(job.tex, l.kept));
    live = null; drag = null;
    setButton.style.display = "none"; handles.hide();
    host.stale();
    cursor();
  }
  /** The palette was changed: what is still live follows its size, turn, opacity and edge; another tool sets it. */
  function follow(): void {
    const c = palette.choice, l = live, pinning = c.tool === "pin" && !c.empty;
    if (l) {
      if (c.empty || c.tool !== (l.stamp ? "sticker" : "cage")) commit();
      else if (l.stamp) {
        l.angle = c.angle; l.opacity = c.strength; l.soft = c.soft;
        const size = c.size / l.size;
        l.size = c.size;
        if (size !== 1) rehome(l, l.hit, l.radius * size); else render(l);
      }
    }
    if (matching && !pinning) { settle(); endMatching(); }
    else if (!matching && pinning) startMatching();
    else if (matching) preview();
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
    const i = 3 * p.ids[best]!, P = job!.tex.skin.P, at = projector(host.camera(), host.size().w, host.size().h).project([P[i]!, P[i + 1]!, P[i + 2]!]), o = host.origin();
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
    const P = job!.tex.skin.P, p = l.patch;
    let best = -1, near = (4 * job!.fine) ** 2;
    for (let n = 0; n < p.ids.length; n++) { const i = 3 * p.ids[n]!, d = (P[i]! - hit.at[0]) ** 2 + (P[i + 1]! - hit.at[1]) ** 2 + (P[i + 2]! - hit.at[2]) ** 2; if (d < near) { near = d; best = n; } }
    return best < 0 ? null : [p.x[best]! / l.radius, p.y[best]! / l.radius];
  }
  /** the pointer is at a point of the live one's net, which may stand beside the model */
  function nearNet(x: number, y: number): boolean {
    const l = live!, o = host.origin();
    for (let k = 0; k < l.n * l.n; k++) { const at = onPage(l, k); if (at && Math.hypot(at[0] - o[0] - x, at[1] - o[1] - y) < 14) return true; }
    return false;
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

  // ---------- matched points ----------

  /** The circle of the picture round the pins; in the card's measure, the picture's longer side from -1 to 1. */
  function circleOf(on: readonly Pt[], reach: number): { c: Pt; r: number } | null {
    if (on.length < 2) return null;
    const c: Pt = [on.reduce((v, p) => v + p[0], 0) / on.length, on.reduce((v, p) => v + p[1], 0) / on.length];
    return { c, r: Math.max(0.01, reach * Math.max(...on.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1])))) };
  }
  /** The picture in memory: a cut taken from the one on the graphics card brings the whole of it back every time. */
  let near: { of: HTMLCanvasElement; copy: HTMLCanvasElement } | null = null;
  function inMemory(of: HTMLCanvasElement): HTMLCanvasElement {
    if (near?.of !== of) {
      const copy = document.createElement("canvas");
      copy.width = of.width; copy.height = of.height;
      copy.getContext("2d", { willReadFrequently: true })!.drawImage(of, 0, 0);
      near = { of, copy };
    }
    return near.copy;
  }
  /** That circle cut out as a sticker is. */
  function cutOut(picture: HTMLCanvasElement, { c, r }: { c: Pt; r: number }): Stamp {
    const long = Math.max(picture.width, picture.height), side = r * long, size = Math.max(64, Math.min(1024, Math.round(side)));
    const out = document.createElement("canvas");
    out.width = out.height = size;
    const g = out.getContext("2d", { willReadFrequently: true })!;
    g.drawImage(inMemory(picture), picture.width / 2 + ((c[0] - r) * long) / 2, picture.height / 2 - ((c[1] + r) * long) / 2, side, side, 0, 0, size, size);
    return { size, data: g.getImageData(0, 0, size, size).data };
  }
  /** How the pins say the picture lies: thrown on to the body along the way their spots face. Null with fewer than two, or when they do not say. */
  function planned(): { anchor: Hit; from: V3; right: V3; radius: number; wide: number; fit: Fit; circle: { c: Pt; r: number } } | null {
    const e = entry(), m = matching;
    if (!job || !m || !e) return null;
    const pairs = e.pairs, circle = circleOf(pairs.map((p) => p.on), e.reach);
    if (!circle) return null;
    const inCut = pairs.map((p): Pt => [(p.on[0] - circle.c[0]) / circle.r, (p.on[1] - circle.c[1]) / circle.r]);
    const anchor = pairs[inCut.reduce((best, p, i) => (Math.hypot(...p) < Math.hypot(...inCut[best]!) ? i : best), 0)]!.hit;
    const { N } = job.tex.skin, from: V3 = [0, 0, 0];
    for (const p of pairs) for (let k = 0; k < 3; k++) from[k]! += N[3 * p.hit.corner + k]!;
    const { u, v } = squareOn(from, m.right);
    const flat = pairs.map((p): Pt => { const d = [0, 1, 2].map((k) => p.hit.at[k]! - anchor.at[k]!); return [d[0]! * u[0] + d[1]! * u[1] + d[2]! * u[2], d[0]! * v[0] + d[1]! * v[1] + d[2]! * v[2]]; });
    const gap = (a: readonly number[], b: readonly number[]): number => Math.hypot(...a.map((n, k) => n - b[k]!));
    const sizes = pairs.flatMap((_, i) => pairs.slice(0, i).map((__, j) => gap(flat[i]!, flat[j]!) / Math.max(0.02, gap(pairs[i]!.on, pairs[j]!.on)))).sort((a, b) => a - b);
    let radius = Math.max(job.fine, sizes[sizes.length >> 1]!);
    const fitted = (): Fit | null => fitPoints(flat.map((q) => [q[0] / radius, q[1] / radius]), inCut);
    let fit = fitted();
    if (fit) {
      const extent = Math.hypot(...fit.middle) + 1 / fit.zoom; // (how far out the picture's rim comes, in radii)
      if (extent > 1.2) { radius *= extent / 1.2; fit = fitted(); }
    }
    const wide = Math.max(1.6 * radius, 1.4 * Math.max(...flat.map((q) => Math.hypot(...q))));
    return fit ? { anchor, from, right: m.right, radius, wide, fit, circle } : null;
  }
  /** The card, the numbers and the picture on the body as the pins now have it. The paint is not touched: the graphics card lays it on. */
  function preview(): void {
    if (!job || !matching) return;
    const e = entry(), m = matching, plan = planned();
    matcher.update(e?.pairs.map((p) => p.on) ?? [], m.next, !!m.spot, e ? circleOf(e.pairs.map((p) => p.on), e.reach) : null, m.sel);
    spots();
    fadeNow();
    if (e && plan) {
      const { anchor, from, right, radius, fit, circle } = plan, { n, u, v } = squareOn(from, right), long = Math.max(e.picture.width, e.picture.height);
      host.decal({ picture: e.picture, at: anchor.at, u, v, n, radius, wide: fit.wide, opacity: e.opacity, soft: palette.choice.soft,
        part: [circle.c[0], circle.c[1], circle.r], half: [e.picture.width / long, e.picture.height / long], straight: fit.straight, bumps: fit.bumps });
    } else host.decal(null);
    host.redraw();
  }
  const previewSoon = (): void => { redo ||= requestAnimationFrame(() => { redo = 0; preview(); }); };
  /** The body's spots of the numbers, on the view: the pairs', and one still waiting. */
  function onView(): [number, number][] {
    if (!matching) return [];
    const view = projector(host.camera(), host.size().w, host.size().h);
    return [...(entry()?.pairs.map((p) => p.hit) ?? []), ...(matching.spot ? [matching.spot] : [])].map((hit) => { const at = view.project(hit.at); return [at[0], at[1]]; });
  }
  function spots(): void {
    if (!matching) return;
    const o = host.origin();
    matcher.spots(onView().map(([x, y]) => [x + o[0], y + o[1]]), !!matching.spot, matching.sel);
  }
  /** A press on the body while matching, let go where it was: a spot, paired with the picture's waiting point if there is one. */
  function spotAt(hit: Hit): void {
    const m = matching!;
    if (!entry()) return;
    if (m.next) { pair(m.next, hit); m.next = null; } else m.spot = hit;
    m.sel = -1;
    preview();
  }
  function endMatching(): void {
    if (matching) host.decal(null);
    matching = null; mark = null; pin = null; lifted = null;
    matcher.close();
  }

  // ---------- strokes ----------

  /** The kept copy of an unfinished painting is written in a pause, not after each stroke: on a large mesh writing it holds the page. */
  function later(): void {
    if (resting !== null) clearTimeout(resting);
    resting = setTimeout(() => { resting = null; if (job) host.painted(); }, 5000);
  }
  /** What was changed, as a step of Undo; nothing when it came to the same. */
  function push(kept: Kept): void {
    const x = job!.tex, triangles: number[] = [], before: Uint8Array[] = [], after: Uint8Array[] = [], unchanged: Kept = new Map();
    for (const [t, was] of kept) {
      if (same(x, t, was)) { unchanged.set(t, was); continue; }
      const now: Kept = new Map();
      remember(x, now, t);
      triangles.push(t); before.push(was); after.push(now.get(t)!);
    }
    if (unchanged.size) shown(restore(x, unchanged)); // (cut finer for nothing: as they were)
    if (!triangles.length) return;
    host.stale();
    job!.done.push({ triangles, before, after });
    const size = (c: Change): number => c.before.reduce((sum, b) => sum + b.length, 0) + c.after.reduce((sum, b) => sum + b.length, 0);
    let held = job!.done.reduce((sum, c) => sum + size(c), 0);
    while (job!.done.length > 1 && (job!.done.length > 100 || held > UNDO_ROOM)) { held -= size(job!.done.shift()!); job!.dropped = true; }
    job!.undone = [];
    later();
  }
  function write(triangles: readonly number[], from: readonly Uint8Array[]): void {
    triangles.forEach((t, i) => put(job!.tex, t, from[i]!));
    shown(triangles);
    host.redraw();
  }
  function dab(s: Stroke, x: number, y: number): void {
    const hit = rayAt(x, y), c = palette.choice;
    if (!hit) return;
    if (c.tool === "spray") shown(lay(job!.tex, s.paint, hit, radiusAt(hit.at), c.colour, c.strength, c.soft, c.build, reach()));
    else if (c.tool === "blend") shown(blend(job!.tex, s.paint.kept, hit, radiusAt(hit.at), c.strength, c.soft, passesOf(c.spread)));
  }
  function finish(keep: boolean): void {
    const s = stroke;
    if (s && keep) flush(); // (what the pointer passed since the last frame is painted too)
    stroke = null; press = null;
    if (!s || !job) return;
    if (keep) push(s.paint.kept);
    else { shown(restore(job.tex, s.paint.kept)); host.redraw(); }
  }
  /** A picture was deleted and nothing painted since: that is what Undo takes back. */
  const deletedLast = (): boolean => !!binned.length && binned[binned.length - 1]!.done === (job?.done.length ?? 0);
  function giveBack(): void {
    const { one, k } = binned.pop()!, at = Math.min(k, pictures.length);
    if (pictures.length && at <= current) current++;
    pictures.splice(at, 0, one);
    if (matching) matcher.open({ picture: entry()!.picture, held: pictures.map((p) => p.small), now: current, opacity: entry()!.opacity });
    library(); host.stale();
  }
  function step(which: "undo" | "redo"): void {
    if (!job || stroke || drag) return;
    if (live) { if (which === "undo") return discard(); commit(); } // (Undo takes away what is still live)
    if (which === "undo" && deletedLast()) return giveBack();
    untry();
    const change = (which === "undo" ? job.done : job.undone).pop();
    if (!change) return;
    (which === "undo" ? job.undone : job.done).push(change);
    write(change.triangles, which === "undo" ? change.before : change.after);
    host.stale();
    later();
    cursor();
  }

  function begin(raw: Extract<RawInput, { id: number }>): boolean {
    palette.raise(false); // (a press on the view puts an open card away)
    if (palette.choice.empty) return false;
    const hit = rayAt(raw.x, raw.y), c = palette.choice;
    if (live) {
      if (takeHold(raw.id, raw.x, raw.y)) { press = raw; return true; }
      if (!hit) return false; // (beside the model: the view turns, and it stays live)
      commit(); // (a press elsewhere sets it, and does what a press does)
      cursor();
    }
    if (!hit) return false; // (beside the model: the view turns)
    untry();
    if (c.tool === "pick" || raw.mods.alt) {
      palette.pickColour(pickAt(job!.tex, hit));
      if (c.tool === "pick") c.tool = "spray";
      palette.refresh();
      return true;
    }
    if (c.tool === "pin") { follow(); return false; }
    if (c.tool === "sticker" && !stamp) { host.say("Paint: first copy a sticker from a picture"); palette.raise(true); return true; } // i18n:ok experimental paint tool
    if (c.tool === "sticker" || c.tool === "cage") { place(hit, c.tool === "sticker" ? stamp : null); return true; }
    press = raw;
    stroke = { id: raw.id, x: raw.x, y: raw.y, paint: { kept: new Map(), cover: new Map() }, path: [] };
    if (c.tool === "stretch") {
      const radius = radiusAt(hit.at), p = laid(hit, across(), 2 * radius);
      stroke.grab = grab(job!.tex, p, radius);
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
      const P = job!.tex.skin.P, p = s.grab.patch;
      let best = -1, near = Infinity;
      for (let n = 0; n < p.ids.length; n++) { const i = 3 * p.ids[n]!, d = (P[i]! - now.at[0]) ** 2 + (P[i + 1]! - now.at[1]) ** 2 + (P[i + 2]! - now.at[2]) ** 2; if (d < near) { near = d; best = n; } }
      if (best < 0) return;
      const back = [...s.paint.kept.keys()];
      shown(new Set([...back, ...drawOut(job!.tex, s.paint.kept, s.grab, p.x[best]!, p.y[best]!)]));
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
    if (palette.viewing() && raw.kind === "key" && raw.key !== "Control" && raw.key !== "Meta" && !raw.mods.ctrl) { if (raw.down && raw.key === "Escape") palette.shutViewer(); return true; }
    // (Ctrl and the wheel size the circle; a trackpad's pinch also says Ctrl, with no key down, and goes on zooming)
    if (raw.kind === "key" && (raw.key === "Control" || raw.key === "Meta")) { ctrl = raw.down; return false; }
    if (raw.kind === "key" && raw.key.toLowerCase() === "r" && !raw.mods.ctrl) { turning = raw.down; return true; }
    if (raw.kind === "wheel") {
      if (listOpen || stroke || palette.choice.empty) return false;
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
        if (matching) { resizePart(px); return true; }
        palette.choice.size = Math.max(SIZE.least, Math.min(SIZE.most, palette.choice.size * grown(px)));
      }
      pointer = [raw.x, raw.y];
      palette.refresh();
      follow();
      return true;
    }
    if (raw.kind === "key") {
      if (!raw.down || listOpen) return false;
      if (raw.mods.ctrl && (raw.key.toLowerCase() === "z" || raw.key.toLowerCase() === "y")) { step(raw.key.toLowerCase() === "y" || raw.mods.shift ? "redo" : "undo"); return true; }
      if (raw.key === "Delete" || raw.key === "Backspace") { if (matching) remove(matching.sel >= 0 ? matching.sel : matching.next || matching.spot ? entry()?.pairs.length ?? 0 : -1); else discard(); return true; }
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
    // (the wheel pressed down all but takes the paint away, a sticker not yet set too, and the view still has it, to move by)
    const peek = raw.kind === "down" && raw.button === 1 ? true : raw.kind === "up" || raw.kind === "cancel" ? false : peeking;
    if (peek !== peeking) { peeking = peek; again(); fadeNow(); }
    if (matching && raw.kind === "down" && (raw.button === 0 || raw.button === 2)) {
      const i = onView().findIndex(([x, y]) => Math.hypot(x - raw.x, y - raw.y) < 14);
      if (i >= 0) {
        pin = { id: raw.id, i: raw.button === 2 ? -1 : i, x: raw.x, y: raw.y, moved: false };
        if (raw.button === 2) remove(i); // (a right click on a number takes it away, and does not put the tool down)
        return true;
      }
      if (raw.button === 0) mark = { id: raw.id, x: raw.x, y: raw.y }; // (the view has the press too: a drag turns it)
      return false;
    }
    if (matching && pin?.id === raw.id && raw.kind !== "down") {
      if (raw.kind !== "move") {
        if (pin.i >= 0 && !pin.moved && raw.kind === "up") { matching.sel = pin.i; preview(); }
        pin = null;
        return true;
      }
      if (pin.i < 0 || (!pin.moved && Math.hypot(raw.x - pin.x, raw.y - pin.y) <= 4)) return true;
      pin.moved = true;
      const hit = rayAt(raw.x, raw.y);
      if (hit) {
        const one = entry()?.pairs[pin.i];
        if (one) one.hit = hit; else matching.spot = hit;
        spots(); // (the number goes with the pointer; the picture follows at the next frame)
        previewSoon();
      }
      return true;
    }
    if (matching && raw.kind === "up" && mark?.id === raw.id) {
      const still = Math.hypot(raw.x - mark.x, raw.y - mark.y) <= 5, hit = still ? rayAt(raw.x, raw.y) : null;
      mark = null;
      if (hit) spotAt(hit);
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
    commit(); finishPins();
    const command = made();
    if (command && !host.apply(command)) return false;
    // (the coat is what is on the screen already: it is not cut a second time)
    const x = job?.tex, answer = host.session().outcome.kernel;
    if (command?.type === "paintBody" && command.data && x && answer?.mesh) coated.set(command.ref, { shape: answer.mesh.vertices, data: command.data, coat: { ...coatOf(x, x.C.slice()), at: x.at.slice() } });
    close();
    return true;
  }
  function close(): void {
    if (resting !== null) clearTimeout(resting);
    resting = null; cancelAnimationFrame(asked); asked = 0; tried = new Map();
    job = null; stroke = null; press = null; pointer = null; turning = peeking = false;
    endMatching();
    palette.hide();
    host.show(null);
    host.ended();
    host.stale();
    host.redraw();
  }
  function cancel(): void {
    if (!job) return;
    commit(); finishPins();
    if (job.done.length && !confirm(LEAVE)) return;
    close();
  }

  const hand: Hand = {
    bar: () => ({ kind: "spray", label: NAME }),
    covers: true,
    stays: true,
    held: {
      holding: () => !!job && !palette.choice.empty,
      icon: () => palette.icon(),
      over: (x, y) => !!matching || !!stroke || !!drag || palette.busy() || !!rayAt(x, y) || (!!live && nearNet(x, y)),
      putDown: () => { commit(); finishPins(); palette.choice.empty = true; palette.refresh(); cursor(); host.stale(); },
    },
    // (Esc puts an open card away, then the tool; painting is left by its own button)
    escape: () => { if (palette.raise(false)) return; if (matching) { cancelPins(); cursor(); host.stale(); return; } if (hand.held!.holding()) hand.held!.putDown(); },
    done,
    cancel,
    drop: () => { endMatching(); pictures.length = 0; binned.length = 0; current = 0; library(); live = null; drag = null; setButton.style.display = "none"; handles.hide(); coated.clear(); cut = null; close(); },
    draft: () => made(),
    changed: () => !!job?.done.length || !!live || !!lifted,
    step,
    canStep: () => ({ undo: !!job?.done.length || !!live || deletedLast(), redo: !!job?.undone.length }),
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
      if (job && host.camera() !== seen) { seen = host.camera(); cursor(); net(); spots(); }
      fadeNow();
      coats();
    },
  };
}
