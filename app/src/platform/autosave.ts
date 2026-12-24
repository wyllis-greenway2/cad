// A copy of the project kept in the browser as it is worked (`in_997`, `q_limits_and_failures`): a page that crashes (the kernel's memory above 4 GB killed the tab after 46 s) or is closed by mistake lost everything not saved to a file.
// Two places: the copy of this session (written a moment after each change) and the copy of the session before it (found when the page was opened, kept until another session has something of its own to put there): so a crash, then a
// reload that is only looked at, then another reload, still has the work. A copy that does not fit in the browser's storage is not kept and the person is told once.
import type { Result } from "../shared/result.ts";

/** `stoppedOn`: the page was working a step out in its own thread when it stopped (frozen and closed, or killed): the id of the operation it was on (`dec_frozen_page_recovery`). */
/** `project`: which project of the store the copy is of and what it was called, so the offer can name it and a restore goes back into it, not into a second one (`in_2689`, `onshape-reload-empties-tab-no-document-identity`). `tab`: the page that wrote it (`onshape-second-tab-offers-restore-of-live-session`). */
export interface KeptCopy { text: string; savedAt: number; steps: number; stoppedOn?: string; project?: { id: string; name: string }; tab?: string }
interface Store { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
const NOW_KEY = "cad.autosave", PREV_KEY = "cad.autosave.prev", BUSY_KEY = "cad.autosave.busy";

const read = (s: Store, key: string): KeptCopy | null => {
  try {
    const raw = s.getItem(key);
    if (!raw) return null;
    const j = JSON.parse(raw) as Partial<KeptCopy>;
    return typeof j.text === "string" && typeof j.savedAt === "number" && typeof j.steps === "number" ? { text: j.text, savedAt: j.savedAt, steps: j.steps, ...(typeof j.stoppedOn === "string" ? { stoppedOn: j.stoppedOn } : {}), ...(j.project && typeof j.project.id === "string" && typeof j.project.name === "string" ? { project: { id: j.project.id, name: j.project.name } } : {}), ...(typeof j.tab === "string" ? { tab: j.tab } : {}) } : null;
  } catch { return null; }
};

export function createAutosave(store: Store | null, opts: { delayMs?: number; now?: () => number; later?: (f: () => void, ms: number) => unknown; cancel?: (h: unknown) => void; /** this page's own mark, written with each copy */ tab?: string; /** the copy found is not taken as "the session before" until `takeOver` is called: the page first finds out whether the page that wrote it is still open */ hold?: boolean } = {}) {
  const delay = opts.delayMs ?? 1500, now = opts.now ?? Date.now;
  const later = opts.later ?? ((f, ms) => setTimeout(f, ms)), cancel = opts.cancel ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  // the copy of the session before this one moves to its own place when there is something in it
  // (a busy mark that is still there means the page stopped while it was working a step out: the copy keeps which one, so a restore can leave that step out)
  let taken = false;
  const takeOver = (): void => {
    if (taken || !store) return;
    taken = true;
    const before = read(store, NOW_KEY);
    let busy: string | null = null; try { busy = store.getItem(BUSY_KEY); } catch { /* (no storage) */ }
    if (before && before.steps > 0) { try { store.setItem(PREV_KEY, JSON.stringify(busy ? { ...before, stoppedOn: busy } : before)); } catch { /* (full: the old one stays) */ } }
    else if (busy) { const old = read(store, PREV_KEY); if (old) { try { store.setItem(PREV_KEY, JSON.stringify({ ...old, stoppedOn: busy })); } catch { /* (full) */ } } }
    try { store.removeItem(NOW_KEY); store.removeItem(BUSY_KEY); } catch { /* (no storage) */ }
  };
  if (!opts.hold) takeOver();
  let pending: { text: () => string; steps: number; project?: { id: string; name: string } } | null = null;
  let timer: unknown = null;
  let full = false;
  const write = (): Result<true> => {
    const p = pending; pending = null; timer = null;
    if (!store || !p || p.steps === 0) return { ok: true, value: true };
    try { store.setItem(NOW_KEY, JSON.stringify({ text: p.text(), savedAt: now(), steps: p.steps, ...(p.project ? { project: p.project } : {}), ...(opts.tab ? { tab: opts.tab } : {}) } satisfies KeptCopy)); full = false; return { ok: true, value: true }; }
    catch (e) { const first = !full; full = true; return { ok: false, error: first ? "this project is too big to keep a copy of in the browser: save it to a file" : "" }; }
  };
  return {
    /** The project as it is, to be kept a moment from now (`text` is asked for then, not now: a long project takes a few milliseconds to write down). Says what went wrong, once. */
    remember(text: () => string, steps: number, tell: (why: string) => void = () => {}, project?: { id: string; name: string }): void {
      pending = { text, steps, ...(project ? { project } : {}) };
      if (timer !== null) cancel(timer);
      timer = later(() => { const r = write(); if (!r.ok && r.error) tell(r.error); }, delay);
    },
    /** The page is about to work a step out on its own thread, which cannot be stopped from inside it: what waits is written now, and the step is marked, so a page that never comes back is restored without it. */
    busy(op: string): void { if (timer !== null) cancel(timer); if (pending) write(); try { store?.setItem(BUSY_KEY, op); } catch { /* (no storage) */ } },
    /** The step was worked out. */
    idle(): void { try { store?.removeItem(BUSY_KEY); } catch { /* (no storage) */ } },
    /** Write what is waiting at once (the page is being closed or hidden). */
    flush(): void { if (timer !== null) cancel(timer); if (pending) write(); },
    /** With `hold`: which page wrote the copy that is there now (null: none, or one from before pages were marked). A page that finds another page's mark asks whether that page is still open before it takes the copy over. */
    owner: (): string | null => { try { return store && !store.getItem(BUSY_KEY) ? read(store, NOW_KEY)?.tab ?? null : null; } catch { return null; } }, // (a busy mark: that page is in the middle of a step on its own thread and may never come back, so its copy is taken over as before, `dec_frozen_page_recovery`)
    /** With `hold`: the copy that is there is the session before this one's (the page that wrote it is gone): it moves to its own place, as it does at once without `hold`. Once. */
    takeOver,
    /** What the session before this one had when the page was opened, if it had anything. */
    previous: (): KeptCopy | null => (store ? read(store, PREV_KEY) : null),
    /** The project was saved to a file: the copy kept for a crash is no longer the only one, so nothing is offered back for it at the next start unless more is done after it (`files-02`). */
    saved(): void { if (timer !== null) cancel(timer); timer = null; pending = null; try { store?.removeItem(NOW_KEY); } catch { /* (no storage) */ } },
    /** The project was deleted on purpose: no copy kept of it, this session's or the one before's, is offered back. (A new project with nothing in it does not write over the copy of the one worked in before it.) */
    forget(projectId: string): void { if (!store) return; try { for (const k of [NOW_KEY, PREV_KEY]) if (read(store, k)?.project?.id === projectId) store.removeItem(k); } catch { /* (no storage) */ } },
    forgetPrevious(): void { try { store?.removeItem(PREV_KEY); } catch { /* (no storage) */ } },
  };
}

/** The kept project without the step that the page stopped on: its commands (and the ones that change it) are taken out of the file's list and of the project's, and the cursor is moved back by the ones taken out before it. The text as it was when the step cannot be found. */
export function withoutStep(text: string, opId: string): { text: string; step: string | null } {
  const step = /^x_([A-Za-z]+_\d+)/.exec(opId)?.[1] ?? null;
  if (!step) return { text, step: null };
  try {
    const j = JSON.parse(text) as { commands?: unknown[]; cursor?: number; project?: { commands?: unknown[]; cursor?: number } };
    const mine = (c: unknown): boolean => { const o = c as { type?: string; id?: string; step?: { id?: string } }; return (o.type === "addStep" && o.step?.id === step) || o.id === step; };
    const cut = (holder: { commands?: unknown[]; cursor?: number }): number => {
      if (!Array.isArray(holder.commands)) return 0;
      const cursor = typeof holder.cursor === "number" ? holder.cursor : holder.commands.length;
      const gone = holder.commands.slice(0, cursor).filter(mine).length;
      holder.commands = holder.commands.filter((c) => !mine(c));
      if (typeof holder.cursor === "number") holder.cursor = cursor - gone;
      return gone;
    };
    const n = cut(j) + (j.project ? cut(j.project) : 0);
    return n ? { text: JSON.stringify(j), step } : { text, step: null };
  } catch { return { text, step: null }; }
}

// A page that is open holds a lock of its own name for as long as it lives (the browser lets it go when the page is closed or reloaded): another page of the same address can ask whether the page that wrote the kept copy is still there,
// and then neither takes the copy away from it nor offers it back as "your last session" (`in_2689`, `onshape-second-tab-offers-restore-of-live-session`). A browser without locks answers no: as it was.
interface LockList { held?: { name?: string }[] }
interface Locks { request(name: string, f: () => Promise<unknown>): Promise<unknown>; query(): Promise<LockList> }
const locks = (): Locks | null => (typeof navigator !== "undefined" ? (navigator as unknown as { locks?: Locks }).locks ?? null : null);
const lockName = (tab: string): string => `cad.tab.${tab}`;
/** This page is open, under `tab`, until it is closed. */
export function holdTab(tab: string): void { try { void locks()?.request(lockName(tab), () => new Promise<never>(() => {})).catch(() => {}); } catch { /* (no locks here) */ } }
/** Whether the page that calls itself `tab` is still open. */
export async function tabOpen(tab: string): Promise<boolean> { try { const l = locks(); return l ? ((await l.query()).held ?? []).some((h) => h.name === lockName(tab)) : false; } catch { return false; } }
