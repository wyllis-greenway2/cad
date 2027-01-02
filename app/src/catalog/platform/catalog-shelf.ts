// The catalogue's pictures, kept in this browser (`dec_picture_catalogue`). IndexedDB: pictures are too much for localStorage. Where the browser keeps
// nothing the list is simply empty.
import type { Item } from "../shared/item.ts";

const DB = "cad.catalogue";
const STORE = "items";

const open = (): Promise<IDBDatabase> => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: "id" }); };
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});

/** Null: the browser did not do it. */
async function inStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<{ got: T } | null> {
  try {
    const db = await open(), tx = db.transaction(STORE, mode), request = work(tx.objectStore(STORE));
    const done = await new Promise<boolean>((res) => { tx.oncomplete = () => res(true); tx.onerror = () => res(false); tx.onabort = () => res(false); });
    db.close();
    return done ? { got: request.result } : null;
  } catch { return null; }
}

/** The newest first. */
export const listItems = async (): Promise<Item[]> => ((await inStore("readonly", (s) => s.getAll() as IDBRequest<Item[]>))?.got ?? []).sort((a, b) => b.at - a.at);
/** False: not kept. */
export const keepItem = async (item: Item): Promise<boolean> => !!(await inStore("readwrite", (s) => s.put(item)));
export const dropItem = async (id: string): Promise<void> => { await inStore("readwrite", (s) => s.delete(id)); };
