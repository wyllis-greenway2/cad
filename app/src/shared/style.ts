// THE ONE PLACE for the interface's colours, its shadows, its type (face, sizes, weights), its corners, the widths of its lines, its gaps and its layers (`dec_feature_dark_theme`, `in_2704`: "a normal unified style section that code references. Hardcoding values is always bad").
// No other file in `app/src` and nothing in `app/index.html` types a colour: they name one from here. Each value is exactly what the file that used it held before (nothing looks different); two names share a value
// only where the files held the same value for the same thing.
//
// How it is referred to:
//   C.name     in anything that is CSS (a style string, a style sheet, `el.style.x = `): it is `var(--c-name)`, and the value comes from the custom properties that `ui/look.ts` sets on the page from this table
//              (and that the build writes into `index.html`, `vite.config.ts`). A second theme would be a second table handed to `installStyle`: one place, and everything that is CSS follows at once.
//              (What reads V, HEX or UNIT reads it when it draws or when the app starts, so those would be given the other table before the app starts. No second table exists: no theme is decided.)
//   V.name     the value itself, where a CSS variable is not read: an SVG attribute (`fill="..."`), a canvas, a keyframe of `el.animate`, a picture made as text.
//   HEX.name   the same colour as a number, for the 3D view (three.js). `settings.theme` (the 3D view's own object) takes its colours from here.
//   UNIT.name  the 3D view's colours that are written as three fractions of one (they are not whole steps of 255, so they are kept as they were written).
//   mix, alpha a colour between two of the table, or one of the table at a strength, for what fades.
//   TEXT_SIZE, WEIGHT, LEADING, fontOf   the size, the weight and the line height of words; `fontOf("body", "strong")` is the CSS `font` of them.
//   RADIUS, halfOf     the roundness of a corner; `halfOf(34)` is the corner of what is fully round and 34 px high.
//   LINE_WIDTH, lineOf the width of an edge or a rule; `lineOf(C.line)` is the CSS of one (`1px solid ...`).
//   SPACE              the room between things side by side (`gap`).    LAYER   what stands over what (`z-index`).
//              These are the values themselves (a size does not change with a theme). `index.html` cannot read this file, so they are also custom properties (`--size-body`, `--line-hair`, ...) it names.
//   What is NOT here: where a thing stands and how big it is (its width, height, padding, margin and offsets). Those are the measure of that one thing, written where it is made, or in `settings.ts` / `ui/look.ts`
//   where several things share one (`SLOT`, `ICON_AT`, `TOUCH_MIN`, `ROW_ICONS`).
// This file is plain data (the `shared` layer has no browser in it).

