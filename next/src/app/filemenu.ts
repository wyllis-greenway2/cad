// The "..." menu's actions: a new model, open a file, save, export (`interaction/moremenu.ts` says which items there are), and the history list's switch. What a file holds is what there is.
import type { createOperations } from "../controllers/operationcontrol.ts";
import type { createSketch } from "../sketching/control.ts";
import type { createStudio } from "./studio.ts";
import type { App } from "./docstate.ts";
import { chooseFile, download, fromBase64 } from "../ui/filesdraw.ts";
import { DocError, fromFile, toFile } from "../interaction/files.ts";
import type { MoreItem } from "../interaction/moremenu.ts";
import { noClearances, type Clearances } from "../interaction/clearance.ts";
import type { createNotices } from "../interaction/notices.ts";
import type { Frame } from "../view/planes.ts";
import type { Source } from "../interaction/operations.ts";

export function createFileMenu(p: {
  sk: ReturnType<typeof createSketch>;
  studio: ReturnType<typeof createStudio>;
  ext: ReturnType<typeof createOperations>;
  facePlanes: ReadonlyMap<string, { frame: Frame; source: Source }>;
  /** the key of the plane being drawn on when it lies on a face (its drawing is kept even while empty) */
  placedKey(): string | null;
  clearances(): Clearances;
  gameOn(): boolean;
  endGame(): void;
  restore(a: App | null): void;
  record(label: string, merge?: string): void;
  notify: ReturnType<typeof createNotices>["notify"];
  say(text: string, ms?: number): void;
}) {
  const { sk, studio, ext, facePlanes, placedKey, clearances, gameOn, endGame, restore, record, notify, say } = p;
  let historyOpen = false;
  /** what a file holds is what there is: no drawing with nothing in it, no plane on a face that nothing is drawn on (unless it is the one being drawn on) */
  const documentNow = (): string => {
    const drawings = Object.fromEntries(Object.entries(sk.snapshot()).filter(([, v]) => v.points.length)),
      faces = Object.fromEntries([...facePlanes].filter(([k]) => drawings[k] || k === placedKey()));
    return toFile({ steps: studio.state().steps, drawings, faces: faces as never, clearances: clearances() });
  };
  async function choose(id: MoreItem["id"]) {
    if (gameOn()) endGame();
    if (id === "history") {
      historyOpen = !historyOpen;
      return;
    }
    if (id === "new") {
      ext.cancel();
      restore({ sketches: {}, steps: [], faces: new Map(), clearances: noClearances() });
      record("New");
      say("A new model; undo brings the last one back");
    } else if (id === "save") {
      const text = documentNow();
      download("model.cad", text, "application/json");
      say("Saved as model.cad");
    } else if (id === "open") {
      const f = await chooseFile();
      if (!f) return;
      try {
        const { model, warnings } = fromFile(f.text);
        restore({ sketches: model.drawings, steps: model.steps, faces: new Map(Object.entries(model.faces) as never), clearances: model.clearances ?? noClearances() });
        record("Open");
        say(warnings.length ? `Opened ${f.name}. ${warnings.join("; ")}` : `Opened ${f.name}`);
      } catch (x) {
        notify(
          x instanceof DocError ? `${f.name}: ${x.message}` : `${f.name} could not be opened: ${(x as Error).message}`,
          { kind: "error", ttl: 8000 },
        );
      }
    } else {
      const step = studio.state().meshes[0]?.id;
      if (!step) {
        say("There is no body yet: extrude something first");
        return;
      }
      const format = id === "export:step" ? "step" : "stl",
        r = await studio.ask({ what: "export", step, format });
      if (!r.ok) {
        notify(`The export did not work: ${r.why}`, { kind: "error", ttl: 8000 });
        return;
      }
      const d = r.data as { base64: string; bytes: number };
      download(`model.${format}`, fromBase64(d.base64), "application/octet-stream");
      say(`Exported model.${format} (${Math.round((d.bytes / 1024) * 10) / 10} kB)`);
    }
  }
  return {
    choose,
    documentNow,
    /** the step list is shown */
    historyOpen: (): boolean => historyOpen,
  };
}
