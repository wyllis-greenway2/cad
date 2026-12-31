// The picture over the whole window (`dec_spray_paint`): zoom and pan, and the brush's circle to take a sticker or a colour from it.
import { cardCss, textButton, onPress } from "../../ui/look.ts";
import { C, LAYER, SPACE, fontOf } from "../../shared/style.ts";

export type Taking = "sticker" | "pick";

export function createViewer(host: HTMLElement, say: { size(): number; resize(factor: number): void; take(picture: HTMLCanvasElement, x: number, y: number, r: number, as: Taking): void; /** the whole picture goes to be pinned to the model */ pin(): void }) {
  let picture: HTMLCanvasElement | null = null;
  let as: Taking = "sticker";
  /** screen pixels for one of the picture's, and where the picture's corner stands */
  let zoom = 1, left = 0, top = 0;
  let over: [number, number] | null = null;
  let held = false; // (Ctrl or Command is down: a wheel that says Ctrl with neither down is a trackpad's pinch)
  const down = new Map<number, { x: number; y: number; from: [number, number]; moved: boolean }>();

  const el = document.createElement("div");
  el.style.cssText = `position:fixed;inset:0;display:none;z-index:${LAYER.window + 1};background:#111e;touch-action:none;user-select:none;-webkit-user-select:none;font:${fontOf("body")}`;
  el.setAttribute("data-paint-viewer", "");
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;cursor:crosshair";
  const bar = document.createElement("div");
  bar.style.cssText = cardCss(`position:absolute;left:50%;top:${SPACE.loose};transform:translateX(-50%);display:flex;gap:${SPACE.close};align-items:center;white-space:nowrap`);
  const sticker = textButton("Sticker", {}), pick = textButton("Pick colour", {}), pin = textButton("Pin to model", {}), fit = textButton("Show all", {}), close = textButton("Close", {}); // i18n:ok experimental paint tool
  onPress(sticker, () => { as = "sticker"; marks(); });
  onPress(pick, () => { as = "pick"; marks(); });
  onPress(fit, () => fitIt());
  pin.addEventListener("click", () => { shut(); say.pin(); });
  close.addEventListener("click", () => shut());
  bar.append(sticker, pick, pin, fit, close);
  el.append(canvas, bar);
  host.append(el);
  for (const ev of ["pointerdown", "pointerup", "pointermove", "wheel", "click", "contextmenu"]) el.addEventListener(ev, (e) => e.stopPropagation()); // (the view behind does not take them)
  el.addEventListener("contextmenu", (e) => e.preventDefault());
  const key = (e: KeyboardEvent): void => { if (e.key === "Control" || e.key === "Meta") held = e.type === "keydown"; };
  addEventListener("keydown", key, true);
  addEventListener("keyup", key, true);
  addEventListener("blur", () => { held = false; });
  addEventListener("resize", () => draw());

  function marks(): void {
    for (const [b, on] of [[sticker, as === "sticker"], [pick, as === "pick"]] as const) { b.setAttribute("aria-pressed", String(on)); b.style.outline = on ? `2px solid ${C.teal}` : "none"; }
    draw();
  }
  function draw(): void {
    if (el.style.display === "none" || !picture) return;
    const k = devicePixelRatio || 1, w = el.clientWidth, h = el.clientHeight;
    if (canvas.width !== Math.round(w * k) || canvas.height !== Math.round(h * k)) { canvas.width = Math.round(w * k); canvas.height = Math.round(h * k); }
    const g = canvas.getContext("2d")!;
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, w, h);
    g.imageSmoothingEnabled = zoom < 4; // (far in, the picture's own squares are seen: a colour is picked exactly)
    g.drawImage(picture, left, top, picture.width * zoom, picture.height * zoom);
    if (!over) return;
    const r = as === "pick" ? 6 : say.size();
    for (const [colour, width] of [["#0008", 4], [C.teal, 2]] as const) { g.beginPath(); g.arc(over[0], over[1], r, 0, 7); g.strokeStyle = colour; g.lineWidth = width; g.stroke(); }
  }
  function fitIt(): void {
    if (!picture) return;
    zoom = Math.min(el.clientWidth / picture.width, el.clientHeight / picture.height);
    left = (el.clientWidth - picture.width * zoom) / 2; top = (el.clientHeight - picture.height * zoom) / 2;
    draw();
  }
  /** Nearer or farther, the point under `x, y` staying where it is. */
  function zoomAt(x: number, y: number, factor: number): void {
    const next = Math.max(0.05, Math.min(40, zoom * factor)), k = next / zoom;
    left = x - (x - left) * k; top = y - (y - top) * k; zoom = next;
  }
  function shut(): void { el.style.display = "none"; down.clear(); over = null; }

  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const px = Math.max(-150, Math.min(150, e.deltaY * [1, 33, 300][e.deltaMode]!));
    if (held && (e.ctrlKey || e.metaKey)) say.resize(Math.exp(-px * 0.0005));
    else zoomAt(e.clientX, e.clientY, Math.exp(-px * (e.ctrlKey ? 0.01 : 0.002)));
    over = [e.clientX, e.clientY];
    draw();
  }, { passive: false });
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    down.set(e.pointerId, { x: e.clientX, y: e.clientY, from: [e.clientX, e.clientY], moved: e.button !== 0 || down.size > 0 });
    if (down.size > 1) for (const p of down.values()) p.moved = true; // (two fingers: neither is a choice)
    over = [e.clientX, e.clientY];
    draw();
  });
  canvas.addEventListener("pointermove", (e) => {
    over = [e.clientX, e.clientY];
    const p = down.get(e.pointerId);
    if (p) {
      const other = [...down.entries()].find(([id]) => id !== e.pointerId)?.[1];
      if (Math.hypot(e.clientX - p.from[0], e.clientY - p.from[1]) > 5) p.moved = true;
      if (other) { // (two fingers: the picture follows the point between them, and their spread is the zoom)
        const was = Math.hypot(p.x - other.x, p.y - other.y), now = Math.hypot(e.clientX - other.x, e.clientY - other.y);
        left += (e.clientX - p.x) / 2; top += (e.clientY - p.y) / 2;
        if (was > 0 && now > 0) zoomAt((e.clientX + other.x) / 2, (e.clientY + other.y) / 2, now / was);
      } else if (p.moved) { left += e.clientX - p.x; top += e.clientY - p.y; }
      p.x = e.clientX; p.y = e.clientY;
    }
    draw();
  });
  const up = (e: PointerEvent): void => {
    const p = down.get(e.pointerId);
    down.delete(e.pointerId);
    if (!p || p.moved || e.type !== "pointerup" || !picture) return;
    const x = (e.clientX - left) / zoom, y = (e.clientY - top) / zoom;
    if (x < 0 || y < 0 || x >= picture.width || y >= picture.height) return;
    const taken = as;
    shut();
    say.take(picture, x, y, say.size() / zoom, taken);
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", () => { over = null; draw(); });

  return {
    open(shown: HTMLCanvasElement, taking: Taking): void { picture = shown; as = taking; el.style.display = "block"; over = null; fitIt(); marks(); },
    shut,
    get up(): boolean { return el.style.display !== "none"; },
  };
}
