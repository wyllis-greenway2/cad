// The one place that decides whether a job goes to the graphics card (`dec_compute_offload`). Each feature keeps its own card and processor code; what is here is what they share: whether the card may be tried, which
// jobs have failed on it this visit, the switch that keeps to the processor, and the running of a job with the processor to fall back on. A new job adds its name to `CardJob`.

export type CardJob = "paint" | "depth";

const said = new Map<CardJob | "all", "off" | "on">();
const failed = new Map<CardJob, string>(); // (why, for the job to tell the person)

/** The choice made in the address: `?gpu=off` keeps everything to the processor, `?gpu=on` tries the card even where the picture is drawn in software; `?paintgpu=` the same for the brush alone. */
export function chooseCard(address: string): void {
  const asked = new URLSearchParams(address);
  said.clear();
  for (const [key, job] of [["gpu", "all"], ["paintgpu", "paint"]] as const) { const v = asked.get(key); if (v === "off" || v === "on") said.set(job, v); }
}

/** Whether to try the card for this job. `software`: the job shares the view's card, and the view is drawn by the processor, where the card's way would only be slower. */
export function cardAllowed(job: CardJob, software = false): boolean {
  const choice = said.get(job) ?? said.get("all");
  return choice !== "off" && !failed.has(job) && (choice === "on" || !software);
}

/** The card let this job down: it is left alone for the job until the page is loaded again. */
export function cardFailed(job: CardJob, why: unknown): void {
  failed.set(job, String(why).slice(0, 160));
  console.warn(`${job}: the graphics card is not used`, why); // i18n:ok only logged
}

/** Why the card let this job down this visit; empty when it has not. */
export const failureOf = (job: CardJob): string => failed.get(job) ?? "";

/** Set something up on the card and try it before it is trusted; null, and the card left alone, when it will not do. `make` gives null where this one case cannot go on the card (too large, say): no fault. */
export function setUpOnCard<T extends { dispose(): void }>(job: CardJob, make: () => T | null, passes: (made: T) => boolean): T | null {
  if (!cardAllowed(job)) return null;
  try {
    const made = make();
    if (!made) return null;
    if (passes(made)) return made;
    made.dispose();
    cardFailed(job, "it did not pass its self-test"); // i18n:ok only logged
  } catch (e) { cardFailed(job, e); }
  return null;
}

export interface Job<T> {
  job: CardJob;
  /** null where this device has no card for it */
  card: (() => Promise<T>) | null;
  processor: () => Promise<T>;
  /** a card gone wrong can answer without complaint, with nothing in it */
  sound: (answer: T) => boolean;
  /** called after a run that failed, before anything else is run */
  reset: () => void;
  /** the job is no longer wanted: what goes wrong then is nobody's fault */
  stopped: () => boolean;
}

/** Run a job on the card where it may, and on the processor where it may not or the card lets it down. Null when stopped, or when the processor fails too. */
export async function runJob<T>({ job, card, processor, sound, reset, stopped }: Job<T>): Promise<T | null> {
  if (card && cardAllowed(job)) {
    try {
      const answer = await card();
      if (stopped()) return null;
      if (!sound(answer)) throw new Error("the graphics card's answer is empty"); // i18n:ok only logged
      return answer;
    } catch (e) {
      if (stopped()) return null;
      reset();
      cardFailed(job, e);
    }
  }
  try {
    const answer = await processor();
    return stopped() ? null : answer;
  } catch (e) {
    if (!stopped()) { console.warn(`${job}:`, e); reset(); }
    return null;
  }
}
