// The render ladder as the page uses it (`dec_render_ladder`, Phase A steps 2 and 3): which body is drawn at which lower form this picture. The governor decides (render/governor.ts); this watches the pointer for the working of the view, reads each body's cost and importance (the camera, what is selected, what an operation needs), and keeps the answer until something it depends on changes, so a picture with nothing changed costs a comparison. A "body" here is a body of the answer (its name inside the step's mesh), because that is what bodydraw draws as one thing.
import { project, type Cam } from "../view/camera.ts";
import { settings } from "../settings.ts";
import { createActivity } from "../render/activity.ts";
import { createCeiling } from "../render/ceiling.ts";
import { budgetFor, govern, type Candidate } from "../render/governor.ts";
import { importanceOf, rankOf, type Bounds } from "../render/importance.ts";
import { bodyKey, levelsNeeding, levelsOf, type Form, type Level, type Part } from "../render/levels.ts";
import type { BodyMesh } from "./studio.ts";

export interface LadderParts {
  /** the canvas the view is worked on */ canvas: HTMLElement;
  meshes: () => readonly BodyMesh[];
  view: () => { c: Cam; w: number; h: number };
  /** the bodies selected, as keys (`bodyKey`) */ selected?: () => ReadonlySet<string>;
}


export interface Item extends Part {
  key: string;
  bounds: Bounds;
}
const itemCache = new WeakMap<BodyMesh, Item[]>();
/** the bodies in a step's mesh, with what each costs and where it stands (as `bodydraw` splits it: one body when the answer has one name or none) */
export function itemsOf(m: BodyMesh): Item[] {
  const hit = itemCache.get(m);
  if (hit) return hit;
  const owners = [...new Set(m.faces.map((f) => f.body ?? ""))];
  const out: Item[] = [];
  const newBounds = () => ({ lo: [Infinity, Infinity, Infinity] as [number, number, number], hi: [-Infinity, -Infinity, -Infinity] as [number, number, number] });
  const grow = (b: Bounds, v: number) => {
    for (let k = 0; k < 3; k++) {
      const x = m.positions[3 * v + k]!;
      if (x < b.lo[k]!) b.lo[k] = x;
      if (x > b.hi[k]!) b.hi[k] = x;
    }
  };
  if (owners.length <= 1) {
    const b = newBounds();
    for (let v = 0; v < m.positions.length / 3; v++) grow(b, v);
    out.push({ key: bodyKey(m.id, null), tris: m.indices.length / 3, segs: m.edges.length / 6, bounds: b });
  } else
    for (const o of owners) {
      const b = newBounds();
      let tris = 0;
      for (const f of m.faces) {
        if ((f.body ?? "") !== o) continue;
        tris += f.count / 3;
        for (let i = f.start; i < f.start + f.count; i++) grow(b, m.indices[i]!);
      }
      let segs = 0;
      for (const p of m.edgeParts) if ((p.body ?? "") === o) segs += p.to - p.from;
      out.push({ key: bodyKey(m.id, o), tris, segs, bounds: b });
    }
  itemCache.set(m, out);
  return out;
}

const costs = () => ({ ...settings.ladder });

/** the levels of one body, and the same when an operation needs its lines */
export const levelsFor = (i: Part, needLines: boolean): Level[] => (needLines ? levelsNeeding(i, costs()) : levelsOf(i, costs()));

export type Lower = ReadonlyMap<string, Exclude<Form, "full">>;

