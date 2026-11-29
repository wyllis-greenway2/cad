// How bodies and drawings are looked at and drawn: the two looks, the marks, the orb's disc and spread, what a body hides, the one grey of the lines (K28 ... K67).
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { SEE_THROUGH, SOLID, mix, surfaceOf } from "../src/draw/looks.ts";
import { createOverlays, type Overlays } from "../src/draw/overlaydraw.ts";
import { makeOrbs, selectedRgb, setOrbs } from "../src/draw/orbfill.ts";
import { COLOUR, LINE, STROKE } from "../src/interaction/style.ts";
import { orderCandidates, type Ranked } from "../src/interaction/candidates.ts";
import { visibleFrom } from "../src/interaction/pick.ts";
import { settings } from "../src/settings.ts";
import { menuItems } from "../src/interaction/menuitems.ts";
import type { BodyMesh } from "../src/app/studio.ts";
import type { Mark } from "../src/controllers/bodyselect.ts";
import type { Scene } from "../src/view/scene.ts";
import type { V3 } from "../src/geometry/vec.ts";
import { cam, view, env, startState, emptyScene } from "./helpers.ts";

const hex = (s: string) => parseInt(s.slice(1), 16);
const frame = { origin: [0, 0, 0] as V3, u: [1, 0, 0] as V3, v: [0, 1, 0] as V3 };
const square: [number, number][] = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
];
/** a body that is one flat square of two triangles at height z (enough for a ray to meet and for a mark's edge to be drawn from) */
function plate(z: number, half = 40): BodyMesh {
  const positions = new Float32Array([-half, -half, z, half, -half, z, half, half, z, -half, half, z]);
  return {
    id: "b1",
    positions,
    normals: new Float32Array(12),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
    edges: new Float32Array(0),
    faces: [{ id: "f1", ref: {} as never, start: 0, count: 6, body: null }],
    edgeInfo: [],
    vertexInfo: [],
    bodies: [],
    edgeParts: [],
    lines: new Float32Array([-10, 0, z, 10, 0, z, 10, 10, z]),
  } as unknown as BodyMesh;
}
const overlaysOver = (m: BodyMesh) => {
  const scene = new THREE.Scene(),
    solids = [m];
  const o = createOverlays(scene, () => solids, () => new THREE.MeshPhysicalMaterial({ color: settings.looks.solid.color }));
  const show = (d: Overlays) => o.update({ ...d, cam: cam.home() }, 800, 600);
  const lines = () => {
    const out: Line2[] = [];
    scene.traverse((x) => {
      if (x instanceof Line2) out.push(x);
    });
    return out;
  };
  const meshes = () => {
    const out: THREE.Mesh[] = [];
    scene.traverse((x) => {
      if (x instanceof THREE.Mesh && !(x instanceof Line2)) out.push(x);
    });
    return out;
  };
  return { show, lines, meshes };
};
const edgeMark = (strength: Mark["strength"]): Mark => ({ body: "b1", faces: [], edges: [{ start: 0, count: 3 }], corners: [], strength });
const lineOf = (strength: Mark["strength"]) => {
  const w = overlaysOver(plate(0));
  w.show({ marks: [edgeMark(strength)] });
  const l = w.lines();
  assert.equal(l.length, 1, "one line is drawn for the one edge");
  const m = l[0]!.material;
  return { colour: m.color.getHex(), width: m.linewidth, depthTest: m.depthTest };
};

test("[K28] a body is Solid (light grey, opaque, lit) or See-through (dark, nearly clear, edges showing), and the View item says what it would turn to", () => {
  const s = surfaceOf(SOLID),
    t = surfaceOf(SEE_THROUGH);
  assert.equal(s.color, 0xc9c9cd);
  assert.ok(s.opacity === 1 && !s.transparent && s.depthWrite, "solid: opaque, writes depth");
  assert.ok(t.color < 0x303030, "see-through is dark");
  assert.ok(t.opacity < 0.2 && t.transparent && !t.depthWrite, "see-through is nearly clear and lets the edges behind show");
  const label = (wireframe: boolean) => JSON.stringify(menuItems(wireframe));
  assert.ok(label(false).includes('"Wireframe"') && !label(false).includes('"Solid"'), "in Solid the item offers Wireframe");
  assert.ok(label(true).includes('"Solid"') && !label(true).includes('"Wireframe"'), "in Wireframe the item offers Solid");
});

test("[K29] a body's lines are the sketch's strokes: outline thin line grey, picked edge bold teal, pointed-at edge thin teal, tied edge bold amber", () => {
  const thin = settings.sketch.widthPx * STROKE.done.weight,
    bold = settings.sketch.widthPx * STROKE.selected.weight;
  assert.ok(bold > thin);
  assert.equal(COLOUR[STROKE.done.tone], LINE, "the outline is the sketch's done stroke");
  const pick = lineOf("pick"),
    hover = lineOf("hover"),
    tie = lineOf("tie");
  assert.deepEqual([pick.colour, pick.width], [0x1ab8b3, bold], "picked: bold teal");
  assert.deepEqual([hover.colour, hover.width], [0x1ab8b3, thin], "pointed at: thin teal");
  assert.deepEqual([tie.colour, tie.width], [0xf2c14e, bold], "tied: bold amber");
});

