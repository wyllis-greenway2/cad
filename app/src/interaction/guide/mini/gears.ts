// The mini lessons of the Gears group (`dec_mini_lessons`, `in_3251`: a lesson shows everything its operation can do): every gear tool of the ring with the numbers of its box, the gear's own icon (Edit, Helix, Mesh), changing what is made,
// meshing, turning, planetary sets and keyed bores. A gear is made on an empty floor: its ring item, a click on the floor (the box opens), a click for the size, the numbers typed, Create. A mesh or a change starts from gears built here from fixed numbers.
import { block, free, inBar, onRing, XY, type Chapter, type Course, type Step } from "./kit.ts";
import type { Facts } from "../facts.ts";
import type { GearSpec } from "../../../operation/gear.ts";
import type { PlanetarySpec } from "../../../operation/planetary.ts";
import type { GearRecord } from "../../../operation/gearscene.ts";
import { meshWith } from "../../../operation/mesh.ts";
import { crownShaft } from "../../../operation/crown.ts";
import { nextId } from "../../../operation/scene.ts";
import { armTool, editGearTool, editPlanetaryTool, gearFields, isGearLength, meshGearTool, type GearVariant, type GearState, type GearKey } from "../../tools.ts";
import { typedLength } from "../../../shared/units.ts";
import { run, scene, type Session } from "../../session.ts";

// ---- practice models ----
const gearAt = (spec: GearSpec) => (s: Session): Session => run(s, { type: "gear", id: nextId(scene(s), "g"), plane: XY, at: [0, 0, 0], spec }, { watchAll: true });
/** small, so the list under a gear's icon stays on the screen */
const SPUR: GearSpec = { teeth: 20, module: 1.25, width: 8, bore: 6, backlash: 0.1 };
const RING: GearSpec = { teeth: 40, module: 1.25, width: 8, internal: true };
const RACK: GearSpec = { teeth: 12, module: 1.25, width: 8, rack: true };
const BORED: GearSpec = { teeth: 20, module: 1.5, width: 8, bore: 12, backlash: 0.1 };
const BEVEL: GearSpec = { teeth: 20, module: 2, bore: 5, bevel: { mate: 20 } };
const CROWN: GearSpec = { teeth: 40, module: 2, bore: 5, bevel: { mate: 18, shaft: crownShaft(40, 18) } };
const FACE: GearSpec = { teeth: 40, module: 2, bore: 5, bevel: { mate: 14, facegear: "gear" } };
const CLOCK: GearSpec = { teeth: 20, module: 1.5, width: 6, bore: 5, cycloidal: {} };
const PULLEY: GearSpec = { teeth: 40, module: 2, pulley: "2GT", width: 8, bore: 6 };
const SPROCKET: GearSpec = { teeth: 18, module: 1, width: 6, bore: 10, sprocket: { chain: 40 } };
const SET: PlanetarySpec = { sun: 18, planet: 18, planets: 3, module: 0.8, width: 8 };
const planetary = (s: Session): Session => run(s, { type: "planetary", id: nextId(scene(s), "q"), plane: XY, at: [0, 0, 0], spec: SET }, { watchAll: true });
/** two spur gears that mesh: the second is made as Mesh gear makes it, to the right of the first */
function pair(base: Session): Session {
  const s = gearAt(SPUR)(base);
  const first = scene(s).gears![scene(s).gears!.length - 1]!;
  const r = meshWith(first, [1, 0, 0], [0, 1, 0], { teeth: 16 }, 0);
  return r.ok ? run(s, { type: "gear", id: nextId(scene(s), "g"), plane: XY, at: r.value.at, spec: { ...r.value.spec, bore: 6 }, turn: r.value.turn, meshWith: first.id }, { watchAll: true }) : s;
}

// ---- places in them (mm) ----
/** where a new gear is put: on the floor, a little off the middle */
const FLOOR = [[0, -10, 0]] as const;
/** a second click this far from the first gives a gear of a practice size */
const SIZE = [[22, -10, 0]] as const;
const TOP = [[0, -8, 8]] as const;

// ---- the gear box: its numbers by name (`tools.ts`), as a selector finds them ----
const rec = (spec: GearSpec): GearRecord => ({ id: "g_0", plane: XY, at: [0, 0, 0], spec });
const tool = (v: GearVariant): GearState => armTool("gear", v).gear!;
const changing = (spec: GearSpec): GearState => editGearTool(rec(spec)).gear!;
const meshing = (spec: GearSpec, rack = false, ring = false): GearState => meshGearTool(rec(spec), rack, ring).gear!;
const changingSet = editPlanetaryTool({ id: "q_0", plane: XY, at: [0, 0, 0], spec: SET, sunId: "", ringId: "", planetIds: [] }).gear!;

