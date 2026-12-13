// The colours are in one place, `src/shared/style.ts`, and the code names them (`dec_feature_dark_theme`, `in_2704`: "a normal unified style section that code references. Hardcoding values is always bad").
// These read the files and the table; nothing here needs a page. (Written to be run in a testing session.)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { C, V, HEX, UNIT, FONT, SHADOW, palette, parts, alpha, mix, cssVariable, cssVariables, styleProperties } from "../src/shared/style.ts";
import type { ColorName } from "../src/shared/style.ts";
import { settings } from "../src/shared/settings.ts";
import { installStyle } from "../src/ui/look.ts";
import { RED } from "../src/ui/looks.ts";
import { iconSvg } from "../src/ui/icons.ts";

const SRC = new URL("../src/", import.meta.url), APP = new URL("../", import.meta.url);
const walk = (dir: URL): URL[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(new URL(`${e.name}/`, dir)) : e.name.endsWith(".ts") ? [new URL(e.name, dir)] : []));
/** a colour typed as a value: #rgb or #rrggbb, rgb( / rgba( / hsl( with a number or a `${`, 0xrrggbb */
const LITERAL = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|\b(?:rgba?|hsla?)\(\s*[\d.$]|\b0x[0-9a-fA-F]{6}\b/g;
/** the files that may hold one, and why */
const ALLOWED: Record<string, string> = {
  "shared/style.ts": "the one place",
  "compiler/flatfile.ts": "the colours a laser program sorts a FILE's layers by (red cut, blue score, black engrave): what the file says, not the interface",
  "ui/icons.ts": "the white and black of an SVG mask in the cross section icon (what shows and what is hidden, not a colour seen)",
};

test("[in_2704] no colour is typed outside the one place: every file of app/src and index.html names its colours from shared/style.ts", () => {
  const found: string[] = [];
  for (const f of walk(SRC)) {
    const rel = f.href.slice(SRC.href.length);
    if (ALLOWED[rel]) continue;
    readFileSync(f, "utf8").split("\n").forEach((line, i) => { for (const m of line.match(LITERAL) ?? []) found.push(`${rel}:${i + 1} ${m}`); });
  }
  for (const m of readFileSync(new URL("index.html", APP), "utf8").match(LITERAL) ?? []) found.push(`index.html ${m}`);
  assert.deepEqual(found, []);
});

test("[in_2704] the files that keep a colour of their own keep only those: the file layers' three colours and the mask's white and black", () => {
  const of = (rel: string): string[] => [...new Set(readFileSync(new URL(rel, SRC), "utf8").match(LITERAL) ?? [])].sort();
  assert.deepEqual(of("compiler/flatfile.ts"), ["#000000", "#0000ff", "#ff0000"]);
  assert.deepEqual(of("ui/icons.ts"), ["#000", "#fff"]);
});

test("[in_2704] index.html and the type face: the page's own styles refer to the table's custom properties, each of which exists", () => {
  const html = readFileSync(new URL("index.html", APP), "utf8");
  const known = new Set(styleProperties().map(([name]) => name));
  const used = [...html.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((m) => m[1]!);
  assert.ok(used.length >= 5);
  for (const name of used) assert.ok(known.has(name), name);
  assert.ok(!/system-ui/.test(html), "the type face is named, not typed");
  assert.ok(known.has("--font") && cssVariables().endsWith(`--font:${FONT}`));
});

test("[in_2704] nothing looks different: the values the files held are the values the table holds", () => {
  // the page
  assert.equal(V.paper, "#fff"); assert.equal(V.onDark, "#fff"); assert.equal(V.ink, "#2b2b2d"); assert.equal(V.line, "#cfd0d4"); assert.equal(V.lineSoft, "#d6d7db");
  assert.equal(V.teal, "#1ab8b3"); assert.equal(V.danger, "#c0392b"); assert.equal(V.pill, "rgba(32,34,38,.92)"); assert.equal(V.shade08, "rgba(0,0,0,.08)"); assert.equal(FONT, "system-ui,sans-serif");
  // the 3D view's object, which takes its colours from the table
  const t = settings.theme;
  assert.equal(t.background, 0xffffff); assert.equal(t.bodyColor, 0xc9c9cd); assert.equal(t.bodyEdge, 0x2a2a2d); assert.equal(t.markScore, 0x2f6fdd); assert.equal(t.markEngrave, 0xd9822b);
  assert.equal(t.previewCut, 0xe03131); assert.equal(t.previewTravel, 0x9aa0a6); assert.equal(t.previewWire, 0x2a2a2d); assert.equal(t.previewSheet, 0x4b5563);
  assert.deepEqual([t.sketch.tied, t.sketch.refused, t.sketch.held, t.sketch.copies, t.sketch.underDefined, t.sketch.fullyDefined, t.sketch.guideLine, t.sketch.guide, t.sketch.corrected, t.sketch.note, t.sketch.dot],
    [0xf2c14e, 0xe46a6a, 0x3fae6a, 0x4f8cf0, 0x3a6fb0, 0x2a2a2d, 0xf2c14e, 0x1ab8b3, 0xf59e0b, 0x55575c, 0x2b2b2d]);
  assert.deepEqual([t.sketch.bubbleBorder, t.sketch.bubbleBroken, t.sketch.bubbleOffer, t.sketch.bubbleHeld, t.sketch.bubbleArrow, t.sketch.bubbleInk, t.sketch.offerBorder, settings.learn.blue],
    ["#d6d7db", "#d33", "#f2c14e", "#3fae6a", "#8a8d94", "#2b2b2d", "#1ab8b3", "#1ab8b3"]);
  // the strays: the red of a marking, the see-through look, the colours written as fractions
  assert.equal(RED, 0xe5484d); assert.equal(HEX.seeThrough, 0x14161a); assert.equal(HEX.sectionLine, 0x7a8696); assert.equal(HEX.blue, 0x2f6fe0); assert.equal(HEX.bluePale, 0x9cc4ff); assert.equal(HEX.light, 0xffffff); assert.equal(HEX.black, 0);
  assert.deepEqual(settings.orb.color, [0.1, 0.72, 0.7]); assert.deepEqual(t.axis, [0.17, 0.17, 0.19]); assert.deepEqual(t.sheet, [0.5, 0.51, 0.54]); assert.deepEqual(t.pane, [0.55, 0.58, 0.64]);
  assert.deepEqual(settings.grid.color, [0.62, 0.63, 0.67]); assert.deepEqual([...UNIT.ringGrey], [0.8, 0.8, 0.82]);
  // the shadows more than one thing has
  assert.equal(SHADOW.control, `0 2px 8px ${C.shade10}`); assert.equal(SHADOW.frame, `0 6px 24px ${C.shade14}`); assert.equal(V.shade10, "rgba(0,0,0,.10)"); assert.equal(V.shade14, "rgba(0,0,0,.14)");
});

test("[in_2704] a colour that fades is worked out from the table as it was worked out from typed numbers", () => {
  for (const k of [0, 0.25, 0.5, 0.73, 1]) {
    assert.equal(mix("paper", "refusedFill", k), `rgb(255,${Math.round(255 - 110 * k)},${Math.round(255 - 110 * k)})`); // (a bubble refused)
    assert.equal(mix("paper", "heldFill", k), `rgb(${Math.round(255 - 95 * k)},255,${Math.round(255 - 95 * k)})`); // (a bubble that already held)
    assert.equal(mix("line", "teal", k), `rgb(${[207, 208, 212].map((c, j) => Math.round(c + ([26, 184, 179][j]! - c) * k)).join(",")})`); // (a view button's edge as the view comes round)
    assert.equal(alpha("refusedEdge", k), `rgba(220,70,70,${k})`); assert.equal(alpha("heldEdge", k), `rgba(50,160,90,${k})`);
  }
  assert.deepEqual(parts("#d33"), [221, 51, 51, 1]); assert.deepEqual(parts("rgba(26,184,179,.45)"), [26, 184, 179, 0.45]);
  assert.throws(() => parts("teal"));
});

test("[in_2704] one table, one custom property for each colour: every C is a reference to its own property, and the page is given them all", () => {
  const names = Object.keys(palette) as ColorName[];
  const props = names.map(cssVariable);
  assert.equal(new Set(props).size, names.length, "no two colours share a property");
  for (const n of names) { assert.equal(C[n], `var(${cssVariable(n)})`); assert.match(cssVariable(n), /^--c-[a-z0-9-]+$/); assert.doesNotThrow(() => parts(V[n])); assert.equal(HEX[n], (parts(V[n])[0] << 16) | (parts(V[n])[1] << 8) | parts(V[n])[2]); }
  assert.equal(cssVariable("paper"), "--c-paper"); assert.equal(cssVariable("lineSoft"), "--c-line-soft"); assert.equal(cssVariable("shade08"), "--c-shade-08");
  const set = new Map<string, string>();
  installStyle(V, { style: { setProperty: (name, value) => { set.set(name, value); } } });
  assert.equal(set.size, names.length + 1);
  for (const n of names) assert.equal(set.get(cssVariable(n)), V[n]);
  assert.equal(set.get("--font"), FONT);
  // a second table is all another look would take (none exists; this one only shows the place)
  const other = new Map<string, string>();
  installStyle({ ...V, paper: "#101214" }, { style: { setProperty: (name, value) => { other.set(name, value); } } });
  assert.equal(other.get("--c-paper"), "#101214"); assert.equal(other.get("--c-ink"), V.ink);
  assert.doesNotThrow(() => installStyle(V, undefined));
});

test("[in_2704] the Boolean icons are the owner's set D: lines only, dashed for what is cut away; Subtract has the left circle all dashed and the right one solid", () => {
  const paths = (key: string): { d: string; dashed: boolean }[] => [...iconSvg(key).matchAll(/<path d="([^"]+)"( stroke-dasharray="[^"]+")?\/>/g)].map((m) => ({ d: m[1]!, dashed: !!m[2] }));
  for (const key of ["union", "subtract", "intersect", "parts"]) { assert.notEqual(iconSvg(key), iconSvg("no such icon"), key); assert.ok(!/fill-opacity|<circle/.test(iconSvg(key).replace(/^<svg[^>]*>/, "")), `${key}: lines only`); }
  const LEFT_OUTER = "M8 4.31A4.4 4.4 0 1 0 8 11.69", LEFT_INNER = "M8 4.31A4.4 4.4 0 0 1 8 11.69", RIGHT_OUTER = "M8 4.31A4.4 4.4 0 1 1 8 11.69", RIGHT_INNER = "M8 4.31A4.4 4.4 0 0 0 8 11.69";
  assert.deepEqual(paths("union"), [{ d: LEFT_OUTER, dashed: false }, { d: RIGHT_OUTER, dashed: false }]);
  assert.deepEqual(paths("subtract"), [{ d: LEFT_OUTER, dashed: true }, { d: LEFT_INNER, dashed: true }, { d: RIGHT_OUTER, dashed: false }]); // (`in_2704`: "the left circle being the dominant front circle fully dashed, the right being the eclipsed circle behind solid")
  assert.deepEqual(paths("intersect"), [{ d: LEFT_INNER, dashed: false }, { d: RIGHT_INNER, dashed: false }, { d: LEFT_OUTER, dashed: true }, { d: RIGHT_OUTER, dashed: true }]);
  assert.deepEqual(paths("parts"), [{ d: LEFT_OUTER, dashed: false }, { d: LEFT_INNER, dashed: false }, { d: RIGHT_OUTER, dashed: false }, { d: RIGHT_INNER, dashed: false }]);
});
