// The controller: it turns what the page and the browser report (intents, keys, time) into calls on the world view's pure functions (view.ts),
// keeps the state they return, and tells the drawing and the page what to show.
// Everything about how the view behaves is in view.ts; what is here is the wiring, and the few things only the browser can do (the pointer
// lock, the ring that marks game mode). On top of the world and camera: the right-click ring, one sketch plane placed anywhere, and the mover orb on it.
import { createBadge } from "./badgedraw.ts";
import { createBodyMove } from "./bodymovecontrol.ts";
import { createAutoHandles } from "./autohandles.ts";
import { TYPED } from "./interaction/typing.ts";
import { createBodyOps } from "./bodyops.ts";
import type { Mark } from "./bodyselect.ts";
import { createBodySelect } from "./bodyselect.ts";
import { createBoxSelect } from "./boxselect.ts";
import { pickAt, pickRay, visibleFrom, type Hit as BodyHit } from "./interaction/pick.ts";
import { forward, project, type Axis } from "./camera.ts";
import * as dev from "./dev.ts";
import { flushPull, planesOf, type PlaneRef } from "./engine/flush.ts";
import type { SketchParams } from "./engine/sketch.ts";
import type { Step } from "./engine/steps.ts";
import { faceAxes } from "./engine/vec.ts";
import { chooseFile, download, fromBase64 } from "./filesdraw.ts";
import { createGame } from "./game.ts";
import { createInfoBar } from "./infobardraw.ts";
import { attach } from "./input.ts";
import { DocError, fromFile, toFile } from "./interaction/files.ts";
import { moreItems } from "./interaction/moremenu.ts";
import { createNotices } from "./interaction/notices.ts";
import { extrudeOp, type Source } from "./interaction/operations.ts";
import { asideMm, spotBeside, wayAcross } from "./interaction/arrowspot.ts";
import { chooseCandidate, orderCandidates, type Ranked } from "./interaction/candidates.ts";
import { insideLoops } from "./interaction/extrude.ts";
import { editNumber, rowsOf } from "./interaction/steplist.ts";
import { GROUPS, TOOLS } from "./interaction/toolspec.ts";
import { Undo } from "./interaction/undo.ts";
import { SEE_THROUGH } from "./looks.ts";
import { createMarkDraw } from "./markdraw.ts";
import { createMenu, type MenuItem } from "./menu.ts";
import { createMoreMenu } from "./moremenu.ts";
import { createNoticeStack } from "./notifydraw.ts";
import { createOperations } from "./operationcontrol.ts";
import { createOrbControl } from "./orbcontrol.ts";
import { facingCamera, vOf, worldFrame, type Frame } from "./planes.ts";
import { createSelection } from "./selection.ts";
import { focusOf, gridLevel, gridLevelAt } from "./sense.ts";
import { onPlane, to2, to3, type ToolKind } from "./sketch.ts";
import { createSketch, type SketchItem } from "./sketchcontrol.ts";
import { createStepList } from "./steplistdraw.ts";
import { createStudio } from "./studio.ts";
import { createToolControl } from "./toolcontrol.ts";
import { createUi } from "./ui.ts";
import { add, dot, scale, sub, unit, type V3 } from "./vec.ts";
import * as view from "./view.ts";
import { bodyThings, lookedAt, withMoved, type Scene } from "./scene.ts";
import type { BodyPick, RegionPick } from "./selection.ts";
import { createWorld } from "./world.ts";

const params = new URLSearchParams(location.search);
dev.tuneFromAddress(params);
const model = dev.sceneFromAddress(params);
const canvas = document.getElementById("view") as HTMLCanvasElement;
const ring = document.getElementById("ring")!;
const world = createWorld(canvas, model);
const game = createGame();

let s = view.initial(model);
let pointer: view.Pointer | null = null;
let typedFirst: string | null = null; // (the first digit of a number, to go to it once it is shown)
/** what the camera looks at: the stand-in things and a box for each body the engine made, made again only when the engine's bodies change (`scene.ts`) */
let looked: { standIns: readonly unknown[]; bodies: readonly unknown[]; scene: Scene } | null = null;
const cameraScene = (): Scene => {
  const bodies = studio.state().meshes;
  if (!looked || looked.standIns !== model.things || looked.bodies !== bodies)
    looked = { standIns: model.things, bodies, scene: lookedAt(model, bodyThings(bodies)) };
  const pv = bmove.preview();
  return withMoved(looked.scene, pv?.all ? pv : null); // (a body shown moved by the orb's draft is looked at where it is shown)
};
const env = (now = performance.now()): view.Env => ({
  model: cameraScene(),
  w: canvas.clientWidth || innerWidth,
  h: canvas.clientHeight || innerHeight,
  now,
  gameOn: game.on,
  hidden: (p) => !visibleFrom(studio.state().meshes, s.c, p),
  plane: (() => {
    const f = planeNow().frame;
    return { origin: f.origin, normal: f.normal };
  })(),
});

