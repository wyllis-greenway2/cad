// The operation controller (`in_1576`): the one controller of every operation open on the screen (extrude, push or pull a face, round, chamfer, and what comes after). It holds the operation (`interaction/operation.ts`: a description) and does what every operation
// needs: the operation bar (title, kinds, check, cross), the arrow to be pulled and the ghost that follows it, the number to type over, Enter or a right click to apply, Esc to give up. The Extrude tool's wait for a click inside a drawing is the only
// thing particular to one operation here: the click picks what the first operation is made of. The arrow is the mover's kind of handle (`controllers/orb.ts`) drawn the mover's way (`draw/orbdraw.ts`).
import { TOL } from "../geometry/tolerance.ts";
import { forwardDepth, project, viewHeight, type Cam, type Viewport } from "../view/camera.ts";
import type { Ask } from "../engine/host/protocol.ts";
import type { Step } from "../engine/steps/steps.ts";
import type { InfoHandlers } from "../ui/infobardraw.ts";
import type { Bubble } from "../interaction/bubbles.ts";
import type { Info } from "../interaction/infobar.ts";
import type { Frame } from "../view/planes.ts";
import { activeOf, nextNumber, okNumber, stepped, withValue, type Operation, type PullHandle } from "../interaction/operation.ts";
import { hitHandle, pullDelta, unitOf, type Handle } from "./orb.ts";
import type { OrbDrawing } from "./orbcontrol.ts";
import { settings } from "../settings.ts";
import { add, scale, type V3 } from "../geometry/vec.ts";

export interface OperationHost {
  view(): Viewport;
  /** the operation the Extrude tool makes of a click at this place (null: nothing closed there) */
  pick(x: number, y: number, mode?: string): Operation | null;
  /** the recipe now, and a new recipe to be made */
  recipe(): readonly Step[];
  /** the last change is still being made (a new step now would be made on a picture that is not of it) */
  busy(): boolean;
  change(steps: Step[], label?: string): void;
  /** a question for the worker, and a sentence for the person */
  ask(a: Ask, key?: string): Promise<{ ok: true; data: unknown } | { ok: false; why: string }>;
  /** what the open operation would make (null: none open): the preview worker makes it and the screen draws it (`dec_render_ladder`); absent where there is no preview worker */
  preview?(steps: Step[] | null): void;
  say(text: string): void;
  /** the view is turned about a place to look at the plane from the side, so the pull can be seen (it was looking straight at it) */
  tilt(frame: { origin: V3; normal: V3; u: V3 }, centre: V3, size: number): void;
}
const ID = "operation";
/** a number's id on the info bar: the first is `d` (the one digits typed with the arrow showing begin), the others `n:<id>` */
const barId = (o: Operation, id: string): string => (o.numbers[0]?.id === id ? "d" : `n:${id}`);
/** the icons of the kinds of a pull (the old chips' words are their tooltips) */
const OPTION_ICON: Record<string, string> = {
  edit: "moveFace",
  push: "pushpull",
  move: "extend",
  offset: "offset",
  fillet: "round",
  chamfer: "chamfer",
  two: "chamfer",
  swap: "moveFace",
  open: "hollow",
  keep: "pushpull",
};

