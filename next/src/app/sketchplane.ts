// The plane that is drawn on: one of the world's X, Y, Z planes, or one placed anywhere, or one that lies on a face of a body. The view is turned straight to it; the orb moves and turns the placed one; the planes on faces are remembered by the key the drawings are kept under.
import type { Axis } from "../view/camera.ts";
import { forward } from "../view/camera.ts";
import { faceAxes } from "../geometry/vec.ts";
import type { createBodySelect, Selection as BodySelection } from "../controllers/bodyselect.ts";
import type { Source } from "../interaction/operations.ts";
import { pickAt, pickRay } from "../interaction/pick.ts";
import type { createOperations } from "../controllers/operationcontrol.ts";
import type { createOrbControl } from "../controllers/orbcontrol.ts";
import { facingCamera, worldFrame, type Frame } from "../view/planes.ts";
import type { Scene } from "../view/scene.ts";
import type { createSelection } from "../controllers/selection.ts";
import { focusOf } from "../view/sense.ts";
import type { createSketch } from "../sketching/control.ts";
import { onPlane, type ToolKind } from "../sketching/plane.ts";
import type { createStudio } from "./studio.ts";
import { dot, scale, sub, type V3 } from "../geometry/vec.ts";
import * as view from "../view/view.ts";

/** the page's parts that are made after this one and used only when something happens (the plane is wanted by them while they are made) */
interface Late {
  sk: ReturnType<typeof createSketch>;
  orbc: ReturnType<typeof createOrbControl>;
  bodies: ReturnType<typeof createBodySelect>;
  ext: ReturnType<typeof createOperations>;
}

export function createSketchPlane(p: {
  view: { get(): view.ViewState; set(s: view.ViewState): void };
  env(): view.Env;
  cameraScene(): Scene;
  studio: ReturnType<typeof createStudio>;
  selection: ReturnType<typeof createSelection>;
  gameOn(): boolean;
  endGame(): void;
  record(label: string): void;
  late(): Late;
}) {
  const { env, cameraScene, studio, selection, gameOn, endGame, record, late } = p;
  const get = p.view.get,
    set = p.view.set;
  /** the planes that lie on a face of a body, by the key the sketch controller keeps their drawings under; what a sketch on a face is made from stays with it, as long as the body it was drawn on is still in the recipe (`dec_sketch_on_face_follows_body`) */
  const facePlanes = new Map<string, { frame: Frame; source: Source }>();
  let placed: Frame | null = null,
    placedKey: string | null = null; // (`placedKey`: the plane lies on a face of a body: its key in `facePlanes`; it is not moved by the orb)
  const faceFacts = (body: string, id: string) =>
    studio
      .state()
      .snapshot.find((x) => x.id === body)
      ?.faces.find((f) => f.id === id) ?? null;
  const now = (): { key: string; frame: Frame } =>
    placed ? { key: placedKey ?? "placed", frame: placed } : { key: `world:${get().plane}`, frame: worldFrame(get().plane) };
  /** whether a body's surface under the pointer is nearer than a place on the sketch plane (a figure behind the surface is not there, as in the old app) */
  const bodyAhead = (at: V3, x: number, y: number): boolean => {
    const e = env(),
      c = get().c,
      hit = pickAt(studio.state().meshes, c, e.w, e.h, x, y),
      o = pickRay(c, e.w, e.h, x, y).o;
    return !!hit && Math.hypot(...sub(hit.point, o)) < Math.hypot(...sub(at, o)) - 0.01; // (a figure on the surface itself is on it, to a hundredth of a mm)
  };
  function clear(): void {
    placed = null;
    placedKey = null;
  }
  /** a sketch on a face: the plane is the face's (the engine's own frame of it), the view turns straight to it */
  function onFace(sel: BodySelection): void {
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
    set(view.lookAlong(get(), env(), scale(n, -1)));
    record("Plane on a face");
  }
  return {
    facePlanes,
    faceFacts,
    bodyAhead,
    now,
    clear,
    onFace,
    /** the plane placed (not a world plane, and not one on a face), or none */
    placed: (): Frame | null => placed,
    placedKey: (): string | null => placedKey,
    /** the orb has moved or turned the placed plane */
    put(f: Frame): void {
      placed = { origin: f.origin, normal: f.normal, u: f.u };
    },
    /** what a sketch on a face is made from, while the body it was drawn on is in the recipe; once it is gone the sketch is a free drawing */
    liveSource(key: string): Source | null {
      const f = facePlanes.get(key);
      return f && studio.state().steps.some((x) => x.id === f.source.body) ? f.source : null;
    },
    /** after the planes on faces were put back (undo): the placed one that is no longer there is let go */
    dropIfGone(): void {
      if (placedKey && !facePlanes.has(placedKey)) clear();
    },
    lookAt(axis: Axis): void {
      if (gameOn()) endGame();
      clear();
      set(view.lookAt(get(), env(), axis));
    },
    /** a new plane placed anywhere, facing the camera: the view turns straight to it */
    add(): void {
      if (gameOn()) endGame();
      const e = env(),
        c = get().c;
      placed = facingCamera(c, focusOf(cameraScene(), c, e.w, e.h));
      placedKey = null;
      late().orbc.forget("sketch");
      set(view.lookAlong(get(), e, scale(placed.normal, -1))); // (a sketch is drawn looking straight at its plane, orthographic)
    },
    /** a sketch tool is armed and nothing is placed yet: a click on a flat face of a body that stands before the plane begins the sketch on that face (the old app's: the plane takes the drawing only where nothing else is under the pointer) */
    beginOnFace(x: number, y: number): boolean {
      const f = late().bodies.faceAt(x, y);
      if (!f) return false;
      const r = view.rayAt(get(), env(), x, y),
        q = onPlane(now().frame, r.o, r.d);
      if (q && !bodyAhead(q, x, y)) return false;
      if (faceFacts(f.body, f.face.id)?.type !== "PLANE") return false;
      onFace({ body: f.body, faces: [f.face], edges: [], vertices: [], whole: [], at: f.point });
      return true;
    },
    /** a drawing tool is chosen: the view is first turned straight to the plane drawn on */
    startTool(kind: ToolKind): void {
      late().ext.cancel();
      if (gameOn()) endGame();
      const s = get(),
        f = now().frame,
        straight = s.c.ortho !== null && !s.go && Math.abs(dot(forward(s.c), f.normal)) > 0.9999;
      if (!straight)
        set(
          placed
            ? view.lookAlong(s, env(), scale(f.normal, dot(sub(s.c.eye, f.origin), f.normal) >= 0 ? -1 : 1))
            : view.lookAt(s, env(), s.plane),
        );
      late().sk.start(kind);
    },
  };
}
