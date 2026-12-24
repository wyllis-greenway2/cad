// Scratch. Birth rules from kernel history, watching the APP'S OWN kernel builders (no app file edited).
// RULE: the naming code asks no geometry (no point, normal, box, area). Only history calls, topology (which face has which edge/vertex) and sketch element ids.
let oc;
export const N = { map: new Map(), op: null, ctx: {}, log: {} };
const HM = 2147483647;
const hash = (s) => oc.ReplicadShapeHasher.HashCode(s, HM);
const entry = (f) => N.map.get(hash(f))?.find((e) => e.f.IsSame(f));
export const idsOf = (f) => entry(f)?.ids;
export function reset() { N.map = new Map(); N.log = {}; }
const note = (k) => { N.log[k] = (N.log[k] ?? 0) + 1; };
// an id derived from another id of the same face is dropped (a merged pull wall is still the old wall)
const tidy = (set) => { for (const x of [...set]) for (const y of set) if (x !== y && x.includes(`(${y})`)) set.delete(x); };
function add(f, ids) {
  if (!ids || ![...ids].length) return;
  let e = entry(f);
  if (!e) { const h = hash(f); if (!N.map.has(h)) N.map.set(h, []); N.map.get(h).push((e = { f, ids: new Set() })); }
  for (const i of ids) e.ids.add(i);
  tidy(e.ids);
}
export function subs(shape, kind) {
  const ex = new oc.TopExp_Explorer(shape, oc.TopAbs_ShapeEnum["TopAbs_" + kind], oc.TopAbs_ShapeEnum.TopAbs_SHAPE);
  const out = [], seen = new Map();
  for (; ex.More(); ex.Next()) {
    const c = ex.Current(), h = hash(c), l = seen.get(h) ?? [];
    if (l.some((s) => s.IsSame(c))) continue;
    l.push(c); seen.set(h, l); out.push(oc.TopoDS[kind[0] + kind.slice(1).toLowerCase()](c));
  }
  return out;
}
const list = (l) => { const c = new oc.NCollection_List_TopoDS_Shape(l); const o = []; while (!c.IsEmpty()) { o.push(c.First()); c.RemoveFirst(); } return o; };
const faces = (l) => list(l).filter((x) => x.ShapeType() === oc.TopAbs_ShapeEnum.TopAbs_FACE).map((x) => oc.TopoDS.Face(x));
const wireEdges = (w) => subs(w, "EDGE"); // (no WireExplorer in this build: the order the edges were put in the wire, checked by the oracle's name claims)
const key = (fs) => [...new Set(fs.map((f) => [...(idsOf(f) ?? ["?"])].sort().join("+")))].sort().join("|");
/** faces of `shape` around an edge or vertex */
const around = (shape, sub, kind) => subs(shape, "FACE").filter((f) => subs(f, kind).some((e) => e.IsSame(sub)));
// (SABOTAGE=1 is the negative control: the sketch element names are shifted by one, and the oracle must say so)
const sidesOf = (sketchId) => { const s = N.ctx.sketches.get(sketchId).sides; return process.env.SABOTAGE ? [...s.slice(1), s[0]] : s; };

