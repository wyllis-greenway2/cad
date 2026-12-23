// A push / pull made after a Cut takes the holes on the pulled face along (`dec_fastener_holes_follow_face`): at the moment of the pull, from the very face the person pulls, the step is given the holes whose
// mouth is on it (`carry`), with their hardware. `holehost.ts` then puts their drawings on the face as pulled and makes the pull before them; the History keeps its order. Nothing is marked when in doubt.
import type { Vec3 } from "../math/vec.ts";
import { sub, add, scale, dot, length, normalize } from "../math/vec.ts";
import type { Ref } from "../shared/ref.ts";
import type { Scene, Step } from "../operation/scene.ts";
import { isSuppressed } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { normalOfPlane } from "../operation/part.ts";
import type { Plane } from "../operation/part.ts";
import { holeOfStep, screwOfStep } from "../operation/fasteners.ts";
import { carriedPulls, rimRound } from "../operation/holehost.ts";
import type { HostRecord } from "../operation/holehost.ts";
import { middleOf } from "./holeadopt.ts";
import { bodyOfPart } from "../operation/roundbody.ts";

const read = (text: unknown): HostRecord | null => { if (typeof text !== "string") return null; try { const h = JSON.parse(text) as HostRecord; return h?.f ? h : null; } catch { return null; } };
const identity = (h: HostRecord): string => JSON.stringify([h.id, h.kind, h.face, h.fig, h.back, h.c, h.body]);
const flat = (p: Scene["parts"][string]): p is Plane => p?.kind === "plane" && p.origin === "body" && !p.curved && !p.rounded && !p.round && !!p.mesh?.length;

/** The words "step:host" and "step:hfar" for what a pull of this face takes along; empty when a hole that should go cannot be told. */
function carriedOn(s: Scene, face: Plane, body: string | undefined): string[] {
  const n = normalOfPlane(face);
  const onPlane = (h: HostRecord): boolean => (!h.body || !body || h.body === body) && dot(h.f!.n, n) > 1 - 1e-6 && Math.abs(dot(n, sub(h.f!.o, face.at))) < 1e-3;
  const others = Object.values(s.parts).filter((p): p is Plane => flat(p) && p !== face);
  const words: string[] = [];
  const carried: { fcut: unknown; host: string; at: Vec3; dir: Vec3 }[] = [];
  for (const st of s.steps) {
    const hole = isSuppressed(st) ? null : holeOfStep(st);
    if (!hole) continue;
    for (const key of ["host", "hfar"] as const) {
      const h = read(st.params[key]);
      if (!h || !onPlane(h)) continue;
      const down = dot(n, hole.dir);
      if (Math.abs(down) < 1e-6) return [];
      const mouth = key === "host" ? hole.at : add(hole.at, scale(hole.dir, dot(n, sub(h.f!.o, hole.at)) / down));
      if (rimRound(face, mouth, hole.size)) {
        words.push(`${st.id}:${key}`);
        carried.push({ fcut: st.params.fcut, host: identity(h), at: hole.at, dir: hole.dir });
      } else if (!others.some((f) => Math.abs(dot(normalOfPlane(f), n)) > 1 - 1e-6 && Math.abs(dot(n, sub(f.at, face.at))) < 1e-3 && rimRound(f, mouth, hole.size))) return []; // (on this plane and on no face that can be told)
    }
  }
  // the screws, washers, nuts and nut pockets of those holes, on the same face
  for (const st of s.steps) {
    const h = read(st.params.host);
    if (!h || isSuppressed(st) || holeOfStep(st) || !onPlane(h)) continue;
    const mid = screwOfStep(st)?.at ?? middleOf(s, st);
    if (mid && carried.some((c) => c.fcut === st.params.fcut && c.host === identity(h) && length(sub(sub(mid, c.at), scale(c.dir, dot(sub(mid, c.at), c.dir)))) < 1e-2)) words.push(`${st.id}:host`);
  }
  return words;
}

/** The same for a round wall made larger or smaller: the holes on that wall (its axis and radius). */
function carriedOnWall(s: Scene, p: Record<string, number | string>): string[] {
  const c: Vec3 = [Number(p.ccx), Number(p.ccy), Number(p.ccz)];
  const d: Vec3 = p.cdx !== undefined ? normalize([Number(p.cdx), Number(p.cdy), Number(p.cdz)]) : ([0, 1, 2].map((k) => (k === Number(p.cax) ? 1 : 0)) as unknown as Vec3);
  const on = (h: HostRecord): boolean => h.kind === "face" && h.f!.r !== undefined && Math.abs(Math.abs(h.f!.r) - Number(p.cr)) < 1e-3 && Math.abs(dot(h.f!.u, d)) > 1 - 1e-6 && length(sub(sub(h.f!.o, c), scale(d, dot(sub(h.f!.o, c), d)))) < 1e-3;
  return s.steps.flatMap((st) => (isSuppressed(st) ? [] : (["host", "hfar"] as const).flatMap((key) => { const h = read(st.params[key]); return h && on(h) ? [`${st.id}:${key}`] : []; })));
}

/** The command with every new push / pull of a flat face or a round wall given the holes it takes along (`adopt`: records being given to older holes in the same step). */
export function markPulls(s: Scene, c: Command, adopt: readonly Command[] = []): Command {
  if (c.type === "batch") {
    const commands = c.commands.map((x) => markPulls(s, x, adopt));
    return commands.some((x, i) => x !== c.commands[i]) ? { ...c, commands } : c;
  }
  if (c.type !== "addStep" || c.step.type !== "pushPull") return c;
  const p = c.step.params;
  const wall = p.cax !== undefined && Number(p.cmove) !== 1;
  if ((!wall && p.nx === undefined) || p.region || p.preview || !(Math.abs(Number(p.depth)) > 0) || !s.steps.some((st) => holeOfStep(st))) return c;
  const ref = c.step.parts[0] as Ref | undefined, face = ref ? s.parts[ref] : undefined;
  if (!wall && (!face || !flat(face))) return c;
  const given = new Map(adopt.flatMap((a) => (a.type === "setStepParams" ? [[a.id, a.params] as const] : [])));
  const scene: Scene = given.size ? { ...s, steps: s.steps.map((x) => (given.has(x.id) ? { ...x, params: { ...x.params, ...given.get(x.id) } } : x)) } : s;
  const owner = wall ? null : bodyOfPart(s, face!.ref), id = owner ? (s.parts[owner] as { id?: string } | undefined)?.id : undefined;
  const words = wall ? carriedOnWall(scene, p) : carriedOn(scene, face as Plane, id);
  if (!words.length) return c;
  const step: Step = { ...c.step, params: { ...p, carry: words.join(" ") } };
  return carriedPulls([...scene.steps, step]).has(scene.steps.length) ? { ...c, step } : c;
}
