// The pointer intents: hover, click (selecting, or drawing when a tool is armed, or finishing an operation) and the menu.
import { sculptTarget } from "../sculpt.ts";
import { relinkFigure } from "../relinkline.ts";
import { isCutSketch } from "../../operation/sketchnames.ts";
import { carveFaces } from "../carving.ts";
import { gearBodyName } from "../panels.ts";
import { pickedScene } from "../fitview.ts";
import { withScreen } from "./handles.ts";
import { dragTo } from "../gizmo.ts";
import { startDrag } from "../gizmo.ts";
import { fitCurved, picked, pullFrom } from "../fits.ts";
import { click } from "../selection.ts";
import { keywayOf, meshConvert } from "../keywaymesh.ts";
import { modelCutsBody } from "../../operation/modelkinds.ts";
import { CONSTRAINT_ENTRIES, resolveEntry } from "../constraintlist.ts";
import { TEXT_ID, TEXT_WORDS, textPlaced, textRefused, textKept, roundFaceFirst } from "../texttool.ts";
import { whyNoPathRepeat } from "../pathrepeat.ts";
import type { Intent } from "../../shared/input.ts";
import { cutFillOf } from "../../operation/roundbody.ts";
import type { Ref } from "../../shared/ref.ts";
import { worldRef } from "../../shared/ref.ts";
import { add, scale, dist, dot, sub, cross, normalize } from "../../math/vec.ts";
import { BODY_SWATCH } from "../../shared/style.ts";
import type { Plane } from "../../operation/part.ts";
import { normalOfPlane, segmentOf, circleOf } from "../../operation/part.ts";
import { lookup, nextId } from "../../operation/scene.ts";
import { gearOfPart, gearOfSelection } from "../../operation/gearscene.ts";
import { planetaryOfPart } from "../../operation/planetary.ts";
import { glueOf } from "../../operation/glue.ts";
import type { Scene } from "../../operation/scene.ts";
import type { Vec3 } from "../../math/vec.ts";
import { scene as sceneOf, selection as selectionOf, clickOn, hoverOn, run } from "../session.ts";
import { whyNoIndependent } from "../frozencopy.ts";
import type { Session } from "../session.ts";
import { candidatesAt } from "../picking.ts";
import { actionsFor } from "../actions.ts";
import type { ToolKind, Tool } from "../tools.ts";
import { diskFaceRef } from "../../operation/loops.ts";
import { lineHint, arcEndHint, hintRelations, circleCentredAt, anchorCentreAt, pointHint, arcBulgeHint, circleRadiusHint, tangentCentre, isPlace, polygonHint, polygonRelations } from "../hints.ts";
import type { Hint } from "../hints.ts";
import { SNAP_OF, madeItself } from "../snapmap.ts";
import { snapCommand } from "../suggest.ts";
import { curveHit, planeTouchingFace } from "../curveplane.ts";
import { snapOnPlane, guidesOf, concentricGuides, mergeGuides, finish, lineNext, planeForDrawing, armTool, pointOnPlane, canHelix, meshSuggestion, snapToMesh, polygonSides } from "../tools.ts";
import { splineEdit } from "../splineedit.ts";
import { startPlain } from "../motion.ts";
import { gearOfBody } from "../../operation/gearcouple.ts";
import { pivotOfBody } from "../../operation/pivot.ts";
import { trimAt } from "../../operation/trim.ts";
import type { Command } from "../../operation/commands.ts";
import { clickedOntoGuides } from "./guides.ts";
import type { OpKind, Op } from "../operations.ts";
import { mirrorAcross } from "../mirror.ts";
import { startOp, surfaceAxes, canPickFor } from "../operations.ts";
import { similarTo } from "../similar.ts";
import { whyNotGroup, whyNotUngroup, whyNoBoolean, applyCut, pickAlign, pickProject, pickBoolean } from "./select.ts";
import { projector, nearTolMm } from "../camera.ts";
import { settings } from "../../shared/settings.ts";
import { cutGhosts, ghostHit } from "../cutghost.ts";
import { planeOf, objectOf } from "../objects.ts";
import { REPAIR_ID, repairTarget } from "../doctormesh.ts";
import { MESHCAD_ID, meshCadTarget } from "../meshcadtarget.ts";
import { withGroups } from "../groupsel.ts";
import type { AppState, Env, MenuItem } from "./state.ts";
import { paneAt } from "../panes.ts";
import type { WorldName } from "../panes.ts";
import { isHard, isFixed } from "../hard.ts";
import { doLook, selectedSurface } from "./viewing.ts";
import { sourcesOf, sketchIdOf } from "../../operation/ownership.ts";
import { sketchLabel } from "../panels.ts";
import { turnToPlane } from "./section.ts";
import { sectionNow, doSectionClick, doSectionArrow, sheetPlaceAt, placeSection, cutSurfaceRef } from "./section.ts";
import { foreignPart, sketchPlaneOf, pickOpts, pickOf, withSession, surfacePoint } from "./state.ts";
import { MATES_ID, ISOLATE_ID, EXPLODE_ID, INSERT_ID, SCREW_ID, isolatedNow, whyNoIsolate } from "./assembly.ts";
import { whyNoExplode } from "../explode.ts";
import { screwAndHole } from "../screwin.ts";
import { commitFigure, commitOp, setRepeatAxis, doApply, finishPicking, picksMany, doRunAction, addsSaid, GROUP_MORE, finishAwaiting, originSnap, eachAlone, doFit } from "./modal.ts";
import { doGizmoHover, gizmoOf, chosenId, activeOp, movePivotTo, chooseHalf, isPull } from "./handles.ts";
import { orientApply, hasOrb, putMover } from "./pose.ts";
import { SCALE_POINT_WORDS } from "../scalepoint.ts";
import { faceMiddle } from "../../operation/mates.ts";
import { pickMate } from "./matepick.ts";
import { patternValues } from "../pattern.ts";
import { constructionCommand, drawsConstruction } from "../construction.ts";
import { hasGizmo, hitHandle, moveOffset, handleMiddle } from "../gizmo.ts";
import { heightAt, solidClick } from "./solids.ts";

