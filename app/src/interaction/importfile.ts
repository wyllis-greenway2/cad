// Import (`dec_import`): a STEP file becomes a body with no history (a step that holds the file's text), an SVG or a DXF becomes a sketch of lines, arcs and circles on a plane. One place that says what a file is, where it goes and what it said.
import type { Command } from "../operation/commands.ts";
import type { Scene } from "../operation/scene.ts";
import { nextId } from "../operation/scene.ts";
import type { Ref } from "../shared/ref.ts";
import { worldRef, drawnRef, formatId } from "../shared/ref.ts";
import { liftOf } from "../operation/part.ts";
import type { Plane } from "../operation/part.ts";
import { parseSvg, parseDxf, binaryDxfText } from "./enginefiles.ts";
import { parseFcstd } from "./enginefiles.ts";
import { parseStl, parseObj, parse3mf, weld, shellsOf, MAX_MESH_TRIANGLES } from "./enginefiles.ts";
import { fillHoles, closePinches, decimate, meshVolume, dropFins } from "./enginefiles.ts";
import type { Mesh } from "./enginefiles.ts";
import { encodeMesh, packShells } from "./enginefiles.ts";
import { pack } from "./enginefiles.ts";
import type { Piece, V2 } from "./enginefiles.ts";
import { scaledPieces, movedPieces, boundsOf } from "./enginefiles.ts";
import { planeForDrawing } from "./tools.ts";
import { apply } from "../operation/commands.ts";
import type { Session } from "./session.ts";
import { run, scene as sceneOf } from "./session.ts";
import { fx } from "../shared/numbers.ts";

/** The most of a STEP or BREP file the app takes: the text is kept packed in the project (about a fifth of its size) and unpacked for every build of the model; a faceted body of 5,000 faces (13 MB) reads in 4 s, so this is minutes at its largest. */
const MAX_STEP_BYTES = 100e6;
/** The most faces a mesh body may have once its flat areas are joined: the app lists and draws every face of a body on each change (about 0.7 ms a face). */
const MAX_MESH_FACES = 6000;
/** The most triangles a mesh body keeps (`dec_mesh_bodies`): above it the mesh is reduced to this, the original kept for export. */
export const MAX_BODY_TRIANGLES = 500_000;
/** A shell thinner than this on the whole, mm, in a mesh that needed pinches closed, is debris. */
const FLAKE_MM = 0.001;
/** Above this many planes a mesh is taken for an organic shape, which is better as a mesh body than as thousands of small flat faces. */
const ORGANIC_PLANES = 1500;
export const IMPORT_KINDS = ".json,.step,.stp,.igs,.iges,.svg,.dxf,.stl,.3mf,.obj,.brep,.brp,.fcstd"; // (.json: a project, `in_1083`)

/** The choices an import has (`dec_import_export_menu`): the units the numbers in the file are in (`file`: what it says itself; an STL says nothing and is millimetres), a further scale, where it is put, and for a drawing the plane. */
export interface ImportOptions { units: "file" | "mm" | "cm" | "in" | "m"; scale: number; /** "click": a body is put where the person clicks next (`at`), standing on that point with its middle over it (`dec_feature_assembly_aids`, `in_2704`); a drawing has no such choice */ place: "file" | "center" | "floor" | "click"; /** the point clicked, for `place` "click" (none: the origin) */ at?: readonly [number, number, number]; plane: "selected" | "XY" | "XZ" | "YZ"; /** a mesh: fill small holes in its surface (`dec_exchange_gaps`) */ repair: boolean; /** a mesh of more triangles than the app builds: reduce it to fit, the shape changing a little */ reduce: boolean; /** a mesh: brought in as an exact solid with a face for each triangle, or as a mesh body that keeps its triangles (`dec_mesh_bodies`); `auto`: chosen for the file */ as: "auto" | "solid" | "mesh"; /** a mesh body made from a video scan: the scan's id, kept in the step (`dec_video_to_cad`; not `scan`, which is what the scan tools keep) */ videoScan?: string }
export const IMPORT_DEFAULTS: ImportOptions = { units: "file", scale: 1, place: "file", plane: "selected", repair: true, reduce: true, as: "auto" };
const UNIT_MM = { mm: 1, cm: 10, in: 25.4, m: 1000 } as const;
const unitMmOf = (o: ImportOptions): number | undefined => (o.units === "file" ? undefined : UNIT_MM[o.units]);
/** What the units chosen are said to be: the whole word, never the code (`in` read as the English word, and was not translated). */
const READ_AS: Record<Exclude<ImportOptions["units"], "file">, string> = { mm: "read as millimetres", cm: "read as centimetres", in: "read as inches", m: "read as metres" };
const optionNote = (o: ImportOptions): string[] => [...(o.units !== "file" ? [READ_AS[o.units]] : []), ...(o.scale !== 1 ? [`scaled by ${o.scale}`] : []), ...(o.place === "center" ? ["its middle put at the origin"] : o.place === "floor" ? ["put on the XY plane, centred"] : o.place === "click" ? ["put where you clicked, standing on that point"] : [])];
/**
 * Where an imported body is put, as the import step keeps it (`dec_feature_assembly_aids`): the kernel's own placing ("center", "floor") and a shift after it. A body placed by a click stands on the point
 * clicked, its middle over it: the kernel's "floor" (the bottom of its box at z = 0, centred on the z axis), then moved to the point.
 */
