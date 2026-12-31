// Where a scanner is given its picture or video, the same in each (`dec_scan_upload`). On a computer: a dashed box to drop onto, a button
// that opens the files and, where there is a camera, one for the webcam. On a phone or tablet: the camera, or the gallery. Once there is
// one, the buttons read "Change …".
import { textButton, cardCss } from "./look.ts";
import { C, LAYER, RADIUS, SPACE, lineOf, fontOf } from "../shared/style.ts";
import { t } from "../shared/i18n.ts";

export interface UploadBox { el: HTMLDivElement; /** there is one already, or not */ set(filled: boolean): void }
export interface UploadSays {
  take(file: File): void;
  /** a video is asked for, not a picture */ video?: boolean;
  /** what the buttons read once there is one, when it is not "Change …" (a set of pictures takes one more) */ more?: string;
  /** a line in the empty box saying what works best */ hint?: string;
}

/** A finger is what presses here: the file input can then ask the device's own camera for a picture. */
const handheld = (): boolean => matchMedia("(pointer: coarse)").matches;

/** `camera`: the device's camera at once; else the files (on a phone, the gallery). */
function pickFile(video: boolean, camera: boolean, take: (file: File) => void): void {
  const input = document.createElement("input");
  input.type = "file";
  input.accept = video ? "video/*" : "image/*";
  if (camera) input.setAttribute("capture", "environment");
  input.addEventListener("change", () => { const file = input.files?.[0]; if (file) take(file); });
  input.click();
}

// Escape shuts the webcam first: heard here, from before any scanner's own keys are
let shutWebcam: (() => void) | null = null, listening = false;
function hearEscape(): void {
  if (listening) return;
  listening = true;
  window.addEventListener("keydown", (e) => { if (shutWebcam && e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); shutWebcam(); } }, true);
}

/** A picture taken with the computer's camera: what it sees, and a button. */
function openWebcam(take: (file: File) => void): void {
  shutWebcam?.();
  const veil = document.createElement("div");
  veil.style.cssText = `position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:${LAYER.dialogCard};font:${fontOf("page")}`;
  const card = document.createElement("div");
  card.style.cssText = `${cardCss()};display:flex;flex-direction:column;gap:${SPACE.row};width:min(92vw, 720px)`;
  const video = document.createElement("video");
  video.playsInline = true; video.muted = true;
  video.style.cssText = `width:100%;max-height:65vh;background:${C.pale};border-radius:${RADIUS.card}`;
  const says = document.createElement("div");
  says.setAttribute("role", "status");
  let stream: MediaStream | null = null, shut = false;
  const close = (): void => { shut = true; shutWebcam = null; stream?.getTracks().forEach((x) => x.stop()); veil.remove(); };
  const snap = textButton("Take photo", { tone: "primary", click: () => {
    if (!video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    canvas.getContext("2d")!.drawImage(video, 0, 0);
    canvas.toBlob((blob) => { if (blob && !shut) { close(); take(new File([blob], "photo.jpg", { type: "image/jpeg" })); } }, "image/jpeg", 0.95);
  } });
  const bar = document.createElement("div");
  bar.style.cssText = `display:flex;gap:${SPACE.row};justify-content:flex-end`;
  bar.append(textButton("Cancel", { click: close }), snap);
  card.append(video, says, bar);
  veil.append(card);
  for (const type of ["pointerdown", "pointerup", "wheel", "contextmenu", "click"]) veil.addEventListener(type, (e) => { e.stopPropagation(); if (type === "contextmenu") e.preventDefault(); });
  document.body.appendChild(veil);
  shutWebcam = close;
  void navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 4096 }, height: { ideal: 2160 } } }).then((got) => {
    if (shut) return got.getTracks().forEach((x) => x.stop());
    stream = got; video.srcObject = got;
    void video.play().catch(() => {});
  }, () => { says.textContent = t("The camera did not open."); snap.style.display = "none"; });
}

export function createUploadBox(say: UploadSays): UploadBox {
  hearEscape();
  const video = !!say.video;
  const el = document.createElement("div");
  el.style.cssText = `display:flex;flex-direction:column;gap:${SPACE.row};margin:${SPACE.close} 0`;
  const zone = document.createElement("div");
  zone.style.cssText = `display:flex;flex-direction:column;align-items:center;gap:${SPACE.row};padding:${SPACE.loose};border:${lineOf(C.teal, "heavy", "dashed")};border-radius:${RADIUS.card};text-align:center;cursor:pointer`;
  const mark = document.createElement("div");
  mark.innerHTML = video // i18n:ok markup
    ? '<svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="5" width="14" height="14" rx="2"/><path d="M16 10l6-3.5v11L16 14"/></svg>'
    : '<svg viewBox="0 0 24 24" width="56" height="56" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3.5" width="20" height="17" rx="2"/><circle cx="8" cy="9" r="2"/><path d="M3 18.5l6-6 4 4 3-3 5 5"/></svg>';
  mark.style.color = C.faded;
  const where = document.createElement("div");
  where.textContent = video ? t("Drag and drop a video here") : t("Drag and drop a picture here");
  zone.append(mark, where);
  const hint = document.createElement("div");
  hint.textContent = say.hint ? t(say.hint) : "";
  hint.style.cssText = `color:${C.faded};text-align:center`;
  const row = document.createElement("div");
  row.style.cssText = `display:flex;flex-wrap:wrap;gap:${SPACE.row};justify-content:center`;
  el.append(zone, row);

  let filled = false, asking = false; // (asking: on a phone, "Change" was pressed and the two ways are shown)
  const files = (): void => pickFile(video, false, say.take);
  zone.addEventListener("click", () => (handheld() ? pickFile(video, true, say.take) : files()));
  function draw(): void {
    const phone = handheld(), change = say.more ?? (video ? "Change video" : "Change image"), upload = video ? "Upload video" : "Upload image";
    zone.style.display = filled || phone ? "none" : "flex"; // (nothing is dragged on a phone)
    // (the line on what works best is in the box, and stands by itself where there is none)
    if (say.hint) { if (phone) el.insertBefore(hint, row); else zone.append(hint); hint.style.display = phone && filled ? "none" : ""; }
    if (phone) {
      row.replaceChildren(...(filled && !asking
        ? [textButton(change, { click: () => { asking = true; draw(); } })]
        : [textButton(video ? "Record video" : "Take photo", { tone: filled ? "plain" : "primary", click: () => { asking = false; draw(); pickFile(video, true, say.take); } }),
          textButton("Choose from gallery", { click: () => { asking = false; draw(); files(); } })]));
      return;
    }
    const open = textButton(filled ? change : upload, { tone: filled ? "plain" : "primary", click: files });
    row.replaceChildren(open);
    // (a video from a computer's camera is filmed by the video scan's own guided way, not here)
    if (video || !navigator.mediaDevices?.enumerateDevices) return;
    void navigator.mediaDevices.enumerateDevices().then((list) => {
      if (row.firstChild === open && row.childElementCount === 1 && list.some((d) => d.kind === "videoinput")) row.append(textButton("Use webcam", { click: () => openWebcam(say.take) }));
    }, () => {});
  }
  // a file let go on the box or its buttons is this box's: the page's own drop does not also hear it
  el.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = "copy"; } });
  el.addEventListener("drop", (e) => {
    const file = e.dataTransfer?.files[0];
    if (!file) return;
    e.preventDefault(); e.stopPropagation();
    say.take(file);
  });
  draw();
  return { el, set(on) { if (on !== filled) { filled = on; asking = false; draw(); } } };
}