/** The operations a right click offers (`in_133`), in categories (`in_143`): sketching, constraints, shape, moving and repeating, and delete. The ones that cannot start from the selection are there too, dimmed, with the reason. */
const LEAVES: { id: string; label: string; icon: string; op?: OpKind; tool?: ToolKind; /** a way of selecting more (`in_257`) */ select?: "fixed" | "similar" | "surface" | "group" | "ungroup" | "combine" | "faces" | "edges" | "vertices" | "paste" | "hard" | "bodies" | "add" | "drag" }[] = [
  { id: "solid:box", label: "Box", icon: "cube", tool: "solid" },
  { id: "solid:cylinder", label: "Cylinder", icon: "cylinder", tool: "solid" },
  { id: "solid:cone", label: "Cone", icon: "cone", tool: "solid" },
  { id: "solid:prism", label: "Polygon prism", icon: "prism", tool: "solid" },
  { id: "solid:pyramid", label: "Pyramid", icon: "pyramid", tool: "solid" },
  { id: "solid:sphere", label: "Sphere", icon: "sphere", tool: "solid" },
  { id: "solid:geodesic", label: "Polygon sphere", icon: "geodesic", tool: "solid" },
  { id: "solid:torus", label: "Torus", icon: "torus", tool: "solid" },
  { id: "solid:tetrahedron", label: "Tetrahedron", icon: "pyramid", tool: "solid" },
  { id: "solid:octahedron", label: "Octahedron", icon: "geodesic", tool: "solid" },
  { id: "solid:dodecahedron", label: "Dodecahedron", icon: "geodesic", tool: "solid" },
  { id: "solid:icosahedron", label: "Icosahedron", icon: "geodesic", tool: "solid" },
  { id: "tool:rect", label: "Rectangle", icon: "rect", tool: "rect" },
  { id: "tool:circle", label: "Circle", icon: "circle", tool: "circle" },
  { id: "tool:polygon", label: "Polygon", icon: "polygon", tool: "polygon" },
  { id: "tool:line", label: "Line", icon: "line", tool: "line" },
  { id: "tool:arc", label: "Curve", icon: "arc", tool: "arc" },
  { id: "tool:spline", label: "Spline", icon: "spline", tool: "spline" },
  { id: "tool:eccentric", label: "Eccentric cam", icon: "cam", tool: "cam" },
  { id: "tool:snail", label: "Snail cam", icon: "cam", tool: "cam" },
  { id: "tool:ratchet", label: "Ratchet", icon: "cam", tool: "cam" },
  { id: "tool:geneva", label: "Apart", icon: "cam", tool: "cam" },
  { id: "tool:geneva:assembled", label: "Assembled", icon: "cam", tool: "cam" },
  { id: "tool:geneva:model", label: "Geneva plate", icon: "genevaplate", tool: "cam" }, // (Shape, Fabricate, Models: the 3D model of the Geneva drive, the only way to it now, `in_1098`)
  { id: "tool:linear", label: "Linear ratchet", icon: "cam", tool: "cam" },
  { id: "tool:disc:cycloidal", label: "Cycloidal", icon: "cam", tool: "cam" },
  { id: "tool:disc:harmonic", label: "Harmonic", icon: "cam", tool: "cam" },
  { id: "tool:disc:parabolic", label: "Parabolic", icon: "cam", tool: "cam" },
  { id: "tool:trim", label: "Trim", icon: "scissors", tool: "trim" },
  { id: "tool:cutter", label: "Part cutter", icon: "scissors", tool: "cutter" }, // (`dec_part_cutter`: a line drawn on a body cuts it)
  { id: "tool:construction", label: "Construction", icon: "construction", tool: "construction" }, // (next to the scissors: a click on a curve switches it, `in_2771`)
  { id: "tool:gear", label: "Spur gear", icon: "gear", tool: "gear" },
  { id: "tool:bevel", label: "Bevel", icon: "bevelgear", tool: "gear" },
  { id: "tool:crown", label: "Crown gear", icon: "crowngear", tool: "gear" },
  { id: "tool:face", label: "Face gear", icon: "facegear", tool: "gear" },
  { id: "tool:spiral", label: "Spiral bevel", icon: "spiralbevel", tool: "gear" },
  { id: "tool:hypoid", label: "Hypoid spiral", icon: "hypoidbevel", tool: "gear" }, // (a spiral bevel gear with the pinion's axis below the ring gear's: the spiral tool with a hypoid offset typed in, `in_1129`)
  { id: "tool:worm", label: "Worm", icon: "worm", tool: "gear" },
  { id: "tool:wormwheel", label: "Worm wheel", icon: "wormwheel", tool: "gear" },
  { id: "tool:planetary", label: "Planetary set", icon: "planetary", tool: "gear" },
  { id: "tool:ring", label: "Ring gear", icon: "ringgear", tool: "gear" },
  { id: "tool:rack", label: "Rack", icon: "rack", tool: "gear" },
  { id: "tool:gt2", label: "GT2 pulley", icon: "txtGT2", tool: "gear" },
  { id: "tool:gt3", label: "GT3 pulley", icon: "txtGT3", tool: "gear" },
  { id: "tool:htd5", label: "HTD 5M", icon: "txt5M", tool: "gear" },
  { id: "tool:htd8", label: "HTD 8M", icon: "txt8M", tool: "gear" },
  { id: "tool:sprocket", label: "ANSI sprocket", icon: "sprocket", tool: "gear" },
  { id: "tool:isosprocket", label: "ISO sprocket", icon: "isosprocket", tool: "gear" },
  { id: "tool:clock", label: "Clock gear", icon: "clockgear", tool: "gear" },
  { id: "tool:clockring", label: "Clock ring", icon: "clockring", tool: "gear" },
  { id: "tool:clockrack", label: "Clock rack", icon: "clockrack", tool: "gear" },
  { id: "gear:edit", label: "Edit gear", icon: "gear" },
  { id: "cam:edit", label: "Edit cam", icon: "cam" },
  { id: "cam:follow", label: "Follower", icon: "cam" },
  { id: "motion:play", label: "Play", icon: "play" },
  { id: "motion:link", label: "Link joints", icon: "link" },
  { id: "motion:pivot", label: "Pivot", icon: "pivot" },
  { id: "motion:unpivot", label: "Stop turning", icon: "pivot" },
  { id: "motion:align", label: "Align", icon: "align" }, // (a part of one body moved to a part of another, or whole bodies lined up, `dec_body_alignment`, `in_2662`)
  { id: "motion:glue", label: "Glue", icon: "glue" }, // (bodies that move as one for motion, `in_1146`)
  { id: "motion:unglue", label: "Unglue", icon: "unglue" },
  // the assembly aids, in the group the alignment tools are in (`dec_feature_assembly_aids`, `in_2704`; the group keeps its name, `in_2705`)
  { id: MATES_ID, label: "Mates", icon: "mate" }, // (the list of mates: each named by its kind and its two bodies)
  { id: ISOLATE_ID, label: "Isolate", icon: "isolate" }, // (the bodies selected stay in view and the others are hidden; chosen again, "Exit isolate" shows them)
  { id: EXPLODE_ID, label: "Exploded view", icon: "explode" }, // (the bodies drawn apart, for a look: nothing of the model changes)
  { id: INSERT_ID, label: "Insert file", icon: "insertfile" }, // (a file brought in as a body where the next click is)
  { id: SCREW_ID, label: "Screw in", icon: "screwin" }, // (a screw selected with a hole of the Fastener tool of its size: the screw is put in the hole)
  { id: "gear:helix", label: "Helix", icon: "helical" },
  { id: "gear:mesh", label: "Mesh gear", icon: "meshgear" },
  { id: "gear:meshrack", label: "Mesh rack", icon: "meshrack" },
  { id: "gear:meshring", label: "Mesh ring", icon: "meshring" },
  { id: "op:offset", label: "Offset", icon: "offset", op: "offset" },
  { id: "tool:project", label: "Project", icon: "project" }, // (Sketch: a body's outline, or faces and edges, brought onto the plane of the open sketch as construction, reference or real lines, `dec_feature_project_edges`)
  { id: TEXT_ID, label: TEXT_WORDS.label, icon: "text" }, // (Sketch: words as figures of a sketch, which Push pull adds to a body or cuts into it; a question for the words, the font and the height, then a click, `dec_feature_text`)
  { id: "op:offsetplane", label: "Offset plane", icon: "offsetplane", op: "offsetplane" }, // (a plane at a distance from the plane or face selected, to sketch on, `in_2143`)
  { id: "op:pushpull", label: "Push pull", icon: "pushpull", op: "pushpull" },
  { id: "op:edge", label: "Fillet chamfer", icon: "edge", op: "edge" },
  { id: "op:hollow", label: "Hollow", icon: "hollow", op: "hollow" },
  { id: "tool:paint", label: "Spray paint", icon: "spray" }, // i18n:ok experimental paint tool (`dec_spray_paint`)
  { id: "tool:sculpt", label: "Detail mesh", icon: "detailMesh" }, // (brushes on a body's triangles, `dec_sculpt`)
  { id: "tool:cage", label: "Smooth cage", icon: "cage" }, // (a flat face made a spline surface, `dec_smooth_cage`)
  { id: "tool:slash", label: "Slash", icon: "slash" }, // (a drag cuts the part, `dec_slash`)
  { id: "tool:molding", label: "Traced trim", icon: "molding" }, // (a section run along a path drawn on the part, `dec_traced_trim`)
  { id: "tool:deform", label: "Deform cage", icon: "deform" }, // (a lattice round a body bends it, `dec_deform_cage`)
  { id: "tool:meshdetail", label: "Mesh detail", icon: "meshdetail" }, // (fewer or more triangles on a mesh body, `dec_mesh_detail`)
  { id: "tool:carve", label: "Carve face", icon: "carve" }, // (a pattern or a picture cut into a flat face, `dec_mesh_bodies`)
  { id: "op:split", label: "Split body", icon: "split", op: "split" },
  { id: "fit:tool", label: "Clearances", icon: "clearance" }, // (the surface clearances' list, `dec_clearance_tool`)
  { id: "op:revolve", label: "Revolve", icon: "revolve", op: "revolve" },
  { id: "op:loft", label: "Loft", icon: "loft", op: "loft" },
  { id: "op:sweep", label: "Sweep", icon: "sweep", op: "sweep" },
  { id: "op:mirror", label: "Mirror copy", icon: "mirror", op: "mirror" },
  { id: "op:scale", label: "Scale", icon: "scale", op: "scale" },
  { id: REPAIR_ID, label: "Repair mesh", icon: "bandaid" }, // (the file doctor on the body selected, `dec_mesh_restore`)
  { id: MESHCAD_ID, label: "Mesh to CAD", icon: "meshcad" }, // (the mesh of the body selected built again as CAD, `dec_mesh_to_cad`, `meshcad/`) // words:ok the person's name for the tool (in_4234)
  { id: "op:move", label: "Move", icon: "move", op: "move" },
  { id: "op:rotate", label: "Rotate", icon: "rotate", op: "rotate" },
  { id: "op:copy", label: "Copy", icon: "copy", op: "copy" },
  { id: "clipboard:paste", label: "Paste", icon: "paste", select: "paste" },
  { id: "op:linear", label: "Line repeat", icon: "linear", op: "linear" },
  { id: "op:circular", label: "Round repeat", icon: "circular", op: "circular" },
  { id: "repeat:independent", label: "Make independent", icon: "copy" }, // (the last repeat of a body becomes bodies that stand alone, `in_2686`)
  { id: "repeat:path", label: "Path repeat", icon: "pathrepeat" }, // (`dec_path_repeat`, `in_841`: a figure repeated along a line, a curve or an outline)
  { id: "model:gearbox", label: "Gearbox", icon: "gearbox" }, // (Shape, Fabricate, Models: a reduction gearbox, `dec_gear_models`)
  { id: "model:ballbearing", label: "Deep groove", icon: "bearing" }, // (a ball bearing: the box has Catalogue or Your own at its top, `in_1196`)
  { id: "model:differential", label: "Differential", icon: "differential" }, // (a bevel gear differential)
  { id: "model:engine", label: "Piston engine", icon: "engine" }, // (a single cylinder engine with the exact slider crank)
  { id: "model:piston", label: "Piston", icon: "piston" },
  { id: "model:rod", label: "Connecting rod", icon: "rod" }, // (the rod maker: a rod, its cap, shells, sleeve and bolts, `dec_rod_maker`) // (the piston maker: every number of a piston in a box of its own, `dec_piston_maker`)
  { id: "model:wheel", label: "Wheel", icon: "wheel" }, // (hub, spokes and rim: alone, or filling a selected round object, `dec_hub_spoke`)
  { id: "model:keyhole", label: "Keyed hole", icon: "keyhole" }, // (a key, a flat or a spline cut into the hole of a round body, `dec_keyway_maker`)
  { id: "model:keyshaft", label: "Keyed shaft", icon: "keyshaft" },
  { id: "keyway:meshshaft", label: "Shaft to bore", icon: "keyshaft" }, // (select a keyed bore: the shaft that fits it, `in_1279`, `in_2115`)
  { id: "keyway:meshbore", label: "Bore to shaft", icon: "keyhole" }, // (select a keyed shaft: the bore, a hub, that fits it)
  { id: "keyway:key", label: "Make key", icon: "keyshaft" }, // (the key of a keyed hole or shaft, as a body of its own, `in_1305`)
  { id: "model:wheelcut", label: "Cut spokes", icon: "wheelcut" }, // (the wheel cut into a round body that is selected: its bore and outside edge kept, `dec_hub_spoke`)
  { id: "model:cycloidal", label: "Cycloidal drive", icon: "cycloidal" }, // (a cycloidal reducer)
  { id: "tool:connect", label: "Connect", icon: "connect" }, // (a lip on the seam of two bodies, `dec_connect_tool`)
  { id: "tool:fasteners", label: "Fastener tool", icon: "fastener" }, // (Shape: the hole for a fastener cut into the face selected, with the hardware inserted if asked, `in_813`, `in_912`)
  { id: "body:hard", label: "Collide", icon: "hard", select: "hard" }, // (a constraint: no other body goes into it while one or the other is moved by hand, `in_473`, `in_490`)
  { id: "body:fixed", label: "Fixed body", icon: "fixed", select: "fixed" }, // (not in the ring: Fix does it for a body, `in_2108`; a body that stays where it is when a played body pushes on it: a wall; a hard body with no joint is otherwise pushed aside, `dec_contact_push`, `in_1049`)
  { id: "combine:add", label: "Add", icon: "union", select: "combine" }, // (the first body chosen stays and takes the others in; the tools are used up, `in_1320`)
  { id: "combine:subtract", label: "Subtract", icon: "subtract", select: "combine" }, // (the first body chosen, less the others)
  { id: "combine:intersect", label: "Intersect", icon: "intersect", select: "combine" }, // (only where all the bodies chosen meet)
  { id: "combine:parts", label: "Parts", icon: "parts", select: "combine" }, // (add, cut and what is left of both: the parts the bodies make are each kept or tossed, `in_298`)
  { id: "select:similar", label: "Select similar", icon: "similar", select: "similar" },
  { id: "select:surface", label: "Same surface", icon: "similar", select: "surface" }, // (every face of the surface a face is on, `in_2221`)
  { id: "select:faces", label: "All faces", icon: "selfaces", select: "faces" },
  { id: "select:edges", label: "All edges", icon: "seledges", select: "edges" },
  { id: "select:vertices", label: "All vertices", icon: "selvertices", select: "vertices" },
  { id: "select:bodies", label: "All bodies", icon: "selbodies", select: "bodies" },
  { id: "select:drag", label: "Select tool", icon: "dragSelect", select: "drag" }, // (while it is on, a drag selects an area and a tap adds or takes out, with its choices in the bottom bar; first made for a finger, `in_1281`)
  { id: "select:group", label: "Group", icon: "group", select: "group" },
  { id: "select:ungroup", label: "Ungroup", icon: "ungroup", select: "ungroup" },
];
/** a submenu: its own icon in the ring that opens another ring of what is in it (`in_588`: every gear tool is in the Gear submenu of Sketch) */
interface Group { id: string; label: string; icon: string; items: (string | Group)[] }
const GEARS: Group = {
  id: "gears", label: "Gears", icon: "meshgear", items: [
    "tool:gear", "tool:ring", "tool:rack", "tool:planetary", "model:gearbox",
    { id: "bevels", label: "Bevel", icon: "bevelgear", items: ["tool:bevel", "tool:spiral", "tool:hypoid"] }, // (one bevel gear in the ring: straight, spiral or hypoid spiral, `in_1129`)
    { id: "crowns", label: "Crown", icon: "crowngear", items: ["tool:crown", "tool:face"] }, // (a face gear is a crown gear with a spur pinion, `in_1030`)
    { id: "worms", label: "Worm", icon: "worm", items: ["tool:worm", "tool:wormwheel"] },
    { id: "clockgears", label: "Clock", icon: "clockgear", items: ["tool:clock", "tool:clockring", "tool:clockrack"] },
    { id: "pulleys", label: "Pulley", icon: "pulley", items: ["tool:gt2", "tool:gt3", "tool:htd5", "tool:htd8"] },
    { id: "sprockets", label: "Sprocket", icon: "sprocketgroup", items: ["tool:sprocket", "tool:isosprocket"] },
    // (Edit, Helix and Mesh are not in the ring: they are on the gear's own icon, `in_771`)
  ],
};
/** the bearings, by type (`in_1163`): each type opens its box, where a catalogue bearing is picked or one made of numbers, simple or detailed */
const BEARINGS_MENU: Group = { id: "bearings", label: "Bearings", icon: "bearing", items: ["model:ballbearing"] };
/** the drives (`in_2120`): an engine, with its piston and rod, is one kind of drive among the gearbox, the differential, the cycloidal reducer and the Geneva drive */
const DRIVES: Group = { id: "drives", label: "Drives", icon: "gearbox", items: [{ id: "engines", label: "Engine", icon: "engine", items: ["model:engine", "model:piston", "model:rod"] }, "model:differential", "model:cycloidal", "tool:geneva:model"] };
/** wheels with their hubs and spokes, and the bores and shafts that go with them (`in_2120`) */
const WHEELS: Group = { id: "wheels", label: "Wheels, shafts", icon: "wheel", items: ["model:wheel", "model:wheelcut", "model:keyhole", "model:keyshaft"] };
const SOLIDS_MENU: Group = { id: "solids", label: "Solids", icon: "cube", items: ["solid:box", "solid:cylinder", "solid:cone", "solid:prism", "solid:pyramid", "solid:sphere", "solid:geodesic", "solid:torus", { id: "platonic", label: "Regular solids", icon: "geodesic", items: ["solid:tetrahedron", "solid:octahedron", "solid:dodecahedron", "solid:icosahedron"] }] }; // (`dec_solids`: under Models)
const CATEGORIES: { id: string; label: string; icon: string; items: (string | Group)[] }[] = [
  { id: "sketch", label: "Sketch", icon: "sketch", items: ["tool:rect", "tool:circle", "tool:polygon", "tool:line", "tool:arc", "tool:spline", "tool:trim", "tool:construction", "op:offset", "tool:project", TEXT_ID, "op:offsetplane"] },
  { id: "shape", label: "Shape", icon: "body", items: ["op:pushpull", "op:edge", "op:hollow", { id: "freehand", label: "Sculpt", icon: "sculpt", items: ["tool:sculpt", "tool:cage", "tool:deform", "tool:meshdetail", "tool:slash", "tool:molding", "tool:carve", "tool:paint", MESHCAD_ID] }, "op:revolve", "op:loft", "op:sweep", "op:scale", REPAIR_ID, { id: "boolean", label: "Boolean", icon: "union", items: ["combine:add", "combine:subtract", "combine:intersect", "combine:parts"] }, "tool:cutter", { id: "fabricate", label: "Fabricate", icon: "hammer", items: ["tool:connect", "tool:fasteners", "op:split", "fit:tool"] }] },
  { id: "mechanisms", label: "Models", icon: "statue", items: [GEARS, BEARINGS_MENU, DRIVES, WHEELS, SOLIDS_MENU] }, // (grouped by what they are for, `in_2120`: gears, bearings, drives (an engine is one kind), wheels with their hubs, spokes, bores and shafts; a keyed bore or shaft is meshed from the icon on the part, not from here) // (the gears, and the devices made of them, `in_1145`; the gears were in Sketch and the devices in Shape, Fabricate, Models)
  { id: "place", label: "Move", icon: "move", items: ["op:move", "op:rotate", "motion:align", "motion:play", "motion:link", "motion:pivot", "motion:unpivot", "motion:glue", "motion:unglue", MATES_ID, INSERT_ID, SCREW_ID] },
  { id: "repeat", label: "Repeat", icon: "copy", items: ["op:copy", "clipboard:paste", "op:mirror", "op:linear", "op:circular", "repeat:path", "repeat:independent"] },
  { id: "select", label: "Select", icon: "pointer", items: ["select:drag", "select:similar", "select:surface", "select:bodies", "select:faces", "select:edges", "select:vertices", "select:group", "select:ungroup"] },
];
/** The items of the ring that wait for a whole body: a click on any part of one gives it (Delete is not one: a face or an edge never takes its body with it, `in_2578`). */
const BODY_WAITS = new Set(["motion:pivot", "motion:unpivot", "motion:play", "motion:unglue", "assembly:isolate", "body:hard", "assembly:mates", REPAIR_ID, MESHCAD_ID, "tool:paint"]);
/** While a repeat is open only drawing, Move and Rotate (and constraints) are offered (the rest could change what is being repeated or the pivot's parts). */
const IN_REPEAT = new Set(["tool:rect", "tool:circle", "tool:polygon", "tool:line", "tool:arc", "tool:spline", "tool:eccentric", "tool:snail", "tool:ratchet", "tool:linear", "tool:geneva", "tool:geneva:assembled", "tool:geneva:model", "tool:disc:cycloidal", "tool:disc:harmonic", "tool:disc:parabolic", "tool:gear", "tool:worm", "tool:wormwheel", "tool:ring", "tool:rack", "tool:gt2", "tool:gt3", "tool:htd5", "tool:htd8", "tool:sprocket", "tool:isosprocket", "tool:clock", "tool:clockring", "tool:clockrack", "tool:trim", "op:move", "op:rotate", "op:copy", "op:mirror", "op:linear", "op:circular"]);
/** The colours a body can be given (`dec_body_colours`): muted, so the model still reads as a solid; the first is the usual grey. */
const HEX_USUAL = "c9c9cd";
export const BODY_COLOURS: { id: string; label: string; hex: string | null }[] = [
  { id: "usual", label: "Default grey", hex: null },
  ...([["red", "Red"], ["orange", "Orange"], ["yellow", "Yellow"], ["green", "Green"], ["teal", "Teal"], ["blue", "Blue"], ["purple", "Purple"], ["pink", "Pink"], ["brown", "Brown"], ["white", "White"], ["black", "Black"]] as const).map(([k, label]) => ({ id: BODY_SWATCH[k].slice(1), label, hex: BODY_SWATCH[k] as string })),
];
const category = (id: string, label: string, icon: string, kids: MenuItem[]): MenuItem => {
  const first = kids.find((k) => k.enabled);
  return { id, label, icon, enabled: true, why: null, children: kids, ...(first ? {} : { dim: true as const }) }; // (always opens, so every ring can be looked through: dimmed when nothing in it applies now, `in_538`)
};
/** The item of the menu with this id as it stands now: whether it can be used and, if not, what it needs (`in_951`). */
function menuItemNow(session: Session, id: string): { enabled: boolean; why: string | null } | null {
  const m = menuFor(session, 0, 0, false, null);
  const find = (items: readonly MenuItem[]): MenuItem | undefined => { for (const it of items) { if (it.id === id) return it; const k = it.children ? find(it.children) : undefined; if (k) return k; } return undefined; };
  const it = m ? find(m.items) : undefined;
  return it ? { enabled: it.enabled, why: it.why } : null;
}
/** The items of the ring as they stand now (the guide draws its demonstration from them, so a tool that moves or is renamed moves there too, `dec_learn_guide`). */
export const ringItemsNow = (session: Session, /** the states of the view that an item is the way back from */ on: { isolated?: boolean; exploded?: boolean } = {}): MenuItem[] => menuFor(session, 0, 0, false, null, { wireframe: false, tape: false, section: false, ...on })?.items ?? [];
/** The item that was waiting for a selection runs once it can, else says again what it needs (`in_951`). */
export function settleAwaiting(s: AppState, now = 0): AppState {
  const a = s.awaiting;
  if (!a || a.manual || a.align || a.mate) return s; // (Subtract is finished by Enter, Align by its second click: not by what is selected)
  const it = menuItemNow(s.session, a.id);
  if (!it) return { ...s, awaiting: null };
  // Dimension with one thing clicked that has a size of its own (a line's length, a circle's diameter) does not end there: that thing may be the first of two to measure between. It waits for the second click; Enter, or a click
  // on empty space, makes the one thing's own size (`in_2691`, question 6 a; `in_2689`, `precise-dimension-tool-one-click`, `change-dimension-tool-then-number-fillets-the-solid`: the first click made a length, "already true", and the tool was gone)
  if (it.enabled && a.adds && a.id === "c:dimension" && selectionOf(s.session).length === 1) {
    const why = "click a second thing to measure to, or press Enter (or click empty space) for this one's own size";
    return { ...s, awaiting: { ...a, why }, session: { ...s.session, message: null } };
  }
  if (it.enabled && a.id === "select:group" && a.adds) return { ...s, awaiting: { ...a, why: GROUP_MORE }, session: { ...s.session, message: null } }; // (a group may be of more than two: it goes on until Enter or a click on empty space)
  if (it.enabled) return doRunAction({ ...s, awaiting: null, session: { ...s.session, message: null } }, a.id, now);
  if (a.id === "delete" && selectionOf(s.session).length && selectionOf(s.session).every((r) => { const p = sceneOf(s.session).parts[r]; return p?.origin === "body" && p.kind !== "body"; })) return { ...s, awaiting: { ...a, why: it.why ?? a.why }, session: { ...s.session, message: "an edge or face cannot be deleted: select the body, or change its steps in History" } }; // (said, not left silent, `in_3181`) // words:ok the same words Delete says from the key
  return { ...s, awaiting: { ...a, why: it.why ?? a.why }, session: { ...s.session, message: a.id.startsWith("c:") && /^select/i.test(it.why ?? a.why) ? addsSaid(sceneOf(s.session), a.label, selectionOf(s.session)) : null } };
}
function menuFor(session: Session, x: number, y: number, repeating = false, over: Ref | null | undefined = null, view: { wireframe: boolean; triangles?: boolean; tape: boolean; section: boolean; clip?: boolean; dragSelect?: boolean; touch?: boolean; constraints?: boolean; cuts?: boolean; worldHidden?: boolean; /** Isolate has hidden bodies: its button is the way back (`dec_feature_assembly_aids`) */ isolated?: boolean; /** the exploded view is on: its button is the way back */ exploded?: boolean } = { wireframe: false, tape: false, section: false }): AppState["menu"] {
  const sc = sceneOf(session);
  const sel = selectionOf(session);
  const leaf = new Map<string, MenuItem>(LEAVES.map((r) => {
    const base = { id: r.id, label: r.label, icon: r.icon };
    if (repeating && !IN_REPEAT.has(r.id)) return [r.id, { ...base, enabled: false, why: "apply or cancel the repeat that is open first" }];
    if (r.id === "motion:play") { const body = sel.find((x) => sc.parts[x]?.kind === "body"); const m = body ? startPlain(sc, body, "turn") : null; return [r.id, { ...base, enabled: !!m?.ok, why: m?.ok ? null : "select a body on a pin or a rod (the first body of a coaxial mate)" }]; }
    if (r.id === "motion:pivot") { const has = sel.some((x) => { const p = sc.parts[x]; return p?.kind === "body" || (p?.kind === "plane" && p.origin === "body" && !!(p.curved || p.round || p.rounded)); }); return [r.id, { ...base, enabled: has, why: has ? null : "select a body (and a round face of it for the axis), or open Rotate on a body and place the pivot first" }]; }
    if (r.id === "motion:align") return [r.id, { ...base, enabled: true, why: null }]; // (it asks for its two clicks itself, or shows the rows of the bodies selected, `select.ts` `startAlign`)
    if (r.id === "motion:glue") { const n = sel.filter((x) => sc.parts[x]?.kind === "body").length; return [r.id, { ...base, enabled: n >= 2, why: n >= 2 ? null : "select two bodies or more to glue together" }]; }
    if (r.id === "motion:unglue") { const has = sel.some((x) => { const b = sc.parts[x]; return b?.kind === "body" && !!b.id && !!glueOf(sc, b.id); }); return [r.id, { ...base, enabled: has, why: has ? null : "select a glued body" }]; }
    if (r.id === "motion:unpivot") { const has = sel.some((x) => !!pivotOfBody(sc, x)); return [r.id, { ...base, enabled: has, why: has ? null : "select a body that was made to turn" }]; }
    if (r.id === MATES_ID) { const any = sc.relations.some((x) => x.kind === "mate"); return [r.id, { ...base, enabled: any, why: any ? null : "no mates yet: a constraint between parts of two bodies (Constraints), or the lock of an alignment, makes one" }]; }
    if (r.id === ISOLATE_ID) { const on = !!view.isolated, why = on ? null : whyNoIsolate(sc, !sel.length && over && sc.parts[over]?.origin === "body" ? [over] : sel) /* (nothing selected: the body the right click was on, as the item then takes it, `view-13`, `in_4151`) */; return [r.id, { ...base, label: on ? "Exit isolate" : "Isolate", enabled: !why, why }]; }
    if (r.id === EXPLODE_ID) { const on = !!view.exploded, why = on ? null : whyNoExplode(sc); return [r.id, { ...base, label: on ? "Assembled view" : "Exploded view", enabled: !why, why }]; }
    if (r.id === INSERT_ID) return [r.id, { ...base, enabled: true, why: null }]; // (it asks for the file, and then for the click, itself)
    if (r.id === SCREW_ID) { const q = screwAndHole(sc, sel); return [r.id, { ...base, enabled: q.ok, why: q.ok ? null : q.why }]; }
    if (r.id === "motion:link") { const n = sel.filter((x) => sc.parts[x]?.kind === "body").length; return [r.id, { ...base, enabled: n === 2, why: n === 2 ? null : "select two bodies that each turn on a pin or slide on a rod" }]; }
    if (r.id === "cam:follow") { const has = sel.some((x) => sc.parts[x]?.kind === "body" && !!gearOfBody(sc, x)?.spec.cam); return [r.id, { ...base, enabled: has, why: has ? null : "select a cam with its body, then the rod that rides it" }]; }
    if (r.id === "cam:edit") { const has = sel.some((x) => !!gearOfPart(sc, x)?.spec.cam); return [r.id, { ...base, enabled: has, why: has ? null : "select a cam" }]; }
    if (r.id === "gear:helix") { // (the helix is a number of a plain gear, `in_693`)
      const rec = sel.map((x) => gearOfSelection(sc, x)).find((g) => !!g);
      const why = !rec ? "select a gear" : !canHelix(rec.spec) ? "a helix goes on a plain gear (not yet a pulley, sprocket, clock gear or worm)" : null;
      return [r.id, { ...base, enabled: !why, why }];
    }
    if (r.id === "gear:edit" || r.id === "gear:mesh" || r.id === "gear:meshrack" || r.id === "gear:meshring") { const has = sel.some((x) => !!gearOfSelection(sc, x) || (r.id === "gear:edit" && !!planetaryOfPart(sc, x))); return [r.id, { ...base, enabled: has, why: has ? null : "select a gear" }]; }
    if (r.id === "repeat:independent") { const why = whyNoIndependent(session, selectionOf(session)); return [r.id, { ...base, enabled: !why, why }]; }
    if (r.id === "tool:sculpt" || r.id === "tool:cage" || r.id === "tool:slash" || r.id === "tool:molding" || r.id === "tool:deform" || r.id === "tool:meshdetail") { const has = Object.values(sc.parts).some((p) => p.kind === "body"); return [r.id, { ...base, enabled: has, why: has ? null : "make or import a body first" }]; }
    if (r.id === "tool:connect") return [r.id, { ...base, enabled: true, why: null }]; // (it opens a window that says what to select, `dec_connect_tool`)
    if (r.id === REPAIR_ID) { const q = repairTarget(sc, sel); return [r.id, { ...base, enabled: q.ok, why: q.ok ? null : q.why }]; }
    if (r.id === MESHCAD_ID) { const q = meshCadTarget(sc, sel); return [r.id, { ...base, enabled: q.ok, why: q.ok ? null : q.why }]; }
    if (r.id === "tool:paint") { const q = sculptTarget(sc, sel); return [r.id, { ...base, enabled: q.ok, why: q.ok ? null : q.why }]; } // (chosen with no body selected, it waits for one and then opens)
    if (r.id === "tool:carve") { const q = carveFaces(sc, sel); return [r.id, { ...base, enabled: q.ok, why: q.ok ? null : q.why }]; }
    if (r.id === "repeat:path") { const why = whyNoPathRepeat(session); return [r.id, { ...base, enabled: !why, why }]; }
    if (r.id === "keyway:key") { const rec = sel.map((x) => keywayOf(sc, x)).find((k) => !!k), why = !rec ? "select a keyed hole or a keyed shaft" : rec.nums.kind !== 0 ? "only a keyway takes a key" : null; return [r.id, { ...base, enabled: !why, why }]; }
    if (r.id === "keyway:meshshaft" || r.id === "keyway:meshbore") { const role = r.id === "keyway:meshshaft" ? "hole" : "shaft", has = sel.some((x) => keywayOf(sc, x)?.role === role); return [r.id, { ...base, enabled: has, why: has ? null : role === "hole" ? "select a keyed bore" : "select a keyed shaft" }]; }
    if (r.id.startsWith("model:")) return [r.id, { ...base, enabled: true, why: null }]; // (a dialog for the numbers, `dec_gear_models`)
    if (r.id === "tool:project") return [r.id, { ...base, enabled: true, why: null }]; // (it says itself that it needs an open sketch, and then what to click, `dec_feature_project_edges`)
    if (r.id === TEXT_ID) return [r.id, { ...base, enabled: true, why: null }]; // (it asks for the words itself, and then for the click, `dec_feature_text`)
    if (r.id === "fit:tool") return [r.id, { ...base, enabled: true, why: null }]; // (a list: it says itself to select a face)
    if (r.id === "tool:fasteners") return [r.id, { ...base, enabled: true, why: null }]; // (it opens a panel that says what to select, `dec_parts_tool`)
    if (r.tool) return [r.id, { ...base, enabled: true, why: null }];
    if (r.select === "similar") { const q = similarTo(sc, sel); return [r.id, { ...base, enabled: q.ok, why: q.ok ? null : q.why }]; }
    if (r.select === "surface") { const q = similarTo(sc, sel, ["surface"]); const face = sel.length > 0 && sel.every((x) => sc.parts[x]?.kind === "plane" && sc.parts[x]?.origin === "body"); return [r.id, { ...base, enabled: q.ok && face, why: q.ok && face ? null : q.ok ? "select a face of the body first" : q.why }]; }
    if (r.select === "combine") { const why = whyNoBoolean(session); return [r.id, { ...base, enabled: !why, why }]; } // (every boolean can be chosen whenever the model has two bodies: Add and Intersect take all of them unless some are selected, Subtract asks which cut and which are cut, `in_1337`)
    if (r.select === "hard") {
      const bodies = sel.filter((x) => sc.parts[x]?.kind === "body" && !!(sc.parts[x] as { id?: string }).id);
      const every = bodies.length > 0 && bodies.every((x) => isHard(sc, x));
      return [r.id, { ...base, label: every ? "Stop colliding" : "Collide", enabled: bodies.length > 0, why: bodies.length ? null : "select a body" }];
    }
    if (r.select === "fixed") {
      const bodies = sel.filter((x) => sc.parts[x]?.kind === "body" && !!(sc.parts[x] as { id?: string }).id);
      const every = bodies.length > 0 && bodies.every((x) => isFixed(sc, x));
      return [r.id, { ...base, label: every ? "Free body" : "Fixed body", enabled: bodies.length > 0, why: bodies.length ? null : "select a body" }];
    }
    if (r.select === "drag") return [r.id, { ...base, label: view.dragSelect ? "Stop select tool" : "Select tool", enabled: true, why: null }];
    if (r.select === "bodies") { const any = Object.values(sc.parts).some((q) => q.kind === "body"); return [r.id, { ...base, enabled: any, why: any ? null : "no bodies yet" }]; }
    if (r.select === "paste") return [r.id, { ...base, enabled: !!view.clip, why: view.clip ? null : "nothing is copied: select something and press Ctrl+C" }];
    if (r.select === "faces" || r.select === "edges" || r.select === "vertices") return [r.id, { ...base, enabled: true, why: null }];
    if (r.select) { const why = r.select === "group" ? whyNotGroup(session) : whyNotUngroup(session); return [r.id, { ...base, enabled: !why, why }]; }
    const st = startOp(sc, sel, r.op!, null, r.op === "linear" || r.op === "circular" || r.op === "mirror" ? { row: null } : null); // (a Repeat tool is asked as it will be begun: on a face of a feature it repeats that feature, `dec_feature_feature_repeat`)
    return [r.id, { ...base, enabled: true, why: st.ok ? null : st.why, ...(st.ok ? {} : { picks: true as const }) }]; // (not selected yet: it can be chosen and waits for what to click, `in_464`)
  }));
  const build = (i: string | Group): MenuItem => (typeof i === "string" ? leaf.get(i)! : category(i.id, i.label, i.icon, i.items.map(build)));
  const acts = actionsFor(sc, sel);
  // every constraint and mate once, in one flat list by what a person means (`in_975`): Parallel is two lines or two faces; the ring never changes shape with the selection; an entry that nothing selected fits is dimmed and says what to select (`in_666`)
  const live = acts.filter((a) => a.group === "relation");
  const bodiesSel = sel.filter((x) => sc.parts[x]?.kind === "body" && !!(sc.parts[x] as { id?: string }).id);
  const entries: MenuItem[] = CONSTRAINT_ENTRIES.map((e): MenuItem => {
    const a = resolveEntry(e, live);
    if (e.id === "c:fixed" && bodiesSel.length) return { id: e.id, label: bodiesSel.every((x) => isFixed(sc, x)) ? "Free" : e.label, icon: e.icon, enabled: true, why: null }; // (Fix on a body: it stays where it is, `in_2108`: there is no other "fixed body" button)
    const refused = a ? null : acts.find((x) => e.of.includes(x.id) && x.group === "relation" && !x.enabled && !!x.why); // (the selection is the right kind and the constraint cannot be made: its own reason, not "select ... first", `constraints-08`, `in_2590`)
    if (!a && !refused && eachAlone(sc, sel, e)) return { id: e.id, label: e.label, icon: e.icon, enabled: true, why: null }; // (several lines selected: Horizontal, Vertical or Fix is made on each; it said "select a line ... first" with three lines selected, `in_2689`, `onshape-hv-multiselect-refused-with-wrong-prompt`)
    return { id: e.id, label: e.label, icon: e.icon, enabled: !!a, why: a ? null : refused?.why ?? `select ${e.what} first` };
  });
  const groups: MenuItem[] = [...entries, leaf.get("body:hard")!];
  // one button for a thing and its undoing (`in_2110`): Pivot is Stop turning when a body that turns is selected, Glue is Unglue when a glued body is
  const pivoted = sel.some((x) => !!pivotOfBody(sc, x)), glued = sel.some((x) => { const b = sc.parts[x]; return b?.kind === "body" && !!b.id && !!glueOf(sc, b.id); });
  const toggled = (i: string | Group): boolean => i === "motion:pivot" ? !pivoted : i === "motion:unpivot" ? pivoted : i === "motion:glue" ? !glued : i === "motion:unglue" ? glued : true;
  const del = acts.find((a) => a.id === "delete");
  const overDel = over && !sel.length ? actionsFor(sc, [over]).find((a) => a.id === "delete") : undefined; // (nothing selected: what the right click was on)
  const clicked = over ? planeOf(lookup(sc), over) : null; // (the surface the right click was on: a face, a sketch's plane, a world plane; a sketch tool chosen from the ring turns to it when the selection does not say which plane)
  const items: MenuItem[] = [
    ...CATEGORIES.slice(0, 1).map((c) => category(c.id, c.label, c.icon, c.items.filter(toggled).map(build))),
    category("constraints", "Constraints", "constraint", groups), // (a hard body is a constraint on every body that meets it, `in_490`; the constraints are one flat list, `in_969`)
    ...CATEGORIES.slice(1).map((c) => category(c.id, c.label, c.icon, c.items.filter(toggled).map(build))),
    // the View ring (`in_2122`): every way of looking is here and none is in the ⋯ list (cross section, look straight at, wireframe, hide, all constraints, tape measure; show cuts, the detailed display and the axes are on the Settings page, the groups a list of History)
    category("view", "View", "eye", [
      { id: "view:eye", label: "Cross section", icon: "section", enabled: true, why: null },
      { id: "normalTo", label: "Normal to", icon: "normalTo", enabled: true, why: null },
      { id: "view:light", label: "Light and quality", icon: "sun", enabled: true, why: null }, // (the light and the picture quality, `dec_look_controls`)
      { id: "view:wireframe", label: view.wireframe ? "Solid" : "Wireframe", icon: "wireframe", enabled: true, why: null },
      { id: "view:triangles", label: view.triangles ? "Hide triangles" : "Mesh triangles", icon: "triangles", enabled: true, why: null },
      category("colour", "Colour", "palette", [
        ...BODY_COLOURS.map((c) => ({ id: `colour:${c.id}`, label: c.label, icon: `c:${c.hex ?? "#" + HEX_USUAL}`, enabled: true, why: null })),
        // an own colour: with none made yet the chooser opens at once; with some, a ring of the latest and the button for a new one (`in_3040`)
        settings.colours.recent.length
          ? category("colour:own", "Own colour", "c:rainbow", [...settings.colours.recent.map((h) => ({ id: `colour:${h.slice(1)}`, label: h, icon: `c:${h}`, enabled: true, why: null })), { id: "colour:custom", label: "New colour", icon: "plus", enabled: true, why: null }])
          : { id: "colour:custom", label: "Own colour", icon: "c:rainbow", enabled: true, why: null },
        { id: "look:card", label: "Matte or gloss", icon: "palette" , enabled: true, why: null },
        category("glass", "Glass", "glass", [
          { id: "glass:tint", label: "Tinted glass", icon: "glassTint", enabled: true, why: null }, { id: "glass:clear", label: "Clear glass", icon: "glass", enabled: true, why: null }, { id: "glass:off", label: "Solid again", icon: "cube", enabled: true, why: null },
        ]),
      ]), // (a body's own colour or glass, `dec_body_colours`, `in_3036`, `in_3040`)
      { id: "view:hide", label: "Hide body", icon: "eyeOff", enabled: true, why: null },
      build(ISOLATE_ID), build(EXPLODE_ID), // (both are ways of looking, `in_3093`: they were in Move)
      ...(sceneOf(session).hiddenBodies?.length ? [{ id: "view:showhidden", label: "Show hidden", icon: "eye", enabled: true, why: null }] : []), // (a hidden body leaves no trace: the way back is here, `bodies-15`)
      { id: "view:constraints", label: view.constraints ? "Hide constraints" : "All constraints", icon: "constraint", enabled: true, why: null },
      { id: "tape:measure", label: "Tape measure", icon: "tape", enabled: true, why: null },
    ]),
    // delete: one item with no list under it, that deletes what is selected, or the thing the right click was on when nothing is (`in_1281`); undo and redo are in the ⋯ list
    { id: "delete", label: "Delete", icon: "trash", enabled: !!del?.enabled || (!sel.length && !!overDel?.enabled), why: del?.why ?? (view.touch ? "select something to delete" : "select something to delete, or right click on it") },
  ];
  return { x, y, items, plane: clicked ? clicked.ref : null, over: over ?? null };
}