export const placeParams = (o: Pick<ImportOptions, "place" | "at">): Record<string, number | string> => (o.place === "file" ? {} : o.place !== "click" ? { place: o.place } : { place: "floor", ...(o.at ? Object.fromEntries((["sx", "sy", "sz"] as const).flatMap((k, i) => (o.at![i] ? [[k, o.at![i]!]] : []))) : {}) });
export type ImportOutcome = { ok: true; session: Session; message: string } | { ok: false; error: string };

/** The plane a flat drawing goes on: the plane (or the face of a body, or the figure's plane) that is selected, else the XY plane of the world. */
export function importPlane(scene: Scene, selection: readonly Ref[]): Ref {
  const first = selection.length === 1 ? scene.parts[selection[0]!] : undefined;
  if (first?.kind === "plane") return first.ref;
  if (first?.kind === "face" && first.plane) return first.plane;
  return worldRef("XY");
}

/** The commands that draw `pieces` as a sketch on `planeRef`: the corners (shared where pieces meet, so closed figures are figures), a line for each side, an arc about its centre for each arc, a circle for each circle. Null when there is nothing to draw. */
export function sketchCommand(scene: Scene, pieces: readonly Piece[], planeRef: Ref): Command | null {
  const pl0 = scene.parts[planeRef];
  if (!pl0 || pl0.kind !== "plane") return null;
  const draw = planeForDrawing(scene, planeRef); // (a face of the body is drawn on as a plane of its own that goes with the body)
  const withPlane = draw.command ? apply(scene, draw.command) : null;
  const sc = withPlane && withPlane.ok ? withPlane.value : scene;
  const pl = sc.parts[draw.plane] as Plane;
  if (!pl || pl.kind !== "plane") return null;
  const id = nextId(sc, "e");
  const base = { origin: "drawn" as const, plane: draw.plane, movable: true };
  const commands: Command[] = draw.command ? [draw.command] : [];
  const at = new Map<string, Ref>();
  let n = 0;
  const corner = (p: V2): Ref => {
    const key = `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`;
    const known = at.get(key);
    if (known) return known;
    const ref = drawnRef(`${id}.p${n++}`);
    at.set(key, ref);
    commands.push({ type: "addPart", part: { ...base, ref, kind: "corner", at: liftOf(pl, p) } });
    return ref;
  };
  let rid = sc.counter;
  let k = 0;
  for (const p of pieces) {
    if (p.k === "seg") { const [a, b] = [corner(p.p), corner(p.q)]; if (a !== b) commands.push({ type: "addPart", part: { ...base, ref: drawnRef(`${id}.s${k++}`), kind: "line", a, b } }); }
    else if (p.k === "circle") commands.push({ type: "addPart", part: { ...base, ref: drawnRef(`${id}.k${k++}`), kind: "circle", center: corner(p.c), radius: p.r } });
    else {
      const [a, b, c] = [corner(p.p), corner(p.q), corner(p.c)];
      const line = drawnRef(`${id}.s${k++}`);
      commands.push({ type: "addPart", part: { ...base, ref: line, kind: "line", a, b, center: c, ccw: p.ccw } });
      commands.push({ type: "addRelation", relation: { id: formatId("r", ++rid), kind: "arcEnds", parts: [line, c] } });
    }
  }
  return commands.length > (draw.command ? 1 : 0) ? { type: "batch", commands } : null;
}

