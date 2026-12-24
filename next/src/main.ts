// The controller: it turns what the page and the browser report (intents, keys, time) into calls on the world view's pure functions (view.ts),
// keeps the state they return, and tells the drawing and the page what to show.
// Everything about how the view behaves is in view.ts; what is here is the wiring, and the few things only the browser can do (the pointer
// lock, the ring that marks game mode). On top of the world and camera: the right-click ring, one sketch plane placed anywhere, and the mover orb on it.
import { createBadge } from "./ui/badgedraw.ts";
import { createBodyMove } from "./controllers/bodymovecontrol.ts";
import { createAutoHandles } from "./controllers/autohandles.ts";
import { createBodyOps } from "./controllers/bodyops.ts";
import type { Mark } from "./controllers/bodyselect.ts";
import { createBodySelect } from "./controllers/bodyselect.ts";
import { createBoxSelect } from "./controllers/boxselect.ts";
import { visibleFrom } from "./interaction/pick.ts";
import { project, type Axis, type Viewport } from "./view/camera.ts";
import * as dev from "./app/dev.ts";
import { installDevHooks } from "./app/devhooks.ts";
import { flushPull, planesOf, type PlaneRef } from "./engine/steps/flush.ts";
import { createFileMenu } from "./app/filemenu.ts";
import { createGame } from "./view/game.ts";
import { createLadder } from "./app/ladderwire.ts";
import { bodyKey } from "./render/levels.ts";
import { createInfoBar } from "./ui/infobardraw.ts";
import { attach } from "./view/input.ts";
import type { App } from "./app/docstate.ts";
import { createIntents } from "./app/intents.ts";
import { createLearn } from "./app/learnwire.ts";
import { createKeys } from "./app/keys.ts";
import { moreItems } from "./interaction/moremenu.ts";
import { createNotices } from "./interaction/notices.ts";
import { extrudeOp, loftOp, revolveOp, sweepOp } from "./interaction/operations.ts";
import { asideMm, spotBeside, wayAcross } from "./interaction/arrowspot.ts";
import { insideLoops } from "./interaction/extrude.ts";
import { editNumber, rowsOf } from "./interaction/steplist.ts";
import { Undo } from "./interaction/undo.ts";
import { SEE_THROUGH } from "./draw/looks.ts";
import { createMarkDraw } from "./sketching/markdraw.ts";
import { createMenu } from "./ui/menu.ts";
import { createMoreMenu } from "./ui/moremenu.ts";
import { createNoticeStack } from "./ui/notifydraw.ts";
import { createOperations } from "./controllers/operationcontrol.ts";
import { createPageNotices } from "./app/pagenotices.ts";
import { createPicking } from "./app/pickwire.ts";
import { createSketchPlane } from "./app/sketchplane.ts";
import { createOrbControl } from "./controllers/orbcontrol.ts";
import { vOf, worldFrame, type Frame } from "./view/planes.ts";
import { createSelection } from "./controllers/selection.ts";
import { gridLevel, gridLevelAt } from "./view/sense.ts";
import { to2, to3, type ToolKind } from "./sketching/plane.ts";
import { TOOLS } from "./interaction/toolspec.ts";
import { createSketch } from "./sketching/control.ts";
import { createStepList } from "./ui/steplistdraw.ts";
import { createStudio } from "./app/studio.ts";
import { createToolControl } from "./controllers/toolcontrol.ts";
import { createUi } from "./ui/pageparts.ts";
import { add, dot, scale, sub, unit, type V3 } from "./geometry/vec.ts";
import * as view from "./view/view.ts";
import { bodyThings, lookedAt, withMoved, type Scene } from "./view/scene.ts";
import type { BodyPick, RegionPick } from "./controllers/selection.ts";
import { createWorld } from "./draw/world.ts";
import { settings } from "./settings.ts";

const params = new URLSearchParams(location.search);
dev.tuneFromAddress(params);
const model = dev.sceneFromAddress(params);
const canvas = document.getElementById("view") as HTMLCanvasElement;
const ring = document.getElementById("ring")!;
const world = createWorld(canvas, model);
const game = createGame();

let s = view.initial(model);
let pointer: view.Pointer | null = null;
/** what the camera looks at: the stand-in things and a box for each body the engine made, made again only when the engine's bodies change (`view/scene.ts`) */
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
    const f = plane.now().frame;
    return { origin: f.origin, normal: f.normal };
  })(),
});

