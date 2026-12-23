// TRIAL, shadow only (`dec_trial_permanent_ids`, `in_3199`): every face carries a set of permanent ids, carried by the kernel's own record of what each face became, beside the names the app uses. Nothing reads them:
// no name, no file and no body is changed by them. Off unless the environment variable PERMID is set (read once; in a page there is no `process`, so it is off).
// Ids are kept for one step at a time in a working map (face identity -> ids), seeded from the ids of the step's input bodies, and left on the step's result as `value.permids` (in the order of `facesOf`), so an
// answer kept from before brings its own ids with it and a face that two steps share cannot pass ids from one to the other.
import { getOC, cast, Shape } from "replicad";
import { facesOf } from "./topo.mjs";

export const ON = typeof process !== "undefined" && !!process.env?.PERMID;

/** Faults of the trial itself (never of the model): the step goes on, the fault is counted and said by the runner. */
export const faults = [];
const safely = (where, fn) => { try { return fn(); } catch (e) { if (faults.length < 50) faults.push(`${where}: ${String(e?.message ?? e)}`); return undefined; } };

let working = null; // hash -> [{ face, ids: Set }]; null outside a step
let opId = "";
let refsSaid = null;
let aside = []; // (bodies the step may be made from that are neither its target nor among `others`)

const entryOf = (face) => working.get(face.hashCode)?.find((x) => x.face.wrapped.IsSame(face.wrapped));
const idsOf = (face) => entryOf(face)?.ids;
function addIds(face, ids) {
  if (!ids.size) return;
  const e = entryOf(face);
  if (e) { for (const id of ids) e.ids.add(id); return; }
  const h = face.hashCode, list = working.get(h);
  if (list) list.push({ face, ids: new Set(ids) }); else working.set(h, [{ face, ids: new Set(ids) }]);
}

/** A builder's record: each face of the inputs passes its ids to the faces it was modified into; with `generated` (hollow), a face made from one gets ids derived from its ids, `<op>:in(<id>)`. */
export function record(builder, inputs, generated = false) {
  if (!ON || !working) return;
  safely("record", () => {
    const made = []; // (all worked out from the ids as they were, written after: an output may be the very face of an input)
    const read = (method, old, ids) => {
      const list = builder[method](old.wrapped);
      if (list.IsEmpty()) return;
      const copy = new (getOC().NCollection_List_TopoDS_Shape)(list);
      try {
        while (!copy.IsEmpty()) {
          const face = cast(copy.First());
          copy.RemoveFirst();
          if (face.constructor.name === "Face") made.push({ face, ids });
        }
      } finally { copy.delete(); }
    };
    for (const input of inputs) for (const old of facesOf(input)) {
      const ids = idsOf(old);
      if (!ids) continue;
      read("Modified", old, new Set(ids));
      if (generated) read("Generated", old, new Set([...ids].map((id) => `${opId}:in(${id})`)));
    }
    for (const m of made) addIds(m.face, m.ids);
  });
}

/** A copy of a body in a repeat: its ids get the instance key (`<id>@<op>.<key>`), so a copy's face is not the source's. `shape` is the copy, already moved. */
export function instance(shape, key) {
  if (ON && working) safely("instance", () => {
    for (const face of facesOf(shape)) {
      const e = entryOf(face);
      if (e) e.ids = new Set([...e.ids].map((id) => `${id}@${opId}.${key}`));
    }
  });
  return shape;
}

// A move, turn, mirror or scale keeps the order of the faces: ids pass by place in that order. (The library deletes the shape it moved, so they are read first.)
if (ON) {
  for (const method of ["translate", "rotate", "mirror", "scale"]) {
    const original = Shape.prototype[method];
    Shape.prototype[method] = function (...args) {
      const before = working?.size ? safely(method, () => facesOf(this).map((f) => idsOf(f))) : undefined;
      const moved = original.apply(this, args);
      if (before?.some(Boolean)) safely(method, () => {
        const after = facesOf(moved);
        if (after.length !== before.length) throw new Error(`face count changed by ${method}: ${before.length} to ${after.length}`);
        after.forEach((f, i) => { if (before[i]) addIds(f, before[i]); });
      });
      return moved;
    };
  }
}

/** `reshape` rebuilds the body from polygons. It reports each new flat piece with the face it came from (`from`, its place in `facesOf(body)`) and a point inside it (`inside`): the face of the result that holds that point gets that face's ids. */
export function reshaped(body, went, result) {
  if (!ON || !working) return;
  safely("reshape", () => {
    const old = facesOf(body).map((f) => idsOf(f));
    const made = facesOf(result);
    const oc = getOC();
    for (const w of went) {
      const ids = old[w.from];
      if (!ids || !w.inside) continue;
      const p = new oc.gp_Pnt(w.inside[0], w.inside[1], w.inside[2]);
      const mk = new oc.BRepBuilderAPI_MakeVertex(p);
      const vertex = mk.Vertex();
      for (const f of made) {
        const d = new oc.BRepExtrema_DistShapeShape();
        d.LoadS1(vertex); d.LoadS2(f.wrapped); d.Perform();
        const on = d.IsDone() && d.Value() < 1e-6;
        d.delete();
        if (on) { addIds(f, ids); break; }
      }
      mk.delete(); p.delete();
    }
  });
}

