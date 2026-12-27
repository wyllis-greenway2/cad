// The kernel interface as the app sees it (`inv_kernel_boundary`, `src/compiler/kernel/README.md`): an operation graph in, plain data out.
// Only files under compiler/kernel/occt/ may import OCCT or replicad; everything else talks to this interface.
export type Vec = [number, number, number];

import type { Scene } from "../../operation/scene.ts";
import type { ViewPieces, ViewRequest } from "../../operation/drawing.ts";
export interface KernelOp { id: string; type: string; [key: string]: unknown }
export interface KernelGraph { params: Record<string, number>; ops: KernelOp[]; /** the flat faces of the body are given names that last through the steps (`dec_stable_reference_mechanism`) */ names?: boolean; /** this graph is another order of the same model, wanted only if fewer than `than` of its steps fail or are left out (an op whose id holds `aside` is not counted). Otherwise the answer is `lost`: its `ops` only, none of the body, and the steps after the one that settled it are not made (`troubles` in `compile.ts`) */ onlyIfFewer?: { than: number; aside: string }; /** the sheets that are cutting the view: the kernel makes their cut faces from the solid itself (`in_2240`) */ sheets?: { at: Vec; n: Vec; /** the bodies it cuts (their names); absent: every body (`in_2816`) */ bodies?: string[] }[]; /** what the projections of the model's sketches are asked of the body (`dec_feature_project_edges`): answered in `KernelResult.projections` */ projections?: ProjectionRequest[]; /** named faces asked for as one op has them (the holes of the Fastener tool, `hostfacts.ts`): answered in `KernelResult.probes`, in this order */ probes?: { op: string; name: string; /** what bounds the piece meant, what had divided the face, and the way it looked (`dec_split_face_both_pieces`) */ side?: string; cuts?: string[]; n?: Vec }[] }
export type { ProjectionRequest, ProjectedCurve, ProjectionAnswer } from "../../operation/projection.ts";
import type { ProjectionRequest, ProjectionAnswer } from "../../operation/projection.ts";

