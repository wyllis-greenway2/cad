// The bar of the file doctor's preview (`dec_mesh_restore`): what was found, the coarse shape or the restored one, applying the restored one to the part, and a cross that puts the preview away.
import { floatingBarCss, smallPill, barSign } from "./previewbar.ts";
import { settings } from "../shared/settings.ts";
import { t } from "../shared/i18n.ts";

export interface DoctorBarView { curves: number; moved: number; after: boolean; /** nothing to smooth: the mesh is only to be made a solid part */ fine: boolean; /** some of the surfaces were not made out */ unsure?: boolean }
export interface DoctorBarHandlers { show(after: boolean): void; apply(): void; close(): void }

/** The words for what was found: one surface is said as one. */
export const restoredSaid = (curves: number, moved: number): string => (curves === 1 ? t("1 curved surface restored, edges move up to {0} mm", Number(moved.toPrecision(2))) : t("{0} curved surfaces restored, edges move up to {1} mm", curves, Number(moved.toPrecision(2))));

export function createDoctorBar(host: HTMLElement, h: DoctorBarHandlers) {
  const bar = document.createElement("div");
  bar.style.cssText = floatingBarCss(settings.assembly.barLiftPx) + ";flex-wrap:wrap;justify-content:center;max-width:94vw";
  bar.setAttribute("data-doctor-bar", "");
  const words = document.createElement("div");
  words.style.cssText = "flex:0 0 100%;min-width:0;text-align:center;white-space:normal"; // (the sentence wraps: the pill itself does not, so on a phone it ran off both sides)
  const said = document.createElement("div"), how = document.createElement("div");
  how.textContent = "Tap a teal surface to keep it as it was. Amber is left as it was";
  how.style.opacity = ".7";
  words.append(said, how);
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
  const apply = button("Apply", () => h.apply());
  apply.title = "Make this part the restored solid";
  bar.append(words, before, after, apply, x);
  host.appendChild(bar);
  for (const ev of ["pointerdown", "pointerup", "pointermove", "wheel"]) bar.addEventListener(ev, (e) => e.stopPropagation()); // (the page behind does not take them)
  bar.style.display = "none";
  return {
    update(v: DoctorBarView | null) {
      if (!v) { bar.style.display = "none"; return; }
      bar.style.display = "flex";
      said.textContent = v.fine ? (v.unsure ? t("Some surfaces could not be made out: making this a solid part may not work") : t("This mesh is already fine: it can be made a solid part you can edit")) : restoredSaid(v.curves, v.moved);
      for (const e of [how, before, after]) e.style.display = v.fine ? "none" : "";
      apply.textContent = v.fine ? "Make solid" : "Apply";
      apply.title = v.fine ? "Make this part a solid" : "Make this part the restored solid";
      before.style.fontWeight = v.after ? "" : "700"; after.style.fontWeight = v.after ? "700" : "";
    },
  };
}
