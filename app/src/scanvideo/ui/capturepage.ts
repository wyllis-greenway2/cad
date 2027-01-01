// The video scan's parts of the page (`dec_scan_fresh_link`), made as the app's other tools are. The list of scans and what to get ready for
// a new one have the whole page (`dec_scan_flow`). The list of scans and the cleanup stand in the left window, beside the world view. While filming,
// the camera's picture lies where a drawing's sheet does: over the model, under every button and window of the page. It shows what it is told and says what the person did.
import { createUploadBox } from "../../ui/uploadbox.ts";
import { createSuccessFlash } from "../../ui/successflash.ts";
import { iconSvg } from "../../ui/icons.ts";
import { textButton, pillCss, pulsePill, badgeCss, cardCss, WHITE_PILL, warnMark, ruledRowCss, choiceRow, guardOpenClicks, ICON_AT, BAR_BTN, COARSE } from "../../ui/look.ts";
import { panelShell, panelTitle, panelRow, panelButtons, renameBox } from "../../ui/panelkit.ts";
import { C, LAYER, RADIUS, SHADOW, SPACE, TEXT_SIZE, WEIGHT, fontOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { boardPicture, objectPicture, turnPicture, heightPicture, overviewPicture, placePicture, markerPicture } from "./coach.ts";
import { createTurnCue, type Cue } from "./turncue.ts";

/** the paper the scan sheet is printed on */
export type Paper = "A4" | "Letter";

export interface PageSays {
  /** videos already filmed, instead of filming now */ files(): void; video(which: "bare" | "object", file: File): void; send(): void;
  close(): void; home(): void; fresh(): void; camera(): void;
  /** the pages before the camera: the paper chosen, the sheet saved, the two pages about it, and a step back */
  paper(paper: Paper): void; sheet(): void; toSheet(): void; toMake(): void; back(): void; /** a scan with no good sheet seen */ scanAnyway(): void;
  clean(change: Partial<Choices>): void; add(): void;
  main(): void; /** the empty page is filmed again */ again(): void; height(): void; help(): void; gotIt(): void; row(id: string): void; rename(id: string, name: string): void; retry(id: string): void; keepOn(): void; anyway(): void; restart(): void; restartNow(): void;
}
export interface Row { id: string; picture: string | null; when: string; status: string; tone: "teal" | "amber" | "red" | "green"; /** 0 to 1; null: none */ bar: number | null; /** it can be made again */ retry: boolean; /** a warning about the shape */ doubt: string | null; /** what would make the next scan better */ better: string[] }
/** The cleanup as chosen: how far a point may move and how wide a bump goes (mm), what is done, and how it is looked at. */
export interface Choices { within: number; width: number; smooth: boolean; flat: boolean; round: boolean; raw: boolean; colour: boolean }
export interface Tidy { /** when it was filmed */ when: string; choices: Choices; /** the two lengths as written */ within: string; width: string; /** the most the limit can be set to, mm */ most: number; working: boolean; /** what was made of it */ found: string[]; doubt: string | null; better: string[] }
export interface Dome { cells: { row: number; sector: number; count: number }[]; turned: number; now: { row: number; sector: number } | null; /** the view straight down: its pictures, and whether the phone is there */ top: { count: number; now: boolean }; words: string }
/** How the picture is, said by three signs: 0 good, 1 poor, 2 bad. */
export interface Quality { kind: "light" | "steady" | "sharp"; level: 0 | 1 | 2 }
export interface Filming {
  /** the scan can be started again; and that is what is being asked */ restart: boolean; restarting: boolean;
  /** how far the phone is held turned from the screen's up, degrees: what points up or down turns with it */ upright: number;
  /** the sheet as seen, in the camera picture's own small copy */ seen: { w: number; h: number; corners: [number, number][]; marks: [number, number][]; good: boolean } | null;
  /** the sheet to turn, where it is in the picture */ cue: Cue | null;
  /** help with the sheet */ help: { words: string; draw: boolean; create: boolean; anyway: boolean } | null;
  /** the object is to be put down */ place: boolean;
  say: string; /** what is said is something wrong with the picture */ warn: boolean; main: string | null; /** the main button breathes: it is what to do next */ urge: boolean;
  /** the height's button, for a phone that says no tilt */ height: string | null;
  bar: number | null; dome: Dome | null;
  /** the moving helper over the picture */ helper: "turn" | "up" | "down" | null;
  /** empty: no signs */ quality: Quality[];
  /** what would make a better model, said before the object is filmed */ advice: string[];
  coach: { kind: "board" | "object"; lines: string[] } | null;
  /** a question before going on */ ask: string | null;
}
export type Screen =
  | { screen: "home"; rows: Row[]; note: string }
  | { screen: "scan"; row: Row | null; /** the model shown is the rough one */ rough: boolean }
  | ({ screen: "tidy" } & Tidy)
  | { screen: "overview" }
  | { screen: "sheet"; paper: Paper }
  | { screen: "make" }
  | { screen: "files"; /** the names of the videos given */ bare: string | null; object: string | null }
  | ({ screen: "camera" } & Filming);

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, css = "", words = ""): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  el.style.cssText = css;
  if (words) el.textContent = words;
  return el;
};
const ROW_OF = `display:flex;align-items:center;gap:${SPACE.row};flex-wrap:wrap`;
const primary = (label: string, click: () => void): HTMLButtonElement => { const b = textButton(label, { click }); pulsePill(b); return b; };

