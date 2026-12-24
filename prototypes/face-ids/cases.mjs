// The audit's failing cases (docs/reviews/face_naming_audit_2026-12-23.md), letters as in the task, run through engine.mjs.
// Pattern of each: build the document, "click" (harness, by geometry), store the reference as JSON, edit the document
// UPSTREAM, rebuild from nothing, resolve. The oracle (geometry) only judges.
import * as H from "./harness.mjs";
import * as E from "./engine.mjs";
const { section, verdict, click, clickEdge, at, near, buildOk, expectFace, expectStatus, expectEdge, describe, rect, poly, circ, box, cyl, fmt, showGroup, showEdge, groupInfo, edgeInfo, volume } = H;
const only = process.argv[2];
E.options.oriented = process.argv[3] !== "plain";
const run = (letter, name, f) => {
  if (only && letter !== only) return;
  section(`(${letter}) ${name}`);
  try { f(); } catch (e) { verdict("case threw", "FAIL", E.say(e) + "\n" + (e.stack ?? "")); }
};
const insert = (doc, before, ...steps) => { const i = doc.findIndex((s) => s.id === before); return [...doc.slice(0, i), ...steps, ...doc.slice(i)]; };
const edit = (doc, id, patch) => doc.map((s) => (s.id === id ? { ...s, ...patch } : s));
const top = (z) => (i) => Math.abs(i.c[2] - z) < 0.01;

// ------------------------------------------------------------------------------------------------ a
run("a", "two prongs, one cut away (audit 1)", () => {
  // a1: a U drawn as one profile: each prong top is its own sketch line
  const U = { id: "s1", op: "extrude", plane: "XZ", sketch: poly("u", [[0, 0], [30, 0], [30, 10], [20, 10], [20, 4], [10, 4], [10, 10], [0, 10]]), at: 0, h: 20 };
  let m = buildOk([U]);
  const r1 = click(m, at(25, 10, 10));
  console.log("  a1 stored (right top):", JSON.stringify(r1));
  const lower = box("s2", 19, -1, 31, 21, 7, 5, "cut");
  expectStatus("a1 U profile: right top lowered by a cut upstream -> must not jump to the left prong", buildOk([U, lower]), r1, "gone");

  // a2: prongs made by a slot, so both tops are pieces of ONE face s1/end
  const doc = [box("s1", 0, 0, 30, 20, 0, 10), box("s2", 10, -1, 20, 21, 4, 8, "cut")];
  m = buildOk(doc);
  const rr = click(m, at(25, 10, 10)), rl = click(m, at(5, 10, 10));
  const edgeR = clickEdge(m, (i) => near(i.c, [30, 10, 10]));
  console.log("  a2 stored (right top):", JSON.stringify(rr));
  console.log("  a2 stored (right outer top edge):", JSON.stringify(edgeR));
  for (const [label, cut] of [["lowered", box("s3", 19, -1, 31, 21, 7, 5, "cut")], ["removed", box("s3", 19, -1, 31, 21, 4, 8, "cut")]]) {
    const m2 = buildOk([...doc, cut]);
    expectStatus(`a2 right prong ${label}: face ref says gone`, m2, rr, "gone");
    expectStatus(`a2 right prong ${label}: edge ref says gone`, m2, edgeR, "gone", "PASS", E.resolveEdge);
    expectFace(`a2 right prong ${label}: left prong's ref unaffected`, m2, rl, (i) => near(i.c, [5, 10, 10]));
    const m3 = E.build([...doc, cut, { id: "s4", op: "pushpull", ref: rr, vec: [0, 0, 3], mode: "fuse" }, { id: "s5", op: "fillet", body: "s1", r: 1, edges: [{ key: "r0", ref: edgeR }] }]);
    verdict(`a2 ${label}: the later pull and fillet steps stop loudly, volume untouched`, m3.errors.s4 && m3.errors.s5 && volume(m3.bodies.s1) === volume(m2.bodies.s1) ? "PASS" : "FAIL", JSON.stringify(m3.errors));
  }
  const m4 = buildOk([...doc, box("s3", -1, -1, 11, 21, 4, 8, "cut")]);
  expectStatus("a2 LEFT prong removed: left ref gone", m4, rl, "gone");
  expectFace("a2 LEFT prong removed: right ref still right", m4, rr, (i) => near(i.c, [25, 10, 10]));
});

