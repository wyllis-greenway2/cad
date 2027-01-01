// The window of Make CAD (`dec_mesh_to_cad`): the ways the mesh can be built again as CAD, best first, the limits the person sets, and what was made perfect. It shows what it is told and says what the person did.
import { textButton, guardOpenClicks } from "../../ui/look.ts";
import { panelShell, panelTitle, panelRow, sectionTitle, noteBox, setNote, panelButtons } from "../../ui/panelkit.ts";
import { C, RADIUS, SPACE, TEXT_SIZE, WEIGHT, LEADING, lineOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { lengthOut, unitName } from "../../shared/units.ts";
import type { Knobs, Level, Plan, Recipe, Snap } from "../interaction/engine.ts";

/** The knobs the window sets one at a time. */
export type KnobName = "within" | "angle" | "size" | "detail" | "mirror" | "repeat";
export interface CadSays { pick(index: number): void; /** -1: back to what the mesh suggests */ knob(name: KnobName, value: number): void; snap(id: string, on: boolean): void; showMesh(on: boolean): void; make(): void; close(): void }
export interface CadView {
  /** the line under the title, and whether it says something went wrong */ words: string; wrong: boolean;
  plans: readonly Plan[]; picked: number;
  /** the knobs as the engine used them (null before the first answer), and as the person set them (-1: left to the mesh) */ used: Knobs | null; set: Knobs;
  /** the mesh's size, mm */ size: number;
  /** codes of what the person should know of the picked plan */ notes: readonly string[];
  showMesh: boolean;
  /** an answer is awaited: nothing can be made meanwhile */ waiting: boolean;
}

/** A distance in the person's unit, with the digits its size needs. */
export function farText(mm: number): string {
  const v = lengthOut(mm), a = Math.abs(v);
  return `${Number(v.toFixed(a >= 10 ? 1 : a >= 0.1 ? 2 : 3))} ${unitName("mm")}`;
}
const levelWords = (l: Level): string => (l === 1 ? t("Exact shapes") : l === 2 ? t("Partly free outline") : l === 3 ? t("Smooth skin") : t("Stays a mesh"));
const howWords = (k: Recipe["kind"]): string => (k === "revolve" ? t("Turned") : k === "prism" ? t("Pulled") : k === "loft" ? t("Skin") : t("Exact faces"));

/** One sentence for a thing made perfect. Its first number, where the engine gives one, is a size in mm (same-size, round-number, round) or a count (repeat-round, repeat-row). */
export function snapWords(s: Snap): string {
  const a = s.what[0], has = a !== undefined && Number.isFinite(a);
  switch (s.kind) {
    case "upright": return t("Stood upright");
    case "parallel": return t("Sides made parallel");
    case "square": return t("Corner made square");
    case "coaxial": return t("Centres lined up");
    case "level": return t("Heights made level");
    case "same-size": return has ? t("Sizes made equal: {0}", farText(a)) : t("Sizes made equal");
    case "round-number": return has ? t("Size made {0}", farText(a)) : t("Size made a round number");
    case "tangent": return t("Line and curve joined smoothly");
    case "straight": return t("Side made straight");
    case "round": return has ? t("Side made round, radius {0}", farText(a)) : t("Side made round");
    case "mirror": return t("Made symmetric");
    case "repeat-round": return has ? t("{0} made an even ring", String(Math.round(a))) : t("Made an even ring");
    case "repeat-row": return has ? t("{0} made an even row", String(Math.round(a))) : t("Made an even row");
  }
}
/** A note's code as a sentence; an unknown code says nothing. */
export function noteWords(code: string): string | null {
  switch (code) {
    case "inside-guessed": return t("Hollows a scan cannot see are guessed solid");
    case "open-mesh": return t("The mesh has gaps: the part was closed over them");
    case "thin-part": return t("The part is thin: check its thickness after");
    case "many-pieces": return t("The mesh is several pieces: they are made as one part");
    case "reduced": return t("The mesh was measured with fewer triangles");
    case "partly-free": return t("Part of the outline is a free curve");
    case "ends-flat": return t("Both ends were closed flat");
    default: return null;
  }
}

const SIZE_STOPS = [0, 0.1, 0.25, 0.5, 1, 2, 5];
const WITHIN = [0.01, 5] as const, DETAIL_LEAST = 0.01;
const SHOWN = 12; // the snaps listed before "Show all"
/** A slider of 0 to 100 over a range whose steps grow with the value. */
const logAt = (p: number, lo: number, hi: number): number => Number((lo * Math.pow(hi / lo, p / 100)).toPrecision(2));
const logPos = (v: number, lo: number, hi: number): number => Math.round((100 * Math.log(Math.min(hi, Math.max(lo, v)) / lo)) / Math.log(hi / lo));

export function createCadPanel(host: HTMLElement, say: CadSays) {
  const card = panelShell(host, "meshcad", () => say.close(), undefined, "left");
  const armed = guardOpenClicks(card);
  const note = noteBox("info"), wrong = noteBox("warn");

  // the plans: rows to pick from
  const plans = document.createElement("div");
  plans.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.tight};margin:${SPACE.close} 0`;
  let plansSig = "";
  function planRows(v: CadView): void {
    const sig = JSON.stringify([v.picked, v.plans.map((p) => [p.level, p.recipe?.kind ?? "", p.fit])]);
    if (sig === plansSig) return;
    plansSig = sig;
    plans.replaceChildren(...v.plans.map((p, i) => {
      const on = i === v.picked;
      const row = document.createElement("div");
      row.setAttribute("role", "radio"); row.setAttribute("aria-checked", String(on));
      row.dataset.plan = String(i); row.dataset.level = String(p.level);
      row.style.cssText = `display:flex;gap:${SPACE.row};align-items:flex-start;padding:${SPACE.close} ${SPACE.row};border-radius:${RADIUS.box};cursor:pointer;border:${lineOf(on ? C.teal : C.pale)};background:${on ? C.tealSelected : "transparent"}`;
      const mark = document.createElement("span");
      mark.style.cssText = `flex:none;width:10px;height:10px;margin-top:3px;border-radius:50%;border:${lineOf(on ? C.teal : C.faded)};background:${on ? C.teal : "transparent"}`;
      const words = document.createElement("div");
      words.style.cssText = "flex:1;min-width:0";
      const name = document.createElement("div");
      name.style.fontWeight = WEIGHT.strong;
      name.textContent = p.recipe ? `${levelWords(p.level)} · ${howWords(p.recipe.kind)}` : levelWords(4);
      const fit = document.createElement("div");
      fit.style.cssText = `font-size:${TEXT_SIZE.hint};color:${C.faded};line-height:${LEADING.hint}`;
      fit.textContent = p.recipe ? t("Off by {0} on average, {1} or less nearly everywhere; {2}% within the limit", farText(p.fit.mean), farText(p.fit.p95), String(Math.round(Math.min(1, Math.max(0, p.fit.share)) * 100))) : t("Leave it as it is");
      words.append(name, fit);
      row.append(mark, words);
      row.addEventListener("click", () => say.pick(i));
      return row;
    }));
  }

  // the limits: sliders built once, only their values are set (one rebuilt while held is let go)
  const slider = (name: KnobName, label: string, hint: string, most: number, step: number, at: (pos: number) => number, pos: (value: number) => number, words: (value: number) => string) => {
    const input = document.createElement("input");
    input.type = "range"; input.min = "0"; input.max = String(most); input.step = String(step);
    input.dataset.knob = name;
    const row = panelRow(label, input, " ");
    row.unit.style.cssText += ";width:8ch;flex:none;white-space:nowrap;text-align:right";
    row.hint.textContent = hint;
    const reset = document.createElement("span");
    reset.textContent = t("Reset");
    reset.title = t("Back to what the mesh suggests");
    reset.setAttribute("role", "button");
    reset.style.cssText = `flex:none;font-size:${TEXT_SIZE.small};color:${C.teal};cursor:pointer;text-decoration:underline`;
    reset.addEventListener("click", () => say.knob(name, -1));
    row.unit.after(reset);
    input.addEventListener("input", () => { row.unit.textContent = words(at(Number(input.value))); });
    input.addEventListener("change", () => say.knob(name, at(Number(input.value))));
    return { el: row.el, set(value: number, own: boolean): void { if (document.activeElement !== input) { input.value = String(pos(value)); row.unit.textContent = words(value); } reset.style.visibility = own ? "visible" : "hidden"; } };
  };
  let detailMost = 20;
  const within = slider("within", t("Stay within"), t("How far the CAD part may stand from the mesh"), 100, 1, (p) => logAt(p, WITHIN[0], WITHIN[1]), (v) => logPos(v, WITHIN[0], WITHIN[1]), farText);
  const angle = slider("angle", t("Straighten angles"), t("Sides this close to upright, level or square are made so"), 10, 0.5, (p) => p, (v) => Math.min(10, Math.max(0, Math.round(v * 2) / 2)), (v) => `${Math.round(v * 2) / 2}°`);
  const nearest = (v: number): number => SIZE_STOPS.reduce((best, s, i) => (Math.abs(s - v) < Math.abs(SIZE_STOPS[best]! - v) ? i : best), 0);
  const size = slider("size", t("Round sizes to"), t("Sizes are made round numbers when that moves them little"), SIZE_STOPS.length - 1, 1, (p) => SIZE_STOPS[p] ?? 0, nearest, (v) => (v > 0 ? farText(v) : t("Off")));
  const detail = slider("detail", t("Smallest detail"), t("Anything smaller is taken for roughness and smoothed away"), 100, 1, (p) => logAt(p, DETAIL_LEAST, detailMost), (v) => logPos(v, DETAIL_LEAST, detailMost), farText);
  const tick = (label: string, done: (on: boolean) => void) => {
    const box = document.createElement("input");
    box.type = "checkbox";
    box.addEventListener("change", () => done(box.checked));
    return { el: panelRow(label, box).el, box };
  };
  const mirror = tick(t("Symmetry"), (on) => say.knob("mirror", on ? 1 : 0));
  const repeat = tick(t("Patterns"), (on) => say.knob("repeat", on ? 1 : 0));
  mirror.box.dataset.knob = "mirror"; repeat.box.dataset.knob = "repeat";

  // what was made perfect
  const perfectTitle = sectionTitle(t("Made perfect"));
  const perfect = document.createElement("div");
  let all = false, snapsSig = "", last: CadView | null = null;
  const more = textButton("Show all", { click: () => { all = !all; snapsSig = ""; if (last) snapRows(last); } });
  more.style.marginTop = SPACE.tight;
  function snapRows(v: CadView): void {
    const snaps = v.plans[v.picked]?.snaps ?? [];
    perfectTitle.style.display = perfect.style.display = snaps.length ? "" : "none";
    more.style.display = snaps.length > SHOWN ? "" : "none";
    more.textContent = all ? t("Show fewer") : t("Show all");
    const sig = JSON.stringify([all, snaps]);
    if (sig === snapsSig) return;
    snapsSig = sig;
    perfect.replaceChildren(...(all ? snaps : snaps.slice(0, SHOWN)).map((s) => {
      const far = s.off === "far";
      const row = document.createElement("label");
      row.dataset.snap = s.id;
      row.style.cssText = `display:flex;align-items:center;gap:${SPACE.row};padding:${SPACE.tight} 0;border-bottom:${lineOf(C.pale)};cursor:${far ? "default" : "pointer"};opacity:${far ? ".5" : "1"}`;
      const box = document.createElement("input");
      box.type = "checkbox"; box.checked = s.on; box.disabled = far;
      box.addEventListener("change", () => say.snap(s.id, box.checked));
      const words = document.createElement("span");
      words.style.flex = "1";
      words.textContent = snapWords(s);
      const moved = document.createElement("span");
      moved.style.cssText = `flex:none;font-size:${TEXT_SIZE.small};color:${C.faded};white-space:nowrap`;
      moved.textContent = far ? t("too far: {0}", farText(s.moved)) : farText(s.moved);
      row.append(box, words, moved);
      return row;
    }));
  }

  const notes = document.createElement("div");
  notes.style.cssText = `margin-top:${SPACE.row};font-size:${TEXT_SIZE.hint};color:${C.faded};line-height:${LEADING.hint}`;
  const mesh = tick(t("Show mesh"), (on) => say.showMesh(on));
  mesh.box.dataset.knob = "mesh";
  const buttons = panelButtons({ label: "Cancel", click: () => say.close() }, { label: "Make CAD", click: () => say.make() });
  const make = buttons.lastElementChild as HTMLButtonElement;
  make.dataset.act = "make";

  card.append(panelTitle(t("Make CAD")), note, wrong, plans, within.el, angle.el, size.el, detail.el, mirror.el, repeat.el, perfectTitle, perfect, more, notes, mesh.el, buttons);
  return {
    open(): void { armed(); all = false; plansSig = snapsSig = ""; card.style.display = "block"; },
    close(): void { card.style.display = "none"; },
    show(v: CadView): void {
      last = v;
      setNote(note, v.wrong ? null : v.words);
      setNote(wrong, v.wrong ? v.words : null);
      planRows(v);
      detailMost = Math.max(5, Number((v.size / 4).toPrecision(2)) || 5);
      const k = v.used;
      for (const s of [within, angle, size, detail]) s.el.style.display = k ? "" : "none";
      mirror.el.style.display = repeat.el.style.display = k ? "" : "none";
      if (k) {
        within.set(k.within, v.set.within >= 0); angle.set(k.angle, v.set.angle >= 0); size.set(k.size, v.set.size >= 0); detail.set(k.detail, v.set.detail >= 0);
        mirror.box.checked = !!k.mirror; repeat.box.checked = !!k.repeat;
      }
      snapRows(v);
      const lines = v.notes.map(noteWords).filter((x): x is string => !!x);
      notes.replaceChildren(...lines.map((text) => { const d = document.createElement("div"); d.textContent = text; return d; }));
      notes.style.display = lines.length ? "" : "none";
      mesh.box.checked = v.showMesh;
      mesh.el.style.display = v.plans[v.picked]?.recipe ? "" : "none";
      const can = !v.waiting && !!v.plans[v.picked]?.recipe;
      make.disabled = !can;
      make.style.opacity = can ? "1" : ".45";
      make.style.cursor = can ? "pointer" : "default";
    },
  };
}