/** Every colour of the interface, by what it is for. */
export const palette = {
  // ---- surfaces ----
  paper: "#fff", // the page, a window, a button, a bubble: what things are drawn on
  fillPale: "#eef0f2", // a choice that is off, a pale button
  fillPage: "#f4f5f7", // the Settings page, a word in a notice
  fillStage: "#f6f7f8", // the little stage of the guide, and pale parts of its pictures
  fillFieldStage: "#f6f7f9", // the picture row of a dialog's field
  fillOff: "#f3f4f6", // a number box that cannot be typed in
  rowHover: "#eef6f6", // a row of a window under the pointer
  rowLit: "#dff1f0", // a row or a button that is on
  menuHover: "#eef7f7", // a row of a bubble's menu under the pointer
  // ---- ink (words and icons) ----
  ink: "#2b2b2d", // the words and icons of the app; the sketch's dark dot
  inkDeep: "#222", // the words of a button on a page or dialog
  inkSoft: "#34363b", // the words in the guide's pictures
  inkCard: "#2b2e33", // the words of a card of the guide
  inkDrawing: "#33363d", // a drawing of a part or a path made as a picture
  inkCursor: "#111", // the edge of the pointer drawn in the guide's pictures
  onDark: "#fff", // words and icons on a dark pill or on a filled button
  inkOnTeal: "#06312f", // words on the teal
  textDim: "#555", // a small heading, a small note
  textLabel: "#666", // a field's label in a dialog
  textHint: "#777", // the hint under a setting
  textOff: "#999", // a menu row that cannot be pressed
  textMuted: "#6b6e75", // the second line of a row, a small label
  textGuideLabel: "#6b6f76", // the small capitals of the guide
  textStamp: "#5a5f66", // the build stamp in the corner
  // ---- lines ----
  line: "#cfd0d4", // the edge of a control, a box, a window
  lineSoft: "#d6d7db", // the edge of a bubble, of the bottom bar
  lineDashed: "#b9bac0", // the dashed edge of "Set a key"
  lineSection: "#e1e2e6", // the edge of a section of Settings
  lineStage: "#e4e5e8", // the edge of the guide's stage, the rule in a menu
  rule: "#f0f1f3", // the rule between two rows of a panel
  track: "#e1e3e6", // the track of the guide's slider
  scrollThumb: "#c9cbd0", // a window's scroll bar
  markLine: "#8a8f98", // the edge of a mark on the model
  lockIdle: "#8a8c91", // a lock or a small button that is not on
  bubbleArrow: "#8a8d94", // the arrow from a bubble to its spot
  // ---- the teal (the app's own colour: selected, on, to be pressed) ----
  teal: "#1ab8b3",
  tealDeep: "#1d7f84", // a filled button that goes on, the edge of a chosen one
  tealDark: "#1f7a7a", // a chosen card's edge, the points of a path
  tealInk: "#0f8f8b", // teal words on white
  tealHover: "#1a8f8b", // a lock that is on or pointed at
  tealPressed: "#d6f2f1", // a pale button while it is pressed or breathing
  tealPulse: "#bfe9e7", // the middle of a button's flash
  sketchPulse: "#007d7a", // what the open sketch breathes towards: a deeper teal on the light view, never a paler one
  tealWash: "#e8f8f7", // a key box that waits for a key
  tealHoverFill: "#e8f7f6", // a round button under the pointer
  tealChoiceFill: "#e8f4f4", // a chosen card
  tealGlow0: "rgba(26,184,179,0)", // the ring of a flash, gone
  tealGlow35: "rgba(26,184,179,.35)", // the ring of a flash
  tealGlow45: "rgba(26,184,179,.45)", // the ring of a breath, of the ring's bubble the keyboard is on
  tealBox: "rgba(26,184,179,.12)", // the inside of a drag select's rectangle
  dropEdge: "#1aa59f", // the frame shown while a file is dragged over the page
  dropFill: "rgba(26,165,159,.06)",
  dropInk: "#0e6f6a",
  // ---- what must be noticed ----
  danger: "#c0392b", // a way out, a number that is wrong, a clash
  dangerInk: "#b42318", // the words of a warning
  dangerFill: "#fde8e8", // behind a warning, a box that is wrong
  guideRed: "#d92d20", // the red edge and words of a button of the guide's drawn world that is wrong or refused (`ui/guidedemo.ts`, `ui/guideworld.ts`)
  red: "#e5484d", // a red marking on the model (`ui/looks.ts`), the edge of a wrong box, a refusal's words
  bubbleBroken: "#d33", // a bubble whose constraint is broken
  previewCut: "#e03131", // a cut line of the toolpath preview, and its slider
  refused: "#e46a6a", // what a refused change would have broken
  refusedEdge: "rgb(220,70,70)", // a bubble's edge while it flashes as refused, fading
  refusedFill: "rgb(255,145,145)", // and its inside at the start of the flash
  markFillBad: "rgba(255,226,226,.96)", // a mark on the model that overlaps or bumps
  amber: "#f2c14e", // what an offer would tie, a bubble on offer, the guide line of a hint
  amberFill: "#ffe8b0", // an offer drawn in the guide's pictures
  amberLine: "#e0a000",
  amberInk: "#6b4a00",
  amberRing: "#ffd166", // a right click drawn in the guide's pictures
  corrected: "#f59e0b", // a figure whose number was just put right
  badgeWarn: "#e8a317", // the count on a button, as a warning
  warnFill: "#fff4e5", // a note in Settings that something clashes
  warnInk: "#7a4b00",
  green: "#3fae6a", // what already held; "Got it"
  greenFill: "#e3f5ea", // behind a key of the guide's pictures that was pressed for real
  greenGlow0: "rgba(63,174,106,0)",
  greenGlow70: "rgba(63,174,106,.7)",
  greenGlow90: "rgba(63,174,106,.9)",
  heldEdge: "rgb(50,160,90)", // a bubble's edge while it flashes as already held, fading
  heldFill: "rgb(160,255,160)", // and its inside at the start of the flash
  tickFlash: "#2fbf71", // the tick's flash: "this is there to press"
  go: "#2b8a3e", // the motion bar's slider and its strong buttons
  blue: "#2f6fe0", // a bubble's action that is on; the dark end of a helper handle's blue
  blueFill: "#d6e8ff",
  bluePale: "#9cc4ff", // the pale end of a helper handle's blue
  copies: "#4f8cf0", // the copies an open repeat would make
  infoFill: "#eef2fb", // a plain note in a panel
  infoInk: "#2b3a67",
  suggestFill: "#e6f6f5", // a suggestion in a panel
  suggestInk: "#0b6b67",
  presetFill: "#eef7f6", // what a preset of Settings set
  presetInk: "#1d4e4b",
  // ---- dark pills (over the view) ----
  pill: "rgba(32,34,38,.92)", // the dark pill of a chip, a notice's arrow
  pillTip: "rgba(32,34,38,.95)", // a tip
  pillLabel: "rgba(32,34,38,.82)", // the label of a stand-in
  bar: "rgba(34,37,41,.92)", // the motion bar
  barStrong: "rgba(34,37,41,.95)",
  cursorChip: "rgba(52,54,59,.92)", // the icon that goes with the pointer
  noticeDark: "#1a2b2b", // a short dark notice
  choiceOffDark: "rgba(255,255,255,.16)", // a choice that is off, on a dark pill
  buttonOnDark: "rgba(255,255,255,.14)", // a round button on a dark pill
  barButtonLine: "rgba(255,255,255,.45)", // the edge of a button on the motion bar
  barInputLine: "rgba(255,255,255,.3)", // the edge of a number box on it
  // ---- small things over the model ----
  orbDot: "rgba(60,62,68,.55)", // the dot at the junction of the axes
  orbDotLine: "rgba(255,255,255,.7)",
  markFill: "rgba(255,255,255,.92)", // a mark on the model
  halo: "rgba(255,255,255,.85)", // the pale ring round the crosshair, the inside of the touch cursor's ring
  crosshair: "rgba(43,43,45,.75)",
  paperClear: "rgba(255,255,255,0)", // the paper, gone: the top of a fade over a list's end
  learnPanel: "rgba(255,255,255,.94)", // the guide's own record, shown for a developer
  partDropped: "#8d9097", // a piece of a cut that is not kept
  // ---- shade (shadows) ----
  shade08: "rgba(0,0,0,.08)",
  shade10: "rgba(0,0,0,.10)",
  shade12: "rgba(0,0,0,.12)",
  shade14: "rgba(0,0,0,.14)",
  shade15: "rgba(0,0,0,.15)",
  shade18: "rgba(0,0,0,.18)",
  shade20: "rgba(0,0,0,.2)",
  shade25: "rgba(0,0,0,.25)",
  shade30: "rgba(0,0,0,.3)",
  shade35: "rgba(0,0,0,.35)",
  // ---- the guide's pictures (drawings of the app, in the app's colours where it has them) ----
  demoDim: "rgba(43,43,45,.28)", // the faint axes of a stage
  demoPane: "rgba(255,255,255,.1)", // a world plane on a stage
  demoBody: "#b9bcc4", // a body
  demoBodyTop: "#d9dbe0", // its top
  demoCard: "#f5f6f7", // a row or a tab of a drawn window
  demoCardLine: "#e1e2e5",
  demoLit: "#e3f3f2", // a drawn button that is lit
  demoKey: "#f4f4f6", // a drawn key
  demoDrawn: "#d9962b", // a line just drawn
  // ---- the 3D view (`settings.theme` takes these) ----
  body: "#c9c9cd", // a body
  edge: "#2a2a2d", // the lines of a sketch, a wireframe preview, a fully defined sketch (`in_3194`)
  seeThrough: "#14161a", // the see-through look (`ui/looks.ts`)
  black: "#000000", // the dark of the studio a body's sheen reflects
  bodyEdge: "#8c8e96", // a body's edges in the light theme: light, so they are not taken for a sketch's lines (`in_3206`)
  light: "#ffffff", // the lights
  sectionLine: "#7a8696", // the outline of a cross section plane
  markScore: "#2f6fdd", // a line marked score
  markEngrave: "#d9822b", // a line marked engrave
  previewTravel: "#9aa0a6", // a travel move of the toolpath preview
  previewSheet: "#4b5563", // the edge of the sheet in it
  underDefined: "#3a6fb0", // an open sketch that is not fully defined (the detailed display)
  reference: "#8a4fa8", // the lines of a reference projection: what a sketch shows of the body and does not own (`dec_feature_project_edges`)
  note: "#55575c", // the lines that go with a mark
} as const;
export type ColorName = keyof typeof palette;
export type Palette = Record<ColorName, string>;

