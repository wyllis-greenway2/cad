// The video scan's page (`dec_scan_fresh_link`), made of the app's own controls. Three things to see: the list of scans, what to get ready
// for a new one, and the camera with its helpers. It shows what it is told and says what the person did.
import { textButton, pillShape, pillCss, pulsePill, badgeCss, cardCss, ruledRowCss, choiceRow, guardOpenClicks, windowScroll, BAR_BTN } from "../../ui/look.ts";
import { dressBox } from "../../ui/panelkit.ts";
import { C, LAYER, RADIUS, SHADOW, SPACE, TEXT_SIZE, WEIGHT, fontOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { boardPicture, objectPicture, turnPicture, heightPicture } from "./coach.ts";

export interface PageSays {
  close(): void; home(): void; fresh(): void; sheet(): void; custom(on: boolean): void; long(text: string): void; camera(): void;
  main(): void; height(): void; help(): void; gotIt(): void; row(id: string): void; keepOn(): void; anyway(): void;
}
export interface Row { id: string; picture: string | null; when: string; status: string; tone: "teal" | "amber" | "red" | "green"; action: string | null; /** 0 to 1; null: none */ bar: number | null; /** the rough model, drawn; null: none yet */ preview: HTMLCanvasElement | null }
export interface Dome { cells: { row: number; sector: number; count: number }[]; turned: number; now: { row: number; sector: number } | null; words: string }
export interface Filming {
  /** which of the two steps */ step: string;
  say: string; main: string | null; /** the main button breathes: it is what to do next */ urge: boolean;
  /** the height's button, for a phone that says no tilt */ height: string | null;
  bar: number | null; dome: Dome | null;
  /** the moving helper over the picture */ helper: "turn" | "up" | "down" | null;
  /** the dashed frame to fit the board in */ frame: boolean;
  quality: { words: string; good: boolean }[];
  coach: { kind: "board" | "object"; lines: string[] } | null;
  /** a question before going on */ ask: string | null;
}
export type Screen =
  | { screen: "home"; rows: Row[]; note: string }
  | { screen: "prepare"; custom: boolean; long: string; unit: string }
  | ({ screen: "camera" } & Filming);

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, css = "", words = ""): HTMLElementTagNameMap[K] => {
  const el = document.createElement(tag);
  el.style.cssText = css;
  if (words) el.textContent = words;
  return el;
};
const ROW_OF = `display:flex;align-items:center;gap:${SPACE.row};flex-wrap:wrap`;
const primary = (label: string, click: () => void): HTMLButtonElement => { const b = textButton(label, { click }); pulsePill(b); return b; };

