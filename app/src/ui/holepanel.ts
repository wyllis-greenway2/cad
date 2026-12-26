// The fastener tool's panel (`dec_parts_tool`, `in_931`, `in_932`): the settings of a row of holes as labelled rows in the same panel as the gear box (`ui/panelkit.ts`), in three groups (the hole, where the holes go, the hardware put in),
// each row with its name, its box, its unit and a line saying what it is. The surfaces are chosen in the view, the holes are drawn there as the numbers change, and this panel only holds the settings. It knows nothing of what they mean: it
// shows a description and reports the values.
import { textButton, ruledRowCss } from "./look.ts";
import { panelShell, noteBox, setNote, panelTitle, sectionTitle, panelRow, numberInput, choiceSelect, fillSelect, panelButtons } from "./panelkit.ts";
import type { Row } from "./panelkit.ts";
import { C, LEADING, PAD, SPACE, TEXT_SIZE } from "../shared/style.ts";
import { forDevice } from "../shared/words.ts";
import { roughLength, roughLengthText, unitName } from "../shared/units.ts";

export interface HolePanelValues { kind: string; size: string; by: string; value: string; ends: string; corners: string; offset: string; shift: string; depth: string; far: string; drill: string; insert: string; length: string; rows: string; rowCount: string; rowGap: string; washer: string; /** the clearance: close, normal or loose */ fit: string; /** the hole's own numbers, each typed over the standard's; empty is the standard's (`in_2704`) */ holeDia: string; tapDia: string; threadDia: string; pitch: string; boreDia: string; boreDepth: string; sinkDia: string; sinkAngle: string; /** the thread engagement in percent; empty is the chart's tap drill */ engagement: string; /** "yes": one fastener where the face is clicked, in place of rows */ one: string }
/** What the panel shows: the choices of the receiver and the size, the values, which surface is selected (a face, a line, or none yet), and a line of words (how many holes, or why none). */
export interface HolePanelView { kinds: { id: string; label: string }[]; sizes: string[]; values: HolePanelValues; mode: "face" | "line" | "picked" | "one" | "none"; /** the clearances to choose from, each with its diameter for the size */ fits: { id: string; label: string }[]; /** what each box of the hole's own numbers holds while it is empty: the standard's number for the type and the size */ standard: Record<"holeDia" | "tapDia" | "threadDia" | "pitch" | "boreDia" | "boreDepth" | "sinkDia" | "sinkAngle", string>; /** the numbers typed over the standard's, in words ("" when none is) */ ownNote: string; /** a box of the hole's own numbers holds something: the standard can be asked for again */ hasOwn: boolean; /** the one fastener placed by a click: its two distances, each with its name, its number as text, its unit and a line saying what it is measured from */ one?: { label: string; value: string; unit: string; hint: string }[]; /** the hole picked up in the view: its number, and how far it is moved from where the rules put it (`in_1051`) */ picked?: { number: number; along: string; across: string; moved: boolean }; /** the surface is a round face (`in_946`) */ round?: boolean; /** how thick the body of the face is, and how far everything in the way reaches (`in_949`) */ reach?: { body: number; stack: number }; note: string; problem: string | null }
export interface HolePanelHandlers { change(values: HolePanelValues): void; commit(): void; close(): void; /** the hole picked is moved `along` the line and `across` it from where the rules put it, mm (`in_1051`) */ moveBy(along: string, across: string): void; /** the hole picked goes back to where the rules put it */ putBack(): void; /** the standard's numbers again, in every box of the hole's own numbers (`in_2704`: a typed number is kept until this is asked for) */ standard(): void; /** the one fastener stands `text` from the line its distance `i` is measured from */ oneBy(i: number, text: string): void; /** make points of the holes, to move with the move tools (`in_980`) */ points(): void }

