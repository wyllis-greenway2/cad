// THE MESSAGE OF A TITLE BLOCK FIELD (`in_2746`): a strip in the full width bottom bar that says what a typed or linked field did ("Field Material on all 3 sheets updated to Steel") and offers the one button that follows from it
// (Break link, Link matching field names). It only shows what it is told (`inv_no_logic_in_ui`) and goes by itself after a while.
import { textButton, messageCross } from "./look.ts";
import { C, SPACE, fontOf } from "../shared/style.ts";

export function createFieldNote(host: HTMLElement) {
  const bar = document.createElement("div");
  bar.dataset.msgbox = ""; // (a box of its own above the row, as a message is)
  bar.style.cssText = `display:none;align-items:center;gap:${SPACE.row};min-width:0;color:${C.ink};font:${fontOf("body", "strong")}`;
  const words = document.createElement("span");
  words.style.cssText = "flex:1;min-width:0;overflow-wrap:anywhere";
  bar.appendChild(words);
  const cross = messageCross(() => hide()); // (every message has one, `in_3488`)
  bar.appendChild(cross);
  host.appendChild(bar);
  let timer = 0;
  let button: HTMLElement | null = null;
  const hide = (): void => { clearTimeout(timer); bar.style.display = "none"; };
  return {
    /** Say `text`, with a button `action` if there is one; it goes after `secs` seconds. */
    show(text: string, action?: { label: string; run: () => void }, secs = 14): void {
      clearTimeout(timer);
      words.textContent = text;
      button?.remove(); button = null;
      if (action) { button = textButton(action.label, { click: () => { hide(); action.run(); } }); button.style.cssText += `;padding:${SPACE.close} ${SPACE.loose};min-height:30px;white-space:nowrap`; bar.insertBefore(button, cross); }
      bar.style.display = "flex";
      timer = window.setTimeout(hide, secs * 1000);
    },
    hide,
  };
}