/**
 * The dark theme (`dec_settings_more`, `in_3034`): the surfaces, the words, the lines and the pale fills of the interface turned over, and every other colour as it is (the teal, the amber, the reds). A second table
 * for everything that is CSS (`installStyle` in `ui/look.ts` is handed it); the 3D view and the drawing's sheet are set apart (`main.ts`: `applyTheme`; the paper of a sheet stays white, as printed).
 */
export const darkPalette: Palette = { ...palette,
  paper: "#212226", fillPale: "#2d2f35", fillPage: "#18191c", fillStage: "#27292e", fillFieldStage: "#27292e", fillOff: "#26282c", rowHover: "#283234", rowLit: "#21403e", menuHover: "#283234",
  ink: "#ececee", inkDeep: "#f2f2f4", inkSoft: "#d8d9dc", inkCard: "#e2e3e6", inkDrawing: "#d4d6db", inkCursor: "#f0f0f0",
  textDim: "#bcbec4", textLabel: "#adb0b7", textHint: "#9ea1a9", textOff: "#6f727a", textMuted: "#9ea1a9", textGuideLabel: "#9ea1a9", textStamp: "#8b8e96",
  line: "#464850", lineSoft: "#3c3e45", lineDashed: "#585b63", lineSection: "#35373d", lineStage: "#35373d", rule: "#2e3036", track: "#3b3d43", scrollThumb: "#55585f", markLine: "#9a9fa8", lockIdle: "#9a9ca2", bubbleArrow: "#9a9ea6",
  tealInk: "#45d3ce", tealPressed: "#1f4b49", tealPulse: "#1d5855", tealWash: "#1c3b3a", tealHoverFill: "#223d3c", tealChoiceFill: "#213c3c", dropInk: "#52d6d0",
  dangerFill: "#402323", dangerInk: "#ff948b", warnFill: "#3b2f16", warnInk: "#f3c872", amberFill: "#4a3a14", amberInk: "#ffd98a", greenFill: "#1d3b2b", blueFill: "#1f3558", bluePale: "#5f8fd6",
  infoFill: "#21283a", infoInk: "#bccaf3", suggestFill: "#1d3b3a", suggestInk: "#79ddd8", presetFill: "#1d3b3a", presetInk: "#b0e6e2",
  orbDot: "rgba(220,222,228,.55)", orbDotLine: "rgba(0,0,0,.6)", markFill: "rgba(33,34,38,.92)", halo: "rgba(33,34,38,.85)", crosshair: "rgba(236,236,238,.75)", paperClear: "rgba(33,34,38,0)", learnPanel: "rgba(33,34,38,.94)",
  demoCard: "#2a2c31", demoCardLine: "#3c3e45", demoLit: "#21403e", demoKey: "#2e3036",
};
/** The colour behind the model in the dark theme, and the model's own helpers (axes, the grid), as the 3D view reads them. */
export const DARK_VIEW = { /** and on the dark view, a stronger, brighter one */ sketchPulse: 0x00f2e2, /** the see-through look in the dark theme: a light veil, for the dark one is not to be seen on a dark view */ seeThrough: 0xc9d1db, /** a body's default colour in the dark theme: black (a hair lifted, so the light still shapes it) */ body: 0x111114, /** the lines of a sketch, light grey to be seen on the dark view (`in_3176`; a body's edges are darker, `in_3196`) */ edge: 0xaeb1b8, /** a body's edges, dark on the dark view (`in_3206`) */ bodyEdge: 0x55585f, background: 0x1a1b1f, axis: [0.82, 0.83, 0.86], grid: [0.4, 0.41, 0.45] } as const satisfies { seeThrough: number; body: number; edge: number; bodyEdge: number; sketchPulse: number; background: number; axis: readonly number[]; grid: readonly number[] };

