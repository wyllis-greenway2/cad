// The surface clearance tool (`dec_clearance_tool`): what the panel says, what a press in it changes, and the ghosts that are drawn. Pure; the data is `operation/fits.ts`, the panel `ui/fitpanel.ts`.
// The faces the tool has picked are its own, not the selection: no handle, offer or drag of the model is on while clearances are being given out.
import type { Ref } from "../shared/ref.ts";
import type { Scene } from "../operation/scene.ts";
import type { Plane } from "../operation/part.ts";
import { addGroup, addModifier, addSet, assign, groupOf, lostFaces, modifierNames, noFits, removeGroup, setModifier, setNames, setValue, useSet, valueOf, type Fits, type FitGroup } from "../operation/fits.ts";
import { adjusted, ghostOf, surfaceOf, type Surface } from "./fitmesh.ts";
import { readout, shapeOf, type Line } from "./fitmeasure.ts";
import { inHiddenBody } from "./objects.ts";
import { initialClick, type ClickState } from "./selection.ts";

/** How many times their true thickness the ghosts are drawn when "Draw thicker" is on: a tenth of a millimetre is not seen otherwise. */
export const THICKER = 5;

/** The tool while it is open. `only`: the one group whose ghosts show (null: all). */
export interface FitState { click: ClickState; only: string | null; thicker: boolean }
export const openFit = (scene: Scene, selection: readonly Ref[]): FitState => {
  const picked = bodyFaces(scene, selection).map((f) => f.ref);
  const only = picked.length ? groupOf(scene.fits ?? noFits(), ...namesOf(scene.parts[picked[0]!] as Plane))?.name ?? null : null;
  return { click: { ...initialClick(), selection: picked }, only, thicker: true };
};

/** The lasting names a face answers to. */
export const namesOf = (p: Plane): string[] => [p.stable, ...(p.stableOthers ?? []), ...(p.stableAlso ?? [])].filter((n): n is string => !!n);
const isFace = (p: Scene["parts"][string] | undefined): p is Plane => !!p && p.kind === "plane" && p.origin === "body" && !p.cap && !!p.mesh?.length;
const bodyFaces = (scene: Scene, refs: readonly Ref[]): Plane[] => refs.flatMap((r) => { const p = scene.parts[r]; return isFace(p) ? [p] : []; });

interface Built { surface: Surface; faces: Plane[] }
const surfaces = new WeakMap<Scene, Built[]>();
/** The faces of each body as one surface (the points of the edges are shared within a body, never between two that touch). */
function built(scene: Scene): Built[] {
  let out = surfaces.get(scene);
  if (out) return out;
  const bodies = new Map<Ref | "", Plane[]>();
  for (const p of Object.values(scene.parts)) {
    if (!isFace(p) || inHiddenBody(scene, p)) continue;
    const of = p.of ?? "";
    const list = bodies.get(of);
    if (list) list.push(p); else bodies.set(of, [p]);
  }
  out = [...bodies.values()].map((faces) => ({ faces, surface: surfaceOf(faces.map((f) => f.mesh!)) }));
  surfaces.set(scene, out);
  return out;
}

export interface FitGhost { triangles: Float32Array; lines: Float32Array; adds: boolean; strong: boolean }
let ghostsKept: { scene: Scene; key: string; ghosts: FitGhost[] | null } | null = null;
/** The ghosts to draw. Tool closed: the groups of the selected faces, whole. Open: all groups, or the one chosen. Null when none. */
export function fitGhosts(scene: Scene, selection: readonly Ref[], state: FitState | null): FitGhost[] | null {
  const fits = scene.fits;
  if (!fits) return null;
  const picked = state ? state.click.selection : selection;
  const key = `${picked.join("|")}#${state ? `${state.only}:${state.thicker}` : "closed"}`;
  if (ghostsKept && ghostsKept.scene === scene && ghostsKept.key === key) return ghostsKept.ghosts;
  const shown = new Set(state ? (state.only ? [state.only] : fits.groups.map((g) => g.name)) : bodyFaces(scene, picked).flatMap((f) => groupOf(fits, ...namesOf(f))?.name ?? []));
  const lit = new Set(picked);
  const ghosts: FitGhost[] = [];
  if (shown.size) {
    const k = state?.thicker ?? true ? THICKER : 1;
    for (const { surface, faces } of built(scene)) {
      const groups = faces.map((f) => groupOf(fits, ...namesOf(f)));
      const amounts = groups.map((g) => valueOf(fits, g) * k);
      if (!groups.some((g, i) => g && shown.has(g.name) && amounts[i] !== 0)) continue;
      const moved = adjusted(surface, amounts);
      faces.forEach((f, i) => {
        const g = groups[i];
        if (g && shown.has(g.name) && amounts[i] !== 0) ghosts.push({ ...ghostOf(surface, moved, surface.faces[i]!), adds: amounts[i]! > 0, strong: lit.has(f.ref) });
      });
    }
  }
  const out = ghosts.length ? ghosts : null;
  ghostsKept = { scene, key, ghosts: out };
  return out;
}

