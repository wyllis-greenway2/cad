// The solid is made in a thread of its own, so the page is not held (`start.ts` is the other end).
import { solidOf, type Job, type Made } from "./compiler/solid.ts";

export type Reply = { id: number; made?: Made; error?: string };
const scope = self as unknown as { onmessage: ((e: MessageEvent<{ id: number; job: Job }>) => void) | null; postMessage(reply: Reply): void };

scope.onmessage = ({ data: { id, job } }) => {
  try { scope.postMessage({ id, made: solidOf(job) }); } catch (e) { scope.postMessage({ id, error: String(e) }); }
};
