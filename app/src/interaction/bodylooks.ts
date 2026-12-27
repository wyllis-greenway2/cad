// What is said when a change of the History leaves a body's name, colour, glass or material, or the body a Move names, somewhere else or nowhere (a cut removed, suppressed or moved makes the pieces of a body anew).
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import type { Part } from "../operation/part.ts";
import { isSuppressed } from "../operation/scene.ts";
const stepOfBody = (id: string): string => id.replace(/^x_/, "").replace(/\.\d+$/, ""); // (as `panels.ts` reads it)

export const LOOKS_MOVED = "a name, colour or move may now be on another body, or on none: check the bodies, or undo";

/** Whether a command takes steps out of the History, suppresses them or puts them in another order. */
export const reshuffles = (c: Command): boolean => (c.type === "batch" ? c.commands.some(reshuffles) : c.type === "removeStep" || c.type === "suppressStep" || c.type === "moveSteps");

type Body = Extract<Part, { kind: "body" }>;
const bodiesOf = (s: Scene): Map<string, Body> => new Map(Object.values(s.parts).flatMap((p) => (p.kind === "body" && p.id && p.bbox ? [[p.id, p] as const] : [])));
const sameSolid = (a: Body, b: Body): boolean => (["min", "max"] as const).every((e) => a.bbox![e].every((v, i) => Math.abs(v - b.bbox![e][i]!) < 1e-4)) && Math.abs((a.volume ?? 0) - (b.volume ?? 0)) <= 1e-6 * Math.max(1, a.volume ?? 0);

/** `unmade`: the steps the change left unable to be made, which is said in its own words. */
export function looksMoved(before: Scene, after: Scene, unmade: ReadonlySet<string>): boolean {
  const was = bodiesOf(before), now = bodiesOf(after);
  const dropped = new Set(before.steps.filter((st) => { const q = after.steps.find((x) => x.id === st.id); return !q || (isSuppressed(q) && !isSuppressed(st)); }).map((st) => st.id));
  const moved = new Set(after.steps.flatMap((st) => (!isSuppressed(st) && typeof st.params.body === "string" ? [st.params.body] : [])));
  return [...was].some(([id, b]) => {
    const own = isLooked(before, id);
    if (!own && !moved.has(id)) return false;
    const maker = stepOfBody(id);
    if (dropped.has(maker) || unmade.has(maker)) return false; // (the body went with its own step: the name is kept for when it is back)
    const n = now.get(id);
    if (!n) return own;
    return !sameSolid(b, n) && [...now].some(([other, q]) => other !== id && sameSolid(b, q)); // (another body is exactly where this one was)
  });
}

// (colour, glass and shine are kept under the body's own name, `bodyKeyOf`: the ref of a lone body is another)
const looked = (s: Scene, id: string): (string | number | boolean | undefined)[] => { const key = `b/${id}/o` as Body["ref"]; return [s.names?.[id], s.materials?.[id], s.bodyColors?.[key], s.bodyGlass?.[key], s.bodyGloss?.[key]]; };
const isLooked = (s: Scene, id: string): boolean => looked(s, id).some((v) => v !== undefined);
const movedBodies = (s: Scene): Set<string> => new Set(s.steps.flatMap((st) => (!isSuppressed(st) && typeof st.params.body === "string" ? [st.params.body] : [])));
/** Whether there is anything a change could leave on another body: a body with a name or a look of its own, or one a step names. */
export function anyLooked(s: Scene): boolean {
  const named = movedBodies(s);
  return [...bodiesOf(s)].some(([id]) => named.has(id) || isLooked(s, id));
}
const holdsMiddle = (outer: Body, b: Body): boolean => outer.bbox!.min.every((v, i) => { const c = (b.bbox!.min[i]! + b.bbox!.max[i]!) / 2; return c >= v - 1e-4 && c <= outer.bbox!.max[i]! + 1e-4; });
/**
 * A changed number or drawing that makes two bodies one again (a cut that no longer parts them): the one body has one name and one colour, and a step that names it now works on the whole of it. A piece the change
 * cut away is not this (no body took its place), and nor is a body whose own step went.
 */
