// The page in the language chosen (`dec_languages`, `in_3047`): every text node and tooltip that the page draws, and draws again, is looked up in the tables as it stands (`translateText`), so a new text needs only to be in the tables.
// In English and millimetres nothing is watched. Otherwise a watcher translates what is drawn and what is changed (and turns its lengths to inches, `unitsSaid`); going back puts the originals back.
import { language, translateText } from "../shared/i18n.ts";
import { units, unitsSaid } from "../shared/units.ts";

/** What the page shows for a text the app wrote: in the language chosen, and in inches where those are in use. */
const shownText = (english: string): string => unitsSaid(english, translateText(english) ?? english);

const ATTRS = ["title", "aria-label", "placeholder"] as const;
const originals = new WeakMap<Node, string>(); // (a text node's English, or an element's attribute under "attr:name")
const attrOriginals = new WeakMap<Element, Map<string, string>>();
const shown = new WeakMap<Node, string>(); // (what was written, so the watcher knows its own writes)
const attrShown = new WeakMap<Element, Map<string, string>>();
let watcher: MutationObserver | null = null;
const SKIP = new Set(["SCRIPT", "STYLE", "CANVAS", "TEXTAREA", "INPUT"]);

function text(node: Text): void {
  const cur = node.data;
  if (shown.get(node) === cur) return; // (our own write)
  const core = cur.trim();
  if (!core) return;
  originals.set(node, cur);
  const out = shownText(core);
  if (out !== core) { const next = cur.replace(core, out); shown.set(node, next); node.data = next; } else shown.delete(node);
}
function attrs(el: Element): void {
  for (const a of ATTRS) {
    const cur = el.getAttribute(a);
    if (cur === null || attrShown.get(el)?.get(a) === cur) continue;
    let o = attrOriginals.get(el); if (!o) attrOriginals.set(el, (o = new Map()));
    o.set(a, cur);
    const out = shownText(cur.trim());
    let s = attrShown.get(el); if (!s) attrShown.set(el, (s = new Map()));
    if (out !== cur.trim()) { s.set(a, out); el.setAttribute(a, out); } else s.delete(a);
  }
}
function walk(root: Node): void {
  if (root.nodeType === 3) { text(root as Text); return; }
  if (root.nodeType !== 1) return;
  const el = root as Element;
  if (el.getAttribute("translate") === "no") return; // (words already said in the language, or the person's own: a drawing sheet's, `in_3324`)
  if (SKIP.has(el.tagName)) { if (el.tagName === "INPUT" || el.tagName === "TEXTAREA") attrs(el); return; }
  attrs(el);
  for (const c of Array.from(el.childNodes)) walk(c);
}
function restore(root: Node): void {
  if (root.nodeType === 3) { const o = originals.get(root); if (o !== undefined && shown.get(root) === (root as Text).data) (root as Text).data = o; shown.delete(root); return; }
  if (root.nodeType !== 1) return;
  const el = root as Element;
  const s = attrShown.get(el), o = attrOriginals.get(el);
  if (s && o) for (const [a, w] of s) if (el.getAttribute(a) === w && o.has(a)) el.setAttribute(a, o.get(a)!);
  attrShown.delete(el);
  for (const c of Array.from(el.childNodes)) restore(c);
}
/** Start, change or stop the watcher to match the language and the units now chosen: call it at the start and whenever either changes. */
export function refreshTranslation(root: HTMLElement = document.body): void {
  watcher?.disconnect(); watcher = null;
  restore(root);
  if (language.code === "en" && units.system === "mm") return;
  walk(root);
  watcher = new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === "characterData") text(m.target as Text);
      else if (m.type === "attributes") attrs(m.target as Element);
      else for (const n of Array.from(m.addedNodes)) walk(n);
    }
  });
  watcher.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
}
