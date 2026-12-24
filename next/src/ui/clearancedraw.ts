// The clearance panel (`dec_clearance_tool`). Closed: a small card when faces are picked, with what they measure if they have a clearance. Open: the groups, the modifiers and their sets, and the picked faces' group.
// A picked face with no clearance gets only the button to give it one.
// It draws `PanelState` and says what was chosen; names the person typed are set as text, never as markup.
import { FIXED } from "./css.ts";
import { keepEvents } from "./chipdraw.ts";
import { equal } from "../equal.ts";
import { settings } from "../settings.ts";
import { addModifier, addSet, modifierNames, removeGroup, setModifier, setNames, setValue, useSet, type Clearances } from "../interaction/clearance.ts";
import type { ClearanceControl, PanelState } from "../controllers/clearancecontrol.ts";

export function createClearancePanel(host: HTMLElement, control: ClearanceControl, openTool: () => void) {
  const el = document.createElement("div");
  el.dataset.clearance = "";
  el.style.cssText = `${FIXED};display:none;z-index:9;box-sizing:border-box;width:270px;max-width:calc(100vw - 24px);overflow:auto;padding:12px;border-radius:14px;background:#fff;box-shadow:0 2px 10px rgba(0,0,0,.25);font:12px ${settings.ui.font};color:${settings.ui.text}`;
  keepEvents(el);
  // (keys typed here are the panel's: a letter is not the game's, a digit not a pull's)
  el.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Escape") (e.target as HTMLElement).blur();
  });
  el.addEventListener("wheel", (e) => e.stopPropagation());
  host.appendChild(el);

  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = "", css = ""): HTMLElementTagNameMap[K] => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (css) n.style.cssText = css;
    return n;
  };
  const box = "font:inherit;color:inherit;background:#fff;border:1px solid #cfd0d4;border-radius:7px;padding:4px 7px;min-width:0";
  const row = (...kids: Node[]) => {
    const r = make("div", "", "display:flex;align-items:center;gap:6px;margin-top:6px");
    r.append(...kids);
    return r;
  };
  const head = (text: string) => make("div", text, "font-weight:700;margin-top:12px");
  const button = (text: string, press: () => void, on = false, css = "") => {
    const b = make("button", text, `${box};cursor:pointer;${on ? "border-color:#1ab8b3;box-shadow:inset 0 0 0 1px #1ab8b3;" : ""}${css}`);
    b.addEventListener("click", press);
    return b;
  };
  const select = (name: string, options: readonly [string, string][], value: string, choose: (v: string) => void) => {
    const s = make("select", "", `${box};flex:1`);
    s.dataset.field = name;
    s.setAttribute("aria-label", name);
    for (const [v, label] of options) s.add(new Option(label, v, false, v === value));
    s.addEventListener("change", () => choose(s.value));
    return s;
  };
  const input = (name: string, hint: string, type = "text", css = "flex:1") => {
    const i = make("input", "", `${box};${css}`);
    i.type = type;
    i.placeholder = hint;
    i.dataset.field = name;
    i.setAttribute("aria-label", hint);
    return i;
  };
  const measures = (p: PanelState) => {
    const list = make("div", "", "display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin-top:6px;font-variant-numeric:tabular-nums");
    for (const l of p.lines) list.append(make("span", l.label, "color:#6b6e76"), make("span", l.value));
    return list;
  };
  const change = (next: Clearances, label: string, merge?: string) => control.change(next, label, merge);

  function closed(p: PanelState): Node[] {
    if (p.pickedGroup === "") return [button("Add clearance", openTool)];
    return [make("div", p.pickedGroup ? p.pickedGroup : "Clearances of the picked faces", "font-weight:700"), measures(p), row(button("Change clearance", openTool))];
  }
  function opened(p: PanelState): Node[] {
    const d = p.data,
      mods = modifierNames(d),
      out: Node[] = [];
    const title = make("div", "Clearances", "font-weight:700;font-size:14px;flex:1");
    out.push(row(title, button("Close", () => control.close())));
    if (p.picked) {
      out.push(head(p.picked === 1 ? "1 face picked" : `${p.picked} faces picked`), measures(p));
      const choices: [string, string][] = [["", "no group"], ...d.groups.map((g): [string, string] => [g.name, g.name])];
      if (p.pickedGroup === null) choices.unshift(["\u0000", "different groups"]);
      out.push(row(make("span", "Group"), select("face-group", choices, p.pickedGroup ?? "\u0000", (v) => control.assignPicked(v || null))));
    } else out.push(make("div", "Click a face. Click the same spot again for the face behind; Shift picks more than one.", "margin-top:8px;color:#6b6e76"));

    out.push(head("Groups"));
    if (d.groups.length > 1) out.push(row(button("Show all", () => control.show(null), p.only === null)));
    for (const g of d.groups) {
      const lost = p.lost[g.name] ?? 0,
        name = button(`${g.name} · ${g.faces.length}${lost ? ` (${lost} not found)` : ""}`, () => control.show(p.only === g.name ? null : g.name), p.only === g.name, "flex:1;text-align:left");
      const choices: [string, string][] = mods.length ? mods.map((m): [string, string] => [m, m]) : [["", "no modifier"]];
      out.push(row(name, select(`modifier-of-${g.name}`, choices, g.modifier, (v) => change(setModifier(d, g.name, v), "Modifier")), button("✕", () => change(removeGroup(d, g.name), "Remove group"))));
    }
    const group = input("new-group", "New group name");
    out.push(
      row(
        group,
        button("Add", () => {
          if (!control.newGroup(group.value)) group.focus();
        }),
      ),
    );

    out.push(head("Modifiers (mm per side, + adds material)"));
    const set = input("new-set", "New set name");
    out.push(
      row(make("span", "Set"), select("set", setNames(d).map((s): [string, string] => [s, s]), d.set, (v) => change(useSet(d, v), "Modifier set"))),
      row(set, button("Add set", () => (addSet(d, set.value) === d ? set.focus() : change(addSet(d, set.value), "Add set")))),
    );
    for (const m of mods) {
      const value = input(`value-${m}`, m, "number", "width:80px");
      value.step = "0.05";
      value.value = String(d.sets[d.set]?.[m] ?? 0);
      value.addEventListener("change", () => change(setValue(d, m, Number(value.value)), "Modifier value"));
      out.push(row(make("span", m, "flex:1"), value));
    }
    const mod = input("new-modifier", "New modifier name"),
      amount = input("new-amount", "mm", "number", "width:70px");
    amount.step = "0.05";
    out.push(
      row(
        mod,
        amount,
        button("Add", () => {
          const next = addModifier(d, mod.value, Number(amount.value));
          if (next === d) return mod.focus();
          change(next, "Add modifier");
        }),
      ),
    );
    const thick = make("input");
    thick.type = "checkbox";
    thick.checked = p.thicker;
    thick.addEventListener("change", () => control.setThicker(thick.checked));
    const label = make("label", "", "display:flex;gap:6px;align-items:center;margin-top:12px");
    label.append(thick, make("span", `Draw ghosts ${settings.clearance.thicker}× thicker than true`));
    out.push(label, make("div", "Export does not apply clearances yet.", "margin-top:8px;color:#6b6e76"));
    return out;
  }

  let drawn: unknown = null;
  return {
    /** each picture: drawn again only when what it says changes, and not while something is being typed in it */
    show(p: PanelState): void {
      const visible = p.open || p.picked > 0;
      if (!visible) {
        el.style.display = "none";
        drawn = null;
        return;
      }
      const typing = document.activeElement instanceof HTMLInputElement && el.contains(document.activeElement) && document.activeElement.type !== "checkbox";
      if (typing || equal(p, drawn)) return;
      drawn = p;
      el.style.display = "block";
      el.style.left = p.open ? "auto" : "12px";
      el.style.right = p.open ? "12px" : "auto";
      el.style.top = p.open ? "60px" : "auto";
      el.style.bottom = p.open ? "auto" : "12px";
      el.style.maxHeight = "calc(100vh - 160px)";
      el.style.width = p.open || p.pickedGroup !== "" ? "270px" : "auto";
      el.replaceChildren(...(p.open ? opened(p) : closed(p)));
    },
  };
}