// ------------------------------------------------------------------------------------------------ b
run("b", "two level bosses / floors, pull one (audit 14, 45)", () => {
  const doc = [box("s1", 0, 0, 50, 20, 0, 10), box("s2", 5, 5, 15, 15, 10, 3, "fuse"), box("s3", 35, 5, 45, 15, 10, 3, "fuse")];
  let m = buildOk(doc);
  const A = click(m, at(10, 10, 13)), B = click(m, at(40, 10, 13));
  console.log("  boss A ref:", fmt(A.ids), " boss B ref:", fmt(B.ids));
  const pullA = { id: "s4", op: "pushpull", ref: A, vec: [0, 0, 3], mode: "fuse" };
  let m2 = buildOk([...doc, pullA]);
  expectFace("pull A: A's ref is on A (now z=16)", m2, A, at(10, 10, 16));
  expectFace("pull A: B's ref is on B (z=13)", m2, B, at(40, 10, 13));
  const m3 = buildOk([...doc, { ...pullA, id: "s4", ref: B }]);
  expectFace("pull B instead: B's ref on B (z=16) (today the names swap)", m3, B, at(40, 10, 16));
  expectFace("pull B instead: A's ref on A (z=13)", m3, A, at(10, 10, 13));
  const pullA2 = [...doc, pullA, { id: "s5", op: "pushpull", ref: B, vec: [0, 0, 2], mode: "fuse" }];
  const m4 = buildOk(edit(pullA2, "s2", { h: 5 }));
  expectFace("then A's boss depth edited 3->5: second pull still on B (z=15)", m4, B, at(40, 10, 15));
  expectFace("then A's boss depth edited 3->5: first pull still on A (z=18)", m4, A, at(10, 10, 18));
  // the audit's r45f: a cut across boss A dragged before the pull
  const lowered = E.build(insert([...doc, pullA], "s4", box("s9", 4, 4, 16, 16, 12, 3, "cut")));
  verdict("cut lowers boss A before the pull -> the pull stops, B not raised", lowered.errors.s4 && near(groupInfo(lowered.bodies.s1, E.resolveFace(lowered, B).hits[0].g).c, [40, 10, 13]) ? "PASS" : "FAIL", JSON.stringify(lowered.errors));
  const slotted = E.build(insert([...doc, pullA], "s4", box("s9", 9, 4, 11, 16, 12, 3, "cut")));
  verdict("slot SPLITS boss A's top before the pull (ref was the whole top)", slotted.errors.s4?.includes("ambiguous") ? "AMBIGUOUS" : "FAIL", JSON.stringify(slotted.errors));

  // two pocket floors at one depth
  const P = [box("s1", 0, 0, 50, 20, 0, 10), cyl("s2", [10, 10], 4, 6, 6, "cut"), cyl("s3", [35, 10], 4, 6, 6, "cut")];
  m = buildOk(P);
  const fa = click(m, at(10, 10, 6)), fb = click(m, at(35, 10, 6));
  console.log("  floor A ref:", fmt(fa.ids), " floor B ref:", fmt(fb.ids));
  m2 = buildOk([...P, { id: "s4", op: "pushpull", ref: fb, vec: [0, 0, 2], mode: "fuse" }]);
  expectFace("floor B raised: B's ref follows it", m2, fb, at(35, 10, 8));
  expectFace("floor B raised: A's ref stays on A", m2, fa, at(10, 10, 6));
  const inward = buildOk([...P, { id: "s4", op: "pushpull", ref: fb, vec: [0, 0, -2], mode: "cut" }]);
  expectFace("floor B pushed DOWN (cut): B's ref follows", inward, fb, at(35, 10, 4));
  expectFace("floor B pushed DOWN (cut): A's ref stays", inward, fa, at(10, 10, 6));
});

// ------------------------------------------------------------------------------------------------ c
run("c", "plate with a pin in its hole (audit 47, 41, 42)", () => {
  const doc = [box("s1", 0, 0, 40, 40, 0, 10), cyl("s2", [20, 20], 5, -1, 12, "cut"), cyl("s3", [20, 20], 4, 0, 10)];
  const m = buildOk(doc);
  const plate = click(m, at(20, 20, 10), "s1"), pin = click(m, at(20, 20, 10), "s3");
  console.log("  plate top ref:", fmt(plate.ids), " pin top ref:", fmt(pin.ids), "(same centre, same plane)");
  const v = [volume(m.bodies.s1), volume(m.bodies.s3)];
  const p = buildOk([...doc, { id: "s4", op: "pushpull", ref: plate, vec: [0, 0, 2], mode: "fuse" }]);
  const v2 = [volume(p.bodies.s1), volume(p.bodies.s3)];
  verdict("click plate top and pull 2: plate grows, pin unchanged", v2[0] > v[0] + 2000 && v2[1] === v[1] ? "PASS" : "FAIL", `volumes plate ${v[0]} -> ${v2[0]}, pin ${v[1]} -> ${v2[1]}`);
  const m3 = buildOk(edit(edit(doc, "s2", { sketch: circ("s2c", [15, 25], 6) }), "s3", { sketch: circ("s3c", [15, 25], 2) }));
  expectFace("hole and pin moved/resized upstream: plate ref on plate", m3, plate, (i, h) => h.bid === "s1" && i.c[2] === 10);
  expectFace("hole and pin moved/resized upstream: pin ref on pin", m3, pin, (i, h) => h.bid === "s3" && i.c[2] === 10);
  // annular groove: ring and island are two pieces of one face with ONE centre
  const ring = [box("s1", 0, 0, 40, 40, 0, 10), { id: "s2", op: "extrude", sketch: circ("out", [20, 20], 10), holes: [circ("in", [20, 20], 5)], at: 7, h: 4, mode: "cut", body: "s1" }];
  const g = buildOk(ring);
  const island = click(g, (i) => i.c[2] === 10 && i.a < 100), outer = click(g, (i) => i.c[2] === 10 && i.a > 100);
  console.log("  island ref:", JSON.stringify(island), "\n  ring ref:  ", JSON.stringify(outer));
  const g2 = buildOk([...ring, { id: "s3", op: "pushpull", ref: island, vec: [0, 0, 2], mode: "fuse" }]);
  verdict("groove: pull the island -> only the island moves", Math.abs(volume(g2.bodies.s1) - volume(g.bodies.s1) - Math.PI * 25 * 2) < 0.2 ? "PASS" : "FAIL", `added ${(volume(g2.bodies.s1) - volume(g.bodies.s1)).toFixed(1)} (island alone = 157.1)`);
  const g3 = buildOk(edit(ring, "s2", { sketch: circ("out", [12, 25], 8), holes: [circ("in", [12, 25], 3)] }));
  expectFace("groove moved and resized: island ref", g3, island, (i) => i.a < 100);
  expectFace("groove moved and resized: ring ref", g3, outer, (i) => i.a > 100);
});