/** what the controllers are given of the camera: it, and the size of the screen */
const viewport = (): Viewport => {
  const e = env();
  return { cam: s.c, w: e.w, h: e.h };
};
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
const studio = createStudio();
const selection = createSelection(); // (the page's one selection: parts of a sketch, or what is picked on a body)
const plane = createSketchPlane({
  view: {
    get: () => s,
    set: (next) => {
      s = next;
    },
  },
  env,
  cameraScene,
  studio,
  selection,
  gameOn: () => game.on,
  endGame,
  record: (label) => record(label),
  late: () => ({ sk, orbc, bodies, ext }),
});
const orbc = createOrbControl({
  // the orb's subject: the body being moved (a task's draft), else the sketch plane placed (out of the way while a drawing tool is on)
  target: () => bmove.target() ?? ext.orbTarget() ?? (plane.placed() && !plane.placedKey() && !sk.active() ? { id: "sketch", frame: plane.placed()! } : null),
  set: (_id, f) => {
    if (bmove.on()) bmove.set(f);
    else if (ext.orbTarget()) ext.setFrame(f);
    else plane.put(f);
  },
  copy: () => null,
  view: viewport,
});

// ---- sketching: a tool is chosen from the ring and draws on the plane that is on, which the view is first turned straight to ----
// every sentence the page says goes through the notices (`dec_three_surfaces`): temporary ones report what happened, persistent ones belong to something going on
const notices = createNotices(),
  noticeStack = createNoticeStack(document.body),
  notify = notices.notify;
const say = (text: string, ms = 5000) => {
  notify(text, { ttl: ms });
};
const sk = createSketch(
  {
    selection,
    notify,
    startEdit: (id, initial) => markdraw.startEdit(id, initial) || infobar.startEdit(id, initial),
    editing: () => markdraw.editing() || infobar.editing(),
    view: viewport,
    planes: () => {
      const all = new Map<string, Frame>([0, 1, 2].map((a) => [`world:${a}`, worldFrame(a as Axis)] as const));
      for (const [k, v] of plane.facePlanes) all.set(k, v.frame);
      const placed = plane.placed();
      if (placed && !plane.placedKey()) all.set("placed", placed);
      return {
        all,
        on: plane.now().key,
        step: placed
          ? gridLevelAt(s.c, Math.abs(dot(sub(s.c.eye, placed.origin), placed.normal))).step
          : gridLevel(s.c, s.plane).step,
      };
    },
    ray: (x, y) => view.rayAt(s, env(), x, y),
    inFront: plane.bodyAhead,
  },
  (label, merge) => record(label, merge),
);

// ---- the engine's worker (the recipe and the bodies it makes) and the Extrude tool ----
let shown: readonly unknown[] = [];
studio.subscribe(() => {
  const m = studio.state().meshes;
  if (m !== shown) {
    shown = m;
    world.setBodies(m);
    bodies.reset();
  }
});
/** the extrude of a closed figure of a drawing: what the Extrude tool opens when the figure is clicked, and what a figure picked opens by itself (`controllers/autohandles.ts`) */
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
  return extrudeOp({ ...r, source: plane.liveSource(r.key), snap, at: base, current: () => studio.state().current });
};
/** the revolve of a closed figure: the orb is the axis, begun on the figure's left side along its plane's v axis (`dec_operation_drivers`) */
const revolveOfRegion = (r: Omit<NonNullable<ReturnType<typeof sk.regionAt>>, "click">) =>
  revolveOp({ ...r, current: () => studio.state().current, id: `revolve:${r.key}` });
/** the loft of a closed figure: the first shape of it, the others are added by the next clicks (`LoftOperation.withPick`) */
const loftOfRegion = (r: Omit<NonNullable<ReturnType<typeof sk.regionAt>>, "click">) =>
  loftOp([{ key: r.key, frame: r.frame, def: r.def, region: r.region }], { current: () => studio.state().current });