export interface KernelEdge { type: string; body?: number; pts: Float32Array; a: Vec; b: Vec; /** the ends as they are, not rounded to a ten-thousandth like `a` and `b` (which the names go by): where the corners are (`in_2242`) */ ax?: Vec; bx?: Vec; mx?: Vec; mid: Vec; /** what lies beside the edge, from the kernel's own faces: each surface that meets there, its unit direction at the edge's middle and whether it is flat (`in_2255`) */ sides?: { n: Vec; plane: boolean; /** a cylinder: a point of its axis, its direction and radius */ cyl?: { o: Vec; d: Vec; r: number } }[]; /** the two surfaces beside the edge have the same direction at it: they run into each other smoothly and there is no corner to round or bevel */ smooth?: boolean; /** an edge that is (part of) a circle: its circle */ circle?: { center: Vec; normal: Vec; radius: number; /** the same circle's numbers unrounded (what a sketch is held to) */ exact?: { center: Vec; radius: number; /** the two points of the circle where the kernel's own halves of a rim meet (its start and the point opposite): the seam, unrounded */ seam?: Vec[] } } }
export interface KernelFace { start: number; count: number; body?: number; type?: string; n?: Vec; d?: number; /** `d` as it is, not rounded (the name goes by `d`) */ dx?: number; axis?: number; [key: string]: unknown }
export interface KernelResult {
  /** by step id: where each sculpted face stands (`dec_sculpt`) */
  sculpted?: Record<string, { n: number[]; d: number; u0: number; v0: number }>;
  ops: { id: string; type: string; error: string | null; /** in error, and the steps after it are made on the body it was given (`dec_skip_broken_step`) */ passed?: true; ms: number; /** a pull of a flat side whose round walls beside it could not move with it: the face's own prism was added or taken, and a step now parts the side from each wall (`faceExtend`; `partedRounds` in `compile.ts` keeps the rounds in front of such a pull) */ parted?: true; /** a cut that pulls of flat faces were put in front of (`floatRounds`, `in_3017`) and that does not stand clear of what some of them added or of their faces as they were: those pulls' ops (`pullsMet` in the kernel); `compile` asks again with them made where the list has them */ crossed?: string[]; /** a round or chamfer that could not be made on the body a later pull left and was left out, the body going on without it: why (`in_2050`) */ skipped?: string; /** a sketch on a face of the body whose face is gone, or faces another way now: it was left where it was drawn (`in_1978`) */ adrift?: "gone" | "turned"; /** a sketch on a face of the body that was placed again where its face is now: by how much (`dec_normal_cad_sketches` stage 6) */ shift?: number[]; /** a fillet or chamfer that could not be made: which of its edges (their places in the step) cannot take the size by themselves */ culprits?: number[]; /** something worth saying about a step that was made (a fillet made together with the edges at its corner, `in_379`) */ note?: string; /** the step was made, but which face or edge it means is not sure: a sentence that stays on the step while it is so, apart from `note`, which is only a remark */ doubt?: string; /** a round made after steps the list has after it (`floatRounds`) that changed a face one of them made and that its edge does not touch: those steps' ops (`roundRanInto` in the kernel); `compile` asks again with the round kept in front of them */ ranInto?: string[]; /** an extrusion or revolve onto the body that did not say what it is: what it came to (a cut, a piece joined on, a piece of its own) */ used?: "cut" | "add" | "new"; /** a cut: the bodies it took material from (`in_436`) */ cutInto?: string[]; /** how each figure of an extrusion or revolve that asks (`foot` of its op) stands on the body (`footing` in the kernel) */ foot?: string; /** a step that cut a body in pieces and knows more of what tells them apart than its `pieces` said (`piecesNamed`) */ pieces?: string; /** a cut that was told how it stands with the far side (`dec_feature_through_cut`): the ways it is through, as it was told or as the kernel judged (bit 1 the way its depth points, bit 2 the other way) */ through?: number; /** with `through`: what each way that is through came out of (`n` portions of the body along the cut; `far`: nothing of the body lay beyond them), `in_2801` */ walls?: { fwd?: { n: number; far: boolean }; back?: { n: number; far: boolean } }; /** a cut kept through: how far from its plane it now goes each way, in mm (null: not that way, or not known) */ reach?: [number | null, number | null]; /** worked out before and kept (this evaluation did not make it again) */ cached?: boolean; /** of a turn or a scale: the point it was made about */ pivot?: number[]; /** a pull of one piece of a face: cuts that had divided the face when it was picked and do not as it was here */ undivided?: string[]; /** ms of the validity check and of finding the bodies again, when they took a millisecond or more */ checkMs?: number; markMs?: number; /** where the step's own time went, by stage (ms), for the steps that say */ stages?: Record<string, number> }[];
  finalId: string | null;
  /** with `graph.names`: the flat faces of the final body with the names they were given (`dec_stable_reference_mechanism`): a unit normal and a point of the face */
  faceNames?: { name: string; /** `cyl`: a round face; its `n` is the axis, `o` a point of it, `r` the radius, `c` a point on the surface */ kind?: "cyl" | "surf"; n: Vec; c: Vec; o?: Vec; r?: number; /** `surf`: a surface of another kind (a cone, a sphere, a torus, a spline): what it is and the box it lies in */ type?: string; lo?: Vec; hi?: Vec; /** the body the face is on (its name, `bodies[].id`) */ body?: string; /** other names the face answers to */ also?: string[]; /** which step divided which face, of the pieces of a divided face (`splitfaces.mjs`) */ split?: [string, string][]; /** the names of faces pulled level with this one and made one with it */ joins?: string[] }[];
  /** with `graph.names`: the edges between two flat faces, named by the two (`dec_stable_reference_mechanism`), with their ends and middle */
  edgeNames?: { name: string; a: Vec; b: Vec; mid: Vec; also?: string[] }[];
  volume: number | null;
  bbox: { min: Vec; max: Vec } | null;
  /** the bodies of the final shape, each with the name it keeps through the history (`dec_independent_bodies`); a face or an edge says which is its in `body` (its place in this list) when there are several */
  bodies?: { id: string; min: Vec; max: Vec; /** NaN in a lite answer with several bodies: it takes a while to work out, and a preview does not use it */ volume: number }[] | null;
  /** `sharp`: the lines (two ends each, xyz) where the surface of each body turns a corner by more than `sharpDeg` degrees, found once for each body in the kernel's thread (`dec_sharp_edges_once`) */
  mesh: { vertices: Float32Array; normals: Float32Array; triangles: Uint32Array; sharp?: Float32Array; sharpDeg?: number; /** which triangles are mesh bodies': pairs of a start and a count in `triangles` (`dec_mesh_edge_lines`) */ skins?: Uint32Array } | null;
  faces: KernelFace[] | null;
  edges: KernelEdge[] | null;
  vertices: Vec[] | null;
  /** the kernel's own thread (the browser): how long the request waited for the thread, and the round trip to the answer; what the thread's own work took is `totalMs`, the rest of the trip (`messageMs`) is the messages and the copies of the graph and the answer */
  trip?: { waitMs: number; tripMs: number; messageMs: number; /** the request on its way to the thread (the graph copied, and the thread busy with something else), what the thread itself took from taking the request to sending the answer, and the answer on its way back (the copy, and the page's own thread busy drawing) */ toThreadMs?: number; threadMs?: number; backMs?: number };
  /** with several bodies: for each corner, the place of the body it is a corner of in `bodies` (the first, where two bodies share a place) */
  vertexBodies?: number[];
  /** with `graph.projections`: what each sees of the body, in the order asked */
  projections?: ProjectionAnswer[];
  /** with `graph.probes`: each face asked for, or null when that op has no face of that name */
  probes?: ({ n: Vec; c: Vec; kind?: string; o?: Vec; r?: number } | null)[];
  /** with `graph.sheets`: the exact cut faces, for each body (its place in `bodies`) and each sheet, as `operation/cutface.ts` gives them; an entry that is missing is cut from the mesh instead */
  sections?: ({ n: Vec; d: number; loops: Vec[][]; edges: { a: Vec; b: Vec; arc?: { center: Vec; normal: Vec; radius: number; mid: Vec }; half?: true; curve?: number }[]; curves?: { twin?: number; a: Vec; b: Vec; mid: Vec; path: Vec[]; curve: import("../../operation/part.ts").ExactCurve }[]; mesh: number[] }[] | undefined)[][] | undefined[];
  /** the sheets the sections were made for: they are used only if these are the sheets asked about */
  sectionSheets?: { at: Vec; n: Vec; bodies?: string[] }[];
  totalMs: number;
  /** the answer to a graph with `onlyIfFewer` that did not have fewer troubles: `ops` says why, there is no body in it, and it is never drawn */
  lost?: true;
  /** where the time went (ms): working the operations out, meshing the body, classifying its faces, its edges (`in_216`) */
  perf?: { ops: number; box?: number; mesh: number; faces: number; edges: number };
  /** the bodies of the final shape: how many, and how many were found as they were (not meshed and classified again) */
  describe?: { bodies: number; reused: number; fingerprintMs?: number; describedMs?: number };
  /** this answer was kept from an earlier session (`dec_description_cache`): the kernel's own answer for the same graph, shown while the thread works the model out */
  fromCache?: boolean;
  /** not an answer of the kernel: the job was cancelled or could not be done, and the error stands on its last step (`kernel-async.ts`) */
  gaveUp?: boolean;
  /** the model is too big to work out (memory, or a job past its time): `kept` the picture shown is the last good one, `part` some of the model is not in it (`dec_work_limits_hold` section 4) */
  tooBig?: "kept" | "part";
  /** a model made in pieces (`dec_progressive_open`): the parts made so far, nearest the eye first, and how many there are; the answer is of these parts only and `stale` is set until the last is made */
  partial?: { done: number; total: number };
  /** the kernel works on its own thread and has not answered this question yet: this is the last answer it gave, for an older model */
  stale?: boolean;
}
/** One job the kernel's thread was given, as the page saw it (`dec_speed_audit_fixes`): kept for the shared state file, so a slow edit of an hour ago is named and not guessed at. Times in milliseconds; `at` since the page began. */
export interface KernelJob { at: number; kind: "full" | "draft" | "lite" | "export" | "replay" | /** a kept result of opening differed from the replayed one (`interaction/kept.ts`) */ "kept"; /** with `kept`: where the two first differed */ differs?: string; waitMs: number; ms: number; threadMs?: number; ops?: number; perf?: Record<string, number>; slowest?: [string, string, number][]; end?: "cancelled" | "failed"; /** the memory of the kernel's thread after the job (MB) */ heapMB?: number; /** how long one fixed sum took on the thread after the job: more means the processor was slower just then */ probeMs?: number; /** the shape answered before its section cut, which `perf` and `slowest` (of the whole answer after it) leave out */ part?: { ms: number; perf?: Record<string, number>; slowest?: [string, string, number][] } }
/** How fine an exported mesh is: the most a facet may be from the true surface (mm), and the most a curve may turn across one facet (radians). */
/** The STEP schemas a file can be written in: AP203 (the oldest, shapes only: legacy CAM), AP214 (the one nearly every program reads), AP242 (the current one). */
export type StepSchema = "ap203" | "ap214" | "ap242";
/** What the exact solid can be written as: a STEP schema, or `brep` (OpenCASCADE's own text format, for FreeCAD and other OpenCASCADE programs), or IGES: `iges` the faces as trimmed surfaces (nearly every program that reads IGES), `iges-solids` the solids as B-rep solids (only the better ones). */
export type ExactFormat = StepSchema | "brep" | "iges" | "iges-solids";
export interface ExportQuality { tolerance: number; angular: number; /** what the graph's last op made, or no answer with that op's reason: not the body of the last op that could be made, which is what a file is written from (a pull's region, `interaction/regions.ts`: a region the kernel refused, or one that could not be put where the body stands, came back as the whole body before it, `in_2997`) */ last?: true; /** the questions of a drawing's views (`exportViews`): the worker takes them through the same queue */ views?: ViewRequest[]; /** ask for the exact solid as a STEP file (`exportStep`), not a mesh: the worker takes both through the one queue of exports (`dec_export_formats`) */ step?: boolean; /** with `step`: the file's unit, inches (the model is in millimetres either way) */ unit?: "in"; /** with `step`: the STEP schema (`dec_export_more`) */ schema?: ExactFormat; /** only these bodies (their names, `KernelResult.bodies`); absent: all of them, which is what the export does unless it is told otherwise (`in_271`) */ bodies?: string[]; /** with `step`: what each body is called in the lists, by its name here, for the file's products to carry (`in_2689`, `f360-export-names`) */ names?: Record<string, string> }
/** The body as a closed triangle mesh for a file (`dec_export_stl`): plain numbers, millimetres, in the world as modelled. */
export type ExportResult =
  | { ok: true; vertices: Float32Array; triangles: Uint32Array; /** each face's run of `triangles` */ faces?: { start: number; count: number }[]; volume: number; bbox: { min: Vec; max: Vec } }
  | { ok: false; error: string };
