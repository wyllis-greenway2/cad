// Where a person's projects are kept (`dec_save_on_every_edit`, `dec_server_is_home`): one id per project behind four calls, so the browser's store and a server's are the same thing to the page.
// The browser's (IndexedDB) is built; a server's is a client of the same four calls, with `baseRev` as the check that nobody else changed the project meanwhile.

/** What is known of a project without its text. `rev` counts the changes the store has taken. `remoteRev` and `pending` are only kept by the browser's store: the revision the server last confirmed, and whether there is a change it has not seen. */
export interface ProjectMeta { id: string; name: string; rev: number; changedAt: number; steps: number; remoteRev?: number; pending?: boolean }
/** `baseRev`: the revision this change is made on, for a store that has to check it (a server); a store that is the first home ignores it. */
export interface PutInfo { name: string; steps: number; baseRev?: number; remoteRev?: number; pending?: boolean; at?: number }
export type PutResult =
  | { ok: true; meta: ProjectMeta }
  | { ok: false; kind: "offline" | "conflict" | "refused"; error: string };
export interface ProjectStore {
  list(): Promise<ProjectMeta[]>;
  get(id: string): Promise<{ meta: ProjectMeta; text: string } | null>;
  put(id: string, text: string, info: PutInfo): Promise<PutResult>;
  remove(id: string): Promise<void>;
}

const DB = "cad-projects", STORE = "projects";
/** The browser's store (IndexedDB); null where the browser has none. */
export function openBrowserStore(): ProjectStore | null {
  if (typeof indexedDB === "undefined") return null;
  let db: Promise<IDBDatabase> | null = null;
  const open = (): Promise<IDBDatabase> => db ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore(STORE, { keyPath: "id" }); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => { db = null; rej(r.error); };
  });
  type Row = ProjectMeta & { text: string };
  const run = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const tx = (await open()).transaction(STORE, mode);
    const req = f(tx.objectStore(STORE));
    return new Promise<T>((res, rej) => { tx.oncomplete = () => res(req.result); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
  };
  const metaOf = ({ text: _t, ...meta }: Row): ProjectMeta => meta;
  return {
    async list() { return (await run<Row[]>("readonly", (s) => s.getAll())).map(metaOf); },
    async get(id) { const r = await run<Row | undefined>("readonly", (s) => s.get(id)); return r ? { meta: metaOf(r), text: r.text } : null; },
    async put(id, text, info): Promise<PutResult> {
      try {
        const was = await run<Row | undefined>("readonly", (s) => s.get(id));
        const row: Row = { id, name: info.name, rev: (was?.rev ?? 0) + 1, changedAt: info.at ?? Date.now(), steps: info.steps, ...(info.remoteRev !== undefined ? { remoteRev: info.remoteRev } : {}), ...(info.pending ? { pending: true } : {}), text };
        await run("readwrite", (s) => s.put(row));
        return { ok: true, meta: metaOf(row) };
      } catch (e) { return { ok: false, kind: "refused", error: e instanceof Error ? e.message || e.name : String(e) }; } // (a full store's error has no message, only its name: `in_4148`)
    },
    async remove(id) { try { await run("readwrite", (s) => s.delete(id)); } catch { /* (nothing to take away) */ } },
  };
}