// ------------------------------------------------------------------------------------------------ d
run("d", "rotate 45 degrees an L face and a square (audit 2)", () => {
  const lgroove = { id: "s2", op: "extrude", sketch: poly("g", [[8.5, -1], [9, -1], [9, 9], [-1, 9], [-1, 8.5], [8.5, 8.5]]), at: 4, h: 2, mode: "cut", body: "s1" };
  const doc = [box("s1", 0, 0, 10, 10, 0, 5), lgroove];
  const m = buildOk(doc);
  const L = click(m, (i) => top(5)(i) && i.a === 19), Q = click(m, (i) => top(5)(i) && i.a === 72.25);
  console.log("  L ref:", JSON.stringify(L), "\n  square ref:", JSON.stringify(Q));
  let bad = [];
  for (const angle of [1, 5, 44, 45, 90, 137, 180, 270, 359]) {
    const r = buildOk([...doc, { id: "s3", op: "rotate", body: "s1", angle }]);
    for (const [ref, area] of [[L, 19], [Q, 72.25]]) { const x = E.resolveFace(r, ref); if (x.status !== "one" || groupInfo(x.hits[0].body, x.hits[0].g).a !== area) bad.push(`${angle}:${area}:${x.status}`); }
  }
  verdict("9 angles: each ref stays on its own face", bad.length ? "FAIL" : "PASS", bad.join(" "));
  const pulled = [...doc, { id: "s3", op: "rotate", body: "s1", angle: 5 }, { id: "s4", op: "pushpull", ref: L, vec: [0, 0, 2], mode: "fuse" }];
  for (const angle of [5, 45]) { const r = buildOk(edit(pulled, "s3", { angle })); const added = volume(r.bodies.s1) - 500 + 8.75; verdict(`pull of the L after angle ${angle}: adds the L's volume`, Math.abs(added - 38) < 0.2 ? "PASS" : "FAIL", `added ${added.toFixed(2)} (L = 38, square = 144.5)`); }
});

// ------------------------------------------------------------------------------------------------ e
run("e", "a face cut in two, moving the cut across the middle (audit 6, 27, 51)", () => {
  const slot = (x) => box("s2", x, -1, x + 2, 21, 6, 8, "cut");
  const doc = (x) => [box("s1", 0, 0, 30, 20, 0, 10), slot(x)];
  let m = buildOk(doc(10));
  const L = click(m, at(5, 10, 10)), R = click(m, at(21, 10, 10));
  const eL = clickEdge(m, (i) => near(i.c, [5, 0, 10])), eR = clickEdge(m, (i) => near(i.c, [21, 0, 10]));
  console.log("  left piece ref:", JSON.stringify(L), "\n  right piece ref:", JSON.stringify(R), "\n  left front-top edge ref:", JSON.stringify(eL));
  for (const x of [1, 3, 13.9, 14.1, 20, 27]) {
    const n = buildOk(doc(x));
    expectFace(`slot x=${x}: left ref`, n, L, at(x / 2, 10, 10));
    expectFace(`slot x=${x}: right ref`, n, R, at((x + 2 + 30) / 2, 10, 10));
    expectEdge(`slot x=${x}: left edge ref`, n, eL, at(x / 2, 0, 10));
    expectEdge(`slot x=${x}: right edge ref`, n, eR, at((x + 2 + 30) / 2, 0, 10));
  }
  const gone = buildOk(doc(-1));
  expectStatus("slot moved over the left end: the left piece no longer exists", gone, L, "gone");
  const whole = click(buildOk([doc(10)[0]]), top(10));
  for (const x of [1, 13.9, 14.1]) expectStatus(`ref made on the WHOLE top, slot inserted later at x=${x}`, buildOk(doc(x)), whole, "ambiguous", "AMBIGUOUS");

  // a new fillet between the piece and BOTH of its own neighbours
  m = buildOk(doc(10));
  const own = [clickEdge(m, (i) => near(i.c, [0, 10, 10])), clickEdge(m, (i) => near(i.c, [10, 10, 10]))];
  const rounded = [...doc(10), { id: "s3", op: "fillet", body: "s1", r: 1, edges: own.map((ref, k) => ({ key: "r" + k, ref })) }];
  for (const t of [true, false]) {
    E.options.transparentBlends = t;
    const n = buildOk(rounded);
    const r = E.resolveFace(n, L);
    verdict(`both of the left piece's own edges rounded, blends ${t ? "looked THROUGH" : "NOT looked through (the design as written)"}`, r.status === "one" && near(groupInfo(r.hits[0].body, r.hits[0].g).c, [5, 10, 10]) ? "PASS" : "FAIL", describe(n, r));
  }
  E.options.transparentBlends = true;
  // a second slot cuts the picked piece again
  const twice = buildOk([...doc(10), box("s3", 4, -1, 6, 21, 6, 8, "cut")]);
  expectStatus("a second slot cuts the picked left piece in two", twice, L, "ambiguous", "AMBIGUOUS");
  expectFace("...the right piece is not disturbed", twice, R, at(21, 10, 10));
  // the slot's two corners dragged past each other: line ids keep, their sides swap
  const flipped = buildOk([doc(10)[0], { ...slot(10), sketch: rect("s2l", 12, -1, 10, 21) }]);
  const r = E.resolveFace(flipped, L);
  verdict("slot rectangle turned inside out (its two walls trade places)", r.status === "ambiguous" ? "AMBIGUOUS" : r.status === "one" && near(groupInfo(r.hits[0].body, r.hits[0].g).c, [5, 10, 10]) ? "PASS" : "FAIL", describe(flipped, r));
  // the slot turned a quarter: front/back pieces instead of left/right
  const turned = buildOk([doc(10)[0], { ...slot(10), sketch: rect("s2l", -1, 9, 31, 11) }]);
  const t = E.resolveFace(turned, L);
  verdict("slot turned to run the other way (there is no 'left piece' any more)", t.status === "one" ? "FAIL" : "AMBIGUOUS", describe(turned, t));
});