/** What the panel shows. Closed: only when a selected face is in a group. */
export interface FitPanel {
  open: boolean;
  /** faces picked */ picked: number;
  /** the picked faces' group: its name, "" when they are in none, null when they differ */ group: string | null;
  lines: Line[];
  /** a picked face has no lasting name, so it cannot be put in a group */ nameless: boolean;
  groups: { name: string; modifier: string; faces: number; lost: number }[];
  modifiers: { name: string; mm: number }[];
  sets: string[];
  set: string;
  only: string | null;
  thicker: boolean;
}
function measure(scene: Scene, fits: Fits, picked: readonly Plane[]): Line[] {
  const all = built(scene);
  return readout(picked.flatMap((p) => {
    for (const { surface, faces } of all) {
      const i = faces.indexOf(p);
      if (i >= 0) return [{ shape: shapeOf(surface, surface.faces[i]!), amount: valueOf(fits, groupOf(fits, ...namesOf(p))) }];
    }
    return [];
  }));
}
let panelKept: { scene: Scene; key: string; panel: FitPanel | null } | null = null;
/** Worked out again only when the model, what is picked or the tool changed (it is asked for on every picture). */
export function fitPanel(scene: Scene, selection: readonly Ref[], state: FitState | null): FitPanel | null {
  const key = `${(state ? state.click.selection : selection).join("|")}#${state ? `${state.only}:${state.thicker}` : "closed"}`;
  if (panelKept && panelKept.scene === scene && panelKept.key === key) return panelKept.panel;
  const panel = panelNow(scene, selection, state);
  panelKept = { scene, key, panel };
  return panel;
}
function panelNow(scene: Scene, selection: readonly Ref[], state: FitState | null): FitPanel | null {
  const fits = scene.fits ?? noFits();
  if (!state && !scene.fits) return null;
  const picked = bodyFaces(scene, state ? state.click.selection : selection);
  const of = picked.map((p) => groupOf(fits, ...namesOf(p))?.name ?? "");
  const group = of.length && of.every((g) => g === of[0]) ? of[0]! : of.length ? null : "";
  if (!state && (!picked.length || group === "")) return null;
  const present = state ? Object.values(scene.parts).filter(isFace).flatMap(namesOf) : [];
  return {
    open: !!state, picked: picked.length, group, lines: picked.length ? measure(scene, fits, picked) : [], nameless: picked.some((p) => !p.stable),
    groups: fits.groups.map((g: FitGroup) => ({ name: g.name, modifier: g.modifier, faces: g.faces.length, lost: state ? lostFaces(g, present) : 0 })),
    modifiers: modifierNames(fits).map((name) => ({ name, mm: fits.sets[fits.set]![name]! })),
    sets: setNames(fits), set: fits.set, only: state?.only ?? null, thicker: state?.thicker ?? true,
  };
}

/** A press in the panel: the clearances after it (the same object when nothing changes) and the tool's state after it. */
export function fitAct(scene: Scene, state: FitState, op: string, name = "", value = 0): { fits: Fits; state: FitState; note?: string } {
  const fits = scene.fits ?? noFits();
  const picked = bodyFaces(scene, state.click.selection).filter((p) => !!p.stable);
  const names = picked.map((p) => p.stable!);
  const every = picked.flatMap(namesOf);
  const same = (next: Fits, s: FitState = state) => ({ fits: next, state: s });
  if (op === "addGroup") {
    let next = addGroup(fits, name);
    // the picked faces that are in no group go straight into the new one, as one step
    const free = picked.filter((p) => !groupOf(fits, ...namesOf(p))).map((p) => p.stable!);
    if (next !== fits && free.length) next = assign(next, free, name.trim());
    return same(next, { ...state, only: null });
  }
  if (op === "assign") {
    if (!names.length) return { fits, state, note: "that face has no lasting name, so it cannot be kept in a group" };
    // (every name a picked face answers to is taken out of the other groups, then its own name goes in)
    return same(assign(assign(fits, every, null), names, name || null));
  }
  if (op === "removeGroup") return same(removeGroup(fits, name), { ...state, only: state.only === name ? null : state.only });
  if (op.startsWith("modifierOf:")) return same(setModifier(fits, op.slice(11), name));
  if (op === "addModifier") return same(addModifier(fits, name, value));
  if (op === "setValue") return same(setValue(fits, name, value));
  if (op === "addSet") return same(addSet(fits, name));
  if (op === "useSet") return same(useSet(fits, name));
  if (op === "only") return same(fits, { ...state, only: name || null });
  if (op === "thicker") return same(fits, { ...state, thicker: !!value });
  return same(fits);
}
