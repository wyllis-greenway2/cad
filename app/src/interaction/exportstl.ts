// What an export of the body needs to know (`dec_export_stl`): how fine the kernel meshes it, whether there is anything to export, and which bodies are picked. The files themselves are made in `exportfile.ts`.
import type { ExportQuality } from "./engine.ts";
import type { Session } from "./session.ts";

/** 0.01 mm from the true surface, and no curve turning more than 0.1 rad (about 6 degrees) across one facet: the fine quality. */
export const EXPORT_QUALITY: ExportQuality = { tolerance: 0.01, angular: 0.1 };
export const EXPORT_NOTHING = "nothing to export yet: make a body";

/** Is there a body to export (for the menu item: greyed out with `EXPORT_NOTHING` when not). */
export const canExport = (s: Session): boolean => !!s.outcome.kernel?.mesh;

/** The names of the bodies that are selected, when there are several bodies and some are selected (for exporting just those), else undefined. */
export function selectedBodies(s: Session): string[] | undefined {
  const parts = s.history.scene.parts;
  if (Object.values(parts).filter((p) => p.kind === "body").length < 2) return undefined;
  const ids = s.click.selection.flatMap((r) => { const p = parts[r]; return p?.kind === "body" && p.id ? [p.id] : []; });
  return ids.length ? ids : undefined;
}