// ------------------------------------------------------------------------------------------------ f
run("f", "a profile gains a corner (audit 16, 13/19 family)", () => {
  const path = [[0, 0, 0], [20 - 20 * Math.cos(Math.PI / 4), 0, 20 * Math.sin(Math.PI / 4)], [20, 0, 20]];
  const sq = poly("p", [[-1, -1], [1, -1], [1, 1], [-1, 1]]);
  const doc = [{ id: "s1", op: "sweep", sketch: sq, path }];
  const m = buildOk(doc);
  const wallOf = (model, line) => E.allGroups(model).find((x) => x.g.ids.has(`s1/side(${line})`));
  const refOf = (model, line) => { const w = wallOf(model, line); return JSON.parse(JSON.stringify(E.pickFace(model, w.bid, w.g.faces[0]))); };
  const info = (model, line) => { const w = wallOf(model, line); return groupInfo(w.body, w.g); };
  const R = refOf(m, "p2"), R1 = refOf(m, "p1");
  const edge = E.logicalEdges(m.bodies.s1).find((le) => le.ids.some((s) => s.has("s1/side(p2)")) && le.ids.some((s) => s.has("s1/end")));
  const eref = JSON.parse(JSON.stringify(E.pickEdge(m, "s1", edge)));
  console.log("  wall ref:", fmt(R.ids), " edge ref:", fmt(eref.a), "|", fmt(eref.b));

  const drag = buildOk([{ ...doc[0], sketch: poly("p", [[-1, -1], [1, -1], [1, 1.8], [-1, 1]]) }]);
  expectFace("a corner dragged (the audit's reachable form)", drag, R, (i) => i.a === info(drag, "p2").a);
  expectStatus("a corner dragged: edge ref", drag, eref, "one", "PASS", E.resolveEdge);
  const addElsewhere = [{ id: "p0", a: [-1, -1], b: [0, -1.6] }, { id: "p4", a: [0, -1.6], b: [1, -1] }, ...sq.slice(1)];
  const e1 = buildOk([{ ...doc[0], sketch: addElsewhere }]);
  expectFace("a corner added on ANOTHER line: wall p2", e1, R, (i) => i.a === info(e1, "p2").a);
  expectStatus("a corner added on another line: edge p2|end", e1, eref, "one", "PASS", E.resolveEdge);

  const split = (parent) => [sq[0], sq[1], { id: "p2", a: [1, 1], b: [0, 1.6] }, { id: "p4", a: [0, 1.6], b: [-1, 1], ...(parent ? { parent: "p2" } : {}) }, sq[3]];
  for (const parent of [false, true]) {
    const n = buildOk([{ ...doc[0], sketch: split(parent) }]);
    const r = E.resolveFace(n, R);
    if (!parent) verdict("corner added ON the picked line, new piece gets an unrelated id", r.status === "one" && r.hits[0].g.ids.has("s1/side(p2)") ? "NOTE" : "FAIL", "silently follows the half that the sketch editor left the old id on: " + describe(n, r));
    else verdict("corner added ON the picked line, new piece records parent p2", r.status === "ambiguous" ? "AMBIGUOUS" : "FAIL", describe(n, r));
    expectFace(`corner on the picked line (parent=${parent}): the neighbouring wall p1 unaffected`, n, R1, (i, h) => h.g.ids.has("s1/side(p1)"));
  }
  const redrawn = buildOk([{ ...doc[0], sketch: [sq[0], sq[1], { id: "p9", a: [1, 1], b: [-1, 1] }, sq[3]] }]);
  expectStatus("line deleted and redrawn in the same place (new id)", redrawn, R, "gone", "AMBIGUOUS");
});

