// The page that asks the questions of the Import and Export dialogs (`dec_import_export_menu`): it draws a description (`interaction/transfer.ts`) and gives back the answers, or null when it is cancelled. It knows nothing of what the choices mean.
import type { Dialog, Field, FieldValue } from "../interaction/transfer.ts";
import { guardOpenClicks } from "./look.ts";
import { panelFieldRow } from "./fields.ts";
import { panelShell, panelTitle, panelButtons } from "./panelkit.ts";
import { LAYER, fontOf } from "../shared/style.ts";

export type { Values } from "./fields.ts";
type Values = import("./fields.ts").Values;
const valuesOf = (d: Dialog): Values => Object.fromEntries(d.fields.map((f) => [f.id, f.value]));

export function createDialog(host: HTMLElement, side: "left" | "right" = "left") {
  const veil = document.createElement("div");
  veil.style.cssText = `position:fixed;inset:0;display:none;background:transparent;z-index:${LAYER.dialog};font:${fontOf("page")}`; // (not dimmed: the panel stands on the left and the model stays in view, `in_933`)
  veil.dataset.veil = "1";
  const card = panelShell(veil, "dialog", () => close(null), veil, side); // (the same panel as the gear box and the fastener tool, `in_933`)
  card.style.zIndex = LAYER.dialogCard;
  const armed = guardOpenClicks(veil); // (the press that opened the dialog must not click on it, `in_599`)
  host.appendChild(veil);
  let finish: ((v: Values | null) => void) | null = null;
  let current: Values = {};
  let stays = false; // (the description's: a press outside does not close it)
  let typedIn = new Set<string>(); // (the boxes the person has typed in: while one holds text, a press outside does not throw it away)
  let changed: ((v: Values) => void) | undefined;
  const heard = (e: Event): void => {
    const t = e.target;
    if ((t instanceof HTMLInputElement && (t.type === "text" || t.type === "number")) || t instanceof HTMLTextAreaElement) if (t.dataset.field) typedIn.add(t.dataset.field);
    changed?.({ ...current });
  };
  card.addEventListener("input", heard);
  card.addEventListener("change", heard);
  // while a question is open its keys are its own, wherever the focus is: Escape cancels, Enter answers (a button keeps its own Enter), and no key goes on to the page's shortcuts (a letter typed in the name must not start the game mode)
  const onKey = (e: KeyboardEvent): void => {
    if (!finish) return;
    e.stopPropagation();
    if (e.type !== "keydown") return; // (a key answers when it goes down, and a held one once: the Enter that chose the row of the "..." list is still on its way up when the question it opened is listening, and must not answer it, `in_2689`)
    // (in a box of several lines Enter is a new line and Ctrl+Enter answers: a help message was sent at its first Enter)
    if (e.key === "Escape") { e.preventDefault(); close(null); }
    else if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement) && (!(e.target instanceof HTMLTextAreaElement) || e.ctrlKey || e.metaKey)) { e.preventDefault(); if (!e.repeat) close({ ...current }); }
    else if (e.key === "Tab") { // (Tab stays in the question, round from its last control to its first: it stepped out to the page once a round, `in_2689`, `laptop-export-dialog-tab-leaves-dialog`; a stop in the card that is not a control, as a long hint that scrolls, keeps the browser's own Tab)
      const all = Array.from(card.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLButtonElement>("select,input,button")).filter((c) => !c.disabled && c.tabIndex >= 0 && c.getClientRects().length > 0);
      const at = all.indexOf(document.activeElement as HTMLInputElement), to = e.shiftKey ? all[all.length - 1] : all[0];
      if (to && (!card.contains(document.activeElement) || at === (e.shiftKey ? 0 : all.length - 1))) { e.preventDefault(); to.focus(); }
    }
  };
  const close = (v: Values | null) => { veil.style.display = "none"; window.removeEventListener("keydown", onKey, true); window.removeEventListener("keyup", onKey, true); const f = finish; finish = null; f?.(v); };
  veil.addEventListener("contextmenu", (e) => e.preventDefault());
  veil.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    if (e.target !== veil) return;
    if (stays || [...typedIn].some((id) => String(current[id] ?? "").trim() !== "")) e.preventDefault(); // (kept, with the cursor where it was: Cancel and Esc still close)
    else close(null);
  });

  let live = false;
  const draw = (build: (v: Values) => Dialog, values: Values): void => {
    const dlg = build(values);
    stays = !!dlg.stays;
    // a value the description no longer offers (a format that has gone) falls back to what it says now
    for (const f of dlg.fields) if (!(f.id in values) || (f.type === "choice" && !f.choices!.some((c) => c.value === values[f.id] && !c.disabled))) values[f.id] = f.value;
    const controls = (): HTMLElement[] => Array.from(card.querySelectorAll<HTMLElement>("select,input,button"));
    const active = document.activeElement as HTMLElement | null;
    const had = active instanceof HTMLSelectElement && card.contains(active) ? controls().indexOf(active) : -1; // (a dropdown that was changed: the card is built again, and its focus must not be lost; typed boxes are left alone so Tab keeps moving on)
    card.replaceChildren(panelTitle(dlg.title, side));
    const redraw = () => draw(build, values);
    live = dlg.fields.some((f) => f.type === "picture"); // (a dialog that shows a picture of the answers draws it again when a typed answer is finished)
    for (const f of dlg.fields) card.appendChild(panelFieldRow(f, values, redraw, live));
    card.appendChild(panelButtons({ label: "Cancel", click: () => close(null) }, { label: dlg.ok, click: () => close({ ...values }) }));
    if (had >= 0) { const again = controls()[had]; if (again instanceof HTMLSelectElement) again.focus(); }
  };

  return {
    /** Ask: `build` makes the description from the answers so far (it is asked again at every change, so a choice can change what else is asked); resolves to the answers, or null. */
    open(build: (v: Values) => Dialog, initial: Values, typed?: (v: Values) => void): Promise<Values | null> {
      if (finish) close(null);
      const values: Values = { ...initial };
      current = values;
      typedIn = new Set();
      changed = typed; // (told of every change as it is made: a draft to keep)
      armed();
      draw(build, values);
      veil.style.display = "block";
      card.style.display = "block";
      const first = card.querySelector("input"); // (a question that begins with a text to type, as the material's does, has the cursor in it: the others begin with a choice)
      if (first && first.type === "text") { first.focus(); first.select(); }
      card.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: "nearest" }); // (a refused answer far down a long question is brought into sight)
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("keyup", onKey, true);
      return new Promise((resolve) => { finish = resolve; });
    },
    /** An open question is given up, as by its Cancel. */
    cancel(): void { if (finish) close(null); },
    get isOpen() { return veil.style.display !== "none"; },
  };
}
