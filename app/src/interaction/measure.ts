// The measure report (`dec_measure_report`, `in_546`, `in_616`): what the selection is, in numbers, as lines of text for a panel. Pure: the scene and the selection in, sections out. The tape measure's bubbles
// (`tape.ts`) stay; this says more and is not tied to faces. Nothing is guessed: a number the model does not have is left out.
import { isBodyHidden } from "../operation/commands.ts";
import { units } from "../shared/units.ts";
import { roundedText, placesText, angleWithUnit } from "../shared/numbers.ts";
import type { Ref } from "../shared/ref.ts";
import type { Vec3 } from "../math/vec.ts";
import { sub, dot, cross, length, normalize } from "../math/vec.ts";
import type { Scene } from "../operation/scene.ts";
import { lookup } from "../operation/scene.ts";
import type { Part, Line } from "../operation/part.ts";
import { pointOf, curvePoints } from "../operation/part.ts";
import { readingsOf, readingsBetween } from "./tape.ts";
import { surfaceTriangles } from "./surfaces.ts";
import { settings } from "../shared/settings.ts";
import { clearanceBetween } from "./clearance.ts";
import { overlapOf } from "./overlap.ts";
import { massOf, massOfAll, bodyTriangles } from "./mass.ts";
import { wallThickness } from "../operation/thickness.ts";
import type { Walls } from "../operation/thickness.ts";
import type { Clearance } from "./clearance.ts";

/** `named`: the label (of a section, its title) holds a body's name, the owner's words: it is not put in the number system in use, or a body called "Spacer 5 mm" was renamed "Spacer 0.1969 in" by the report (`in_2689`, after review). */
export interface MeasureLine { label: string; value: string; named?: boolean }
export interface MeasureSection { title: string; lines: MeasureLine[]; named?: boolean }

/** A number of the report that is neither a length nor an angle (a weight, a share in %): two places, whatever the Decimals choice. */
const r2 = (x: number): string => roundedText(x);
/**
 * The millimetre number of a length, an area or a volume of the report. In millimetres it is written at the places of the Decimals choice (`dec_feature_tolerances_decimals`, Standard: two). With inches in use the
 * report's text is turned afterwards (`inUnitsText`), which rounds at the places chosen; so here the number is only cleaned of noise, or the inch would be rounded twice.
 */
const L = (x: number): string => (units.system === "in" ? String(Math.round(x * 1e6) / 1e6 + 0) : placesText(x, 2));
/** An angle of the report, in degrees. */
const A = (x: number): string => angleWithUnit(x); // (with its degree sign, or in degrees-minutes-seconds, `in_3034`)
const mm = (x: number): string => `${L(x)} mm`;
const deg = (rad: number): number => (rad * 180) / Math.PI;

/** The area of a part that has a mesh (a face: flat or round), mm². */
function areaOf(scene: Scene, p: Part): number {
  const tris = surfaceTriangles(lookup(scene), p);
  if (!tris) return 0;
  let a = 0;
  for (let i = 0; i + 8 < tris.length; i += 9) {
    const u: Vec3 = [tris[i + 3]! - tris[i]!, tris[i + 4]! - tris[i + 1]!, tris[i + 5]! - tris[i + 2]!];
    const v: Vec3 = [tris[i + 6]! - tris[i]!, tris[i + 7]! - tris[i + 1]!, tris[i + 8]! - tris[i + 2]!];
    a += length(cross(u, v)) / 2;
  }
  return a;
}
/** An edge of the body that is not straight: (part of) a circle, a curve, or a chord of one. */
const curvedEdge = (p: Part): p is Line => p.kind === "line" && p.origin === "body" && !p.cut && (!!p.circle || !!p.path || !!p.curve || !!p.piece);
/**
 * Is the area summed from this face's triangles its true area? Only for a flat face with straight sides all round: a round face is drawn as flat pieces and a flat face with an arc in its outline as chords, so the sum is
 * a little off (a pocket floor with rounded ends read 487.09 for 486.90) and is said with "about" (`in_2691` question 30 f, `in_2689`, `precise-measure-areas-from-mesh`). The volume beside it is the kernel's, exact.
 * Flat: every point of the mesh in one plane. Straight sides: no round edge of its body lies in that plane (one that lies there but bounds another face makes this one "about" too: said once too often, never too seldom).
 */