/** A finished scan's warning, and what would make the next one better (said of a failed scan too). */
function notes(v: { doubt: string | null; better: string[] }): HTMLElement[] {
  const out: HTMLElement[] = [];
  if (v.doubt) out.push(make("div", badgeCss("red", "white-space:normal;height:auto;min-height:16px;align-self:flex-start"), v.doubt));
  if (v.better.length) {
    const el = make("div", `font-size:${TEXT_SIZE.hint};color:${C.faded}`);
    el.append(make("div", `font-weight:${WEIGHT.strong}`, t("Next time:")), ...v.better.map((words) => make("div", "", words)));
    out.push(el);
  }
  return out;
}

// (the two videos already filmed, as the guided camera would film them: the empty page, then the object on it)
export function createCapturePage(host: HTMLElement, say: PageSays) {
  // the list and the preparing: the app's left window
  const panel = panelShell(host, "scanvideo", () => say.close());
  const armed = guardOpenClicks(panel);
  const column = make("div", `display:flex;flex-direction:column;gap:${SPACE.loose}`);
  panel.append(panelTitle(t("Video to 3D model")), column);

  // the camera, where a drawing's sheet would be: the page's own buttons and windows stay over it
  const cam = make("div", `position:fixed;inset:0;display:none;background:${C.backdrop};z-index:${LAYER.drawings};touch-action:none;user-select:none;-webkit-user-select:none`);
  const video = make("video", "position:absolute;inset:0;width:100%;height:100%;object-fit:contain");
  video.playsInline = true; video.muted = true;
  const centred = (layer: string, extra: string): HTMLDivElement => make("div", `position:fixed;left:50%;transform:translateX(-50%);display:none;box-sizing:border-box;width:max-content;max-width:calc(100% - 24px);z-index:${layer};font:${fontOf("page")};color:${C.ink};${extra}`);
  const under = ICON_AT.top + BAR_BTN + 8; // (below the icons of the corners)
  const outline = make("div", "position:absolute;inset:0;pointer-events:none");
  const helper = make("div", "position:absolute;pointer-events:none");
  const dome = make("div", `position:absolute;left:${SPACE.close};top:${under + 40}px;width:min(34vw, 30vh);pointer-events:none`);
  // the message stands low, over the buttons and above the bottom bar, as the app's floating bars do
  const low = centred(LAYER.control, `bottom:calc(var(--row-h, calc(60px + var(--bar-h, 0px))) + ${SPACE.loose});flex-direction:column;align-items:center;gap:${SPACE.row}`);
  const advice = make("div", cardCss(`display:none;width:min(92vw, 380px);max-height:30vh;overflow-y:auto;text-align:center;box-shadow:${SHADOW.control}`));
  // what is said is the app's own message: the white pill
  const line = make("div", `${WHITE_PILL};position:static;height:auto;min-height:${BAR_BTN}px;padding-block:${SPACE.close};white-space:normal;text-align:center;max-width:100%`);
  line.setAttribute("role", "status");
  const bar = make("div", `width:min(70vw, 420px);height:8px;border-radius:${RADIUS.small};background:${C.paper};box-shadow:${SHADOW.control};overflow:hidden`);
  const fill = make("div", `height:100%;background:${C.teal}`);
  bar.appendChild(fill);
  const foot = make("div", `${ROW_OF};justify-content:center`);
  const height = textButton("Low", { click: () => say.height() });
  const main = textButton("Start", { click: () => say.main() });
  // the signs of the picture stand with the buttons: an icon, opening to its word when pressed or when something is wrong with it
  const opened = new Set<Quality["kind"]>();
  const signs = (["light", "steady", "sharp"] as const).map((kind) => {
    const words = { light: "Light", steady: "Steady", sharp: "Sharp" }[kind];
    const el = make("button", `${pillCss("light")};min-width:${BAR_BTN}px;padding:0 ${SPACE.row};gap:${SPACE.tight};display:none`);
    const word = make("span", "", t(words));
    const icon = make("span", "display:inline-flex");
    icon.innerHTML = iconSvg({ light: "sun", steady: "shake", sharp: "iris" }[kind]);
    el.type = "button"; el.title = t(words); el.setAttribute("aria-label", t(words));
    el.append(icon, word);
    const draw = (level: number): void => {
      word.style.display = level || opened.has(kind) ? "" : "none";
      el.style.background = level === 2 ? C.redSelected : level ? C.amberSelected : C.paper;
      el.style.borderColor = level === 2 ? C.red : level ? C.amber : C.line;
    };
    let now = 0;
    el.addEventListener("click", () => { if (!opened.delete(kind)) opened.add(kind); draw(now); });
    return { kind, el, set(level: number | null) { el.style.display = level == null ? "none" : "inline-flex"; if (level != null) { now = level; draw(level); } } };
  });
  const restart = textButton("Restart", { click: () => say.restart() });
  foot.append(...signs.map((q) => q.el), restart, height, main);
  low.append(advice, line, bar, foot);
  const over = centred(LAYER.window, `top:50%;transform:translate(-50%,-50%);width:min(92vw, 380px);${cardCss(`box-shadow:${SHADOW.frame};text-align:center;max-height:70vh;overflow-y:auto`)}`);
  const cue = createTurnCue();
  cam.append(video, outline, cue.el, helper, dome);

  // the pages before the camera lie where the camera's picture will
  const book = make("div", `position:fixed;inset:0;display:none;overflow-y:auto;box-sizing:border-box;padding:${under}px ${SPACE.loose} calc(var(--bar-h, 0px) + 96px);background:${C.backdrop};z-index:${LAYER.drawings};font:${fontOf("page")};color:${C.ink};touch-action:pan-y`);

  // in this view the History icon's place is Back and the XYZ button's is "?"; the buttons that look along an axis are put away
  const look = make("style");
  look.textContent = `html[data-scanview] [data-guide-part="history"],html[data-scanview] [data-guide-part="barMore"]{visibility:hidden!important}html[data-scanview] [data-guide-part="normalTo"],html[data-scanview] [data-world-orb]{display:none!important}`;
  const round = (words: string, press: () => void): HTMLButtonElement => {
    const b = make("button", `${pillCss("light")};position:fixed;display:none;width:${ICON_AT.size}px;height:${ICON_AT.size}px;min-height:0;padding:0;align-items:center;justify-content:center;border-radius:50%;z-index:${LAYER.topButton};box-shadow:${SHADOW.control}`, words);
    b.type = "button";
    b.addEventListener("click", (e) => { e.stopPropagation(); press(); });
    return b;
  };
  const back = round("", () => say.back()), help = round("?", () => say.help());
  back.innerHTML = iconSvg("back");
  back.title = t("Back"); back.setAttribute("aria-label", t("Back"));
  help.title = t("Help"); help.setAttribute("aria-label", t("Help"));
  back.style.left = `${ICON_AT.side}px`; back.style.top = `${ICON_AT.top}px`;
  host.append(cam, book, low, over, look, back, help);
  // a press on any of it is not the model's
  for (const el of [cam, book, low, over]) for (const type of ["pointerdown", "pointerup", "wheel", "contextmenu", "click"]) el.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });

  const set = (el: HTMLElement, text: string | null): void => { el.style.display = text ? "" : "none"; if (text && el.textContent !== text) el.textContent = text; };
  const drawn = new Map<HTMLElement, string>();
  /** fills `el` again only when what it shows is new (the moving pictures would start over, and a press be lost) */
  const redraw = (el: HTMLElement, what: unknown, draw: () => void): void => { const key = JSON.stringify(what) ?? ""; if (drawn.get(el) !== key) { drawn.set(el, key); draw(); } };

  /** How far a scan has got, as its words and its line. */
  function standing(r: Row): HTMLElement[] {
    const out: HTMLElement[] = [make("span", badgeCss(r.tone, "white-space:normal;height:auto;min-height:16px;align-self:flex-start"), r.status)];
    if (r.bar != null) out.push(progress(r.bar));
    return out;
  }
  function progress(share: number): HTMLElement {
    const track = make("div", `width:100%;height:6px;border-radius:${RADIUS.small};background:${C.pale};overflow:hidden`);
    track.appendChild(make("div", `height:100%;width:${Math.round(100 * share)}%;background:${C.teal}`));
    return track;
  }

  function list(v: Extract<Screen, { screen: "home" }>): void {
    const start = make("div", `${ROW_OF};justify-content:center`);
    start.append(primary("New scan", () => say.fresh()));
    if (column.querySelector("input[type=text]")) return; // (a name is being typed: it is not drawn over)
    const rows = make("div");
    if (!v.rows.length) rows.append(make("div", `color:${C.faded}`, v.note));
    for (const r of v.rows) {
      // (the whole row opens the scan's own window)
      const row = make("div", `${ruledRowCss()};${ROW_OF};flex-wrap:nowrap;cursor:pointer`);
      row.tabIndex = 0; row.setAttribute("role", "button");
      row.addEventListener("click", () => say.row(r.id));
      row.addEventListener("keydown", (e) => { if (e.key !== "Enter" && e.key !== " ") return; e.preventDefault(); e.stopPropagation(); say.row(r.id); });
      const picture = make(r.picture ? "img" : "div", `width:56px;height:42px;flex:none;object-fit:contain;border-radius:${RADIUS.small};background:${C.pale}`);
      if (r.picture) (picture as HTMLImageElement).src = r.picture;
      const words = make("div", `flex:1;min-width:0;display:flex;flex-direction:column;gap:${SPACE.tight}`);
      // (the picture, the name, and how far it is while it is made; the rest is in the scan's own window)
      const name = make("div", `font-weight:${WEIGHT.strong};overflow-wrap:anywhere;align-self:flex-start;max-width:100%;touch-action:manipulation`, r.when);
      // (renamed as a body or a sketch is in the History menu: a double click on the name; a single one opens the scan, a moment later)
      let opening = 0;
      name.title = COARSE ? t("Double tap to rename") : t("Double click to rename");
      name.addEventListener("click", (e) => { e.stopPropagation(); clearTimeout(opening); if (e.detail < 2) opening = window.setTimeout(() => say.row(r.id), 300); });
      name.addEventListener("dblclick", (e) => { e.stopPropagation(); clearTimeout(opening); renameBox(name, r.when, (to) => say.rename(r.id, to)); });
      words.append(name, ...(r.bar != null ? [progress(r.bar)] : []));
      row.append(picture, words);
      rows.appendChild(row);
    }
    column.replaceChildren(start, rows);
  }

  /** One scan's window while it has no cleanup yet. */
  function one(v: Extract<Screen, { screen: "scan" }>): void {
    const parts: HTMLElement[] = [];
    const r = v.row;
    if (r) parts.push(make("div", `font-weight:${WEIGHT.strong}`, r.when), ...standing(r), ...notes(r));
    else parts.push(make("div", `color:${C.faded}`, "…"));
    if (v.rough) parts.push(make("div", `font-size:${TEXT_SIZE.hint};color:${C.faded}`, t("Rough preview")));
    const does = make("div", `${ROW_OF};justify-content:space-between`);
    does.append(textButton("Back to scans", { click: () => say.home() }));
    if (r?.retry) does.append(primary("Try again", () => say.retry(r.id)));
    column.replaceChildren(...parts, does);
  }

  // made once: a box made again would forget what it was given
  const boxes = (["bare", "object"] as const).map((which) => {
    const el = make("div", `display:flex;flex-direction:column;${ruledRowCss()}`);
    const name = make("div", `font-weight:${WEIGHT.strong}`, t(which === "bare" ? "Empty page video" : "Object video"));
    const box = createUploadBox({ video: true, take: (file) => say.video(which, file) });
    const given = make("div", `font-size:${TEXT_SIZE.hint};color:${C.faded};overflow-wrap:anywhere`);
    el.append(name, box.el, given);
    return { which, el, box, given };
  });

  function files(v: Extract<Screen, { screen: "files" }>): void {
    for (const b of boxes) { b.box.set(!!v[b.which]); b.given.textContent = v[b.which] ?? ""; }
    const go = make("div", `${ROW_OF};justify-content:space-between`);
    go.append(textButton("Back", { click: () => say.back() }));
    if (v.bare && v.object) go.append(primary("Make 3D", () => say.send()));
    column.replaceChildren(...boxes.map((b) => b.el), go);
  }

  const sheetPage = (...parts: HTMLElement[]): void => {
    const inner = make("div", `display:flex;flex-direction:column;align-items:center;gap:${SPACE.loose};width:min(100%, 420px);margin:0 auto;text-align:center`);
    inner.append(...parts);
    book.replaceChildren(inner);
  };
  const picture = (svg: string): HTMLDivElement => { const el = make("div", "width:min(100%, 320px)"); el.innerHTML = svg; return el; };
  const heading = (words: string): HTMLElement => make("div", `font-size:1.2em;font-weight:${WEIGHT.strong}`, t(words));
  const lines = (words: string[]): HTMLElement[] => words.map((w) => make("div", "", t(w)));
  const quiet = (label: string, click: () => void): HTMLButtonElement => { const b = textButton(label, { click }); b.style.cssText = `${pillCss("light")};min-height:${BAR_BTN}px`; return b; };

  function overview(): void {
    const steps = make("div", `display:flex;flex-direction:column;align-items:flex-start;gap:${SPACE.section};text-align:left;font-size:1.1em`);
    const step = (n: number, words: string): void => {
      const row = make("div", `display:flex;align-items:center;gap:${SPACE.loose}`);
      row.append(make("span", badgeCss("teal", "flex:none;width:34px;height:34px;border-radius:50%;font-size:17px"), String(n)), make("span", "", t(words)));
      steps.appendChild(row);
    };
    step(1, "Scan sheet alone");
    step(2, "Place object on sheet");
    step(3, "Rotate sheet while filming");
    // (the Print button and the two at the foot have the same room above and below, and the two are one width)
    const AIR = `margin:${SPACE.wide} 0`;
    const print = quiet("Print scan sheet", () => say.toSheet());
    print.style.cssText += `;width:min(100%, 300px);justify-content:center;${AIR}`;
    const does = make("div", `display:grid;grid-template-columns:1fr 1fr;gap:${SPACE.row};width:min(100%, 360px);${AIR}`);
    const both = [quiet("Upload videos", () => say.files()), primary("Start scan", () => say.camera())];
    for (const b of both) { b.style.justifyContent = "center"; b.style.minWidth = "0"; }
    does.append(...both);
    sheetPage(heading("Video to 3D model"), picture(overviewPicture()), print, steps, does);
  }

  function sheetChoice(v: Extract<Screen, { screen: "sheet" }>): void {
    const papers = make("div", ROW_OF);
    choiceRow(papers, [{ id: "A4", text: "A4", title: "", on: v.paper === "A4" }, { id: "Letter", text: t("Letter"), title: "", on: v.paper === "Letter" }], (id) => say.paper(id as Paper));
    sheetPage(heading("Print scan sheet"), picture(boardPicture()), ...lines(["Tape it flat to stiff card or a board.", "Show nothing private on the page."]), papers,
      primary("Save the scan sheet", () => say.sheet()), quiet("Can't print?", () => say.toMake()), primary("Next", () => say.camera()));
  }

  function makeSheet(): void {
    sheetPage(heading("Make your own sheet"), picture(markerPicture()),
      ...lines(["Use a flat, light rectangle: paper, card or board.", "Draw many different shapes on it, with marker or paint.", "Spirals, squares, circles, triangles and letters work well.", "Lay it on something darker, all corners showing.", "After adding a part, set its size with Scale."]),
      primary("Next", () => say.camera()));
  }

  function filming(v: Filming): void {
    cue.set(v.coach || v.ask ? null : v.cue);
    set(main, v.main); set(height, v.height);
    restart.style.display = v.restart ? "" : "none";
    redraw(line, [v.say, v.warn], () => { line.replaceChildren(...(v.warn ? [warnMark()] : []), v.say); line.style.display = v.say ? "flex" : "none"; });
    for (const q of signs) q.set(v.quality.find((x) => x.kind === q.kind)?.level ?? null);
    redraw(main, ["urge", v.urge], () => { if (v.urge) pulsePill(main); else main.style.animation = ""; });
    redraw(advice, v.help, () => {
      advice.style.display = v.help ? "" : "none";
      advice.replaceChildren();
      if (!v.help) return;
      if (v.help.draw) { const drawing = make("div", "width:min(100%, 220px);margin:0 auto"); drawing.innerHTML = markerPicture(); advice.append(drawing); }
      advice.append(make("div", "", v.help.words));
      const does = make("div", `${ROW_OF};justify-content:center;margin-top:${SPACE.row}`);
      if (v.help.create) does.append(textButton("Create a Sheet", { click: () => say.toSheet() }));
      if (v.help.anyway) does.append(textButton("Scan anyway", { click: () => say.scanAnyway() }));
      advice.append(does);
    });
    redraw(outline, v.seen, () => {
      const s = v.seen;
      outline.innerHTML = s ? `<svg viewBox="0 0 ${s.w} ${s.h}" width="100%" height="100%" aria-hidden="true"><path d="M${s.corners.map((c) => `${c[0].toFixed(1)} ${c[1].toFixed(1)}`).join("L")}Z" fill="none" style="stroke:${s.good ? C.teal : C.amber}" stroke-width="3" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>${s.marks.map((m) => `<circle cx="${m[0]}" cy="${m[1]}" r="2.5" style="fill:${s.good ? C.teal : C.amber}"/>`).join("")}</svg>` : "";
    });
    bar.style.display = v.bar == null ? "none" : "";
    if (v.bar != null) fill.style.width = `${Math.round(100 * Math.min(1, v.bar))}%`;
    redraw(dome, v.dome, () => { dome.innerHTML = v.dome ? domeSvg(v.dome) : ""; });
    dome.style.transform = `rotate(${v.upright}deg)`;
    redraw(helper, v.coach || v.ask ? null : v.helper, () => {
      const kind = v.coach || v.ask ? null : v.helper;
      helper.style.cssText = `position:absolute;pointer-events:none;${kind === "turn" ? "left:15%;right:15%;bottom:220px" : "right:16px;top:40%;width:56px"}`;
      helper.innerHTML = kind === "turn" ? turnPicture() : kind ? heightPicture(kind === "up") : "";
    });
    helper.style.transform = v.helper === "turn" ? "" : `rotate(${v.upright}deg)`;
    over.style.display = v.coach || v.ask || v.place ? "" : "none";
    redraw(over, [v.coach, v.ask, v.place, v.advice], () => {
      over.replaceChildren();
      const under = make("div", `${ROW_OF};justify-content:center;margin-top:${SPACE.loose}`);
      if (v.coach) {
        const picture = make("div");
        picture.innerHTML = v.coach.kind === "board" ? boardPicture() : objectPicture();
        over.append(picture, ...v.coach.lines.map((words) => make("p", `margin:${SPACE.row} 0 0`, words)));
        under.append(primary("Got it", () => say.gotIt()));
      } else if (v.ask && v.restarting) {
        over.append(make("div", `font-weight:${WEIGHT.strong}`, v.ask));
        under.append(quiet("Restart", () => say.restartNow()), primary("Keep filming", () => say.keepOn()));
      } else if (v.ask) {
        over.append(make("div", `font-weight:${WEIGHT.strong}`, v.ask));
        const on = textButton("Use it anyway", { click: () => say.anyway() });
        on.style.cssText = `${pillCss("light")};min-height:${BAR_BTN}px`;
        under.append(on, primary("Keep filming", () => say.keepOn()));
      } else if (v.place) {
        const drawing = make("div");
        drawing.innerHTML = placePicture();
        over.append(drawing, make("div", `font-weight:${WEIGHT.strong}`, t("Place the object on the sheet.")));
        if (v.advice.length) {
          over.append(make("p", `margin:${SPACE.loose} 0 0;font-weight:${WEIGHT.strong}`, t("For a better model:")), ...v.advice.map((words) => make("div", "", words)));
          under.append(quiet("Film the empty page again", () => say.again()));
        }
        under.append(primary("Next", () => say.main()));
      }
      over.appendChild(under);
    });
  }

  // the cleanup's rows are made once and then only told the values: a slider made again while held would be let go
  let tidying: { box: HTMLDivElement; set(v: Tidy): void } | null = null;
  function tidyRows(): NonNullable<typeof tidying> {
    const box = make("div", `display:flex;flex-direction:column;gap:${SPACE.tight}`);
    const filmed = make("div", `font-weight:${WEIGHT.strong}`);
    const said = make("div", `display:flex;flex-direction:column;gap:${SPACE.tight}`);
    box.append(filmed, said);
    const length = (label: string, key: "within" | "width", min: string, max: string, step: string): { slider: HTMLInputElement; unit: HTMLElement } => {
      const slider = make("input");
      slider.type = "range"; slider.min = min; slider.max = max; slider.step = step;
      const row = panelRow(t(label), slider, " ");
      row.unit.style.cssText += ";width:9ch;flex:none;white-space:nowrap";
      slider.addEventListener("change", () => say.clean({ [key]: Number(slider.value) }));
      box.appendChild(row.el);
      return { slider, unit: row.unit };
    };
    const limit = length("Stay within", "within", "0", "10", "0.1"), wide = length("Smooth bumps up to", "width", "6", "60", "1");
    const tick = (label: string, key: "smooth" | "flat" | "round" | "raw" | "colour"): HTMLInputElement => {
      const el = make("input");
      el.type = "checkbox";
      el.addEventListener("change", () => say.clean({ [key]: el.checked }));
      box.appendChild(panelRow(t(label), el).el);
      return el;
    };
    const ticks = { smooth: tick("Smooth", "smooth"), flat: tick("Flat faces", "flat"), round: tick("Make round", "round"), raw: tick("Show raw", "raw"), colour: tick("Show flat and round parts", "colour") };
    const found = make("div", `font-size:${TEXT_SIZE.hint};color:${C.faded};min-height:2.6em;white-space:pre-line`);
    found.setAttribute("role", "status");
    const buttons = panelButtons({ label: t("Back to scans"), click: () => say.home() }, { label: t("Add to model"), click: () => say.add() });
    box.append(found, buttons);
    const add = buttons.lastElementChild as HTMLButtonElement;
    return {
      box,
      set(v) {
        filmed.textContent = v.when;
        limit.slider.max = String(v.most);
        for (const [row, value, text] of [[limit, v.choices.within, v.within], [wide, v.choices.width, v.width]] as const) {
          if (document.activeElement !== row.slider) row.slider.value = String(value);
          row.unit.textContent = text;
        }
        for (const [key, el] of Object.entries(ticks)) el.checked = v.choices[key as keyof typeof ticks];
        redraw(said, [v.doubt, v.better], () => said.replaceChildren(...notes(v)));
        found.textContent = v.working ? t("Working…") : v.found.join("\n");
        add.disabled = v.working;
      },
    };
  }

  const camera = (on: boolean): void => {
    cam.style.display = on ? "block" : "none";
    low.style.display = on ? "flex" : "none";
    if (!on) { over.style.display = "none"; cue.set(null); }
  };
  /** The page has the whole view (`dec_scan_flow`), or the world view is there again. */
  const whole = (on: boolean, asking: boolean): void => {
    if (on) document.documentElement.dataset.scanview = "1"; else delete document.documentElement.dataset.scanview;
    back.style.display = on ? "flex" : "none";
    help.style.display = on && asking ? "flex" : "none";
    if (!on || !asking) return;
    // (where the XYZ button stands)
    const at = document.querySelector('[data-guide-part="barMore"]')?.getBoundingClientRect();
    help.style.left = at?.width ? `${at.left}px` : "";
    help.style.top = at?.width ? `${at.top}px` : "";
    help.style.right = at?.width ? "" : `${ICON_AT.side}px`;
    help.style.bottom = at?.width ? "" : `calc(var(--bar-h, 0px) + ${ICON_AT.top}px)`;
  };
  return {
    video,
    /** something was scanned: the green check */ done: createSuccessFlash(),
    open(): void { armed(); },
    close(): void { panel.style.display = "none"; book.style.display = "none"; camera(false); whole(false, false); },
    show(v: Screen): void {
      const pages = v.screen === "overview" || v.screen === "sheet" || v.screen === "make";
      camera(v.screen === "camera");
      whole(pages || v.screen === "camera", v.screen === "camera");
      book.style.display = pages ? "block" : "none";
      panel.style.display = pages || v.screen === "camera" ? "none" : "block";
      if (v.screen === "camera") { drawn.delete(column); drawn.delete(book); filming(v); return; }
      drawn.delete(over); drawn.delete(outline); drawn.delete(advice); drawn.delete(line);
      if (v.screen === "overview") return redraw(book, v, overview);
      if (v.screen === "sheet") return redraw(book, v, () => sheetChoice(v));
      if (v.screen === "make") return redraw(book, v, makeSheet);
      drawn.delete(book);
      if (v.screen === "tidy") {
        tidying ??= tidyRows();
        if (tidying.box.parentNode !== column) { drawn.delete(column); column.replaceChildren(tidying.box); }
        return tidying.set(v);
      }
      redraw(column, v, () => (v.screen === "home" ? list(v) : v.screen === "scan" ? one(v) : files(v)));
    },
  };
}

