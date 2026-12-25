// Named parameters in the scene (`dec_named_parameters`): the commands that make, change and take away a parameter, and tie a number of a step to a formula.
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Scene, Step, Relation } from "./scene.ts";
import { removeClearance, renameClearance } from "./fits.ts";
import { evaluate, evaluateAll, nameOk, usesOf } from "./parameters.ts";
import { kindsOf, learn, withMarks, stepKind, relationKind } from "./paramtypes.ts";

/** The values of the scene's parameters. */
export const valuesOf = (s: Scene): Record<string, number> => evaluateAll(s.parameters ?? {}).values;

/** A step with the given keys no longer tied to a formula (the number it has stays). */
export function unlinked(st: Step, keys: readonly string[]): Step {
  if (!st.links || !keys.some((k) => k in st.links!)) return st;
  const links = Object.fromEntries(Object.entries(st.links).filter(([k]) => !keys.includes(k)));
  const { links: _old, ...rest } = st;
  return Object.keys(links).length ? { ...rest, links } : rest;
}

/** A dimension of a sketch no longer tied to a formula (the number it has stays). */
export function relationUnlinked(r: Relation): Relation {
  if (r.link === undefined) return r;
  const { link: _old, ...rest } = r;
  return rest;
}
/** Why a dimension of a sketch cannot have this value (a size is above 0, an angle below 360 degrees too, as its bubble says of a typed number), or null. */
const sizeWhy = (r: Relation, v: number): string | null => (r.kind === "angle" || r.kind === "arcAngle" ? (v > 0 && v < 360 ? null : "an angle is above 0 and below 360 degrees") : v > 0 ? null : "a size is above 0");
/** The dimensions of sketches that are tied to a formula, made again from the parameters (`in_2691` question 12 a). A formula that cannot be made, or gives no size, leaves the number as it was; one whose number stays is left as it is. */
function refreshRelations(s: Scene, values: Readonly<Record<string, number>>): Scene {
  let changed = false;
  const relations = s.relations.map((r) => {
    if (r.link === undefined) return r;
    const v = evaluate(r.link, values);
    if (typeof v !== "number" || v === r.value || sizeWhy(r, v)) return r;
    changed = true;
    return { ...r, value: v };
  });
  return changed ? { ...s, relations } : s;
}
/** Every tied number of every step, and of every dimension of a sketch, made again from the parameters. A formula that cannot be made leaves the number as it was. */
export function refreshParameters(s0: Scene): Scene {
  const values = valuesOf(s0);
  const s = refreshRelations(s0, values);
  let changed = false;
  const steps = s.steps.map((st) => {
    if (!st.links) return st;
    const params = { ...st.params };
    for (const [k, f] of Object.entries(st.links)) { const v = evaluate(f, values); if (typeof v === "number") params[k] = v; }
    changed = true;
    return { ...st, params };
  });
  return changed ? { ...s, steps } : s;
}
const withParameters = (s: Scene, parameters: Record<string, string>): Scene => {
  const { parameters: _old, ...rest } = s;
  return Object.keys(parameters).length ? { ...rest, parameters } : rest;
};

/** `as`: how the text was entered. "in": a plain number typed while inches are in use, kept as typed until it is used (`paramtypes.ts`); "length": typed with a unit. */
export function setParameter(s0: Scene, name: string, expr: string, as?: "in" | "length"): Result<Scene> {
  if (!nameOk(name)) return err(`"${name}" cannot be a parameter's name: use a word of letters, digits and _ that does not start with a digit, and is not a function or pi`);
  const text = expr.trim().replace(/^=/, "");
  // (the record of what it is, before its new formula is read)
  const types = { ...(s0.paramTypes ?? {}) };
  let pending = (s0.paramInches ?? []).filter((n) => n !== name);
  if (as === "length") types[name] = "length";
  if (as === "in" && Number.isFinite(Number(text))) {
    const known = kindsOf(s0)[name];
    if (known === undefined && !s0.fits?.clearances.includes(name)) pending = [...pending, name];
  }
  let s = withMarks(s0, types, pending);
  // (a formula given to a parameter that is known to be something: what it names is that too)
  const kind = kindsOf(s0)[name] ?? types[name];
  if (kind) s = learn({ ...s, parameters: { ...(s.parameters ?? {}), [name]: text } }, text, kind);
  const next = { ...(s.parameters ?? {}), [name]: text };
  const { errors } = evaluateAll(next);
  const bad = Object.entries(errors)[0];
  if (bad) return err(`${bad[0]}: ${bad[1]}`);
  // a dimension of a sketch that follows it must still be a size (`in_2691` question 12 a): refused here, in words, not left behind at its old number without a word
  const values = evaluateAll(next).values;
  for (const r of s.relations) {
    const v = r.link === undefined ? null : evaluate(r.link, values);
    const why = typeof v === "number" ? sizeWhy(r, v) : null;
    if (why) return err(`a dimension of a sketch follows ${r.link}, which would be ${Math.round((v as number) * 1e4) / 1e4}: ${why}`);
  }
  return ok(refreshParameters(withParameters(s, next)));
}

