// The library's fuse, cut and intersect, made once (`in_450`). The library builds `BRepAlgoAPI_Fuse(a, b)`, and that constructor already runs the whole algorithm; it then sets the glue and calls `Build()`, which runs it again:
// every boolean was made twice (and the glue, which tells the kernel that two shapes share only faces, came too late to spare the first). Here the builder is made with no shapes, told them and the glue, and built once.
// The result is the same as the library's (a test compares them); `options` are the library's (`simplify`, `optimisation`). This file replaces the three methods of the library's 3D shapes and nothing else.
import { getOC, cast, isShape3D, _3DShape } from "replicad";
import { stage } from "./stages.mjs";
import { facesOf } from "./topo.mjs";
import * as permid from "./permid.mjs"; // (trial, off unless PERMID is set)

/**
 * What a boolean says each face of its first shape became (`q_kernel_history_names`, `in_3076`): for each face of the result, the faces of the argument it came from (their identity numbers), as the builder's own record gives them,
 * after the faces in one surface were merged. A face of the argument that is not in the result and is in no list was deleted. Kept by the result face's identity number, for the names of the next step to ask (`lineageOf`);
 * only the last several thousand are kept. A face the boolean did not touch is its own parent and has no entry.
 */
const lineage = new Map();
const LINEAGE_KEPT = 20000;
export const lineageOf = (hash) => lineage.get(hash);
export const lineageSize = () => lineage.size;
export function recordLineage(builder, a) {
  try {
    for (const old of facesOf(a)) {
      const list = builder.Modified(old.wrapped);
      if (list.IsEmpty()) continue;
      const copy = new (getOC().NCollection_List_TopoDS_Shape)(list);
      try {
        while (!copy.IsEmpty()) {
          const made = cast(copy.First());
          copy.RemoveFirst();
          const h = made.hashCode, was = lineage.get(h);
          if (was) { if (!was.includes(old.hashCode)) was.push(old.hashCode); } else lineage.set(h, [old.hashCode]);
        }
      } finally { copy.delete(); }
    }
    while (lineage.size > LINEAGE_KEPT) lineage.delete(lineage.keys().next().value);
  } catch { /* (no record for this boolean: the names are matched as they were) */ }
}

function made(kind, a, b, options = {}) {
  const oc = getOC();
  const builder = kind === "fuse" ? new oc.BRepAlgoAPI_Fuse() : kind === "cut" ? new oc.BRepAlgoAPI_Cut() : new oc.BRepAlgoAPI_Common();
  const args = new oc.NCollection_List_TopoDS_Shape();
  const tools = new oc.NCollection_List_TopoDS_Shape();
  try {
    args.Append(a.wrapped);
    tools.Append(b.wrapped);
    builder.SetArguments(args);
    builder.SetTools(tools);
    if (options.fuzzy) builder.SetFuzzyValue(options.fuzzy); // (shapes that share a surface to within this: the turns of a spiral that overlap, `in_1344`)
    if (options.optimisation === "commonFace") builder.SetGlue(oc.BOPAlgo_GlueEnum.BOPAlgo_GlueShift);
    if (options.optimisation === "sameFace") builder.SetGlue(oc.BOPAlgo_GlueEnum.BOPAlgo_GlueFull);
    stage(`${kind}: the boolean`, () => builder.Build());
    if (options.simplify !== false) stage(`${kind}: merging faces in one surface`, () => builder.SimplifyResult(true, true, 0.001));
    const shape = cast(builder.Shape());
    if (!isShape3D(shape)) throw new Error(`Could not ${kind === "common" ? "intersect" : kind} as a 3d shape`);
    recordLineage(builder, a);
    permid.record(builder, [a, b]);
    return shape;
  } finally { args.delete(); tools.delete(); builder.delete(); }
}

_3DShape.prototype.fuse = function (other, options = {}) { return made("fuse", this, other, options); };
_3DShape.prototype.cut = function (tool, options = {}) { return made("cut", this, tool, options); };
_3DShape.prototype.intersect = function (tool, options = {}) { return made("common", this, tool, options); };

/** Several solids fused in one pass of the kernel (`in_2198`): the first is the argument, the others the tools, so the pieces are met all together and the work is not done again for each pair. The same options as `fuse`. */
export function fuseMany(shapes, options = {}) {
  if (shapes.length === 1) return shapes[0];
  const oc = getOC();
  const builder = new oc.BRepAlgoAPI_Fuse();
  const args = new oc.NCollection_List_TopoDS_Shape();
  const tools = new oc.NCollection_List_TopoDS_Shape();
  try {
    args.Append(shapes[0].wrapped);
    for (const s of shapes.slice(1)) tools.Append(s.wrapped);
    builder.SetArguments(args);
    builder.SetTools(tools);
    if (options.fuzzy) builder.SetFuzzyValue(options.fuzzy);
    stage("fuse: the boolean (all pieces)", () => builder.Build());
    if (options.simplify !== false) stage("fuse: merging faces in one surface", () => builder.SimplifyResult(true, true, 0.001));
    const shape = cast(builder.Shape());
    if (!isShape3D(shape)) throw new Error("Could not fuse as a 3d shape");
    permid.record(builder, shapes);
    return shape;
  } finally { args.delete(); tools.delete(); builder.delete(); }
}

/** A solid with a shape of its own (the kernel's copy, geometry and all): the library's `clone` shares the shape with the original, and the kernel's booleans change the shapes they are given, so a solid kept for later (a body's prism) is handed out as this, not as a clone. */
export function deepCopy(shape) {
  return shape.clone().translate([0, 0, 0]); // (the library's transform builds a copy, a translation by nothing included)
}

/**
 * The record of a round (`q_kernel_history_names`, `in_3076`, step 5): the library builds `BRepFilletAPI_MakeFillet` and `MakeChamfer` inside itself and hands back the shape alone. These two are put in a stand-in
 * that is the same builder to the library (every method is forwarded) and, when the library asks for the shape, reads from the builder which new face each old face of the body became (`Modified`) and keeps it as a
 * boolean's is kept. The new faces of the round itself came from edges, not faces, and have no entry. Done once, at the first step run; a build where the kernel lacks them is left as it was.
 */
export function watchRounds() {
  const oc = getOC();
  for (const name of ["BRepFilletAPI_MakeFillet", "BRepFilletAPI_MakeChamfer"]) {
    const Orig = oc[name];
    if (!Orig || Orig.watchedRounds) continue;
    const Watched = function (shape, ...rest) {
      const builder = new Orig(shape, ...rest);
      return new Proxy(builder, {
        get(target, key) {
          if (key === "Shape") return () => { const made = target.Shape(); recordLineage(target, { wrapped: shape }); permid.record(target, [{ wrapped: shape }]); return made; };
          const v = target[key];
          return typeof v === "function" ? v.bind(target) : v;
        },
      });
    };
    Watched.watchedRounds = true;
    try { oc[name] = Watched; } catch { /* (the kernel does not let it be replaced: the names are matched as they were) */ }
  }
}