export function looksJoined(before: Scene, after: Scene, unmade: ReadonlySet<string>): boolean {
  const was = bodiesOf(before), now = bodiesOf(after), moved = movedBodies(before);
  // (which bodies a Combine takes is chosen by the person: joining them is what was asked)
  const combined = (s: Scene): string => JSON.stringify(s.steps.flatMap((st) => (st.type === "combine" ? [[st.id, st.parts, st.params]] : [])));
  if (combined(before) !== combined(after)) return false;
  // (and a step put in among the old ones is as much asked for as one added at the end; a body that is now under another name, as it was, is said all the same)
  const put = after.steps.some((st) => !isSuppressed(st) && !before.steps.some((q) => q.id === st.id));
  return [...was].some(([id, b]) => {
    const n = now.get(id);
    if (n && sameSolid(b, n)) return false;
    const mine = looked(before, id);
    const differs = (other: string): boolean => moved.has(other) || looked(after, other).some((v, i) => mine[i] !== undefined && v !== mine[i]);
    const maker = stepOfBody(id), step = after.steps.find((st) => st.id === maker);
    if (!step || isSuppressed(step) || unmade.has(maker)) return false;
    if ((moved.has(id) || isLooked(before, id)) && [...now].some(([other, q]) => other !== id && !was.has(other) && sameSolid(b, q) && (moved.has(id) || differs(other)))) return true;
    if (put || n) return false;
    return [...now].some(([other, q]) => {
      const p = was.get(other);
      return !!p && ((q.volume ?? 0) >= (p.volume ?? 0) + 0.9 * (b.volume ?? 0) || (!holdsMiddle(p, b) && holdsMiddle(q, b))) && differs(other);
    });
  });
}
type Vec = [number, number, number];
const middle = (b: Body): Vec => [0, 1, 2].map((i) => (b.bbox!.min[i]! + b.bbox!.max[i]!) / 2) as Vec;
const apart = (a: Vec, b: Vec): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** `v` turned by `deg` about the line along `axis` (right hand). */
function turnedAbout(v: Vec, axis: Vec, deg: number): Vec {
  const l = Math.hypot(...axis) || 1, k = axis.map((x) => x / l) as Vec, a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const kv = k[0] * v[0] + k[1] * v[1] + k[2] * v[2], cr: Vec = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
  return v.map((x, i) => x * c + cr[i]! * s + k[i]! * kv * (1 - c)) as Vec;
}
/** Where each of these bodies stands from the middle of them all, by volume. */
function fromCentre(bodies: [string, Body][]): Map<string, Vec> {
  const all = bodies.reduce((v, [, b]) => v + (b.volume ?? 0), 0) || 1;
  const c = [0, 1, 2].map((i) => bodies.reduce((v, [, b]) => v + middle(b)[i]! * (b.volume ?? 0), 0) / all);
  return new Map(bodies.map(([id, b]) => [id, middle(b).map((x, i) => x - c[i]!) as Vec]));
}
/** The steps whose bodies are pieces of one another: a cut's record (`pieces`) names each body it parted, and the pieces it made are its own. */
function partedBy(steps: Scene["steps"]): Set<string>[] {
  const families: Set<string>[] = [];
  for (const st of steps) {
    if (typeof st.params.pieces !== "string" || isSuppressed(st)) continue;
    for (const [body] of JSON.parse(st.params.pieces) as [string][]) {
      const joined = new Set([st.id, stepOfBody(body)]);
      for (let k = families.length - 1; k >= 0; k--) if ([...joined].some((m) => families[k]!.has(m))) for (const m of families.splice(k, 1)[0]!) joined.add(m);
      families.push(joined);
    }
  }
  return families;
}
/**
 * A turn put in, taken out, suppressed, or its angle changed, in front of a cut that parts the body turned: the cut stays where it is and the body turns under it. Where the material of a named or coloured
 * piece (or one a step moves), turned by what the turn changed, is still on the piece that has its name, nothing is said (a small angle, a turn about the line across the cut); where it has gone to a piece
 * with another name, or half way to one, which of the two is meant cannot be told.
 */