/** one number to type: its key in the box, what is typed, the tag's title and words */
type Num = readonly [key: GearKey, value: string, title: string, say: string];
const boxOf = (g: GearState, key: GearKey): string => `input[data-guide-field="${gearFields(g).findIndex((f) => f.key === key)}"]`; // i18n:ok a selector
const isTyped = (f: Facts, g: GearState, key: GearKey, value: string): boolean => {
  const typed = f.gearBox?.typed[key] ?? "";
  return isGearLength(g, key) ? Math.abs((typedLength(typed) ?? Infinity) - Number(value)) < 0.001 : Number(typed) === Number(value);
};
/** the box is open on a gear that stands somewhere */
const open = (icon: string) => (f: Facts): boolean => inBar(f, icon) && !!f.gearBox && f.toolPoints > 0;
function typeSteps(g: GearState, nums: readonly Num[], ready: (f: Facts) => boolean): Step[] {
  return nums.map(([key, value, title, say]) => ({ id: `type-${key}`, title, say, how: "click", ...(isGearLength(g, key) && Number(value) !== 0 ? { mm: [value] } : {}), when: (f: Facts) => ready(f) && !isTyped(f, g, key, value), target: [{ dom: [boxOf(g, key)] }] }));
}
const CREATE = { dom: ['[data-guide-part="boxCreate"]'] } as const;
const createStep = (when: (f: Facts) => boolean, say = "Click Create.", title = "Make it"): Step => ({ id: "create", title, say, how: "click", when, target: [CREATE] });
const updateStep = (when: (f: Facts) => boolean): Step => createStep(when, "Click Update.", "Keep the change");

// ---- the ring ----
/** the words for picking each item of the ring, and of a gear's own icon */
type Words = { title: string; say: string };
const PICK: Record<string, Words> = {
  "tool:gear": { title: "Pick Spur gear", say: "Click Spur gear in the menu." },
  "tool:ring": { title: "Pick Ring gear", say: "Click Ring gear in the menu." },
  "tool:rack": { title: "Pick Rack", say: "Click Rack in the menu." },
  "tool:planetary": { title: "Pick Planetary set", say: "Click Planetary set in the menu." },
  "tool:bevel": { title: "Pick Bevel", say: "Click Bevel in the menu." },
  "tool:spiral": { title: "Pick Spiral bevel", say: "Click Spiral bevel in the menu." },
  "tool:hypoid": { title: "Pick Hypoid spiral", say: "Click Hypoid spiral in the menu." },
  "tool:crown": { title: "Pick Crown gear", say: "Click Crown gear in the menu." },
  "tool:face": { title: "Pick Face gear", say: "Click Face gear in the menu." },
  "tool:worm": { title: "Pick Worm", say: "Click Worm in the menu." },
  "tool:wormwheel": { title: "Pick Worm wheel", say: "Click Worm wheel in the menu." },
  "tool:clock": { title: "Pick Clock gear", say: "Click Clock gear in the menu." },
  "tool:clockring": { title: "Pick Clock ring", say: "Click Clock ring in the menu." },
  "tool:clockrack": { title: "Pick Clock rack", say: "Click Clock rack in the menu." },
  "tool:gt2": { title: "Pick GT2 pulley", say: "Click GT2 pulley in the menu." },
  "tool:gt3": { title: "Pick GT3 pulley", say: "Click GT3 pulley in the menu." },
  "tool:htd5": { title: "Pick HTD 5M", say: "Click HTD 5M in the menu." },
  "tool:htd8": { title: "Pick HTD 8M", say: "Click HTD 8M in the menu." },
  "tool:sprocket": { title: "Pick ANSI sprocket", say: "Click ANSI sprocket in the menu." },
  "tool:isosprocket": { title: "Pick ISO sprocket", say: "Click ISO sprocket in the menu." },
};
const CHOOSE: Record<string, Words> = {
  "gear:edit": { title: "Choose Edit gear", say: "Click the gear icon, then Edit gear." },
  "gear:helix": { title: "Choose Helix", say: "Click the gear icon, then Helix." },
  "gear:mesh": { title: "Choose Mesh gear", say: "Click the gear icon, then Mesh gear." },
  "gear:meshring": { title: "Choose Mesh ring", say: "Click the gear icon, then Mesh ring." },
  "gear:meshrack": { title: "Choose Mesh rack", say: "Click the gear icon, then Mesh rack." },
  set: { title: "Choose Edit planetary set", say: "Click the gear icon, then Edit planetary set." },
};