// ---- the rules
function carry(builder, shapes) { // Modified on every input
  for (const s of shapes) for (const f of subs(s, "FACE")) {
    const ids = idsOf(f); if (!ids) continue;
    for (const g of faces(builder.Modified(f))) add(g, [...ids]);
  }
}
function loftBirth(b, wires) {
  const op = N.ctx.op, n = N.ctx.lofts++; // 0: the outline; k: hole k-1 (the app lofts holes separately)
  const tag = n ? `${op.id}:hole${n - 1}` : op.id;
  const sk = op.sections.map((q) => (n ? q.holes[n - 1] : q.profile));
  const E = wires.map((w) => wireEdges(w));
  E.forEach((edges, j) => {
    const sides = sidesOf(sk[j]);
    edges.forEach((e, i) => {
      // ruled, several sections: Generated lists the whole column, GeneratedFace the one piece from section j to j+1
      const column = wires.length > 2 && !op.smooth;
      const made = !column ? faces(b.Generated(e)) : j + 1 < wires.length ? [oc.TopoDS.Face(b.GeneratedFace(e))] : [];
      for (const g of made) {
        if (column) add(g, [`${tag}:side(${sides[i] ?? sides[0]}>${sidesOf(sk[j + 1])[i] ?? sidesOf(sk[j + 1])[0]})`]);
        else if (j === 0) add(g, [`${tag}:side(${sides[i] ?? sides[0]})`]); // (a circle the kernel holds as two halves: one drawn element, one id)
      }
      if (!faces(b.Generated(e)).length) note("loft-edge-generated-nothing");
    });
  });
  for (const f of subs(b.FirstShape(), "FACE")) add(f, [`${tag}:start`]);
  for (const f of subs(b.LastShape(), "FACE")) add(f, [`${tag}:end`]);
}
function roundBirth(b, input, kind) {
  const id = N.ctx.op.id;
  carry(b, [input]);
  // two faces may meet in more than one edge: only then the faces at the edge's ends are added to the key
  const picked = subs(input, "EDGE").filter((e) => b.Contour(e)), all = subs(input, "EDGE");
  const twins = (e, k) => all.filter((x) => key(around(input, x, "EDGE")) === k).length > 1;
  for (const e of picked) {
    let k = key(around(input, e, "EDGE"));
    if (twins(e, k)) k += "@" + key(subs(e, "VERTEX").flatMap((v) => around(input, v, "VERTEX")).filter((f) => !around(input, e, "EDGE").some((g) => g.IsSame(f))));
    for (const g of faces(b.Generated(e))) add(g, [`${id}:${kind}(${k})`]);
  }
  for (const v of subs(input, "VERTEX")) {
    const made = faces(b.Generated(v)); if (!made.length) continue;
    const k = key(around(input, v, "VERTEX"));
    for (const g of made) add(g, [`${id}:corner(${k})`]);
  }
}
function prismBirth(b, base) {
  const op = N.ctx.op;
  if (base.ShapeType() !== oc.TopAbs_ShapeEnum.TopAbs_FACE) { note("prism-of-non-face"); return; }
  const face = oc.TopoDS.Face(base);
  const wires = subs(face, "WIRE");
  if (op.type === "extrude") {
    const all = [op.profile, ...(op.holes ?? [])];
    wires.forEach((w) => {
      const n = wires.length > 1 ? wires.indexOf(w) : N.ctx.prisms++ % all.length; // (the app builds the outline and each hole as prisms of their own, in that order)
      const sides = sidesOf(all[n]);
      wireEdges(w).forEach((e, i) => { for (const g of faces(b.Generated(e))) add(g, [`${op.id}:side(${sides[i] ?? sides[0]})`]); });
    });
    for (const f of subs(b.FirstShape(), "FACE")) add(f, [`${op.id}:start`]);
    for (const f of subs(b.LastShape(), "FACE")) add(f, [`${op.id}:end`]);
  } else if (op.type === "faceExtrude") {
    const pushed = idsOf(face);
    if (!pushed) { note("push-face-without-id"); return; }
    for (const e of subs(face, "EDGE")) {
      const across = around(N.ctx.body, e, "EDGE").filter((f) => !f.IsSame(face));
      for (const g of faces(b.Generated(e))) add(g, [`${op.id}:side(${across.length ? key(across) : "seam(" + [...pushed].join("+") + ")"})`]);
    }
    for (const f of subs(b.LastShape(), "FACE")) add(f, [...pushed]); // the pushed face keeps its ids
    for (const f of subs(b.FirstShape(), "FACE")) add(f, [`${op.id}:start`]);
  } else if (op.type === "faceExtend") {
    // the slab is a drawn rectangle's prism; its far cap is the new face. WHICH face it replaces is not visible here: the app would have to report it (emulated from the pick)
    if (!N.ctx.extendIds || N.ctx.slabs++) return;
    for (const f of subs(op.distance > 0 ? b.LastShape() : b.FirstShape(), "FACE")) add(f, N.ctx.extendIds);
  } else if (op.type === "edgeMod") {
    // region round (hand-built path): the tool is the app's own prism of a drawn profile [hair, face1, ROUND, face2, hair]; the role is the place in that fixed template.
    // Which picked edge this tool is for is NOT visible from outside the app: emulates a one-line report from regionRound, only sound for one picked edge.
    const edges = wireEdges(wires[0]);
    if (edges.length !== 5) { note(`region-prism-${edges.length}-edges`); return; }
    const k = N.ctx.pickedKeys?.[N.ctx.tools++]; if (!k) { note("region-pick-unknown"); return; }
    edges.forEach((e, i) => { for (const g of faces(b.Generated(e))) add(g, [i === 2 ? `${op.id}:round(${k})` : `${op.id}:tool${i}(${k})`]); });
    for (const [s, r] of [[b.FirstShape(), "toolstart"], [b.LastShape(), "toolend"]]) for (const f of subs(s, "FACE")) add(f, [`${op.id}:${r}(${k})`]);
  } else note(`prism-in-${op.type}`);
}