function areaIsExact(scene: Scene, p: Part): boolean {
  if (p.kind !== "plane" || p.curved || p.rounded || p.round || p.sphere || p.cone) return false;
  const tris = surfaceTriangles(lookup(scene), p);
  if (!tris || tris.length < 9) return false;
  let n: Vec3 | null = null;
  for (let i = 0; i + 8 < tris.length && !n; i += 9) {
    const c = cross([tris[i + 3]! - tris[i]!, tris[i + 4]! - tris[i + 1]!, tris[i + 5]! - tris[i + 2]!], [tris[i + 6]! - tris[i]!, tris[i + 7]! - tris[i + 1]!, tris[i + 8]! - tris[i + 2]!]);
    if (length(c) > 1e-12) n = normalize(c);
  }
  if (!n) return false;
  const o: Vec3 = [tris[0]!, tris[1]!, tris[2]!], nn = n;
  const off = (q: Vec3): number => Math.abs(dot(sub(q, o), nn));
  for (let i = 0; i + 2 < tris.length; i += 3) if (off([tris[i]!, tris[i + 1]!, tris[i + 2]!]) > 1e-6) return false;
  const get = lookup(scene), of = (p as { of?: Ref }).of;
  const inPlane = (l: Line): boolean => {
    if (l.circle) return off(l.circle.center) < 1e-4 && Math.abs(dot(normalize(l.circle.normal), nn)) > 1 - 1e-6;
    if (l.path?.length) return l.path.every((q) => off(q) < 1e-4);
    const [a, b] = [pointOf(get, l.a), pointOf(get, l.b)];
    return !!a && !!b && off(a) < 1e-4 && off(b) < 1e-4;
  };
  return !Object.values(scene.parts).some((l) => curvedEdge(l) && (l as { of?: Ref }).of === of && inPlane(l));
}
/** An area as the report says it: with "about" when it is summed from triangles that only come near the face. */
const areaWords = (mm2: number, exact: boolean): string => `${exact ? "" : "about "}${L(mm2)} mm²`;
const bodies = (scene: Scene): Extract<Part, { kind: "body" }>[] => Object.values(scene.parts).filter((p): p is Extract<Part, { kind: "body" }> => p.kind === "body");
/** The faces, edges and corners of a body: with several bodies each says which it belongs to (`of`), with one they are all its. */
function partsOfBody(scene: Scene, ref: Ref): Part[] {
  const many = bodies(scene).length > 1;
  return Object.values(scene.parts).filter((p) => p.origin === "body" && (many ? (p as { of?: Ref }).of === ref : true));
}
/** The weight of a volume at the material's density (`settings.measure`), in grams. */
/**
 * The name a body goes by when none was given: "Body" and its place among the bodies. A name the owner gave another body is not given out a second time (Body 1 renamed "Body 2" before there was a second body): the
 * body takes the next number past the count that nobody has.
 */
export function bodyNumber(scene: Scene, ref: Ref): string {
  const all = Object.values(scene.parts).filter((p) => p.kind === "body");
  const given = new Set(all.flatMap((b) => (typeof b.id === "string" && scene.names?.[b.id] ? [scene.names[b.id]!] : [])));
  let spare = all.length;
  for (let i = 0; i < all.length; i++) {
    const b = all[i]!;
    let label = `Body ${i + 1}`;
    if (!(typeof b.id === "string" && scene.names?.[b.id])) while (given.has(label)) label = `Body ${++spare}`;
    if (b.ref === ref) return label;
  }
  return "Body 0";
}
/**
 * A body as the Bodies list names it (`panels.ts` `bodyLabel`: the name given there, else its number), with "(hidden)" when its eye is off: the report said "Body 1" and "To Body 2" of bodies renamed Flange and Gasket, and
 * counted a hidden one without a word (`in_2689`, `onshape-measure-ignores-body-names`). Read here from `scene.names`, not through `panels.ts`, which imports this module.
 */