export function createOperations(host: OperationHost) {
  let tie: string | null = null,
    armed = false,
    armedMode = "extrude", // (what a click in a closed figure opens: the Extrude tool's or the Revolve tool's)
    op: Operation | null = null,
    grab: { x0: number; y0: number; d0: number } | null = null,
    applyNext = false, // (the number now being typed was begun by digits with the operation showing: Enter sets it and makes the operation, as the old app's did)
    auto = false, // (it came by itself, from a pick: `controllers/autohandles.ts`)
    touched = false, // (and the person has dragged it, typed a number or chosen a kind)
    selected = false, // (the arrow was pressed)
    numberAsked = false; // (digits were typed: the number is to be shown to take them)
  /** the arrow, as in the old app: centred on the place it is anchored at, along the way it is pulled, with a head at each end; pulled, it MOVES with the pull (the same length, never stretched) */
  const drawnHandle = (o: Operation, cam: Cam): Handle => {
    const a = o.handle as PullHandle,
      L = unitOf(cam, a.base),
      A = settings.mover.arrowShare * L,
      at = add(a.base, scale(a.normal, o.pulled));
    return {
      id: ID,
      kind: "arrow",
      axis: null,
      both: true,
      points: [add(at, scale(a.normal, -A / 2)), at, add(at, scale(a.normal, A / 2))],
    };
  };
  /** the preview follows the operation: asked for again each time it changes, newest first */
  const refresh = () => {
    const o = op;
    if (!host.preview) return;
    if (!o) return host.preview(null);
    const plan = o.plan(host.recipe());
    if (plan.kind === "steps") host.preview(plan.steps);
    else if (plan.kind === "ask")
      void host.ask(plan.ask, "preview").then((r) => {
        if (op !== o) return;
        const a = r.ok ? plan.then(r.data) : null;
        host.preview?.(a && "steps" in a ? a.steps : null);
      });
    else host.preview(null); // (a plan that is refused or nothing: no preview; applying says why)
  };
  const close = (keepPreview = false) => {
    armed = false;
    op = null;
    if (!keepPreview) host.preview?.(null);
    grab = null;
    tie = null;
    auto = touched = numberAsked = selected = false;
  };
  function apply(): boolean {
    if (!op) return false;
    if (host.busy()) {
      host.say("Still making the last change: a moment"); // (a step made on a picture that is not yet of the steps before it would take the wrong body)
      return false;
    }
    const plan = op.plan(host.recipe()),
      label = op.label;
    if (plan.kind === "refuse") {
      host.say(plan.why); // (it stays open: what is refused may be mended)
      return false;
    }
    close(true); // (the preview stays until the real answer is in)
    if (plan.kind === "steps") host.change(plan.steps, label);
    else if (plan.kind === "ask")
      void host.ask(plan.ask).then((r) => {
        const a = r.ok ? plan.then(r.data) : { why: r.why };
        if ("steps" in a) host.change(a.steps, label);
        else host.say(a.why);
      });
    return true;
  }
  function cancel(): boolean {
    const was = armed || op !== null;
    close();
    return was;
  }

  return {
    active: () => armed || (op !== null && !(auto && !touched)), // (an arrow that came by itself and is untouched is not in the way of anything)
    /** an arrow that came by itself and has not been touched is put away */
    drop(): void {
      if (op && auto && !touched) close();
    },
    /** an arrow that came by itself has been touched: it is a draft the person is making */
    draft: (): boolean => op !== null && auto && touched,
    pulling: () => op !== null,
    /** An operation is open (made of what was picked on a body): its arrow, ghost and number show. */
    open(o: Operation, byItself = false) {
      armed = false;
      grab = null;
      op = o;
      if (!byItself) refresh(); // (an arrow that came by itself is a pull of nothing: its preview waits for the first touch)
      auto = byItself;
      touched = numberAsked = selected = false;
      if (o.tilt && !byItself) host.tilt(o.tilt.frame, o.tilt.centre, o.tilt.size); // (the view is not moved for an arrow that came by itself from a pick: it is as a face's, which does not move it)
    },
    /** The Extrude tool is chosen: the next click inside a closed part of the drawing picks it. */
    start(mode = "extrude") {
      armed = true;
      armedMode = mode;
      op = null;
      grab = null;
    },
    /** A click: with the tool on and nothing picked, it picks what is under it. Returns whether the click was the tool's. */
    click(x: number, y: number): boolean {
      if (!armed && !op) return false;
      if (op && auto && !touched) {
        close(); // (an arrow that came by itself and has not been touched is put away by the next click, which goes on to do its own work)
        return false;
      }
      if (op?.withPick) {
        // a Loft in hand: a click in another figure is the next shape of it
        const o = host.pick(x, y, armedMode),
          next = o ? op.withPick(o) : null;
        if (next) {
          op = next;
          touched = true;
          refresh();
        } else if (o) host.say("That is not taken: it is picked already, or not what comes next");
        return true;
      }
      if (op) return true; // (the arrow is pulled by a press and drag; a click elsewhere does nothing)
      const o = host.pick(x, y, armedMode);
      if (o) this.open(o);
      return true;
    },
    /** A press: does it take the arrow? */
    grab(x: number, y: number): boolean {
      if (op?.handle?.kind !== "pull") return false;
      const { cam, w, h } = host.view();
      if (!hitHandle([drawnHandle(op, cam)], cam, w, h, x, y)) return false;
      grab = { x0: x, y0: y, d0: op.pulled };
      selected = true; // (a press selects the arrow, as the old app's: it stays teal and shows its number)
      return true;
    },
    grabMove(x: number, y: number): void {
      if (op?.handle?.kind !== "pull" || !grab) return;
      const { cam, w, h } = host.view(),
        raw =
          Math.round((grab.d0 + pullDelta(cam, w, h, op.handle.base, op.handle.normal, x - grab.x0, y - grab.y0)) * 100) /
          100,
        mm = viewHeight(cam, Math.max(forwardDepth(cam, op.handle.base), TOL.visible)) / h, // (a pixel's worth in mm, where the arrow stands)
        flush = op.snap?.(raw, settings.helpers.linePx * mm) ?? null; // (the pull is placed flush with another face when it is near one: it places, it never constrains)
      touched = true;
      tie = flush ? flush.tie : null;
      op = op.withPull(flush ? Math.round(flush.d * 100) / 100 : raw) ?? op;
      refresh();
    },
    grabEnd(): void {
      grab = null;
      tie = null;
    },
    /** the face the pull is flush with, while it is (`engine/steps/flush.ts`; null: none), to be lit */
    tie: (): string | null => tie,
    apply,
    cancel,
    /** digits were typed with the number not shown: it is to be shown (the key goes to it once it is) */
    askNumber(): void {
      numberAsked = true;
    },
    /** digits typed with an operation showing have begun its number: Enter will make the operation as well as set the number */
    typedBegun(): void {
      applyNext = true;
    },
    /** the number is not being typed (it was let go): no operation is waiting on Enter */
    typedDone(): void {
      applyNext = false;
    },
    /** Enter applies; returns whether it was used. */
    key(code: string): boolean {
      if (!op) return false;
      if (code === "Enter" || code === "NumpadEnter") return apply();
      if (code === "ArrowUp" || code === "ArrowDown") {
        // while nothing is typed, the arrows change the active number by its step: a tenth of a mm (the old app's, `MD-30`), a whole one for a count
        const n = activeOf(op);
        if (!n) return false;
        op = withValue(op, stepped(n, code === "ArrowUp")) ?? op;
        refresh();
        touched = true;
        return true;
      }
      if (code === "Tab" && op.numbers.length > 1) {
        // the next number of the operation becomes the one the arrow keys and typed digits go to
        op = op.withActive(nextNumber(op));
        refresh();
        touched = true;
        return true;
      }
      return false;
    },
    /** The arrow, as the mover's drawing takes it (null: none). */
    drawing(pointer: { x: number; y: number } | null): OrbDrawing | null {
      if (op?.handle?.kind !== "pull") return null;
      const { cam, w, h } = host.view(),
        hd = drawnHandle(op, cam),
        over = pointer && !grab ? hitHandle([hd], cam, w, h, pointer.x, pointer.y) : null;
      return {
        handles: [hd],
        hot: over || grab || selected || touched ? [ID] : [],
        unit: unitOf(cam, op.handle.base),
        orient: false,
        free: false,
        hover: !!over,
      };
    },
    /** the open operation is driven by the orb (a press on the orb is then the operation's) */
    orbDriven: (): boolean => op?.handle?.kind === "orb",
    /** the orb's subject while an operation whose handle is the orb is open (`dec_operation_drivers`): its name and where it stands */
    orbTarget: (): { id: string; frame: Frame } | null => (op?.handle?.kind === "orb" ? { id: op.handle.id, frame: op.handle.frame } : null),
    /** the orb was taken to a frame: the operation is made of it */
    setFrame(f: Frame): void {
      if (op?.withFrame) {
        op = op.withFrame(f);
        refresh();
        touched = true;
      }
    },
    /** What to show before the engine has made it. */
    ghost: () => op?.ghost ?? null,
    /** Another kind chosen (a chip of the pill). */
    option(id: string) {
      if (op) {
        op = op.withOption(id);
        refresh();
        touched = true;
      }
    },
    /** Whether what is open is valid to make (a size above nothing). */
    valid: (): boolean => op !== null && op.numbers.every((n) => Math.abs(n.value) > TOL.tight),
    /** the info bar's id of the number typed digits go to */
    numberId: (): string => {
      const n = op && activeOf(op);
      return op && n ? barId(op, n.id) : "d";
    },
    /** The sentence for what is open (a persistent notice while it is). */
    words: (): string | null =>
      op
        ? (op.say ?? `${op.title}. ${op.handle?.kind === "orb" ? "Move and turn the orb" : op.handle ? "Drag the arrow or type a number" : "Type a number"}. Right click finishes, Esc cancels.`)
        : null,
    /** What the info bar says while an operation is open: its number (on the left, typed over like any other), standing by the arrow's tip or where the operation says; null: no operation is open. */
    subject(): { info: Info; at: [number, number]; on: InfoHandlers } | null {
      if (!op) return null;
      const { cam, w, h } = host.view(),
        tip = op.handle?.kind === "pull" ? drawnHandle(op, cam).points[1]! : op.at,
        q = project(cam, tip, w, h);
      const facts: Bubble[] = op.numbers.map((n) => ({
        id: barId(op!, n.id),
        kind: "dimension" as const,
        relation: "length" as const,
        icon: "dimension",
        at: [0, 0] as [number, number],
        text: String(Math.round(n.value * 1000) / 1000),
        ...(n.unit === "" ? {} : { unit: n.unit === "deg" ? ("deg" as const) : ("mm" as const) }),
        value: n.value,
        tone: "rest" as const,
        title: n.title,
        parts: [],
      }));
      return {
        info: {
          facts: !auto || touched || numberAsked || selected ? facts : [],
          suggestions: op.options
            .filter((o) => !o.on && o.enabled)
            .map((o) => ({
              id: `opt:${o.id}`,
              icon: OPTION_ICON[o.id] ?? "pushpull",
              title: o.label,
              tone: "offer" as const,
            })),
        },
        at: [Math.max(60, Math.min(w - 60, q.x)), Math.max(70, Math.min(h - 50, q.y))],
        on: {
          suggest: (id) => {
            if (id.startsWith("opt:") && op) {
              op = op.withOption(id.slice(4));
              refresh();
              touched = true;
            }
          },
          fact() {
            /* none */
          },
          lock() {
            /* none */
          },
          set: (id, v) => {
            if (op && isFinite(v)) {
              const nid = id === "d" ? (op.numbers[0]?.id ?? "") : id.replace(/^n:/, ""),
                n = op.numbers.find((x) => x.id === nid);
              if (!n || !okNumber(n, v)) return; // (a count that is not whole, below its least: refused, the operation stays)
              op = op.withNumber(nid, v) ?? op;
              op = op.withActive(nid);
              refresh();
              touched = true;
              if (applyNext) {
                applyNext = false;
                if (op.numbers.every((n) => Math.abs(n.value) > TOL.tight)) apply();
              }
            }
          },
        },
      };
    },
    debug: () => ({
      armed,
      pull: op ? { mode: op.kind, d: op.numbers[0]?.value, numbers: Object.fromEntries(op.numbers.map((n) => [n.id, n.value])), pulled: op.pulled, arrow: op.handle, ...op.debug } : null,
    }),
  };
}
