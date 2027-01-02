// Mesh to CAD (`dec_mesh_to_cad`): the words the whole folder shares. Plain data only: everything here can be sent between threads and written as JSON.
// Lengths are millimetres, angles radians unless a name says degrees.

export type V3 = [number, number, number];
export type V2 = [number, number];

/** A triangle mesh: x y z of each corner, three corner numbers for each triangle. */
export interface Mesh { vertices: ArrayLike<number>; triangles: ArrayLike<number> }

/** A right-handed frame: a point and three unit directions square to each other. */
export interface Frame { o: V3; x: V3; y: V3; z: V3 }

/** An exact surface, as `compiler/meshrestore/agree.ts` `Shape` has it: `o` a point of the plane, of the axis (a cone's apex, the centre of a sphere or ring); `a` the plane's normal or the axis;
 * `r` the radius (of a ring: of its circle round the axis, `small` that of its cross-section); `half` a cone's half angle. */
export interface Shape { type: "plane" | "cylinder" | "cone" | "sphere" | "torus"; o: V3; a?: V3; r?: number; small?: number; half?: number }

/** The triangles of the mesh that lie on one exact surface. */
export interface Patch { shape: Shape; triangles: number[]; area: number; /** distance of its corners from the surface: root mean square, and the largest */ rms: number; worst: number }

/** The mesh read as exact surfaces. `label`: for each triangle the number of its patch, or -1 where none was made out. `explained`: the share of the mesh's area that has a patch. */
export interface Segmentation { label: Int32Array; patches: Patch[]; explained: number }

// ---------- flat outlines ----------
/** One side of an outline, from where the side before ended to `to`.
 * - `line`: straight.
 * - `arc`: a circular arc; `bulge` is its height over the chord as a share of the chord's length, positive when the arc lies to the left of the way from start to end (the app's `Line.bulge`).
 * - `curve`: a smooth curve through `through` (the points between the ends), for what is neither straight nor round. */
export type Side = { kind: "line"; to: V2 } | { kind: "arc"; to: V2; bulge: number } | { kind: "curve"; to: V2; through: V2[] };
/** A closed outline: it starts at `start` and the last side ends there. Counterclockwise. */
export interface Loop { start: V2; sides: Side[] }
/** A full circle. */
export interface Ring { c: V2; r: number }
export type Outline = Loop | Ring;
/** A flat area: its outer outline and the holes in it. */
export interface Region { outer: Outline; holes: Outline[] }
export const isRing = (o: Outline): o is Ring => (o as Ring).r !== undefined;

// ---------- what was read from a scan's video ----------
/** The server's answer for a video scan (`dec_video_to_cad`, `app/scancad/README.md`). A recipe is in the frame of the scanner's model, which the app multiplied by `sheet` as it imported it.
 * `recipe` is unchecked here: `video.ts` looks it over. */
export interface VideoFile { sheet: number; plans: { recipe: unknown; misfit: { model_to_seen: number; seen_to_model: number }; fits: boolean; notes: string[] }[] }

// ---------- what a part can be rebuilt as ----------
/** A cut through the part: the regions, drawn in the frame's x y plane, taken away from z0 to z1 along the frame's z (a hole across, a slot). */
export interface Cut { frame: Frame; regions: Region[]; z0: number; z1: number }

/** A piece swept along a path: `section` is drawn in its frame's x y plane, at the path's start and square to it (z the way the path leaves); `path` is drawn in its own frame's x y, lines and arcs, open. */
export interface Sweep { section: { frame: Frame; outline: Outline }; path: { frame: Frame; start: V2; sides: Side[] }; /** the blend where it grows out of the body: its radius, and where each join is (its middle and how far its edge reaches from there) */ fillet?: { radius: number; joins: { at: V3; reach: number; /** the flat face it stands on, where it does */ n?: V3 }[] } }

/** A round piece attached at one end: turned about its own axis (the frame's z), with its blend. */
export interface Turn { frame: Frame; profile: Loop; fillet?: Sweep["fillet"] }

/** How a part is built again as CAD.
 * - `revolve`: `profile` is drawn in the frame's x z plane as [distance from the axis, height along z] and turned a full turn about the frame's z. Sides on the axis (distance 0) close it.
 * - `prism`: slabs stacked along the frame's z, each its regions (drawn in x y) from z0 to z1, joined into one body. One slab is a plain extrusion.
 * - `loft`: a smooth skin through cross-sections along the frame's z, closed flat at both ends. Every section has the same number of points, matched one to one, counterclockwise seen from +z.
 * - `surfaces`: a copy of the mesh with every corner moved onto exact surfaces (and onto the line where two meet), for Repair mesh's builder (`compiler/kernel/occt/surfacesolid.mjs`) to sew a face per surface.
 *   `label` gives the number in `shapes` of each triangle's surface, -1 where it is left as facets.
 * `cuts` are taken away after. */