/** The 3D view's colours that are written as fractions of one (red, green, blue), kept exactly as they were written. */
export const UNIT = {
  teal: [0.1, 0.72, 0.7], // THE teal of what is selected or pointed at in the view (`in_075`); the page's `teal` is its nearest whole value
  axis: [0.17, 0.17, 0.19], // charcoal, like a pencil
  sheet: [0.5, 0.51, 0.54], // a pane's fill
  pane: [0.55, 0.58, 0.64], // the little pane of a world plane that is off
  grid: [0.62, 0.63, 0.67],
  ringGrey: [0.8, 0.8, 0.82], // what the teal of a selected ring is laid over (`ui/view/highlight.ts`)
} as const satisfies Record<string, readonly [number, number, number]>;

/** The one type face. */
export const FONT = "system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans','PingFang SC','Microsoft YaHei',sans-serif"; // named faces after the system one: a system whose "sans-serif" is a monospace face does not draw Latin text in it

const cssName = (name: string): string => `--c-${dashed(name)}`;
const names = Object.keys(palette) as ColorName[];
/** The value itself (an SVG attribute, a canvas, a keyframe). */
export const V: Palette = palette;
/** The colour for CSS: a reference to the page's custom property of that name. */
export const C: Palette = Object.fromEntries(names.map((n) => [n, `var(${cssName(n)})`])) as Palette;