test("[K30] the orb: a flat teal disc under the pointer; a click spreads the teal in 520 ms and leaves the face tinted 25 % with the ring in the tint's colour", () => {
  assert.equal(settings.orb.fillMs, 520);
  assert.equal(settings.orb.selectOpacity, 0.25);
  assert.deepEqual(settings.orb.color, [0.1, 0.72, 0.7], "the teal of the old prototype");
  const orbs = makeOrbs();
  setOrbs(orbs, { point: [1, 2, 3], radius: 0.5 }, null);
  assert.equal(orbs.hover.uOrbDisc.value, settings.orb.hoverOpacity, "a flat disc");
  assert.equal(orbs.hover.uOrbRingA.value, 0, "no ring on the hover disc");
  assert.equal(orbs.hover.uOrbC.value.z, 3);
  setOrbs(orbs, null, { point: [0, 0, 0], k: 0.5, reach: 10 });
  assert.equal(orbs.select.uOrbRingA.value, 1, "the ring grows while it spreads");
  assert.ok(orbs.select.uOrbR.value > 0 && orbs.select.uOrbR.value < 10 * settings.orb.reachFactor);
  setOrbs(orbs, null, null);
  assert.equal(orbs.select.uOrbRingA.value, 0, "spread over: no ring");
  assert.equal(orbs.select.uOrbFill.value, 1, "the whole face is tinted");
  assert.equal(orbs.select.uOrbA.value, 0.25);
  const c = mix(settings.looks.solid.color, settings.looks.marks.pick.color, 0.25),
    [r, g, b] = selectedRgb();
  assert.deepEqual([Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)], [(c >> 16) & 255, (c >> 8) & 255, c & 255]);
});

test("[K30 K35] a picked figure is lit as a face is: the orb's material over it and its outline bold teal; a pointed-at figure has the orb and no outline", () => {
  const w = overlaysOver(plate(0));
  w.show({ regions: [{ role: "pick", frame, loops: [square] }] });
  const m = w.meshes();
  assert.equal(m.length, 1);
  assert.ok(m[0]!.material instanceof THREE.ShaderMaterial, "the orb's own shader, as a body's face");
  const l = w.lines();
  assert.equal(l.length, 1, "one outline");
  assert.equal(l[0]!.material.color.getHex(), 0x1ab8b3);
  assert.equal(l[0]!.material.linewidth, settings.sketch.widthPx * STROKE.selected.weight, "the sketch's selected stroke");
  w.show({ regions: [{ role: "hover", frame, loops: [square] }] });
  assert.equal(w.meshes().length, 1);
  assert.equal(w.lines().length, 0, "pointed at: lit, not outlined");
});

test("[K35] a figure under the pointer comes before a body behind it, and before the face it lies on", () => {
  const figure: Ranked<string> = { rank: 2, px: 0, depth: 100, figure: true, item: "figure" },
    face: Ranked<string> = { rank: 2, px: 0, depth: 100, item: "face" },
    behind: Ranked<string> = { rank: 2, px: 0, depth: 140, item: "behind" };
  assert.deepEqual(orderCandidates([behind, face, figure]).map((c) => c.item), ["figure", "face", "behind"]);
  const nearer: Ranked<string> = { rank: 2, px: 0, depth: 60, item: "nearer body" };
  assert.equal(orderCandidates([figure, nearer])[0]!.item, "nearer body", "a body in front of the figure is still in front");
});

test("[K42] what is marked on a body is hidden by the body: its marks are drawn depth-tested, and a place behind a surface is not visible", () => {
  for (const s of ["pick", "hover", "tie"] as const) assert.equal(lineOf(s).depthTest, true, `a ${s} edge is hidden by what is in front`);
  const w = overlaysOver(plate(0));
  w.show({ regions: [{ role: "pick", frame, loops: [square] }] });
  assert.equal(w.lines()[0]!.material.depthTest, true, "the outline of a picked figure too");
  const eye: V3 = [0, 0, 50],
    c = { ...cam.home(), eye },
    wall = [plate(10)];
  assert.equal(visibleFrom(wall, c, [0, 0, 0]), false, "a place under the surface");
  assert.equal(visibleFrom(wall, c, [0, 0, 20]), true, "a place in front of it");
  assert.equal(visibleFrom(wall, c, [0, 0, 10]), true, "a place on the surface itself is seen");
});