function endGame() {
  game.end();
  if (document.pointerLockElement) document.exitPointerLock();
  ring.style.display = "none";
}
/** Game mode on: the view is made fully perspective first if it is not, and the pointer is held at the middle of the view. */
function startGame() {
  s = view.startGame(s, env());
  game.start();
  Promise.resolve(canvas.requestPointerLock?.()).catch(lockRefused); // (newer browsers answer with a promise that fails; older ones fire `pointerlockerror`)
}
/** The browser would not hold the pointer (a second request right after Esc, say): game mode is given up, not left on with a mouse that does nothing. */
function lockRefused() {
  if (game.on) endGame();
}
document.addEventListener("pointerlockerror", lockRefused);
function reset() {
  if (game.on) endGame();
  s = view.reset(s, env());
}

// ---- the sketch plane: the world's X, Y, Z planes, or one placed anywhere; the view turns straight to it, and the orb moves and turns the placed one ----
let placed: Frame | null = null,
  placedKey: string | null = null; // (`placedKey`: the plane lies on a face of a body: its key in `facePlanes`; it is not moved by the orb)
function lookAt(axis: Axis) {
  if (game.on) endGame();
  placed = null;
  placedKey = null;
  s = view.lookAt(s, env(), axis);
}
function addSketchPlane() {
  if (game.on) endGame();
  const e = env();
  placed = facingCamera(s.c, focusOf(cameraScene(), s.c, e.w, e.h));
  placedKey = null;
  orbc.forget("sketch");
  s = view.lookAlong(s, e, scale(placed.normal, -1)); // (a sketch is drawn looking straight at its plane, orthographic)
}
const planeNow = () =>
  placed ? { key: placedKey ?? "placed", frame: placed } : { key: `world:${s.plane}`, frame: worldFrame(s.plane) };
const orbc = createOrbControl({
  // the orb's subject: the body being moved (a task's draft), else the sketch plane placed (out of the way while a drawing tool is on)
  target: () => bmove.target() ?? (placed && !placedKey && !sk.active() ? { id: "sketch", frame: placed } : null),
  set: (_id, f) => {
    if (bmove.on()) bmove.set(f);
    else placed = { origin: f.origin, normal: f.normal, u: f.u };
  },
  copy: () => null,
  view: () => {
    const e = env();
    return { cam: s.c, w: e.w, h: e.h };
  },
});

// ---- sketching: a tool is chosen from the ring and draws on the plane that is on, which the view is first turned straight to ----
// every sentence the page says goes through the notices (`dec_three_surfaces`): temporary ones report what happened, persistent ones belong to something going on
const notices = createNotices(),
  noticeStack = createNoticeStack(document.body),
  notify = notices.notify;
const selection = createSelection(); // (the page's one selection: parts of a sketch, or what is picked on a body)
/** whether a body's surface under the pointer is nearer than a place on the sketch plane (a figure behind the surface is not there, as in the old app) */
const bodyAhead = (at: V3, x: number, y: number): boolean => {
  const e = env(),
    hit = pickAt(studio.state().meshes, s.c, e.w, e.h, x, y),
    o = pickRay(s.c, e.w, e.h, x, y).o;
  return !!hit && Math.hypot(...sub(hit.point, o)) < Math.hypot(...sub(at, o)) - 0.01; // (a figure on the surface itself is on it, to a hundredth of a mm)
};
const sk = createSketch(
  {
    selection,
    notify,
    startEdit: (id, initial) => markdraw.startEdit(id, initial) || infobar.startEdit(id, initial),
    editing: () => markdraw.editing() || infobar.editing(),
    view: () => {
      const e = env();
      return { cam: s.c, w: e.w, h: e.h };
    },
    planes: () => {
      const all = new Map<string, Frame>([0, 1, 2].map((a) => [`world:${a}`, worldFrame(a as Axis)] as const));
      for (const [k, v] of facePlanes) all.set(k, v.frame);
      if (placed && !placedKey) all.set("placed", placed);
      return {
        all,
        on: planeNow().key,
        step: placed
          ? gridLevelAt(s.c, Math.abs(dot(sub(s.c.eye, placed.origin), placed.normal))).step
          : gridLevel(s.c, s.plane).step,
      };
    },
    ray: (x, y) => view.rayAt(s, env(), x, y),
    inFront: bodyAhead,
  },
  (label, merge) => record(label, merge),
);

