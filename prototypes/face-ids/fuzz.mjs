// Random documents, to find what the hand-made cases do not. Three questions:
//  A. with no edit at all, can a reference to every face / edge be resolved back to that one face / edge?
//  B. after an unrelated feature is inserted early, far away, does every reference still land on its own face?
//  C. after every tool is nudged by a hair (same topology), does every reference still land on its own face?
// Geometry is used only as the oracle.
import * as H from "./harness.mjs";
import * as E from "./engine.mjs";
import { base, makeTools, step, tool, reseed, current } from "./gen.mjs";
const NUDGE = +(process.argv[4] ?? 0.06);
if (process.argv[5] === "oriented") E.options.oriented = true;
if (process.argv[6] === "exact") E.options.exactFirst = true;
const N = +(process.argv[2] ?? 150), seed0 = +(process.argv[3] ?? 1);
reseed(seed0);
const far = H.cyl("u1", [108, 20], 3, -1, 12, "cut");
const key = (i) => `${i.a}|${i.c}`;
const tot = { docs: 0, skippedKernel: 0, gaps: 0, gapMsgs: [], faces: 0, edges: 0,
  A: { faceAmb: 0, faceWrong: 0, edgeAmb: 0, edgeWrong: 0 }, B: { n: 0, amb: 0, wrong: 0, gone: 0, en: 0, eamb: 0, ewrong: 0, egone: 0 }, C: { docs: 0, n: 0, amb: 0, wrong: 0, gone: 0, en: 0, eamb: 0, ewrong: 0, egone: 0 },
  // D: one tool removed. E: one more random tool inserted first. Judged only where the very same face / edge (same area or length AND centre) still exists.
  D: { n: 0, right: 0, amb: 0, wrong: 0, gone: 0 }, De: { n: 0, right: 0, amb: 0, wrong: 0, gone: 0 }, E: { n: 0, right: 0, amb: 0, wrong: 0, gone: 0 }, Ee: { n: 0, right: 0, amb: 0, wrong: 0, gone: 0 } };
const examples = [];
const note = (s) => { if (examples.length < 12) examples.push(s); };

