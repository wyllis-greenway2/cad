// The mini lessons of the Models group (`dec_mini_lessons`): drives, engine parts, the bearing, wheels, keys and keyways.
// A model is taken from the ring and put on the floor, or cut into a round block; the parts that fit a keyed hole or shaft are taken from the icon on the part.
import { column, free, inBar, XY, type Chapter, type Course, type Must, type Step } from "./kit.ts";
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

/** a model cut into the round block: pick it, click the block, Create */
function cutInto(id: string, name: string, kind: string, item: ModelKind, itemName: string): Chapter {
  return {
    id,
    name,
    ops: [kind],
    build: (s) => column(s, 30, H),
    done: ["model.made"],
    must: only(kind),
    steps: [
      wait(kind),
      create(kind),
      { id: "body", title: "Pick the round block", say: "Click the top of the round block.", how: "click", when: (f) => inBar(f, kind) && f.toolPoints === 0, target: [{ spot: [[0, 0, H]] }] },
      ...pick(kind, `model:${item}`, itemName, WHEEL_PATH),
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

export const MODELS: readonly Course[] = [
  {
    id: "drives",
    name: "Drives",
    group: "Models",
    chapters: [
      placed("gearbox", "Gearbox", "gearbox", "gearbox", "Gearbox", [["gears", "Gears"]]),
      placed("differential", "Differential", "differential", "differential", "Differential", DRIVE_PATH),
      placed("cycloidal", "Cycloidal drive", "cycloidal", "cycloidal", "Cycloidal drive", DRIVE_PATH),
    ],
  },
  {
    id: "engine",
    name: "Engine parts",
    group: "Models",
    chapters: [
      placed("engine", "Piston engine", "engine", "engine", "Piston engine", ENGINE_PATH),
      placed("piston", "Piston", "piston", "piston", "Piston", ENGINE_PATH),
      placed("rod", "Connecting rod", "rod", "rod", "Connecting rod", ENGINE_PATH),
    ],
  },
  {
    id: "bearing",
    name: "Bearing",
    group: "Models",
    chapters: [placed("ball", "Ball bearing", "bearing", "ballbearing", "Deep groove", [["bearings", "Bearings"]])],
  },
  {
    id: "wheels",
    name: "Wheels",
    group: "Models",
    chapters: [
      placed("wheel", "Wheel", "wheel", "wheel", "Wheel", WHEEL_PATH),
      cutInto("spokes", "Cut spokes", "wheelcut", "wheelcut", "Cut spokes"),
    ],
  },
  {
    id: "keys",
    name: "Keys and keyways",
    group: "Models",
    chapters: [
      cutInto("hole", "Keyed hole", "keyhole", "keyhole", "Keyed hole"),
      placed("shaft", "Keyed shaft", "keyshaft", "keyshaft", "Keyed shaft", WHEEL_PATH),
      mate("toshaft", "Shaft to bore", "hole", "keyway:meshshaft", "Mesh a shaft", "keyshaft", [18, 0, H]),
      mate("tobore", "Bore to shaft", "shaft", "keyway:meshbore", "Mesh a bore", "keyhole", [0, -5, 0]),
      mate("key", "Make the key", "hole", "keyway:key", "Make the key", "keyshaft", [18, 0, H]),
    ],
  },
];