// ------------------------------------------------------------------------------------------------ g
run("g", "pieces of an edge when a second notch is added (audit 21, 22)", () => {
  const block = box("s1", 0, 0, 30, 20, 0, 10);
  const notch = (id, x0, x1) => box(id, x0, -1, x1, 3, 7, 4, "cut");
  const doc = [block, notch("s2", 18, 20)];
  let m = buildOk(doc);
  const right = clickEdge(m, (i) => near(i.c, [25, 0, 10])), left = clickEdge(m, (i) => near(i.c, [9, 0, 10]));
  console.log("  right piece ref:", JSON.stringify(right), "\n  left piece ref: ", JSON.stringify(left));
  for (const x of [5, 10]) {
    const n = buildOk([...doc, notch("s3", x, x + 2)]);
    expectEdge(`second notch at ${x}..${x + 2}: right piece`, n, right, at(25, 0, 10));
  }
  const n = buildOk([...doc, notch("s3", 5, 7)]);
  expectStatus("second notch cuts the picked LEFT piece in two", n, left, "ambiguous", "AMBIGUOUS", E.resolveEdge);
  expectEdge("second notch BEFORE the first in history: right piece", buildOk(insert(doc, "s2", notch("s0", 5, 7))), right, at(25, 0, 10));
  const fil = (before) => [...doc, ...before, { id: "s9", op: "fillet", body: "s1", r: 1, edges: [{ key: "r0", ref: right }] }];
  const roundAt = (model) => E.allGroups(model).filter((x) => x.g.ids.has("s9/blend(r0)")).map((x) => groupInfo(x.body, x.g).c[0]);
  const f = buildOk(fil([notch("s3", 5, 7)]));
  verdict("the fillet step itself lands on the right piece", roundAt(f).length === 1 && near([roundAt(f)[0]], [25]) ? "PASS" : "FAIL", "round face x=" + roundAt(f));
  const turned = buildOk(fil([{ id: "s5", op: "rotate", body: "s1", angle: 180, centre: [15, 10, 0] }]));
  verdict("rotate 180 inserted before the fillet: same piece (now at x=5)", roundAt(turned).length === 1 && near([roundAt(turned)[0]], [5]) ? "PASS" : "FAIL", "round face x=" + roundAt(turned));
  // three pieces: pick the middle and the right one
  const three = [...doc, notch("s3", 8, 10)];
  m = buildOk(three);
  const mid = clickEdge(m, (i) => near(i.c, [14, 0, 10])), r3 = clickEdge(m, (i) => near(i.c, [25, 0, 10]));
  console.log("  middle piece ref:", JSON.stringify(mid));
  expectEdge("third notch elsewhere: middle piece", buildOk([...three, notch("s4", 3, 5)]), mid, at(14, 0, 10));
  expectStatus("notch widened so the right piece is gone: no other edge rounded (audit 22)", buildOk(edit(doc, "s2", { sketch: rect("s2l", 18, -1, 31, 3) })), right, "gone", "PASS", E.resolveEdge);
  expectStatus("...same with three pieces", buildOk(edit(three, "s2", { sketch: rect("s2l", 18, -1, 31, 3) })), r3, "gone", "PASS", E.resolveEdge);
  // two half-round notches made by ONE face each
  const holes = [block, cyl("s2", [20, 0], 2, -1, 12, "cut"), cyl("s3", [10, 0], 2, -1, 12, "cut")];
  m = buildOk(holes);
  const hm = clickEdge(m, (i) => near(i.c, [15, 0, 10])), hr = clickEdge(m, (i) => near(i.c, [26, 0, 10]));
  const h2 = buildOk([...holes, cyl("s4", [4, 0], 1, -1, 12, "cut")]);
  expectEdge("round notches, third one added: middle", h2, hm, at(15, 0, 10));
  expectEdge("round notches, third one added: right", h2, hr, at(26, 0, 10));
  // whole edge picked, THEN notched
  const whole = clickEdge(buildOk([block]), (i) => near(i.c, [15, 0, 10]));
  const w = buildOk(doc);
  const r = E.resolveEdge(w, whole);
  verdict("edge picked whole, notch added later", r.status === "many" && r.hits.length === 2 ? "NOTE" : "FAIL", "policy: all pieces (a fillet acts on many; a consumer that needs one must ask): " + describe(w, r));
});

