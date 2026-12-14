// The help request (`dec_feedback_and_friction` point 5, `in_2780`): a window where a person says what went wrong, and the bundle that goes with the words so the one who answers need not ask what they did. It is the
// person asking to be known (`in_2784`): the email they give is the only name in it, and each thing attached is a tick they can take away. Pure: the page asks the question (`ui/dialog.ts`), reads the picture and sends the bundle.
import type { Dialog } from "./transfer.ts";
import type { Environment, Stamped } from "../shared/usage.ts";

export type HelpAbout = "problem" | "missing" | "question" | "idea";
export interface HelpAnswers { about: HelpAbout; message: string; email: string; model: boolean; picture: boolean; events: boolean }
const ABOUT: { value: HelpAbout; label: string }[] = [{ value: "problem", label: "Something went wrong" }, { value: "missing", label: "I cannot find or do something" }, { value: "question", label: "A question" }, { value: "idea", label: "An idea" }];

/** What the window starts with. `usageOn`: the recent actions can only be sent if they are being kept. */
export const helpStart = (email = ""): HelpAnswers => ({ about: "problem", message: "", email, model: true, picture: true, events: true });

export function helpDialog(v: HelpAnswers, can: { usageOn: boolean; hasModel: boolean }): Dialog {
  return {
    title: "Help and feedback",
    ok: "Send",
    fields: [
      { id: "about", label: "What is it about", type: "choice", value: v.about, choices: ABOUT },
      { id: "message", label: "What happened, or what do you need", type: "text", multiline: true, value: v.message, note: "In your own words. What you were trying to do helps most." },
      { id: "email", label: "Your email, so we can answer", type: "text", value: v.email, note: "This and what is ticked below are tied to you; the usage statistics stay anonymous otherwise." },
      { id: "model", label: "", type: "check", value: can.hasModel && v.model, note: can.hasModel ? "Send the project, with its steps and what the page knew (so we can open exactly what you see)" : "No project to send yet", readonly: !can.hasModel },
      { id: "picture", label: "", type: "check", value: v.picture, note: "Send a picture of the model as it is on the page now" },
      { id: "events", label: "", type: "check", value: can.usageOn && v.events, note: can.usageOn ? "Send the last things done in the app (tools, keys, errors), so we can see how you got here" : "The last things done are not kept: usage statistics are off in Settings", readonly: !can.usageOn },
    ],
  };
}

/** The answers as they are used: the message is needed, and an email that cannot be one is asked again (it is the only way to answer). */
export function helpChecked(a: Record<string, unknown>): { ok: true; value: HelpAnswers } | { ok: false; error: string } {
  const message = String(a.message ?? "").trim(), email = String(a.email ?? "").trim();
  if (!message) return { ok: false, error: "Help: say what happened or what you need first" };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Help: give an email address we can answer at" };
  const about = ABOUT.some((x) => x.value === a.about) ? (a.about as HelpAbout) : "problem";
  return { ok: true, value: { about, message: message.slice(0, 5000), email: email.slice(0, 200), model: a.model !== false, picture: a.picture !== false, events: a.events !== false } };
}

/** What the page puts together from itself when the window is opened (the picture is taken then, before the window covers it). */
export interface HelpParts {
  build: string; at: string; env: Environment; sessionId: string; viewport: { w: number; h: number; dpr: number };
  tool: string; steps: number; errors: string[];
  /** the project file as text (`projectText`), the picture as a data address, the recent events */
  projectText: string | null; picture: string | null; events: Stamped[]; counts: Record<string, number>;
}
export interface HelpBundle {
  version: 1; about: HelpAbout; message: string; email: string; sentAt: string; build: string; session: string; env: Environment; viewport: HelpParts["viewport"];
  tool: string; steps: number; errors: string[]; attached: string[];
  events?: Stamped[]; counts?: Record<string, number>; picture?: string; project?: string;
}

/** The bundle that is sent: the words and the person's email always, the machine and the page's state (small), and each large thing only when its tick was left on. */
export function helpBundle(a: HelpAnswers, p: HelpParts): HelpBundle {
  const attached: string[] = [];
  const b: HelpBundle = { version: 1, about: a.about, message: a.message, email: a.email, sentAt: p.at, build: p.build, session: p.sessionId, env: p.env, viewport: p.viewport, tool: p.tool, steps: p.steps, errors: p.errors.slice(-10), attached };
  if (a.events && p.events.length) { b.events = p.events; b.counts = p.counts; attached.push("events"); }
  if (a.picture && p.picture) { b.picture = p.picture; attached.push("picture"); }
  if (a.model && p.projectText) { b.project = p.projectText; attached.push("project"); }
  return b;
}

/** A short plain text of the bundle for the body of a mail (the rest is in the file that goes with it). */
export function helpSummary(b: HelpBundle): string {
  const e = b.env;
  const recent = (b.events ?? []).slice(-15).map((x) => { const { n: _n, t, kind, ...rest } = x as Stamped & Record<string, unknown>; return `  ${(t / 1000).toFixed(0)}s ${kind} ${Object.entries(rest).filter(([k]) => k !== "env").map(([k, v]) => `${k}=${v}`).join(" ")}`.trimEnd(); });
  return [
    b.message, "",
    `About: ${b.about}`, `From: ${b.email}`, `Build: ${b.build}`, `Session: ${b.session}`,
    `Machine: ${e.os}, ${e.browser}${e.mobile ? ", mobile" : ""}, ${e.cores} cores, ${e.memoryGb || "?"} GB, screen ${e.screenW}x${e.screenH} at ${e.dpr}x, graphics ${e.gpu} (${e.gl}), keyboard ${e.layout || "unknown"}`,
    `Page: ${b.viewport.w}x${b.viewport.h}, tool ${b.tool || "none"}, ${b.steps} step${b.steps === 1 ? "" : "s"}${b.errors.length ? `, errors: ${b.errors.join(" | ")}` : ""}`,
    `Attached: ${b.attached.join(", ") || "nothing"}`,
    ...(recent.length ? ["", "Last things done:", ...recent] : []),
  ].join("\n");
}
