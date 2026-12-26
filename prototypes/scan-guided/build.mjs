// node prototypes/scan-guided/build.mjs — puts the tracer, the rule, the sample maker and the page into one file, index.html.
import { readFileSync, writeFileSync } from "node:fs";

const here = (p) => new URL(p, import.meta.url);
const read = (p) => readFileSync(here(p), "utf8");

/** A module as a function of what it imports, giving what it exports. */
function wrap(name, source, imports = "") {
  const names = [];
  let body = source.replace(/^import .*$/gm, "").replace(/^export (async )?(function|const) (\w+)/gm, (_, a, kind, id) => { names.push(id); return `${a ?? ""}${kind} ${id}`; });
  body = body.replace(/^export \{([^}]*)\};?$/gm, (_, list) => { names.push(...list.split(",").map((s) => s.trim()).filter(Boolean)); return ""; });
  return `const ${name} = (() => {\n${imports}\n${body}\nreturn { ${[...new Set(names)].join(", ")} };\n})();\n`;
}

const renderer = read("../scan-testset/render.mjs").split("export function png(")[0]; // the page needs no PNG writer
const code = [
  '"use strict";',
  wrap("Tracer", read("../../app/src/compiler/phototrace.mjs")),
  wrap("Judge", read("../scan-judge/judge.mjs")),
  wrap("Shapes", read("../scan-testset/shapes.mjs")),
  wrap("Render", renderer, "const { random } = Shapes;"),
  wrap("Guide", read("engine.mjs"), "const T = Tracer; const { judge } = Judge;"),
  `const Engine = { ...Guide, sample: (family, seed, condition) => {
    const shape = Shapes.FAMILIES[family](Shapes.random(seed)), edge = Render.points(shape.outline, 2);
    let lengthMm = 0;
    for (const a of edge) for (const b of edge) lengthMm = Math.max(lengthMm, Math.hypot(a[0] - b[0], a[1] - b[1]));
    return { ...Render.render(shape, condition, seed), lengthMm };
  } };`,
].join("\n");

writeFileSync(here("index.html"), read("page.html").replace("/*ENGINE*/", () => code));