// ------------------------------------------------------------------------------------------------ h
run("h", "hollow inner round faces when another edge is rounded (audit 18, 53)", () => {
  const block = box("s1", 0, 0, 30, 20, 0, 10);
  const m0 = buildOk([block]);
  const v = (x, y) => clickEdge(m0, (i) => near(i.c, [x, y, 5]));
  const fil = (es) => ({ id: "s2", op: "fillet", body: "s1", r: 3, edges: es.map(([k, x, y]) => ({ key: k, ref: v(x, y) })) });
  const topRef = click(m0, top(10));
  for (const [t, label] of [[1, "inward"], [-1, "outward"]]) {
    const doc = [block, fil([["r0", 30, 0], ["r1", 30, 20]]), { id: "s3", op: "shell", body: "s1", t, open: [topRef] }];
    const m = buildOk(doc);
    const inner = E.allGroups(m).find((x) => x.g.ids.has("s3/in(s2/blend(r0))"));
    const ref = JSON.parse(JSON.stringify(E.pickFace(m, inner.bid, inner.g.faces[0])));
    const was = groupInfo(inner.body, inner.g);
    console.log(`  ${label} hollow, inner round ref:`, fmt(ref.ids), "->", showGroup(inner.body, inner.g));
    const n = buildOk([block, fil([["r0", 30, 0], ["r1", 30, 20], ["r2", 0, 20]]), doc[2]]);
    expectFace(`${label}: third edge rounded upstream, inner round keeps its name`, n, ref, (i) => near(i.c, was.c) && i.a === was.a);
    const n2 = buildOk([block, fil([["r2", 0, 0], ["r1", 30, 20], ["r0", 30, 0]]), doc[2]]);
    expectFace(`${label}: edges listed in another order plus a new one`, n2, ref, (i) => near(i.c, was.c) && i.a === was.a);
  }
  // audit 53: inner walls round two holes, a third hole inserted
  const holes = [block, cyl("s2", [8, 10], 2, -1, 12, "cut"), cyl("s3", [22, 10], 2, -1, 12, "cut"), { id: "s5", op: "shell", body: "s1", t: 1, open: [topRef] }];
  const m = buildOk(holes);
  const w = E.allGroups(m).find((x) => x.g.ids.has("s5/in(s3/side(s3c))"));
  const ref = JSON.parse(JSON.stringify(E.pickFace(m, w.bid, w.g.faces[0])));
  console.log("  inner wall round hole 2:", fmt(ref.ids), "->", showGroup(w.body, w.g));
  const n = buildOk(insert(holes, "s5", cyl("s4", [15, 10], 2, -1, 12, "cut")));
  expectFace("third hole inserted before the hollow: the ref stays on hole 2's wall", n, ref, (i) => near(i.c, [22, 10, null]));
});

// ------------------------------------------------------------------------------------------------ i
run("i", "turned cone faces (audit 5, 10, 48, 54)", () => {
  const base = [box("s1", 0, 0, 40, 20, 0, 10), cyl("s2", [10, 10], 3, -1, 12, "cut"), cyl("s3", [30, 10], 2, -1, 12, "cut")];
  const m0 = buildOk(base);
  const rim = (x, r) => clickEdge(m0, (i) => near(i.c, [x, 10, 10]) && Math.abs(i.len - 2 * Math.PI * r) < 0.01);
  const ch = { id: "s4", op: "chamfer", body: "s1", r: 1, edges: [{ key: "c0", ref: rim(10, 3) }, { key: "c1", ref: rim(30, 2) }] };
  const rotate = (angle) => ({ id: "s5", op: "rotate", body: "s1", angle, centre: [20, 10, 0] });
  const doc = [...base, ch, rotate(30)];
  const m = buildOk(doc);
  const where = (x, a) => [20 + (x - 20) * Math.cos((a * Math.PI) / 180), 10 + (x - 20) * Math.sin((a * Math.PI) / 180), null];
  const coneRim = clickEdge(m, (i, le) => near(i.c, [...where(30, 30).slice(0, 2), 10]) && le.ids.some((s) => [...s].some((x) => x.includes("blend(c1)"))));
  const cone = click(m, (i, g) => g.ids.has("s4/blend(c1)"));
  console.log("  cone ref:", fmt(cone.ids), " cone rim edge ref:", fmt(coneRim.a), "|", fmt(coneRim.b));
  const fil = { id: "s6", op: "fillet", body: "s1", r: 0.3, edges: [{ key: "f0", ref: coneRim }] };
  for (const a of [30, 90, 120, 210]) {
    const n = buildOk([...base, ch, rotate(a), fil]);
    const made = E.allGroups(n).filter((x) => x.g.ids.has("s6/blend(f0)"));
    verdict(`angle ${a}: the fillet is on the SMALL hole's chamfer rim`, made.length === 1 && near(groupInfo(made[0].body, made[0].g).c, where(30, a), 0.05) ? "PASS" : "FAIL", made.length ? showGroup(made[0].body, made[0].g) : JSON.stringify(n.errors));
  }
  expectFace("angle 120: the cone face ref", buildOk([...base, ch, rotate(120)]), cone, (i) => near(i.c, where(30, 120), 0.05));
  // corner spheres and fillet cylinders of an all-rounded box, turned
  const bm = buildOk([box("s1", 0, 0, 30, 20, 0, 10)]);
  const all = E.logicalEdges(bm.bodies.s1).map((le, k) => ({ key: "r" + String(k).padStart(2, "0"), ref: E.pickEdge(bm, "s1", le) }));
  const R = [box("s1", 0, 0, 30, 20, 0, 10), { id: "s2", op: "fillet", body: "s1", r: 2, edges: all }];
  const a = buildOk(R), b = buildOk([...R, { id: "s3", op: "rotate", body: "s1", angle: 37, axis: [1, 1, 1] }]);
  const names = (x) => x.bodies.s1.rec.map((r) => fmt(r.ids)).sort().join();
  verdict(`all-rounded box (8 sphere corners) turned 37 deg: ${a.bodies.s1.faces.length} face names unchanged`, names(a) === names(b) ? "PASS" : "FAIL", "e.g. " + a.bodies.s1.rec.map((r) => fmt(r.ids)).filter((x) => x.includes("corner")).slice(0, 2).join(" "));
  // lofted cone turned
  const L = [{ id: "s1", op: "loft", sections: [{ at: 0, sketch: circ("a", [0, 0], 6) }, { at: 8, sketch: circ("b", [0, 0], 3) }] }];
  const lm = buildOk(L);
  const side = click(lm, (i, g) => g.ids.has("s1/side(a)"));
  for (const angle of [30, 90, 210]) expectFace(`lofted cone turned ${angle}`, buildOk([...L, { id: "s2", op: "rotate", body: "s1", angle }]), side, (i, h) => h.g.ids.has("s1/side(b)"));
});