/** the planes that lie on a face of a body, by the key the sketch controller keeps their drawings under */
const facePlanes = new Map<string, { frame: Frame; source: Source }>();
/** what a sketch on a face is made from, as long as the body it was drawn on is still in the recipe: when the body is gone the sketch is a free drawing, as `dec_sketch_on_face_follows_body` says (an extrude of it must not name a step that is not there) */
/** what a file holds is what there is: no drawing with nothing in it, no plane on a face that nothing is drawn on (unless it is the one being drawn on) */
const documentNow = (): string => {
  const drawings = Object.fromEntries(Object.entries(sk.snapshot()).filter(([, v]) => v.points.length)),
    faces = Object.fromEntries([...facePlanes].filter(([k]) => drawings[k] || k === placedKey));
  return toFile({ steps: studio.state().steps, drawings, faces: faces as never });
};
const liveSource = (key: string): Source | null => {
  const f = facePlanes.get(key);
  return f && studio.state().steps.some((x) => x.id === f.source.body) ? f.source : null;
};
// ---- the engine's worker (the recipe and the bodies it makes) and the Extrude tool ----
const studio = createStudio();
let shown: readonly unknown[] = [];
studio.subscribe(() => {
  const m = studio.state().meshes;
  if (m !== shown) {
    shown = m;
    world.setBodies(m);
    bodies.reset();
  }
});
/** the extrude of a closed figure of a drawing: what the Extrude tool opens when the figure is clicked, and what a figure picked opens by itself (`autohandles.ts`) */
const extrudeOfRegion = (r: Omit<NonNullable<ReturnType<typeof sk.regionAt>>, "click">, click?: V3) => {
  // the arrow stands on the figure near where it was clicked: the one rule of `interaction/arrowspot.ts`, as a face's does (`in_1738`)
  const e = env(),
    centre = to3(r.frame, r.region.centre),
    base = click
      ? spotBeside(click, wayAcross(s.c, r.frame.normal), asideMm(s.c, e.h, click), (p) =>
          insideLoops(r.region.loops, to2(r.frame, p)) ? p : click,
        )
      : centre,
    snap = (d: number, reach: number) => {
      const f = flushPull({ p: base, n: r.frame.normal }, scenePlanes(), d, reach);
      return f && { d: f.d, tie: f.to.face };
    };
  return extrudeOp({ ...r, source: liveSource(r.key), snap, at: base, current: () => studio.state().current });
};
const ext = createOperations({
  view: () => {
    const e = env();
    return { cam: s.c, w: e.w, h: e.h };
  },
  pick: (x, y) => {
    const r = sk.regionAt(x, y);
    return r ? extrudeOfRegion(r, r.click) : null;
  },
  recipe: () => studio.state().steps,
  busy: () => studio.state().busy,
  change: (steps) => {
    studio.change(steps);
    record("Extrude");
    selection.clear(); // (the figure was picked to be made: it is a body now)
  },
  ask: (a) => studio.ask(a),
  say: (t) => say(t),
  tilt: (f, c, size) => {
    const e = env(),
      v = vOf(f),
      n = f.normal,
      el = 0.9;
    s = view.lookObliqueAt(
      s,
      e,
      c,
      unit(add(scale(unit(add(scale(f.u, 0.4), scale(v, 0.8))), Math.cos(el)), scale(n, -Math.sin(el)))),
      Math.max(70, size * 3.2),
    );
  },
});
// ---- what is picked on the bodies (a face or edges), and what can be done with it ----
const bodies = createBodySelect({
  view: () => {
    const e = env();
    return { cam: s.c, w: e.w, h: e.h };
  },
  meshes: () => studio.state().meshes,
  say: (t) => notify(t, { kind: "info", ttl: 1500 }),
  square: (n) => {
    s = view.lookAlong(s, env(), scale(n, -1));
  },
  press: (id) =>
    tools.arm(
      (
        {
          "body:sketch": "sketch-face",
          "body:pull": "pull",
          "body:round": "round",
          "body:chamfer": "chamfer",
        } as Record<string, string>
      )[id] ?? id,
    ),
  selection,
});
// ---- the helper bar: the page has one, and it says what the sketch's selection or the body's pick offers (`in_1576`) ----
const badge = createBadge(document.body); // (the tool that is armed, following the pointer)
const freeBadge = createBadge(document.body); // (the orb's ball in free move: the pan arrows, over it)
const markdraw = createMarkDraw(document.body); // (the constraints and numbers standing on the parts of a sketch: `dec_marks_on_things`)
const infobar = createInfoBar(document.body); // (the one bar: what is so of the subject, and what could be added)
/** the engine's facts about a face of the body: where it faces (out of the body) */
const faceFacts = (body: string, id: string) =>
  studio
    .state()
    .snapshot.find((x) => x.id === body)
    ?.faces.find((f) => f.id === id) ?? null;
