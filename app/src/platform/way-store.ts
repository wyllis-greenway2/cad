// Which of the kernel's ways of making a thing worked, kept across reloads (`dec_hollow_ways_first`, `dec_speed_audit_fixes`): a hollow's first way can take twenty seconds to fail on a body, and was tried again on every
// reload. A way is kept for one exact piece of work and only when the usual order found it, so what is made is what a fresh start makes; each way is still checked, so one that no longer works falls through to the
// rest. What another build of the kernel found is not used. The kernel's thread reads and writes it; clearing the cache empties it.
const DB = "cad-kernel-ways";
const STORE = "ways";
const KEY = "won";

const open = (): Promise<IDBDatabase> => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});

// (`__KERNEL__` is the stamp of the kernel's code, `vite.config.ts`)
const stamp = (): string => (typeof __KERNEL__ === "string" ? __KERNEL__ : "unstamped");
const read = (found: unknown): [string, string][] => {
  const kept = found as { stamp?: unknown; ways?: unknown } | undefined;
  return kept?.stamp === stamp() && Array.isArray(kept.ways) ? kept.ways.filter((e): e is [string, string] => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "string") : [];
};
const done = (tx: IDBTransaction): Promise<void> => new Promise((res) => { tx.oncomplete = () => res(); tx.onerror = () => res(); tx.onabort = () => res(); });

/** What was kept, or nothing where the browser keeps nothing. */
export async function loadWays(): Promise<[string, string][]> {
  try {
    if (typeof indexedDB === "undefined") return [];
    const db = await open();
    const r = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
    const found = await new Promise<unknown>((res) => { r.onsuccess = () => res(r.result); r.onerror = () => res(undefined); });
    db.close();
    return read(found);
  } catch { return []; }
}

/** Adds what was found to what is kept (one transaction, so two tabs do not drop each other's); the newest 200. */
export async function addWays(found: readonly [string, string][]): Promise<void> {
  try {
    if (typeof indexedDB === "undefined") return;
    const db = await open();
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const r = store.get(KEY);
    r.onsuccess = () => store.put({ stamp: stamp(), ways: [...new Map([...read(r.result), ...found])].slice(-200) }, KEY);
    await done(tx);
    db.close();
  } catch { /* the store is a help, not a need */ }
}

export async function clearWays(): Promise<void> {
  try {
    if (typeof indexedDB === "undefined") return;
    const db = await open();
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    await done(tx);
    db.close();
  } catch { /* nothing to clear */ }
}