const bodyName = (scene: Scene, b: Extract<Part, { kind: "body" }>): string => `${(typeof b.id === "string" ? scene.names?.[b.id] : undefined) ?? bodyNumber(scene, b.ref)}${isBodyHidden(scene, b.ref) ? " (hidden)" : ""}`;
const grams = (volumeMm3: number): number => (volumeMm3 / 1000) * settings.measure.densityGramsPerCm3;

function bodySection(scene: Scene, body: Extract<Part, { kind: "body" }>, title: string): MeasureSection {
  const parts = partsOfBody(scene, body.ref);
  const faces = parts.filter((p) => p.kind === "plane" && !!p.mesh && !p.cap); // (the cut face of a cross section is a view, not a face of the body, `inspect-section-corrupts-measure`, `in_2612`)
  const area = faces.reduce((s, p) => s + areaOf(scene, p), 0);
  const lines: MeasureLine[] = [];
  if (body.volume !== undefined && Number.isFinite(body.volume)) {
    lines.push({ label: "Volume", value: `${L(body.volume)} mm³ (${L(body.volume / 1000)} cm³)` });
    lines.push({ label: "Weight, solid", value: `${r2(grams(body.volume))} g at ${settings.measure.densityGramsPerCm3} g/cm³` });
  }
  if (area > 0) lines.push({ label: "Surface area", value: areaWords(area, faces.every((p) => areaIsExact(scene, p))) });
  if (body.bbox) {
    const { min, max } = body.bbox;
    lines.push({ label: "Size", value: `${L(max[0] - min[0])} × ${L(max[1] - min[1])} × ${L(max[2] - min[2])} mm (X × Y × Z)` });
    lines.push({ label: "Lowest, highest", value: `Z ${L(min[2])} to ${L(max[2])} mm` });
    const walls = wallsOf(scene, body.ref);
    if (walls) {
      lines.push({ label: "Thinnest wall", value: `${L(walls.thinnest)} mm, near ${L(walls.at[0])}, ${L(walls.at[1])}, ${L(walls.at[2])}` });
      const min = settings.measure.minWallMm;
      lines.push({ label: `Under ${min} mm`, value: walls.thinShare > 0 ? `${r2(100 * walls.thinShare)} % of the surface has less than ${min} mm behind it: too thin to print well (marked red in the picture)` : walls.all ? `none: every wall is at least ${min} mm` : `none: every wall is at least ${min} mm (sampled: the body is very detailed)` });
    }
    const mass = massOf(scene, body.ref);
    if (mass) lines.push({ label: "Centre of mass", value: `${L(mass.centre[0])}, ${L(mass.centre[1])}, ${L(mass.centre[2])} mm (as solid all through)` });
    lines.push({ label: "Middle of its box", value: `${L((min[0] + max[0]) / 2)}, ${L((min[1] + max[1]) / 2)}, ${L((min[2] + max[2]) / 2)} mm` });
  }
  const others = bodies(scene).filter((o) => o.ref !== body.ref);
  for (const o of others.slice(0, 5)) lines.push({ label: `To ${bodyName(scene, o)}`, value: clearanceWords(clearanceBetween(scene, body.ref, o.ref), scene), named: true });
  lines.push({ label: "Drawn with", value: `${faces.length} faces, ${parts.filter((p) => p.kind === "line" && !p.cut).length} edges, ${new Set(parts.filter((p): p is Extract<Part, { kind: "line" }> => p.kind === "line" && !p.cut).flatMap((l) => [l.a, l.b])).size} corners (as the picture is built: a round face is several pieces)` });
  return { title, lines, named: true }; // (every caller gives the body's name as the title)
}