export function createCapturePage(host: HTMLElement, say: PageSays) {
  const page = make("div", `position:fixed;inset:0;display:none;background:${C.page};z-index:${LAYER.page};font:${fontOf("page")};color:${C.ink};touch-action:manipulation`);
  host.appendChild(page);
  const armed = guardOpenClicks(page);
  for (const type of ["pointerdown", "pointerup", "wheel", "contextmenu", "click"]) page.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });

  // the list and the preparing: a column of cards that scrolls
  const sheet = make("div", `position:absolute;inset:0;overflow-y:auto;padding:max(${SPACE.wide}, env(safe-area-inset-top)) ${SPACE.wide} 40px`);
  windowScroll(sheet);
  const column = make("div", `max-width:560px;margin:0 auto;display:flex;flex-direction:column;gap:${SPACE.loose}`);
  sheet.appendChild(column);

  // the camera and what lies over it
  const cam = make("div", "position:absolute;inset:0;display:none");
  const video = make("video", "position:absolute;inset:0;width:100%;height:100%;object-fit:contain");
  video.playsInline = true; video.muted = true;
  const centred = (extra: string): HTMLDivElement => make("div", `position:absolute;left:50%;transform:translateX(-50%);box-sizing:border-box;width:max-content;max-width:calc(100% - 24px);${extra}`);
  const top = centred(`top:max(${SPACE.loose}, env(safe-area-inset-top));${ROW_OF};justify-content:center`);
  const step = make("span", pillShape({ size: "small", shadow: true, min: 0 }));
  const chips = make("span", `${ROW_OF};justify-content:center`);
  top.append(step, chips);
  const frame = make("div", `position:absolute;inset:18% 8% 24%;border:3px dashed ${C.teal};border-radius:${RADIUS.card};pointer-events:none`);
  const helper = make("div", "position:absolute;pointer-events:none");
  const dome = make("div", `position:absolute;right:${SPACE.close};top:60px;width:min(36vw, 36vh);pointer-events:none`);
  // the message stands low, over the buttons, as the app's messages do
  const low = centred(`bottom:max(${SPACE.loose}, env(safe-area-inset-bottom));display:flex;flex-direction:column;align-items:center;gap:${SPACE.row}`);
  const line = make("div", pillShape({ shadow: true, min: 0 }, `height:auto;min-height:${BAR_BTN}px;white-space:normal;text-align:center;padding-top:6px;padding-bottom:6px`));
  line.setAttribute("role", "status");
  const bar = make("div", `width:min(70vw, 420px);height:8px;border-radius:${RADIUS.small};background:${C.paper};box-shadow:${SHADOW.control};overflow:hidden`);
  const fill = make("div", `height:100%;background:${C.teal}`);
  bar.appendChild(fill);
  const foot = make("div", `${ROW_OF};justify-content:center`);
  const back = textButton("Back", { click: () => say.home() });
  const help = textButton("?", { click: () => say.help() });
  const height = textButton("Low", { click: () => say.height() });
  const main = textButton("Start", { click: () => say.main() });
  foot.append(back, help, height, main);
  low.append(line, bar, foot);
  const over = centred(`top:50%;transform:translate(-50%,-50%);width:min(92vw, 380px);${cardCss(`box-shadow:${SHADOW.frame};text-align:center;max-height:80%;overflow-y:auto`)}`);
  cam.append(video, frame, helper, dome, top, low, over);
  page.append(sheet, cam);

  // while the page is up the keys are its own: Escape leaves, and none reaches the model behind it
  const keys = (e: KeyboardEvent): void => { e.stopPropagation(); if (e.key === "Escape") say.close(); };
  const set = (el: HTMLElement, text: string | null): void => { el.style.display = text ? "" : "none"; if (text && el.textContent !== text) el.textContent = text; };
  const drawn = new Map<HTMLElement, string>();
  /** fills `el` again only when what it shows is new (the moving pictures would start over, and a press be lost) */
  const redraw = (el: HTMLElement, what: unknown, draw: () => void): void => { const key = JSON.stringify(what) ?? ""; if (drawn.get(el) !== key) { drawn.set(el, key); draw(); } };

  function list(v: Extract<Screen, { screen: "home" }>): void {
    const head = make("div", `${ROW_OF};justify-content:space-between`);
    head.append(make("div", `font:${fontOf("title", "heavy")}`, t("Video to 3D model")), textButton("Close", { click: () => say.close() }));
    const start = make("div", `${ROW_OF};justify-content:center`);
    start.append(primary("New scan", () => say.fresh()));
    const card = make("div", cardCss());
    if (!v.rows.length) card.append(make("div", `color:${C.faded}`, v.note));
    for (const [i, r] of v.rows.entries()) {
      const row = make("div", `${i ? ruledRowCss() : `padding:${SPACE.row} 0`};${ROW_OF};flex-wrap:nowrap`);
      const picture = make(r.picture ? "img" : "div", `width:64px;height:48px;flex:none;object-fit:cover;border-radius:${RADIUS.small};background:${C.pale}`);
      if (r.picture) (picture as HTMLImageElement).src = r.picture;
      const words = make("div", `flex:1;min-width:0;display:flex;flex-direction:column;gap:${SPACE.tight};align-items:flex-start`);
      words.append(make("div", `font-weight:${WEIGHT.strong}`, r.when), make("span", badgeCss(r.tone, "white-space:normal;height:auto;min-height:16px"), r.status));
      if (r.bar != null) {
        const track = make("div", `width:100%;height:6px;border-radius:${RADIUS.small};background:${C.pale};overflow:hidden`);
        track.appendChild(make("div", `height:100%;width:${Math.round(100 * r.bar)}%;background:${C.teal}`));
        words.appendChild(track);
      }
      row.append(picture, words);
      if (r.action) row.appendChild(textButton(r.action, { click: () => say.row(r.id) }));
      card.appendChild(row);
      if (r.preview) card.append(make("div", `font-size:${TEXT_SIZE.hint};color:${C.faded}`, t("Rough preview")), r.preview);
    }
    column.replaceChildren(head, start, card);
  }

  function prepare(v: Extract<Screen, { screen: "prepare" }>): void {
    const head = make("div", `${ROW_OF};justify-content:space-between`);
    head.append(make("div", `font:${fontOf("title", "heavy")}`, t("New scan")), textButton("Back", { click: () => say.home() }));
    const card = make("div", cardCss(`display:flex;flex-direction:column;gap:${SPACE.row}`));
    const picture = make("div", "max-width:320px;width:100%;margin:0 auto");
    picture.innerHTML = boardPicture();
    card.append(picture);
    for (const [i, words] of ["Print the scan sheet, or use any printed page.", "Tape it flat to stiff card or a board.", "Show nothing private on the page."].entries()) {
      const row = make("div", `${ROW_OF};flex-wrap:nowrap`);
      row.append(make("span", badgeCss("teal", "flex:none"), String(i + 1)), make("span", "", t(words)));
      card.appendChild(row);
    }
    const save = textButton("Save the scan sheet", { click: () => say.sheet() });
    save.style.alignSelf = "flex-start";
    const sizes = make("div", `${ROW_OF};${ruledRowCss()}`);
    const choices = make("div", ROW_OF);
    choiceRow(choices, [{ id: "usual", text: t("A4 or Letter page"), title: "", on: !v.custom }, { id: "other", text: t("Another size"), title: "", on: v.custom }], (id) => say.custom(id === "other"));
    sizes.appendChild(choices);
    card.append(save, sizes);
    if (v.custom) {
      const row = make("label", ROW_OF);
      const input = dressBox(make("input"), 90);
      input.inputMode = "decimal"; input.value = v.long;
      input.addEventListener("input", () => say.long(input.value));
      input.addEventListener("keydown", (e) => e.stopPropagation());
      row.append(make("span", `font-weight:${WEIGHT.strong}`, t("Long side of the page")), input, make("span", "opacity:.65", v.unit));
      card.append(row, make("div", `font-size:${TEXT_SIZE.hint};color:${C.faded}`, t("Only the real size depends on this.")));
    }
    const go = make("div", `${ROW_OF};justify-content:center`);
    go.append(primary("Start camera", () => say.camera()));
    column.replaceChildren(head, card, go);
  }

  function filming(v: Filming): void {
    set(step, v.step); set(line, v.say); set(main, v.main); set(height, v.height);
    redraw(main, ["urge", v.urge], () => { if (v.urge) pulsePill(main); else main.style.animation = ""; });
    redraw(chips, v.quality, () => chips.replaceChildren(...v.quality.map((q) => make("span", badgeCss(q.good ? "green" : "amber"), q.words))));
    frame.style.display = v.frame && !v.coach ? "" : "none";
    bar.style.display = v.bar == null ? "none" : "";
    if (v.bar != null) fill.style.width = `${Math.round(100 * Math.min(1, v.bar))}%`;
    redraw(dome, v.dome, () => { dome.innerHTML = v.dome ? domeSvg(v.dome) : ""; });
    redraw(helper, v.coach || v.ask ? null : v.helper, () => {
      const kind = v.coach || v.ask ? null : v.helper;
      helper.style.cssText = `position:absolute;pointer-events:none;${kind === "turn" ? "left:15%;right:15%;bottom:150px" : "left:16px;top:40%;width:56px"}`;
      helper.innerHTML = kind === "turn" ? turnPicture() : kind ? heightPicture(kind === "up") : "";
    });
    over.style.display = v.coach || v.ask ? "" : "none";
    redraw(over, [v.coach, v.ask], () => {
      over.replaceChildren();
      const under = make("div", `${ROW_OF};justify-content:center;margin-top:${SPACE.loose}`);
      if (v.coach) {
        const picture = make("div");
        picture.innerHTML = v.coach.kind === "board" ? boardPicture() : objectPicture();
        over.append(picture, ...v.coach.lines.map((words) => make("p", `margin:${SPACE.row} 0 0`, words)));
        under.append(primary("Got it", () => say.gotIt()));
      } else if (v.ask) {
        over.append(make("div", `font-weight:${WEIGHT.strong}`, v.ask));
        const on = textButton("Use it anyway", { click: () => say.anyway() });
        on.style.cssText = `${pillCss("light")};min-height:${BAR_BTN}px`;
        under.append(on, primary("Keep filming", () => say.keepOn()));
      }
      over.appendChild(under);
    });
  }

  return {
    video,
    open(): void { armed(); page.style.display = "block"; addEventListener("keydown", keys, true); },
    close(): void { page.style.display = "none"; removeEventListener("keydown", keys, true); },
    show(v: Screen): void {
      cam.style.display = v.screen === "camera" ? "" : "none";
      sheet.style.display = v.screen === "camera" ? "none" : "";
      if (v.screen === "camera") { drawn.delete(column); filming(v); return; }
      redraw(column, v.screen === "prepare" ? [v.screen, v.custom, v.unit] : v, () => (v.screen === "home" ? list(v) : prepare(v)));
    },
  };
}

/** A see-through dome over the object, the person at the front. It turns as the board turns. */
function domeSvg(d: Dome): string {
  const lean = 40 * Math.PI / 180, edge = [0, 28, 52, 84];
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
  patches.sort((a, b) => a.depth - b.depth);
  const words = d.words.replace(/[&<>]/g, "");
  return `<svg viewBox="-100 -96 200 176" width="100%" aria-hidden="true">${patches.map((p) => p.svg).join("")}<text y="76" font-size="15" text-anchor="middle" style="fill:${C.ink};stroke:${C.paper};paint-order:stroke" stroke-width="3">${words}</text></svg>`;
}
