// THE ONE PLACE for the interface's colours, its shadows, its type (face, sizes, weights), its corners, the widths of its lines, its gaps and its layers (`dec_feature_dark_theme`, `in_2704`: "a normal unified style section that code references. Hardcoding values is always bad").
// No other file in `app/src` and nothing in `app/index.html` types a colour: they name one from here. The colours are a few picked ones and what is made of them (`dec_control_styles`): greys are the ink at a strength on the
// paper, pointed at, selected and ring are a colour at a strength on the paper, and the dark theme is the same table made from its own paper and ink with the two teals changed over.
//
// How it is referred to:
//   C.name     in anything that is CSS (a style string, a style sheet, `el.style.x = `): it is `var(--c-name)`, and the value comes from the custom properties that `ui/look.ts` sets on the page from this table
//              (and that the build writes into `index.html`, `vite.config.ts`). The dark theme is a second table handed to `installStyle`: everything that is CSS follows at once.
//              (What reads V, HEX or UNIT reads it when it draws or when the app starts: `main.ts`: `applyTheme` gives the 3D view's numbers those of the theme shown.)
//   V.name     the value itself, where a CSS variable is not read: an SVG attribute (`fill="..."`), a canvas, a keyframe of `el.animate`, a picture made as text.
//   HEX.name   the same colour as a number, for the 3D view (three.js). `settings.theme` (the 3D view's own object) takes its colours from here.
//   UNIT.name  the 3D view's colours that are written as three fractions of one (they are not whole steps of 255, so they are kept as they were written).
//   mix, alpha a colour between two of the table shown (`showTable`), or one of it at a strength, for what fades.
//   TEXT_SIZE, WEIGHT, LEADING, fontOf   the size, the weight and the line height of words; `fontOf("body", "strong")` is the CSS `font` of them.
//   RADIUS, halfOf     the roundness of a corner; `halfOf(34)` is the corner of what is fully round and 34 px high.
//   LINE_WIDTH, lineOf the width of an edge or a rule; `lineOf(C.line)` is the CSS of one (`1px solid ...`).
//   SPACE, PAD         the room between and round things (`gap`, `padding`, `margin`): a few steps, and the few paddings that recur.    LAYER   what stands over what (`z-index`).
//              These are the values themselves (a size does not change with a theme). `index.html` cannot read this file, so they are also custom properties (`--size-body`, `--line-hair`, ...) it names.
//   CONTROL            the heights of the shapes that controls share.
//   What is NOT here: where a thing stands and how big it is (its width, height and offsets). Those are the measure of that one thing, written where it is made, or in `settings.ts` / `ui/look.ts`
//   where several things share one (`SLOT`, `ICON_AT`, `TOUCH_MIN`, `ROW_ICONS`). A padding or a margin is a step of `SPACE` (`dec_control_styles`, the second pass), unless it is geometry: a negative margin
//   that sets a thing on its point, or the room left for one particular neighbour.
// This file is plain data (the `shared` layer has no browser in it).

// The picked colours (`dec_control_styles`): every other colour of the interface is made of these.
const TEAL = "#1ab8b3", TEAL_STRONG = "#21807d", AMBER = "#f2c14e", RED = "#a85f58", GREEN = "#84a97a", BLACK = "#000000", WHITE = "#ffffff";
/** Each theme's own two: what things are drawn on, and the words. */
const LIGHT = { paper: "#fff", ink: "#2b2b2d" }, DARK = { paper: "#212226", ink: "#ececee" };

/** `colour` laid over `base` at a strength (0 to 1), as the opaque colour that results. */
function over(colour: string, base: string, strength: number): string {
  const a = parts(base), b = parts(colour);
  return `#${[0, 1, 2].map((i) => Math.round(a[i]! + (b[i]! - a[i]!) * strength).toString(16).padStart(2, "0")).join("")}`;
}
/** `colour` at a strength (0 to 1), see-through: for what fades, glows or lies over the model as a veil. */
function veil(colour: string, strength: number): string {
  const [r, g, b] = parts(colour);
  return `rgba(${r},${g},${b},${strength})`;
}

