// Exit Isolation (`in_3093`): the breathing button that shows the isolated-away bodies again. One stands at the bottom of the page all the while bodies are isolated, whatever else is open, and one on each such body's row in the lists.
import { onPress, pillCss, pulsePill } from "./look.ts";
import { CONTROL, TEXT_SIZE, SPACE } from "../shared/style.ts";

/** where a button of the bottom bar stands: after the operation's controls, hidden until there is something for it to do */
const IN_BAR = ";align-self:center;display:none"; // (no `order`: it put them after XYZ at the right end of the row, out of the centred middle, `in_3539`)
/** Every button of this file: the round pill with its words (`dec_control_styles`); `css` is what one has of its own. */
function wordButton(words: string, title: string, press: () => void, css = ""): HTMLButtonElement {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = words;
  b.title = title;
  b.style.cssText = `${pillCss()};flex:none${css}`;
  onPress(b, press);
  return b;
}

export function exitIsolationButton(press: () => void, where: "bar" | "row"): HTMLButtonElement {
  const b = wordButton("Exit Isolation", "Exit isolate: show the other bodies again", press, where === "row" ? `;height:${CONTROL.small}px;min-height:0;padding:0 ${SPACE.loose};font-size:${TEXT_SIZE.note}` : "");
  pulsePill(b);
  return b;
}

/** A way out of a view at the bottom of the page: a breathing button, there while `update` says so (`data-on`: the bar stays up for it). */
function leaveButton(host: HTMLElement, words: string, title: string, mark: "exitExploded" | "back3d" | "backModeling" | "reassemble", press: () => void) {
  const b = wordButton(words, title, press, IN_BAR);
  b.dataset[mark] = "1";
  pulsePill(b);
  host.appendChild(b);
  return {
    els: [b],
    update(on: boolean): void {
      b.style.display = on ? "inline-flex" : "none";
      if (on) b.dataset.on = "1"; else delete b.dataset.on;
    },
  };
}

/** Exit Exploded View (`dec_feature_assembly_aids`): at the bottom of the page all the while the view is exploded. */
export const createExitExplodedButton = (host: HTMLElement, press: () => void) => leaveButton(host, "Exit Exploded View", "Back to the assembled view (Esc)", "exitExploded", press);

/** The way back from an applied explosion: at the bottom of the page all the while the bodies are apart. */
export const createReassembleButton = (host: HTMLElement, press: () => void) => leaveButton(host, "Reassemble", "Put the bodies back together", "reassemble", press);

/** Back to 3D (`dec_drawings`): at the bottom of the page all the while a drawing is open. */
export const createBackTo3dButton = (host: HTMLElement, press: () => void) => leaveButton(host, "Back to 3D", "Leave the drawing for the 3D model", "back3d", press);

/** The same way out of the Split and key part screen (`dec_split_screen`). */
export const createBackToModelingButton = (host: HTMLElement, press: () => void) => leaveButton(host, "Back to modeling", "Leave the splitter for the 3D model", "backModeling", press);

/** Mesh to CAD in the bar (`dec_mesh_to_cad`): while a mesh it can read is selected and nothing else is going on. */
export function createMeshCadButton(host: HTMLElement, press: () => void) {
  const b = wordButton("Mesh to CAD", "Build this mesh again as CAD", press, IN_BAR);
  b.dataset.meshCad = "1";
  host.appendChild(b);
  return { els: [b], update(on: boolean): void { b.style.display = on ? "inline-flex" : "none"; } };
}

/** The one at the bottom of the page, in the bar, under everything else there: Isolate while whole bodies are selected (`in_3095`), Exit Isolation all the while they are isolated. */
export function createIsolateButtons(host: HTMLElement, press: () => void) {
  const exit = exitIsolationButton(press, "bar");
  exit.dataset.exitIsolate = "1";
  const enter = wordButton("Isolate", "Isolate", press);
  enter.dataset.isolate = "1";
  for (const b of [enter, exit]) { b.style.alignSelf = "center"; b.style.display = "none"; host.appendChild(b); }
  return {
    els: [enter, exit],
    update(isolated: boolean, can: boolean): void {
      exit.style.display = isolated ? "inline-flex" : "none";
      enter.style.display = can ? "inline-flex" : "none";
      if (isolated) exit.dataset.on = "1"; else delete exit.dataset.on;
    },
  };
}

/** Select similar, Group and Ungroup in the bar, while the bubbles beside the selection offer them (`shown`: the ids on offer). */
export function createGroupButtons(host: HTMLElement, press: (id: string) => void) {
  const made = ([["select:similar", "Select similar"], ["select:group", "Group"], ["select:ungroup", "Ungroup"]] as const).map(([id, words]) => {
    const b = wordButton(words, words, () => press(id), IN_BAR);
    host.appendChild(b);
    return { id, b };
  });
  return { els: made.map((m) => m.b), update(shown: readonly string[]): void { for (const { id, b } of made) b.style.display = shown.includes(id) ? "inline-flex" : "none"; } };
}
