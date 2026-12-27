// The Scan 3 screen (`dec_scan3d`): the relief made from a picture, to turn and look at, and a panel with its width, depth, thickness and
// smoothing and the ways out. It shows what it is told and says what the person did.
import * as THREE from "three";
import { textButton, guardOpenClicks } from "../../ui/look.ts";
import { panelShell, panelTitle, panelRow, numberInput, noteBox, setNote, panelButtons } from "../../ui/panelkit.ts";
import { C, HEX, LAYER, fontOf } from "../../shared/style.ts";
import { t } from "../../shared/i18n.ts";
import { unitName } from "../../shared/units.ts";

/** What is drawn: corners, their places in the picture, triangles. */
type PanelMesh = { positions: Float32Array; uvs: Float32Array; triangles: Uint32Array };

export interface ReliefTyped { width: string; depth: string; thickness: string }
/** Four places in the photo, in its pixels: top left, top right, bottom right, bottom left. */
type Corners = [[number, number], [number, number], [number, number], [number, number]];
export interface ReliefSays { choose(): void; /** a size, the smoothing, the fine detail or the detail depth changed */ change(typed: ReliefTyped, smoothing: number, detail: number, boost: number): void; /** the person wants to choose the part of the photo again */ select(): void; /** the depth model switched on or off */ useModel(on: boolean): void; add(): void; save(): void; close(): void }

