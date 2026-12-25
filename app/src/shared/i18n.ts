// Languages (`q_languages`, `in_3036`): the English text is its own key; `t` gives the text in the language chosen, or the English when that language has no entry for it (never a guess).
// Only the chosen language's table is fetched (`loadLanguage`): all of them were most of the app's download.
// The tables are in `locales/` and `tools/check_i18n.py` keeps them from drifting from the English in the code. `{0}`, `{1}` in a text are filled from the arguments.

export const LANGUAGES = [{ code: "en", name: "English" }, { code: "es", name: "Español" }, { code: "fr", name: "Français" }, { code: "de", name: "Deutsch" }, { code: "pt", name: "Português (Brasil)" }, { code: "it", name: "Italiano" }, { code: "zh", name: "简体中文" }, { code: "ja", name: "日本語" }, { code: "ko", name: "한국어" }, { code: "tr", name: "Türkçe" }, { code: "zhtw", name: "繁體中文" }, { code: "nl", name: "Nederlands" }, { code: "pl", name: "Polski" }, { code: "hi", name: "हिन्दी" }, { code: "id", name: "Bahasa Indonesia" }, { code: "vi", name: "Tiếng Việt" }, { code: "th", name: "ไทย" }, { code: "bn", name: "বাংলা" }, { code: "sv", name: "Svenska" }, { code: "da", name: "Dansk" }, { code: "fi", name: "Suomi" }, { code: "cs", name: "Čeština" }] as const; // i18n:ok each language is named in itself
export type LanguageCode = (typeof LANGUAGES)[number]["code"];
const TABLES: Record<string, Record<string, string>> = {};
const LOADERS: Record<string, () => Promise<Record<string, string>>> = { es: () => import("../locales/es.ts").then((m) => m.ES), fr: () => import("../locales/fr.ts").then((m) => m.FR), de: () => import("../locales/de.ts").then((m) => m.DE), pt: () => import("../locales/pt.ts").then((m) => m.PT), it: () => import("../locales/it.ts").then((m) => m.IT), zh: () => import("../locales/zh.ts").then((m) => m.ZH), ja: () => import("../locales/ja.ts").then((m) => m.JA), ko: () => import("../locales/ko.ts").then((m) => m.KO), tr: () => import("../locales/tr.ts").then((m) => m.TR), zhtw: () => import("../locales/zhtw.ts").then((m) => m.ZHTW), nl: () => import("../locales/nl.ts").then((m) => m.NL), pl: () => import("../locales/pl.ts").then((m) => m.PL), hi: () => import("../locales/hi.ts").then((m) => m.HI), id: () => import("../locales/id.ts").then((m) => m.ID), vi: () => import("../locales/vi.ts").then((m) => m.VI), th: () => import("../locales/th.ts").then((m) => m.TH), bn: () => import("../locales/bn.ts").then((m) => m.BN), sv: () => import("../locales/sv.ts").then((m) => m.SV), da: () => import("../locales/da.ts").then((m) => m.DA), fi: () => import("../locales/fi.ts").then((m) => m.FI), cs: () => import("../locales/cs.ts").then((m) => m.CS) };
export const language: { code: LanguageCode } = { code: "en" };
export const isLanguage = (x: unknown): x is LanguageCode => LANGUAGES.some((l) => l.code === x);
/** How a text of the app is said: in the language chosen (`t`) or in English (`english`, for a file that cannot carry the language's letters). */
export type Say = (text: string, ...args: (string | number)[]) => string;
/** The English text with its pieces filled. */
export const english: Say = (text, ...args) => (args.length ? text.replace(/\{(\d+)\}/g, (m, i: string) => String(args[Number(i)] ?? m)) : text);
/** A word whose English means two things ("Back": go back, or the view from behind) has a key of its own for the second, with what it means in brackets; where that key has no translation (and in English) the plain word is said. */
export const inContext = (word: string, key: string, say: Say): string => { const said = say(key); return said === key ? word : said; };
/** A message starts with a capital (`in_2671`), but not when it starts with a file's name: "dk-model.stl importiert" keeps the name as the person has it.
 *  A name with spaces ("my part.stl importiert") is told by `english`, the text it was translated from, which has it further in. */
export function capitalFirst(text: string, english = ""): string {
  const name = /^.*?\.(?:stl|3mf|obj|step|stp|iges|igs|brep|brp|fcstd|svg|dxf|json|zip)(?=[\s:,;)]|$)/i.exec(text)?.[0];
  return name && (!/\s/.test(name) || english.indexOf(name) > 0) ? text : text.charAt(0).toUpperCase() + text.slice(1);
}
/** The text in the language chosen. */
export function t(text: string, ...args: (string | number)[]): string {
  return english(TABLES[language.code]?.[text] ?? text, ...args);
}

