// What the dev checks in a real page read and call (`window.__x`) and what the dev panel is given (`app/dev.ts`): all of it is the page's own parts, handed over here so `main.ts` does not carry it.
import { project } from "../view/camera.ts";
import { settings } from "../settings.ts";
import * as dev from "./dev.ts";
import type { Frame } from "../view/planes.ts";
import type { ViewState } from "../view/view.ts";
import { visibleFrom } from "../interaction/pick.ts";
import type { createBodyMove } from "../controllers/bodymovecontrol.ts";
import type { createBodySelect } from "../controllers/bodyselect.ts";
import type { createBoxSelect } from "../controllers/boxselect.ts";
import type { createGame } from "../view/game.ts";
import type { createOperations } from "../controllers/operationcontrol.ts";
import type { createOrbControl } from "../controllers/orbcontrol.ts";
import type { createSelection } from "../controllers/selection.ts";
import type { createStudio } from "./studio.ts";
import type { createToolControl } from "../controllers/toolcontrol.ts";
import type { createSketch } from "../sketching/control.ts";
import type { Undo } from "../interaction/undo.ts";
import { to3 } from "../sketching/plane.ts";
import * as view from "../view/view.ts";
import type { V3 } from "../geometry/vec.ts";

/** the page's parts the hooks reach: the controllers as they are, and a few functions of the page */
export interface HookParts {
  sk: ReturnType<typeof createSketch>;
  ext: ReturnType<typeof createOperations>;
  studio: ReturnType<typeof createStudio>;
  tools: ReturnType<typeof createToolControl>;
  bodies: ReturnType<typeof createBodySelect>;
  selection: ReturnType<typeof createSelection>;
  box: ReturnType<typeof createBoxSelect>;
  undo: Undo<unknown>;
  bmove: ReturnType<typeof createBodyMove>;
  orbc: ReturnType<typeof createOrbControl>;
  game: ReturnType<typeof createGame>;
  model: Parameters<typeof dev.install>[0]["model"];
  world: { rebuild: () => void; levels: () => unknown };
  candidatesAt(x: number, y: number): { list: { rank: number; px: number; depth: number; figure?: unknown; item: { from: string; hit?: { kind: string }; kind?: string } }[] };
  chooseMore: unknown;
  record: unknown;
  ladder: { debug(): unknown };
  restore: unknown;
  documentNow(): string;
  facePlanes: ReadonlyMap<string, { frame: Frame; source: { body: string } }>;
  env(): { w: number; h: number };
  view: { get(): ViewState; set(s: ViewState): void };
  planeFrame(): Frame;
  placed(): Frame | null;
  pointer(): { x: number; y: number } | null;
}

export function installDevHooks(p: HookParts): void {
  const at = (point: V3): [number, number] => {
    const e = p.env(),
      q = project(p.view.get().c, point, e.w, e.h);
    return [q.x, q.y];
  };
  Object.assign(window, {
    __sketch: p.sk,
    __ext: p.ext,
    __studio: p.studio,
    __startExtrude: () => p.tools.arm("extrude"),
    __bodies: p.bodies,
    __ladder: p.ladder,
    __levels: p.world.levels,
    __settings: settings,
    __selection: p.selection,
    __box: p.box,
    __cands: (x: number, y: number) =>
      p.candidatesAt(x, y).list.map((c) => ({
        rank: c.rank,
        px: Math.round(c.px * 10) / 10,
        depth: c.depth,
        figure: !!c.figure,
        from: c.item.from,
        kind: c.item.from === "body" ? c.item.hit?.kind : c.item.kind,
      })),
    __visible: (v: V3) => visibleFrom(p.studio.state().meshes, p.view.get().c, v),
    __more: p.chooseMore,
    __record: p.record,
    __undo: p.undo,
    __restore: p.restore,
    __proj3: (v: [number, number, number]) => at(v),
    __tool: (k: string) => p.tools.arm(k),
    __tools: p.tools,
    __facePlanes: () => [...p.facePlanes.entries()].map(([k, v]) => [k, v.source.body]),
    __doc: p.documentNow,
    __orb: () => p.orbc.drawing(null),
    __bmove: p.bmove,
    __px: (v: [number, number]) => at(to3(p.planeFrame(), v)),
  }); // (for the dev checks in a page)
  dev.install({
    planes: () => ({ sketch: p.placed(), drawn: p.sk.debug(), ...p.orbc.debug() }),
    model: p.model,
    rebuild: p.world.rebuild,
    state: () => p.view.get(),
    put: (next: ViewState) => p.view.set(next),
    pointer: p.pointer,
    game: p.game,
    gizmoScale: () => view.gizmoScale(p.view.get()),
  });
}
