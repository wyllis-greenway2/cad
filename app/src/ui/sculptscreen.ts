// The sculpting screen (`dec_sculpt`): the body alone, brushed with a finger or the mouse. A drag on the body sculpts; a drag beside it, the right button or two fingers turn the view. It shows what `interaction/sculpt.ts` holds.
import { textButton } from "./look.ts";
import type { Sculpting, Brush, Detail, Point } from "../interaction/sculpt.ts";
import { C, LAYER, SPACE, fontOf } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";

const FOV = 0.7;

export function createSculptScreen(host: HTMLElement, say: { done(): void; cancel(): void }) {
  const veil = document.createElement("div");
  veil.style.cssText = `position:fixed;inset:0;display:none;flex-direction:column;background:${C.paper};z-index:${LAYER.dialog};font:${fontOf("page")}`;
  const stage = document.createElement("div");
  stage.style.cssText = "position:relative;flex:1;min-height:0";
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;touch-action:none";
  const ring = document.createElement("div");
  ring.style.cssText = `position:absolute;border:1.5px solid ${C.pale};outline:1px solid #000;border-radius:50%;pointer-events:none;display:none;transform:translate(-50%,-50%)`;
  const info = document.createElement("div");
  info.style.cssText = `position:absolute;left:${SPACE.row};top:${SPACE.row};pointer-events:none`;
  const panel = document.createElement("div");
  panel.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.row};align-items:center;justify-content:center;padding:${SPACE.row};padding-bottom:calc(${SPACE.row} + env(safe-area-inset-bottom))`;
  stage.append(canvas, ring, info);
  veil.append(stage, panel);
  host.appendChild(veil);

  // ---- the controls
  let brush: Brush = "add", detail: Detail = "medium", mirror = false, wire = false;
  const toggle = (label: string, on: () => boolean, press: () => void): HTMLButtonElement => {
    const b = textButton(label, { click: () => { press(); refresh(); } });
    buttons.push([b, on]);
    panel.append(b);
    return b;
  };
  const buttons: [HTMLButtonElement, () => boolean][] = [];
  const refresh = (): void => {
    for (const [b, on] of buttons) { const is = on(); b.setAttribute("aria-pressed", String(is)); b.style.outline = is ? `2px solid ${C.teal}` : "none"; }
    dirty = true;
  };
  for (const [id, label] of [["add", "Add material"], ["sub", "Remove material"], ["smooth", "Smooth"], ["flat", "Flatten"]] as const) toggle(label, () => brush === id, () => { brush = id; });
  const slider = (label: string, min: number, max: number, value: number): HTMLInputElement => {
    const wrap = document.createElement("label");
    wrap.style.cssText = `display:flex;align-items:center;gap:${SPACE.tight}`;
    const name = document.createElement("span");
    name.textContent = t(label);
    const input = document.createElement("input");
    input.type = "range"; input.min = String(min); input.max = String(max); input.step = "0.5"; input.value = String(value);
    input.style.width = "110px";
    wrap.append(name, input);
    panel.append(wrap);
    return input;
  };
  const size = slider("Brush size", 1, 20, 8), strength = slider("Strength", 5, 100, 40);
  for (const [id, label] of [["coarse", "Coarse"], ["medium", "Medium"], ["fine", "Fine"]] as const) toggle(label, () => detail === id, () => { detail = id; });
  toggle("Mirror", () => mirror, () => { mirror = !mirror; });
  toggle("Show triangles", () => wire, () => { wire = !wire; });
  const undoButton = textButton("Undo", { click: () => { if (job?.undo()) stale = dirty = true; } });
  panel.append(undoButton, textButton("Cancel", { click: () => say.cancel() }), textButton("Done", { tone: "primary", click: () => say.done() }));

  // ---- drawing
  const gl = canvas.getContext("webgl2", { antialias: true });
  const program = (vs: string, fs: string): WebGLProgram => {
    const p = gl!.createProgram()!;
    for (const [type, src] of [[gl!.VERTEX_SHADER, vs], [gl!.FRAGMENT_SHADER, fs]] as const) { const s = gl!.createShader(type)!; gl!.shaderSource(s, `#version 300 es\nprecision highp float;\n${src}`); gl!.compileShader(s); gl!.attachShader(p, s); } // i18n:ok the graphics card's own language
    gl!.bindAttribLocation(p, 0, "p"); gl!.bindAttribLocation(p, 1, "n"); gl!.linkProgram(p);
    return p;
  };
  const solid = gl && program("in vec3 p, n; uniform mat4 view, proj; out vec3 vn; void main(){ vn = mat3(view)*n; gl_Position = proj*view*vec4(p,1.); }",
    "in vec3 vn; out vec4 o; void main(){ vec3 n = normalize(vn); float d = max(dot(n, normalize(vec3(-.4,.6,.7))),0.); o = vec4(vec3(.55,.66,.78)*(.4+.6*d), 1.); }");
  const lines = gl && program("in vec3 p; uniform mat4 view, proj; void main(){ gl_Position = proj*view*vec4(p,1.); gl_Position.z -= .0004*gl_Position.w; }", "out vec4 o; void main(){ o = vec4(0.,0.,0.,.45); }");
  const vao = gl?.createVertexArray() ?? null, pbuf = gl?.createBuffer() ?? null, nbuf = gl?.createBuffer() ?? null, ibuf = gl?.createBuffer() ?? null, lbuf = gl?.createBuffer() ?? null;
  let counts = [0, 0];
  let job: Sculpting | null = null;
  let stale = false, dirty = false;
  let yaw = 0.5, pitch = 0.4, far = 100;

  const upload = (): void => {
    const b = job!.buffers();
    gl!.bindVertexArray(vao);
    for (const [buf, data, slot] of [[pbuf, b.vertices, 0], [nbuf, b.normals, 1]] as const) { gl!.bindBuffer(gl!.ARRAY_BUFFER, buf); gl!.bufferData(gl!.ARRAY_BUFFER, data, gl!.DYNAMIC_DRAW); gl!.enableVertexAttribArray(slot); gl!.vertexAttribPointer(slot, 3, gl!.FLOAT, false, 0, 0); }
    gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, ibuf); gl!.bufferData(gl!.ELEMENT_ARRAY_BUFFER, b.triangles, gl!.DYNAMIC_DRAW);
    counts = [b.triangles.length, 0];
    if (wire) {
      const edges = new Uint32Array(b.triangles.length * 2);
      for (let i = 0; i < b.triangles.length; i += 3) for (let k = 0; k < 3; k++) { const x = b.triangles[i + k]!, y = b.triangles[i + ((k + 1) % 3)]!; if (x < y) { edges[counts[1]!] = x; edges[counts[1]! + 1] = y; counts[1]! += 2; } }
      gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, lbuf); gl!.bufferData(gl!.ELEMENT_ARRAY_BUFFER, edges, gl!.DYNAMIC_DRAW);
    }
  };
  /** The eye and the three directions of the view (up is Z, as in the model). */
  const camera = () => {
    const cp = Math.cos(pitch);
    const back: Point = [cp * Math.sin(yaw), -cp * Math.cos(yaw), Math.sin(pitch)], right: Point = [Math.cos(yaw), Math.sin(yaw), 0];
    const up: Point = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
    const eye = back.map((x, i) => job!.centre[i]! + x * far) as Point;
    return { back, right, up, eye };
  };
  const draw = (): void => {
    const w = Math.round(canvas.clientWidth * devicePixelRatio), h = Math.round(canvas.clientHeight * devicePixelRatio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    upload();
    const { back, right, up, eye } = camera(), d = (a: Point): number => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2]);
    const view = [right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, d(right), d(up), d(back), 1];
    const f = 1 / Math.tan(FOV / 2), near = job!.half / 100, end = far + job!.half * 10;
    const proj = [(f * h) / w, 0, 0, 0, 0, f, 0, 0, 0, 0, (end + near) / (near - end), -1, 0, 0, (2 * end * near) / (near - end), 0];
    gl!.viewport(0, 0, w, h);
    gl!.clearColor(0, 0, 0, 0); gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT); gl!.enable(gl!.DEPTH_TEST);
    for (const [p, count, buf, mode] of [[solid, counts[0]!, ibuf, gl!.TRIANGLES], [lines, wire ? counts[1]! : 0, lbuf, gl!.LINES]] as const) {
      if (!count) continue;
      gl!.useProgram(p);
      gl!.uniformMatrix4fv(gl!.getUniformLocation(p!, "view"), false, view); gl!.uniformMatrix4fv(gl!.getUniformLocation(p!, "proj"), false, proj);
      if (p === lines) { gl!.enable(gl!.BLEND); gl!.blendFunc(gl!.SRC_ALPHA, gl!.ONE_MINUS_SRC_ALPHA); } else gl!.disable(gl!.BLEND);
      gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, buf); gl!.drawElements(mode, count, gl!.UNSIGNED_INT, 0);
    }
    const n = job!.count();
    info.textContent = n.full ? t("triangle limit reached: the brush shapes but adds no detail") : t("{0} of {1} triangles", n.triangles.toLocaleString("en-US"), n.most.toLocaleString("en-US"));
    undoButton.disabled = !job!.canUndo();
  };
  const frame = (): void => {
    if (!job) return;
    if (pending.length) work();
    if (dirty || stale) { dirty = stale = false; draw(); }
    requestAnimationFrame(frame);
  };

  // ---- the pointer
  const sight = (x: number, y: number): { eye: Point; dir: Point } => {
    const { back, right, up, eye } = camera(), k = (Math.tan(FOV / 2) * 2) / canvas.clientHeight;
    const sx = (x - canvas.clientWidth / 2) * k, sy = (canvas.clientHeight / 2 - y) * k;
    const d = [0, 1, 2].map((i) => right[i]! * sx + up[i]! * sy - back[i]!), l = Math.hypot(...d);
    return { eye, dir: d.map((v) => v / l) as Point };
  };
  const under = (x: number, y: number): Point | null => { const s = sight(x, y); return job!.pick(s.eye, s.dir); };
  const pointers = new Map<number, { x: number; y: number }>();
  const pending: { x: number; y: number; brush: Brush }[] = [];
  let stroke: { id: number; last: { x: number; y: number }; brush: Brush; moved: number } | null = null;
  const work = (): void => {
    const t0 = performance.now();
    while (pending.length && performance.now() - t0 < 40) {
      const p = pending.shift()!, at = under(p.x, p.y);
      if (!at) continue;
      job!.dab(p.brush, at, Number(size.value), Number(strength.value) / 100, detail, mirror);
      stale = true;
    }
    if (pending.length > 40) pending.splice(0, pending.length - 40); // (too slow to keep up: the oldest are left out)
  };
  const where = (e: PointerEvent): { x: number; y: number } => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const showRing = (p: { x: number; y: number }): void => {
    const at = under(p.x, p.y);
    if (!at) { ring.style.display = "none"; return; }
    const { back, eye } = camera(), depth = -[0, 1, 2].reduce((s, i) => s + (at[i]! - eye[i]!) * back[i]!, 0);
    const px = ((Number(size.value) / depth) * canvas.clientHeight) / Math.tan(FOV / 2);
    Object.assign(ring.style, { display: "block", left: `${p.x}px`, top: `${p.y}px`, width: `${px}px`, height: `${px}px` });
  };
  const zoom = (k: number): void => { far = Math.min(job!.half * 12, Math.max(job!.half * 0.6, far * k)); dirty = true; };
  const turn = (dx: number, dy: number): void => { yaw -= dx * 0.008; pitch = Math.min(1.5, Math.max(-1.5, pitch + dy * 0.008)); ring.style.display = "none"; dirty = true; };
  canvas.addEventListener("pointerdown", (e) => {
    if (!job) return;
    canvas.setPointerCapture(e.pointerId);
    const p = where(e);
    pointers.set(e.pointerId, p);
    if (pointers.size === 2) { // a second finger: it was not a stroke
      if (stroke && stroke.moved < 25) { job.abort(); stale = true; }
      stroke = null; pending.length = 0; return;
    }
    if (e.button === 0 && under(p.x, p.y)) {
      const now: Brush = e.shiftKey ? "smooth" : e.ctrlKey || e.metaKey ? (brush === "add" ? "sub" : "add") : brush;
      job.stroke();
      stroke = { id: e.pointerId, last: p, brush: now, moved: 0 };
      pending.push({ ...p, brush: now });
      showRing(p);
    }
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!job) return;
    const p = where(e), was = pointers.get(e.pointerId);
    if (!was) { if (e.pointerType === "mouse") showRing(p); return; }
    if (pointers.size >= 2) {
      const other = [...pointers].find(([id]) => id !== e.pointerId)![1];
      zoom(Math.hypot(was.x - other.x, was.y - other.y) / Math.max(1, Math.hypot(p.x - other.x, p.y - other.y)));
      turn((p.x - was.x) / 2, (p.y - was.y) / 2);
    } else if (stroke && stroke.id === e.pointerId) {
      const dx = p.x - stroke.last.x, dy = p.y - stroke.last.y, d = Math.hypot(dx, dy), gap = 6;
      for (let s = gap; s <= d; s += gap) pending.push({ x: stroke.last.x + (dx * s) / d, y: stroke.last.y + (dy * s) / d, brush: stroke.brush });
      if (d >= gap) { const used = Math.floor(d / gap) * gap; stroke.last = { x: stroke.last.x + (dx * used) / d, y: stroke.last.y + (dy * used) / d }; stroke.moved += used; }
      showRing(p);
    } else turn(p.x - was.x, p.y - was.y);
    pointers.set(e.pointerId, p);
  });
  const lift = (e: PointerEvent): void => {
    pointers.delete(e.pointerId);
    if (stroke && stroke.id === e.pointerId) { while (pending.length) work(); job?.end(); stroke = null; dirty = true; }
    if (e.pointerType !== "mouse") ring.style.display = "none";
  };
  canvas.addEventListener("pointerup", lift);
  canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); if (job) zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  // while the screen is open the page's own keys are not heard
  addEventListener("keydown", (e) => {
    if (!job) return;
    e.stopImmediatePropagation();
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") { e.preventDefault(); if (job.undo()) stale = true; }
    else if (e.key === "Escape") { e.preventDefault(); say.cancel(); }
  }, true);
  new ResizeObserver(() => { dirty = true; }).observe(stage);

  return {
    /** False when this browser cannot draw it. */
    open(next: Sculpting): boolean {
      if (!gl) return false;
      job = next;
      pending.length = 0; stroke = null; pointers.clear();
      far = next.half * 4.5;
      size.max = String(Math.max(3, Math.round(next.half / 2)));
      size.value = String(Math.max(1, Math.round(next.half / 5)));
      veil.style.display = "flex";
      refresh();
      requestAnimationFrame(frame);
      return true;
    },
    close(): void { job = null; veil.style.display = "none"; ring.style.display = "none"; },
    get isOpen(): boolean { return !!job; },
  };
}