/** the face a pull is flush with, lit orange while it is (`operationcontrol.ts` `tie`) */
const tieMarks = (): Mark[] => {
  const id = ext.tie();
  if (!id) return [];
  for (const m of studio.state().meshes) {
    const f = m.faces.find((x) => x.id === id);
    if (f)
      return [{ body: m.id, faces: [{ start: f.start, count: f.count }], edges: [], corners: [], strength: "tie" }];
  }
  return [];
};
/** the flat faces of the scene, as planes: what a pull can be flush with (`engine/flush.ts`) */
const scenePlanes = (): PlaneRef[] => {
  const now = studio.state(),
    last = now.snapshot.find((x) => x.id === now.current);
  return last ? planesOf(last.faces) : [];
};
const bodyOps = createBodyOps({
  studio,
  faceFacts,
  planes: scenePlanes,
  view: () => {
    const e = env();
    return { cam: s.c, w: e.w, h: e.h };
  },
});
const bmove = createBodyMove({
  meshes: () => studio.state().meshes,
  recipe: () => studio.state().steps,
  busy: () => studio.state().busy,
  change: (steps) => {
    studio.change(steps);
    record("Move");
  },
  say: (t) => notify(t, { kind: "warn", ttl: 4000 }),
  forget: (id) => orbc.forget(id),
});
/** what a pick shows by itself: a face its pull arrow, edges their round arrow, a whole body the mover orb (`autohandles.ts`) */
const auto = createAutoHandles({
  pick: () => {
    const p = selection.get();
    return p && p.kind !== "sketch" ? p : null;
  },
  busy: () => sk.active() || tools.armed() !== null || ext.active() || bmove.on(),
  operation: (action, pick) => {
    if (action !== "region:extrude") return bodyOps.operationFor(action, pick as BodyPick);
    const p = pick as RegionPick,
      r = sk.regionIn(p.key, p.at);
    return Promise.resolve(r ? extrudeOfRegion(r, p.click) : null);
  },
  ready: () => !studio.state().busy,
  show: (op) => ext.open(op, true),
  drop: () => ext.drop(),
  draft: {
    on: () => ext.draft(),
    apply: () => {
      if (ext.valid()) ext.apply();
      else ext.cancel();
    },
    cancel: () => ext.cancel(),
  },
  mover: {
    start: (body, owners) => bmove.start(body, owners),
    on: () => bmove.on(),
    moved: () => bmove.moved(),
    commit: () => bmove.commit(),
    cancel: () => bmove.cancel(),
  },
});
// ---- what is under the pointer: ONE ordered list of everything that can be picked (`interaction/candidates.ts`), whatever it is a part of ----
type Item = SketchItem | { from: "body"; hit: BodyHit };
const candidatesAt = (x: number, y: number): { list: Ranked<Item>[]; hits: BodyHit[] } => {
  const hits = bodies.candidates(x, y);
  return {
    hits,
    list: orderCandidates<Item>([
      ...hits.map((hit): Ranked<Item> => ({
        rank: hit.kind === "vertex" ? 0 : hit.kind === "edge" ? 1 : 2,
        px: hit.kind === "face" ? 0 : (hit.near ?? 0),
        depth: hit.depth,
        item: { from: "body", hit },
      })),
      ...sk.candidates(x, y),
    ]),
  };
};
let cycleAt: { x: number; y: number; i: number } | null = null; // (where the last click was and which of what was under it it took: a click again on the same place takes the next, `MD-3`)
/** A click with no tool: what is picked is the first candidate, or the next after the one taken by the click before on the same place. A double or triple click is the bodies' (the first body candidate). Nothing under it: the pick is put away. Returns whether the click was used. */
const selectAt = (x: number, y: number, shift: boolean, count: number): boolean => {
  const { list, hits } = candidatesAt(x, y);
  if (!list.length) {
    cycleAt = null;
    return selection.clear();
  }
  let i = cycleAt?.i ?? 0;
  if (count === 1) {
    i = chooseCandidate(
      list.length,
      cycleAt && Math.hypot(x - cycleAt.x, y - cycleAt.y) < 4 ? cycleAt.i : null,
      cycleAt !== null && Math.hypot(x - cycleAt.x, y - cycleAt.y) < 4,
    );
    cycleAt = { x, y, i };
    if (list.length > 1) say(`${i + 1} of ${list.length} here`);
  }
  let item = list[Math.min(i, list.length - 1)]!.item;
  if (count >= 2) item = list.find((r) => r.item.from === "body")?.item ?? item;
  return item.from === "body" ? bodies.apply(item.hit, hits, shift, count) : sk.pickItem(item, shift);
};
/** a sketch tool is armed and nothing is placed yet: a click on a flat face of a body that stands before the plane begins the sketch on that face (the old app's: the plane takes the drawing only where nothing else is under the pointer) */
function beginOnFace(x: number, y: number): boolean {
  const f = bodies.faceAt(x, y);
  if (!f) return false;
  const r = view.rayAt(s, env(), x, y),
    q = onPlane(planeNow().frame, r.o, r.d);
  if (q && !bodyAhead(q, x, y)) return false;
  if (faceFacts(f.body, f.face.id)?.type !== "PLANE") return false;
  sketchOnFace({ body: f.body, faces: [f.face], edges: [], vertices: [], whole: [], at: f.point });
  return true;
}
/** a sketch on a face: the plane is the face's (the engine's own frame of it), the view turns straight to it */
function sketchOnFace(sel: import("./bodyselect.ts").Selection) {
  const f = sel.faces[0];
  if (!f) return;
  const ff = faceFacts(sel.body, f.id);
  if (!ff) return;
  const n = ff.ne as [number, number, number],
    fr: Frame = {
      origin: ff.ce as [number, number, number],
      normal: n,
      u: [...faceAxes(n).u] as [number, number, number],
    },
    key = `face:${f.id}`;
  facePlanes.set(key, { frame: fr, source: { face: f.ref, body: sel.body } });
  placed = fr;
  placedKey = key;
  selection.clear();
  s = view.lookAlong(s, env(), scale(n, -1));
  record("Plane on a face");
}
// ---- undo and redo of the drawings and the recipe together, and the step list with its numbers ----
interface App {
  sketches: Record<string, SketchParams>;
  steps: readonly Step[];
  faces: ReadonlyMap<string, { frame: Frame; source: Source }>;
}
const undo = new Undo<App>({ sketches: {}, steps: [], faces: new Map() });
function record(label: string, merge?: string) {
  undo.do({ sketches: sk.snapshot(), steps: studio.state().steps, faces: new Map(facePlanes) }, label, merge);
}
function restore(a: App | null) {
  if (!a) return;
  ext.cancel();
  bmove.cancel();
  selection.clear();
  facePlanes.clear();
  for (const [k, v] of a.faces) facePlanes.set(k, v);
  if (placedKey && !facePlanes.has(placedKey)) {
    placed = null;
    placedKey = null;
  }
  sk.restore(a.sketches);
  if (a.steps !== studio.state().steps) studio.change([...a.steps]);
}
const list = createStepList(document.body, {
  edit(id, key, value) {
    const next = editNumber(studio.state().steps, id, key, value);
    if (next) {
      studio.change(next);
      record("Number", `s:${id}:${key}`);
    }
  },
});
// ---- the "..." menu: new, open, save, export ----
const say = (text: string, ms = 5000) => {
  notify(text, { ttl: ms });
};
let historyOpen = false;
const hasBody = () => studio.state().meshes.length > 0,
  hasModel = () => studio.state().steps.length > 0 || sk.hasDrawing();
