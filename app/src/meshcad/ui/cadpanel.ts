// The window of Make CAD (`dec_mesh_to_cad`): the ways the mesh can be built again as CAD, best first, the limits the person sets, and what was made perfect. It shows what it is told and says what the person did.
import { textButton, guardOpenClicks } from "../../ui/look.ts";
import { panelShell, panelTitle, panelRow, sectionTitle, noteBox, setNote, panelButtons } from "../../ui/panelkit.ts";
import { C, RADIUS, SPACE, TEXT_SIZE, WEIGHT, LEADING, lineOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { lengthOut, lengthWithUnit, unitName, units } from "../../shared/units.ts";
import type { Knobs, Level, Plan, Recipe, Snap } from "../interaction/engine.ts";

/** The knobs the window sets one at a time. */
export type KnobName = "within" | "angle" | "size" | "detail" | "mirror" | "repeat";
export interface CadSays { pick(index: number): void; /** -1: back to what the mesh suggests */ knob(name: KnobName, value: number): void; snap(id: string, on: boolean): void; showMesh(on: boolean): void; make(): void; close(): void }
export interface CadView {
  /** the line under the title, and whether it says something went wrong */ words: string; wrong: boolean;
  /** what to do when no plan that makes a part comes first; null when one does */ advice: string | null;
  plans: readonly Plan[]; picked: number;
  /** rows from the scan's video are still to come */ reading: boolean;
  /** the knobs as the engine used them (null before the first answer), and as the person set them (-1: left to the mesh) */ used: Knobs | null; set: Knobs;
  /** the mesh's size, mm */ size: number;
  /** codes of what the person should know of the picked plan */ notes: readonly string[];
  showMesh: boolean;
  /** an answer is awaited: nothing can be made meanwhile */ waiting: boolean;
}

/** A distance in the person's unit, with the digits its size needs (an inch is 25 mm: two digits more). */
export function farText(mm: number): string {
  const v = lengthOut(mm), a = Math.abs(v), more = units.system === "in" ? 1 : 0;
  return `${Number(v.toFixed((a >= 10 ? 1 : a >= 0.1 ? 2 : 3) + more))} ${unitName("mm")}`;
}
/** A size of the part, written as the app writes lengths (the person's unit and way of writing: decimal or fractions). */
const sizeText = (mm: number): string => lengthWithUnit(mm);
/** An angle something was turned by, degrees: two digits, and never "0°" for what was turned. */
const turnText = (a: number): string => { const v = Number(Math.abs(a).toFixed(2)); return v > 0 ? `${v}°` : "<0.01°"; };
/** An angle something was set to, degrees. */
const angleText = (a: number): string => `${Number(a.toFixed(2)) + 0}°`;
const countText = (n: number): string => String(Math.round(n));
const levelWords = (l: Level): string => (l === 1 ? t("Exact shapes") : l === 2 ? t("Partly free outline") : l === 3 ? t("Smooth skin") : t("Stays a mesh"));
const howWords = (k: Recipe["kind"]): string => (k === "revolve" ? t("Turned") : k === "prism" ? t("Pulled") : k === "loft" ? t("Skin") : t("Exact faces"));

/**
 * One sentence for a thing made perfect, from what `compiler/perfect.ts` tells of it. The numbers in `what` mean different things under one kind, and the end of the snap's id says which (the id is
 * the kind, the outline or section, and what of it: `square:slab0:r0:o:s3`, `level:slab1:z0`, `round-number:profile:s2:r`, `upright:frame:z`; a second snap of the same name ends in `.2`):
 * - upright: `frame:z`, `frame:x` the angle the part was turned by, degrees; `origin:x` (y, z) where its origin was put, mm.
 * - parallel, square: a side turned onto one of the drawing's two main directions (parallel: along its first, for a turned part the axis; square: across it), the angle it was turned by, degrees;
 *   `:with` sides that ran nearly alike made to run alike, how many.
 * - coaxial: a side of a turned part's outline put on the axis, or (`:x`) the centre of an arc of it: 0; else arcs and circles about nearly one point given one centre, how many; `sections`: the
 *   round sections of a skin put on one line, how many.
 * - level: `slab1:z0` heights of slabs made one: the height, mm, and how many; `sections`: the sections of a skin spaced evenly: the spacing, mm, and how many; `:x` (y, z) centres lined up, how many
 *   (1: a centre put on the line sizes are read from); else sides put on one line, how many.
 * - same-size: the size (a circle's diameter, an arc's radius), mm, and how many.
 * - round-number: `:a` the angle a side was set to and `:turn` the angle a ring of circles starts at, degrees; else the size as it is now, mm (a diameter, a radius, a width, a height, a pitch).
 * - tangent: the angle of the kink that was there, degrees.
 * - straight: `:c3` a corner the scan had rounded made sharp: the radius it had, mm; `:on` two sides made one, its length, mm; else a bent side made a line, its length, mm.
 * - round: `section3` a section of a skin made a circle (its diameter, mm) or an oval (its two widths, mm); else a free side made an arc: its radius, mm.
 * - mirror: how many outlines (not said).
 * - repeat-round: how many circles, and the diameter of the ring they sit on, mm. repeat-row: how many, and their pitch, mm.
 * Where the numbers are not what is written here (the engine changed), the kind alone is said.
 */
export function snapWords(s: Snap): string {
  const [a, b] = s.what, has = (x: number | undefined): x is number => x !== undefined && Number.isFinite(x);
  const id = s.id.replace(/\.\d+$/, ""), ends = (re: RegExp): boolean => re.test(id);
  switch (s.kind) {
    case "upright": return !has(a) ? t("Part stood straight") : ends(/origin:[xyz]$/) ? t("Part's place made a round number: {0}", sizeText(a)) : t("Part stood straight, turned by {0}", turnText(a));
    case "parallel": return !has(a) ? t("Sides made parallel") : ends(/:with$/) ? t("{0} sides made parallel", countText(a)) : t("Side lined up with the main direction, turned by {0}", turnText(a));
    case "square": return !has(a) ? t("Corner made square") : ends(/:with$/) ? t("{0} sides made parallel or square to each other", countText(a)) : t("Side made square to the main direction, turned by {0}", turnText(a));
    case "coaxial": return !has(a) ? t("Centres lined up") : ends(/(^|:)sections$/) ? t("{0} round sections centred on one line", countText(a)) : a >= 2 ? t("{0} arcs or circles given one centre", countText(a)) : ends(/:x$/) ? t("Centre of an arc put on the axis") : t("Side put on the axis");
    case "level":
      if (!has(a)) return t("Heights made level");
      if (ends(/(^|:)sections$/)) return has(b) ? t("{0} sections spaced evenly, {1} apart", countText(b), sizeText(a)) : t("Heights made level");
      if (ends(/slab\d+:z\d+$/)) return has(b) ? t("{0} heights made one: {1}", countText(b), sizeText(a)) : t("Heights made level");
      if (ends(/:[xyz]$/)) return a >= 2 ? t("{0} centres lined up", countText(a)) : t("Centre put on the base line");
      return t("{0} sides put on one line", countText(a));
    case "same-size": return has(a) && has(b) ? t("{0} arcs or circles made one size: {1}", countText(b), sizeText(a)) : t("Sizes made equal");
    case "round-number": return !has(a) ? t("Size made a round number") : ends(/:a$/) ? t("Side's angle made {0}", angleText(a)) : ends(/:turn$/) ? t("Ring of circles turned to {0}", angleText(a)) : t("Size made {0}", sizeText(a));
    case "tangent": return has(a) ? t("Kink of {0} made smooth", turnText(a)) : t("Line and curve joined smoothly");
    case "straight": return !has(a) ? t("Side made straight") : ends(/:c\d+$/) ? t("Rounded corner made sharp, radius {0}", sizeText(a)) : ends(/:on$/) ? t("Two sides made one straight side, {0} long", sizeText(a)) : t("Side made straight, {0} long", sizeText(a));
    case "round": return !has(a) ? t("Side made round") : !ends(/(^|:)section\d+$/) ? t("Side made an arc, radius {0}", sizeText(a)) : has(b) ? t("Section made an oval, {0} by {1}", sizeText(a), sizeText(b)) : t("Section made a circle, diameter {0}", sizeText(a));
    case "mirror": return t("Made symmetric");
    case "repeat-round": return has(a) && has(b) ? t("{0} circles set evenly on a ring {1} across", countText(a), sizeText(b)) : t("Made an even ring");
    case "repeat-row": return has(a) && has(b) ? t("{0} circles set in an even row, {1} apart", countText(a), sizeText(b)) : t("Made an even row");
  }
}
/**
 * A note's code as a sentence, as `compiler/convert.ts` means it; an unknown code says nothing. `made`: the plan it is said of makes a part (not the row that leaves the mesh as it is).
 * - `open-mesh`: the mesh has edges with one triangle only. A part made of it is a closed solid all the same.
 * - `many-pieces`: the mesh is several pieces: only the largest was measured and is made, and the import, with every piece of it, is switched off for it.
 * - `inside-guessed`: the mesh is open and the plan has surface where the mesh has none.
 * - `thin-part`: a rough mesh whose walls are only a few triangles thick. `partly-free`: an outline has a free curve in it. `reduced`: the page brought the mesh down before it was measured.
 * - `ends-flat`: a skin ends in flat faces, and a flat end leaves more of the part off than is allowed (a domed end is cut off).
 */
export function noteWords(code: string, made = true): string | null {
  switch (code) {
    case "inside-guessed": return made ? t("Where the mesh has no surface the shape of the part is a guess") : null;
    case "open-mesh": return made ? t("The mesh has gaps: the CAD part is closed over them") : t("The mesh has gaps");
    case "thin-part": return t("The part is thin: check its thickness after");
    case "many-pieces": return made ? t("The mesh is several pieces: only the largest is made, the others go") : t("The mesh is several pieces: only the largest was measured");
    case "reduced": return t("The mesh was measured with fewer triangles");
    case "partly-free": return t("Part of the outline is a free curve");
    case "ends-flat": return made ? t("An end of the part is cut off flat: some of it is lost") : null;
    default: return null;
  }
}

/** The steps sizes can be rounded to, in the person's unit (mm; in inches the like of them), as mm. */
const sizeStops = (): number[] => (units.system === "in" ? [0, 0.005, 0.01, 0.02, 0.05, 0.1, 0.25].map((x) => x * 25.4) : [0, 0.1, 0.25, 0.5, 1, 2, 5]);
/** The step sizes are rounded to for a person who works in inches and has not set one, mm: as the engine's own 0.5 or 1 mm by the size of the part (`compiler/knobs.ts`), in their unit: 0.02 or 0.05 in. */
export const sizeStep = (size: number): number => (size > 60 ? 0.05 : 0.02) * 25.4;
const WITHIN = [0.01, 5] as const, DETAIL_LEAST = 0.01;
const SHOWN = 12; // the snaps listed before "Show all"
/** A slider of 0 to 100 over a range whose steps grow with the value. */
const logAt = (p: number, lo: number, hi: number): number => Number((lo * Math.pow(hi / lo, p / 100)).toPrecision(2));
const logPos = (v: number, lo: number, hi: number): number => Math.round((100 * Math.log(Math.min(hi, Math.max(lo, v)) / lo)) / Math.log(hi / lo));

export function createCadPanel(host: HTMLElement, say: CadSays) {
  const card = panelShell(host, "meshcad", () => say.close(), undefined, "left");
  const armed = guardOpenClicks(card);
  const note = noteBox("info"), wrong = noteBox("warn"), advice = noteBox("info"), reading = noteBox("info");

  // the plans: rows to pick from
  const plans = document.createElement("div");
  plans.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.tight};margin:${SPACE.close} 0`;
  let plansSig = "";
  function planRows(v: CadView): void {
    const sig = JSON.stringify([v.picked, v.plans.map((p) => [p.level, p.recipe?.kind ?? "", p.fit, p.from ?? "", p.misfit ?? 0])]);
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
      name.textContent = !p.recipe ? levelWords(4) : p.from === "video" ? t("From the video · {0}", howWords(p.recipe.kind)) : `${levelWords(p.level)} · ${howWords(p.recipe.kind)}`;
      const fit = document.createElement("div");
      fit.style.cssText = `font-size:${TEXT_SIZE.hint};color:${C.faded};line-height:${LEADING.hint}`;
      fit.textContent = p.from === "video" ? t("Off the video's outlines by {0}", farText(p.misfit ?? 0)) : p.recipe ? t("Off by {0} on average, {1} or less nearly everywhere; {2}% within the limit", farText(p.fit.mean), farText(p.fit.p95), String(Math.round(Math.min(1, Math.max(0, p.fit.share)) * 100))) : t("Leave it as it is");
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
  const nearest = (v: number): number => { const stops = sizeStops(); return stops.reduce((best, s, i) => (Math.abs(s - v) < Math.abs(stops[best]! - v) ? i : best), 0); };
  const size = slider("size", t("Round sizes to"), t("Sizes are made round numbers when that moves them little"), sizeStops().length - 1, 1, (p) => sizeStops()[p] ?? 0, nearest, (v) => (v > 0 ? farText(v) : t("Off")));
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
    // (of a long list the first are shown, and with them every one the person turned off: it has to be in reach to be turned on again)
    perfect.replaceChildren(...(all ? snaps : snaps.filter((s, i) => i < SHOWN || s.off === "person")).map((s) => {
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
      moved.textContent = far ? t("too far: {0}", farText(s.moved)) : s.on && lengthOut(s.moved) >= 0.0005 ? farText(s.moved) : ""; // (how far it moved the surface; nothing where that is nothing)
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

  card.append(panelTitle(t("Make CAD")), note, wrong, plans, reading, advice, within.el, angle.el, size.el, detail.el, mirror.el, repeat.el, perfectTitle, perfect, more, notes, mesh.el, buttons);
  return {
    open(): void { armed(); all = false; plansSig = snapsSig = ""; card.style.display = "block"; },
    close(): void { card.style.display = "none"; },
    show(v: CadView): void {
      last = v;
      setNote(note, v.wrong ? null : v.words);
      setNote(wrong, v.wrong ? v.words : null);
      planRows(v);
      setNote(advice, v.advice);
      setNote(reading, v.reading ? t("Reading the video…") : null);
      detailMost = Math.max(5, Number((v.size / 4).toPrecision(2)) || 5);
      const k = v.used;
      for (const s of [within, angle, size, detail]) s.el.style.display = k ? "" : "none";
      mirror.el.style.display = repeat.el.style.display = k ? "" : "none";
      if (k) {
        within.set(k.within, v.set.within >= 0); angle.set(k.angle, v.set.angle >= 0); size.set(k.size, v.set.size >= 0); detail.set(k.detail, v.set.detail >= 0);
        mirror.box.checked = !!k.mirror; repeat.box.checked = !!k.repeat;
      }
      snapRows(v);
      const made = !!v.plans[v.picked]?.recipe;
      const lines = v.notes.map((code) => noteWords(code, made)).filter((x): x is string => !!x);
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
