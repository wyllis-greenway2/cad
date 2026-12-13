// Throwaway (prototypes/boolean-icons): writes the three sets of the four Boolean icons as SVG files in the app's icon format,
// a paste-ready snippet for app/src/ui/icons.ts, and preview.html. Run: node build.mjs (then node render.mjs for preview.png).
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const here = dirname(fileURLToPath(import.meta.url));

// the app's wrapper, copied from app/src/ui/icons.ts line 2 (not imported: prototype code and production code do not import each other)
const svg = (inner, w = 16) => `<svg viewBox="0 0 ${w} 16" width="${w === 16 ? 15 : Math.round(w * 150 / 16) / 10}" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
// the four the ring shows today, copied from icons.ts (keys union, subtract, intersect, parts)
const PRESENT = {
  add: svg('<path d="M7 3.5a4.5 4.5 0 0 0 0 9z" fill="currentColor" fill-opacity=".22"/><path d="M9 3.5a4.5 4.5 0 0 1 0 9z" fill="currentColor" fill-opacity=".22"/>'),
  subtract: svg('<circle cx="6" cy="8" r="4.2"/><path d="M10 3.8a4.2 4.2 0 0 1 0 8.4" stroke-dasharray="2 1.6"/>'),
  intersect: svg('<circle cx="6" cy="8" r="4.2" stroke-dasharray="2 1.6"/><circle cx="10" cy="8" r="4.2" stroke-dasharray="2 1.6"/><path d="M8 4.5a4.2 4.2 0 0 1 0 7"/>'),
  parts: svg('<path transform="translate(-1.9 0)" d="M8 4.78A3.6 3.6 0 1 0 8 11.22A3.6 3.6 0 0 1 8 4.78z"/><path transform="translate(1.9 0)" d="M8 4.78A3.6 3.6 0 1 1 8 11.22A3.6 3.6 0 0 0 8 4.78z"/><path d="M8 4.78A3.6 3.6 0 0 1 8 11.22A3.6 3.6 0 0 1 8 4.78z" fill="currentColor" fill-opacity=".3"/>'),
};

const n = (v) => String(Math.round(v * 100) / 100).replace(/^0\./, ".").replace(/^-0\./, "-.");
/** where two circles (centres x1 and x2 on y = 8, radii r1 and r2) cross: x and the half height */
const cross = (x1, r1, x2, r2) => { const d = x2 - x1; const a = (d * d + r1 * r1 - r2 * r2) / (2 * d); return { x: x1 + a, h: Math.sqrt(r1 * r1 - a * a) }; };
/** the outline of two circles joined, no lines inside */
const joined = (x1, r1, x2, r2) => { const { x, h } = cross(x1, r1, x2, r2); return `M${n(x)} ${n(8 - h)}A${n(r1)} ${n(r1)} 0 1 0 ${n(x)} ${n(8 + h)}A${n(r2)} ${n(r2)} 0 1 0 ${n(x)} ${n(8 - h)}z`; };
/** the right circle where it is outside the left one (the clipped circle), open */
const clipped = (x1, r1, x2, r2) => { const { x, h } = cross(x1, r1, x2, r2); return `M${n(x)} ${n(8 - h)}A${n(r2)} ${n(r2)} 0 1 1 ${n(x)} ${n(8 + h)}`; };
/** the part two circles share, closed */
const lens = (x1, r1, x2, r2) => { const { x, h } = cross(x1, r1, x2, r2); return `M${n(x)} ${n(8 - h)}A${n(r2)} ${n(r2)} 0 0 0 ${n(x)} ${n(8 + h)}A${n(r1)} ${n(r1)} 0 0 0 ${n(x)} ${n(8 - h)}z`; };
const plus = (x, a) => `M${n(x - a)} 8h${n(2 * a)}M${n(x)} ${n(8 - a)}v${n(2 * a)}`;
const minus = (x, a) => `M${n(x - a)} 8h${n(2 * a)}`;
const circle = (x, r) => `<circle cx="${n(x)}" cy="8" r="${n(r)}"/>`;
const sw = (w) => (w === 1.5 ? "" : ` stroke-width="${n(w)}"`);
const TINT = ' fill="currentColor" fill-opacity=".22"';

/** One set from its numbers. o: outline width; s: symbol width (sv: in the Venn pair, if different); venn {x1,x2,r,am,ap}: the two circles of Intersect and Parts, the half length of a minus and of a plus;
 *  add {x1,x2,r,a}; sub {x1,r1,x2,r2,a}; tint: the kept part is filled lightly. */
function make(c) {
  const v = c.venn, a = c.add, b = c.sub;
  const W = c.wide ?? 16; // (a wide set draws Intersect and Parts in a wider box at the same scale: same height, same line widths, more room across)
  const left = (v.x1 - v.r + (v.x2 - v.r)) / 2, mid = W / 2, right = W - left; // the middle of each of the three parts, on the line of centres
  const g = (w, inner) => (w === 1.5 ? inner : `<g${sw(w)}>${inner}</g>`);
  const two = g(c.o, `${circle(v.x1, v.r)}${circle(v.x2, v.r)}`);
  const bx = (cross(b.x1, b.r1, b.x2, b.r2).x * 0 + (b.x1 + b.r1) + (b.x2 + b.r2)) / 2; // the middle of the clipped part, on the line of centres
  return {
    add: svg(`<path d="${joined(a.x1, a.r, a.x2, a.r)}"${sw(c.o)}${c.tint ? TINT : ""}/><path d="${plus(8, a.a)}"${sw(c.s)}/>`),
    subtract: svg(`${g(c.o, `<circle cx="${n(b.x1)}" cy="8" r="${n(b.r1)}"${c.tint ? TINT : ""}/><path d="${clipped(b.x1, b.r1, b.x2, b.r2)}"/>`)}<path d="${minus(bx, b.a)}"${sw(c.s)}/>`),
    intersect: svg(`${c.tint ? `<path d="${lens(v.x1, v.r, v.x2, v.r)}" stroke="none"${TINT}/>` : ""}${two}<path d="${minus(left, v.am)}${plus(mid, v.ap)}${minus(right, v.am)}"${sw(c.sv ?? c.s)}/>`, W),
    parts: svg(`${c.tint ? `<path d="${joined(v.x1, v.r, v.x2, v.r)}" stroke="none"${TINT}/>` : ""}${two}<path d="${plus(left, v.am)}${plus(mid, v.ap)}${plus(right, v.am)}"${sw(c.sv ?? c.s)}/>`, W),
  };
}

const SETS = {
  A: { note: "Plain thin lines, all four in the app's 16 box. The outline is 1.1 (the app's usual is 1.5) so that three symbols fit (they are 1.0 and small: this is as much as the square box holds); Add and Subtract overlap less, so their one symbol is big.",
    o: 1.1, s: 1.1, sv: 1, tint: false, venn: { x1: 5.5, x2: 10.5, r: 4.95, am: 0.9, ap: 0.9 }, add: { x1: 5.6, x2: 10.4, r: 4.9, a: 2.2 }, sub: { x1: 5.3, r1: 4.75, x2: 10.7, r2: 4.75, a: 1.5 } },
  B: { note: "As A, with what is kept filled lightly (the joined shape, the dominant circle, the middle part, all three parts), a hairline outline (1.0) and heavier symbols (1.3 in Add and Subtract, 1.1 in the Venn pair).",
    o: 1, s: 1.3, sv: 1.1, tint: true, venn: { x1: 5.5, x2: 10.5, r: 5, am: 0.85, ap: 0.85 }, add: { x1: 5.6, x2: 10.4, r: 4.9, a: 2.2 }, sub: { x1: 5.3, r1: 4.75, x2: 10.7, r2: 4.75, a: 1.5 } },
  C: { note: "Intersect and Parts drawn WIDER than the app's square icon (22 by 16 instead of 16 by 16, same height; they still fit the bubble), so the three symbols have room at the app's ordinary line weight. Add has a large plus; Subtract a big dominant circle and a small clipped one.",
    o: 1.3, s: 1.4, tint: false, wide: 22, venn: { x1: 7.6, x2: 14.4, r: 6.6, am: 1.35, ap: 1.35 }, add: { x1: 5.9, x2: 10.1, r: 5.0, a: 2.6 }, sub: { x1: 5.9, r1: 5.2, x2: 11.6, r2: 3.7, a: 1.3 } },
};
const NAMES = ["add", "subtract", "intersect", "parts"];
const LABEL = { add: "Add", subtract: "Subtract", intersect: "Intersect", parts: "Parts" };
const KEY = { add: "union", subtract: "subtract", intersect: "intersect", parts: "parts" }; // the keys the ring's four items use in icons.ts today

const made = Object.fromEntries(Object.entries(SETS).map(([k, c]) => [k, make(c)]));
let paste = "// Paste-ready lines for app/src/ui/icons.ts (the ICONS table). Not used by the app: the owner chooses a set first (dec_boolean_icons).\n// The ring's Add item uses the key `union`, which the Boolean group's own bubble uses too.\n";
for (const [k, icons] of Object.entries(made)) {
  mkdirSync(join(here, `set-${k.toLowerCase()}`), { recursive: true });
  paste += `\n// ---- Set ${k}: ${SETS[k].note}\n`;
  for (const name of NAMES) {
    writeFileSync(join(here, `set-${k.toLowerCase()}`, `${name}.svg`), icons[name].replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ') + "\n");
    const wide = !icons[name].startsWith('<svg viewBox="0 0 16 16"'); // a wide icon carries its own wrapper (svg() in icons.ts is 16 by 16), as txtGT2 and its like do
    paste += wide ? `  ${KEY[name]}: \`${icons[name]}\`, // (wider than svg() draws: its own wrapper)\n` : `  ${KEY[name]}: svg('${icons[name].replace(/^<svg[^>]*>/, "").replace(/<\/svg>$/, "")}'),\n`;
  }
}
writeFileSync(join(here, "icons-paste.ts.txt"), paste);

