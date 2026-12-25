// The thread the Scan screen traces in (`dec_scan_part`, `dec_scan_line_art`): the page stays in the person's hands while a picture is
// worked out. It keeps the last picture and what was traced from it, so a dial or an eraser only chooses again.
import { tracePhoto, cleanUp } from "./compiler/scantrace.ts";
import type { ScanResult } from "./compiler/scantrace.ts";
import { traceLines, chooseLines, traceFilled } from "./compiler/linetrace.ts";
import type { LineResult, LineSource, LinesTraced, Dab } from "./compiler/linetrace.ts";

export type ScanSettings = { as: "part"; level: number } | { as: LineSource; detail: number; erased: Dab[] } | { as: "filled"; dark: number; erased: Dab[] };
export interface ScanAsk { id: number; settings: ScanSettings; /** a new picture; without one, the last is used */ photo?: { data: Uint8ClampedArray; w: number; h: number } }
export interface ScanAnswer { id: number; result: ScanResult | LineResult | null }

let kept: ScanAsk["photo"];
let part: ReturnType<typeof tracePhoto> | undefined;
let lines: Partial<Record<LineSource, LinesTraced>> = {};
self.addEventListener("message", (e: MessageEvent<ScanAsk>) => {
  const { id, settings, photo } = e.data;
  if (photo) { kept = photo; part = undefined; lines = {}; }
  let result: ScanResult | LineResult | null = null;
  try {
    if (kept && settings.as === "part") {
      part ??= tracePhoto(kept);
      if (part) result = cleanUp(part, settings.level);
    } else if (kept && settings.as === "filled") {
      const filled = traceFilled(kept, settings.dark, settings.erased);
      if (filled.curves.length || settings.erased.length) result = filled;
    } else if (kept && settings.as !== "part" && settings.as !== "filled") {
      const traced = (lines[settings.as] ??= traceLines(kept, settings.as));
      const chosen = chooseLines(traced, settings.detail, settings.erased);
      if (traced.strokes.length) result = chosen;
    }
  } catch (error) { console.error(error); }
  self.postMessage({ id, result } satisfies ScanAnswer);
});