// ---- watching the kernel's builders
export function watch(theOc) {
  oc = theOc;
  const wrap = (name, patch) => {
    const Orig = oc[name];
    const W = function (...args) { const b = new Orig(...args); patch(b, args); return b; };
    W.prototype = Orig.prototype;
    oc[name] = W;
  };
  const onShape = (b, fn) => { const shape = b.Shape.bind(b); let done = false; b.Shape = (...a) => { const s = shape(...a); if (!done) { done = true; fn(s); } return s; }; };
  wrap("BRepOffsetAPI_ThruSections", (b) => {
    const wires = [], addW = b.AddWire.bind(b);
    b.AddWire = (w) => { wires.push(w); note("loft-builder"); return addW(w); };
    onShape(b, () => { if (N.ctx.op?.type === "loft") loftBirth(b, wires); else note(`thrusections-in-${N.ctx.op?.type}`); });
  });
  for (const [name, kind] of [["BRepFilletAPI_MakeFillet", "round"], ["BRepFilletAPI_MakeChamfer", "bevel"]])
    wrap(name, (b, args) => { onShape(b, () => { note(`kernel-${kind}`); roundBirth(b, args[0], kind); }); });
  wrap("BRepPrimAPI_MakePrism", (b, args) => { note("prism"); prismBirth(b, args[0]); });
  // (the library's move/turn/copy asks ModifiedShape, not Shape)
  // a round rim made as a region: the app's revolve of its drawn profile [face, ROUND, face]; which picked edge, as for the straight ones, is emulated
  wrap("BRepPrimAPI_MakeRevol", (b, args) => {
    note("revol");
    if (N.ctx.op?.type !== "edgeMod") return;
    const edges = wireEdges(subs(args[0], "WIRE")[0]);
    if (edges.length !== 3) { note(`region-revol-${edges.length}-edges`); return; }
    const k = N.ctx.pickedKeys?.[N.ctx.tools++]; if (!k) { note("region-pick-unknown"); return; }
    edges.forEach((e, i) => { for (const g of faces(b.Generated(e))) add(g, [i === 1 ? `${N.ctx.op.id}:round(${k})` : `${N.ctx.op.id}:tool${i}(${k})`]); });
  });
  wrap("BRepBuilderAPI_Transform", (b, args) => {
    const m = b.ModifiedShape.bind(b); let done = false;
    const go = () => { if (done) return; done = true; for (const f of subs(args[0], "FACE")) { const ids = idsOf(f); if (ids) add(oc.TopoDS.Face(m(f)), [...ids]); } };
    b.ModifiedShape = (s) => { go(); return m(s); };
    onShape(b, go);
  });
  for (const name of ["BRepAlgoAPI_Cut", "BRepAlgoAPI_Fuse", "BRepAlgoAPI_Common"])
    wrap(name, (b, args) => {
      const inputs = args.filter((a) => a?.ShapeType);
      for (const m of ["SetArguments", "SetTools"]) { const f = b[m].bind(b); b[m] = (l) => { inputs.push(...list(l)); return f(l); }; }
      onShape(b, () => carry(b, inputs));
    });
}