/** Red, green, blue (0 to 255) and strength (0 to 1) of a colour of the table. */
export function parts(value: string): [number, number, number, number] {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    return [parseInt(full.slice(0, 2), 16), parseInt(full.slice(2, 4), 16), parseInt(full.slice(4, 6), 16), 1];
  }
  const m = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(value);
  if (!m) throw new Error(`not a colour of the style table: ${value}`);
  return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
}
/** The colour as a number (0xrrggbb), for the 3D view. */
export const HEX: Record<ColorName, number> = Object.fromEntries(names.map((n) => { const [r, g, b] = parts(palette[n]); return [n, (r << 16) | (g << 8) | b]; })) as Record<ColorName, number>;
/** A colour of the table at a strength of its own (0 to 1): what fades in or out. */
export function alpha(name: ColorName, strength: number, table: Palette = palette): string {
  const [r, g, b] = parts(table[name]);
  return `rgba(${r},${g},${b},${strength})`;
}
/** The colour `k` of the way from one of the table to another (0: the first, 1: the second). */
export function mix(from: ColorName, to: ColorName, k: number, table: Palette = palette): string {
  const a = parts(table[from]), b = parts(table[to]);
  return `rgb(${[0, 1, 2].map((i) => Math.round(a[i]! + (b[i]! - a[i]!) * k)).join(",")})`;
}

