// The Split and key part screen (`dec_split_screen`): a copy of one body cut to fit a printer, seen on its own. The screen holds no geometry: every choice is written into its `split` step, which builds only what
// it lists, so the cuts are planned when asked and never chosen again by a rebuild (`dec_splitter_auto_and_manual`).
import type { AppState } from "./control/state.ts";
import { animateTo } from "./control/state.ts";
import { frame } from "./camera.ts";
import { run, goToCursor, scene as sceneOf } from "./session.ts";
import { nextId } from "../operation/scene.ts";
import type { Scene, Step } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { typedLength, lengthSetText } from "../shared/units.ts";
import type { Intent } from "../shared/input.ts";

export interface SplitScreen { step: string; body: string; /** the history's place before the screen made its step: Cancel goes back to it */ start: number }

/** Printer bed sizes to start from, mm: width, depth, height. */
const USUAL_SIZE: Vec3 = [220, 220, 250];
const SPREAD_MM = 20, DOWEL = { dia: 5, len: 6, clearance: 0.2 };

/** Even cuts so that no piece is longer than `limit` along each axis, as the step keeps them: distances from the body's low side. */
function planCuts(size: Vec3, limit: Vec3): [string, string, string] {
  return [0, 1, 2].map((i) => {
    const n = Math.max(1, Math.ceil(size[i]! / limit[i]! - 1e-9));
    return Array.from({ length: n - 1 }, (_, k) => Math.round(((k + 1) * size[i]! * 1000) / n) / 1000).join(";");
  }) as [string, string, string];
}
const list = (v: number | string | undefined): number[] => String(v ?? "").split(";").filter(Boolean).map(Number).filter(Number.isFinite);
const stepOf = (sc: Scene, id: string): Step | undefined => sc.steps.find((x) => x.id === id);
const bodiesNamed = (sc: Scene) => Object.values(sc.parts).flatMap((p) => (p.kind === "body" && typeof p.id === "string" ? [p] : []));
const madeBy = (id: string, step: string): boolean => id === `x_${step}` || id.startsWith(`x_${step}.`);
/** The body that is split, as it stands: the step never changes it. */
const source = (sc: Scene, body: string) => bodiesNamed(sc).find((p) => p.id === body) ?? (bodiesNamed(sc).length ? bodiesNamed(sc)[0] : undefined);
const sizeOf = (b: { min: readonly number[]; max: readonly number[] }): Vec3 => [b.max[0]! - b.min[0]!, b.max[1]! - b.min[1]!, b.max[2]! - b.min[2]!];

/** The view comes to where the pieces stand: worked out from the body and the step, not waited for from the kernel. */
function lookAtPieces(s: AppState, now: number): AppState {
  const sp = s.splitScreen!, sc = sceneOf(s.session), st = stepOf(sc, sp.step), b = source(sc, sp.body)?.bbox;
  if (!st || !b) return s;
  const size = sizeOf(b), spread = Number(st.params.spread);
  const grown = [st.params.xs, st.params.ys, st.params.zs].map((v, i) => size[i]! + list(v).length * spread);
  const centre: Vec3 = [b.min[0]! + size[0] + 20 + grown[0]! / 2, (b.min[1]! + b.max[1]!) / 2, (b.min[2]! + b.max[2]!) / 2];
  return animateTo(s, frame(s.cam, centre, Math.hypot(...grown) / 2), now);
}

const bare = (s: AppState): AppState => ({ ...s, menu: null, op: null, tool: null, repeat: null, picking: null, awaiting: null, panel: null, drag: null, sketchOn: null, stepSel: null, stepEdit: null, gizmoHover: null, hoverPoint: null });

/** Open the screen on the body selected (or the one there is), with cuts planned for the usual bed; or, with `stepId`, on a split made before. */
export function openSplitScreen(s: AppState, now: number, stepId?: string): AppState {
  const sc = sceneOf(s.session), say = (message: string): AppState => ({ ...s, menu: null, session: { ...s.session, message } });
  const unselected = { ...s.session, click: { ...s.session.click, selection: [] }, message: null };
  if (stepId) {
    const st = stepOf(sc, stepId);
    if (!st) return s;
    return lookAtPieces({ ...bare(s), session: unselected, splitScreen: { step: stepId, body: String(st.params.fbody ?? ""), start: s.session.history.cursor } }, now);
  }
  const splits = sc.steps.filter((x) => x.type === "split").map((x) => x.id);
  const own = bodiesNamed(sc).filter((p) => !splits.some((id) => madeBy(p.id!, id)));
  const picked = new Set(s.session.click.selection.flatMap((r) => { const p = sc.parts[r]; return p?.kind === "body" ? [p.ref] : p?.kind === "plane" && p.origin === "body" && own.length === 1 ? [own[0]!.ref] : []; }));
  const bodies = picked.size ? own.filter((p) => picked.has(p.ref)) : own;
  const b = bodies.length === 1 ? bodies[0]! : null;
  if (!b?.bbox) return say("select the body to split");
  const id = nextId(sc, "s");
  const [xs, ys, zs] = planCuts(sizeOf(b.bbox), USUAL_SIZE);
  const session = run(unselected, { type: "addStep", step: { id, type: "split", parts: [], params: { xs, ys, zs, w: USUAL_SIZE[0], d: USUAL_SIZE[1], h: USUAL_SIZE[2], spread: SPREAD_MM, keys: 1, ...DOWEL, fbody: b.id! } } });
  if (!stepOf(sceneOf(session), id)) return { ...s, menu: null, session };
  return lookAtPieces({ ...bare(s), session, splitScreen: { step: id, body: b.id!, start: s.session.history.cursor } }, now);
}

