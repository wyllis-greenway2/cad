// The help requests a person has made, kept in this browser (`in_2851`): each is a case with its words and, when the people who answer have written back, the replies. Pure: the page keeps the text
// (`webStore`, `CASES_KEY`), asks the server for the replies (`repliesUrl`, `parseReplies`; the server is not built yet, so nothing comes back until `settings.support.endpoint` answers) and shows the list in the help window.
import { t } from "../shared/i18n.ts";

export const CASES_KEY = "cad.helpCases";
const MAX_CASES = 50;
export interface CaseReply { at: string; text: string }
export interface SupportCase {
  id: string; about: string; message: string; email: string; sentAt: string;
  /** how it left the page: to the server, as a mail, or only as a file the person was to send */ how: "sent" | "mail" | "file";
  replies: CaseReply[];
  /** how many of the replies the person has seen */ seen: number;
}

const isStr = (x: unknown): x is string => typeof x === "string";
/** The kept cases from their text; anything that does not read as a case is left out (a file from an older build, or a storage that was edited). */
export function parseCases(text: string | null): SupportCase[] {
  if (!text) return [];
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return []; }
  if (!Array.isArray(raw)) return [];
  const out: SupportCase[] = [];
  for (const c of raw as Record<string, unknown>[]) {
    if (!c || !isStr(c.id) || !isStr(c.message) || !isStr(c.sentAt)) continue;
    const replies = Array.isArray(c.replies) ? (c.replies as Record<string, unknown>[]).filter((r) => r && isStr(r.at) && isStr(r.text)).map((r) => ({ at: r.at as string, text: r.text as string })) : [];
    out.push({ id: c.id, about: isStr(c.about) ? c.about : "problem", message: c.message, email: isStr(c.email) ? c.email : "", sentAt: c.sentAt, how: c.how === "mail" || c.how === "file" ? c.how : "sent", replies, seen: typeof c.seen === "number" ? Math.max(0, Math.min(replies.length, c.seen)) : 0 });
  }
  return out;
}
export const casesText = (list: readonly SupportCase[]): string => JSON.stringify(list.slice(0, MAX_CASES));
/** A case id: the time it was sent and the page's session, so the server can tell two requests of one session apart. */
export const newCaseId = (session: string, at: string): string => `c${at.replace(/\D/g, "").slice(0, 14)}-${session.replace(/[^A-Za-z0-9]/g, "").slice(0, 8)}`;
/** The list with a new case first (the newest on top), the oldest dropped past `MAX_CASES`. */
export const addCase = (list: readonly SupportCase[], c: SupportCase): SupportCase[] => [c, ...list.filter((x) => x.id !== c.id)].slice(0, MAX_CASES);

/** Where the replies are asked for: `replies` under the address requests are posted to, for the person's email (the address a request carries is the only name in it, `in_2784`). Empty when there is no server. */
export function repliesUrl(endpoint: string, email: string): string {
  if (!endpoint || !email) return "";
  try { const u = new URL("replies", endpoint.endsWith("/") ? endpoint : endpoint + "/"); u.searchParams.set("email", email); return u.toString(); } catch { return ""; }
}
/** The answer of the server as replies by case (`{ replies: [{ case, at, text }] }`); what does not read so is left out. */
export function parseReplies(json: unknown): { case: string; at: string; text: string }[] {
  const list = (json as { replies?: unknown } | null)?.replies;
  if (!Array.isArray(list)) return [];
  return (list as Record<string, unknown>[]).filter((r) => r && isStr(r.case) && isStr(r.at) && isStr(r.text) && r.text.trim()).map((r) => ({ case: r.case as string, at: r.at as string, text: (r.text as string).slice(0, 5000) }));
}
/** The replies put into their cases, each once (the same case, time and words are not added again), in the order they were written. */
export function mergeReplies(list: readonly SupportCase[], incoming: readonly { case: string; at: string; text: string }[]): SupportCase[] {
  return list.map((c) => {
    const mine = incoming.filter((r) => r.case === c.id && !c.replies.some((x) => x.at === r.at && x.text === r.text));
    return mine.length ? { ...c, replies: [...c.replies, ...mine.map(({ at, text }) => ({ at, text }))].sort((a, b) => a.at.localeCompare(b.at)) } : c;
  });
}
const unreadOf = (c: SupportCase): number => Math.max(0, c.replies.length - c.seen);
export const unreadAll = (list: readonly SupportCase[]): number => list.reduce((n, c) => n + unreadOf(c), 0);
export const markSeen = (list: readonly SupportCase[], id: string): SupportCase[] => list.map((c) => (c.id === id && c.seen !== c.replies.length ? { ...c, seen: c.replies.length } : c));

const day = (iso: string): string => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso.slice(0, 16) : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }); };
/** The line of a case in the list: when, what about, the first words, and how many replies are new. */
export function caseLabel(c: SupportCase): string {
  const first = c.message.replace(/\s+/g, " ").slice(0, 36) + (c.message.length > 36 ? "…" : ""), n = unreadOf(c);
  return `${day(c.sentAt)}: ${first}${n ? (n === 1 ? " (1 new reply)" : ` (${n} new replies)`) : c.replies.length ? (c.replies.length === 1 ? " (1 reply)" : ` (${c.replies.length} replies)`) : ""}`;
}
/** A case as a conversation: what the person wrote and each reply, with when. */
export function threadText(c: SupportCase): string {
  const how = c.how === "sent" ? "Sent to us. No reply yet: an answer comes to {0} and is shown here." : c.how === "mail" ? "Made as a mail for you to send. No reply yet: an answer comes to {0} and is shown here." : "Saved as a file for you to send. No reply yet: an answer comes to {0} and is shown here.";
  return [t("You, {0}", day(c.sentAt)), c.message, "", ...c.replies.flatMap((r) => [t("Support, {0}", day(r.at)), r.text, ""]), c.replies.length ? "" : t(how, c.email || t("your email"))].join("\n").trim();
}
