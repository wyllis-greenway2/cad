// Matching points (`dec_spray_paint`): the sticker stands beside the model; a feature is pressed on it, then where it belongs on the body. Each pair carries a number, shown on both.
import { onPress, cardCss, textButton } from "../../ui/look.ts";
import { C, LAYER, SHADOW, SPACE, fontOf } from "../../shared/style.ts";

type Pt = [number, number];

export function createMatcher(host: HTMLElement, say: { picked(on: Pt): void; set(): void; back(): void; cancel(): void }) {
  const card = document.createElement("div");
  card.style.cssText = cardCss(`position:fixed;right:${SPACE.loose};top:64px;display:none;z-index:${LAYER.window};box-shadow:${SHADOW.frame};font:${fontOf("body")};width:min(380px,46vw);box-sizing:border-box;user-select:none;-webkit-user-select:none`);
  for (const ev of ["pointerdown", "pointerup", "pointermove", "wheel", "click", "contextmenu"]) card.addEventListener(ev, (e) => e.stopPropagation()); // (the view behind does not take them)
  const words = document.createElement("div");
  const view = document.createElement("canvas");
  view.width = view.height = 760;
  view.style.cssText = `width:100%;aspect-ratio:1;margin-top:${SPACE.close};cursor:crosshair;touch-action:none;display:block`;
  const set = textButton("Set sticker", {}); // i18n:ok experimental paint tool
  const back = textButton("Undo point", {}); // i18n:ok experimental paint tool
  const cancel = textButton("Cancel", {});
  onPress(set, () => say.set());
  onPress(back, () => say.back());
  onPress(cancel, () => say.cancel());
  const row = document.createElement("div");
  row.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.close};margin-top:${SPACE.close}`;
  row.append(set, back, cancel);
  card.append(words, view, row);
  const dots = document.createElement("div");
  dots.style.cssText = `position:fixed;left:0;top:0;pointer-events:none;z-index:${LAYER.control}`;
  host.append(dots, card);

  const picture = document.createElement("canvas");
  let marks: Pt[] = [], waiting: Pt | null = null;
  // (the part of the picture seen: its middle, and how far it is magnified)
  let zoom = 1, mid: Pt = [0, 0];
  const g = view.getContext("2d")!;
  const onView = (p: Pt): Pt => [((p[0] - mid[0]) * zoom + 1) * 380, (1 - (p[1] - mid[1]) * zoom) * 380];
  const fromView = (x: number, y: number): Pt => [(x / 380 - 1) / zoom + mid[0], (1 - y / 380) / zoom + mid[1]];
  function draw(): void {
    g.clearRect(0, 0, 760, 760);
    const [x0, y0] = onView([-1, 1]);
    g.drawImage(picture, x0, y0, 760 * zoom, 760 * zoom);
    const all = waiting ? [...marks, waiting] : marks;
    g.lineWidth = 4; g.font = "bold 30px sans-serif";
    all.forEach((p, i) => {
      const [x, y] = onView(p);
      g.strokeStyle = waiting && i === marks.length ? "#ffd400" : "#00d0b8";
      g.beginPath(); g.arc(x, y, 12, 0, 7); g.moveTo(x - 20, y); g.lineTo(x - 5, y); g.moveTo(x + 5, y); g.lineTo(x + 20, y); g.moveTo(x, y - 20); g.lineTo(x, y - 5); g.moveTo(x, y + 5); g.lineTo(x, y + 20); g.stroke();
      g.strokeStyle = "#000"; g.fillStyle = "#fff"; g.strokeText(String(i + 1), x + 14, y - 14); g.fillText(String(i + 1), x + 14, y - 14);
    });
    words.textContent = waiting ? "Now click the same spot on the model" : marks.length < 2 ? "Click a feature on the picture (2 points or more)" : "Click another feature, or set the sticker"; // i18n:ok experimental paint tool
  }
  let held: { id: number; x: number; y: number; mid: Pt; moved: boolean } | null = null;
  const at = (e: PointerEvent): [number, number] => { const r = view.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 760, ((e.clientY - r.top) / r.height) * 760]; };
  view.addEventListener("pointerdown", (e) => { const [x, y] = at(e); held = { id: e.pointerId, x, y, mid: [...mid], moved: false }; view.setPointerCapture(e.pointerId); });
  view.addEventListener("pointermove", (e) => {
    if (held?.id !== e.pointerId) return;
    const [x, y] = at(e);
    if (Math.hypot(x - held.x, y - held.y) > 10) held.moved = true;
    if (held.moved) { mid = [held.mid[0] - (x - held.x) / 380 / zoom, held.mid[1] + (y - held.y) / 380 / zoom]; draw(); }
  });
  view.addEventListener("pointerup", (e) => {
    const was = held;
    held = null;
    if (was?.id !== e.pointerId || was.moved) return;
    const p = fromView(...at(e));
    if (Math.abs(p[0]) > 1 || Math.abs(p[1]) > 1) return;
    waiting = p; draw(); say.picked(p);
  });
  view.addEventListener("pointercancel", () => { held = null; });
  view.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = view.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 760, y = ((e.clientY - r.top) / r.height) * 760, under = fromView(x, y);
    zoom = Math.max(1, Math.min(8, zoom * Math.exp(-Math.max(-150, Math.min(150, e.deltaY)) * 0.002)));
    mid = zoom === 1 ? [0, 0] : [under[0] - (x / 380 - 1) / zoom, under[1] - (1 - y / 380) / zoom]; // (what is under the pointer stays there)
    draw();
  }, { passive: false });

  return {
    open(stamp: { size: number; data: Uint8ClampedArray }): void {
      picture.width = picture.height = stamp.size;
      picture.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(stamp.data), stamp.size, stamp.size), 0, 0);
      zoom = 1; mid = [0, 0]; marks = []; waiting = null;
      card.style.display = "block";
      draw();
    },
    /** the pairs made, and the point of the picture still waiting for its spot */
    update(on: readonly Pt[], next: Pt | null): void { marks = [...on]; waiting = next; draw(); },
    /** the numbers on the model, at these places of the page */
    spots(list: readonly Pt[]): void {
      // (a small ring at the very spot, the number off to one side: the feature stays to be seen)
      dots.replaceChildren(...list.flatMap(([x, y], i) => {
        const ring = document.createElement("div"), tag = document.createElement("div");
        ring.style.cssText = `position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%);width:8px;height:8px;box-sizing:border-box;border-radius:50%;border:2px solid ${C.teal};box-shadow:0 0 0 1px #fff`;
        tag.textContent = String(i + 1);
        tag.style.cssText = `position:absolute;left:${x + 9}px;top:${y - 25}px;min-width:16px;height:16px;border-radius:8px;background:${C.teal};color:#fff;box-shadow:0 0 0 1px #fff;display:flex;align-items:center;justify-content:center;font:bold 11px sans-serif`;
        return [ring, tag];
      }));
    },
    close(): void { card.style.display = "none"; dots.replaceChildren(); },
  };
}
