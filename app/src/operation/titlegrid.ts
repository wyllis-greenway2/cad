// THE TITLE BLOCK AS A GRID (`dec_title_block_grid`, `in_2741`, `in_2742`): rows of cells the person builds: each row has its own height and its own number of cells, each cell a name, a value and a width, and the whole block is
// moved and stretched on the sheet. Pure (`inv_math_pure`): the data, its geometry and the edits; the page only draws it. A cell is typed, or computed from the sheet (scale, sheet n / m, units, projection angle).
import type { Box } from "./drawing.ts";
import { inContext, t, type Say } from "../shared/i18n.ts";

export type CellKind = "text" | "scale" | "sheet" | "units" | "projection";
/** The kinds a cell can be, and what a person is told. */
export const CELL_KINDS: readonly { kind: CellKind; label: string }[] = [
  { kind: "text", label: "Typed" },
  { kind: "scale", label: "Scale of the views (computed)" },
  { kind: "sheet", label: "Sheet n / m (computed)" },
  { kind: "units", label: "Units of the sheet (computed)" },
  { kind: "projection", label: "Projection angle (computed)" },
];
export interface BlockCell {
  id: string;
  /** the small name over the value */
  name: string;
  /** what is typed (a computed cell has none) */
  value: string;
  /** the cell's share of its row's width (only the ratios in a row matter) */
  w: number;
  /** absent: typed */
  kind?: CellKind;
  /** the value is the project's: typed once, the same on every sheet (as company and revision are) */
  shared?: boolean;
}
export interface BlockRow { /** the row's height, mm */ h: number; cells: BlockCell[] }
export interface BlockGrid {
  /** the block's width, mm */
  w: number;
  /** from the top row down */
  rows: BlockRow[];
  /** where the lower left corner is on the sheet (mm, y up); absent: the block stands in the border's lower right corner */
  at?: [number, number];
}

/** What names the same field on every sheet (`in_2746`): the name without its white space and in lower case, so "Drawn by", "drawn  by" and "DRAWNBY" are one field. */
export const fieldKey = (name: string): string => name.replace(/\s+/g, "").toLowerCase();
/** The app's own icon of each thing a cell can show (the type of its data). */
export const KIND_ICON: Record<CellKind, string> = { text: "text", scale: "scale", sheet: "note", units: "dimension", projection: "project" };
export const MIN_CELL_MM = 8, MIN_ROW_MM = 6, MAX_ROW_MM = 40, MIN_BLOCK_MM = 60;

const C = (id: string, name: string, w: number, o: Partial<BlockCell> = {}): BlockCell => ({ id, name, value: "", w, ...o });
/** The starting set of cells (`dec_title_block_grid`): what the standards (ISO 7200, ASME Y14.1) name, and the general tolerance and the units that were missing. `block` holds what the first six held before the grid. */
export function defaultGrid(block: object, borderW: number): BlockGrid {
  const v = (id: string): string => (block as Record<string, string | undefined>)[id] ?? "";
  return {
    w: Math.min(180, borderW),
    rows: [
      { h: 14, cells: [C("title", "Title", 180, { value: v("title") })] },
      { h: 11, cells: [C("company", "Company", 60, { value: v("company"), shared: true }), C("drawnBy", "Drawn by", 30, { value: v("drawnBy"), shared: true }), C("checkedBy", "Checked by", 30, { shared: true }), C("approvedBy", "Approved by", 30, { shared: true }), C("date", "Date", 30, { value: v("date") })] },
      { h: 11, cells: [C("number", "Drawing no.", 40), C("material", "Material", 45, { value: v("material"), shared: true }), C("finish", "Finish", 35), C("revision", "Revision", 25, { value: v("revision"), shared: true }), C("mass", "Mass", 35)] },
      { h: 11, cells: [C("units", "Units", 25, { kind: "units" }), C("tolerance", "General tolerance", 40, { shared: true }), C("projection", "Projection", 45, { kind: "projection" }), C("scale", "Scale", 35, { kind: "scale" }), C("sheet", "Sheet", 35, { kind: "sheet" })] },
    ],
  };
}

