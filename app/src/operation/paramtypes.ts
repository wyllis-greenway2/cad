// What a named parameter is (`dec_named_parameters`, `in_3488` answer 22): a length, an angle, a plain number (a count, a factor) or a clearance. It is read from what follows it, so nothing has to be chosen; what was
// learned is kept (`Scene.paramTypes`), so a tie taken away does not change what the parameter is. Pure: no screen.
import type { Scene } from "./scene.ts";
import { parseExpr, usesOf, type ExprNode } from "./parameters.ts";

export type ParamKind = "length" | "angle" | "number";
export type ParamType = ParamKind | "clearance";

const MM_PER_INCH = 25.4;

/** What a step's number is: an angle (a revolve, a turn), a plain number (a scale's factor) or a length. */
export const stepKind = (type: string | undefined, key: string): ParamKind => (key === "angle" || (type === "rotate" && key === "value") ? "angle" : type === "scale" && key === "value" ? "number" : "length");
/** What a dimension of a sketch is. */
export const relationKind = (kind: string): ParamKind => (kind === "angle" || kind === "arcAngle" ? "angle" : "length");

/** A name, what it is, and whether that is certain (a number's own box, a sum, a constant times it) or one reading of a product or quotient of two names. */
type Found = [string, ParamKind, boolean][];
const hasNames = (x: ExprNode): boolean => (x.k === "name" ? x.n !== "pi" : x.k === "neg" ? hasNames(x.a) : x.k === "bin" ? hasNames(x.a) || hasNames(x.b) : x.k === "call" ? x.args.some(hasNames) : false);
const isTrig = (f: string): boolean => f === "sin" || f === "cos" || f === "tan";
/** Whether a side of a product can be the length: it names something, and not only angles under a sine. */
const lengthish = (x: ExprNode): boolean => (x.k === "name" ? x.n !== "pi" : x.k === "neg" ? lengthish(x.a) : x.k === "bin" ? lengthish(x.a) || lengthish(x.b) : x.k === "call" ? !isTrig(x.f) && x.args.some(lengthish) : false);
/** What the names of a formula are when its value is a `want`: the terms of a sum are what the sum is; of a product or a quotient of lengths one side is the length and the other a plain number; what a sine is taken of is an angle. */
function namesIn(x: ExprNode, want: ParamKind, sure: boolean, known: Readonly<Record<string, ParamKind>>, out: Found): void {
  if (x.k === "name") { if (x.n !== "pi") out.push([x.n, want, sure]); return; }
  if (x.k === "neg") return namesIn(x.a, want, sure, known, out);
  if (x.k === "call") { for (const a of x.args) namesIn(a, isTrig(x.f) ? "angle" : want, sure, known, out); return; }
  if (x.k !== "bin") return;
  if (x.op === "+" || x.op === "-") { namesIn(x.a, want, sure, known, out); namesIn(x.b, want, sure, known, out); return; }
  if (x.op === "*") {
    // (a side that is already known to be what the product is leaves the other a factor; else the first side that can be a length is it, "wall * half")
    const second = !lengthish(x.a) || (x.b.k === "name" && known[x.b.n] === want && !(x.a.k === "name" && known[x.a.n] === want));
    const main = second ? x.b : x.a, other = second ? x.a : x.b;
    const two = lengthish(x.a) && lengthish(x.b);
    namesIn(main, want, sure && !two, known, out);
    if (!(main.k === "name" && other.k === "name" && main.n === other.n)) namesIn(other, "number", sure && !two, known, out); // ("w * w": w is the length)
    return;
  }
  namesIn(x.a, want, sure && !(x.op === "/" && lengthish(x.b)), known, out);
  namesIn(x.b, "number", false, known, out);
}
function found(expr: string, want: ParamKind, known: Readonly<Record<string, ParamKind>>): Found {
  const n = parseExpr(expr);
  const out: Found = [];
  if (typeof n !== "string") namesIn(n, want, true, known, out);
  return out;
}
type Said = { kind: ParamKind; sure: boolean };
/** A kind said twice: the certain one wins (a depth that is "pitch" outweighs "width / pitch"); of two as certain, an angle or a plain number wins over a length, which is what a name is taken for when nothing says more. */
const wins = (was: Said | undefined, kind: ParamKind, sure: boolean): boolean => was === undefined || (was.sure !== sure ? sure : was.kind === "length" && kind !== "length");