export function createLadder(p: LadderParts) {
  const activity = createActivity(settings.ladder.settleMs);
  p.canvas.addEventListener("pointerdown", () => activity.press(performance.now()));
  window.addEventListener("pointerup", () => activity.release(performance.now()));
  window.addEventListener("pointercancel", () => activity.release(performance.now()));
  p.canvas.addEventListener("wheel", () => activity.wheel(performance.now()), { passive: true });
  const KEEP = "cad.ladder.ceiling";
  const read = (): number | null => {
    try {
      const v = Number(localStorage.getItem(KEEP));
      return v > 0 ? v : null;
    } catch {
      return null;
    }
  };
  const L = settings.ladder;
  const ceiling = createCeiling(read() ?? L.budget, { min: L.ceilingMin, max: L.ceilingMax, window: L.ceilingWindow, slowMs: L.slowMs, fastMs: L.fastMs, cut: L.ceilingCut, creep: L.ceilingCreep, stallMs: L.ceilingStallMs });
  let ownBudget = L.budget; // (a person, or a check, who sets the budget starts the ceiling again from it)
  let lastFrame = 0;
  /** what all the bodies may cost together now */
  const whole = (): number => {
    if (!settings.ladder.adaptive) return settings.ladder.budget;
    if (settings.ladder.budget !== ownBudget) {
      ownBudget = settings.ladder.budget;
      ceiling.set(ownBudget);
    }
    return ceiling.value();
  };
  let kept = "";
  let keptMeshes: readonly BodyMesh[] | null = null;
  let lower: Lower = new Map();
  let resting: Lower = new Map();
  let total = 0;
  let needs: ReadonlyMap<string, "lines"> = new Map();
  let needVersion = 0;
  let selKey = "";
  const decide = (cands: Candidate[], lv: Map<string, Level[]>, budget: number): Lower => {
    const t = govern(cands, budget);
    const out = new Map<string, Exclude<Form, "full">>();
    for (const [k, i] of t) {
      const f = lv.get(k)![i]!.form;
      if (f !== "full") out.set(k, f);
    }
    return out;
  };
  return {
    /** the bodies to draw at a lower form now, and which form */
    lower(now: number): Lower {
      const meshes = p.meshes(),
        working = activity.active(now),
        { c, w, h } = p.view(),
        sel = p.selected?.() ?? new Set<string>(),
        s = { ...settings.ladder, budget: whole() },
        sk = [...sel].sort().join(",");
      const key = `${working}|${s.budget}|${s.workingShare}|${w}x${h}|${c.eye}|${c.yaw}|${c.pitch}|${c.ortho}|${c.lens}|${needVersion}|${sk}`;
      if (meshes === keptMeshes && key === kept) return lower;
      keptMeshes = meshes;
      kept = key;
      selKey = sk;
      const items = meshes.flatMap(itemsOf);
      total = items.length;
      const lv = new Map<string, Level[]>(items.map((i) => [i.key, levelsFor(i, needs.has(i.key))]));
      const allFull = items.reduce((t, i) => t + lv.get(i.key)!.at(-1)!.cost, 0);
      if (allFull <= budgetFor(s.budget, working, s.workingShare) && needs.size === 0) {
        lower = resting = new Map(); // (all of it fits: nothing is looked at)
        return lower;
      }
      const cands: Candidate[] = items.map((i) => ({
        id: i.key,
        importance: rankOf(importanceOf(i.bounds, (q) => project(c, q, w, h), w, h), { selected: sel.has(i.key), need: needs.has(i.key) }, s),
        costs: lv.get(i.key)!.map((l) => l.cost),
      }));
      resting = decide(cands, lv, s.budget);
      lower = working ? decide(cands, lv, budgetFor(s.budget, true, s.workingShare)) : resting;
      return lower;
    },
    /** one picture is drawn: the time since the last is looked at while the view is worked, and the ceiling is cut or let creep up */
    frame(now: number): void {
      const was = lastFrame;
      lastFrame = now;
      if (!settings.ladder.adaptive || !was || !activity.active(now)) return;
      const before = ceiling.value();
      ceiling.frame(now - was, resting.size > 0 || lower.size > 0);
      if (ceiling.value() !== before)
        try {
          localStorage.setItem(KEEP, String(ceiling.value()));
        } catch {
          /* (no storage: it is not remembered) */
        }
    },
    /** what an operation needs of bodies (keys): `lines` is their real edges, never less; replaced whole each time it is said */
    need(list: ReadonlyMap<string, "lines">): void {
      needs = list;
      needVersion++;
    },
    /** the one line the page says of what is simplified for good (not for the working of the view): "" when nothing is */
    summary: (): string => (resting.size ? `Simplified to keep it fast: ${resting.size} of ${total} parts are drawn lower` : ""),
    /** what the dev checks read */
    debug: () => ({ ceiling: ceiling.value(), working: activity.active(performance.now()), lower: Object.fromEntries(lower), resting: Object.fromEntries(resting), total, selected: selKey }),
  };
}