/** The exact body as a STEP file (`dec_export_formats`): the bytes of the text file, millimetres, in the world as modelled. */
export type StepResult =
  | { ok: true; bytes: Uint8Array; volume: number; bbox: { min: Vec; max: Vec } }
  | { ok: false; error: string };
/** The views of a drawing (`dec_drawings`): for each question, the lines that can be seen and the hidden ones, in the view's own frame; or why there are none. */
export type ViewsResult = { ok: true; views: ViewPieces[] } | { ok: false; error: string };
/** What a replay of a project made against the kernel's own answers comes to (`in_2100`): the scene after each command, without its body parts, or why the file does not replay. */
export type ReplayAnswer = { ok: true; snapshots: Scene[]; /** the commands that did nothing, by their places in the list, each with why (`History.failed`) */ failed?: [number, string][] } | { ok: false; error: string; /** the file itself is refused (not a project, damaged, does not replay): the same refusal as opening it here */ file?: true };
export interface Kernel {
  name: string;
  /** the answer may come later than the question (the kernel works on its own thread): `evaluate` then gives the last result until the new one is ready */
  lagging?: boolean;
  /** a lagging kernel is told which of its answers is the one drawn: that is what it gives, marked stale, until the next answer is ready (`in_2028`) */
  showing?(r: KernelResult): void;
  /** stop the job being worked on and what waits for it (a kernel on its own thread; the one in the page cannot) */
  cancel?(): void;
  /** the last jobs given to a kernel on its own thread, oldest first */
  jobs?(): KernelJob[];
  /** writes a line into the job log */
  noteJob?(job: KernelJob): void;
  init(options?: object): Promise<unknown>;
  evaluate(graph: KernelGraph, tess?: { tolerance: number; angular: number; /** a rough mesh, quickly (while a size is being dragged) */ draft?: boolean; /** the mesh, volume and box only: no faces, edges or corners (the picture of a size being dragged, `in_358`) */ lite?: boolean }): KernelResult;
  /** the final body of the graph as a mesh made for a file at the given quality (not the screen's coarse one); answers later when the kernel works on its own thread */
  exportMesh(graph: KernelGraph, quality: ExportQuality): Promise<ExportResult>;
  /** the final body (or only the bodies named) as a STEP file; answers later when the kernel works on its own thread. `names`: what each body is called in the lists, by its id: the file's products are named so, not by the id (`in_2689`, `f360-export-names`) */
  exportStep(graph: KernelGraph, bodies?: string[], unit?: "in", schema?: ExactFormat, names?: Record<string, string>): Promise<StepResult>;
  /** the final body (or the bodies a view names) seen from each direction asked, with the hidden lines found (`dec_drawings`); answers later when the kernel works on its own thread. A kernel that cannot does not have it */
  exportViews?(graph: KernelGraph, requests: ViewRequest[]): Promise<ViewsResult>;
  /** where the eye is (the kernel on its own thread makes a model of many parts apart nearest the eye first, `dec_progressive_open`); it is not part of the question: the same answer comes whichever it is */
  eye?: Vec;
  /** a project's commands made again step by step against this kernel's answers for each step (`in_2100`): a kernel on its own thread does it there, where an answer is at hand, so that what a step reads of the body is what the body was and not what the page had by then; absent where the kernel answers at once, there it is done in place */
  replay?(text: string): Promise<ReplayAnswer>;
  /** nothing is being made now (a scene with no steps): the picture the kernel last gave is not the picture of what comes next, so it is forgotten (`in_951`: deleted gears showed for a moment while new ones were made); a kernel that keeps no last picture ignores it */
  clear?(): void;
  /** ask for rough meshes (set while a size is being dragged, cleared when it is let go); a kernel that does not know it ignores it */
  draft?: boolean;
  /** ask for the mesh only, no faces, edges or corners: for a preview, a quarter of the time (`in_358`) */
  lite?: boolean;
}
