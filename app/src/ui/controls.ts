import { iconSvg } from "./icons.ts";
import { BAR_BTN, ICON_AT, badge, badgeCss, pillShape, smallWindow, bottomBarHeight } from "./look.ts";
import { C, SHADOW, mix, LAYER, LINE_WIDTH, SPACE_PX, fontOf, halfOf, lineOf } from "../shared/style.ts";
const CORNER = ICON_AT.size, B34 = BAR_BTN; // (the corner buttons, which windows and notices are placed by, and the row at the bottom: 34, a finger 44, `dec_control_styles`)
// The small controls on the page: the ⋯ menu button (for a phone, where there is no right click) and the X Y Z buttons at the right edge, lower right (`in_068`).
// They report what was pressed; the interaction layer decides what it means.
export interface ControlHandlers { menu(x: number, y: number): void; /** the sun in the XYZ column: the window of the light and the quality */ light(): void; look(plane: "X" | "Y" | "Z" | "N"): void; /** the icon of the History list, upper left (`in_1986`) */ list(name: "history"): void; /** the round Undo and Redo buttons either side of X Y Z (`in_2122`) */ step(which: "undo" | "redo"): void; /** the phone's Shift and Ctrl keys beside Undo and Redo: a tap latches the key on or off (`in_2815`) */ key(which: "shift"): void; /** the trash beside Redo: Delete, for the phone that has no Delete key (`in_2949`) */ remove(): void; /** the button lower left: the whole screen, or back */ fullscreen(): void }

