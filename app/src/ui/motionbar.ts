// The bar of a joint that is played or scrubbed (`dec_mechanism_motion`, stage 1): play and pause, a slider over the joint's range, what it is doing, a switch between turning and sliding, keep and close. It only shows what the
// frame says and sends intents; nothing here knows about joints. Built on the toolpath preview's bar (`previewbar.ts`).
import { units } from "../shared/units.ts";
import { pillShape, numberBoxCss } from "./look.ts";
import { floatingBarCss, smallPill, barSign } from "./previewbar.ts";
import type { Frame } from "../interaction/frame.ts";
import { C, CONTROL, RADIUS, SHADOW, SPACE, TEXT_SIZE, SPACE_PX } from "../shared/style.ts";
import { plainField } from "./plainfield.ts";

export function createMotionBar(host: HTMLElement, send: (i: { type: "motionAt"; amount: number } | { type: "motionPlay" } | { type: "motionKind"; kind: "turn" | "slide" } | { type: "motionKeep" } | { type: "motionFix"; act: "open" | "apply" | "skip" | "close" } | { type: "motionReverse" } | { type: "motionSpeed"; k: number } | { type: "motionShowClash" } | { type: "motionRest"; ref: string; rest: number | null } | { type: "motionLink"; id: string; ratio?: number; kind?: "turn" | "slide"; remove?: true } | { type: "motionClose" }) => void) {
  const bar = document.createElement("div");
  bar.style.cssText = floatingBarCss(60, SPACE.tight);
  bar.setAttribute("data-motion-bar", "");
  const btn = (text: string, title: string, css: string = barSign()): HTMLSpanElement => { const b = document.createElement("span"); b.textContent = text; b.title = title; b.style.cssText = css; return b; }; // (small round pills: a sign alone has no edge of its own, `dec_control_styles`)
  const play = btn("⏸", "Play or pause the motion");
  const slider = document.createElement("input");
  slider.type = "range"; slider.step = "any"; slider.style.cssText = `width:min(30vw,220px)`; slider.title = "Move the joint by hand";
  const rev = btn("⇄", "Play the other way round"); 
  const keep = btn("Keep pose", "Make this pose the joint's value (one step, one undo); until then nothing is written", smallPill());
  const close = btn("✕", "Stop: the joint goes back to where it was"); close.style.opacity = ".8";
  play.dataset.guidePart = "motionPlay"; rev.dataset.guidePart = "motionReverse"; keep.dataset.guidePart = "motionKeep"; close.dataset.guidePart = "motionClose"; slider.dataset.guidePart = "motionSlider"; // (the guide points at them, `dec_mini_lessons`)
  const links = document.createElement("span"); links.style.cssText = `display:flex;gap:${SPACE.row};align-items:center`;
  let linkKey = "";
  const note = document.createElement("div"); // (what is said about the motion: above the bar and out of its layout, so a long message does not move the bar)
  note.style.cssText = pillShape({ size: "small", height: CONTROL.small, pad: SPACE_PX.loose, shadow: true }, `position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);max-width:min(80vw,640px);height:auto;min-height:${CONTROL.small}px;padding-block:${SPACE.tight};white-space:normal;text-align:center;opacity:0;transition:opacity .35s ease;pointer-events:none`); // (a message is the pill too, as high as its words need)
  // the offer to put joints in the place of the push (`in_1122`): a card under the bar; while the walk is open it shows the joint offered, with Apply and Skip
  const card = document.createElement("div");
  card.style.cssText = `position:absolute;bottom:calc(100% + 46px);left:50%;transform:translateX(-50%);display:none;gap:${SPACE.loose};align-items:center;padding:${SPACE.close} ${SPACE.loose};border-radius:${RADIUS.card};background:${C.paper};color:${C.ink};box-shadow:${SHADOW.control};font-size:${TEXT_SIZE.notice};width:max-content;max-width:min(86vw,720px);white-space:normal`;
  card.setAttribute("data-fix-card", "");
  const cardText = document.createElement("span");
  const cardBtn = (text: string, title: string, act: "open" | "apply" | "skip" | "close", strong = false): HTMLSpanElement => { const b = btn(text, title, smallPill({ tone: strong ? "accent" : "light" })); b.addEventListener("pointerup", (e) => { e.stopPropagation(); send({ type: "motionFix", act }); }); return b; };
  const applyB = cardBtn("Apply", "Make this joint; the motion then runs on it", "apply", true);
  const skipB = cardBtn("Skip", "Leave this one to the push", "skip");
  const closeB = cardBtn("✕", "Leave this", "close");
  card.append(cardText, applyB, skipB, closeB);
  // the offer to replace the push by joints: a button in the bar itself, at the right (`in_1169`)
  const fixB = btn("Fix Constraints", "Slow animation: it is worked out by collision. Find which pushed bodies could be joints (they cost nothing) and walk through them one at a time", smallPill({ tone: "accent" }, "display:none"));
  fixB.addEventListener("pointerup", (e) => { e.stopPropagation(); send({ type: "motionFix", act: "open" }); });
  // the speed of the play: a clock by the play button (`in_1191`). A tap goes to the next of a few speeds (the first tap after a while sets it back to the normal speed); held and dragged left or right it sets the speed smoothly, as a percent
  const clock = btn("", "Speed: tap for the next speed (the first tap after a while: normal), or hold and drag left or right");
  clock.innerHTML = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" style="display:block"><circle cx="8" cy="8" r="6.2"/><path d="M8 4.4V8l2.4 1.6"/></svg>';
  clock.style.touchAction = "none";
  clock.dataset.guidePart = "motionSpeed";
  const pct = document.createElement("span"); pct.style.cssText = `display:inline-block;min-width:38px;text-align:left;font-variant-numeric:tabular-nums;font-size:${TEXT_SIZE.notice};visibility:hidden`; // (the percent, shown while it is not the normal speed or is being set)
  const STEPS = [0.25, 0.5, 1, 2, 4], STALE_MS = 4000;
  let curK = 1, lastAdjust = -Infinity, drag: { x: number; k: number; moved: boolean } | null = null;
  const setK = (k: number): void => { const kk = Math.max(0.1, Math.min(4, Math.round(k * 100) / 100)); curK = kk; showPct(true); send({ type: "motionSpeed", k: kk }); };
  const showPct = (force = false): void => { pct.textContent = `${Math.round(curK * 100)}%`; pct.style.visibility = force || Math.abs(curK - 1) > 0.005 ? "visible" : "hidden"; }; // (it keeps its room: the bar does not shift under the finger)
  clock.addEventListener("pointerdown", (e) => { e.stopPropagation(); drag = { x: e.clientX, k: curK, moved: false }; try { clock.setPointerCapture(e.pointerId); } catch { /* (no capture: the move still arrives while over it) */ } });
  clock.addEventListener("pointermove", (e) => {
    if (!drag) return;
    lastAdjust = performance.now();
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 5) return;
    drag.moved = true;
    setK(drag.k * Math.pow(2, dx / 90)); // (a hundred or so pixels doubles or halves it)
  });
  clock.addEventListener("pointerup", (e) => {
    e.stopPropagation();
    const was = drag; drag = null;
    const now = performance.now();
    if (was && !was.moved) { // a tap: back to normal when it has been a while, else the next speed
      if (now - lastAdjust > STALE_MS) setK(1);
      else setK(STEPS.find((k) => k > curK + 0.005) ?? STEPS[0]!);
    }
    lastAdjust = now;
    showPct();
  });
  clock.addEventListener("pointercancel", () => { drag = null; });
  note.addEventListener("pointerup", (e) => { e.stopPropagation(); send({ type: "motionShowClash" }); });
  bar.append(note, card, play, rev, clock, pct, slider, links, keep, fixB, close);
  host.appendChild(bar);
  play.addEventListener("pointerup", (e) => { e.stopPropagation(); send({ type: "motionPlay" }); });
  slider.addEventListener("input", () => send({ type: "motionAt", amount: Number(slider.value) }));
  slider.addEventListener("pointerup", () => slider.blur());
  rev.addEventListener("pointerup", (e) => { e.stopPropagation(); send({ type: "motionReverse" }); });
  keep.addEventListener("pointerup", (e) => { e.stopPropagation(); send({ type: "motionKeep" }); });
  close.addEventListener("pointerup", (e) => { e.stopPropagation(); send({ type: "motionClose" }); });
  for (const ev of ["pointerdown", "pointerup", "pointermove", "wheel"]) bar.addEventListener(ev, (e) => e.stopPropagation()); // (the page behind does not take them)
  let shown = false;
  let noteSince = 0, noteSeen = 0, noteLast = "", noteOn = false; // (the note's own clock: what it said last, when it began, when it was last said, whether it shows)
  return {
    update(v: Frame["motionBar"]) {
      if (!v) { if (shown) { bar.style.display = "none"; shown = false; } return; }
      if (!shown) { bar.style.display = "flex"; shown = true; }
      play.textContent = v.playing ? "⏸" : "▶";
      slider.min = String(v.lo); slider.max = String(v.hi);
      if (document.activeElement !== slider) slider.value = String(v.amount);
      rev.style.opacity = v.reversed ? "1" : ".6"; rev.style.textDecoration = v.reversed ? "underline" : "none";
      // the note fades in once it has been there a moment (a heavy push comes and goes from one frame to the next) and fades out a good while after it was last said, so it can be read; a jam is shown at once
      const clock = performance.now();
      if (v.note) { if (!noteSince) noteSince = clock; noteLast = v.note; noteSeen = clock; } else noteSince = 0;
      const show = !!noteLast && (((!!v.note && (v.note.startsWith("Collision") || clock - noteSince >= 600))) || clock - noteSeen < 3000 && noteOn);
      noteOn = show;
      const clash = !!v.noteDetail; // (a collision stopped it: the note is a button that goes to it)
      note.style.pointerEvents = clash ? "auto" : "none"; note.style.cursor = clash ? "pointer" : "default"; note.title = v.noteDetail ?? "";
      if (noteLast) note.textContent = noteLast;
      note.style.opacity = show ? "1" : "0";
      if (!show && noteLast && clock - noteSeen > 3500) noteLast = "";
      const key = JSON.stringify([v.links, v.kind, units.system]);
      if (key !== linkKey && !links.contains(document.activeElement)) { // (the links of this joint, each with its ratio, what the other end does and a way to take it away; made again only when they change, so a number being typed is not lost)
        linkKey = key; links.replaceChildren();
        for (const l of v.links) {
          const box = document.createElement("span"); box.style.cssText = `display:flex;gap:${SPACE.tight};align-items:center`;
          const times = document.createElement("span"); times.textContent = "×"; times.title = "The linked joint moves this much for each degree or mm of this one";
          const num = document.createElement("input"); num.dataset.guidePart = "linkRatio"; num.type = "number"; num.step = "any"; plainField(num, "signed", { keepType: true }); // (a ratio between a turn and a slide has a length in it, mm for a degree or the other way round: shown and typed in the units setting)
          const per = v.kind === l.kind || units.system !== "in" ? 1 : l.kind === "slide" ? 1 / 25.4 : 25.4;
          num.value = String(Math.round(l.ratio * per * 1e6) / 1e6); num.style.cssText = numberBoxCss({ width: 70 }, `height:${CONTROL.small}px;padding-block:0`);
          num.addEventListener("focus", () => { num.style.borderColor = C.teal; });
          num.addEventListener("blur", () => { num.style.borderColor = C.line; });
          num.addEventListener("change", () => { const x = Number(num.value); if (Number.isFinite(x) && x !== 0) send({ type: "motionLink", id: l.id, ratio: x / per }); });
          for (const ev of ["keydown", "keyup", "keypress"]) num.addEventListener(ev, (e) => e.stopPropagation()); // (typing a number is not a command)
          const k = btn(l.kind === "turn" ? "turns" : "slides", "What the linked joint does: turn or slide", smallPill()); k.addEventListener("pointerup", (e) => { e.stopPropagation(); send({ type: "motionLink", id: l.id, kind: l.kind === "turn" ? "slide" : "turn" }); });
          const x = btn("✕", "Take this link away"); x.addEventListener("pointerup", (e) => { e.stopPropagation(); send({ type: "motionLink", id: l.id, remove: true }); });
          box.append(times, num, k, x); links.appendChild(box);
        }
      }
      const step = v.fix.step;
      card.style.display = step ? "flex" : "none";
      if (step) {
        cardText.textContent = step.of > 1 ? `${step.n}/${step.of}` : "";
        cardText.style.display = cardText.textContent ? "" : "none";
        applyB.textContent = step.how === "mate" ? "Apply coaxial mate" : "Apply pivot";
      }
      fixB.style.display = v.fix.offer && !step ? "inline-flex" : "none";
      if (!drag && performance.now() - lastAdjust > 600) { curK = v.speedK; showPct(); } // (what the frame says, except while it is being set: the frame may be a little behind the last touch)
    },
  };
}
