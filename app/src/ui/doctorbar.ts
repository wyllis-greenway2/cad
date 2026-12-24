// The bar of the file doctor's preview (`dec_mesh_restore`): what was found, the coarse shape or the restored one, saving the restored one as a file, and a cross that puts the preview away.
import { floatingBarCss, smallPill, barSign } from "./previewbar.ts";
import { settings } from "../shared/settings.ts";
import { t } from "../shared/i18n.ts";

export interface DoctorBarView { curves: number; moved: number; after: boolean; /** the model was changed after the import: the file holds the mesh as it came in */ changed: boolean }
export interface DoctorBarHandlers { show(after: boolean): void; save(format: "stl" | "3mf"): void; close(): void }

export function createDoctorBar(host: HTMLElement, h: DoctorBarHandlers) {
  const bar = document.createElement("div");
  bar.style.cssText = floatingBarCss(settings.assembly.barLiftPx) + ";flex-wrap:wrap;justify-content:center;max-width:94vw";
  bar.setAttribute("data-doctor-bar", "");
  const words = document.createElement("div");
  words.style.cssText = "flex:0 0 100%;text-align:center";
  const said = document.createElement("div"), how = document.createElement("div"), note = document.createElement("div");
  how.textContent = "Tap a teal surface to keep it as it was. Amber is left as it was";
  note.textContent = "Saved as it was imported: later changes are not included";
  how.style.opacity = note.style.opacity = ".7";
  words.append(said, how, note);
  const button = (label: string, run: () => void): HTMLButtonElement => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label; b.style.cssText = smallPill({}, "flex:none");
    b.addEventListener("click", () => { run(); b.blur(); });
    return b;
  };
  const before = button("Before", () => h.show(false)), after = button("After", () => h.show(true));
  const x = document.createElement("span");
  x.textContent = "✕"; x.title = "Close the preview (Esc)"; x.style.cssText = barSign();
  x.addEventListener("pointerup", (e) => { e.stopPropagation(); h.close(); });
  bar.append(words, before, after, button("Save STL", () => h.save("stl")), button("Save 3MF", () => h.save("3mf")), x);
  host.appendChild(bar);
  for (const ev of ["pointerdown", "pointerup", "pointermove", "wheel"]) bar.addEventListener(ev, (e) => e.stopPropagation()); // (the page behind does not take them)
  bar.style.display = "none";
  return {
    update(v: DoctorBarView | null) {
      if (!v) { bar.style.display = "none"; return; }
      bar.style.display = "flex";
      said.textContent = t("{0} curved surfaces restored, edges move up to {1} mm", v.curves, Number(v.moved.toPrecision(2)));
      note.style.display = v.changed ? "" : "none";
      before.style.fontWeight = v.after ? "" : "700"; after.style.fontWeight = v.after ? "700" : "";
    },
  };
}
