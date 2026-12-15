// The kept outbox of usage events (`dec_feedback_and_friction`, `in_2794`): the events of every visit are kept in the browser's storage until a server takes them, so a reload or a closed tab does not lose what was collected,
// and the patterns that cross visits are still in what is sent later. Capped in number and age (the 90 days of retention, `in_2784`); the oldest go first. Pure: the storage and the clock are given. Nothing is sent from here:
// `platform/usage-send.ts` takes batches from it and says which were taken (`ack`).
import type { Stamped } from "./usage.ts";

/** The events of one visit: `startedAt` is the clock time the visit began, ms, and each event's `t` is counted from it. */
export interface Segment { session: string; startedAt: number; events: Stamped[] }
export const OUTBOX_MAX_EVENTS = 3000;
export const OUTBOX_MAX_AGE_MS = 90 * 24 * 3600 * 1000;

export interface Outbox {
  add(session: string, startedAt: number, e: Stamped): void;
  size(): number;
  segments(): Segment[];
  /** The oldest `max` events, as segments, and how many there are: they stay until `ack`. */
  take(max: number): { batches: Segment[]; count: number };
  /** The first `count` events (those a `take` gave) are sent: they are taken out. */
  ack(count: number): void;
  clear(): void;
  /** Write to the storage now (the page is closing). */
  flush(): void;
}

export interface OutboxOpts { load: () => string | null; save: (text: string) => void; now?: () => number; maxEvents?: number; maxAgeMs?: number; saveDelayMs?: number }

const valid = (x: unknown): x is Segment => !!x && typeof x === "object" && typeof (x as Segment).session === "string" && typeof (x as Segment).startedAt === "number" && Array.isArray((x as Segment).events);

export function createOutbox(o: OutboxOpts): Outbox {
  const now = o.now ?? (() => Date.now()), maxEvents = o.maxEvents ?? OUTBOX_MAX_EVENTS, maxAge = o.maxAgeMs ?? OUTBOX_MAX_AGE_MS, delay = o.saveDelayMs ?? 2000;
  let segs: Segment[] = [];
  try { const j = JSON.parse(o.load() ?? "null") as { v?: number; segments?: unknown[] } | null; if (j?.v === 1 && Array.isArray(j.segments)) segs = j.segments.filter(valid); } catch { /* (not kept, or not readable: an empty outbox) */ }
  let timer: ReturnType<typeof setTimeout> | null = null;
  const count = (): number => segs.reduce((n, s) => n + s.events.length, 0);
  /** Too old and too many go, the oldest first; a segment with nothing left goes. */
  const trim = (): void => {
    const cut = now() - maxAge;
    segs = segs.map((s) => ({ ...s, events: s.startedAt + (s.events[s.events.length - 1]?.t ?? 0) < cut ? [] : s.events })).filter((s) => s.events.length);
    let over = count() - maxEvents;
    while (over > 0 && segs.length) { const s = segs[0]!; if (s.events.length <= over) { over -= s.events.length; segs.shift(); } else { s.events = s.events.slice(over); over = 0; } }
  };
  const write = (): void => { if (timer) { clearTimeout(timer); timer = null; } trim(); try { o.save(JSON.stringify({ v: 1, segments: segs })); } catch { /* (the storage is full or off: what is in memory stays) */ } };
  const later = (): void => { if (!timer) timer = setTimeout(write, delay); };
  trim();
  return {
    add(session, startedAt, e) {
      const last = segs[segs.length - 1];
      if (last && last.session === session) last.events.push(e); else segs.push({ session, startedAt, events: [e] });
      later();
    },
    size: count,
    segments: () => segs.map((s) => ({ ...s, events: [...s.events] })),
    take(max) {
      const batches: Segment[] = [];
      let left = max;
      for (const s of segs) { if (left <= 0) break; const part = s.events.slice(0, left); batches.push({ session: s.session, startedAt: s.startedAt, events: part }); left -= part.length; }
      return { batches, count: max - left };
    },
    ack(n) {
      let left = n;
      while (left > 0 && segs.length) { const s = segs[0]!; if (s.events.length <= left) { left -= s.events.length; segs.shift(); } else { s.events = s.events.slice(left); left = 0; } }
      later();
    },
    clear() { segs = []; write(); },
    flush: write,
  };
}
