// WHAT HAS BEEN BACKED UP (`dec_backup`, `in_2729`): for each project, the time of the change that was last put in a file, and whether the person let the page put backups in Downloads by itself. Kept in the browser's small
// store; when it is cleared the memory goes too, and the next backup is of everything (the safe way round).
import type { KeyValueStore } from "./web-files.ts";
const DONE = "cad.backup.done", AUTO = "cad.backup.auto";
export type AutoBackup = "allowed" | "declined" | null;
export function createBackup(store: KeyValueStore | null) {
  const read = (): Record<string, number> => { try { const j = JSON.parse(store?.get(DONE) ?? "{}") as unknown; return j && typeof j === "object" ? (j as Record<string, number>) : {}; } catch { return {}; } };
  return {
    /** The change of this project that was last put in a backup (0: never). */
    at(id: string): number { return read()[id] ?? 0; },
    mark(items: readonly { id: string; changedAt: number }[]): void { const m = read(); for (const i of items) m[i.id] = Math.max(m[i.id] ?? 0, i.changedAt); try { store?.set(DONE, JSON.stringify(m)); } catch { /* (no storage) */ } },
    get auto(): AutoBackup { const v = store?.get(AUTO); return v === "allowed" || v === "declined" ? v : null; },
    set auto(v: AutoBackup) { try { store?.set(AUTO, v ?? ""); } catch { /* (no storage) */ } },
  };
}
