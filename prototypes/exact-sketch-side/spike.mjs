// What it is meant to learn (`dec_sketch_exact_curve`, stage 4): how replicad's pen draws an exact ellipse arc and a Bezier side from numbers, so a figure with such a side extrudes to the analytic volume (and which flags mean which way).
// Run from `app/` with `prototypes/node_modules` a link to `../app/node_modules` (not committed): node ../prototypes/exact-sketch-side/spike.mjs
import { loadOC } from "../../app/src/compiler/kernel/occt/oc.mjs";
import { draw, measureVolume } from "replicad";
await loadOC();
const H = 7;
// an ellipse of radii 20 and 10 about (cx, cy), its major axis turned by rot degrees; the arc from parameter t0 to t1 (increasing = counter-clockwise), closed by its chord
const pt = (cx, cy, rot, t) => { const r = rot * Math.PI / 180, x = 20 * Math.cos(t), y = 10 * Math.sin(t); return [cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]; };
const chordArea = (a, b, c, t0, t1) => 0; void chordArea;
for (const [rot, t0, t1] of [[0, 0, Math.PI], [0, Math.PI, 0], [30, 0.4, 2.0], [30, 2.0, 0.4], [0, 0.2, 5.0], [90, 0, Math.PI]]) {
  const [cx, cy] = [5, 3];
  const a = pt(cx, cy, rot, t0), b = pt(cx, cy, rot, t1);
  const span = t1 - t0; // signed: positive = counter-clockwise
  // the area between the arc and its chord: a segment of the ellipse (parametric area): (ab/2)(span - sin span) when the chord is the one of the arc, taken as the signed area of the closed figure
  const area = (20 * 10 / 2) * (Math.abs(span) - Math.sin(Math.abs(span)));
  const res = [];
  for (const sweep of [false, true]) for (const large of [false, true]) {
    try {
      const d = draw(a).ellipseTo(b, 20, 10, rot, large, sweep).close();
      const v = measureVolume(d.sketchOnPlane("XY").extrude(H));
      const bb = d.sketchOnPlane("XY").extrude(H).boundingBox;
      const box = [bb.bounds[0][0], bb.bounds[0][1], bb.bounds[1][0], bb.bounds[1][1]].map((x) => x.toFixed(2)).join(",");
      res.push(`sweep=${sweep} large=${large}: V/H=${(v / H).toFixed(4)} box ${box}`);
    } catch (e) { res.push(`sweep=${sweep} large=${large}: ${String(e.message).slice(0, 30)}`); }
  }
  const samples = Array.from({ length: 401 }, (_, i) => pt(cx, cy, rot, t0 + span * i / 400));
  const want = [Math.min(...samples.map((q) => q[0])), Math.min(...samples.map((q) => q[1])), Math.max(...samples.map((q) => q[0])), Math.max(...samples.map((q) => q[1]))].map((x) => x.toFixed(2)).join(",");
  console.log(`   wanted box ${want}`);
  console.log(`rot ${rot} t ${t0.toFixed(2)}→${t1.toFixed(2)} (span ${span.toFixed(2)}, ccw=${span > 0}, large=${Math.abs(span) > Math.PI}) wanted area ${area.toFixed(4)}\n   ` + res.join("\n   "));
}