export function createHolePanel(host: HTMLElement, h: HolePanelHandlers) {
  const el = panelShell(host, "holes", () => h.close());
  const warn = noteBox("warn");
  const info = noteBox("info");
  const where = noteBox("info");
  el.append(panelTitle("Fastener tool"), warn, info); // (the red line stands under the header, clear of the cross, `in_2673`)
  let read = (): HolePanelValues => ({}) as HolePanelValues;
  const change = (): void => h.change(read());
  const num = (placeholder = ""): HTMLInputElement => numberInput({ placeholder, onInput: change, onEnter: () => h.commit(), onEscape: () => h.close() });
  const rowsFrom = choiceSelect(change), washer = choiceSelect(change), kind = choiceSelect(change), size = choiceSelect(change), far = choiceSelect(change), insert = choiceSelect(change), by = choiceSelect(change), ends = choiceSelect(change), corners = choiceSelect(change);
  const rowCount = num(), rowGap = num(), depth = num("through"), drill = num("auto"), value = num(), offset = num(), shift = num(), length = num("auto"), engagement = num("auto");
  const fit = choiceSelect(change), one = choiceSelect(change);
  const own = { holeDia: num(), tapDia: num(), threadDia: num(), pitch: num(), boreDia: num(), boreDepth: num(), sinkDia: num(), sinkAngle: num() }; // (each shows the standard's number while it is empty, and keeps what is typed)
  const ownRows = {
    holeDia: panelRow("Hole diameter", own.holeDia, "mm"), tapDia: panelRow("Tap drill", own.tapDia, "mm"), threadDia: panelRow("Thread diameter", own.threadDia, "mm"), pitch: panelRow("Pitch", own.pitch, "mm"),
    boreDia: panelRow("Counterbore diameter", own.boreDia, "mm"), boreDepth: panelRow("Counterbore depth", own.boreDepth, "mm"), sinkDia: panelRow("Countersink diameter", own.sinkDia, "mm"), sinkAngle: panelRow("Countersink angle", own.sinkAngle, "°"),
  } satisfies Record<keyof typeof own, Row>;
  const fitRow = panelRow("Fit", fit), oneRow = panelRow("Holes", one);
  fitRow.hint.textContent = "the clearance round the screw (ISO 273: fine, medium, coarse)";
  oneRow.hint.textContent = "rows made from the face's edges, or one fastener where you click the face";
  ownRows.holeDia.hint.textContent = "empty: screw size, with the fit as clearance";
  ownRows.tapDia.hint.textContent = "the hole a thread is cut into. Empty: the thread diameter less the pitch";
  ownRows.threadDia.hint.textContent = "empty: the size's own";
  ownRows.pitch.hint.textContent = "empty: the coarse thread's";
  ownRows.boreDia.hint.textContent = "empty: the head's width and a little";
  ownRows.boreDepth.hint.textContent = "empty: the head's height";
  ownRows.sinkDia.hint.textContent = "across, at the surface. Empty: the head's";
  ownRows.sinkAngle.hint.textContent = "the whole angle of the cone. Empty: 90°";
  const standardBtn = textButton("Use standard", { click: () => { el.dataset.guideStd = "1"; h.standard(); } });
  standardBtn.dataset.guidePart = "holesStandard"; // (the guide points at it, and at the fields below, `dec_mini_lessons`)
  standardBtn.title = "empty every box above, so the hole is the standard's for the type and the size";
  const standardRow = panelRow("Typed sizes", standardBtn); // (shown only while a box holds a typed number; its line says which, with the standard's beside each)
  const rows = {
    kind: panelRow("Type", kind), size: panelRow("Size", size), drill: panelRow("Drill to", drill, "mm"), depth: panelRow("Depth", depth, "mm"), far: panelRow("Nut", far),
    rowsFrom: panelRow("Line", rowsFrom), rowCount: panelRow("Rows", rowCount), rowGap: panelRow("Row spacing", rowGap, "mm"), by: panelRow("Spacing", by), value: panelRow("Every", value, "mm"), offset: panelRow("Inset", offset, "mm"), shift: panelRow("Shift along", shift, "mm"), corners: panelRow("Corners", corners), ends: panelRow("Ends", ends),
    insert: panelRow("Insert", insert), washer: panelRow("Washer", washer), length: panelRow("Length", length, "mm"),
    engagement: panelRow("Thread engagement", engagement, "%"),
  } satisfies Record<string, Row>;
    rows.drill.hint.textContent = "clearance to here, tapped past it (empty: 1.5 diameters tapped)";
  rows.depth.hint.textContent = "empty goes right through";
  rows.engagement.hint.textContent = "40 to 100: less is a bigger tap hole, easier to tap and weaker. Empty: the chart's tap drill";
  rows.far.hint.textContent = "a nut socket on the far side";
  rows.washer.hint.textContent = "a flat washer under the head (the counterbore is made wide and deep enough for it)";
  rows.insert.hint.textContent = "yes: put the screw and nuts into the holes";
  rows.length.hint.textContent = "empty: longest standard that fits";
  el.append(sectionTitle("The hole"), rows.kind.el, rows.size.el, fitRow.el, ownRows.holeDia.el, ownRows.threadDia.el, ownRows.pitch.el, ownRows.tapDia.el, ownRows.boreDia.el, ownRows.boreDepth.el, ownRows.sinkDia.el, ownRows.sinkAngle.el, standardRow.el, rows.engagement.el, rows.drill.el, rows.depth.el, rows.far.el);
  // the one fastener placed by a click (`in_2704`): its two distances, typed
  const oneBoxes = [0, 1].map((i) => { const box = numberInput({ onInput: (t) => h.oneBy(i, t), onEnter: () => h.commit(), onEscape: () => h.close() }); return { box, row: panelRow("", box, "mm") }; });
  el.append(sectionTitle("Where"), where, oneRow.el, ...oneBoxes.map((o) => o.row.el), rows.rowsFrom.el, rows.by.el, rows.value.el, rows.offset.el, rows.shift.el, rows.rowCount.el, rows.rowGap.el, rows.corners.el, rows.ends.el);
  const pointsRow = document.createElement("div");
  pointsRow.style.cssText = ruledRowCss();
  const pointsBtn = textButton("Make points", { click: () => h.points() });
  pointsBtn.dataset.guidePart = "holesPoints";
  pointsBtn.title = "make a point at each hole, to move precisely with the move tools; the holes then follow the points";
  const pointsHint = document.createElement("div");
  pointsHint.textContent = forDevice("a point at each hole, to move with the move tools (arrows, typed numbers); the holes follow them. In the view: drag a hole to move it, click it and press Delete to take it out");
  pointsHint.style.cssText = `font-size:${TEXT_SIZE.hint};color:${C.faded};margin-top:${SPACE.tight};line-height:${LEADING.hint}`;
  pointsRow.append(pointsBtn, pointsHint);
  el.append(pointsRow);
  const holeTitle = sectionTitle("The hole picked");
  const along = num("0"), across = num("0");
  const alongRow = panelRow("Along the line", along, "mm");
  const acrossRow = panelRow("Across the line", across, "mm");
  alongRow.hint.textContent = "how far it is moved from where the rules put it, along the line the row follows";
  acrossRow.hint.textContent = "and across it (positive: toward the inside)";
  const putBackBtn = textButton("Put it back", { click: () => h.putBack() });
  const putBackRow = document.createElement("div");
  putBackRow.style.cssText = `padding:${PAD.dense}`;
  putBackRow.append(putBackBtn);
  const apply = (): void => h.moveBy(along.value, across.value);
  along.addEventListener("input", apply);
  across.addEventListener("input", apply);
  el.append(holeTitle, alongRow.el, acrossRow.el, putBackRow);
  el.append(sectionTitle("Hardware"), rows.insert.el, rows.washer.el, rows.length.el);
  const buttons = panelButtons({ label: "Close", click: () => h.close() }, { label: "Cut", click: () => h.commit() });
  (buttons.firstElementChild as HTMLElement).dataset.guidePart = "holesClose"; (buttons.lastElementChild as HTMLElement).dataset.guidePart = "holesCut";
  el.append(buttons);
  putBackBtn.dataset.guidePart = "holesPutBack";
  for (const [name, field] of Object.entries({ kind, size, fit, one, rows: rowsFrom, by, value, offset, shift, rowCount, rowGap, corners, ends, depth, drill, far, insert, washer, length, engagement, ...own, one0: oneBoxes[0]!.box, one1: oneBoxes[1]!.box })) field.dataset.holeField = name;
  read = (): HolePanelValues => ({ kind: kind.value, size: size.value, by: by.value, value: value.value, ends: ends.value, corners: corners.value, offset: offset.value, shift: shift.value, depth: depth.value, far: far.value, rows: rowsFrom.value, rowCount: rowCount.value, rowGap: rowGap.value, washer: washer.value, drill: drill.value, insert: insert.value, length: length.value, fit: fit.value, one: one.value, holeDia: own.holeDia.value, tapDia: own.tapDia.value, threadDia: own.threadDia.value, pitch: own.pitch.value, boreDia: own.boreDia.value, boreDepth: own.boreDepth.value, sinkDia: own.sinkDia.value, sinkAngle: own.sinkAngle.value, engagement: engagement.value });
  const setText = (i: HTMLInputElement, v: string): void => { if (document.activeElement !== i && i.value !== v) i.value = v; };
  const show = (r: Row, on: boolean): void => { r.el.style.display = on ? "" : "none"; };
  return {
    update(v: HolePanelView | null): void {
      if (!v) { el.style.display = "none"; delete el.dataset.guideStd; return; }
      el.style.display = "block";
      el.dataset.guideCount = v.note.split(" ")[0] ?? ""; el.dataset.guidePicked = v.picked ? "1" : ""; el.dataset.guideMoved = v.picked?.moved ? "1" : ""; // (the note begins with the number of holes)
      const distance = v.values.by !== "count";
      fillSelect(kind, v.kinds, v.values.kind);
      fillSelect(size, v.sizes.map((s) => ({ id: s, label: s })), v.values.size);
      fillSelect(by, [{ id: "distance", label: "by distance" }, { id: "count", label: "by number" }], v.values.by === "count" ? "count" : "distance");
      fillSelect(ends, [{ id: "fit", label: "fit" }, { id: "remainder", label: "leave the rest" }, { id: "centre", label: "centre" }], v.values.ends);
      fillSelect(far, [{ id: "none", label: "none" }, { id: "nut", label: "pocket on the other side" }], v.values.far === "nut" ? "nut" : "none");
      fillSelect(corners, distance ? [{ id: "each", label: "every corner" }, { id: "ignore", label: "none" }, { id: "inward", label: "from the corners" }] : [{ id: "each", label: "every corner" }, { id: "ignore", label: "none" }], v.values.corners === "inward" && !distance ? "each" : v.values.corners);
      fillSelect(washer, [{ id: "none", label: "none" }, { id: "yes", label: "flat washer" }], v.values.washer === "yes" ? "yes" : "none");
      fillSelect(insert, [{ id: "none", label: "no" }, { id: "screw", label: "yes" }], v.values.insert === "screw" ? "screw" : "none");
      fillSelect(rowsFrom, [{ id: "auto", label: "automatic" }, { id: "outline", label: "edges stepped in" }, { id: "edge", label: "one edge in" }, { id: "midline", label: "one edge, centred" }], v.values.rows === "edge" || v.values.rows === "midline" || v.values.rows === "outline" ? v.values.rows : "auto");
      setText(rowCount, v.values.rowCount);
      setText(rowGap, v.values.rowGap);
      setText(value, v.values.value);
      setText(offset, v.values.offset);
      setText(shift, v.values.shift);
      setText(depth, v.values.depth);
      setText(drill, v.values.drill);
      setText(length, v.values.length);
      setText(engagement, v.values.engagement);
      fillSelect(fit, v.fits, v.values.fit);
      fillSelect(one, [{ id: "no", label: "in rows" }, { id: "yes", label: "one, by a click" }], v.values.one === "yes" ? "yes" : "no");
      // the boxes read a length in the number system in use, so their unit is that system's (they said "mm" in inches too, `dec_feature_tolerances_decimals`)
      const mm = unitName("mm");
      for (const r of [rows.drill, rows.depth, rows.rowGap, rows.offset, rows.shift, rows.length, alongRow, acrossRow, ownRows.holeDia, ownRows.tapDia, ownRows.threadDia, ownRows.pitch, ownRows.boreDia, ownRows.boreDepth, ownRows.sinkDia]) r.unit.textContent = mm;
      for (const k of Object.keys(own) as (keyof typeof own)[]) { setText(own[k], v.values[k]); own[k].placeholder = v.standard[k]; }
      const kindNow = v.values.kind;
      const threaded = kindNow === "tapped" || kindNow === "drillTap";
      show(fitRow, kindNow !== "tapped"); show(ownRows.holeDia, kindNow !== "tapped");
      show(ownRows.threadDia, threaded); show(ownRows.pitch, threaded); show(ownRows.tapDia, threaded);
      show(ownRows.boreDia, kindNow === "counterbore"); show(ownRows.boreDepth, kindNow === "counterbore");
      show(ownRows.sinkDia, kindNow === "countersunk"); show(ownRows.sinkAngle, kindNow === "countersunk");
      standardRow.hint.textContent = v.ownNote || "a number typed for another type of hole is kept for it";
      show(standardRow, v.hasOwn);
      oneBoxes.forEach((o, i) => { // the one fastener's two distances
        const d = v.mode === "one" ? v.one?.[i] : undefined;
        show(o.row, !!d);
        if (!d) return;
        o.row.label.textContent = d.label; o.row.unit.textContent = d.unit; o.row.hint.textContent = d.hint;
        setText(o.box, d.value);
      });
      const from = v.values.rows === "edge" || v.values.rows === "midline" || v.values.rows === "outline" ? v.values.rows : "auto";
      const rd = (x: number): string => roughLength(x); // (a length of a hint, said roughly, in the number system in use and at the Decimals choice, `dec_feature_tolerances_decimals`)
      const below = !!v.reach && v.reach.stack > v.reach.body + 1e-6 && !v.round;
      rows.depth.hint.textContent = v.reach && !v.round ? (below ? `empty: right through everything, ${rd(v.reach.stack)} (this body is ${rd(v.reach.body)} thick)` : `empty: right through (${rd(v.reach.body)})`) : "empty goes right through";
      drill.placeholder = below ? roughLengthText(v.reach!.body) : "auto";
      rows.drill.hint.textContent = below ? "clearance to here (the body's thickness), tapped past it" : "clearance to here, tapped past it (empty: 1.5 diameters tapped)";
      rows.value.label.textContent = distance ? "Every" : "Number";
      rows.value.unit.textContent = distance ? mm : "";
      rows.value.hint.textContent = distance ? "between holes along the path" : "of holes along the path";
      rows.offset.hint.textContent = from === "auto" ? "the inset wanted: kept clear of the edge and of the face's middle" : "how far in from the edge";
      rows.rowCount.hint.textContent = "lines of holes, each stepped in a further row spacing";
      rows.rowsFrom.hint.textContent = "the lines the rows follow are made from the face's edges";
      rows.shift.hint.textContent = v.mode === "face" ? "walk the holes round the outline" : "move the row along the line";
      rows.corners.hint.textContent = "a hole at each corner (the number counts them), or none";
      rows.ends.hint.textContent = "how the row meets the line's ends";
      const path = v.mode === "face" || v.mode === "line"; // (the spacing and the rest are for a path)
      const pk = v.picked;
      for (const e of [holeTitle, alongRow.el, acrossRow.el, putBackRow]) e.style.display = pk ? "" : "none";
      if (pk) { holeTitle.textContent = `The hole picked (${pk.number + 1})${pk.moved ? ", moved by hand" : ""}`; setText(along, pk.along); setText(across, pk.across); putBackBtn.style.display = pk.moved ? "" : "none"; }
      pointsRow.style.display = v.mode === "none" || v.mode === "one" ? "none" : ""; // (the one fastener is moved and typed where it stands: it needs no point)
      show(rows.by, path); show(rows.value, path); show(rows.shift, path);
      show(oneRow, v.mode === "face" || v.mode === "one" || v.mode === "none"); // (places picked and a line selected say where the holes go themselves)
      show(rows.rowsFrom, v.mode === "face");
      show(rows.offset, v.mode === "face" && from !== "midline");
      show(rows.rowCount, path); show(rows.rowGap, path && Number(v.values.rowCount) > 1);
      show(rows.corners, v.mode === "face" && from === "outline"); // (automatic chooses the corners itself)
      show(rows.ends, (v.mode === "line" || (v.mode === "face" && (from === "edge" || from === "midline"))) && distance);
      show(rows.drill, v.values.kind === "drillTap");
      show(rows.engagement, threaded);
      show(rows.far, !(v.values.kind === "tapped" || v.values.kind === "nutPocket" || v.values.kind === "drillTap")); // (a nut on the far side goes with a hole right through)
      show(rows.washer, v.values.insert === "screw" && ["clearance", "tapped", "drillTap", "counterbore"].includes(v.values.kind)); // (a countersunk head sits in its cone and a nut pocket has no head)
      show(rows.length, v.values.insert === "screw" && v.values.kind !== "nutPocket");
      setNote(where, v.mode === "face" ? "Along lines made from the face's edges." : v.mode === "line" ? "Along the line selected." : v.mode === "picked" ? "At the places picked." : v.mode === "one" ? (v.one ? "One fastener. Click the face to put it there, drag it, or type its distances below or in the view." : "Click the face where the fastener goes.") : "Select a face or a line.");
      setNote(warn, v.problem);
      setNote(info, v.problem ? "" : v.note);
    },
    contains(t: EventTarget | null): boolean { return t instanceof Node && el.contains(t); },
  };
}
