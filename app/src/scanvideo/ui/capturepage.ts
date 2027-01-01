// The video scan's parts of the page (`dec_scan_fresh_link`), made as the app's other tools are. The list of scans and what to get ready for
// a new one stand in the left window, beside the world view, where a scan is shown before it is added. While filming, the camera's picture lies
// where a drawing's sheet does: over the model, under every button and window of the page. It shows what it is told and says what the person did.
import { createUploadBox } from "../../ui/uploadbox.ts";
import { textButton, pillShape, pillCss, pulsePill, badgeCss, cardCss, ruledRowCss, choiceRow, guardOpenClicks, ICON_AT, BAR_BTN } from "../../ui/look.ts";
import { dressBox, panelShell, panelTitle, panelRow, panelButtons } from "../../ui/panelkit.ts";
import { C, LAYER, RADIUS, SHADOW, SPACE, TEXT_SIZE, WEIGHT, fontOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { boardPicture, objectPicture, turnPicture, heightPicture } from "./coach.ts";

export interface PageSays {
  /** videos already filmed, instead of filming now */ files(): void; video(which: "bare" | "object", file: File): void; send(): void;
  close(): void; home(): void; fresh(): void; sheet(): void; custom(on: boolean): void; long(text: string): void; camera(): void;
  clean(change: Partial<Choices>): void; add(): void;
  main(): void; /** the empty page is filmed again */ again(): void; height(): void; help(): void; gotIt(): void; row(id: string): void; look(id: string): void; keepOn(): void; anyway(): void;
}
export interface Row { id: string; picture: string | null; when: string; status: string; tone: "teal" | "amber" | "red" | "green"; action: string | null; /** 0 to 1; null: none */ bar: number | null; /** there is a model to look at in the world view */ look: boolean; /** it is the one shown now */ shown: boolean; /** a warning about the shape */ doubt: string | null; /** what would make the next scan better */ better: string[] }
/** The cleanup as chosen: how far a point may move and how wide a bump goes (mm), what is done, and how it is looked at. */
export interface Choices { within: number; width: number; smooth: boolean; flat: boolean; round: boolean; raw: boolean; colour: boolean }
export interface Tidy { choices: Choices; /** the two lengths as written */ within: string; width: string; /** the most the limit can be set to, mm */ most: number; working: boolean; /** what was made of it */ found: string[]; doubt: string | null; better: string[] }
export interface Dome { cells: { row: number; sector: number; count: number }[]; turned: number; now: { row: number; sector: number } | null; words: string }
export interface Filming {
  /** which of the two steps */ step: string;
  say: string; main: string | null; /** the main button breathes: it is what to do next */ urge: boolean;
  /** the height's button, for a phone that says no tilt */ height: string | null;
  bar: number | null; dome: Dome | null;
  /** the moving helper over the picture */ helper: "turn" | "up" | "down" | null;
  /** the dashed frame to fit the board in */ frame: boolean;
  quality: { words: string; good: boolean }[];
  /** what would make a better model, said before the object is filmed */ advice: string[];
  coach: { kind: "board" | "object"; lines: string[] } | null;
  /** a question before going on */ ask: string | null;
}
export type Screen =
  | { screen: "home"; rows: Row[]; note: string; /** the model shown is the rough one */ rough: boolean }
  | ({ screen: "tidy" } & Tidy)
  | { screen: "prepare"; custom: boolean; long: string; unit: string }
  | { screen: "files"; custom: boolean; long: string; unit: string; /** the names of the videos given */ bare: string | null; object: string | null }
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
  const cam = make("div", `position:fixed;inset:0;display:none;background:${C.pale};z-index:${LAYER.drawings};touch-action:none;user-select:none;-webkit-user-select:none`);
  const video = make("video", "position:absolute;inset:0;width:100%;height:100%;object-fit:contain");
  video.playsInline = true; video.muted = true;
  const centred = (layer: string, extra: string): HTMLDivElement => make("div", `position:fixed;left:50%;transform:translateX(-50%);display:none;box-sizing:border-box;width:max-content;max-width:calc(100% - 24px);z-index:${layer};font:${fontOf("page")};color:${C.ink};${extra}`);
  const under = ICON_AT.top + BAR_BTN + 8; // (below the icons of the corners)
  const top = centred(LAYER.control, `top:${under}px;flex-wrap:wrap;gap:${SPACE.row};justify-content:center;pointer-events:none`);
  const step = make("span", pillShape({ size: "small", shadow: true, min: 0 }));
  const chips = make("span", `${ROW_OF};justify-content:center`);
  top.append(step, chips);
  const frame = make("div", `position:absolute;inset:22% 8% 30%;border:3px dashed ${C.teal};border-radius:${RADIUS.card};pointer-events:none`);
  const helper = make("div", "position:absolute;pointer-events:none");
  const dome = make("div", `position:absolute;left:${SPACE.close};top:${under + 40}px;width:min(34vw, 30vh);pointer-events:none`);
  // the message stands low, over the buttons and above the bottom bar, as the app's floating bars do
  const low = centred(LAYER.control, `bottom:calc(var(--row-h, calc(60px + var(--bar-h, 0px))) + ${SPACE.loose});flex-direction:column;align-items:center;gap:${SPACE.row}`);
  const advice = make("div", cardCss(`display:none;width:min(92vw, 380px);max-height:30vh;overflow-y:auto;text-align:center;box-shadow:${SHADOW.control}`));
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
  low.append(advice, line, bar, foot);
  const over = centred(LAYER.window, `top:50%;transform:translate(-50%,-50%);width:min(92vw, 380px);${cardCss(`box-shadow:${SHADOW.frame};text-align:center;max-height:70vh;overflow-y:auto`)}`);
  cam.append(video, frame, helper, dome);
  host.append(cam, top, low, over);
  // a press on any of it is not the model's
  for (const el of [cam, low, over]) for (const type of ["pointerdown", "pointerup", "wheel", "contextmenu", "click"]) el.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });

  const set = (el: HTMLElement, text: string | null): void => { el.style.display = text ? "" : "none"; if (text && el.textContent !== text) el.textContent = text; };
  const drawn = new Map<HTMLElement, string>();
  /** fills `el` again only when what it shows is new (the moving pictures would start over, and a press be lost) */
  const redraw = (el: HTMLElement, what: unknown, draw: () => void): void => { const key = JSON.stringify(what) ?? ""; if (drawn.get(el) !== key) { drawn.set(el, key); draw(); } };

  function list(v: Extract<Screen, { screen: "home" }>): void {
    const start = make("div", `${ROW_OF};justify-content:center`);
    start.append(primary("New scan", () => say.fresh()));
    const rows = make("div");
    if (!v.rows.length) rows.append(make("div", `color:${C.faded}`, v.note));
    for (const r of v.rows) {
      const row = make("div", `${ruledRowCss()};${ROW_OF};flex-wrap:nowrap${r.shown ? `;background:${C.tealSelected}` : ""}`);
      const picture = make(r.picture ? "img" : "div", `width:56px;height:42px;flex:none;object-fit:cover;border-radius:${RADIUS.small};background:${C.pale}`);
      if (r.picture) (picture as HTMLImageElement).src = r.picture;
      const words = make("div", `flex:1;min-width:0;display:flex;flex-direction:column;gap:${SPACE.tight};align-items:flex-start`);
      words.append(make("div", `font-weight:${WEIGHT.strong}`, r.when), make("span", badgeCss(r.tone, "white-space:normal;height:auto;min-height:16px"), r.status));
      if (r.bar != null) {
        const track = make("div", `width:100%;height:6px;border-radius:${RADIUS.small};background:${C.pale};overflow:hidden`);
        track.appendChild(make("div", `height:100%;width:${Math.round(100 * r.bar)}%;background:${C.teal}`));
        words.appendChild(track);
      }
      row.append(picture, words);
      const does = make("div", `display:flex;flex-direction:column;gap:${SPACE.tight};flex:none`);
      if (r.look) does.appendChild(textButton("Show", { click: () => say.look(r.id) }));
      if (r.action) does.appendChild(textButton(r.action, { click: () => say.row(r.id) }));
      row.appendChild(does);
      // (below the row, where the whole width is there for the words)
      const said = notes(r);
      if (said.length) { const under = make("div", `display:flex;flex-direction:column;gap:${SPACE.tight};padding:0 0 ${SPACE.row}`); under.append(...said); rows.append(row, under); }
      else rows.appendChild(row);
    }
    column.replaceChildren(start, rows);
    if (v.rough) column.appendChild(make("div", `font-size:${TEXT_SIZE.hint};color:${C.faded}`, t("Rough preview")));
  }

  /** The page's size: A4 or Letter, or its long side typed. */
  function pageSize(v: { custom: boolean; long: string; unit: string }): HTMLElement[] {
    const sizes = make("div", `${ROW_OF};${ruledRowCss()}`);
    const choices = make("div", ROW_OF);
    choiceRow(choices, [{ id: "usual", text: t("A4 or Letter page"), title: "", on: !v.custom }, { id: "other", text: t("Another size"), title: "", on: v.custom }], (id) => say.custom(id === "other"));
    sizes.appendChild(choices);
    if (!v.custom) return [sizes];
    const row = make("label", ROW_OF);
    const input = dressBox(make("input"), 90);
    input.inputMode = "decimal"; input.value = v.long;
    input.addEventListener("input", () => say.long(input.value));
    input.addEventListener("keydown", (e) => e.stopPropagation());
    row.append(make("span", `font-weight:${WEIGHT.strong}`, t("Long side of the page")), input, make("span", "opacity:.65", v.unit));
    return [sizes, row, make("div", `font-size:${TEXT_SIZE.hint};color:${C.faded}`, t("Only the real size depends on this."))];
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
    go.append(textButton("Back", { click: () => say.fresh() }));
    if (v.bare && v.object) go.append(primary("Make 3D", () => say.send()));
    column.replaceChildren(...boxes.map((b) => b.el), ...pageSize(v), go);
  }

  function prepare(v: Extract<Screen, { screen: "prepare" }>): void {
    const card = make("div", `display:flex;flex-direction:column;gap:${SPACE.row}`);
    const picture = make("div", "max-width:240px;width:100%;margin:0 auto");
    picture.innerHTML = boardPicture();
    card.append(picture);
    for (const [i, words] of ["Print the scan sheet, or use any printed page.", "Tape it flat to stiff card or a board.", "Show nothing private on the page."].entries()) {
      const row = make("div", `${ROW_OF};flex-wrap:nowrap`);
      row.append(make("span", badgeCss("teal", "flex:none"), String(i + 1)), make("span", "", t(words)));
      card.appendChild(row);
    }
    const save = textButton("Save the scan sheet", { click: () => say.sheet() });
    save.style.alignSelf = "flex-start";
    const upload = textButton("Upload videos", { click: () => say.files() });
    upload.style.alignSelf = "flex-start";
    card.append(save, upload, ...pageSize(v));
    const go = make("div", `${ROW_OF};justify-content:space-between`);
    go.append(textButton("Back", { click: () => say.home() }), primary("Start camera", () => say.camera()));
    column.replaceChildren(card, go);
  }

  function filming(v: Filming): void {
    set(step, v.step); set(line, v.say); set(main, v.main); set(height, v.height);
    redraw(main, ["urge", v.urge], () => { if (v.urge) pulsePill(main); else main.style.animation = ""; });
    redraw(advice, v.advice, () => {
      advice.style.display = v.advice.length ? "" : "none";
      const again = textButton("Film the empty page again", { click: () => say.again() });
      again.style.marginTop = SPACE.row;
      advice.replaceChildren(make("div", `font-weight:${WEIGHT.strong}`, t("For a better model:")), ...v.advice.map((words) => make("div", "", words)), again);
    });
    redraw(chips, v.quality, () => chips.replaceChildren(...v.quality.map((q) => make("span", badgeCss(q.good ? "green" : "amber"), q.words))));
    frame.style.display = v.frame && !v.coach ? "" : "none";
    bar.style.display = v.bar == null ? "none" : "";
    if (v.bar != null) fill.style.width = `${Math.round(100 * Math.min(1, v.bar))}%`;
    redraw(dome, v.dome, () => { dome.innerHTML = v.dome ? domeSvg(v.dome) : ""; });
    redraw(helper, v.coach || v.ask ? null : v.helper, () => {
      const kind = v.coach || v.ask ? null : v.helper;
      helper.style.cssText = `position:absolute;pointer-events:none;${kind === "turn" ? "left:15%;right:15%;bottom:220px" : "right:16px;top:40%;width:56px"}`;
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

  // the cleanup's rows are made once and then only told the values: a slider made again while held would be let go
  let tidying: { box: HTMLDivElement; set(v: Tidy): void } | null = null;
  function tidyRows(): NonNullable<typeof tidying> {
    const box = make("div", `display:flex;flex-direction:column;gap:${SPACE.tight}`);
    const said = make("div", `display:flex;flex-direction:column;gap:${SPACE.tight}`);
    box.appendChild(said);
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
    const buttons = panelButtons({ label: t("Back"), click: () => say.home() }, { label: t("Add to model"), click: () => say.add() });
    box.append(found, buttons);
    const add = buttons.lastElementChild as HTMLButtonElement;
    return {
      box,
      set(v) {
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
    top.style.display = low.style.display = on ? "flex" : "none";
    if (!on) over.style.display = "none";
  };
  return {
    video,
    open(): void { armed(); },
    close(): void { panel.style.display = "none"; camera(false); },
    show(v: Screen): void {
      camera(v.screen === "camera");
      panel.style.display = v.screen === "camera" ? "none" : "block";
      if (v.screen === "camera") { drawn.delete(column); filming(v); return; }
      drawn.delete(over);
      if (v.screen === "tidy") {
        tidying ??= tidyRows();
        if (tidying.box.parentNode !== column) { drawn.delete(column); column.replaceChildren(tidying.box); }
        return tidying.set(v);
      }
      redraw(column, v.screen === "prepare" ? [v.screen, v.custom, v.unit] : v.screen === "files" ? [v.screen, v.custom, v.unit, v.bare, v.object] : v, () => (v.screen === "home" ? list(v) : v.screen === "files" ? files(v) : prepare(v)));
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