// ---- the preview: the ring's bubble as look.ts roundButton draws it (36 px, white, 1 px #d6d7db, shadow, icon 15 px in #2b2b2d), and the same four times as big
const big = (s) => s.replace(/width="([\d.]+)" height="15"/, (_, w) => `width="${w * 4}" height="60"`);
const cell = (s, name) => `<div class="cell"><div class="pair"><div class="b">${s}</div><div class="b x4">${big(s)}</div></div><div class="name">${LABEL[name]}</div></div>`;
const row = (title, note, icons) => `<section><h2>${title}</h2><p>${note}</p><div class="row">${NAMES.map((nm) => cell(icons[nm], nm)).join("")}</div><div class="ring">In a ring: ${NAMES.map((nm) => `<div class="b">${icons[nm]}</div>`).join("")}</div></section>`;
const html = `<!doctype html><meta charset="utf-8"><title>Boolean icon choices</title>
<style>
  html, body { margin: 0; background: #fff; font: 13px system-ui, sans-serif; color: #2b2b2d; }
  body { padding: 20px 24px; width: 1000px; }
  h1 { font-size: 17px; margin: 0 0 4px; } h2 { font-size: 14px; margin: 0 0 2px; } p { margin: 0 0 10px; color: #5b5d63; max-width: 900px; }
  section { margin-top: 18px; padding: 14px 16px; background: #f8f9fa; border-radius: 10px; } /* #f8f9fa: the white page under the ring's scrim, rgba(244,245,247,.62) */
  .row { display: flex; gap: 22px; } .cell { width: 220px; } .pair { display: flex; align-items: center; gap: 14px; }
  .name { margin-top: 6px; font-weight: 600; }
  .b { box-sizing: border-box; display: flex; align-items: center; justify-content: center; flex: none; width: 36px; height: 36px; border-radius: 50%; background: #fff; border: 1px solid #d6d7db; color: #2b2b2d; box-shadow: 0 1px 6px rgba(0,0,0,.14); }
  .b.x4 { width: 144px; height: 144px; border-width: 4px; box-shadow: 0 4px 24px rgba(0,0,0,.14); }
  .ring { display: flex; align-items: center; gap: 8px; margin-top: 12px; color: #5b5d63; }
</style>
<h1>Boolean icons: choices for Add, Subtract, Intersect, Parts</h1>
<p>Each icon in the right-click menu's bubble at its real size (36 px bubble, 15 px icon) and the same four times as big. Nothing in the app has changed; pick a set (or one icon from each).</p>
${row("Present (in the app today)", "For comparison.", PRESENT)}
${Object.entries(made).map(([k, icons]) => row(`Set ${k}`, SETS[k].note, icons)).join("\n")}
`;
writeFileSync(join(here, "preview.html"), html);
console.log(paste);