// ------------------------------------------------------------------------------------------------ j
run("j", "any cut on a lofted face (audit 9, 11)", () => {
  const L = { id: "s1", op: "loft", sections: [{ at: 0, sketch: circ("a", [0, 0], 8) }, { at: 10, sketch: circ("b", [0, 0], 5) }] };
  const m = buildOk([L]);
  const rim = clickEdge(m, (i) => near(i.c, [0, 0, 10]));
  const side = click(m, (i, g) => g.ids.has("s1/side(a)"));
  console.log("  side ref:", fmt(side.ids), " rim ref:", fmt(rim.a), "|", fmt(rim.b), ` (${m.bodies.s1.faces.length} kernel faces, side in two halves)`);
  const notches = { "notch in the middle of the side": box("s2", 4, -2, 12, 2, 3, 4, "cut"), "notch across the rim": box("s2", 3, -2, 12, 2, 8, 4, "cut"), "slot right round (side cut in two)": { id: "s2", op: "extrude", sketch: circ("o", [0, 0], 12), holes: [circ("i", [0, 0], 4)], at: 4, h: 2, mode: "cut", body: "s1" } };
  for (const [label, cut] of Object.entries(notches)) {
    const n = buildOk([L, cut]);
    console.log(`  ${label}: faces now`, E.topo(n.bodies.s1).groups.filter((g) => [...g.ids].some((x) => x.startsWith("s1/side"))).map((g) => `${showGroup(n.bodies.s1, g)} [${g.faces.length} kernel]`).join(" ; "));
    const fr = E.resolveFace(n, side);
    if (label.startsWith("slot")) verdict(`${label}: face ref (picked whole)`, fr.status === "ambiguous" ? "AMBIGUOUS" : fr.status === "one" ? "NOTE" : "FAIL", describe(n, fr));
    else verdict(`${label}: face ref`, fr.status === "one" ? "PASS" : "FAIL", describe(n, fr));
    const er = E.resolveEdge(n, rim);
    verdict(`${label}: top rim edge ref`, er.status === "one" ? "PASS" : er.status === "many" ? "NOTE" : "FAIL", describe(n, er));
    const f = E.build([L, cut, { id: "s3", op: "fillet", body: "s1", r: 0.5, edges: [{ key: "r0", ref: rim }] }]);
    verdict(`${label}: the later rim fillet builds`, f.errors.s3 ? "FAIL" : "PASS", f.errors.s3 ?? "");
  }
  // audit 11: twisted loft, TWO tools subtracted in one step
  const sq = (p, a) => poly(p, [0, 1, 2, 3].map((k) => { const t = ((45 + 90 * k + a) * Math.PI) / 180; return [8 * Math.cos(t), 8 * Math.sin(t)]; }));
  const T = { id: "s1", op: "loft", sections: [{ at: 0, sketch: sq("a", 0) }, { at: 10, sketch: sq("b", 30) }] };
  const tools = [box("t1", 2, -2, 12, 2, 3, 3), box("t2", -2, 2, 2, 12, 6, 2)];
  const tm = buildOk([T]);
  const refs = [0, 1, 2, 3].map((k) => click(tm, (i, g) => g.ids.has(`s1/side(a${k})`)));
  const n = buildOk([T, ...tools, { id: "s4", op: "combine", kind: "cut", body: "s1", tools: ["t1", "t2"] }]);
  const res = refs.map((r) => E.resolveFace(n, r));
  verdict("twisted loft, two notch bodies in one Combine: all four spline sides still resolve", res.every((r, k) => r.status === "one" && r.hits[0].g.ids.has(`s1/side(a${k})`)) ? "PASS" : "FAIL", res.map((r) => describe(n, r)).join(" ; "));
});