/** Names and ids of the faces of the input bodies of a step. */
function inputFaces(inputs) {
  const out = [];
  inputs.forEach((v, body) => {
    const byHash = v.faceNames?.byHash;
    const also = new Map((v.faceNames ?? []).filter((x) => x.also).map((x) => [x.name, x.also]));
    facesOf(v.shape).forEach((face, i) => {
      const name = byHash?.get(face.hashCode);
      out.push({ body, face, name, names: name ? [name, ...(also.get(name) ?? [])] : [], ids: v.permids?.ids[i] ?? [] });
    });
  });
  return out;
}

/** The face names a step's own references hold (`ref`, `refs`, `keep`; an edge's name is its two faces'). */
function namedByStep(op) {
  const out = [];
  for (const r of [op.ref, op.refs, op.keep].flat()) {
    if (typeof r?.name !== "string") continue;
    if (op.type === "edgeMod") for (const part of r.name.replace(/#\d+$/, "").split("|")) out.push(part);
    else out.push(r.name);
  }
  return out;
}

/** Before a step: the working map is seeded from the input bodies (and `extra`, a round's `together.base`), and what the step's references would find by id is looked up. */
export function begin(op, inputs, extra = []) {
  if (!ON) return;
  working = new Map();
  opId = op.id;
  refsSaid = null;
  aside = extra;
  safely("begin", () => {
    const faces = inputFaces(inputs);
    for (const f of [...faces, ...inputFaces(extra)]) addIds(f.face, new Set(f.ids));
    const refs = { total: 0, one: 0, severalFaces: 0, merged: 0, noRule: 0, notFound: 0, examples: [] };
    const noRule = new Set(inputs.flatMap((v) => v.permids?.noRule ?? []));
    for (const name of namedByStep(op)) {
      refs.total++;
      const own = faces.filter((f) => f.name === name);
      const hit = own.length ? own : faces.filter((f) => f.names.includes(name));
      const ids = new Set(hit.flatMap((f) => f.ids));
      if (!ids.size) { refs.notFound++; continue; }
      const holding = faces.filter((f) => f.ids.some((id) => ids.has(id)));
      if (holding.length === 1) refs.one++; else { refs.severalFaces++; if (refs.examples.length < 4) refs.examples.push(`${op.id} ${name}: ${holding.length} faces hold ${[...ids].join(",")}`); }
      if (ids.size > 1) refs.merged++;
      if ([...ids].some((id) => noRule.has(id))) refs.noRule++;
    }
    refsSaid = refs;
  });
}

// (a repeat names a copy's face `<name>@<k>`; a sketch line's id may end the same way, so only a repeat's names are read so)
const isCopy = (op, name) => op.type === "pattern" && /@\d+(#\d+)?$/.test(name ?? "");

/** After a step: faces with no id are born (from the name `nameFaces` gave them), the ids are left on the value, and the ids are compared with the names. */
export function end(op, value, inputs) {
  if (!ON || !working) return;
  safely("end", () => {
    const before = inputFaces(inputs);
    const idsByName = new Map();
    for (const f of before) for (const n of f.names) idsByName.set(n, new Set([...(idsByName.get(n) ?? []), ...f.ids]));
    const noRule = new Map([...inputs, ...aside].flatMap((v) => (v.permids?.noRule ?? []).map((id) => [id, v.permids.why.get(id)])));
    const byHash = value.faceNames?.byHash;
    const stats = { id: op.id, type: op.type, faces: 0, carried: 0, bornRole: 0, noBirthRule: 0, merged: 0, shared: 0, agree: 0, differ: 0, nameOnly: 0, idOnly: 0, copy: 0, examples: [], refs: refsSaid };
    const say = (kind, text) => { if (stats.examples.filter((x) => x.kind === kind).length < 3) stats.examples.push({ kind, text }); };
    const ids = facesOf(value.shape).map((face, i) => {
      stats.faces++;
      const name = byHash?.get(face.hashCode);
      let set = idsOf(face);
      const old = name && !name.startsWith(`${op.id}:`);
      if (set) {
        stats.carried++;
        const was = name ? idsByName.get(name) : undefined;
        if (was?.size) {
          if ([...set].some((id) => was.has(id))) stats.agree++;
          else { stats.differ++; say("differ", `${name}: had ${[...was].join(",")} now ${[...set].join(",")}`); }
        } else if (isCopy(op, name)) stats.copy++;
        else { stats.idOnly++; say("idOnly", `ids ${[...set].join(",")} named ${name}`); }
      } else {
        const rest = name?.startsWith(`${op.id}:`) ? name.slice(op.id.length + 1) : null;
        const why = !name ? "no name" : old ? "kept by position, no kernel record" : /^\d+$/.test(rest) ? "rank" : isCopy(op, rest) ? "copy with no record" : null;
        if (old && idsByName.get(name)?.size) { stats.nameOnly++; say("nameOnly", name); }
        const id = why ? `${op.id}:?${i}` : name;
        if (why) { stats.noBirthRule++; noRule.set(id, why); say("noBirthRule", `${why}: ${name}`); } else stats.bornRole++;
        set = new Set([id]);
      }
      if (set.size > 1) stats.merged++;
      return [...set].sort();
    });
    const count = new Map();
    for (const s of ids) for (const id of s) count.set(id, (count.get(id) ?? 0) + 1);
    stats.shared = ids.filter((s) => s.some((id) => count.get(id) > 1)).length;
    const live = [...noRule.keys()].filter((id) => count.has(id));
    value.permids = { ids, noRule: live, why: new Map(live.map((id) => [id, noRule.get(id)])) };
    value.permidStats = stats;
  });
  working = null;
}
