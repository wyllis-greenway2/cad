// THE ONE RENDERER OF NOTICES (`in_665`, `dec_ui_unification`): draws the list `interaction/notice.ts` describes. Each kind has its place and look, but they are made here, by one code, and a notice with a button
// reports it the same way whichever kind it is. Nothing else in the page puts words on the screen for the person (a dialog and the settings page are pages, not notices).
import { WHITE_PILL, ICON_AT, COARSE, TOUCH_MIN, BAR_BTN, choiceRow, pulseWarn, roundButton, onPress } from "./look.ts";
import { iconSvg } from "./icons.ts";
import { t as tr, language } from "../shared/i18n.ts";
import { createLongHint } from "./longhint.ts";
import type { Notice, NoticeAction } from "../interaction/notice.ts";
import type { Intent } from "../shared/input.ts";
import { C, LAYER, PULSE_ROOM, RADIUS, SHADOW, fontOf } from "../shared/style.ts";
import { forDevice } from "../shared/words.ts";

export interface NoticeContext {
  /** a point of the scene as a place on the page */
  onPage: (p: NonNullable<Notice["at"]>) => [number, number] | null;
  /** the box of a constraint's bubble on the page, when it is shown */
  bubble: (id: string) => DOMRect | null;
  touch: boolean;
  now: number;
}