async function chooseMore(id: import("./interaction/moremenu.ts").MoreItem["id"]) {
  if (game.on) endGame();
  if (id === "history") {
    historyOpen = !historyOpen;
    return;
  }
  if (id === "new") {
    ext.cancel();
    restore({ sketches: {}, steps: [], faces: new Map() });
    record("New");
    say("A new model; undo brings the last one back");
  } else if (id === "save") {
    const text = documentNow();
    download("model.cad", text, "application/json");
    say("Saved as model.cad");
  } else if (id === "open") {
    const f = await chooseFile();
    if (!f) return;
    try {
      const { model, warnings } = fromFile(f.text);
      restore({ sketches: model.drawings, steps: model.steps, faces: new Map(Object.entries(model.faces) as never) });
      record("Open");
      say(warnings.length ? `Opened ${f.name}. ${warnings.join("; ")}` : `Opened ${f.name}`);
    } catch (x) {
      notify(
        x instanceof DocError ? `${f.name}: ${x.message}` : `${f.name} could not be opened: ${(x as Error).message}`,
        { kind: "error", ttl: 8000 },
      );
    }
  } else {
    const step = studio.state().meshes[0]?.id;
    if (!step) {
      say("There is no body yet: extrude something first");
      return;
    }
    const format = id === "export:step" ? "step" : "stl",
      r = await studio.ask({ what: "export", step, format });
    if (!r.ok) {
      notify(`The export did not work: ${r.why}`, { kind: "error", ttl: 8000 });
      return;
    }
    const d = r.data as { base64: string; bytes: number };
    download(`model.${format}`, fromBase64(d.base64), "application/octet-stream");
    say(`Exported model.${format} (${Math.round((d.bytes / 1024) * 10) / 10} kB)`);
  }
}
const more = createMoreMenu(document.body, (id) => {
  void chooseMore(id);
});
function startTool(kind: ToolKind) {
  ext.cancel();
  if (game.on) endGame();
  const f = planeNow().frame,
    straight = s.c.ortho !== null && !s.go && Math.abs(dot(forward(s.c), f.normal)) > 0.9999;
  if (!straight)
    s = placed
      ? view.lookAlong(s, env(), scale(f.normal, dot(sub(s.c.eye, f.origin), f.normal) >= 0 ? -1 : 1))
      : view.lookAt(s, env(), s.plane);
  sk.start(kind);
}

// ---- the tools, run the one way: the ring's items are the registry (`interaction/toolspec.ts`), a click arms one, a right click finishes it (`toolcontrol.ts`) ----
const tools = createToolControl({
  notify,
  selection,
  draw: (kind) => startTool(kind as ToolKind),
  drawStep: () => sk.drawStep(),
  drawStop: () => sk.stop(),
  extrude: {
    start: () => {
      while (sk.stop()) {
        /* the sketch tool is put away */
      }
      sk.dismissOffers();
      selection.clear();
      ext.start();
    },
    active: () => ext.active(),
    open: () => ext.pulling(),
    valid: () => ext.valid(),
    apply: () => ext.apply(),
    cancel: () => ext.cancel(),
    words: () => ext.words(),
    show: (op) => {
      while (sk.stop()) {
        /* the sketch tool is put away */
      }
      sk.dismissOffers();
      ext.open(op);
    },
  },
  mover: {
    start: (body, owners) => bmove.start(body, owners),
    on: () => bmove.on(),
    commit: () => bmove.commit(),
    cancel: () => bmove.cancel(),
  },
  plane: addSketchPlane,
  sketchFace: sketchOnFace,
  bodyOp: (action, pick) => bodyOps.operationFor(action, pick),
  selectedKinds: () => sk.selectedKinds(),
  relate: (rel) => sk.constrain(rel),
  orient: {
    on: () => orbc.orienting(),
    keep: () => {
      orbc.keep();
      return true;
    },
    cancel: () => orbc.cancel(),
  },
  endGame: () => {
    if (game.on) endGame();
  },
});
/** how every body is drawn: solid, or as a wireframe (the See-through look, `dec_body_look_and_feel`); the View section of the circle menu turns it */
let wireframe = false;
const box = createBoxSelect(document.body, {
  view: () => {
    const e = env();
    return { cam: s.c, w: e.w, h: e.h };
  },
  meshes: () => studio.state().meshes,
  selection,
  sketchParts: (box) => sk.boxParts(box),
  say: (t) => notify(t, { kind: "info", ttl: 2500 }),
});
const menu = createMenu(document.body, (id) => {
  if (id.startsWith("tool:")) tools.arm(id.slice(5));
  else if (id === "select:box") box.arm();
  else if (id.startsWith("select:")) bodies.selectAll(id.slice(7) as "faces" | "edges" | "vertices");
  else if (id === "view:wireframe") {
    wireframe = !wireframe;
    notify(wireframe ? "Wireframe view" : "Solid view", { ttl: 1500 });
  }
});
/** every tool, always shown and always chosen: by group, and the words in a tooltip (`dec_three_surfaces`) */
const menuItems = (): MenuItem[] => [
  ...GROUPS.map((g) => ({
    id: `group:${g.id}`,
    label: g.label,
    icon: g.icon,
    children: TOOLS.filter((t) => t.group === g.id).map((t) => ({ id: `tool:${t.id}`, label: t.label, icon: t.icon })),
  })),
  {
    id: "group:select",
    label: "Select",
    icon: "selectBox",
    children: [
      { id: "select:box", label: "Box select", icon: "selectBox" },
      { id: "select:faces", label: "All faces", icon: "pushpull" },
      { id: "select:edges", label: "All edges", icon: "line" },
      { id: "select:vertices", label: "All corners", icon: "coincident" },
    ],
  },
  {
    id: "group:view",
    label: "View",
    icon: "eye",
    children: [{ id: "view:wireframe", label: wireframe ? "Solid" : "Wireframe", icon: "wireframe" }],
  },
];

