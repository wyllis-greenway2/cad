// What the Mesh detail tool shows in the bar (`dec_mesh_detail`): a slider over the choices, and how many triangles.
import { C } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";

export function createMeshDetailUi(on: { set(percent: number): void; step(which: "undo" | "redo"): void }) {
  const el = document.createElement("label");
  el.style.cssText = `display:none;flex:none;align-items:center;gap:8px;white-space:nowrap;color:${C.ink};font:inherit`;
  const words = document.createElement("span"), slider = document.createElement("input"), count = document.createElement("span");
  slider.type = "range"; slider.min = "0"; slider.step = "1"; slider.style.cssText = `width:130px;accent-color:${C.teal};touch-action:pan-y`;
  count.style.color = C.faded;
  el.append(words, slider, count);
  let stops: readonly number[] = [];
  const chosen = (): number => stops[Number(slider.value)] ?? 100;
  slider.addEventListener("input", () => { count.textContent = `${chosen()}%`; });
  // (the mesh is made again when the slider is let go: a large one takes a moment)
  slider.addEventListener("change", () => on.set(chosen()));
  // (the slider holds the keys once used, so Undo and Redo are heard here)
  slider.addEventListener("keydown", (e) => {
    const key = e.key.toLowerCase();
    if (e.key.startsWith("Arrow")) return e.stopPropagation();
    if (!(e.ctrlKey || e.metaKey) || (key !== "z" && key !== "y")) return;
    e.preventDefault(); e.stopPropagation();
    on.step(key === "y" || e.shiftKey ? "redo" : "undo");
  });
  return {
    els: [el] as readonly HTMLElement[],
    show(of: { stops: readonly number[]; percent: number; triangles: number; warning: string | null }): void {
      stops = of.stops;
      el.style.display = "inline-flex";
      words.textContent = t("Mesh detail");
      slider.max = String(stops.length - 1);
      slider.value = String(stops.indexOf(of.percent));
      count.textContent = `${of.percent}% · ${of.triangles.toLocaleString()} ${t("triangles")}`;
      el.title = of.warning ? t(of.warning) : "";
      count.style.color = of.warning ? C.ink : C.faded;
    },
    hide(): void { el.style.display = "none"; },
  };
}
