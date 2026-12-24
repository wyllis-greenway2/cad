// The keyboard: Shift (held while a click is made, to add to what is picked), undo and redo, the digits that begin a number, and the keys of the sketch, the operation open, game mode and Esc, which lets go one step at a time, the nearest first.
import type { createAutoHandles } from "../controllers/autohandles.ts";
import type { createBoxSelect } from "../controllers/boxselect.ts";
import type { createGame } from "../view/game.ts";
import type { createInfoBar } from "../ui/infobardraw.ts";
import { TYPED } from "../interaction/typing.ts";
import type { createMenu } from "../ui/menu.ts";
import type { createMoreMenu } from "../ui/moremenu.ts";
import type { createOperations } from "../controllers/operationcontrol.ts";
import type { createOrbControl } from "../controllers/orbcontrol.ts";
import type { createSelection } from "../controllers/selection.ts";
import type { createSketch } from "../sketching/control.ts";
import type { createToolControl } from "../controllers/toolcontrol.ts";
import type { App } from "./docstate.ts";
import type { Undo } from "../interaction/undo.ts";

export interface KeyParts {
  sk: ReturnType<typeof createSketch>;
  ext: ReturnType<typeof createOperations>;
  tools: ReturnType<typeof createToolControl>;
  auto: ReturnType<typeof createAutoHandles>;
  box: ReturnType<typeof createBoxSelect>;
  orbc: ReturnType<typeof createOrbControl>;
  selection: ReturnType<typeof createSelection>;
  infobar: ReturnType<typeof createInfoBar>;
  menu: ReturnType<typeof createMenu>;
  more: ReturnType<typeof createMoreMenu>;
  game: ReturnType<typeof createGame>;
  undo: Undo<App>;
  restore(a: App | null): void;
  /** Ctrl+Z or Ctrl+Y took something back or brought it again (the guide waits for it) */
  onUndo?(kind: "undo" | "redo"): void;
  startGame(): void;
  endGame(): void;
}

export function createKeys(p: KeyParts) {
  const { sk, ext, tools, auto, box, orbc, selection, infobar, menu, more, game, undo, restore, startGame, endGame } = p;
  let shiftHeld = false;
  let typedFirst: string | null = null; // (the first digit of a number, to go to it once it is shown)
  addEventListener("keydown", (e) => {
    shiftHeld = e.shiftKey;
  });
  addEventListener("keyup", (e) => {
    shiftHeld = e.shiftKey;
  });
  addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && (e.code === "KeyZ" || e.code === "KeyY")) {
      e.preventDefault();
      const redo = e.code === "KeyY" || e.shiftKey,
        a = redo ? undo.redo() : undo.undo();
      restore(a);
      if (a) p.onUndo?.(redo ? "redo" : "undo");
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
      if (infobar.startEdit(ext.numberId(), digit)) ext.typedBegun();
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
  return {
    /** Shift is held */
    shift: (): boolean => shiftHeld,
    /** the digit that began a number, once, for the picture in which the number is shown */
    takeTyped(): string | null {
      const d = typedFirst;
      typedFirst = null;
      return d;
    },
  };
}
