// Saving on every edit (`dec_save_on_every_edit`): the project the page is working on is written to the browser's store a moment after each change, and to the server's when there is one, with what has not
// reached the server kept (and sent again) while the connection is lost. Opening another project never replaces this one: it was written before the page left it.
import type { ProjectMeta, ProjectStore } from "./store.ts";

export type SaveKind = "none" | "saved" | "saving" | "waiting" | "unsaved";
/** What the page shows: `saved` (here, and on the server when there is one), `saving`, `waiting` (written here, not yet confirmed by the server: `pending` projects), `unsaved` (the browser has no store: nothing is kept), `none` (nothing to keep yet). */
export interface SaveStatus { kind: SaveKind; pending: number }

export interface ProjectsOptions {
  local: ProjectStore | null;
  remote?: ProjectStore | null;
  now?: () => number;
  newId?: () => string;
  /** a run of changes is one write; not longer than this after the last (a drag changes the history once, when it is let go) */
  delayMs?: number;
  later?: (f: () => void, ms: number) => unknown;
  cancel?: (h: unknown) => void;
  /** said when something happened that the person is to know (a conflict kept both versions) */
  notice?: (message: string) => void;
}

const stamp = (t: number): string => { const d = new Date(t); const p = (n: number) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };

export function createProjects(o: ProjectsOptions) {
  const now = o.now ?? Date.now, delay = o.delayMs ?? 300;
  const newId = o.newId ?? (() => `p_${now().toString(36)}${Math.random().toString(36).slice(2, 8)}`);
  const later = o.later ?? ((f, ms) => setTimeout(f, ms)), cancel = o.cancel ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  const { local, remote = null } = o;
  let id = newId(), name = `Project ${stamp(now())}`;
  let want: { text: () => string; steps: number } | null = null; // (a change not yet written here)
  let timer: unknown = null, writing = 0;
  const seq = new Map<string, number>(); // (local writes made of each project: a push of an older one does not clear `pending`)
  const remoteRev = new Map<string, number>(); // (the revision the server last confirmed, by project)
  const pendingIds = new Set<string>();
  let pushing = false, again = false, offline = false, retryTimer: unknown = null, retryMs = 2000;
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((f) => f());

  const status = (): SaveStatus => {
    if (!local || failed) return { kind: want || failed || (writing === 0 && lastSteps > 0) ? "unsaved" : "none", pending: 0 }; // (no store, or the browser refused the last write: the work is not kept, `in_2730`)
    if (want || writing > 0) return { kind: "saving", pending: pendingIds.size };
    if (remote && pendingIds.size > 0) return { kind: offline ? "waiting" : "saving", pending: pendingIds.size };
    return { kind: wrote ? "saved" : "none", pending: 0 };
  };
  let wrote = false, lastSteps = 0, failed = false;

  async function writeLocal(): Promise<void> {
    const w = want; want = null; timer = null;
    if (!w || !local) return;
    const text = w.text(), pid = id, pname = name; // (taken now: `begin` may move on to another project while the write is under way)
    writing++; changed();
    try {
      const pending = !!remote;
      const rr = remoteRev.get(pid);
      const r = await local.put(pid, text, { name: pname, steps: w.steps, ...(rr !== undefined ? { remoteRev: rr } : {}), ...(pending ? { pending: true } : {}) });
      failed = !r.ok;
      if (r.ok) { wrote = true; seq.set(pid, (seq.get(pid) ?? 0) + 1); if (pending) pendingIds.add(pid); }
      else o.notice?.(`this project could not be kept in the browser: ${r.error}`);
    } finally { writing--; changed(); }
    if (remote && pendingIds.size) void push();
  }

  /** Send every project the server has not seen. One at a time; a change made meanwhile is sent after. */
  async function push(): Promise<void> {
    if (!remote || !local) return;
    if (pushing) { again = true; return; }
    pushing = true;
    try {
      do {
        again = false;
        for (const pid of [...pendingIds]) {
          const rec = await local.get(pid);
          if (!rec) { pendingIds.delete(pid); continue; }
          const at = seq.get(pid) ?? 0;
          const base = remoteRev.get(pid) ?? rec.meta.remoteRev;
          const r = await remote.put(pid, rec.text, { name: rec.meta.name, steps: rec.meta.steps, ...(base !== undefined ? { baseRev: base } : {}), at: rec.meta.changedAt });
          if (r.ok) {
            offline = false; retryMs = 2000; remoteRev.set(pid, r.meta.rev);
            if ((seq.get(pid) ?? 0) === at) { await local.put(pid, rec.text, { name: rec.meta.name, steps: rec.meta.steps, remoteRev: r.meta.rev, at: rec.meta.changedAt }); pendingIds.delete(pid); }
            else again = true;
          } else if (r.kind === "conflict") await keepBoth(pid, rec);
          else { offline = true; scheduleRetry(); return; }
          changed();
        }
      } while (again);
    } finally { pushing = false; changed(); }
  }

  /** The server's project moved while this device had edits it had not seen: the server's stays as the project, this device's becomes a copy of its own; nothing is lost and the person says which to go on with. */
  async function keepBoth(pid: string, mine: { meta: ProjectMeta; text: string }): Promise<void> {
    const head = await remote!.get(pid);
    if (!head) { remoteRev.delete(pid); return; } // (it is gone from the server: sent again as new)
    const copyId = newId(), copyName = `${mine.meta.name} (this device, ${stamp(mine.meta.changedAt)})`;
    await local!.put(pid, head.text, { name: head.meta.name, steps: head.meta.steps, remoteRev: head.meta.rev, at: head.meta.changedAt });
    remoteRev.set(pid, head.meta.rev); pendingIds.delete(pid);
    await local!.put(copyId, mine.text, { name: copyName, steps: mine.meta.steps, pending: true, at: mine.meta.changedAt });
    pendingIds.add(copyId); seq.set(copyId, 1);
    if (pid === id) { id = copyId; name = copyName; } // (the page goes on showing this device's work, now under the copy's name)
    o.notice?.(`“${mine.meta.name}” was changed elsewhere meanwhile: both versions are kept, yours as “${copyName}”`);
    again = true;
  }

  function scheduleRetry(): void {
    if (retryTimer !== null) return;
    retryTimer = later(() => { retryTimer = null; void push(); }, retryMs);
    retryMs = Math.min(retryMs * 2, 60000);
  }

  function flushNow(): Promise<void> { if (timer !== null) cancel(timer); return writeLocal(); }
  return {
    get id() { return id; },
    get name() { return name; },
    /** The name a project gets when the person has given none: "Project" and the time it was begun. */
    freshName: (): string => `Project ${stamp(now())}`,
    /** Whether the name is one the program gave ("Project" and a time): not a name to put on a file or to show as the person's own (`in_2689`, `f360-export-names`). */
    get unnamed() { return /^Project \d{4}-\d\d-\d\d \d\d:\d\d$/.test(name); },
    /** The project open now is called `next` from here on (`in_2689`, `print-projects-cannot-be-named`). The store's row takes the name at the next write: the page calls `edit` after this. */
    rename(next: string): void { const n = next.trim(); if (!n || n === name) return; name = n; changed(); },
    status,
    /** called when the status changes */
    onChange(f: () => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; },
    /** The project has changed (`text` is asked for when it is written, not now). An empty one is not kept. */
    edit(text: () => string, steps: number): void {
      lastSteps = steps;
      if (steps === 0 && !wrote) return;
      want = { text, steps };
      if (timer !== null) cancel(timer);
      timer = later(() => void writeLocal(), delay);
      changed();
    },
    /** Write what waits, now (the page is leaving this project or being closed). The write is begun at once; the promise is when it is done. */
    flush: flushNow,
    /** The page goes on to another project (a file opened, a project chosen, one restored): this one is written first, from what the page still holds, and the next change is the new one's. `id` given: that project, already in the store. */
    begin(next: { id?: string; name: string }): Promise<void> {
      const done = flushNow();
      id = next.id ?? newId(); name = next.name; wrote = !!next.id; lastSteps = 0; want = null;
      changed();
      return done;
    },
    /** Everything the server has not seen is sent now (the connection is back, the page was opened). Projects kept with a change the server has not seen are found in the store. */
    async resume(): Promise<void> {
      if (!remote || !local) return;
      for (const m of await local.list()) { if (m.pending) pendingIds.add(m.id); if (m.remoteRev !== undefined) remoteRev.set(m.id, m.remoteRev); }
      if (retryTimer !== null) { cancel(retryTimer); retryTimer = null; }
      retryMs = 2000;
      await push();
    },
    async list(): Promise<ProjectMeta[]> { return local ? (await local.list()).sort((a, b) => b.changedAt - a.changedAt) : []; },
    async load(pid: string): Promise<{ meta: ProjectMeta; text: string } | null> { return local ? local.get(pid) : null; },
    async remove(pid: string): Promise<void> { pendingIds.delete(pid); await local?.remove(pid); changed(); },
    /** Whether leaving the page now could lose something: a change not yet written, or one the browser could not keep. */
    unsafe(): boolean { const k = status().kind; return k === "saving" || k === "unsaved" || (k === "waiting"); },
  };
}
