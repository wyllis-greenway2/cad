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

/** The kept project without the step that the page stopped on: the command that put the step in is taken out whole, a batch with everything done with it (the sketches a move carries, a mate's record, the faces pushed together: as one
 *  Ctrl+Z takes it back), and so is every later command, or part of a batch, that changes the step; from the file's list and the project's, with the cursor, the `order` and the `failed` places of that list. The text as it was when the step
 *  cannot be found. The mark is the kernel's operation, `x_<step>`, with `.<k>` or `_…` after it for a further body or a copy of the same step.
 *  A gear or planetary command puts its steps in too (`stepIds`): it is taken out with what works on its gears and their drawn parts. A mark that is a gear join (`j_x_…`, kept by a page before it marked the step) names no step: the newest step a gear or planetary command made is the one left out. */
export function withoutStep(text: string, opId: string): { text: string; step: string | null } {
  const marked = /^x_([A-Za-z]+_\d+[A-Za-z0-9]*)/.exec(opId)?.[1] ?? null;
  if (!marked && !opId.startsWith("j_")) return { text, step: null };
  interface Holder { commands?: unknown[]; cursor?: number; order?: unknown; failed?: unknown }
  type Made = { type?: string; id?: string; a?: string; b?: string; step?: { id?: string }; commands?: unknown[]; ids?: unknown; before?: unknown; stepIds?: Record<string, string> };
  const inside = (c: unknown): Made[] => { const o = c as Made; return o.type === "batch" && Array.isArray(o.commands) ? o.commands.flatMap(inside) : [o]; };
  const byGear = (o: Made): string[] => (o.type === "gear" || o.type === "setGear" || o.type === "planetary" || o.type === "setPlanetary" ? Object.values(o.stepIds ?? {}) : []);
  const stepsOf = (o: Made): string[] => (o.type === "addStep" ? (o.step?.id ? [o.step.id] : []) : byGear(o));
  try {
    const j = JSON.parse(text) as Holder & { project?: Holder };
    const holders = [j, ...(j.project ? [j.project] : [])];
    let step = marked;
    for (const h of holders) {
      if (step || !Array.isArray(h.commands)) continue;
      step = h.commands.slice(0, typeof h.cursor === "number" ? h.cursor : h.commands.length).flatMap(inside).flatMap(byGear).at(-1) ?? null;
    }
    if (!step) return { text, step: null };
    let found = false;
    // what goes: the steps the commands taken out put in, the gears and sets they made, and the links between those gears
    const deadSteps = new Set<string>([step]), gears: string[] = [], deadLinks = new Set<string>();
    const puts = (c: unknown): boolean => inside(c).some((o) => stepsOf(o).includes(step!));
    for (const h of holders) for (const c of h.commands ?? []) {
      if (!puts(c)) continue;
      for (const o of inside(c)) {
        for (const id of stepsOf(o)) deadSteps.add(id);
        if ((o.type === "gear" || o.type === "planetary") && o.id) gears.push(o.type === "planetary" ? `${o.id}(?:s|r|p\\d+)?` : o.id);
      }
    }
    const gearName = gears.length ? new RegExp(`^(?:${gears.join("|")})$`) : null, gearPart = gears.length ? new RegExp(`"d/(?:${gears.join("|")})\\.`) : null;
    const dead = (name: string | undefined): boolean => !!name && !!gearName?.test(name);
    /** The command without what changes the step, or null when nothing of it is left. */
    const without = (c: unknown): unknown => {
      const o = c as Made;
      if (o.type === "batch" && Array.isArray(o.commands)) {
        const left = o.commands.map(without).filter((x) => x !== null);
        return left.length ? { ...o, commands: left } : null;
      }
      // (a move of steps in History that names it would be refused: the others are still moved, unless they were put before this one)
      if (o.type === "moveSteps" && Array.isArray(o.ids)) {
        const ids = (o.ids as string[]).filter((x) => !deadSteps.has(x)), before = typeof o.before === "string" && deadSteps.has(o.before);
        return ids.length === o.ids.length && !before ? c : ids.length && !before ? { ...o, ids } : null;
      }
      if (o.id && deadSteps.has(o.id)) return null;
      if ((o.type === "setGear" || o.type === "deleteGear" || o.type === "setPlanetary" || o.type === "deletePlanetary") && dead(o.id)) return null;
      if (o.type === "couple" && (dead(o.a) || dead(o.b))) { if (o.id) deadLinks.add(o.id); return null; }
      if ((o.type === "setCoupling" || o.type === "deleteCoupling") && o.id && deadLinks.has(o.id)) return null;
      if (!gearPart?.test(JSON.stringify(c))) return c;
      if (o.type === "addStep" && o.step?.id) deadSteps.add(o.step.id); // (a step the person made from the gear's outline goes with it: a later change of that step goes too, or the file would not replay)
      return null;
    };
    const cut = (holder: Holder): void => {
      if (!Array.isArray(holder.commands)) return;
      const made = holder.commands.map((c) => { if (!puts(c)) return without(c); found = true; return null; });
      /** where each command that stays stood in the list */
      const kept = made.flatMap((c, i) => (c === null ? [] : [i]));
      holder.commands = kept.map((i) => made[i]);
      if (typeof holder.cursor === "number") { const cursor = holder.cursor; holder.cursor = kept.filter((i) => i < cursor).length; }
      if (Array.isArray(holder.order)) { const order = holder.order as unknown[]; holder.order = kept.map((i) => order[i]); }
      if (Array.isArray(holder.failed)) { const failed = new Set(holder.failed as unknown[]); holder.failed = kept.flatMap((i, now) => (failed.has(i) ? [now] : [])); }
    };
    holders.forEach(cut);
    return found ? { text: JSON.stringify(j), step } : { text, step: null };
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