const ui = createUi(document.body, {
  look: lookAt,
  reset,
  toggleWorld: () => {
    s = view.toggleWorld(s);
  },
});

attach(
  canvas,
  {
    dragStart: (x, y) => {
      s = view.startDrag(s, env(), x, y);
    },
    orbit: (dx, dy) => {
      s = view.orbit(s, env(), dx, dy);
    },
    pan: (dx, dy) => {
      s = view.pan(s, env(), dx, dy);
    },
    zoom: (factor, x, y) => {
      s = view.zoom(s, env(), factor, x, y);
    },
    gesture: (dx, dy, factor, x, y) => {
      s = view.gesture(s, env(), dx, dy, factor, x, y);
    },
    dragEnd: () => {
      s = view.endDrag(s);
    },
    hover: (x, y) => {
      pointer = { x, y };
      if (!game.on && !sk.active() && !ext.active()) {
        // the first of what is under the pointer is pointed at, whatever it is a part of (`interaction/candidates.ts`)
        const first = candidatesAt(x, y).list[0]?.item;
        sk.hoverFigure(first?.from === "sketch" ? first : null);
        bodies.setOver(first?.from === "body" ? first.hit : null);
      }
    },
    leave: () => {
      pointer = null;
      bodies.leave();
      sk.leaveRegion();
    },
    click: (x, y, count) => {
      pointer = { x, y };
      if (menu.isOpen()) {
        menu.close();
        return;
      }
      // the orb being moved itself (orient, pulsing blue): a click on a surface, an edge or a corner puts it there
      if (orbc.orienting()) {
        const at = bodies.pointAt(x, y);
        if (at && orbc.place(at)) return;
      }
      // a click that did not move, with an operation open and taken (an arrow dragged, a number typed, a kind chosen) or opened by a tool, makes it if it is valid and puts it away if not, as a right click does (the old app's tap away from the handles, `MD-27`); a drag turns the view
      if ((ext.draft() || (ext.pulling() && tools.armed())) && (auto.finish() || tools.finish())) return;
      if (ext.click(x, y)) return;
      if (sk.drawStep() === 0 && beginOnFace(x, y)) return;
      if (sk.click(x, y, count, shiftHeld || tools.additive())) return;
      // a pane of a world plane with nothing in front of it: the view turns square to that plane at once (as the X, Y and Z buttons do), and what is selected stays selected (`in_1764`)
      if (!sk.active() && !candidatesAt(x, y).list.length) {
        const next = view.click(s, env(), x, y);
        if (next !== s) {
          placed = null;
          placedKey = null;
          s = next;
          return;
        }
      }
      if (!sk.active() && selectAt(x, y, shiftHeld || tools.additive(), count)) return; // (a tool is on: a click is a point of its figure)
      if (count === 2 && !sk.active()) {
        // two clicks on a flat sketch or the world's plane turn the view square to it (as the old app's)
        s = view.lookAlong(s, env(), scale(planeNow().frame.normal, -1));
        return;
      }
      const next = view.click(s, env(), x, y); // (a pane of a world plane: it is the sketch plane now)
      if (next !== s) {
        placed = null;
        placedKey = null;
        s = next;
      }
    },
    grab: (x, y, shift) => {
      if (game.on) return false;
      if (box.grab(x, y)) return true;
      if (ext.grab(x, y)) return true;
      if (ext.active()) return false;
      if (orbc.grab(x, y, shift, bodies.featureNear(x, y))) return true;
      // a part of a drawing that is the first of what is under the pointer may be dragged (`interaction/candidates.ts`)
      const first = sk.active() ? undefined : candidatesAt(x, y).list[0]?.item;
      return first?.from === "sketch" && sk.grab(first, x, y, shift || tools.additive());
    },
    // a press on a body picked whole is a click until it clearly drags (`interaction/gesture.ts`), then it carries them (the old app's grab); a click picks a part of them
    carries: (x, y, shift) =>
      !shift && !game.on && !!bmove.target() && !ext.active() && orbc.freeMove() && bodies.wholeAt(x, y),
    carryStart: (x, y) => void orbc.grabFree(x, y),
    carryMove: (x, y) => orbc.grabMove(x, y),
    carryEnd: () => orbc.grabEnd(),
    // a sketch tool is on: a left press, whatever follows it, is the sketch's and never turns the view (`in_1734`); it is ONE click, put down where it is let go: the first click begins the figure and the second ends it (`in_1738`: a press does not begin it and a release end it)
    sketching: () => !game.on && sk.active() && !menu.isOpen() && !more.isOpen(),
    sketchClick: (x, y, count) => {
      if (sk.drawStep() === 0 && sk.toolKind() !== "trim" && beginOnFace(x, y)) return;
      sk.click(x, y, count, shiftHeld || tools.additive());
    },
    boxStart: (x, y) => box.start(x, y),
    boxMove: (x, y) => box.move(x, y),
    boxEnd: (x, y) => box.end(x, y),
    grabMove: (x, y) => {
      box.move(x, y);
      ext.grabMove(x, y);
      orbc.grabMove(x, y);
      sk.grabMove(x, y);
    },
    grabEnd: (x, y) => {
      box.end(x, y);
      ext.grabEnd();
      orbc.grabEnd();
      sk.grabEnd();
    },
    menu: (x, y) => {
      pointer = { x, y };
      if (auto.finish() || tools.finish()) return;
      menu.open(x, y, menuItems());
    }, // (a right click finishes what is armed or open: what is valid is kept, the rest thrown away, the tool put away; with none, it opens the ring)
    look: (dx, dy) => game.look(dx, dy),
    space: () => {
      if (game.on) endGame();
      else startGame();
    },
  },
  () => document.pointerLockElement === canvas,
);

