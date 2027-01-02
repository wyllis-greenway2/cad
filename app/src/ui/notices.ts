// THE ONE RENDERER OF NOTICES (`in_665`, `dec_ui_unification`): draws the list `interaction/notice.ts` describes. Each kind has its place and look, but they are made here, by one code, and a notice with a button
// reports it the same way whichever kind it is. Nothing else in the page puts words on the screen for the person (a dialog and the settings page are pages, not notices).
import { WHITE_PILL, ICON_AT, COARSE, BAR_BTN, choiceRow, pillShape, pulseWarn, warnMark, messageCross } from "./look.ts";
import { t as tr, language, capitalFirst } from "../shared/i18n.ts";
import { slot } from "./slot.ts";
import { createLongHint } from "./longhint.ts";
import type { Notice, NoticeAction } from "../interaction/notice.ts";
import { createStack, createDismissal } from "../interaction/noticestack.ts";
import type { Intent } from "../shared/input.ts";
import { C, CONTROL, LAYER, PULSE_ROOM, SPACE } from "../shared/style.ts";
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
  refusal.style.cssText = WHITE_PILL + `;top:max(64px, var(--under-list, 0px));left:50%;transform:translateX(-50%);max-width:92vw;height:auto;min-height:${BAR_BTN}px;padding-block:${SPACE.close};white-space:normal;max-height:30vh`; // (the words wrap, never cut off, `in_2809` item 3)
  const rHint = createLongHint(true);
  const rText = rHint.el;
  const rButtons = document.createElement("span");
  refusal.dataset.guidePart = "refusal"; // (the guide points at its button)
  const refusalAway = createDismissal(), doneAway = createDismissal(); // (the cross of each, `in_3488`)
  refusal.append(rText, rButtons, messageCross(() => { refusalAway.dismiss(); onChange(); }));
  refusal.addEventListener("pointerenter", () => hold?.());
  refusal.addEventListener("pointermove", () => hold?.());
  refusal.addEventListener("pointerdown", (e) => e.stopPropagation());
  host.appendChild(refusal);
  let hold: (() => void) | null = null;
  // what the app did by itself, with the button that takes it back (`in_1997`): a pill to the right of the History icon, upper left, with a small arrow at the icon, because that is where the thing went
  // (`in_2001`). It comes from the place in the scene the thing was, so the eye is led from there to the icon.
  const done = document.createElement("div");
  // (white, as high as the button in it and as the History icon, level with it: a white strip with the arrow, the words and the button, `in_3002`)
  const DONE_TOP = ICON_AT.top, ARROW_TOP = Math.round(BAR_BTN / 2 - 7);
  done.style.cssText = WHITE_PILL + `;top:${DONE_TOP}px;left:${ICON_AT.side + ICON_AT.size + 12}px;max-width:80vw;overflow:visible;z-index:${LAYER.doneNotice};height:auto;min-height:${BAR_BTN}px;padding:0 0 0 ${SPACE.wide};gap:0;white-space:normal`; // (the words wrap, never cut off, `in_2809` item 3)
  const dArrow = document.createElement("div");
  dArrow.style.cssText = `position:absolute;left:-7px;top:${ARROW_TOP}px;width:0;height:0;border-top:7px solid transparent;border-bottom:7px solid transparent;border-right:11px solid ${C.paper}`; // (to the right of the icon, pointing at it, `in_2003`; the base goes 4 px in under the pill's body, `in_2952`: at 8 px it could show a seam)
  const dText = document.createElement("span");
  dText.style.cssText = `padding:${SPACE.tight} ${SPACE.loose} ${SPACE.tight} 0`;
  const dButtons = document.createElement("span");
  dButtons.style.cssText = "position:relative"; // (placed, and after the arrow, so it is drawn over it: the arrow's base runs in under the pill, and a button at that edge keeps its border whole)
  done.append(dArrow, dText, dButtons, messageCross(() => { doneAway.dismiss(); onChange(); }));
  let doneHold: (() => void) | null = null;
  let doneShown = "";
  done.addEventListener("pointerenter", () => doneHold?.());
  done.addEventListener("pointermove", () => doneHold?.());
  done.addEventListener("pointerdown", (e) => e.stopPropagation());
  host.appendChild(done);
  // the help on an arrow: it only draws, the pointer passes through it
  const help = document.createElement("div");
  help.style.cssText = pillShape({ size: "small", height: CONTROL.small, shadow: true, min: 0 }, `position:fixed;left:0;top:0;display:none;pointer-events:none;z-index:${LAYER.window}`); // (a tip is the small round pill, never pressed, `dec_control_styles`)
  host.appendChild(help);
  // (the old "Working…" bubble is gone, `in_2817`: every wait is the ring and its words in the bottom line, `ui/spinner.ts`; `main.ts` decides when one is on)
  const statusHint = createLongHint(); // (the bottom line wraps and, on a finger, a long one shows its first sentence with a control for the rest, `in_2809` item 3)
  // The messages fold away by themselves (`in_3190`, `interaction/noticestack.ts`): the newest stands open, then the message button of the bar holds it with every other that holds now; the ✕ dismisses (`in_3488`).
  const stack = createStack();
  let stackButton = false, stackDot = false, stackWarn = false, stackList: readonly Notice[] = [], onChange: () => void = () => {};
  let wake: ReturnType<typeof setTimeout> | null = null, wakeAt = 0;
  status.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") stack.hold(true); });
  status.addEventListener("pointerleave", () => { stack.hold(false); onChange(); });
  let refusalShown = "";
  let statusShown = "";
  let helpShown = "";

  return {
    /** The words of the bottom line when nothing else is to say (the page's own: while it loads). */
    /** the page draws again when a message is folded */
    onChange(cb: () => void): void { onChange = cb; },
    /** The message button of the bar's row: whether it is there, a dot for words not yet seen, and whether it asks to be pressed. */
    folded(): { on: boolean; dot: boolean; warn: boolean } { return { on: stackButton, dot: stackDot, warn: stackWarn }; },
    /** The round icon buttons of the bottom line's status (the pencil and the eye of a selected sketch): they stand in the row of the bar's controls with the others, not in the words' line (`in_2970`). */
    inline(): { icon?: string; label?: string; title: string; pulse?: "warn"; run: () => void }[] { return inlineNow.map((a) => ({ ...(a.icon ? { icon: a.icon } : { label: a.label }), title: a.title, ...(a.pulse ? { pulse: a.pulse } : {}), run: () => fire(a) })); },
    /** The message button was pressed: every message is opened, or shut again. */
    unfold(): void { stack.toggle(stackList); statusShown = ""; onChange(); },
    /** The same words were said again: they are open again. (The pills have their own: anything said would bring a dismissed one back.) */
    again(text: string): void { stack.again(text); },
    /** A change was refused anew: its pill is shown again, though its cross was pressed for the one before. */
    refusedAgain(): void { refusalAway.again(); },
    say(text: string): void { const line = document.createElement("div"); line.textContent = forDevice(text); status.replaceChildren(line); }, // (a box, as every message is)
    /** The box the help fills while shown (what the constraint bubbles give way to, `in_261`). */
    helpRect(): DOMRect | null { return help.style.display === "none" ? null : help.getBoundingClientRect(); },
    /** Draw the notices. Returns true while one wants more frames (none does now: the wait sign is the spinner's, `in_2817`). */
    update(list: readonly Notice[], ctx: NoticeContext): boolean {
      const of = (k: Notice["kind"]) => list.find((n) => n.kind === k);
      // status: the bottom line, above the operation bar of a finger and clear of the X Y Z buttons
      stackList = list;
      const f = stack.fold(list, ctx.now);
      stackButton = f.button; stackDot = f.dot; stackWarn = f.warn;
      if (wake !== null && (f.next === null || f.next !== wakeAt)) { clearTimeout(wake); wake = null; }
      if (f.next !== null && wake === null) { wakeAt = f.next; wake = setTimeout(() => { wake = null; onChange(); }, Math.max(0, f.next - ctx.now) + 20); }
      const rowOf = (n: Notice): NoticeAction[] => [n.action, n.also].filter((a): a is NoticeAction => !!a && !!(a.icon || a.bar)); // (icon buttons, and the words ones marked `bar`)
      // (the bar's buttons (Link, the pencil, the eye) stay in its row whether their words are open or folded, `in_3185`, `in_3187`)
      inlineNow = list.flatMap((n) => (n.kind === "status" ? rowOf(n) : [])).filter((a, i, l) => l.findIndex((b) => b.label === a.label && b.icon === a.icon) === i);
      const stSig = JSON.stringify([f.shown.map((n) => [n.text, !!n.lesson, !!n.whole, [n.action, n.also].map((a) => (a && !a.icon && !a.bar ? [a.label, a.pulse ?? ""] : null))]), ctx.touch || COARSE, language.code]);
      if (stSig !== statusShown) {
        statusShown = stSig;
        status.textContent = "";
        status.style.color = "";
        f.shown.forEach((n, i) => {
          const line = document.createElement("div");
          if (n.lesson) line.dataset.lesson = ""; // (the guide's words: kept sharp while the circle menu is open)
          const words = tr(n.text); // (in the language chosen, `dec_languages`; a refusal is told by its English words)
          if (words) { const hint = i === 0 ? statusHint : createLongHint(); hint.set(capitalFirst(words), (ctx.touch || COARSE) && !n.whole); line.append(hint.el); } // (a capital first letter: `in_2671`)
          if (words && ERROR_WORDS.test(n.text)) line.prepend(warnMark()); // (a refusal has the red icon before its words, a success is as it is)
          const stay = [n.action, n.also].filter((a): a is NoticeAction => !!a && !a.icon && !a.bar); // (what is not in the bar's row stands after the words)
          if (stay.length) {
            const row = document.createElement("span");
            row.style.cssText = `margin-left:${SPACE.wide};display:inline-flex`;
            choiceRow(row, stay.map((a, k) => ({ id: String(k), text: tr(a.label), title: a.title, on: false })), (id) => fire(stay[Number(id)]!));
            stay.forEach((a, k) => { if (a.pulse === "warn") pulseWarn(row.children[k] as HTMLElement); });
            line.append(row);
          }
          line.append(messageCross(() => { stack.dismiss(n, stackList); statusShown = ""; onChange(); })); // (every message has one, `in_3488`)
          status.append(line);
        });
        if (!f.shown.length) statusHint.set("", false);
      }
      const strip = (status.parentElement ?? status).offsetHeight; // (the one strip at the very bottom holds the words and the tool bar, `in_2166`)
      document.documentElement.style.setProperty("--status-h", `${strip}px`); // (the X Y Z buttons stand above it: the bar is always there, empty or not, so nothing jumps, `in_2164`)
      // refusal
      const r = of("refusal");
      const rAway = refusalAway.hidden(r ? JSON.stringify([r.text, r.action?.label, r.beside]) : null);
      if (!r || rAway) { refusal.style.display = "none"; refusalShown = ""; hold = null; }
      else {
        const bubble = r.beside ? ctx.bubble(r.beside) : null;
        if (bubble) { // beside the constraint that stopped it: to its right (to its left at the edge of the page)
          const w = refusal.offsetWidth || 260;
          const right = bubble.right + 8 + w <= window.innerWidth, fits = right || bubble.left - 8 - w >= 4;
          const left = right ? bubble.right + 8 : Math.max(4, bubble.left - 8 - w);
          // (neither side has room, a phone: over it, else under it, so the two never cover each other's buttons)
          const h = refusal.offsetHeight || BAR_BTN, top = fits ? bubble.top + bubble.height / 2 - 18 : bubble.top - 8 - h >= 4 ? bubble.top - 8 - h : bubble.bottom + 8;
          Object.assign(refusal.style, { top: `${Math.max(4, Math.round(top))}px`, left: `${Math.round(left)}px`, transform: "none" });
        } else Object.assign(refusal.style, { top: "max(64px, var(--under-list, 0px))", left: "50%", transform: "translateX(-50%)" });
        const act: NoticeAction | undefined = r.action;
        hold = act?.hold ? () => send(act.hold!) : null;
        const also: NoticeAction | undefined = r.also; // (a second button: the move made of the mated bodies together, `in_2691` question 18 b)
        const sig = JSON.stringify([r.text, act?.label, also?.label, ctx.touch || COARSE]);
        if (sig !== refusalShown) {
          refusalShown = sig;
          refusal.style.display = "flex";
          rHint.set(r.text, ctx.touch || COARSE);
          rText.style.display = r.text ? "" : "none"; // (a refusal with no words is the button alone, beside the constraint that flashes, `in_1199`)
          choiceRow(rButtons, act ? [...(also ? [{ id: "also", text: also.label, title: also.title, on: false }] : []), { id: "go", text: act.label, title: act.title, on: false }] : [], (id) => fire(id === "also" && also ? also : act!));
        }
      }
      // done
      const d = of("done");
      const dAway = doneAway.hidden(d ? JSON.stringify([d.text, d.side, d.at, d.fromPage]) : null);
      if (!d || dAway) { done.style.display = "none"; doneShown = ""; doneHold = null; }
      else {
        const act: NoticeAction | undefined = d.action;
        doneHold = act?.hold ? () => send(act.hold!) : null;
        const menuSide = d.side === "menu"; // (beside the ⋯ button, to its left, the arrow on the right: the same pill)
        const envRect = d.side === "env" ? document.querySelector('[data-guide="env"]')?.getBoundingClientRect() : null; // (under the guide bar's button of the way of working, the arrow up at it, `in_2875`)
        done.style.top = `${DONE_TOP}px`;
        Object.assign(dArrow.style, { top: `${ARROW_TOP}px`, borderTop: "7px solid transparent", borderBottom: "7px solid transparent" });
        dArrow.style.display = "";
        const under = !d.side ? slot.bottom() : 0; // (the History list is open where the pill points: it stands under the list, with no arrow, `in_4221`)
        const noTarget = d.side === "env" && (!envRect || envRect.width < 4); // (the bar is not there: nothing to point at)
        if (noTarget) { /* hidden below */ }
        else if (under) { done.style.top = `${Math.round(under + 8)}px`; done.style.right = "auto"; done.style.left = `${ICON_AT.side}px`; dArrow.style.display = "none"; }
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
          choiceRow(dButtons, act ? [{ id: "go", text: act.label, title: act.title, on: false }, ...(also ? [{ id: "also", text: also.label, title: also.title, on: false }] : [])] : [], (id) => fire(id === "also" && also ? also : act!));
          dText.style.paddingRight = act ? SPACE.loose : SPACE.wide;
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
        help.style.display = "inline-flex";
        help.style.transform = `translate(${Math.round(at[0] + 12)}px, ${Math.round(at[1] - 34)}px)`;
      }
      return false;
    },
  };
}