/** A see-through dome over the object, the person at the front. It turns as the board turns. */
function domeSvg(d: Dome): string {
  const lean = 40 * Math.PI / 180, edge = [0, 25, 49, 70]; // (above the last: the face on top, seen straight down)
  const at = (turn: number, up: number): [number, number, number] => {
    const a = (turn - 90) * Math.PI / 180, e = up * Math.PI / 180;
    const x = Math.cos(e) * Math.cos(a), y = Math.cos(e) * Math.sin(a), z = Math.sin(e);
    return [x * 90, -(y * Math.sin(lean) + z * Math.cos(lean)) * 90, z * Math.sin(lean) - y * Math.cos(lean)];
  };
  const patches = d.cells.map(({ row, sector, count }) => {
    const to = d.turned - sector * 30, from = to - 30;
    const ring: [number, number, number][] = [];
    for (let i = 0; i <= 4; i++) ring.push(at(from + i * 7.5, edge[row]!));
    for (let i = 4; i >= 0; i--) ring.push(at(from + i * 7.5, edge[row + 1]!));
    const depth = ring.reduce((sum, q) => sum + q[2], 0) / ring.length;
    const now = d.now?.row === row && d.now.sector === sector;
    const colour = count >= 2 ? C.teal : count ? C.amber : C.faded;
    return { depth: now ? 9 : depth, svg: `<path d="M${ring.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join("L")}Z" style="fill:${colour};stroke:${now ? C.amber : C.paper}" fill-opacity="${count ? (depth > 0 ? 0.8 : 0.45) : depth > 0 ? 0.25 : 0.12}" stroke-width="${now ? 4 : 0.7}"/>` };
  });
  const cap = Array.from({ length: 24 }, (_, i) => at(i * 15, edge[3]!)), full = d.top.count >= 2, some = d.top.count > 0;
  patches.push({ depth: d.top.now ? 10 : cap.reduce((sum, q) => sum + q[2], 0) / cap.length, svg: `<path d="M${cap.map((q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`).join("L")}Z" style="fill:${full ? C.teal : some ? C.amber : C.faded};stroke:${d.top.now ? C.amber : C.paper}" fill-opacity="${some ? 0.8 : 0.25}" stroke-width="${d.top.now ? 4 : 0.7}"/>` });
  patches.sort((a, b) => a.depth - b.depth);
  const words = d.words.replace(/[&<>]/g, "");
  return `<svg viewBox="-100 -96 200 176" width="100%" aria-hidden="true">${patches.map((p) => p.svg).join("")}<text y="76" font-size="15" text-anchor="middle" style="fill:${C.ink};stroke:${C.paper};paint-order:stroke" stroke-width="3">${words}</text></svg>`;
}