let shiftHeld = false;
addEventListener("keydown", (e) => {
  shiftHeld = e.shiftKey;
});
addEventListener("keyup", (e) => {
  shiftHeld = e.shiftKey;
});
addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === "KeyZ" || e.code === "KeyY")) {
    e.preventDefault();
    restore(e.code === "KeyY" || e.shiftKey ? undo.redo() : undo.undo());
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (infobar.editing() && (e.code === "ArrowUp" || e.code === "ArrowDown")) return; // (the arrows are the number box's while one is being typed)
  if (ext.key(e.code)) {
    e.preventDefault();
    return;
  }
  // digits with an arrow showing begin its number (`MD-32`): the key typed is the first of it, Enter sets it and makes the operation
  const digit = TYPED[e.code];
  if (digit !== undefined && ext.pulling() && !infobar.editing()) {
    if (infobar.startEdit("d", digit)) ext.typedBegun();
    else {
      ext.askNumber(); // (the number is not shown yet: it is, and the key goes to it in the next picture)
      typedFirst = digit;
    }
    e.preventDefault();
    return;
  }
  if (sk.key(e.code)) {
    e.preventDefault();
    return;
  } // (Delete, and D with something selected, are the sketch's before they are the game's)
  if (game.moves(e.code) && !game.on && !e.repeat) startGame(); // (W A S D turn the game on too, and the key that did it moves the eye)
  if (game.key(e.code, true)) return;
  if (orbc.orienting() && e.code === "Enter") {
    orbc.keep();
    return;
  }
  if (e.code === "Escape") {
    if (more.isOpen()) {
      more.close();
      return;
    }
    // Esc lets go one step at a time, the nearest first (the old app's `MD-85`): the ring, a box being drawn or waited for, what is armed or open, game mode, the selection
    if (menu.isOpen()) menu.close();
    else if (box.cancel() || tools.cancel() || auto.cancel()) return;
    else if (game.on) endGame();
    else if (!selection.clear()) orbc.release();
  }
});
addEventListener("keyup", (e) => {
  game.key(e.code, false);
});
document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement !== canvas && game.on) endGame();
});

/** the notices that belong to the state of the page, not to an event: the engine's problem, and "Making..." while it takes a moment */
let problem = { text: "", handle: null as ReturnType<typeof notify> | null },
  busySince = 0,
  making: ReturnType<typeof notify> | null = null;
