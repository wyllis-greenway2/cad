// What it is meant to learn (`dec_exact_curve_edges`, step c): can the kernel (a) tell the ellipse of a cut face exactly and (b) make a solid from a figure with an ellipse side, so that it is the same solid as the exact one (and not the chord figure's)?
// Run from `app/`: node ../prototypes/ellipse-edge/spike.mjs
import { loadOC } from "../../app/src/compiler/kernel/occt/oc.mjs";
import { sectionOf } from "../../app/src/compiler/kernel/occt/sections.mjs";
import { edgesOf, facesOf } from "../../app/src/compiler/kernel/occt/topo.mjs";
import { makeCylinder, measureVolume, getOC } from "replicad";

const oc = await loadOC();
const R = 10, H = 30, TILT = 30 * Math.PI / 180;
const cyl = makeCylinder(R, H, [0, 0, 0], [0, 0, 1]);
const sheet = { at: [0, 0, 15], n: [Math.sin(TILT), 0, Math.cos(TILT)] }; // a plane through the middle, tilted: cuts a cylinder in an ellipse
// (a) what the kernel says of the edge of the cut: take the edge from the kept solid itself
const secs = sectionOf(cyl, sheet, []);
console.log("section faces:", secs.length, "edges of the first (as sections.mjs gives them now):", secs[0].edges.length);
// the kept half, as sections.mjs makes it, to read its true edge
const kept = cyl.intersect(makeCylinder(60, 120, [0, 0, 15 - 1e-3 * 0].map((v, i) => v), sheet.n.map((x) => -x)).translate(0, 0, 0));
let ell = null;
for (const f of facesOf(kept)) for (const e of edgesOf(f)) if (e.geomType === "ELLIPSE") ell = e;
console.log("an ELLIPSE edge in the kept solid:", !!ell);
if (!ell) process.exit(0);
const el = ell._geomAdaptor().Ellipse();
const loc = el.Location(), xd = el.XAxis().Direction(), yd = el.YAxis().Direction(), nd = el.Axis().Direction();
const data = { centre: [loc.X(), loc.Y(), loc.Z()], major: el.MajorRadius(), minor: el.MinorRadius(), x: [xd.X(), xd.Y(), xd.Z()], y: [yd.X(), yd.Y(), yd.Z()], n: [nd.X(), nd.Y(), nd.Z()] };
const u1 = ell._geomAdaptor().FirstParameter(), u2 = ell._geomAdaptor().LastParameter();
console.log("ellipse:", JSON.stringify(data), "params", u1.toFixed(4), u2.toFixed(4), "expected major", (R / Math.cos(TILT)).toFixed(6), "minor", R);
// (b) a figure bounded by half the ellipse and its diameter: made exactly from the data, extruded, volume against the analytic one
const P = (a) => new oc.gp_Pnt(a[0], a[1], a[2]);
const D = (a) => new oc.gp_Dir(a[0], a[1], a[2]);
const ax = new oc.gp_Ax2(P(data.centre), D(data.n), D(data.x));
const elips = new oc.gp_Elips(ax, data.major, data.minor);
const at = (t) => data.centre.map((c, i) => c + data.major * Math.cos(t) * data.x[i] + data.minor * Math.sin(t) * data.y[i]);
const T = 5;
const volumeOf = (shape) => { const g = new oc.GProp_GProps(); oc.BRepGProp.VolumeProperties(shape, g, false, false, false); return g.Mass(); };
const prismOf = (wire) => { const f = new oc.BRepBuilderAPI_MakeFace(wire, true).Face(); return new oc.BRepPrimAPI_MakePrism(f, new oc.gp_Vec(...data.n.map((x) => x * T)), false, true).Shape(); };
const analytic = (Math.PI * data.major * data.minor / 2) * T;
let exact = null;
try {
  const arc = new oc.BRepBuilderAPI_MakeEdge(elips, 0, Math.PI).Edge();
  const chord = new oc.BRepBuilderAPI_MakeEdge(P(at(Math.PI)), P(at(0))).Edge();
  const w = new oc.BRepBuilderAPI_MakeWire(arc); w.Add(chord);
  exact = prismOf(w.Wire());
} catch (e) { console.log("exact figure failed:", String(e).slice(0, 200)); }
// the same figure from 32 chords of the ellipse (what the pieces give)
const pts = Array.from({ length: 33 }, (_, i) => at(Math.PI * i / 32));
const w2 = new oc.BRepBuilderAPI_MakeWire(new oc.BRepBuilderAPI_MakeEdge(P(pts[0]), P(pts[1])).Edge());
for (let i = 1; i < 32; i++) w2.Add(new oc.BRepBuilderAPI_MakeEdge(P(pts[i]), P(pts[i + 1])).Edge());
w2.Add(new oc.BRepBuilderAPI_MakeEdge(P(pts[32]), P(pts[0])).Edge());
const chords = prismOf(w2.Wire());
if (exact) console.log(`volume analytic ${analytic.toFixed(6)}  exact-ellipse figure ${volumeOf(exact).toFixed(6)} (err ${(volumeOf(exact) - analytic).toExponential(2)})`);
console.log(`32-chord figure ${volumeOf(chords).toFixed(6)} (err ${(volumeOf(chords) - analytic).toExponential(2)})`);
// (c) the figure cut out of the cylinder (a pocket along the cut): the body stays valid and loses exactly the figure's volume
if (exact) {
  const out = new oc.BRepAlgoAPI_Cut(cyl.wrapped, exact, new oc.Message_ProgressRange());
  const ok = out.IsDone(); const res = ok ? out.Shape() : null;
  const bad = res ? !new oc.BRepCheck_Analyzer(res, true, false).IsValid() : true;
  console.log("cut done:", ok, "invalid:", bad, res ? `volume lost ${(measureVolume(cyl) - volumeOf(res)).toFixed(6)} (the figure's own ${volumeOf(exact).toFixed(6)})` : "");
}