const extOf = (name: string): string => (/\.([^.]+)$/.exec(name)?.[1] ?? "").toLowerCase();

/** Bring a file into the model: the session with it added, and what it said (what was made, what was left out). */
export function importFile(s: Session, name: string, text: string, o: ImportOptions = IMPORT_DEFAULTS): ImportOutcome {
  const ext = extOf(name);
  const scene = sceneOf(s);
  if (ext === "step" || ext === "stp") {
    if (text.length > MAX_STEP_BYTES) return { ok: false, error: `this STEP file is ${fx((text.length / 1e6), 0)} MB: the app keeps the file inside the project and takes up to ${MAX_STEP_BYTES / 1e6} MB` };
    if (!/^\s*ISO-10303-21/.test(text)) return { ok: false, error: "this is not a STEP file (it does not start with ISO-10303-21)" };
    const done = run(s, { type: "addStep", step: { id: nextId(scene, "s"), type: "import", parts: [], params: { data: pack(text), name, ...(o.scale !== 1 ? { scale: o.scale } : {}), ...placeParams(o) } } });
    if (sceneOf(done).steps.length === scene.steps.length) return { ok: false, error: done.message ?? "the STEP file could not be imported" };
    const bodies = Object.values(sceneOf(done).parts).filter((p) => p.kind === "body").length - Object.values(scene.parts).filter((p) => p.kind === "body").length;
    return { ok: true, session: done, message: `imported ${name}: ${bodies > 1 ? `${bodies} bodies` : bodies === 1 ? "a body" : "the solids in it as bodies"} with no history (push, pull, cut, fillet and mate it; it cannot be edited as a recipe)${optionNote({ ...o, units: "file" }).length ? `; ${optionNote({ ...o, units: "file" }).join(", ")}` : ""}` };
  }
  if (ext === "svg" || ext === "dxf") {
    const parsed = ext === "svg" ? parseSvg(text, { unitMm: unitMmOf(o) }) : parseDxf(text, { unitMm: unitMmOf(o) });
    if (!parsed.ok) return { ok: false, error: parsed.error };
    let pieces = o.scale !== 1 ? scaledPieces(parsed.pieces, o.scale) : parsed.pieces;
    if (o.place !== "file") { const b = boundsOf(pieces)!; pieces = movedPieces(pieces, [-(b.min[0] + b.max[0]) / 2, -(b.min[1] + b.max[1]) / 2]); } // (a drawing has no floor: both put its middle at the origin)
    const planeRef = o.plane === "selected" ? importPlane(scene, s.click.selection) : worldRef(o.plane);
    const cmd = sketchCommand(scene, pieces, planeRef);
    if (!cmd) return { ok: false, error: "nothing could be drawn from this file" };
    const done = run(s, cmd);
    if (sceneOf(done) === scene || done.message) return { ok: false, error: done.message ?? "the drawing could not be made" };
    const n = parsed.pieces.length;
    const cut = ext === "dxf" && !/^\s*0\s*\r?\n\s*EOF\s*$/m.test(text) ? ["the file ends before its end (no EOF line): it may be cut short, and what could be read is all that is here"] : []; // (`files-14`: a drawing cut short came in in part with no word)
    const extra = [...parsed.notes, ...cut, ...optionNote(o)];
    return { ok: true, session: done, message: `${n === 1 ? `imported ${name}: 1 piece as a sketch` : `imported ${name}: ${n} pieces as a sketch`}${extra.length ? `; ${extra.join("; ")}` : ""}` };
  }
  return { ok: false, error: "the app imports STEP (.step, .stp), IGES (.igs, .iges), BREP (.brep), FreeCAD (.FCStd), STL, 3MF, OBJ, SVG and DXF files" };
}

