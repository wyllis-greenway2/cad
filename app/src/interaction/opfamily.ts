// WHAT BELONGS TO AN OPERATION THAT IS OPEN, AND WHAT DOES NOT (`in_2004`, `in_2006`, `in_2007`): the one table. Every intent the page can send is in it, in one of three groups, and the compiler refuses
// an intent that is in none (the table is a `Record` over every intent's type), so a new control cannot be left undecided.
//   inside:  the operation's family. It never ends the operation: its helpers (the bubbles of constraints, the X Y Z mover's bubbles and parts, the kinds on a pill), looking round (turning, zooming, the
//            X Y Z views, Reset), what only the pointer being somewhere sends, and what the page sends by itself.
//   own:     it has its own meaning while an operation is open, and its handler sees to the operation: a click (on an arrow it takes it; anywhere else it keeps the operation and then acts), a drag, typing,
//            Enter, Esc and the pill's cross (give up: what the operation made is taken back), undo and redo, another tool or operation begun.
//   outside: everything else. The operation is ended and what it made is kept, as a click in the view does, and then the press does what it does: the lists, their rows and buttons, the ⋯ list, files.
import type { Intent } from "../shared/input.ts";

type Rule = "inside" | "own" | "outside";
const OP_RULE: Record<Intent["type"], Rule> = {
  // the pointer, and looking round
  hover: "inside", hoverEnd: "inside", tapAim: "inside", movePoint: "inside", hold: "inside", pickSet: "inside", holdFlash: "inside", holdHidden: "inside", learnRestart: "inside", learnHold: "inside",
  orbit: "inside", pan: "inside", zoom: "inside", walk: "inside", swivel: "inside", turn: "inside", look: "inside", standardView: "inside", resetView: "inside", home: "inside", fitAll: "inside",
  // the operation's helpers: its kinds and places, the bubbles of constraints, a refusal's way through, the box of a number
  loftKind: "inside", sweepPlace: "inside", orbRef: "inside", sizeKind: "inside", menuTurn: "inside", latch: "inside", relation: "inside", overrideRefusal: "inside", addReadOnly: "inside", moveMated: "inside", cancelWork: "inside", entry: "inside", fieldFocus: "inside", similarRule: "inside", repeatLink: "inside", repeatWhat: "inside",
  cut: "inside", sketchCut: "inside",
  // what the page sends by itself, and the bars of a preview or a motion
  buildNext: "inside", previewAt: "inside", previewClose: "inside",
  explodeReset: "inside", explodeApply: "inside", motionAt: "inside", motionPlay: "inside", motionKind: "inside", motionReverse: "inside", motionShowClash: "inside", motionSpeed: "inside", motionLink: "inside", motionRest: "inside", motionKeep: "inside", motionFix: "inside", motionClose: "inside", explodeAt: "inside",
  // handled with the operation in mind by their own code
  click: "own", dragEnd: "own", typed: "own", escape: "own", delete: "own", undo: "own", redo: "own", begin: "own", runAction: "own", exitSketch: "own", repeatApply: "own", repeatCancel: "own",
  menu: "own", // (the ring of a right click is the operation's; the ⋯ button is outside: see `endsOperation`)
  stepGo: "own", // (going to a step puts the operation away itself; what it made stays)
  // everything else
  panel: "outside", panelRow: "outside", panelAction: "outside", showHidden: "outside",
  stepEdit: "outside", stepInsert: "outside", stepMove: "outside", stepSet: "outside", stepLink: "outside", paramSet: "outside", fit: "outside", paramRemove: "outside", rename: "outside", sketchNamePending: "outside",
  group: "outside", ungroup: "outside", save: "outside", open: "outside",
};

/** This intent ends an operation that is open, keeping what it made, before it does what it does. */
export function endsOperation(i: Intent): boolean {
  if (i.type === "menu") return !!(i as { button?: boolean }).button; // (the ⋯ button, not the ring)
  return OP_RULE[i.type] === "outside";
}