// ------------------------------------------------------------------------------------------------ extras
run("x", "extra probes: places the scheme is weak or a rule decides", () => {
  const block = box("s1", 0, 0, 30, 20, 0, 10);
  // flush construction faces
  const flush = buildOk([block, box("s2", 5, 5, 12, 12, 6, 4, "cut")]);
  const topG = E.allGroups(flush).find((x) => x.g.ids.has("s1/end"));
  verdict("cut whose tool ends exactly flush with the top: does the top pick up the tool cap's id?", topG.g.ids.size === 1 ? "PASS" : "NOTE", fmt(topG.g.ids));
  // a tool wall lying ON a body wall: does the body wall pick up a false alias from the construction tool?
  const side = buildOk([block, box("s2", 5, 0, 12, 8, 5, 5, "cut")]);
  const front = E.allGroups(side).find((x) => x.g.ids.has("s1/side(s1l0)"));
  verdict("cut whose tool has a wall flush ON a body wall: does that wall pick up the tool's id?", front.g.ids.size === 1 ? "PASS" : "NOTE", fmt(front.g.ids));
  // the two lips of a half-round groove: same two faces, same two end faces
  const groove = (x, r = 3) => cyl("s2", [x, 10], r, -1, 22, "cut", "s1", "XZ");
  const gm = buildOk([block, groove(15)]);
  const setting = E.options.oriented;
  E.options.oriented = true;
  const lip = clickEdge(gm, (i) => near(i.c, [12, 10, 10]));
  console.log("  lip ref:", JSON.stringify({ a: lip.a, b: lip.b, ends: lip.ends, only: lip.only, from: lip.from, to: lip.to }));
  E.options.oriented = false;
  const plainLip = clickEdge(gm, (i) => near(i.c, [12, 10, 10]));
  const pl = E.resolveEdge(gm, plainLip);
  verdict("groove lip, end faces only (the design as written), NO edit at all", pl.status === "one" ? "PASS" : "FAIL", describe(gm, pl));
  E.options.oriented = true;
  expectEdge("groove lip, with walk direction: groove moved and resized", buildOk([block, groove(22, 4)]), lip, at(18, 10, 10));
  expectEdge("...body turned 180 before the consumer", buildOk([block, groove(15), { id: "s3", op: "rotate", body: "s1", angle: 180, centre: [15, 10, 0] }]), lip, at(18, 10, 10));
  expectEdge("...body mirrored in place before the consumer", buildOk([block, groove(10), { id: "s3", op: "mirror", body: "s1", n: [1, 0, 0], at: [15, 0, 0] }]), lip, at(23, 10, 10));
  expectStatus("...groove moved off the left end so the picked lip is gone", buildOk([block, groove(1)]), lip, "gone", "PASS", E.resolveEdge);
  E.options.oriented = setting;
  // audit 55 and its reverse
  const boss = (h) => [block, box("s2", 30, 0, 40, 20, 0, h, "fuse")];
  const tall = buildOk(boss(12)), bossTop = click(tall, at(35, 10, 12)), oldTop = click(tall, at(15, 10, 10));
  const level = buildOk(boss(10));
  const r = E.resolveFace(level, bossTop);
  verdict("boss edited level with the block (audit 55): the boss ref finds the merged face", r.status === "one" ? "PASS" : "FAIL", describe(level, r) + "  (a pull now moves the whole merged face)");
  const merged = click(level, top(10));
  const back = E.resolveFace(buildOk(boss(12)), merged);
  verdict("ref made on the merged face, then the boss grows again", back.status === "ambiguous" ? "AMBIGUOUS" : "NOTE", "stored " + fmt(merged.ids) + " -> " + describe(buildOk(boss(12)), back));
  // audit 52
  const grid = (n) => [box("s1", 0, 0, 40, 30, 0, 5), box("s2", 2, 2, 6, 6, 5, 4, "fuse"), { id: "s3", op: "linear", source: "s2", body: "s1", n, n2: 2, d: [8, 0, 0], d2: [0, 10, 0] }];
  const g3 = buildOk(grid(3)), post = click(g3, at(4, 14, 9));
  console.log("  post in row 2:", fmt(post.ids));
  for (const n of [4, 2]) expectFace(`grid count across 3 -> ${n}: ref stays on its post (audit 52)`, buildOk(grid(n)), post, at(4, 14, 9));
  // ring groove: a rule chooses
  const whole = click(buildOk([block]), top(10));
  const ringDoc = [block, { id: "s2", op: "extrude", sketch: circ("o", [15, 10], 6), holes: [circ("i", [15, 10], 4)], at: 8, h: 4, mode: "cut", body: "s1" }];
  const ring = buildOk(ringDoc), rr = E.resolveFace(ring, whole);
  verdict("whole top, ring groove added later: the neighbour rule CHOOSES the outer ring", "NOTE", describe(ring, rr));
  // symmetric split
  const washer = [cyl("s1", [0, 0], 20, 0, 6), cyl("s2", [0, 0], 10, -1, 8, "cut")];
  const drilled = [...washer, cyl("s3", [0, 6], 3, -30, 60, "cut", "s1", "YZ")];
  const w = buildOk(drilled);
  const halves = E.allGroups(w).filter((x) => x.g.ids.has("s1/end"));
  if (halves.length === 2) {
    const ref = E.pickFace(w, halves[0].bid, halves[0].g.faces[0]);
    expectStatus("one drill across a washer: two top halves with identical neighbours, pick one", w, ref, "ambiguous", "AMBIGUOUS");
  } else verdict("washer setup", "FAIL", "pieces " + halves.length);
});

// ------------------------------------------------------------------------------------------------
const c = {};
for (const t of H.tally) c[t.v] = (c[t.v] ?? 0) + 1;
console.log("\nTOTAL", JSON.stringify(c));
for (const t of H.tally) if (t.v !== "PASS") console.log(`  ${t.v.padEnd(9)} ${t.section.slice(0, 3)} ${t.label}`);