export function createReliefPanel(host: HTMLElement, say: ReliefSays) {
  const veil = document.createElement("div");
  veil.style.cssText = `position:fixed;inset:0;display:none;background:${C.paper};z-index:${LAYER.dialog};font:${fontOf("page")}`;
  const view = document.createElement("canvas");
  view.style.cssText = "position:absolute;right:0;top:0;width:calc(100% - 320px);height:100%;touch-action:none;cursor:grab";
  const card = panelShell(veil, "scan3d", () => say.close(), veil, "left");
  card.style.zIndex = LAYER.dialogCard;
  const armed = guardOpenClicks(veil);
  host.appendChild(veil);
  veil.append(view);

  const note = noteBox("info");
  const choose = textButton("Choose photo…", { click: () => say.choose() });
  const smooth = document.createElement("input");
  smooth.type = "range"; smooth.min = "0"; smooth.max = "100"; smooth.step = "5"; smooth.value = "40";
  const fine = document.createElement("input");
  fine.type = "range"; fine.min = "0"; fine.max = "100"; fine.step = "5"; fine.value = "0";
  const deeper = document.createElement("input");
  deeper.type = "range"; deeper.min = "50"; deeper.max = "300"; deeper.step = "10"; deeper.value = "100";
  const changed = (): void => say.change({ width: width.value, depth: depth.value, thickness: thickness.value }, Number(smooth.value) / 100, Number(fine.value) / 100, Number(deeper.value) / 100);
  const box = (): HTMLInputElement => {
    const el = numberInput({ onInput: () => {}, onEnter: changed, onEscape: () => say.close() });
    el.addEventListener("change", changed);
    return el;
  };
  const width = box(), depth = box(), thickness = box();
  const sizes = [panelRow(t("Width"), width, unitName("mm")), panelRow(t("Depth"), depth, unitName("mm")), panelRow(t("Thickness"), thickness, unitName("mm"))];
  const smoothRow = panelRow(t("Smoothing"), smooth);
  smooth.addEventListener("change", changed);
  const fineRow = panelRow(t("Fine detail"), fine);
  fine.addEventListener("change", changed);
  const cut = document.createElement("input");
  cut.type = "checkbox";
  const cutRow = panelRow(t("Remove background"), cut);
  cut.addEventListener("change", () => { shade(); paint(); });
  const deeperRow = panelRow(t("Detail depth"), deeper, "100%");
  deeperRow.unit.style.width = "38px";
  deeper.addEventListener("input", () => { deeperRow.unit.textContent = `${deeper.value}%`; });
  deeper.addEventListener("change", changed);
  // the preview's light, turned round the panel (it changes only how the panel is seen here)
  const sun = document.createElement("input");
  sun.type = "range"; sun.min = "0"; sun.max = "355"; sun.step = "5"; sun.value = "130";
  const sunRow = panelRow(t("Light direction"), sun);
  sun.addEventListener("input", () => { aim(); draw(); });
  const useModel = document.createElement("input");
  useModel.type = "checkbox"; useModel.checked = true;
  const modelRow = panelRow(t("Depth model"), useModel);
  useModel.addEventListener("change", () => { fineRow.el.style.display = deeperRow.el.style.display = useModel.checked ? "" : "none"; say.useModel(useModel.checked); });
  const colour = document.createElement("input");
  colour.type = "checkbox"; colour.checked = true;
  const colourRow = panelRow(t("Colour"), colour);
  colour.addEventListener("change", () => { wear(colour.checked || flatShown); draw(); });
  const save = textButton("Save with colour", { click: () => say.save() });
  const buttons = panelButtons({ label: "Cancel", click: () => say.close() }, { label: "Add to model", click: () => say.add() });
  const setCorners = textButton("Change the selection", { click: () => say.select() });
  const useCorners = textButton("Make 3D", { click: () => picked() });
  const autoCorners = textButton("Use the whole photo", { click: () => {
    if (!pick) return;
    const x = pick.photo.width - 1, y = pick.photo.height - 1;
    pick.corners = [[0, 0], [x, 0], [x, y], [0, y]];
    shade(); paint();
  } });
  card.append(panelTitle(t("Scan 3")), note, choose, setCorners, useCorners, autoCorners, cutRow.el, ...sizes.map((r) => r.el), smoothRow.el, modelRow.el, deeperRow.el, fineRow.el, colourRow.el, sunRow.el, save, buttons);
  /** what is put away while the corners are being set, and before there is a panel */
  const ofPanel = [setCorners, ...sizes.map((r) => r.el), smoothRow.el, modelRow.el, deeperRow.el, fineRow.el, colourRow.el, sunRow.el, save, buttons.lastElementChild as HTMLElement];
  // a small turning mark, in a corner, while the depth is being read
  const wait = document.createElement("div");
  wait.style.cssText = `position:absolute;right:24px;bottom:24px;width:32px;height:32px;box-sizing:border-box;border-radius:50%;border:4px solid transparent;border-top-color:${C.ink};border-left-color:${C.ink};display:none`;
  veil.append(wait);
  wait.animate?.([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], { duration: 900, iterations: Infinity });
  const showing = (made: boolean, corners: boolean, waiting = false): void => {
    for (const el of ofPanel) el.style.display = (made || waiting) && !corners ? "" : "none";
    // (nothing can be saved or added before there is a panel)
    if (waiting) save.style.display = (buttons.lastElementChild as HTMLElement).style.display = "none";
    wait.style.display = waiting && !corners ? "block" : "none";
    if (!useModel.checked) fineRow.el.style.display = deeperRow.el.style.display = "none";
    useCorners.style.display = autoCorners.style.display = cutRow.el.style.display = corners ? "" : "none";
    view.style.display = (made || waiting) && !corners ? "block" : "none";
    flat.style.display = corners ? "block" : "none";
  };

  // the photo with its four corner marks, to drag
  const flat = document.createElement("canvas");
  flat.style.cssText = `${view.style.cssText};display:none;cursor:crosshair`;
  veil.append(flat);
  let pick: { photo: HTMLCanvasElement; corners: Corners; removed: (corners: Corners) => [number, number][][]; done: (set: Corners, cut: boolean) => void } | null = null,
    patches: [number, number][][] = [], place = { x: 0, y: 0, k: 1 }, dragged = -1;
  // (a canvas cannot read the page's colour names: the numbers themselves)
  const dark = `#${HEX.ink.toString(16).padStart(6, "0")}`, light = `#${HEX.paper.toString(16).padStart(6, "0")}`;
  /** What the background tick would take away, worked out anew (not while a mark is being dragged). */
  function shade(): void { patches = pick && cut.checked ? pick.removed(pick.corners) : []; }
  function paint(): void {
    if (!pick || veil.style.display === "none") return;
    const { clientWidth: w, clientHeight: h } = flat, ratio = window.devicePixelRatio, g = flat.getContext("2d")!;
    flat.width = w * ratio; flat.height = h * ratio;
    g.scale(ratio, ratio);
    const k = Math.min((w - 48) / pick.photo.width, (h - 48) / pick.photo.height);
    place = { k, x: (w - pick.photo.width * k) / 2, y: (h - pick.photo.height * k) / 2 };
    g.drawImage(pick.photo, place.x, place.y, pick.photo.width * k, pick.photo.height * k);
    g.beginPath();
    for (const patch of patches) { patch.forEach(([x, y], i) => (i ? g.lineTo(place.x + x * k, place.y + y * k) : g.moveTo(place.x + x * k, place.y + y * k))); g.closePath(); }
    g.globalAlpha = 0.65; g.fillStyle = dark; g.fill(); g.globalAlpha = 1;
    const at = pick.corners.map(([x, y]) => [place.x + x * k, place.y + y * k] as const);
    g.beginPath();
    at.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    // (dark under light, so the lines show on any picture)
    for (const [colour_, thick] of [[dark, 4], [light, 2]] as const) { g.strokeStyle = colour_; g.lineWidth = thick; g.stroke(); }
    for (const [x, y] of at) {
      g.beginPath(); g.arc(x, y, 10, 0, 2 * Math.PI);
      for (const [colour_, thick] of [[dark, 5], [light, 2]] as const) { g.strokeStyle = colour_; g.lineWidth = thick; g.stroke(); }
    }
  }
  const spot = (e: PointerEvent): [number, number] => {
    const r = flat.getBoundingClientRect();
    return [Math.min(pick!.photo.width - 1, Math.max(0, (e.clientX - r.left - place.x) / place.k)), Math.min(pick!.photo.height - 1, Math.max(0, (e.clientY - r.top - place.y) / place.k))];
  };
  flat.addEventListener("pointerdown", (e) => {
    if (!pick) return;
    const [x, y] = spot(e), far = pick.corners.map(([cx, cy]) => Math.hypot(cx - x, cy - y) * place.k);
    const nearest = far.indexOf(Math.min(...far));
    if (far[nearest]! > 40) return;
    dragged = nearest; flat.setPointerCapture(e.pointerId);
  });
  flat.addEventListener("pointermove", (e) => { if (pick && dragged >= 0) { pick.corners[dragged] = spot(e); patches = []; paint(); } });
  for (const type of ["pointerup", "pointercancel"]) flat.addEventListener(type, () => { if (dragged < 0) return; dragged = -1; shade(); paint(); });
  function picked(): void {
    const was = pick;
    pick = null;
    was?.done(was.corners, cut.checked);
  }

  // the picture of the relief: its own small three.js scene, drawn only when something changes
  let renderer: THREE.WebGLRenderer | null = null, texture: THREE.Texture | null = null, shown: HTMLCanvasElement | null = null, across = 100;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 100000);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0 });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
  // (a low light and little of it from all round: ridges show)
  const lamp = new THREE.DirectionalLight(0xffffff, 2.2);
  const aim = (): void => { const a = (Number(sun.value) * Math.PI) / 180; lamp.position.set(Math.cos(a), Math.sin(a), 0.6); };
  aim();
  scene.add(mesh, lamp, new THREE.AmbientLight(0xffffff, 1));
  let turn = 0, tilt = 0, near = 1, flatShown = false;
  function wear(photo: boolean): void {
    material.map = photo ? texture : null; material.color.set(photo ? 0xffffff : 0xb8b8b8); material.needsUpdate = true;
  }
  /** The relief comes up out of the flat panel, when the depth has arrived. */
  function rise(): void {
    const from = performance.now();
    const step = (now: number): void => {
      const k = Math.min(1, Math.max(0, (now - from) / 900));
      mesh.scale.z = 0.05 + 0.95 * k * k * (3 - 2 * k);
      draw();
      if (k < 1 && !flatShown) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  function draw(): void {
    if (veil.style.display === "none" || pick) return;
    renderer ??= new THREE.WebGLRenderer({ canvas: view, antialias: true, alpha: true });
    const { clientWidth: w, clientHeight: h } = view;
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix();
    mesh.rotation.set(tilt, turn, 0);
    camera.position.set(0, 0, across * 2.2 * near * Math.max(1, 1 / camera.aspect));
    renderer.render(scene, camera);
  }
  let held: [number, number] | null = null;
  view.addEventListener("pointerdown", (e) => { held = [e.clientX, e.clientY]; view.setPointerCapture(e.pointerId); });
  view.addEventListener("pointermove", (e) => {
    if (!held) return;
    turn = Math.max(-1.4, Math.min(1.4, turn + (e.clientX - held[0]) * 0.008));
    tilt = Math.max(-1.4, Math.min(1.4, tilt + (e.clientY - held[1]) * 0.008));
    held = [e.clientX, e.clientY];
    draw();
  });
  for (const type of ["pointerup", "pointercancel"]) view.addEventListener(type, () => { held = null; });
  view.addEventListener("wheel", (e) => { e.preventDefault(); near = Math.max(0.2, Math.min(3, near * Math.exp(e.deltaY * 0.001))); draw(); }, { passive: false });

  // while the screen is open its keys and pointers are its own: nothing reaches the model
  const onKey = (e: KeyboardEvent): void => {
    e.stopPropagation();
    if (e.type === "keydown" && e.key === "Escape") { e.preventDefault(); say.close(); }
    else if (e.type === "keydown" && e.key === "Enter" && !e.repeat && e.target instanceof HTMLInputElement) { e.preventDefault(); changed(); } // (a key stopped at the window never reaches the box)
  };
  for (const type of ["pointerdown", "wheel", "contextmenu"]) veil.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });
  window.addEventListener("resize", () => { draw(); paint(); });

  return {
    open(typed: ReliefTyped): void {
      armed();
      width.value = typed.width; depth.value = typed.depth; thickness.value = typed.thickness;
      for (const r of sizes) r.unit.textContent = unitName("mm"); // (the setting may have changed since the panel was built)
      veil.style.display = card.style.display = "block";
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("keyup", onKey, true);
      draw();
    },
    close(): void {
      veil.style.display = card.style.display = "none";
      pick = null;
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
    },
    /** Show the photo, to choose the part by four corners and whether to remove the background; `done` when the person says to make it. */
    pick(photo: HTMLCanvasElement, from: Corners, cutting: boolean, removed: (corners: Corners) => [number, number][][], done: (set: Corners, cut: boolean) => void): void {
      pick = { photo, corners: from.map((c) => [...c]) as Corners, removed, done };
      cut.checked = cutting;
      showing(false, true);
      shade(); paint();
    },
    /** `made`: the panel and its picture, `waiting` while its depth is still being read (the panel is then flat); null before there is a photo. */
    show(note_: string | null, made: { mesh: PanelMesh; picture: HTMLCanvasElement; width: number; waiting: boolean } | null): void {
      setNote(note, note_);
      showing(!!made && !made.waiting, !!pick, !!made?.waiting);
      if (!made) return;
      if (shown !== made.picture) {
        shown = made.picture; turn = tilt = 0; near = 1;
        texture?.dispose();
        texture = new THREE.CanvasTexture(made.picture);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.flipY = false; // (the corners' places are counted from the top of the picture)
        texture.anisotropy = 8;
      }
      // (the flat panel wears the photo whatever Colour says: grey and flat it would show nothing)
      wear(colour.checked || made.waiting);
      across = made.width;
      mesh.geometry.dispose();
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(made.mesh.positions.slice(), 3));
      g.setAttribute("uv", new THREE.BufferAttribute(made.mesh.uvs, 2));
      g.setIndex(new THREE.BufferAttribute(made.mesh.triangles, 1));
      g.computeVertexNormals();
      g.center();
      mesh.geometry = g;
      const arrived = flatShown && !made.waiting;
      flatShown = made.waiting;
      mesh.scale.z = arrived ? 0.05 : 1;
      draw();
      if (arrived) rise();
    },
  };
}