export function removeParameter(s: Scene, name: string): Result<Scene> {
  if (!(name in (s.parameters ?? {}))) return err(`parameter ${name} does not exist`);
  const by = Object.entries(s.parameters!).find(([n, f]) => n !== name && usesOf(f).includes(name));
  if (by) return err(`${by[0]} uses ${name}`);
  const step = s.steps.find((st) => Object.values(st.links ?? {}).some((f) => usesOf(f).includes(name)));
  if (step) return err(`step ${step.id} uses ${name}`);
  const rel = s.relations.find((r) => r.link !== undefined && usesOf(r.link).includes(name));
  if (rel) return err(`a dimension of a sketch (${rel.kind}, ${rel.link}) uses ${name}`);
  const fit = s.fits?.groups.find((g) => g.clearance === name);
  if (fit) return err(`the clearance group ${fit.name} uses ${name}`);
  const { [name]: _gone, ...rest } = s.parameters!;
  const { [name]: _type, ...types } = s.paramTypes ?? {};
  const out = withMarks(s, types, (s.paramInches ?? []).filter((n) => n !== name));
  return ok(withParameters(out.fits ? { ...out, fits: removeClearance(out.fits, name) } : out, rest));
}

/** The name changes wherever it stands: its own entry, the formulas of parameters, steps and dimensions, and the clearances. */
export function renameParameter(s: Scene, from: string, to0: string): Result<Scene> {
  const to = to0.trim(), defs = s.parameters ?? {};
  if (!(from in defs)) return err(`parameter ${from} does not exist`);
  if (to === from) return ok(s);
  if (!nameOk(to)) return err(`"${to}" cannot be a parameter's name: use a word of letters, digits and _ that does not start with a digit, and is not a function or pi`);
  if (to in defs) return err(`parameter ${to} already exists`);
  const word = new RegExp(`(?<![A-Za-z0-9_])${from}(?![A-Za-z0-9_(])`, "g"); // (a parameter's name is letters, digits and _ only)
  const re = (f: string): string => f.replace(word, to);
  const types = Object.fromEntries(Object.entries(s.paramTypes ?? {}).map(([n, k]) => [n === from ? to : n, k]));
  return ok({
    ...withMarks(s, types, (s.paramInches ?? []).map((n) => (n === from ? to : n))),
    parameters: Object.fromEntries(Object.entries(defs).map(([n, f]) => [n === from ? to : n, re(f)])),
    steps: s.steps.map((st) => (st.links ? { ...st, links: Object.fromEntries(Object.entries(st.links).map(([k, f]) => [k, re(f)])) } : st)),
    relations: s.relations.map((r) => (r.link === undefined ? r : { ...r, link: re(r.link) })),
    ...(s.fits ? { fits: renameClearance(s.fits, from, to) } : {}),
  });
}

export function linkParam(s: Scene, id: string, key: string, expr: string | null): Result<Scene> {
  const st = s.steps.find((x) => x.id === id);
  if (!st) return err(`step ${id} does not exist`);
  if (expr === null) return ok({ ...s, steps: s.steps.map((x) => (x.id === id ? unlinked(x, [key]) : x)) });
  if (typeof st.params[key] !== "number") return err(`step ${id} has no number ${key}`);
  const text = expr.trim().replace(/^=/, "");
  const learned = learn(s, text, stepKind(st.type, key));
  const v = evaluate(text, valuesOf(learned));
  if (typeof v === "string") return err(v);
  const tied = { ...learned, steps: learned.steps.map((x) => (x.id === id ? { ...x, params: { ...x.params, [key]: v }, links: { ...(x.links ?? {}), [key]: text } } : x)) };
  return ok(learned.parameters === s.parameters ? tied : refreshParameters(tied));
}

/**
 * Tie the number of a dimension of a sketch (a length, a distance, a diameter, a radius, an angle) to a formula of named parameters, or let it go (`expr` null) (`dec_named_parameters`, `in_2691` question 12 a). The
 * dimension is locked at the formula's value, as a number typed into its bubble locks it (`setRelationValue`); a length is in millimetres and an angle in degrees, as the parameters are. Not a mate's number.
 */
export function linkRelation(s: Scene, id: string, expr: string | null): Result<Scene> {
  const r = s.relations.find((x) => x.id === id);
  if (!r) return err(`relation ${id} does not exist`);
  if (expr === null) return ok({ ...s, relations: s.relations.map((x) => (x.id === id ? relationUnlinked(x) : x)) });
  if (r.value === undefined || r.kind === "mate") return err("only a dimension of a sketch (a length, a distance, a diameter, a radius, an angle) can follow a parameter");
  const text = expr.trim().replace(/^=/, "");
  const learned = learn(s, text, relationKind(r.kind));
  const v = evaluate(text, valuesOf(learned));
  if (typeof v === "string") return err(v);
  const why = sizeWhy(r, v);
  if (why) return err(`${text} is ${Math.round(v * 1e4) / 1e4}: ${why}`);
  const { lapsed: _l, driven: _d, ...rest } = r;
  const tied = { ...learned, relations: learned.relations.map((x) => (x.id === id ? { ...rest, value: v, locked: true, link: text } : x)) };
  return ok(learned.parameters === s.parameters ? tied : refreshParameters(tied));
}