test("[K44] a body's box is not a surface to point at: the world's disc goes on the plane through it, not on the box", () => {
  const box: Scene = { things: [{ id: "body", lo: [-20, -20, 0], hi: [20, 20, 20], body: true }] };
  const top = { ...startState(box), c: { ...cam.home(), eye: [0, 0, 200] as V3, yaw: Math.PI / 2, pitch: -Math.PI / 2 }, plane: 2 as const };
  const under = view.underPointer(top, env(box), { x: 550, y: 360 });
  assert.ok(under.disc, "the pointer is over the plane");
  assert.ok(Math.abs(under.disc!.point[2]) < 1e-6, `the disc is on the plane (z=0), not on the box's top at z=20: ${under.disc!.point}`);
  const stand: Scene = { things: [{ id: "stand-in", lo: [-20, -20, 0], hi: [20, 20, 20] }] };
  const on = view.underPointer(top, env(stand), { x: 550, y: 360 });
  assert.ok(Math.abs(on.disc!.point[2] - 20) < 1e-6, "a stand-in thing (not an engine body) is pointed at on its face");
});

test("[K45] a body to be made is the Solid look with the teal laid over it; a cut is See-through with the mark", () => {
  const loops = [square];
  const f = { origin: [0, 0, 0] as V3, u: [1, 0, 0] as V3, v: [0, 1, 0] as V3, n: [0, 0, 1] as V3 };
  const add = overlaysOver(plate(0));
  add.show({ ghost: { frame: f, loops, d: 5, adds: true } });
  const body = add.meshes().find((m) => m.material instanceof THREE.MeshPhysicalMaterial)!;
  assert.ok(body, "the preview is drawn with the body's own (physical, lit) material");
  const m = body.material as THREE.MeshPhysicalMaterial,
    want = surfaceOf({ base: "solid", mark: "pick" });
  assert.equal(m.color.getHex(), want.color);
  assert.notEqual(want.color, surfaceOf(SOLID).color, "the mark changed the colour");
  assert.ok(m.opacity === 1 && !m.transparent, "opaque, as a Solid body");
  const cut = overlaysOver(plate(0));
  cut.show({ ghost: { frame: f, loops, d: 5 } });
  const cm = cut.meshes()[0]!.material as THREE.MeshBasicMaterial,
    see = surfaceOf({ base: "seeThrough", mark: "pick" });
  assert.equal(cm.color.getHex(), see.color, "the mark's colour");
  assert.ok(cm.transparent && cm.opacity < 0.5 && !cm.depthWrite, "clear, so what is taken away is seen inside the body");
});

test("[K66] every line that is not marked is the one lighter grey, in a sketch, on a body (solid and see-through) and in a number; the world's axes stay charcoal", () => {
  assert.equal(LINE, "#7f828a");
  assert.equal(settings.looks.solid.edge, hex(LINE));
  assert.equal(settings.looks.seeThrough.edge, hex(LINE));
  assert.equal(surfaceOf(SOLID).edge, hex(LINE));
  assert.equal(surfaceOf(SEE_THROUGH).edge, hex(LINE));
  for (const k of ["done", "note", "dash", "dimExt", "dimArc"] as const) assert.equal(COLOUR[STROKE[k].tone], LINE, `${k} is the one grey`);
  assert.equal(COLOUR.bodyEdge, LINE);
  const [r, g, b] = settings.theme.axis;
  assert.ok(Math.max(r, g, b) < 0.25, "the world's axes are charcoal");
  assert.notEqual(Math.round(r * 255), (hex(LINE) >> 16) & 255, "and not that grey");
});

test("[K67] the letters and the origin dot are hidden by a body's own surface, not by its box", () => {
  const eye: V3 = [50, -100, 30],
    toward = (e: V3) => ({ yaw: Math.atan2(-e[1], -e[0]), pitch: Math.asin(-e[2] / Math.hypot(...e)) });
  const c = { ...cam.home(), eye, ...toward(eye) };
  const m: Scene = { things: [{ id: "b", lo: [-40, -40, 8], hi: [40, 40, 12], body: true }] }; // (the box of a body between the eye and the origin)
  const state = { ...startState(emptyScene()), c };
  const noSurface = view.pageState(state, env(m));
  assert.ok(noSurface.origin, "the box of a body does not hide the origin dot");
  const surface = [plate(10)],
    seen = view.pageState(state, env(m, { hidden: (p: V3) => !visibleFrom(surface, c, p) }));
  assert.equal(seen.origin, null, "the body's surface hides the origin dot");
  const none = view.pageState(state, env(m, { hidden: () => true }));
  assert.ok(none.letters.every((l) => l.at === null), "and the letters");
  const outside = view.pageState(state, env(m, { hidden: (p: V3) => !visibleFrom([plate(10, 5)], c, p) }));
  assert.ok(outside.origin, "a surface that is not in the way hides nothing");
});