// ---- text that is already on the page ----
// The English text is the key, so a text of the page, as it is drawn, is looked up as it stands: the whole text, or, when the key has pieces ({0}, {1}), a pattern whose pieces are the numbers and names in it.
// This is what `ui/translate.ts` uses for every text node and tooltip of the page (`dec_languages`): nothing has to be wrapped in `t` for it to be shown in the language chosen, it only has to be in the tables.
type Pattern = { re: RegExp; order: number[]; to: string; fixed: number; pieces: "menu" | "texts" | "names" };
/** the lesson sentences made from a menu name (`dec_mini_lessons`): the names put into them are translated too. Only these: a piece of another text may be a name the person typed. */
const NAMED = new Set(["Choose {0}", "Open {0}", "Pick {0}", "Pick the {0}", "Pick the keyed {0}", "Click {0} in the menu.", "Click {0}, then {1}.", "Click Models, Gears, then {0}.", "Click the gear icon, then {0}.", "Click the top of the {0}.", "Keep this {0}: click to lock it so (an offer for what is selected; nothing holds it yet)", "{0}: Enter or the pulsing button finishes the figure, Esc or the cross gives it up"]); // (the last two take a constraint or a tool by name)
/** keys whose pieces are themselves texts of the app (a reason inside a sentence, a step's name, a list of notes): each piece is looked up too, and left as it is when it has no entry. A piece of any other key may be a name the person typed and is never looked up. */
const WRAPS = new Set<string>([
  "{0}. Also: {1}",
  "skipped, the model is built without this step: {0}. Delete this row, or change the earlier step back",
  "skipped, the model is built without {0}: {1}",
  "skipped, the model is built without {0}: {1}; undo takes the change back",
  "this file is made without the steps that could not be built: {0}",
  "\"{0}\" cannot drive this number: {1}. Type a number, or change the formula",
  "\"{0}\" is for {1} moved to {2}{3}{4}",
  "A screw and a fastener hole are selected, and {0}",
  "Project: {0}",
  "Tape measure: {0}",
  "This face was made by {0}, and {1}. The whole body is being repeated",
  "exported {0} (3MF): {1} objects ({2}), {3} triangles, {4} {5}, {6}{7}{8}{9}",
  "exported {0} ({1}): {2} triangles, {3} {4}, {5}{6}{7}{8}",
  "exported {0}: the exact body (not a mesh), {1} {2}, {3}, {4}{5}{6}",
  "made at {0}, but not tied to \"{1}\": {2}",
  "nothing is made: {0}",
  "something meshed with this stays where it is: {0}",
  "that already holds: {0} makes it true",
  "that cannot be used here: {0} (Esc to leave)",
  "that is already applied: {0}",
  "that is so already ({0}): nothing moves",
  "that number has nothing to go to: {0}",
  "that side cannot move: {0}",
  "that size cannot be made: {0}",
  "that size is not possible: {0}",
  "{0} (the nearest of {1}: select the other part to choose)",
  "{0} cannot go after {1}: {2}",
  "{0} cannot go before {1}: {2}",
  "{0} is suppressed: the model is made without it. Its row's icon restores it",
  "{0} may not suit {1}: {2}",
  "{0}. Press Delete again to delete the copies with it",
  "{0}: apply it (Enter) or leave it (Esc) before Redo",
  "{0}: that is already true of everything selected, so nothing was added",
  "{0}: {1} could not be met and is given up",
  "{0}: {1} could not be met and are given up",
  "{0}: {1} {2} is taken back to {3}",
  "{0}: {1} {2} is taken back to {3}{4}",
  "{0}; a binary DXF, read as it stands",
  "{0}; the other way round ({1} moving to {2}) it cannot be done either",
  "{0}What it is made of, e.g. PLA or birch plywood 3 mm; empty clears it. Up to {1} letters.",
  "Carrier held (sun in, ring out, reversed): {0}.",
  "Loft: {0} sketches picked. Press the pulsing button or Enter for the options (click more to add)",
  "Ring held (sun in, carrier out): {0}.",
  "Sun held (ring in, carrier out): {0}.",
  "That was not made: {0}",
  "The model already holds {0}: this is {1}.{2} Check that the units agree, or import it into a new project instead (Replace).",
  "The solid starts from a circle: {0}, pick the pencil, then Circle, and click for the centre and for the size. Or drag the mark of the bar back to the circle lesson.",
  "This is a {0}: press to make it a {1} instead",
  "could not be made after an earlier change: {0}",
  "left out, the model goes on without it: {0}. Select its edge and make it again, or delete this row",
  "left out, the model goes on without it: {0}. Press Pick again, or delete this row",
  "left to the push: {0}",
  "that size cannot be made: {0}{1}",
  "that would take away copies: {0}",
  "the body has changed since: {0}",
  "the coaxial mate cannot be made: {0}",
  "the kept copy could not be opened: {0}",
  "the work ahead failed: {0}",
  "this project could not be kept in the browser: {0}",
  "this project file does not replay: {0}",
  "this project file is damaged: {0}",
  "waits for the step before it that could not be made ({0}): put that one right and this one is made again",
  "{0} (the model is shown 1 step back from the last: open the list to go forward)",
  "{0} (the model is shown {1} steps back from the last: open the list to go forward)",
  "{0} against {1} (the chain is too long to settle)",
  "{0} cannot be repeated on its own yet: {1}",
  "{0} could not be made with this change: {1}",
  "{0} failed in its {1} stage: {2}",
  "{0} is unsuppressed: the model is made with it again",
  "{0}: at most {1} turns deep (the figure no more than {2} times as long along the axis as the advance of one turn), so a longer advance or a shorter figure",
  "{0}: click to apply",
  "{0}: click to keep it so (lock)",
  "{0}: click to make this constraint (an offer for what is selected; nothing holds it yet)",
  "{0}: click to move the body so (nothing is locked)",
  "{0}: click to see where",
  "{0}{1} is {2} while game mode is on and {3} while it is off.",
  "Disc cam, {0}",
  "Group ({0})",
  "{0} (meshing)",
  "Push / pull{0}",
  "in line ({0})",
  "not applied: {0}",
  "{0} is refused: {1}",
  "{0} pushes {1} against {2}{3}",
  "{0} would jam: {1}",
  "{0} cannot be made any more: {1}; undo takes the change back",
  "Laser cut: {0}: {1}",
  "{0} holes are no longer on a face of the body: they are buried or floating. Take them out of the History list and cut them again, or undo",
  "this is not an FCStd file ({0})",
  "left out: {0}",
  "no lines, arcs or circles were found in this DXF{0}",
  "no lines, arcs or circles were found in this SVG{0}",
  "the kernel could not write the STEP file: {0}",
  "the kernel could not make a view: {0}",
  "a chamfer of {0} mm along that face and {1} mm along the other could not be made here (the kernel: {2}); try smaller distances, or an edge that lies on that face",
  "because an end of this wall is rounded the other faces it ends on were not carried on to its new place, so {0}",
  "the faces this wall ends on could not be carried on to its new place ({0}), so {1}",
  "a chamfer of {0} mm cannot be made {1}: the faces beside it are too small for that size, or a fillet or chamfer made earlier meets it",
  "a fillet of {0} mm cannot be made {1}: the faces beside it are too small for that size, or a fillet or chamfer made earlier meets it",
  "a chamfer cannot be made {0} at any size: the kernel cannot blend the corner where it meets the other edges, even with them (select the edges that meet it too, or change the shape there)",
  "a fillet cannot be made {0} at any size: the kernel cannot blend the corner where it meets the other edges, even with them (select the edges that meet it too, or change the shape there)",
  "a chamfer of {0} mm cannot be made {1}: the most that works here is about {2} mm (a fillet or chamfer made earlier next to it can also stop it)",
  "a fillet of {0} mm cannot be made {1}: the most that works here is about {2} mm (a fillet or chamfer made earlier next to it can also stop it)",
  "{0} is {1}: a size is above 0",
  "{0} could not be made: {1}",
  "{0} was left out, the model goes on without it: {1}",
  "{0}: click a bubble to keep that body (+) or have it removed (−), then Enter or the pulsing button (Esc to leave)",
  "exported {0} ({1}): {2}, 1 piece, {3} {4}{5}",
  "exported {0} ({1}): {2}, {3} pieces, {4} {5}{6}",
  ". The step that made this face can still be changed: in History, the pencil on \"{0}\"",
  "edges stepped in {0}, 1 hole",
  "edges stepped in {0}, {1} holes",
  "imported {0}: {1} with no history (push, pull, cut, fillet and mate it; it cannot be edited as a recipe){2}",
  "{0} holes in the surface filled (each of 64 edges or fewer, flat as its edge is)",
  "imported {0}: {1} made of {2} triangles (flat areas joined into single faces), with no history: it can be moved, cut, mated and exported; its curved parts are many small flat faces, so they cannot be filleted{3}",
  "{0}. The body now follows the sketch: 1 wall pull stacked on it was dropped (Undo brings it back)",
  "{0}. The body now follows the sketch: {1} wall pulls stacked on it were dropped (Undo brings them back)",
  "Sweep: {0} path lines picked. Now click the closed sketch to carry along it",
  "on the sketch of {0}",
  "Project: {0} curves are drawn through points, which is close to the true curve and not exactly it (the kernel has no exact form for them on this plane)",
  "{0} moved before {1}: the steps after them are made again",
  "{0} moved before {1}: the steps after it are made again",
  "{0} moved to the end of the list: the steps after them are made again",
  "{0} moved to the end of the list: the steps after it are made again",
  "{0}: at most {1} turns ({2}°) at that depth, so fewer turns or a longer advance",
  "a mate is no longer true ({0}): \"Put the mates back\" in the ⋯ menu makes them again",
  "{0} mates are no longer true ({1}): \"Put the mates back\" in the ⋯ menu makes them again",
  "a round or chamfer could not be made on the body as it is now and is left out ({0}): the History marks it; make it again on the new edge, or undo",
  "{0} rounds or chamfers could not be made on the body as it is now and are left out ({1}): the History marks them; make them again on the new edge, or undo",
  "a round or chamfer could not be made on the body as it is now and is left out ({0}): press Pick again in the History, or undo",
  "{0} rounds or chamfers could not be made on the body as it is now and are left out ({1}): press Pick again on each in the History, or undo",
  "that would break {0}, a step made from it ({1})",
  "that would break a step made from it ({0})",
  "that cannot be done without breaking other constraints: {0} holds what it would move",
  "that cannot be done without breaking other constraints: {0} hold what it would move",
  "that would break a constraint ({0}): delete it to go on",
  "that would break constraints ({0}): delete them to go on",
  "that would break a constraint ({0})",
  "that would break constraints ({0})",
  "{0}. {1}, before it, is suppressed: this step may need what it made, and is made again when it is unsuppressed",
  "{0}. Steps before it are suppressed ({1}): this step may need what they made, and is made again when they are unsuppressed",
  "{0} is suppressed: the model is made without it",
  "{0} is suppressed: the model is made without it. 1 later step could not be made without it: it is marked in the History list and comes back when this step is unsuppressed",
  "{0} is suppressed: the model is made without it. {1} later steps could not be made without it: they are marked in the History list and come back when this step is unsuppressed",
  "the kernel's thread failed: {0}",
  "{0}{1} waits for its place: {2} a face of a body, or the ground",
  "{0} mm is not a standard length",
  "{0} mm is not a standard length: the standard lengths nearest are {1} mm",
  "{0} mm is not a standard length: the standard lengths nearest are {1} and {2} mm",
  "{0} mm across, {1}, {2} mm bore{3}{4}",
  "{0}{1} mm between the bores, {2} mm thick, big bore {3} mm, small bore {4} mm; {5}, {6}, {7}; every proportion is assumed, the field says which",
  "{0} is not offered: {1}",
  "{0} and {1} are not offered: {2}",
  ". Automatic: {0}",
  ". Held {0}",
  ". Snapped {0}",
  ". Depth: {0}",
  "Align: {0}",
  "Help: {0}{1}",
  "Sweep: {0}",
  "Loft: {0}",
  "{0} deep (a {1} mm screw; through would be {2})",
  // (a tool's, a row's or a kind's name, or a few words of the app, in the piece)
  "The tips for {0} are not written yet. Choose Mouse to see the mouse tips.",
  "Switch to {0}?",
  "{0} was not inserted: {1}",
  "{0} was {1}'s: it is now {2}'s.",
  "{0}: stays on until the check",
  "{0}: stays on until the pulsing button or Enter",
  "{0}: the check finishes the figure, the cross gives it up",
  "{0}: stays on until the check or a right click",
  "{0}: what a click does while no other tool is in hand",
  "{0}: stays on until the cross",
  "{0}: stays on until a right click or the cross",
  "Next: {0}",
  "its copies (the step \"{0}\" in History) follow it (they are linked): delete the copies too, take that step out in History first, or repeat as Independent copies, which can stay when the original goes",
  "in line with {0} and {1}",
  "in line with {0}",
  "deleting {0}",
  "a change to {0}",
  "the {0} could not be imported",
  "{0} is cut at {1} already: move the hole, change the size, or take the first one out of the History list",
  "{0} set down",
  "Mirroring the whole body in the face selected. \"{0}\" on the bar mirrors only {1}",
  "Repeating the feature {0} on its body. \"{1}\" on the bar repeats the body instead",
  "Repeating the whole body. \"{0}\" on the bar repeats only {1}",
  "no set of whole teeth makes {0}:1 with {1} planets{2}",
  "{0} closed (Esc)",
  "carried by {0}",
  "changed by {0}",
  "linking would break the body's diameter lock ({0}): the sketch wins",
  "; these two can be: {0}",
  "\"{0}\" needs a body selected",
  "\"{0}\" needs two bodies selected",
  "\"{0}\" needs three bodies or more selected",
  "{0} cannot be projected from {1}: it is that view's own direction, or the opposite",
  "there is a {0} view projected from that view already",
  "{0}: it is there already",
  "{0}: no view here can show it",
  "Using your table: {0}",
  "{0}: the corner close to it",
  "{0}: the {1} corners close to it",
  "Concentric: the {0} whose centre is close",
  "that would take away a corner or side that a constraint ({0}) stands on",
  "{0} level along {1}",
  "a {0} x {1} mm key, {2} mm long, {3} ends",
  "{0} is 0 (auto) or more",
  "a {0} is {1} mm deep or less: it must leave 1.5 mm of crown (a thicker crown allows a deeper one)",
  "a dimension of a sketch follows {0}, which would be {1}: {2}",
  "the spline {0} reaches {1} mm from the middle and the {2} only {3} mm: choose a smaller size",
  "the flat is cut from 0 to {0} mm deep into this bore",
  "the flat is cut from 0 to {0} mm deep into this {1}",
  "{0} must be a number above zero",
  "the {0}'s contact ratio is {1}, under 1: teeth lose contact ({2}{3})",
  "{0} takes {1} parts, and {2} is a {3} one",
  "{0}: click another line, a point or a face to move the orb there, or click the orb to turn it any way",
  "Limit of {0} before invalid geometry ({1})",
  "Limit of {0} before invalid geometry: the spacing asked for ({1}) is raised to it",
  "nothing is made: under {0} {1}, the least a {2} can be. Type a larger size",
  "that is under {0} {1}, the least a {2} can be: type a larger size",
  "Limit {0} {1}: the {2} of {3} {4} is cut down; a sliver is left",
  "Limit {0} {1}: the largest {2} here; a sliver is left",
  "\"{0}\" is locked to a gap of 0 or more; delete the lock to overlap",
  "{0}: {1} apart",
  "Gap for \"{0}\": {1} {2}. Enter sets it, Esc gives it up",
  "{0} made on {1} of {2}: the rest already were or could not be",
  "a number of copies is a whole number, 1 or more (it is {0})",
  "a {0} constraint ties this to something that stays",
  "a {0} constraint would not stay true when stretched along one axis",
  "the number of a {0} constraint would not stay true when stretched along one axis",
  "a constraint ({0}) uses a copy that would go",
  "select {0} first",
  "{0} moves freely",
  "{0} moves along {1} only",
  "{0} moves in the {1} plane only",
  " ({0} is {1} outside game mode.)",
  "{0} would leave these standing mates unable to hold at once: {1}. Take one of them away or change it first, or change something else",
  "{0} would put the bodies of these standing mates into {1} where they hold: hard bodies do not go into each other. Take one of the mates away, or move the hard body first: {2}",
  "nothing here can be made a joint ({0})",
  "{0}: type a number",
  "{0}: type a number and press Enter",
]);
/** names the app numbers ("Ball 3") and short counts ("3 holes"): the piece is digits only, so that "Ball joint", a name typed, is left alone */
const DIGITS = new Set(["Ball {0}", "Axle {0}", "Cap {0}", "Rod {0}", "Circlip {0}", "Bearing shell {0}", "Cap bolt {0}", "Side gear {0}", "Spider gear {0}", "Stage {0} gear", "Stage {0} pinion", "{0} holes", "{0} bodies", "{0} sketches", "{0} changes", "{0} min", "{0} h ago", "Face {0}", "Edge {0}", "Circle edge {0}", "{0} faces", "{0} edges", "{0} parts", "{0} actions", "{0} steps", "{0} pieces", "{0} new replies", "{0} days ago", "{0} min ago", "Your messages ({0})", "Your messages ({0}, {1} new)"]);
/** the version of the page on the ⋯ menu ("Build 1a2b3c4 12-23_15:00"): only that shape, so that a name that starts with "Build" is left alone */
const BUILDS = new Set(["Build {0}"]);
/** a fastener's hole as History names it: the piece is a thread size and nothing else */
const SIZES = new Set(["Clearance hole {0}", "Countersunk hole {0}", "Counterbore hole {0}", "Tapped hole {0}", "Nut pocket hole {0}", "Tap drill hole {0}", "Clearance hole {0} (typed sizes)", "Countersunk hole {0} (typed sizes)", "Counterbore hole {0} (typed sizes)", "Tapped hole {0} (typed sizes)", "Nut pocket hole {0} (typed sizes)", "Tap drill hole {0} (typed sizes)"]);
/** a key that is added at the end of another text ("; the mesh has 1 open edge: ...", " (typed)"): the two are looked up each on its own */
const TAIL = /^(?:[.;,] | \(| · |: )/;
/** keys so short of words that any text of a person's could fit them: used for a piece of a sentence only, never for a text of the page on its own */
const PIECES = new Set(["{0} and {1}", "{0} between {1} and {2}", "{0} of {1}", "the {0} constraint",
  // (and the keys the code fills itself with `t`: never looked for in a text of the page)
  "{0}: {1} on {2}", "{0}: {1}, about {2} on {3}", "a {0} and a {1}", "a {0} takes a countersunk screw: this one is a {1}", "a {0} takes a socket head screw: this one is a {1}", "{0} countersunk socket screw", "{0} socket head cap screw", "{0} clearance hole", "{0} countersunk hole", "{0} counterbored hole", "{0} hole to tap", "{0} nut pocket hole", "{0} drill + tap hole", "{0} s", "{0} cut moves", "{0} score moves", "{0} engrave moves", "You, {0}", "Support, {0}"]);
/** a name, or a list of names with commas (a menu's own name may have one: the longest run that is in the table is taken) */
const named = (table: Record<string, string>, text: string): string | null => {
  const parts = text.split(", "), out: string[] = [];
  for (let i = 0; i < parts.length; ) {
    let j = parts.length;
    while (j > i + 1 && table[parts.slice(i, j).join(", ")] === undefined) j--;
    const run = parts.slice(i, j).join(", ");
    const to = table[run] ?? table[run.charAt(0).toUpperCase() + run.slice(1)]; // (a constraint said in small letters inside a sentence, "Keep this horizontal")
    if (to === undefined) return null; // (not a menu's name: the sentence is not this one)
    out.push(to);
    i = j;
  }
  return out.join(", ");
};
/** a line as a device says it (a tap for a click) that has no entry of its own is shown as the translation of the line it was made from */
const sources = new Map<string, string>();
export function alias(shown: string, source: string): void { if (shown !== source) sources.set(shown, source); }
const compiled = new Map<string, Pattern[]>();
const tails = new Map<string, Pattern[]>();
const cache = new Map<string, string | null>();
/** A piece stuck to the word or piece before it, at the end or before a stop or another piece ("saved {0}{1}", "{0} places{1}{2}; …"), is an addition that is often nothing. */
const mayBeEmpty = (key: string, from: number, to: number): boolean => /[a-z}]$/.test(key.slice(0, from)) && /^(?:$|[;,.{])/.test(key.slice(to));
const patternsOf = (code: string): Pattern[] => {
  let list = compiled.get(code);
  if (list) return list;
  list = [];
  for (const [key, to] of Object.entries(TABLES[code] ?? {})) {
    if (!/\{\d+\}/.test(key) || PIECES.has(key)) continue;
    const order: number[] = []; let src = "", last = 0;
    const piece = DIGITS.has(key) ? "(\\d+)" : BUILDS.has(key) ? "([0-9a-f]{7,} \\S+)" : SIZES.has(key) ? "(M\\d+(?:\\.\\d+)?)" : "(.+?)";
    for (const m of key.matchAll(/\{(\d+)\}/g)) { src += key.slice(last, m.index).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + (piece === "(.+?)" && mayBeEmpty(key, m.index, m.index + m[0].length) ? "(.*?)" : piece); order.push(Number(m[1])); last = m.index + m[0].length; }
    src += key.slice(last).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    list.push({ re: new RegExp(`^${src}$`, "s"), order, to, fixed: key.replace(/\{\d+\}/g, "").length, pieces: NAMED.has(key) ? "menu" : WRAPS.has(key) ? "texts" : "names" });
  }
  list.sort((a, b) => b.fixed - a.fixed);
  compiled.set(code, list);
  return list;
};
const tailsOf = (code: string): Pattern[] => {
  let list = tails.get(code);
  if (list) return list;
  list = [];
  for (const [key, to] of Object.entries(TABLES[code] ?? {})) {
    if (!TAIL.test(key)) continue;
    const order: number[] = []; let src = "", last = 0;
    for (const m of key.matchAll(/\{(\d+)\}/g)) { src += key.slice(last, m.index).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(.+?)"; order.push(Number(m[1])); last = m.index + m[0].length; }
    src += key.slice(last).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    list.push({ re: new RegExp(`${src}$`, "s"), order, to, fixed: key.replace(/\{\d+\}/g, "").length, pieces: "texts" });
  }
  list.sort((a, b) => b.fixed - a.fixed);
  tails.set(code, list);
  return list;
};
const filled = (p: Pattern, got: readonly string[]): string => p.to.replace(/\{(\d+)\}/g, (x, i: string) => { const at = p.order.indexOf(Number(i)); return at < 0 ? x : got[at]!; });
/** the text as it is, or with its first letter the other way (a key starts with a small letter where the text shown starts with a capital, or the reverse) */
const cased = (text: string): string | null => {
  const out = lookup(text);
  if (out !== null) return out;
  const other = /^[A-Z]/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : /^[a-z]/.test(text) ? text[0]!.toUpperCase() + text.slice(1) : null;
  const got = other === null ? null : lookup(other);
  if (got === null) return null;
  return /^[A-Z]/.test(text) ? got[0]!.toUpperCase() + got.slice(1) : got[0]!.toLowerCase() + got.slice(1);
};
/** a piece of a sentence that is itself a text of the app, or a list of them; anything else (a number, a name) as it is */
const said = (piece: string): string => {
  const whole = cased(piece);
  if (whole !== null) return whole;
  const table = TABLES[language.code]!;
  const unit = /^(.+) \(([^()]{1,3})\)$/.exec(piece); // (a field's name with its unit, "… in a turn (mm)")
  if (unit) { const name = cased(unit[1]!); if (name !== null) return `${name} (${unit[2]})`; }
  for (const sep of ["; ", ", ", " and "]) {
    if (!piece.includes(sep)) continue;
    const parts = piece.split(sep);
    const got = parts.map(said);
    if (sep === "; " ? got.some((g, i) => g !== parts[i]) : got.every((g, i) => g !== parts[i])) return sep === " and " && got.length === 2 ? (table["{0} and {1}"] ?? "{0} and {1}").replace("{0}", got[0]!).replace("{1}", got[1]!) : got.join(sep);
  }
  const between = /^(.+) between (.+) and (.+)$/.exec(piece), of = /^([Tt]hat .+) of (.+)$/.exec(piece), constraint = /^the (.+) constraint$/.exec(piece);
  const [key, m] = between ? ["{0} between {1} and {2}", between] : of ? ["{0} of {1}", of] : constraint ? ["the {0} constraint", constraint] : ["", null];
  const to = m ? table[key] : undefined;
  return to === undefined ? piece : to.replace(/\{(\d+)\}/g, (_, i: string) => said(m![Number(i) + 1]!));
};
/** a text the app put together from two that each have an entry: a sentence and what is added to it, or a name and a reason ("Sweep: there is no path") */
const composed = (text: string): string | null => {
  const times = /^(.+) x (\d+)$/.exec(text); // (several holes of one Cut, "Countersunk hole M3 x 2")
  if (times) { const head = lookup(times[1]!); if (head !== null) return `${head} x ${times[2]}`; }
  for (const p of tailsOf(language.code)) {
    const m = p.re.exec(text);
    if (!m || m.index === 0) continue;
    const start = text.slice(0, m.index), listed = said(start), head = cased(start) ?? (listed === start ? null : listed); // (a list of names before a tail, "the mate, the horizontal constraint (2 flash)", is each looked up)
    if (head !== null || p.fixed >= 8) return (head ?? start) + filled(p, m.slice(1).map(said));
  }
  for (const sep of [": ", ". "]) {
    for (let at = text.indexOf(sep); at > 0; at = text.indexOf(sep, at + 1)) {
      const rest = text.slice(at + sep.length);
      if (!rest.includes(" ")) continue;
      const tail = cased(rest);
      if (tail === null) continue;
      const head = cased(text.slice(0, at));
      if (head !== null || sep === ": ") return (head ?? text.slice(0, at)) + sep + tail;
      const sentence = cased(text.slice(0, at + 1)); // (a whole sentence with its full stop, and the next one after it)
      if (sentence !== null) return sentence + " " + tail;
    }
  }
  return null;
};
const patterned = (table: Record<string, string>, text: string, wanted: (p: Pattern) => boolean = () => true): string | null => {
  for (const p of patternsOf(language.code)) {
    if (!wanted(p)) continue;
    const m = p.re.exec(text);
    if (!m) continue;
    const got = m.slice(1).map((piece) => (p.pieces === "menu" ? named(table, piece) : p.pieces === "texts" || /^(?:[;,]| \()/.test(piece) ? said(piece) : defaultName(piece))); // (a part added to a sentence, ", 7 balls", is a text of the app too)
    if (got.includes(null)) continue;
    if (m.slice(1).some((piece) => piece.startsWith(": "))) continue; // ("Push / pull{0}" is not the head of "Push / pull: <a sentence>": the two are looked up each on its own, below)
    if (p.pieces !== "texts" && m.slice(1).some((piece) => piece.includes(" · "))) continue; // (a row of two parts, "Body 1 · Inner race", is each part on its own, not one piece of a shorter text)
    return filled(p, got as string[]);
  }
  return null;
};
const lookup = (text: string): string | null => {
  const table = TABLES[language.code];
  if (!table) return null;
  const hit = table[text];
  if (hit !== undefined) return hit;
  if (text.length < 4 || !/[A-Za-z]{3}/.test(text)) return null;
  if (text.endsWith("…")) { const bare = lookup(text.slice(0, -1)); if (bare !== null) return `${bare}…`; } // (a wait's words with their dots, "Working the model out…")
  const made = patterned(table, text);
  if (made !== null) return made;
  // a sentence said with a capital whose key starts small ("That size cannot be made: …"), before it is taken apart below
  // (only the "…: {0}" sentences: a looser one would take a part for the whole)
  if (/^[A-Z]/.test(text)) { const low = patterned(table, text[0]!.toLowerCase() + text.slice(1), (p) => p.re.source.includes(": (")); if (low !== null) return capitalFirst(low, text); }
  const from = sources.get(text);
  return from === undefined ? numbered(text) ?? composed(text) : lookup(from);
};
/** A word the app has with a number after it, the name it gives a sketch, a body or a History row ("Sketch 1", "Extrude 20 mm"): the word in the language, the number as it is. Null when it is not one. */
const numbered = (text: string): string | null => {
  const m = /^([A-Z][A-Za-z]*(?: \/ [a-z]+)?)( -?\d+(?:[.,]\d+)?(?: ?(?:mm|in|°|"))?(?: [XYZ])?)$/.exec(text);
  if (!m || (/^ -?\d+(?:[.,]\d+)?$/.test(m[2]!) && m[1] !== "Sketch" && m[1] !== "Body")) return null; // (a bare number after any other word is a name the person typed, "Box 2", and stays as typed)
  const table = TABLES[language.code]!;
  const word = table[`${m[1]} {0}`]?.replace("{0}", m[2]!.slice(1)) ?? (table[m[1]!] === undefined ? undefined : table[m[1]!] + m[2]!);
  return word ?? null;
};
/** A name the app gave ("Sketch 1", "Body 2") inside a longer text is shown in the language too; a name the person typed is left alone. */
const defaultName = (piece: string): string => (/^(Sketch|Body) \d+$/.test(piece) ? numbered(piece) ?? piece : piece);
/** A History row's two parts ("Body 1 · Extrude 20 mm"), each on its own. */
const joined = (text: string): string | null => {
  if (!text.includes(" · ")) return null;
  let found = false;
  const out = text.split(" · ").map((part) => { const to = lookup(part); if (to !== null) found = true; return to ?? part; });
  return found ? out.join(" · ") : null;
};
/** Fetches a language's table, once. Until it is here its texts show in English. */
export async function loadLanguage(code: LanguageCode): Promise<void> {
  const load = LOADERS[code];
  if (!load || TABLES[code]) return;
  TABLES[code] = await load();
  compiled.delete(code);
  cache.clear(); // (what was looked up before the table came has no translation kept)
}
/** A text of the page in the language chosen, or null when it has no translation (a text that starts with a capital where its key does not, or the reverse, is found too). */
export function translateText(text: string): string | null {
  if (language.code === "en") return null;
  const key = language.code + "|" + text;
  const kept = cache.get(key);
  if (kept !== undefined) return kept;
  let out = lookup(text) ?? joined(text);
  if (out === null && /^[A-Z]/.test(text)) { const low = lookup(text[0]!.toLowerCase() + text.slice(1)); if (low !== null) out = capitalFirst(low, text); }
  else if (out === null && /^[a-z]/.test(text)) { const up = lookup(text[0]!.toUpperCase() + text.slice(1)); if (up !== null) out = up[0]!.toLowerCase() + up.slice(1); }
  if (cache.size > 4000) cache.clear();
  cache.set(key, out);
  return out;
}