type Sub = "bevels" | "crowns" | "worms" | "clockgears" | "pulleys" | "sprockets";
const OPEN: Record<Sub | "gears", { title: string; say: string }> = {
  gears: { title: "Open Gears", say: "Click Models, then Gears." },
  bevels: { title: "Open Bevel", say: "Click Models, Gears, then Bevel." },
  crowns: { title: "Open Crown", say: "Click Models, Gears, then Crown." },
  worms: { title: "Open Worm", say: "Click Models, Gears, then Worm." },
  clockgears: { title: "Open Clock", say: "Click Models, Gears, then Clock." },
  pulleys: { title: "Open Pulley", say: "Click Models, Gears, then Pulley." },
  sprockets: { title: "Open Sprocket", say: "Click Models, Gears, then Sprocket." },
};
/** open the menu, the groups (Models, Gears and the small group if it has one, in one step), the item */
function path(icon: string, item: string, sub?: Sub): Step[] {
  const away = (f: Facts): boolean => !inBar(f, icon);
  const last = sub ?? "gears";
  return [
    { id: "item", title: PICK[item]!.title, say: PICK[item]!.say, how: "ring", when: (f) => away(f) && onRing(f, last), target: [{ ringItem: item }] },
    { id: "group", title: OPEN[last].title, say: OPEN[last].say, how: "ring", when: (f) => away(f) && (onRing(f, "root") || onRing(f, "mechanisms") || (!!sub && onRing(f, "gears"))), target: [...(sub ? [{ ringItem: sub }] : []), { ringItem: "gears" }, { ringItem: "mechanisms" }] },
    { id: "ring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "menu", when: (f) => away(f) && !f.ring.open },
  ];
}

interface New {
  id: string;
  name: string;
  icon: string;
  item: string;
  sub?: Sub;
  variant: GearVariant;
  /** the numbers typed before Create, in order */
  nums?: readonly Num[];
  /** a choice of the box to press, after the numbers: its key, the choice's place, the words */
  /** what finishes it: a number of the gear made (`key=value`); left out: the gear is made */
  made?: string;
  /** the practice model (empty when left out) */
  build?: Chapter["build"];
  /** where the gear is put and the second click for its size */
  at?: readonly (readonly [number, number, number])[];
  size?: readonly (readonly [number, number, number])[];
  /** the words of the Create step */
  create?: string;
}
/** a new gear from the ring: the menu, the centre, the size (a planetary set has none), the numbers, Create */
function make(n: New): Chapter {
  const nums = n.nums ?? [];
  const sized = n.variant === "planetary";
  const here = open(n.icon);
  const ready = (f: Facts): boolean => here(f) && (sized || !!f.gearBox!.sized);
  return {
    id: n.id,
    name: n.name,
    ops: [n.icon],
    build: n.build ?? ((s) => s),
    view: "top",
    done: n.made ? [`gear:${n.made}`] : [`used:${n.icon}`],
    ...(n.made ? { wrong: { action: `used:${n.icon}` as const, say: "A number was not as asked. Try again and type each one." } } : {}),
    steps: [
      ...typeSteps(tool(n.variant), nums, ready),
      createStep(ready, n.create),
      ...(sized ? [] : [{ id: "size", title: "Set the size", say: "Move out from the middle, then click to set the size.", how: "click", when: (f: Facts) => here(f) && !f.gearBox!.sized, target: [{ spot: n.size ?? SIZE }] } as Step]),
      { id: "floor", title: "Place it", say: n.build ? "Click the top of the block." : "Click the floor near the middle.", how: "click", when: (f) => inBar(f, n.icon) && f.toolPoints === 0, target: [{ spot: n.at ?? FLOOR }] },
      ...path(n.icon, n.item, n.sub),
    ],
  };
}

// ---- the gear's own icon ----
type Noun = "gear" | "ring" | "rack" | "pulley" | "sprocket";
const NOUNS: Record<Noun, { title: string; say: string }> = {
  gear: { title: "Pick the gear", say: "Click the top of the gear." },
  ring: { title: "Pick the ring", say: "Click the top of the ring." },
  rack: { title: "Pick the rack", say: "Click the top of the rack." },
  pulley: { title: "Pick the pulley", say: "Click the top of the pulley." },
  sprocket: { title: "Pick the sprocket", say: "Click the top of the sprocket." },
};
/** pick a gear of the practice model, then its icon and a row of the list (one step: the list that is open is not a fact, and its row is pointed at once it is there) */
function onGear(item: string, words: string, at: readonly (readonly [number, number, number])[], ready: (f: Facts) => boolean, whole = false, noun: Noun = "gear"): Step[] {
  const picked = (f: Facts): boolean => (whole ? f.bodiesPicked > 0 : f.picked > 0 || f.bodiesPicked > 0);
  return [
    { id: "item", title: CHOOSE[words]!.title, say: CHOOSE[words]!.say, how: "click", when: (f) => ready(f) && picked(f), target: [{ dom: [`[data-guide-item="${item}"]`] }, { dom: ['[data-guide-act="gear"]'] }] },
    ...(whole ? [{ id: "whole", title: "Take the whole gear", say: "Now double-click the same spot.", how: "dblclick", when: (f: Facts) => ready(f) && f.picked > 0 && !picked(f), target: [{ spot: at }] } as Step] : []),
    { id: "pick", title: NOUNS[noun].title, say: NOUNS[noun].say, how: "click", when: (f) => ready(f) && f.picked === 0 && !picked(f), target: [{ spot: at }] },
  ];
}
const notMeshing = (f: Facts): boolean => free(f) || (!!f.gearBox && !f.gearBox.mesh);

interface Mesh {
  id: string;
  name: string;
  item: string;
  icon: string;
  build: Chapter["build"];
  /** the tool's state, to find the boxes */
  state: GearState;
  nums?: readonly Num[];
  /** the side the partner goes to, and the words for that click */
  aim: readonly (readonly [number, number, number])[];
  aimSay?: string;
  made?: string;
  at?: readonly (readonly [number, number, number])[];
  noun?: Noun;
}
/** a gear, rack or ring that meshes with one that is there: from its icon, the numbers, a click for the side it stands on, Create */
function mesh(m: Mesh): Chapter {
  const here = (f: Facts): boolean => inBar(f, m.icon) && !!f.gearBox?.mesh;
  const nums = m.nums ?? [];
  return {
    id: m.id,
    name: m.name,
    ops: [m.icon],
    build: m.build,
    view: "top",
    done: m.made ? [`gear:${m.made}`] : [`used:${m.icon}`],
    ...(m.made ? { wrong: { action: `used:${m.icon}` as const, say: "A number was not as asked. Try again and type each one." } } : {}),
    steps: [
      ...typeSteps(m.state, nums, (f) => here(f) && !f.gearBox!.sized),
      { id: "aim", title: "Choose its place", say: m.aimSay ?? "Click on the side where the partner should stand.", how: "click", when: (f) => here(f) && !f.gearBox!.sized, target: [{ spot: m.aim }] },
      createStep((f) => here(f) && f.gearBox!.sized),
      ...onGear(m.item, m.item, m.at ?? TOP, notMeshing, false, m.noun),
    ],
  };
}

interface Edit {
  id: string;
  name: string;
  build: Chapter["build"];
  state: GearState;
  nums: readonly Num[];
  made: string;
  item?: string;
  icon?: string;
  at?: readonly (readonly [number, number, number])[];
  whole?: boolean;
  noun?: Noun;
}
/** a number of a gear that is made is typed over, then Update */
function edit(e: Edit): Chapter {
  const icon = e.icon ?? "gear";
  const here = (f: Facts): boolean => inBar(f, icon) && !!f.gearBox?.editing;
  return {
    id: e.id,
    name: e.name,
    ops: [],
    build: e.build,
    view: "top",
    done: [`gear:${e.made}`],
    wrong: { action: `used:${icon}`, say: "A number was not as asked. Try again and type each one." },
    steps: [
      ...typeSteps(e.state, e.nums, here),
      updateStep(here),
      ...onGear(e.item ?? "gear:edit", e.icon === "planetary" ? "set" : (e.item ?? "gear:edit"), e.at ?? TOP, (f) => !f.gearBox, e.whole, e.noun),
    ],
  };
}

/** a spur gear's middle put a partner's distance from a gear that is there: the pointer offers the meshing gear, a click takes it (the way to a bevel, crown or face pair here) */
function placed(id: string, name: string, build: Chapter["build"], x: number, r: number): Chapter {
  return {
    id,
    name,
    ops: ["meshgear"],
    build,
    view: "top",
    done: ["used:meshgear"],
    wrong: { action: "used:gear", say: "That made a plain gear. Try again on the lit spots." },
    steps: [
      createStep((f) => inBar(f, "meshgear") && !!f.gearBox?.mesh && f.gearBox.sized),
      { id: "snap", title: "Click while it is orange", say: "Hold the pointer here until it turns orange, then click.", how: "click", when: (f) => inBar(f, "gear") && f.toolPoints > 0 && !f.gearBox?.sized, target: [{ spot: [[x, -r, 0]] }] },
      { id: "floor", title: "Place its middle", say: "Click here, beside the first gear.", how: "click", when: (f) => inBar(f, "gear") && f.toolPoints === 0, target: [{ spot: [[x, 0, 0]] }] },
      ...path("gear", "tool:gear"),
    ],
  };
}

/** two meshed gears turn each other: pick one, then the play button that stands by it */
function turning(id: string, name: string, build: Chapter["build"], at: readonly (readonly [number, number, number])[], say: string): Chapter {
  return {
    id,
    name,
    ops: [],
    build,
    view: "top",
    done: ["added:motion"],
    steps: [
      { id: "play", title: "Turn them", say: "Click the play button under the gear.", how: "click", when: (f) => free(f) && f.picked > 0, target: [{ dom: ['[data-guide-act^="body:play"]'] }] },
      { id: "pick", title: "Pick a gear", say, how: "click", when: (f) => free(f) && f.picked === 0, target: [{ spot: at }] },
    ],
  };
}

// ---- a keyed bore (the keyway maker, on a gear) ----
const FLAT_CHOICE = '[data-guide-toggle="2:1"]'; // i18n:ok a selector
function keyedBore(id: string, name: string, flat: boolean): Chapter {
  const here = (f: Facts): boolean => inBar(f, "keyhole") && f.toolPoints > 0 && !f.modelMaking;
  return {
    id,
    name,
    ops: [],
    build: gearAt(BORED),
    view: "top",
    done: [`gear:key:kind=${flat ? 1 : 0}`],
    wrong: { action: "model.made", say: "The other shape was cut. Try again with the one asked." },
    steps: [
      { id: "wait", title: "Wait a moment", say: "Wait while the parts go in.", how: "click", stay: true, when: (f) => inBar(f, "keyhole") && !!f.modelMaking },
      ...(flat ? [{ id: "flat", title: "Choose a flat", say: "Click Flat at the top of the box.", how: "click", when: (f: Facts) => here(f) && f.keyShape !== 1, target: [{ dom: [FLAT_CHOICE] }] } as Step] : []),
      createStep(here),
      { id: "body", title: "Pick the gear", say: "Click the top of the gear to cut into its bore.", how: "click", when: (f) => inBar(f, "keyhole") && f.toolPoints === 0, target: [{ spot: [[0, -12, 8]] }] },
      { id: "item", title: "Pick Keyed hole", say: "Click Keyed hole in the menu.", how: "ring", when: (f) => !inBar(f, "keyhole") && onRing(f, "wheels"), target: [{ ringItem: "model:keyhole" }] },
      { id: "group", title: "Open Wheels, shafts", say: "Click Models, then Wheels, shafts.", how: "ring", when: (f) => !inBar(f, "keyhole") && (onRing(f, "root") || onRing(f, "mechanisms")), target: [{ ringItem: "wheels" }, { ringItem: "mechanisms" }] },
      { id: "open", title: "Open the circle menu", say: "Right-click an empty spot.", how: "menu", when: (f) => !inBar(f, "keyhole") && !f.ring.open },
    ],
  };
}

// ---- the chapters ----
const spurCourse: readonly Chapter[] = [
  make({ id: "spur", name: "Make a spur gear", icon: "gear", item: "tool:gear", variant: "gear" }),
  make({
    id: "numbers", name: "Type the numbers", icon: "gear", item: "tool:gear", variant: "gear",
    nums: [
      ["teeth", "24", "Set the teeth", "Click the Teeth box and type 24."],
      ["module", "1.5", "Set the tooth size", "Click Module and type 1.5. Meshing gears share it."],
      ["width", "10", "Set the thickness", "Click Thickness and type 10."],
      ["bore", "8", "Set the bore", "Click Bore and type 8, the hole for a shaft."],
    ],
    made: "teeth=24", create: "Click Create. Enter does the same.",
  }),
  make({
    id: "tooth", name: "Shape the teeth", icon: "gear", item: "tool:gear", variant: "gear",
    nums: [
      ["teeth", "12", "A small gear", "Click Teeth and type 12."],
      ["module", "2", "Bigger teeth", "Click Module and type 2."],
      ["pressure", "25", "Pressure angle", "Click Pressure and type 25 for a stronger flank."],
      ["shift", "0.3", "Profile shift", "Click Shift and type 0.3. It thickens small gears' roots."],
      ["backlash", "0.2", "Play", "Click Backlash and type 0.2 to thin the teeth."],
      ["clearance", "0.3", "Root room", "Click Clearance and type 0.3."],
      ["fillet", "0.3", "Round the root", "Click Fillet and type 0.3 to round each root."],
    ],
    made: "fillet=0.3",
  }),
  make({
    id: "helical", name: "A helical gear", icon: "gear", item: "tool:gear", variant: "gear",
    nums: [["helix", "-20", "Lean the teeth", "Click Helix and type -20. A minus is left hand."], ["width", "12", "Set the thickness", "Click Thickness and type 12."]],
    made: "helix=-20",
  }),
  edit({
    id: "helix", name: "Add a helix later", build: gearAt(SPUR), state: changing(SPUR), item: "gear:helix",
    nums: [["helix", "25", "Set the angle", "Type 25 in place of the angle given."]], made: "helix=25",
  }),
  edit({
    id: "chamfer", name: "Chamfer the edges", build: gearAt(SPUR), state: changing(SPUR),
    nums: [["chamfer", "0.3", "Chamfer the tips", "Click Chamfer and type 0.3, in modules."], ["edge", "0.5", "Chamfer every edge", "Click Edge chamfer and type 0.5 mm."]],
    made: "edge=0.5",
  }),
  make({
    id: "flat", name: "A flat outline", icon: "gear", item: "tool:gear", variant: "gear",
    nums: [["width", "0", "No thickness", "Click Thickness and type 0. Only the outline is drawn."]],
    made: "flat=1",
  }),
  make({ id: "face", name: "On a face", icon: "gear", item: "tool:gear", variant: "gear", build: (s) => block(s, 60, 40, 20), at: [[0, 0, 20]], size: [[14, 0, 20]] }),
  edit({
    id: "edit", name: "Change a gear", build: gearAt(SPUR), state: changing(SPUR),
    nums: [["teeth", "30", "Change the teeth", "Click the Teeth box and type 30."], ["module", "1", "Change the module", "Click Module and type 1."]],
    made: "teeth=30",
  }),
];

const ringCourse: readonly Chapter[] = [
  make({ id: "ring", name: "Make a ring gear", icon: "ringgear", item: "tool:ring", variant: "ring" }),
  make({
    id: "ringnumbers", name: "Ring numbers", icon: "ringgear", item: "tool:ring", variant: "ring",
    nums: [["teeth", "48", "Set the teeth", "Click Teeth and type 48."], ["module", "1", "Set the tooth size", "Click Module and type 1."], ["rim", "3", "Thicken the wall", "Click Wall and type 3, in modules."], ["width", "8", "Set the thickness", "Click Thickness and type 8."]],
    made: "rim=3",
  }),
  make({
    id: "ringhelix", name: "A helical ring", icon: "ringgear", item: "tool:ring", variant: "ring",
    nums: [["helix", "15", "Lean the teeth", "Click Helix and type 15."], ["width", "10", "Set the thickness", "Click Thickness and type 10."]],
    made: "helix=15",
  }),
  make({ id: "rack", name: "Make a rack", icon: "rack", item: "tool:rack", variant: "rack" }),
  make({
    id: "racknumbers", name: "Rack numbers", icon: "rack", item: "tool:rack", variant: "rack",
    nums: [["teeth", "14", "Set the length", "Click Teeth and type 14."], ["module", "1.5", "Set the tooth size", "Click Module and type 1.5."], ["rim", "4", "Thicken the bar", "Click Base and type 4, the bar under the teeth."], ["width", "8", "Set the thickness", "Click Thickness and type 8."]],
    made: "rim=4",
  }),
  make({
    id: "rackhelix", name: "A helical rack", icon: "rack", item: "tool:rack", variant: "rack",
    nums: [["helix", "20", "Lean the teeth", "Click Helix and type 20."], ["chamfer", "0.2", "Chamfer the tips", "Click Chamfer and type 0.2."]],
    made: "helix=20",
  }),
  edit({ id: "ringedit", name: "Change a ring", build: gearAt(RING), state: changing(RING), icon: "ringgear", at: [[0, -26.5, 8]], nums: [["teeth", "50", "Change the teeth", "Click Teeth and type 50."]], made: "teeth=50" }),
];

/** a spot to the right of the practice gear */
const RIGHT = [[30, 0, 0]] as const;
const meshCourse: readonly Chapter[] = [
  mesh({ id: "gear", name: "Mesh a gear", item: "gear:mesh", icon: "meshgear", build: gearAt(SPUR), state: meshing(SPUR), aim: RIGHT }),
  mesh({
    id: "ratio", name: "Choose the ratio", item: "gear:mesh", icon: "meshgear", build: gearAt(SPUR), state: meshing(SPUR), aim: RIGHT, made: "teeth=40", aimSay: "Click to set it where the Angle box says.",
    nums: [["ratio", "2", "Set the ratio", "Click Ratio and type 2: twice the teeth."], ["angle", "90", "Set the side", "Click Angle and type 90, straight above."], ["bore", "8", "Set the bore", "Click Bore and type 8."]],
  }),
  placed("place", "Place it to mesh", gearAt(SPUR), 25, 13.75),
  mesh({ id: "ring", name: "Mesh a ring", item: "gear:meshring", icon: "meshring", build: gearAt(SPUR), state: meshing(SPUR, false, true), aim: [[0, 12, 0]], made: "teeth=50", nums: [["teeth", "50", "Set the ring's teeth", "Click Teeth and type 50."]] }),
  mesh({ id: "inring", name: "A gear inside a ring", item: "gear:mesh", icon: "meshgear", build: gearAt(RING), state: meshing(RING), aim: [[0, 14, 0]], at: [[0, -26.5, 8]], noun: "ring", made: "teeth=18", nums: [["teeth", "18", "Set its teeth", "Click Teeth and type 18."]] }),
  mesh({ id: "rack", name: "Mesh a rack", item: "gear:meshrack", icon: "meshrack", build: gearAt(SPUR), state: meshing(SPUR, true), aim: [[0, -15, 0]], made: "teeth=14", nums: [["teeth", "14", "Set the length", "Click Teeth and type 14."]], aimSay: "Click below, where the rack should lie." }),
  mesh({ id: "onrack", name: "A gear on a rack", item: "gear:mesh", icon: "meshgear", build: gearAt(RACK), state: meshing(RACK), aim: [[0, 20, 0]], at: [[0, -3, 8]], noun: "rack", made: "teeth=18", aimSay: "Click above the rack.", nums: [["teeth", "18", "Set the teeth", "Click Teeth and type 18."], ["offset", "8", "Slide it along", "Click Offset and type 8: how far along the rack."], ["bore", "6", "Set the bore", "Click Bore and type 6."]] }),
  turning("turn", "Turn meshed gears", pair, TOP, "Click the top of the left gear."),
  keyedBore("key", "A keyed bore", false),
  keyedBore("flat", "A bore with a flat", true),
];

const planetaryCourse: readonly Chapter[] = [
  make({ id: "set", name: "Make a set", icon: "planetary", item: "tool:planetary", variant: "planetary" }),
  make({ id: "ratio", name: "Choose the ratio", icon: "planetary", item: "tool:planetary", variant: "planetary", made: "set:planets=4", nums: [["ratio", "4", "Set the ratio", "Click Ratio and type 4. The teeth follow."], ["planets", "4", "Set the planets", "Click Planets and type 4."]] }),
  make({
    id: "teeth", name: "Teeth and sizes", icon: "planetary", item: "tool:planetary", variant: "planetary", made: "set:sun=20",
    nums: [["sun", "20", "Sun teeth", "Click Sun teeth and type 20."], ["planet", "16", "Planet teeth", "Click Planet teeth and type 16. The ring follows."], ["module", "1.5", "Tooth size", "Click Module and type 1.5."], ["bore", "8", "Sun's hole", "Click Sun bore and type 8."], ["rim", "3", "Ring wall", "Click Wall and type 3."]],
  }),
  make({
    id: "uneven", name: "Planets that will not fit", icon: "planetary", item: "tool:planetary", variant: "planetary", made: "set:spacing=1",
    nums: [["planets", "5", "Ask for five", "Click Planets and type 5. The box says why not."], ["spacing", "1", "Space them unevenly", "Click Spacing and type 1."]],
  }),
  make({
    id: "carrier", name: "Carrier and pins", icon: "planetary", item: "tool:planetary", variant: "planetary", made: "set:carrier=3",
    nums: [["carrier", "3", "Add a carrier", "Click Carrier and type 3, its plate's thickness."], ["pin", "5", "Pin size", "Click Pin and type 5."], ["pingap", "0.3", "Pin room", "Click Pin gap and type 0.3."], ["plategap", "0.5", "Lower the plate", "Click Plate gap and type 0.5."]],
  }),
  make({
    id: "housing", name: "Housing and cap", icon: "planetary", item: "tool:planetary", variant: "planetary", made: "set:housingCap=2",
    nums: [["housing", "3", "Add a housing", "Click Housing and type 3, the tube's wall."], ["cap", "2", "Close one end", "Click Housing cap and type 2."], ["housingfit", "0.3", "Loosen the fit", "Click Housing fit and type 0.3."]],
  }),
  make({
    id: "helical", name: "A helical set", icon: "planetary", item: "tool:planetary", variant: "planetary", made: "set:helix=15",
    nums: [["helix", "15", "Lean the teeth", "Click Helix and type 15."], ["width", "10", "Set the thickness", "Click Width and type 10."], ["chamfer", "0.2", "Chamfer the tips", "Click Chamfer and type 0.2."]],
  }),
  edit({
    id: "edit", name: "Change a set", build: planetary, state: changingSet, icon: "planetary", at: [[-4.5, 0, 8]], whole: true,
    nums: [["planets", "4", "Change the planets", "Click the Planets box and type 4."]], made: "set:planets=4",
  }),
  turning("turn", "Turn the set", planetary, [[-4.5, 0, 8]], "Click the top of the sun, in the middle."),
];

const bevel = (id: string, name: string, icon: string, item: string, variant: GearVariant, sub: "bevels" | "crowns", nums?: readonly Num[], made?: string): Chapter => make({ id, name, icon, item, variant, sub, ...(nums ? { nums, made: made! } : {}) });
const bevelCourse: readonly Chapter[] = [
  bevel("bevel", "Make a bevel gear", "bevelgear", "tool:bevel", "bevel", "bevels"),
  bevel("numbers", "Bevel numbers", "bevelgear", "tool:bevel", "bevel", "bevels", [["teeth", "16", "Set the teeth", "Click Teeth and type 16."], ["mate", "32", "The other gear", "Click Mate teeth and type 32."], ["shaft", "75", "Angle of the shafts", "Click Shaft angle and type 75."], ["face", "0.25", "Width of the teeth", "Click Face width and type 0.25."], ["bore", "8", "Set the bore", "Click Bore and type 8."]], "mate=32"),
  placed("bevelmesh", "Mesh the bevel pair", gearAt(BEVEL), 40, 21),
  bevel("spiral", "Make a spiral bevel", "spiralbevel", "tool:spiral", "spiral", "bevels", [["spiral", "35", "Curve the teeth", "Click Spiral angle and type 35."]], "spiral=35"),
  bevel("hypoid", "Make a hypoid pair", "hypoidbevel", "tool:hypoid", "spiral", "bevels", [["hypoid", "4", "Offset the axes", "Click Hypoid offset and type 4."]], "offset=4"),
  bevel("crown", "Make a crown gear", "crowngear", "tool:crown", "crown", "crowns", [["teeth", "36", "Set the teeth", "Click Teeth and type 36."], ["mate", "17", "Its pinion", "Click Pinion teeth and type 17."], ["inner", "30", "Where teeth start", "Click Inner radius and type 30."], ["width", "5", "Set the plate", "Click Thickness and type 5."]], "mate=17"),
  placed("crownmesh", "Add the crown's pinion", gearAt(CROWN), 58, 19),
  bevel("face", "Make a face gear", "facegear", "tool:face", "face", "crowns", [["teeth", "36", "Set the teeth", "Click Teeth and type 36."], ["mate", "13", "Its pinion", "Click Pinion teeth and type 13."]], "mate=13"),
  placed("facemesh", "Add the face pinion", gearAt(FACE), 54, 15),
];

const wormCourse: readonly Chapter[] = [
  make({ id: "worm", name: "Make a worm", icon: "worm", item: "tool:worm", sub: "worms", variant: "worm" }),
  make({
    id: "numbers", name: "Worm numbers", icon: "worm", item: "tool:worm", sub: "worms", variant: "worm", made: "teeth=2",
    nums: [["teeth", "2", "Two threads", "Click Starts and type 2: a faster drive."], ["diameter", "24", "Set the size", "Click Diameter and type 24."], ["length", "60", "Set the length", "Click Length and type 60."], ["journal", "6", "Plain ends", "Click Journal and type 6, shaft left at each end."], ["runout", "8", "Fade the thread", "Click Run-out and type 8."], ["bore", "6", "Set the bore", "Click Bore and type 6."]],
  }),
  make({ id: "wheel", name: "Make a worm wheel", icon: "wormwheel", item: "tool:wormwheel", sub: "worms", variant: "wormwheel" }),
  make({
    id: "wheelnumbers", name: "Wheel numbers", icon: "wormwheel", item: "tool:wormwheel", sub: "worms", variant: "wormwheel", made: "teeth=40",
    nums: [["teeth", "40", "Set the teeth", "Click Teeth and type 40."], ["starts", "2", "Match the worm", "Click Starts and type 2, as the worm has."], ["diameter", "24", "Match the size", "Click Worm diameter and type 24."], ["width", "12", "Set the width", "Click Width and type 12."]],
  }),
];

const clockCourse: readonly Chapter[] = [
  make({ id: "clock", name: "Make a clock gear", icon: "clockgear", item: "tool:clock", sub: "clockgears", variant: "clock" }),
  make({
    id: "numbers", name: "Clock tooth shape", icon: "clockgear", item: "tool:clock", sub: "clockgears", variant: "clock", made: "circle=2.5",
    nums: [["teeth", "30", "Set the teeth", "Click Teeth and type 30."], ["circle", "2.5", "Rolling circle", "Click Circle and type 2.5. Meshing gears share it."], ["addendum", "1.2", "Tooth height", "Click Addendum and type 1.2."], ["dedendum", "1.4", "Gap depth", "Click Dedendum and type 1.4."], ["bore", "5", "Set the bore", "Click Bore and type 5."]],
  }),
  make({ id: "clockring", name: "Make a clock ring", icon: "clockring", item: "tool:clockring", sub: "clockgears", variant: "clockring", made: "rim=3", nums: [["rim", "3", "Thicken the wall", "Click Wall and type 3."]] }),
  make({ id: "clockrack", name: "Make a clock rack", icon: "clockrack", item: "tool:clockrack", sub: "clockgears", variant: "clockrack", made: "rim=3", nums: [["rim", "3", "Thicken the bar", "Click Base and type 3."]] }),
  mesh({ id: "clockmesh", name: "Mesh a clock gear", item: "gear:mesh", icon: "meshgear", build: gearAt(CLOCK), state: meshing(CLOCK), aim: [[30, 0, 0]], at: [[0, -10, 6]], made: "teeth=10", nums: [["teeth", "10", "A small partner", "Click Teeth and type 10."]] }),
];

const pulley = (id: string, name: string, icon: string, item: string, variant: GearVariant, nums?: readonly Num[], made?: string): Chapter => make({ id, name, icon, item, variant, sub: "pulleys", ...(nums ? { nums, made: made! } : {}) });
const pulleyCourse: readonly Chapter[] = [
  pulley("gt2", "GT2 pulley", "txtGT2", "tool:gt2", "gt2", [["teeth", "30", "Set the grooves", "Click Teeth and type 30."], ["clearance", "0.1", "Loosen the grooves", "Click Clearance and type 0.1 mm."], ["bore", "6", "Set the bore", "Click Bore and type 6."]], "teeth=30"),
  pulley("gt3", "GT3 pulley", "txtGT3", "tool:gt3", "gt3"),
  pulley("htd5", "HTD 5M pulley", "txt5M", "tool:htd5", "htd5"),
  pulley("htd8", "HTD 8M pulley", "txt8M", "tool:htd8", "htd8"),
  mesh({ id: "belt", name: "A belt's other pulley", item: "gear:mesh", icon: "meshgear", build: gearAt(PULLEY), state: meshing(PULLEY), aim: [[14, -14, 0]], at: [[0, -8, 8]], noun: "pulley", made: "teeth=20", aimSay: "Click to set where it stands.", nums: [["teeth", "20", "Set the grooves", "Click Teeth and type 20."], ["distance", "60", "Set the spacing", "Click Distance and type 60, between the centres."], ["bore", "5", "Set the bore", "Click Bore and type 5."]] }),
  make({ id: "sprocket", name: "ANSI sprocket", icon: "sprocket", item: "tool:sprocket", sub: "sprockets", variant: "sprocket", made: "chain=25", nums: [["teeth", "24", "Set the teeth", "Click Teeth and type 24."], ["chain", "25", "Pick the chain", "Click Chain and type 25."], ["bore", "8", "Set the bore", "Click Bore and type 8."]] }),
  make({ id: "ownchain", name: "Your own chain", icon: "sprocket", item: "tool:sprocket", sub: "sprockets", variant: "sprocket", made: "roller=6", nums: [["pitch", "10", "Chain pitch", "Click Pitch and type 10."], ["roller", "6", "Roller size", "Click Roller and type 6."]] }),
  make({ id: "iso", name: "ISO sprocket", icon: "isosprocket", item: "tool:isosprocket", sub: "sprockets", variant: "isosprocket", made: "fit=1", nums: [["chain", "10", "Pick the chain", "Click Chain and type 10."], ["fit", "1", "Loose teeth", "Click Fit and type 1. 0 is tight."]] }),
  mesh({ id: "chain", name: "A chain's other wheel", item: "gear:mesh", icon: "meshgear", build: gearAt(SPROCKET), state: meshing(SPROCKET), aim: [[45, 0, 0]], at: [[0, -20, 6]], noun: "sprocket", made: "teeth=12", aimSay: "Click to set where it stands.", nums: [["teeth", "12", "Set the teeth", "Click Teeth and type 12."], ["distance", "100", "Set the spacing", "Click Distance and type 100."]] }),
];

const course = (id: string, name: string, chapters: readonly Chapter[]): Course => ({ id, name, group: "Gears", chapters });

export const GEARS: readonly Course[] = [
  course("gear-spur", "Spur gears", spurCourse),
  course("gear-ring", "Ring gears and racks", ringCourse),
  course("gear-mesh", "Meshing gears", meshCourse),
  course("gear-planetary", "Planetary set", planetaryCourse),
  course("gear-bevel", "Bevel and crown", bevelCourse),
  course("gear-worm", "Worm", wormCourse),
  course("gear-clock", "Clock gears", clockCourse),
  course("gear-pulley", "Pulleys and sprockets", pulleyCourse),
];
