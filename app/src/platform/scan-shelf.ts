// "Your scans" (`dec_scan_reopen`): every scan that made a part, kept in this browser apart from any project, so it can be taken into another one.
// IndexedDB: a scan holds its pictures, too much for localStorage. Where the browser keeps nothing the list is simply empty.
import type { ShelfScan } from "../shared/scanshelf.ts";

const DB = "cad.scans";
const STORE = "scans";


const open = (): Promise<IDBDatabase> => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: "id" }); };
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});

async function inStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    if (typeof indexedDB === "undefined") return null;
    const db = await open(), tx = db.transaction(STORE, mode), request = work(tx.objectStore(STORE));
    const got = await new Promise<T | null>((res) => { tx.oncomplete = () => res(request.result); tx.onerror = () => res(null); tx.onabort = () => res(null); });
    db.close();
    return got;
  } catch { return null; }
}

/** The newest first. */
export const listScans = async (): Promise<ShelfScan[]> => ((await inStore("readonly", (s) => s.getAll() as IDBRequest<ShelfScan[]>)) ?? []).sort((a, b) => b.at - a.at);
/** Added, or put in place of the one with the same id. */
export const keepScan = async (scan: ShelfScan): Promise<void> => { await inStore("readwrite", (s) => s.put(scan)); };
export const dropScan = async (id: string): Promise<void> => { await inStore("readwrite", (s) => s.delete(id)); };

/** A small picture of a picture, for the list. */
export function thumbOf(picture: HTMLCanvasElement): string {
  const k = Math.min(1, 240 / Math.max(picture.width, picture.height)), small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(picture.width * k)); small.height = Math.max(1, Math.round(picture.height * k));
  small.getContext("2d")!.drawImage(picture, 0, 0, small.width, small.height);
  return small.toDataURL("image/jpeg", 0.8);
}
