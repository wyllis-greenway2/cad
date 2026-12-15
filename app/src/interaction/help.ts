// The help request (`dec_feedback_and_friction` point 5, `in_2780`): a window where a person says what went wrong, and the bundle that goes with the words so the one who answers need not ask what they did. It is the
// person asking to be known (`in_2784`): the email they give is the only name in it, and each thing attached is a tick they can take away. Pure: the page asks the question (`ui/dialog.ts`), reads the picture and sends the bundle.
import type { Dialog, Field } from "./transfer.ts";
import type { Environment, Stamped } from "../shared/usage.ts";
import { caseLabel, threadText, unreadAll, type SupportCase } from "./cases.ts";

export type HelpAbout = "problem" | "missing" | "question" | "idea";
export interface HelpAnswers { about: HelpAbout; message: string; email: string; model: boolean; picture: boolean; events: boolean; /** what the window shows: a new request, or the messages kept (`in_2851`) */ view?: "new" | "messages"; /** the case open in the messages */ case?: string }
const ABOUT: { value: HelpAbout; label: string }[] = [{ value: "problem", label: "Something went wrong" }, { value: "missing", label: "I cannot find or do something" }, { value: "question", label: "A question" }, { value: "idea", label: "An idea" }];

/** What the window starts with. `usageOn`: the recent actions can only be sent if they are being kept. */
export const helpStart = (email = "", view: "new" | "messages" = "new", caseId = ""): HelpAnswers => ({ about: "problem", message: "", email, model: true, picture: true, events: true, view, case: caseId });

export function helpDialog(v: HelpAnswers, can: { usageOn: boolean; hasModel: boolean; /** the requests kept in this browser, newest first */ cases?: readonly SupportCase[] }, errors: Readonly<Record<string, string>> = {}): Dialog {
  const cases = can.cases ?? [], unread = unreadAll(cases), err = (id: string) => (errors[id] ? { error: errors[id] } : {});
  const view: Field = { id: "view", label: "", type: "choice", layout: "chips", value: v.view ?? "new", choices: [{ value: "new", label: "Ask for help" }, { value: "messages", label: `Your messages${cases.length ? ` (${cases.length}${unread ? `, ${unread} new` : ""})` : ""}` }] };
  if (v.view === "messages") {
    const open = cases.find((c) => c.id === v.case) ?? cases[0];
    return {
      title: "Get real human support",
      ok: "Close",
      fields: [
        view,
        ...(open
          ? [
              { id: "case", label: "Your requests", type: "choice", value: open.id, choices: cases.map((c) => ({ value: c.id, label: caseLabel(c) })), note: "Choose one to read it and what we answered." } as Field,
              { id: "thread", label: "", type: "text", value: threadText(open), readonly: true, multiline: true } as Field,
            ]
          : [{ id: "noCases", label: "Your requests", type: "text", value: "You have not asked for help yet. What you send is kept here, with our answers.", readonly: true } as Field]),
      ],
    };
  }
  return {
    title: "Get real human support",
    ok: "Send",
    fields: [
      view,
      { id: "about", label: "What is it about", type: "choice", value: v.about, choices: ABOUT },
      { id: "message", label: "What happened, or what do you need", type: "text", multiline: true, value: v.message, note: "In your own words. What you were trying to do helps most. A person reads it.", ...err("message") },
      { id: "email", label: "Your email, so we can answer", type: "text", value: v.email, note: "This and what is ticked below are tied to you; the usage statistics stay anonymous otherwise. Our answer comes here, under Your messages.", ...err("email") },
      can.hasModel ? { id: "model", label: "", type: "check", value: v.model, note: "Send the project with its steps, to open what you see" } : { id: "modelNone", label: "Project", type: "text", value: "None yet, so none is sent", readonly: true },
      { id: "picture", label: "", type: "check", value: v.picture, note: "Send a picture of the model as it is now" },
      can.usageOn ? { id: "events", label: "", type: "check", value: v.events, note: "Send the last things done here (tools, keys, errors)" } : { id: "eventsNone", label: "Last things done", type: "text", value: "Not kept: usage statistics are off in Settings", readonly: true },
    ],
  };
}

/** What is needed of an email: one `@`, no spaces, a name before it and a domain with a dot and an ending of two letters or more after it (it is the only way to answer, so a typo is caught here, not after a week of waiting). */
export const emailOk = (email: string): boolean => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[A-Za-z]{2,}$/.test(email) && email.length <= 200;
export const MESSAGE_MIN = 10;
/**
 * The answers as they are used (`in_2851`: asked whether it has good validation, e.g. an email when there is none): the message is needed and long enough to be read (`MESSAGE_MIN` letters, not only spaces), the email is always
 * needed and must look like one (a person is to answer it), and each fault is said for its own field (`fields`, shown in red under it) as well as in one line (`error`, for the bottom line). A person who gave no email is asked for it, never sent without.
 */
export function helpChecked(a: Record<string, unknown>): { ok: true; value: HelpAnswers } | { ok: false; error: string; fields: Record<string, string> } {
  const message = String(a.message ?? "").trim(), email = String(a.email ?? "").trim();
  const fields: Record<string, string> = {};
  if (!message) fields.message = "Say what happened or what you need first";
  else if (message.replace(/\s/g, "").length < MESSAGE_MIN) fields.message = `A few more words, please (at least ${MESSAGE_MIN} letters): what were you trying to do?`;
  if (!email) fields.email = "Give an email address: it is the only way we can answer you";
  else if (!emailOk(email)) fields.email = "That does not look like an email address (name@example.com)";
  const first = Object.values(fields)[0];
  if (first) return { ok: false, error: `Help: ${first[0]!.toLowerCase()}${first.slice(1)}`, fields };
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
  version: 1; /** the case this request is kept under on the page (`cases.ts`): the server answers with replies that carry it */ caseId?: string; about: HelpAbout; message: string; email: string; sentAt: string; build: string; session: string; env: Environment; viewport: HelpParts["viewport"];
  tool: string; steps: number; errors: string[]; attached: string[];
  events?: Stamped[]; counts?: Record<string, number>; picture?: string; project?: string;
}

/** The bundle that is sent: the words and the person's email always, the machine and the page's state (small), and each large thing only when its tick was left on. */
export function helpBundle(a: HelpAnswers, p: HelpParts, caseId = ""): HelpBundle {
  const attached: string[] = [];
  const b: HelpBundle = { version: 1, ...(caseId ? { caseId } : {}), about: a.about, message: a.message, email: a.email, sentAt: p.at, build: p.build, session: p.sessionId, env: p.env, viewport: p.viewport, tool: p.tool, steps: p.steps, errors: p.errors.slice(-10), attached };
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
    `About: ${b.about}`, `From: ${b.email}`, `Build: ${b.build}`, `Session: ${b.session}`, ...(b.caseId ? [`Case: ${b.caseId}`] : []),
    `Machine: ${e.os}, ${e.browser}${e.mobile ? ", mobile" : ""}, ${e.cores} cores, ${e.memoryGb || "?"} GB, screen ${e.screenW}x${e.screenH} at ${e.dpr}x, graphics ${e.gpu} (${e.gl}), keyboard ${e.layout || "unknown"}`,
    `Page: ${b.viewport.w}x${b.viewport.h}, tool ${b.tool || "none"}, ${b.steps} step${b.steps === 1 ? "" : "s"}${b.errors.length ? `, errors: ${b.errors.join(" | ")}` : ""}`,
    `Attached: ${b.attached.join(", ") || "nothing"}`,
    ...(recent.length ? ["", "Last things done:", ...recent] : []),
  ].join("\n");
}
