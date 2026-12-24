// What the page does with a pointer: the intents `view/input.ts` makes of the browser's events (a click, a drag, a grab, the ring) are turned into calls on the world view and on the controllers, in the order a press is offered to each (`in_1765`).
import type { createAutoHandles } from "../controllers/autohandles.ts";
import type { createBodyMove } from "../controllers/bodymovecontrol.ts";
import type { createBodySelect } from "../controllers/bodyselect.ts";
import type { createBoxSelect } from "../controllers/boxselect.ts";
import type { ClearanceControl } from "../controllers/clearancecontrol.ts";
import type { createGame } from "../view/game.ts";
import type { Intents } from "../view/input.ts";
import { menuItems } from "../interaction/menuitems.ts";
import type { Item } from "./pickwire.ts";
import type { Ranked } from "../interaction/candidates.ts";
import type { createMenu } from "../ui/menu.ts";
import type { createOperations } from "../controllers/operationcontrol.ts";
import type { createOrbControl } from "../controllers/orbcontrol.ts";
import type { Frame } from "../view/planes.ts";
import type { createSketch } from "../sketching/control.ts";
import type { createToolControl } from "../controllers/toolcontrol.ts";
import { scale } from "../geometry/vec.ts";
import * as view from "../view/view.ts";

export interface IntentParts {
  clear: ClearanceControl;
  sk: ReturnType<typeof createSketch>;
  ext: ReturnType<typeof createOperations>;
  bodies: ReturnType<typeof createBodySelect>;
  orbc: ReturnType<typeof createOrbControl>;
  tools: ReturnType<typeof createToolControl>;
  auto: ReturnType<typeof createAutoHandles>;
  box: ReturnType<typeof createBoxSelect>;
  bmove: ReturnType<typeof createBodyMove>;
  menu: ReturnType<typeof createMenu>;
  game: ReturnType<typeof createGame>;
  env(): view.Env;
  getView(): view.ViewState;
  setView(s: view.ViewState): void;
  setPointer(p: view.Pointer | null): void;
  /** the plane drawn on goes back to the world's: a view turned to a world plane leaves the one that was placed */
  clearPlaced(): void;
  planeNow(): { key: string; frame: Frame };
  shift(): boolean;
  wireframe(): boolean;
  candidatesAt(x: number, y: number): { list: Ranked<Item>[] };
  selectAt(x: number, y: number, shift: boolean, count: number): boolean;
  beginOnFace(x: number, y: number): boolean;
  endGame(): void;
  startGame(): void;
}

export function createIntents(p: IntentParts): Intents {
  const { clear, sk, ext, bodies, orbc, tools, auto, box, bmove, menu, game, env, getView, setView, setPointer, clearPlaced, planeNow, shift, wireframe, candidatesAt, selectAt, beginOnFace, endGame, startGame } = p;
  return {
    dragStart: (x, y) => {
      setView(view.startDrag(getView(), env(), x, y));
    },
    orbit: (dx, dy) => {
      setView(view.orbit(getView(), env(), dx, dy));
    },
    pan: (dx, dy) => {
      setView(view.pan(getView(), env(), dx, dy));
    },
    zoom: (factor, x, y) => {
      setView(view.zoom(getView(), env(), factor, x, y));
    },
    gesture: (dx, dy, factor, x, y) => {
      setView(view.gesture(getView(), env(), dx, dy, factor, x, y));
    },
    dragEnd: () => {
      setView(view.endDrag(getView()));
    },
    hover: (x, y) => {
      setPointer({ x, y });
      if (!game.on && !sk.active() && !ext.active()) {
        // the first of what is under the pointer is pointed at, whatever it is a part of (`interaction/candidates.ts`)
        const first = candidatesAt(x, y).list[0]?.item;
        sk.hoverFigure(first?.from === "sketch" ? first : null);
        bodies.setOver(first?.from === "body" ? first.hit : null);
      }
    },
    leave: () => {
      setPointer(null);
      bodies.leave();
      sk.leaveRegion();
    },
    click: (x, y, count) => {
      setPointer({ x, y });
      if (menu.isOpen()) {
        menu.close();
        return;
      }
      if (clear.isOpen()) return clear.click(x, y, shift() || tools.additive()); // (in the clearance tool a click picks faces, hidden ones too)
      // the orb being moved itself (orient, pulsing blue): a click on a surface, an edge or a corner puts it there
      if (orbc.orienting()) {
        const at = bodies.pointAt(x, y);
        if (at && orbc.place(at)) return;
      }
      // a click that did not move, with an operation open and taken (an arrow dragged, a number typed, a kind chosen) or opened by a tool, makes it if it is valid and puts it away if not, as a right click does (the old app's tap away from the handles, `MD-27`); a drag turns the view
      if ((ext.draft() || (ext.pulling() && tools.armed())) && (auto.finish() || tools.finish())) return;
      if (ext.click(x, y)) return;
      if (sk.drawStep() === 0 && sk.toolKind() !== "trim" && beginOnFace(x, y)) return;
      if (sk.click(x, y, count, shift() || tools.additive())) return;
      // a pane of a world plane with nothing in front of it: the view turns square to that plane at once (as the X, Y and Z buttons do), and what is selected stays selected (`in_1764`)
      if (!sk.active() && !candidatesAt(x, y).list.length) {
        const cur = getView(),
          next = view.click(cur, env(), x, y);
        if (next !== cur) {
          clearPlaced();
          setView(next);
          return;
        }
      }
      if (!sk.active() && selectAt(x, y, shift() || tools.additive(), count)) return; // (a tool is on: a click is a point of its figure)
      if (count === 2 && !sk.active()) {
        // two clicks on a flat sketch or the world's plane turn the view square to it (as the old app's)
        setView(view.lookAlong(getView(), env(), scale(planeNow().frame.normal, -1)));
        return;
      }
      const cur = getView(),
        next = view.click(cur, env(), x, y); // (a pane of a world plane: it is the sketch plane now)
      if (next !== cur) {
        clearPlaced();
        setView(next);
      }
    },
    grab: (x, y, shift) => {
      if (game.on || clear.isOpen()) return false;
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
      !shift && !game.on && !clear.isOpen() && !!bmove.target() && !ext.active() && orbc.freeMove() && bodies.wholeAt(x, y),
    carryStart: (x, y) => void orbc.grabFree(x, y),
    carryMove: (x, y) => orbc.grabMove(x, y),
    carryEnd: () => orbc.grabEnd(),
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
      setPointer({ x, y });
      if (clear.close()) return;
      if (auto.finish() || tools.finish()) return;
      menu.open(x, y, menuItems(wireframe()));
    }, // (a right click finishes what is armed or open: what is valid is kept, the rest thrown away, the tool put away; with none, it opens the ring)
    look: (dx, dy) => game.look(dx, dy),
    space: () => {
      if (game.on) endGame();
      else startGame();
    },
  };
}
