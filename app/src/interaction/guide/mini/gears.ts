// The mini lessons of the Gears group (`dec_mini_lessons`): every gear tool of the ring, the Mesh items on a gear's own icon, and changing a gear that is made.
// A gear is made on an empty floor: its ring item, a click on the floor (the box opens), Create. A mesh or a change starts from a gear built here from fixed numbers.
import { free, inBar, onRing, XY, type Chapter, type Course, type Must, type Step } from "./kit.ts";
import type { Facts } from "../facts.ts";
import type { GearSpec } from "../../../operation/gear.ts";
import type { PlanetarySpec } from "../../../operation/planetary.ts";
import { nextId } from "../../../operation/scene.ts";
import { run, scene, type Session } from "../../session.ts";

const gearAt = (spec: GearSpec) => (s: Session): Session => run(s, { type: "gear", id: nextId(scene(s), "g"), plane: XY, at: [0, 0, 0], spec });
/** small, so the list under a gear's icon stays on the screen */
const SPUR: GearSpec = { teeth: 20, module: 1.25, width: 8, bore: 6, backlash: 0.1 };
const spur = gearAt(SPUR);
const PULLEY = gearAt({ teeth: 40, module: 2, pulley: "2GT", width: 8, bore: 6 });
const SET: PlanetarySpec = { sun: 18, planet: 18, planets: 3, module: 0.8, width: 8 };
const planetary = (s: Session): Session => run(s, { type: "planetary", id: nextId(scene(s), "q"), plane: XY, at: [0, 0, 0], spec: SET });

/** where a new gear is put: on the floor, a little off the middle */
const FLOOR = [[0, -10, 0]] as const;
/** a second click this far from the first gives a gear of a practice size */
const SIZE = [[22, -10, 0]] as const;
const CREATE = { dom: ['[data-guide-part="boxCreate"]'] } as const;
const NAMES: Record<string, string> = { gears: "Gears", bevels: "Bevel", crowns: "Crown", worms: "Worm", clockgears: "Clock", pulleys: "Pulley", sprockets: "Sprocket" };

/** make one from the ring: the menu (Models, Gears and the small group if it has one, in one step), the item, the centre on the floor, the size, Create */
function make(id: string, name: string, item: string, itemName: string, icon: string, sub?: "bevels" | "crowns" | "worms" | "clockgears" | "pulleys" | "sprockets"): Chapter {
  const away = (f: Facts): boolean => !inBar(f, icon);
  const last = sub ?? "gears";
  const steps: Step[] = [
    { id: "create", title: "Make it", say: "Click Create.", how: "click", when: (f) => inBar(f, icon) && !!f.toolSized, target: [CREATE] },
    { id: "size", title: "Set the size", say: "Click a little way off.", how: "click", when: (f) => inBar(f, icon) && f.toolPoints > 0 && !f.toolSized, target: [{ spot: SIZE }] },
    { id: "floor", title: "Place it", say: "Click the floor near the middle.", how: "click", when: (f) => inBar(f, icon) && f.toolPoints === 0, target: [{ spot: FLOOR }] },
    { id: "item", title: `Pick ${itemName}`, say: `Click ${itemName} in the menu.`, how: "ring", when: (f) => away(f) && onRing(f, last), target: [{ ringItem: item }] },
    { id: "group", title: sub ? `Open ${NAMES[sub]!}` : "Open Gears", say: sub ? `Click Models, Gears, then ${NAMES[sub]!}.` : "Click Models, then Gears.", how: "ring", when: (f) => away(f) && (onRing(f, "root") || onRing(f, "mechanisms") || (!!sub && onRing(f, "gears"))), target: [...(sub ? [{ ringItem: sub }] : []), { ringItem: "gears" }, { ringItem: "mechanisms" }] },
    { id: "ring", title: "Open the circle menu", say: "Right-click an empty spot.", how: "rightclick", when: (f) => away(f) && !f.ring.open },
  ];
  return { id, name, ops: [icon], build: (s) => s, view: "top", done: [`used:${icon}`], steps };
}

/** the two steps that press an item on the icon of a gear of the practice model: pick the gear, then its icon and the item (one step: the list that is open is not a fact, and its item is pointed at once it is there) */
function onGear(item: string, itemName: string, at: readonly (readonly [number, number, number])[], ready: (f: Facts) => boolean, whole = false, noun = "gear"): Step[] {
  const picked = (f: Facts): boolean => (whole ? f.bodiesPicked > 0 : f.picked > 0);
  return [
    { id: "item", title: `Choose ${itemName}`, say: `Click the gear icon, then ${itemName}.`, how: "click", when: (f) => ready(f) && picked(f), target: [{ dom: [`[data-guide-item="${item}"]`] }, { dom: ['[data-guide-act="gear"]'] }] },
    ...(whole ? [{ id: "whole", title: "Take the whole gear", say: "Now double-click the same spot.", how: "dblclick", when: (f: Facts) => ready(f) && f.picked > 0 && !picked(f), target: [{ spot: at }] } as Step] : []),
    { id: "pick", title: `Pick the ${noun}`, say: `Click the top of the ${noun}.`, how: "click", when: (f) => ready(f) && f.picked === 0, target: [{ spot: at }] },
  ];
}
const TOP = [[0, -8, 8]] as const;