/**
 * The colours of a theme, by their role: all of it from the theme's paper and ink and which of the two teals is the solid one (`dec_control_styles`: "the dark theme swaps paper with its own paper and ink, and swaps
 * the two teals; nothing else differs"). The teal tints are of the one teal in both themes.
 */
function paletteOf({ paper, ink }: { paper: string; ink: string }, teal: string, tealStrong: string) {
  const grey = (strength: number): string => over(ink, paper, strength);
  /** a tint: opaque, for a control may float over the model */
  const tint = (colour: string, strength: number): string => over(colour, paper, strength);
  const HOVER = 0.08, SELECTED = 0.18, RING = 0.4;
  return {
    // ---- picked ----
    paper, // the page, a window, a button, a bubble: what things are drawn on
    ink, // the words, icons and drawn lines
    teal, // the solid teal: what is on, chosen, to be pressed; a sketch's lines
    tealStrong, // teal words, a filled button while pressed
    amber: AMBER, // what is on offer, what would be tied, a hint, something to notice
    red: RED, // wrong, refused, a way out
    green: GREEN, // held, done
    onBright: LIGHT.ink, // words and icons on a filled amber or green, the same in both themes
    white: WHITE, // words and icons on a filled red; the 3D view's lights
    black: BLACK, // the dark of the studio a body's sheen reflects
    // ---- greys: the ink at a strength on the paper ----
    pale: grey(0.07), // a pale surface: a stage, a key, a faint rule
    line: grey(0.22), // the edge of a control, a box, a window; a rule, a track, a scroll bar
    faded: grey(0.65), // a small note, a label, an idle icon, what cannot be pressed
    page: ink === LIGHT.ink ? paper : over(BLACK, paper, 0.45), // behind the Settings page's cards: white in the light theme (`in_3360`), darker than the cards in the dark one (`in_3354`)
    backdrop: ink === LIGHT.ink ? grey(0.07) : over(BLACK, paper, 0.45), // behind whatever covers the 3D view (a drawing's sheet, the video scan): pale in the light theme, as Settings' background in the dark one (`in_4200`)
    // ---- pointed at, selected, ring ----
    tealHover: tint(TEAL, HOVER), tealSelected: tint(TEAL, SELECTED), tealRing: tint(TEAL, RING),
    amberSelected: tint(AMBER, SELECTED), amberRing: tint(AMBER, RING),
    redSelected: tint(RED, SELECTED), redRing: tint(RED, RING),
    greenSelected: tint(GREEN, SELECTED), greenRing: tint(GREEN, RING),
    // ---- see-through: what glows, or lies over the model ----
    tealVeil: veil(TEAL, SELECTED), // the inside of a drag select's rectangle, of the frame while a file is dragged over
    tealGlow: veil(TEAL, RING), // the ring of a flash and of a breath
    greenGlow: veil(GREEN, 0.8),
    paperVeil: veil(paper, 0.9), // a mark or a ring on the model
    inkVeil: veil(ink, 0.6), // the crosshair, the dot at the junction of the axes
    shade: veil(BLACK, 0.14), // a shadow
    shadeDeep: veil(BLACK, 0.3), // the shadow of a small knob, the veil behind a question
    // ---- not of the picked colours: the 3D view's materials, a file layer, the tutorial's body drawings ----
    body: "#c9c9cd", // a body
    bodyEdge: "#8c8e96", // a body's edges in the light theme: light, so they are not taken for a sketch's lines (`in_3206`)
    seeThrough: "#14161a", // the see-through look (`ui/looks.ts`)
    reference: "#8a4fa8", // the lines of a reference projection: what a sketch shows of the body and does not own (`dec_feature_project_edges`)
    markEngrave: "#d9822b", // a line marked engrave
    demoBody: "#b9bcc4", // a body of the guide's pictures
    demoBodyTop: "#d9dbe0", // its top
    cutY: "#30a46c",
    cutZ: "#3b82f6",
    cutSlice: "#d97706", // a pie slice's
    doctorPlain: "#b8bcc2", // the file doctor's restored shape (`dec_mesh_restore`): where nothing was done
    doctorLeft: "#e0a030", // where the shape was not made out and was left
    doctorEdge: "#30343a", // its edges
  };
}
export const palette: Readonly<ReturnType<typeof paletteOf>> = paletteOf(LIGHT, TEAL, TEAL_STRONG);
export type ColorName = keyof typeof palette;
export type Palette = Record<ColorName, string>;