/** The names the app itself gives cells (the starting set and a new cell): these are said in the app's language (`in_3251`); any other name is the person's own and stays as typed. */
const APP_NAMES: ReadonlySet<string> = new Set([...defaultGrid({}, MIN_BLOCK_MM).rows.flatMap((r) => r.cells.map((c) => c.name)), "Field"]);
const MEANT: Readonly<Record<string, string>> = { Scale: "Scale [title block]", Finish: "Finish [title block]" };
export const cellName = (name: string, say: Say = t): string => (!APP_NAMES.has(name) ? name : MEANT[name] ? inContext(name, MEANT[name], say) : say(name));

export const gridHeight = (g: BlockGrid): number => g.rows.reduce((n, r) => n + r.h, 0);
/** Where the block stands: its own place, or the border's lower right corner. */
export function gridBox(g: BlockGrid, border: Box): Box {
  const w = Math.min(g.w, border.w), h = gridHeight(g);
  return g.at ? { x: g.at[0], y: g.at[1], w, h } : { x: border.x + border.w - w, y: border.y, w, h };
}
export interface PlacedCell { cell: BlockCell; row: number; col: number; x: number; y: number; w: number; h: number }
/** The cells with their boxes on the sheet (mm, y up, lower left corner). */
export function gridCells(g: BlockGrid, border: Box): PlacedCell[] {
  const b = gridBox(g, border), out: PlacedCell[] = [];
  let top = b.y + b.h;
  g.rows.forEach((r, row) => {
    const total = r.cells.reduce((n, c) => n + c.w, 0) || 1;
    let x = b.x;
    r.cells.forEach((cell, col) => { const w = (cell.w / total) * b.w; out.push({ cell, row, col, x, y: top - r.h, w, h: r.h }); x += w; });
    top -= r.h;
  });
  return out;
}
export const findCell = (g: BlockGrid, id: string): { row: number; col: number; cell: BlockCell } | null => {
  for (const [row, r] of g.rows.entries()) { const col = r.cells.findIndex((c) => c.id === id); if (col >= 0) return { row, col, cell: r.cells[col]! }; }
  return null;
};
const freeId = (g: BlockGrid): string => { const used = new Set(g.rows.flatMap((r) => r.cells.map((c) => c.id))); for (let i = 1; ; i++) if (!used.has(`c${i}`)) return `c${i}`; };
const copy = (g: BlockGrid): BlockGrid => ({ ...g, ...(g.at ? { at: [...g.at] as [number, number] } : {}), rows: g.rows.map((r) => ({ ...r, cells: r.cells.map((c) => ({ ...c })) })) });
export const cloneGrid = copy;

// ---- the edits (each gives a new grid, or null when it cannot be done) ----
export const setCell = (g: BlockGrid, id: string, patch: Partial<Omit<BlockCell, "id">>): BlockGrid | null => {
  const f = findCell(g, id); if (!f) return null;
  const n = copy(g), c = n.rows[f.row]!.cells[f.col]!;
  Object.assign(c, patch);
  if (patch.kind === "text") delete c.kind;
  if (c.kind) c.value = "";
  if (!c.shared) delete c.shared;
  return n;
};
/** A new cell after the one named (or at the end of the first row). Returns the grid and the new cell's id. */
export function addCell(g: BlockGrid, after: string | null): { grid: BlockGrid; id: string } {
  const n = copy(g), id = freeId(g), f = after ? findCell(n, after) : null, row = f ? n.rows[f.row]! : n.rows[0]!;
  const w = row.cells.length ? row.cells.reduce((s, c) => s + c.w, 0) / row.cells.length : 1;
  row.cells.splice(f ? f.col + 1 : row.cells.length, 0, C(id, "Field", w));
  return { grid: n, id };
}
export function removeCell(g: BlockGrid, id: string): BlockGrid | null {
  const f = findCell(g, id); if (!f) return null;
  const n = copy(g);
  if (n.rows[f.row]!.cells.length > 1) n.rows[f.row]!.cells.splice(f.col, 1);
  else if (n.rows.length > 1) n.rows.splice(f.row, 1);
  else return null; // (the last cell of the block stays)
  return n;
}
/** A new row of one cell, above or below row `at`. */
export function addRow(g: BlockGrid, at: number, where: "above" | "below"): { grid: BlockGrid; id: string } {
  const n = copy(g), id = freeId(g);
  n.rows.splice(where === "above" ? at : at + 1, 0, { h: 11, cells: [C(id, "Field", 1)] });
  return { grid: n, id };
}
export function removeRow(g: BlockGrid, at: number): BlockGrid | null { if (g.rows.length < 2 || !g.rows[at]) return null; const n = copy(g); n.rows.splice(at, 1); return n; }