/** The shadows that more than one thing has, each made of a shade of the table. */
export const SHADOW = {
  control: `0 2px 8px ${C.shade10}`, // a button that stands on the view
  frame: `0 6px 24px ${C.shade14}`, // a window that an icon opens, a card
  button: `0 1px 6px ${C.shade14}`, // a round button
  bubble: `0 1px 6px ${C.shade12}`, // a number's bubble
  knob: `0 1px 4px ${C.shade25}`, // a small knob or chip
  guide: `0 2px 8px ${C.shade14}`, // the guide's tag and bar
} as const;

// ---- sizes: the type, the corners, the lines, the gaps and the layers (`in_2704`: "Hardcoding values is always bad"). Each value is what the files held; a name says what it is for. ----

/** The page behind the ring of tools is blurred, not faded (`in_2725`): how much, and how long it takes to come and go. */
export const RING_BLUR = { px: 6, ms: 220 } as const;

/** The sizes of the words. */
export const TEXT_SIZE = {
  badge: "10px", // the count on a button, the letters of the axes
  small: "11px", // a unit, the second line of a row, a small heading in capitals, the build stamp
  hint: "11.5px", // the hint under a field of a panel
  note: "12px", // a note, a label, a row of a panel, a small box to type in
  notice: "12.5px", // a short notice, the words over the motion bar, what the guide says
  body: "13px", // the words of the app
  status: "13.5px", // the status line at the bottom
  page: "14px", // a window, a dialog, the Settings page; a number typed in a panel
  heading: "15px", // the heading of a section
  large: "16px", // a number typed with a finger, the notice while a file is dragged over
  sign: "18px", // the plus or minus on a piece of a cut
  key: "20px", // the sign on a key of the number pad (backspace)
  title: "20px", // the title of a page
} as const;
/** How heavy the words are. */
export const WEIGHT = {
  plain: "400",
  strong: "600", // a name, a number, what is on
  heavy: "700", // a title, a count
} as const;
/** The height of a line of words, as a multiple of their size. */
export const LEADING = {
  single: "1", // one sign alone
  card: "1.25", // the words under a card's picture
  record: "1.3", // the guide's own record (for a developer)
  hint: "1.35", // a hint, a tip, the guide's tag
  note: "1.4", // a note in a panel, the guide's card
  status: "1.45", // the status line
} as const;
/** The face of what is shown for a developer. */
export const MONO = "monospace";
/**
 * The CSS `font` of words: a size of `TEXT_SIZE`, a weight of `WEIGHT` if it is not the plain one, and a line height (a name of `LEADING`, or a number of pixels where the line is as high as the box
 * it stands in) if it is not the browser's own; always in the one type face.
 */
export function fontOf(size: keyof typeof TEXT_SIZE, weight?: keyof typeof WEIGHT, leading?: keyof typeof LEADING | number, face: string = FONT): string {
  return `${weight ? `${WEIGHT[weight]} ` : ""}${TEXT_SIZE[size]}${leading === undefined ? "" : `/${typeof leading === "number" ? `${leading}px` : LEADING[leading]}`} ${face}`;
}

/** The roundness of a corner. */
export const RADIUS = {
  numberBox: "4px", // the number box on the motion bar
  scrollThumb: "5px", // a window's scroll bar
  small: "6px", // a row of a bubble's menu, a small box to type in, a small button
  row: "7px", // a row of a window, the box of a key, an icon's button in a row
  knob: "7px", // the small round knob at the corner of a bubble
  box: "8px", // a box to type in, a button with words, a note in a panel
  close: "9px", // the x of a bubble
  card: "10px", // a bubble's menu, a small stage, a card to choose, a tip
  chip: "12px", // a button or a card of the guide, a choice on a pill, the words over the motion bar, a section of Settings
  help: "13px", // the short dark notice at the pointer
  drop: "14px", // the frame while a file is dragged over the page
  wordButton: "14px", // the button with words beside the tool's chip
  tag: "16px", // the guide's tag, the notice of work going on, a choice drawn as a pill
  guideCard: "18px", // the guide's card
  window: "20px", // a window
  circle: "50%", // a circle, whatever its size
} as const;
/** The corner of what is fully round and `size` pixels high (a pill, a round button, a knob): half of it. */
export const halfOf = (size: number): string => `${size / 2}px`;