/**
 * The dark theme (`dec_settings_more`, `in_3034`; `dec_control_styles`): the same table from the dark paper and ink, with the two teals changed over. A second table for everything that is CSS (`installStyle` in
 * `ui/look.ts` is handed it); the 3D view and the drawing's sheet are set apart (`main.ts`: `applyTheme`; the paper of a sheet stays white, as printed).
 */
export const darkPalette: Palette = paletteOf(DARK, TEAL_STRONG, TEAL);
/** The colour behind the model in the dark theme, and the model's own materials and helpers (axes, the grid), as the 3D view reads them. */
export const DARK_VIEW = { /** the see-through look in the dark theme: a light veil, for the dark one is not to be seen on a dark view */ seeThrough: 0xc9d1db, /** a body's default colour in the dark theme: black (a hair lifted, so the light still shapes it) */ body: 0x111114, /** a body's edges, dark on the dark view (`in_3206`) */ bodyEdge: 0x55585f, background: 0x1a1b1f, axis: [0.82, 0.83, 0.86], grid: [0.4, 0.41, 0.45] } as const satisfies { seeThrough: number; body: number; bodyEdge: number; background: number; axis: readonly number[]; grid: readonly number[] };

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
/** A colour value as a number (0xrrggbb), for the 3D view. */
export function hexOf(value: string): number {
  const [r, g, b] = parts(value);
  return (r << 16) | (g << 8) | b;
}
/** The light theme's colours as numbers. */
export const HEX: Record<ColorName, number> = Object.fromEntries(names.map((n) => [n, hexOf(palette[n])])) as Record<ColorName, number>;
let shown: Palette = palette;
/** Says which table the page shows (`main.ts`: `applyTheme`), so that what is worked out from colours while the app runs is worked out from that one. */
export function showTable(table: Palette): void { shown = table; }
/** A colour of the table shown at a strength of its own (0 to 1): what fades in or out. */
export function alpha(name: ColorName, strength: number, table: Palette = shown): string {
  return veil(table[name], strength);
}
/** The colour `k` of the way from one of the table shown to another (0: the first, 1: the second). */
export function mix(from: ColorName, to: ColorName, k: number, table: Palette = shown): string {
  const a = parts(table[from]), b = parts(table[to]);
  return `rgb(${[0, 1, 2].map((i) => Math.round(a[i]! + (b[i]! - a[i]!) * k)).join(",")})`;
}

/** The shadows, of something that stands over what is behind it: black at one of two strengths. (Custom properties too, `--shadow-control`: `index.html` names one.) */
export const SHADOW = {
  control: `0 2px 8px ${C.shade}`, // what floats on the view: a button, a pill, a number's bubble, a bar, the guide's tag
  frame: `0 6px 24px ${C.shade}`, // a window that an icon opens, a menu, a card
  knob: `0 1px 4px ${C.shadeDeep}`, // a small knob or chip
} as const;

// ---- sizes: the type, the corners, the lines, the gaps and the layers (`in_2704`: "Hardcoding values is always bad"). Each value is what the files held; a name says what it is for. ----

