// The scan sheet the person may print (`dec_scan_fresh_link`): an A4 or Letter page as a PDF, covered with shapes that are nowhere the same, so
// every part of it is told from every other when the camera finds it again. A white border keeps its edges clear. Its real size need
// not survive printing: the size is read from the paper, A4 or Letter.
const BORDER = 40, CELL = 46;
/** the paper, in points */
export const PAPERS = { A4: [595.28, 841.89], Letter: [612, 792] } as const;
export type Paper = keyof typeof PAPERS;

export function scanSheet(paper: Paper): Uint8Array {
  const [W, H] = PAPERS[paper];
  let seed = 20261230;
  const random = (): number => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const n = (v: number): string => v.toFixed(1);
  const columns = Math.floor((W - 2 * BORDER) / CELL), rows = Math.floor((H - 2 * BORDER) / CELL);
  const left = (W - columns * CELL) / 2, bottom = (H - rows * CELL) / 2;
  let art = "";
  for (let row = 0; row < rows; row++)
    for (let column = 0; column < columns; column++) {
      const cx = left + (column + 0.5) * CELL, cy = bottom + (row + 0.5) * CELL;
      // one larger shape of its own, and two small ones
      for (let k = 0; k < 3; k++) {
        const size = k ? 3 + 5 * random() : 9 + 11 * random();
        const x = cx + (random() - 0.5) * (CELL - size), y = cy + (random() - 0.5) * (CELL - size);
        const corners = 3 + Math.floor(random() * 3), turn = random() * Math.PI * 2;
        art += `${random() < 0.65 ? "0" : "0.5"} g\n`;
        for (let i = 0; i < corners; i++) {
          const a = turn + (i / corners) * Math.PI * 2, r = size * (0.45 + 0.55 * random());
          art += `${n(x + r * Math.cos(a))} ${n(y + r * Math.sin(a))} ${i ? "l" : "m"}\n`;
        }
        art += "f\n";
      }
    }
  const objects = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${W} ${H}]/Contents 4 0 R/Resources<<>>>>`, `<</Length ${art.length}>>\nstream\n${art}endstream`]; // i18n:ok the PDF's own syntax
  let file = "%PDF-1.4\n";
  const at = objects.map((body, i) => { const here = file.length; file += `${i + 1} 0 obj\n${body}\nendobj\n`; return here; });
  const table = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  file += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${table}\n%%EOF\n`;
  return new TextEncoder().encode(file);
}