/** The least a mesh is across to be read as a model, mm (`weld` joins points 0.0001 mm apart). */
const MIN_MESH_ACROSS = 0.01;
/** The cleaned shells of some triangle corners (nine numbers a triangle): joined, closed, turned the right way; or why not. */
function shellsFrom(corners: ArrayLike<number>, label: string, repair = false, /** a mesh that may stay a mesh body: larger holes are filled too when the small ones are not enough */ large = false): { ok: true; shells: Mesh[]; notes: string[] } | { ok: false; error: string } {
  const w = weld(corners);
  const notes: string[] = [];
  let mesh = w.mesh;
  if (repair) { // small holes in the surface filled before it is checked (a hole bigger than 64 edges, or a tangle, stays and is refused below)
    const f = fillHoles(mesh);
    mesh = f.mesh;
    if (f.filled) notes.push(f.filled === 1 ? "1 hole in the surface filled (each of 64 edges or fewer, flat as its edge is)" : `${f.filled} holes in the surface filled (each of 64 edges or fewer, flat as its edge is)`);
  }
  let r = shellsOf(mesh);
  if (!r.ok && repair) { // very short edges shared by more than two triangles, closed up (a scan's pinches)
    const p = closePinches(mesh);
    if (p.closed) {
      mesh = fillHoles(p.mesh).mesh;
      r = shellsOf(mesh, FLAKE_MM); // (a tangled surface comes with flakes of no real thickness, which no solid can be made of)
      if (r.ok && r.value.flakes) notes.push(r.value.flakes === 1 ? "1 loose flake thinner than 0.001 mm left out" : `${r.value.flakes} loose flakes thinner than 0.001 mm left out`);
      if (r.ok) notes.push(p.closed === 1 ? "1 pinch in the surface closed (an edge under 0.01 mm shared by too many triangles)" : `${p.closed} pinches in the surface closed (edges under 0.01 mm shared by too many triangles)`);
    }
  }
  if (!r.ok && repair) { // fins of no thickness standing on an edge of the surface
    const d = dropFins(mesh);
    if (d.dropped) {
      const again = shellsOf(fillHoles(d.mesh).mesh, FLAKE_MM);
      if (again.ok) {
        r = again;
        const left = d.dropped + (again.value.flakes ?? 0);
        notes.push(left === 1 ? "1 loose flake thinner than 0.001 mm left out" : `${left} loose flakes thinner than 0.001 mm left out`);
      }
    }
  }
  if (!r.ok && repair && large) {
    const f = fillHoles(mesh, 2000);
    const again = shellsOf(f.mesh);
    if (again.ok) { r = again; notes.push("large holes in the surface filled flat: look at those places"); }
  }
  if (!r.ok) return { ok: false, error: `${label ? `${label}: ` : ""}${r.error}${repair ? "; holes of 64 edges or fewer are filled for you, the ones in this mesh are bigger or not simple" : ""}` };
  if (w.dropped) notes.push(w.dropped === 1 ? "1 triangle with no area left out" : `${w.dropped} triangles with no area left out`);
  if (r.value.turned) notes.push(r.value.turned === 1 ? "1 triangle turned to face the same way as their neighbours" : `${r.value.turned} triangles turned to face the same way as their neighbours`);
  if (r.value.insideOut) notes.push(r.value.insideOut === 1 ? "a body that was inside out turned the right way" : `${r.value.insideOut} bodies that were inside out turned the right way`);
  return { ok: true, shells: r.value.shells, notes };
}

/** Whether a mesh is better kept as a mesh: too many triangles to build a face for each, or too many planes to be a part with flat and simple faces. */
export function looksOrganic(shells: readonly Mesh[]): boolean {
  if (shells.reduce((a, m) => a + m.triangles.length / 3, 0) > MAX_MESH_TRIANGLES) return true;
  const planes = new Set<string>();
  for (const { vertices: v, triangles: t } of shells) for (let i = 0; i < t.length; i += 3) {
    const a = 3 * t[i]!, b = 3 * t[i + 1]!, c = 3 * t[i + 2]!;
    const u = [0, 1, 2].map((k) => v[b + k]! - v[a + k]!), w = [0, 1, 2].map((k) => v[c + k]! - v[a + k]!);
    const n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
    const l = Math.hypot(n[0]!, n[1]!, n[2]!);
    if (!l) continue;
    planes.add(`${n.map((x) => Math.round((x / l) * 200)).join(",")}|${Math.round(((n[0]! * v[a]! + n[1]! * v[a + 1]! + n[2]! * v[a + 2]!) / l) * 20)}`);
    if (planes.size > ORGANIC_PLANES) return true;
  }
  return false;
}