export function createControls(host: HTMLElement, h: ControlHandlers) {
  const css = `position:fixed;z-index:${LAYER.control};user-select:none;-webkit-user-select:none;touch-action:manipulation;cursor:pointer;`;
  /** Every control here is the round pill as a circle that floats (`dec_control_styles`); `extra` is the rest. */
  const round = (size: number, extra: string): string => pillShape({ height: size, circle: true, shadow: true }, `${css}${extra}`);
  // THE CORNERS are one button: the History list and the ⋯ list (full screen has the same look, in the bar's row)
  const corner = round(CORNER, `z-index:${LAYER.topButton};`);
  const menu = document.createElement("div");
  menu.innerHTML = iconSvg("more"); // (drawn as the other icons are: a white round button with a thin dark drawing, `in_1999`)
  menu.title = "Settings and options";
  menu.style.cssText = corner + "top:12px;right:12px";
  menu.addEventListener("click", (e) => { e.stopPropagation(); const r = menu.getBoundingClientRect(); h.menu(r.left, r.bottom + 6); });
  host.appendChild(menu);
  // the History list has its own icon, upper left (`in_1986`): it opens the list of steps, and closes it
  // (set one property at a time: words added to `cssText` over a `border` written with a variable lost the border, and the ⋯ button, redrawn so as the page starts, stood without one)
  const dress = (b: HTMLElement, open: boolean): void => { b.style.background = open ? "transparent" : C.paper; b.style.border = lineOf(open ? "transparent" : C.line); b.style.boxShadow = open ? "none" : SHADOW.control; }; // (open, the icon is the corner of its window and its cross: it has no box of its own, `in_2000`)
  // the icon is its window's corner while the window is open; when the window closes it goes back into the icon, and the icon's own round box comes back only once the window is gone, fading in
  // (`in_2011`: it came back at once, a full circle lying over the window as it shrank, a piece of its own)
  const waits = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();
  // (the marks on the icon, how far back the model is shown and that a step is not made, stay through the change of its drawing: the new drawing took them away until the next frame was drawn, which with the pointer still was not soon, `in_2689`, `f360-rollback-mark-late-and-miscounted`)
  const draw = (b: HTMLElement, icon: string): void => { const marks = Array.from(b.querySelectorAll<HTMLElement>("[data-behind],[data-broken],[data-unsure]")); b.innerHTML = iconSvg(icon); b.append(...marks); };
  const turn = (b: HTMLElement, on: boolean, icon: string, title: string, openIcon = "cross"): void => {
    const w = waits.get(b); if (w !== undefined) { clearTimeout(w); waits.delete(b); }
    b.title = on ? (openIcon === "cross" ? "Close" : "Back") : title;
    if (on) { b.style.transition = ""; draw(b, openIcon); dress(b, true); return; }
    waits.set(b, setTimeout(() => { waits.delete(b); draw(b, icon); b.style.transition = "background .18s ease-out, border-color .18s ease-out, box-shadow .18s ease-out"; dress(b, false); }, 150));
  };
  const lists = ([["history", "history", "History: the steps, the bodies and the sketches"]] as const).map(([name, icon0, title0]) => {
    let icon: string = icon0, title: string = title0;
    const b = document.createElement("div");
    b.innerHTML = iconSvg(icon);
    b.title = title;
    b.style.cssText = corner + "top:12px;left:12px";
    b.addEventListener("click", (e) => { e.stopPropagation(); h.list(name); });
    b.dataset.guidePart = name;
    host.appendChild(b);
    return { name, b, get title() { return title; }, get icon() { return icon; }, look(i: string, t: string) { icon = i; title = t; } };
  });

  const buttons = (["X", "Y", "Z"] as const).map((name) => {
    const b = document.createElement("div");
    b.textContent = name;
    b.title = `Look along ${name} (press again for the back)`;
    b.dataset.guidePart = `look${name}`;
    b.style.cssText = round(B34, `display:none;font:${fontOf("body", "heavy", 32)}`); // (centred both ways like Undo and Redo beside them: the line height alone put the letter 5 px high in the 44 px box of a finger, `in_2810`)
    b.addEventListener("click", (e) => { e.stopPropagation(); h.look(name); });
    host.appendChild(b);
    return b;
  });

  // Undo and Redo, one either side of X Y Z at the bottom (`in_2122`; they left the ⋯ list): dimmed while there is nothing to undo or redo
  const steps = (["undo", "redo"] as const).map((which) => {
    const b = document.createElement("div");
    b.innerHTML = iconSvg(which);
    b.title = which === "undo" ? "Undo" : "Redo";
    b.dataset.guidePart = which;
    b.style.cssText = round(B34, "display:none");
    b.addEventListener("click", (e) => { e.stopPropagation(); if (b.dataset.off !== "1") h.step(which); });
    host.appendChild(b);
    return b;
  });

  const light = document.createElement("div");
  light.innerHTML = iconSvg("sun");
  light.title = "Light and quality";
  light.setAttribute("role", "button"); light.setAttribute("aria-label", light.title);
  light.style.cssText = round(B34, "display:none");
  light.addEventListener("click", (e) => { e.stopPropagation(); h.light(); });
  host.appendChild(light);

  // The phone's keys, Shift left of Undo and Ctrl right of Redo (`in_2815`): they stand in for the keyboard a phone has not. A tap latches the key (it stays pressed, in the teal, until it is tapped again);
  // Shift makes the taps and the rectangle add to the selection or take out, Ctrl makes the rectangle take out. They are shown only to a finger.
  const keyWords = { shift: ["Shift", "Select several (Shift): while it is on, every tap adds to the selection or takes out what it hits"], ctrl: ["Delete", "Delete what is selected"] } as const;
  const keys = (["shift", "ctrl"] as const).map((which) => {
    const b = document.createElement("div");
    if (which === "ctrl") b.innerHTML = iconSvg("trash"); else b.textContent = keyWords[which][0]; // (the key on the right was Ctrl, which only made the rectangle take out; Delete is the one a phone lacks most, `in_2949`)
    b.title = keyWords[which][1];
    b.setAttribute("role", "button"); b.setAttribute("aria-label", keyWords[which][1]); b.setAttribute("aria-pressed", "false");
    b.dataset.guidePart = `${which}Key`;
    b.style.cssText = round(B34, `display:none;font:${fontOf("note", "heavy")}`);
    b.addEventListener("click", (e) => { e.stopPropagation(); if (which === "ctrl") h.remove(); else h.key("shift"); });
    host.appendChild(b);
    return b;
  });

  let shown = true, keysOn = false, away = false, hasSel = false, open = false, shiftOn = false;
  // ONE SCROLLING ROW (`in_3243`, `in_3247`, `in_3318`, `dec_bar_overflow`): full screen and the XYZ button stand in the bar's row (`ui/toolchip.ts` puts them there), and XYZ opens Undo, Redo, Z, Y, X, Shift and Delete
  // in a column above itself, shut to begin with and open until it is pressed again (or the row is scrolled). The same in every window.
  let again: () => void = () => {}; // (draws the row again at once: a press changes what shows, and the page is not asked to draw until something else moves)
  const xyz = document.createElement("div");
  xyz.dataset.guidePart = "barMore"; // (the guide points at it)
  xyz.setAttribute("role", "button");
  xyz.textContent = "XYZ";
  xyz.style.cssText = pillShape({ height: CORNER, circle: true, shadow: true }, `display:flex;position:relative;font:${fontOf("note", "heavy")};cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:pan-x`);
  const dot = document.createElement("span"); // (Shift is latched while the column is shut)
  dot.style.cssText = badgeCss("teal", "position:absolute;right:-5px;top:-5px;display:none"); // (the one badge, empty: a dot; 5 px out, as far as the row's strip shows before it clips)
  xyz.appendChild(dot);
  const lookXyz = (): void => {
    xyz.title = open ? "Hide the buttons" : "Show the buttons";
    xyz.setAttribute("aria-label", xyz.title); xyz.setAttribute("aria-expanded", String(open));
    xyz.style.background = open ? C.tealSelected : C.paper; xyz.style.borderColor = open ? C.teal : C.line;
    dot.style.display = shiftOn && !open ? "block" : "none";
  };
  const setOpen = (on: boolean): void => { open = on; lookXyz(); again(); };
  xyz.addEventListener("click", (e) => { e.stopPropagation(); setOpen(!open); });
  const full = document.createElement("div");
  full.setAttribute("role", "button");
  full.style.cssText = corner + `position:relative;flex:none;touch-action:pan-x`;
  full.addEventListener("click", (e) => { e.stopPropagation(); h.fullscreen(); });
  const fullLook = (): void => { const on = !!document.fullscreenElement; full.innerHTML = iconSvg(on ? "fullscreenExit" : "fullscreen"); full.title = on ? "Exit full screen" : "Full screen"; };
  fullLook();
  // on the way into full screen the button flashes, to say where the way out is (`in_3355`). The browser's own notice of how to leave cannot be hidden by a page and lies over the button on a phone, so the flashing starts late and goes on past it
  let wayOut: Animation | undefined;
  document.addEventListener("fullscreenchange", () => {
    fullLook();
    wayOut?.cancel();
    wayOut = document.fullscreenElement ? (full as { animate?: HTMLElement["animate"] }).animate?.([{ boxShadow: `0 0 0 0 transparent`, background: C.paper }, { boxShadow: `0 0 0 6px ${C.tealGlow}`, background: C.tealRing }, { boxShadow: `0 0 0 12px transparent`, background: C.paper }], { duration: 1100, iterations: 6, delay: 2500, easing: "ease-in-out" }) : undefined;
  });
  lookXyz();
  let row: { left: number; top: number; right: number; bottom: number } | null = null;
  const api = {
    /** The two buttons that stand in the bar's row: full screen at its left, XYZ at its right end. */
    ends: { full: full as HTMLElement, xyz: xyz as HTMLElement },
    /** The column is shut (the row it stands on is being scrolled). */
    close() { if (open) setOpen(false); },
    /** The X Y Z buttons look along the model's axes: there are none on a sheet (`in_2715`); Undo and Redo stay. */
    looks(on: boolean) { shown = on; if (!on) [light, ...buttons].forEach((b) => (b.style.display = "none")); },
    /** The box of the row Undo X Y Z Redo as it was last placed: the bubbles on the model keep clear of it (`in_2689`, `print-chips-overlap-view-bar`). */
    rect() { return row; },
    /** The keypad is up: the whole row goes, there is no room for it (`in_2949`). */
    away(on: boolean) { away = on; },
    /** The keys beside Undo and Redo are shown to a finger only (not on a sheet); the row grows by them (`in_2815`). */
    keysShown(on: boolean) { keysOn = on; if (!on) keys.forEach((b) => (b.style.display = "none")); },
    /** Something is selected: only then are Shift and Delete shown, for there is nothing for them to do otherwise (`in_2968`). */
    selected(on: boolean) { hasSel = on; },
    /** Which of the keys is latched: pressed in the teal, as the selected axis button is. */
    keysHeld(shift: boolean, _ctrl: boolean) { shiftOn = shift; lookXyz(); [shift, false].forEach((on, i) => { const b = keys[i]!; b.setAttribute("aria-pressed", on ? "true" : "false"); b.style.background = on ? C.tealSelected : C.paper; b.style.borderColor = on ? C.teal : C.line; b.style.color = on ? C.tealStrong : C.ink; }); },
    /** Undo and Redo are dimmed when there is nothing to undo or redo. */
    canStep(undo: boolean, redo: boolean) { [undo, redo].forEach((on, i) => { const b = steps[i]!; b.dataset.off = on ? "" : "1"; b.style.opacity = on ? "1" : "0.35"; b.style.cursor = on ? "pointer" : "default"; }); },
    /** The ⋯ button shows a cross while its menu is open, and stands above the menu so it can always be tapped to close it (`in_384`). */
    /** A mark on the History icon while the model is shown at an earlier step than the last (`history-no-rollback-indicator`, `in_2598`, `dec_history_navigation` 3): how many steps back it is; none: nothing. */
    behind(n: number) { for (const l of lists) { let m = l.b.querySelector<HTMLElement>("[data-behind]"); if (!n) { if (m) m.remove(); l.b.title = l.b.dataset.on === "1" ? "Close" : l.title; continue; } if (!m) { m = badge("amber", { css: "position:absolute;right:-6px;bottom:-6px" }); m.dataset.behind = "1"; l.b.appendChild(m); } m.textContent = `-${n}`; m.style.display = l.b.dataset.on ? "none" : "inline-flex"; /* (open, the icon is the cross of its window: no mark over the window, `solid-13`, `narrow-9`) */ if (l.b.dataset.on !== "1") l.b.title = n === 1 ? `${l.title} (the model is shown 1 step back from the last: open the list to go forward)` : `${l.title} (the model is shown ${n} steps back from the last: open the list to go forward)`; } },
    /** A second mark on the History icon, red, while a step or a sketch of the list is marked as not made (`in_2689`, `change-broken-step-gives-no-reason-and-no-repair`, `f360-delete-step-one-click-no-warning`): with the list closed nothing on the page said so. Called after `behind`, which sets the words on the pointer afresh. */
    broken(n: number) { for (const l of lists) { let m = l.b.querySelector<HTMLElement>("[data-broken]"); if (!n) { if (m) m.remove(); continue; } if (!m) { m = badge("red", { text: "!", css: "position:absolute;right:-6px;top:-6px" }); m.dataset.broken = "1"; l.b.appendChild(m); } m.style.display = l.b.dataset.on ? "none" : "inline-flex"; const words = n === 1 ? " (1 row is marked red in the list: something could not be made; open the list to see what and why)" : ` (${n} rows are marked red in the list: something could not be made; open the list to see what and why)`; if (l.b.dataset.on !== "1" && !l.b.title.endsWith(words)) l.b.title += words; } },
    /** An amber mark in the red one's place while a row of the list is unsure and none is marked red. Called after `broken`. */
    unsure(n: number) { for (const l of lists) { let m = l.b.querySelector<HTMLElement>("[data-unsure]"); if (!n || l.b.querySelector("[data-broken]")) { if (m) m.remove(); continue; } if (!m) { m = badge("amber", { text: "?", css: "position:absolute;right:-6px;top:-6px" }); m.dataset.unsure = "1"; l.b.appendChild(m); } m.style.display = l.b.dataset.on ? "none" : "inline-flex"; const words = n === 1 ? " (1 row is unsure: open the list to see why)" : ` (${n} rows are unsure: open the list to see why)`; if (l.b.dataset.on !== "1" && !l.b.title.endsWith(words)) l.b.title += words; } },
    /** What the icon looks like at rest (`in_2748`): the History's own, or, on a sheet, a page with a plus: the list is that of the pages. */
    listLook(icon: string, title: string) { for (const l of lists) if (l.icon !== icon) { l.look(icon, title); if (!l.b.dataset.on) turn(l.b, false, icon, title); } /* (through `turn`, which drops a redraw still waiting with the icon from before: leaving the drawings left their page on the History button) */ },
    /** The icon is lit while the History list is open (all steps, or one of its filters). */
    /** The icon is the cross of the window open; `back` (a window with layers, on its second layer): an arrow back to the first instead, `in_2727`. */
    listOpen(name: string | null, back = false) { for (const l of lists) { const on = name === "history" || name === "bodies" || name === "sketches", mark = on ? (back ? "2" : "1") : ""; if (l.b.dataset.on !== mark) { l.b.dataset.on = mark; turn(l.b, on, l.icon, l.title, back ? "back" : "cross"); } } },
    /** The History icon flashes for a moment (`in_2001`): something was just put in the list it opens. It begins as the notice arrives under it. */
    flashList() { for (const l of lists) (l.b as { animate?: HTMLElement["animate"] }).animate?.([{ boxShadow: `0 0 0 0 transparent`, background: C.paper }, { boxShadow: `0 0 0 6px ${C.tealGlow}`, background: C.tealRing }, { boxShadow: `0 0 0 12px transparent`, background: C.paper }], { duration: 1300, iterations: 2, delay: 800, easing: "ease-in-out" }); }, // (twice, slowly, `in_2003`)
    /** The ⋯ button flashes the way the History icon does: the notice beside it is about it (learning paused, restart there). */
    flashMenu() { (menu as { animate?: HTMLElement["animate"] }).animate?.([{ boxShadow: `0 0 0 0 transparent`, background: C.paper }, { boxShadow: `0 0 0 6px ${C.tealGlow}`, background: C.tealRing }, { boxShadow: `0 0 0 12px transparent`, background: C.paper }], { duration: 1300, iterations: 2, delay: 800, easing: "ease-in-out" }); },
    /** A yellow "!" on the ⋯ button while the work is not being kept and a file is due (`in_2759`); when it first comes the button flashes yellow. */
    menuWarn(on: boolean) {
      let m = menu.querySelector<HTMLElement>("[data-warn]");
      if (!on) { m?.remove(); return; }
      if (m) return;
      m = badge("amber", { icon: "warn", css: "position:absolute;right:-6px;top:-6px" }); m.dataset.warn = "1";
      menu.appendChild(m);
      (menu as { animate?: HTMLElement["animate"] }).animate?.([{ boxShadow: "0 0 0 0 transparent", background: C.paper }, { boxShadow: `0 0 0 6px ${C.amberRing}`, background: C.amberSelected }, { boxShadow: "0 0 0 12px transparent", background: C.paper }], { duration: 1300, iterations: 3, easing: "ease-in-out" });
    },
    menuOpen(on: boolean) { const t = on ? "cross" : "more"; if (menu.dataset.icon !== t) { menu.dataset.icon = t; turn(menu, on, "more", "Settings and options"); } },
    /** A ring round the button of the axis the selected plane lies across (`in_299`); the colour of the buttons is the view's (`facing`). */
    hint(hint: { axis: "X" | "Y" | "Z"; sign: 1 | -1 } | null) {
      buttons.forEach((b, i) => {
        const on = hint?.axis === "XYZ"[i];
        b.dataset.sel = on ? "1" : ""; // (the button's own border is bolder and in the colour of what is selected: no ring of its own, `in_382`, `in_1999`)
        b.style.boxSizing = "border-box";
        b.style.borderWidth = LINE_WIDTH.bold; // (always the same width, so the ring can come and go without the button changing, `in_2153`)
        b.style.lineHeight = "30px";
        b.title = on ? `The selected plane is normal to ${"XYZ"[i]} (click to look along it; press again for the back)` : `Look along ${"XYZ"[i]} (press again for the back)`;
      });
    },
    /** The button of the axis the view is nearest to takes on the teal as the view comes round to it (`in_295`); a plane that is selected has its ring (`hint`), whatever the view. */
    facing(f: { axis: "X" | "Y" | "Z"; sign: 1 | -1; strength: number }) {
      buttons.forEach((b, i) => {
        const k = f.axis === "XYZ"[i] ? f.strength : 0;
        const sel = !!b.dataset.sel;
        b.textContent = k > 0.5 ? `${f.sign > 0 ? "+" : "−"}${"XYZ"[i]}` : "XYZ"[i]!;
        // the icon is not turned colour by the view (`in_2153`): a ring comes into the edge as the view comes square to the axis; the one that is selected has a solid steady ring and its letter in the colour
        b.style.background = C.paper;
        b.style.color = sel ? C.tealStrong : C.ink;
        b.style.borderColor = sel ? C.teal : mix("line", "teal", k);
        b.style.borderStyle = !sel && k > 0.02 ? "dashed" : "solid"; // (the border that fades in with the view is dashed: it says what is viewed, not what is selected, `in_2180`)
      });
    },
    /** Place the buttons in a column above the XYZ button, while it is open (`in_3243`, `in_3318`). */
    update(pageW: number, pageH: number, _margin: number, button: number) {
      const sm = smallWindow(), all = [light, ...buttons, ...steps, ...keys], root = document.documentElement;
      const hideAll = (): void => { row = null; for (const b of all) b.style.display = "none"; delete root.dataset.xyz; };
      if (away) { root.style.removeProperty("--row-h"); full.style.display = "none"; xyz.style.display = "none"; hideAll(); return; }
      xyz.style.display = "flex";
      full.style.display = document.fullscreenEnabled ? "flex" : "none";
      button = Math.max(button, CORNER); // (the size of the corner buttons the column stands on, `in_3326`)
      const kv = keysOn && hasSel, keypad = parseFloat(root.style.getPropertyValue("--keypad-h")) || 0;
      /** Shift, Redo, X, Y, Z, Undo, Delete: what is shown, from the top of the column down when read backwards */
      const items: HTMLElement[] = [...(shown ? [light] : []), ...(kv ? [keys[0]!] : []), steps[1]!, ...(shown ? buttons : []), steps[0]!, ...(kv ? [keys[1]!] : [])];
      const put = (b: HTMLElement, left: number, top: number): void => { b.style.display = "flex"; b.style.width = b.style.height = `${button}px`; b.style.borderRadius = halfOf(button); b.style.zIndex = String(LAYER.topButton); /* (the column stands over the white bar, which is above the other controls) */ b.style.left = `${Math.round(left)}px`; b.style.top = `${Math.round(top)}px`; };
      for (const b of all) if (!items.includes(b)) b.style.display = "none";
      root.style.setProperty("--row-h", `${bottomBarHeight() + keypad}px`); // (how high the bar reaches from the bottom: a bar of its own stands above it, `view-06`)
      const at = xyz.getBoundingClientRect();
      if (!open || !at.width) { hideAll(); return; }
      const base = at.top;
      const up = [...items].reverse(); // (Undo is the lowest, nearest the hand)
      const gap = SPACE_PX.close, step = button + gap, per = Math.max(3, Math.floor((base - 60) / step)), cols = Math.ceil(up.length / per);
      const right = Math.min(pageW - 8, Math.max(at.right, cols * step + 8));
      up.forEach((b, i) => put(b, right - button - Math.floor(i / per) * step, base - 8 - button - (i % per) * step));
      if (sm) { root.dataset.xyz = "open"; root.style.setProperty("--xyz-col", `${Math.round(pageW - right + cols * step)}px`); } else delete root.dataset.xyz;
      row = { left: right - cols * step + gap, top: base - 8 - Math.min(per, up.length) * step + gap, right, bottom: base - 8 };
    },
  };
  let last: [number, number, number, number] | null = null;
  const drawn = api.update;
  api.update = (...a: [number, number, number, number]): void => { last = a; drawn(...a); };
  again = () => { if (last) api.update(...last); };
  const bottomBar = document.getElementById("bottombar"); // (the bar grows or shrinks when its words wrap, a lesson's line most of all: the buttons above it follow at once, not at the next frame)
  if (bottomBar && typeof ResizeObserver !== "undefined") new ResizeObserver(() => { document.documentElement.style.setProperty("--status-h", `${bottomBarHeight()}px`); again(); }).observe(bottomBar);
  return api;
}
