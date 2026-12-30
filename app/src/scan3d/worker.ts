// The panel's thread (`thread.ts` is the other end): it keeps what it is sent, by name, and answers one thing at a time.
import { createBuilder, HELD, type Ask, type Reply, type Work } from "./compiler/build.ts";

const builder = createBuilder(), kept = new Map<number, unknown>();
const scope = self as unknown as { onmessage: ((e: MessageEvent<Ask>) => void) | null; postMessage(reply: Reply): void };

scope.onmessage = ({ data: { id, op, long, limit, work, names, fresh } }) => {
  try {
    for (const [name, value] of fresh) kept.set(name, value);
    for (const key of HELD) work[key] = names[key] === undefined ? null : kept.get(names[key]);
    const run = builder[op] as (w: Work, long?: number, limit?: number) => unknown;
    scope.postMessage({ id, got: run(work as unknown as Work, long, limit) });
  } catch (e) { scope.postMessage({ id, error: String(e) }); }
};