/**
 * A handle dragged by (dx, dy) mm from where it was taken (the grid is the one at the start of the drag). `col:r:i`: the edge between cell i and i+1 of row r (the two cells' widths trade); `row:i`: the top edge of
 * row i (that row's height; the block grows upward); `left`: the block's left edge (its width, the right edge staying); `move`: the whole block (it snaps back to the border's corner when let go near it).
 */
export function dragGrid(g: BlockGrid, border: Box, handle: string, dx: number, dy: number): BlockGrid {
  const n = copy(g), b = gridBox(g, border), [kind, a, c] = handle.split(":");
  if (kind === "col") {
    const r = n.rows[Number(a)], i = Number(c), left = r?.cells[i], right = r?.cells[i + 1];
    if (!r || !left || !right) return g;
    const total = r.cells.reduce((s, q) => s + q.w, 0), per = total / b.w, pair = left.w + right.w, min = MIN_CELL_MM * per;
    const w = Math.min(pair - min, Math.max(min, left.w + dx * per));
    left.w = w; right.w = pair - w;
  } else if (kind === "row") {
    const r = n.rows[Number(a)]; if (!r) return g;
    r.h = Math.min(MAX_ROW_MM, border.y + border.h - (b.y + b.h) + r.h, Math.max(MIN_ROW_MM, r.h + dy)); // (not past the border's top: what is shown while dragging is what is kept)
    if (g.at) n.at = [g.at[0], g.at[1]];
  } else if (kind === "left") {
    const right = b.x + b.w, w = Math.max(MIN_BLOCK_MM, Math.min(border.w, right - border.x, b.w - dx)); // (not past the border's left edge)
    n.w = w; if (g.at) n.at = [right - w, g.at[1]];
  } else if (kind === "move") {
    const x = Math.min(border.x + border.w - b.w, Math.max(border.x, b.x + dx)), y = Math.min(border.y + border.h - b.h, Math.max(border.y, b.y + dy));
    const home = gridBox({ ...g, at: undefined }, border);
    if (Math.abs(x - home.x) < 4 && Math.abs(y - home.y) < 4) delete n.at; else n.at = [x, y];
  }
  return n;
}
/** The block back at the border's lower right corner. */
export const anchored = (g: BlockGrid): BlockGrid => { const n = copy(g); delete n.at; return n; };

/** What is wrong with a grid, or null (read when a project is opened or a command carries one). */
export function gridProblem(g: BlockGrid): string | null {
  if (!(g.w >= MIN_BLOCK_MM) || !g.rows.length) return "the title block is empty or too narrow";
  const ids = new Set<string>();
  for (const r of g.rows) {
    if (!(r.h >= MIN_ROW_MM) || !r.cells.length) return "a row of the title block is empty or too low";
    for (const c of r.cells) { if (!(c.w > 0) || ids.has(c.id)) return "a cell of the title block has no width or a name used twice"; ids.add(c.id); }
  }
  return null;
}