/** How thick a line of the interface is. */
export const LINE_WIDTH = {
  hair: "1px", // the edge of a control, a box, a window; a rule
  fine: "1.5px", // the edge of a drag select's rectangle, of a card of the guide
  bold: "2px", // the edge of what is chosen, a ring, the keyboard's outline
  heavy: "3px", // the frame while a file is dragged over, the room round a scroll bar
} as const;
/** The CSS of an edge or a rule (`border`, `outline`): a width of `LINE_WIDTH`, solid or dashed, in `colour`. */
export const lineOf = (colour: string, width: keyof typeof LINE_WIDTH = "hair", kind: "solid" | "dashed" = "solid"): string => `${LINE_WIDTH[width]} ${kind} ${colour}`;

/** The colours of a sheet of a drawing (`dec_drawings`): ink on paper, the marks of dimensions and notes, and what is lit. They are what a printed or exported sheet shows, so they do not follow the interface's theme. */
export const SHEET = {
  ink: "#111", // the lines and words of the sheet
  inkFull: "#111111", // the same, as the file writers read it
  paper: "#fff", // the paper, and the halo round words laid over lines
  label: "#555", // the small names of the boxes of the title block
  note: "#55575c", // the dashed arrows and lines of a dimension or a note (the sketch's grey)
  teal: "#1ab8b3", // a dimension or a note selected, what the pointer is over
  lost: "#b33", // a dimension whose thing is not in the view any more
  guide: "#777", // the dots of the corners on offer
  select: "#1ab8b3", // the frame of the view selected: the app's own teal (`in_2769`)
  waiting: "#a33", // the words that say the views are not made
  fieldHover: "rgba(26,184,179,.14)", // a box of the title block under the pointer
  buttonHover: "#d6f3f2", // the little round button of the title block under the pointer
  flash: "#ff9f0a", // the link of a title block box that flashes when it is made
  shadow: "rgba(0,0,0,.25)", // the shadow of the sheet on the page
  face: "sans-serif", // the type face of a sheet's words, in the file written and in the box a word is typed in on the page
} as const;
/** The shadow a sheet of a drawing casts on the page (`filter:drop-shadow`). */
export const SHEET_SHADOW = `0 2px 8px ${SHEET.shadow}`;

/** The room between things that stand side by side or one under the other (`gap`). */
export const SPACE = {
  bubble: "3px", // the parts of a bubble
  tight: "4px", // icons side by side, the rows of a slot
  close: "6px", // an icon and its word
  row: "8px", // the parts of a row
  loose: "10px", // the parts of a notice
  head: "12px", // the title of a page and its button
  setting: "14px", // a setting and its choices
} as const;

/** The room a flashing button's glow needs round it, in px: the largest ring of any flash (the History icon's, the ⋯ button's and the way-of-working button's fade out at 12 px). A row or a strip that clips (a scroll, a max height) gives its children this much padding and takes it back in an equal negative margin, so the glow is whole and nothing moves (`in_2811`). */
export const PULSE_ROOM = 12;
/** The opaque end of a mask (a scroll row's edge fade): what shows, not a colour seen. */
export const MASK_ON = "#000";
/** The colours a body can be given (`dec_body_colours`, `in_3040`): muted, so the model still reads as a solid. The ring's palette (`BODY_COLOURS`) and the first colour the colour window offers name them from here. */
export const BODY_SWATCH = {
  red: "#c0504d", orange: "#d9822b", yellow: "#d8b83a", green: "#6a9f58", teal: "#3f9aa0", blue: "#4a7fb5", purple: "#8466a8", pink: "#c9739a", brown: "#8a6444", white: "#eeeeee", black: "#333333",
} as const;
/** The seven hues of the rainbow disc that stands for "own colour" (the Colour ring's icon). */
export const RAINBOW = ["#d9534f", "#e8943a", "#e3c63e", "#6a9f58", "#3f9aa0", "#4a7fb5", "#8466a8"] as const;