export function looksTurned(before: Scene, after: Scene): boolean {
  const moved = movedBodies(after);
  const angle = (st: Scene["steps"][number] | undefined): number => (st && !isSuppressed(st) ? Number(st.params.value ?? 0) : 0);
  const gone = before.steps.filter((st) => !after.steps.some((q) => q.id === st.id));
  return [...after.steps, ...gone].some((st) => {
    if (st.type !== "rotate") return false;
    const by = angle(after.steps.find((q) => q.id === st.id)) - angle(before.steps.find((q) => q.id === st.id));
    if (Math.abs(by % 360) < 1e-6) return false;
    const i = after.steps.indexOf(st), then = new Set(before.steps.slice(before.steps.indexOf(st) + 1).map((q) => q.id));
    const behind = i >= 0 ? after.steps.slice(i + 1) : after.steps.filter((q) => then.has(q.id));
    const n = Number(st.params.axis ?? 0), axis = (st.params.dx !== undefined ? [Number(st.params.dx), Number(st.params.dy), Number(st.params.dz)] : [0, 1, 2].map((a) => (a === n ? 1 : 0))) as Vec;
    const turned = typeof st.params.body === "string" ? stepOfBody(st.params.body) : null;
    return partedBy(behind).some((family) => {
      if (turned !== null && !family.has(turned)) return false;
      const [was, is] = [before, after].map((scene) => [...bodiesOf(scene)].filter(([id]) => family.has(stepOfBody(id)))) as [[string, Body][], [string, Body][]];
      // (a body in one piece has nowhere else for its name to go; a turn that gives every body the solid it was has changed nothing to see)
      if (was.length < 2 || was.every(([id, b]) => is.some(([other, q]) => other === id && sameSolid(b, q)))) return false;
      const stood = fromCentre(was), stands = fromCentre(is);
      return was.some(([id]) => {
        if (!isLooked(before, id) && !moved.has(id)) return false;
        const there = turnedAbout(stood.get(id)!, axis, by), mine = JSON.stringify(looked(before, id));
        const alike = ([other]: [string, Body]): boolean => (moved.has(id) ? other === id : JSON.stringify(looked(after, other)) === mine);
        const near = (list: [string, Body][]): number => Math.min(Infinity, ...list.map(([other]) => apart(there, stands.get(other)!)));
        return !(near(is.filter(alike)) < 0.9 * near(is.filter((q) => !alike(q))) || is.every(alike));
      });
    });
  });
}

export const PULL_JOINED = "this pull joined two bodies into one: undo if that was not meant";
export const PULL_REMOVED = "this pull took a whole body away: undo if that was not meant";
export const PULL_BOTH = "another body shares this round wall and changed with it: undo, or Unlink to change one alone";
/** What a change of a round wall's radius did to the bodies that were not picked: the circle is one, whatever the bodies cut from what it made. `part`: the wall picked is a piece of a round wall that the circle adds material with. */
export function wallPullSaid(before: Scene, after: Scene, picked: string | undefined, part: boolean): string | null {
  const was = bodiesOf(before), now = bodiesOf(after);
  const volume = (m: Map<string, Body>): number => [...m.values()].reduce((a, b) => a + (b.volume ?? 0), 0);
  if (now.size < was.size) return volume(now) >= volume(was) ? PULL_JOINED : PULL_REMOVED;
  if (!part) return null; // (all the way round on the picked body: a hole through two parts is one hole, and both changing with it is what was asked)
  // (a repeat's copy changes with what it is a copy of, which is what a repeat is)
  const copy = (id: string): boolean => after.steps.some((st) => st.id === stepOfBody(id) && st.type === "pattern");
  if (picked !== undefined && copy(picked)) return null;
  return [...was].some(([id, b]) => id !== picked && !copy(id) && now.has(id) && Math.abs((now.get(id)!.volume ?? 0) - (b.volume ?? 0)) > 1e-6 * Math.max(1, b.volume ?? 0)) ? PULL_BOTH : null;
}