/** A mesh body (`dec_mesh_bodies`): every triangle kept, packed in the step. */
function importMeshBody(s: Session, name: string, given: readonly Mesh[], notes: string[], reduce: boolean, videoScan?: string): ImportOutcome {
  const scene = sceneOf(s);
  let shells = [...given], orig = "";
  const triangles = (): number => shells.reduce((a, m) => a + m.triangles.length / 3, 0);
  const before = triangles();
  if (before > MAX_BODY_TRIANGLES) {
    if (!reduce) return { ok: false, error: `this mesh has ${before.toLocaleString("en-US")} triangles: a mesh body keeps up to ${MAX_BODY_TRIANGLES.toLocaleString("en-US")}. Turn on "Reduce big meshes" in the import options, or reduce it first in a mesh program` };
    orig = packShells(shells);
    shells = shells.map((m) => decimate(m, Math.max(4, Math.floor((MAX_BODY_TRIANGLES * 0.98 * m.triangles.length) / 3 / before))));
    if (shells.some((m) => !shellsOf(m).ok)) return { ok: false, error: "this mesh could not be reduced without breaking its surface: reduce it first in a mesh program (Decimate in Blender, Simplify in MeshLab or PrusaSlicer)" };
    notes.push(`reduced from ${before.toLocaleString("en-US")} to ${triangles().toLocaleString("en-US")} triangles; the original is kept for export`);
  }
  const done = run(s, { type: "addStep", step: { id: nextId(scene, "s"), type: "importMesh", parts: [], params: { data: packShells(shells), mesh: 1, crumbs: 0, smooth: 0, name, ...(orig ? { orig } : {}), ...(videoScan ? { videoScan } : {}) } } });
  if (sceneOf(done).steps.length === scene.steps.length) return { ok: false, error: done.message ?? "the mesh could not be imported" };
  return { ok: true, session: done, message: `imported ${name} as a mesh body of ${triangles().toLocaleString("en-US")} triangles: no faces to push or fillet${notes.length ? `; ${[...new Set(notes)].join("; ")}` : ""}` }; // words:ok one import report: what came in, and what a mesh body does not have
}

