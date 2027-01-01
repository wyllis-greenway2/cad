// THE GREEN CHECK of something done (the tutorial's, `dec_learn_guide`; the video scan's sheet and object, `dec_scan_fresh_link`): a disc in the middle of the screen that swells, then blurs away.
import { C, LAYER, RADIUS, lineOf } from "../shared/style.ts";
import { settings } from "../shared/settings.ts";

/** Makes the check, once, on the page; the returned function shows it from its start. */
export function createSuccessFlash(): () => void {
  const ms = settings.learn.thanksMs;
  const sheet = document.createElement("style");
  sheet.textContent = `@keyframes guideFlash{0%{transform:scale(.6);opacity:0;filter:blur(0)}22%{transform:scale(1);opacity:1;filter:blur(0)}62%{transform:scale(1);opacity:1;filter:blur(0)}100%{transform:scale(1.18);opacity:0;filter:blur(12px)}}@keyframes guideTick{0%,12%{stroke-dashoffset:34}38%,100%{stroke-dashoffset:0}}@keyframes guideRing{0%{transform:scale(.8);opacity:.55}100%{transform:scale(1.7);opacity:0}}`;
  document.head.appendChild(sheet);
  const el = document.createElement("div");
  el.setAttribute("aria-hidden", "true");
  // a plain green disc with a thin white check that draws itself, and a soft ring that spreads out from it
  el.style.cssText = `position:fixed;left:50%;top:50%;margin:-44px 0 0 -44px;width:88px;height:88px;z-index:${LAYER.guidePulse};pointer-events:none;display:none`;
  el.innerHTML = `<div style="position:absolute;inset:0;border-radius:${RADIUS.circle};border:${lineOf(C.green, "bold")};animation:guideRing ${ms}ms ease-out forwards"></div><div style="position:absolute;inset:0;border-radius:${RADIUS.circle};background:${C.green};box-shadow:0 8px 28px ${C.greenGlow}"></div><svg viewBox="0 0 88 88" width="88" height="88" style="position:absolute;inset:0"><path d="M28 45.5 L39.5 57 L61 33" fill="none" stroke="${C.onBright}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="34" style="animation:guideTick ${ms}ms ease-out forwards"/></svg>`;
  document.body.appendChild(el);
  return () => {
    el.style.display = "none";
    void el.offsetWidth; // (restart the animations)
    el.style.display = "block";
    el.style.animation = `guideFlash ${ms}ms ease-out forwards`;
    el.querySelectorAll<HTMLElement | SVGElement>("*").forEach((n) => { const a = n.style.animation; n.style.animation = "none"; void (n as HTMLElement).getBoundingClientRect(); n.style.animation = a; });
  };
}
