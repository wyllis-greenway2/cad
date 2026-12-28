// The commands of an explosion (`operation/explosion.ts`): Explode moves each body by how far the exploded view draws it, Reassemble moves it back by as much. What is drawn on a face of a body goes with it,
// as with any move of one body.
import { apply } from "../operation/commands.ts";
import type { Command } from "../operation/commands.ts";
import { isExplosionStep, movedBy, openExplosion } from "../operation/explosion.ts";
import { nextId } from "../operation/scene.ts";
import type { Scene } from "../operation/scene.ts";
import type { Part } from "../operation/part.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { add, scale } from "../math/vec.ts";
import { carrySketches } from "./operations.ts";

type Body = Extract<Part, { kind: "body" }>;
const bodiesOf = (scene: Scene): Body[] => Object.values(scene.parts).filter((p): p is Body => p.kind === "body" && !!p.id);
const still = (v: Vec3): boolean => Math.hypot(v[0], v[1], v[2]) < 1e-5;

/** One command of Move steps, one for each body moved, each with the sketches on its faces. Made one after the other on a copy of the scene, so no two take the same new name. */
function moves(scene: Scene, list: readonly { body: Body; by: Vec3 }[], params: (first: string, body: Body, index: number) => Record<string, number | string>): Command | null {
  let cur = scene, first = "";
  const made: Command[] = [];
  for (const [index, { body, by }] of list.entries()) {
    const id = nextId(cur, "s");
    first ||= id;
    const step: Command = { type: "addStep", step: { id, type: "move", parts: [body.ref], params: { axis: 0, value: 0, vx: by[0], vy: by[1], vz: by[2], follow: 1, body: body.id!, ...params(first, body, index) } } };
    const one: Command = { type: "batch", commands: [step, ...carrySketches(cur, [], by, [0, 0, 0], 1, body.id!)] };
    const next = apply(cur, one);
    if (!next.ok) return null;
    cur = next.value;
    made.push(one);
  }
  return made.length ? { type: "batch", commands: made } : null;
}

/** The command that moves the bodies apart by `shifts` (how far the exploded view draws each), or null when none would move. */
export function explodeCommand(scene: Scene, shifts: readonly { body: Ref; shift: Vec3 }[]): Command | null {
  const list = shifts.flatMap(({ body, shift }) => { const p = scene.parts[body]; return p?.kind === "body" && p.id && !still(shift) ? [{ body: p, by: shift }] : []; });
  const moved = new Set(list.map((x) => x.body.id));
  const stays = bodiesOf(scene).filter((b) => !moved.has(b.id)).map((b) => b.id!).join(" ");
  // (each step keeps the box its body had, moved: a piece cut off it while apart lies in it, and goes back with it)
  return moves(scene, list, (first, body, index) => {
    const by = list[index]!.by, box = body.bbox;
    const where: Record<string, number> = box ? { lox: box.min[0]! + by[0], loy: box.min[1]! + by[1], loz: box.min[2]! + by[2], hix: box.max[0]! + by[0], hiy: box.max[1]! + by[1], hiz: box.max[2]! + by[2] } : {};
    return { apart: first, ...where, ...(index === 0 && stays ? { stays } : {}) } as Record<string, number | string>;
  });
}

/**
 * The command that moves the bodies of the open explosion back, and the bodies it leaves where they are because it cannot tell where they belong; null when nothing is apart or none of its bodies is left.
 * A body the explosion moved goes back by as much (and by the moves counted since, `room`). A body made since (a piece cut off) goes with the body in whose place it lies, when there is one such.
 */
export function reassembleCommand(scene: Scene): { command: Command; left: Ref[] } | null {
  const open = openExplosion(scene);
  if (!open) return null;
  const by = new Map<string, Vec3>(), room = new Map<string, Vec3>(), boxes = new Map<string, { min: Vec3; max: Vec3 }>(), stays = new Set<string>();
  for (const st of scene.steps) {
    const id = String(st.params.body), v = movedBy(st);
    if (st.params.apart === open) {
      by.set(id, v);
      for (const s of String(st.params.stays ?? "").split(" ")) if (s) stays.add(s);
      const p = st.params;
      if (p.lox !== undefined) boxes.set(id, { min: [Number(p.lox), Number(p.loy), Number(p.loz)], max: [Number(p.hix), Number(p.hiy), Number(p.hiz)] });
    } else if (st.params.room === open && !isExplosionStep(st)) room.set(id, add(room.get(id) ?? [0, 0, 0], v));
  }
  const whole = (id: string): Vec3 => add(by.get(id)!, room.get(id) ?? [0, 0, 0]);
  const list: { body: Body; by: Vec3 }[] = [], left: Ref[] = [];
  for (const body of bodiesOf(scene)) {
    const id = body.id!;
    if (by.has(id)) { list.push({ body, by: scale(whole(id), -1) }); continue; }
    if (stays.has(id) || !body.bbox) continue;
    const mid = [0, 1, 2].map((k) => (body.bbox!.min[k]! + body.bbox!.max[k]!) / 2);
    const holders = [...boxes].filter(([of, b]) => { const r = room.get(of) ?? [0, 0, 0]; return mid.every((m, k) => m >= b.min[k]! + r[k]! - 0.01 && m <= b.max[k]! + r[k]! + 0.01); });
    if (holders.length === 1) list.push({ body, by: scale(whole(holders[0]![0]), -1) });
    else left.push(body.ref);
  }
  const command = moves(scene, list, () => ({ back: open }));
  return command ? { command, left } : null;
}
