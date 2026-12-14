// THE ONE RENDERER OF NOTICES (`in_665`, `dec_ui_unification`): draws the list `interaction/notice.ts` describes. Each kind has its place and look, but they are made here, by one code, and a notice with a button
// reports it the same way whichever kind it is. Nothing else in the page puts words on the screen for the person (a dialog and the settings page are pages, not notices).
import { PILL, ICON_AT, COARSE, TOUCH_MIN, choiceRow, roundButton, onPress } from "./look.ts";
import { createLongHint } from "./longhint.ts";
import type { Notice, NoticeAction } from "../interaction/notice.ts";
import type { Intent } from "../shared/input.ts";
import { C, LAYER, PULSE_ROOM, RADIUS, SPACE, fontOf, lineOf } from "../shared/style.ts";
import { forDevice } from "../shared/words.ts";

export interface NoticeContext {
  /** a point of the scene as a place on the page */
  onPage: (p: NonNullable<Notice["at"]>) => [number, number] | null;
  /** the box of a constraint's bubble on the page, when it is shown */
  bubble: (id: string) => DOMRect | null;
  touch: boolean;
  now: number;
}

/** The wait before "Refining…" shows (ms): on a request not yet answered; after a slow answer; and how long the sign stays once nothing is waited for. First values, the human's to set (`dec_arrow_ghost`). */
const CANCEL_AFTER_MS = 3000; // (how long the working sign has been up before it offers Cancel)
const REFINE_WAIT_MS = 700, REFINE_SLOW_WAIT_MS = 250, REFINE_HOLD_MS = 500;
/** The words that open a message saying something did not happen. */
const ERROR_WORDS = /^(can.?t|cannot|could not|couldn.?t|nothing|no |not |needs|need |limit of|too |bad |refus|failed|unable|nowhere|the kept copy could not)/i;
export function createNotices(host: HTMLElement, status: HTMLElement, send: (i: Intent) => void, delayMs = 350, lead?: HTMLElement) {
  /** a button's press: it runs what it holds, or sends its intent */
  const fire = (a: NoticeAction): void => { if (a.run) a.run(); else if (a.intent) send(a.intent); };
  Object.assign(status.style, { paddingBlock: `${PULSE_ROOM}px`, marginBlock: `-${PULSE_ROOM}px` }); // (the bottom line scrolls when it is tall, which cuts what is drawn outside its box: a button in it that flashes keeps its whole glow, nothing moves, `in_2751`)
  // the refusal: a pill with its words and the button that goes through
  const refusal = document.createElement("div");
  refusal.style.cssText = PILL + `;top:64px;left:50%;transform:translateX(-50%);max-width:92vw;height:auto;min-height:${COARSE ? TOUCH_MIN : 36}px;padding-top:6px;padding-bottom:6px;white-space:normal;max-height:30vh`; // (the words wrap, never cut off, `in_2749` item 3)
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
  done.style.cssText = PILL + `;top:${ICON_AT.top + 2}px;left:${ICON_AT.side + ICON_AT.size + 12}px;max-width:80vw;overflow:visible;z-index:${LAYER.doneNotice};height:auto;min-height:${COARSE ? TOUCH_MIN : 36}px;padding-top:6px;padding-bottom:6px;white-space:normal`; // (the words wrap, never cut off, `in_2749` item 3)
  const dArrow = document.createElement("div");
  dArrow.style.cssText = `position:absolute;left:-7px;top:11px;width:0;height:0;border-top:7px solid transparent;border-bottom:7px solid transparent;border-right:8px solid ${C.pill}`; // (to the right of the icon, pointing at it, `in_2003`)
  const dText = document.createElement("span");
  const dButtons = document.createElement("span");
  done.append(dArrow, dText, dButtons);
  let doneHold: (() => void) | null = null;
  let doneShown = "";
  done.addEventListener("pointerenter", () => doneHold?.());
  done.addEventListener("pointermove", () => doneHold?.());
  done.addEventListener("pointerdown", (e) => e.stopPropagation());
  host.appendChild(done);
  // the help on an arrow: it only draws, the pointer passes through it
  const help = document.createElement("div");
  help.style.cssText = `position:fixed;left:0;top:0;display:none;padding:4px 10px;border-radius:${RADIUS.help};background:${C.noticeDark};color:${C.onDark};font:${fontOf("notice")};white-space:nowrap;pointer-events:none;z-index:${LAYER.window};box-shadow:0 1px 6px ${C.shade25}`;
  host.appendChild(help);
  // the working sign: it shows only after a short wait, so quick answers do not flash it
  const busy = document.createElement("div");
  busy.style.cssText = `position:fixed;left:50%;top:70px;transform:translateX(-50%);display:none;align-items:center;gap:${SPACE.row};padding:6px 14px;border-radius:${RADIUS.tag};background:${C.paper};border:${lineOf(C.lineSoft)};box-shadow:0 1px 8px ${C.shade15};font:${fontOf("body")};color:${C.ink};pointer-events:none;z-index:${LAYER.window}`;
  const spin = document.createElement("div");
  spin.style.cssText = `width:14px;height:14px;border-radius:${RADIUS.circle};border:${lineOf(C.line, "bold")};border-top-color:${C.teal}`;
  const bText = document.createTextNode("Working…");
  // Cancel: shown once the sign has been up for CANCEL_AFTER_MS, so a quick answer never offers it (`dec_work_limits_hold`)
  const bCancel = document.createElement("button");
  bCancel.textContent = "Cancel";
  bCancel.style.cssText = `display:none;margin-left:4px;padding:2px 10px;border-radius:${RADIUS.chip};border:${lineOf(C.lineSoft)};background:${C.fillPage};color:${C.ink};font:${fontOf("notice")};cursor:pointer`;
  bCancel.addEventListener("pointerdown", (e) => e.stopPropagation());
  bCancel.addEventListener("click", (e) => { e.stopPropagation(); if (cancelIntent) send(cancelIntent); });
  let cancelIntent: Intent | null = null;
  busy.append(spin, bText, bCancel);
  host.appendChild(busy);
  let since: number | null = null;
  let shownSign = false;
  let softSign = false;
  let lastBusy: number | null = null;
  const statusHint = createLongHint(); // (the bottom line wraps and, on a finger, a long one shows its first sentence with a control for the rest, `in_2749` item 3)
  let refusalShown = "";
  let statusShown = "";
  let helpShown = "";

  return {
    /** The words of the bottom line when nothing else is to say (the page's own: while it loads). */
    say(text: string): void { status.textContent = forDevice(text); if (lead) status.prepend(lead); /* (the loading ring stands before the words, `in_2754`) */ },
    /** The box the help fills while shown (what the constraint bubbles give way to, `in_261`). */
    helpRect(): DOMRect | null { return help.style.display === "none" ? null : help.getBoundingClientRect(); },
    /** Draw the notices. Returns true while one wants more frames (the working sign turns). */
    update(list: readonly Notice[], ctx: NoticeContext): boolean {
      const of = (k: Notice["kind"]) => list.find((n) => n.kind === k);
      // status: the bottom line, above the operation bar of a finger and clear of the X Y Z buttons
      const st = of("status"); // (a status with a button, `in_2143`: the words, and the button after them)
      const stSig = JSON.stringify([st?.text ?? "", st?.action?.label ?? "", st?.action?.icon ?? "", st?.also?.label ?? "", ctx.touch || COARSE]);
      if (stSig !== statusShown) {
        statusShown = stSig;
        const words = st?.text ?? "";
        status.textContent = "";
        if (lead) status.append(lead); // (the loading ring stays at the front of the line when it is rewritten, `in_2754`)
        if (words) { statusHint.set(words.charAt(0).toUpperCase() + words.slice(1), ctx.touch || COARSE); status.append(statusHint.el); } else statusHint.set("", false); // (a capital first letter: `in_2671`)
        status.style.color = ERROR_WORDS.test(words) ? C.red : ""; // (a refusal in red, a success as it is)
        if (st?.action) {
          const act = st.action, row = document.createElement("span");
          row.style.cssText = "margin-left:14px;display:inline-flex";
          const also = st.also; // (a second button after the first: a cross section plane's "Sketch on this plane" beside its cut switch, `in_2704`)
          if (act.icon) { const b = roundButton({ icon: act.icon, title: act.title }); onPress(b, () => fire(act)); row.append(b); row.style.marginLeft = words ? "14px" : "0"; } // (an icon alone, no words: a cross section plane's way to a sketch on it, `in_2756`)
          else choiceRow(row, [{ id: "go", text: act.label, title: act.title, on: true }, ...(also ? [{ id: "also", text: also.label, title: also.title, on: true }] : [])], (id) => fire(id === "also" && also ? also : act));
          status.append(row);
        }
      } else if (!st && status.textContent) { status.textContent = ""; if (lead) status.append(lead); }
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
          choiceRow(rButtons, act ? [...(also ? [{ id: "also", text: also.label, title: also.title, on: true }] : []), { id: "go", text: act.label, title: act.title, on: also ? false : true }] : [], (id) => fire(id === "also" && also ? also : act!));
        }
      }
      // done
      const d = of("done");
      if (!d) { done.style.display = "none"; doneShown = ""; doneHold = null; }
      else {
        const act: NoticeAction | undefined = d.action;
        doneHold = act?.hold ? () => send(act.hold!) : null;
        const menuSide = d.side === "menu"; // (beside the ⋯ button, to its left, the arrow on the right: the same pill)
        done.style.top = `${ICON_AT.top + 2}px`;
        if (menuSide) { done.style.left = "auto"; done.style.right = `${ICON_AT.side + ICON_AT.size + 12}px`; Object.assign(dArrow.style, { left: "auto", right: "-7px", borderRight: "0", borderLeft: `8px solid ${C.pill}` }); }
        else { done.style.right = "auto"; done.style.left = `${ICON_AT.side + ICON_AT.size + 12}px`; Object.assign(dArrow.style, { right: "auto", left: "-7px", borderLeft: "0", borderRight: `8px solid ${C.pill}` }); }
        const sig = JSON.stringify([d.text, act?.label, menuSide]);
        if (sig !== doneShown) {
          doneShown = sig;
          done.style.display = "flex";
          dText.textContent = forDevice(d.text); // (the words of the device in use, `in_2749` item 4)
          choiceRow(dButtons, act ? [{ id: "go", text: act.label, title: act.title, on: true }] : [], () => fire(act!));
          const from = d.fromPage ?? (d.at ? ctx.onPage(d.at) : null);
          if (from) { // (from where the thing was, up to its place under the icon)
            const box = done.getBoundingClientRect();
            const [dx, dy] = [from[0] - (box.left + box.width / 2), from[1] - (box.top + box.height / 2)];
            (done as { animate?: HTMLElement["animate"] }).animate?.([{ transform: `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(.85)`, opacity: 0.2 }, { transform: `translate(${Math.round(dx)}px, ${Math.round(dy)}px) scale(1)`, opacity: 1, offset: 0.25 }, { transform: "none", opacity: 1 }], { duration: 900, easing: "ease-in-out" });
          }
        }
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
      // busy: a sign for the picture of an operation being dragged ("Refining…", `soon`) does not blink with each answer (`dec_arrow_ghost`): it waits REFINE_WAIT_MS on one request that has not been answered
      // (REFINE_SLOW_WAIT_MS when the last answer was slow), the wait starts over with every answer, and once shown it stays until nothing has been waited for for REFINE_HOLD_MS
      const b = of("busy");
      if (!b) {
        if (shownSign && softSign && lastBusy !== null && ctx.now - lastBusy < REFINE_HOLD_MS) return true; // (the answers come one after another: the sign stays through the gaps between them)
        since = null; shownSign = false; softSign = false; lastBusy = null; busy.style.display = "none"; return false;
      }
      since ??= ctx.now;
      lastBusy = ctx.now;
      softSign = !!b.soon;
      const wait = b.soon ? (b.slow ? REFINE_SLOW_WAIT_MS : REFINE_WAIT_MS) : delayMs;
      if (ctx.now - since >= wait) shownSign = true;
      const show = shownSign;
      busy.style.display = show ? "flex" : "none";
      bText.textContent = forDevice(b.text);
      const offer = show && !!b.action && ctx.now - since >= CANCEL_AFTER_MS;
      cancelIntent = b.action?.intent ?? null;
      bCancel.style.display = offer ? "" : "none";
      busy.style.pointerEvents = offer ? "auto" : "none";
      if (show) spin.style.transform = `rotate(${Math.round(((ctx.now - since) / 4) % 360)}deg)`;
      return true;
    },
  };
}
