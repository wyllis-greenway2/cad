// The Mesh detail tool (`dec_mesh_detail`): a mesh body previewed with fewer or more triangles; applying it keeps a History step `meshDetail`, or changes the one the
// body has, so that the finer mesh under it can be had again.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { graphOf, type KernelGraph } from "./engine.ts";
import { detailed, DETAIL_STOPS, shellsOf, unpackShells } from "./enginefiles.ts";
import { MAX_BODY_TRIANGLES } from "./importfile.ts";
import { drawer, joined, trianglesOf, type KernelAnswer, type Shape } from "./deform.ts";

export const DETAIL_ID = "tool:meshdetail";

interface Plain { vertices: Float32Array; triangles: Uint32Array }

/** What the tool was opened on. */
export interface Found {
  body: string;
  /** the other bodies, drawn as they are */
  still: Shape | null;
  /** the body as it is now */
  now: Plain;
  /** the step to change, what it is set to, and the model as it was before it (ask the kernel for the body there); null: a new step goes on top */
  had: { step: string; percent: number; graph: KernelGraph; /** steps after it, made again when the change is applied */ later: boolean } | null;
  /** it was sculpted after its Mesh detail step, so the finer mesh cannot come back without losing that */
  sculpted: boolean;
}

/** The body the selection is on, or the only one. */
export function detailFound(s: Scene, answer: KernelAnswer | null | undefined, selection: readonly Ref[]): { ok: true; found: Found } | { ok: false; why: string } {
  const all = answer?.mesh, bodies = answer?.bodies ?? [];
  if (!all || !answer?.faces || !bodies.length) return { ok: false, why: "Mesh detail: wait for the model, then try again" };
  const chosen = selection.map((r) => { const p = s.parts[r]; return p?.kind === "body" ? p : p?.kind === "plane" && p.of ? s.parts[p.of] : undefined; }).find((p) => p?.kind === "body");
  const id = (chosen?.kind === "body" ? chosen.id : bodies.length === 1 ? bodies[0]!.id : null) ?? null;
  if (id === null) return { ok: false, why: "Mesh detail: select one body first" };
  const index = Math.max(0, bodies.findIndex((b) => b.id === id));
  const mine = answer.faces.filter((f) => bodies.length < 2 || (f.body ?? 0) === index);
  if (!mine.some((f) => f.surface === "mesh")) return { ok: false, why: "Mesh detail works on mesh bodies only" };
  const now = welded(all.vertices, mine.flatMap((f) => trianglesOf(all, f)));
  const others = answer.faces.filter((f) => !mine.includes(f)).flatMap((f) => trianglesOf(all, f));
  const still = others.length ? { vertices: Float32Array.from(all.vertices), normals: Float32Array.from(all.normals), triangles: Uint32Array.from(others) } : null;

  const at = s.steps.map((st) => st.type === "meshDetail" && st.params.body === id).lastIndexOf(true);
  const step = at < 0 ? null : s.steps[at]!;
  // (a sculpt step that keeps the whole mesh puts it in place of whatever is under it; material added and scraped away, two shells, lies on top and follows)
  const sculpted = !!step && s.steps.slice(at + 1).some((st) => st.type === "sculpt" && st.params.body === id && !st.params.ref && unpackShells(String(st.params.data))?.length !== 2);
  const had = step && !sculpted ? { step: step.id, percent: Number(step.params.percent), graph: graphOf({ ...s, steps: s.steps.slice(0, at) }), later: at < s.steps.length - 1 } : null;
  return { ok: true, found: { body: id, still, now, had, sculpted } };
}

export function welded(vertices: ArrayLike<number>, triangles: readonly number[]): Plain {
  const mesh = joined(vertices, triangles);
  return { vertices: Float32Array.from(mesh.vertices), triangles: Uint32Array.from(mesh.triangles) };
}

export interface Detailing {
  readonly still: Shape | null;
  /** the body at the detail chosen */
  buffers(): Shape;
  /** what can be chosen for this body, in percent */
  readonly stops: readonly number[];
  percent(): number;
  triangles(): number;
  /** something to look out for at this setting, or null */
  warning(): string | null;
  /** false: that setting would break the surface, and nothing is changed */
  set(percent: number): boolean;
  changed(): boolean;
  undo(): boolean;
  redo(): boolean;
  command(s: Scene): Command | null;
}

/** `from`: the finer mesh under the step to change (`found.had`), else the body as it is. */
export function detailing(found: Found, from: Plain): Detailing {
  const had = from.triangles.length / 3, was = found.had?.percent ?? 100;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < from.vertices.length; i++) { lo[i % 3] = Math.min(lo[i % 3]!, from.vertices[i]!); hi[i % 3] = Math.max(hi[i % 3]!, from.vertices[i]!); }
  const size = hi.map((h, k) => h - lo[k]!), thin = Math.min(...size) < 0.1 * Math.max(...size);

  const draw = (to: number, check: boolean): { percent: number; shape: Shape; triangles: number } | null => {
    const made = detailed(from, to);
    if (check && to !== 100 && !shellsOf(made).ok) return null;
    return { percent: to, shape: drawer(made)(made.vertices), triangles: made.triangles.length / 3 };
  };
  let now = draw(was, false)!;
  const past: number[] = [], future: number[] = [];
  const put = (to: number): boolean => { const got = draw(to, true); if (got) now = got; return !!got; };
  return {
    still: found.still,
    buffers: () => now.shape,
    stops: DETAIL_STOPS.filter((p) => p <= 100 || (had * p) / 100 <= MAX_BODY_TRIANGLES),
    percent: () => now.percent,
    triangles: () => now.triangles,
    warning() {
      if (now.percent < 100 && now.triangles > ((had * now.percent) / 100) * 1.1) return "It cannot be reduced that far without changing the shape.";
      if (thin && now.percent < 35) return "Thin parts may pass through themselves this coarse: look closely.";
      return null;
    },
    set(to) {
      const before = now.percent;
      if (to === before) return true;
      if (!put(to)) return false;
      past.push(before); future.length = 0;
      return true;
    },
    changed: () => now.percent !== was,
    undo() { const got = past.pop(); if (got === undefined) return false; future.push(now.percent); put(got); return true; },
    redo() { const got = future.pop(); if (got === undefined) return false; past.push(now.percent); put(got); return true; },
    command(scene) {
      const percent = now.percent;
      if (percent === was) return null;
      if (found.had) return percent === 100 ? { type: "removeStep", id: found.had.step } : { type: "setStepParams", id: found.had.step, params: { body: found.body, percent } };
      return { type: "addStep", step: { id: nextId(scene, "s"), type: "meshDetail", parts: [], params: { body: found.body, percent } } };
    },
  };
}
