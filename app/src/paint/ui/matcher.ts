// Matching points (`dec_spray_paint`): the sticker stands beside the model; a feature is pressed on it and on the body, in either order. Each pair carries a number, shown on both, and can be
// dragged to where it belongs better.
import { onPress, cardCss, textButton } from "../../ui/look.ts";
import { C, LAYER, SHADOW, SPACE, fontOf } from "../../shared/style.ts";

type Pt = [number, number];

export function createMatcher(host: HTMLElement, say: { picked(on: Pt): void; /** the picture's point `i` was dragged */ moved(i: number, on: Pt): void; /** a dragged point of the picture was let go */ dropped(): void; set(): void; back(): void; cancel(): void; open(): void; /** Ctrl and the wheel over the card: the part that goes on, larger or smaller; false when Ctrl is not down */ area(px: number): boolean }) {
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
  const other = textButton("Open picture…", {}); // i18n:ok experimental paint tool
  other.addEventListener("click", () => say.open()); // (on the click itself: a file window opens only from one)
  const row = document.createElement("div");
  row.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.close};margin-top:${SPACE.close}`;
  row.append(set, back, cancel, other);
  card.append(words, view, row);
  const dots = document.createElement("div");
  dots.style.cssText = `position:fixed;left:0;top:0;pointer-events:none;z-index:${LAYER.control}`;
  host.append(dots, card);

  let picture: HTMLCanvasElement | null = null;
  /** the part of the picture that goes on: a circle */
  let area: { c: Pt; r: number } | null = null;
  // (the picture's longer side runs from -1 to 1)
  const half = (): Pt => (picture ? [picture.width / Math.max(picture.width, picture.height), picture.height / Math.max(picture.width, picture.height)] : [0, 0]);
  let marks: Pt[] = [], waiting: Pt | null = null;
  /** a spot of the body waits for its feature on the picture */
  let spotted = false;
  // (the part of the picture seen: its middle, and how far it is magnified)
  let zoom = 1, mid: Pt = [0, 0];
  const g = view.getContext("2d")!;
  const onView = (p: Pt): Pt => [((p[0] - mid[0]) * zoom + 1) * 380, (1 - (p[1] - mid[1]) * zoom) * 380];
  const fromView = (x: number, y: number): Pt => [(x / 380 - 1) / zoom + mid[0], (1 - y / 380) / zoom + mid[1]];
  function draw(): void {
    g.clearRect(0, 0, 760, 760);
    const [w, h] = half();
    if (picture) { const [x0, y0] = onView([-w, h]); g.drawImage(picture, x0, y0, 760 * zoom * w, 760 * zoom * h); }
    if (area) {
      const [x, y] = onView(area.c);
      g.lineWidth = 3; g.strokeStyle = "#00d0b8"; g.setLineDash([12, 8]);
      g.beginPath(); g.arc(x, y, area.r * 380 * zoom, 0, 7); g.stroke(); g.setLineDash([]);
    }
    const all = waiting ? [...marks, waiting] : marks;
    g.lineWidth = 4; g.font = "bold 30px sans-serif";
    all.forEach((p, i) => {
      const [x, y] = onView(p);
      g.strokeStyle = waiting && i === marks.length ? "#ffd400" : "#00d0b8";
      g.beginPath(); g.arc(x, y, 12, 0, 7); g.moveTo(x - 20, y); g.lineTo(x - 5, y); g.moveTo(x + 5, y); g.lineTo(x + 20, y); g.moveTo(x, y - 20); g.lineTo(x, y - 5); g.moveTo(x, y + 5); g.lineTo(x, y + 20); g.stroke();
      g.strokeStyle = "#000"; g.fillStyle = "#fff"; g.strokeText(String(i + 1), x + 14, y - 14); g.fillText(String(i + 1), x + 14, y - 14);
    });
    words.textContent = !picture ? "Open a picture to pin to the model" : waiting ? "Now click the same spot on the model" : spotted ? "Now click the same feature on the picture" : marks.length < 2 ? "Click a feature on the picture or the model (2 pairs or more). Scroll zooms, drag moves" : "Ctrl + scroll changes the circled part that goes on. Drag a number to adjust"; // i18n:ok experimental paint tool
  }
  let held: { id: number; x: number; y: number; mid: Pt; moved: boolean; /** the point under the press: dragged, not the picture */ pin: number } | null = null;
  const at = (e: PointerEvent): [number, number] => { const r = view.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * 760, ((e.clientY - r.top) / r.height) * 760]; };
  view.addEventListener("pointerdown", (e) => {
    const [x, y] = at(e), all = waiting ? [...marks, waiting] : marks;
    const pin = all.findIndex((p) => { const [px, py] = onView(p); return Math.hypot(px - x, py - y) < 28; });
    held = { id: e.pointerId, x, y, mid: [...mid], moved: false, pin };
    view.setPointerCapture(e.pointerId);
  });
  view.addEventListener("pointermove", (e) => {
    if (held?.id !== e.pointerId) return;
    const [x, y] = at(e);
    if (Math.hypot(x - held.x, y - held.y) > 10) held.moved = true;
    if (!held.moved) return;
    if (held.pin < 0) mid = [held.mid[0] - (x - held.x) / 380 / zoom, held.mid[1] + (y - held.y) / 380 / zoom];
    else {
      const [u, v] = fromView(x, y), [w, h] = half(), p: Pt = [Math.max(-w, Math.min(w, u)), Math.max(-h, Math.min(h, v))];
      if (held.pin < marks.length) marks[held.pin] = p; else waiting = p;
      say.moved(held.pin, p);
    }
    draw();
  });
  view.addEventListener("pointerup", (e) => {
    const was = held;
    held = null;
    if (was && was.pin >= 0) say.dropped();
    if (was?.id !== e.pointerId || was.moved || was.pin >= 0) return;
    const p = fromView(...at(e));
    if (Math.abs(p[0]) > half()[0] || Math.abs(p[1]) > half()[1]) return;
    waiting = p; draw(); say.picked(p);
  });
  view.addEventListener("pointercancel", () => { held = null; say.dropped(); });
  view.addEventListener("wheel", (e) => {
    e.preventDefault();
    if (e.ctrlKey && say.area(e.deltaY)) return;
    const r = view.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * 760, y = ((e.clientY - r.top) / r.height) * 760, under = fromView(x, y);
    zoom = Math.max(1, Math.min(24, zoom * Math.exp(-Math.max(-150, Math.min(150, e.deltaY)) * 0.002)));
    mid = zoom === 1 ? [0, 0] : [under[0] - (x / 380 - 1) / zoom, under[1] - (1 - y / 380) / zoom]; // (what is under the pointer stays there)
    draw();
  }, { passive: false });

  return {
    open(shown: HTMLCanvasElement | null): void {
      if (shown !== picture) { picture = shown; zoom = 1; mid = [0, 0]; }
      marks = []; waiting = null; spotted = false; area = null;
      card.style.display = "block";
      draw();
    },
    /** the pairs made, the picture's point waiting for its spot, and whether a spot of the body waits for its point */
    update(on: readonly Pt[], next: Pt | null, spot: boolean, part: { c: Pt; r: number } | null): void { marks = [...on]; waiting = next; spotted = spot; area = part; draw(); },
    /** the numbers on the model, at these places of the page */
    spots(list: readonly Pt[], lastWaits: boolean): void {
      // (a small ring at the very spot, the number off to one side: the feature stays to be seen)
      dots.replaceChildren(...list.flatMap(([x, y], i) => {
        const ring = document.createElement("div"), tag = document.createElement("div");
        const tint = lastWaits && i === list.length - 1 ? "#d9a400" : C.teal;
        ring.style.cssText = `position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%);width:8px;height:8px;box-sizing:border-box;border-radius:50%;border:2px solid ${tint};box-shadow:0 0 0 1px #fff`;
        tag.textContent = String(i + 1);
        tag.style.cssText = `position:absolute;left:${x + 9}px;top:${y - 25}px;min-width:16px;height:16px;border-radius:8px;background:${tint};color:#fff;box-shadow:0 0 0 1px #fff;display:flex;align-items:center;justify-content:center;font:bold 11px sans-serif`;
        return [ring, tag];
      }));
    },
    close(): void { card.style.display = "none"; dots.replaceChildren(); },
  };
}