/** Only parts of the world are under the pointer and none of them is a plane: the origin. The plane drawn on there is the world plane that is on (`in_2689`, `f360-origin-first-corner-refused`: with a tool on, a click on the origin in the 3D view answered "click on a surface to draw on", the origin's dot letting the click through and the infinite planes being found only where nothing else is). */
const onOrigin = (sc: Scene, refs: readonly Ref[], world: AppState["world"]): Ref | null => (refs.length && refs.every((r) => sc.parts[r]?.origin === "world") ? worldRef(world) : null);
/** The first of these parts that has a plane (a surface a figure can be drawn on). */
function drawingPlane(sc: Scene, refs: readonly Ref[]): Ref | null {
  const get = lookup(sc);
  for (const r of refs) {
    const pl = planeOf(get, r);
    if (pl) return pl.ref;
  }
  return null;
}

/** What is said when the axes a drag is held to are chosen (`in_652`, `in_1181`): the same words for the orb and for a plane that is moved. */
function heldWords(held: readonly number[], what: string): string {
  return held.length === 0 || held.length === 3 ? `${what} moves freely` : held.length === 1 ? `${what} moves along ${"XYZ"[held[0]!]} only` : `${what} moves in the ${held.map((a) => "XYZ"[a]).join("")} plane only`;
}

/** Where a click puts the mover's sphere (`in_416`): on a vertex, at the point of the edge or the face that was clicked; for a move the mover goes where the body's own moving has not yet taken it, so the offset so far is taken out. */
function moverPlace(sc: Scene, c: { ref: Ref; kind: string; score: number } | undefined, pv: ReturnType<ReturnType<typeof projector>["view"]>, op: Op): Vec3 | null {
  const p = c ? sc.parts[c.ref] : undefined;
  if (!c || !p) return null;
  let at: Vec3 | null = null;
  if (p.kind === "corner") at = p.at;
  else if (p.kind === "line") { const sg = segmentOf(lookup(sc), p.ref); at = sg ? [(sg[0][0] + sg[1][0]) / 2, (sg[0][1] + sg[1][1]) / 2, (sg[0][2] + sg[1][2]) / 2] : null; }
  else if (p.kind === "axis") at = add(p.at, scale(p.dir, dot(sub(op.origin ?? op.pivot ?? p.at, p.at), p.dir))); // (a world axis: the orb goes on it, level with the figure, `in_2684`)
  else if (p.kind === "circle") at = circleOf(lookup(sc), p.ref)?.center ?? null;
  else if (p.kind === "plane" && p.origin !== "body" && op.pivot) { // (a plane that is not a face of the body, a world plane or a sheet: the orb goes into it, where it was across it, `in_652`)
    const n = normalOfPlane(p);
    const off = dot(sub(op.pivot, p.at), n);
    at = [op.pivot[0] - n[0] * off, op.pivot[1] - n[1] * off, op.pivot[2] - n[2] * off];
  } else at = (op.kind === "scale" && p.kind === "plane" && p.origin === "body" ? faceMiddle(sc, p.ref) : null) ?? surfacePoint(pv, c.score); // (a scale is about the middle of the face clicked, a point that can be found again, not about wherever the click fell on it, `in_2705` point 8)
  return at && op.kind === "move" ? sub(at, moveOffset(sc, op)) : at;
}