/** The axis of a round face (a hole or a post): a point on it and its direction. */
function roundAxis(p: Extract<Part, { kind: "plane" }>): { at: Vec3; dir: Vec3 } | null {
  const c = p.curved ?? (p.round && p.radius ? { axis: p.round.axis, dir: p.round.dir, center: p.round.center } : null);
  if (!c) return null;
  return { at: c.center, dir: normalize(c.dir ?? (c.axis === 0 ? [1, 0, 0] : c.axis === 1 ? [0, 1, 0] : [0, 0, 1])) };
}
/** The part of a vector that is across a direction. */
const across = (v: Vec3, dir: Vec3): Vec3 => sub(v, [dir[0] * dot(v, dir), dir[1] * dot(v, dir), dir[2] * dot(v, dir)]);
const xyz = (v: Vec3): string => `${L(Math.abs(v[0]))}, ${L(Math.abs(v[1]))}, ${L(Math.abs(v[2]))} mm`;
/** The centre of a round edge (a rim): where its axis cuts its plane. */
const rimCentre = (scene: Scene, p: Line): Vec3 | null => (p.circle ? p.circle.center : p.center ? pointOf(lookup(scene), p.center) : null);

/** The length of an edge, mm: a straight one by its ends, a curved one along its curve (found from the points it is drawn through, so a hair short). */
function edgeLength(scene: Scene, p: Line): number | null {
  const get = lookup(scene);
  const curve = curvePoints(get, p);
  if (curve && curve.length > 1) { let s = 0; for (let i = 1; i < curve.length; i++) s += length(sub(curve[i]!, curve[i - 1]!)); return s; }
  const [a, b] = [pointOf(get, p.a), pointOf(get, p.b)];
  return a && b ? length(sub(a, b)) : null;
}
const edgeDir = (scene: Scene, p: Line): Vec3 | null => {
  const get = lookup(scene);
  const [a, b] = [pointOf(get, p.a), pointOf(get, p.b)];
  return a && b && length(sub(a, b)) > 1e-9 ? normalize(sub(b, a)) : null;
};
const edgeSection = (scene: Scene, p: Line, title: string): MeasureSection => {
  const lines: MeasureLine[] = [];
  const len = edgeLength(scene, p);
  if (len !== null) lines.push({ label: p.circle || p.center ? "Length along it" : "Length", value: mm(len) });
  const get = lookup(scene);
  const radius = p.circle?.radius ?? (p.center ? (() => { const [c, a] = [pointOf(get, p.center!), pointOf(get, p.a)]; return c && a ? length(sub(a, c)) : null; })() : null);
  if (radius) { lines.push({ label: "Radius", value: mm(radius) }); lines.push({ label: "Diameter", value: mm(2 * radius) }); }
  const d = edgeDir(scene, p);
  if (d && !p.circle && !p.center && !p.mid) lines.push({ label: "Tilt from level", value: `${A(Math.asin(Math.min(1, Math.abs(d[2]))) * 180 / Math.PI)}` });
  return { title, lines };
};

/** The line of the volume two overlapping bodies share: the kernel's answer when it has come, else that it is being worked out (`overlap.ts`). */
function overlapLine(scene: Scene, a: Ref, b: Ref): MeasureLine {
  const o = overlapOf(scene, a, b);
  if (!o || o === "working") return { label: "Shared volume", value: "being worked out…" };
  if ("error" in o) return { label: "Shared volume", value: `not found (${o.error})` };
  const [pa, pb] = [scene.parts[a], scene.parts[b]];
  const small = Math.min(...[pa, pb].map((p) => (p?.kind === "body" && p.volume ? p.volume : Infinity)));
  const share = Number.isFinite(small) && small > 0 && o.mm3 > 0 ? `, ${r2((100 * o.mm3) / small)} % of the smaller body` : "";
  return { label: "Shared volume", value: o.mm3 > 1e-6 ? `${L(o.mm3)} mm³ (${L(o.mm3 / 1000)} cm³)${share}` : "none (they only touch)" };
}
const wallsKept = new WeakMap<Scene, Map<Ref, Walls | null>>();
/**
 * The triangles of the places too thin to print (`in_626`) of the bodies selected, or of all bodies when none is: one list, kept for the scene and the selection (the same list is returned while nothing changes, so the
 * picture can tell that it need not be built again). Null when nothing is too thin.
 */