const change = (s: AppState, params: Record<string, number | string>): AppState => ({ ...s, session: run(s.session, { type: "setStepParams", id: s.splitScreen!.step, params }) });
const pieceRefs = (sc: Scene, step: string): Ref[] => bodiesNamed(sc).filter((p) => madeBy(p.id!, step)).map((p) => p.ref);

/** What is typed or pressed in the screen. */
export function doSplitScreen(s: AppState, i: Extract<Intent, { type: "splitScreen" }>, now: number): AppState {
  const sp = s.splitScreen;
  if (!sp) return s;
  const sc = sceneOf(s.session), st = stepOf(sc, sp.step), b = source(sc, sp.body)?.bbox;
  if (i.do === "cancel") return { ...s, splitScreen: null, session: { ...goToCursor(s.session, sp.start), message: null } };
  if (i.do === "done") return { ...s, splitScreen: null, session: { ...s.session, message: null } };
  if (i.do === "export") return { ...s, splitScreen: null, session: { ...s.session, message: null, click: { ...s.session.click, selection: pieceRefs(sc, sp.step) } } };
  if (!st || !b) return s;
  const size = sizeOf(b), limit: [number, number, number] = [Number(st.params.w), Number(st.params.d), Number(st.params.h)];
  const planned = (l: Vec3): Record<string, string> => { const [xs, ys, zs] = planCuts(size, l); return { xs, ys, zs }; };
  if (i.do === "replan") return lookAtPieces(change(s, planned(limit)), now);
  if (i.do === "keys") return change(s, { keys: i.on ? 1 : 0 });
  if (i.do === "spread") { const v = typedLength(i.text); return v !== null && v >= 0 ? lookAtPieces(change(s, { spread: v }), now) : s; }
  if (i.do === "size") {
    const v = typedLength(i.text);
    if (v === null || !(v >= 10)) return { ...s, session: { ...s.session, message: "a piece size is at least 10 mm" } };
    limit[i.axis as 0 | 1 | 2] = v;
    return lookAtPieces(change(s, { w: limit[0], d: limit[1], h: limit[2], ...planned(limit) }), now);
  }
  if (i.do !== "cuts") return s;
  const at = i.text.split(/[;,]?\s+|;|,\s*/).filter(Boolean).map(typedLength);
  if (at.some((v) => v === null)) return { ...s, session: { ...s.session, message: "type the places of the cuts, with spaces between" } };
  return lookAtPieces(change(s, { [["xs", "ys", "zs"][i.axis]!]: (at as number[]).join(";") }), now);
}

export interface SplitPanel {
  size: [string, string, string]; cuts: [string, string, string]; spread: string; keys: boolean;
  pieces: number; dowels: number; tooBig: number; error: string | null;
}
/** What the screen's panel says, and the bodies that are out of view while it is open (all but the pieces and dowels). */
export function splitView(s: AppState): { panel: SplitPanel; hidden: Ref[] } | null {
  const sp = s.splitScreen;
  if (!sp) return null;
  const sc = sceneOf(s.session), st = stepOf(sc, sp.step);
  if (!st) return null;
  const limit = [Number(st.params.w), Number(st.params.d), Number(st.params.h)];
  const made = bodiesNamed(sc).filter((p) => madeBy(p.id!, sp.step));
  const len = Number(st.params.len), dia = Number(st.params.dia);
  // (a dowel is told by its size: two sides the width of one of the two dowels, the third its length)
  const isDowel = (size: Vec3): boolean => [[dia, 2 * len], [dia * 0.6, 2 * len * 0.67]].some(([d, l]) => { const got = [...size].sort((a, c) => a - c), want = [d!, d!, l!].sort((a, c) => a - c); return got.every((v, k) => Math.abs(v - want[k]!) < 0.1); });
  const pieces = made.filter((p) => p.bbox && !isDowel(sizeOf(p.bbox)));
  const cuts = [st.params.xs, st.params.ys, st.params.zs].map((v) => list(v).map(lengthSetText).join(" ")) as SplitPanel["cuts"];
  return {
    panel: {
      size: limit.map(lengthSetText) as SplitPanel["size"], cuts, spread: lengthSetText(Number(st.params.spread)), keys: Number(st.params.keys) === 1,
      pieces: pieces.length, dowels: made.length - pieces.length, tooBig: pieces.filter((p) => sizeOf(p.bbox!).some((v, i) => v > limit[i]! + 0.01)).length,
      error: s.session.outcome.errors[sp.step] ?? null,
    },
    hidden: bodiesNamed(sc).filter((p) => !madeBy(p.id!, sp.step)).map((p) => p.ref),
  };
}
