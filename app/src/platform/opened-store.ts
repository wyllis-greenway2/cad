// Where the kept results of opened projects are (`interaction/kept.ts`): the browser's IndexedDB. Only bytes go in and out; what they mean is not known here, so a server or a file could hold the same bytes.
// At most `limit` bytes, the oldest dropped first; one result for each project; those of another build of the app are dropped when one is written; a deleted project's goes with it. Every call that fails (no
// store, storage full or refused) is as if nothing had been kept.
export interface OpenedStore {
  get(key: string): Promise<Uint8Array | null>;
  put(keys: readonly string[], project: string, stamp: string, bytes: Uint8Array): Promise<void>;
  drop(key: string): Promise<void>;
  removeProject(project: string): Promise<void>;
  clear(): Promise<void>;
}
export interface OpenedEntry { id: string; keys: string[]; project: string; stamp: string; at: number; bytes: number }

const OPENED_LIMIT = 200 * 1024 * 1024;

/** Which entries go when `next` comes in (pure, so it can be tried without a browser). */
export function toDrop(entries: readonly OpenedEntry[], next: OpenedEntry, limit: number): string[] {
  const out = new Set(entries.filter((e) => e.stamp !== next.stamp || e.project === next.project || e.keys.some((k) => next.keys.includes(k))).map((e) => e.id));
  let total = next.bytes;
  for (const e of entries.filter((x) => !out.has(x.id)).sort((a, b) => b.at - a.at)) { total += e.bytes; if (total > limit) out.add(e.id); }
  return [...out];
}

const DB = "cad-opened", LIST = "entries", DATA = "data";
const request = <T,>(r: IDBRequest<T>): Promise<T> => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = (tx: IDBTransaction): Promise<void> => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });

export function openOpenedStore(limit = OPENED_LIMIT): OpenedStore | null {
  if (typeof indexedDB === "undefined") return null;
  let db: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => db ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(LIST, { keyPath: "id" }); r.result.createObjectStore(DATA); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { db = null; rej(r.error); };
  });
  const list = async (): Promise<OpenedEntry[]> => request((await open()).transaction(LIST, "readonly").objectStore(LIST).getAll() as IDBRequest<OpenedEntry[]>);
  const remove = async (ids: readonly string[]): Promise<void> => {
    if (!ids.length) return;
    const tx = (await open()).transaction([LIST, DATA], "readwrite");
    for (const id of ids) { tx.objectStore(LIST).delete(id); tx.objectStore(DATA).delete(id); }
    await done(tx);
  };
  const quietly = async (f: () => Promise<void>): Promise<void> => { try { await f(); } catch { /* the store is a help, not a need */ } };
  return {
    async get(key) {
      try {
        const found = (await list()).find((e) => e.keys.includes(key));
        if (!found) return null;
        const data = await request((await open()).transaction(DATA, "readonly").objectStore(DATA).get(found.id) as IDBRequest<unknown>);
        return data instanceof Uint8Array ? data : null;
      } catch { return null; }
    },
    put: (keys, project, stamp, bytes) => quietly(async () => {
      if (!keys.length || bytes.length > limit) return;
      const next: OpenedEntry = { id: keys[0]!, keys: [...keys], project, stamp, at: Date.now(), bytes: bytes.length };
      await remove(toDrop(await list(), next, limit));
      const tx = (await open()).transaction([LIST, DATA], "readwrite");
      tx.objectStore(LIST).put(next);
      tx.objectStore(DATA).put(bytes, next.id);
      await done(tx);
    }),
    drop: (key) => quietly(async () => remove((await list()).filter((e) => e.keys.includes(key)).map((e) => e.id))),
    removeProject: (project) => quietly(async () => remove((await list()).filter((e) => e.project === project).map((e) => e.id))),
    clear: () => quietly(async () => { const tx = (await open()).transaction([LIST, DATA], "readwrite"); tx.objectStore(LIST).clear(); tx.objectStore(DATA).clear(); await done(tx); }),
  };
}