const thinKept = new WeakMap<Scene, Map<string, number[] | null>>();
export function thinPlacesOf(scene: Scene, selection: readonly Ref[]): number[] | null {
  const bodiesSel = selection.filter((r) => scene.parts[r]?.kind === "body");
  const refs = bodiesSel.length ? bodiesSel : bodies(scene).map((b) => b.ref);
  const key = refs.join("|");
  let by = thinKept.get(scene);
  if (!by) thinKept.set(scene, (by = new Map()));
  if (!by.has(key)) {
    const all = refs.flatMap((r) => wallsOf(scene, r)?.thinTris ?? []);
    by.set(key, all.length ? all : null);
  }
  return by.get(key)!;
}
/** The wall thickness of a body, kept for the scene (the report is made again every frame). */
function wallsOf(scene: Scene, body: Ref): Walls | null {
  let by = wallsKept.get(scene);
  if (!by) wallsKept.set(scene, (by = new Map()));
  if (!by.has(body)) by.set(body, wallThickness(bodyTriangles(scene, body), settings.measure.minWallMm, settings.measure.wallSamples));
  return by.get(body)!;
}
const clearanceWords = (c: Clearance | null, scene: Scene): string => {
  if (!c) return "not known";
  if (c.kind === "overlap") return "they go into each other";
  if (c.kind === "touching") return "touching (nearer than 0.01 mm)";
  const need = scene.clearance;
  return `${mm(c.mm)}${need ? (c.mm >= need ? `, at least the ${L(need)} mm clearance set` : `, less than the ${L(need)} mm clearance set`) : ""}`;
};
/** What the selection is, in numbers: sections of lines. With nothing selected, the whole model. */
function measureReportMm(scene: Scene, selection: readonly Ref[]): MeasureSection[] {
  const sel = selection.filter((r) => r in scene.parts);
  const all = bodies(scene);
  if (!sel.length) {
    if (!all.length) return [{ title: "Nothing to measure yet", lines: [{ label: "", value: "Make a body, or select something, to see its numbers." }] }];
    const vol = all.reduce((s, b) => s + (b.volume ?? 0), 0);
    const boxes = all.flatMap((b) => (b.bbox ? [b.bbox] : []));
    const together = massOfAll(scene, all.map((b) => b.ref));
    const hid = all.filter((b) => isBodyHidden(scene, b.ref)).length; // (a hidden body is still part of the model: it is counted, and said)
    const lines: MeasureLine[] = [{ label: "Bodies", value: hid ? `${all.length} (${hid} hidden, counted here too)` : String(all.length) }, { label: "Volume", value: `${L(vol)} mm³ (${L(vol / 1000)} cm³)` }, { label: "Weight, solid", value: `${r2(grams(vol))} g at ${settings.measure.densityGramsPerCm3} g/cm³` }];
    if (boxes.length) {
      const lo = [0, 1, 2].map((k) => Math.min(...boxes.map((b) => b.min[k]!))), hi = [0, 1, 2].map((k) => Math.max(...boxes.map((b) => b.max[k]!)));
      lines.push({ label: "Size, all together", value: `${L(hi[0]! - lo[0]!)} × ${L(hi[1]! - lo[1]!)} × ${L(hi[2]! - lo[2]!)} mm (X × Y × Z)` });
    }
    if (together && all.length > 1) lines.push({ label: "Centre of mass, all", value: `${L(together.centre[0])}, ${L(together.centre[1])}, ${L(together.centre[2])} mm` });
    return [{ title: "The model", lines }, ...all.map((b) => bodySection(scene, b, bodyName(scene, b)))];
  }
  const out: MeasureSection[] = [];
  const get = lookup(scene);
  const kindOf = (r: Ref): string => scene.parts[r]!.kind;
  const picked = (k: string) => sel.filter((r) => kindOf(r) === k && !(scene.parts[r]!.origin === "world"));
  const bodyRefs = picked("body");
  const faces = sel.filter((r) => scene.parts[r]!.kind === "plane" && scene.parts[r]!.origin === "body");
  const edges0 = picked("line");
  // the two halves of one rim are one circle (`inspect-circle-edge-two-halves`): measured as one, its length the two halves together
  const twinOf = (r: Ref): Ref | undefined => { const q = scene.parts[r]; return q?.kind === "line" ? q.twin : undefined; };
  const halves = new Map<Ref, Ref>();
  for (const r of edges0) { const t = twinOf(r); if (t && edges0.includes(t) && !halves.has(t)) halves.set(r, t); }
  const edges = edges0.filter((r) => ![...halves.values()].includes(r));
  const corners = picked("corner").filter((r) => !(scene.parts[r] as { derived?: boolean }).derived);
  if (bodyRefs.length === 2) { const c = clearanceBetween(scene, bodyRefs[0]!, bodyRefs[1]!); out.push({ title: "Between the two bodies", lines: [{ label: c?.kind === "overlap" ? "Overlap" : "Nearest", value: clearanceWords(c, scene) }, ...(c?.kind === "overlap" ? [overlapLine(scene, bodyRefs[0]!, bodyRefs[1]!)] : []), ...(c?.kind === "distance" ? [{ label: "Measured on", value: "the surfaces as drawn (the true surface of a round face is a few hundredths of a millimetre nearer than its mesh)" }] : [])] }); }
  bodyRefs.slice(0, 4).forEach((r) => out.push(bodySection(scene, scene.parts[r] as Extract<Part, { kind: "body" }>, bodyName(scene, scene.parts[r] as Extract<Part, { kind: "body" }>))));
  if (faces.length === 1 || faces.length === 2) {
    faces.forEach((r, i) => {
      const p = scene.parts[r] as Extract<Part, { kind: "plane" }>;
      const lines: MeasureLine[] = readingsOf(scene, r).map((x) => ({ label: x.tag[0]!.toUpperCase() + x.tag.slice(1), value: x.tag === "area" ? areaWords(x.value, areaIsExact(scene, p)) : `${x.unit === "deg" ? `${A(x.value)}` : `${L(x.value)} ${x.unit}`}` }));
      const rad = p.curved?.radius ?? p.radius;
      if (rad && !lines.some((l) => l.label === "Radius")) lines.push({ label: "Radius", value: mm(rad) }, { label: "Diameter", value: mm(2 * rad) });
      if (!p.curved && !p.rounded && !p.round && p.u && p.v) { const n = normalize(cross(p.u, p.v)); lines.push({ label: "Tilt from level", value: `${A(deg(Math.acos(Math.max(-1, Math.min(1, Math.abs(n[2]))))))}` }); }
      out.push({ title: faces.length === 2 ? `Face ${i + 1}` : "Face", lines });
    });
    if (faces.length === 2) {
      let between: MeasureLine[] = readingsBetween(scene, faces[0]!, faces[1]!).map((x) => ({ label: x.tag[0]!.toUpperCase() + x.tag.slice(1), value: `${x.unit === "deg" ? `${A(x.value)}` : `${L(x.value)} ${x.unit}`}` }));
      if (!between.length) { // (two flat faces of one body: the tape's readings are for the faces of two bodies, so they are worked out here from the faces' planes)
        const [p, q] = [scene.parts[faces[0]!], scene.parts[faces[1]!]] as Extract<Part, { kind: "plane" }>[];
        if (p && q && p.u && p.v && q.u && q.v && !p.curved && !q.curved && !p.rounded && !q.rounded && !p.round && !q.round) {
          const [n, m] = [normalize(cross(p.u, p.v)), normalize(cross(q.u, q.v))];
          const angle = deg(Math.acos(Math.min(1, Math.abs(dot(n, m)))));
          between = [{ label: "Angle", value: `${A(angle)}` }];
          if (angle < 1e-3) between.push({ label: "Distance", value: mm(Math.abs(dot(sub(p.at, q.at), m))) });
        }
      }
      if (!between.length || faces.some((r) => { const q = scene.parts[r] as Extract<Part, { kind: "plane" }>; return !!roundAxis(q); })) { // (two holes or posts, or a hole and a flat face: from axis to axis, and from the axis to the face: the check a drilled plate needs)
        const [p, q] = [scene.parts[faces[0]!], scene.parts[faces[1]!]] as Extract<Part, { kind: "plane" }>[];
        const [ap, aq] = [p ? roundAxis(p) : null, q ? roundAxis(q) : null];
        if (ap && aq && Math.abs(dot(ap.dir, aq.dir)) > 1 - 1e-6) {
          const off = across(sub(aq.at, ap.at), ap.dir);
          between = length(off) < 1e-6 ? [{ label: "Axes", value: "the same axis" }] : [{ label: "Centre to centre", value: mm(length(off)) }, { label: "Along X, Y, Z", value: xyz(off) }];
        } else if (ap && aq) between = [{ label: "Angle between the axes", value: `${A(deg(Math.acos(Math.min(1, Math.abs(dot(ap.dir, aq.dir))))))}` }];
        else if ((ap || aq) && p && q) {
          const [r, f] = ap ? [ap, q] : [aq!, p];
          if (f.u && f.v && !f.curved && !f.round) { const n = normalize(cross(f.u, f.v)); if (Math.abs(dot(n, r.dir)) < 1e-6) between = [{ label: "Axis to the face", value: mm(Math.abs(dot(sub(r.at, f.at), n))) }]; }
        }
      }
      if (between.length) out.push({ title: "Between the two faces", lines: between });
    }
  } else if (faces.length > 2) {
    const area = faces.reduce((s, r) => s + areaOf(scene, scene.parts[r]!), 0);
    out.push({ title: `${faces.length} faces`, lines: [{ label: "Area together", value: areaWords(area, faces.every((r) => areaIsExact(scene, scene.parts[r]!))) }] });
  }
  if (edges.length > 0 && edges.length <= 2) edges.forEach((r, i) => {
    const sec = edgeSection(scene, scene.parts[r] as Line, halves.has(r) ? (edges.length === 2 ? `Circle edge ${i + 1}` : "Circle edge") : edges.length === 2 ? `Edge ${i + 1}` : "Edge");
    const t = halves.get(r);
    if (t) { const l2 = edgeLength(scene, scene.parts[t] as Line), l1 = edgeLength(scene, scene.parts[r] as Line); const row = sec.lines.find((x) => x.label === "Length along it"); if (row && l1 !== null && l2 !== null) { row.label = "Length round it"; row.value = mm(l1 + l2); } }
    out.push(sec);
  });
  if (edges.length === 2) {
    const [a, b] = [scene.parts[edges[0]!] as Line, scene.parts[edges[1]!] as Line];
    const [da, db, ma, mb] = [edgeDir(scene, a), edgeDir(scene, b), midOf(scene, a), midOf(scene, b)];
    const lines: MeasureLine[] = [];
    if (da && db && !a.circle && !b.circle && !a.center && !b.center) lines.push({ label: "Angle between them", value: `${A(deg(Math.acos(Math.min(1, Math.abs(dot(da, db))))))}` });
    const [ca, cb] = [rimCentre(scene, a), rimCentre(scene, b)];
    if (ca && cb) { // (two rims: from centre to centre; the middle of a rim is no point of it)
      lines.push({ label: "Centre to centre", value: mm(length(sub(cb, ca))) }, { label: "Along X, Y, Z", value: xyz(sub(cb, ca)) });
    } else if ((ca || cb) && (da || db)) { // (a rim and a straight edge: from the rim's centre to the edge's line)
      const c = (ca ?? cb)!, e = ca ? b : a, d = ca ? db : da, o = pointOf(lookup(scene), e.a);
      if (d && o) lines.push({ label: "Centre to the edge", value: mm(length(across(sub(c, o), d))) });
    } else if (ma && mb && !a.circle && !b.circle && !a.center && !b.center) lines.push({ label: "Middle to middle", value: mm(length(sub(ma, mb))) });
    if (lines.length) out.push({ title: "Between the two edges", lines });
  } else if (edges.length > 2) {
    const total = edges.reduce((s, r) => s + (edgeLength(scene, scene.parts[r] as Line) ?? 0), 0);
    out.push({ title: `${edges.length} edges`, lines: [{ label: "Length together", value: mm(total) }] });
  }
  const pts = corners.flatMap((r) => { const q = pointOf(get, r); return q ? [q] : []; });
  if (pts.length === 1) out.push({ title: "Corner", lines: [{ label: "Position", value: `${L(pts[0]![0])}, ${L(pts[0]![1])}, ${L(pts[0]![2])} mm` }] });
  if (pts.length === 2) {
    const d = sub(pts[1]!, pts[0]!);
    out.push({ title: "Between the two corners", lines: [{ label: "Distance", value: mm(length(d)) }, { label: "Along X, Y, Z", value: `${L(Math.abs(d[0]))}, ${L(Math.abs(d[1]))}, ${L(Math.abs(d[2]))} mm` }] });
  }
  if (pts.length > 2) out.push({ title: `${pts.length} corners`, lines: [{ label: "Farthest apart", value: mm(Math.max(...pts.flatMap((p, i) => pts.slice(i + 1).map((q) => length(sub(p, q)))))) }] });
  return out.length ? out : [{ title: "Selected", lines: [{ label: "", value: "Select a body, a face, an edge or a corner (two to see how they relate)." }] }];
}
const midOf = (scene: Scene, p: Line): Vec3 | null => { const get = lookup(scene); const [a, b] = [pointOf(get, p.a), pointOf(get, p.b)]; return a && b ? ([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] as Vec3) : null; };