/** The measures of the two shapes of a control, the badge and the number box (`dec_control_styles`), in px; the shapes themselves are in `ui/look.ts`. A finger's are `dec_touch_targets`'. */
export const CONTROL = {
  small: 26, // a small round pill: a bubble, an icon beside a selection, a tip
  smallTouch: 40, // the same under a finger
  normal: 34, // a round button, a button with words
  touch: 44, // the least that is pressed with a finger
  badge: 16, // the count or the lock on a corner
  badgeIcon: 9, // an icon in a badge
  square: 32, // a squarer control: a tab, a toggle
  row: 26, // an icon in a row
  numberBox: 84, // the width of a box a number is typed in
} as const;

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
  small: "6px", // a row of a window or a menu, a small box, a small button, the box of a key
  box: "8px", // a box to type in, a squarer control, a note in a panel
  card: "12px", // a card, a section, a bubble's menu, a tip, a floating message with several lines
  window: "20px", // a window, the guide's tag and card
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

/** The steps of room, in px: between things (`gap`), round them (`padding`) and apart from their neighbours (`margin`). */
export const SPACE_PX = {
  hair: 2, // a nudge: a mark off its words, a label inside its box
  tight: 4, // icons side by side, the rows of a slot, the inside of a window or a menu
  close: 6, // an icon and its word
  row: 8, // the parts of a row; the sides of a small pill
  loose: 12, // the parts of a notice, a setting and its choices, the sides of a box of words
  wide: 16, // the sides of a card, of a word button, of a page
  section: 24, // one part of a page or a dialog from the next
} as const;
type Steps = typeof SPACE_PX;
/** The same steps as CSS lengths. */
export const SPACE = Object.fromEntries(Object.entries(SPACE_PX).map(([n, px]) => [n, `${px}px`])) as { readonly [N in keyof Steps]: `${Steps[N]}px` };
/** The paddings that recur, each made of the steps (`padding:${PAD.field}`); anything else is one step, or two of them. */
export const PAD = {
  label: `${SPACE.hair} ${SPACE.close}`, // words in a small box of their own: a name being edited, a tag, a note at the pointer
  field: `${SPACE.close} ${SPACE.row}`, // a box to type or pick in, a row of a menu or a list, a short note
  row: `${SPACE.row} 0`, // a row of settings or of a panel, ruled off from the next
  dense: `${SPACE.close} 0`, // the same in a long list of them (a tool panel's numbers, the keys)
  card: `${SPACE.loose} ${SPACE.wide}`, // a card, a section, a box with words of its own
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
  ringScrim: "1008", // the page behind the ring of tools
  guideSharp: "1009", // the guide's words while the ring is open: over the blur, under the ring
  ring: "1010", // the ring of tools
  guidePulse: "1011", // what the guide points with
  tip: "1012", // the name a held finger reads on a button: above the ring and the blur behind it (`in_2808`), or the blur washes it out
  page: "1100", // the Settings page
  pageQuestion: "1101", // a question asked over the Settings page (save the keys as a family first?)
} as const;

/** `tealStrong` as it is written in a custom property's name: `-teal-strong`. (A function, so that it is there for the lines above.) */
function dashed(name: string): string { return name.replace(/[A-Z0-9]+/g, (m) => `-${m.toLowerCase()}`); }
/** The custom properties of the sizes (`--size-body`, `--radius-box`, `--line-hair`, `--space-row`, `--layer-window`, ..., and the shadows): what `index.html` names, since it cannot read this file. */
export function sizeProperties(): [string, string][] {
  const of = (prefix: string, table: Record<string, string>): [string, string][] => Object.entries(table).map(([n, v]): [string, string] => [`--${prefix}-${dashed(n)}`, v]);
  return [...of("size", TEXT_SIZE), ...of("weight", WEIGHT), ...of("leading", LEADING), ...of("radius", RADIUS), ...of("line", LINE_WIDTH), ...of("space", SPACE), ...of("layer", LAYER), ...of("shadow", SHADOW)];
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
