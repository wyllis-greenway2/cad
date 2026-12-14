// Sending the kept usage events (`dec_feedback_and_friction`, `in_2794`): when a server address is set, batches are taken from the outbox, posted, and taken out of it only when the server says 2xx. With no address
// nothing is sent and the outbox only keeps. The contract is `q_server_design`'s: a POST of `application/json`, `{ version: 1, app, build, batches: [{ session, startedAt, events }] }`, any 2xx is "taken".
import type { Outbox, Segment } from "../shared/outbox.ts";

export interface UsageBody { version: 1; app: "CAD"; build: string; batches: Segment[] }
export type Post = (url: string, body: string) => Promise<boolean>;

export const postJson: Post = async (url, body) => { try { return (await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body })).ok; } catch { return false; } };

export interface UploadOpts { outbox: Outbox; endpoint: () => string; on: () => boolean; build: string; post?: Post; batchSize?: number; everyMs?: number }

/** Send what is kept, a batch at a time, while there is an address, collection is on and there is something; one at a time. Returns `once` (one round, for a check) and `stop`. */
export function startUploads(o: UploadOpts): { once: () => Promise<boolean>; stop: () => void } {
  const post = o.post ?? postJson;
  let busy = false;
  const once = async (): Promise<boolean> => {
    const url = o.endpoint();
    if (busy || !url || !o.on() || o.outbox.size() === 0) return false;
    busy = true;
    try {
      const { batches, count } = o.outbox.take(o.batchSize ?? 500);
      const ok = await post(url, JSON.stringify({ version: 1, app: "CAD", build: o.build, batches } satisfies UsageBody));
      if (ok) o.outbox.ack(count);
      return ok;
    } finally { busy = false; }
  };
  const t = setInterval(() => { void once(); }, o.everyMs ?? 60_000);
  return { once, stop: () => clearInterval(t) };
}
