// The colours are in one place, `src/shared/style.ts`, and the code names them (`dec_feature_dark_theme`, `in_2704`: "a normal unified style section that code references. Hardcoding values is always bad").
// These read the files and the table; nothing here needs a page. (Written to be run in a testing session.)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { C, V, HEX, UNIT, FONT, MONO, SHADOW, TEXT_SIZE, WEIGHT, LEADING, RADIUS, LINE_WIDTH, SPACE, LAYER, fontOf, halfOf, lineOf, sizeProperties, palette, parts, alpha, mix, cssVariable, cssVariables, styleProperties } from "../src/shared/style.ts";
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
  assert.ok(known.has("--font") && cssVariables().includes(`;--font:${FONT};`));
});

test("[in_2704] nothing looks different: the values the files held are the values the table holds", () => {
  // the page
  assert.equal(V.paper, "#fff"); assert.equal(V.onDark, "#fff"); assert.equal(V.ink, "#2b2b2d"); assert.equal(V.line, "#cfd0d4"); assert.equal(V.lineSoft, "#d6d7db");
  assert.equal(V.teal, "#1ab8b3"); assert.equal(V.danger, "#c0392b"); assert.equal(V.pill, "rgba(32,34,38,.92)"); assert.equal(V.shade08, "rgba(0,0,0,.08)"); assert.equal(FONT, "system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans','PingFang SC','Microsoft YaHei',sans-serif");
  // the 3D view's object, which takes its colours from the table
  const t = settings.theme;
  assert.equal(t.background, 0xffffff); assert.equal(t.bodyColor, 0xc9c9cd); assert.equal(t.bodyEdge, 0x8c8e96); assert.equal(t.sketchLine, 0x1ab8b3); assert.equal(t.markScore, 0x2f6fdd); assert.equal(t.markEngrave, 0xd9822b);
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
  assert.equal(set.size, names.length + 1 + sizeProperties().length); // (the colours, the type face, the sizes)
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

// ---- the sizes: the type, the corners, the lines, the gaps and the layers (the second half of `in_2704`'s "Hardcoding values is always bad") ----

/** a size typed as a value where it is used: a corner, a `font`, a size or a weight of words, a line height as a multiple, an edge's width, a gap, a layer */
const TYPED = /border-radius:\s?[1-9]|(?<![-\w])font:\s?\d|font-size:\s?\d|font-weight:\s?\d|line-height:\s?[\d.]+(?!\d|px)|(?<![-\w])gap:\s?[1-9]\d*px|z-index:\s?\d|\b[\d.]+px (?:solid|dashed) (?!transparent)|(?:fontSize|fontWeight|zIndex|borderWidth|borderRadius) = ["`]\d/g;

test("[in_2704] no size of the words, corner, width of an edge, gap or layer is typed where it is used: the files of app/src and index.html name them from shared/style.ts", () => {
  const found: string[] = [];
  for (const f of walk(SRC)) {
    const rel = f.href.slice(SRC.href.length);
    if (rel === "shared/style.ts") continue;
    readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      for (const m of line.match(TYPED) ?? []) {
        if (rel === "ui/notices.ts" && (m === "8px solid " || m === "11px solid ")) continue; // (the sides of the little arrow of a notice: a triangle made of borders, its measure and not an edge's width)
        found.push(`${rel}:${i + 1} ${m}`);
      }
    });
  }
  for (const m of readFileSync(new URL("index.html", APP), "utf8").match(TYPED) ?? []) found.push(`index.html ${m}`);
  assert.deepEqual(found, []);
});

test("[in_2704] nothing looks different: the sizes the files held are the sizes the tables hold", () => {
  assert.deepEqual(TEXT_SIZE, { badge: "10px", small: "11px", hint: "11.5px", note: "12px", notice: "12.5px", body: "13px", status: "13.5px", page: "14px", heading: "15px", large: "16px", sign: "18px", key: "20px", title: "20px" });
  assert.deepEqual(WEIGHT, { plain: "400", strong: "600", heavy: "700" });
  assert.deepEqual(LEADING, { single: "1", card: "1.25", record: "1.3", hint: "1.35", note: "1.4", status: "1.45" });
  assert.deepEqual(RADIUS, { numberBox: "4px", scrollThumb: "5px", small: "6px", row: "7px", knob: "7px", box: "8px", close: "9px", card: "10px", chip: "12px", help: "13px", drop: "14px", wordButton: "14px", tag: "16px", guideCard: "18px", window: "20px", circle: "50%" });
  assert.deepEqual(LINE_WIDTH, { hair: "1px", fine: "1.5px", bold: "2px", heavy: "3px" });
  assert.deepEqual(SPACE, { bubble: "3px", tight: "4px", close: "6px", row: "8px", loose: "10px", head: "12px", setting: "14px" });
  assert.deepEqual(LAYER, { drawings: "4", stickyHead: "1", bubbleHover: "2", bubbleOpen: "3", onModel: "5", hint: "6", control: "7", bubble: "8", window: "9", menu: "10", doneNotice: "17", guideTag: "15", guideCard: "16", pointer: "30", drop: "50",
    dialog: "1000", dialogCard: "1001", topButton: "1002", guideBar: "1003", guideTip: "1004", record: "1005", ringScrim: "1009", ring: "1010", guidePulse: "1011", tip: "1012", page: "1100", pageQuestion: "1101" });
});

test("[in_2704] the words, an edge and a round corner are written out as the files wrote them", () => {
  assert.equal(fontOf("body"), "13px system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans','PingFang SC','Microsoft YaHei',sans-serif");
  assert.equal(fontOf("body", "strong"), "600 13px system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans','PingFang SC','Microsoft YaHei',sans-serif");
  assert.equal(fontOf("body", undefined, "hint"), "13px/1.35 system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans','PingFang SC','Microsoft YaHei',sans-serif");
  assert.equal(fontOf("body", "heavy", 32), "700 13px/32px system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans','PingFang SC','Microsoft YaHei',sans-serif"); // (a line as high as the box it stands in)
  assert.equal(fontOf("badge", "heavy", 16), "700 10px/16px system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,'Noto Sans','PingFang SC','Microsoft YaHei',sans-serif");
  assert.equal(fontOf("small", undefined, "record", MONO), "11px/1.3 monospace");
  assert.equal(lineOf(C.line), `1px solid ${C.line}`);
  assert.equal(lineOf(C.teal, "fine"), `1.5px solid ${C.teal}`);
  assert.equal(lineOf("transparent", "fine"), "1.5px solid transparent");
  assert.equal(lineOf(C.dropEdge, "heavy", "dashed"), `3px dashed ${C.dropEdge}`);
  assert.equal(lineOf(C.lineDashed, "hair", "dashed"), `1px dashed ${C.lineDashed}`);
  assert.equal(halfOf(34), "17px"); assert.equal(halfOf(16), "8px"); assert.equal(halfOf(44), "22px"); assert.equal(halfOf(26), "13px"); assert.equal(halfOf(6), "3px");
});

test("[in_2704] the layers stand in the order they are written, and the page is given every size as a custom property index.html can name", () => {
  const order = Object.values(LAYER).map(Number);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  assert.equal(new Set(order).size, order.length, "no two layers share a number");
  const props = new Map(sizeProperties());
  assert.equal(props.size, [TEXT_SIZE, WEIGHT, LEADING, RADIUS, LINE_WIDTH, SPACE, LAYER].reduce((n, t) => n + Object.keys(t).length, 0), "no two sizes share a property");
  assert.equal(props.get("--size-body"), "13px"); assert.equal(props.get("--size-status"), "13.5px"); assert.equal(props.get("--leading-status"), "1.45"); assert.equal(props.get("--line-hair"), "1px");
  assert.equal(props.get("--space-tight"), "4px"); assert.equal(props.get("--layer-bubble"), "8"); assert.equal(props.get("--radius-word-button"), "14px"); assert.equal(props.get("--layer-sticky-head"), "1");
  const html = readFileSync(new URL("index.html", APP), "utf8");
  for (const name of ["--size-body", "--size-status", "--leading-status", "--line-hair", "--space-tight", "--layer-bubble"]) assert.ok(html.includes(`var(${name})`), name);
  for (const [name] of sizeProperties()) assert.ok(!name.startsWith("--c-") && name !== "--font", name); // (a size never takes the name of a colour)
});