/** The numbers of a line of the report put in the number system in use (`inspect-inches-ignored-by-measure`, `in_2612`): the report is made in mm, and with inches in use each length, area and volume in it is turned (a volume is not also given in cm³). */
export function inUnitsText(text: string): string {
  if (units.system !== "in") return text;
  const MM = 25.4;
  const fmt = (v: number): string => placesText(v, 4); // (the places of the Decimals choice; Standard is four in inches)
  const num = "-?\\d+(?:\\.\\d+)?";
  const list = `((?:${num}(?:,\\s|\\s×\\s|\\sto\\s|\\s)?)+)`;
  let t = text.replace(/ \(-?[\d.]+ cm³\)/g, "");
  for (const [u, f, name] of [["mm³", MM ** 3, "in³"], ["mm²", MM ** 2, "in²"], ["mm", MM, "in"]] as const) {
    t = t.replace(new RegExp(`${list}\\s?${u}`, "g"), (_m, g: string) => `${g.trimEnd().replace(new RegExp(num, "g"), (n) => fmt(Number(n) / f))} ${name}`);
  }
  return t.replace(new RegExp(`near ${num}, ${num}, ${num}`, "g"), (m) => m.replace(new RegExp(num, "g"), (n) => fmt(Number(n) / MM)));
}
export function measureReport(scene: Scene, selection: readonly Ref[]): MeasureSection[] {
  const report = measureReportMm(scene, selection);
  return units.system === "in" ? report.map((sec) => ({ ...sec, title: sec.named ? sec.title : inUnitsText(sec.title), lines: sec.lines.map((l) => ({ ...l, label: l.named ? l.label : inUnitsText(l.label), value: inUnitsText(l.value) })) })) : report;
}