/** the sweep a click makes a part of: a click inside a closed figure is its shape, a click on a line or an arc of another drawing its path; the first of them opens it and the next is added (`SweepOperation.withPick`) */
const sweepOfClick = (x: number, y: number) => {
  const r = sk.regionAt(x, y),
    cur = { current: () => studio.state().current };
  if (r) return sweepOp({ key: r.key, frame: r.frame, def: r.def, region: r.region }, null, cur);
  const p = sk.pathAt(x, y);
  return p ? sweepOp(null, p, cur) : null;
};
const ext = createOperations({
  view: viewport,
  pick: (x, y, mode) => {
    const r = sk.regionAt(x, y);
    if (mode === "sweep") return sweepOfClick(x, y);
    return r ? (mode === "revolve" ? revolveOfRegion(r) : mode === "loft" ? loftOfRegion(r) : extrudeOfRegion(r, r.click)) : null;
  },
  recipe: () => studio.state().steps,
  busy: () => studio.state().busy,
  change: (steps, label) => {
    studio.change(steps);
    record(label ?? "Extrude");
    selection.clear(); // (the figure was picked to be made: it is a body now)
  },
  ask: (a, key) => studio.ask(a, key),
  preview: (steps) => studio.preview(steps),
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
  view: viewport,
  meshes: () => studio.state().meshes,
  say: (t) => notify(t, { kind: "info", ttl: 1500 }),
  square: (n) => {
    s = view.lookAlong(s, env(), scale(n, -1));
  },
  press: (id) => tools.arm(TOOLS.find((t) => t.arg === id)?.id ?? id), // (a bar button is the tool whose `arg` it is)
  selection,
});
// ---- the helper bar: the page has one, and it says what the sketch's selection or the body's pick offers (`in_1576`) ----
const badge = createBadge(document.body); // (the tool that is armed, following the pointer)
const freeBadge = createBadge(document.body); // (the orb's ball in free move: the pan arrows, over it)
const markdraw = createMarkDraw(document.body); // (the constraints and numbers standing on the parts of a sketch: `dec_marks_on_things`)
const infobar = createInfoBar(document.body); // (the one bar: what is so of the subject, and what could be added)
/** the face a pull is flush with, lit orange while it is (`controllers/operationcontrol.ts` `tie`) */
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
/** the flat faces of the scene, as planes: what a pull can be flush with (`engine/steps/flush.ts`) */
const scenePlanes = (): PlaneRef[] => {
  const now = studio.state(),
    last = now.snapshot.find((x) => x.id === now.current);
  return last ? planesOf(last.faces) : [];
};
const bodyOps = createBodyOps({
  studio,
  faceFacts: plane.faceFacts,
  planes: scenePlanes,
  view: viewport,
  say: (t) => say(t),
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
/** what a pick shows by itself: a face its pull arrow, edges their round arrow, a whole body the mover orb (`controllers/autohandles.ts`) */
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
const { candidatesAt, selectAt } = createPicking({ bodies, sk, selection, say });
// ---- undo and redo of the drawings and the recipe together, and the step list with its numbers ----
const undo = new Undo<App>({ sketches: {}, steps: [], faces: new Map() });
function record(label: string, merge?: string) {
  undo.do({ sketches: sk.snapshot(), steps: studio.state().steps, faces: new Map(plane.facePlanes) }, label, merge);
}
function restore(a: App | null) {
  if (!a) return;
  ext.cancel();
  bmove.cancel();
  selection.clear();
  plane.facePlanes.clear();
  for (const [k, v] of a.faces) plane.facePlanes.set(k, v);
  plane.dropIfGone();
  sk.restore(a.sketches);
  if (a.steps !== studio.state().steps) studio.change([...a.steps]);
}
const list = createStepList(document.body, {
  edit(id, key, value) {
    const next = editNumber(studio.state().steps, id, key, value);
    if (next) {
      studio.change(next);
      record("Number", `s:${id}:${key}`);
      if (studio.state().steps.find((x) => x.id === id)?.kind === "sketch") learn.did("history.number");
    }
  },
});
// ---- the "..." menu: new, open, save, export ----
const files = createFileMenu({
  sk,
  studio,
  ext,
  facePlanes: plane.facePlanes,
  placedKey: plane.placedKey,
  gameOn: () => game.on,
  endGame,
  restore,
  record,
  notify,
  say,
});
const hasBody = () => studio.state().meshes.length > 0,
  hasModel = () => studio.state().steps.length > 0 || sk.hasDrawing();
const more = createMoreMenu(document.body, (id) => {
  if (id === "learn") learn.toggle();
  else void files.choose(id);
});
// ---- the tools, run the one way: the ring's items are the registry (`interaction/toolspec.ts`), a click arms one, a right click finishes it (`controllers/toolcontrol.ts`) ----
const tools = createToolControl({
  notify,
  selection,
  draw: (kind) => plane.startTool(kind as ToolKind),
  drawStep: () => sk.drawStep(),
  drawStop: () => sk.stop(),
  extrude: {
    start: (mode) => {
      while (sk.stop()) {
        /* the sketch tool is put away */
      }
      sk.dismissOffers();
      selection.clear();
      ext.start(mode);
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
  plane: plane.add,
  sketchFace: plane.onFace,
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
  view: viewport,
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
const ui = createUi(document.body, {
  look: (axis) => {
    plane.lookAt(axis);
    learn.did("plane.chosen");
  },
  reset,
  toggleWorld: () => {
    s = view.toggleWorld(s);
  },
});

// ---- the guide that teaches a new person the app (`dec_learn_guide`): what the page shows is read into facts each picture, the actions the person does finish its lessons ----
const learn = createLearn({
  host: document.body,
  viewport,
  view: () => s,
  notify,
  panes: () => ({ scale: view.gizmoScale(s), shown: !s.worldHidden && view.paneLevel(s.c) > settings.world.paneUsableLevel }),
  fills: () => sk.fills(),
  regionPicked: () => selection.region() !== null,
  arrow: () => ext.drawing(null)?.handles[0]?.points ?? null,
  meshes: () => studio.state().meshes,
  mover: () => orbc.drawing(null)?.handles ?? null,
  picked: () => {
    const b = selection.body();
    return { faces: b?.faces.length ?? 0, edges: b?.edges.length ?? 0 };
  },
  sketchStep: () => studio.state().steps.find((x) => x.kind === "sketch")?.id ?? null,
  facts: () => {
    const st = studio.state(),
      pick = selection.body();
    let circles = 0,
      faceCircles = 0;
    for (const [k, n] of Object.entries(sk.circlesByPlane())) {
      circles += n;
      if (k.startsWith("face:")) faceCircles += n;
    }
    return {
      ring: { open: menu.isOpen(), level: menu.level() },
      tool: tools.armed()?.id ?? null,
      circles,
      faceCircles,
      facePlanes: plane.facePlanes.size,
      region: selection.region() !== null,
      arrow: ext.drawing(null) !== null,
      pick: {
        whole: !!pick && !pick.faces.length && !pick.edges.length && !pick.vertices.length && pick.whole.length > 0,
        faces: pick?.faces.length ?? 0,
        edges: pick?.edges.length ?? 0,
      },
      steps: st.steps.map((x) => ({ id: x.id, kind: x.kind, ...(typeof x.params.mode === "string" ? { mode: x.params.mode } : {}) })),
      bodies: st.meshes.length,
      history: files.historyOpen(),
      busy: infobar.editing() || markdraw.editing(),
    };
  },
});
const keys = createKeys({ sk, ext, tools, auto, box, orbc, selection, infobar, menu, more, game, undo, restore, startGame, endGame, onUndo: (k) => learn.did(k === "undo" ? "undo.used" : "redo.used") });
attach(
  canvas,
  learn.tap(createIntents({
    sk,
    ext,
    bodies,
    orbc,
    tools,
    auto,
    box,
    bmove,
    menu,
    game,
    env,
    getView: () => s,
    setView: (next) => {
      s = next;
    },
    setPointer: (q) => {
      pointer = q;
    },
    clearPlaced: plane.clear,
    planeNow: plane.now,
    shift: keys.shift,
    wireframe: () => wireframe,
    candidatesAt,
    selectAt,
    beginOnFace: plane.beginOnFace,
    endGame,
    startGame,
  })),
  () => document.pointerLockElement === canvas,
);

document.addEventListener("pointerlockchange", () => {
  if (document.pointerLockElement !== canvas && game.on) endGame();
});

const ladder = createLadder({
  canvas,
  meshes: () => studio.state().meshes,
  view: () => ({ c: s.c, w: env().w, h: env().h }),
  selected: () => {
    const pick = selection.body();
    if (!pick) return new Set();
    const owners = [...pick.faces, ...pick.edges, ...pick.vertices].map((x) => x.body).concat(pick.whole);
    return new Set(owners.map((o) => bodyKey(pick.body, o || null)));
  },
});
const pageNotices = createPageNotices(notify, studio, ladder);
let last = performance.now();
function frame(now: number) {
  const placed = plane.placed(),
    placedKey = plane.placedKey();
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
    ghost: studio.state().preview ? null : ext.ghost(), // (the real answer from the preview worker stands in for the page-drawn ghost)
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
    lower: ladder.lower(now),
    preview: studio.state().preview,
    standIn: studio.state().standIn,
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
    const first = keys.takeTyped();
    if (first !== null && infobar.startEdit(ext.numberId(), first)) ext.typedBegun();
    markdraw.show(game.on ? [] : sk.marks(now), sk.handlers);
  }
  {
    const st = studio.state();
    list.show({ rows: files.historyOpen() ? rowsOf(st.steps, st.snapshot) : [] });
  }
  more.show(moreItems({ hasModel: hasModel(), hasBody: hasBody(), history: files.historyOpen(), learn: learn.on() }));
  sk.frame(now);
  tools.update(now);
  pageNotices.sync(now);
  ladder.frame(now);
  noticeStack.show(notices.visible(now));
  learn.frame(now);
  ui.update(view.pageState(s, e));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

installDevHooks({
  sk,
  ext,
  studio,
  tools,
  bodies,
  selection,
  box,
  undo,
  bmove,
  orbc,
  game,
  model,
  world,
  candidatesAt,
  ladder,
  chooseMore: files.choose,
  record,
  restore,
  documentNow: files.documentNow,
  facePlanes: plane.facePlanes,
  env,
  view: {
    get: () => s,
    set: (next) => {
      s = next;
    },
  },
  planeFrame: () => plane.now().frame,
  placed: plane.placed,
  pointer: () => pointer,
});
