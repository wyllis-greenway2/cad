// Exit Isolation (`in_3093`): the breathing button that shows the isolated-away bodies again. One stands at the bottom of the page all the while bodies are isolated, whatever else is open, and one on each such body's row in the lists.
import { pillCss, pulsePill } from "./look.ts";
import { TEXT_SIZE } from "../shared/style.ts";

export function exitIsolationButton(press: () => void, where: "bar" | "row"): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = "Exit Isolation";
  b.title = "Exit isolate: show the other bodies again";
  b.style.cssText = `${pillCss("light", "bar")};flex:none;white-space:nowrap;cursor:pointer${where === "row" ? `;height:26px;min-height:0;padding:0 10px;font-size:${TEXT_SIZE.note}` : ""}`;
  pulsePill(b);
  b.addEventListener("pointerdown", (e) => e.stopPropagation());
  b.addEventListener("click", (e) => { e.stopPropagation(); press(); });
  return b;
}

/** The one at the bottom of the page: in the bar, under everything else there. */
export function createExitIsolation(host: HTMLElement, press: () => void) {
  const b = exitIsolationButton(press, "bar");
  b.dataset.exitIsolate = "1";
  b.style.order = "3";
  b.style.alignSelf = "center";
  b.style.display = "none";
  host.appendChild(b);
  return {
    update(on: boolean): void {
      b.style.display = on ? "inline-flex" : "none";
      if (on) b.dataset.on = "1"; else delete b.dataset.on;
    },
  };
}
