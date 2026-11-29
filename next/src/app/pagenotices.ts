// The notices that belong to the state of the page, not to an event: the engine's problem, shown as long as it lasts, and "Making…" once the engine has taken a moment.
import type { createNotices } from "../interaction/notices.ts";
import type { createStudio } from "./studio.ts";

type Studio = ReturnType<typeof createStudio>;

export function createPageNotices(notify: ReturnType<typeof createNotices>["notify"], studio: Pick<Studio, "state">) {
  let problem = { text: "", handle: null as ReturnType<typeof notify> | null },
    busySince = 0,
    making: ReturnType<typeof notify> | null = null;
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
      } else {
        busySince = 0;
        making?.clear();
        making = null;
      }
    },
  };
}
