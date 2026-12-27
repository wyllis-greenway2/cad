// The Mesh detail tool (`dec_mesh_detail`): a mesh body previewed with fewer or more triangles; applying it keeps a History step `meshDetail`.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { detailed, DETAIL_STOPS } from "./enginefiles.ts";
import { MAX_BODY_TRIANGLES } from "./importfile.ts";
import { drawer, joined, trianglesOf, type KernelAnswer, type Shape } from "./deform.ts";

export const DETAIL_ID = "tool:meshdetail";

export interface Detailing {
  /** the other bodies, drawn as they are */
  readonly still: Shape | null;
  /** the body at the detail chosen */
  buffers(): Shape;
  /** what can be chosen for this body, in percent */
  readonly stops: readonly number[];
  percent(): number;
  triangles(): number;
  set(percent: number): void;
  changed(): boolean;
  undo(): boolean;
  redo(): boolean;
  command(s: Scene): Command | null;
}

export type Started = { ok: true; job: Detailing } | { ok: false; why: string };

/** The job on the body the selection is on, or the only one. */
export function detailing(s: Scene, answer: KernelAnswer | null | undefined, selection: readonly Ref[]): Started {
  const all = answer?.mesh, bodies = answer?.bodies ?? [];
  if (!all || !answer?.faces || !bodies.length) return { ok: false, why: "Mesh detail: wait for the model, then try again" };
  const chosen = selection.map((r) => { const p = s.parts[r]; return p?.kind === "body" ? p : p?.kind === "plane" && p.of ? s.parts[p.of] : undefined; }).find((p) => p?.kind === "body");
  const id = (chosen?.kind === "body" ? chosen.id : bodies.length === 1 ? bodies[0]!.id : null) ?? null;
  if (id === null) return { ok: false, why: "Mesh detail: select one body first" };
  const index = Math.max(0, bodies.findIndex((b) => b.id === id));
  const mine = answer.faces.filter((f) => bodies.length < 2 || (f.body ?? 0) === index);
  if (!mine.some((f) => f.surface === "mesh")) return { ok: false, why: "Mesh detail works on mesh bodies only" };
  const mesh = joined(all.vertices, mine.flatMap((f) => trianglesOf(all, f)));
  const from = { vertices: Float32Array.from(mesh.vertices), triangles: Uint32Array.from(mesh.triangles) };
  const others = answer.faces.filter((f) => !mine.includes(f)).flatMap((f) => trianglesOf(all, f));
  const had = from.triangles.length / 3;

  let percent = 100;
  const draw = (): { shape: Shape; triangles: number } => {
    const made = detailed(from, percent);
    return { shape: drawer(made)(made.vertices), triangles: made.triangles.length / 3 };
  };
  let now = draw();
  const past: number[] = [], future: number[] = [];
  const put = (to: number): void => { percent = to; now = draw(); };
  return {
    ok: true,
    job: {
      still: others.length ? { vertices: Float32Array.from(all.vertices), normals: Float32Array.from(all.normals), triangles: Uint32Array.from(others) } : null,
      buffers: () => now.shape,
      stops: DETAIL_STOPS.filter((p) => p <= 100 || (had * p) / 100 <= MAX_BODY_TRIANGLES),
      percent: () => percent,
      triangles: () => now.triangles,
      set(to) { if (to === percent) return; past.push(percent); future.length = 0; put(to); },
      changed: () => percent !== 100,
      undo() { const got = past.pop(); if (got === undefined) return false; future.push(percent); put(got); return true; },
      redo() { const got = future.pop(); if (got === undefined) return false; past.push(percent); put(got); return true; },
      command(scene) {
        return percent === 100 ? null : { type: "addStep", step: { id: nextId(scene, "s"), type: "meshDetail", parts: [], params: { body: id, percent } } };
      },
    },
  };
}