/** Bring an STL or a 3MF in as bodies (`dec_import_mesh`): each closed shell is a body made of faces that are its triangles (the flat areas joined), with no history. The mesh is cleaned here and kept in the step. */
async function importMeshFile(s: Session, name: string, bytes: Uint8Array, o: ImportOptions): Promise<ImportOutcome> {
  const ext = extOf(name);
  const scene = sceneOf(s);
  const shells: Mesh[] = [];
  const notes: string[] = [];
  // the objects' corners (nine numbers a triangle), turned into millimetres, scaled and placed together
  let objects: { name: string; corners: Float64Array }[];
  if (ext === "stl" || ext === "obj") {
    const p = ext === "stl" ? parseStl(bytes) : parseObj(new TextDecoder().decode(bytes));
    if (!p.ok) return { ok: false, error: p.error };
    notes.push(...p.notes);
    const k = o.units === "file" ? 1 : UNIT_MM[o.units]; // (an STL or an OBJ has no unit of its own: millimetres)
    objects = [{ name: "", corners: k === 1 ? p.value : p.value.map((x) => x * k) }];
  } else {
    const p = await parse3mf(bytes, { unitMm: unitMmOf(o) });
    if (!p.ok) return { ok: false, error: p.error };
    notes.push(...p.notes);
    objects = p.value;
  }
  if (o.scale !== 1) for (const ob of objects) ob.corners = ob.corners.map((x) => x * o.scale);
  { // (a model smaller than the points are joined by comes out as no body at all, which was said as a mesh with holes)
    const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (const ob of objects) for (let i = 0; i < ob.corners.length; i++) { const c = i % 3; lo[c] = Math.min(lo[c]!, ob.corners[i]!); hi[c] = Math.max(hi[c]!, ob.corners[i]!); }
    const across = Math.max(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!);
    if (across >= 0 && across < MIN_MESH_ACROSS) return { ok: false, error: `this model is too small to make a body (${Number(across.toPrecision(2))} mm across): choose a larger unit or set Scale by higher` };
  }
  if (o.place !== "file") {
    const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    for (const ob of objects) for (let i = 0; i < ob.corners.length; i++) { const c = i % 3; lo[c] = Math.min(lo[c]!, ob.corners[i]!); hi[c] = Math.max(hi[c]!, ob.corners[i]!); }
    const at = o.place === "click" ? o.at ?? [0, 0, 0] : [0, 0, 0]; // (placed by a click: standing on the point clicked, its middle over it, `dec_feature_assembly_aids`)
    const by = [-(lo[0]! + hi[0]!) / 2 + at[0]!, -(lo[1]! + hi[1]!) / 2 + at[1]!, (o.place === "center" ? -(lo[2]! + hi[2]!) / 2 : -lo[2]!) + at[2]!];
    for (const ob of objects) ob.corners = ob.corners.map((x, i) => x + by[i % 3]!);
  }
  for (const ob of objects) {
    const r = shellsFrom(ob.corners, ob.name, o.repair, o.as !== "solid" && (o.as === "mesh" || ob.corners.length / 9 > MAX_MESH_TRIANGLES));
    if (!r.ok) return r;
    shells.push(...r.shells); notes.push(...r.notes);
  }
  notes.push(...optionNote({ ...o, units: ext === "stl" || ext === "obj" ? o.units : "file" }));
  if (o.as === "mesh" || (o.as === "auto" && looksOrganic(shells))) return importMeshBody(s, name, shells, notes, o.reduce, o.videoScan);
  let triangles = shells.reduce((a, m) => a + m.triangles.length / 3, 0);
  let orig = ""; // (a reduced mesh keeps its original in the step, for the export: `in_3488`)
  if (triangles > MAX_MESH_TRIANGLES) {
    if (!o.reduce) return { ok: false, error: `this mesh has ${triangles.toLocaleString("en-US")} triangles: the app builds up to ${MAX_MESH_TRIANGLES.toLocaleString("en-US")} as they are. Turn on "Reduce big meshes" in the import options (the shape changes a little), or reduce it first in a mesh program (Decimate in Blender, Simplify in MeshLab or PrusaSlicer)` };
    // reduced to a number whose faces the app handles (a curved body has a face for each triangle: `MAX_MESH_FACES`), each shell in its share; the flat areas of a boxy part cost nothing to reduce and are joined into single faces
    const before = triangles, volBefore = shells.reduce((a, m) => a + Math.abs(meshVolume(m)), 0);
    const goal = Math.floor(MAX_MESH_FACES * 0.9);
    const cut = shells.map((m) => decimate(m, Math.max(4, Math.floor((goal * m.triangles.length) / 3 / before))));
    const verdict = cut.map((m) => shellsOf(m));
    if (verdict.some((v) => !v.ok)) return { ok: false, error: "this mesh could not be reduced without breaking its surface: reduce it first in a mesh program (Decimate in Blender, Simplify in MeshLab or PrusaSlicer)" };
    orig = packShells(shells);
    shells.splice(0, shells.length, ...cut);
    triangles = shells.reduce((a, m) => a + m.triangles.length / 3, 0);
    const volAfter = shells.reduce((a, m) => a + Math.abs(meshVolume(m)), 0);
    notes.push(`reduced from ${before.toLocaleString("en-US")} to ${triangles.toLocaleString("en-US")} triangles to fit (its volume changed by ${fx((Math.abs(volAfter - volBefore) / Math.max(volBefore, 1e-9) * 100), 2)} %). The original is kept in the project: STL, 3MF and OBJ write it while the body is only moved, turned or evenly scaled`);
  }
  const done = run(s, { type: "addStep", step: { id: nextId(scene, "s"), type: "importMesh", parts: [], params: { data: shells.map(encodeMesh).join("|"), name, ...(orig ? { orig } : {}) } } });
  if (sceneOf(done).steps.length === scene.steps.length) return { ok: false, error: done.message ?? "the mesh could not be imported" };
  const made = Object.values(sceneOf(done).parts).filter((p) => p.kind === "body").length - Object.values(scene.parts).filter((p) => p.kind === "body").length;
  const faces = Object.values(sceneOf(done).parts).filter((p) => p.kind === "plane" && p.origin === "body").length - Object.values(scene.parts).filter((p) => p.kind === "plane" && p.origin === "body").length;
  if (faces > MAX_MESH_FACES) return { ok: false, error: `this mesh is ${faces.toLocaleString("en-US")} faces even with its flat areas joined: over the ${MAX_MESH_FACES.toLocaleString("en-US")} the app handles comfortably (every change would take seconds). Reduce it first in a mesh program (Decimate in Blender, Simplify in MeshLab or PrusaSlicer) and import that` };
  return { ok: true, session: done, message: `imported ${name}: ${Math.max(made, shells.length) > 1 ? `${Math.max(made, shells.length)} bodies` : "a body"} made of ${triangles.toLocaleString("en-US")} triangles (flat areas joined into single faces), with no history: it can be moved, cut, mated and exported; its curved parts are many small flat faces, so they cannot be filleted${notes.length ? `; ${[...new Set(notes)].join("; ")}` : ""}` };
}