function syncNotices(now: number) {
  const st = studio.state();
  if ((st.problem || "") !== problem.text) {
    problem.handle?.clear();
    problem = {
      text: st.problem || "",
      handle: st.problem ? notify(st.problem, { kind: "error", persistent: true }) : null,
    };
  }
  if (st.busy) {
    if (!busySince) busySince = now;
    if (!making && now - busySince > 300) making = notify("Making…", { persistent: true });
  } else {
    busySince = 0;
    making?.clear();
    making = null;
  }
}
let last = performance.now();
function frame(now: number) {
  auto.update();
  if (!infobar.editing()) ext.typedDone();
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  s = view.advance(s, env(now), dt);
  const g = game.tick(dt);
  if (game.on && view.flightReady(s)) s = view.fly(s, env(now), dt, g);
  ring.style.display = game.on ? "block" : "none";
  const e = env(now),
    d = view.drawing(s, e, pointer),
    orb = orbc.drawing(game.on ? null : pointer);
  canvas.style.cursor = orb?.hover ? "grab" : "";
  const regions = sk.litRegions(),
    bodyOrbs = bodies.orbs();
  world.render({
    ...d,
    disc: bodies.under() || regions.orb.hover ? null : d.disc, // (on a body or a figure the orb of its surface is the disc)
    ...(placed
      ? {
          grid: gridLevelAt(s.c, Math.abs(dot(sub(s.c.eye, placed.origin), placed.normal))),
          sketch: { origin: placed.origin, u: placed.u, v: vOf(placed), n: placed.normal },
        }
      : {}),
    orb: ext.drawing(game.on ? null : pointer) ?? orb,
    ghost: ext.ghost(),
    moved: bmove.preview(),
    marks: [...bodies.marks().filter((m) => !(m.whole && bmove.moved())), ...tieMarks()],
    regions: regions.lit,
    faceOrb: game.on
      ? undefined
      : { hover: regions.orb.hover ?? bodyOrbs.hover, spread: regions.orb.spread ?? bodyOrbs.spread },
    fills: sk.fills(),
    lines: sk.lines(game.on ? null : pointer),
    ...(wireframe || sk.active()
      ? {
          looks: Object.fromEntries(
            [...model.things.map((t) => t.id), ...(wireframe ? studio.state().meshes.map((m) => m.id) : [])].map(
              (id) => [id, SEE_THROUGH],
            ),
          ),
        }
      : {}),
    cut: placed && !placedKey ? { origin: placed.origin, n: placed.normal } : null, // (made once with the plane, from the side the camera looked from; it turns and moves with the plane, and does not change with the camera)
  });
  badge.show(tools.armed()?.icon ?? null, game.on ? null : pointer);
  {
    const ball = orb?.free ? orb.handles.find((hd) => hd.kind === "ball")?.points[0] : null,
      q = ball ? project(s.c, ball, e.w, e.h) : null;
    freeBadge.show(q ? "move4" : null, q ? { x: q.x - 27, y: q.y - 62 } : null); // (the badge stands 14 px right of and below the place it is given: it ends up centred over the ball)
  }
  {
    const sub = game.on ? null : (ext.subject() ?? bodies.subject(sk.active() || ext.active())),
      e = env();
    infobar.show(sub?.info ?? null, sub?.at ?? null, sub?.on ?? null, e.w, e.h);
    if (typedFirst !== null) {
      if (infobar.startEdit("d", typedFirst)) ext.typedBegun();
      typedFirst = null;
    }
    markdraw.show(game.on ? [] : sk.marks(now), sk.handlers);
  }
  {
    const st = studio.state();
    list.show({ rows: historyOpen ? rowsOf(st.steps, st.snapshot) : [] });
  }
  more.show(moreItems({ hasModel: hasModel(), hasBody: hasBody(), history: historyOpen }));
  sk.frame(now);
  tools.update(now);
  syncNotices(now);
  noticeStack.show(notices.visible(now));
  ui.update(view.pageState(s, e));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

Object.assign(window, {
  __sketch: sk,
  __ext: ext,
  __studio: studio,
  __startExtrude: () => tools.arm("extrude"),
  __bodies: bodies,
  __selection: selection,
  __box: box,
  __cands: (x: number, y: number) =>
    candidatesAt(x, y).list.map((c) => ({
      rank: c.rank,
      px: Math.round(c.px * 10) / 10,
      depth: c.depth,
      figure: !!c.figure,
      from: c.item.from,
      kind: c.item.from === "body" ? c.item.hit.kind : c.item.kind,
    })),
  __visible: (p: V3) => visibleFrom(studio.state().meshes, s.c, p),
  __more: chooseMore,
  __record: record,
  __undo: undo,
  __restore: restore,
  __proj3: (p: [number, number, number]) => {
    const e = env(),
      q = project(s.c, p, e.w, e.h);
    return [q.x, q.y];
  },
  __tool: (k: string) => tools.arm(k),
  __tools: tools,
  __facePlanes: () => [...facePlanes.entries()].map(([k, v]) => [k, v.source.body]),
  __doc: documentNow,
  __orb: () => orbc.drawing(null),
  __bmove: bmove,
  __px: (p: [number, number]) => {
    const e = env(),
      q = project(s.c, to3(planeNow().frame, p), e.w, e.h);
    return [q.x, q.y];
  },
}); // (for the dev checks in a page)
dev.install({
  planes: () => ({ sketch: placed, drawn: sk.debug(), ...orbc.debug() }),
  model,
  rebuild: world.rebuild,
  state: () => s,
  put: (next) => {
    s = next;
  },
  pointer: () => pointer,
  game,
  gizmoScale: () => view.gizmoScale(s),
});
