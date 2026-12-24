// The mini lessons of the Models group (`dec_mini_lessons`): drives, engine parts, the bearing, wheels, keys and keyways.
// A model is taken from the ring and put on the floor, or cut into a round block; the parts that fit a keyed hole or shaft are taken from the icon on the part.
import { column, free, inBar, XY, type Chapter, type Course, type Must, type Step } from "./kit.ts";
import type { Facts } from "../facts.ts";
import { run, scene, type Session } from "../../session.ts";
import { armModel } from "../../tools.ts";
import { modelBuilding, nextPartCommand, partIds, keywayCommand } from "../../modeltool.ts";
import type { ModelKind } from "../../../operation/modelkinds.ts";

const CREATE = ['[data-guide-part="boxCreate"]'];
/** the round block's height */
const H = 10;

/** the model asked for, not another one: its own tool is still in the bar when the last part is in */
const only = (kind: string): Must => ({ ok: (f) => f.bar === kind, say: "That was another model. Try again." });

/** the steps that take a model from the ring: `path` is the groups under Models that lead to it, the outer first */
function pick(kind: string, item: string, name: string, path: readonly (readonly [string, string])[]): Step[] {
  const names = ["Models", ...path.map(([, n]) => n), name];
  return [
    { id: "item", title: `Pick ${name}`, say: `Click ${names.slice(0, -1).join(", ")}, then ${name}.`, how: "ring", when: (f) => !inBar(f, kind) && f.ring.open, target: [{ ringItem: item }, ...[...path].reverse().map(([id]) => ({ ringItem: id })), { ringItem: "mechanisms" }] },
    { id: "ring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "rightclick", when: (f) => free(f) && f.picked === 0 },
  ];
}
/** while a model of many parts goes in */
const wait = (kind: string): Step => ({ id: "wait", title: "Wait a moment", say: "Wait while the parts go in.", how: "click", stay: true, when: (f) => inBar(f, kind) && !!f.modelMaking });
const create = (kind: string): Step => ({ id: "create", title: "Make it", say: "Click Create.", how: "click", when: (f) => inBar(f, kind) && f.toolPoints > 0 && !!f.toolSized && !f.modelMaking, target: [{ dom: CREATE }] });

/** a model put on the floor: a click for its middle, a click for its size, Create */
function placed(id: string, name: string, kind: string, item: ModelKind, itemName: string, path: readonly (readonly [string, string])[]): Chapter {
  return {
    id,
    name,
    ops: [kind],
    build: (s) => s,
    done: ["model.made"],
    must: only(kind),
    steps: [
      wait(kind),
      create(kind),
      { id: "size", title: "Set its size", say: "Click here to set the size.", how: "click", when: (f) => inBar(f, kind) && f.toolPoints > 0 && !f.toolSized, target: [{ spot: [[40, 0, 0]] }] },
      { id: "place", title: "Place it", say: "Click the middle of the floor.", how: "click", when: (f) => inBar(f, kind) && f.toolPoints === 0, target: [{ spot: [[0, 0, 0]] }] },
      ...pick(kind, `model:${item}`, itemName, path),
    ],
  };
}

const DRIVE_PATH = [["drives", "Drives"]] as const;
const ENGINE_PATH = [["drives", "Drives"], ["engines", "Engine"]] as const;
const WHEEL_PATH = [["wheels", "Wheels, shafts"]] as const;

/** a thing set in the model's box before Create: a button of a choice (`pick`), or a number typed in a box */
interface Setting { field: number; value: string; pick?: true; title: string; say: string }
const choose = (field: number, value: number, title: string, say: string): Setting => ({ field, value: String(value), pick: true, title, say });
const number = (field: number, value: number, title: string, say: string): Setting => ({ field, value: String(value), title, say });
const target = (x: Setting): string => (x.pick ? `[data-guide-pick="${x.field}:${x.value}"]` : `[data-guide-field="${x.field}"]`);
const set = (f: Facts, x: Setting): boolean => f.box?.typed[x.field] === x.value;
const setting = (kind: string, x: Setting, i: number): Step => ({ id: `set.${i}`, title: x.title, say: x.say, how: x.pick ? "click" : "type", stay: true, when: (f) => inBar(f, kind) && !!f.toolSized && !f.modelMaking && !!f.box && !set(f, x), target: [{ dom: [target(x)] }] });

/** a model put on the floor and then set in its box: place, size, set each thing, Create */
function tuned(id: string, name: string, kind: string, item: ModelKind, itemName: string, path: readonly (readonly [string, string])[], settings: readonly Setting[]): Chapter {
  const c = placed(id, name, kind, item, itemName, path);
  const [waiting, made, ...rest] = c.steps as Step[];
  return { ...c, ops: [], steps: [waiting!, { ...made!, when: (f) => made!.when(f) && settings.every((x) => set(f, x)) }, ...settings.map((x, i) => setting(kind, x, i)), ...rest] };
}

/** a model made, then changed: Create, another size, Update, Done */
function changed(id: string, name: string, kind: string, item: ModelKind, itemName: string, path: readonly (readonly [string, string])[], x: Setting): Chapter {
  const { must: _atModel, ...c } = placed(id, name, kind, item, itemName, path); // (finished by Done, when the tool is gone from the bar: that model's check would refuse it)
  const [waiting, made, ...rest] = c.steps as Step[];
  const up = (f: Facts): boolean => inBar(f, kind) && !!f.box?.made && !f.modelMaking;
  return {
    ...c,
    ops: [],
    done: ["removed:modelbox"],
    steps: [
      waiting!,
      { id: "done", title: "Finish", say: "Click Done.", how: "click", stay: true, when: (f) => up(f) && set(f, x) && !f.box!.changed, target: [{ dom: CREATE }] },
      { id: "update", title: "Make the change", say: "Click Update.", how: "click", stay: true, when: (f) => up(f) && set(f, x) && f.box!.changed, target: [{ dom: CREATE }] },
      { id: "change", title: x.title, say: x.say, how: "type", stay: true, when: (f) => up(f) && !set(f, x), target: [{ dom: [target(x)] }] },
      { ...made!, when: (f) => made!.when(f) && !f.box?.made },
      ...rest,
    ],
  };
}

/** a model cut into the round block: pick it, click the block, Create */
function cutInto(id: string, name: string, kind: string, item: ModelKind, itemName: string, settings: readonly Setting[] = []): Chapter {
  return {
    id,
    name,
    ops: settings.length ? [] : [kind],
    build: (s) => column(s, 30, H),
    done: ["model.made"],
    must: only(kind),
    steps: [
      wait(kind),
      { ...create(kind), when: (f) => create(kind).when(f) && settings.every((x) => set(f, x)) },
      ...settings.map((x, i) => setting(kind, x, i)),
      ...pick(kind, `model:${item}`, itemName, WHEEL_PATH).map((x) => ({ ...x, when: x.id === "ring" ? (f: Facts) => free(f) && f.picked > 0 : x.when })),
      { id: "body", title: "Pick the round block", say: "Click the top of the round block.", how: "click", when: (f) => free(f) && f.picked === 0, target: [{ spot: [[0, 0, H]] }] },
    ],
  };
}

/** a keyed hole in the round block, or a keyed shaft, made with the usual numbers */
function keyed(base: Session, role: "hole" | "shaft"): Session {
  let s = role === "hole" ? column(base, 30, H) : base;
  const tool = armModel(role === "hole" ? "keyhole" : "keyshaft");
  // the block's numbers are said, not read from its body: on a page just loaded the kernel has not made the body yet, and the hole would be made beside the block instead of in it
  const host = `x_${s.history.scene.steps.at(-1)?.id}`;
  const at = [0, 0, role === "hole" ? H / 2 : 0] as const;
  const fill = role === "hole" ? { fill: { center: at, normal: [0, 0, -1] as const, cut: { outer: 30, bore: 0, thickness: H, root: 0, host } } } : {};
  const b = modelBuilding(scene(s), { ...tool, plane: XY, points: [at], cursor: at, sized: true, ...fill });
  if (!b.ok) return s;
  const c = nextPartCommand(scene(s), b.value);
  if (!c.ok) return s;
  const record = keywayCommand(scene(s), { ...b.value, ids: { [b.value.build.parts[0]!.label]: partIds(c.value) } });
  s = run(s, { type: "batch", commands: [c.value, ...record] }, { watchAll: true }); // (the block before it may still be with the kernel)
  return s;
}

/** the part that goes with a keyed one: select it, its gear icon, the row, Create */
function mate(id: string, name: string, role: "hole" | "shaft", item: string, row: string, kind: string, spot: readonly [number, number, number]): Chapter {
  return {
    id,
    name,
    ops: [],
    build: (s) => keyed(s, role),
    done: ["model.made"],
    must: only(kind),
    steps: [
      wait(kind),
      create(kind),
      { id: "row", title: row, say: `Click the gear icon, then ${row}.`, how: "click", when: (f) => free(f) && f.picked > 0, target: [{ dom: [`[data-guide-item="${item}"]`, '[data-guide-act="gear"]'] }] },
      { id: "part", title: `Pick the keyed ${role}`, say: role === "hole" ? "Click the top of the round block." : "Click the side of the shaft.", how: "click", when: (f) => free(f) && f.picked === 0, target: [{ spot: [spot] }] },
    ],
  };
}

const GEARS = [["gears", "Gears"]] as const;
const BEARINGS = [["bearings", "Bearings"]] as const;

export const MODELS: readonly Course[] = [
  {
    id: "drives",
    name: "Drives",
    group: "Models",
    chapters: [
      placed("gearbox", "Gearbox", "gearbox", "gearbox", "Gearbox", GEARS),
      tuned("stages", "Gearbox: stages and teeth", "gearbox", "gearbox", "Gearbox", GEARS, [number(1, 3, "Stages", "Type 3 in Stages, then press Tab."), number(3, 48, "Big gear", "Type 48 in the gear box, then press Tab.")]),
      changed("change", "Change a made model", "gearbox", "gearbox", "Gearbox", GEARS, number(1, 1, "One stage", "Type 1 in Stages, then press Tab.")),
      placed("differential", "Differential", "differential", "differential", "Differential", DRIVE_PATH),
      tuned("diffnumbers", "Differential: the drive gear", "differential", "differential", "Differential", DRIVE_PATH, [number(10, 50, "Drive gear", "Type 50 in the drive gear box, then press Tab."), number(1, 20, "Side gears", "Type 20 in the side gear box, then press Tab.")]),
      placed("cycloidal", "Cycloidal drive", "cycloidal", "cycloidal", "Cycloidal drive", DRIVE_PATH),
      tuned("cyclonumbers", "Cycloidal: pins and ratio", "cycloidal", "cycloidal", "Cycloidal drive", DRIVE_PATH, [number(1, 16, "More pins", "Type 16 in Pins, then press Tab. The ratio goes up.")]),
    ],
  },
  {
    id: "engine",
    name: "Engine parts",
    group: "Models",
    chapters: [
      placed("engine", "Piston engine", "engine", "engine", "Piston engine", ENGINE_PATH),
      tuned("enginepreset", "Engine: a known size", "engine", "engine", "Piston engine", ENGINE_PATH, [choose(1, 2, "A preset", "Click GX160.")]),
      placed("piston", "Piston", "piston", "piston", "Piston", ENGINE_PATH),
      tuned("pistonshape", "Piston: material and crown", "piston", "piston", "Piston", ENGINE_PATH, [choose(4, 2, "Material", "Click Forged aluminium."), choose(8, 1, "The crown", "Click Dome.")]),
      tuned("pistonpin", "Piston: pin and skirt", "piston", "piston", "Piston", ENGINE_PATH, [choose(31, 1, "The skirt", "Click Oval, tapered."), choose(40, 1, "The pin", "Click Hollow."), choose(54, 1, "Keep the pin in", "Click Circlips.")]),
      placed("rod", "Connecting rod", "rod", "rod", "Connecting rod", ENGINE_PATH),
      tuned("rodshape", "Rod: pockets, oil and bolts", "rod", "rod", "Connecting rod", ENGINE_PATH, [choose(10, 1, "Pockets", "Click One long."), choose(12, 1, "Oil", "Click Drilled."), choose(14, 1, "Small end", "Click Bush."), choose(18, 1, "Bolts", "Click Bolts.")]),
    ],
  },
  {
    id: "bearing",
    name: "Bearing",
    group: "Models",
    chapters: [
      placed("ball", "Ball bearing", "bearing", "ballbearing", "Deep groove", BEARINGS),
      tuned("number", "A catalogue number", "bearing", "ballbearing", "Deep groove", BEARINGS, [number(2, 6204, "Bearing number", "Type 6204 in the number box, then press Tab.")]),
      tuned("own", "Your own sizes", "bearing", "ballbearing", "Deep groove", BEARINGS, [choose(1, 1, "Your own", "Click Your own. Every size can then be set.")]),
    ],
  },
  {
    id: "wheels",
    name: "Wheels",
    group: "Models",
    chapters: [
      placed("wheel", "Wheel", "wheel", "wheel", "Wheel", WHEEL_PATH),
      tuned("spokecount", "Spokes and twist", "wheel", "wheel", "Wheel", WHEEL_PATH, [number(8, 6, "Spokes", "Type 6 in Spokes, then press Tab."), number(11, 20, "Twist", "Type 20 in the spiral box, then press Tab.")]),
      tuned("edges", "Round or chamfered", "wheel", "wheel", "Wheel", WHEEL_PATH, [choose(21, 1, "Chamfer", "Click C: the edge is chamfered, not round.")]),
      cutInto("spokes", "Cut spokes", "wheelcut", "wheelcut", "Cut spokes"),
    ],
  },
  {
    id: "keys",
    name: "Keys and keyways",
    group: "Models",
    chapters: [
      cutInto("hole", "Keyed hole", "keyhole", "keyhole", "Keyed hole"),
      cutInto("flat", "A flat or a spline hole", "keyhole", "keyhole", "Keyed hole", [choose(2, 1, "Flat", "Click Flat. Key and Spline are the others.")]),
      placed("shaft", "Keyed shaft", "keyshaft", "keyshaft", "Keyed shaft", WHEEL_PATH),
      tuned("shaftends", "Shaft: ends and key", "keyshaft", "keyshaft", "Keyed shaft", WHEEL_PATH, [choose(8, 1, "Where", "Click Far end."), choose(10, 1, "With its key", "Click Yes.")]),
      tuned("spline", "A splined shaft", "keyshaft", "keyshaft", "Keyed shaft", WHEEL_PATH, [choose(1, 2, "Spline", "Click Spline.")]),
      mate("toshaft", "Shaft to bore", "hole", "keyway:meshshaft", "Mesh a shaft", "keyshaft", [18, 0, H]),
      mate("tobore", "Bore to shaft", "shaft", "keyway:meshbore", "Mesh a bore", "keyhole", [0, -5, 0]),
      mate("key", "Make the key", "hole", "keyway:key", "Make the key", "keyshaft", [18, 0, H]),
    ],
  },
];
