// Which of the kernel's ways of making a thing worked, kept across reloads (`dec_hollow_ways_first`, `dec_speed_audit_fixes`): a hollow's first way can take twenty seconds to fail on a body, and was tried again on every
// reload. Only the order the ways are tried in is remembered: each is still checked as before, so a remembered way that no longer works falls through to the rest. The kernel's thread reads and writes it.
const DB = "cad-kernel-ways";
const STORE = "ways";
const KEY = "won";

const open = (): Promise<IDBDatabase> => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});

/** What was kept, or nothing where the browser keeps nothing. */
export async function loadWays(): Promise<[string, string][]> {
  try {
    if (typeof indexedDB === "undefined") return [];
    const db = await open();
    const r = db.transaction(STORE, "readonly").objectStore(STORE).get(KEY);
    const found = await new Promise<unknown>((res) => { r.onsuccess = () => res(r.result); r.onerror = () => res(undefined); });
    db.close();
    return Array.isArray(found) ? found.filter((e): e is [string, string] => Array.isArray(e) && typeof e[0] === "string" && typeof e[1] === "string") : [];
  } catch { return []; }
}

export async function saveWays(ways: readonly [string, string][]): Promise<void> {
  try {
    if (typeof indexedDB === "undefined") return;
    const db = await open();
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(ways, KEY);
    await new Promise<void>((res) => { tx.oncomplete = () => res(); tx.onerror = () => res(); tx.onabort = () => res(); });
    db.close();
  } catch { /* the store is a help, not a need */ }
}
