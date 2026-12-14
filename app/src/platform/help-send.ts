// Where a help request goes (`dec_feedback_and_friction` point 5). Three ways, the first that works: a server that takes the bundle (`endpoint`, a POST of JSON); a mail made from the summary, with the bundle saved as a file
// to attach (`email`; a mail cannot carry it itself); the bundle saved as a file alone, when neither is set. The page says which happened. No address is known yet: the owner sets both in `shared/settings.ts`.
export type HelpSent = { how: "sent" } | { how: "mail"; file: string } | { how: "file"; file: string };

export interface HelpTransport { endpoint: string; email: string; save: (name: string, text: string) => void; open: (url: string) => void }

export async function sendHelp(bundle: { session: string; about: string; email: string; sentAt: string }, json: string, summary: string, t: HelpTransport): Promise<HelpSent> {
  if (t.endpoint) {
    try {
      const r = await fetch(t.endpoint, { method: "POST", headers: { "content-type": "application/json" }, body: json });
      if (r.ok) return { how: "sent" };
    } catch { /* (no connection, or refused: the file and the mail below) */ }
  }
  const file = `help-request-${bundle.session}.json`;
  t.save(file, json);
  if (!t.email) return { how: "file", file };
  t.open(`mailto:${t.email}?subject=${encodeURIComponent(`Help request (${bundle.about})`)}&body=${encodeURIComponent(`${summary.slice(0, 1500)}\n\n(Attach the file ${file}, saved to your downloads.)`)}`);
  return { how: "mail", file };
}