/** The axes the mover takes from what it is put on (`in_417`): on a flat face Z is the face's outward normal, on a straight edge X runs along it; a vertex or a round leaves them as they are. */
function moverTurned(sc: Scene, c: { ref: Ref } | undefined): [Vec3, Vec3, Vec3] | null {
  const p = c ? sc.parts[c.ref] : undefined;
  if (!p) return null;
  const perp = (a: Vec3): [Vec3, Vec3] => { const u = normalize(cross(Math.abs(a[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], a)); return [u, cross(a, u)]; };
  if (p.kind === "axis") { const x = normalize(p.dir); const [u, v] = perp(x); return [x, u, v]; } // (the turn is about the world axis)
  if (p.kind === "plane" && p.origin === "body") return surfaceAxes(sc, p);
  if (p.kind === "line" && !p.circle && !p.mid) {
    const sg = segmentOf(lookup(sc), p.ref);
    if (!sg) return null;
    const x = normalize(sub(sg[1], sg[0]));
    const [u, v] = perp(x);
    return [x, u, v];
  }
  return null;
}

/** A rim made of two half circles is one edge to the person: picking a half picks both, letting go of one lets go of both. */
function withTwins(sc: Scene, before: readonly Ref[], now: readonly Ref[], shift = false): Ref[] {
  const twinOf = (r: Ref): Ref | undefined => { const p = sc.parts[r]; return p?.kind === "line" ? p.twin : undefined; };
  const out = [...now];
  for (const r of before) {
    const t = twinOf(r);
    if (!now.includes(r) && t && (shift || !now.includes(t))) { // (a half let go lets go of its twin; but not when the twin is what was clicked, without Shift: clicked again, one half is under the click and the other is not, and the other's going took this one with it, leaving half the rim, `in_2898`)
      const k = out.indexOf(t);
      if (k >= 0) out.splice(k, 1);
    }
  }
  for (const r of [...out]) { const t = twinOf(r); if (t && !out.includes(t) && t in sc.parts && !(shift && before.includes(t) && !now.includes(t))) out.splice(out.indexOf(r) + 1, 0, t); }
  return out;
}

/** The little pane under the pointer, unless something of the drawing or the body is there too (a sketch near the origin is not blocked by the panes beside the axes). */
function paneUnder(s: AppState, x: number, y: number, env: Env): ReturnType<typeof paneAt> {
  const pane = paneAt(s.cam, env.w, env.h, x, y, s.worldHidden);
  if (!pane) return null;
  const sc = sceneOf(s.session);
  const there = candidatesAt(sc, projector(s.cam, env.w, env.h).view(x, y), pickOpts(s));
  // the pane gives way to the body and to a point or a line of a drawing right at the pointer, but not to the fill of a figure drawn over it: that stays selectable by its edges (`in_433`)
  return there.some((c) => { const p = sc.parts[c.ref]; return !!p && p.origin !== "world" && (p.origin === "body" || p.kind === "corner" || p.kind === "line" || p.kind === "circle"); }) ? null : pane;
}

const PANE_BUTTON: Record<WorldName, "X" | "Y" | "Z"> = { YZ: "X", XZ: "Y", XY: "Z" }; // (the button that looks at a plane: X at the plane across it)
const isWorldPlane = (sc: Scene, r: Ref): boolean => { const p = sc.parts[r]; return !!p && p.origin === "world" && p.kind === "plane"; };

export function doHover(s: AppState, i: Extract<Intent, { type: "hover" }>, env: Env): AppState {
  if (s.tool?.kind === "solid" && s.tool.points.length > 1) { const h = heightAt(s, i.x, i.y, env); return h === null ? s : { ...s, tool: { ...s.tool, solid: { ...s.tool.solid!, h } } }; } // (the height of a solid follows the pointer, `dec_solids`)
  const sc = pickedScene(s); // (what is seen: with nothing in hand, the model with its clearances)
  const pv = projector(s.cam, env.w, env.h).view(i.x, i.y);
  // a little pane of another world plane under the pointer lights up and takes the pointer: nothing else is hovered through it (`in_190`)
  const pane = !s.tool && !s.op && !s.drag ? paneUnder(s, i.x, i.y, env) : null;
  if (pane) return { ...withSession(s, hoverOn(s.session, undefined)), hoverPoint: null, paneHover: pane };
  // an operation that is waiting for what to click lights only what it can use (`in_465`)
  const c = candidatesAt(sc, pv, pickOpts(s)).find((k) => !s.picking || canPickFor(sc, s.picking.kind, k.ref));
  const point = c && c.rank === 2 ? surfacePoint(pv, c.score) : null;
  let next: AppState = { ...withSession(s, hoverOn(s.session, c?.ref)), hoverPoint: point, paneHover: null };
  if (s.tool?.plane) {
    const pl = sc.parts[s.tool.plane];
    const raw0 = pl && pl.kind === "plane" ? snapOnPlane(sc, pv, pl) : null;
    // the centre of a circle being drawn at the centre of a circular edge of the body: it goes there and will be concentric with it (`in_308`)
    const anc = raw0 && pl && pl.kind === "plane" && s.tool.kind === "circle" && !s.tool.points.length ? anchorCentreAt(sc, pl, pv) : null;
    const raw = anc?.at ?? raw0;
    const h = raw && pl && pl.kind === "plane" ? hintFor(sc, s.tool, pl, pv, raw) : null; // (the end of a line, an end of an arc, the bow of an arc: each takes a constraint it is close to)
    // a circle's centre on another circle's centre: it will be made concentric
    const about = raw && pl && pl.kind === "plane" && s.tool.kind === "circle" && !s.tool.points.length ? circleCentredAt(sc, pl, raw) : (s.tool.concentric ?? null);
    const hints: Hint[] = anc || (about && !h?.hints.length) ? [{ kind: "concentric", ref: (anc?.ref ?? about)! }] : h ? h.hints : []; // (the centre of a circle's edge the pointer is at wins: the cursor is there, `in_921`)
    if (raw && s.tool.kind === "text") next = { ...next, tool: { ...s.tool, cursor: raw, hints: [] } }; // (the text is shown where a click would start it, `dec_feature_text`)
    else if (raw && !s.tool.sized) next = { ...next, tool: { ...s.tool, cursor: h ? h.at : raw, hints } }; // (a gear whose size a click has set keeps it, `in_688`)
  }
  // trim: the part of the line or circle under the pointer that a click would cut off
  // (and the line or circle itself is not lit as a whole: only the part that would go is, in the selected teal, and nothing at all where nothing crosses; `in_206`)
  if (s.tool?.kind === "trim") next = { ...withSession(next, hoverOn(next.session, undefined)), hoverPoint: null, tool: { ...s.tool, trimming: trimUnder(s, sc, pv) } };
  // a circle tool still armed (no plane yet): where the centre would go, and whether it is on another circle's centre; a line or an arc: whether its first end would be on a line or a circle
  if (s.tool && !s.tool.plane && (s.tool.kind === "circle" || s.tool.kind === "polygon" || s.tool.kind === "arc" || s.tool.kind === "line" || s.tool.kind === "rect" || s.tool.kind === "gear" || s.tool.kind === "cam" || s.tool.kind === "model" || s.tool.kind === "text")) {
    const under = candidatesAt(sc, pv, pickOpts(s)).map((k) => k.ref);
    const planeRef = selectedSurface(sc, selectionOf(s.session)) ?? drawingPlane(sc, under) ?? drawingPlane(sc, selectionOf(s.session)) ?? onOrigin(sc, under, s.world);
    const pl = planeRef ? (lookup(sc)(planeRef) as Plane) : null;
    const at = pl ? snapOnPlane(sc, pv, pl) : null;
    const lined = at && pl ? guidesOf(sc, pl, at) : []; // (the pointer lines up with a corner: it is shown, and the click takes it, `in_381`)
    if (s.tool.kind === "text" && s.tool.text) { // (the letters as they would stand, on the surface under the pointer; none over a round face, which a click refuses)
      const flat = !!at && !!pl && !roundFaceFirst(sc, under);
      const { over: _was, ...words } = s.tool.text;
      next = { ...next, tool: { ...s.tool, guides: flat ? lined : [], hints: [], cursor: flat ? at : null, text: flat ? { ...words, over: pl!.ref } : words } };
    } else if (s.tool.kind === "rect") {
      const h = at && pl ? pointHint(sc, pl, pv, at) : null;
      next = { ...next, tool: { ...s.tool, guides: lined, hints: h?.hints ?? [], cursor: h?.hints.length ? h.at : s.tool.held || lined.length ? at : null } };
    } else if (s.tool.kind !== "circle") {
      const h = at && pl ? pointHint(sc, pl, pv, at) : null;
      next = { ...next, tool: { ...s.tool, guides: lined, hints: h?.hints ?? [], cursor: h?.hints.length ? h.at : s.tool.held || lined.length ? at : null } }; // (a finger holds the cursor where it is aimed, `in_286`)
    } else {
      const anc = at && pl ? anchorCentreAt(sc, pl, pv) : null;
      const about = anc?.ref ?? (at && pl ? circleCentredAt(sc, pl, at) : null);
      const h = !about && at && pl ? pointHint(sc, pl, pv, at) : null; // (a circle's centre on another circle's edge or on a line, `in_294`)
      const hs: Hint[] = about ? [{ kind: "concentric", ref: about }] : h?.hints ?? [];
      next = { ...next, tool: { ...s.tool, guides: pl ? mergeGuides([...(anc && pl ? guidesOf(sc, pl, anc.at) : lined), ...concentricGuides(sc, pl, hs)]) : lined, /* (the cursor is shown at the round's centre, so the guides are the ones of that place, not of another snap near the pointer) */ hints: hs, cursor: anc ? anc.at : about ? at : h?.hints.length ? h.at : s.tool.held ? at : null } }; // (the dashed guides across the circle it would be concentric with, `in_921`)
    }
  }
  return doGizmoHover(next, i.x, i.y, env);
}

/**
 * The click of the Text tool (`dec_feature_text`): the text starts there, on the plane of the open sketch, else on the flat surface under the click (a face of a body gets its sketch plane, as any drawing on a
 * face does). The first thing under the click being a round face is refused in words: the text is not put on the plane behind it. The letters are left selected, ready for Push pull, and the tool is put away.
 */
function clickWithText(base: AppState, t: Tool, text: NonNullable<Tool["text"]>, pv: ReturnType<ReturnType<typeof projector>["view"]>, refs: Ref[]): AppState {
  const sess = base.session, sc = sceneOf(sess);
  const say = (message: string): AppState => ({ ...base, session: { ...sess, message } });
  const open = t.plane ?? sketchPlaneOf(base)?.ref ?? null;
  if (!open && roundFaceFirst(sc, refs)) return say(TEXT_WORDS.round);
  const planeRef = open ?? selectedSurface(sc, selectionOf(sess)) ?? drawingPlane(sc, refs) ?? drawingPlane(sc, selectionOf(sess)) ?? onOrigin(sc, refs, base.world);
  const pl = planeRef ? sc.parts[planeRef] : undefined;
  const at = pl?.kind === "plane" ? snapOnPlane(sc, pv, pl) : null;
  if (pl?.kind !== "plane" || !at) return say(TEXT_WORDS.noSurface);
  if (roundFaceFirst(sc, [pl.ref])) return say(TEXT_WORDS.round);
  const { plane, command } = planeForDrawing(sc, pl.ref);
  // (refused is told by the history being the one it was: `run` gives a message with a change it kept too, and that change stays, `textRefused`)
  const session = command ? run(sess, command) : sess;
  if (command && textRefused(sess, session)) return say(session.message ?? TEXT_WORDS.noSurface);
  const made = textPlaced(sceneOf(session), text, plane, at);
  if ("why" in made) return say(made.why);
  const next = run(session, made.command, made.watch ? { watchAll: true } : {});
  if (textRefused(session, next)) return say(next.message ?? TEXT_WORDS.refused); // (refused: the tool waits on, and the plane that was made for it is not kept)
  return { ...base, session: textKept(next, made.select, made.said), tool: null, resume: null }; // (kept: what `run` said of it, a step that cannot be made now, a constraint that holds nothing, is what is shown)
}

/** The constraint the pointer is close to for the tool being drawn with: the end of a line, an end of an arc, or the bow of an arc (a height typed in is not moved by one). */
function hintFor(sc: Scene, t: Tool, pl: Plane, pv: ReturnType<ReturnType<typeof projector>["view"]>, raw: Vec3): { at: Vec3; hints: Hint[] } | null {
  if (t.kind === "trim" || t.kind === "construction") return null;
  if (!t.points.length) return pointHint(sc, pl, pv, raw); // (a first point of any figure: on a line or a circle, `in_294`: a circle's centre and a rectangle's corner are points like a line's end)
  if (t.kind === "line") return lineHint(sc, pl, t.points[0]!, pv, raw);
  if (t.kind === "spline") return pointHint(sc, pl, pv, raw); // (each point of a spline can be on a corner or a line already drawn)
  if (t.kind === "rect") return pointHint(sc, pl, pv, raw); // (the opposite corner)
  if (t.kind === "polygon") return polygonHint(sc, pl, t.points[0]!, pv, raw, polygonSides(t), t.typed[0] !== ""); // (an edge level, upright, along or square to a line, or in line with a point; else the corner as a line's end is, `in_1285`, `in_3536`)
  if (t.kind === "gear" || t.kind === "cam" || t.kind === "model") return null; // (the size: the pointer's distance from the centre, or the numbers typed)
  if (t.kind === "circle") return t.typed[0] === "" ? circleRadiusHint(sc, pl, t.points[0]!, pv, raw) : null; // (the size: a number, or a point on the edge that touches another circle, `in_296`)
  if (t.points.length < 2) return arcEndHint(sc, pl, t.points[0]!, pv, raw); // (an arc's other end: level or upright with the first, `in_381`)
  return t.typed[0] === "" ? arcBulgeHint(sc, pl, t.points[0]!, t.points[1]!, raw) : null;
}

/** The line or circle of the drawing under the pointer and what trimming it there would take off, if anything crosses it. */
function trimUnder(s: AppState, sc: Scene, pv: ReturnType<ReturnType<typeof projector>["view"]>, lineTol: number = settings.pick.linePx): { ref: Ref; span: Vec3[]; command: Command } | undefined {
  const cand = candidatesAt(sc, pv, { pointTol: 0, lineTol }).find((c) => (c.kind === "line" || c.kind === "circle") && sc.parts[c.ref]?.origin === "drawn" && !foreignPart(s, sc, c.ref)); // (another sketch's lines are not cut from this one, `in_2816`)
  const part = cand ? sc.parts[cand.ref] : undefined;
  const pl = part?.plane ? sc.parts[part.plane] : undefined;
  if (!cand || !pl || pl.kind !== "plane") return undefined;
  const at = pointOnPlane(pv, pl);
  const plan = at ? trimAt(sc, cand.ref, at) : null;
  return plan ? { ref: cand.ref, span: plan.span, command: plan.command } : undefined;
}

/**
 * A tap while a sketch tool is on, for a finger (`in_286`, `in_288`): it has no hover, so a figure starts as soon as it is tapped (the first point is set right there) and the next point is already held, a little way off,
 * to be moved with its drag icon (its hints are the hover's) while the first has an icon of its own; a tap anywhere then sets the point held where it is. When that finished the figure it is made and the tool stays in hand for the next (an arc goes on to its bow first; `in_2812`). The trim tool has one step: a tap is a click.
 */
export function doTapAim(s: AppState, i: Extract<Intent, { type: "tapAim" }>, env: Env): AppState {
  if (!s.tool) return doClick(s, { type: "click", x: i.x, y: i.y, count: 1, shift: false }, env);
  if (s.tool.kind === "construction") return doClick(s, { type: "click", x: i.x, y: i.y, count: 1, shift: false }, env); // (a tap on a curve switches it)
  if (s.tool.kind === "trim") {
    // a tap is a click, as with a mouse: it cuts where a part can be cut off, and in free space it only says so; the scissors stay in hand until the bar's check or x or a long press (`in_2812`, taking back `in_292`)
    return doClick(s, { type: "click", x: i.x, y: i.y, count: 1, shift: false, finger: true }, env);
  }
  if (!s.tool.held || !s.tool.cursor) return holdNext(doClick({ ...s, tool: { ...s.tool, held: undefined } }, { type: "click", x: i.x, y: i.y, count: 1, shift: false }, env), env); // (the first point is set where the tap is)
  const at = projector(s.cam, env.w, env.h).project(s.tool.cursor); // (the point held is set where it is)
  return holdNext(doClick({ ...s, tool: { ...s.tool, held: undefined } }, { type: "click", x: at[0], y: at[1], count: 1, shift: false }, env), env);
}

/** After a point is set: the next is held a little way off where the tap can be seen and reached (up and to the right of the last point, so a rectangle or a circle shows at once; an arc's bow, to one side of its chord), unless the figure is made. */
function holdNext(s: AppState, env: Env): AppState {
  const t = s.tool;
  if (!t || !t.points.length) return s; // (the figure is made, or the first tap did not start one: the tool stays in hand, armed again for the next figure, as with a mouse; `in_2812`, taking back `in_289`)
  const pr = projector(s.cam, env.w, env.h);
  const last = pr.project(t.points[t.points.length - 1]!);
  let target: [number, number] = [last[0] + 90, last[1] - 70];
  if (t.kind === "arc" && t.points.length >= 2) {
    const [a, b] = [pr.project(t.points[0]!), pr.project(t.points[1]!)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    target = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / len) * 50, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / len) * 50];
  }
  const [x, y] = [Math.max(40, Math.min(env.w - 40, target[0])), Math.max(90, Math.min(env.h - 90, target[1]))];
  const held = doHover({ ...s, tool: { ...t, held: true } }, { type: "hover", x, y }, env);
  return held.tool?.cursor ? held : { ...held, tool: { ...held.tool!, held: undefined } };
}