/** Solids from BREP text (OpenCASCADE's own format, no unit: millimetres unless the person says otherwise), kept in the step like a STEP file's text; several BREP texts are joined by a NUL. */
function importBrepData(s: Session, name: string, data: string, o: ImportOptions, what: string, notes: string[] = [], format: "brep" | "iges" = "brep"): ImportOutcome {
  const scene = sceneOf(s);
  if (data.length > MAX_STEP_BYTES) return { ok: false, error: `this file is ${fx((data.length / 1e6), 0)} MB of shape data: the app keeps it inside the project and takes up to ${MAX_STEP_BYTES / 1e6} MB` };
  const k = (o.units === "file" ? 1 : UNIT_MM[o.units]) * o.scale;
  const done = run(s, { type: "addStep", step: { id: nextId(scene, "s"), type: "import", parts: [], params: { data: pack(data), name, format, ...(k !== 1 ? { scale: k } : {}), ...placeParams(o) } } });
  if (sceneOf(done).steps.length === scene.steps.length) return { ok: false, error: done.message ?? `the ${what} could not be imported` };
  const bodies = Object.values(sceneOf(done).parts).filter((p) => p.kind === "body").length - Object.values(scene.parts).filter((p) => p.kind === "body").length;
  const extra = [...notes, ...optionNote(o)];
  return { ok: true, session: done, message: `imported ${name}: ${Math.max(bodies, data.split("\0").length) > 1 ? `${Math.max(bodies, data.split("\0").length)} bodies` : bodies === 1 ? "a body" : "the solids in it as bodies"} with no history (push, pull, cut, fillet and mate it; it cannot be edited as a recipe)${extra.length ? `; ${extra.join("; ")}` : ""}` };
}

/** Import any kind of file the app reads, from its bytes. */
export async function importAny(s: Session, name: string, bytes: Uint8Array, o: ImportOptions = IMPORT_DEFAULTS): Promise<ImportOutcome> {
  const ext = extOf(name);
  if (ext === "stl" || ext === "3mf" || ext === "obj") return importMeshFile(s, name, bytes, o);
  if (ext === "igs" || ext === "iges") return importBrepData(s, name, new TextDecoder("latin1").decode(bytes), o, "IGES file", [], "iges");
  if (ext === "brep" || ext === "brp") return importBrepData(s, name, new TextDecoder().decode(bytes), o, "BREP file");
  if (ext === "fcstd") {
    const p = await parseFcstd(bytes);
    if (!p.ok) return { ok: false, error: p.error };
    return importBrepData(s, name, p.value.map((x) => x.brep).join("\0"), o, "FreeCAD file", p.notes);
  }
  if (ext === "dxf" && new TextDecoder("latin1").decode(bytes.subarray(0, 18)) === "AutoCAD Binary DXF") {
    const t = binaryDxfText(bytes);
    if (!t.ok) return { ok: false, error: t.error };
    const r = importFile(s, name, t.text, o);
    return r.ok ? { ...r, message: `${r.message}; a binary DXF, read as it stands` } : r;
  }
  return importFile(s, name, new TextDecoder().decode(bytes), o);
}