for (let d = 0; d < N; d++) {
  const docSeed = current();
  const tools = makeTools();
  const doc = [base, ...tools.map((t) => step(t))];
  const m = E.build(doc);
  const errs = Object.values(m.errors);
  const gap = errs.filter((e) => e.includes("no id"));
  if (gap.length) { tot.gaps++; if (tot.gapMsgs.length < 3) tot.gapMsgs.push(gap[0]); continue; }
  if (errs.length || !m.bodies.s1) { tot.skippedKernel++; continue; }
  tot.docs++;
  const groups = E.allGroups(m);
  const infos = groups.map((x) => H.groupInfo(x.body, x.g));
  const refs = groups.map((x) => JSON.parse(JSON.stringify(E.pickFace(m, x.bid, x.g.faces[0]))));
  tot.faces += groups.length;
  refs.forEach((ref, k) => {
    const r = E.resolveFace(m, ref);
    if (r.status !== "one") { tot.A.faceAmb++; note(`A face ${r.status} seed=${docSeed} ${H.fmt(ref.ids)} only=${ref.only} candidates=${r.hits.length}`); }
    else if (r.hits[0].g !== groups[k].g) { tot.A.faceWrong++; note(`A face WRONG seed=${docSeed} ${H.fmt(ref.ids)}`); }
  });
  const les = E.logicalEdges(m.bodies.s1);
  const erefs = les.map((le) => JSON.parse(JSON.stringify(E.pickEdge(m, "s1", le))));
  const einfo = les.map((le) => H.edgeInfo(le.es));
  tot.edges += les.length;
  erefs.forEach((ref, k) => {
    const r = E.resolveEdge(m, ref);
    if (r.status !== "one") { tot.A.edgeAmb++; note(`A edge ${r.status} seed=${docSeed} ${H.fmt(ref.a)}|${H.fmt(ref.b)} ends=${ref.ends} x${r.hits.length}`); }
    else if (!r.hits[0].es[0].IsSame(les[k].es[0])) { tot.A.edgeWrong++; note(`A edge WRONG seed=${docSeed}`); }
  });

  // B
  const b = E.build([base, far, ...doc.slice(1)]);
  if (!Object.keys(b.errors).length) {
    const after = E.allGroups(b).map((x) => H.groupInfo(x.body, x.g));
    refs.forEach((ref, k) => {
      if (E.resolveFace(m, ref).status !== "one") return;
      tot.B.n++;
      const r = E.resolveFace(b, ref);
      if (r.status === "gone") { tot.B.gone++; note(`B face gone seed=${docSeed} ${H.fmt(ref.ids)}`); return; }
      if (r.status !== "one") { tot.B.amb++; return; }
      const got = H.groupInfo(r.hits[0].body, r.hits[0].g);
      const twin = after.some((i) => key(i) === key(infos[k]));
      if (twin ? key(got) !== key(infos[k]) : H.fmt(r.hits[0].g.ids) !== H.fmt(groups[k].g.ids)) { tot.B.wrong++; note(`B face WRONG seed=${docSeed} ${H.fmt(ref.ids)} was ${key(infos[k])} got ${key(got)}`); }
    });
    erefs.forEach((ref, k) => {
      if (E.resolveEdge(m, ref).status !== "one") return;
      tot.B.en++;
      const r = E.resolveEdge(b, ref);
      if (r.status === "gone") tot.B.egone++;
      else if (r.status !== "one") tot.B.eamb++;
      else {
        const got = H.edgeInfo(r.hits[0].es);
        const twin = E.logicalEdges(b.bodies.s1).some((le) => JSON.stringify(H.edgeInfo(le.es)) === JSON.stringify(einfo[k]));
        if (twin && JSON.stringify(got) !== JSON.stringify(einfo[k])) { tot.B.ewrong++; note(`B edge WRONG seed=${docSeed}`); }
      }
    });
  }
  // C
  const c = E.build([base, ...tools.map((t) => step(t, NUDGE))]);
  if (!Object.keys(c.errors).length) {
    const cg = E.allGroups(c);
    const sig = (gs) => gs.map((x) => H.fmt(x.g.ids)).sort().join();
    if (sig(cg) === sig(groups)) {
      tot.C.docs++;
      const ci = cg.map((x) => H.groupInfo(x.body, x.g));
      refs.forEach((ref, k) => {
        if (E.resolveFace(m, ref).status !== "one") return;
        tot.C.n++;
        const r = E.resolveFace(c, ref);
        if (r.status === "gone") { tot.C.gone++; note(`C face gone seed=${docSeed} ${H.fmt(ref.ids)}`); return; }
        if (r.status !== "one") { tot.C.amb++; return; }
        const dist = (i) => Math.hypot(...i.c.map((v, q) => v - infos[k].c[q])) + Math.abs(i.a - infos[k].a) / 100;
        const best = cg.map((x, j) => [x, dist(ci[j])]).filter(([x]) => H.fmt(x.g.ids) === H.fmt(groups[k].g.ids)).sort((p, q) => p[1] - q[1]);
        if (best[0][0].g !== r.hits[0].g && best[0][1] < 1 + NUDGE) { tot.C.wrong++; note(`C face WRONG seed=${docSeed} ${H.fmt(ref.ids)}`); }
      });
      const pair = (le) => [H.fmt(le.ids[0]), H.fmt(le.ids[1])].sort().join("|");
      const ces = E.logicalEdges(c.bodies.s1).map((le) => ({ le, i: H.edgeInfo(le.es) }));
      erefs.forEach((ref, k) => {
        if (E.resolveEdge(m, ref).status !== "one") return;
        tot.C.en++;
        const r = E.resolveEdge(c, ref);
        if (r.status === "gone") { tot.C.egone++; return; }
        if (r.status !== "one") { tot.C.eamb++; return; }
        const dist = (i) => Math.hypot(...i.c.map((v, q) => v - einfo[k].c[q])) + Math.abs(i.len - einfo[k].len) / 10;
        const best = ces.filter((e) => pair(e.le) === pair(les[k])).map((e) => [e, dist(e.i)]).sort((p, q) => p[1] - q[1]);
        if (best.length && !best[0][0].le.es[0].IsSame(r.hits[0].es[0]) && best[0][1] < 1 + NUDGE) { tot.C.ewrong++; note(`C edge WRONG seed=${docSeed} ${H.fmt(ref.a)}|${H.fmt(ref.b)} ends=${ref.ends}`); }
      });
    }
  }
  // D and E: edits that change what is there
  for (const [tag, edited] of [["D", [base, ...tools.filter((_, i) => i !== d % tools.length).map((t) => step(t))]], ["E", [base, step({ ...tool(90 + (d % 9)) }), ...tools.map((t) => step(t))]]]) {
    const x = E.build(edited);
    if (Object.keys(x.errors).length) continue;
    const fs = E.allGroups(x).map((g) => ({ g, k: key(H.groupInfo(g.body, g.g)) }));
    refs.forEach((ref, k) => {
      if (E.resolveFace(m, ref).status !== "one") return;
      const twin = fs.filter((f) => f.k === key(infos[k]) && H.fmt(f.g.g.ids) === H.fmt(groups[k].g.ids));
      if (twin.length !== 1) return;
      const o = tot[tag]; o.n++;
      const r = E.resolveFace(x, ref);
      if (r.status === "gone") { o.gone++; note(`${tag} face gone although it is unchanged seed=${docSeed} ${H.fmt(ref.ids)} only=${ref.only}`); }
      else if (r.status !== "one") o.amb++;
      else if (r.hits[0].g === twin[0].g.g) o.right++;
      else { o.wrong++; note(`${tag} face WRONG seed=${docSeed} ${H.fmt(ref.ids)}`); }
    });
    const es = E.logicalEdges(x.bodies.s1).map((le) => ({ le, k: JSON.stringify(H.edgeInfo(le.es)) }));
    erefs.forEach((ref, k) => {
      if (E.resolveEdge(m, ref).status !== "one") return;
      const pair = (le) => [H.fmt(le.ids[0]), H.fmt(le.ids[1])].sort().join("|");
      const twin = es.filter((e) => e.k === JSON.stringify(einfo[k]) && pair(e.le) === pair(les[k]));
      if (twin.length !== 1) return;
      const o = tot[tag + "e"]; o.n++;
      const r = E.resolveEdge(x, ref);
      if (r.status === "gone") { o.gone++; note(`${tag} edge gone although it is unchanged seed=${docSeed} ${H.fmt(ref.a)}|${H.fmt(ref.b)}`); }
      else if (r.status === "many") { r.hits.some((h) => h.es[0].IsSame(twin[0].le.es[0])) ? o.amb++ : o.wrong++; }
      else if (r.status !== "one") o.amb++;
      else if (r.hits[0].es[0].IsSame(twin[0].le.es[0])) o.right++;
      else { o.wrong++; note(`${tag} edge WRONG seed=${docSeed} ${H.fmt(ref.a)}|${H.fmt(ref.b)} ends=${ref.ends} split=${ref.split}`); }
    });
  }
}
console.log(JSON.stringify(tot));
console.log(examples.join("\n"));