/** A finger drags the icon of a point already placed (`in_288`): the point goes where the icon is, with the hints a hover gives it (on a line, on a circle, tangent). */
export function doMovePoint(s: AppState, i: Extract<Intent, { type: "movePoint" }>, env: Env): AppState {
  const t = s.tool;
  const sc = sceneOf(s.session);
  const pl = t?.plane ? sc.parts[t.plane] : null;
  if (!t || pl?.kind !== "plane" || i.index < 0 || i.index >= t.points.length) return s;
  const pv = projector(s.cam, env.w, env.h).view(i.x, i.y);
  const raw = snapOnPlane(sc, pv, pl);
  if (!raw) return s;
  const whole0 = t.kind === "circle" && i.index === 0 && !!t.cursor;
  // the centre of a circle that is moved whole: where its edge would touch another circle it takes that place and says tangent (`in_300`)
  const touching = whole0 ? tangentCentre(sc, pl, dist(t.points[0]!, t.cursor!), raw, nearTolMm(s.cam)) : null;
  const h = touching ? { at: touching.at, hints: [{ kind: "tangent", ref: touching.ref } as Hint] } : pointHint(sc, pl, pv, raw); // (any point of any figure, `in_294`)
  const at = h?.hints.length ? h.at : raw;
  const by: Vec3 = [at[0] - t.points[i.index]![0], at[1] - t.points[i.index]![1], at[2] - t.points[i.index]![2]];
  // a circle has its size set by the held point (its icon) and the centre's icon moves the whole circle at that size; so has an arc once its bow is held: its ends' icons move the whole curve (`in_289`)
  const whole = (t.kind === "circle" && i.index === 0) || (t.kind === "arc" && t.points.length >= 2 && !!t.cursor);
  const shift = (p: Vec3): Vec3 => [p[0] + by[0], p[1] + by[1], p[2] + by[2]];
  const points = t.points.map((p, k) => (whole ? shift(p) : k === i.index ? at : p));
  const ends = t.ends ? t.ends.map((e, k) => (k === i.index ? h?.hints ?? [] : e)) : t.ends;
  return { ...s, tool: { ...t, points, ...(whole && t.cursor ? { cursor: shift(t.cursor) } : {}), ...(ends ? { ends } : {}), hints: h?.hints ?? [] } };
}

/** A click while a tool is armed: the first sets the plane and the first point, later ones place corners or finish the figure. */
/** The curved or mesh face of a body on top under the pointer, and the point of it there. */
function curvedUnder(s: AppState, env: Env, x: number, y: number): { face: Ref; at: Vec3 } | null {
  const sc = sceneOf(s.session), pv = projector(s.cam, env.w, env.h).view(x, y), c = candidatesAt(sc, pv, pickOpts(s))[0];
  const p = c ? sc.parts[c.ref] : undefined;
  if (!c || c.rank !== 2 || p?.kind !== "plane" || p.origin !== "body" || !(p.curved || p.rounded)) return null;
  const at = surfacePoint(pv, c.score);
  return at ? { face: c.ref, at } : null;
}
function clickWithTool(base: AppState, i: Extract<Intent, { type: "click" }>, env: Env, refs: Ref[]): AppState {
  const t = base.tool!;
  const sess = base.session;
  const sc = sceneOf(sess);
  const pv = projector(base.cam, env.w, env.h).view(i.x, i.y);
  if (t.kind === "construction") { // (the Construction tool: a curve of a sketch under the click is switched, construction or ordinary; the tool stays on, `in_2771`)
    for (const r of refs) {
      const c = constructionCommand(sc, [r]);
      if (!c) continue;
      const next = run(sess, c.command);
      return { ...base, session: next.message ? next : { ...next, message: c.on ? "now a construction line: it is dashed and makes no solid" : "now an ordinary line", click: { ...next.click, selection: [] } } };
    }
    return { ...base, session: { ...sess, message: "click a line, an arc or a circle of a sketch" } };
  }
  if (t.kind === "trim") {
    // the scissors: the part under the click, between the places where other curves cross it, is cut off; the tool stays on
    const plan = trimUnder(base, sc, pv, i.finger ? settings.pick.fingerLinePx : settings.pick.linePx); // (a fingertip is wider than a pointer, `in_2812`)
    if (!plan) {
      const other = candidatesAt(sc, pv, { pointTol: 0, lineTol: i.finger ? settings.pick.fingerLinePx : settings.pick.linePx }).find((c) => (c.kind === "line" || c.kind === "circle") && foreignPart(base, sc, c.ref));
      const id = other ? sketchIdOf(sc, other.ref) : null;
      return { ...base, session: { ...sess, message: id ? (isCutSketch(id) ? `that is part of ${sketchLabel(id, sc)}: edit that cut to trim it` : `that is part of ${sketchLabel(id, sc)}: edit that sketch to trim it`) : "click a line or circle where another crosses it" } };
    }
    const next = run(sess, plan.command);
    return { ...base, session: next.message ? next : { ...next, message: null, click: { ...next.click, selection: [] } }, tool: { ...t, trimming: undefined } };
  }
  if (t.kind === "model" && t.model && modelCutsBody(t.model.kind) && !t.fill) { // (Cut spokes waits for a click on the round body to cut into: the first thing under the click that is one)
    let got: ReturnType<typeof cutFillOf> = "click the round body to cut spokes into: a gear, a disc, a cylinder or a ring";
    for (const r of refs) { got = cutFillOf(sc, r); if (typeof got !== "string") break; }
    if (typeof got === "string") return { ...base, session: { ...sess, message: got } };
    return { ...base, session: { ...sess, message: null }, tool: { ...t, plane: worldRef("XY"), points: [got.center], cursor: got.center, sized: true, fill: { center: got.center, normal: got.normal, cut: got.cut } } };
  }
  if (t.kind === "text") return t.text ? clickWithText(base, t, t.text, pv, refs) : { ...base, tool: null, resume: null };
  if (!t.points.length) {
    // the plane chosen from the pencil bubble, else the surface under the click takes the drawing, from wherever the camera is; with none under it, the selected plane does
    // a click on a curved or mesh face, with no plane chosen: the sketch is on the plane that touches it at that point (`dec_sketch_on_surface`)
    const touch = !t.plane && !sketchPlaneOf(base) && !selectedSurface(sc, selectionOf(sess)) ? curvedUnder(base, env, i.x, i.y) : null;
    const made = touch ? planeTouchingFace(sc, touch.face, touch.at) : null;
    if (made) {
      const session = run(sess, made.command);
      return clickWithTool({ ...base, session, tool: { ...t, plane: made.plane } }, i, env, refs);
    }
    const planeRef = t.plane ?? sketchPlaneOf(base)?.ref ?? selectedSurface(sc, selectionOf(sess)) ?? drawingPlane(sc, refs) ?? drawingPlane(sc, selectionOf(sess)) ?? onOrigin(sc, refs, base.world); // (the plane the tool is already on, else the one being looked at straight, else what is under the click: a block in front of the plane does not take the drawing, `in_194`)
    const pl = planeRef ? (lookup(sc)(planeRef) as Plane) : null;
    const at0 = pl ? snapOnPlane(sc, pv, pl) : null;
    if (!pl || !at0) return { ...base, session: { ...sess, message: "click on a surface to draw on" } };
    const { plane, command } = planeForDrawing(sc, pl.ref);
    const session = command ? run(sess, command) : sess;
    const anc = t.kind === "circle" ? anchorCentreAt(sceneOf(session), lookup(sceneOf(session))(plane) as Plane, pv) : null; // (the centre of a circular edge of the body, `in_308`)
    const at = anc?.at ?? at0;
    const about = t.kind === "circle" ? anc?.ref ?? circleCentredAt(sceneOf(session), lookup(sceneOf(session))(plane) as Plane, at) : null;
    const first = pointHint(sc, pl, pv, at); // (the first end of a line or an arc on a line or a circle says so, `in_280`, `in_281`)
    const from = first ? first.at : at;
    return { ...base, session: { ...session, message: null }, tool: { ...t, plane, points: [from], cursor: from, ...(t.kind === "polygon" ? { field: 0 as const } : {}), ...(first ? { ends: [first.hints] } : {}), ...(about ? { concentric: about } : {}) } }; // (a polygon: the size is next; the number of edges asked for is kept, Tab goes back to it)
  }
  if (t.kind === "solid" && t.points.length > 1) return solidClick(base, null); // (the height is set off the plane)
  const plane = sc.parts[t.plane!] as Plane;
  const flat = snapOnPlane(sc, pv, plane);
  const hint = flat ? hintFor(sc, t, plane, pv, flat) : null;
  // a snap that puts the second point on the first would make a figure of no size and nothing at all: the pointer's own place is taken then (`in_1351`)
  let at = hint ? hint.at : flat;
  if (at && t.points.length && t.kind !== "polygon" && t.kind !== "spline" && dist(at, t.points[0]!) < 1e-6) { // (a snap that put it where the first is; zoomed out two points are nearer than the snap reaches)
    const raw = pointOnPlane(pv, plane);
    if (raw && dist(raw, t.points[0]!) > 1e-6) at = raw;
  }
  if (!at) return base;
  if (t.kind === "solid") return solidClick(base, at);
  if (t.kind === "model" && t.model?.meshed && !t.model.made) { // (a tool made by Mesh: a click on a round body that is there cuts the matching keyway into it, `dec_keyway_maker`)
    const rec = (sc.keyways ?? []).find((k) => k.id === t.model!.meshed);
    if (rec) for (const r of refs) { const got = cutFillOf(sc, r); if (typeof got === "string" || got.cut.host === rec.host) continue; const conv = meshConvert(t, rec, got); if (conv) return { ...base, session: { ...sess, message: null }, tool: conv }; }
  }
  if (t.kind === "model" && t.points.length) {
    // a gear assembly model (`dec_gear_models`): the first click after its middle sets the size (the pointer's distance from the middle) and the box stays open for the numbers; the next click, Enter or Create makes it
    if (!t.sized) return { ...base, tool: { ...t, cursor: at, sized: true } };
    if (t.model?.made) return base; // (a model that is made: a click in space does not remake it; the box's Update, Done and Enter do, `in_1259`)
    return commitFigure(base, finish(sc, t));
  }
  if (t.kind === "cam" && t.points.length) {
    // a cam, a ratchet or a Geneva drive, as a gear (`in_986`): the first click after its centre only sets the scale and the number box stays open to change the numbers; the next click, Enter or Create makes it
    if (!t.sized) return { ...base, tool: { ...t, cursor: at, sized: true } };
    return commitFigure(base, finish(sc, t));
  }
  if (t.kind === "gear" && t.points.length) {
    // a gear: the first click after its centre only sets the size and the number box stays open; the next click in space makes it and starts the next gear (`in_688`)
    const sug = !t.sized && !i.shift ? meshSuggestion(sc, t) : null; // (next to a gear it would mesh with: the click makes the gear that meshes, Shift leaves it, `in_709`)
    if (sug) return { ...base, tool: snapToMesh(sug, t), session: { ...sess, message: `meshed with ${gearBodyName(sc, sug.src.id)}: ${sug.teeth} teeth` } };
    if (!t.sized && !t.gear?.planetary) return { ...base, tool: { ...t, cursor: at, sized: true } }; // (a planetary set has no size to set: the next click makes it)
    const done = commitFigure(base, finish(sc, t));
    return done.tool && !done.tool.points.length && !done.session.message ? clickWithTool(done, i, env, refs) : done;
  }
  if (t.kind === "arc" && t.points.length < 2) {
    // an arc: the second click is its other end, the third sets how far it bows out (the pointer's distance from the chord); an end on a line or a circle says so
    return dist(at, t.points[0]!) < 1e-6 ? base : { ...base, tool: { ...t, points: [...t.points, at], cursor: at, typed: ["", ""], ends: [...(t.ends ?? []), hint?.hints ?? []] } };
  }
  if (t.kind === "spline") { // a spline: each click places a point of it; a click on the last point again, a double click, or Enter makes it (`dec_spline_and_cams`)
    const pr0 = projector(base.cam, env.w, env.h);
    const [fx, fy] = pr0.project(t.points[0]!);
    // (the points of the curve were each put by a click: one put on a level or upright guide is kept there with the curve when that guide's switch is on, `in_2706`)
    const curveOf = (fin: ReturnType<typeof finish>): AppState => clickedOntoGuides(base.session, commitFigure(base, fin), t.points, (guides) => commitFigure(base, fin, false, guides));
    if (t.points.length >= 3 && Math.hypot(fx - i.x, fy - i.y) <= settings.pick.pointPx) return curveOf(finish(sc, { ...t, points: [...t.points, t.points[0]!] })); // (a click on the first point closes the curve)
    if (dist(at, t.points[t.points.length - 1]!) < 1e-6 || i.count >= 2) return curveOf(finish(sc, t));
    return { ...base, tool: { ...t, points: [...t.points, at], cursor: at, typed: ["", ""] } };
  }
  if ((t.kind === "rect" || t.kind === "circle" || t.kind === "line") && !t.typed.some((x) => x !== "")) { // (a double click: the second click is on the first and made a figure no one could see, 0.005 mm wide, `sketch-double-click-junk`)
    const [fx, fy] = projector(base.cam, env.w, env.h).project(t.points[0]!);
    if (Math.hypot(fx - i.x, fy - i.y) < settings.pick.pointPx / 2) return { ...base, session: { ...sess, message: "second point is on the first: move away and click, or type the size" } };
  }
  // a rectangle, a circle, a line: the second click finishes it and the tool is put away (a line is one segment: leave it open, or draw the next to close a shape)
  // (a line whose length or angle was typed ends where the numbers put it, the way the click points, as Enter does and as the preview shows; the click's own point was taken and the number thrown away, `dec_dimensions_measure_then_lock` 5, `in_4151`)
  const typedLine = t.kind === "line" && t.typed.some((x) => x !== "");
  const end = typedLine ? lineNext({ ...t, cursor: at }, plane) : at;
  const figure = t.kind === "line" ? (!end || dist(end, t.points[0]!) < 1e-6 ? null : finish(sc, { ...t, points: [t.points[0]!, end], cursor: end })) : finish(sc, { ...t, cursor: at });
  const fin = figure && !(t.construction && drawsConstruction(t.kind)) ? relinkFigure(base.session, figure) : figure; // (a lost line drawn again keeps its ref, so the constraints below go to it, `relinkline.ts`)
  if (!fin && (t.kind === "rect" || t.kind === "circle")) return { ...base, session: { ...sess, message: `that makes nothing: the points coincide or are in line. Put the second point elsewhere` } }; // (a figure that could not be made said nothing, `in_1351`)
  // everything the click makes: the figure and the constraints of the kinds that are switched on. `guides`: the constraints of the level and upright guides (`in_2706`), put into the figure's own command.
  const settle = (guides: readonly Command[]): AppState => {
    let done = t.kind === "line" && !fin && !typedLine ? base : commitFigure(base, fin, true, guides); // (a typed 0 says that nothing is made, as Enter does)
    // the line or arc made with the constraints it was close to: its ends on a line or a circle, and the rest (level, upright, parallel, square, as long as, tangent): one way for both (`in_281`)
    const curve = t.kind === "line" || t.kind === "arc" ? fin?.select[0] : undefined;
    const isOn = isPlace;
    const ends: Hint[][] = t.kind === "arc" ? (t.ends ?? []) : [t.ends?.[0] ?? [], typedLine ? [] : (hint?.hints ?? []).filter(isOn)]; // (a typed end was not put on what the click was near)
    const chord = t.kind === "arc" ? (t.ends?.[1] ?? []).filter((h) => h.kind === "horizontal" || h.kind === "vertical") : []; // (the other end was placed level or upright with the first)
    const rest = [...chord, ...(hint?.hints ?? []).filter((h) => t.kind === "line" ? !isOn(h) && (!typedLine || (t.typed[1] === "" && (h.kind === "horizontal" || h.kind === "vertical" || ((h.kind === "parallel" || h.kind === "perpendicular") && !!h.ref)))) : true)]; // (a typed length keeps the way the line ran, a typed angle does not, as `typedSnaps`)
    // what the snaps of this figure are paired with (`in_1926`): offered when the click is done, but a kind the person has switched on in Settings is made at once in place of its offer (`dec_auto_constraint_toggles`,
    // `in_2693`, `in_2694`: one switch a kind, all off unless set; they are what the one switch of `in_1329` was)
    const snapped: { kind: string; parts: Ref[] }[] = [];
    const auto = settings.sketch.autoConstraints, itself = (r: { kind: string; parts: Ref[] }): boolean => madeItself(auto, r);
    /** the constraints of the kinds that make themselves, made one after another; the first that is refused says so and ends it */
    const makeAll = (rs: { kind: string; parts: Ref[] }[]): void => {
      let session = done.session;
      for (const r of rs) { session = run(session, { type: "addRelation", relation: { id: nextId(sceneOf(session), "r"), kind: r.kind, parts: r.parts } }); if (session.message) break; }
      done = { ...done, session };
    };
    if (curve && done !== base && !done.session.message) {
      const took = hintRelations(sceneOf(done.session), curve, ends, rest);
      snapped.push(...took.filter((r) => !itself(r)).map((r) => ({ kind: SNAP_OF[r.kind], parts: r.parts })));
      if (!(done.tool && done.tool.points.length) && took.some(itself)) makeAll(took.filter(itself)); // (a snap or a hint only places the end: its constraint is made when it is asked for, `in_1329`)
    }
    // a polygon's edge taken level, upright, along or square to a line: that constraint, on offer or made by itself as a line's is (`in_3536`)
    if (t.kind === "polygon" && fin && done !== base && !done.session.message) {
      const took = polygonRelations(sc, sceneOf(done.session), plane, hint?.hints ?? []);
      snapped.push(...took.filter((r) => !itself(r)).map((r) => ({ kind: SNAP_OF[r.kind], parts: r.parts })));
      if (took.some(itself)) makeAll(took.filter(itself));
    }
    // a circle's centre and a rectangle's corners that were put on a line or a circle say so, as a line's ends do (`in_294`)
    if ((t.kind === "rect" || t.kind === "circle") && fin && done !== base && !done.session.message) {
      const now = sceneOf(done.session);
      const took: { kind: Hint["kind"]; parts: Ref[] }[] = [];
      const pairs: [Vec3, Hint[]][] = [[t.points[0]!, t.ends?.[0] ?? []], ...(t.kind === "rect" ? [[at, (hint?.hints ?? []).filter(isOn)] as [Vec3, Hint[]]] : [])];
      for (const [pt, hs] of pairs) {
        const corner = Object.values(now.parts).find((q) => q.kind === "corner" && q.origin === "drawn" && dist(q.at, pt) < 1e-6);
        for (const h of hs) if (corner && h.ref && isOn(h)) took.push({ kind: h.kind, parts: [corner.ref, h.ref] });
      }
      // a circle whose edge was taken through a corner has the corner on it (`in_1913`), and one taken to where it touches another circle is tangent to it (`in_296`)
      const made = t.kind === "circle" && fin.select[0] ? Object.values(now.parts).find((q) => q.kind === "circle" && diskFaceRef(q.ref) === fin.select[0]) : undefined;
      // (`in_2816`: the circle drawn is the first part, the outside part the reference it must not move)
      for (const h of (hint?.hints ?? [])) if (made && h.ref && (h.kind === "onCircle" || h.kind === "tangent")) took.push({ kind: h.kind, parts: [made.ref, h.ref] });
      snapped.push(...took.filter((r) => !itself(r)).map((r) => ({ kind: SNAP_OF[r.kind], parts: r.parts })));
      if (made && t.kind === "circle" && t.concentric && !auto.concentric) snapped.push({ kind: SNAP_OF.concentric, parts: [made.ref, t.concentric] }); // (the centre was taken to another circle's centre: that snap offers the concentric constraint, as `snapmap.ts` pairs them; it was never recorded, so nothing was offered. Switched on, `commitFigure` has made it)
      const own = took.filter(itself);
      if (own.length) makeAll([...own.filter((r) => r.kind !== "tangent"), ...own.filter((r) => r.kind === "tangent")]); // (a tangent last, as it was made)
    }
    // (a figure started exactly on the origin: one offer, "Fix to origin", `in_2691` question 2 b; with its switch on it is fixed at once, as the bubble would fix it, and if that is refused it stays the offer)
    if (fin && done !== base && !done.session.message) for (const o of originSnap(sceneOf(done.session), sc, t.points[0])) {
      const cmd = itself(o) ? snapCommand(sceneOf(done.session), o) : null;
      const fixed = cmd ? run(done.session, cmd) : null;
      if (fixed && !fixed.message) done = { ...done, session: fixed }; else if (!itself(o) || fixed) snapped.push(o);
    }
    if (snapped.length) done = { ...done, snapped };
    return done;
  };
  // the level and upright guides the clicks of this figure were put on (`dec_auto_constraint_toggles`, `in_2706`): with a guide's switch on its constraint is made with the figure. Found only after the rest of the click
  // is made, so that the kinds of the other switches come first (a level line is Horizontal before its end is Same height with a third point), then the click is made over with them in the figure's command.
  // A figure whose size was typed: the click did not put its far corner anywhere, so only the points the earlier clicks put count.
  const done = clickedOntoGuides(base.session, settle([]), t.typed.some((x) => x !== "") ? t.points : [...t.points, at], settle);
  // sketching goes on while you keep clicking on vertices (`in_150`): a figure finished on an existing vertex leaves the same tool ready (a line starts its next segment from that vertex); finished anywhere else, the tool is put away
  const vertex = refs.map((r) => sc.parts[r]).find((p) => p?.kind === "corner" && p.origin === "drawn");
  if (!vertex || vertex.kind !== "corner" || done === base || (done.tool && done.tool.points.length) || done.session.message) return done;
  if (typedLine && (!end || dist(vertex.at, end) > 1e-6)) return done; // (a typed line did not end on the vertex the click was on: no next segment starts there)
  return t.kind === "line" ? { ...done, tool: { ...armTool("line"), plane: t.plane, made: (t.made ?? 0) + 1, ...(t.reveal ? { reveal: true as const } : {}), ...(t.construction ? { construction: true as const } : {}) /* (the Construction switch stays as it was set from segment to segment, `dec_feature_construction_geometry`) */, points: [vertex.at], cursor: vertex.at } } : done;
}

