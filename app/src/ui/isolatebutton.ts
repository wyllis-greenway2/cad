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

/** Exit Exploded View (`dec_feature_assembly_aids`): the same breathing button, at the bottom of the page all the while the view is exploded. */
export function createExitExplodedButton(host: HTMLElement, press: () => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = "Exit Exploded View";
  b.title = "Back to the assembled view (Esc)";
  b.dataset.exitExploded = "1";
  b.style.cssText = `${pillCss("light", "bar")};flex:none;white-space:nowrap;cursor:pointer;order:3;align-self:center;display:none`;
  pulsePill(b);
  b.addEventListener("pointerdown", (e) => e.stopPropagation());
  b.addEventListener("click", (e) => { e.stopPropagation(); press(); });
  host.appendChild(b);
  return {
    els: [b],
    update(exploded: boolean): void {
      b.style.display = exploded ? "inline-flex" : "none";
      if (exploded) b.dataset.on = "1"; else delete b.dataset.on;
    },
  };
}

/** Back to 3D (`dec_drawings`): the same breathing button, at the bottom of the page all the while a drawing is open. */
export function createBackTo3dButton(host: HTMLElement, press: () => void) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = "Back to 3D";
  b.title = "Leave the drawing for the 3D model";
  b.dataset.back3d = "1";
  b.style.cssText = `${pillCss("light", "bar")};flex:none;white-space:nowrap;cursor:pointer;order:3;align-self:center;display:none`;
  pulsePill(b);
  b.addEventListener("pointerdown", (e) => e.stopPropagation());
  b.addEventListener("click", (e) => { e.stopPropagation(); press(); });
  host.appendChild(b);
  return { els: [b], update(open: boolean): void { b.style.display = open ? "inline-flex" : "none"; if (open) b.dataset.on = "1"; else delete b.dataset.on; } };
}

/** The one at the bottom of the page, in the bar, under everything else there: Isolate while whole bodies are selected (`in_3095`), Exit Isolation all the while they are isolated. */
export function createIsolateButtons(host: HTMLElement, press: () => void) {
  const exit = exitIsolationButton(press, "bar");
  exit.dataset.exitIsolate = "1";
  const enter = document.createElement("button");
  enter.type = "button";
  enter.textContent = "Isolate";
  enter.title = "Isolate";
  enter.dataset.isolate = "1";
  enter.style.cssText = `${pillCss("light", "bar")};flex:none;white-space:nowrap;cursor:pointer`;
  enter.addEventListener("pointerdown", (e) => e.stopPropagation());
  enter.addEventListener("click", (e) => { e.stopPropagation(); press(); });
  for (const b of [enter, exit]) { b.style.order = "3"; b.style.alignSelf = "center"; b.style.display = "none"; host.appendChild(b); }
  return {
    els: [enter, exit],
    update(isolated: boolean, can: boolean): void {
      exit.style.display = isolated ? "inline-flex" : "none";
      enter.style.display = can ? "inline-flex" : "none";
      if (isolated) exit.dataset.on = "1"; else delete exit.dataset.on;
    },
  };
}

/** Group and Ungroup in the bar, while the bubbles beside the selection offer them (`shown`: the ids on offer). */
export function createGroupButtons(host: HTMLElement, press: (id: string) => void) {
  const made = ([["select:group", "Group"], ["select:ungroup", "Ungroup"]] as const).map(([id, words]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = words;
    b.title = words;
    b.style.cssText = `${pillCss("light", "bar")};flex:none;white-space:nowrap;cursor:pointer;order:3;align-self:center;display:none`;
    b.addEventListener("pointerdown", (e) => e.stopPropagation());
    b.addEventListener("click", (e) => { e.stopPropagation(); press(id); });
    host.appendChild(b);
    return { id, b };
  });
  return { els: made.map((m) => m.b), update(shown: readonly string[]): void { for (const { id, b } of made) b.style.display = shown.includes(id) ? "inline-flex" : "none"; } };
}
