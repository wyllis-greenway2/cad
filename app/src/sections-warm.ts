// Working out a wheel's sections off the page's thread (`in_899`). `attempt` runs something that needs them; if the sections are not kept it gets no answer, a worker is asked for them, and `ready` says when to try again.
import { askBeforeWorking, keepSections, SectionsNeeded } from "./operation/wheelsections.ts";
import type { Section } from "./operation/wheelsections.ts";
import type { GearSpec } from "./operation/gear.ts";
import type { Result } from "./shared/result.ts";

export interface SectionsWorker { postMessage(m: unknown): void; addEventListener(type: "message" | "error", f: (e: any) => void): void; terminate?(): void } // eslint-disable-line @typescript-eslint/no-explicit-any
const spawn = (): SectionsWorker => new Worker(new URL("./sections-worker.ts", import.meta.url), { type: "module" });
const keyOf = (spec: GearSpec): string => JSON.stringify([spec.teeth, spec.module, spec.pressure ?? 20, spec.wheel]);

export type Attempt<T> = { ok: true; value: T } | { ok: false; ready: Promise<void>; /** after `ready`: the person cancelled the work, so it is not tried again */ cancelled: () => boolean };

/** `limitMs`: only when given (a test): a worker that has not answered by then is given up and the sections are worked out in place. By default there is no clock (`in_2475`); the person stops the work with `cancel`. */
export function createWarmer(make: () => SectionsWorker = spawn, limitMs?: number) {
  const inFlight = new Map<string, Promise<void>>();
  const stops = new Map<string, () => void>(); // (what ends each piece of work by hand)
  const cancelledKeys = new Set<string>();
  const gaveUp = new Set<string>(); // (specs the worker could not do: worked out in place)
  const warm = (spec: GearSpec): Promise<void> => {
    const key = keyOf(spec);
    let p = inFlight.get(key);
    if (p) return p;
    p = new Promise<void>((resolve) => {
      let w: SectionsWorker;
      const done = (r?: Result<Section[]>): void => {
        if (timer) clearTimeout(timer);
        stops.delete(key);
        if (r) keepSections(spec, r); else if (!cancelledKeys.has(key)) gaveUp.add(key);
        try { w?.terminate?.(); } catch { /* (already gone) */ }
        inFlight.delete(key);
        resolve();
      };
      const timer = limitMs === undefined ? null : setTimeout(() => done(), limitMs);
      stops.set(key, () => { cancelledKeys.add(key); gaveUp.delete(key); done(); });
      try {
        w = make();
        w.addEventListener("message", (e) => { if (e.data?.result) done(e.data.result as Result<Section[]>); else done(); });
        w.addEventListener("error", () => done());
        w.postMessage({ id: 1, spec });
      } catch { done(); }
    });
    inFlight.set(key, p);
    return p;
  };
  return {
    /** Stop the sections being worked out (Cancel, Esc): their threads are stopped and what waited for them is not tried again. */
    cancel(): void { for (const stop of [...stops.values()]) stop(); },
    /** Run `fn`; if it needs a wheel's sections that are not kept, ask for them and say `{ ok: false, ready }`. */
    attempt<T>(fn: () => T): Attempt<T> {
      try { return { ok: true, value: askBeforeWorking((spec) => !gaveUp.has(keyOf(spec)), fn) }; }
      catch (e) {
        if (e instanceof SectionsNeeded) { const key = keyOf(e.spec); cancelledKeys.delete(key); return { ok: false, ready: warm(e.spec), cancelled: () => cancelledKeys.has(key) }; }
        throw e;
      }
    },
  };
}