/** A drag that starts on the arrow pulls the clearance; null when this drag is not that (the view is turned as ever). */
export function doFitDrag(s: AppState, i: Extract<Intent, { type: "orbit" }>, env: Env): AppState | null {
  const state = s.fitting;
  if (!state) return null;
  const ray = projector(s.cam, env.w, env.h).ray(i.x, i.y);
  if (state.pull) {
    const r = dragTo(state.pull.drag, ray, [i.x, i.y]);
    return r && "value" in r ? { ...s, fitting: { ...state, pull: { ...state.pull, value: Math.round((state.pull.from + r.value) * 1e6) / 1e6 } } } : s;
  }
  if (i.view || i.cont) return null;
  const arrow = gizmoOf(s);
  const pr = projector(s.cam, env.w, env.h);
  const [x, y] = [i.x - i.dx, i.y - i.dy];
  if (!arrow || !hitHandle(arrow, pr.project, x, y)) return null;
  const handle = arrow.handles[0]!;
  // the very drag of a face's arrow: the same step, and the same steadying when the arrow points at the eye
  const d0 = startDrag(arrow, handle, pr.ray(x, y), s.cam);
  if (!d0) return null;
  const d = withScreen(d0, handle, pr, x, y, env.h);
  const from = pullFrom(sceneOf(s.session), state);
  const drag = fitCurved(sceneOf(s.session), state) ? { ...d, step: (settings.op.stepMm ?? settings.op.distanceStep) / 5 } : d;
  const r = dragTo(drag, ray, [i.x, i.y]);
  const value = r && "value" in r ? Math.round((from + r.value) * 1e6) / 1e6 : from;
  return { ...s, menu: null, fitting: { ...state, ask: null, typed: undefined, pull: { drag, from, value } } };
}

/** Whether the click is on the outer side of a face of a body that does not lie in the open sketch's plane. The side matters: through the cut of the cross section the far face is seen from inside, and a click there is a click in the sketch. */
function offSketchFace(s: AppState, ref: Ref | undefined, ray: { o: Vec3; d: Vec3 }): boolean {
  const on = s.sketchOn;
  if (!on || s.tool || s.op || s.repeat || s.cut || s.picking || s.awaiting || s.moverSphere || !ref) return false;
  const p = sceneOf(s.session).parts[ref];
  if (p?.kind !== "plane" || p.origin !== "body" || !p.mesh) return false;
  if (!p.curved && !p.rounded && !p.round && Math.abs(dot(normalOfPlane(p), on.n)) > 1 - 1e-6 && Math.abs(dot(sub(p.at, on.centre), on.n)) < 1e-4) return false;
  // the nearest of the face's triangles on the ray, and whether it faces the eye (the kernel's triangles face outward)
  let near = Infinity, outer = false;
  const m = p.mesh;
  for (let k = 0; k + 8 < m.length; k += 9) {
    const a: Vec3 = [m[k]!, m[k + 1]!, m[k + 2]!], e1 = sub([m[k + 3]!, m[k + 4]!, m[k + 5]!], a), e2 = sub([m[k + 6]!, m[k + 7]!, m[k + 8]!], a);
    const h = cross(ray.d, e2), det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const from = sub(ray.o, a), u = dot(from, h) / det, q = cross(from, e1), v = dot(ray.d, q) / det, t = dot(e2, q) / det;
    if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9 || t >= near) continue;
    near = t;
    outer = dot(cross(e1, e2), ray.d) < 0;
  }
  return outer;
}

