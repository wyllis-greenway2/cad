// Sculpting a body (`dec_sculpt`): the body's triangles are taken into a mesh the brushes work on, stroke by stroke, and Done puts the finished mesh in a History step `sculpt`. From then on the body is a mesh body.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { beginStroke, buffers, dab, endStroke, pick, sculptMesh, undoStroke, MAX_SCULPT_TRIANGLES, type Brush, type Detail, type Point, type SculptMesh, type Stroke } from "../math/sculptmesh.ts";
import { packShells } from "./enginefiles.ts";

export const SCULPT_ID = "tool:sculpt";
export type { Brush, Detail, Point };

/** What of a kernel's answer is read here. */
interface Answer {
  mesh?: { vertices: ArrayLike<number>; triangles: ArrayLike<number> } | null;
  faces?: readonly { start: number; count: number; body?: unknown; ranges?: unknown }[] | null;
  bodies?: readonly { id: string }[] | null;
}

/** Which body is sculpted: the one selected, or whose face is selected; with one body, that one. */
export function sculptTarget(s: Scene, selection: readonly Ref[]): { ok: true; body: string } | { ok: false; why: string } {
  const bodies = Object.values(s.parts).flatMap((p) => (p.kind === "body" && p.id ? [{ ref: p.ref, id: p.id }] : []));
  if (!bodies.length) return { ok: false, why: "make or import a body first" };
  for (const r of selection) {
    const p = s.parts[r];
    const ref = p?.kind === "body" ? p.ref : p && "of" in p ? p.of : undefined;
    const found = bodies.find((b) => b.ref === ref);
    if (found) return { ok: true, body: found.id };
  }
  return bodies.length === 1 ? { ok: true, body: bodies[0]!.id } : { ok: false, why: "select the body to sculpt" };
}

export interface Sculpting {
  readonly body: string;
  /** the middle of the body as it was opened, and half its largest length */
  readonly centre: Point; readonly half: number;
  buffers(): ReturnType<typeof buffers>;
  pick(eye: Point, dir: Point): Point | null;
  stroke(): void;
  dab(brush: Brush, at: Point, radius: number, strength: number, detail: Detail, mirror: boolean): void;
  end(): void;
  /** the stroke being made is given up */
  abort(): void;
  undo(): boolean;
  canUndo(): boolean;
  changed(): boolean;
  count(): { triangles: number; most: number; full: boolean };
  /** the step to make or change, or null when nothing was sculpted */
  command(s: Scene): Command | null;
}

export function sculpting(answer: Answer | null | undefined, body: string): Sculpting | null {
  const index = answer?.bodies?.findIndex((b) => b.id === body) ?? -1;
  if (!answer?.mesh || index < 0) return null;
  const tris: number[] = [];
  for (const f of answer.faces ?? []) {
    if (answer.bodies!.length > 1 && (f.body ?? 0) !== index) continue;
    for (const g of (f.ranges as { start: number; count: number }[] | undefined) ?? [{ start: f.start, count: f.count }]) for (let i = g.start; i < g.start + g.count; i++) tris.push(answer.mesh.triangles[i]!);
  }
  const mesh: SculptMesh = sculptMesh(answer.mesh.vertices, tris);
  if (!mesh.live) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const i of tris) for (let k = 0; k < 3; k++) { const x = answer.mesh.vertices[3 * i + k]!; lo[k] = Math.min(lo[k]!, x); hi[k] = Math.max(hi[k]!, x); }
  const centre = [0, 1, 2].map((k) => (lo[k]! + hi[k]!) / 2) as Point;
  const strokes: Stroke[] = [];
  const end = (): boolean => { const j = endStroke(mesh); if (!j || !j.P.size) return false; strokes.push(j); if (strokes.length > 50) strokes.shift(); changed++; return true; };
  let changed = 0;
  return {
    body, centre, half: Math.max(1, ...[0, 1, 2].map((k) => (hi[k]! - lo[k]!) / 2)),
    buffers: () => buffers(mesh),
    pick: (eye, dir) => pick(mesh, eye, dir),
    stroke: () => { end(); beginStroke(mesh); },
    dab(brush, at, radius, strength, detail, mirror) {
      dab(mesh, brush, at, radius, strength, detail);
      // (mirrored left to right about the body's middle)
      if (mirror && Math.abs(at[0] - centre[0]) > radius * 0.3) dab(mesh, brush, [2 * centre[0] - at[0], at[1], at[2]], radius, strength, detail);
    },
    end: () => { end(); },
    abort() { if (end()) { undoStroke(mesh, strokes.pop()!); changed--; } },
    undo() {
      end();
      const j = strokes.pop();
      if (!j) return false;
      undoStroke(mesh, j);
      changed--;
      return true;
    },
    canUndo: () => strokes.length > 0,
    changed: () => changed > 0,
    count: () => ({ triangles: mesh.live, most: MAX_SCULPT_TRIANGLES, full: mesh.capped || mesh.live >= MAX_SCULPT_TRIANGLES }),
    command(s) {
      end();
      if (changed <= 0) return null;
      const b = buffers(mesh), data = packShells([{ vertices: b.vertices, triangles: b.triangles }]);
      // (sculpted again right after: the same step is changed, not a second copy of the mesh kept)
      const last = s.steps[s.steps.length - 1];
      return last?.type === "sculpt" && last.params.body === body
        ? { type: "setStepParams", id: last.id, params: { data } }
        : { type: "addStep", step: { id: nextId(s, "s"), type: "sculpt", parts: [], params: { body, data } } };
    },
  };
}