/** What stands over what (`z-index`), from the bottom up. The first three are inside one thing (a bubble among bubbles, a heading over its page); the rest are layers of the page. */
export const LAYER = {
  stickyHead: "1", // the heading that stays at the top of the Settings page
  bubbleHover: "2", // the bubble under the pointer, over its neighbours
  bubbleOpen: "3", // the bubble whose menu is open
  drawings: "4", // the sheet of a drawing: over the model, under every window, button and bubble of the page (the drawing is worked on with the same panel and ring, `dec_drawings`)
  onModel: "5", // marks and labels on the model, the orb's dot, the touch cursor's lines
  hint: "6", // a hint's bubbles, the touch cursor's handle
  control: "7", // the buttons over the view, a pill, a drag select's rectangle, the signs on a cut's pieces
  bubble: "8", // the bubbles of a sketch, the mode switch, the bottom bar
  window: "9", // a window, a slot, a chip, a bubble's menu, a short notice, the icon at the pointer
  menu: "10", // the right click menu
  guideTag: "15", // the guide's tag
  guideCard: "16", // the guide's card
  doneNotice: "17", // the notice beside the list button: over the guide's card, which it must not float behind
  pointer: "30", // the crosshair, a tip
  drop: "50", // the frame while a file is dragged over
  dialog: "1000", // the veil of a dialog
  dialogCard: "1001", // and its card
  topButton: "1002", // the two buttons that stay over a dialog (the "..." menu, the list)
  guideBar: "1003", // the guide's bar
  guideTip: "1004", // the tip of its slider
  record: "1005", // the guide's own record (for a developer)
  ringScrim: "1009", // the page behind the ring of tools
  ring: "1010", // the ring of tools
  guidePulse: "1011", // what the guide points with
  tip: "1012", // the name a held finger reads on a button: above the ring and the blur behind it (`in_2808`), or the blur washes it out
  page: "1100", // the Settings page
  pageQuestion: "1101", // a question asked over the Settings page (save the keys as a family first?)
} as const;

/** `lineSoft` as it is written in a custom property's name: `-line-soft`. (A function, so that it is there for the lines above.) */
function dashed(name: string): string { return name.replace(/[A-Z0-9]+/g, (m) => `-${m.toLowerCase()}`); }
/** The custom properties of the sizes (`--size-body`, `--radius-box`, `--line-hair`, `--space-row`, `--layer-window`, ...): what `index.html` names, since it cannot read this file. */
export function sizeProperties(): [string, string][] {
  const of = (prefix: string, table: Record<string, string>): [string, string][] => Object.entries(table).map(([n, v]): [string, string] => [`--${prefix}-${dashed(n)}`, v]);
  return [...of("size", TEXT_SIZE), ...of("weight", WEIGHT), ...of("leading", LEADING), ...of("radius", RADIUS), ...of("line", LINE_WIDTH), ...of("space", SPACE), ...of("layer", LAYER)];
}

/** The custom properties of a table, name and value (`--c-paper`, `#fff`), the type face (`--font`) and the sizes. */
export function styleProperties(table: Palette = palette): [string, string][] {
  return [...names.map((n): [string, string] => [cssName(n), table[n]]), ["--font", FONT], ...sizeProperties()];
}
/** The same as CSS declarations (`--c-paper:#fff;...`): what `:root` is given in `index.html`. */
export function cssVariables(table: Palette = palette): string {
  return styleProperties(table).map(([name, value]) => `${name}:${value}`).join(";");
}
/** The name of a colour's custom property (`--c-paper`). */
export const cssVariable = (name: ColorName): string => cssName(name);
