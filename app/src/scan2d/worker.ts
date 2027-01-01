// The thread the Scan screen traces in (`dec_scan_part`, `dec_scan_line_art`): the page stays in the person's hands while a picture is
// worked out. It keeps the last picture and what was traced from it, so a dial or an eraser only chooses again.
import { tracePhoto, cleanUp } from "./compiler/scantrace.ts";
import type { ScanResult } from "./compiler/scantrace.ts";
import type { Sheet } from "./compiler/sheet.ts";
import { traceLines, chooseLines, traceFilled } from "./compiler/linetrace.ts";
import type { LineResult, LineSource, LinesTraced, Dab } from "./compiler/linetrace.ts";

import { findCopies, combineCopies } from "./compiler/repeat.ts";
import type { RepeatResult, CopyBox } from "./compiler/repeat.ts";
import { lookFor, composed } from "./compiler/compose.ts";
import type { Looked } from "./compiler/compose.ts";
import type { PatternSeen } from "./ui/scanpanel.ts";

export type ScanSettings = { as: "part"; level: number; tilt: boolean; /** a sheet of paper under the part, which gives its size */ sheet: Sheet | null } | { as: LineSource; detail: number; erased: Dab[]; patterns?: PatternSettings } | { as: "filled"; dark: number; erased: Dab[] } | { as: "repeat"; box: CopyBox; removed: number[]; dark: number };
/** Look for what repeats and mirrors, and put to use those ticked (`on`; null: those borne out well enough). */
export interface PatternSettings { on: boolean[] | null; perfect: number; strict: number }
/** Borne out over this much of the picture: ticked from the start. */
const TICKED = 0.55;
export interface ScanAsk { id: number; settings: ScanSettings; /** a new picture; without one, the last is used */ photo?: { data: Uint8ClampedArray; w: number; h: number; depth?: Float32Array }; /** the depth reading of the last picture: trace it again with it */ depth?: Float32Array }
export interface ScanAnswer { id: number; result: ScanResult | (LineResult & { patterns?: PatternSeen[] }) | RepeatResult | null }

let kept: ScanAsk["photo"];
let part: ReturnType<typeof tracePhoto> | undefined;
let partAs = ""; // (the settings the trace was made with)
let lines: Partial<Record<LineSource, LinesTraced>> = {};
let found: { box: string; copies: CopyBox[] } | undefined; // (the search is done once for a box)
let looked: Partial<Record<LineSource, Looked>> = {};
let perfected: { key: string; traced: LinesTraced } | undefined;
self.addEventListener("message", (e: MessageEvent<ScanAsk>) => {
  const { id, settings, photo, depth } = e.data;
  if (photo) { kept = photo; part = undefined; lines = {}; found = undefined; looked = {}; perfected = undefined; }
  let result: ScanAnswer["result"] = null;
  try {
    if (depth && kept && settings.as === "part" && !settings.sheet) {
      kept = { ...kept, depth };
      const again = tracePhoto(kept, settings.tilt);
      if (again && again !== "nosheet" && again.deeper) { part = again; partAs = `${settings.tilt} ${settings.sheet}`; }
      else if (part && part !== "nosheet") return void self.postMessage({ id, result: { ...cleanUp(part, settings.level), unchanged: true } } satisfies ScanAnswer);
    }
    if (kept && settings.as === "part") {
      const as = `${settings.tilt} ${settings.sheet}`;
      if (as !== partAs) { part = undefined; partAs = as; }
      part ??= tracePhoto(kept, settings.tilt, settings.sheet);
      if (part === "nosheet") result = { pieces: [], lines: [], level: settings.level, tilted: false, faint: false, noSheet: true };
      else if (part) result = cleanUp(part, settings.level);
    } else if (kept && settings.as === "repeat") {
      const key = settings.box.join();
      if (found?.box !== key) found = { box: key, copies: findCopies(kept, settings.box) };
      result = combineCopies(kept, found.copies, settings.removed, settings.dark);
    } else if (kept && settings.as === "filled") {
      const filled = traceFilled(kept, settings.dark, settings.erased);
      if (filled.curves.length || settings.erased.length) result = filled;
    } else if (kept && settings.as !== "part" && settings.as !== "filled" && settings.as !== "repeat") {
      const ask = settings.patterns;
      const seen = ask ? (looked[settings.as] ??= lookFor(kept, settings.as)) : undefined;
      const on = seen?.patterns.map((p, i) => ask!.on?.[i] ?? p.share >= TICKED) ?? [];
      let traced: LinesTraced;
      if (seen && ask!.perfect > 0 && on.some(Boolean)) {
        const key = JSON.stringify([settings.as, on, ask!.perfect, ask!.strict]);
        if (perfected?.key !== key) perfected = { key, traced: composed(seen, on, ask!.perfect, ask!.strict) };
        traced = perfected.traced;
      } else traced = (lines[settings.as] ??= traceLines(kept, settings.as));
      const chosen = chooseLines(traced, settings.detail, settings.erased);
      if (traced.strokes.length) result = seen ? { ...chosen, patterns: seen.patterns.map((p, i) => ({ kind: p.kind, axis: "axis" in p ? p.axis : "", order: "order" in p ? p.order : 0, share: p.share, on: on[i]! })) } : chosen;
    }
  } catch (error) { console.error(error); }
  self.postMessage({ id, result } satisfies ScanAnswer);
});
