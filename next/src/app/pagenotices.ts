// The notices that belong to the state of the page, not to an event: the engine's problem, shown as long as it lasts, "Making…" once the engine has taken a moment (and, once a step has taken a few seconds, which step it is and for how long: `dec_render_ladder`), and what the render ladder has simplified for good.
import type { createNotices } from "../interaction/notices.ts";
import type { createStudio } from "./studio.ts";
import { settings } from "../settings.ts";

type Studio = ReturnType<typeof createStudio>;

export function createPageNotices(notify: ReturnType<typeof createNotices>["notify"], studio: Pick<Studio, "state" | "cancel">, ladder: { summary(): string } = { summary: () => "" }) {
  let problem = { text: "", handle: null as ReturnType<typeof notify> | null },
    busySince = 0,
    making: ReturnType<typeof notify> | null = null,
    simplified = { text: "", handle: null as ReturnType<typeof notify> | null };
  return {
    /** each picture: show, change or take away what the state of the engine says */
    sync(now: number): void {
      const st = studio.state();
      if ((st.problem || "") !== problem.text) {
        problem.handle?.clear();
        problem = {
          text: st.problem || "",
          handle: st.problem ? notify(st.problem, { kind: "error", persistent: true }) : null,
        };
      }
      if (st.busy) {
        if (!busySince) busySince = now;
        if (!making && now - busySince > 300) making = notify("Making…", { persistent: true });
        if (making) {
          const said = makingText(st.running, now, st.steps.length);
          making.set(said, said === "Making…" ? undefined : { label: "Cancel", run: () => void studio.cancel() });
        }
      } else {
        busySince = 0;
        making?.clear();
        making = null;
      }
      const said = ladder.summary();
      if (said !== simplified.text) {
        simplified.handle?.clear();
        simplified = { text: said, handle: said ? notify(said, { persistent: true }) : null };
      }
    },
  };
}

/** what "Making…" says: the words alone at first, then (once a step has taken `progressAfterMs`) the step it is on and for how long; the time is the step's own, so a recipe of many quick steps never says it */
export function makingText(running: { index: number; of: number; since: number } | null, now: number, steps: number): string {
  if (!running || now - running.since < settings.ladder.progressAfterMs) return "Making…";
  const s = Math.round((now - running.since) / 1000);
  return running.index >= 0 ? `Making… step ${running.index + 1} of ${running.of || steps} · ${s} s` : `Making… ${s} s`;
}