/** The kinds the names of `ties` (formula and what it drives) have, followed into the formulas of the parameters they name. */
function follow(defs: Readonly<Record<string, string>>, ties: readonly (readonly [string, ParamKind])[], known: Readonly<Record<string, ParamKind>>): Record<string, Said> {
  const out: Record<string, Said> = {};
  const todo: Found = ties.flatMap(([f, k]) => found(f, k, known));
  while (todo.length) {
    const [n, kind, sure] = todo.shift()!;
    if (!(n in defs) || !wins(out[n], kind, sure)) continue;
    out[n] = { kind, sure };
    const now = { ...known, ...Object.fromEntries(Object.entries(out).map(([m, s]) => [m, s.kind])) };
    todo.push(...found(defs[n]!, kind, now).map(([m, k, s]): Found[number] => [m, k, s && sure]));
  }
  return out;
}

/** The kind of each parameter that something says: what follows it now, else what was learned before. A parameter with no entry is not known yet. */
export function kindsOf(s: Scene): Record<string, ParamKind> {
  const defs = s.parameters ?? {}, kept = s.paramTypes ?? {};
  const ties: [string, ParamKind][] = [
    ...s.steps.flatMap((st) => Object.entries(st.links ?? {}).map(([k, f]): [string, ParamKind] => [f, stepKind(st.type, k)])),
    ...s.relations.filter((r) => r.link !== undefined).map((r): [string, ParamKind] => [r.link!, relationKind(r.kind)]),
    ...(s.fits?.clearances ?? []).map((c): [string, ParamKind] => [c, "length"]),
  ];
  const out: Record<string, ParamKind> = { ...kept };
  for (const [n, said] of Object.entries(follow(defs, ties, kept))) if (said.sure || !(n in kept)) out[n] = said.kind;
  // (a formula nothing follows still says which of its names are factors or angles: "wall / parts")
  for (const [m, f] of Object.entries(defs)) for (const [n, k] of found(f, out[m] ?? "length", out)) if (k !== "length" && n in defs && (out[n] === undefined)) out[n] = k;
  return out;
}
/** The parameters whose value comes from a number still as typed in inches: themselves, or through their formula. */
export function pendingNames(s: Scene): Set<string> {
  const out = new Set(s.paramInches ?? []), defs = s.parameters ?? {};
  for (let more = out.size > 0; more; ) {
    more = false;
    for (const [n, f] of Object.entries(defs)) if (!out.has(n) && usesOf(f).some((m) => out.has(m))) { out.add(n); more = true; }
  }
  return out;
}
/** What the parameter is, or null while nothing says. */
export function paramType(s: Scene, name: string, kinds: Readonly<Record<string, ParamKind>> = kindsOf(s)): ParamType | null {
  return s.fits?.clearances.includes(name) ? "clearance" : kinds[name] ?? null;
}

/**
 * The names of `formula` are now used as a `want`: what each is, is kept. A number typed while inches were in use and not used yet (`Scene.paramInches`, kept as typed) is turned into millimetres if it is a length,
 * and stays as typed if it is an angle or a plain number. The same scene when nothing changes.
 */
export function learn(s: Scene, formula: string, want: ParamKind): Scene {
  const defs = s.parameters ?? {};
  if (!usesOf(formula).some((n) => n in defs)) return s;
  const got = follow(defs, [[formula, want]], kindsOf(s));
  const types = { ...(s.paramTypes ?? {}) }, next = { ...defs };
  let pending = s.paramInches ?? [], changed = false;
  for (const [n, { kind: k, sure }] of Object.entries(got)) {
    if (pending.includes(n)) {
      if (k === "length") next[n] = String(Math.round(Number(next[n]) * MM_PER_INCH * 1e9) / 1e9);
      pending = pending.filter((x) => x !== n);
      changed = true;
    }
    if (types[n] !== k && (sure || types[n] === undefined)) { types[n] = k; changed = true; }
  }
  return changed ? withMarks({ ...s, parameters: next }, types, pending) : s;
}

/** The scene with these two records, each left out while it is empty (a file with no parameter has neither). */
export function withMarks(s: Scene, types: Readonly<Record<string, ParamKind>>, inches: readonly string[]): Scene {
  const { paramTypes: _t, paramInches: _i, ...rest } = s;
  return { ...rest, ...(Object.keys(types).length ? { paramTypes: types } : {}), ...(inches.length ? { paramInches: inches } : {}) };
}