export function doClick(s: AppState, i: Extract<Intent, { type: "click" }>, env: Env): AppState {
  // the clearance tool: a click picks a face, again on the same place the one behind it, Shift adds or takes out; the model is not touched (`dec_clearance_tool`)
  if (s.fitting) {
    const arrow = gizmoOf(s);
    if (arrow && hitHandle(arrow, projector(s.cam, env.w, env.h).project, i.x, i.y)) return s; // (the arrow is pulled, not clicked)
    const under = candidatesAt(sceneOf(s.session), projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s)).map((c) => c.ref);
    if (s.fitting.adding) { // (a click on nothing that is a surface leaves it waiting)
      const sc = sceneOf(s.session), face = under.find((r) => sc.parts[r]?.kind === "plane" && sc.parts[r]?.origin === "body");
      return face ? doFit({ ...s, menu: null }, "addFace", face) : s;
    }
    return { ...s, menu: null, fitting: picked(sceneOf(s.session), s.fitting, click(s.fitting.click, under, { shift: i.shift }).state) };
  }
  // Align waits for its two parts (`dec_body_alignment` section 4, "by the tool"): the click is its pick, a corner, an edge or a face, and the first stays picked while the second is clicked (a plain click would put the second in its place)
  if (s.awaiting?.align && !s.tool && !s.op && !s.repeat) return pickAlign(s.box ? { ...s, box: null } : s, candidatesAt(sceneOf(s.session), projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s)).map((c) => c.ref));
  // Project waits for what to project (`dec_feature_project_edges`): each click adds a body, or a face or an edge, or takes it out again
  if (s.awaiting?.mate && !s.tool && !s.op && !s.repeat) return pickMate(s.box ? { ...s, box: null } : s, candidatesAt(sceneOf(s.session), projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s)).map((c) => c.ref));
  if (s.awaiting?.project && !s.tool && !s.op && !s.repeat) return pickProject(s.box ? { ...s, box: null } : s, candidatesAt(sceneOf(s.session), projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s)).map((c) => c.ref));
  // the boolean tool is up: a click on a body takes it in or out; a click elsewhere leaves things as they are (the selection is the bodies, and a change of it would give the tool up). A step opened again keeps its bodies
  if (s.cut && !s.tool && !s.op && !s.repeat) {
    const sc0 = sceneOf(s.session);
    const top = candidatesAt(sc0, projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s)).find((c) => sc0.parts[c.ref]?.origin !== "world");
    const body = top ? objectOf(sc0, top.ref) : null;
    const next = s.box ? { ...s, box: null } : s;
    return !s.cut.edit && body && sc0.parts[body]?.kind === "body" && i.count < 2 ? pickBoolean(next, body) : next; // (the second click of a double click would take it straight out again)
  }
  if (s.awaiting?.many && !s.tool && !s.op && !s.repeat) { // (an item that needs several bodies: each click on a body, or any part of one, adds that body, or takes it out again, `in_1333`)
    const sc0 = sceneOf(s.session);
    const top = candidatesAt(sc0, projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s)).find((c) => sc0.parts[c.ref]?.origin !== "world");
    const body = top ? objectOf(sc0, top.ref) : null;
    if (body && sc0.parts[body]?.kind === "body") {
      const was = selectionOf(s.session).filter((r) => sc0.parts[r]?.kind === "body");
      const now = was.includes(body) ? was.filter((r) => r !== body) : [...was, body];
      return withSession({ ...s, menu: null }, { ...s.session, click: { selection: now, spot: s.session.click.spot }, message: null });
    }
  }
  // an item that wants a body takes it from a click on any face, edge or corner of it (`in_3181`: the face was selected and the item went on waiting for a body). A round face stays itself for Pivot and Play: it names the axis
  if (s.awaiting && BODY_WAITS.has(s.awaiting.id) && !s.tool && !s.op && !s.repeat) {
    const sc0 = sceneOf(s.session);
    const top = candidatesAt(sc0, projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s)).find((c) => sc0.parts[c.ref]?.origin !== "world");
    const part = top ? sc0.parts[top.ref] : undefined;
    const round = part?.kind === "plane" && !!(part.curved || part.round || part.rounded) && (s.awaiting.id === "motion:pivot" || s.awaiting.id === "motion:play");
    const body = part && part.origin === "body" && part.kind !== "body" && !round ? objectOf(sc0, top!.ref) : null;
    if (body && sc0.parts[body]?.kind === "body") return withSession({ ...s, box: null, menu: null }, { ...s.session, click: { selection: [body], spot: s.session.click.spot }, message: null });
  }
  if (s.awaiting?.id === "repeat:path" && !s.tool && !s.op && !s.repeat) { // (Path repeat waits for what follows and for the path: a click on a line or an edge adds it, any other click selects as usual and keeps the lines, so the two are given in either order, `in_3176`)
    const waited = s.awaiting, sc0 = sceneOf(s.session);
    const top = candidatesAt(sc0, projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s)).find((c) => sc0.parts[c.ref]?.origin !== "world");
    const line = !!top && sc0.parts[top.ref]?.kind === "line";
    const lines = selectionOf(s.session).filter((r) => sc0.parts[r]?.kind === "line");
    if (line) { // (put in the selection as it is: with Shift, a click on an edge of the body selected took the body out)
      const sel = selectionOf(s.session);
      return withSession({ ...s, menu: null }, { ...s.session, click: { selection: sel.includes(top.ref) ? sel.filter((r) => r !== top.ref) : [...sel, top.ref], spot: s.session.click.spot }, message: null });
    }
    let next = doClick({ ...s, awaiting: null }, i, env);
    const now = selectionOf(next.session);
    if (now.length && lines.length) next = { ...next, session: { ...next.session, click: { ...next.session.click, selection: [...now, ...lines.filter((r) => !now.includes(r))] } } };
    return { ...next, awaiting: waited };
  }
  // a constraint of the ring that waits for what it is for takes its parts by clicks, one after another (`in_2691`, question 6 a; `in_2689`, `precise-dimension-tool-one-click`, `onshape-dimension-two-things-typed-value-ignored`,
  // `change-dimension-tool-then-number-fillets-the-solid`): each click adds to the selection, as Shift does (a plain click put the second part in the place of the first, so the tool saw one part and ended). A click on empty
  // space (in a sketch: on the sketch's own plane or face) makes what the selection is already enough for, else gives the waiting up and is an ordinary click
  if (s.awaiting?.adds && !s.tool && !s.op && !s.repeat && !s.cut) {
    const sc0 = sceneOf(s.session), on = s.sketchOn;
    const ground = (r: Ref): boolean => {
      const p = sc0.parts[r];
      if (!on || p?.kind !== "plane") return false;
      if (p.origin === "world" || r === on.ref) return true;
      return p.origin === "body" && !p.curved && !p.round && !p.rounded && Math.abs(dot(normalOfPlane(p), on.n)) > 1 - 1e-6 && Math.abs(dot(sub(p.at, on.centre), on.n)) < 1e-4;
    };
    const under = candidatesAt(sc0, projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s)).filter((c) => !ground(c.ref));
    if (under.length) {
      const waited = s.awaiting;
      let next = doClick({ ...s, awaiting: null }, { ...i, shift: true }, env);
      // (a plain click on what is picked already keeps it: the line just drawn is still selected when the tool is chosen, and the click meant to give it to the tool took it out, so the tool waited for ever, `in_3181`)
      if (!i.shift && selectionOf(next.session).length < selectionOf(s.session).length) return { ...s, box: null, session: { ...s.session, message: waited.id.startsWith("c:") ? addsSaid(sc0, waited.label, selectionOf(s.session)) : null } };
      // (what was selected before the constraint was chosen may be nothing it can use, a body say: when the part just clicked fits by itself and the whole selection does not, the part is what is taken, as a plain click took it before)
      const was = selectionOf(s.session), added = selectionOf(next.session).filter((r) => !was.includes(r));
      if (was.length && added.length === 1 && !menuItemNow(next.session, waited.id)?.enabled) {
        const alone = { ...next.session, click: { ...next.session.click, selection: added } };
        if (menuItemNow(alone, waited.id)?.enabled) next = withSession(next, alone);
        else if (sc0.parts[added[0]!]?.kind === "face") {
          // (the empty space inside the closed figure being dimensioned is its drawn face, not the plane: a click there to finish added the face, which no constraint takes with a line, and the tool waited for ever
          // with a selection it could not use. When what was selected before is enough by itself, that click makes it, as a click outside the figure does, `precise-dimension-tool-one-click`)
          const made = finishAwaiting(s.box ? { ...s, box: null } : s, env.now);
          if (made) return made;
        }
      }
      return next.awaiting || next.tool || next.op ? next : { ...next, awaiting: waited }; // (the controller looks at the selection after the click and makes the constraint once it fits, `settleAwaiting`)
    }
    const done = selectionOf(s.session).length ? finishAwaiting(s.box ? { ...s, box: null } : s, env.now) : null;
    if (done) return done;
    s = { ...s, awaiting: null, session: { ...s.session, message: null } };
  }
  if (s.box) s = { ...s, box: null }; // (held, but never moved: an ordinary click)
  const sc = pickedScene(s); // (what is seen: with nothing in hand, the model with its clearances)
  // an operation chosen from the menu is waiting for what it needs (`in_464`): what is clicked is given to it; on nothing, what there is starts it (or it is let go)
  if (s.picking && !s.tool && !s.op && !s.repeat) {
    const under = candidatesAt(sc, projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s)).filter((c) => sc.parts[c.ref]?.origin !== "world"); // (a world plane under the pointer is the background, not a thing)
    const top = under.find((c) => canPickFor(sc, s.picking!.kind, c.ref));
    if (!top && under.length) return { ...s, session: { ...s.session, message: `that cannot be used here: ${(() => { const r = startOp(sc, [under[0]!.ref], s.picking!.kind); return r.ok ? "" : r.why; })()} (Esc to leave)` } }; // (a click on what it cannot use leaves it waiting)
    if (!top) {
      const started = finishPicking(s, env.now);
      return started.picking ? { ...started, picking: null, session: { ...started.session, message: null } } : started;
    }
    const kind = s.picking.kind;
    const next = doClick({ ...s, picking: null }, picksMany(kind) ? { ...i, shift: true } : i, env); // (several things: each click adds, as Shift does)
    const w = { ...next, picking: { kind } };
    if (picksMany(kind)) return { ...w, session: { ...w.session, message: null } }; // (what is picked and what is left is in the bar, `pickingHint`)
    return finishPicking(w, env.now);
  }
  // a click on a sheet selects it, as a click on a face does (`in_459`)
  if (!s.tool && !s.op && !s.repeat && !s.cut) {
    const top = candidatesAt(sc, projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s))[0];
    const part = top ? sc.parts[top.ref] : undefined;
    const g0 = part?.kind === "plane" && part.section && sectionNow(s) ? gizmoOf(s) : null; // (a handle of the plane's own mover on top of the plane is the handle's click, not the plane's, `in_1129`)
    if (part?.kind === "plane" && part.section && !(g0 && hitHandle(g0, projector(s.cam, env.w, env.h).project, i.x, i.y, undefined, chosenId(s)))) return doSectionClick(s, part.ref);
  }
  // a click on a ghost cut (the tool of a cut, drawn while View, Show cuts is on or while its figure is selected) selects the cut's figure: it is then moved as a body is (`dec_cut_tools`, `in_1348`)
  if (!s.tool && !s.op && !s.repeat && !s.cut) {
    const ghosts = cutGhosts(sc).filter((g) => s.showCuts || (g.parts.length > 0 && g.parts.every((p) => selectionOf(s.session).includes(p))));
    if (ghosts.length) {
      const pj = projector(s.cam, env.w, env.h);
      const g0 = gizmoOf(s);
      if (!(g0 && hitHandle(g0, pj.project, i.x, i.y, undefined, chosenId(s)))) {
        const ray = pj.ray(i.x, i.y);
        const hit = ghostHit(ghosts, ray.o, ray.d);
        if (hit) {
          const now = i.shift ? [...new Set([...selectionOf(s.session), ...hit.ghost.parts])] : [...hit.ghost.parts];
          return withSession({ ...s, menu: null }, { ...s.session, click: { selection: now, spot: s.session.click.spot }, message: null });
        }
      }
    }
  }
  // a click on a little pane turns that world plane on and looks straight at it (the same as its X Y Z button, `in_190`)
  const pane = !s.tool && !s.op ? paneUnder(s, i.x, i.y, env) : null;
  if (pane) return doLook({ ...s, menu: null, focus: null, resume: null }, { type: "look", plane: PANE_BUTTON[pane] }, env);
  const pv = projector(s.cam, env.w, env.h).view(i.x, i.y);
  const cands0 = candidatesAt(sc, pv, pickOpts(s));
  // a click on a drawn piece of a line of a hidden sketch (`in_2083`): the line is what is picked, and its sketch is shown (its eye is turned on), so nothing that is drawn cannot be picked
  const pieceOf = (r: Ref): Ref | null => { const p = sc.parts[r]; return p?.kind === "line" && p.origin === "drawn" && p.derived ? sourcesOf(sc, r)[0] ?? null : null; };
  const shownNow = !s.tool && !s.op ? [...new Set(cands0.flatMap((c) => { const k = pieceOf(c.ref); const q = k ? sc.parts[k]?.sketch : undefined; return q ? [q] : []; }))] : [];
  const cands = shownNow.length ? [...new Map(cands0.map((c) => { const k = pieceOf(c.ref); return k ? { ...c, ref: k, kind: sc.parts[k]!.kind } : c; }).map((c) => [c.ref, c] as const)).values()] : cands0;
  const refs = cands.map((c) => c.ref);
  const base: AppState = { ...s, menu: null, focus: null, resume: null, ...(shownNow.length ? { session: { ...run(s.session, { type: "sketchEyes", set: Object.fromEntries(shownNow.map((k) => [k, true])) }), message: null } } : {}) };
  // a gear tool that is armed for the next gear stays on after a gear is made (`in_688`): a double click on a body then is a person selecting it, not starting a gear: the tool is put away and the double click selects the body
  if (s.tool?.kind === "gear" && i.count >= 2 && !i.shift && s.tool.points.length === 1 && !s.tool.sized && !s.tool.gear?.mesh && !s.tool.gear?.editing && !(s.tool.gear?.typed ?? []).some((x) => x !== "") && refs.some((r) => sc.parts[r]?.origin === "body")) {
    const free = { ...base, tool: null, resume: null };
    return doClickSelect(doClickSelect(free, { ...i, count: 1 }, env, cands, refs, pv), i, env, cands, refs, pv);
  }
  if (s.tool) return clickWithTool(base, i, env, refs);
  // sketching goes on while you click on vertices: the click right after a figure, on a vertex, starts the next one from it; any other click drops the mode
  const vertex = s.resume && !s.op ? refs.map((r) => sc.parts[r]).find((p) => p?.kind === "corner" && p.origin === "drawn" && p.plane) : undefined;
  if (vertex && vertex.kind === "corner" && vertex.plane && s.resume) {
    const { plane, command } = planeForDrawing(sc, vertex.plane);
    const session = command ? run(base.session, command) : base.session;
    return { ...base, session: { ...session, message: null }, tool: { ...armTool(s.resume), plane, points: [vertex.at], cursor: vertex.at } };
  }
  if (s.op && !hasGizmo(s.op.kind)) return commitOp(base); // the dimension number chip: a click finishes it
  // the handles are dragged, so a click on one does nothing (it must not reselect what is under it)
  const g = gizmoOf(s);
  const hitAny = g ? hitHandle(g, projector(s.cam, env.w, env.h).project, i.x, i.y, undefined, chosenId(s)) : null;
  // an arrow that showed up by itself for what is selected does not take a click that is right on a vertex (`in_1950`): the arrow of a circle's face stood on the circle's centre point, which could then not be selected (it
  // is still dragged from there). An operation that was started keeps its handles' clicks.
  // Nor a second or third quick click (`in_1954`): the arrow now stands where the part was clicked, so it was under the second click of a double click, which then no longer took the whole body.
  // The vertex has the click only where the arrow stands on it (its foot: the start of an arrow, the middle of one pulled both ways), which is the case this was made for. Along the rest of the arrow, the
  // arrow is what is drawn under the pointer and lit, so it takes the click: a corner of the body that only lies behind the outer part of a Mover's arrow was picked in its place, the Mover went, and the
  // number typed next moved nothing (`in_2991` row 20, `in_3017`).
  const vertexAtFoot = (): boolean => {
    const v = cands[0]?.rank === 0 ? sc.parts[cands[0].ref] : undefined;
    if (!hitAny || v?.kind !== "corner") return false;
    const project = projector(s.cam, env.w, env.h).project;
    const [foot, at] = [project(hitAny.both ? handleMiddle(hitAny) : hitAny.points[0]!), project(v.at)];
    return Math.hypot(foot[0] - at[0], foot[1] - at[1]) <= settings.gizmo.hitPx;
  };
  const hit0 = hitAny && hitAny.kind === "arrow" && (!s.op || s.op.auto) && !s.repeat && !s.moverSphere && !sectionNow(s) /* (the plane's arrows take every click, a quick second one too: it turns the cut round, `in_2179`) */ && (vertexAtFoot() || (i.count >= 2 && !i.shift) || (cands.length > 1 && !i.shift && [...refs].sort().join("|") === s.session.click.spot)) ? null : hitAny; // (and a click again on the same spot with several things under it cycles to the next, though the arrow stands there: `bodies-14`)
  const hit = hit0 && hit0.kind === "pane" && hit0.plane && s.moverSphere ? null : hit0; // (with the orb selected a click is for what is clicked, a corner, an edge or a face to put the mover on: an in-plane pane under it does not take it, though it still takes a drag)
  // the cross section plane's own mover (`in_1129`): a click on one of its three panes lays the plane across that axis; a click on its sphere selects it (a second lets it go), and with it selected a corner, an edge, a circle or a face clicked puts the plane there
  if (sectionNow(s) && !s.op && !s.repeat) {
    if (hit?.id.startsWith("move:") && !i.shift) return { ...doSectionArrow(base, "xyz".indexOf(hit.id[5]!) as 0 | 1 | 2), handleSel: hit.id, gizmoHover: hit.id }; // (an arrow of the plane's orb lays the plane across it; the next click on it turns the cut round, `in_2179`; Shift on it holds the drag to the axes instead, below, `in_2841`, `dec_unified_orb`)
    if (hit?.id === "pivot") return { ...base, moverSphere: !s.moverSphere, handleSel: null, gizmoHover: hit.id, session: { ...base.session, message: s.moverSphere ? null : "click a corner, an edge or a face to put the plane there (the sphere again to stop)" } };
    if (!hit && s.moverSphere) {
      const sec = sectionNow(s)!;
      const top = cands.find((c) => { const q = sc.parts[c.ref]; return !!q && !(q.kind === "plane" && q.section) && q.origin !== "world"; });
      const placed = top ? sheetPlaceAt(sc, top.ref, top.rank === 2 ? surfacePoint(pv, top.score) : null, sec.centre, sec.n) : null;
      if (placed) return { ...placeSection(base, placed.centre, placed.n), moverSphere: false, handleSel: null }; // (placed: the mode is done, `in_3499`)
    }
  }
  // the sphere at the junction of the mover (`in_416`): a click selects it, a second click lets it go; selected, a vertex, an edge or a face clicked puts the mover there
  // a figure being revolved waits for the line to turn about: a click on a straight line or an axis chooses it (`in_435`)
  if (hit && hit.id.startsWith("mir:") && hit.id !== "pivot" && s.op?.kind === "mirror") return { ...base, op: { ...s.op, mirrorAxis: "xyz".indexOf(hit.id[4]!) as 0 | 1 | 2 }, handleSel: hit.id, gizmoHover: hit.id }; // (taking an arrow of the mirror chooses its plane, `in_437`)
  const mover = s.op ?? activeOp(s);
  // every orb is the mover's orb (`in_440`): the move and turn, the revolve, the mirror and the two repeats; the repeat being set up is not an operation of its own state, its mover is written into it
  const orbHit = !!hit && hit.id === "pivot";
  const canOrient = !!mover && hasOrb(mover.kind) && (!s.repeat || !s.op);
  // the revolve's orb pulses while it follows the clicks; a click on it lets it stay where it is, free of them, and the arrows still move it (`in_2247`); a second click makes it follow again
  if (orbHit && s.op?.kind === "revolve" && !s.moverSphere && !s.repeat) return { ...base, orbPinned: !s.orbPinned, op: { ...s.op, auto: false }, handleSel: null, gizmoHover: hit!.id, session: { ...base.session, message: s.orbPinned ? "the orb follows your clicks again" : "the orb stays where it is: click what you like (click the orb again to let it follow)" } };
  // the sphere clicked again while it is selected and the mover has been turned (or was): it goes between true x, y, z and its turned axes, staying where it is (`in_419`)
  if (orbHit && s.moverSphere && canOrient && (mover!.frame || mover!.frameKept)) {
    const { frame, frameKept, ...rest } = mover!;
    return { ...putMover(base, { ...rest, auto: false, ...(frame ? { frameKept: frame } : frameKept ? { frame: frameKept } : {}) } as Op), handleSel: null, gizmoHover: hit!.id };
  }
  if (orbHit && canOrient) {
    const op0: Op = s.op ?? { ...mover!, auto: false };
    // selected: the mover itself is being oriented, not the object (`in_421`): where it stands and its axes now are kept for Cancel; clicked again it is applied
    if (s.moverSphere) return { ...orientApply({ ...base, ...(s.repeat && !s.op ? {} : { op: op0 }) }), handleSel: null, gizmoHover: hit!.id };
    const was = op0.kind === "circular" ? (([a, b, c]) => ({ pivot: [a, b, c] as Vec3 }))(patternValues(op0).slice(3, 6) as [number, number, number]) : { pivot: op0.pivot };
    return { ...base, moverSphere: true, moverWas: { ...was, ...(op0.frame ? { frame: op0.frame } : {}), ...(op0.frameKept ? { frameKept: op0.frameKept } : {}) }, ...(s.repeat && !s.op ? {} : { op: op0 }), handleSel: null, gizmoHover: hit!.id, ...(op0.kind === "scale" ? { session: { ...base.session, message: SCALE_POINT_WORDS.picking } } : {}) }; // (a scale: it is said what the next click does, `in_2705` point 8)
  }
  // a revolve takes a click on a line, a vertex or a face for the orb even before the sphere is selected: it puts the orb there, its axis along the line or across the face (`in_438`)
  // a click on one of the revolve's rings makes that the axis, with no drag needed (`in_468`)
  if (hit && (hit.id.startsWith("rev:turn:") || hit.id.startsWith("rev:adv:")) && s.op?.kind === "revolve") return { ...base, op: { ...s.op, auto: false, axis: "xyz".indexOf(hit.id[hit.id.startsWith("rev:adv:") ? 8 : 9]!) as 0 | 1 | 2, revField: hit.id.startsWith("rev:adv:") ? 1 : 0 }, gizmoHover: hit.id, handleSel: hit.id };
  if (!hit && (s.moverSphere || (mover?.kind === "revolve" && !s.orbPinned)) && canOrient) {
    const at = moverPlace(sc, cands[0], pv, mover!);
    const turned = mover!.kind === "scale" ? null : moverTurned(sc, cands[0]); // (a scale works along the world's axes: its orb is only placed, `in_2705` point 8)
    if (at) {
      const placed: Op = { ...(s.op ?? mover!), auto: false, pivot: at, ...(turned ? { frame: turned } : {}), ...(mover!.kind === "revolve" && turned ? { axis: (sc.parts[cands[0]!.ref]?.kind === "plane" ? 2 : 0) as 0 | 2 } : {}) };
      const moved = mover!.kind === "circular" ? movePivotTo(base, at) : base; // (a circular repeat's pivot is a point of the drawing: it is moved there)
      const put: AppState = { ...putMover(moved, placed), handleSel: null, session: { ...moved.session, message: null } };
      return s.moverSphere ? orientApply(put) : put; // (a click that places the orb ends the orient mode, `in_3499`; a revolve's orb that only follows the clicks goes on following)
    }
  }
  // a click on a ring of a repeat, or of the turn being set up, makes that the axis, with no drag needed (`in_206`)
  if (hit && hit.id.startsWith("rot:") && s.op?.kind === "rotate") return { ...base, op: { ...s.op, axis: "xyz".indexOf(hit.id[4]!) as 0 | 1 | 2, typed: "" }, gizmoHover: hit.id, handleSel: hit.id };
  // a click on a pane holds the drag to its plane, as two arrows chosen with Shift do (a second click lets it go, `in_1181`)
  if (hit && hit.kind === "pane" && hit.plane && !s.repeat) {
    const [a, b] = hit.plane;
    const same = s.lockAxes.length === 2 && s.lockAxes.includes(a) && s.lockAxes.includes(b);
    const lock = same ? [] : ([a, b].sort() as (0 | 1 | 2)[]);
    return { ...base, lockAxes: lock, handleSel: null, gizmoHover: hit.id, session: { ...base.session, message: heldWords(lock, sectionNow(s) && !s.op ? "the plane" : s.moverSphere ? "the orb" : "the body") } };
  }
  // a half of an extrusion's arrow (`in_3240`): Shift on the other as well makes it go both ways
  if (hit && isPull(hit.id) && mover?.kind === "extrude" && !s.repeat) return chooseHalf(base, mover, hit.id, i.shift);
  // Shift on a scale arrow chooses it with the others already chosen: pulling one of them then scales all those axes by the same factor (`in_2189`)
  if (hit && i.shift && hit.id.startsWith("scale:") && hit.axis !== null && !s.repeat && (s.op ?? activeOp(s))?.kind === "scale") {
    const k = hit.axis as 0 | 1 | 2;
    const held = s.lockAxes.includes(k) ? s.lockAxes.filter((a) => a !== k) : [...s.lockAxes, k].sort() as (0 | 1 | 2)[];
    return { ...base, lockAxes: held, handleSel: null, gizmoHover: hit.id };
  }
  // Shift on a move arrow chooses it with the others already chosen: a body dragged free then moves only along those axes (`in_299`)
  if (hit && i.shift && hit.id.startsWith("move:") && (!s.op || s.op.kind === "move") && !s.repeat) {
    const k = "xyz".indexOf(hit.id[5]!) as 0 | 1 | 2;
    const held = s.lockAxes.includes(k) ? s.lockAxes.filter((a) => a !== k) : [...s.lockAxes, k].sort() as (0 | 1 | 2)[];
    return { ...base, lockAxes: held, handleSel: null, gizmoHover: hit.id, ...(sectionNow(s) ? { session: { ...base.session, message: heldWords(held, "the plane") } } : {}) };
  }
  // a click on a move arrow chooses that one alone for a free drag (a second click on it goes back to all three), Shift adds or takes one out (`in_383`)
  if (hit && hit.id.startsWith("move:") && (!s.op || s.op.kind === "move") && !s.repeat) {
    const k = "xyz".indexOf(hit.id[5]!) as 0 | 1 | 2;
    const only = s.lockAxes.length === 1 && s.lockAxes[0] === k;
    return { ...base, lockAxes: only ? [] : [k], handleSel: only ? null : hit.id, gizmoHover: hit.id, ...(sectionNow(s) ? { session: { ...base.session, message: heldWords(only ? [] : [k], "the plane") } } : {}) };
  }
  // the orb's position arrows hold its drag to the axes chosen (`in_652`): a click on one holds it to that axis alone (a second click lets it go free), Shift adds an axis or takes one out (two held: the plane of the two)
  if (hit && /^piv:[xyz]$/.test(hit.id) && (s.op?.kind === "revolve" || s.moverSphere) && !s.repeat) {
    const k = "xyz".indexOf(hit.id[4]!) as 0 | 1 | 2;
    const lock = i.shift ? (s.lockAxes.includes(k) ? s.lockAxes.filter((a) => a !== k) : [...s.lockAxes, k].sort() as (0 | 1 | 2)[]) : s.lockAxes.length === 1 && s.lockAxes[0] === k ? [] : [k];
    return { ...base, lockAxes: lock.length === 3 ? [] : lock, handleSel: i.shift ? null : hit.id, gizmoHover: hit.id, session: { ...base.session, message: heldWords(lock, "the orb") } };
  }
  // a click on an arrow selects it: it shows its number then (`in_238`)
  if (hit) return s.repeat && !s.op ? { ...(hit.id.startsWith("rot:") ? setRepeatAxis(base, "xyz".indexOf(hit.id[4]!)) : { ...base, repeat: { ...s.repeat, chosen: hit.id } }), handleSel: hit.id } : { ...base, handleSel: hit.id };
  // a mirror waits for its plane: a click on a line (the hinge, across the drawing's sheet) or on a face or sheet puts the plane there (`in_1306`)
  const aimed = cands.find((c) => sc.parts[c.ref]?.origin !== "world"); // (a world plane under the pointer is the background, not a thing)
  if (!hit && s.op?.kind === "mirror" && aimed) {
    const c = aimed, q = sc.parts[c.ref];
    let across: Parameters<typeof mirrorAcross>[1] | null = null;
    if (q?.kind === "line" && !q.circle && !q.mid) {
      const sg = segmentOf(lookup(sc), q.ref);
      const sheet = s.op.plane ? sc.parts[s.op.plane] : undefined;
      if (sg) across = { kind: "line", a: sg[0], b: sg[1], ...(sheet?.kind === "plane" ? { sheet: normalOfPlane(sheet) } : {}) };
    } else if (q?.kind === "plane" && !q.section) {
      const at = moverPlace(sc, c, pv, s.op);
      const n = q.origin === "body" ? surfaceAxes(sc, q)?.[2] : normalOfPlane(q);
      if (at && n) across = { kind: "face", at, n };
    }
    const placed = across ? mirrorAcross(s.op, across) : null;
    if (placed) return { ...putMover(base, placed), handleSel: null, session: { ...base.session, message: null } };
  }
  // a click anywhere else, blank space too, leaves an operation you started, and then acts as a normal click
  // (an operation that is open is applied by it, as the check and Enter do, not dropped: a sweep, a loft or a mirror that was not given its check was lost, `in_463`)
  // Shift on more things while an Offset has made nothing yet: they are added to it (or taken out), and it stays open
  if (s.op?.kind === "offset" && i.shift && !s.op.made && !s.op.stepped) {
    const toggled = doClickSelect({ ...base, op: null }, i, env, cands, refs, pv);
    const r = startOp(sceneOf(toggled.session), selectionOf(toggled.session), "offset");
    return r.ok ? { ...toggled, op: { ...r.op, typed: s.op.typed, value: s.op.value } } : { ...toggled, op: null, picking: { kind: "offset", why: r.why } };
  }
  const left = s.op ? { ...doApply(base), drag: null, gizmoHover: null } : base;
  const from = left.op ? { ...left, op: null } : left;
  // a click on a face of a body off the sketch's plane, with no tool or operation in hand, closes the sketch and selects the face as it would outside one (`in_3574`); Shift adds to the selection and stays
  if (!i.shift && offSketchFace(from, cands[0]?.ref, projector(from.cam, env.w, env.h).ray(i.x, i.y))) {
    return doClickSelect({ ...from, sketchOn: null, resume: null }, i, env, cands, refs, pv);
  }
  return doClickSelect(from, i, env, cands, refs, pv);
}