/** a gear that meshes with the one there: it is made from the gear's icon */
function mesh(id: string, name: string, item: string, itemName: string, icon: string, build: (s: Session) => Session, at = TOP, noun = "gear"): Chapter {
  return {
    id,
    name,
    ops: [icon],
    build,
    view: "top",
    done: [`used:${icon}`],
    steps: [
      { id: "create", title: "Make it", say: "Click Create.", how: "click", when: (f) => inBar(f, icon), target: [CREATE] },
      ...onGear(item, itemName, at, free, false, noun),
    ],
  };
}

/** a number of a gear that is made is typed over: its box, then Enter */
function change(id: string, name: string, item: string, itemName: string, icon: string, field: number, title: string, say: string, build: (s: Session) => Session, at: readonly (readonly [number, number, number])[] = TOP, whole = false): Chapter {
  return {
    id,
    name,
    ops: [],
    build,
    view: "top",
    done: [`used:${icon}`],
    steps: [
      { id: "type", title, say, how: "type", when: (f) => inBar(f, icon), target: [{ dom: [`input[data-guide-field="${field}"]`] }] },
      ...onGear(item, itemName, at, free, whole),
    ],
  };
}

// ---- a change of a gear must be the one asked for ----
const MUST: Readonly<Record<string, Must>> = {
  "gear-spur/edit": { ok: (f) => !!f.gears?.some((g) => g.teeth !== 20), say: "The teeth were not changed. Try again: type 30." },
  "gear-spur/helix": { ok: (f) => !!f.gears?.some((g) => !!g.helix), say: "The angle was not set. Try again: Helix, then 15." },
  "gear-planetary/edit": { ok: (f) => !!f.gears?.some((g) => g.planets !== undefined && g.planets !== 3), say: "The planets were not changed. Try again: type 4." },
};
const course = (id: string, name: string, chapters: readonly Chapter[]): Course => ({ id, name, group: "Gears", chapters: chapters.map((c) => (MUST[`${id}/${c.id}`] ? { ...c, must: MUST[`${id}/${c.id}`]! } : c)) });

export const GEARS: readonly Course[] = [
  course("gear-spur", "Spur, ring and rack", [
    make("spur", "Spur gear", "tool:gear", "Spur gear", "gear"),
    make("ring", "Ring gear", "tool:ring", "Ring gear", "ringgear"),
    make("rack", "Rack", "tool:rack", "Rack", "rack"),
    mesh("meshgear", "Mesh a gear", "gear:mesh", "Mesh gear", "meshgear", spur),
    mesh("meshring", "Mesh a ring", "gear:meshring", "Mesh ring", "meshring", spur),
    mesh("meshrack", "Mesh a rack", "gear:meshrack", "Mesh rack", "meshrack", spur),
    change("edit", "Change a gear", "gear:edit", "Edit gear", "gear", 0, "Change the teeth", "Click the Teeth box, type 30, press Enter.", spur),
    change("helix", "Make it helical", "gear:helix", "Helix", "gear", 7, "Set the angle", "Type 15, then press Enter.", spur),
  ]),
  course("gear-planetary", "Planetary set", [
    make("set", "Planetary set", "tool:planetary", "Planetary set", "planetary"),
    change("edit", "Change the set", "gear:edit", "Edit planetary set", "planetary", 2, "Change the planets", "Click the Planets box, type 4, press Enter.", planetary, [[-4.5, 0, 8]], true),
  ]),
  course("gear-bevel", "Bevel and crown", [
    make("bevel", "Bevel gear", "tool:bevel", "Bevel", "bevelgear", "bevels"),
    make("spiral", "Spiral bevel", "tool:spiral", "Spiral bevel", "spiralbevel", "bevels"),
    make("hypoid", "Hypoid spiral", "tool:hypoid", "Hypoid spiral", "hypoidbevel", "bevels"),
    make("crown", "Crown gear", "tool:crown", "Crown gear", "crowngear", "crowns"),
    make("face", "Face gear", "tool:face", "Face gear", "facegear", "crowns"),
  ]),
  course("gear-worm", "Worm", [
    make("worm", "Worm", "tool:worm", "Worm", "worm", "worms"),
    make("wheel", "Worm wheel", "tool:wormwheel", "Worm wheel", "wormwheel", "worms"),
  ]),
  course("gear-clock", "Clock gears", [
    make("clock", "Clock gear", "tool:clock", "Clock gear", "clockgear", "clockgears"),
    make("clockring", "Clock ring", "tool:clockring", "Clock ring", "clockring", "clockgears"),
    make("clockrack", "Clock rack", "tool:clockrack", "Clock rack", "clockrack", "clockgears"),
  ]),
  course("gear-pulley", "Pulleys and sprockets", [
    make("gt2", "GT2 pulley", "tool:gt2", "GT2 pulley", "txtGT2", "pulleys"),
    make("gt3", "GT3 pulley", "tool:gt3", "GT3 pulley", "txtGT3", "pulleys"),
    make("htd5", "HTD 5M pulley", "tool:htd5", "HTD 5M", "txt5M", "pulleys"),
    make("htd8", "HTD 8M pulley", "tool:htd8", "HTD 8M", "txt8M", "pulleys"),
    make("sprocket", "ANSI sprocket", "tool:sprocket", "ANSI sprocket", "sprocket", "sprockets"),
    make("isosprocket", "ISO sprocket", "tool:isosprocket", "ISO sprocket", "isosprocket", "sprockets"),
    mesh("belt", "Belt partner", "gear:mesh", "Mesh gear", "meshgear", PULLEY, TOP, "pulley"),
  ]),
];