/** The words that open a message saying something did not happen. */
const ERROR_WORDS = /^(can.?t|cannot|could not|couldn.?t|nothing|no |not |needs|need |limit of|too |bad |refus|failed|unable|nowhere|the kept copy could not)/i;
export function createNotices(host: HTMLElement, status: HTMLElement, send: (i: Intent) => void) {
  /** a button's press: it runs what it holds, or sends its intent */
  const fire = (a: NoticeAction): void => { if (a.run) a.run(); else if (a.intent) send(a.intent); };
  let inlineNow: NoticeAction[] = [];
  Object.assign(status.style, { paddingBlock: `${PULSE_ROOM}px`, marginBlock: `-${PULSE_ROOM}px` }); // (the bottom line scrolls when it is tall, which cuts what is drawn outside its box: a button in it that flashes keeps its whole glow, nothing moves, `in_2811`)
  // the refusal: a pill with its words and the button that goes through
  const refusal = document.createElement("div");
  refusal.style.cssText = WHITE_PILL + `;top:64px;left:50%;transform:translateX(-50%);max-width:92vw;height:auto;min-height:${COARSE ? TOUCH_MIN : 36}px;padding-top:6px;padding-bottom:6px;white-space:normal;max-height:30vh`; // (the words wrap, never cut off, `in_2809` item 3)
  const rHint = createLongHint(true);
  const rText = rHint.el;
  const rButtons = document.createElement("span");
  refusal.append(rText, rButtons);
  refusal.addEventListener("pointerenter", () => hold?.());
  refusal.addEventListener("pointermove", () => hold?.());
  refusal.addEventListener("pointerdown", (e) => e.stopPropagation());
  host.appendChild(refusal);
  let hold: (() => void) | null = null;
  // what the app did by itself, with the button that takes it back (`in_1997`): a pill to the right of the History icon, upper left, with a small arrow at the icon, because that is where the thing went
  // (`in_2001`). It comes from the place in the scene the thing was, so the eye is led from there to the icon.
  const done = document.createElement("div");
  // (white, as high as the button in it, level with the History icon: a white strip with the arrow, the words and the button, `in_3002`)
  const DONE_TOP = ICON_AT.top + Math.round((ICON_AT.size - BAR_BTN) / 2), ARROW_TOP = Math.round(BAR_BTN / 2 - 7);
  done.style.cssText = WHITE_PILL + `;top:${DONE_TOP}px;left:${ICON_AT.side + ICON_AT.size + 12}px;max-width:80vw;overflow:visible;z-index:${LAYER.doneNotice};height:auto;min-height:${BAR_BTN}px;padding:0 0 0 14px;gap:0;white-space:normal`; // (the words wrap, never cut off, `in_2809` item 3)
  const dArrow = document.createElement("div");
  dArrow.style.cssText = `position:absolute;left:-7px;top:${ARROW_TOP}px;width:0;height:0;border-top:7px solid transparent;border-bottom:7px solid transparent;border-right:11px solid ${C.paper}`; // (to the right of the icon, pointing at it, `in_2003`; the base goes 4 px in under the pill's body, `in_2952`: at 8 px it could show a seam)
  const dText = document.createElement("span");
  dText.style.cssText = "padding:4px 10px 4px 0";
  const dButtons = document.createElement("span");
  dButtons.style.cssText = "position:relative;z-index:1"; // (over the arrow, whose base runs in under the pill: a button at that edge keeps its border whole)
  done.append(dArrow, dText, dButtons);
  let doneHold: (() => void) | null = null;
  let doneShown = "";
  done.addEventListener("pointerenter", () => doneHold?.());
  done.addEventListener("pointermove", () => doneHold?.());
  done.addEventListener("pointerdown", (e) => e.stopPropagation());
  host.appendChild(done);
  // the help on an arrow: it only draws, the pointer passes through it
  const help = document.createElement("div");
  help.style.cssText = `position:fixed;left:0;top:0;display:none;padding:4px 10px;border-radius:${RADIUS.help};background:${C.paper};color:${C.ink};font:${fontOf("notice")};white-space:nowrap;pointer-events:none;z-index:${LAYER.window};box-shadow:${SHADOW.button}`;
  host.appendChild(help);
  // (the old "Working…" bubble is gone, `in_2817`: every wait is the ring and its words in the bottom line, `ui/spinner.ts`; `main.ts` decides when one is on)
  const statusHint = createLongHint(); // (the bottom line wraps and, on a finger, a long one shows its first sentence with a control for the rest, `in_2809` item 3)
  // A message that only informs can be folded into a round button in the bar's row (`in_2952`, `dec_bar_overflow`): the ✕ at its end does it, the button brings it back. A refusal, a message with a button, a
  // message that says something did not happen, the wait sign and what the app did by itself (`done`) are never folded: a person may need to see them. Folded, it stays folded while other such messages come (a dot
  // on the button says so) and unfolds when there is none left.
  let folded = false, lastWeighty = false, foldedWeighty = false, foldedText = "", foldDot = false, onChange: () => void = () => {};
  const fold = document.createElement("span");
  fold.title = "Fold this message away"; fold.setAttribute("role", "button"); fold.setAttribute("aria-label", "Fold this message away");
  fold.innerHTML = iconSvg("cross");
  fold.style.cssText = `display:inline-flex;align-items:center;justify-content:center;vertical-align:middle;width:${COARSE ? TOUCH_MIN : 30}px;height:${COARSE ? 36 : 26}px;margin:-6px -6px -6px 4px;cursor:pointer;color:${C.textMuted};opacity:.8`;
  fold.addEventListener("pointerdown", (e) => e.preventDefault());
  let lastText = "";
  fold.addEventListener("click", (e) => { e.stopPropagation(); folded = true; foldedText = lastText; foldedWeighty = lastWeighty; foldDot = false; statusShown = ""; onChange(); });
  let refusalShown = "";
  let statusShown = "";
  let helpShown = "";

  return {
    /** The words of the bottom line when nothing else is to say (the page's own: while it loads). */
    /** the page draws again when a message is folded */
    onChange(cb: () => void): void { onChange = cb; },
    /** A message is folded away: its button is in the bar's row (`dot`: other words came since). */
    folded(): { on: boolean; dot: boolean } { return { on: folded, dot: foldDot }; },
    /** The round icon buttons of the bottom line's status (the pencil and the eye of a selected sketch): they stand in the row of the bar's controls with the others, not in the words' line (`in_2970`). */
    inline(): { icon?: string; label?: string; title: string; pulse?: "warn"; run: () => void }[] { return inlineNow.map((a) => ({ ...(a.icon ? { icon: a.icon } : { label: a.label }), title: a.title, ...(a.pulse ? { pulse: a.pulse } : {}), run: () => fire(a) })); },
    /** The folded message is shown again. */
    unfold(): void { folded = false; foldDot = false; statusShown = ""; onChange(); },
    say(text: string): void { status.textContent = forDevice(text); },
    /** The box the help fills while shown (what the constraint bubbles give way to, `in_261`). */
    helpRect(): DOMRect | null { return help.style.display === "none" ? null : help.getBoundingClientRect(); },
    /** Draw the notices. Returns true while one wants more frames (none does now: the wait sign is the spinner's, `in_2817`). */
    update(list: readonly Notice[], ctx: NoticeContext): boolean {
      const of = (k: Notice["kind"]) => list.find((n) => n.kind === k);
      // status: the bottom line, above the operation bar of a finger and clear of the X Y Z buttons
      const st = of("status"); // (a status with a button, `in_2143`: the words, and the button after them)
      const foldable = !!st && !!st.text && !st.keep; // (every message of the bar folds away, `dec_bar_overflow`)
      const weighty = !!st && !!(st.action || st.also || st.lesson || ERROR_WORDS.test(st.text)); // (an error, a lesson or a question with a button: other words than the one folded open it again, so the guide is not silenced by a fold, `in_3033`)
      if (!foldable) { folded = false; foldDot = false; }
      else if (folded && st!.text !== foldedText) {
        if (weighty || foldedWeighty) { folded = false; foldDot = false; }
        else { foldedText = st!.text; foldDot = true; }
      }
      lastWeighty = weighty;
      lastText = st?.text ?? "";
      const hidden = foldable && folded;
      const rowOf = (n: typeof st): NoticeAction[] => [n?.action, n?.also].filter((a): a is NoticeAction => !!a && !!(a.icon || a.bar)); // (icon buttons, and the words ones marked `bar`)
      // (a message or a lesson's line that holds the words does not take the bar's buttons with it (Link, the pencil, the eye), shown or folded away: they are of another status further on in the list, `in_3185`, `in_3187`)
      inlineNow = rowOf(st).length ? rowOf(st) : (list.map((n) => (n.kind === "status" ? rowOf(n) : [])).find((r) => r.length) ?? []);
      const stSig = JSON.stringify([hidden ? "" : st?.text ?? "", !!st?.whole, st?.action?.label ?? "", st?.action?.icon ?? "", !!st?.action?.bar, st?.action?.pulse ?? "", st?.also?.label ?? "", ctx.touch || COARSE, foldable, language.code]);
      if (stSig !== statusShown) {
        statusShown = stSig;
        const plain = hidden ? "" : st?.text ?? "", words = tr(plain); // (in the language chosen, `dec_languages`; the refusal is told by its English words)
        status.textContent = "";
        if (words) { statusHint.set(words.charAt(0).toUpperCase() + words.slice(1), (ctx.touch || COARSE) && !st?.whole); status.append(statusHint.el); if (foldable) status.append(fold); } else statusHint.set("", false); // (a capital first letter: `in_2671`)
        status.style.color = ERROR_WORDS.test(plain) ? C.red : ""; // (a refusal in red, a success as it is)
        const stay = [st?.action, st?.also].filter((a): a is NoticeAction => !!a && !a.icon && !a.bar); // (what is not in the bar's row stands after the words)
        if (stay.length && !hidden) { // (folded: its words and the buttons after them; a button of the bar's row stays there)
          const row = document.createElement("span");
          row.style.cssText = "margin-left:14px;display:inline-flex";
          choiceRow(row, stay.map((a, k) => ({ id: String(k), text: tr(a.label), title: a.title, on: false })), (id) => fire(stay[Number(id)]!));
          stay.forEach((a, k) => { if (a.pulse === "warn") pulseWarn(row.children[k] as HTMLElement); });
          status.append(row);
        }
      } else if (!st && status.childNodes.length) status.textContent = ""; // (the words of an old message go)
      const strip = (status.parentElement ?? status).offsetHeight; // (the one strip at the very bottom holds the words and the tool bar, `in_2166`)
      document.documentElement.style.setProperty("--status-h", `${strip}px`); // (the X Y Z buttons stand above it: the bar is always there, empty or not, so nothing jumps, `in_2164`)
      // refusal
      const r = of("refusal");
      if (!r) { refusal.style.display = "none"; refusalShown = ""; hold = null; }
      else {
        const bubble = r.beside ? ctx.bubble(r.beside) : null;
        if (bubble) { // beside the constraint that stopped it: to its right (to its left at the edge of the page)
          const w = refusal.offsetWidth || 260;
          const left = bubble.right + 8 + w > window.innerWidth ? Math.max(4, bubble.left - 8 - w) : bubble.right + 8;
          Object.assign(refusal.style, { top: `${Math.max(4, Math.round(bubble.top + bubble.height / 2 - 18))}px`, left: `${Math.round(left)}px`, transform: "none" });
        } else Object.assign(refusal.style, { top: "64px", left: "50%", transform: "translateX(-50%)" });
        const act: NoticeAction | undefined = r.action;
        hold = act?.hold ? () => send(act.hold!) : null;
        const also: NoticeAction | undefined = r.also; // (a second button: the move made of the mated bodies together, `in_2691` question 18 b)
        const sig = JSON.stringify([r.text, act?.label, also?.label, ctx.touch || COARSE]);
        if (sig !== refusalShown) {
          refusalShown = sig;
          refusal.style.display = "flex";
          rHint.set(r.text, ctx.touch || COARSE);
          rText.style.display = r.text ? "" : "none"; // (a refusal with no words is the button alone, beside the constraint that flashes, `in_1199`)
          choiceRow(rButtons, act ? [...(also ? [{ id: "also", text: also.label, title: also.title, on: false }] : []), { id: "go", text: act.label, title: act.title, on: false }] : [], (id) => fire(id === "also" && also ? also : act!), true);
        }
      }
      // done
      const d = of("done");
      if (!d) { done.style.display = "none"; doneShown = ""; doneHold = null; }
      else {
        const act: NoticeAction | undefined = d.action;
        doneHold = act?.hold ? () => send(act.hold!) : null;
        const menuSide = d.side === "menu"; // (beside the ⋯ button, to its left, the arrow on the right: the same pill)
        const envRect = d.side === "env" ? document.querySelector('[data-guide="env"]')?.getBoundingClientRect() : null; // (under the guide bar's button of the way of working, the arrow up at it, `in_2875`)
        done.style.top = `${DONE_TOP}px`;
        Object.assign(dArrow.style, { top: `${ARROW_TOP}px`, borderTop: "7px solid transparent", borderBottom: "7px solid transparent" });
        const noTarget = d.side === "env" && (!envRect || envRect.width < 4); // (the bar is not there: nothing to point at)
        if (noTarget) { /* hidden below */ }
        else if (envRect) {
          done.style.top = `${Math.round(envRect.bottom + 10)}px`;
          done.style.left = "auto";
          done.style.right = `${Math.max(4, Math.round(innerWidth - envRect.right))}px`;
          Object.assign(dArrow.style, { top: "-8px", left: "auto", right: `${Math.max(6, Math.round(envRect.width / 2 - 7))}px`, borderTop: "0", borderBottom: `11px solid ${C.paper}`, borderLeft: "7px solid transparent", borderRight: "7px solid transparent" });
        } else if (menuSide) { done.style.left = "auto"; done.style.right = `${ICON_AT.side + ICON_AT.size + 12}px`; Object.assign(dArrow.style, { left: "auto", right: "-7px", borderRight: "0", borderLeft: `11px solid ${C.paper}` }); }
        else {
          const icon = document.querySelector('[data-guide-part="history"]')?.getBoundingClientRect(); // (the History icon where it stands now: the guide pushes it down while it is open, so its fixed corner is not where it is)
          const at = icon && icon.width > 4 ? icon : null;
          if (at) done.style.top = `${Math.round(at.top + (at.height - BAR_BTN) / 2)}px`;
          done.style.right = "auto"; done.style.left = `${Math.round(at ? at.right + 12 : ICON_AT.side + ICON_AT.size + 12)}px`; Object.assign(dArrow.style, { right: "auto", left: "-7px", borderLeft: "0", borderRight: `11px solid ${C.paper}` }); }
        const also: NoticeAction | undefined = d.also;
        const sig = JSON.stringify([d.text, act?.label, also?.label, d.side ?? ""]);
        if (sig !== doneShown) {
          doneShown = sig;
          done.style.display = "flex";
          dText.textContent = forDevice(d.text); // (the words of the device in use, `in_2809` item 4)
          choiceRow(dButtons, act ? [{ id: "go", text: act.label, title: act.title, on: false }, ...(also ? [{ id: "also", text: also.label, title: also.title, on: false }] : [])] : [], (id) => fire(id === "also" && also ? also : act!), true);
          dText.style.paddingRight = act ? "10px" : "14px";
          const from = d.fromPage ?? (d.at ? ctx.onPage(d.at) : null);
          if (from) { // (from where the thing was, up to its place under the icon)
            const box = done.getBoundingClientRect();
            const [dx, dy] = [from[0] - (box.left + box.width / 2), from[1] - (box.top + box.height / 2)];
            (done as { animate?: HTMLElement["animate"] }).animate?.([{ transform: `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(.85)`, opacity: 0.2 }, { transform: `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(1)`, opacity: 1, offset: 0.25 }, { transform: "none", opacity: 1 }], { duration: 900, easing: "ease-in-out" });
          }
        }
        if (noTarget) done.style.display = "none"; else if (done.style.display === "none") done.style.display = "flex";
      }
      // help
      const h = of("help");
      const at = h?.at ? ctx.onPage(h.at) : null;
      if (!h || !at) help.style.display = "none";
      else {
        if (helpShown !== h.text) { helpShown = h.text; help.textContent = forDevice(h.text); }
        help.style.display = "block";
        help.style.transform = `translate(${Math.round(at[0] + 12)}px, ${Math.round(at[1] - 34)}px)`;
      }
      return false;
    },
  };
}