export type Recipe =
  | { kind: "revolve"; frame: Frame; profile: Loop; cuts?: Cut[]; /** pieces added after */ sweeps?: Sweep[]; turns?: Turn[] }
  | { kind: "prism"; frame: Frame; slabs: { z0: number; z1: number; regions: Region[] }[]; cuts?: Cut[]; sweeps?: Sweep[]; turns?: Turn[] }
  | { kind: "loft"; frame: Frame; sections: { z: number; points: V2[] }[] }
  | { kind: "surfaces"; vertices: number[]; triangles: number[]; shapes: Shape[]; label: number[] };

/** How far the rebuilt part stands from the mesh (both ways: the mesh's corners to the part, and points of the part to the mesh), in mm. `share`: the share of the mesh's area within the allowed distance. */
export interface Fit { mean: number; p95: number; worst: number; share: number }

export type SnapKind =
  | "upright" // a direction made one of the part's main directions
  | "parallel" | "square" // two directions made parallel, or square to each other
  | "coaxial" | "level" // axes made one; flat faces or heights made one
  | "same-size" // radii or lengths made equal
  | "round-number" // a size made a round number
  | "tangent" // a line and an arc, or two arcs, made to run into each other smoothly
  | "straight" | "round" // a side made a straight line; a side or outline made an arc or a full circle
  | "mirror" // the part made the same on both sides of a plane
  | "repeat-round" | "repeat-row"; // like features made one pattern round an axis, or along a line

/** One thing that was made perfect. `id` stays the same from one run to the next on the same mesh with the same knobs, so that the person can turn it off. `what` are numbers for the sentence shown
 * (a size in mm, an angle in degrees, a count), `moved` how far at most it moved the part's surface from where the mesh had it, mm. `on`: false when the person turned it off or it would have moved the part too far. */
export interface Snap { id: string; kind: SnapKind; what: number[]; moved: number; on: boolean; /** why it is off: "person", or "far" (it would move the surface further than allowed) */ off?: "person" | "far" }

/** The levels, best first. 1: exact shapes (straight lines, arcs, flats, rounds). 2: a turned or pulled shape whose outline is partly a free curve. 3: a smooth skin (the cage). 4: nothing fits: it stays a mesh. */
export type Level = 1 | 2 | 3 | 4;

/** One way the part can be rebuilt, and how well it fits. `recipe` is null at level 4. `notes` are codes (one word each) for what the person should know, see `NOTES`. */
export interface Plan { level: Level; recipe: Recipe | null; fit: Fit; snaps: Snap[]; notes: string[]; /** read from a scan's video, not from the mesh (`video.ts`) */ from?: "video"; /** how far its outlines stand from the video's, mm */ misfit?: number }

/** What the person sets. Every one has a default from the mesh itself when left at -1.
 * - `within`: how far the rebuilt part may stand from the mesh, mm. The default comes from the noise measured on the mesh and its size.
 * - `angle`: directions closer than this to a perfect one are made perfect, degrees (default 3).
 * - `size`: sizes are rounded to this step when it moves them less than `within`, mm (0: never; default by size of part, 0.5 or 1).
 * - `detail`: features smaller than this are taken for noise, mm.
 * - `mirror`, `repeat`: whether symmetry and patterns are looked for and made exact (1) or not (0).
 * - `off`: ids of snaps the person turned off.
 * - `level`: 0 the best that fits, or the level asked for. */
export interface Knobs { within: number; angle: number; size: number; detail: number; mirror: number; repeat: number; off: string[]; level: 0 | Level }
export const DEFAULT_KNOBS: Knobs = { within: -1, angle: -1, size: -1, detail: -1, mirror: 1, repeat: 1, off: [], level: 0 };

/** The answer for a mesh: what was measured on it, the knobs as used (defaults filled in), and the plans, the best first. */
export interface Answer { /** the length of the mesh's box's diagonal, mm */ size: number; /** the roughness of the mesh's surface, mm (root mean square of its corners off a smooth surface through them) */ noise: number; knobs: Knobs; plans: Plan[] }

/** Codes for `Plan.notes`. */
export const NOTES = ["inside-guessed", "open-mesh", "thin-part", "many-pieces", "reduced", "partly-free", "ends-flat"] as const;
