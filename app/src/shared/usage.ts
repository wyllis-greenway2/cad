// The usage recorder (`dec_feedback_and_friction`, `in_2780`, `in_2784`): the ONE place an event is made. Every event is one of the kinds below, each with the few fields it names and no others, so what is collected is
// read in this file and nowhere else (a feature calls `record`; it cannot add a field). No geometry, parameter value, file or project name or typed field text is a field of any kind. On by default, anonymous (a random id
// of this visit, no account), and off at once when the person switches it off in Settings: the events held are dropped. Nothing is sent from here yet; the last events are kept in memory (the help request's bundle, and
// the Settings page's "what would be sent").

/** What the page reports of itself once a visit (`platform/environment.ts` reads it). Every field is a short word or a number. */
export interface Environment {
  os: string; browser: string; mobile: boolean; cores: number; memoryGb: number;
  screenW: number; screenH: number; dpr: number; touchPoints: number; language: string; dark: boolean; reducedMotion: boolean; installed: boolean;
  gpu: string; gl: string; workers: boolean; sharedMemory: boolean; offscreen: boolean;
  /** the keyboard's layout, from the places of Q, Y, Z and A, when the browser tells (it is told late); "" if not known */
  layout: string;
}

/** The kinds of event and their fields. A string field is cut to a short word of plain characters by `clean`. */
export type UsageEvent =
  | { kind: "session"; build: string; env: Environment }
  /** an intent the person made (a tool begun, a step undone, a menu chosen...) and how it came: a key, the pointer, a touch, a menu or a button */
  | { kind: "intent"; name: string; via: "key" | "pointer" | "touch" | "pen" | "menu" }
  /** a key that nothing took: the chord as written in Settings ("mod+shift+e") and the tool open (or "none"): the list of what people expect from other programs */
  | { kind: "key_unbound"; chord: string; context: string }
  /** a pointer gesture nothing took (a double click on empty page, a long press...) */
  | { kind: "gesture_unhandled"; gesture: string; context: string }
  /** an error: where it came from, and whether an extension's address stands in its stack (a script that is not ours) */
  | { kind: "error"; where: "window" | "promise" | "kernel"; foreign: boolean }
  /** a step of the model made or taken away (not an undo or a redo): its kind (the command's name) and how many; a step taken away soon after it was made says the result was not what was meant */
  | { kind: "step"; change: "made" | "removed"; type: string; count: number }
  /** a tool or an operation has been open with no input for `secs` seconds (told once for the stillness) */
  | { kind: "idle"; context: string; secs: number }
  /** a pattern of trouble found by a rule on the events just before (`shared/friction.ts`): which one, and the tool open */
  | { kind: "friction"; signal: string; context: string }
  /** the help request: opened (from where is the path before it), sent, or left; what was attached is how much it carries */
  | { kind: "help"; step: "open" | "sent" | "left"; attached: string }
  /** the person's own words of a search of commands: the one text kept, since it is the clearest "I cannot find it" */
  | { kind: "search"; query: string; found: number };

export type UsageKind = UsageEvent["kind"];
export type Stamped = UsageEvent & { n: number; t: number };

const KEEP = 200; // (the help request's bundle: the last this many)
const SHORT = /[^A-Za-z0-9_.+:\- ]/g;
/** A string field as a short plain word: other characters are taken out and it is cut at 40. */
export const clean = (s: string, max = 40): string => String(s).replace(SHORT, "").slice(0, max);

function cleaned(e: UsageEvent): UsageEvent {
  switch (e.kind) {
    case "session": return { kind: "session", build: clean(e.build), env: { ...e.env, os: clean(e.env.os), browser: clean(e.env.browser), language: clean(e.env.language, 12), gpu: clean(e.env.gpu, 80), gl: clean(e.env.gl, 20), layout: clean(e.env.layout, 12) } };
    case "intent": return { kind: "intent", name: clean(e.name), via: e.via };
    case "key_unbound": return { kind: "key_unbound", chord: clean(e.chord), context: clean(e.context) };
    case "gesture_unhandled": return { kind: "gesture_unhandled", gesture: clean(e.gesture), context: clean(e.context) };
    case "error": return { kind: "error", where: e.where, foreign: e.foreign };
    case "step": return { kind: "step", change: e.change, type: clean(e.type), count: Math.max(1, Math.round(e.count)) };
    case "idle": return { kind: "idle", context: clean(e.context), secs: Math.max(0, Math.round(e.secs)) };
    case "friction": return { kind: "friction", signal: clean(e.signal), context: clean(e.context) };
    case "help": return { kind: "help", step: e.step, attached: clean(e.attached) };
    case "search": return { kind: "search", query: clean(e.query, 60), found: Math.max(0, Math.round(e.found)) };
  }
}

export interface Recorder {
  /** the random id of this visit: it names nobody */
  readonly id: string;
  readonly on: boolean;
  /** Switch collection on or off. Off drops what is held. */
  setOn(on: boolean): void;
  record(e: UsageEvent): void;
  /** told of each event as it is held (what finds patterns in them); returns the way to stop */
  listen(fn: (events: Stamped[], added: Stamped) => void): () => void;
  /** the clock time the visit began, ms: the events' own times are counted from it */
  readonly startedAt: number;
  /** a run of moves (hover, pan, orbit...) is only counted, never an event each */
  count(name: string): void;
  recent(n?: number): Stamped[];
  counts(): Record<string, number>;
  /** one line for each event, for the Settings page's "what would be sent" */
  lines(n?: number): string[];
}

/** `now` is a clock in ms (injected: a check gives its own). `random` makes the id. */
export function createRecorder(opts: { on?: boolean; now?: () => number; random?: () => number } = {}): Recorder {
  const now = opts.now ?? (() => Date.now()), random = opts.random ?? Math.random;
  const t0 = now();
  let on = opts.on ?? true, n = 0;
  let held: Stamped[] = [];
  const counts: Record<string, number> = {};
  const listeners = new Set<(events: Stamped[], added: Stamped) => void>();
  const id = Array.from({ length: 12 }, () => "0123456789abcdefghijklmnopqrstuvwxyz"[Math.floor(random() * 36)]).join("");
  const text = (e: Stamped): string => {
    const { n: _n, t, kind, ...rest } = e as Stamped & Record<string, unknown>;
    const body = kind === "session" ? "environment and build" : Object.entries(rest).map(([k, v]) => `${k}=${v}`).join(" ");
    return `${(t / 1000).toFixed(1)}s ${kind}${body ? " " + body : ""}`;
  };
  return {
    id, startedAt: t0,
    get on() { return on; },
    setOn(v) { on = v; if (!v) { held = []; for (const k of Object.keys(counts)) delete counts[k]; } },
    record(e) { if (!on) return; const added = { ...cleaned(e), n: n++, t: now() - t0 } as Stamped; held.push(added); if (held.length > KEEP) held.shift(); for (const f of [...listeners]) f(held, added); },
    listen(fn) { listeners.add(fn); return () => { listeners.delete(fn); }; },
    count(name) { if (on) counts[clean(name)] = (counts[clean(name)] ?? 0) + 1; },
    recent(k = KEEP) { return held.slice(-k); },
    counts() { return { ...counts }; },
    lines(k = 40) { return held.slice(-k).map(text); },
  };
}
