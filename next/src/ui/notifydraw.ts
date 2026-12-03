// The notices on the page (`dec_three_surfaces`): one stack of small pills at the bottom, the oldest on top. It draws what `interaction/notices.ts` says and takes no clicks (it is never in the way of the pointer).
import { COLUMN, FIXED } from "./css.ts";
import type { Notice } from "../interaction/notices.ts";
import { settings } from "../settings.ts";

const TONE = {
  info: { bg: "pill", fg: "pillText" },
  warn: { bg: "#8a5a00", fg: "#fff" },
  error: { bg: "#a63b3b", fg: "#fff" },
} as const;
export function createNoticeStack(host: HTMLElement) {
  const el = document.createElement("div");
  el.dataset.notices = "";
  el.style.cssText =
    `${FIXED};left:50%;bottom:22px;transform:translateX(-50%);${COLUMN};align-items:center;gap:6px;z-index:9;pointer-events:none;max-width:70vw`;
  host.appendChild(el);
  const rows = new Map<number, HTMLElement>();
  return {
    /** each picture: what stands now */
    show(items: readonly (Notice & { fade: number })[]): void {
      const seen = new Set<number>();
      for (const n of items) {
        seen.add(n.id);
        let r = rows.get(n.id);
        if (!r) {
          r = document.createElement("div");
          r.dataset.notice = n.kind;
          rows.set(n.id, r);
        }
        const t = TONE[n.kind],
          bg = t.bg === "pill" ? settings.ui.pill : t.bg,
          fg = t.fg === "pillText" ? settings.ui.pillText : t.fg;
        let label = r.querySelector<HTMLElement>("[data-notice-text]");
        if (!label) {
          label = document.createElement("span");
          label.dataset.noticeText = "";
          r.prepend(label);
        }
        if (label.textContent !== n.text) label.textContent = n.text;
        let btn = r.querySelector<HTMLButtonElement>("button");
        if (n.action && !btn) {
          btn = document.createElement("button");
          btn.dataset.noticeAction = "";
          btn.style.cssText = `margin-left:12px;padding:2px 10px;border-radius:10px;border:1px solid ${fg};background:transparent;color:${fg};font:inherit;cursor:pointer`;
          r.append(btn);
        }
        if (!n.action && btn) btn.remove();
        if (n.action && btn) {
          if (btn.textContent !== n.action.label) btn.textContent = n.action.label;
          const run = n.action.run;
          btn.onclick = () => run(); // (the latest action is what a press does)
        }
        r.dataset.persistent = String(n.persistent);
        r.dataset.notice = n.kind;
        r.style.cssText = `padding:7px 14px;border-radius:15px;background:${bg};color:${fg};font:13px ${settings.ui.font};text-align:center;opacity:${n.fade};pointer-events:${n.action ? "auto" : "none"}`;
        el.append(r); // (appended again in order, so the oldest is on top)
      }
      for (const [id, r] of rows)
        if (!seen.has(id)) {
          r.remove();
          rows.delete(id);
        }
    },
  };
}