/** The point of a straight or round edge of the body nearest the line of sight (where it was clicked), or null for any other part. */
function edgePointAt(sc: Scene, ref: Ref, ray: { o: Vec3; d: Vec3 }): Vec3 | null {
  const l = sc.parts[ref];
  if (!l || l.kind !== "line" || l.origin !== "body") return null;
  if (l.circle) {
    const n = normalize(l.circle.normal), den = dot(n, ray.d);
    if (Math.abs(den) < 1e-6) return null;
    const t = dot(n, sub(l.circle.center, ray.o)) / den;
    const q: Vec3 = [ray.o[0] + ray.d[0] * t, ray.o[1] + ray.d[1] * t, ray.o[2] + ray.d[2] * t];
    const out = sub(q, l.circle.center), len = Math.hypot(...out);
    return len < 1e-9 ? null : [0, 1, 2].map((k) => l.circle!.center[k]! + (out[k]! / len) * l.circle!.radius) as unknown as Vec3;
  }
  if (l.mid || l.path) return null;
  const [a, b] = [sc.parts[l.a], sc.parts[l.b]];
  if (a?.kind !== "corner" || b?.kind !== "corner") return null;
  const u = sub(b.at, a.at), w = sub(a.at, ray.o);
  const [uu, ud, dd, uw, dw] = [dot(u, u), dot(u, ray.d), dot(ray.d, ray.d), dot(u, w), dot(ray.d, w)];
  const den = uu * dd - ud * ud;
  if (uu < 1e-12 || Math.abs(den) < 1e-12) return null;
  const t = Math.max(0.05, Math.min(0.95, (ud * dw - dd * uw) / den)); // (not at its very end, where the arrow would stand on the corner)
  return [a.at[0] + u[0] * t, a.at[1] + u[1] * t, a.at[2] + u[2] * t];
}

/** A normal click: select what is under it (cycling where things overlap), two select the whole object, three look straight at the plane. */
function doClickSelect(base: AppState, i: Extract<Intent, { type: "click" }>, env: Env, cands: ReturnType<typeof candidatesAt>, refs: Ref[], pv: ReturnType<ReturnType<typeof projector>["view"]>): AppState {
  const sess = base.session;
  const sc = sceneOf(sess);
  const get = lookup(sc);
  if (i.count === 2 && !i.shift && !base.op) { // a double click on a selected spline: a point put on the curve there, or the point there taken away (`dec_spline_and_cams`)
    const pr = projector(base.cam, env.w, env.h);
    const edit = splineEdit(sc, selectionOf(sess), (q) => pr.project(q), i.x, i.y, settings.pick.pointPx, settings.pick.linePx);
    if (typeof edit === "string") return withSession(base, { ...sess, message: edit });
    if (edit) { const next = run(sess, edit); return withSession(base, next.message ? next : { ...next, click: sess.click }); }
  }
  // a sketch drawn on a face of the body lies in the same plane as that face: the two are one surface for looking at it and for selecting the whole object
  const planes = refs.map((r) => planeOf(get, r));
  // (a point, line or circle edge under the click with something else: repeated clicks cycle through them, they do not select the object or turn the view)
  const surfaces = refs.every((r) => { const k = sc.parts[r]?.kind; return k === "plane" || k === "face" || k === "body"; });
  const onePlane = refs.length <= 1 || (surfaces && planes.every((q) => !!q) && planes.every((q) => Math.abs(dot(normalOfPlane(q!), normalOfPlane(planes[0]!)) - 1) < 1e-6 && Math.abs(dot(normalOfPlane(q!), sub(q!.at, planes[0]!.at))) < 1e-3));
  // the infinite world planes are only a surface for the ring to land on and for a tool to draw on: a click on one selects nothing (like a click on empty space)
  let selectable = refs.filter((r) => !(sc.parts[r]?.origin === "world" && sc.parts[r]?.kind === "plane"));
  // the select tool: each tap adds or takes out, and only the kind asked for is taken
  if (base.dragSelect && !base.op) {
    i = { ...i, shift: true, count: 1 };
    const what = pickOf(base).what;
    if (what === "body") selectable = [...new Set(selectable.flatMap((r) => (sc.parts[r]?.origin === "body" || sc.parts[r]?.kind === "body" ? [objectOf(sc, r)] : [])))];
    else if (what !== "any") selectable = selectable.filter((r) => { const p = sc.parts[r]; return what === "face" ? p?.kind === "plane" && p.origin === "body" : what === "edge" ? p?.kind === "line" || p?.kind === "circle" : p?.kind === "corner"; });
    if (what !== "any" && !selectable.length) return base; // (nothing of that kind under the tap: what is selected stays)
  }
  // a quick second click only counts as a double (or triple) click when it is on the same things as the click before and without Shift: picking a vertex and then, quickly, the circle's edge next to it
  // is two selections, not a double click that takes the whole object (`in_162`)
  const count = !i.shift && [...selectable].sort().join("|") === sess.click.spot ? i.count : 1;
  if (count >= 2 && refs[0] && !selectable.length && isWorldPlane(sc, refs[0])) {
    // a world plane under the clicks and nothing else: it is selected and the view turns straight to it, from the side you are on (`in_159`)
    const pl = planeOf(get, refs[0]);
    if (pl) return turnToPlane(withSession(base, { ...sess, click: { selection: [refs[0]], spot: sess.click.spot }, message: null }), pl, false, env.now);
  }
  // (a point or a line of the body under the double click is a part of the body too: two clicks take the whole object from any part of it, `in_186`)
  const bodyFirst = selectable.length > 0 && selectable.every((r) => sc.parts[r]?.origin === "body"); // (all of them: where a drawn thing lies on the same spot, repeated clicks cycle through them instead)
  // a sketch on its own (a drawn closed figure with no body under it): there is no body for a double click to take, so it goes straight to it, as for a world plane (`in_235`)
  if (count === 2 && onePlane && selectable.length > 0 && selectable.every((r) => sc.parts[r]?.origin === "drawn" && sc.parts[r]?.kind === "face")) {
    const pl = planeOf(get, selectable[0]!);
    if (pl) return turnToPlane(withSession(base, { ...sess, click: { selection: [selectable[0]!], spot: sess.click.spot }, message: null }), pl, false, env.now);
  }
  if ((onePlane || bodyFirst) && count === 2) {
    // two: the whole body when there is one under the click, from whatever part of it, a figure drawn on its face too (`in_1387`); the view does not turn
    const under = selectable.find((r) => sc.parts[r]?.origin === "body") ?? selectable[0];
    const o = under ? objectOf(sc, under) : undefined;
    const took = o ? withSession(base, { ...sess, click: { selection: withGroups(sc, [o]), spot: sess.click.spot }, message: null }) : base; // (a body that is in a group takes the whole outermost group with it, as a click on a member does, `in_257`, `bodies-06`)
    return o && sc.parts[o]?.kind === "body" ? { ...took, consFor: o } : took; // (a double click on a body: its constraints icon is offered in the bar, `in_1160`)
  }
  if (!onePlane && bodyFirst && count >= 3) return withSession(base, { ...sess, click: { selection: [selectable[0]!], spot: sess.click.spot }, message: null }); // three on a point or a line: only that part again (the second click had taken the object)
  if (onePlane && count >= 3) {
    // three: only the face (the second click had taken the whole object), and the view turns straight to it from the side you are on
    const pl = refs[0] ? planeOf(get, refs[0]) : null;
    if (!pl) return base;
    const only = selectable[0] ? withSession(base, { ...sess, click: { selection: [selectable[0]], spot: sess.click.spot }, message: null }) : base;
    return turnToPlane(only, pl, false, env.now);
  }
  // Shift + a double click on a body adds the whole body, as a double click without Shift takes it: the two clicks each toggled, so the first added and the second took out again and nothing was added
  // (`in_2689`, `print-shift-doubleclick-does-not-add`). Only the quick second click on the same spot; one Shift click at a time still adds or takes out (`in_257`).
  if (i.shift && i.count === 2 && bodyFirst) {
    const o = objectOf(sc, selectable.find((r) => sc.parts[r]?.origin === "body")!);
    if (sc.parts[o]?.kind === "body" && (sess.click.spot === [...selectable].sort().join("|") || sess.click.spot === o)) {
      const kept = selectionOf(sess).filter((r) => r !== o && !selectable.includes(r));
      return withSession(base, { ...sess, click: { ...sess.click, selection: [...kept, o] }, message: null });
    }
  }
  // One click is a face, with Shift too, so a body and a face can be chosen together (an alignment); only a Shift click on a face of a body that is already chosen whole takes that body out (`in_3114`, over `in_291`)
  const of = i.shift && bodyFirst ? selectable.filter((r) => sc.parts[r]?.origin === "body").slice(0, 1).map((r) => objectOf(sc, r)).filter((o) => selectionOf(sess).includes(o)) : [];
  const picked = clickOn(sess, of.length ? of : selectable, i.shift);
  const next: Session = { ...picked, click: { ...picked.click, selection: withTwins(sc, selectionOf(sess), selectionOf(picked), i.shift) } };
  const top = selectionOf(next).at(-1);
  // (a rim of two half circles: the half that was clicked brings its twin, which comes last in the selection and is not under the click; what was clicked is the last of the selection that is, `in_1953`)
  const hit = cands.find((c) => c.ref === top) ?? [...selectionOf(next)].reverse().map((r) => cands.find((c) => c.ref === r)).find((c) => !!c);
  const point = hit && hit.rank === 2 ? surfacePoint(pv, hit.score) : null;
  const onEdge = hit && hit.rank === 1 && pv.ray ? edgePointAt(sc, hit.ref, pv.ray) : null; // (an edge of the body: where along it the click was, for the arrow of a round or chamfer, `in_1950`)
  return { ...withSession(base, next), spread: hit && point ? { ref: hit.ref, point, startMs: env.now } : null, grab: hit && (point ?? onEdge) ? { ref: hit.ref, point: (point ?? onEdge)! } : null };
}

/** A right click opens the ring of operations on what is selected and changes nothing about the selection (`in_140`): select first (one click, a triple click, Shift for several), then right click. */
export function doMenu(s: AppState, i: Extract<Intent, { type: "menu" }>, env: Env): AppState {
  if (s.cut && !i.button) return applyCut(s); // (a right click makes the cut, as it applies an operation)
  // a repeat that is open (linear, circular or a copy): a right click leaves it and makes the copies; with none to make it just leaves (`in_236`)
  if (!i.button && (s.repeat && !s.op)) return doApply(s);
  // an operation that is open: a right click accepts it and leaves it, as Enter does (`in_244`)
  if (!i.button && s.op) return doApply(s);
  if (!i.button && (s.picking || s.awaiting?.manual) && !s.tool) return doApply(s); // (a right click starts what was clicked for it, as Enter does, `in_464`)
  // the cross section is put away by a right click as a tool is (`in_394`); the wireframe stays until it is taken out (`in_965`), so a right click opens the menu with it on; the ⋯ button still opens the menu
  if (!i.button && !s.tool && !s.op && !s.repeat && !s.cut && sectionNow(s)) return { ...s, menu: null, session: { ...s.session, click: { ...s.session.click, selection: sectionNow(s) ? [] : s.session.click.selection }, message: null } };
  // while a sketching tool is on, a right click puts it away (the ⋯ button still opens the menu): the tool stays on until then or the cancel icon (`in_193`)
  // (a spline being drawn is applied by a right click out in space, not thrown away: the points so far make it, `in_1281`)
  if (s.tool?.kind === "spline" && !i.button && s.tool.points.length >= 2) {
    const fin = finish(sceneOf(s.session), s.tool);
    if (fin) return { ...commitFigure(s, fin), menu: null };
  }
  if (s.tool && !i.button) return { ...s, tool: null, resume: null, menu: null };
  // a long press on a move arrow chooses the arrow with the others, as Shift does: a phone has no Shift (`in_300`)
  if (!i.button && !s.op && !s.repeat) {
    const g = gizmoOf(s);
    const hit = g ? hitHandle(g, projector(s.cam, env.w, env.h).project, i.x, i.y) : null;
    if (hit?.id.startsWith("move:")) return doClick(s, { type: "click", x: i.x, y: i.y, count: 1, shift: true }, env);
  }
  // what is under the point (a finger has no hover: a long press must be told what is under it the same way a right click is, or a tool chosen from the ring would not turn the view straight to the plane there, `in_283`)
  const top = i.button ? null : candidatesAt(sceneOf(s.session), projector(s.cam, env.w, env.h).view(i.x, i.y), pickOpts(s))[0]?.ref ?? null;
  // over nothing of the body (the world plane behind, or nothing) while the view is cut: the cut is what the point is on, so a sketch begun from the menu goes on the plane of the cut, not 30 mm behind it on a world plane (`in_2218`)
  const topPart = top ? sceneOf(s.session).parts[top] : undefined;
  const behind = !top || (topPart?.kind === "plane" && topPart.origin === "world");
  const under = !i.button && behind ? cutSurfaceRef(s) ?? top : top;
  const hit = !i.button && top && sceneOf(s.session).parts[top]?.origin !== "drawn" ? curveHit(sceneOf(s.session), top, projector(s.cam, env.w, env.h).ray(i.x, i.y)) : null; // (a right click on a curve: the ring's sketch goes on the plane square to it there, `in_2400`)
  const menu = menuFor(s.session, i.x, i.y, !!s.repeat, under ?? undefined, { wireframe: s.wireframe, triangles: s.triangles, tape: s.tape, section: !!sectionNow(s), clip: !!s.clipboard?.length, dragSelect: s.dragSelect, touch: i.touch, constraints: s.showAllConstraints, cuts: s.showCuts, worldHidden: s.worldHidden, isolated: isolatedNow(s).length > 0, exploded: s.exploded !== null });
  const touch = !i.button && !hit ? curvedUnder(s, env, i.x, i.y) : null;
  return { ...s, menu: menu && (hit || touch) ? { ...menu, ...(hit ? { curve: hit } : {}), ...(touch ? { touch } : {}) } : menu };
}

/**
 * The left button held still for a while (`in_235`): the cursor changes, and the drag that follows without letting up draws a rectangle (`handles.doDragMove`); let go, what is in it is selected (`box.finishBox`).
 * Not while a tool or an operation is running, nor on a handle (a drag from there is the handle's).
 */
export function doHold(s: AppState, i: Extract<Intent, { type: "hold" }>, env: Env): AppState {
  if (s.tool || s.op || s.repeat || s.drag) return s;
  const g = gizmoOf(s);
  if (g && hitHandle(g, projector(s.cam, env.w, env.h).project, i.x, i.y)) return s;
  const set = pickOf(s), shape = i.shape ?? set.shape;
  return { ...s, box: { x0: i.x, y0: i.y, x: i.x, y: i.y, shift: i.shift, ...(i.remove ? { remove: true } : {}), shape, path: [[i.x, i.y]], radius: set.radius }, menu: null };
}
