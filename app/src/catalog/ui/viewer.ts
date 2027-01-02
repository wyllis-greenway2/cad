// One picture looked at closely (`dec_picture_catalogue`): the wheel or two fingers zoom, a drag moves it, and with `picking` on a drag marks
// the part to be used. It draws and says which part is marked; what is done with the part is `../start.ts`'s.
import { C, RADIUS, lineOf } from "../../shared/style.ts";

/** A part of a picture as parts of its width and height, 0 to 1: left, top, right, bottom. */
export type Part = [number, number, number, number];

/** The most the picture is magnified, in screen points to one of its own. */
const MOST = 4;

export function createViewer(img: HTMLImageElement, picked: (part: Part | null) => void) {
  const el = document.createElement("div");
  el.style.cssText = `position:relative;overflow:hidden;height:calc(100vh - 220px);min-height:240px;touch-action:none;cursor:grab;background:${C.paper};border:${lineOf(C.line)};border-radius:${RADIUS.card}`;
  const mark = document.createElement("div");
  mark.style.cssText = `position:absolute;display:none;box-sizing:border-box;border:2px solid ${C.tealStrong};box-shadow:0 0 0 100vmax rgba(0,0,0,.25);pointer-events:none`;
  img.style.cssText = "position:absolute;left:0;top:0;max-width:none;transform-origin:0 0";
  img.draggable = false; img.alt = "";
  el.append(img, mark);

  /** Screen points to one of the picture's own, and where its top left corner stands. */
  let k = 0, x = 0, y = 0, fit = 0;
  let part: Part | null = null, picking = false;
  const draw = (): void => {
    img.style.transform = `translate(${x}px,${y}px) scale(${k})`;
    mark.style.display = part ? "block" : "none";
    if (!part) return;
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    mark.style.left = `${x + part[0] * w}px`; mark.style.top = `${y + part[1] * h}px`;
    mark.style.width = `${(part[2] - part[0]) * w}px`; mark.style.height = `${(part[3] - part[1]) * h}px`;
  };
  const whole = (): void => {
    if (!img.naturalWidth || !el.clientWidth) return;
    k = fit = Math.min(el.clientWidth / img.naturalWidth, el.clientHeight / img.naturalHeight);
    x = (el.clientWidth - img.naturalWidth * k) / 2; y = (el.clientHeight - img.naturalHeight * k) / 2;
    draw();
  };
  img.addEventListener("load", whole);
  const sized = new ResizeObserver(() => { if (el.isConnected) whole(); else sized.disconnect(); });
  sized.observe(el);

  /** Zooms by `times`, the place under the pointer staying where it is. */
  const zoom = (times: number, px: number, py: number): void => {
    const to = Math.min(Math.max(MOST, fit), Math.max(fit, k * times));
    x = px - ((px - x) * to) / k; y = py - ((py - y) * to) / k; k = to;
    draw();
  };
  const at = (e: MouseEvent): [number, number] => { const box = el.getBoundingClientRect(); return [e.clientX - box.left - el.clientLeft, e.clientY - box.top - el.clientTop]; };
  el.addEventListener("wheel", (e) => { e.preventDefault(); e.stopPropagation(); zoom(Math.exp(-e.deltaY * 0.0015), ...at(e)); }, { passive: false });

  /** The fingers (or the mouse) that are down, and where each is. */
  const down = new Map<number, [number, number]>();
  let from: [number, number] | null = null;
  /** A screen place as parts of the picture, held inside it. */
  const inside = ([px, py]: [number, number]): [number, number] => {
    const unit = (v: number): number => Math.min(1, Math.max(0, v));
    return [unit((px - x) / (img.naturalWidth * k)), unit((py - y) / (img.naturalHeight * k))];
  };
  el.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    down.set(e.pointerId, at(e));
    from = picking && down.size === 1 && k ? inside(at(e)) : null;
  });
  el.addEventListener("pointermove", (e) => {
    const was = down.get(e.pointerId);
    if (!was || !k) return;
    const now = at(e);
    if (down.size > 1) {
      const other = [...down].find(([id]) => id !== e.pointerId)![1];
      const apart = (p: [number, number]): number => Math.hypot(p[0] - other[0], p[1] - other[1]);
      x += (now[0] - was[0]) / 2; y += (now[1] - was[1]) / 2;
      down.set(e.pointerId, now);
      return zoom(apart(now) / Math.max(1, apart(was)), (now[0] + other[0]) / 2, (now[1] + other[1]) / 2);
    }
    down.set(e.pointerId, now);
    if (from) {
      const to = inside(now);
      part = [Math.min(from[0], to[0]), Math.min(from[1], to[1]), Math.max(from[0], to[0]), Math.max(from[1], to[1])];
    } else { x += now[0] - was[0]; y += now[1] - was[1]; }
    draw();
  });
  const lift = (e: PointerEvent): void => {
    if (!down.delete(e.pointerId) || !from) return;
    from = null;
    // a press that hardly moved marks nothing
    if (part && ((part[2] - part[0]) * img.naturalWidth < 8 || (part[3] - part[1]) * img.naturalHeight < 8)) part = null;
    draw();
    picked(part);
  };
  el.addEventListener("pointerup", lift);
  el.addEventListener("pointercancel", lift);

  return {
    el,
    /** With it on a drag marks a part; off, it moves the picture and the mark is gone. */
    pick(on: boolean): void { picking = on; el.style.cursor = on ? "crosshair" : "grab"; if (!on) { part = null; draw(); picked(null); } },
    whole,
  };
}
