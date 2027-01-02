// The composition root: wires the layers together and nothing else. Device events (platform) become intents (interaction), the controller changes the state,
// and the view and the menu (ui) draw it. No behaviour decisions live here (`inv_no_logic_in_ui`).
import { chooseCard } from "./shared/compute.ts";
import { hasClearances } from "./interaction/fitexport.ts";
import { allBounds, inView } from "./interaction/lastseen.ts";
import { useRegions } from "./interaction/regions.ts";
import { typedLength } from "./shared/units.ts";
import { createBus } from "./shared/events.ts";
import type { RawInput } from "./shared/input.ts";
import type { Intent } from "./shared/input.ts";
import { settings, setReach, plainNow, USUAL_LIGHT } from "./shared/settings.ts";
import { createRecorder, clean } from "./shared/usage.ts";
import { watchFriction } from "./shared/friction.ts";
import { createOutbox } from "./shared/outbox.ts";
import { startUploads } from "./platform/usage-send.ts";
import { createGestureWatch } from "./interaction/gesturewatch.ts";
import { helpDialog, helpStart, helpChecked, helpBundle, helpSummary } from "./interaction/help.ts";
import { CASES_KEY, addCase, casesText, markSeen, mergeReplies, newCaseId, parseCases, parseReplies, repliesUrl, unreadAll, type SupportCase } from "./interaction/cases.ts";
import { sendHelp } from "./platform/help-send.ts";
import { readEnvironment, readLayout } from "./platform/environment.ts";
import { attachInput } from "./platform/dom-input.ts";
import { createRecognizer } from "./interaction/recognizer.ts";
import { hoverOn, createSession, needsKernelReplay, openReplayed, openSession, openSessionSteps, saveText, drafted, settleSession, run, scene, selection, refresh, goToCursor, dropRedo } from "./interaction/session.ts";
import type { Session } from "./interaction/session.ts";
import type { ReceiverValues, ReceiverPlan } from "./interaction/addpart.ts";
import { pickPlace, dragTarget, rowOf, movedBy, movedTarget } from "./interaction/holemove.ts";
import { pressTravel } from "./interaction/holeone.ts";
import type { Annotation } from "./interaction/annotations.ts";
import { actAnnotations } from "./interaction/annotations.ts";
import { iconKey } from "./ui/icons.ts";
import { sketchPieces } from "./interaction/exportsketch.ts";
import { laserDialog, runLaser, findingsDialog, machineChoices, machineDialog, startValues, projectMachines, recordCommands, tableRows, rowFrom, tableDialog, layersDialog, layersCommand, whyNoLayers, marksSummary, laserFaults } from "./interaction/manufacture.ts";
import { parseLibrary, libraryText, saveMachine, removeMachine, saveSettings, removeSettings } from "./interaction/library.ts";
import { flatSnapshot } from "./interaction/partsnapshot.ts";
import type { LaserValues } from "./interaction/manufacture.ts";
import { pathRepeatTarget, pathRepeatDialog, pathRepeatCommand, pathRepeatStart, pathRepeatValuesFor } from "./interaction/pathrepeat.ts";
import { receiverStart, receiverKinds, receiverSizes, receiverContext, receiverPlan, cutReceiver, makeHolePoints, placesPicked, receiverSurface, oneMoveTo, oneSnapAt, standardHole, standardHoleText, ownNote, hasOwn, fitChoices } from "./interaction/addpart.ts";
import { TEXT_ID, TEXT_EDIT_ID, TEXT_WORDS, textOfSelection, textStart, textDialog, textAnswered, textState, textChanged, textRefused, textKept, textFieldOf } from "./interaction/texttool.ts";
import type { TextAnswers } from "./interaction/texttool.ts";
import { nameFor } from "./interaction/sniff.ts";
import { exportDialog, exportWith, fitExport, suggestedName, importDialog, importWith, importedKinds, hasModel, unitsOf, KIND_OF, EXPORT_DEFAULTS, IMPORT_DEFAULTS, IMPORT_KINDS } from "./interaction/transfer.ts";
import type { ExportOptions } from "./interaction/transfer.ts";
import type { ImportOptions } from "./interaction/importfile.ts";
import type { ImportContext } from "./interaction/transfer.ts";
import { createDialog } from "./ui/dialog.ts";
import { createSpeedWatch, drawsInSoftware, speedDialog, speedHelpUseful, type SpeedState } from "./interaction/speedcheck.ts";
import { createDrawingBox } from "./ui/drawingbox.ts";
import { fontBytes } from "./platform/fonts.ts";
import { createScroll } from "./interaction/input/scroll.ts";
import { createDrawingStage } from "./ui/drawingstage.ts";
import { apartChanged, apartNow, linesNow, viewPictures, retaken, settled, cellValueCommand, gridAct, linkCommand, sheetsWithField, sheetFrom, applyAction, askViews, modelStamp, emptyDrawingCommand, drawingNamed, drawingPicture, drawingsOf, bodiesOf, whyNoExplode, drawingExportDialog, exportDrawings, sheetSize, viewGroup } from "./interaction/drawings.ts";
import type { Drawing, DrawingAction, ViewPieces, ViewDir } from "./interaction/drawings.ts";
import type { GridAction } from "./interaction/drawings.ts";
import { CELL_KINDS, cellName, dragGrid, fieldKey, findCell } from "./operation/titlegrid.ts";
import type { BlockGrid } from "./operation/titlegrid.ts";
import { sheetMm, inkOf, borderBox, drawingDefaults, gridOf, NO_DRAWING_DEFAULTS, scaleText, type DrawingDefaults } from "./operation/drawing.ts";
import { ok } from "./shared/result.ts";
import { dimClick, dimOverlay, drawingPanel, noteTarget, drawingRing, panelChange, ringChoice, ringWhy, sheetToolWhy, parseScale } from "./interaction/drawingtools.ts";
import { sheetKeyPlan, sheetKeysStandDown, isListKey, listKeyPlan } from "./interaction/sheetkeys.ts";
import { otherContext } from "./interaction/context.ts";
import type { DimDraft, MeasureTool, NoteDraft } from "./interaction/drawingtools.ts";
import type { Picked } from "./operation/drawingdim.ts";
import type { Op } from "./operation/sheetops.ts";
import { snapMark, type Snapped } from "./operation/drawingsnap.ts";
import { dimensionItems, dimensionLost, pickAt, sheetPoint, viewPoint } from "./operation/drawingdim.ts";
import type { Result } from "./shared/result.ts";
import type { Values } from "./ui/dialog.ts";
import { exportFile } from "./interaction/exportfile.ts";
import { leftOutOfFile, withLeftOut } from "./interaction/stepwords.ts";
import { aboutOf } from "./operation/file.ts";
import { webFiles, webStore } from "./platform/web-files.ts";
import { readPhoto } from "./platform/photo.ts";
import { createAutosave, withoutStep, holdTab, tabOpen } from "./platform/autosave.ts";
import { openBrowserStore } from "./platform/store.ts";
import { createProjects, type SaveStatus } from "./platform/projects.ts";
import { ghostsFromProject } from "./compiler/projectghosts.ts";
import type { StandIn } from "./interaction/standin.ts";
import { createState, reduce, advance, stopView, afterTakenBack, typingFormula, typingNumber, formulaOf, arrowsTurnView } from "./interaction/controller.ts";
import { frameOf, goneBodyTris, hiddenItemsOf } from "./interaction/frame.ts";
import { repickOf, repickAnswered } from "./interaction/repick.ts";
import { requestOverlap } from "./interaction/overlap.ts";
import { clearanceBetween } from "./interaction/clearance.ts";
import { appRows, rowIcon, fabricateRows, openRows, scanRows, settingsRows, isScrollMode } from "./interaction/appmenu.ts";
import { keyAction } from "./interaction/keymap.ts";
import { createSettings } from "./ui/settings.ts";
import type { Change } from "./ui/settings.ts";
import { keysFromText, keysToText, flyingGivenBack, autoFromText, autoToText, AUTO_KINDS, KEY_ACTIONS, chordOf } from "./interaction/preferences.ts";
import { PRESETS, type PresetId } from "./interaction/presets.ts";
import { restFromJSON, familyOfPreset, familyKeys, familySettings, familiesFromText, familiesToText, familyNameProblem, saveFamily, renameFamily, deleteFamily } from "./interaction/families.ts";
import { units, lengthFormat, formatFromText, formatToText, lengthWithUnit, lengthBoxText, lengthSetWithUnit, roughLength, unitName, lengthTypedText, asTyped } from "./shared/units.ts";
import { targetOf, patchOf, restOf, type SettingsValues } from "./interaction/profiles.ts";
import { pickOpts, surfacePoint } from "./interaction/control/state.ts";
import { decimalMark, markFromText, angleFormat, angleFormatFromText, decimals, decimalsFromText, decimalsToText, typedNumber } from "./shared/numbers.ts";
import { snapshotOf, logEntry } from "./interaction/snapshot.ts";
import { createTiming } from "./interaction/timing.ts";
import { buildStats } from "./ui/view/content.ts";
import type { AppState } from "./interaction/controller.ts";
import { fillBooleanBoxes } from "./interaction/control/select.ts";
import { pasteBodiesPlan, ENTRY_REFUSED, armTextTool, doApply, cutGone, doSketchEdit } from "./interaction/control/modal.ts";
import { frozenCopy, frozenRepeat, independentOfLast, whyNoIndependent } from "./interaction/frozencopy.ts";
import { projector, position, basis, frame as frameCamera, standardView } from "./interaction/camera.ts";
import { candidatesAt, visibleFrom } from "./interaction/picking.ts";
import { createAsyncKernel } from "./kernel-async.ts";
import { isMemoryError } from "./shared/toobig.mjs";
import { createWarmer } from "./sections-warm.ts";
import { openResultStore } from "./platform/result-store.ts";
import { clearWays } from "./platform/way-store.ts";
import type { Kernel, KernelResult } from "./compiler/kernel/adapter.ts";
import { drawRectangle, nextId, STANDIN_MS } from "./interaction/api.ts";
import type { Ref, Command, Vec3 } from "./interaction/api.ts";
import { createView } from "./ui/view.ts";
import { createScanStart } from "./ui/scanstart.ts";
import { createMenu } from "./ui/menu.ts";
import { createMouldings } from "./ui/mouldings.ts";
import { CATALOG, savedMouldings, mouldingsText, mouldingOf, mouldingPick, type Moulding } from "./interaction/mouldings.ts";
import { createRing } from "./ui/ring.ts";
import { createLearn } from "./learn.ts";
import { practiceSession } from "./interaction/guide/fixtures.ts";
import { ringItemsNow, BODY_COLOURS } from "./interaction/control/pointer.ts";
import { selectedBodies } from "./interaction/control/bodies.ts";
import { bodyKeyOf } from "./operation/commands.ts";
import { createPreviewBar } from "./ui/previewbar.ts";
import { createMotionBar } from "./ui/motionbar.ts";
import { createExplodeBar } from "./ui/explodebar.ts";
import { createSplitSize } from "./ui/splitsize.ts";
import { createConnectPanel } from "./ui/connectpanel.ts";
import { CONNECT_ID, connectFaces, isConnectFace, fitted, kindsFor, stepFaces, lipCommand, lipValues, LAID, mateThickness, connectAlone, placing, jointsCommand, placesOn, type ConnectFaces, type LipValues } from "./interaction/connect.ts";
import { layFace, layOut, defaultLayout, layoutView, placingOf, dragPlace, measureFrom, sidesOf as placeSides, placeLines, placed as placedOn, type Placing, type Layout, type LayFace, type Laid } from "./interaction/connectlayout.ts";
import { nearestOnLine } from "./interaction/holemove.ts";
import { dot } from "./math/vec.ts";
import { placeText, flatten } from "./interaction/engine.ts";
import { createCutMark } from "./ui/cutmark.ts";
import { createScan2d } from "./scan2d/start.ts";
import { createCatalog } from "./catalog/start.ts";
import { createScan3d } from "./scan3d/start.ts";
import { createScanVideo } from "./scanvideo/start.ts";
import { createScanViews } from "./scanviews/start.ts";
import { createDepthFrame } from "./scan3d/platform/depthframe.ts";
import { scanMethod } from "./compiler/scansaved.ts";
import { scanChipOf } from "./interaction/scanchip.ts";
import { listScans, dropScan } from "./platform/scan-shelf.ts";
import { createPaintBrush } from "./scan3d/ui/paintbrush.ts";
import { createLineMarks } from "./scan3d/ui/linemarks.ts";
import { findLines } from "./scan3d/compiler/lines.ts";
import { readSharp, inputOf, resized } from "./scan3d/compiler/depth.ts";
import { reliefOf as impressionRelief } from "./scan3d/compiler/relief.ts";
import { NO_FILTERS } from "./scan3d/compiler/filters.ts";
import { createDoctor } from "./doctor-page.ts";
import { doctorData, REPAIR_ID, repairTarget } from "./interaction/doctormesh.ts";
import { MESHCAD_ID, meshCadTarget } from "./interaction/meshcadtarget.ts";
import { createMeshCad } from "./meshcad/start.ts";
import { scanCad } from "./scanvideo/platform/capture.ts";
import { deflateSync, inflateSync } from "fflate";
import { setZip } from "./shared/zip.ts";
import { registerOutcome, type CompileOutcome } from "./interaction/engine.ts";
import { keyOf, readOutcome, sayToConsole, sealOutcome, differenceFrom, sessionToDraw, settledOutcome, gaveUp } from "./interaction/kept.ts";
import { openOpenedStore, type OpenedStore } from "./platform/opened-store.ts";
import { CARVE_DEFAULTS, CARVE_ID, carveCommand, carveDialog, carveFaces, greyPicture, type CarveOptions } from "./interaction/carving.ts";
import { sectionNow } from "./interaction/control/section.ts";
import { PAINT_ID, createPaint } from "./paint/start.ts";
import { DAB_SPACING, SCULPT_ID, clayChoice, sculpting, sculptAnywhere, sculptTarget, type Sculpting, type Brush } from "./interaction/sculpt.ts";
import { createClayButton, createSculptBar } from "./ui/sculptbar.ts";
import { CAGE_ID, caging } from "./interaction/cage.ts";
import { DEFORM_ID, deforming as deformOn, type Deforming } from "./interaction/deform.ts";
import { handIntent, handRaw, looking, type Hand } from "./interaction/inhand.ts";
import { createDeformUi, type Arrow } from "./ui/deform.ts";
import { DETAIL_ID, detailFound, detailing, welded, type Detailing, type Found } from "./interaction/meshdetail.ts";
import { createMeshDetailUi } from "./ui/meshdetail.ts";
import { EXPORT_QUALITY } from "./interaction/exportstl.ts";
import { SLASH_ID, slashChange, slashChoice, slashCommand } from "./interaction/slash.ts";
import { MOLDING_ID, moldingChange, moldingChoice, moldingCommand, onPart, moldingAlong, linePoints, drawnSection, type TrimPick } from "./interaction/molding.ts";
import { startTrimDrawing, layDrawnTrim } from "./interaction/control/cutter.ts";
import { createMoldingBar } from "./ui/moldingbar.ts";
import { createSlashUi } from "./ui/slash.ts";
import { pictureOf, savedPicture, onPacked } from "./interaction/picture.ts";
import { startPicturePacker } from "./picture-thread.ts";
import { startSculptThread } from "./sculpt-thread.ts";
import { extremes } from "./interaction/extremes.ts";
setZip({ deflate: (bytes, level) => deflateSync(bytes, { level: level as 4 }), inflate: (bytes) => inflateSync(bytes) });
import type { Picture } from "./interaction/picture.ts";
import { convertNext, withBrep } from "./interaction/brepkeep.ts";
import { boxesOf, savedBoxes, aroundBoxes, createReadGate, WHILE_READING, READ_SLICE_MS } from "./interaction/loading.ts";
import { savedExplodes } from "./interaction/explode.ts";
import type { ExplodeKept } from "./interaction/explode.ts";
import { createBackTo3dButton, createExitExplodedButton, createReassembleButton, createGroupButtons, createIsolateButtons, createMeshCadButton } from "./ui/isolatebutton.ts";
import { INSERT_ID, ISOLATE_ID, EXPLODE_ID, REASSEMBLE_ID, EXPLODED_SAYS, isolatedNow } from "./interaction/control/assembly.ts";
import { tickMotion, motionHolds } from "./interaction/motion.ts";
import { solveContact } from "./interaction/contact.ts";
import { createAhead } from "./contact-ahead.ts";
import { createChip } from "./ui/chip.ts";
import { COARSE, ICON_AT } from "./ui/look.ts";
import { createWorldOrb } from "./ui/worldorb.ts";
import { createHardMarks } from "./ui/hardmarks.ts";
import { createPanel } from "./ui/panel.ts";
import { movePlan, REORDER_WORDS } from "./interaction/reorder.ts";
import { slot, rightSlot, narrowPage } from "./ui/slot.ts";
import { createControls } from "./ui/controls.ts";
import { createKeypad } from "./ui/keypad.ts";
import { createGearBox } from "./ui/gearbox.ts";
import { createHolePanel } from "./ui/holepanel.ts";
import type { HolePanelView } from "./ui/holepanel.ts";
import { holesView } from "./interaction/holepreview.ts";
import type { ToolpathView } from "./interaction/toolpathview.ts";
import { isCutSketch } from "./operation/sketchnames.ts";
import { createSketchNames } from "./ui/sketchnames.ts";
import { namedSketches, placeSketchNames, type SketchNamed } from "./interaction/sketchnames.ts";
import { createToolChip } from "./ui/toolchip.ts";
import { createToolCursor } from "./ui/toolcursor.ts";
import { createFieldNote } from "./ui/fieldnote.ts";
import { iconSvg } from "./ui/icons.ts";
import { createNotices } from "./ui/notices.ts";
import { createSpinner, type Wait } from "./ui/spinner.ts";
import { onLongHintToggle } from "./ui/longhint.ts";
import { setDevice, verb } from "./shared/words.ts";
import type { Notice } from "./interaction/notice.ts";
import { openFor, saysAgain } from "./interaction/noticestack.ts";
import { createBackup } from "./platform/backup.ts";
import { zipOf } from "./operation/zip.ts";
import { createResetView } from "./ui/resetview.ts";
import { createLookMenu, lookRows, type LookSlider } from "./ui/lookmenu.ts";
import { createLookCard, type LookShown } from "./ui/lookcard.ts";
import { createAutoQuality } from "./interaction/autoquality.ts";
import { createCrosshair } from "./ui/crosshair.ts";
import { createModeSwitch } from "./ui/modeswitch.ts";
import { createHints } from "./ui/hint.ts";
import { createStandInLabels } from "./ui/standinlabel.ts";
import { createBoxView } from "./ui/boxview.ts";
import { createSelectBar } from "./ui/selectbar.ts";
import { pickOf } from "./interaction/control/state.ts";
import { createTouchCursor } from "./ui/touchcursor.ts";
import { createCutParts } from "./ui/cutparts.ts";
import { createBubbles } from "./ui/bubbles.ts";
import { installTouchTips } from "./ui/tips.ts";
import { goneLines, goneBodies, changeWords } from "./interaction/undoghost.ts";
import { stepLabel as stepLabelOf, stepsBehind, rowsBroken, rowsUnsure, bodiesOfStep, clipName } from "./interaction/panels.ts";
import { BODY_SWATCH, C, CONTROL, DARK_VIEW, HEX, LAYER, RADIUS, UNIT, V, darkPalette, fontOf, hexOf, lineOf, showTable, SPACE } from "./shared/style.ts";
import type { ColorName } from "./shared/style.ts";
import { receiverLabel, screwFor, type FastenerSize, type ReceiverKind } from "./operation/fasteners.ts";
import { holeOfFace, movedSince } from "./interaction/screwin.ts";
import { NONE, inverse, applyPoint, applyDir, type Rigid } from "./operation/frames.ts";
import { cutOfStep, faceOfRecord, withFasteners } from "./interaction/fastenercut.ts";
import { isLanguage, language, loadLanguage, t, translateText, type LanguageCode } from "./shared/i18n.ts";
import { refreshTranslation } from "./ui/translate.ts";
import { installStyle } from "./ui/look.ts";
import { canceledNow } from "./interaction/control/canceled.ts";

const host = document.getElementById("view")!;
const statusEl = document.getElementById("status")!;
const view = createView(host);
const chipHandlers = {
  entry: (field: number, text: string): boolean => { // (false: the text was refused and nothing of it is kept, so the box goes back to what is: it showed 1e9 and applied 1, `view-10`, `in_4151`)
    const was = state, same = (a: object, b: object, but: string): boolean => Object.keys(a).every((k) => k === but || (a as Record<string, unknown>)[k] === (b as Record<string, unknown>)[k]);
    dispatch({ type: "entry", field, text });
    return !(state.session.message === ENTRY_REFUSED && state.session !== was.session /* (a text that is not a number yet changes nothing and is not a refusal: after one refused key a lone minus was put back to the old number) */ && same(state, was, "session") && same(state.session, was.session, "message"));
  },
  more: () => { if (state.panel !== "fits") dispatch({ type: "runAction", id: "fit:tool" }); }, // (a surface's clearance in its bubble: to the clearances, `dec_clearance_tool`)
  focus: (on: boolean) => dispatch({ type: "fieldFocus", on }),
  opLock: () => dispatch({ type: "runAction", id: "op:lock" }),
  swap: (to: "fillet" | "chamfer") => dispatch({ type: "sizeKind", kind: to }), // (the button on a fillet or chamfer's bubble, `in_2131`)
  enter: () => {
    dispatch({ type: "typed", key: "Enter", shift: false });
    // (a typed size keeps the tool in hand on a finger too, as with a mouse: the bar's check or x puts it away; `in_2812`, taking back `in_290`)
  },
  cancel: () => dispatch({ type: "escape" }),
};
const gearBox = createGearBox(document.body, chipHandlers); // (the gear tool's numbers: a labelled panel that stands still, `in_685`)
const chips: ReturnType<typeof createChip>[] = []; // one value bubble, or several (a linear repeat has one on each axis)
const chipAt = (i: number) => (chips[i] ??= createChip(document.body, chipHandlers));
const bubbles = createBubbles(document.body, {
  longPress: (x, y) => dispatch({ type: "menu", x, y, touch: true }),
  focus: (id) => dispatch({ type: "relation", act: "focus", id }),
  offer: (id) => dispatch({ type: "runAction", id }),
  hover: (id) => queueMicrotask(() => { if (!ring.open && !menu.open) dispatch({ type: "relation", act: "hover", id }); }), // (not with a menu open: any intent but pointing closes it)
  // (after the frame that is being drawn: a bubble taken away under the pointer says so from inside it)
  remove: (id) => dispatch({ type: "relation", act: "remove", id }),
  lock: (id) => dispatch({ type: "relation", act: "lock", id }),
  axis: (id) => dispatch({ type: "relation", act: "axis", id }),
  set: (id, value) => dispatch({ type: "relation", act: "set", id, value }),
  formula: (text, angle) => formulaOf(state, text, angle ? "angle" : "length"), // (a parameter's name or a formula in a dimension's box, `dec_named_parameters`, `in_2691` question 12 a)
  link: (id, text) => dispatch({ type: "relation", act: "link", id, text }),
  measure: (value, id) => (id === "hole:moved" ? holesSetDistance(value) : id?.startsWith("hole:one") ? holesSetOne(Number(id.slice("hole:one".length)), value) : dispatch({ type: "relation", act: "measure", id: id ?? null, value })),
  moved: () => { dirty = true; },
  shift: (id, dx, dy) => dispatch({ type: "relation", act: "shift", id, by: [dx, dy] }),
  act: (id, part) => (id.startsWith("scanagain:") ? menuPick(id) : dispatch({ type: "runAction", id, ...(part ? { part: part as never } : {}) })), // (the buttons of what is selected: they were the helpful bar, `in_1160`, `in_1952`)
});
// Until `boot` has made the state there is nothing for a press, a key or a drop to act on (the kernel can take a while to load): they are stopped before any listener of the page hears them. Keys keep the browser's own meaning (reload).
let pageReady = false;
for (const type of ["keydown", "keyup", "pointerdown", "pointerup", "pointermove", "mousedown", "mouseup", "click", "dblclick", "contextmenu", "wheel", "touchstart", "touchend", "paste", "copy", "cut", "dragover", "drop"]) {
  window.addEventListener(type, (e) => { if (pageReady) return; e.stopImmediatePropagation(); if (type === "contextmenu" || type === "dragover" || type === "drop") e.preventDefault(); }, true);
}
installTouchTips((text) => say(text), (text) => { if (state.session.message === text) { state = { ...state, session: { ...state.session, message: null } }; dirty = true; } }); // (a held press says the title of a button in the bottom bar, for a finger has no hover, `in_300`, `in_2814`)
const bus = createBus<{ input: RawInput }>();
chooseCard(location.search); // (`?gpu=off` in the address keeps every job to the processor)
const recognizer = createRecognizer({ formula: () => !!state && typingFormula(state), typing: () => !!state && typingNumber(state) });
const panel = createPanel(document.body, {
  renameFile: (name) => projectRenameTo(name),
  hover: (key) => { if (key !== state.panelHover) { state = { ...state, panelHover: key }; dirty = true; } }, // (only how the view is looked at: no input of the model, so it goes past `dispatch` and what that records)
  row: (id, act, add) => { if (act === "doctor") void doctor.show(id); else if (act === "scan") menuPick(`scanagain:${id}`); else dispatch({ type: "panelRow", id, act, ...(add ? { add: true } : {}) }); },
  action: (id) => dispatch({ type: "panelAction", id }),
  insert: () => dispatch({ type: "stepInsert" }),
  // a step's row dragged to another place in the History list (`dec_feature_history_rows`, `in_2705`): while it is held the list asks whether it may be let go there; let go, it is moved, or why not is said
  move: (id, before) => dispatch({ type: "stepMove", id, before }),
  moveAsk: (id, before) => { if (state.tool || state.repeat || state.stepEdit) return { why: REORDER_WORDS.busy, ids: [id], same: false }; const p = movePlan(state.session.history.scene, id, before); return p.ok ? { why: null, ids: p.ids, same: p.same } : { why: p.why, ids: [id], same: false }; },
  tab: (id) => { if (state.panel !== id) dispatch({ type: "panel", name: id as "history" | "bodies" | "sketches" }); }, // (the three buttons of the History list, `in_1988`)
  go: (id, before) => dispatch({ type: "stepGo", id, ...(before === "start" ? { start: true } : before ? { before: true } : {}) }),
  edit: (id) => dispatch({ type: "stepEdit", id }),
  set: (id, key, value, entered) => dispatch({ type: "stepSet", id, key, value, ...(entered ? { entered: true } : {}) }),
  link: (id, key, expr, entered) => dispatch({ type: "stepLink", id, key, expr, ...(entered ? { entered: true } : {}) }),
  param: (name, expr, as) => dispatch({ type: "paramSet", name, expr, ...(as ? { as } : {}) }),
  fit: (op, name) => dispatch({ type: "fit", op, ...(name !== undefined ? { name } : {}) }),
  rename: (id, name) => dispatch({ type: "rename", id, name }),
  unparam: (name) => dispatch({ type: "paramRemove", name }),
  undo: () => dispatch({ type: "undo" }),
  redo: () => dispatch({ type: "redo" }),
  close: () => dispatch({ type: "panel", name: state.panel ?? "bodies" }),
});
let state: AppState;
let lastFrame: ReturnType<typeof frameOf> | null = null;
const timing = createTiming();
let drawnAt: number | null = null; // (when the last frame that drew was done: the next frame starts after the browser has handed it to the graphics card, `in_498`)
let staleSince: number | null = null; // (when the picture began to wait for the kernel's answer: the time until that answer is drawn is what an edit makes you wait)
/** What stands in for the kernel until `boot` has one (nothing asks it anything before). */
const notReady: Kernel = {
  name: "not started",
  init: async () => undefined,
  evaluate: () => { throw new Error("the kernel has not started yet"); },
  exportMesh: async () => ({ ok: false, error: "the kernel has not started yet" }),
  exportStep: async () => ({ ok: false, error: "the kernel has not started yet" }),
};
let engine: Kernel = notReady; // the kernel in use: on its own thread when that could start (`boot`), else the one in this page (loaded only then: it is most of the app's code, `in_990`)
let dirty = true;
useRegions((g) => engine.exportMesh(g, { tolerance: 0.02, angular: 0.1, last: true }), () => { dirty = true; }); // (the kernel's region of a pull, asked once for the preview, `dec_tool_region`)

/**
 * What the person typed in or chose to save, kept with the browser. When it cannot be (storage full or blocked) they are told, once, when the line is free (`frame`); a plain preference is written with
 * `webStore.set` and stays quiet.
 */
let notKept: "no" | "due" | "told" = "no";
function keepTyped(key: string, value: string): void { if (!webStore.set(key, value) && notKept === "no") notKept = "due"; }
const NOT_KEPT = "Could not keep what you entered: browser storage is full or blocked";

const SCROLL_KEY = "cad.scrollMode";
const savedScroll = webStore.get(SCROLL_KEY);
if (isScrollMode(savedScroll)) recognizer.setScrollMode(savedScroll);

const OUTLINE_KEY = "cad.outlines", SNAP_KEY = "cad.snap";
if (webStore.get(SNAP_KEY) === "0") settings.sketch.snapOn = false;
const AUTO_KEY = "cad.autoConstraints"; // (which kinds of constraint a snap makes by itself, `dec_auto_constraint_toggles`: none unless the person switched it on in Settings)
Object.assign(settings.sketch.autoConstraints, autoFromText(webStore.get(AUTO_KEY)));
if (webStore.get(OUTLINE_KEY) === "0") settings.theme.outlines = false;
const MESH_OUTLINE_KEY = "cad.meshOutlines";
if (webStore.get(MESH_OUTLINE_KEY) === "1") settings.theme.meshOutlines = true;
const DETAILED_KEY = "cad.detailed"; // (the detailed display, `dec_detailed_display`, `in_2692`, `in_2694`: the simple one unless the person switched it on; kept with the browser, as the other choices of the Settings page are)
if (webStore.get(DETAILED_KEY) === "1") settings.display.detailed = true;
const CUTS_KEY = "cad.showcuts", AXES_KEY = "cad.axes";
if (webStore.get(CUTS_KEY) === "1") settings.display.cuts = true;
if (webStore.get(AXES_KEY) === "0") settings.display.axes = false;
const setCuts = (on: boolean): void => { settings.display.cuts = on; webStore.set(CUTS_KEY, on ? "1" : "0"); state = { ...state, showCuts: on }; dirty = true; };
const setAxes = (on: boolean): void => { settings.display.axes = on; webStore.set(AXES_KEY, on ? "1" : "0"); if (!state.session.history.commands.length) state = { ...state, worldHidden: !on }; dirty = true; }; // (an empty project is a new one: it follows at once)
/** Switch the detailed display, from Settings or from View in the right-click menu: only what is drawn changes. */
// the light, the finish of all bodies and the picture quality (`dec_look_controls`), kept in this browser; what is not kept is the usual
const LOOK_KEY = "cad.look2";
const LOOK_FIELDS = ["lightTurnDeg", "lightUpDeg", "lightBright", "lightSoft", "allGloss", "quality"] as const;
try { const was = JSON.parse(webStore.get(LOOK_KEY) ?? "{}") as Record<string, unknown>; for (const k of LOOK_FIELDS) if (typeof was[k] === "number" || (k === "quality" && was[k] === "auto")) (settings.view as Record<string, unknown>)[k] = was[k]; } catch { /* (what cannot be read is the usual) */ }
const setMeshOutlines = (on: boolean): void => { settings.theme.meshOutlines = on; webStore.set(MESH_OUTLINE_KEY, on ? "1" : "0"); view.rebuild(); };
const setDetailed = (on: boolean): void => { settings.display.detailed = on; webStore.set(DETAILED_KEY, on ? "1" : "0"); dirty = true; };
/** The row of View in the right-click menu: the other display, and a line that says which is on now (the menu is put away with it, so the next Esc is not spent on it). */
const toggleDetailed = (): void => {
  setDetailed(!settings.display.detailed);
  state = { ...state, menu: null, session: { ...state.session, message: settings.display.detailed ? "Detailed display: an open sketch shows all its dimensions and constraints, and its state. Only what is shown changes" : "Simple display: a sketch shows the dimensions and constraints of what is selected" } };
};
const PAN_KEY = "cad.panScale";
const savedPan = Number(webStore.get(PAN_KEY));
if (Number.isFinite(savedPan) && savedPan > 0) settings.input.trackpadPanScale = savedPan;

const MIDDLE_KEY = "cad.middleButton", WHEEL_KEY = "cad.wheelReversed"; // (the middle button and the wheel's direction as other CAD programs have them, `in_2691` question 26)
if (webStore.get(MIDDLE_KEY) === "orbit") settings.input.middleButton = "orbit";
if (webStore.get(WHEEL_KEY) === "1") settings.input.wheelReversed = true;
const LANG_KEY = "cad.language";
if (isLanguage(webStore.get(LANG_KEY))) language.code = webStore.get(LANG_KEY) as typeof language.code;
await loadLanguage(language.code).catch(() => {}); // (before anything is written on the page; not to be had: English)
/** The page says which language it is in (`lang` of the document, as a browser and a screen reader name it): it said "en" whatever was chosen (`in_4151`). */
const sayLanguage = (c: LanguageCode): void => { document.documentElement.lang = c === "zhtw" ? "zh-Hant" : c === "zh" ? "zh-Hans" : c === "pt" ? "pt-BR" : c; };
sayLanguage(language.code);
/** The language chosen: kept, its table fetched, the page put into it. */
function chooseLanguage(code: LanguageCode): Promise<void> {
  language.code = code;
  sayLanguage(code);
  webStore.set(LANG_KEY, code);
  refreshTranslation();
  const done = spinner.begin("Loading language", { delayMs: 300 });
  return loadLanguage(code).then(() => { if (language.code === code) { refreshTranslation(); dirty = true; drawingRender(); } /* (a sheet's words are made with it, not translated on the page) */ }, () => say("The language did not load. Reload to try again")).finally(() => done());
}
const ANGLE_KEY = "cad.angleFormat", THEME_KEY = "cad.theme", GRID_KEY = "cad.gridStep", STEP_KEY = "cad.step", ZOOMTO_KEY = "cad.zoomToCursor", LIGHT_KEY = "cad.lightGraphics", PLAIN_KEY = "cad.plainSurfaces", DRAWDEF_KEY = "cad.drawingDefaults"; // (`dec_settings_more`, `in_3034`)
angleFormat.kind = angleFormatFromText(webStore.get(ANGLE_KEY));
const MARK_KEY = "cad.decimalMark"; // (`dec_number_marks`, `in_3063`)
decimalMark.choice = markFromText(webStore.get(MARK_KEY));
const keptStep = (key: string): number | null => { const n = Number(webStore.get(key)); return webStore.get(key) !== null && Number.isFinite(n) && n > 0 ? n : null; };
settings.grid.stepMm = keptStep(GRID_KEY); settings.op.stepMm = keptStep(STEP_KEY);
if (webStore.get(ZOOMTO_KEY) === "0") settings.input.zoomToCursor = false;
if (webStore.get(LIGHT_KEY) === "1") settings.view.lightGraphics = true;
if (webStore.get(PLAIN_KEY) === "1") settings.view.plainSurfaces = true;
// the speed check (`dec_speed_check`, `in_3488` answer 10): on unless switched off ("Don't ask again" switches it off). A scripted browser is not asked: its drawing says nothing of a person's device.
const SPEED_KEY = "cad.speedCheck";
let speedCheck = webStore.get(SPEED_KEY) !== "0", speedAnswered = false; // (answered: the box was opened this visit)
const speed = createSpeedWatch(settings.speed);
let speedFrameAt: number | null = null, software = false; // (`speedFrameAt`: when the last frame that drew began, for the time to the next)
try { const d = restFromJSON({ drawing: JSON.parse(webStore.get(DRAWDEF_KEY) ?? "null") })?.drawing; if (d) Object.assign(drawingDefaults, d); } catch { /* (nothing kept, or not readable: the usual) */ }
const COLOURS_KEY = "cad.recentColours"; // (the colours made with the chooser, the latest first, `dec_body_colours`)
try { const c = JSON.parse(webStore.get(COLOURS_KEY) ?? "[]"); if (Array.isArray(c)) settings.colours.recent = c.filter((x): x is string => typeof x === "string" && /^#[0-9a-f]{6}$/.test(x)).slice(0, settings.colours.max); } catch { /* (nothing kept, or not readable: none) */ }
const rememberColour = (hex: string): void => { const h = hex.toLowerCase(); settings.colours.recent = [h, ...settings.colours.recent.filter((x) => x !== h)].slice(0, settings.colours.max); webStore.set(COLOURS_KEY, JSON.stringify(settings.colours.recent)); };
const themeKept = webStore.get(THEME_KEY);
let themeChoice: "light" | "dark" | "system" = themeKept === "dark" || themeKept === "light" ? themeKept : "system"; // (the computer's own theme unless one was chosen)
const SPACE_KEY = "cad.spaceFly"; // (game mode while Space is held, or switched by it: hold unless the person chose toggle, `dec_game_mode_hold_space`)
if (webStore.get(SPACE_KEY) === "toggle") settings.input.spaceFly = "toggle";

/** The usage recorder (`dec_feedback_and_friction`, `in_2784`): on unless the person switched it off in Settings, anonymous, and nothing leaves the page yet (the last events are kept for a help request and for Settings' list). */
const USAGE_KEY = "cad.usage", USAGE_NOTICE_KEY = "cad.usageNoticed";
const usage = createRecorder({ on: webStore.get(USAGE_KEY) !== "0" });
const BUILD = typeof __BUILD__ === "string" ? __BUILD__ : "";
{ // (the machine, once a visit: the keyboard layout is told late, so the event waits a moment for it)
  const env = readEnvironment();
  void Promise.race([readLayout(), new Promise<string>((r) => setTimeout(() => r(""), 1500))]).then((layout) => usage.record({ kind: "session", build: BUILD, env: { ...env, layout } }));
}
/** Errors of the page and of promises: only where, and whether a script that is not ours stands in the stack (an extension). */
const foreign = (stack: unknown): boolean => /(chrome|moz|safari-web)-extension:\/\//.test(String(stack ?? ""));
/** The kept outbox (`in_2794`): every event is also kept in this browser until a server takes it, so a reload loses none; switched off, it is emptied with the rest. Nothing is sent while `settings.support.usageEndpoint` is empty. */
const outbox = createOutbox({ load: () => webStore.get("cad.usageOutbox") ?? null, save: (t) => webStore.set("cad.usageOutbox", t) });
if (!usage.on) outbox.clear();
usage.listen((_ev, added) => outbox.add(usage.id, usage.startedAt, added));
window.addEventListener("pagehide", () => outbox.flush());
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") outbox.flush(); });
startUploads({ outbox, endpoint: () => settings.support.usageEndpoint, on: () => usage.on, build: BUILD });
watchFriction(usage, () => { try { return state.tool?.kind ?? (state.sketchOn ? "sketch" : "model"); } catch { return "none"; } /* (an event before the page has its state) */ }); // (patterns of trouble in the events become `friction` events, `dec_feedback_and_friction` point 4)
const lastErrors: string[] = []; // (the words of the last page errors: only for a help request the person sends, never in the usage stream)
window.addEventListener("error", (e) => { lastErrors.push(clean(e.message ?? "", 160)); if (lastErrors.length > 10) lastErrors.shift(); });
window.addEventListener("error", (e) => usage.record({ kind: "error", where: "window", foreign: foreign(e.error?.stack) || foreign(e.filename) }));
// the page's own memory can run out on a very big model: what is drawn stays, and it is said (`in_3488` answer 9; a tab the browser itself closes cannot be caught, `dec_frozen_page_recovery` covers that)
const PAGE_FULL = "too big to work out here: undo the last step";
window.addEventListener("error", (e) => { if (isMemoryError(e.error ?? e.message)) say(PAGE_FULL); });
window.addEventListener("unhandledrejection", (e) => { if (isMemoryError(e.reason)) say(PAGE_FULL); });
window.addEventListener("unhandledrejection", (e) => usage.record({ kind: "error", where: "promise", foreign: foreign((e.reason as { stack?: unknown } | null)?.stack) }));
// said once, the first time: it is on, and where it is switched off (the words are open for the human's say, `dec_feedback_and_friction`)
if (usage.on && webStore.get(USAGE_NOTICE_KEY) !== "1") { webStore.set(USAGE_NOTICE_KEY, "1"); setTimeout(() => say("Usage statistics are on: tools, keys and computer type only, no names or models. Switch off in Settings"), 4000); }
const HISTORY_KEY = "cad.keepHistory";
let keepHistory = webStore.get(HISTORY_KEY) !== "0"; // (the log of what was done goes into a saved file unless the settings say not, `in_2204`)
const KEYS_KEY = "cad.keys";
const UNITS_KEY = "cad.units";
const USUAL_KEYS: Record<string, string[]> = JSON.parse(JSON.stringify(settings.input.keys));
settings.input.keys = keysFromText(webStore.get(KEYS_KEY), USUAL_KEYS);
const KEYS_SIDES_KEY = "cad.keysSides"; // (kept keys from before a flying key could be another action's too are mended once: a flying that lost its key to one gets it back, `in_2702`, `flyingGivenBack`)
if (webStore.get(KEYS_SIDES_KEY) !== "1") {
  if (webStore.get(KEYS_KEY) !== null) { settings.input.keys = flyingGivenBack(settings.input.keys, USUAL_KEYS); webStore.set(KEYS_KEY, keysToText(settings.input.keys, USUAL_KEYS)); }
  webStore.set(KEYS_SIDES_KEY, "1");
}
if (webStore.get(UNITS_KEY) === "in") units.system = "in";
const FORMAT_KEY = "cad.lengthFormat"; // (how a length is written: decimal, fractional inches or feet and inches, and the smallest fraction; nothing kept is decimal, `dec_length_formats`)
Object.assign(lengthFormat, formatFromText(webStore.get(FORMAT_KEY)));
if (units.system !== "in" && lengthFormat.kind !== "decimal") lengthFormat.kind = "decimal"; // (the fractional formats are inch formats)
const DECIMALS_KEY = "cad.decimals"; // (how many decimal places lengths and angles are shown with, kept with the browser like the number system; nothing kept is Standard, `dec_feature_tolerances_decimals`)
decimals.places = decimalsFromText(webStore.get(DECIMALS_KEY));
const PRESET_KEY = "cad.preset"; // (the answer to the first-setup question, kept only so that it is asked once, `dec_first_setup_presets`: nothing reads it to decide how the app behaves)
/**
 * The first visit's card asks the question, "Which CAD program do you know?": ON (`in_2705`: "6 yes switch it on"). It offers and never sets anything by itself: a preset is taken only by pressing one of
 * its choices, "Not now" and the cross leave every setting as it is, and it is not put to a person who has already chosen any of the settings a preset writes (`presetAsked`, below). At any later time
 * the key binding families in Settings, Keyboard (`dec_key_binding_families`) give the same keys, and offer the other settings beside them.
 */
const PRESET_ON_FIRST_VISIT: boolean = true;
/** The key binding families the person saved and the family last taken or saved (`dec_key_binding_families`, `in_2707`), kept with the browser as the other choices of the Settings page are. */
const FAMILIES_KEY = "cad.keyFamilies";
let keyFamilies = familiesFromText(webStore.get(FAMILIES_KEY), USUAL_KEYS);
const keepFamilies = (saved: typeof keyFamilies.saved, preferred: string | null): void => { keyFamilies = { saved, preferred }; keepTyped(FAMILIES_KEY, familiesToText(saved, preferred, USUAL_KEYS)); };
/**
 * A key binding family taken (`dec_key_binding_families`, `in_2707`): THE KEYS ARE SET AND NOTHING ELSE, whichever family it is (Default, a CAD program, one the person saved). After review: a press on
 * a family used to replace the constraint switches, the detailed display, the middle button and the wheel as well, with nothing asked.
 */
const takeFamily = (id: string): void => {
  const keys = familyKeys(id, USUAL_KEYS, keyFamilies.saved);
  if (!keys) return;
  settings.input.keys = keys; keepTyped(KEYS_KEY, keysToText(keys, USUAL_KEYS));
  keepFamilies(keyFamilies.saved, id);
};
/**
 * The settings that go with a family of the app's own, set and kept, each as its own row of the Settings page would: which constraints are made by themselves, the detailed display, the middle button, the
 * wheel. Only by the button that offers them under the chooser, which names each one it changes, and by the first visit's card (`applyPreset`).
 */
const takeFamilySettings = (id: string): void => {
  const s = familySettings(id);
  if (!s) return;
  for (const k of AUTO_KINDS) settings.sketch.autoConstraints[k.id] = s.autoConstraints[k.id];
  webStore.set(AUTO_KEY, autoToText(settings.sketch.autoConstraints));
  setDetailed(s.detailed);
  settings.input.middleButton = s.middleButton; webStore.set(MIDDLE_KEY, s.middleButton);
  settings.input.wheelReversed = s.wheelReversed; webStore.set(WHEEL_KEY, s.wheelReversed ? "1" : "0");
};
/**
 * A preset taken by the first visit's card (`dec_first_setup_presets`, `in_2693`, `in_2694`): the ordinary settings its line of the table (`presets.ts`) names are set and kept, and nothing else is. It is
 * that line's key binding family taken together with the settings that go with it; the card is put only to a person who has chosen none of them yet (`presetAsked`), so nothing of theirs is replaced.
 */
const applyPreset = (id: PresetId): void => {
  if (!PRESETS.some((x) => x.id === id)) return;
  takeFamilySettings(familyOfPreset(id));
  takeFamily(familyOfPreset(id));
  webStore.set(PRESET_KEY, id);
  dirty = true;
};

/** The number system, kept: inches or millimetres. Millimetres end a fractional or feet-inches format, which are inch formats (`dec_length_formats`). */
const setNumberSystem = (v: typeof units.system): void => {
  units.system = v; webStore.set(UNITS_KEY, v);
  if (v !== "in" && lengthFormat.kind !== "decimal") { lengthFormat.kind = "decimal"; webStore.set(FORMAT_KEY, formatToText(lengthFormat)); }
  refreshTranslation(); // (the sentences on the page follow the units, `in_3488`)
};
/** The length format, kept. Fractional inches and feet and inches are inch formats: choosing one puts the number system in inches, so that a plain number typed means what the box shows. */
/** The theme shown: light or dark, with System following the computer's own (`dec_settings_more`). The page's colours are one table (`installStyle`), the 3D view's background, axes and grid are set and the view drawn again; a drawing's paper stays white. */
const applyTheme = (): void => {
  const dark = themeChoice === "dark" || (themeChoice === "system" && typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches);
  const table = dark ? darkPalette : V, hex = (name: ColorName): number => hexOf(table[name]);
  installStyle(table); showTable(table);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  settings.theme.background = dark ? DARK_VIEW.background : HEX.paper;
  settings.theme.bodyColor = dark ? DARK_VIEW.body : HEX.body; // (a body's default colour: black in the dark theme; a colour given to a body is its own and stays)
  settings.theme.bodyEdge = dark ? DARK_VIEW.bodyEdge : HEX.bodyEdge; // (`in_3196`)
  // the colours of drawn lines are those of the theme's table: a sketch is drawn in the solid teal, which the dark theme changes over (`dec_control_styles`)
  const lines = settings.theme.sketch;
  settings.theme.sketchLine = settings.theme.markScore = lines.underDefined = lines.construction = lines.guide = lines.copies = hex("teal");
  lines.fullyDefined = lines.dot = settings.theme.previewWire = settings.theme.previewSheet = hex("ink");
  lines.note = settings.theme.previewTravel = hex("faded");
  settings.theme.seeThrough = dark ? DARK_VIEW.seeThrough : HEX.seeThrough; // (the dark see-through veil of a hollow's preview, a wireframe and the like cannot be seen on a dark view)
  settings.theme.axis = [...(dark ? DARK_VIEW.axis : UNIT.axis)] as [number, number, number];
  settings.grid.color = [...(dark ? DARK_VIEW.grid : UNIT.grid)] as [number, number, number];
  view.applyDisplay(); view.rebuild();
};
const setTheme = (t: typeof themeChoice): void => { themeChoice = t; webStore.set(THEME_KEY, t); applyTheme(); };
if (typeof matchMedia === "function") matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { if (themeChoice === "system") applyTheme(); });
if (themeChoice !== "light") applyTheme(); // (the page starts light: only a dark one has to be put on)
const setStep = (key: string, mm: number | null): void => { keepTyped(key, mm === null ? "" : String(mm)); };
const setDrawingDefaults = (d: DrawingDefaults): void => { Object.assign(drawingDefaults, NO_DRAWING_DEFAULTS, d); keepTyped(DRAWDEF_KEY, JSON.stringify(d)); };
const setPlainSurfaces = (on: boolean): void => { settings.view.plainSurfaces = on; webStore.set(PLAIN_KEY, on ? "1" : "0"); view.rebuild(); };
const setLightGraphics = (on: boolean): void => { settings.view.lightGraphics = on; webStore.set(LIGHT_KEY, on ? "1" : "0"); view.applyDisplay(); };
const setLengthFormat = (kind: typeof lengthFormat.kind, denom: typeof lengthFormat.denom): void => {
  lengthFormat.kind = kind; lengthFormat.denom = denom; webStore.set(FORMAT_KEY, formatToText(lengthFormat));
  if (kind !== "decimal" && units.system !== "in") { units.system = "in"; webStore.set(UNITS_KEY, "in"); }
  refreshTranslation();
};
/** Every setting of the page that a profile can hold, as it is now (`dec_settings_profiles`). */
const valuesNow = (): SettingsValues => ({ cuts: settings.display.cuts, axes: settings.display.axes, speedCheck, units: units.system, decimals: decimals.places, kind: lengthFormat.kind, denom: lengthFormat.denom, outlines: settings.theme.outlines, meshOutlines: settings.theme.meshOutlines, detailed: settings.display.detailed, snapSketch: settings.sketch.snapOn, autoConstraints: { ...settings.sketch.autoConstraints }, scrollMode: recognizer.scrollMode, panScale: settings.input.trackpadPanScale, middleButton: settings.input.middleButton, wheelReversed: settings.input.wheelReversed, spaceFly: settings.input.spaceFly, angle: angleFormat.kind, mark: decimalMark.choice, theme: themeChoice, light: settings.view.lightGraphics, plain: settings.view.plainSurfaces, zoomToCursor: settings.input.zoomToCursor, gridStep: settings.grid.stepMm, step: settings.op.stepMm, drawing: { ...drawingDefaults }, keys: settings.input.keys });
/**
 * A profile taken (`dec_settings_profiles`, `in_3028`) with the rows in `skip` left as they are: each value it holds that would change, and is not skipped, is set and kept as its own row of the Settings page
 * would set it. `keysOnly`: the keys of the profile and nothing else (the chooser in Keyboard). The profile is marked as the last taken either way; whether the settings are still its is read off them.
 */
const takeProfile = (id: string, skip: ReadonlySet<string>, keysOnly: boolean): void => {
  const t = targetOf(id, USUAL_KEYS, keyFamilies.saved);
  if (!t) return;
  const p = patchOf(t, valuesNow(), skip, keysOnly);
  if (p.units !== undefined) setNumberSystem(p.units);
  if (p.kind !== undefined) setLengthFormat(p.kind, p.denom ?? lengthFormat.denom);
  if (p.decimals !== undefined) { decimals.places = p.decimals; webStore.set(DECIMALS_KEY, decimalsToText(p.decimals)); }
  if (p.outlines !== undefined) { settings.theme.outlines = p.outlines; webStore.set(OUTLINE_KEY, p.outlines ? "1" : "0"); view.rebuild(); }
  if (p.meshOutlines !== undefined) setMeshOutlines(p.meshOutlines);
  if (p.detailed !== undefined) setDetailed(p.detailed);
  if (p.cuts !== undefined) setCuts(p.cuts);
  if (p.axes !== undefined) setAxes(p.axes);
  if (p.speedCheck !== undefined) setSpeedCheck(p.speedCheck);
  if (p.snapSketch !== undefined) { settings.sketch.snapOn = p.snapSketch; webStore.set(SNAP_KEY, p.snapSketch ? "1" : "0"); }
  if (p.autoConstraints) { for (const k of AUTO_KINDS) settings.sketch.autoConstraints[k.id] = p.autoConstraints[k.id]; webStore.set(AUTO_KEY, autoToText(settings.sketch.autoConstraints)); }
  if (p.scrollMode !== undefined) { recognizer.setScrollMode(p.scrollMode); webStore.set(SCROLL_KEY, p.scrollMode); }
  if (p.panScale !== undefined) { settings.input.trackpadPanScale = p.panScale; webStore.set(PAN_KEY, String(p.panScale)); }
  if (p.middleButton !== undefined) { settings.input.middleButton = p.middleButton; webStore.set(MIDDLE_KEY, p.middleButton); }
  if (p.wheelReversed !== undefined) { settings.input.wheelReversed = p.wheelReversed; webStore.set(WHEEL_KEY, p.wheelReversed ? "1" : "0"); }
  if (p.spaceFly !== undefined) { settings.input.spaceFly = p.spaceFly; webStore.set(SPACE_KEY, p.spaceFly); }
  if (p.angle !== undefined) { angleFormat.kind = p.angle; webStore.set(ANGLE_KEY, p.angle); }
  if (p.mark !== undefined) { decimalMark.choice = p.mark; webStore.set(MARK_KEY, p.mark); }
  if (p.theme !== undefined) setTheme(p.theme);
  if (p.light !== undefined) setLightGraphics(p.light);
  if (p.plain !== undefined) setPlainSurfaces(p.plain);
  if (p.zoomToCursor !== undefined) { settings.input.zoomToCursor = p.zoomToCursor; webStore.set(ZOOMTO_KEY, p.zoomToCursor ? "1" : "0"); }
  if (p.gridStep !== undefined) { settings.grid.stepMm = p.gridStep; setStep(GRID_KEY, p.gridStep); }
  if (p.step !== undefined) { settings.op.stepMm = p.step; setStep(STEP_KEY, p.step); }
  if (p.drawing !== undefined) setDrawingDefaults(p.drawing);
  if (p.keys) { settings.input.keys = p.keys; keepTyped(KEYS_KEY, keysToText(p.keys, USUAL_KEYS)); }
  keepFamilies(keyFamilies.saved, id);
};

/** The settings page (`dec_settings_page`, `in_661`): each change is made and kept as it is made. */
const settingsPage = createSettings(document.body, () => ({ language: language.code, canClearCache: !!resultStore, format: { kind: lengthFormat.kind, denom: lengthFormat.denom }, units: units.system, decimals: decimals.places, outlines: settings.theme.outlines, meshOutlines: settings.theme.meshOutlines, cuts: settings.display.cuts, axes: settings.display.axes, detailed: settings.display.detailed, snapSketch: settings.sketch.snapOn, autoConstraints: settings.sketch.autoConstraints, scrollMode: recognizer.scrollMode, panScale: settings.input.trackpadPanScale, middleButton: settings.input.middleButton, wheelReversed: settings.input.wheelReversed, spaceFly: settings.input.spaceFly, angle: angleFormat.kind, mark: decimalMark.choice, theme: themeChoice, light: settings.view.lightGraphics, plain: settings.view.plainSurfaces, zoomToCursor: settings.input.zoomToCursor, gridStep: settings.grid.stepMm, step: settings.op.stepMm, drawing: { ...drawingDefaults }, keys: settings.input.keys, usualKeys: USUAL_KEYS, families: keyFamilies.saved, family: keyFamilies.preferred, keepHistory, usage: usage.on, speedCheck, usageLines: () => [`${outbox.size()} events kept in this browser for sending${settings.support.usageEndpoint ? "" : " (nothing is sent yet: no address is set)"}`, ...usage.lines()] }), (c: Change) => {
  if (c.what === "clearCache") { void resultStore?.clear(); void openedStore?.clear(); void clearWays(); say("the cache is cleared"); }
  else if (c.what === "units") setNumberSystem(c.value);
  else if (c.what === "format") setLengthFormat(c.kind, c.denom);
  else if (c.what === "decimals") { decimals.places = c.value; webStore.set(DECIMALS_KEY, decimalsToText(c.value)); }
  else if (c.what === "outlines") { settings.theme.outlines = c.value; webStore.set(OUTLINE_KEY, c.value ? "1" : "0"); view.rebuild(); }
  else if (c.what === "meshOutlines") setMeshOutlines(c.value);
  else if (c.what === "detailed") setDetailed(c.value);
  else if (c.what === "cuts") setCuts(c.value);
  else if (c.what === "axes") setAxes(c.value);
  else if (c.what === "snapSketch") { settings.sketch.snapOn = c.value; webStore.set(SNAP_KEY, c.value ? "1" : "0"); }
  else if (c.what === "autoConstraint") { settings.sketch.autoConstraints[c.kind] = c.value; webStore.set(AUTO_KEY, autoToText(settings.sketch.autoConstraints)); }
  else if (c.what === "usage") { usage.setOn(c.value); if (!c.value) outbox.clear(); webStore.set(USAGE_KEY, c.value ? "1" : "0"); }
  else if (c.what === "keepHistory") { keepHistory = c.value; webStore.set(HISTORY_KEY, c.value ? "1" : "0"); }
  else if (c.what === "scrollMode") { recognizer.setScrollMode(c.value); webStore.set(SCROLL_KEY, c.value); }
  else if (c.what === "panScale") { settings.input.trackpadPanScale = c.value; webStore.set(PAN_KEY, String(c.value)); }
  else if (c.what === "middleButton") { settings.input.middleButton = c.value; webStore.set(MIDDLE_KEY, c.value); }
  else if (c.what === "wheelReversed") { settings.input.wheelReversed = c.value; webStore.set(WHEEL_KEY, c.value ? "1" : "0"); }
  else if (c.what === "language") void chooseLanguage(c.value);
  else if (c.what === "angle") { angleFormat.kind = c.value; webStore.set(ANGLE_KEY, c.value); }
  else if (c.what === "mark") { decimalMark.choice = c.value; webStore.set(MARK_KEY, c.value); }
  else if (c.what === "theme") setTheme(c.value);
  else if (c.what === "light") setLightGraphics(c.value);
  else if (c.what === "plain") setPlainSurfaces(c.value);
  else if (c.what === "performanceUsual") { setLightGraphics(false); setPlainSurfaces(false); }
  else if (c.what === "speedCheck") setSpeedCheck(c.value);
  else if (c.what === "zoomToCursor") { settings.input.zoomToCursor = c.value; webStore.set(ZOOMTO_KEY, c.value ? "1" : "0"); }
  else if (c.what === "gridStep") { settings.grid.stepMm = c.value; setStep(GRID_KEY, c.value); }
  else if (c.what === "step") { settings.op.stepMm = c.value; setStep(STEP_KEY, c.value); }
  else if (c.what === "drawing") setDrawingDefaults(c.value);
  else if (c.what === "profile") takeProfile(c.id, new Set(c.skip), c.keysOnly);
  else if (c.what === "familySave") { if (familyNameProblem(c.name, keyFamilies.saved) === null) { const v = valuesNow(); const made = saveFamily(keyFamilies.saved, c.name, v.keys, restOf(v)); keepFamilies(made.saved, made.id); } } // (a profile holds every setting of the page, `dec_settings_profiles`)
  else if (c.what === "familyRename") { if (familyNameProblem(c.name, keyFamilies.saved, c.id) === null) keepFamilies(renameFamily(keyFamilies.saved, c.id, c.name), keyFamilies.preferred); }
  else if (c.what === "familyDelete") keepFamilies(deleteFamily(keyFamilies.saved, c.id), keyFamilies.preferred === c.id ? null : keyFamilies.preferred);
  else if (c.what === "spaceFly") { settings.input.spaceFly = c.value; webStore.set(SPACE_KEY, c.value); }
  else { settings.input.keys = c.value; keepTyped(KEYS_KEY, keysToText(c.value, USUAL_KEYS)); }
  dirty = true;
}, () => COARSE && lastDevice !== "mouse"); // (a phone or tablet whose last pointer was a finger or pen hides the mouse and keyboard sections behind one control; a mouse or keyboard last keeps them, `in_2809` item 5)

const fabricateList = () => fabricateRows({ ...((flat) => (flat.ok ? { laser: true } : { laser: false, laserWhy: flat.error }))(sketchPieces(scene(state.session), state.session.click.selection))/* (the dimmed row gives the drawing's own reason, not "draw something" when something is drawn, `in_4151`) */, laserLayers: !whyNoLayers(state.session), laserTable: parseLibrary(webStore.get("cad.library")).library.settings.length > 0 }, scene(state.session).clearance ?? 0);
/** The whole screen for the app, or the browser's page again. The browser allows it only from a press or a key. */
function toggleFullscreen(): void {
  if (!document.fullscreenEnabled) return say("This browser cannot show the app full screen");
  if (document.fullscreenElement) { void document.exitFullscreen(); return; }
  void document.documentElement.requestFullscreen({ navigationUI: "hide" }).then(() => (navigator as Navigator & { keyboard?: { lock?: (keys: string[]) => Promise<void> } }).keyboard?.lock?.(["Escape"])).catch(() => {}); // (Esc stays the app's where the browser allows it: held, it leaves the full screen)
}
/**
 * The ring and the ⋯ list closed for good: what is on the page and `state.menu` together, or the next Esc is spent on a menu that is not there. NOT for a choice that is dispatched: it reads the ring's plane, curve
 * and part from `state.menu` (`ringPick`, a dimmed option's `why:`).
 */
function closeMenus(): void {
  ring.hide();
  menu.hide();
  if (state.menu) { state = { ...state, menu: null }; dirty = true; }
}
/** A row of the ⋯ list chosen (and a key that is such a row's, `in_2705`). */
function menuPick(id: string): void {
  // (Export, Settings, a project: a tool that covers the model is put down first; the rows that only open another list leave it)
  if (inHand()?.covers && !["fullscreen", "import", "projects", "fabricate", "scan", "mouldings", "catalogue"].includes(id) && !putDown()) return;
  menu.hide();
  if (state.menu) { state = { ...state, menu: null }; dirty = true; } // (a row that opens a dialog or sets something does not close the ⋯ menu's state on its own: the first Esc afterwards would only have closed that)
  if (scanVideo.active && !["fullscreen", "settingspage", "settings", "scan", "scan:fresh"].includes(id)) scanVideo.close(); // (the same for the video scan)
  if (meshCad.active && !["fullscreen", "settingspage", "settings"].includes(id)) meshCad.close(); // (and for Make CAD, `meshcad/`)
  if (scan2d.active && !["fullscreen", "settingspage", "settings", "scan", "scan:part"].includes(id)) scan2d.close();
  if (scan3d.active && !["fullscreen", "settingspage", "settings", "scan", "scan:three"].includes(id)) scan3d.close(); // (anything that would change or leave the model puts Scan 3 away first)
  if (scanViews.active && !["fullscreen", "settingspage", "settings", "scan", "scan:views"].includes(id)) scanViews.close();
  if (catalogue.active && !["fullscreen", "settingspage", "settings"].includes(id)) catalogue.close();
  if (id === "fullscreen") { toggleFullscreen(); return; }
  if (id === "learn") { learn.toggle(); return; } // (Learn mode: the guide on or off, `dec_learn_guide`)
  if (id === "view:detailed") { toggleDetailed(); return; } // (a choice that is kept, not a state of the session, `dec_detailed_display`)
  if (id === "help") { void helpFlow(); return; } // (Help and feedback: the window, then the bundle goes out, `dec_feedback_and_friction`)
  if (id === "settings" || id === "settingspage") settingsPage.open(); // (straight to the Settings page, which has Parameters and Cache as sections, `in_2779`)
  else if (id === "constraints") dispatch({ type: "runAction", id: "constraints" });
  else if (id === "export") void exportDialogFlow();
  else if (id === "scan:part") { closeMenus(); if (state.exploded !== null) say(EXPLODED_SAYS); else scan2d.open(); } // (`dec_scan_part`)
  else if (id === "scan:three") { closeMenus(); if (state.exploded !== null) say(EXPLODED_SAYS); else { dispatch({ type: "escape" }); scan3d.open(); } } // (`dec_scan3d`)
  else if (id.startsWith("scanagain:sketch:")) { closeMenus(); if (state.exploded !== null) say(EXPLODED_SAYS); else { const sketch = id.slice(17), text = scene(state.session).sketchScans?.[sketch]; if (text) { dispatch({ type: "escape" }); void scan2d.again(text, sketch); } } } // (`dec_scan_sketch_reopen`)
  else if (id.startsWith("scanagain:")) { closeMenus(); if (state.exploded !== null) say(EXPLODED_SAYS); else { const scan = state.session.history.scene.steps.find((s) => s.id === id.slice(10))?.params.scan; void (typeof scan === "string" && scanMethod(scan) === "views" ? scanViews : scan3d).edit(id.slice(10)); } } // (the pencil of a scan's row in the History, `dec_scan_reopen`; the History stays under the scan's panel and is there again after it)
  else if (id === "scan:views") { closeMenus(); if (state.exploded !== null) say(EXPLODED_SAYS); else { dispatch({ type: "escape" }); scanViews.open(); } } // (`dec_scan_views`)
  else if (id === "scan:fresh") { closeMenus(); if (state.exploded !== null) say(EXPLODED_SAYS); else { dispatch({ type: "escape" }); scanVideo.open(); } } // (`dec_scan_fresh_link`)
  else if (id === "scan") { closeMenus(); scanStart.open(videoScan(), document.documentElement.style.colorScheme === "dark"); void listScans().then((scans) => scanStart.shelf(scans)); void scanVideo.shelf((scans) => scanStart.videos(scans)); } // (the full screen of the scans, `dec_scan_menu`)
  else if (id === "mouldings") { closeMenus(); showMouldings(false); } // (`dec_moulding_catalog`)
  else if (id === "catalogue") { closeMenus(); catalogue.open(); } // (`dec_picture_catalogue`)
  else if (id === "import" || id === "projects") menu.again([], openRows()); // (Open: New project, Browse files and Recents, `in_2751`)
  else if (id === "recents") void projectsList(); // (the projects kept here, to open one)
  else if (id === "browse") void importDialogFlow();
  else if (id === "backupall") void exportDialogFlow("backup"); // (the Back up all projects key: the Save window, at its format for it, `in_2748`)
  else if (id === "drawings") { if (dctx.open) drawingLeave(); else void drawingEnter(); } // (the row is Drawings in the model and 3D modeling in a drawing: a context each, `dec_drawings`)
  else if (id === "projectnew") void learn.interrupt().then(() => projectNew());
  else if (id.startsWith("projectdel:")) void projectDelete(id.slice(11)).then(() => projectsList());
  else if (id.startsWith("project:")) void learn.interrupt().then(() => projectOpen(id.slice(8)));
  else if (id === "fabricate") { menu.again([], fabricateList()); } // (a list of its own, in the same place: Fabricate, `in_1083`)
  else if (id === "laser") void laserDialogFlow();
  else if (id === "laserTable") void laserTableFlow();
  else if (id === "laserLayers") void laserLayersFlow();
  else if (id === "clearAnswers") { void resultStore?.clear(); void openedStore?.clear(); void clearWays(); }
  else if (id === "groups" || id === "parameters") dispatch({ type: "panel", name: id });
  else dispatch({ type: "runAction", id });
}
const menu = createMenu(document.body, menuPick, (why) => dispatch({ type: "runAction", id: `say:${why}` }), rowIcon, () => closeMenus());
// The picture catalogue, all of it in `catalog/`
const catalogue = createCatalog({
  use: (file, what) => { menuPick(what === "sketch" ? "scan:part" : "scan:three"); const tool = what === "sketch" ? scan2d : scan3d; if (tool.active) tool.drop(file); },
});
const scanStart = createScanStart(document.body, { pick: (id) => menuPick(id), again: (scan) => { if (state.exploded !== null) return say(EXPLODED_SAYS); scan2d.close(); scan3d.close(); scanViews.close(); dispatch({ type: "escape" }); void (scan.method === "sketch" ? scan2d : scan.method === "views" ? scanViews : scan3d).again(scan.scan); }, video: (id) => { if (state.exploded !== null) return say(EXPLODED_SAYS); scan2d.close(); scan3d.close(); scanViews.close(); dispatch({ type: "escape" }); scanVideo.openKept(id); }, remove: (id) => void dropScan(id), blocked: (why) => dispatch({ type: "runAction", id: `say:${why}` }) });

/** The ring's items as rows of the ⋯ list: each category's items under it, one group each. */

/** An item of the ring chosen (and a key that is such an item's, `in_2705`). */
function ringPick(id: string): void {
  ring.hide();
  if (id.startsWith("drawing:")) { drawingRingChoice(id); return; } // (the right click on a sheet: its own tools, `dec_drawings`)
  if (id === "look:card") { closeMenus(); if (lookShown()) lookCard.open(); else say("select a body to colour"); return; }
  if (id === "colour:custom" || id === "repeat:independent" || id === "repeat:path" || id === "tool:fasteners" || id === INSERT_ID) closeMenus(); // (the page does these itself: nothing is dispatched now that reads the ring's plane or part)
  if (id === "colour:custom") { // any colour: the page's own chooser, and the body takes the colour chosen (`dec_body_colours`, `in_3040`)
    const input = document.createElement("input");
    input.type = "color"; input.value = settings.colours.recent[0] ?? BODY_SWATCH.blue; input.style.cssText = "position:fixed;left:50%;top:50%;opacity:0;pointer-events:none";
    document.body.append(input);
    input.addEventListener("change", () => { rememberColour(input.value); dispatch({ type: "runAction", id: `colour:${input.value.slice(1)}` }); input.remove(); });
    input.addEventListener("cancel", () => input.remove());
    if (typeof input.showPicker === "function") input.showPicker(); else input.click();
    return;
  }
  // the page's tools that work on bodies close an open sketch first, so that none is left behind them
  if (state.sketchOn && !state.partCut && [PAINT_ID, SCULPT_ID, CAGE_ID, DEFORM_ID, SLASH_ID, MOLDING_ID, CONNECT_ID, CARVE_ID, "tool:fasteners", "repeat:path"].includes(id)) dispatch({ type: "exitSketch" });
  if (id === PAINT_ID) { if (state.exploded !== null) return say(EXPLODED_SAYS); dropInsert("another tool was opened"); closeMenus(); paintOpen(); return; }
  if (id === SCULPT_ID) { if (state.exploded !== null) return say(EXPLODED_SAYS); dropInsert("another tool was opened"); closeMenus(); sculptOpen(); return; }
  if (id === CAGE_ID) { if (state.exploded !== null) return say(EXPLODED_SAYS); dropInsert("another tool was opened"); closeMenus(); cageOpen(); return; }
  if (id === DEFORM_ID) { if (state.exploded !== null) return say(EXPLODED_SAYS); dropInsert("another tool was opened"); closeMenus(); deformOpen(); return; }
  if (id === DETAIL_ID) { if (state.exploded !== null) return say(EXPLODED_SAYS); dropInsert("another tool was opened"); closeMenus(); detailOpen(); return; }
  if (id === SLASH_ID) { if (state.exploded !== null) return say(EXPLODED_SAYS); dropInsert("another tool was opened"); closeMenus(); slashOpen(); return; }
  if (id === MOLDING_ID) { if (state.exploded !== null) return say(EXPLODED_SAYS); dropInsert("another tool was opened"); closeMenus(); slashOpen(true); return; }
  if (id === CONNECT_ID) { if (state.exploded !== null) return say(EXPLODED_SAYS); dropInsert("another tool was opened"); closeMenus(); connectStart(); return; }
  if (id === REPAIR_ID) { // (Shape, Repair mesh: the file doctor on the part selected)
    if (state.exploded !== null) return say(EXPLODED_SAYS);
    const q = repairTarget(scene(state.session), selection(state.session));
    closeMenus();
    if (!q.ok) return say(q.why);
    dropInsert("another tool was opened"); meshCad.close(); void doctor.show(q.stepId); return;
  }
  if (id === MESHCAD_ID) { // (Shape, Make CAD: the mesh of the part selected built again as CAD, `dec_mesh_to_cad`)
    if (state.exploded !== null) return say(EXPLODED_SAYS);
    const q = meshCadTarget(scene(state.session), selection(state.session));
    closeMenus();
    if (!q.ok) return say(q.why);
    dropInsert("another tool was opened"); doctor.close(); meshCad.open(q.stepId); return;
  }
  if (id === CARVE_ID) { if (state.exploded !== null) return say(EXPLODED_SAYS); dropInsert("another tool was opened"); closeMenus(); void carveFlow(); return; }
  if (state.exploded !== null && (id === "repeat:independent" || id === "repeat:path" || id === "tool:fasteners" || id === INSERT_ID)) return say(EXPLODED_SAYS); // (the tools the page itself opens: not while the bodies are drawn where they are not, `dec_feature_assembly_aids`)
  if (id === "repeat:independent" || id === "repeat:path" || id === "tool:fasteners") dropInsert("another tool was opened"); // (a file that waited for its click does not wait through another tool)
  if (id === "repeat:independent") { void independentFlow(); return; }
  if (id === "repeat:path") { void pathRepeatFlow(); return; } // (`dec_path_repeat`)
  if (id === "tool:fasteners") { holesOpen(); return; } // (the tool is a panel and a preview in the model view, `dec_parts_tool`)
  if (id === INSERT_ID) { void importDialogFlow(undefined, "click"); return; } // (Move, Insert file: the import's own question, opened on "Where I click next", `dec_feature_assembly_aids`)
  if (id === "view:light") { closeMenus(); lookMenu.toggle(); return; } // (the page's own window, as its key and the sun button open it: the ring's item did nothing, `view-14`, `in_4151`)
  dispatch({ type: "runAction", id });
}
/** The list under Scan Part as this build has it. */
function videoScan(): ReturnType<typeof scanRows> { return scanRows({ video: import.meta.env.DEV || __FRESH_SCAN__ }); }
/** the rows of the ⋯ list and of the lists under it that a key can be given (`KEY_ACTIONS`, `run`) */
const MENU_KEYS = new Set(["scan:part", "scan:three", "scan:views", "scan:fresh", "import", "backupall", "drawings", "projectnew", "parameters", "settingspage", "learn", "fullscreen", "clearAnswers", "laser", "laserLayers", "laserTable", "hard:clearance", "split:screen"]);
/** one button for a thing and its undoing in the ring (`in_2110`), so one key: the one of the pair that the ring shows now is run */
const KEY_PAIRS: Record<string, string> = { "motion:pivot": "motion:unpivot", "motion:glue": "motion:unglue" };
/**
 * A key that is a command of the ring or of the ⋯ list (`in_2705`: every tool and command has a keyboard action): it is run as that item is when it is chosen there. An item the ring shows dimmed now is not
 * run: what it needs is said in the bar, as its tooltip says it there. (The ring, pressed on a dimmed item, also waits for the selection and then runs it; a key does not: select first, then press.)
 */
function runFromKey(id0: string): void {
  if (id0.startsWith("drawing:")) { // (a tool of a drawing's sheet, `in_2739`: run as its bubble of the sheet's ring is; in the model, or when the sheet has not what it needs, the bar says why)
    const label = id0 === "drawing:dimension" ? "Measure" : KEY_ACTIONS.find((a) => a.run === id0)?.label ?? "This";
    const why = dctx.open ? (!dctx.onSheet && dnow() && !/^drawing:(new|pages|zoom|panel|close)/.test(id0) ? "click a sheet first" : sheetToolWhy(id0, dnow(), dctx.selected)) : otherContext("drawing");
    if (why) return say(`${label}: ${why}`);
    ringPick(id0);
    return;
  }
  // (these left the ring for the Settings page and the History list: their keys do what the items did)
  if (id0 === "view:detailed") return toggleDetailed();
  if (id0 === "view:cuts") return setCuts(!state.showCuts);
  if (id0 === "view:light") { closeMenus(); lookMenu.toggle(); return; }
  if (id0 === "world:toggle" || id0 === "groups") { closeMenus(); dispatch(id0 === "groups" ? { type: "panel", name: "groups" } : { type: "runAction", id: id0 }); return; }
  if (MENU_KEYS.has(id0)) {
    // (a row its list shows dimmed now is not run: what it needs is said, as the row says it when it is pressed there. A row its list does not show now (Laser table with no table kept) says so itself)
    const row = [...appRows("", { drawing: dctx.open }), ...videoScan(), ...fabricateList(), ...settingsRows({ clearAnswers: !!resultStore })].find((r) => r.id === id0); // (Back up all projects is not asked here: whether a project is kept is read when it runs, and it says so when there is none)
    if (row && !row.enabled) return say(`${row.label.replace(/…$/, "")}: ${row.why ?? "it cannot be used now"}`);
    menuPick(id0);
    if (id0 === "clearAnswers") say("the cache is cleared"); // (the row of the list is in sight when it is pressed; a key has nothing to show that it acted)
    return;
  }
  const find = (items: readonly { id: string; label: string; enabled: boolean; why: string | null; children?: readonly unknown[] }[], id: string): { label: string; enabled: boolean; why: string | null } | undefined => {
    for (const it of items) { if (it.id === id) return it; const k = it.children ? find(it.children as never, id) : undefined; if (k) return k; }
    return undefined;
  };
  const items = ringItemsNow(state.session, { isolated: isolatedNow(state).length > 0, exploded: state.exploded !== null }); // (Exit isolate and Assembled view are the same items: they can be used while their state is on)
  const other = KEY_PAIRS[id0];
  const id = other && !find(items, id0) && find(items, other) ? other : id0;
  const it = find(items, id);
  if (it && !it.enabled) return say(`${it.label}: ${it.why ?? "it cannot be used now"}`);
  ringPick(id);
}
const ring = createRing(document.body, ringPick, (id) => { ring.hide(); if (id.startsWith("drawing:")) say(dctx.why.get(id) ?? "that cannot be done now"); else dispatch({ type: "runAction", id: `why:${id}` }); }, (id) => { if (id === "sketch") dispatch({ type: "runAction", id: "sketch:open" }); }); // (the pencil opened: sketch mode, square to the surface the right click was on, `in_1385`; a dimmed option pressed: the ring steps aside and the bar says what it needs, `in_3176`)

// the guide that teaches a new person the app (`dec_learn_guide`): it reads the state each frame, takes the intents of `dispatch`, and is turned on and off by the ⋯ list's Learn mode
const LEARN_AWAY_KEY = "cad.learn.away"; // (the practice project was put aside by a pause: Start lesson brings it back, `in_3130`)
const LEARN_CAM_KEY = "cad.learn.cam"; // (the view that project was looked at from, put back with it)
const LEARN_FROM_KEY = "cad.learn.from"; // (the id of the project that was open when the guide moved to its practice project: what the tutorial's end puts back, `in_3086`)
const LEARN_HID_KEY = "cad.learn.hid"; // (that project had something in it: the bottom bar says it is hidden, `in_3149`)
const PRACTICE_ID = "learn-practice"; // (the project the guide makes its practice part in: the person's own project is never changed by it, `in_2623`)
const learn = createLearn({
  host: document.body,
  state: () => state,
  ring: () => ({ open: ring.open, level: ring.level() }),
  game: () => recognizer.game, // (the lessons on game mode read it, `dec_game_mode_lesson`)
  ringItems: (level) => { const all = ringItemsNow(state.session); return level === "root" ? all : all.find((i) => i.id === level)?.children ?? []; },
  viewSize: () => view.size(),
  notify: (m) => say(m),
  reading: () => (reads.busy() ? reads.done() : null),
  dispatch: (i) => dispatch(i),
  inPractice: () => projects.id === PRACTICE_ID,
  practice: (kind) => {
    const entering = projects.id !== PRACTICE_ID;
    if (entering) learnKeepFrom();
    adopt(typeof kind === "string" ? practiceSession(createSession(engine), kind) : kind.build(createSession(engine)), { id: PRACTICE_ID, name: "Learning practice" });
    // the view the lesson starts from, not the one the person was left in: the lesson that begins on a drawn circle looks straight down on it, the others look from the home view
    const home = createState(state.session).cam,
      far = innerHeight > innerWidth ? Math.min(2.5, innerHeight / innerWidth) : 1;
    state = { ...state, cam: { ...(kind === "circle" || (typeof kind !== "string" && kind.view === "top") ? standardView(home, "top") : home), distance: home.distance * far } };
    if (kind === "empty") fitUntil = 0; // (nothing to frame: the first thing drawn does not pull the camera to itself)
    if (entering && webStore.get(LEARN_HID_KEY) !== "1") say("A practice part is in its own project, \"Learning practice\". Yours is kept: ⋯ then Open.");
  },
  leave: () => { webStore.set(LEARN_AWAY_KEY, ""); void learnLeave(); },
  aside: async () => { if (projects.id !== PRACTICE_ID) return; webStore.set(LEARN_AWAY_KEY, "1"); await learnLeave(); },
  back: () => learnBack(),
  keep: () => { // (the practice project's model as a project of the person's own, `in_3130`; the practice part is made again when the tutorial plays)
    webStore.set(LEARN_FROM_KEY, "");
    webStore.set(LEARN_AWAY_KEY, "fresh");
    const session = state.session;
    adopt(session, { name: projects.freshName() });
    projects.edit(() => keptText(), session.history.commands.length);
  },
  restoreView: (to) => { state = { ...state, anim: { from: state.cam, to, t0: performance.now() }, mixT0: null, orthoDebt: 0 }; dirty = true; },
  storage: webStore,
  bar: () => toolChip.kind(),
  hidden: () => !!webStore.get(LEARN_FROM_KEY) && webStore.get(LEARN_HID_KEY) === "1",
  // the first-setup question stands before the guide's own, on the same card, until it has been answered once (`dec_first_setup_presets`, `in_2693`, `in_2694`)
  // Not asked of a person who has already chosen any of the settings a preset writes (their keys, a constraint switch, the detailed display, the middle button, the wheel): an answer would replace them, and
  // the key binding families in Settings, Keyboard, which say so and ask before changed keys are replaced, are there for them. And not asked at all while `PRESET_ON_FIRST_VISIT` is off.
  presetAsked: () => !PRESET_ON_FIRST_VISIT || [PRESET_KEY, KEYS_KEY, AUTO_KEY, DETAILED_KEY, MIDDLE_KEY, WHEEL_KEY].some((k) => webStore.get(k) !== null),
  preset: (id) => applyPreset(id), // (nothing is said of it: the card goes on to its next question)
  languageAsked: () => webStore.get(LANG_KEY) !== null,
  chooseLanguage: (code) => chooseLanguage(code),
});

const hintIcons = createHints(document.body);
const TAB_ID = `t_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`; // (this page, for as long as it is open: another page of the same address can tell that the kept copy's writer is still there, `in_2689`, `onshape-second-tab-offers-restore-of-live-session`)
holdTab(TAB_ID);
const autosave = createAutosave(typeof localStorage === "undefined" ? null : localStorage, { tab: TAB_ID, hold: true }); // (a copy of the project as it is worked, and of the session before: a crash does not lose it, `in_997`)
const projects = createProjects({ local: openBrowserStore(), notice: (m) => say(m) }); // (every edit is written to a store of projects, one id each; a server's store plugs in as `remote`, `dec_save_on_every_edit`)
/**
 * Backups (`dec_backup`, `in_2729`): the browser's store is temporary (people clear it), so while the connection is lost and projects have changes that neither a server nor an earlier backup holds, they are put in a
 * file: one project as its own file, several as one zip with only those projects. The first time the person is asked to let the page put it in Downloads by itself; if not, the bar keeps a button for it.
 */
const backup = createBackup(webStore);
let backupLast: { at: number; n: number } | null = null; // (the last backup the page made by itself: whether the browser let it through is not known, so a button of the person's own stays beside it)
/** The short words of the unsaved-files message (`in_3019`). */
const unsavedWords = (n: number): string => (n === 1 ? "Backup lost connection to server. There is 1 unsaved file." : `Backup lost connection to server. There are ${n} unsaved files.`);
/** The same message when projects are only in this browser while the connection is up (`projectsHint`): kept until they are saved. */
let hintNote: Notice | null = null;
let backupNote: Notice | null = null, backupTimer: ReturnType<typeof setTimeout> | null = null, backupAt = 0, backupFirst = true;
const stampOf = (t: Date): string => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}-${String(t.getHours()).padStart(2, "0")}${String(t.getMinutes()).padStart(2, "0")}`;
/** The projects with a change that is in no backup and that no server has (all of them with `all`). */
async function backupDue(all = false) {
  await projects.flush();
  return (await projects.list()).filter((m) => m.steps > 0 && (all || (!(m.remoteRev !== undefined && !m.pending) && m.changedAt > backup.at(m.id))));
}
async function runBackup(all = false): Promise<number> {
  const end = spinner.begin("Backing up the projects"); // (`in_2817`: every wait has the ring)
  try { return await runBackupOf(all); } finally { end(); }
}
async function runBackupOf(all: boolean): Promise<number> {
  const due = await backupDue(all);
  if (!due.length) { if (all) say("there is nothing to back up yet"); return 0; }
  const files: { name: string; bytes: Uint8Array }[] = [], used = new Set<string>(), enc = new TextEncoder();
  for (const m of due) {
    const kept = await projects.load(m.id);
    if (!kept) continue;
    const base = (m.name.replace(/[^\w .-]+/g, "_").trim() || "project").slice(0, 60);
    let name = `${base}.cad.json`;
    for (let k = 2; used.has(name); k++) name = `${base} (${k}).cad.json`;
    used.add(name);
    files.push({ name, bytes: enc.encode(kept.text) });
  }
  if (!files.length) return 0;
  const now = new Date();
  if (files.length === 1) webFiles.saveBytes(files[0]!.name, files[0]!.bytes, "application/json");
  else {
    const manifest = JSON.stringify({ made: now.toISOString(), projects: due.map((m, i) => ({ file: files[i]?.name, name: m.name, steps: m.steps, changedAt: new Date(m.changedAt).toISOString() })) }, null, 1);
    webFiles.saveBytes(`cad-backup-${stampOf(now)}.zip`, zipOf([...files, { name: "backup.json", bytes: enc.encode(manifest) }], now), "application/zip");
  }
  backup.mark(due);
  backupAt = Date.now();
  return files.length;
}
/** Looked at when edits or the connection change: say what is needed, and with the person's leave do it. */
let saveDue = false, fileSavedSteps: number | null = null, fileSavedAt = 0;
const FILE_EVERY = 25;
/** What the Save row says about how the work stands (`in_2759`): saved, or that this browser cannot keep it (the icon is a yellow "!"). */
function saveRow(): { text: string; warn: boolean } | undefined {
  const k = projects.status().kind;
  if (k === "unsaved" && state.session.history.commands.length) { const t = fileSavedAt ? new Date(fileSavedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""; return { text: ["Autosave offline", ...(t ? [`file saved ${t}`] : [])].join(" · "), warn: true }; }
  const w = saveWords(projects.status());
  return w ? { text: k === "saved" ? "Saved" : k === "waiting" ? "Waiting for the connection" : k === "unsaved" ? "Not kept" : w, warn: false } : undefined;
}
async function checkBackup(): Promise<void> {
  if (!pageReady) return;
  const offline = (typeof navigator !== "undefined" && navigator.onLine === false) || projects.status().kind === "waiting";
  const due = offline ? await backupDue() : [];
  const was = backupNote;
  const steps = state.session.history.commands.length, offlineSave = projects.status().kind === "unsaved" && steps > 0;
  // the strip and the yellow mark come when no file holds the work: the first time, then again only after FILE_EVERY more steps since the last file (`in_2759`, the AI's choice: a prompt after every first edit would be a nag); the Save row says so all the while
  const dueNow = offlineSave && (fileSavedSteps === null || steps - fileSavedSteps >= FILE_EVERY);
  saveDue = dueNow;
  if (offlineSave && !dueNow) { backupNote = null; if (JSON.stringify(was) !== JSON.stringify(backupNote)) dirty = true; return; }
  if (offlineSave) { // (the browser would not keep the work: a file now, whatever the connection, `in_2730`)
    backupNote = { kind: "status", text: "This browser could not keep your work (storage full, off or private). Save a file now", action: { label: "Save file", title: "Download this project as a file", run: () => { webFiles.save(`${projectFileName() || "project"}.cad.json`, projectText()); fileSavedSteps = state.session.history.commands.length; fileSavedAt = Date.now(); say("saved as a file; the next reminder comes after more changes"); void checkBackup(); } } };
    if (JSON.stringify(was) !== JSON.stringify(backupNote)) dirty = true;
    return;
  }
  const clock = (t: number): string => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const yours: NonNullable<Notice["action"]> = { label: "Save a copy", title: "Download every project as a file", run: () => { void runBackup(true).then((k) => { if (k) say((k === 1 ? `1 project saved to a file` : `${k} projects saved to a file`)); }); } };
  if (!offline) backupLast = null;
  if (!due.length) backupNote = offline && backup.auto === "allowed" && backupLast ? { kind: "status", text: (backupLast.n === 1 ? `Backed up 1 project to Downloads at ${clock(backupLast.at)}. Check Downloads: the browser may have blocked it` : `Backed up ${backupLast.n} projects to Downloads at ${clock(backupLast.at)}. Check Downloads: the browser may have blocked it`), action: yours } : hintNote;
  else {
    const n = due.length;
    const save = (label: string, title: string, k0: () => void): NonNullable<Notice["action"]> => ({ label, title, pulse: "warn", run: k0 });
    const download = (): void => { void runBackup().then((k) => { if (k) { backupLast = { at: Date.now(), n: k }; hintNote = null; say((k === 1 ? `1 project saved to a file` : `${k} projects saved to a file`)); } void checkBackup(); }); };
    const text = unsavedWords(n); // (the one short message, `in_3019`)
    if (backup.auto === "allowed") { // (allowed: a backup a little after the last change, and not more often than once in a minute)
      backupNote = { kind: "status", text, action: save("Save", "Download the unsaved projects", download) };
      if (backupTimer === null) backupTimer = setTimeout(() => { backupTimer = null; if (Date.now() - backupAt < 60000) { void checkBackup(); return; } void runBackup().then((k) => { if (k) backupLast = { at: Date.now(), n: k }; if (k) say(`${k === 1 ? "1 project backed up to Downloads" : `${k} projects backed up to Downloads`}${backupFirst ? ". If your browser asks to allow several downloads, choose Allow" : ""}`); backupFirst = false; void checkBackup(); }); }, 15000);
    } else backupNote = { kind: "status", text, action: save("Save", "Download the unsaved projects", download) };
  }
  if (JSON.stringify(was) !== JSON.stringify(backupNote)) dirty = true;
}
let askedPersist = false, warnedFull = false;
/** The browser is asked to keep this page's storage (it then is not cleared when space runs short), once the first project is written; and a word when the storage is nearly full. */
async function storageCheck(): Promise<void> {
  const st = typeof navigator === "undefined" ? undefined : navigator.storage;
  if (!st) return;
  if (!askedPersist && projects.status().kind === "saved") { askedPersist = true; try { await st.persist?.(); } catch { /* (not allowed) */ } }
  if (!warnedFull && st.estimate) { try { const e = await st.estimate(); if (e.quota && e.usage !== undefined && e.usage / e.quota > 0.8) { warnedFull = true; say("Project storage is nearly full: delete projects (⋯, Open, Delete a project) or save files of them"); } } catch { /* (no estimate) */ } }
}
projects.onChange(() => { void checkBackup(); void storageCheck(); });
addEventListener("online", () => void checkBackup());
addEventListener("offline", () => void checkBackup());
setInterval(() => void checkBackup(), 30000);
// closing the tab with changes that neither this browser nor a file holds: the browser asks first (`in_2759`)
addEventListener("beforeunload", (e) => { if (!state) return; const n = state.session.history.commands.length; if (projects.status().kind === "unsaved" && n > 0 && (fileSavedSteps === null || n > fileSavedSteps)) { e.preventDefault(); e.returnValue = ""; } });
const saveWords = (s: SaveStatus): string => s.kind === "saved" ? "Saved" : s.kind === "saving" ? "Saving…" : s.kind === "waiting" ? (s.pending === 1 ? `Waiting for the connection: 1 project kept here` : `Waiting for the connection: ${s.pending} projects kept here`) : s.kind === "unsaved" ? "Not kept: this browser has no storage, export the file" : "";
projects.onChange(() => { const t = projects.unnamed ? "CAD" : `${projects.name} · CAD`; if (document.title !== t) document.title = t; }); // (the tab says which project it holds once it has a name of its own, `in_2689`, `print-projects-cannot-be-named`)
/** The project's name as a file's (`f360-export-names`): none while it is only "Project" and a time, or the word a restore or an open gave it. */
const projectFileName = (): string => (projects.unnamed || projects.name === "Restored session" || projects.name === "Opened project" ? "" : projects.name);
const sections = createWarmer(); // (a wheel's sections are worked out in a thread of their own, `in_899`)
const standLabels = createStandInLabels(document.body); // (the words on the discs that stand for gear bodies not made yet, `in_847`)
let lastStandSecs: number | null = null;
let lastIcon: [number, number] | null = null;
let lastPads: [number, number][] = []; // (where the pads of the pull arrows stood on the last frame: while one is dragged they stay under the finger, `in_2809`)
let touchRects: DOMRect[] = []; // (where the drag icons of a finger stood on the last frame: the bubbles and the suggestions keep off them, `in_292`)
const touchHandle = createTouchCursor(document.body);
const boxView = createBoxView(document.body);

const crosshair = createCrosshair(document.body);
const hardMarks = createHardMarks(document.body, (id) => dispatch({ type: "runAction", id }));
const worldOrb = createWorldOrb(document.body, () => dispatch({ type: "runAction", id: "world:toggle" }), (x, y) => dispatch({ type: "menu", x, y })); // (a right click on the dot opens the ring as anywhere else, `in_2698`)
// the light, the finish of every body and the picture quality: a window beside the XYZ column, and the same rows in Settings
let drawnPlain = plainNow();
/** A change of the look is kept, and the picture drawn by it. */
function lookChanged(): void {
  const v = settings.view;
  webStore.set(LOOK_KEY, JSON.stringify(Object.fromEntries(LOOK_FIELDS.map((k) => [k, v[k]]))));
  view.applyDisplay();
  if (drawnPlain !== plainNow()) { drawnPlain = plainNow(); view.rebuild(); }
  dirty = true;
}
const QUALITY_WORDS = ["Fastest", "Lighter", "Good", "Full"];
const autoQuality = createAutoQuality(settings.autoSpeed);
const percent = (v: number): string => `${v}%`;
const lookSliders: LookSlider[] = [
  { label: "Light angle", min: 0, max: 359, step: 1, now: () => settings.view.lightTurnDeg ?? USUAL_LIGHT.turn, set: (v) => { settings.view.lightTurnDeg = v; lookChanged(); }, words: (v) => `${v}°` },
  { label: "Light height", min: -30, max: 90, step: 1, now: () => settings.view.lightUpDeg ?? USUAL_LIGHT.up, set: (v) => { settings.view.lightUpDeg = v; lookChanged(); }, words: (v) => `${v}°` },
  { label: "Brightness", min: 0, max: 300, step: 5, now: () => Math.round(settings.view.lightBright * 100), set: (v) => { settings.view.lightBright = v / 100; lookChanged(); }, words: percent },
  { label: "Soft light", min: 0, max: 150, step: 5, now: () => Math.round(settings.view.lightSoft * 100), set: (v) => { settings.view.lightSoft = v / 100; lookChanged(); }, words: percent },
  // (the first place: each body its own)
  { label: "All parts gloss", min: -5, max: 100, step: 5, now: () => (settings.view.allGloss === null ? -5 : Math.round(settings.view.allGloss * 100)), set: (v) => { settings.view.allGloss = v < 0 ? null : v / 100; lookChanged(); }, words: (v) => (v < 0 ? "Each own" : `${v}%`) },
  { label: "Quality", min: -1, max: 3, step: 1, now: () => (settings.view.quality === "auto" ? -1 : settings.view.quality), set: (v) => {
    if (v < 0 && settings.view.quality !== "auto") { autoQuality.reset(); settings.view.autoQuality = autoQuality.step; settings.view.autoEffects = true; }
    settings.view.quality = v < 0 ? "auto" : v; lookChanged();
  }, words: (v) => (v < 0 ? "Auto" : QUALITY_WORDS[v]!) },
];
function lookReset(): void {
  autoQuality.reset();
  Object.assign(settings.view, { lightTurnDeg: null, lightUpDeg: null, lightBright: 1, lightSoft: 1, allGloss: null, quality: "auto", autoQuality: autoQuality.step, autoEffects: true });
  lookChanged();
}
const lookMenu = createLookMenu(document.body, lookSliders, lookReset);
// a selected body's colour and finish
const lookCard = createLookCard(document.body, document.getElementById("bottombar")!, BODY_COLOURS, `#${HEX.body.toString(16).padStart(6, "0")}`, {
  colour: (hex) => { if (hex) rememberColour(hex); dispatch({ type: "runAction", id: hex ? `colour:${hex.slice(1).toLowerCase()}` : "colour:usual" }); },
  finish: (v) => dispatch({ type: "runAction", id: v === null ? "gloss:usual" : `gloss:${v}` }),
});
/** What the selected body has, the first one's when there are several; null when none is selected. */
function lookShown(): LookShown | null {
  const sc = scene(state.session), ref = selectedBodies(sc, selection(state.session))[0];
  if (!ref) return null;
  const key = bodyKeyOf(sc, ref), gloss = sc.bodyGloss?.[key];
  return { colour: sc.bodyColors?.[key] ?? null, finish: gloss === undefined ? null : Math.round(gloss * 100), overridden: settings.view.allGloss !== null };
}
const resetView = createResetView(document.body, () => dispatch({ type: "resetView" }));
onLongHintToggle(() => { dirty = true; }); // (a long instruction opened or closed: the bar is a different height, `in_2809` item 3)
const spinner = createSpinner(() => { dirty = true; }); // (THE one wait sign, the ring and its words in the upper middle of the page (`in_3101`): every wait uses it, `in_2814`, `in_2817`)
const notices = createNotices(document.body, statusEl, (i) => dispatch(i)); document.body.appendChild(spinner.el); notices.onChange(() => { dirty = true; }); // (every message, refusal and help, `in_665`; the wait sign is its own, at the top)
const keypad = createKeypad(document.body); keypad.onChange(() => { dirty = true; const up = !!keypad.rect(); controls.away(up); toolChip.away(up); }); // (the app's own keypad on a touch screen: the bottom bar, the buttons and the windows stand above it, the bubbles keep off it, `in_2817`)
let kernelWait: Wait | null = null, kernelSoft = false, kernelGoneAt = 0;
/**
 * The one decision of "the kernel is busy now" (`in_2817`): the frame says it is working a step out (`busy`, with its words and its Cancel) or the engine has jobs waiting (`pending`): one wait, the ring and the words in the bottom line, shown after
 * a short wait and ended when neither is so (a picture of an operation being dragged keeps the sign through the gaps between answers, `dec_arrow_ghost`). Returns true while it wants more frames (the hold).
 */
function kernelSign(b: Notice | undefined, pending: boolean, now: number): boolean {
  if (b || pending) {
    kernelGoneAt = now; kernelSoft = !!b?.soon;
    const intent = b?.action?.intent, cancel = intent ? () => dispatch(intent) : null;
    const label = b?.text ?? "Working the model out";
    if (kernelWait) kernelWait.update(label, cancel); else kernelWait = spinner.begin(label, { delayMs: b ? (b.soon ? (b.slow ? 250 : 700) : 350) : 250, ...(cancel ? { cancel } : {}) });
    return false;
  }
  if (!kernelWait) return false;
  if (kernelSoft && now - kernelGoneAt < 500) return true;
  kernelWait(); kernelWait = null; kernelSoft = false;
  return false;
}
const previewBar = createPreviewBar(document.body, (at) => dispatch({ type: "previewAt", at }), () => dispatch({ type: "previewClose" }));
const motionBar = createMotionBar(document.body, (i) => dispatch(i));
const backButton = createBackTo3dButton(document.getElementById("bottombar")!, () => drawingLeave());
const groupButtons = createGroupButtons(document.getElementById("bottombar")!, (id) => dispatch({ type: "runAction", id }));
const isolateButtons = createIsolateButtons(document.getElementById("bottombar")!, () => dispatch({ type: "runAction", id: ISOLATE_ID }));
const meshCadButton = createMeshCadButton(document.getElementById("bottombar")!, () => dispatch({ type: "runAction", id: MESHCAD_ID }));
const viewsDepth = createDepthFrame(); // (Scan to Impression's depth model, lent to the other scans)
// The 2D scan system, all of it in `scan2d/` (its README says how to take it out)
const scan2d = createScan2d({
  session: () => state.session, made: (session) => { state = { ...state, session }; dirty = true; },
  show: (part) => { view.setTrial(part); if (part) view.trialLook(1, 0); dirty = true; }, // (matte, or the light washes the picture out)
  lookAt: (lo, hi, under) => {
    const mid: Vec3 = [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2], to = frameCamera(standardView(state.cam, "front"), mid, Math.max(hi[0] - lo[0], hi[2] - lo[2]) * 0.7);
    if (under) { // (a phone: the picture is fitted into what is clear below the window, above the buttons at the foot)
      const r = host.getBoundingClientRect(), { w, h } = view.size(), pj = projector(to, w, h).project, a = pj(lo), b = pj(hi);
      const top = under - r.top + 8, foot = h - 80, fit = Math.min((w - 24) / Math.abs(b[0] - a[0]), Math.max(foot - top, 120) / Math.abs(b[1] - a[1]));
      to.distance /= fit;
      to.target = [mid[0], mid[1], mid[2] + ((top + foot) / 2 - h / 2) / (Math.abs(b[0] - a[0]) * fit / (hi[0] - lo[0]))];
    }
    state = { ...state, anim: { from: state.cam, to, t0: performance.now() }, mixT0: null, orthoDebt: 0 };
    dirty = true;
  },
  eye: () => { const cam = state.cam; return () => { state = { ...state, cam }; dirty = true; }; },
  onPlane: (x, y, at, u, v) => {
    const r = host.getBoundingClientRect(), { o, d } = projector(state.cam, view.size().w, view.size().h).ray(x - r.left, y - r.top);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], dot = (a: readonly number[], b: readonly number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
    const k = (dot(n, at) - dot(n, o)) / dot(n, d);
    if (!(Number.isFinite(k) && k > 0)) return null;
    const p = [o[0] + k * d[0] - at[0], o[1] + k * d[1] - at[1], o[2] + k * d[2] - at[2]];
    return [dot(p, u), dot(p, v)];
  },
  sketch: (id, from) => {
    if (!id) state = { ...state, sketchOn: null, tool: null };
    else {
      if (state.sketchOn?.edit?.id !== id) state = doSketchEdit({ ...state, sketchOn: null, tool: null }, id, performance.now());
      if (state.sketchOn) state = { ...state, sketchOn: { ...state.sketchOn, from } };
    }
    dirty = true;
  },
  inView: (el) => el instanceof HTMLCanvasElement && host.contains(el),
  // (Scan to Impression's depth model, to tell a part from its shadow, `dec_scan_depth_shadow`)
  depth: async (picture) => {
    const read = await viewsDepth.read(inputOf(picture, [0, 0, picture.w, picture.h], 518));
    return read && resized(read, picture.w, picture.h).data;
  },
});
// The icon of a scan's part, selected or pointed at. It stays a while after the pointer leaves, or it could not be reached.
const SCAN_ICON_STAYS = 2500;
let scanPointed: { step: string; at: Vec3; until: number } | null = null, scanTimer = 0;
function scanIconNow(): { step: string; at: Vec3; pointed: boolean } | null {
  const h = state.session.history;
  // (as the History's pencil: at the end of the list, or while inserting; and not under a tool or while something is being done)
  if (scan2d.active || scan3d.active || scanViews.active || state.tool || state.op || state.drag || state.sketchOn || state.exploded !== null || state.awaiting || state.picking || (h.cursor < h.commands.length && !h.inserting)) { scanPointed = null; return null; }
  const sc = scene(state.session), picked = selection(state.session);
  if (picked.length) { scanPointed = null; const got = scanChipOf(sc, picked); return got && { ...got, pointed: false }; }
  const over = state.session.hover, got = over === undefined ? null : scanChipOf(sc, [over]);
  if (got) scanPointed = { ...got, until: performance.now() + SCAN_ICON_STAYS };
  else if (over !== undefined || (scanPointed && (performance.now() > scanPointed.until || !(scanPointed.step.startsWith("sketch:") || sc.steps.some((s) => s.id === scanPointed!.step))))) scanPointed = null;
  clearTimeout(scanTimer);
  if (scanPointed && !got) scanTimer = window.setTimeout(() => { dirty = true; }, Math.max(0, scanPointed.until - performance.now()) + 20);
  return scanPointed && { ...scanPointed, pointed: true };
}

// Scan 3, a picture made into a 3D panel, all of it in `scan3d/` (its README says how to take it out)
const scan3d = createScan3d({
  session: () => state.session, made: (session) => { state = { ...state, session }; dirty = true; },
  show: (part) => { view.setTrial(part); dirty = true; },
  move: (positions) => { view.trialMove(positions); dirty = true; },
  look: (photo, finish) => { view.trialLook(photo, finish); dirty = true; },
  usualFinish: () => settings.view.allGloss ?? 0.5,
  wait: (label) => spinner.begin(label, { delayMs: 0 }),
  rows: (finish, reset, before) => lookRows([...lookSliders.slice(1, 2).map((l) => ({ ...l, set: (v: number) => { before(l.label); l.set(v); } })), finish], () => { before(""); settings.view.lightUpDeg = null; reset(); lookChanged(); }),
  light: () => { const { lightTurnDeg, lightUpDeg, lightBright, lightSoft } = settings.view; return { lightTurnDeg, lightUpDeg, lightBright, lightSoft }; },
  setLight: (light) => { Object.assign(settings.view, light); lookChanged(); },
  project: (p) => { const r = host.getBoundingClientRect(), q = projector(state.cam, view.size().w, view.size().h).project(p); return [q[0] + r.left, q[1] + r.top]; },
  onWall: (x, y, at) => {
    const r = host.getBoundingClientRect(), { o, d } = projector(state.cam, view.size().w, view.size().h).ray(x - r.left, y - r.top), k = (at - o[1]) / d[1];
    return Number.isFinite(k) && k > 0 ? [o[0] + k * d[0], o[2] + k * d[2]] : null;
  },
  inView: (el) => el instanceof HTMLCanvasElement && host.contains(el),
  lookAt: (at, radius) => { state = { ...state, anim: { from: state.cam, to: frameCamera(standardView(state.cam, "front"), at, radius), t0: performance.now() }, mixT0: null, orthoDebt: 0 }; dirty = true; },
});
// Views to 3D model, straight-on pictures into a solid, all of it in `scanviews/` (`dec_scan_views`)

const scanViews = createScanViews({
  session: () => state.session, made: (session) => { state = { ...state, session }; dirty = true; },
  show: (part) => { view.setTrial(part); if (part) view.trialLook(1, part.picture ? 0 : settings.view.allGloss ?? 0.5); dirty = true; }, // (a picture standing to be set up is matte, or the light washes it out)
  lookAt: (at, radius, from = "front") => { state = { ...state, anim: { from: state.cam, to: frameCamera(standardView(state.cam, from), at, radius), t0: performance.now() }, mixT0: null, orthoDebt: 0 }; dirty = true; },
  project: (p) => { const r = host.getBoundingClientRect(), q = projector(state.cam, view.size().w, view.size().h).project(p); return [q[0] + r.left, q[1] + r.top]; },
  ray: (x, y) => { const r = host.getBoundingClientRect(); return projector(state.cam, view.size().w, view.size().h).ray(x - r.left, y - r.top); },
  wait: (label) => spinner.begin(label, { delayMs: 0 }),
  move: (positions) => { view.trialMove(positions); dirty = true; },
  paintBrush: (say) => createPaintBrush(document.body, (el) => el instanceof HTMLCanvasElement && host.contains(el), say),
  lineMarks: () => createLineMarks(document.body, (p) => { const r = host.getBoundingClientRect(), q = projector(state.cam, view.size().w, view.size().h).project(p); return [q[0] + r.left, q[1] + r.top]; }),
  lines: (picture, box) => findLines(picture, box),
  depth: async (picture, sharp) => {
    if (sharp) return readSharp((input) => viewsDepth.read(input), picture, 770);
    const got = await viewsDepth.read(inputOf(picture, [0, 0, picture.w, picture.h], 518));
    return got && resized(got, picture.w, picture.h);
  },
  impress: (picture, { box, mask }, depth, { fine, boost, smooth, carved }) => {
    const [bx, by, bw, bh] = box, data = new Float32Array(bw * bh); // (Impression takes the reading of the object's box)
    for (let y = 0; y < bh; y++) data.set(depth.data.subarray((by + y) * depth.w + bx, (by + y) * depth.w + bx + bw), y * bw);
    return impressionRelief(picture, { box, mask }, 400, smooth, { data, w: bw, h: bh }, fine, boost, NO_FILTERS, carved);
  },
});
// Video to 3D model: the camera page and what it brings in, all of it in `scanvideo/` (`dec_scan_fresh_link`)
const scanVideo = createScanVideo({
  session: () => state.session, made: (session) => { state = { ...state, session }; dirty = true; },
  frame: () => dispatch({ type: "fitAll" }),
  show: (part) => { view.setTrial(part); dirty = true; },
  lookAt: (at, radius) => { state = { ...state, anim: { from: state.cam, to: frameCamera(state.cam, at, radius), t0: performance.now() }, mixT0: null, orthoDebt: 0 }; dirty = true; },
  say: (message) => say(message),
  wholeScreen: () => { if (document.fullscreenEnabled && !document.fullscreenElement) toggleFullscreen(); },
  windowed: () => { if (document.fullscreenElement) void document.exitFullscreen(); },
  wait: (label) => spinner.begin(label, { delayMs: 0 }),
  fault: (message) => { lastErrors.push(clean(message, 160)); if (lastErrors.length > 10) lastErrors.shift(); },
});
// Make CAD: a mesh built again as CAD, all of it in `meshcad/` (`dec_mesh_to_cad`)
const meshCadSeen = { history: null as unknown, errors: 0 };
const meshCad = createMeshCad({
  undo: () => { dispatch({ type: "undo" }); meshCadSeen.history = state.session.history; },
  settled: async () => {
    while (state.session.outcome.kernel?.stale) await new Promise((go) => setTimeout(go, 50));
    const at = (meshCadSeen.history as { cursor: number } | null)?.cursor ?? 0;
    if (state.session.history.cursor === at - 1) return { scene: scene(state.session), failed: true, gone: true }; // (taken back: the kernel refused it when it answered)
    if (state.session.history.cursor !== at) return null;
    return { scene: scene(state.session), failed: Object.keys(state.session.outcome.errors).length > meshCadSeen.errors };
  },
  session: () => state.session,
  show: (part) => { view.setTrial(part); dirty = true; },
  run: (command) => { // (one command of the history; the import made exact faces changes a step that is there, as the file doctor's Apply does: a later step it would break refuses it)
    meshCadSeen.errors = Object.keys(state.session.outcome.errors).length;
    const next = run(state.session, command, command.type === "setStepParams" ? { watchAll: true } : {});
    const refused = next.history.cursor === state.session.history.cursor;
    meshCadSeen.history = next.history;
    state = { ...state, session: next }; dirty = true;
    return refused ? next.message ?? "" : null;
  },
  say: (message) => say(message),
  redraw: () => { dirty = true; },
  videoPlans: scanCad, // (`dec_video_to_cad`)
  wait: (label) => spinner.begin(label, { delayMs: 0 }),
  fault: (message) => { lastErrors.push(clean(message, 160)); if (lastErrors.length > 10) lastErrors.shift(); },
});
const cutMark = createCutMark(document.body);
const connectPanel = createConnectPanel(document.body, (v) => { if (connectHeld()) connectMake(v); else connectEnd(true); }, () => connectEnd(true), () => connectEnd(false),
  (l) => { if (connectJob?.layout && connectHeld()) { connectJob.layout = l; connectMake(connectJob.values); } },
  () => { if (connectJob?.layout && connectHeld()) { connectJob.layout = { ...connectJob.layout, moved: {}, removed: [] }; connectJob.picked = null; connectMake(connectJob.values); } },
  (s) => { if (connectJob?.faces.place && connectHeld()) { connectJob.faces = { ...connectJob.faces, place: s }; connectMake(connectJob.values); } });
const splitSize = createSplitSize(document.body, (text) => dispatch({ type: "runAction", id: `cutter:max:${text}` }), () => dispatch({ type: "runAction", id: "cutter:drop" }), () => dispatch({ type: "runAction", id: "cutter:show" }), () => dispatch({ type: "runAction", id: "cutter:apply" }), (kind) => dispatch({ type: "runAction", id: `cutter:joint:${kind}` }), () => dispatch({ type: "runAction", id: "cutter:more" }));
const explodeBar = createExplodeBar(document.body, (amount) => dispatch({ type: "explodeAt", amount }), () => dispatch({ type: "runAction", id: EXPLODE_ID }), () => dispatch({ type: "explodeReset" }), () => dispatch({ type: "explodeApply" })); // (the exploded view: Reset, one slider and the way back, `dec_feature_assembly_aids`)
const exitExploded = createExitExplodedButton(document.getElementById("bottombar")!, () => dispatch({ type: "runAction", id: EXPLODE_ID }));
const reassemble = createReassembleButton(document.getElementById("bottombar")!, () => dispatch({ type: "runAction", id: REASSEMBLE_ID }));
const modeSwitch = createModeSwitch(document.body, (to) => dispatch(to === "invert" ? { type: "runAction", id: "hollow:invert" } : to === "linear" || to === "circular" ? { type: "runAction", id: `op:${to}` } : to === "orient" || (to === "move" && state.moverSphere) ? { type: "runAction", id: `mover:${to}` } : { type: "begin", name: to }));
const toolCursor = createToolCursor(document.body);
const cutParts = createCutParts(document.body, (mask) => dispatch({ type: "cut", act: "toggle", mask }));
// each sketch's name on its plane; pressed, it is typed over in the bar (`in_3240`)
let namedOf: unknown = null, named: SketchNamed[] = [];
const sketchNames = createSketchNames(host, {
  // chosen as a press on its lines chooses it, so the bar says the same of it (`still`: the view does not move); with a tool or an operation on, or the sketch open, only the name is typed
  choose: (id) => { if (!state.tool && !state.op && barSketchId !== id) dispatch({ type: "panelRow", id: `sk:${id}`, act: "pick", still: true }); },
  rename: (id, name) => dispatch({ type: "rename", id, name }),
  turn: (id, open) => { dispatch(open ? { type: "exitSketch" } : { type: "panelRow", id: `sk:${id}`, act: "edit" }); },
  hide: (id) => dispatch({ type: "runAction", id: `view:hideSketch:${id}` }),
  hover: (id) => { if (id !== state.nameHover) { state = { ...state, nameHover: id }; dirty = true; } }, // (only how the view is looked at, as the hover of a list's row: past `dispatch`)
});
let barSketchId: string | null = null; // (the sketch the bar's name box renames, set each frame, `in_2816`)
const toolChip = createToolChip(document.getElementById("bottombar")!, () => { const held = inHand(); if (held) return held.cancel(); if (dctx.open) drawingDropTool(); else dispatch({ type: "escape" }); }, (mode) => { /* (the bar's pulsing button does what a right click in space does: an operation is applied, a tool is put away, and a spline with points is made first, `in_2958`) */ const held = inHand(); if (held) return held.done(); if (dctx.open) { if (mode === "done") drawingDropTool(); else dispatch({ type: "typed", key: "Enter", shift: false }); return; } if (mode === "apply") { dispatch({ type: "typed", key: "Enter", shift: false }); return; } const rc = (): void => dispatch({ type: "menu", x: Math.round(innerWidth / 2), y: Math.round(innerHeight / 2), touch: true }); if (mode === "drawing") dispatch({ type: "typed", key: "Enter", shift: false }); /* (a figure half drawn is made first, as the button did before) */ if (state.tool) rc(); if (state.tool) rc(); }, (o) => dispatch(o.intent), () => stepHistory("undo"), () => stepHistory("redo"), () => dispatch({ type: "exitSketch" }), () => dispatch({ type: "sketchCut" }), () => dispatch({ type: "begin", name: "offsetplane" }), () => dispatch({ type: "look", plane: "N" }), (id) => dispatch({ type: "runAction", id }), (name) => dispatch(barSketchId ? { type: "rename", id: barSketchId, name } : { type: "sketchNamePending", name }), (id, name) => dispatch({ type: "rename", id, name })); // (the cross of Isolate or of a waiting file runs its own action, `in_2755`; the sketch's name typed in the bar: a rename, or kept until a new sketch has its first figure, `in_2756`)
const selectBar = createSelectBar(document.getElementById("bottombar")!, { set: (set) => dispatch({ type: "pickSet", set }) });
// (Ctrl or Cmd held for a moment shows the select choices; a shortcut such as Ctrl+Z is over before that)
let ctrlHeld = false, ctrlTimer: ReturnType<typeof setTimeout> | null = null;
function ctrlLet(): void { if (ctrlTimer !== null) clearTimeout(ctrlTimer); ctrlTimer = null; if (ctrlHeld) { ctrlHeld = false; dirty = true; } }
window.addEventListener("keydown", (e) => { if (e.key !== "Control" && e.key !== "Meta") { if (ctrlTimer !== null) { clearTimeout(ctrlTimer); ctrlTimer = null; } return; } if (ctrlHeld || ctrlTimer !== null) return; ctrlTimer = setTimeout(() => { ctrlTimer = null; ctrlHeld = true; dirty = true; }, 350); }, true);
window.addEventListener("keyup", (e) => { if (e.key === "Control" || e.key === "Meta") ctrlLet(); }, true);
window.addEventListener("blur", ctrlLet);
for (const el of [backButton, groupButtons, isolateButtons, meshCadButton, lookCard, exitExploded, reassemble, selectBar].flatMap((x) => x.els)) toolChip.add(el); // (all in the bar's one row, `dec_bar_overflow`)
toolChip.teach({ has: (kind) => learn.teaches(kind), run: (kind) => { for (let n = 0; n < 4 && (state.repick || state.op || state.tool || state.repeat || state.picking || state.awaiting); n++) dispatch({ type: "escape" }); learn.teach(kind); dirty = true; } }); // (what is open on the person's model is given up first, `dec_mini_lessons`)
const controls = createControls(document.body, {
  menu: (x, y) => { if (rightSlot.closeTop()) return;
    // on a narrow page the History list is put away BEFORE the ⋯ list opens: closed after, its closing is an intent like any other, and shut the ⋯ list that had just opened (it flickered and the second press worked, `in_4220`)
    if (narrowPage()) { if (dctx.open) { if (dctx.panel) { dctx.panel = false; drawingRender(); } } else { slot.closeAll(); if (state.panel) dispatch({ type: "panel", name: state.panel }); } }
    dispatch({ type: "menu", x, y, button: true }); }, // (a window stands in the ⋯ list's place: the icon is its cross, `in_2252`)
  look: (plane) => dispatch({ type: "look", plane, view: true }),
  step: (which) => stepHistory(which), // (Undo and Redo, either side of X Y Z, `in_2122`)
  key: (which) => dispatch({ type: "latch", key: which }), // (the phone's Shift key beside them, `in_2815`)
  remove: () => dispatch({ type: "delete" }), // (the trash where Ctrl was, `in_2949`)
  fullscreen: () => toggleFullscreen(),
  light: () => lookMenu.toggle(),
  list: (name) => { if (slot.closeTop()) return; if (dctx.open) { dctx.panel = true; drawingRender(); return; } // (a drawing has its own window: the icon brings it back)
    dispatch({ type: "panel", name: state.panel === "bodies" || state.panel === "sketches" || state.panel === "parameters" || state.panel === "groups" ? state.panel : name }); }, // (pressed while a filter is on: the list closes; while a window stands in the place, the icon is its cross, `in_2074`)
});
toolChip.rowEnds(controls.ends, () => controls.close());
slot.onChange(() => controls.listOpen(slot.top ? "history" : null));
rightSlot.onChange(() => { controls.menuOpen(menu.open || !!rightSlot.top); dirty = true; }); // (a window stands in the ⋯ list's place, or left it: the icon is its cross, `in_2252`) // (a question or a panel took the place, or left it: the icon is its cross, `in_2074`)
const env = () => ({ w: view.size().w, h: view.size().h, now: performance.now() });
const doctor = createDoctor({
  scene: () => scene(state.session),
  say: (text) => say(text),
  redraw: () => { dirty = true; },
  apply: (id, off) => {
    const step = scene(state.session).steps.find((s) => s.id === id);
    // (a mesh body is handed over in the form the restore reads, and is restored only to a solid: with none it stays the mesh body it is)
    const body: Record<string, string | number> = step?.params.mesh ? { mesh: 0, data: doctorData(step) ?? "", strict: 1 } : {};
    const next = run(state.session, { type: "setStepParams", id, params: { restore: 1, off, ...body } }, { watchAll: true }); // (a later step it would break, or a mesh that makes no solid: refused, and the mesh stays)
    const refused = next.history.cursor === state.session.history.cursor;
    state = { ...state, session: next }; dirty = true;
    return refused ? next.message : next.outcome.kernel?.stale ? "" : next.message; // (still being made: what the kernel has to say of it, a refusal among it, comes late and says itself)
  },
  draw: (shape) => view.setDoctor(shape),
  pick: (x, y) => view.doctorPick(x, y),
});
const FILE_NAME = "model.cad.json";
const sides = { left: false, right: false }; // (which of the two lists stood open at the last frame)
/** A ring opened in game mode is at the middle of the view and the view is fixed while it is open (`in_467`): the wheel lights one option after another, the mouse turns round it in clicks, a click chooses the lit one wherever the pointer is; a right click, or a click with none lit, closes it. */
let wasGame = false; // (game mode was on at the last frame)
let straightLeft: { to: AppState["cam"]; at: AppState["cam"] } | null = null; // (the straight view that going into game mode put away, and the view as it was left then)
let tilt: [number, number] = [0, 0]; // (how far the view has been tilted to look at a menu option, in swivel units)
let ringAnchor: Vec3 | null = null; // (where a ring opened in game mode stands in the world)
const inGame = (): boolean => recognizer.game && document.pointerLockElement !== null;
let sketchFading = false; // (a sketch that went out of view is still fading: keep drawing, `in_1997`)
let offer: Notice | null = null; // (a question the bottom bar asks and waits on: restoring the last session, `in_2725`)
let doneWas = ""; // (the notice of a sketch put away that is up: its coming flashes the History icon once, `in_2001`)
let refusedText = "", refusedAt = 0; // (the bottom line holds a refusing message over the lesson's line for a while only, `in_3033`)
let panesFading = false; // (the world panes are fading in or out: keep drawing, `in_442`)
/** The boxes of the parts of a project that is being opened, drawn while its commands are replayed (`dec_progressive_open`, `in_1058`); null when nothing is being opened or the project has none. */
let openingGhosts: StandIn[] | null = null;
let openingPicture: Picture | null = null; // (the saved picture of the model being opened, shown while `openingGhosts` is up)
const nextPaint = () => new Promise<void>((resolve) => { requestAnimationFrame(() => setTimeout(resolve, 0)); setTimeout(resolve, 100); }); // (a tab that is not shown draws no frames: the work goes on all the same)
/** A file is being read (`in_3097`): the person may look about but change nothing, and `looked` says they have, so the view is then left where they put it. */
let reading = 0, looked = false;
/** What waits for a file to be read (Restore, the guide bar): begun during a read, it would be overwritten by that read (`in_3488`). */
const reads = createReadGate();
/** A wait whose sign is on the screen before the work begins: the work holds the page's thread, so a sign asked for later would never be drawn (`in_3097`). */
const loading = <T>(label: string, work: () => Promise<T>): Promise<T> => { const release = reads.hold(); return spinner.wrap(label, async () => { await nextPaint(); return work(); }, { delayMs: 0 }).finally(release); };
/** Open a project's text: a box for each of its parts at once (from the commands alone, in a few milliseconds), the picture drawn, and then the commands are replayed, which takes seconds for a big project and freezes the page while it does. */
/** The view a project was saved with (`state.camera` in its file): put back when it is opened, not the home view (`in_2673`); a file with none, and every import, is framed whole. */
type SavedView = { target: Vec3; distance: number; azimuth: number; elevation: number; straight: boolean; mix?: number };
function viewOfFile(text: string): SavedView | null {
  try {
    const c = (JSON.parse(text) as { state?: { camera?: Record<string, unknown> } }).state?.camera;
    const t = c?.target;
    if (!c || !Array.isArray(t) || t.length !== 3 || ![...t, c.distance, c.azimuth, c.elevation].every((v) => typeof v === "number" && Number.isFinite(v)) || (c.distance as number) <= 0) return null;
    return { target: [t[0], t[1], t[2]] as Vec3, distance: c.distance as number, azimuth: c.azimuth as number, elevation: c.elevation as number, straight: c.straight === true, ...(typeof c.mix === "number" && c.mix < 1 ? { mix: c.mix } : {}) };
  } catch { return null; }
}
const boxStandIns = (list: readonly { id: string; min: Vec3; max: Vec3 }[]): StandIn[] => list.map((b): StandIn => ({ step: b.id, centre: [0, 0, 0], normal: [0, 0, 1], depth: 0, radius: 0, hole: 0, box: { min: b.min, max: b.max } }));
/** What a project's file says of how it is looked at, read with each opening and put into its state when that project is taken up (`adopt`): its view and its exploded view (`in_3111`). Held with the session it is of, not
 *  once for the page: another project taken up while a file was still being read (Restore, the guide bar) took the file's view with it. */
interface Look { view: SavedView | null; explode: ExplodeKept | null }
const lookOf = new WeakMap<Session, Look>();
let keptExplode: ExplodeKept | null = null;
// The result of opening a project, kept in this browser and drawn at once when it is opened again (`interaction/kept.ts`; on where the description cache is). What is drawn is only drawn: the session is made by
// the replay as it always was. While the file is read nothing may be changed; after that, anything but looking puts the kept model away and is done as if there had been none.
let openedStore: OpenedStore | null = null;
interface Opening { /** how its file says it is looked at */ look: Look; text: string; key: Promise<string | null>; kept: CompileOutcome | null; /** the kept model while it is what is drawn */ draw: AppState | null; gen: number; /** the commands as opened: a result is kept only of an unchanged project */ commands: unknown; cursor: number; /** the look for a kept one, done */ looked?: Promise<void>; /** the kept model was put away, or the person turned to the model: it is not drawn */ away?: boolean; /** the person moved the view: it is not framed again */ moved?: boolean; /** the sentence is on the bar; `before` is what it took the place of */ said?: boolean; before?: string }
let opening: Opening | null = null; // (of the file being read)
let checking: Opening | null = null; // (of the project on the page whose replayed model is still to be compared and kept)
let keptSame = 0; // (for scripted checks: kept models that were compared with the replayed one and were the same)
const openedBy = new WeakMap<Session, Opening>();
const KEPT_SAYS = "Showing the model as it was kept while it is made again";
/** Whether the project on the page is still as it was opened. */
const asOpened = (info: Opening): boolean => state.session.history.commands === info.commands && state.session.history.cursor === info.cursor;
/** The kept model that is drawn now, or null: while its file is read, and after that until the replayed model is in or the project is changed. */
const keptDrawn = (): AppState | null => (reading ? opening?.draw : checking && checking.gen === projectGen && asOpened(checking) ? checking.draw : null) ?? null;
/** The sentence that says the picture is the kept model, on the bar (after `adopt`, once what opened the project has said its own). */
function sayKept(info: Opening): void {
  if (info.said) return;
  info.said = true;
  info.before = state.session.message ?? "";
  say(KEPT_SAYS);
}
/** The kept model is not drawn any more, or never: what its sentence took the place of is said again. */
function putKeptAway(info: Opening | null): void {
  if (!info) return;
  info.away = true;
  if (!info.draw) return;
  info.draw = null;
  if (info.said && state.session.message === KEPT_SAYS) say(info.before ?? "");
  dirty = true;
}
async function lookForKept(info: Opening): Promise<void> {
  const store = openedStore, key = await info.key;
  if (!store || !key) return;
  const bytes = await store.get(key);
  if (!bytes) return;
  const kept = await readOutcome(key, bytes);
  if (!kept) return void store.drop(key); // (damaged, or not what it should be: as if it had never been kept)
  info.kept = kept; // (compared with the replayed one, drawn or not)
  if (info.away) return;
  // drawn while the file is still being read, or, the file read, while the kernel has not answered for the model (a file whose steps never read the body is read at once and the kernel then takes its time)
  // (and never over something the person has done or has open: a change, an operation, a tool, a drag, a menu, a sheet)
  if (reading ? opening !== info : !(checking === info && info.gen === projectGen && asOpened(info) && state.session.outcome.kernel?.stale && !state.op && !state.drag && !state.tool && !state.menu && !menu.open && !ring.open && !dctx.open)) return; // (else the replay was quicker: it is only compared)
  registerOutcome(kept);
  info.draw = { ...createState(sessionToDraw(kept)), explodeKept: info.look.explode };
  if (!openingGhosts && (reading ? !info.look.view && !looked : fitUntil && !info.moved)) { const fit = reduce({ ...info.draw, cam: state.cam }, { type: "fitAll" }, env()); state = { ...state, cam: fit.cam, anim: fit.anim }; } // (framed as the opened model will be: a file with no view of its own)
  sayKept(info); // (after `adopt`, which takes the session and its bar, it is said again)
  dirty = true;
}
/** The kept model and the replayed one differ: the kept one is dropped, and the job log says where. */
function keptDiffers(key: string, where: string): void {
  sayToConsole("differs", where);
  engine.noteJob?.({ at: Math.round(performance.now()), kind: "kept", waitMs: 0, ms: 0, differs: where });
  void openedStore?.drop(key);
}
/** Each frame, for the project just opened: the kept model is put away when the replayed one is in; when the kernel's own answer for it is in, the two are compared, or it is kept. */
function settleOpening(): void {
  const info = checking;
  if (!info || reading) return;
  if (info.gen !== projectGen) { checking = null; return; }
  const outcome = state.session.outcome;
  if (info.draw && (!asOpened(info) || !outcome.kernel?.stale)) putKeptAway(info);
  if (outcome.kernel?.stale) { if (info.draw) sayKept(info); return; }
  if (outcome.kernel?.fromCache || (engine as { pending?: boolean }).pending || state.op || state.drag) return;
  checking = null;
  const h = state.session.history;
  if (h.commands !== info.commands || h.cursor !== info.cursor) return; // (changed meanwhile: this is not the opened project any more)
  const text = saveText(state.session), project = projects.id, session = state.session;
  const whenIdle = (f: () => void) => (typeof requestIdleCallback === "function" ? requestIdleCallback(f, { timeout: 5000 }) : setTimeout(f, 500));
  if (gaveUp(session.outcome)) return; // (cancelled, or the kernel could not be asked: nothing is said of the model)
  whenIdle(() => void (async () => {
    await info.looked; // (a quick replay can be in before the store has answered: compared all the same, not written over)
    const store = openedStore, key = await info.key;
    if (!store || !key || project === PRACTICE_ID) return;
    if (info.kept) { const where = settledOutcome(session.outcome) ? differenceFrom(info.kept, session.outcome) : "no body"; if (where) keptDiffers(key, where); else keptSame++; return; } // i18n:ok the console and the job log
    if (!settledOutcome(session.outcome)) return;
    const also = await keyOf(text, keptContext()); // (the text as it is written to the project's store: what a reload reads)
    const keys = [...new Set([key, ...(also ? [also] : [])])];
    await store.put(keys, project, __ENGINE__, await sealOutcome(keys, session.outcome));
  })().catch((e) => sayToConsole("notKept", e)));
}
const keptContext = (): string => JSON.stringify([__ENGINE__, navigator.userAgent, settings]);
/** `show`: the project is to be put on the page (its boxes are drawn and the view goes to it); not so for one read to take a part from. */
async function openProjectText(text: string, show = true) {
  const end = spinner.begin("Opening the project", { delayMs: 0 }); // (the one wait sign, `in_2817`: ended whatever way this goes)
  reading++; looked = false;
  const release = reads.hold();
  opening = null; // (what was kept of a file read before is not drawn over this one)
  const mine: { look: Look; info: Opening | null } = { look: { view: null, explode: null }, info: null }; // (this file's own: another may be opened before this one is read)
  try {
    const r = await openProjectTextOf(text, show, mine);
    const { info } = mine;
    if (r.ok) lookOf.set(r.value, mine.look);
    if (r.ok && info) { info.commands = r.value.history.commands; info.cursor = r.value.history.cursor; openedBy.set(r.value, info); }
    else if (!r.ok && info?.kept && r.error !== "cancelled") void info.key.then((key) => { if (key) keptDiffers(key, `refused: ${r.error}`); });
    return r;
  } finally { reading--; end(); release(); }
}
async function openProjectTextOf(text: string, show: boolean, mine: { look: Look; info: Opening | null }) {
  if (show) {
    // a box for each body at once, from the file (`boxes`, saved with it) or, for an older file of plain parts, from its commands
    const boxes = savedBoxes(text) ?? ghostsFromProject(text)?.map((g) => ({ id: g.id, ...g.box })) ?? null;
    mine.look = { view: viewOfFile(text), explode: savedExplodes(text, settings.assembly.explodeMax) };
    const saved = mine.look.view;
    openingGhosts = boxes ? boxStandIns(boxes) : null;
    openingPicture = boxes ? savedPicture(text) : null;
    const { mix: _mix, ...view0 } = saved ?? { mix: 1 };
    if (saved) state = { ...state, cam: { ...state.cam, ...view0 } };
    else if (boxes) { const a = aroundBoxes(boxes); state = { ...state, cam: frameCamera(state.cam, a.centre, a.radius) }; }
    dirty = true;
  }
  if (show && openedStore) { const info: Opening = { look: mine.look, text, key: keyOf(text, keptContext()), kept: null, draw: null, gen: -1, commands: null, cursor: 0 }; opening = mine.info = info; info.looked = lookForKept(info).catch((e) => sayToConsole("notKept", e)); }
  await nextPaint();
  // a project whose steps read the body is made again by the kernel's own thread, where each step finds the body the steps before it made (`in_2100`): made here, with the thread's answers still to come, a step found no body and
  // was left unsolved, and the same file opened as another model
  let snapshots: Awaited<ReturnType<NonNullable<typeof engine.replay>>> | null = null;
  if (needsKernelReplay(engine, text)) {
    snapshots = await spinner.wrap("Making the model step by step", engine.replay!(text)); // (the ring turns while the kernel makes it, `in_2814`, `in_2817`)
    if (!snapshots.ok && snapshots.file) return { ok: false as const, error: snapshots.error };
    if (!snapshots.ok) console.warn(`the kernel's thread could not make the project again (${snapshots.error}): it is opened here`);
  }
  // read a slice at a time, the page drawn between (`in_3097`); a wheel whose sections are not kept stops the reading, which starts again when they are
  const begin = function* () { return snapshots?.ok ? openReplayed(engine, text, snapshots.snapshots, snapshots.failed) : yield* openSessionSteps(engine, text); };
  for (;;) {
    const work = begin();
    let drawn = performance.now();
    for (;;) {
      const tried = sections.attempt(() => work.next());
      if (!tried.ok) { await spinner.wrap("Working out the wheel", tried.ready, { cancel: () => dispatch({ type: "cancelWork" }) }); if (tried.cancelled()) return { ok: false as const, error: "cancelled" }; break; } // (a project with a worm wheel: its sections first, off the page's thread, `in_990`)
      if (tried.value.done) return tried.value.value;
      if (performance.now() - drawn > READ_SLICE_MS) { await nextPaint(); drawn = performance.now(); }
    }
  }
}
let stepsSeen: readonly { type?: string }[] | null = null, undoSince = false; // (`stepWatch`, below)
let fitUntil = 0, fitKey = "", fitSince = 0; // (a file was opened: until then the camera comes to the whole model as soon as there is one to frame, `in_2578`)
function adopt(session: Session, as: { name: string; id?: string } = { name: "Opened project" }) { leaveProject(); stepsSeen = null; intentLog.length = 0; /* (what was done and typed in the project left does not go into another project's file, `in_3212`) */ /* (another project: its steps are not steps made or taken away, `stepWatch`) */ void projects.begin(as); /* (the project left is written first, from the state still held: opening never replaces work, `dec_save_on_every_edit`) */ pendingInsert = null; insertTap = null; /* (a file that waited for its click was for the project left: it is let go, `dec_feature_assembly_aids`) */ engine.clear?.(); /* (another project: the model before is not what stands in for it while the kernel works, `in_2030`) */ const look = lookOf.get(session); lookOf.delete(session); /* (once: the same session taken up again, the tutorial's Keep, is not put back to the file's view) */ const view0 = looked ? null : look?.view ?? null, keep = looked; looked = false; state = { ...createState(session), explodeKept: look?.explode ?? null, cam: view0 ? (({ mix: _mix, ...rest }) => ({ ...rest, ...view0 }))(state.cam) : state.cam }; keptExplode = state.explodeKept; menu.hide(); ring.hide(); fitUntil = view0 || keep ? 0 : performance.now() + 30000; fitKey = ""; dirty = true; if (dctx.open) drawingRefresh(); checking = openedBy.get(session) ?? null; if (checking) { checking.gen = projectGen; checking.said = false; } }
// Which project is in the page, as a count of the times it was changed for another. What waits (a copy, an import, a wheel's sections) asks before it writes into the model: without this the model it began from was
// put over the project opened meanwhile, and saved in its place (`in_3214`).
let projectGen = 0;
const movedOn = (from: Session, gen: number): boolean => gen !== projectGen || state.session.history.cursor !== from.history.cursor;
/** Lets go of what was begun for the project in the page: its questions (a folded one could be answered over the next project) and its drawings being made. */
function leaveProject(): void {
  drawingStage.noteEnd(true); // (words being typed in a note go into the project they were typed in, which is written next)
  // (a tool still in hand belongs to the project being left: that one is written with its draft, and the tool is put down)
  if (toolDraft) { void projects.flush(); toolDraft = null; }
  inHand()?.drop();
  projectGen++;
  dialog.cancel(); fileBox.cancel();
  dctx.token++; dctx.fitAfter = false; dctx.id = null; dctx.all = {}; dctx.lines = {}; dctx.asking = false; drawingWait(false); fieldNote.hide(); viewKept.clear(); viewStamp.graph = "";
  dctx.draft = null; dctx.note = null; dctx.hover = null; dctx.dim = null; dctx.repick = null; dctx.selected = null; dctx.drag = null; dctx.editing = null; dctx.guides = []; dctx.gridDraft = null; dctx.gridStart = null; dctx.flash = ""; dctx.error = null; // (a measure or a note half set on a sheet is not set on the next project's)
}
// the last things done, kept so that a snapshot can show them (`in_200`): hovering is only kept as its last position
const intentLog: unknown[] = [];
let pointer: { x: number; y: number } | null = null;
const RUN_MOVES = ["hover", "pan", "zoom", "orbit", "look", "turn", "walk", "swivel"]; // (a standard view is not one of a run: each press is kept)
// the steps made or taken away, and a tool left open and still (`dec_feedback_and_friction` point 4): a step is told by the history changing, outside an undo or a redo (`undoSince`); stillness by no key, press or wheel for `IDLE_MS` with a tool or an operation open
function stepWatch(): void {
  const cmds = state.session.history.commands as readonly { type?: string }[];
  if (cmds === stepsSeen) return;
  const was = stepsSeen; stepsSeen = cmds;
  if (!was) return; // (the first look, or another project)
  if (undoSince) { undoSince = false; return; }
  const type = cmds[cmds.length - 1]?.type ?? "step";
  // (the history only grows: taking a step out or deleting a part is itself a command, `prin_history_additive`, so it is told as removed by its kind)
  if (cmds.length > was.length) usage.record({ kind: "step", change: /^(removeStep|deletePart|deleteParts|deleteDrawing)$/.test(type) ? "removed" : "made", type, count: cmds.length - was.length });
  else if (cmds.length < was.length) usage.record({ kind: "step", change: "removed", type: was[cmds.length]?.type ?? "step", count: was.length - cmds.length });
}
const IDLE_MS = 30_000;
let lastInputAt = performance.now(), idleTold = false;
for (const t of ["keydown", "pointerdown", "wheel", "touchstart"]) window.addEventListener(t, () => { lastInputAt = performance.now(); idleTold = false; }, { capture: true, passive: true });
setInterval(() => {
  if (idleTold || !usage.on || document.visibilityState !== "visible" || performance.now() - lastInputAt < IDLE_MS) return;
  const open = state?.tool?.kind ?? (state?.op ? "operation" : null); // (a dialog or the fastener panel is a person typing: not still)
  if (!open || asking() || hardware) return;
  idleTold = true;
  usage.record({ kind: "idle", context: open, secs: Math.round((performance.now() - lastInputAt) / 1000) });
}, 5000);
let viaNow: "key" | "pointer" | "touch" | "pen" | "menu" = "pointer"; // (how the intent being dispatched came: set by the input handler for a key or a pointer, "menu" for the rest)
/** Said to the usage recorder: a run of moves only counted; text typed never (`dec_feedback_and_friction` point 7). */
function usageIntent(i: Intent): void {
  if (!usage.on || i.type === "typed") return;
  if (RUN_MOVES.includes(i.type)) { usage.count(i.type); return; }
  const more = i.type === "runAction" ? i.id : i.type === "begin" ? i.name : i.type === "standardView" ? i.view : "";
  usage.record({ kind: "intent", name: more ? `${i.type}:${more}` : i.type, via: viaNow });
}
function logIntent(i: Intent) {
  usageIntent(i);
  if (i.type === "hover") pointer = { x: i.x, y: i.y };
  const entry = logEntry(i, state, performance.now());
  // a run of moves is kept as the last of each kind: the file stays small, and a held arrow or a flight (a `turn`, a `walk`, a `swivel` and a `hover` at every tick) does not push out what was done before it
  if (RUN_MOVES.includes(i.type)) for (let k = intentLog.length - 1; k >= 0; k--) {
    const type = (intentLog[k] as { type?: string }).type ?? "";
    if (!RUN_MOVES.includes(type)) break;
    if (type === i.type) { intentLog.splice(k, 1); break; }
  }
  intentLog.push(entry);
  if (intentLog.length > 400) intentLog.shift();
}
let repaint = false;
let lastGrid: Parameters<typeof view.render>[1] = null; // (the grid of the last frame: a picture of the view is drawn again with it)
const HELP_EMAIL_KEY = "cad.helpEmail";
const HELP_DRAFT_KEY = "cad.helpDraft";
/**
 * Help and feedback (`dec_feedback_and_friction` point 5, `in_2780`): the picture of the model is taken first (the window would cover it), the window asks, and the bundle goes out by the way `sendHelp` has. The
 * email is kept in this browser for the next time. Said to the recorder as `help` (opened, sent, left) so the path to a request is in the stream.
 */
async function helpFlow(): Promise<void> {
  usage.record({ kind: "help", step: "open", attached: "" });
  let picture: string | null = null;
  try { view.render(state.cam, lastGrid); picture = view.canvas.toDataURL("image/jpeg", 0.7); } catch { /* (no picture: the box is ticked and nothing is sent of it) */ }
  const hasModel = state.session.history.commands.length > 0;
  // the requests kept in this browser, with the answers that have come (asked for first, a moment at most, when there is a server to ask: `in_2851`)
  let cases: SupportCase[] = await refreshCases();
  const keep = (): void => keepTyped(CASES_KEY, casesText(cases));
  // asked again, with what was typed kept and the reason under the field, until it is complete or given up (a refusal after the window closed lost the message)
  let draft: { about?: string; message?: string } = {}; // a request half written, kept until it is sent (also across a reload)
  try { draft = JSON.parse(webStore.get(HELP_DRAFT_KEY) ?? "{}"); } catch { /* not readable: none */ }
  const keepDraft = (v: Values): void => { if (typeof v.message === "string") keepTyped(HELP_DRAFT_KEY, JSON.stringify({ about: v.about, message: v.message })); };
  let start: Values = { ...helpStart(webStore.get(HELP_EMAIL_KEY) ?? "", "new", cases[0]?.id ?? ""), ...draft } as unknown as Values, a: ReturnType<typeof helpChecked>;
  let errors: Record<string, string> = {}, shown: { view?: unknown; case?: unknown } = {};
  for (;;) {
    const answers = await dialog.open((v) => { shown = v; return helpDialog(v as never, { usageOn: usage.on, hasModel, cases }, errors); }, start, keepDraft);
    if (shown.view === "messages") { const open = String(answers?.case ?? shown.case ?? cases[0]?.id ?? ""); cases = markSeen(cases, open); keep(); } // (the one that was read, whether the window was closed or Close pressed)
    if (!answers) { usage.record({ kind: "help", step: "left", attached: "" }); return; }
    if (answers.view === "messages") { usage.record({ kind: "help", step: "left", attached: "" }); return; }
    a = helpChecked(answers);
    if (a.ok) break;
    start = answers; errors = a.fields; say(a.error);
  }
  keepTyped(HELP_EMAIL_KEY, a.value.email);
  const at = new Date().toISOString(), caseId = newCaseId(usage.id, at);
  const bundle = helpBundle(a.value, { build: BUILD, at, env: readEnvironment(), sessionId: usage.id, viewport: { w: view.size().w, h: view.size().h, dpr: window.devicePixelRatio }, tool: state.tool?.kind ?? "", steps: state.session.history.commands.length, errors: [...lastErrors, ...Object.values(state.session.outcome.errors).map((e) => clean(e, 160))], projectText: hasModel ? projectText() : null, picture, events: usage.recent(), counts: usage.counts() }, caseId);
  const sent = await sendHelp(bundle, JSON.stringify(bundle), helpSummary(bundle), { endpoint: settings.support.endpoint, email: settings.support.email, save: (n, t) => webFiles.save(n, t), open: (u) => { window.location.href = u; } });
  webStore.set(HELP_DRAFT_KEY, "{}");
  cases = addCase(cases, { id: caseId, about: a.value.about, message: a.value.message, email: a.value.email, sentAt: at, how: sent.how, replies: [], seen: 0 });
  keep();
  usage.record({ kind: "help", step: "sent", attached: bundle.attached.join("+") || "nothing" });
  const kept = " It is kept under Your messages in this window, where our answer will show.";
  say((sent.how === "sent" ? "Thank you: your request was sent." : sent.how === "mail" ? `Your request is saved as ${sent.file} in your downloads: attach it to the mail that opened.` : `Your request is saved as ${sent.file} in your downloads (no address to send it to is set up yet): send that file to us.`) + kept);
}
/** The kept cases, with any replies the server has for them (nothing is asked when no server is set, or none of them was sent there; a server that does not answer in a moment leaves them as they were). */
async function refreshCases(): Promise<SupportCase[]> {
  const list = parseCases(webStore.get(CASES_KEY));
  const email = list.find((c) => c.how === "sent")?.email ?? "", url = repliesUrl(settings.support.endpoint, email);
  if (!url) return list;
  try {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 2500);
    const r = await fetch(url, { signal: ctl.signal }).finally(() => clearTimeout(timer));
    if (!r.ok) return list;
    const merged = mergeReplies(list, parseReplies(await r.json()));
    webStore.set(CASES_KEY, casesText(merged));
    return merged;
  } catch { return list; }
}
/** The project as it is kept and saved: its text, with the box of each body beside the model, for the preview when it is opened (`in_3097`). */
const keptText = (extra: Record<string, unknown> = {}, about?: Parameters<typeof saveText>[1], whole = false): string => { const boxes = boxesOf(scene(state.session), state.session.outcome.kernel); const hidden = new Set((scene(state.session).hiddenBodies ?? []).flatMap((r) => /^b\/(.+)\/o$/.exec(r)?.[1] ?? []));
  const picture = pictureOf(state.session.outcome.kernel, hidden, whole);
  const all = { ...extra, ...(boxes ? { boxes } : {}), ...(picture ? { picture } : {}), ...(state.explodeKept ? { explodes: state.explodeKept } : {}) }; return withBrep(saveText(toolDraft ?? state.session, about, Object.keys(all).length ? all : undefined)); };
/** A file of everything about the state of the page, to send for a bug report (the project in it can be opened again). */
/** The project as the text of a file: the model and its history (`saveText`) and, under `state`, what the page knew when it was saved (the view, the selection, what the kernel answered, the last things done): one file to send when something is to be looked into (`in_1083`). */
function projectText(): string {
  const at = new Date();
  const snap = snapshotOf(state, { intents: keepHistory ? intentLog : [], viewport: { w: view.size().w, h: view.size().h, dpr: window.devicePixelRatio }, device: lastDevice, userAgent: navigator.userAgent, build: typeof __BUILD__ === "string" ? __BUILD__ : "", scrollMode: recognizer.scrollMode, timing: timing.summary(), jobs: engine.jobs?.() ?? [], at: at.toISOString(), pointer });
  return keptText({ state: snap }, { app: "CAD", build: typeof __BUILD__ === "string" ? __BUILD__ : "", saved: at.toISOString() }, true); // (what made the file is written at its top, `in_528`)
}
const EXPORT_KEY = "cad.exportOptions";
const dialog = createDialog(document.body);
const fileBox = createDialog(document.body, "right"); // (the files going out and coming in, Save… and Open…, are asked on the right, where the ⋯ list they are chosen from is, `in_2252`, `in_3091`; the other questions on the left)
/** A question is open, on either side. */
const asking = (): boolean => dialog.isOpen || fileBox.isOpen;
let saidAt = 0; // (when the last line was said: what waits to be said does not cover it before it has been read)
const say = (message: string): void => { if (!pageReady) { setTimeout(() => say(message), 500); return; } /* (the usage notice can come before the state: it waits for it) */ notices.again(message); /* (said again: shown again, though dismissed) */ state = { ...state, session: { ...state.session, message } }; saidAt = performance.now(); dirty = true; };
/** Takes a line off the bar if it is still the one showing: a refusal that has been answered. */
/** A message put on the line without `say` (an import's answer): it is said again, so a cross pressed on the same words before does not hide it (`in_3488`). */
const saidAgain = (): void => { if (state.session.message) notices.again(state.session.message); };
const unsay = (message: string) => { if (message && state.session.message === message) say(""); };
/** Export (`dec_export_stl`, `dec_export_formats`, `dec_export_flat`, `dec_import_export_menu`): a dialog asks the format and its options (the last choices are remembered), then the file is made (the kernel on its own thread for a mesh or an exact solid) and offered as a download; the result line says what was made. */
/** Every project kept here as one file, said when done. */
const backupAllFlow = (): void => { void runBackup(true).then((k) => { if (k) say((k === 1 ? `1 project saved to a file` : `${k} projects saved to a file`)); }); };
async function exportDialogFlow(first?: "backup") {
  const canBackup = (await projects.list()).length > 0; // (the format "All projects" is offered when one is kept)
  if (dctx.open) { // (in a drawing Export offers what a drawing is made into, and not the model's formats: `dec_contexts`, `in_2717`)
    const d = dnow();
    const a = await fileBox.open((v) => drawingExportDialog(dscene(), d, v, { backup: canBackup }), { format: first === "backup" && canBackup ? "backup" : d?.views.length ? "pdf" : "project" } as unknown as Values);
    if (!a) return;
    if (a.format === "backup") return backupAllFlow();
    if (a.format === "project") { const name = `${suggestedName(state.session, { ...EXPORT_DEFAULTS, format: "project" }, projectFileName()) || FILE_NAME.replace(/\.cad\.json$/, "")}.cad.json`; webFiles.save(name, projectText()); autosave.saved(); return say(`saved ${name}: the model and its drawings`); }
    if (!d) return say("there is no drawing to export");
    const r = await spinner.wrap("Making the drawing file", exportDrawings(engine, dscene(), d, a.format === "pdf" || a.format === "svg" || a.format === "dxf" ? a.format : "pdf", a.what === "all", new Map(viewKept), { ...viewStamp }, fontBytes)/* (its own copy of the views kept: a project opened while the file is made empties them) */);
    if (!r.ok) return say(r.error);
    webFiles.saveBytes(r.value.name, r.value.bytes, r.value.mime);
    const without = leftOutOfFile(state.session.history.scene, state.session.outcome);
    return say(withLeftOut(r.value.message, without));
  }
  let saved = EXPORT_DEFAULTS;
  try { saved = { ...EXPORT_DEFAULTS, ...JSON.parse(webStore.get(EXPORT_KEY) ?? "{}") }; } catch { /* not kept, or not readable: the usual */ }
  const made = state.session;
  saved = { ...saved, units: units.system, format: first === "backup" && canBackup ? "backup" : "project" }; // (the units start from the number system of the settings page; a different choice here is for this file only, `in_677`; the first format is the project: what is saved most, `in_1083`)
  // (the file name is not an answer until it is typed: the dialog offers its own, the project's name or the one selected body's, and the name it offered last is taken out of the answers before each drawing, so the offer follows
  // the format and what is exported and the box shows it, `in_2689`, `f360-export-names`, `onshape-step-product-names-internal-ids`)
  let offered: string | null = null;
  const answers = await fileBox.open((v) => {
    if (offered !== null && v.name === offered) delete v.name;
    const d = exportDialog(made, v as unknown as ExportOptions, projectFileName(), { backup: canBackup });
    offered = "name" in v ? null : String(d.fields.find((f) => f.id === "name")?.value ?? "");
    return d;
  }, (({ name: _name, ...rest }) => rest)(fitExport(made, { ...saved, name: "" })) as unknown as Values);
  if (!answers) return;
  if ((answers as unknown as ExportOptions).format === "backup") return backupAllFlow();
  const o = fitExport(made, { ...(answers as unknown as ExportOptions), ...(offered !== null && answers.name === offered ? { name: "" } : {}) }); // (the offer left as it was: no name typed, the file gets the offer for what is exported)
  if (o.format === "project") { const name = `${o.name ? o.name.replace(/\.cad$/i, "") : suggestedName(made, o, projectFileName()) || FILE_NAME.replace(/\.cad\.json$/, "")}.cad.json`; webFiles.save(name, projectText()); autosave.saved(); say(`saved ${name}${state.op || state.tool?.points.length ? " (what is open now, not yet made, is not in it: press Enter or Esc first)" : ""}`); return; } // (always .cad.json, the name the README and Open know, `files-11`; the copy kept for a crash is let go, `files-02`)
  webStore.set(EXPORT_KEY, JSON.stringify({ format: o.format, quality: o.quality, what: "all", perBody: o.perBody, joined: o.joined, schema: o.schema, iges: o.iges, name: "" }));
  const r = await spinner.wrap(`Making the ${FLAT_OR_NOT(o.format)} file`, exportWith(made, engine, o, projectFileName()));
  if (!r.ok) return say(r.error);
  webFiles.saveBytes(r.name, r.bytes, r.mime);
  say(r.message);
}
/**
 * Drawings (`dec_drawings`, `in_2708`, `in_2711`): working on a sheet of views with the app's own interface. The set-up (sheet, views, title block) is a panel on the left like the gear box's (`ui/drawingbox.ts`), the
 * tools are the ring of the right click (`drawingRing`), the sheet is only the picture (`ui/drawingstage.ts`); the tutorial is held while it is on, since its lessons are not about a sheet. Everything that changes a
 * drawing is a command of the history (`addDrawing`, `setDrawing`, `deleteDrawing`), so undo, Save and Open carry the drawings with the model; the lines of the views are asked of the kernel and kept for as long as the model
 * and the view are the same.
 */
const viewKept = new Map<string, ViewPieces>();
const viewStamp = { graph: "" };
const dctx = { guides: [] as readonly Op[], /** a sheet is selected (else they are all scrolled through) */ onSheet: true, /** the lines of every sheet's views, for the sheets that are not the current one */ all: {} as Record<string, Record<string, ViewPieces>>, editing: null as string | null, noteOnce: false, open: false, fitAfter: false, /** the blocks of the views are open in the panel */ adding: false, /** the 3D view was exploded when the drawings were opened: a view made is drawn apart */ fromApart: false, /** why the bar offers to make the views again */ apartStale: false, wait: null as (() => void) | null, id: null as string | null, selected: null as string | null, lines: {} as Record<string, ViewPieces>, asking: false, error: null as string | null, token: 0, tool: null as MeasureTool | null, draft: null as DimDraft | null, note: null as NoteDraft | null, hover: null as Picked | null, cursor: null as [number, number] | null, shift: false, dim: null as string | null, drag: null as { id: string; at: [number, number]; elbow?: boolean } | null, /** the lost dimension being picked again (only while it is the one selected) */ repick: null as string | null, why: new Map<string, string>(), sceneSeen: null as unknown, panel: true, stale: false, /** the window of a drawing has two layers: the open drawing, and the list of drawings one step back (`in_2727`) */ /** the title block's grid as it is while an edge or the block is dragged (`dec_title_block_grid`) */ gridDraft: null as BlockGrid | null, gridStart: null as BlockGrid | null, /** the field whose link icon flashes after a linked field was typed */ flash: "" };
const dscene = () => scene(state.session);
const dnow = (): Drawing | null => drawingNamed(dscene(), dctx.id);
const dnote = (t: string | null) => { dctx.error = t; };
/** How the exploded view stands (`apartNow`): what a view drawn apart is taken from. */
const apart3d = () => apartNow(dscene(), state.session.outcome, state.explodeKept);
/** A view of the sheet drawn apart, or assembled again. */
function drawingExplode(id: string | null): void {
  const d = dnow(), v = d?.views.find((x) => x.id === id);
  if (d && v) drawingKeepSettled(applyAction(dscene(), d, { kind: "explode", view: v.id, apart: v.apart ? null : apart3d() }, dctx.lines));
}
/** The one wait sign while views are being made, ended when none is (`in_3101`). */
function drawingWait(on: boolean): void {
  if (on) dctx.wait ??= spinner.begin("Making the views");
  else { dctx.wait?.(); dctx.wait = null; }
}

/** The picture of a sheet that is not being worked on: its views and its marks, with nothing to press. Made once for the same sheet, lines and number. */
const resting = new WeakMap<Drawing, { lines: Record<string, ViewPieces>; no: string; picture: string }>();
function restingPicture(x: Drawing, lines: Record<string, ViewPieces>, no: [number, number]): string {
  const kept = resting.get(x);
  if (kept && kept.lines === lines && kept.no === `${no} ${language.code}`) return kept.picture;
  const overlay = dimOverlay(x, lines, { selected: null, draft: null, hover: null, cursor: null, shift: false, drag: null, tool: null, note: null });
  const picture = drawingPicture(x, lines, { selected: null, sheetNo: no, asking: Object.values(lines).some((v) => v.pending), overlay, icon: iconSvg, plain: true });
  resting.set(x, { lines, no: `${no} ${language.code}`, picture });
  return picture;
}
/** The lines of the other sheets' views, one sheet after another. */
async function drawingOthers(mine: number): Promise<void> {
  const stale = () => mine !== dctx.token || !dctx.open;
  for (const x of drawingsOf(dscene())) {
    if (stale() || x.id === dctx.id) continue;
    if (!x.views.some((v) => !dctx.all[x.id]?.[v.id] || dctx.all[x.id]![v.id]!.pending)) continue;
    const r = await askViews(engine, dscene(), x, viewKept, viewStamp, { stale, partial: () => {} });
    if (stale()) return;
    if (r.ok) { dctx.all[x.id] = r.value; drawingRender(); }
  }
}
/** A sheet selected (null: none, the sheets are scrolled through again). */
function drawingOpenSheet(id: string | null): void {
  drawingStage.noteEnd(true);
  dctx.tool = "dimension"; dctx.noteOnce = false; dctx.draft = null; dctx.note = null; dctx.hover = null; dctx.dim = null; dctx.repick = null; dctx.selected = null; dctx.adding = false; dnote(null);
  dctx.onSheet = id !== null;
  if (!id) { drawingRender(); return; } // (let go: the pictures are the ones there are)
  dctx.id = id;
  drawingDefault();
  drawingRefresh();
}
function drawingMoveSheet(id: string, to: number): void {
  const next = run(state.session, { type: "moveDrawing", id, to });
  if (next.message) return say(next.message);
  state = { ...state, session: next };
  dirty = true;
  drawingRefresh();
}

/** The current sheet is one there is: when it is gone (deleted, undone) the first takes its place, selected only if it is the only one. */
function drawingCurrent(): void {
  const all = drawingsOf(dscene());
  if (!all.some((x) => x.id === dctx.id)) { dctx.id = all[0]?.id ?? null; dctx.onSheet = all.length === 1; }
}
/** Put the picture and the panel as they are now. */
function drawingRender(): void {
  if (!dctx.open) return;
  drawingStage.panel(dctx.panel);
  const all = drawingsOf(dscene());
  drawingCurrent();
  const d = dnow();
  if (dctx.selected && !d?.views.some((v) => v.id === dctx.selected)) dctx.selected = null;
  if (dctx.dim && !d?.dims?.some((x) => x.id === dctx.dim) && !d?.notes?.some((x) => x.id === dctx.dim)) dctx.dim = null;
  if (dctx.repick && dctx.repick !== dctx.dim) { dctx.repick = null; say("cancelled"); } // (Esc, a click elsewhere, another tool or the dimension gone give it up)
  const shown = d && dctx.gridDraft ? { ...d, grid: dctx.gridDraft } : d; // (an edge of the title block being dragged shows as it will be)
  const overlay = d ? dimOverlay(d, dctx.lines, { selected: dctx.dim, draft: dctx.draft, hover: dctx.hover, cursor: dctx.cursor, shift: dctx.shift, drag: dctx.drag, tool: dctx.tool, note: dctx.note, editing: dctx.editing, guides: dctx.guides }) : "";
  const sheets = all.map((x, i) => {
    const [w, h] = sheetSize(x), no: [number, number] = [i + 1, all.length];
    if (x.id === dctx.id && dctx.onSheet) return { id: x.id, name: x.name, w, h, picture: drawingPicture(shown!, dctx.lines, { selected: dctx.selected, sheetNo: no, asking: dctx.asking, overlay, icon: iconSvg, ...(dctx.flash ? { flash: dctx.flash } : {}) }) };
    return { id: x.id, name: x.name, w, h, picture: restingPicture(x, x.id === dctx.id ? dctx.lines : dctx.all[x.id] ?? {}, no) };
  });
  drawingStage.show(sheets, dctx.id, dctx.onSheet, (id) => (d ? viewGroup(d, id) : { id, family: [] }), dctx.onSheet && (dctx.tool === "note" || dctx.hover) ? "crosshair" : "");
  drawingStage.scaleTool(dctx.tool === "scale");
  { const sv = dctx.tool === "scale" ? d?.views.find((x) => x.id === dctx.selected) : null; drawingStage.scaleBubble(sv ? { view: sv.id, text: scaleText(sv.scale) } : null); } // (the Scale tool's number, over the view it works on, `in_2768`)
  dirty = true; // (the bottom line says whether the views are out of date)
  drawingBox.update(dctx.panel ? drawingPanel(dctx.onSheet ? d : null, dctx.selected, { error: dctx.error, adding: dctx.adding, bodies: bodiesOf(dscene()).length > 0, apart: whyNoExplode(dscene()) === null, pictures: dctx.adding ? viewPictures(state.session.outcome) : null, none: !all.length }) : null); // (only whether it can be: working the places out is slow on a big assembly, and is left until it is wanted)
  controls.listOpen(slot.top ? "history" : null);
}
/** Draw what is known, then ask the kernel for the lines (once for each model and view) and draw again. */
/**
 * The scene changed under the sheet (an undo or a redo; the drawing's own changes made views again by themselves): if the model is not what the views were made from, the views are kept as they are and the bar at the
 * bottom offers to make them again (`in_2720`); a change of the drawings only is just drawn.
 */
function drawingSceneChanged(): void {
  dctx.sceneSeen = dscene();
  if (viewStamp.graph && modelStamp(dscene()) !== viewStamp.graph) { dctx.stale = true; drawingRender(); } else drawingRefresh(); // (the same model: only the drawings changed, and any new view is made from what is kept)
}
function drawingRefresh(): void {
  if (!dctx.open) return;
  dctx.sceneSeen = dscene();
  dctx.stale = false;
  drawingCurrent();
  const d = dnow();
  const mine = ++dctx.token;
  dctx.all = Object.fromEntries(drawingsOf(dscene()).map((x) => [x.id, linesNow(dscene(), x, viewKept, viewStamp)]));
  dctx.apartStale = !!d && d.views.some((v) => v.apart) && apartChanged(d, apart3d()); // (the places are worked out only for a sheet that has a view drawn apart)
  if (!d) { dctx.lines = {}; dctx.asking = false; drawingWait(false); drawingRender(); return; }
  dctx.lines = linesNow(dscene(), d, viewKept, viewStamp); // (every view at its size and place at once: the ones still to be made as their bodies' boxes)
  const waiting = d.views.some((v) => !dctx.lines[v.id] || dctx.lines[v.id]!.pending);
  if (d.views.some((v) => !dctx.lines[v.id])) dctx.fitAfter = true; // (a body whose size is not known yet: laid out once its lines are here)
  dctx.asking = waiting;
  drawingWait(waiting);
  drawingRender();
  if (!waiting) { drawingFitAfter(); void drawingOthers(mine); return; }
  const stale = () => mine !== dctx.token || !dctx.open;
  void askViews(engine, dscene(), d, viewKept, viewStamp, { stale, partial: (lines) => { if (stale()) return; dctx.lines = lines; drawingRender(); } }).then((r) => {
    if (stale()) return;
    dctx.asking = false;
    drawingWait(false);
    if (r.ok) { dctx.lines = r.value; dnote(null); } else dnote(r.error);
    drawingRender();
    if (r.ok) drawingFitAfter();
    void drawingOthers(dctx.token);
  });
}
/** The views that could not be placed before their lines were here are laid out now, if the sheet is still the app's to lay out. */
function drawingFitAfter(): void {
  const d = dnow();
  if (!dctx.fitAfter) return;
  dctx.fitAfter = false;
  if (d?.auto) drawingKeepSettled(ok({ drawing: d, select: dctx.selected })); // (at the sheet's own scale, if it has one)
}
/** Views out of date with the model or the exploded view: said in the bottom line, with the button that makes them again breathing in the bar's row under it. */
function withStaleDrawing(list: Notice[]): Notice[] {
  if (!dctx.open || !(dctx.stale || dctx.apartStale)) return list;
  return [{ kind: "status", text: dctx.stale ? "The model has changed" : "The exploded view has changed", action: { label: "Update drawing", title: "Make the views again", bar: true, pulse: "warn", run: () => drawingUpdate() } }, ...list.filter((n) => n.kind !== "status")];
}
/** A drawing as it should now be, kept as a step of the history. */
function drawingKeep(r: Result<{ drawing: Drawing; select: string | null }>): boolean {
  if (!r.ok) { dnote(r.error); say(r.error); drawingRender(); return false; }
  const next = run(state.session, { type: "setDrawing", drawing: r.value.drawing });
  if (next.message) { dnote(next.message); say(next.message); drawingRender(); return false; }
  state = { ...state, session: next };
  dirty = true;
  dnote(null);
  dctx.selected = r.value.select;
  dctx.draft = null; dctx.drag = null; // (a dimension half set stood on the sheet as it was)
  drawingRefresh();
  return true;
}
function drawingAct(a: DrawingAction): void { const d = dnow(); if (d) drawingKeep(applyAction(dscene(), d, a, dctx.lines)); }
/** A change that can move things on a sheet the app lays out: laid out again before it is kept. */
function drawingKeepSettled(r: Result<{ drawing: Drawing; select: string | null }>): void {
  drawingKeep(r.ok ? ok({ drawing: settled(dscene(), r.value.drawing, viewKept, viewStamp), select: r.value.select }) : r);
}
/**
 * Another drawing (`in_2716`): it carries what the one open has (the paper, the turn, the projection angle, the scale and the project's boxes of the title block) with no views, and the blocks of the views are open
 * to choose them; with none yet, the default one. No question is asked. `at`: its place among the sheets (a "+" slot); absent: last.
 */
function drawingNew(at?: number): void {
  drawingStage.noteEnd(true);
  const d = dnow();
  const command: Command = d ? sheetFrom(dscene(), d) : emptyDrawingCommand(dscene(), units.system === "in");
  if (command.type !== "addDrawing") return;
  const next = run(state.session, { ...command, ...(at === undefined ? {} : { at }) });
  if (next.message) return say(next.message);
  state = { ...state, session: next };
  dirty = true;
  dctx.id = command.drawing.id; dctx.onSheet = true; dctx.selected = null; dctx.dim = null; dctx.draft = null; dctx.tool = "dimension"; dctx.panel = true; dctx.adding = true;
  drawingRefresh();
  drawingStage.focusName(); // (the new sheet's name is in a box, ready to type, `in_2762`)
}
function drawingEnter(id?: string | null): void {
  if (!dctx.open) {
    dctx.fromApart = state.exploded !== null; // (read before the model is put away)
    // (what was being done in the model is put away, so the sheet starts from a model at rest and none of it shows or answers: an open sketch is left (it is kept), and an operation, a tool, a pick, a list and the ring are
    // put away, one Esc for each layer that holds one, `in_2747`)
    if (state.sketchOn) dispatch({ type: "exitSketch" });
    for (let n = 0; n < 6 && (state.op || state.tool || state.repeat || state.cut || state.picking || state.awaiting || state.menu || state.motion || state.preview || state.sketchOn); n++) dispatch({ type: "escape" });
    dispatch({ type: "escape" });
    if (state.panel) dispatch({ type: "panel", name: state.panel }); // (the model's History list closed: the drawing has its own window)
    ring.hide();
    dctx.open = true;
    dctx.panel = false; // (a sheet opens with the window put away and the sheet centred; the corner icon or the ring brings the window, `in_2759`)
    dctx.selected = null; dctx.dim = null; dctx.repick = null; dctx.tool = "dimension"; dctx.draft = null; dctx.hover = null; dnote(null); // (a click on a line dimensions it: the tool is on from the start, `in_2718`)
    learn.suspend(true); // (the lessons are about the model: not about a sheet)
  }
  if (id) dctx.id = id;
  dctx.onSheet = !!id || drawingsOf(dscene()).length <= 1; // (one sheet is taken hold of at once; of several, all are shown)
  dctx.adding = false;
  drawingDefault();
  drawingRefresh();
  drawingStage.fit(); // (entered: the sheet whole, or the sheets across, in the room the window leaves)
}
/**
 * A sheet with no views opens on the choice of them (`dec_drawings`): with no drawing yet, an empty sheet is made from the defaults, and its window is open with the blocks of the views. A sheet that has views
 * opens with the window put away.
 */
function drawingDefault(): void {
  if (!drawingsOf(dscene()).length) {
    const command = emptyDrawingCommand(dscene(), units.system === "in");
    const next = run(state.session, command);
    if (next.message) { say(next.message); return; }
    state = { ...state, session: next };
    dirty = true;
    if (command.type === "addDrawing") dctx.id = command.drawing.id;
  }
  const d = dnow() ?? drawingsOf(dscene())[0];
  if (d && !d.views.length && dctx.onSheet) { dctx.panel = true; dctx.adding = true; }
}
function drawingLeave(): void {
  if (!dctx.open) return;
  dctx.open = false;
  dctx.token++;
  drawingWait(false);
  ring.hide();
  drawingStage.hide();
  fieldNote.hide();
  drawingBox.update(null);
  learn.suspend(false);
  dirty = true;
}
/** The sheet's ring opened at a place of the page: by a right click (on the view `id`, which is then selected) or by the key of "Open the ring menu", where the pointer is (`in_2739`). */
function drawingRingOpen(x: number, y: number, id: string | null = null): void {
  if (dctx.note) { drawingStage.noteEnd(true); return; }
  if (dctx.draft) { dctx.draft = null; say("cancelled"); drawingRender(); return; } // (a right click in the middle of a dimension or a note puts it away; the ring opens on a plain right click, `in_2733`)
  if (dctx.repick) { dctx.repick = null; say("cancelled"); } // (a right click gives Pick again up)
  if (dctx.tool !== "dimension") { drawingDropTool(); return; } // (a tool in hand is put away by a right click, as in the model; the next right click opens the ring, `in_2741`)
  if (id && dctx.selected !== id) { dctx.selected = id; drawingRender(); }
  const items = drawingRing(dctx.onSheet ? dnow() : null, dctx.selected, dctx.tool, dctx.dim, whyNoExplode(dscene()) === null);
  dctx.why = ringWhy(items);
  ring.show(x, y, items);
}
/** The tool of a sheet that is in hand (`in_2741`): Measure is the tool of rest, on whenever nothing else is; Note is picked from the ring and is put away by a right click, Esc or the cross, which returns to Measure. */
function drawingDropTool(): void {
  if (dctx.tool === "dimension") return;
  drawingStage.noteEnd(true); dctx.tool = "dimension"; dctx.noteOnce = false; dctx.draft = null; dctx.note = null; dctx.hover = null; dctx.dim = null;
  say("tool put away: measuring again");
  drawingRender();
}
/** What the operation bar shows for a sheet: the icon of the tool in hand (Measure at rest, with no cross). */
const drawingToolFrame = () => (dctx.tool === "scale" ? { kind: "scale", label: "Scale", made: 0, drawing: false, done: false } : dctx.tool === "note" ? { kind: "note", label: "Note", made: 0, drawing: !!dctx.note, done: false } : { kind: "tape", label: "Measure", made: 0, drawing: !!dctx.draft, done: false, rest: true });
/** The Scale tool (`in_2768`): the view's scale for a drag of this factor (the distance of the pointer from the view's middle, over what it was when taken), rounded to three figures; or typed in the bubble ("1:2", "2:1", a number). */
const scaleOfDrag = (id: string, factor: number): number => { const v = dnow()?.views.find((x) => x.id === id); return v ? Number((v.scale * Math.min(20, Math.max(0.05, factor))).toPrecision(3)) : 1; };
function drawingScaleTyped(id: string, text: string): void {
  const s = parseScale(text);
  if (s === null) { say(`${text.trim() || "nothing"} is not a scale: type 1:2, 2:1 or a number above 0`); drawingRender(); return; }
  drawingAct({ kind: "scale", view: id, scale: s });
}
/** One bubble of the drawing's ring. */
function drawingRingChoice(id: string): void {
  const d = dnow();
  const c = ringChoice(id, d, dctx.selected, dctx.dim);
  if (!c) return;
  if (c.kind === "repick") { // (Pick again on a lost dimension: the next picks are its new ones; not on views older than the model, whose lines would be kept)
    if (dctx.stale) { say("The model has changed"); return; }
    dctx.tool = "dimension"; dctx.repick = c.id; dctx.draft = null; dctx.note = null; dctx.hover = null; say("click a line, a curve or a corner of a view"); drawingRender();
  }
  else if (c.kind === "action") drawingAct(c.action);
  else if (c.kind === "tool") { dctx.noteOnce = false; dctx.tool = c.tool === "note" && dctx.tool !== "note" ? "note" : c.tool === "scale" ? "scale" : "dimension"; dctx.draft = null; dctx.note = null; dctx.hover = null; dctx.dim = null; say(dctx.tool === "dimension" ? "measuring: click a line, a curve or (Shift) a corner" : dctx.tool === "scale" ? "scale: drag a view bigger or smaller, or type the number in its bubble (a right click puts it away)" : "note: click what it points at (a right click puts it away)"); drawingRender(); }
  else if (c.what === "pages") drawingOpenSheet(null); // (all the sheets, scrolled through)
  else if (c.what === "sheet") { if (!d) { say("there is no sheet yet: New drawing makes one"); return; } dctx.panel = true; drawingRender(); } // (the same window, at the open sheet's own settings)
  else if (c.what === "panel") { dctx.panel = !dctx.panel; drawingRender(); }
  else if (c.what === "explode") drawingExplode(dctx.selected);
  else if (c.what === "views") { dctx.panel = true; dctx.adding = true; drawingRender(); }
  else if (c.what === "update") drawingUpdate();
  else if (c.what === "new") drawingNew();
  else if (c.what === "zoom") drawingStage.fit();
  else if (c.what === "close") drawingLeave();
}
/** The views made again from the model as it is now: what was kept of the kernel's answers is forgotten. (They follow the model by themselves as it changes; this is for when one looks out of date.) */
function drawingUpdate(): void {
  const d = dnow(), now = d?.views.some((v) => v.apart) ? apart3d() : {};
  if (d && !dctx.stale && apartChanged(d, now)) { drawingKeepSettled(ok({ drawing: retaken(d, now), select: dctx.selected })); return; }
  viewKept.clear(); viewStamp.graph = ""; drawingRefresh(); say("the views are made again from the model as it is now");
}
function drawingDelete(id: string): void {
  const next = run(state.session, { type: "deleteDrawing", id });
  if (next.message) return say(next.message);
  state = { ...state, session: next };
  dirty = true;
  if (dctx.id === id) { dctx.id = null; dctx.selected = null; dctx.adding = false; }
  drawingRefresh();
}
/** A note begun by a double click is one note: the measure tool is back after it. */
const drawingNoteDone = (): void => { if (dctx.noteOnce) { dctx.noteOnce = false; dctx.tool = "dimension"; } };
const fieldNote = createFieldNote(document.getElementById("bottombar")!);
const sheetScroll = createScroll(settings.input); // (the sheet reads the wheel as the model's view does: two fingers pan, a notch or a pinch zooms)
const drawingStage = createDrawingStage(document.body, {
  openSheet: (id) => { if (!id) dctx.panel = false; drawingOpenSheet(id); }, // (a click out in space closes the window too)
  insertSheet: (at) => drawingNew(at),
  moveSheet: (id, to) => drawingMoveSheet(id, to),
  renameSheet: (name) => { const d = dnow(); if (d && name.trim()) drawingKeep(panelChange(dscene(), d, dctx.selected, "name", name, dctx.lines)); else drawingRender(); },
  scroll: (e) => { const i = sheetScroll.wheel(e, e.mods.alt)[0]; return i?.type === "pan" ? { pan: [i.dx, i.dy] } : i?.type === "zoom" ? { zoom: i.factor } : {}; },
  select: (id) => { dctx.selected = id; if (id) dctx.dim = null; drawingRender(); },
  slide: (id, by) => drawingAct({ kind: "slide", view: id, by }),
  move: (id, dx, dy) => { const d = dnow(); const v = d?.views.find((x) => x.id === id); if (d && v) drawingAct({ kind: "move", view: id, at: [v.at[0] + dx, v.at[1] + dy] }); else drawingRender(); },
  menu: (x, y, id) => drawingRingOpen(x, y, id),
  tool: (p, shift, dim, double) => {
    const d = dnow();
    if (!d || !dctx.tool || dctx.tool === "scale") return false; // (the Scale tool works on the views, in the stage)
    const repick = dctx.repick !== null && dctx.repick === dctx.dim && dctx.tool === "dimension" ? dctx.repick : null;
    if (dim && !dctx.draft && !dctx.note && !repick) return false; // (a dimension or a note that is already on the sheet is taken hold of, not measured again; while one is picked again, its red marks are in nobody's way)
    const toNote = !repick && double && dctx.tool === "dimension" && !dim && !!pickAt(d, dctx.lines, p, true, sheetReach()); // (a double click on a line, a curve or a corner writes a note there instead)
    if (toNote) { dctx.draft = null; dctx.tool = "note"; dctx.noteOnce = true; }
    if (dctx.tool === "note") { // (a note: the click on what it points at places it, and its words are typed where they stand, `in_2721`)
      const t = noteTarget(d, dctx.lines, p, sheetReach()); if (!t) return false;
      const [W, H] = sheetMm(d), at: [number, number] = [p[0] + (p[0] < W - 60 ? 10 : -10), p[1] + (p[1] < H - 25 ? 8 : -8)];
      const held = viewPoint(d, dctx.lines, t.view, at); if (!held) return false;
      dctx.note = { ...t, at: held, text: "" }; dctx.cursor = p; dctx.hover = null;
      drawingStage.noteEdit({ at, right: at[0] >= p[0], size: 3.5 * inkOf(d).text, initial: "", onText: (v) => { if (dctx.note) { dctx.note.text = v; drawingRender(); } }, done: drawingNoteTyped });
      say("type the note; shift click adds an arrow, click elsewhere to finish");
      drawingRender();
      return toNote ? "note" : true;
    }
    if (!dctx.draft && !pickAt(d, dctx.lines, p, true, sheetReach())) return false; // (not on a line, a curve or a corner: the click is for the view, a drag or the paper)
    const r = dimClick(d, dctx.lines, dctx.draft, p, shift, sheetReach());
    dctx.draft = r.draft; dctx.cursor = p; dctx.hover = null;
    if (r.say) say(r.say);
    if (r.place) {
      dctx.draft = null; dctx.repick = null;
      if (!repick) drawingAct({ kind: "addDim", ...r.place }); else if (dctx.stale) { say("The model has changed"); drawingRender(); } else drawingAct({ kind: "repickDim", id: repick, ...r.place });
      return true;
    }
    drawingRender();
    return true;
  },
  hover: (p, shift) => {
    const d = dnow();
    if (!d || !dctx.tool || dctx.tool === "scale" || !p) return;
    dctx.cursor = p; dctx.shift = shift;
    if (dctx.tool === "note") { // (what a click would note is lit; with the first click made, the note follows the pointer)
      const before = JSON.stringify(dctx.hover?.ref ?? null);
      dctx.hover = pickAt(d, dctx.lines, p, true, sheetReach());
      if (JSON.stringify(dctx.hover?.ref ?? null) !== before) drawingRender();
      return;
    }
    const wantsPick = !dctx.draft || (dctx.draft.picks.length === 1 && dctx.draft.picks[0]!.ref.k !== "curve");
    const was = JSON.stringify(dctx.hover?.ref ?? null);
    dctx.hover = wantsPick ? pickAt(d, dctx.lines, p, true, sheetReach()) : null;
    if (!dctx.draft && JSON.stringify(dctx.hover?.ref ?? null) === was && dctx.shift === shift) return; // (nothing to follow the pointer: drawn again only when what it is over changes)
    drawingRender();
  },
  act: (a) => drawingGridAct(a),
  toggleLink: (id) => { const d = dnow(), f = d ? findCell(gridOf(d), id) : null; if (f) drawingLink(id, !f.cell.shared); },
  gridDrag: (handle, dx, dy, done) => {
    const d = dnow();
    if (!d) return;
    const start = dctx.gridStart ??= gridOf(d), moved = dragGrid(start, borderBox(d), handle, dx, dy);
    if (!done) { dctx.gridDraft = moved; drawingRender(); return; }
    dctx.gridStart = null; dctx.gridDraft = null;
    if (JSON.stringify(moved) === JSON.stringify(start)) { drawingRender(); return; }
    drawingKeep(ok({ drawing: { ...d, grid: moved }, select: dctx.selected }));
  },
  pickDim: (id) => {
    if (dctx.dim === id) return;
    dctx.dim = id; if (id) dctx.selected = null;
    const d = dnow(); if (d && id && dimensionLost(d, id)) say("This dimension lost what it measured. Pick again, or delete it");
    drawingRender();
  },
  dragDim: (id, p, elbow, free) => {
    const s = drawingSnap(id, p, elbow, free);
    dctx.drag = { id, at: s.at, elbow }; dctx.guides = s.guides; drawingRender();
  },
  noteAlso: (p) => {
    const d = dnow(), view = dctx.note?.view ?? d?.notes?.find((x) => x.id === dctx.editing)?.view;
    if (!d || !view) return false;
    const t = noteTarget(d, dctx.lines, p, sheetReach());
    if (!t || t.view !== view) say("the arrows of one note point into one view");
    else if (dctx.note) { dctx.note.more = [...(dctx.note.more ?? []), t.tip]; drawingRender(); }
    else if (dctx.editing) drawingAct({ kind: "addTip", id: dctx.editing, tip: t.tip });
    return true;
  },
  dropDim: (id, at0, elbow, free) => {
    const snapped = drawingSnap(id, at0, elbow, free), p = snapped.at;
    dctx.guides = [];
    if (elbow) { // (the elbow of the leader, kept from where the words stand)
      const d = dnow(), words = d ? dimensionItems(d, dctx.lines).find((i) => i.id === id)?.words : undefined;
      dctx.drag = null;
      if (words) { dctx.dim = id; drawingAct({ kind: "moveBend", id, bend: snapped.home ? null : [p[0] - words[0], p[1] - words[1]] }); } else drawingRender();
      return;
    }
    const d = dnow(), m = d?.dims?.find((x) => x.id === id) ?? d?.notes?.find((x) => x.id === id);
    dctx.drag = null;
    const at = d && m ? viewPoint(d, dctx.lines, m.view, p) : null;
    if (at) { dctx.dim = id; drawingAct({ kind: "moveDim", id, at }); } else drawingRender();
  },
  editMark: (id) => { // (a double click on a note: its words are typed again; emptied, it goes)
    const d = dnow(), n = d?.notes?.find((x) => x.id === id);
    if (!d || !n) return;
    drawingNoteEdit(id);
  },
  field: (id, text) => drawingFieldChange(id, text),
  rename: (view, name) => drawingAct({ kind: "nameView", view, name }),
  press: () => { if (ring.open) ring.hide(); },
  scaling: (id, factor, done) => { const k = scaleOfDrag(id, factor); if (done) drawingAct({ kind: "scale", view: id, scale: k }); return scaleText(k); },
  scaleTyped: (id, text) => drawingScaleTyped(id, text),
});
/** A change of the title block's structure, kept as a step; the cell picked afterwards is the one the change names. */
function drawingGrid(a: GridAction): void {
  const d = dnow();
  if (!d) return;
  const r = gridAct(d, a, null);
  if (!r) { say("that cannot be done to the title block"); return; }
  drawingKeep(ok({ drawing: r.drawing, select: dctx.selected }));
}
/**
 * Undo and Redo (`in_2745`): in the model they step the history as ever; on a sheet they step only the sheets' own steps (a drawing added, changed or deleted, the shared boxes), and stop at the first step that is the model's, saying so,
 * so a sheet never takes back or brings back a change of the model. (The history is one line: the model's steps before the sheet's stay until the model is open again.)
 */
const SHEET_STEPS = new Set<string>(["addDrawing", "setDrawing", "deleteDrawing", "moveDrawing", "shareBlock"]);
function sheetCanStep(): { undo: boolean; redo: boolean } {
  const h = state.session.history;
  const next = h.cursor < h.commands.length ? h.commands[h.cursor] : h.undone?.at(-1)?.c;
  return { undo: h.cursor > 0 && SHEET_STEPS.has(h.commands[h.cursor - 1]!.type), redo: !!next && SHEET_STEPS.has(next.type) };
}
function stepHistory(which: "undo" | "redo"): void {
  if (dctx.open && !sheetCanStep()[which]) { say(which === "undo" ? "nothing more to undo on the sheets: the steps before are the model's (go back to 3D modeling to undo those)" : "nothing more to redo on the sheets"); return; }
  dctx.repick = null;
  dispatch({ type: which });
  if (dctx.open) drawingSceneChanged();
}
/** Where a mark dragged to `p` goes: onto what it lines up with, unless `free` (`operation/drawingsnap.ts`). */
function drawingSnap(id: string, p: [number, number], elbow: boolean, free: boolean): Snapped {
  const d = dnow();
  return d && !free ? snapMark(dimensionItems(d, dctx.lines, { drag: { id, at: p, elbow } }), id, elbow, p, sheetReach()) : { at: p, guides: [] };
}
/** How near the pointer must be to a line or a corner to take it, sheet mm: the same on the screen at every zoom once zoomed in. */
const sheetReach = (): number => Math.min(2.5, (lastDevice === "touch" ? 20 : 8) * drawingStage.mmPerPx());
/** The words typed for a new note: it is set down with them; given up, or left empty, there is no note. */
function drawingNoteTyped(text: string | null): void {
  const n = dctx.note;
  if (!n?.at) return;
  dctx.note = null;
  drawingNoteDone();
  const words = (text ?? "").replace(/\s+$/, "");
  if (words) drawingAct({ kind: "addNote", view: n.view, tip: n.tip, at: n.at, text: words, ...(n.more ? { more: n.more } : {}) }); else drawingRender();
}
/**
 * The words of a note typed into again (`in_2747`): the box opens with the caret at the end of what is there; only the placeholder ("Note") is selected, so the first letters replace it. `typed` is a key already
 * pressed with the note selected: it is the first letter of what is added.
 */
const NOTE_PLACEHOLDER = "Note";
function drawingNoteEdit(id: string, typed = ""): void {
  const d = dnow(), n = d?.notes?.find((x) => x.id === id);
  if (!d || !n) return;
  const words = dimensionItems(d, dctx.lines).find((i) => i.id === id)?.words, tip = sheetPoint(d, dctx.lines, n.view, n.tip);
  if (!words || !tip) return;
  const placeholder = n.text === NOTE_PLACEHOLDER;
  drawingStage.noteEdit({ at: words, right: words[0] >= tip[0], size: 3.5 * inkOf(d).text, initial: typed ? (placeholder ? "" : n.text) + typed : n.text, selectAll: placeholder && !typed, onText: () => {},
    done: (text) => { dctx.editing = null; if (text !== null && text !== n.text) drawingAct({ kind: "setNote", id, text: text.replace(/\s+$/, "") }); else drawingRender(); } });
  dctx.editing = id;
  drawingRender();
}
/** A field linked or unlinked on every sheet (`in_2746`): the cells with its name (white space and case do not count) take it up together, or stop; the strip says which and offers the other. */
function drawingLink(cellId: string, on: boolean): void {
  const d = dnow(), cell = d ? findCell(gridOf(d), cellId)?.cell : null, cmd = d ? linkCommand(d, cellId, on) : null;
  if (!d || !cell || !cmd) return;
  const next = run(state.session, cmd);
  if (next.message) { say(next.message); return; }
  state = { ...state, session: next }; dirty = true; drawingRefresh();
  fieldNote.show(on ? `All sheets with field name "${cell.name}" will update together` : `All sheets with field name "${cell.name}" will update independently`, { label: on ? "Break link" : "Link matching field names", run: () => drawingLink(cellId, !on) });
}
/** A tool of the title block pressed on the sheet (`in_2744`): `trash:id`, `shared:id`, `kind:id`, `addcell:id` (after it), `addrow:index:above|below`. */
function drawingGridAct(act: string): void {
  const d = dnow();
  if (!d) return;
  const [what, a, b] = act.split(":"), g = gridOf(d), f = a ? findCell(g, a) : null;
  if (what === "trash" && a) drawingGrid({ kind: "removeCell", id: a });
  else if (what === "shared" && f) drawingGrid({ kind: "cell", id: a!, patch: { shared: !f.cell.shared } });
  else if (what === "kind" && f) { const order = CELL_KINDS.map((k) => k.kind), next = order[(order.indexOf(f.cell.kind ?? "text") + 1) % order.length]!; drawingGrid({ kind: "cell", id: a!, patch: { kind: next } }); }
  else if (what === "addcell" && a) drawingGrid({ kind: "addCell", after: a });
  else if (what === "addrow") drawingGrid({ kind: "addRow", at: Math.min(Number(a), g.rows.length - 1), where: b === "below" ? "below" : "above" });
}
/** A box of the title block typed in on the sheet, or a row of the panel changed: the company, drawn by, material and revision are the project's (the same on every sheet), the rest the sheet's own. */
function drawingFieldChange(id: string, value: string | boolean): void {
  const d = dnow();
  if (id.startsWith("cell:") && d) { // (a cell of the title block typed on the sheet: the project's on every sheet, else this sheet's)
    const cellId = id.slice(5), cell = findCell(gridOf(d), cellId)?.cell, text = String(value);
    const cmd = cellValueCommand(d, cellId, text);
    if (!cmd || !cell) return;
    const next = run(state.session, cmd);
    if (next.message) { say(next.message); return; }
    state = { ...state, session: next }; dirty = true; drawingRefresh();
    const shown = text ? `"${text}"` : t("empty"), called = cellName(cell.name);
    if (cell.shared) { // (a linked field: every sheet with the name took it; the link icon flashes and the strip offers to break the link, `in_2746`)
      dctx.flash = fieldKey(cell.name); drawingRender(); setTimeout(() => { dctx.flash = ""; }, 1600);
      fieldNote.show(`Field "${called}" on all ${sheetsWithField(drawingsOf(dscene()), cell.name)} sheets updated to ${shown}`, { label: "Break link", run: () => drawingLink(cellId, false) });
    } else fieldNote.show(`Field "${called}" updated to ${shown} in this cell only`, { label: "Link matching field names", run: () => drawingLink(cellId, true) });
    return;
  }
  if (id.startsWith("name:") && d) { const was = findCell(gridOf(d), id.slice(5))?.cell.name; if (was !== undefined && String(value).trim() === cellName(was)) return; /* (the app's own name as it is said: not a new name) */ drawingGrid({ kind: "cell", id: id.slice(5), patch: { name: String(value).trim() || "Field" } }); const nm = String(value).trim(); if (nm && sheetsWithField(drawingsOf(dscene()), nm) > 1) fieldNote.show(`Field renamed to "${nm}": other sheets have a field of that name`, { label: "Link matching field names", run: () => drawingLink(id.slice(5), true) }); return; } // (the name of a cell clicked on the sheet)
  if (d) drawingKeepSettled(panelChange(dscene(), d, dctx.selected, id, value, dctx.lines));
}
const drawingBox = createDrawingBox(document.body, {
  change: (id, value) => {
    drawingFieldChange(id, value);
  },
  button: (id) => {
    const d = dnow();
    if (id === "new") { drawingNew(); return; }
    if (id === "deletesheet") { if (d) drawingDelete(d.id); return; }
    if (id === "addview") { dctx.adding = !dctx.adding; drawingRender(); return; }
    if (d && id.startsWith("view:")) { drawingKeepSettled(applyAction(dscene(), d, { kind: "toggleView", dir: id.slice(5) as ViewDir, from: dctx.selected, ...(dctx.fromApart ? { apart: apart3d() } : {}) }, dctx.lines)); return; }
    if (id.startsWith("explodeview:")) { drawingExplode(id.slice(12)); return; }
    if (d && id.startsWith("deleteview:")) drawingAct({ kind: "deleteView", view: id.slice(11) });
  },
  pick: (id) => { dctx.selected = id; drawingRender(); },
  say,
  close: () => { dctx.panel = false; drawingRender(); }, // (the panel is put away: the drawing stays open, and the ring or the ⋯ list's row brings it back)
});
// THE KEYS WHILE A SHEET IS ON (`dec_drawings`, `in_2737`, `in_2739`): one system with the model's. A key is found in the keymap of the Settings page (and Esc always), and `interaction/sheetkeys.ts` says what its
// action comes to on a sheet: the sheet's own (Esc puts away a tool, then the selection; Undo, Redo; Delete takes the dimension or the view selected away; Dimension is Measure; Zoom to fit fits the sheet; the
// ring's key opens the sheet's ring), a tool of the sheet's ring or a row of the ⋯ list run as that item is (Save, Open, Browse files, Settings, Back up all projects, 3D modeling: `runFromKey`), or, for an
// action of the 3D model, its name and that it is for the model, said in the bar (and the browser's own doing for the key is prevented, as for every key that is an action). The model's own key listener never
// sees a key pressed on a sheet, the keys of a list that is open over it included: those are worked here (below).
// A window that has the keys to itself (a question, Save, the Settings page, Add views) is left alone: a key pressed there does nothing here. A box being typed in (the title block, a note, a dimension's
// number, the Drawings window) keeps its keys too.
const drawingKeys = (e: KeyboardEvent): void => {
  if (!dctx.open || sheetKeysStandDown({ dialog: dialog.isOpen, save: fileBox.isOpen, settings: settingsPage.isOpen })) return;
  const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement;
  const a = typing ? null : keyAction(e.key, { shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey }, settings.input.keys, e.code);
  if (ring.open || menu.open) {
    // (the ring or the ⋯ list is open over the sheet: the arrows, Enter and Esc are its own and work it here, as the page's keys work it in the model (`listKeyPlan`). They are not passed on: the model's keys
    // gave the ⋯ list only Up, Down and Enter on a lit row, and the rest (Left, Right, Tab, Enter with no row lit, Esc in a list under the first) acted on the model behind the sheet. Any other key that is an
    // action closes the list and is the sheet's, as a key closes it in the model; it never reaches the model either, where it began a tool, `in_2739`)
    if (typing) return;
    if (isListKey(e.key)) {
      e.preventDefault(); e.stopPropagation();
      if (e.type !== "keydown") return;
      const which = menu.open ? "menu" : "ring";
      const plan = listKeyPlan(e.key, which);
      if (plan.kind === "close") closeMenus();
      else if (which === "menu") { if (plan.kind === "step") menu.step(plan.dir); else if (plan.kind === "choose") menu.pickLit(); } // (Enter with no row lit: nothing, the list stays)
      else {
        const named = (): void => { const n = ring.open ? ring.lit() : null; if (n) say(n); }; // (the lit bubble's name in the bar: a keyboard has no hover, `in_2689`)
        if (plan.kind === "step") { ring.step(plan.dir); named(); }
        else if (plan.kind === "choose") { const lv = ring.level(); if (!ring.pickSelected()) ring.hide(); else if (ring.open && ring.level() !== lv) named(); }
      }
      dirty = true;
      return;
    }
    if (e.type !== "keydown" || !a) { e.stopPropagation(); return; }
    const ringWas = ring.open;
    closeMenus();
    dirty = true;
    if (a === "ring" && ringWas) { e.preventDefault(); e.stopPropagation(); return; } // (the ring's key with the ring open closes it, as in the model)
  }
  if (e.type === "keydown" && !typing) {
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    const note = dctx.dim ? dnow()?.notes?.find((x) => x.id === dctx.dim) : null;
    if (note && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { stop(); drawingNoteEdit(note.id, e.key); return; } // (a note selected takes the typing, whatever key it is, `in_2747`)
    const plan = sheetKeyPlan(e.key === "Escape" ? "cancel" : a);
    if (plan?.kind === "say") { stop(); say(plan.text); return; } // (a key of the 3D model: it does nothing on a sheet, and says so. The browser's own doing is prevented too: the model's keys, which prevent Ctrl+A, Ctrl+D, Ctrl+G and Ctrl with a digit, `platform/dom-input.ts`, never see this press, and Ctrl+D said "this is for the 3D model" and opened the bookmark window)
    if (plan?.kind === "run") { stop(); runFromKey(plan.id); return; } // (a tool of the sheet's ring, or a row of the ⋯ list: as that item is, dimmed with its reason said, `in_2705`)
    if (plan?.kind === "own") {
      stop();
      if (plan.what === "cancel") { if (dctx.note) drawingStage.noteEnd(false); else if (dctx.draft) { dctx.draft = null; drawingRender(); } else if (dctx.tool !== "dimension") drawingDropTool(); else if (dctx.dim) { dctx.dim = null; drawingRender(); } else if (dctx.selected) { dctx.selected = null; drawingRender(); } else if (dctx.onSheet) drawingOpenSheet(null); }
      else if (plan.what === "measure") runFromKey("drawing:dimension"); // (D is dimension in the sketch too, `in_2702`; with no view on the sheet it says so)
      else if (plan.what === "undo" || plan.what === "redo") stepHistory(plan.what);
      else if (plan.what === "delete") { if (dctx.dim) { drawingAct({ kind: "deleteDim", id: dctx.dim }); dctx.dim = null; } else if (dctx.selected) drawingAct({ kind: "deleteView", view: dctx.selected }); }
      else if (plan.what === "fit") drawingStage.fit();
      else if (plan.what === "ring") drawingRingOpen(pointerAt[0], pointerAt[1]);
      else if (plan.what === "save") void exportDialogFlow(); // (Save… on a sheet offers what a drawing is made into, `dec_contexts`)
      else void importDialogFlow(); // (Browse files…, Ctrl+O at first: straight to a file, as in the model, `in_2739`)
      return;
    }
  }
  if (e.key === "Shift" && dctx.tool && dctx.shift !== (e.type === "keydown")) { dctx.shift = e.type === "keydown"; drawingRender(); } // (Shift shows the corners)
  if (!typing) e.stopPropagation();
};
window.addEventListener("keydown", drawingKeys, true);
window.addEventListener("keyup", drawingKeys, true);
/** Path repeat (`dec_path_repeat`, `in_843`): the figure and the lines of the path selected, a dialog for the rules (with a picture of where the copies stand), and the repeat made (or the rules of the one selected changed). */
async function pathRepeatFlow() {
  const t = pathRepeatTarget(state.session);
  if (!t.ok) return say(t.error);
  const target = t.value;
  const answers = await dialog.open((v) => pathRepeatDialog(state.session, target, v as unknown as ReturnType<typeof pathRepeatStart>), pathRepeatValuesFor(target) as unknown as Values);
  if (!answers) return;
  const c = pathRepeatCommand(state.session, target, answers as unknown as ReturnType<typeof pathRepeatStart>);
  if (!c.ok) return say(c.error);
  const next = run(state.session, c.value);
  if (next.message) return say(next.message);
  state = { ...state, session: next };
  dirty = true;
  say(target.edit || target.body?.step ? "path repeat changed" : "path repeat made");
}
/**
 * Fastener Holes in the model view (`dec_parts_tool`, `in_879` to `in_881`): the tool is a panel of settings that stands beside the view, the selection is the click (the face, and with Shift the corners, circles and lines that place the
 * holes), and what would be cut is drawn over the model as the settings change. Cut makes the holes (one undo) and the tool stays on; Close, or Esc, leaves it.
 */
let hardware: { values: ReceiverValues } | null = null;
let holesKey = "";
let holesNow: { bar: HolePanelView; view: ToolpathView | null } | null = null;
let holesPlan: ReceiverPlan | null = null; // (the holes the pointer can pick up and move, `in_965`)
let holesPicked: number | null = null; // (the number in the row of the hole last picked: Delete takes it out, `in_1013`)
let holesDrag: { index: number; row: number; /** it is the one fastener placed by a click, not a hole of a row */ one: boolean } | null = null; // (the hole picked up and the line it is meant to be on, `in_1012`)
let holesMovesFor = ""; // (the selection the moved holes belong to)
let holesSurface: Ref | null = null; // (the face the one fastener placed by a click stands on, `in_2704`)
let holesTap: Extract<RawInput, { id: number }> | null = null; // (one fastener: a press on the face that is a click to place it until the pointer moves away, when it is given back as the beginning of a drag of the view)
let holesTapGone = 0; // (how far that press has moved by the mouse's own movement: with the pointer held at the middle of the screen, game mode, the place never changes and only this says it moved)
let holesSnapWhat = ""; // (the snap the one fastener is drawn to while it is dragged, in words)
/** The values with what belongs to another selection let go: the holes moved and taken out by hand, and the one fastener's place (`at`: where it is put now, if anywhere), the lines it is measured from and its snap. */
function holesLetGo(v: ReceiverValues, at?: Vec3): ReceiverValues {
  const next: ReceiverValues = { ...v, moved: {}, removed: [] };
  delete next.at; delete next.from; delete next.snapLine;
  return at ? { ...next, at } : next;
}
let lastHolesScene: ReturnType<typeof scene> | null = null;
/** the steps of the Cut the Fastener tool was opened on again (its hole's icon): Cut takes them out and makes it anew, as one step of undo */
let holesReplacing: string[] | null = null;
/** A fastener hole's icon, or the offer after a cut (`dec_fastener_holes_special`): the tool again on that cut, or the cut made again with its fasteners in. */
function fastenerAction(id: string, part?: Ref): void {
  const sc = scene(state.session);
  const [, what, asked] = id.split(":");
  const step = asked ?? (part ? holeOfFace(sc, part)?.step : undefined);
  if (!step) return say("select the inside of a fastener hole");
  const { mates, record } = cutOfStep(sc, step);
  if (!record) return say("this cut was made before its settings were kept: delete it in History and cut it again");
  const face = faceOfRecord(sc, record);
  if (!face) return say("the face these holes were cut into cannot be found");
  const selected = [face, ...record.sel.filter((r) => r !== face && sc.parts[r] !== undefined && sc.parts[r]!.kind !== "plane")];
  const session = { ...state.session, click: { ...state.session.click, selection: selected, spot: "" as const } };
  if (what === "edit") {
    holesClose();
    state = { ...state, session, screwOffer: null };
    holesOpen();
    if (!hardware) return;
    hardware = { values: { ...record.v } };
    holesReplacing = mates;
    holesMovesFor = selection(session).join(",");
    holesSurface = receiverSurface(session);
    holesPicked = null;
    dirty = true;
    return say("change what you like and press Cut: the old holes are taken out then");
  }
  const put = withFasteners(sc, mates, record);
  if (!put.ok) return say(put.why);
  const r = cutReceiver(session, put.v, { before: cutGone(sc, mates), mates });
  if (!r.ok) return say(r.error);
  state = { ...state, session: r.value, screwOffer: null };
  dirty = true;
  say("fasteners put in the holes");
}
const holeBar = createHolePanel(document.body, {
  change(v) {
    if (!hardware) return;
    const before = hardware.values as unknown as Record<string, unknown>;
    const rowKeys = ["by", "value", "ends", "corners", "offset", "shift", "rows", "rowCount", "rowGap"]; // (what makes the row: a hole moved by hand is kept only while it stays)
    const changed = rowKeys.some((k) => k in v && (v as unknown as Record<string, unknown>)[k] !== before[k]);
    const oneChanged = v.one !== (before.one ?? "no"); // (rows to one fastener or back: what was placed and moved by hand belongs to the other)
    hardware = { values: { ...(oneChanged ? holesLetGo(hardware.values, hardware.values.at) : hardware.values), ...v, ...(changed ? { moved: {}, removed: [] } : {}) } };
    if (changed || oneChanged) holesPicked = null;
    holesKey = ""; dirty = true;
  },
  commit() { holesCut(); },
  close() { holesClose(); },
  points() { holesPoints(); },
  moveBy(along, across) { // the hole picked moved by typed distances from where the rules put it (`in_1051`)
    if (!hardware || !holesPlan || holesPicked === null) return;
    const pos = holesPlan.index.indexOf(holesPicked);
    const [a, c] = [along.trim() === "" ? 0 : typedLength(along), across.trim() === "" ? 0 : typedLength(across)];
    if (pos < 0 || a === null || c === null) return;
    const t = movedTarget(holesPlan, pos, a, c);
    if (t) { hardware = { values: { ...hardware.values, moved: { ...(hardware.values.moved ?? {}), [holesPicked]: t } } }; holesKey = ""; dirty = true; }
  },
  standard() { // the standard's numbers again in every box of the hole's own (`in_2704`: a typed number is kept until this is asked for)
    if (!hardware) return;
    hardware = { values: { ...hardware.values, ...standardHole() } };
    holesKey = ""; dirty = true;
  },
  oneBy(i, text) { // the one fastener stands as far as typed from the line its distance is measured from, its other distance kept
    const d = holesPlan?.one?.dims[i];
    if (!d) return;
    const n = d.unit === "deg" ? typedNumber(text.replace("°", "")) : typedLength(text);
    if (n !== null) holesSetOne(i, n);
  },
  putBack() {
    if (!hardware || holesPicked === null) return;
    const moved = { ...(hardware.values.moved ?? {}) };
    delete moved[holesPicked];
    hardware = { values: { ...hardware.values, moved } };
    holesKey = ""; dirty = true;
  },
});
function holesOpen(): void {
  if (hardware) return;
  if (state.exploded !== null) return say(EXPLODED_SAYS); // (the bodies are not where they are drawn: no hole is placed by picking at them, `dec_feature_assembly_aids`)
  dropInsert("the Fastener tool was opened");
  hardware = { values: receiverStart() };
  holesKey = "";
  holesPlan = null; holesDrag = null;
  dirty = true;
}
function holesClose(): void { holesReplacing = null; hardware = null; holesPlan = null; holesDrag = null; holesTap = null; holesSnapWhat = ""; holesKey = ""; holesNow = null; holeBar.update(null); dirty = true; }
/** What the selection says for the holes: a line (or lines) selected: along them; a face: along its outline moved in by the inset; corners or circles picked: at them; nothing usable yet: say what to select. */
function holesValues(): { values: ReceiverValues; mode: HolePanelView["mode"] } {
  const ctx = receiverContext(state.session);
  const v = hardware!.values.kind === "tapped" || hardware!.values.kind === "nutPocket" || hardware!.values.kind === "drillTap" ? { ...hardware!.values, far: "none" } : hardware!.values; // (a nut on the far side goes with a hole right through)
  if (!ctx) return { values: v, mode: "none" };
  if (ctx.places) return { values: { ...v, place: "picked" }, mode: "picked" };
  if (ctx.lines) return { values: { ...v, place: "lines", corners: "ignore" }, mode: "line" }; // (a line has no corners to keep: its ends are its ends)
  if (v.one === "yes") return { values: { ...v, place: "single" }, mode: "one" }; // (one fastener where the face was clicked, `in_2704`)
  // a face: the lines its edges give (`in_958`): the edges stepped in, or one edge stepped in (an edge selected with the face, else the longest), or that edge stepped in to the middle of the face
  const rows = v.rows === "edge" || v.rows === "midline" || v.rows === "outline" ? v.rows : ctx.edges ? "edge" : "auto";
  return { values: { ...v, place: rows, ...(v.by === "count" && v.corners === "inward" ? { corners: "each" } : {}) }, mode: "face" }; // (counting the holes with a hole at every corner: the corners are some of the count; working in from the corners needs a distance)
}
/** Points at the holes, selected with the face, so that the move tools can place them exactly (`in_980`). */
function holesPoints(): void {
  if (!hardware) return;
  const { values } = holesValues();
  const r = makeHolePoints(state.session, values);
  if (!r.ok) return say(r.error);
  state = { ...state, session: r.value };
  holesKey = "";
  dirty = true;
  say("points made at the holes: move them and the holes follow");
}
/** The bubble of the distance the hole picked is moved by hand from where the rules put it, like the one on a diameter (`in_1075`): its number can be typed over, and the hole then stands that far from its origin in the way it was moved. */
function holeNotes(): Annotation[] {
  if (hardware && holesPlan?.one) { // the one fastener's two distances, each with its line: a number typed over moves it (`in_2704`)
    return holesPlan.one.dims.map((d, i): Annotation => {
      const [a, b] = [d.line[0] ?? holesPlan!.spots[0]!.centre, d.line.at(-1) ?? holesPlan!.spots[0]!.centre];
      const mid = d.line.length > 2 ? d.line[Math.floor(d.line.length / 2)]! : ([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] as Vec3);
      return { id: `hole:one${i}`, relationId: null, kind: "tape", label: d.label, at: mid, value: d.value, unit: d.unit, locked: false, editable: true, readOnly: false, broken: false, open: false, measureId: `hole:one${i}`, tag: d.tag, others: [], lines: d.line.length > 1 ? [d.line] : [] };
    });
  }
  if (!hardware || !holesPlan || holesPicked === null) return [];
  const pos = holesPlan.index.indexOf(holesPicked);
  const [b, c] = [holesPlan.base[pos], holesPlan.spots[pos]?.centre];
  if (pos < 0 || !b || !c) return [];
  const d = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
  if (d < 1e-6) return [];
  return [{ id: "hole:moved", relationId: null, kind: "tape", label: "distance moved by hand", at: [(b[0] + c[0]) / 2, (b[1] + c[1]) / 2, (b[2] + c[2]) / 2], value: d, unit: "mm", locked: false, editable: true, readOnly: false, broken: false, open: false, measureId: "hole:moved", tag: "moved", others: [], lines: [] }];
}
function holesSetDistance(d: number): void {
  if (!hardware || !holesPlan || holesPicked === null || !(d > 0)) return;
  const pos = holesPlan.index.indexOf(holesPicked);
  const [b, c] = [holesPlan.base[pos], holesPlan.spots[pos]?.centre];
  if (pos < 0 || !b || !c) return;
  const now = Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]);
  if (now < 1e-9) return; // (not moved: no way to go in)
  const t: Vec3 = [b[0] + ((c[0] - b[0]) / now) * d, b[1] + ((c[1] - b[1]) / now) * d, b[2] + ((c[2] - b[2]) / now) * d];
  hardware = { values: { ...hardware.values, moved: { ...(hardware.values.moved ?? {}), [holesPicked]: t } } };
  holesKey = ""; dirty = true;
}
/** The one fastener stands `value` (mm, or degrees round a round face) from the line its distance `i` is measured from; the lines stay the ones it has. */
function holesSetOne(i: number, value: number): void {
  if (!hardware || !holesPlan?.one) return;
  const t = oneMoveTo(state.session, holesValues().values, i, value);
  if (!t) return;
  hardware = { values: { ...hardware.values, at: t, ...(holesPlan.one.from.length ? { from: holesPlan.one.from } : {}) } };
  holesKey = ""; dirty = true;
}
function holesCut(): void {
  if (!hardware) return;
  const { values } = holesValues();
  const places = placesPicked(state.session);
  const replacing = holesReplacing ? { before: cutGone(scene(state.session), holesReplacing), mates: holesReplacing } : undefined;
  const r = cutReceiver(state.session, values, replacing);
  if (!r.ok) return say(r.error);
  const last = [...scene(r.value).steps].reverse().find((x) => x.params.hole !== undefined);
  const nuts = !screwFor(values.kind as ReceiverKind);
  state = { ...state, session: r.value, screwOffer: values.insert !== "screw" && last ? { step: last.id, at: r.value.history.cursor, label: nuts ? "Put nuts in" : "Put screws in" } : null };
  holesReplacing = null;
  holesKey = "";
  dirty = true;
  const hole = receiverLabel(values.kind as ReceiverKind, values.size as FastenerSize);
  say(places > 1 ? [`cut at ${places} places`, hole].join(": ") : `cut: ${hole}`);
}
/** The bar and the preview for the selection and the numbers as they are, made again only when one of them changes. */
function holesOptions(): { bar: HolePanelView; view: ToolpathView | null } {
  const session = state.session;
  const sc = scene(session);
  const key = `${selection(session).join(",")}|${JSON.stringify(hardware?.values)}|${holesPicked}`;
  if (holesNow && key === holesKey && lastHolesScene === sc) return holesNow;
  const sel = selection(session).join(",");
  if (hardware && holesMovesFor !== sel) { // another selection: the holes moved by hand are let go
    holesMovesFor = sel; holesPicked = null;
    // the one fastener (`in_2704`): the click that selected the face is where it goes; an edge added to the same face (to measure from) leaves it where it is; another face begins again
    const surf = receiverSurface(session);
    const at = surf && state.grab?.ref === surf ? state.grab.point : surf && surf === holesSurface ? hardware.values.at : undefined;
    holesSurface = surf;
    if (Object.keys(hardware.values.moved ?? {}).length || (hardware.values.removed ?? []).length || hardware.values.at || at || hardware.values.from) hardware = { values: holesLetGo(hardware.values, hardware.values.one === "yes" ? at : undefined) };
  }
  const { values, mode } = holesValues();
  const plan = mode === "none" ? null : receiverPlan(session, { ...values, ...(hardware ? { moved: hardware.values.moved, removed: hardware.values.removed } : {}) }, holesReplacing ?? []);
  holesPlan = plan?.ok ? plan.value : null;
  if (hardware && plan?.ok && plan.value.one && plan.value.one.from.length && !hardware.values.from) hardware = { values: { ...hardware.values, from: plan.value.one.from } }; // (the lines its distances are measured from are chosen when it is placed, and kept while it is moved)
  const problem = mode !== "none" && plan && !plan.ok ? plan.error : null; // (nothing selected is not an error: it is said in the plain line below)
  const none = hardware?.values.one === "yes" ? "Click a face of a body where the fastener goes." : receiverContext(session)?.curved ? "Select a line drawn across the round face, or corners and circles on it, for the next holes." : "Select a flat face of a body (or a line drawn on one) for the next holes.";
  const note = mode === "none" ? none : plan?.ok ? `${plan.value.places.length === 1 ? "1 hole" : `${plan.value.places.length} holes`}${plan.value.spacing !== null ? `, ${lengthWithUnit(plan.value.spacing)} apart` : ""}${plan.value.auto ? `. Automatic: ${plan.value.auto}` : plan.value.insetUsed !== undefined ? `. The inset is cut down to ${lengthSetWithUnit(plan.value.insetUsed)}: the face is too small for ${values.offset} ${unitName("mm")}` : ""}${plan.value.one?.outside ? ". It stands off the face: nothing may be cut there" : ""}${plan.value.one?.held ? `. Held ${plan.value.one.held}` : ""}${plan.value.one && holesSnapWhat ? `. Snapped ${holesSnapWhat}` : ""}${plan.value.depthNote ? `. Depth: ${plan.value.depthNote}` : ""}${plan.value.insert?.screw ? `${plan.value.insert.screw.length > plan.value.insert.screw.room + 1e-9 ? `. Screw ${values.size} x ${lengthWithUnit(plan.value.insert.screw.length)}: the shortest standard length that reaches through the ${roughLength(plan.value.insert.screw.room)} the hole has` : `. Screw ${values.size} x ${lengthWithUnit(plan.value.insert.screw.length)}: the longest standard length that fits the ${roughLength(plan.value.insert.screw.room)} the hole has`}` : ""}` : "";
  const v = hardware!.values;
  let pickedInfo: HolePanelView["picked"];
  if (plan?.ok && holesPicked !== null) { // the hole picked up: how far it is moved from where the rules put it
    const pos = plan.value.index.indexOf(holesPicked);
    const mv = pos >= 0 ? movedBy(plan.value, pos) : null;
    if (mv) { const r2 = (x: number): string => lengthTypedText(x); /* (the two boxes are read back as lengths, `moveBy`: all their figures, so an untouched one is not rounded) */ pickedInfo = { number: holesPicked, along: r2(mv.along), across: r2(mv.across), moved: Math.hypot(mv.along, mv.across) > 1e-6 }; }
  }
  holesNow = {
    bar: { ...(pickedInfo ? { picked: pickedInfo } : {}), kinds: receiverKinds(), sizes: receiverSizes(), values: { kind: v.kind, size: v.size, by: v.by ?? "distance", value: v.value ?? lengthTypedText(30), ends: v.ends ?? "fit", corners: v.corners ?? "each", offset: v.offset ?? lengthTypedText(10), shift: v.shift ?? "0", depth: v.depth, far: v.far ?? "none", rows: v.rows ?? "auto", rowCount: v.rowCount ?? "1", rowGap: v.rowGap ?? lengthTypedText(8), washer: v.washer ?? "none", drill: v.drill ?? "", insert: v.insert ?? "none", length: v.length ?? "", fit: v.fit, one: v.one === "yes" ? "yes" : "no", holeDia: v.holeDia ?? "", tapDia: v.tapDia ?? "", threadDia: v.threadDia ?? "", pitch: v.pitch ?? "", boreDia: v.boreDia ?? "", boreDepth: v.boreDepth ?? "", sinkDia: v.sinkDia ?? "", sinkAngle: v.sinkAngle ?? "", engagement: v.engagement ?? "" }, fits: fitChoices(v.size), standard: standardHoleText(v), ownNote: ownNote(v), hasOwn: hasOwn(v), ...(plan?.ok && plan.value.one ? { one: plan.value.one.dims.map((d) => ({ label: d.label, hint: d.hint, value: d.unit === "deg" ? String(Math.round(d.value * 100) / 100) : lengthBoxText(d.value), unit: d.unit === "deg" ? "°" : unitName("mm") })) } : {}), mode, round: !!receiverContext(session)?.curved, ...(plan?.ok ? { reach: { body: plan.value.reach, stack: plan.value.stops?.every((x) => x) ? plan.value.reach : plan.value.stack } } : {}), note, problem },
    view: plan?.ok ? holesView(plan.value, holesPicked !== null ? plan.value.index.indexOf(holesPicked) : -1) : null,
  };
  holesKey = key;
  lastHolesScene = sc;
  return holesNow;
}
document.addEventListener("contextmenu", (e) => { if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) e.preventDefault(); }); // (no browser menu over the page's own chrome; text boxes keep theirs)
// Enter cuts and Esc leaves while the bar is open (before the page's own keys: Esc would clear the selection)
window.addEventListener("keydown", (e) => {
  if (!hardware || asking()) return;
  const typing = e.target instanceof HTMLInputElement && !holeBar.contains(e.target);
  if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); holesClose(); }
  else if (e.key === "Enter" && !typing) { e.preventDefault(); e.stopPropagation(); holesCut(); }
  else if ((e.key === "Delete" || e.key === "Backspace") && !typing && holesPicked !== null) { // the hole picked is taken out of the row (not a part of the model)
    e.preventDefault(); e.stopPropagation();
    hardware = { values: { ...hardware.values, removed: [...(hardware.values.removed ?? []), holesPicked] } };
    holesPicked = null; holesKey = ""; dirty = true;
  }
}, true);
/** What a body is made of (`in_565`): a dialog asks for the name, and the selected bodies are tagged with it (one step to undo). */
/** The font, the height and the angle the Text tool was last answered with, in this visit: the next text begins with them. */
let lastText: Partial<TextAnswers> | null = null;
/**
 * The Text tool (`dec_feature_text`, `in_2703`, `in_2704`): a question for the words, the font, the height and the angle; then a new text waits for the click that says where it starts. With a text selected the
 * question is about that text: it is changed where it stands, or its next click says where it starts now.
 */
/** The joints of a split, put on once its pieces are made (`jointsDue`): one change of History for all of them. A joint that cannot be made takes those after it with it, so it is left out and the rest tried again. */
function putJoints() {
  const due = state.jointsDue;
  if (due?.shown && !state.partCut?.preview) { state = { ...state, jointsDue: null }; return; } // (the preview was left)
  if (!due || (state.partCut && !due.shown) || state.session.outcome.kernel?.stale) return;
  let { base, commands, left } = due.trial ?? { base: state.session, commands: [] as Command[], left: 0 };
  if (!due.trial) {
    const now = scene(base), made = now.steps.at(-1)?.id === due.step ? jointsCommand(now, due.step, due.kind) : null;
    if (made?.type !== "batch") { state = { ...state, jointsDue: null }; return due.shown ? undefined : say("no two pieces touch face to face: no joints were made"); }
    commands = [...made.commands];
  } else {
    const bad = commands.findIndex((c) => c.type === "addStep" && state.session.outcome.errors[c.step.id]);
    if (bad < 0) {
      state = { ...state, jointsDue: null };
      if (due.shown) state = { ...state, partCut: { ...state.partCut!, preview: { ...state.partCut!.preview!, joints: commands } } };
      if (left) say(`joints that do not fit and were left out: ${left}`);
      return;
    }
    commands.splice(bad, 1);
    left++;
  }
  state = { ...state, session: commands.length ? run(base, { type: "batch", commands }, { watchAll: true }) : base, jointsDue: { ...due, trial: { base, commands, left } } };
  saidAgain();
  dirty = true;
}
/** Connect (`dec_connect_tool`): the lip is made at once, sized from the wall; the window then makes it again for each number, or takes it away. */
let connectJob: { base: Session; faces: ConnectFaces; step: string; kind: LipValues["kind"]; values: LipValues; /** the model before the connector, which its places are laid on */ before: ReturnType<typeof scene>; /** where the parts stand, for the types whose parts have places */ layout: Layout | null; face: LayFace | null; laid: Laid | null; picked: number | null; drag: number | null; /** a face of a different shape being put on the larger one, and the drag of its outline */ placing: Placing | null; grab: [number, number, number] | null; /** a connector opened again by its step's pencil: the session as the window last left it */ edit?: Session } | null = null;
/** the faces picked so far while the window asks for them */
let connectPicks: Ref[] | null = null;
function connectStart() {
  connectEnd(true);
  const q = connectFaces(scene(state.session), selection(state.session));
  if (q.ok) return connectBegin(q.faces);
  connectPicks = selection(state.session).filter((r) => isConnectFace(scene(state.session), r)).slice(0, 1);
  connectAsk();
}
/** The window asks for faces; with one picked it can be taken alone, its mate picked later. */
function connectAsk() {
  const one = connectPicks?.length === 1 ? connectPicks[0]! : null;
  connectPanel.wait(one ? "Select the face that mates with it" : "Select two faces that mate");
  const alone = (make?: number) => { const f = one ? connectAlone(scene(state.session), one) : null; if (f) connectBegin(make ? { ...f, make } : f); };
  connectPanel.thickness(null);
  connectPanel.extra(one ? [{ label: "This face only", click: () => alone() }, { label: "Make the mating part", click: () => alone(MATE_THICK) }] : []);
}
/** How thick a part made to mate with a face is to begin with, mm (made thicker where the joint needs it, `mateThickness`). */
const MATE_THICK = 5;
/** A connector made on one face alone, now to be paired: its step is taken back, the mate is asked for, and it is made again with both. */
let connectKept: { values: LipValues; layout: Layout | null; restore: Session } | null = null;
function connectPair() {
  const job = connectJob;
  if (!job?.faces.refs) return;
  const restore = job.edit ? job.edit : job.base;
  connectKept = { values: job.values, layout: job.layout, restore };
  const bare = job.edit ? run(job.edit, { type: "removeStep", id: job.step }, { watchAll: true }) : job.base;
  const ref = job.faces.refs[0];
  connectJob = null;
  state = { ...state, session: { ...bare, click: { ...bare.click, selection: [] } } }; // (what was selected would be taken at once as the mate)
  saidAgain();
  dirty = true;
  connectPicks = [ref];
  connectAsk();
}
/** While the window asks: each face selected is kept, and with two the connector is made. */
function connectWaiting() {
  if (!connectPicks) return;
  const s = scene(state.session);
  const fresh = selection(state.session).filter((r) => isConnectFace(s, r) && !connectPicks!.includes(r));
  if (!fresh.length) return;
  connectPicks = [...connectPicks, ...fresh].slice(-2);
  if (connectPicks.length < 2) {
    const alone = connectFaces(s, connectPicks); // (a face with another lying on it needs no second pick)
    return alone.ok ? connectBegin(alone.faces) : connectAsk();
  }
  const q = connectFaces(s, connectPicks);
  if (q.ok) return connectBegin(q.faces);
  connectPicks = connectPicks.slice(0, 1);
  say(`Connect: ${q.why}`);
}
function connectBegin(found: ConnectFaces) {
  connectPicks = null;
  const faces = found.apart && found.differ ? placing(found) : fitted(scene(state.session), found);
  const kept = connectKept;
  connectKept = null;
  const values = kept && kindsFor(faces).includes(kept.values.kind) ? kept.values : lipValues(faces);
  connectJob = { base: state.session, faces, step: nextId(scene(state.session), "s"), kind: values.kind, values, before: scene(state.session), layout: null, face: null, laid: null, picked: null, drag: null, placing: null, grab: null };
  if (kept && faces.lay === "a" && values.kind === kept.values.kind) connectJob.layout = kept.layout;
  connectPanel.typed.clear();
  connectPanel.open(values, kindsFor(faces));
  connectPanel.all(false);
  connectMake(values);
}
/** A connector's pencil: its window again, on the step's own numbers (the numbers in the list are there too). */
function connectReopen(id: string, params: Readonly<Record<string, number | string>>) {
  const h = state.session.history;
  let at = 0;
  while (at <= h.commands.length && !(h.snapshots[at] ?? h.base).steps.some((x) => x.id === id)) at++;
  const before = scene(goToCursor(state.session, Math.max(0, at - 1)));
  const faces = stepFaces(before, params);
  const kind = String(params.kind ?? "lip") as LipValues["kind"];
  const values: LipValues = { kind, width: Number(params.width), height: Number(params.height), gap: Number(params.gap), count: Number(params.count ?? 2), snap: Number(params.snap ?? 0), flip: Number(params.flip) === 1, shape: params.shape === "hex" ? "hex" : "round", turn: Number(params.turn ?? 0) };
  connectPicks = null;
  connectJob = { base: state.session, faces, step: id, kind, edit: state.session, values, before, layout: null, face: null, laid: null, picked: null, drag: null, placing: null, grab: null };
  if (typeof params.layout === "string" && params.layout) { try { connectJob.layout = JSON.parse(params.layout) as Layout; } catch { /* (made again from nothing) */ } }
  connectPanel.typed.clear();
  connectPanel.open(values, kindsFor(faces));
  connectPanel.all(typeof params.cut === "string");
  connectShow();
  connectLay(values);
}
/** A connected face's icon: the window on that connector again, then, as asked, its mate or a part made for it. */
function connectAction(id: string) {
  const [, what, step] = id.split(":");
  const found = scene(state.session).steps.find((x) => x.id === step);
  if (!found) return;
  connectEnd(true);
  connectReopen(found.id, found.params);
  if (what === "pair") return connectPair();
  const job = connectHeld();
  if (what === "make" && job) { connectJob!.faces = { ...connectJob!.faces, make: MATE_THICK }; connectShow(); connectMake(connectJob!.values); }
}
/** The window's parts for this connector: where a face of another size goes, and the mate still to be picked. */
function connectShow() {
  const job = connectJob;
  if (!job) return;
  const f = job.faces;
  job.placing = f.place && f.refs ? placingOf(job.before, f.refs[f.lay === "b" ? 1 : 0], f.refs[f.lay === "b" ? 0 : 1]) : null;
  connectPanel.place(job.placing ? f.place! : null);
  const remake = (make: number | undefined): void => { if (!connectHeld() || !connectJob) return; const { make: _, ...rest } = connectJob.faces; connectJob.faces = make ? { ...rest, make } : rest; connectShow(); connectMake(connectJob.values); };
  connectPanel.thickness(f.alone && f.make ? f.make : null, remake);
  connectPanel.extra([{ label: f.alone && !f.make ? "Pick mating face" : "Change the mating face", click: connectPair }, ...(f.alone && !f.make ? [{ label: "Make the mating part", click: () => remake(MATE_THICK) }] : [])]);
}
/** The places of the parts, from the layout (a new one for a type just chosen); why there are none, or null. */
function connectLay(v: LipValues): string | null {
  const job = connectJob;
  if (!job) return null;
  job.laid = null; job.face = null;
  if (LAID.includes(v.kind) && job.faces.refs) job.face = layFace(job.before, job.faces.refs[job.faces.lay === "b" ? 1 : 0], job.faces.wall !== null);
  if (!job.face) { connectPanel.lay(null, v.kind); return null; }
  job.layout ??= defaultLayout(job.face, v.kind, v.count, v.width, job.faces.wall);
  connectPanel.lay(job.layout, v.kind, job.face.rim);
  const made = layOut(job.face, v.kind, job.layout, v.width);
  if (!made.ok) return made.error;
  job.laid = made.value;
  return null;
}
/** Where the body with the places has gone since the connector's step (moved apart, say): the places are laid where its face was then, and shown and taken where it is now. */
function connectCarry(): Rigid {
  const job = connectJob;
  if (!job) return NONE;
  const f = job.faces, other = f.place ? f.lay !== "b" : f.lay === "b";
  return movedSince(scene(state.session).steps, job.step, other && f.bbody ? f.bbody : f.abody);
}
/** The view's projector as the step saw the model: points carried forward on to the screen, the pointer's ray carried back. */
function connectProjector() {
  const pj = projector(state.cam, view.size().w, view.size().h), carry = connectCarry(), back = inverse(carry);
  return { halfH: pj.halfH, project: (p: Vec3) => pj.project(applyPoint(carry, p)), ray: (x: number, y: number) => { const r = pj.ray(x, y); return { o: applyPoint(back, r.o as Vec3), d: applyDir(back, r.d as Vec3) }; } };
}
/** The places marked in the view while the window is open, each to be dragged. */
function connectMarks(): ToolpathView | null {
  const job = connectJob;
  if (!job) return null;
  let marks = job.face && job.laid ? layoutView(job.face, job.laid, job.values.width, job.picked) : null;
  if (job.placing && job.faces.place) {
    const put = placeLines(job.placing, job.faces.place);
    const base: ToolpathView = marks ?? { surfaces: [], done: {}, rest: {}, head: null, stock: [] };
    marks = { ...base, done: { ...base.done, score: put.wire, travel: [...(base.done.travel ?? []), ...put.dims] } };
  }
  if (!marks) return null;
  const carry = connectCarry();
  const moved = (all: readonly number[]): number[] => { const out: number[] = []; for (let i = 0; i < all.length; i += 3) out.push(...applyPoint(carry, [all[i]!, all[i + 1]!, all[i + 2]!])); return out; };
  return { ...marks, done: Object.fromEntries(Object.entries(marks.done).map(([k, v]) => [k, v ? moved(v as readonly number[]) : v])) as ToolpathView["done"] };
}
/** A face of another size put in place by hand: its outline dragged over the larger face, or a side of that face clicked to measure from. */
function connectPlacePointer(raw: Extract<RawInput, { id: number }>): boolean {
  const job = connectJob;
  if (!job?.placing || !job.faces.place) return false;
  const spot = job.faces.place, p = job.placing;
  const pj = connectProjector();
  const onFace = (): Vec3 | null => {
    const ray = pj.ray(raw.x, raw.y), den = dot(ray.d, p.n);
    if (Math.abs(den) < 1e-6) return null;
    const t = (p.d - dot(ray.o, p.n)) / den;
    return [ray.o[0] + ray.d[0] * t, ray.o[1] + ray.d[1] * t, ray.o[2] + ray.d[2] * t];
  };
  const put = (next: typeof spot): void => { job.faces = { ...job.faces, place: next }; connectPanel.place(next); dirty = true; };
  if (raw.kind === "down") {
    const hit = onFace();
    if (!hit) return false;
    const got = placedOn(p, spot), at = flatten(p.n, hit), loop = got.footprint.map((v) => flatten(p.n, v));
    let inside = false;
    loop.forEach((a, i) => { const b = loop[(i + 1) % loop.length]!; if ((a[1]! > at[1]!) !== (b[1]! > at[1]!) && at[0]! < a[0]! + ((at[1]! - a[1]!) * (b[0]! - a[0]!)) / (b[1]! - a[1]!)) inside = !inside; });
    if (inside) { // (held where it was taken: what is between the press and the outline's middle stays)
      job.grab = [got.anchor[0] - hit[0], got.anchor[1] - hit[1], got.anchor[2] - hit[2]];
      return true;
    }
    for (const side of placeSides(p, spot)) {
      const [a, b] = [pj.project(side.line[0]), pj.project(side.line[1])];
      const dx = b[0] - a[0], dy = b[1] - a[1], s = Math.max(0, Math.min(1, ((raw.x - a[0]) * dx + (raw.y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      if (Math.hypot(raw.x - a[0] - dx * s, raw.y - a[1] - dy * s) <= 10) { put(measureFrom(p, spot, side.axis, side.side)); connectMake(job.values); return true; }
    }
    return false;
  }
  if (!job.grab) return false;
  if (raw.kind === "move") {
    const hit = onFace();
    if (hit) put(dragPlace(p, spot, [hit[0] + job.grab[0], hit[1] + job.grab[1], hit[2] + job.grab[2]], raw.mods.alt ? 0 : 8 * ((pj.halfH * 2) / Math.max(1, view.size().h))));
    return true;
  }
  job.grab = null;
  connectMake(job.values);
  return true;
}
/** A place of the connector dragged over its face, or the one picked taken out with Delete. */
function connectPointer(raw: RawInput): boolean {
  const job = connectJob;
  if (!job || asking()) return false;
  if ((raw.kind === "down" || raw.kind === "move" || raw.kind === "up" || raw.kind === "cancel") && job.drag === null && connectPlacePointer(raw)) return true;
  if (!job.face || !job.laid || !job.layout) return false;
  if (raw.kind === "key") {
    if (!raw.down || (raw.key !== "Delete" && raw.key !== "Backspace") || job.picked === null || /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement?.tagName ?? "")) return false;
    job.layout = { ...job.layout, removed: [...job.layout.removed, job.picked] };
    job.picked = null;
    connectMake(job.values);
    return true;
  }
  if (raw.kind !== "down" && raw.kind !== "move" && raw.kind !== "up" && raw.kind !== "cancel") return false;
  const pj = connectProjector();
  if (raw.kind === "down") {
    let best: number | null = null, near = 16;
    for (const q of job.laid.spots) {
      const points = q.line ? Array.from({ length: 41 }, (_, i) => q.line![0].map((x, k) => x + ((q.line![1][k]! - x) * i) / 40) as unknown as Vec3) : [q.at];
      for (const p of points) { const [px, py] = pj.project(p); const d = Math.hypot(px - raw.x, py - raw.y); if (d <= near) { near = d; best = q.index; } }
    }
    if (best === null) return false;
    job.picked = job.drag = best;
    dirty = true;
    return true;
  }
  if (job.drag === null) return false;
  if (raw.kind === "move") {
    const q = job.laid.spots.find((x) => x.index === job.drag);
    if (!q) return true;
    const ray = pj.ray(raw.x, raw.y), n = job.face.n, den = dot(ray.d, n);
    if (Math.abs(den) < 1e-6) return true;
    const t = dot([q.at[0] - ray.o[0], q.at[1] - ray.o[1], q.at[2] - ray.o[2]], n) / den;
    let hit: Vec3 = [ray.o[0] + ray.d[0] * t, ray.o[1] + ray.d[1] * t, ray.o[2] + ray.d[2] * t];
    let to: number[] = [...hit];
    if (q.line) { // (a rail goes across only)
      const side: Vec3 = [n[1] * q.dir[2] - n[2] * q.dir[1], n[2] * q.dir[0] - n[0] * q.dir[2], n[0] * q.dir[1] - n[1] * q.dir[0]];
      to = [(job.layout.moved[job.drag]?.[0] ?? 0) + dot([hit[0] - q.at[0], hit[1] - q.at[1], hit[2] - q.at[2]], side)];
    } else if (!raw.mods.alt) { // (drawn to the line of the pattern when near it; Alt holds it free)
      const reach = 22 * ((pj.halfH * 2) / Math.max(1, view.size().h));
      for (const g of job.laid.guide) { if (g.length < 2) continue; const on = nearestOnLine(g, hit); if (on.dist <= reach) { hit = on.at; to = [...hit]; break; } }
    }
    job.layout = { ...job.layout, moved: { ...job.layout.moved, [job.drag]: to } };
    const made = layOut(job.face, job.values.kind, job.layout, job.values.width);
    if (made.ok) job.laid = made.value;
    dirty = true;
    return true;
  }
  job.drag = null;
  connectMake(job.values); // (let go: the parts are built where they were put)
  return true;
}
/** Whether the lip is still the last thing done (opened again: whether nothing but the window has changed the history): after anything else the window lets go and the lip stays as it is (undo takes it). */
const connectHeld = (): boolean => {
  const was = connectJob?.edit?.history, h = state.session.history;
  return was ? h.commands === was.commands && h.cursor === was.cursor : scene(state.session).steps.at(-1)?.id === connectJob?.step;
};
function connectMake(v: LipValues) {
  if (!connectJob) return;
  if (v.kind !== connectJob.kind) { // (another type: its own sizes, but for the numbers typed)
    const own = lipValues(connectJob.faces, v.kind);
    v = { ...own, flip: v.flip, ...Object.fromEntries([...connectPanel.typed].map((k) => [k, v[k]])) };
    connectJob.kind = v.kind;
    connectJob.layout = null;
    connectJob.picked = null;
    connectPanel.open(v, kindsFor(connectJob.faces));
  }
  // (a part made to mate is never thinner than the joint's sockets are deep)
  if (connectJob.faces.alone && connectJob.faces.make && connectJob.faces.make < mateThickness(v)) connectJob.faces = { ...connectJob.faces, make: mateThickness(v) };
  connectShow();
  const unlaid = connectLay(v);
  if (connectJob.laid) v = { ...v, count: Math.min(100, connectJob.laid.spots.length) };
  connectJob.values = v;
  if (unlaid) { connectPanel.say(unlaid); dirty = true; return; }
  const laid = connectJob.laid ? { at: connectJob.laid.at, sized: connectJob.laid.sized, layout: JSON.stringify(connectJob.layout) } : undefined;
  const crowd = v.kind !== "rail" && !!connectJob.laid?.spots.some((a, i, all) => all.slice(i + 1).some((b) => Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]) < (v.width + 2 * v.gap) * (v.shape === "hex" ? 2 / Math.sqrt(3) : 1)));
  const lip: Command = connectJob.edit
    ? { type: "setStepParams", id: connectJob.step, params: { kind: v.kind, width: v.width, height: v.height, gap: v.gap, count: v.count, snap: v.snap, flip: v.flip ? 1 : 0, shape: v.shape ?? "round", turn: v.turn ?? 0, at: laid?.at ?? "", sized: laid?.sized ?? "", make: connectJob.faces.alone ? connectJob.faces.make ?? 0 : 0, layout: laid?.layout ?? "", lay: connectJob.faces.lay, put: connectJob.faces.place ? placeText(connectJob.faces.place) : "" } }
    : lipCommand(connectJob.step, connectJob.faces, v, laid);
  const next = run(connectJob.base, connectJob.edit ? withSiblings(connectJob, lip, v) : lip, { watchAll: true });
  state = { ...state, session: next };
  if (connectJob.edit) connectJob.edit = next;
  connectPanel.say(next.outcome.errors[connectJob.step] ?? (crowd ? "some of them overlap: use fewer, smaller ones or another row" : v.kind === "hook" && connectJob.faces.wall !== null && (1.5 * connectJob.faces.wall * 0.4 * v.snap) / (v.height * v.height) > 0.03 ? "this arm is short for how far it bends: it may break" : (v.kind === "lip" || v.kind === "tongue" || v.kind === "pegs" || v.kind === "pins") && connectJob.faces.wall !== null && v.width + v.gap >= connectJob.faces.wall ? "the connector is as wide as the wall or wider" : null));
  saidAgain();
  dirty = true;
}
/** A joint of a split changed: the same change to the cut's other joints, each sized for its own faces, with what was typed in the window. */
function withSiblings(job: NonNullable<typeof connectJob>, own: Command, v: LipValues): Command {
  const steps = scene(job.base).steps, cut = steps.find((x) => x.id === job.step)?.params.cut;
  if (cut === undefined || !connectPanel.allOn()) return own;
  const typed = Object.fromEntries([...connectPanel.typed].map((k) => [k, v[k]]));
  const others = steps.filter((x) => x.type === "lip" && x.id !== job.step && x.params.cut === cut).map((x): Command => {
    const p = x.params, same = p.kind === v.kind;
    const sizes = same ? { width: Number(p.width), height: Number(p.height), gap: Number(p.gap), count: Number(p.count), snap: Number(p.snap ?? 0), shape: p.shape === "hex" ? "hex" as const : "round" as const, turn: Number(p.turn ?? 0) } : lipValues(stepFaces(job.before, p), v.kind);
    const { width, height, gap, count, snap, shape = "round", turn = 0 } = { ...sizes, ...typed };
    // (another type or number: its places are laid again, as the window lays them)
    const laid = same && !connectPanel.typed.has("count") ? null : placesOn(job.before, stepFaces(job.before, p), { ...v, width, height, gap, count, snap });
    return { type: "setStepParams", id: x.id, params: { kind: v.kind, width, height, gap, count: laid?.count ?? count, snap, shape, turn, flip: v.flip ? 1 : 0, ...(same && !connectPanel.typed.has("count") ? {} : { at: laid?.at ?? "", layout: laid?.layout ?? "" }) } };
  });
  return { type: "batch", commands: [own, ...others] };
}
function connectEnd(keep: boolean) {
  if (connectJob && !keep && connectHeld()) { state = { ...state, session: connectJob.base }; saidAgain(); dirty = true; }
  if (!connectJob && connectKept) { state = { ...state, session: connectKept.restore }; saidAgain(); dirty = true; } // (closed while the mate was asked for: the face's own parts come back)
  connectKept = null;
  const reopened = connectJob?.edit ? connectJob.step : null;
  connectJob = null;
  connectPicks = null;
  connectPanel.close();
  if (reopened && state.stepEdit === reopened) dispatch({ type: "stepEdit", id: reopened }); // (the pencil closed with its window: a model gone back to the step comes to the end again)
}
/** Carve face (`dec_mesh_bodies`): the two faces are taken from what is selected, the pattern is asked, and the step is made. */
async function carveFlow() {
  const faces = carveFaces(scene(state.session), selection(state.session));
  if (!faces.ok) return say(`Carve face: ${faces.why}`);
  const answers = await dialog.open((v) => carveDialog(v as unknown as CarveOptions), { ...CARVE_DEFAULTS } as unknown as Values) as unknown as CarveOptions | null;
  if (!answers) return;
  let picture: string | null = null;
  if (answers.pattern === "picture") {
    const file = await webFiles.pick("image/*");
    if (!file) return;
    const photo = await readPhoto(file.bytes);
    if (!photo) return say("This picture cannot be read.");
    picture = greyPicture(photo.data, photo.w, photo.h);
  }
  const next = run(state.session, carveCommand(scene(state.session), faces, { ...CARVE_DEFAULTS, ...answers }, picture), { watchAll: true });
  state = { ...state, session: next };
  saidAgain();
  dirty = true;
}
// Sculpting (`dec_sculpt`): the view itself is brushed, with a bar for the brushes; Done makes one History step. While it is on, the model is only looked at.
let sculptJob: Sculpting | null = null;
let slashing: { from: number; trim?: boolean } | null = null; // (`trim`: the same hand on the model, drawing a traced trim, `dec_traced_trim`)
let sculptStroke: { id: number; x: number; y: number; brush: Brush; moved: number; aim: [number, number]; radius?: number; /** a rebuild: where it has painted, shown until the pointer is lifted */ trail?: [number, number, number][]; /** a grab: the point taken hold of and the way the eye looked */ hold?: { at: Vec3; n: Vec3 } } | null = null;
let sculptSizing: { x: number; from: number } | null = null; // (F pressed: the pointer's way across sets the brush's size until a press or F again)
const SIZING = "Sizing the brush: move sideways, click to keep"; // (the disc stays put meanwhile, so it is said, or it looks stuck)
function sizingOff(): void { sculptSizing = null; unsay(t(SIZING)); }
let sculptPress: Extract<RawInput, { id: number }> | null = null; // (a press beside the mesh, or under the other finger: the view's)
const sculptBar = createSculptBar(document.body, { changed: () => sculptDraw(), wholeBody: (brush) => sculptWholeBody(brush), exit: () => { sculptDone(); } });
/** Smooth form or Polish over the whole body: said first, since a large one takes some seconds, in which the page does not answer. */
function sculptWholeBody(brush: "form" | "polish"): void {
  if (!sculptJob || sculptStroke) return;
  say(brush === "form" ? "Smoothing the whole body…" : "Polishing the whole body…");
  setTimeout(() => {
    if (!sculptJob || sculptStroke) return;
    const c = sculptBar.choice;
    if (!sculptJob.wholeBody?.(brush, c.strength, c.fit)) return say(brush === "form" ? "Smooth form: brush the body first, then press again" : "Polish: brush the body first, then press again");
    sculptDraw(); keepDraft(); dirty = true;
    say(brush === "form" ? "The whole body is smoothed once: press again for more" : "The whole body is polished: press again for more");
  }, 50);
}
/** Where the pointer last was over the view (for the brush's disc, which follows a zoom too), and the radius on the model of the stroke being made. */
let sculptPointer: [number, number] | null = null, sculptSeen: unknown = null, sculptCtrl = false;
for (const el of sculptBar.els) toolChip.add(el); // (in the bar's one row, beside its cross and its apply button)
const clayButton = createClayButton(() => {
  const c = clayChoice(scene(state.session));
  if (!c) return;
  state = { ...state, session: run(state.session, { type: "setStepParams", id: c.step, params: { clay: c.cut ? "stretch" : "cut" } }, { watchAll: true }) };
  saidAgain();
  dirty = true;
});
toolChip.add(clayButton.el);
let sculptDrawing = false;
/** The mesh put on the screen, once a frame however many times the pointer has moved since the last one. */
function sculptDraw(): void {
  if (sculptDrawing) return;
  sculptDrawing = true;
  requestAnimationFrame(() => { sculptDrawing = false; sculptShow(); });
}
function sculptShow(): void {
  if (!sculptJob) return;
  view.setSculpt({ still: sculptJob.still, live: sculptJob.buffers(), wire: sculptBar.choice.wire && !sculptJob.cage, net: sculptJob.net?.() ?? null, zebra: sculptBar.choice.zebra });
  if (sculptBar.counted(sculptJob.count())) say("triangle limit reached: the brush shapes but adds no detail");
  dirty = true;
}
/** The app's Undo and Redo, while sculpting, step the brush strokes. */
function sculptStep(which: "undo" | "redo"): void { if (sculptStroke || !sculptJob) return; if (which === "undo" ? sculptJob.undo() : sculptJob.redo()) { sculptDraw(); keepDraft(); } }
/** Done: the strokes are kept and the tool is put down. */
/** False when what was made could not be added: the tool then stays in hand with all of it. */
function sculptDone(): boolean {
  if (sculptJob && !applied(sculptJob.command(scene(state.session)))) return false;
  sculptEnd();
  return true;
}
/** What a tool in hand made, added to the model (nothing to add counts as done). False when it was refused, which is then said. */
function applied(command: Command | null): boolean {
  if (!command) return true;
  const had = state.session.history, next = run(state.session, command, { watchAll: true });
  state = { ...state, session: next };
  saidAgain();
  dirty = true;
  return next.history !== had;
}
function sculptEnd(): void { sculptJob?.close?.(); sculptJob = null; sculptStroke = null; sculptPress = null; sculptPointer = null; view.setSculpt(null); view.setBrush([]); sizingOff(); sculptBar.hide(); dropDraft(); dirty = true; }
function sculptCancel(): void {
  if (sculptJob?.changed() && !window.confirm(t("Leave sculpting and lose the strokes?"))) return;
  const job = sculptJob;
  sculptEnd();
  if (job?.changed()) { sculptKept = job; state = { ...state, canceled: canceledNow(state, null, "sculpt") }; }
}
let sculptKept: Sculpting | null = null; // (the strokes of a sculpting that was canceled, for Undo)
let slashKept: { from: number; count: number; trim?: boolean } | null = null;
/** Undo after Sculpt or Slash was canceled: back into it, with what was done (`dec_cancel_undo`). False when there is nothing of the page's to give back. */
function takeUpCanceled(): boolean {
  const held = state.canceled;
  if (!held?.page || held.scene !== state.session.history.scene || busyNow(state) || inHand()) return false;
  state = { ...state, canceled: null };
  dirty = true;
  if (held.page === "sculpt" && sculptKept) { sculptJob = sculptKept; sculptKept = null; view.setBrush([]); sculptBar.show(!!sculptJob.cage, sculptJob.noMirror, sculptJob.noLines); sculptDraw(); keepDraft(); return true; }
  if (held.page === "slash" && slashKept) { const { from, count, trim } = slashKept; slashKept = null; for (let n = 0; n < count; n++) dispatch({ type: "redo" }); slashing = { from, trim }; return true; }
  return false;
}
// The tools in hand (`interaction/inhand.ts`): what is each one's own. A new such tool is a `Hand` here and a line of `inHand`; the buttons, the keys, Undo, the lists and the drafts are then wired already.
const sculptHand: Hand = {
  bar: () => (sculptJob!.cage ? { kind: "cage", label: "Smooth cage" } : { kind: "sculpt", label: "Detail mesh" }),
  covers: true,
  stays: true,
  held: {
    holding: () => !sculptBar.choice.empty,
    icon: () => sculptBar.icon(),
    over: (x, y) => !!sculptStroke || !!sculptSizing || sculptBar.busy() || !!sculptAt(x, y), // (a press beside an open window closes it and no more)
    putDown: () => { sizingOff(); sculptBar.putDown(); sculptRingOff(); dirty = true; },
  },
  done: sculptDone,
  cancel: sculptCancel,
  drop: sculptEnd,
  changed: () => !!sculptJob?.changed(),
  escape: () => {
    if (sculptSizing) { sculptBar.resize(sculptSizing.from); sizingOff(); if (sculptPointer) sculptRing(...sculptPointer); }
    else if (!sculptBar.close()) { if (sculptHand.held!.holding()) sculptHand.held!.putDown(); else sculptCancel(); }
  },
  step: sculptStep,
  canStep: () => ({ undo: sculptJob!.canUndo(), redo: sculptJob!.canRedo() }),
  draft: () => sculptJob!.command(scene(state.session)),
  busy: () => !!sculptStroke,
  input: sculptInput,
  chosen: () => { sculptBar.close(); },
};
const deformHand: Hand = {
  bar: () => ({ kind: "deform", label: "Deform cage" }),
  covers: true,
  done: deformDone,
  cancel: deformCancel,
  drop: deformEnd,
  changed: () => !!deformJob?.changed(),
  step: (which) => { if (which === "undo" ? deformJob!.undo() : deformJob!.redo()) { deformDraw(); keepDraft(); } },
  canStep: () => ({ undo: deformJob!.canUndo(), redo: deformJob!.canRedo() }),
  draft: () => deformJob!.command(scene(state.session)),
  busy: () => !!deformDrag,
  input: deformInput,
};
const detailHand: Hand = {
  bar: () => ({ kind: "meshdetail", label: "Mesh detail" }),
  covers: true,
  done: () => { detailDone(); return true; },
  cancel: detailCancel,
  drop: detailEnd,
  changed: () => !!detailJob?.changed(),
  step: detailStep,
  canStep: () => ({ undo: true, redo: true }),
};
/** Slash and Traced trim: each cut is a History step of its own, so Undo and Redo are the app's and the model stays itself. */
const slashHand: Hand = {
  bar: () => (slashing!.trim ? { kind: "molding", label: "Traced trim" } : { kind: "slash", label: "Slash" }),
  covers: false,
  done: () => { slashEnd(); return true; },
  cancel: slashCancel,
  drop: slashEnd,
  changed: () => false,
  input: slashInput,
};
function inHand(): Hand | null {
  return paint.active ? paint.hand : sculptJob ? sculptHand : deformJob ? deformHand : detailJob ? detailHand : slashing ? slashHand : null;
}
// Spray paint (`dec_spray_paint`), all of it in `paint/` (its README says how to take it out)
const paint = createPaint({
  session: () => state.session, scene: () => scene(state.session), selection: () => selection(state.session), camera: () => state.cam, size: () => view.size(),
  origin: () => { const r = host.getBoundingClientRect(); return [r.left, r.top]; },
  apply: (command) => applied(command), painted: () => keepDraft(), ended: () => dropDraft(),
  bare: () => !!(state.op || state.exploded !== null || state.motion || state.preview || state.wireframe || dctx.open || inHand() || sectionNow(state)),
  coats: (list, unpainted) => { view.setCoats(list, unpainted); },
  ghost: (amount, unpainted) => { view.ghostPainted(amount, unpainted); },
  decal: (d) => { view.decalPainted(d); },
  neon: (on) => { view.neonPainted(on); },
  show: (mesh) => { view.setPainted(mesh); dirty = true; },
  recolour: (triangles, colors) => { view.recolourPainted(triangles, colors); },
  ring: (ring) => { view.ringPainted(ring); },
  wait: (label) => spinner.begin(label, { delayMs: 0 }),
  listOpen: () => menu.open || ring.open,
  gesture: (raw) => { for (const i of recognizer.feed(raw)) dispatch(i); },
  say: (message) => say(message), redraw: () => { repaint = true; }, stale: () => { dirty = true; },
});
for (const el of paint.els) toolChip.add(el); // (in the bar's one row, beside its cross and its apply button)
function paintOpen(): void {
  if (!putDown()) return;
  if (state.op) { state = doApply(state); dirty = true; }
  if (busyNow(state)) return say("Paint: finish what is open first"); // i18n:ok experimental paint tool
  paint.open(() => { state = { ...state, session: { ...state.session, click: { ...state.session.click, selection: [] } } }; dirty = true; });
  dirty = true;
}
/** The tool in hand is put down, keeping what it made; false when that was refused, and it stays. */
function putDown(): boolean { return inHand()?.done() ?? true; }

// What Sculpt or a cage has made so far is written into the kept project after each stroke, as the step Done would make (`dec_tool_drafts`): a page that stops, or a Done that fails, does not lose it.
let toolDraft: Session | null = null;
let draftTimer: ReturnType<typeof setTimeout> | null = null;
/** A moment after the last change (a stroke begun meanwhile puts it off: a draft is of whole strokes). */
function keepDraft(): void {
  if (draftTimer !== null) clearTimeout(draftTimer);
  draftTimer = setTimeout(writeDraft, 400);
}
function writeDraft(): void {
  draftTimer = null;
  const hand = inHand();
  if (!hand?.draft) return;
  if (hand.busy?.()) return keepDraft();
  toolDraft = drafted(state.session, hand.draft());
  if (toolDraft && demoHistory) { demoHistory = null; if (demoTake) autosave.takeOver(); }
  saveKept();
}
/** The tool is put down: what is kept is the model again. */
function dropDraft(): void {
  if (draftTimer !== null) clearTimeout(draftTimer);
  draftTimer = null;
  if (!toolDraft) return;
  toolDraft = null;
  saveKept();
}
function saveKept(): void {
  const h = (toolDraft ?? state.session).history;
  let text: string | null = null; // (written down once for both copies: a large mesh takes a moment)
  const once = (): string => text ??= keptText();
  autosave.remember(once, h.commands.length, (why) => say(why), { id: projects.id, name: projects.name });
  projects.edit(once, h.commands.length);
}
// Deform cage (`dec_deform_cage`): in hand, the points of a lattice round a body are dragged; Done keeps it as one History step, the cross leaves the body as it was.
let deformJob: Deforming | null = null;
let deformDrag: { id: number; handle: number; axis: 0 | 1 | 2 | null; x: number; y: number; at: Vec3; /** the handle was picked before this press */ was: boolean; moved: boolean } | null = null;
const deformPicked = new Set<number>(); // (the cage's points that move together)
let deformAway: { id: number; x: number; y: number } | null = null; // (a press beside the points: let go where it was, it drops the pick)
// A drag select of the cage's points: Ctrl and a drag, both buttons, or a press held still beside the points (the app's own rectangle does not reach them)
let deformBox: { id: number; x0: number; y0: number; x: number; y: number; how: "replace" | "add" | "toggle" } | null = null;
const boxHow = (m: { shift: boolean; ctrl: boolean }) => (m.shift ? "add" : m.ctrl ? "toggle" : "replace"); // (as the app's own rectangle)
let deformWait: ReturnType<typeof setTimeout> | null = null;
/** The press the view has, beside the points (it turns the view, or opens the menu), until it moves or is let go. */
let deformViews: Extract<RawInput, { id: number }> | null = null;
function deformUnwait(): void { if (deformWait !== null) clearTimeout(deformWait); deformWait = null; }
/** The rectangle begins at a press; a press the view already had is taken back from it. */
function deformBoxFrom(press: Extract<RawInput, { id: number }>): void {
  deformUnwait();
  if (deformViews) for (const i of recognizer.feed({ ...deformViews, kind: "cancel" })) dispatch(i);
  deformViews = null; deformAway = null;
  deformBox = { id: press.id, x0: press.x, y0: press.y, x: press.x, y: press.y, how: boxHow(press.mods) };
  deformBoxDraw();
}
function deformBoxDraw(): void {
  const page = host.getBoundingClientRect(), b = deformBox;
  deformUi.box(b ? [b.x0 + page.left, b.y0 + page.top, b.x + page.left, b.y + page.top] : null);
}
/** The rectangle is let go: the points in it are picked, with those picked already when adding. One hardly dragged is a click. */
function deformBoxEnd(): void {
  const b = deformBox!, page = host.getBoundingClientRect(), at = deformScreen().map((p) => [p[0] - page.left, p[1] - page.top] as const);
  deformBox = null;
  if (Math.hypot(b.x - b.x0, b.y - b.y0) < 4) {
    const i = at.findIndex((p) => Math.hypot(p[0] - b.x, p[1] - b.y) < 12);
    if (i < 0) { if (b.how === "replace") deformPicked.clear(); } else if (deformPicked.has(i)) deformPicked.delete(i); else deformPicked.add(i);
  } else {
    const inside = at.flatMap((p, i) => (p[0] >= Math.min(b.x0, b.x) && p[0] <= Math.max(b.x0, b.x) && p[1] >= Math.min(b.y0, b.y) && p[1] <= Math.max(b.y0, b.y) ? [i] : []));
    const out = b.how === "toggle" && inside.every((i) => deformPicked.has(i)); // (all of it picked already: it is taken out)
    if (b.how === "replace") deformPicked.clear();
    for (const i of inside) if (out) deformPicked.delete(i); else deformPicked.add(i);
  }
  deformBoxDraw(); deformDots();
}
let deformPress: Extract<RawInput, { id: number }> | null = null; // (kept for the view, should a second finger come)
const deformUi = createDeformUi(document.body, {
  flatten: (amount) => { deformJob?.setFlat(amount); if (deformJob && !deformJob.warped()) say("Flatten: nothing to take out, one face is already flat"); deformDraw(); keepDraft(); },
  offset: (axis, mm) => {
    if (!deformJob || !deformPicked.size) return;
    const by: [number, number, number] = [0, 0, 0];
    by[axis] = mm - deformJob.offset([...deformPicked])[axis];
    deformJob.nudge([...deformPicked], by); deformDraw(); keepDraft();
  },
  points: () => { if (!deformJob) return; const had = deformJob.changed(); deformPicked.clear(); deformJob.morePoints(); if (had) say("Cage points moved were put back"); deformDraw(); keepDraft(); },
});
let deformDrawing = false;
/** The body as deformed, once a frame however many times the pointer has moved since. */
function deformDraw(): void {
  if (deformDrawing) return;
  deformDrawing = true;
  requestAnimationFrame(() => {
    deformDrawing = false;
    if (!deformJob) return;
    view.setSculpt({ still: deformJob.still, live: deformJob.buffers(), wire: false, net: deformJob.net() });
    deformUi.show({ flat: deformJob.flat(), points: deformJob.points() });
    deformDots();
    dirty = true;
  });
}
function deformScreen(): [number, number][] {
  const pj = projector(state.cam, view.size().w, view.size().h), page = host.getBoundingClientRect();
  return deformJob!.handles().map((h) => { const c = pj.project(h.at); return [c[0] + page.left, c[1] + page.top]; });
}
/** The middle of the picked points, where the mover stands. */
function deformMiddle(): Vec3 {
  const all = deformJob!.handles(), at = [...deformPicked].map((h) => all[h]!.at);
  return [0, 1, 2].map((k) => at.reduce((sum, p) => sum + p[k]!, 0) / (at.length || 1)) as unknown as Vec3;
}
/** The mover's arrows on the page: a way that points at the eye has none. */
function deformArrows(): Arrow[] {
  if (!deformJob || !deformPicked.size) return [];
  const pj = projector(state.cam, view.size().w, view.size().h), page = host.getBoundingClientRect(), middle = deformMiddle(), c = pj.project(middle);
  const step = state.cam.distance / 100;
  return ([0, 1, 2] as const).flatMap((axis): Arrow[] => {
    const p: [number, number, number] = [...middle]; p[axis] += step;
    const q = pj.project(p), dx = q[0] - c[0], dy = q[1] - c[1], long = Math.hypot(dx, dy);
    const view1 = pj.ray(c[0], c[1]).d;
    if (!long || Math.abs(view1[axis]!) > 0.97) return [];
    const on = (far: number): [number, number] => [c[0] + page.left + (dx / long) * far, c[1] + page.top + (dy / long) * far];
    return [{ axis, from: on(14), to: on(68) }];
  });
}
function deformDots(): void {
  if (!deformJob) return;
  const count = deformJob.handles().length;
  for (const h of deformPicked) if (h >= count) deformPicked.delete(h);
  deformUi.draw(deformScreen(), deformPicked, deformArrows(), deformPicked.size ? deformJob.offset([...deformPicked]) : null);
}
function deformOpen(): void {
  if (!putDown()) return;
  if (state.op) { state = doApply(state); dirty = true; }
  if (busyNow(state)) return say("Deform cage: finish what is open first");
  const answer = state.session.outcome.kernel;
  if (!answer || answer.stale) return say("Deform cage: wait for the model, then try again");
  const made = deformOn(scene(state.session), answer, selection(state.session));
  if (!made.ok) return say(made.why);
  deformJob = made.job;
  deformPicked.clear();
  state = { ...state, session: { ...state.session, click: { ...state.session.click, selection: [] } } };
  deformDraw();
}
function deformEnd(): void { deformUnwait(); deformBox = null; deformViews = null; deformJob = null; deformPicked.clear(); deformAway = null; deformDrag = null; deformPress = null; view.setSculpt(null); deformUi.hide(); dropDraft(); dirty = true; }
function deformDone(): boolean {
  if (deformJob && !applied(deformJob.command(scene(state.session)))) return false;
  deformEnd();
  return true;
}
function deformCancel(): void {
  if (deformJob?.changed() && !window.confirm(t("Leave the cage and lose the change?"))) return;
  deformEnd();
}
/** The pointer and the keys while a cage is in hand; true when the event was taken and the view is not to have it. A press beside the points turns the view. */
function deformInput(raw: RawInput): boolean {
  if (!deformJob) return false;
  if (raw.kind !== "down" && raw.kind !== "move" && raw.kind !== "up" && raw.kind !== "cancel") return false;
  if (deformBox) {
    if (raw.id !== deformBox.id) { deformBox = null; deformBoxDraw(); return false; } // (a second finger: the two are the view's)
    if (raw.kind === "move") { deformBox = { ...deformBox, x: raw.x, y: raw.y }; deformBoxDraw(); }
    else if (raw.kind === "up") deformBoxEnd();
    else if (raw.kind === "cancel") { deformBox = null; deformBoxDraw(); }
    return true;
  }
  if (deformViews) {
    // (the other of the two mouse buttons, pressed while the first is still: a rectangle, as everywhere in the app)
    if (raw.kind === "down" && raw.id === deformViews.id && raw.button !== deformViews.button && (raw.button === 0 || raw.button === 2)) { deformBoxFrom(raw); return true; }
    if (raw.kind === "down" || raw.kind !== "move" || Math.hypot(raw.x - deformViews.x, raw.y - deformViews.y) > settings.view.clickMovePx) { deformUnwait(); deformViews = null; }
  }
  if (raw.kind === "down" && !menu.open && !ring.open) {
    if (raw.button === 0 && raw.mods.ctrl) { deformBoxFrom(raw); return true; }
    if (raw.button === 2) deformViews = raw;
  }
  if (deformDrag && raw.id !== deformDrag.id) { // (a second finger: the two are the view's)
    deformJob.drag([0, 0, 0]); deformJob.drop(); deformDrag = null; deformDraw();
    if (deformPress) for (const i of recognizer.feed(deformPress)) dispatch(i);
    deformPress = null;
    return false;
  }
  if (raw.kind === "down") {
    if (menu.open || ring.open || raw.button !== 0) return false;
    const page = host.getBoundingClientRect(), reach = raw.device === "touch" ? 24 : 12;
    let best = -1, off = reach;
    deformScreen().forEach((p, i) => { const d = Math.hypot(p[0] - page.left - raw.x, p[1] - page.top - raw.y); if (d < off) { off = d; best = i; } });
    let axis: 0 | 1 | 2 | null = null;
    if (best < 0) for (const a of deformArrows()) {
      const px = raw.x + page.left - a.from[0], py = raw.y + page.top - a.from[1], sx = a.to[0] - a.from[0], sy = a.to[1] - a.from[1];
      const t1 = Math.min(1, Math.max(0, (px * sx + py * sy) / (sx * sx + sy * sy || 1))), d = Math.hypot(px - sx * t1, py - sy * t1); // (how far the pointer is from the arrow)
      if (d < off) { off = d; axis = a.axis; }
    }
    if (best < 0 && axis === null) {
      deformAway = raw.mods.shift ? null : { id: raw.id, x: raw.x, y: raw.y };
      deformViews = raw;
      deformUnwait();
      deformWait = setTimeout(() => { deformWait = null; if (deformJob && deformViews === raw) deformBoxFrom(raw); }, settings.input.boxHoldMs);
      return false;
    }
    deformAway = null;
    // (Shift, or a finger, adds to the pick; a plain click on a point not picked picks it alone; a picked one takes the others with it)
    const was = best >= 0 && deformPicked.has(best);
    if (best >= 0 && !was) { if (!raw.mods.shift && raw.device !== "touch") deformPicked.clear(); deformPicked.add(best); }
    deformDrag = { id: raw.id, handle: best, axis, x: raw.x, y: raw.y, at: axis === null ? deformJob.handles()[best]!.at : deformMiddle(), was, moved: false };
    deformPress = raw;
    deformJob.grab([...deformPicked]);
    deformDots();
    return true;
  }
  if (!deformDrag) {
    if (raw.kind === "up" && deformAway?.id === raw.id && Math.hypot(raw.x - deformAway.x, raw.y - deformAway.y) < 5 && deformPicked.size) { deformPicked.clear(); deformDots(); }
    if (raw.kind !== "move") deformAway = null;
    return false;
  }
  if (raw.kind === "move") {
    if (!deformDrag.moved && Math.hypot(raw.x - deformDrag.x, raw.y - deformDrag.y) < 3) return true;
    deformDrag.moved = true;
    const pj = projector(state.cam, view.size().w, view.size().h);
    const a = pj.ray(deformDrag.x, deformDrag.y), b = pj.ray(raw.x, raw.y), at = deformDrag.at, axis = deformDrag.axis;
    if (axis !== null) {
      // (along the arrow: the place on its line nearest the ray of the pointer)
      const along = (r: { o: readonly number[]; d: readonly number[] }): number => {
        const w = [0, 1, 2].map((k) => at[k]! - r.o[k]!), tilt = r.d[axis]!, dw = r.d[0]! * w[0]! + r.d[1]! * w[1]! + r.d[2]! * w[2]!;
        return (tilt * dw - w[axis]!) / Math.max(1 - tilt * tilt, 0.02);
      };
      const by: [number, number, number] = [0, 0, 0];
      by[axis] = along(b) - along(a);
      deformJob.drag(by);
    } else {
      // (the point follows the pointer across the plane that faces the eye where it was taken)
      const n = pj.ray(view.size().w / 2, view.size().h / 2).d;
      const meet = (r: { o: readonly number[]; d: readonly number[] }): number[] => {
        const down = r.d[0]! * n[0]! + r.d[1]! * n[1]! + r.d[2]! * n[2]!;
        const far = ((at[0] - r.o[0]!) * n[0]! + (at[1] - r.o[1]!) * n[1]! + (at[2] - r.o[2]!) * n[2]!) / (down || 1);
        return [0, 1, 2].map((k) => r.o[k]! + r.d[k]! * far);
      };
      const from = meet(a), to = meet(b);
      deformJob.drag([to[0]! - from[0]!, to[1]! - from[1]!, to[2]! - from[2]!]);
    }
    deformDraw();
    return true;
  }
  // let go where it was pressed: a picked point leaves the pick (Shift, a finger) or is picked alone
  const { handle, was, moved } = deformDrag;
  if (raw.kind === "up" && !moved && was) {
    if (raw.mods.shift || raw.device === "touch") deformPicked.delete(handle);
    else { deformPicked.clear(); deformPicked.add(handle); }
  }
  deformJob.drop(); deformDrag = null; deformPress = null;
  deformDraw(); keepDraft();
  return true;
}
for (const el of deformUi.els) toolChip.add(el);
// Mesh detail (`dec_mesh_detail`): a mesh body previewed with fewer or more triangles; Done keeps it as one History step, or changes the one the body has.
let detailJob: Detailing | null = null;
/** counts up when the tool is opened or put away: an answer that comes late is for no one */
let detailTurn = 0;
/** a change just applied: if a step that could be made before cannot be now, it is taken back */
let detailCheck: { before: ReadonlySet<string>; at: number } | null = null;
const detailUi = createMeshDetailUi({
  set: (percent) => {
    if (!detailJob) return;
    say("Working…"); // (a large mesh takes a moment: the words are drawn first)
    setTimeout(() => {
      const job = detailJob;
      if (!job) return unsay("Working…");
      let done = false;
      try { done = job.set(percent); } catch { done = false; }
      unsay("Working…");
      detailDraw();
      if (!done) say("That setting would break the surface, so it was not used.");
      else { const warning = job.warning(); if (warning) say(warning); }
    }, 30);
  },
  step: (which) => detailStep(which),
});
function detailDraw(): void {
  if (!detailJob) return;
  view.setSculpt({ still: detailJob.still, live: detailJob.buffers(), wire: true });
  detailUi.show({ stops: detailJob.stops, percent: detailJob.percent(), triangles: detailJob.triangles(), warning: detailJob.warning() });
  dirty = true;
}
function detailStep(which: "undo" | "redo"): void { if (detailJob && (which === "undo" ? detailJob.undo() : detailJob.redo())) detailDraw(); }
function detailOpen(): void {
  if (!putDown()) return;
  if (state.op) { state = doApply(state); dirty = true; }
  if (busyNow(state)) return say("Mesh detail: finish what is open first");
  const answer = state.session.outcome.kernel;
  if (!answer || answer.stale) return say("Mesh detail: wait for the model, then try again");
  const got = detailFound(scene(state.session), answer, selection(state.session));
  if (!got.ok) return say(got.why);
  const found = got.found, turn = ++detailTurn, from = state.session.history;
  if (!found.had) {
    detailBegin(found, found.now);
    if (found.sculpted) say("This part was sculpted after Mesh detail, so the finer mesh cannot come back without losing that. Remove the sculpting step in History to go back.");
    return;
  }
  say("Working…");
  void engine.exportMesh(found.had.graph, { ...EXPORT_QUALITY, bodies: [found.body] }).then((m) => {
    unsay("Working…");
    if (turn !== detailTurn || state.session.history !== from) return; // (another tool was opened or the model changed meanwhile)
    if (!m.ok || !m.triangles.length) return say("The finer mesh could not be made again, so Mesh detail was not opened.");
    detailBegin(found, welded(m.vertices, Array.from(m.triangles)));
    if (found.had!.later) say("Later changes to the model show again when you apply.");
  });
}
function detailBegin(found: Found, from: Parameters<typeof detailing>[1]): void {
  try { detailJob = detailing(found, from); } catch { return say("Mesh detail could not be opened on this body."); }
  state = { ...state, session: { ...state.session, click: { ...state.session.click, selection: [] } } };
  detailDraw();
}
function detailEnd(): void { detailTurn++; detailJob = null; view.setSculpt(null); detailUi.hide(); dirty = true; }
function detailDone(): void {
  const command = detailJob?.command(scene(state.session));
  detailEnd();
  if (!command) return;
  const before = new Set(Object.keys(state.session.outcome.errors));
  slashRun(command);
  detailCheck = { before, at: state.session.history.cursor };
}
/** Once the kernel has answered: a step that fails only since the change means the change is taken back, and said. */
function detailChecked(): void {
  if (!detailCheck || state.session.outcome.kernel?.stale) return;
  const { before, at } = detailCheck;
  detailCheck = null;
  if (state.session.history.cursor !== at) return;
  const failed = Object.entries(state.session.outcome.errors).find(([id]) => !before.has(id));
  if (!failed) return;
  dispatch({ type: "undo" });
  state = { ...state, session: dropRedo(state.session) };
  say(`${t("Mesh detail was not applied, because a step would fail")}: ${t(failed[1])}`);
}
function detailCancel(): void {
  if (detailJob?.changed() && !window.confirm(t("Leave Mesh detail and lose the change?"))) return;
  detailEnd();
}
for (const el of detailUi.els) toolChip.add(el);
let sculptWanted = false; // (chosen while the model was still being worked out: it opens when that is done)
function sculptOpen() {
  sculptWanted = false;
  if (!putDown()) return;
  if (state.op) { state = doApply(state); dirty = true; } // (a push or a move still open with its arrow is finished, as a click elsewhere would)
  if (busyNow(state)) return say("Sculpt: finish what is open first");
  const answer = state.session.outcome.kernel;
  if (!answer || answer.stale) { sculptWanted = true; return say("Sculpt opens when the model is worked out"); }
  // (the body the selection is on, else the only one; with several and none chosen, the one the brush is put to)
  const chosen = sculptTarget(scene(state.session), selection(state.session));
  sculptJob = chosen.ok ? sculpting(scene(state.session), answer, chosen) : sculptAnywhere(scene(state.session), answer);
  if (!sculptJob) return say("Sculpt: wait for the model to be worked out, then try again");
  state = { ...state, session: { ...state.session, click: { ...state.session.click, selection: [] } } };
  view.setBrush([]);
  sculptBar.show();
  sculptJob.watch?.(sculptArrived);
  sculptDraw();
}
/** A picture, or a finished stroke, has come from the sculpting thread. */
function sculptArrived(): void {
  if (!sculptJob) return;
  sculptDraw();
  if (!sculptStroke && !sculptJob.pending?.()) keepDraft();
  dirty = true;
}
/** Smooth cage (`dec_smooth_cage`): in hand it is Sculpt with a net in place of triangles. */
function cageOpen(): void {
  if (!putDown()) return;
  if (state.op) { state = doApply(state); dirty = true; }
  if (busyNow(state)) return say("Smooth cage: finish what is open first");
  const answer = state.session.outcome.kernel;
  if (!answer || answer.stale) return say("Smooth cage: wait for the model to be worked out, then try again");
  const made = caging(scene(state.session), answer, selection(state.session), () => sculptBar.choice.wire);
  if (!made.ok) return say(made.why);
  sculptJob = made.job;
  state = { ...state, session: { ...state.session, click: { ...state.session.click, selection: [] } } };
  view.setBrush([]);
  sculptBar.show(true, sculptJob.noMirror, sculptJob.noLines);
  sculptDraw();
}
const sculptAt = (x: number, y: number): Vec3 | null => {
  const { o, d } = projector(state.cam, view.size().w, view.size().h).ray(x, y);
  return sculptJob!.pick(o as [number, number, number], d as [number, number, number]);
};
/** The brush's radius on the model at a point of it: its size is so many pixels on the screen, so zoomed in it is finer. */
function brushRadius(at: Vec3): number {
  const pj = projector(state.cam, view.size().w, view.size().h), side = basis(state.cam).right;
  const a = pj.project(at), b = pj.project([at[0] + side[0], at[1] + side[1], at[2] + side[2]]);
  return sculptBar.choice.size / Math.max(1e-6, Math.hypot(b[0] - a[0], b[1] - a[1]));
}
/** The brush's disc where the pointer is (and across the middle, when mirrored). */
function sculptRing(x: number, y: number): void {
  if (sculptBar.choice.empty) return sculptRingOff(); // (put down: a turn of the view asks for the disc again, and it must not come back where the pointer last was)
  sculptPointer = [x, y];
  const drawn = sculptJob!.still;
  const at = sculptAt(x, y);
  if (sculptJob!.still !== drawn) sculptDraw(); // (another body came under the brush: it is drawn as the brush's)
  if (!at) return sculptRingOff();
  const radius = sculptStroke?.radius ?? brushRadius(at);
  const others = sculptJob!.mirrored(at as [number, number, number], radius, sculptBar.choice.mirror);
  const painted = sculptStroke?.brush === "rebuild" || sculptStroke?.brush === "edge" ? (sculptStroke.trail ??= []) : null;
  if (painted && (!painted.length || Math.hypot(...painted[painted.length - 1]!.map((x, k) => x - at[k]!)) > radius * 0.5)) painted.push([...at] as [number, number, number]);
  // (there are discs for eight places: along a longer painted way, ones spread over it are shown)
  const shown = painted ? painted.filter((_, i) => i % Math.max(1, Math.ceil(painted.length / 7)) === 0) : [];
  view.setBrush([{ at, radius }, ...others.map((o) => ({ at: o, radius })), ...shown.map((o) => ({ at: o, radius }))]);
  dirty = true;
}
function sculptRingOff(): void { view.setBrush([]); dirty = true; }
function sculptDab(x: number, y: number, brush: Brush): void {
  const at = sculptAt(x, y), c = sculptBar.choice;
  if (!at || !sculptStroke) return;
  sculptStroke.radius ??= brushRadius(at); // (one size for the whole of a stroke, however the depth changes along it)
  sculptJob!.dab(brush, at as [number, number, number], sculptStroke.radius, c.strength, c.over, c.mirror, c.fit);
}
const OPPOSITE: Record<string, Brush> = { add: "sub", sub: "add", inflate: "deflate", crease: "ridge", pinch: "spread" };
/** Grab: what was taken hold of follows the pointer across the plane that faces the eye there. */
function sculptDrag(x: number, y: number): void {
  const h = sculptStroke?.hold;
  if (!h) return;
  const { o, d } = projector(state.cam, view.size().w, view.size().h).ray(x, y);
  const down = d[0] * h.n[0] + d[1] * h.n[1] + d[2] * h.n[2];
  if (Math.abs(down) < 1e-6) return;
  const far = ((h.at[0] - o[0]) * h.n[0] + (h.at[1] - o[1]) * h.n[1] + (h.at[2] - o[2]) * h.n[2]) / down;
  const by: [number, number, number] = [o[0] + d[0] * far - h.at[0], o[1] + d[1] * far - h.at[1], o[2] + d[2] * far - h.at[2]];
  sculptJob!.drag(by);
  view.setBrush([{ at: [h.at[0] + by[0], h.at[1] + by[1], h.at[2] + by[2]], radius: sculptStroke!.radius! }]);
  sculptDraw();
  dirty = true;
}
/** The pointer and the keys while sculpting; true when the event was taken and the view is not to have it. */
function sculptInput(raw: RawInput): boolean {
  if (!sculptJob) return false;
  const listOpen = menu.open || ring.open;
  if (raw.kind === "down") sculptBar.close(); // (a press on the view puts an open window away, whatever is in hand)
  if (sculptBar.choice.empty && !sculptStroke && raw.kind !== "key") return false; // (an empty hand only looks; its keys are still the mode's)
  // (Ctrl and the wheel size the brush. A trackpad's pinch also says Ctrl, with no key down: it goes on zooming)
  if (raw.kind === "key" && (raw.key === "Control" || raw.key === "Meta")) { sculptCtrl = raw.down; return false; }
  if (raw.kind === "wheel") {
    if (!raw.mods.ctrl) sculptCtrl = false;
    if (!sculptCtrl || listOpen || sculptStroke) return false;
    const px = raw.dy * [1, 33, 300][raw.unit]!;
    sculptBar.resize(sculptBar.choice.size * Math.exp(-Math.max(-150, Math.min(150, px)) * 0.0015));
    sculptRing(raw.x, raw.y);
    return true;
  }
  if (raw.kind === "key") {
    if (!raw.down || listOpen) return false; // (an open list takes its own keys)
    if (raw.key.toLowerCase() === "f" && !raw.mods.ctrl && !raw.mods.alt) { if (sculptSizing) sizingOff(); else if (sculptPointer && !sculptStroke && !sculptBar.choice.empty) { sculptSizing = { x: sculptPointer[0], from: sculptBar.choice.size }; say(t(SIZING)); } }
    else if (!raw.mods.ctrl && !raw.mods.alt && ["+", "=", "-", "_"].includes(raw.key)) say(t("Brush strength: {0}%", sculptBar.strengthen(raw.key === "-" || raw.key === "_" ? -1 : 1)));
    else if (raw.mods.ctrl && (raw.key.toLowerCase() === "z" || raw.key.toLowerCase() === "y")) sculptStep(raw.key.toLowerCase() === "y" || raw.mods.shift ? "redo" : "undo");
    else return raw.key === "Delete" || raw.key === "Backspace";
    return true;
  }
  if (raw.kind !== "down" && raw.kind !== "move" && raw.kind !== "up" && raw.kind !== "cancel") return false;
  if (sculptStroke && raw.id !== sculptStroke.id) { // (a second finger: it was not a stroke, and the two are the view's)
    if (sculptStroke.moved < 25) sculptJob.abort(); else sculptJob.end();
    sculptStroke = null; sculptDraw(); sculptRingOff(); if (!sculptJob.pending?.()) keepDraft();
    if (sculptPress) for (const i of recognizer.feed(sculptPress)) dispatch(i);
    sculptPress = null;
    return false;
  }
  if (sculptSizing && !sculptStroke) {
    if (raw.kind === "down") { sizingOff(); return true; } // (the press that keeps the size does not brush)
    if (raw.kind === "move") {
      sculptBar.resize(sculptSizing.from + raw.x - sculptSizing.x);
      if (sculptPointer) sculptRing(...sculptPointer); // (the disc stays where it was, and grows)
      return true;
    }
  }
  if (raw.kind === "down") {
    if (sculptPress || listOpen || raw.button !== 0 || !sculptAt(raw.x, raw.y)) return false; // (with a list open, a press beside it closes it)
    const chosen = sculptBar.choice.brush;
    const grabbing = chosen === "grab" && !raw.mods.shift;
    const brush: Brush = raw.mods.shift || chosen === "grab" ? "smooth" : raw.mods.ctrl ? OPPOSITE[chosen] ?? chosen : chosen;
    sculptPress = raw;
    sculptStroke = { id: raw.id, x: raw.x, y: raw.y, brush, moved: 0, aim: [raw.x, raw.y] };
    sculptJob.stroke();
    if (grabbing) {
      const at = sculptAt(raw.x, raw.y)!, c = sculptBar.choice;
      sculptStroke.radius = brushRadius(at);
      sculptStroke.hold = { at, n: projector(state.cam, view.size().w, view.size().h).ray(raw.x, raw.y).d as Vec3 };
      sculptJob.grab(at as [number, number, number], sculptStroke.radius, c.over, c.mirror);
      view.setBrush([{ at, radius: sculptStroke.radius }]);
    } else {
      sculptDab(raw.x, raw.y, brush);
      sculptRing(raw.x, raw.y);
    }
    sculptDraw();
    return true;
  }
  if (!sculptStroke) { if (raw.kind === "move") sculptRing(raw.x, raw.y); else sculptPress = null; return false; }
  if (raw.kind === "move") {
    // (a touch every fifth of the brush's radius of the way, however fast the pointer moves; no more than a dozen at once)
    // (the brush follows the pointer a little behind, so the hand's wobble does not show as lumps)
    const s = sculptStroke;
    if (s.hold) { s.moved = Math.max(s.moved, Math.hypot(raw.x - s.x, raw.y - s.y)); sculptDrag(raw.x, raw.y); return true; }
    s.aim = [s.aim[0] + 0.5 * (raw.x - s.aim[0]), s.aim[1] + 0.5 * (raw.y - s.aim[1])];
    const dx = s.aim[0] - s.x, dy = s.aim[1] - s.y, far = Math.hypot(dx, dy);
    const gap = Math.max(3, sculptBar.choice.size * DAB_SPACING), steps = Math.floor(far / gap);
    for (let i = Math.max(1, steps - 11); i <= steps; i++) sculptDab(s.x + (dx * i * gap) / far, s.y + (dy * i * gap) / far, s.brush);
    if (steps) { s.x += (dx * steps * gap) / far; s.y += (dy * steps * gap) / far; s.moved += steps * gap; sculptDraw(); }
    sculptRing(raw.x, raw.y);
    return true;
  }
  const edging = sculptStroke.brush === "edge";
  if (sculptStroke.hold && sculptStroke.moved < 3) sculptJob.abort(); else sculptJob.end(); // (a grab not drawn anywhere is nothing done)
  sculptStroke = null; sculptPress = null; sculptDraw(); if (!sculptJob.pending?.()) keepDraft(); // (a stroke still on its thread is kept when it arrives)
  const unridged = sculptJob.why?.(); // (a ridge is worked only now, so only now can it be said that there was none)
  if (unridged && edging) say(unridged === "short" ? "Clean edge: drag further along the edge" : "Clean edge: no edge found under the drag");
  else if (unridged) say(unridged === "wide" ? "Rebuild blend: paint a smaller area" : unridged === "short" ? "Ridge: drag further along it" : "Ridge: no two sides meet under the drag");
  if (raw.device === "touch") { sculptPointer = null; sculptRingOff(); }
  return true;
}
// Slash (`dec_slash`): while it is in hand a drag across the view cuts the part along it; each drag is its own History step. The cross takes back what was slashed since it was taken up, Done keeps it.
let slashStroke: { id: number; points: [number, number][] } | null = null;
let slashPress: Extract<RawInput, { id: number }> | null = null; // (kept for the view, should a second finger come)
const slashUi = createSlashUi(document.body, (what) => {
  const command = slashChange(scene(state.session), what);
  if (command) slashRun(command);
});
for (const el of slashUi.els) toolChip.add(el);
let trimPoints = false; // (how the trim tool draws: a drag, or point by point as the Part cutter does)
let trimPick: TrimPick | null = null; // (the section chosen for the next trim, where the newest one was not there to take it)
let trimAsking = false; // ("From a sketch" was chosen: the next drawn shape selected is the section)
/** A section chosen: the newest trim takes it, else the next one does. */
function useTrim(pick: TrimPick): void {
  const command = moldingChange(scene(state.session), pick);
  trimPick = command ? null : pick;
  trimAsking = false;
  if (command) slashRun(command);
  dirty = true;
}
// the moulding catalog (`dec_moulding_catalog`): opened from the ⋯ list, or from the trim's button; one's own are kept in this browser
const MOULDINGS_KEY = "cad.mouldings", MOULDING_SIZE_KEY = "cad.mouldings.stock";
let mouldingsFromBar = false;
const myMouldings = (): Moulding[] => savedMouldings(webStore.get(MOULDINGS_KEY));
const keepMouldings = (list: readonly Moulding[]): void => { if (!webStore.set(MOULDINGS_KEY, mouldingsText(list))) say("Not kept: the browser's storage is full"); };
function showMouldings(fromBar: boolean): void {
  mouldingsFromBar = fromBar;
  const mine = myMouldings(), last = fromBar ? moldingChoice(scene(state.session)) : null;
  const now = last ?? trimPick;
  const chosen = !now ? "" : now.profile !== "own" ? now.profile : [...CATALOG.flatMap((g) => g.mouldings), ...mine].find((m) => m.name === now.name)?.id ?? "";
  mouldings.show({ groups: CATALOG, mine, chosen, stock: webStore.get(MOULDING_SIZE_KEY) === "1", canSave: !!drawnSection(scene(state.session), state.session.click.selection)?.ok });
}
const mouldings = createMouldings({
  pick(id) {
    const m = [...CATALOG.flatMap((g) => g.mouldings), ...myMouldings()].find((x) => x.id === id);
    if (!m) return;
    const pick = mouldingPick(m, webStore.get(MOULDING_SIZE_KEY) === "1");
    if (mouldingsFromBar) return useTrim(pick); // (the newest trim takes it)
    trimAsking = false;
    if (slashing?.trim) { trimPick = pick; dirty = true; return; }
    if (!Object.values(scene(state.session).parts).some((p) => p.kind === "body")) return say("make or import a body first");
    if (state.exploded !== null) return say(EXPLODED_SAYS);
    slashOpen(true, pick);
  },
  size(stock) { webStore.set(MOULDING_SIZE_KEY, stock ? "1" : "0"); showMouldings(mouldingsFromBar); },
  sketch() {
    if (state.partCut?.trim) { state = layDrawnTrim(state); trimPoints = false; }
    if (!slashing) slashOpen(true);
    trimAsking = !!slashing;
    if (trimAsking) say("Click the drawn shape to use as the trim");
  },
  save(name) {
    const got = drawnSection(scene(state.session), state.session.click.selection);
    if (!got?.ok) return say(got ? got.why : "Select a drawn shape, then save it here");
    const mine = myMouldings();
    keepMouldings([...mine, mouldingOf(mine, name, got.pick)]);
    showMouldings(mouldingsFromBar);
  },
  remove(id) { keepMouldings(myMouldings().filter((m) => m.id !== id)); showMouldings(mouldingsFromBar); },
});
const moldingBar = createMoldingBar((what) => {
  if (what === "catalog") return showMouldings(true);
  if (what === "draw") {
    trimPoints = !trimPoints;
    if (trimPoints) { slashEnd(); state = startTrimDrawing(state); }
    else { if (state.partCut?.trim) state = layDrawnTrim(state); slashOpen(true); }
    saidAgain(); dirty = true; return;
  }
  const command = moldingChange(scene(state.session), what);
  if (command) slashRun(command);
});
for (const el of moldingBar.els) toolChip.add(el);
function slashRun(command: Command): void {
  state = { ...state, session: run(state.session, command, { watchAll: true }) };
  saidAgain();
  dirty = true;
}
function slashOpen(trim = false, pick: TrimPick | null = null): void {
  const picked = trim ? state.session.click.selection.flatMap((r) => { const p = linePoints(scene(state.session), r); return p ? [p] : []; }) : [];
  // (a drawn shape selected with the lines is the section to run along them)
  const drawn = trim ? drawnSection(scene(state.session), state.session.click.selection) : null;
  if (!putDown()) return;
  if (state.op) { state = doApply(state); dirty = true; }
  if (busyNow(state)) return say("Slash: finish what is open first");
  state = { ...state, session: { ...state.session, click: { ...state.session.click, selection: [] } } };
  if (pick) trimPick = pick; else if (drawn?.ok) trimPick = drawn.pick;
  if (trim && picked.length) { slashing = { from: state.session.history.cursor, trim }; trimAlong(picked, false); dirty = true; return; }
  if (trim && trimPoints) { state = startTrimDrawing(state); saidAgain(); dirty = true; return; }
  slashing = { from: state.session.history.cursor, trim };
  dirty = true;
  say(trim ? "Drag along a part to lay trim" : "Drag across the part to slash it");
}
function slashEnd(): void { trimAsking = false; slashing = null; slashStroke = null; slashPress = null; slashUi.drag([]); dirty = true; }
function slashCancel(): void {
  const from = slashing?.from ?? Infinity, trim = !!slashing?.trim;
  slashEnd();
  const count = state.session.history.cursor - from;
  for (let n = count; n > 0; n--) dispatch({ type: "undo" });
  if (count > 0) { slashKept = { from, count, trim }; state = { ...state, canceled: canceledNow(state, null, "slash") }; dirty = true; }
}
function slashCut(points: readonly [number, number][]): void {
  const answer = state.session.outcome.kernel;
  if (!answer?.mesh || answer.stale) return say("Slash: wait for the model to be worked out, then try again");
  const pj = projector(state.cam, view.size().w, view.size().h), b = basis(state.cam), mid = view.size();
  const made = slashCommand(scene(state.session), answer.mesh.vertices, { right: b.right as [number, number, number], up: b.up as [number, number, number], forward: pj.ray(mid.w / 2, mid.h / 2).d as [number, number, number], ray: (x, y) => pj.ray(x, y) }, points);
  if (!made.ok) return say(made.why);
  slashRun(made.command);
}
const rayAt = (x: number, y: number) => projector(state.cam, view.size().w, view.size().h).ray(x, y) as { o: [number, number, number]; d: [number, number, number] };
function trimDraw(points: readonly [number, number][]): void {
  const answer = state.session.outcome.kernel;
  if (!answer?.mesh || answer.stale) return say("Traced trim: wait for the model, then try again");
  // (the drag is sampled closely, so that a quick one still follows the surface)
  const dense = points.flatMap((p, i) => {
    const next = points[i + 1];
    if (!next) return [p];
    const n = Math.max(1, Math.ceil(Math.hypot(next[0] - p[0], next[1] - p[1]) / 6));
    return Array.from({ length: n }, (_, k) => [p[0] + ((next[0] - p[0]) * k) / n, p[1] + ((next[1] - p[1]) * k) / n] as [number, number]);
  });
  const made = moldingCommand(scene(state.session), answer, dense.map(([x, y]) => rayAt(x, y)), trimPick);
  if (!made.ok) return say(made.why);
  trimPick = null;
  slashRun(made.command);
}
/** The trim laid along lines: picked edges and sketch lines. */
function trimAlong(lines: [number, number, number][][], extend: boolean): void {
  const answer = state.session.outcome.kernel;
  if (!answer?.mesh || answer.stale) return say("Traced trim: wait for the model, then try again");
  const made = moldingAlong(scene(state.session), answer, lines, extend, trimPick);
  if (!made.ok) return say(made.why);
  trimPick = null;
  for (const command of made.commands) slashRun(command);
}
/** The line or circle at a place on the screen. */
function lineUnder(x: number, y: number): Ref | null {
  const sc = scene(state.session), pj = projector(state.cam, view.size().w, view.size().h);
  return candidatesAt(sc, pj.view(x, y), pickOpts(state)).map((c) => c.ref).find((r) => sc.parts[r]?.kind === "line" || sc.parts[r]?.kind === "circle") ?? null;
}
/** The pointer and the keys while slashing; true when the event was taken and the view is not to have it. */
function slashInput(raw: RawInput): boolean {
  if (!slashing) return false;
  const listOpen = menu.open || ring.open;
  if (raw.kind === "key") {
    return false;
  }
  if (raw.kind !== "down" && raw.kind !== "move" && raw.kind !== "up" && raw.kind !== "cancel") return false;
  if (slashStroke && raw.id !== slashStroke.id) { // (a second finger: it was not a slash, and the two are the view's)
    slashStroke = null; slashUi.drag([]);
    if (slashPress) for (const i of recognizer.feed(slashPress)) dispatch(i);
    slashPress = null;
    return false;
  }
  if (raw.kind === "down") {
    if (slashPress || listOpen || raw.button !== 0 || trimAsking || (slashing.trim && !onPart(state.session.outcome.kernel, rayAt(raw.x, raw.y)) && !lineUnder(raw.x, raw.y))) return false; // (a trim is begun on the part: elsewhere the view is turned)
    slashPress = raw;
    slashStroke = { id: raw.id, points: [[raw.x, raw.y]] };
    return true;
  }
  if (!slashStroke) { if (raw.kind !== "move") slashPress = null; return false; }
  if (raw.kind === "move") {
    const last = slashStroke.points[slashStroke.points.length - 1]!;
    if (Math.hypot(raw.x - last[0], raw.y - last[1]) >= 3) { slashStroke.points.push([raw.x, raw.y]); slashUi.drag(slashStroke.points); }
    return true;
  }
  const points = slashStroke.points;
  slashStroke = null; slashPress = null; slashUi.drag([]);
  if (raw.kind === "up" && points.some((p) => Math.hypot(p[0] - points[0]![0], p[1] - points[0]![1]) > 12)) (slashing.trim ? trimDraw : slashCut)(points);
  else if (raw.kind === "up" && slashing.trim) { // (a press that stays, on an edge or a line: the trim goes along it)
    const line = lineUnder(raw.x, raw.y), sc = scene(state.session), p = line ? sc.parts[line] : undefined;
    // (a rim in two halves is taken whole, as picking it does)
    const runs = [line, p?.kind === "line" ? p.twin : undefined].flatMap((r) => { const run = r ? linePoints(sc, r) : null; return run ? [run] : []; });
    if (runs.length) trimAlong(runs, true);
  }
  return true;
}
async function textFlow() {
  const editing = textOfSelection(scene(state.session), selection(state.session));
  let start = textStart(editing, lastText) as unknown as Values, faults: Record<string, string> = {}, a: ReturnType<typeof textAnswered>, said = "";
  for (;;) { // a refused answer keeps the panel, and the words, with the field flagged: one refused as it is typed, or by what is made from the text
    const answers = await dialog.open((v) => textDialog(v as unknown as TextAnswers, editing, scene(state.session), faults), start);
    unsay(said);
    if (!answers) return;
    a = textAnswered(answers);
    if (!a.ok) { start = answers; faults = { [textFieldOf(a.error)]: a.error }; say(said = a.error); continue; }
    if (!editing || a.value.place === "click") break;
    const was = textOfSelection(scene(state.session), selection(state.session)); // (the text as it is now: the question was open for a while)
    const change = was?.id === editing.id ? textChanged(scene(state.session), was, a.value) : null;
    if (!change) break;
    const next = run(state.session, change.command, change.watch ? { watchAll: true } : {});
    // (refused, told by the history being the one it was: what `run` says is shown, with what it offers; kept: the letters are selected, and a message `run` gave with the change is the one shown, `textKept`)
    const refused = textRefused(state.session, next);
    state = { ...state, session: refused ? (next.message ? next : { ...next, message: TEXT_WORDS.refused }) : textKept(next, change.select, change.said) };
    if (refused) saidAgain();
    dirty = true;
    lastText = { font: a.value.font, height: a.value.height, angle: a.value.angle };
    if (!refused) return;
    start = answers; faults = { words: state.session.message! }; said = state.session.message!;
  }
  lastText = { font: a.value.font, height: a.value.height, angle: a.value.angle };
  const was = editing ? textOfSelection(scene(state.session), selection(state.session)) : null; // (the text as it is now: the question was open for a while)
  if (editing && was?.id !== editing.id) return say("Text: the text that was being changed is not selected any more");
  if (!was || a.value.place === "click") { state = armTextTool(state, textState(a.value, was ?? undefined), performance.now(), was?.plane ?? null); dirty = true; return; }
  say("Text: nothing was changed");
}
const LASER_KEY = "cad.laserOptions";
const LIB_KEY = "cad.library";
/** Laser cut (`in_569`, `in_571`, `dec_laser_outline_route`): which machine (the project's copy of the last one used, the user's own, or a new one), a dialog made from the route's own settings and started from the last plan for this drawing, the route run, the findings read before the file is saved; the project keeps a copy of the machine and the plan, the library keeps the machine. */
async function laserDialogFlow() {
  const part = flatSnapshot(state.session);
  if (!part.ok) return say(part.error);
  let lib = parseLibrary(webStore.get(LIB_KEY)).library;
  const sc = scene(state.session);
  const choices = machineChoices(sc, lib, part.value.id);
  let choice = choices[0]!;
  if (choices.length > 1) {
    const which = await dialog.open((v) => machineDialog(choices, v as unknown as { machine: string; remove: boolean }), { machine: choice.id, remove: false } as unknown as Values);
    if (!which) return;
    choice = choices.find((c) => c.id === which.machine) ?? choice;
    if (which.remove && choice.from === "library" && choice.machine) {
      lib = removeMachine(lib, choice.machine.id);
      keepTyped(LIB_KEY, libraryText(lib));
      return say(`${choice.machine.name} is out of your library (projects that used it keep their copy)`);
    }
  }
  let last: LaserValues = {};
  try { last = JSON.parse(webStore.get(LASER_KEY) ?? "{}"); } catch { /* not kept, or not readable: the usual */ }
  const rows = tableRows(lib.settings, choice.machine?.id ?? "");
  const layers = marksSummary(sc, part.value.id);
  let start = startValues(sc, part.value.id, choice, last) as unknown as Values, faults: Record<string, string> = {}, answers: Values | null, said = "";
  for (;;) { // asked again, with the field red and the reason under it, until a machine could work with the answers or they are given up: no file is made of impossible ones
    answers = await dialog.open((v) => laserDialog(v as LaserValues, rows, layers, faults), start);
    unsay(said);
    if (!answers) return;
    faults = laserFaults(answers as LaserValues, rows);
    const bad = Object.keys(faults)[0];
    if (!bad) break;
    start = answers;
    const field = laserDialog(answers as LaserValues, rows, layers).fields.find((f) => f.id === bad)?.label ?? bad;
    say(said = t("Laser cut: {0}: {1}", translateText(field) ?? field, t(faults[bad]!).toLowerCase())); // (each piece is put in the language on its own: a pattern over the whole line left them English)
  }
  const typed = { ...answers, forPart: part.value.id, forChoice: choice.id };
  keepTyped(LASER_KEY, JSON.stringify({ ...typed, unsaved: true })); // (the window refills with what was typed; the machine and the project's copy wait for the file to be saved)
  const r = runLaser(state.session, answers as LaserValues, [...lib.machines, ...projectMachines(sc)], lib.settings);
  if (!r.ok) return say(r.error);
  const { run: ran, file, summary, machine } = r.value;
  if (!file) return say("nothing was planned: " + (ran.findings[0]?.message ?? "no lines to cut"));
  if (ran.toolpath) { state = { ...state, preview: { toolpath: ran.toolpath, at: 1 } }; dirty = true; } // (the toolpath is shown over the drawing while the findings are read and after the file is saved, `in_570`)
  if (ran.findings.length || ran.warnings.length) {
    const go = await dialog.open(() => findingsDialog(ran.findings, summary), {});
    if (!go) return say("the file was not saved");
  }
  webFiles.saveBytes(file.name, file.bytes, file.mime);
  keepTyped(LASER_KEY, JSON.stringify(typed));
  state = { ...state, session: run(state.session, { type: "batch", commands: recordCommands(r.value) }) }; // (the project keeps the machine's copy and the plan)
  if (answers.remember !== false) { const kept = saveMachine(lib, machine); if (kept.ok) { lib = kept.value; keepTyped(LIB_KEY, libraryText(lib)); } }
  const row = rowFrom(answers as LaserValues, machine, lib.settings); // (the person's own numbers, kept under a material and a thickness, `in_573`)
  if (row.ok && row.value) { const kept = saveSettings(lib, row.value); if (kept.ok) { lib = kept.value; keepTyped(LIB_KEY, libraryText(lib)); } }
  say(row.ok ? `laser file saved: ${summary}` : row.error);
}
/** Laser layers (`in_603`): what the selected lines are for in the laser route (cut, scored, engraved). It is the route's own mark, kept in the project's manufacturing section: the drawing does not change (`prin_manufacture_agnostic`). */
async function laserLayersFlow() {
  const why = whyNoLayers(state.session);
  if (why) return say(why);
  const a = await dialog.open((v) => layersDialog(state.session, v as unknown as { role: string }), { role: "score" } as unknown as Values);
  if (!a) return;
  const c = layersCommand(state.session, String(a.role));
  if (!c.ok) return say(c.error);
  state = { ...state, session: run(state.session, c.value) };
  say(a.role === "cut" ? "the selected lines are cut again (no mark)" : a.role === "score" ? "the selected lines are scored in the laser route" : "the selected lines are engraved in the laser route");
}
/** The person's laser table (`in_573`): the rows of numbers they have kept, and a way to take one out. Rows are added from the laser dialog. */
async function laserTableFlow() {
  let lib = parseLibrary(webStore.get(LIB_KEY)).library;
  if (!lib.settings.length) return say("your table has no rows yet: save one from the laser cut dialog");
  const a = await dialog.open((v) => tableDialog(lib.settings, v as unknown as { row: string; remove: boolean }), { row: lib.settings[0]!.id, remove: false } as unknown as Values);
  if (!a || !a.remove) return;
  lib = removeSettings(lib, String(a.row));
  keepTyped(LIB_KEY, libraryText(lib));
  say("the row is out of your table");
}
// Dropping files on the page imports them, one after the other, each asking its own options (`dec_exchange_gaps`).
let dropping = false;
// a file held over the page: the page says it will take it (`files-13`: nothing changed on the page while a file was held over it)
const dropHint = document.createElement("div");
dropHint.textContent = "Drop the file here to import it";
dropHint.style.cssText = `position:fixed;inset:10px;border:${lineOf(C.teal, "heavy", "dashed")};border-radius:${RADIUS.card};background:${C.tealVeil};color:${C.tealStrong};font:${fontOf("large", "strong")};display:none;align-items:flex-end;justify-content:center;padding-bottom:${SPACE.section};pointer-events:none;z-index:${LAYER.drop}`;
document.body.appendChild(dropHint);
let dropTimer: ReturnType<typeof setTimeout> | undefined;
const hideDrop = () => { dropHint.style.display = "none"; clearTimeout(dropTimer); };
window.addEventListener("dragover", (e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; dropHint.textContent = catalogue.active || scan2d.active || scan3d.active || scanViews.active ? "Drag and drop a picture here" : "Drop the file here to import it"; dropHint.style.display = "flex"; clearTimeout(dropTimer); dropTimer = setTimeout(hideDrop, 400); } }); // (dragover repeats while the file is held; a pause of it means it left)
window.addEventListener("drop", (e) => {
  hideDrop();
  const files = Array.from(e.dataTransfer?.files ?? []);
  if (!files.length) return;
  e.preventDefault();
  if (catalogue.active) return catalogue.drop(files[0]!);
  if (scan2d.active) return scan2d.drop(files[0]!);
  if (scan3d.active) return scan3d.drop(files[0]!);
  if (scanViews.active) return scanViews.drop(files[0]!);
  if (dropping) return say("a file is being imported: drop the next one when its dialog is done");
  dropping = true;
  void (async () => {
    try { for (const f of files) await importDialogFlow({ name: f.name, bytes: new Uint8Array(await spinner.wrap("Reading the file", f.arrayBuffer())) }); } finally { dropping = false; }
  })();
});
const FLAT_OR_NOT = (f: string): string => (f === "3mf" ? "3MF" : f.toUpperCase());
/** Import (`dec_import`, `dec_import_mesh`, `dec_import_export_menu`): choose a file, say how it is to come in (units, scale, where), and it is added as one step to undo. */
/** ⋯ then Open… (it was Projects… before `in_2728`): the projects kept in this browser, newest first; a choice opens it (the one being worked on is written first). Above them a new project, a name for the one open and the way to delete one (`in_2689`, `print-projects-cannot-be-named`); `mode` "delete": the same list, a choice deletes it after a question. */
async function projectsList(mode: "open" | "delete" = "open") {
  const list = await spinner.wrap("Reading the projects", projects.list());
  const ago = (t: number) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? "just now" : m < 90 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
  const projectLine = (m: (typeof list)[number], when: string): { label: string } => { // (each a whole text, one step and many, so each can be translated, `dec_languages`)
    const here = m.id === projects.id ? "● " : "", waiting = m.pending ? ["", "not on the server"].join(" · ") : "";
    const steps = m.steps === 1 ? "1 step" : `${m.steps} steps`;
    return { label: `${here}${clipName(m.name, 40)} · ${steps} · ${when}${waiting}` }; // (a long name cut with "…": the list grew as wide as the name and left the window, `in_4151`)
  };
  const top = [{ id: "import", label: "‹ Back", enabled: true, why: null }];
  menu.again([], [...top, ...(list.length ? list.map((m) => ({ id: `project:${m.id}`, ...projectLine(m, ago(m.changedAt)), enabled: m.id !== projects.id, why: "this is the project open now", ...(m.id !== projects.id ? { trash: `projectdel:${m.id}` } : {}) })) : [{ id: "projects", label: "No projects kept yet", enabled: false, why: "a project is kept here from its first step" }])]);
}
/** A new, empty project: the one left is written first and stays in the list (`dec_save_on_every_edit`). */
function projectNew() {
  if (reading) return;
  openingGhosts = null; adopt(createSession(engine), { name: projects.freshName() });
  fitUntil = 0; // (nothing to frame: the first thing drawn does not pull the camera to itself)
  say("a new project: the one before is kept, ⋯ then Open opens it again");
}
/** The name is kept (from the dialog, or the History list's corner, `in_2752`). */
function projectRenameTo(typed: string) {
  const name = typed.trim();
  if (!name) return say("the project keeps its name: no name was typed");
  projects.rename(name);
  const h = state.session.history;
  projects.edit(() => keptText(), h.commands.length); // (the store's row takes the name with this write; an empty project is not kept, and has the name when its first step is)
  say(`this project is now called ${name}`);
}
/** A project chosen in the delete list is taken out of this browser's store, after a question: there is no way back but a file exported before. */
async function projectDelete(pid: string) {
  const kept = await spinner.wrap("Reading the project", projects.load(pid));
  if (!kept) return say("that project is not in this browser any more");
  if (pid === projects.id) return say("this is the project open now: open another one first");
  const ok = await dialog.open(() => ({ title: "Delete project?", ok: "Delete", fields: [{ id: "about", label: "Project", type: "text" as const, readonly: true, value: `${kept.meta.name}: ${kept.meta.steps === 1 ? "1 step" : `${kept.meta.steps} steps`}`, note: "It is removed from this browser for good. Files exported from it are unaffected." }] }), {});
  if (!ok) return;
  if (pid === projects.id) return say("this is the project open now: open another one first");
  await spinner.wrap("Deleting the project", projects.remove(pid));
  void openedStore?.removeProject(pid);
  autosave.forget(pid); // (the copies kept of it for a crash, this session's and the one before's, are not offered back after it was deleted on purpose)
  say(`deleted ${kept.meta.name}`);
}
async function projectOpen(pid: string, quiet = false) {
  if (reading) return; // (one file at a time, `in_3097`)
  const release = reads.hold(); // (from the read of the store until the project is taken up)
  try {
    const end = spinner.begin("Opening the project", { delayMs: 0 }); // (the read of the store and the opening are one wait, `in_2817`)
    let kept: Awaited<ReturnType<typeof projects.load>>, r: Awaited<ReturnType<typeof openProjectText>> | null = null;
    try {
      await projects.flush();
      kept = await projects.load(pid);
      if (!kept) return say("that project is not in this browser any more");
      r = await openProjectText(kept.text);
    } finally { end(); }
    if (r.ok) { adopt(r.value, { id: pid, name: kept.meta.name }); if (!quiet) say(`opened ${kept.meta.name}`); } else { openingGhosts = null; say(r.error); }
  } finally { release(); }
}
/** The project the person is in is kept, to put back when the tutorial is closed or finished (`in_3086`). The blank page a reload starts on does not take the place of one already kept: closing would then bring back nothing. */
function learnKeepFrom(): void {
  const work = state.session.history.commands.length > 0;
  if (!work && webStore.get(LEARN_FROM_KEY)) return;
  webStore.set(LEARN_FROM_KEY, projects.id);
  webStore.set(LEARN_CAM_KEY, JSON.stringify(state.anim?.to ?? state.cam));
  webStore.set(LEARN_HID_KEY, work ? "1" : "");
}
/** The tutorial plays again after a pause put the practice project aside: it is opened as it was. Null when nothing was put aside. */
function learnBack(): Promise<boolean> | null {
  const away = webStore.get(LEARN_AWAY_KEY);
  if (!away) return null;
  webStore.set(LEARN_AWAY_KEY, "");
  if (projects.id === PRACTICE_ID) return null;
  return (async () => {
    if (away !== "1" || !(await projects.load(PRACTICE_ID))) return false;
    learnKeepFrom();
    await projectOpen(PRACTICE_ID);
    return projects.id === PRACTICE_ID;
  })();
}
/** The tutorial was closed or finished while the practice project is on the page: the project the person had open when it began is put back (it was written when the practice part came, so nothing of it was lost), or a new empty one if it had nothing kept (`in_3086`). */
async function learnLeave(): Promise<void> {
  const from = webStore.get(LEARN_FROM_KEY);
  if (!from) return;
  webStore.set(LEARN_FROM_KEY, "");
  if (projects.id !== PRACTICE_ID) return; // (the person has opened another project since: it stays)
  await projects.flush();
  if (await projects.load(from)) {
    await projectOpen(from, true); // (quietly: the person opened nothing)
    const cam = webStore.get(LEARN_CAM_KEY);
    if (cam && projects.id === from) { state = { ...state, cam: JSON.parse(cam) as AppState["cam"], anim: null, mixT0: null }; fitUntil = 0; dirty = true; } // (the view as it was left, not one fitted afresh)
  }
  else { adopt(createSession(engine), { name: projects.freshName() }); fitUntil = 0; }
}
/**
 * A file that waits for the click that says where it goes (`dec_feature_assembly_aids`, `in_2704`: a file came in where it says itself, at the origin and on top of what was there). The next click in the
 * view puts it there: on the face under the pointer, else on the ground (the XY plane). A drag still turns the view; Esc gives it up.
 */
let pendingInsert: { name: string; bytes: Uint8Array; answers: ImportOptions } | null = null;
let insertTap: Extract<RawInput, { id: number }> | null = null;
/** The cross of the waiting file's entry in the bar: the file is let go (what Esc does, for a screen with no keys, `in_2815`). */
const INSERT_LEAVE_ID = "assembly:insert:leave";
/** Something is open that takes the clicks in the view or is being made: a file does not wait for its click through it. */
const busyNow = (s: AppState): boolean => !!(s.repick || s.op || s.tool || s.repeat || s.sketchOn || s.motion || s.picking || s.awaiting || s.cut || s.preview || s.stepEdit);
/** The file that waited for its click is let go, and that is said (after what was just said, when `after`). */
function dropInsert(why = "", after = false): void {
  if (!pendingInsert) return;
  const was = pendingInsert.name, before = after ? state.session.message : null;
  pendingInsert = null; insertTap = null;
  say(`${before ? `${before}. ` : ""}${why ? `${was} was not inserted: ${why}` : `${was} was not inserted`}`);
}
/** While a file waits for its click the bottom line says so (and the bar has its cross to let it go, `in_2815`): the sign that the next click in the view is the file's (as the Fastener tool's panel is the sign of that tool). */
function withWaitingFile<N extends { kind: string }>(list: readonly N[], touch: boolean): N[] {
  if (!pendingInsert || list.some((n) => n.kind === "refusal")) return [...list];
  const said = state.session.message;
  const waits = { kind: "status", text: `${said ? `${said}. ` : ""}${pendingInsert.name} waits for its place: ${verb("click", touch)} a face of a body, or the ground` };
  return [waits as unknown as N, ...list.filter((n) => n.kind !== "status")];
}
/** The point a click at (x, y) is on: the face of a body under it, else where the line of sight meets the ground; null when it meets neither (looking along the ground at the sky). */
function insertPointAt(x: number, y: number): Vec3 | null {
  const pj = projector(state.cam, view.size().w, view.size().h), pv = pj.view(x, y);
  const c = candidatesAt(scene(state.session), pv, pickOpts(state))[0];
  if (c && c.rank === 2 && scene(state.session).parts[c.ref]?.origin === "body") return surfacePoint(pv, c.score);
  const { o, d } = pj.ray(x, y);
  const t = Math.abs(d[2]) > 1e-9 ? -o[2] / d[2] : -1;
  return t > 0 ? [o[0] + d[0] * t, o[1] + d[1] * t, 0] : null;
}
async function insertAt(at: Vec3): Promise<void> {
  const p = pendingInsert;
  if (!p) return;
  pendingInsert = null;
  const from = state.session, gen = projectGen;
  const r = await loading(`Importing ${p.name}`, () => importWith(state.session, p.name, p.bytes, { ...p.answers, place: "click", at }));
  if (movedOn(from, gen)) return say("the model changed meanwhile: try again");
  state = { ...state, session: r.ok ? { ...r.session, message: r.message } : { ...state.session, message: r.error } };
  saidAgain();
  dirty = true;
  if (r.ok) offerDoctor();
}
/** The pointer while a file waits for its place; true when the event was for it and the view is not to have it. A press that moves away is given back to the view as a drag, as the Fastener tool's click is. */
function insertPointer(raw: Extract<RawInput, { id: number }>): boolean {
  if (!pendingInsert || asking() || state.exploded !== null) { insertTap = null; return false; }
  if (insertTap && raw.id !== insertTap.id) { const down = insertTap; insertTap = null; for (const i of recognizer.feed(down)) dispatch(i); return false; } // (a second finger: the first was no click, and the two are the view's)
  if (raw.kind === "down") {
    if (insertTap) { const down = insertTap; insertTap = null; for (const i of recognizer.feed(down)) dispatch(i); return false; }
    if (raw.button !== 0) return false;
    insertTap = raw;
    return true;
  }
  if (!insertTap) return false;
  if (raw.kind === "move") {
    if (Math.hypot(raw.x - insertTap.x, raw.y - insertTap.y) <= (raw.device === "touch" ? settings.input.touchSlopPx : settings.view.clickMovePx)) return true;
    const down = insertTap;
    insertTap = null;
    for (const i of recognizer.feed(down)) dispatch(i); // (it moved away: the press was the beginning of a drag of the view)
    return false;
  }
  const tap = insertTap;
  insertTap = null;
  if (raw.kind !== "up") return true;
  const at = insertPointAt(tap.x, tap.y);
  if (at) void insertAt(at); else say("that click was on neither a face nor the ground");
  return true;
}
async function importDialogFlow(given?: { name: string; bytes: Uint8Array }, /** the choice of "Where" the question opens on (Insert file: where the next click is) */ where?: ImportOptions["place"]) {
  if (reading) return;
  if (state.exploded !== null) return say(EXPLODED_SAYS); // (the exploded view is for looking: nothing comes into the model through the ⋯ list, a key or a dropped file while it is on, `dec_feature_assembly_aids`)
  const taken = (): string | null => (hardware ? "close the Fastener panel first" : busyNow(state) ? "finish what is open first" : null); // (the next click in the view is that tool's, not the file's)
  if (where === "click") { const no = taken(); if (no) return say(`${no}: a file is placed by the next click in the view`); }
  const picked = given ?? (await webFiles.pick(IMPORT_KINDS));
  if (!picked) return;
  await learn.interrupt(); // (before anything is asked about what is there: a file never comes into the practice project, `in_3130`)
  dialog.cancel(); // (a question of the left still open, as when a file is dropped on it, is given up: two open at once would both take Enter)
  const isProject = /\.json$/i.test(picked.name) || new TextDecoder().decode(picked.bytes.slice(0, 40)).includes("cad-project");
  if (!isProject && dctx.open) return say("a model file goes into the 3D model: leave the drawing first (⋯ then 3D modeling)"); // (a drawing takes no import, `in_2717`)
  const name = isProject ? picked.name : await spinner.wrap("Reading the file", nameFor(picked.name, picked.bytes, KIND_OF)); // (a file with no ending, or a wrong one, is read as what is in it, `dec_exchange_gaps`)
  if (!isProject && !KIND_OF(name)) return say(`${picked.name} is not a file the app reads. It imports STEP, IGES, BREP, FreeCAD, STL, 3MF, OBJ, SVG, DXF and projects (.json)`);
  // every file that comes in goes through the one question (`in_2664`): what the file says its units are, and what to do with what is there already: add to it, or replace it
  const there = hasModel(state.session);
  const ctx: ImportContext = { detected: isProject ? null : unitsOf(name, picked.bytes), hasModel: there, kinds: importedKinds(scene(state.session)) };
  let existing: "add" | "replace" = "add";
  let answers: unknown = {};
  if (isProject) { // a project cannot be merged into another: with something there it is asked whether to open it (the project now open is kept in Projects), with nothing there it just opens
    if (there) {
      const ok = await fileBox.open(() => ({ title: "Open project", ok: "Open", stays: true, fields: [{ id: "file", label: "File", type: "text", readonly: true, value: picked.name }, { id: "existing", label: "What is there", type: "choice", value: "replace", choices: [{ value: "replace", label: "Open it as its own project (the open one stays in Recents)" }, { value: "add", label: "Add its bodies to this model (its steps do not come)" }] }] }), { existing: "replace" } as unknown as Values);
      if (!ok) return;
      if ((ok as { existing?: string }).existing === "add") { // (`in_2767`: a part from another project into this model: its final bodies are made as an exact solid file and come in through the import question, where they go and in what units)
        if (dctx.open) return say("a model goes into the 3D model: leave the drawing first (⋯ then 3D modeling)");
        const other = await openProjectText(new TextDecoder().decode(picked.bytes), false);
        if (!other.ok) return say(other.error);
        const made = await exportFile(other.value, engine, "step", undefined, "part.step");
        if (!made.ok) return say(`${picked.name}: ${made.error}`);
        return importDialogFlow({ name: `${picked.name.replace(/(\.cad)?\.json$/i, "") || "project"}.step`, bytes: made.bytes }, where);
      }
    }
  } else {
    let start = { ...IMPORT_DEFAULTS, ...(where ? { place: where } : {}), existing: "add" } as unknown as Values, fault = "", got: Values | null, said = "";
    for (;;) { // a scale that cannot be used keeps the question, with the reason under its field: the file need not be picked again
      got = await fileBox.open((v) => { const d = importDialog(name, v as unknown as ImportOptions & { existing?: "add" | "replace" }, ctx); return fault ? { ...d, fields: d.fields.map((f) => (f.id === "scale" ? { ...f, error: fault } : f)) } : d; }, start);
      unsay(said);
      if (!got) return;
      const k = Number((got as unknown as ImportOptions).scale);
      if (k > 1e-6 && k < 1e4) break;
      start = got; fault = "The scale must be above 0 and below 10000"; say(said = "The scale must be above 0 and below 10000: nothing was imported");
    }
    answers = got;
    existing = (got as { existing?: string }).existing === "replace" ? "replace" : "add";
  }
  if (isProject) {
    const text = new TextDecoder().decode(picked.bytes); // a project (what Export writes first): opened as it was, with the state it carries ignored (`in_1083`)
    const r = await openProjectText(text);
    if (r.ok) { adopt(r.value, { name: picked.name.replace(/(\.cad)?\.json$/i, "") || "Opened project" }); const a = aboutOf(text); say(a ? `opened a project saved by ${a.app}${a.build ? ` build ${a.build}` : ""} on ${a.saved.slice(0, 10)}` : "opened the project"); } else { openingGhosts = null; say(r.error); }
    return;
  }
  if ((answers as ImportOptions).place === "click") {
    if (existing === "replace" && there) answers = { ...(answers as ImportOptions), place: "floor" }; // (into a new, empty project there is nothing to click on: it stands on the XY plane, centred, and the import says so)
    else { // it waits for the click that places it; nothing is read into the model until then
      const no = taken();
      if (no) return say(`${name} was not inserted. ${no[0]!.toUpperCase()}${no.slice(1)}: click in the view to place a file`);
      pendingInsert = { name, bytes: picked.bytes, answers: answers as ImportOptions }; // (the bottom line says that it waits, for as long as it does: `withWaitingFile`)
      return say("");
    }
  }
  if (existing === "replace" && there) { // into a new project: the one left is written first and stays in Projects, nothing is lost (`dec_save_on_every_edit`); if the file cannot be read the project stays as it is
    const r = await loading(`Importing ${name}`, () => importWith(createSession(engine), name, picked.bytes, answers as unknown as ImportOptions));
    if (!r.ok) return say(r.error);
    adopt({ ...r.session, message: r.message }, { name: name.replace(/\.[^.]+$/, "") || "Imported file" });
    offerDoctor();
    return;
  }
  const from = state.session, gen = projectGen;
  const r = await loading(`Importing ${name}`, () => importWith(state.session, name, picked.bytes, answers as unknown as ImportOptions));
  if (movedOn(from, gen)) return say("the model changed meanwhile: try again");
  state = { ...state, session: r.ok ? { ...r.session, message: r.message } : { ...state.session, message: r.error } };
  saidAgain();
  dirty = true;
  if (r.ok) offerDoctor();
}
/** The mesh just imported is looked at for curves to restore (`dec_mesh_restore`). */
function offerDoctor(): void { const last = scene(state.session).steps.at(-1); if (last?.type === "importMesh") void doctor.offer(last.id); }
/** The strip at the bottom with its words and buttons (Exit sketch among them): the bubbles of constraints and numbers stand clear of it (`in_2682`). */
const bottomBarRect = (): DOMRect | null => { const r = document.getElementById("bottombar")?.getBoundingClientRect(); return r && r.height > 0 ? r : null; };
let pointerAt: [number, number] = [innerWidth / 2, innerHeight / 2]; // (where the pointer last was: the ring opened by a key stands there)
addEventListener("pointermove", (e) => { pointerAt = [e.clientX, e.clientY]; }, { passive: true });
/** A body just pasted that the kernel has not answered for yet: it is selected when it arrives, if nothing else was done meanwhile (`in_2689`, `multi-paste-works-once`). */
let selectWhenMade: { refs: Ref[]; cursor: number } | null = null;
let pasteBusy = false; // (a body paste is being made: a Ctrl+V meanwhile is not another paste of a body that is not there yet, `view-08`, `in_4151`)
async function pasteBodiesFlow(plan: NonNullable<ReturnType<typeof pasteBodiesPlan>>): Promise<void> {
  const from = state.session;
  const gen = projectGen;
  const r = await spinner.wrap("Copying the body", frozenCopy(from, engine, plan.ids, plan.shift, plan.label));
  if (movedOn(from, gen)) return say("the model changed meanwhile: paste again");
  if (!r.ok) return say(r.error);
  const sc = scene(r.session);
  // (in the page the new body is in the scene only once the kernel's thread has answered, so `fresh` is empty here: what was copied was then lost, the next Ctrl+V said "nothing is copied", and the copy was left unselected.
  // The copy is kept by the name it will have, and is selected when it arrives, `in_2689`, `multi-paste-works-once`, `print-direct-drag-habits-do-nothing`)
  const pasted = r.fresh.length ? r.fresh.map((f) => { const p = sc.parts[f]; return p?.kind === "body" && p.id ? (`b/${p.id}/o` as Ref) : f; }) : r.expected;
  state = { ...state, menu: null, op: null, tool: null, clipboard: pasted.length ? pasted : state.clipboard, session: { ...r.session, message: "Pasted a copy of its own: it does not follow the original", click: { ...r.session.click, selection: r.fresh } } };
  selectWhenMade = r.fresh.length ? null : { refs: r.expected, cursor: r.session.history.cursor };
  dirty = true;
}
async function independentFlow(): Promise<void> {
  const from = state.session;
  const why = whyNoIndependent(from, selection(from));
  if (why) return say(why);
  const gen = projectGen;
  const r = await spinner.wrap("Making the copies independent", independentOfLast(from, engine));
  if (movedOn(from, gen)) return say("the model changed meanwhile: try again");
  if (!r.ok) return say(r.error);
  state = { ...state, session: { ...r.session, message: r.count === 1 ? "Made 1 independent copy: it no longer follows the original" : `Made ${r.count} independent copies: they no longer follow the original`, click: { ...r.session.click, selection: [] } } };
  saidAgain();
  dirty = true;
}
async function freezeRepeatFlow(f: NonNullable<AppState["freezeRepeat"]>): Promise<void> {
  const from = state.session;
  const gen = projectGen;
  const r = await spinner.wrap("Copying the body", frozenRepeat(from, engine, f.ids, f.places, f.label));
  if (movedOn(from, gen)) return say("the model changed meanwhile: repeat again");
  if (!r.ok) return say(r.error);
  state = { ...state, session: { ...r.session, message: r.count === 1 ? "Made 1 independent copy: it does not follow the original" : `Made ${r.count} independent copies: they do not follow the original`, click: { ...r.session.click, selection: [] } } };
  saidAgain();
  dirty = true;
}
/**
 * A sheet is a world of its own (`in_2747`): while one is open, nothing of the model's input reaches the model. What passes is the chrome both worlds share (undo and redo, which the sheet scopes itself; the ⋯ button and its
 * rows, which are guarded one by one; the panel's close; save and open; the lessons' controls; and Esc, which entering a sheet uses to put the model's work away). Every pointer, wheel, selection, key and tool intent of
 * the model is dropped here, whatever sent it.
 */
const SHEET_PASSES = new Set<string>(["undo", "redo", "escape", "panel", "menu", "menuTurn", "save", "open", "runAction", "learnRestart", "learnHold", "cancelWork"]);
/** Nothing the person can see or has made changed: the history, the selection (by value), the tool, the operation, the menu, the open sketch and the view are the same. */
const stateUnchanged = (a: typeof state, b: typeof state): boolean => a.session.history === b.session.history && sameRefs(a.session.click.selection, b.session.click.selection) && a.tool === b.tool && a.op === b.op && a.menu === b.menu && a.sketchOn === b.sketchOn && a.cam === b.cam;
const sameRefs = (a: readonly unknown[], b: readonly unknown[]): boolean => JSON.stringify(a) === JSON.stringify(b); // (a click makes a new session object each time, with the spot it was at: what counts is the history and the selection by value)
function dispatch(i: Intent, again = false) {
  const moves = i.type !== "hover" && i.type !== "hoverEnd" && i.type !== "dragEnd";
  if (reading) { if (!WHILE_READING.has(i.type)) { if (i.type === "escape") putKeptAway(opening); return; } if (moves) looked = true; }
  else if (!WHILE_READING.has(i.type)) putKeptAway(checking); // (anything but looking: the kept picture goes, and the thing is done as if there had been none)
  else if (moves && checking) checking.moved = true;
  const hand = inHand();
  if (hand) { // (`interaction/inhand.ts`)
    // (Undo and Redo can come as actions, from the ring or a key of the person's own)
    if (i.type === "runAction" && (i.id === "undo" || i.id === "redo")) i = { type: i.id };
    if (handIntent(hand, i, menu.open || ring.open)) return;
  }
  if ((i.type === "undo" || (i.type === "runAction" && i.id === "undo")) && takeUpCanceled()) return;
  if (dctx.open && !SHEET_PASSES.has(i.type)) return;
  if (i.type === "runAction" && i.id.startsWith("connect:")) return connectAction(i.id);
  if (i.type === "runAction" && i.id.startsWith("fastener:")) return fastenerAction(i.id, (i as { part?: Ref }).part);
  if (state?.repick && repickOf(state) && (i.type === "runAction" || i.type === "open" || (i.type === "menu" && i.button))) return; // (what the page does itself, a paste, a text, another file, the ⋯ list, waits until Pick again is left)
  if (dctx.open && i.type === "menu" && !i.button) return; // (a right click on a sheet is the sheet's ring, not the model's)
  if (i.type === "turn" && !i.eye && (!state || ring.open || menu.open || !arrowsTurnView(state))) return; // (the arrow keys held outside game mode, `in_2697`: with a list, the ring, an operation or a tool that has the arrows for itself the view is not turned, and nothing else happens: a held arrow must not close the list it steps)
  if (!again) { logIntent(i); learn.tap(i); }
  if (i.type === "undo" || i.type === "redo") undoSince = true; // (the history that changes next is this, not a step made or taken away)
  if (i.type === "learnRestart") { learn.restart(); dirty = true; return; } // (the notice by the ⋯ button, `dec_learn_guide`)
  if (i.type === "runAction" && i.key && !(state.partCut && ((state.partCut.picked && i.id === "op:copy") || (state.sheetClip && i.id === "clipboard:paste")))) { runFromKey(i.id); return; } // (a key that is a command of the ring or of the ⋯ list: run as that item is, `in_2705`)
  if (i.type === "runAction" && i.id === INSERT_LEAVE_ID) { dropInsert(); return; } // (the cross of the waiting file's entry)
  if (i.type === "runAction" && (i.id === TEXT_ID || i.id === TEXT_EDIT_ID)) { // (the ring's Text and the pencil of a selected text: the page asks for the words, `dec_feature_text`)
    if (state.exploded !== null) return say(EXPLODED_SAYS);
    dropInsert("another tool was opened");
    closeMenus();
    void textFlow();
    return;
  }
  if (i.type === "runAction" && i.id === "snap:toggle") { settings.sketch.snapOn = !settings.sketch.snapOn; webStore.set(SNAP_KEY, settings.sketch.snapOn ? "1" : "0"); say(settings.sketch.snapOn ? "Sketch snapping is on" : "Sketch snapping is off"); return; } // (a key the person gives it in Settings; none at first, `in_2666`)
  if (i.type === "runAction" && i.id === "ring:open") { // (a key opens the ring where the pointer is, on what is selected; not while something is being made, where a right click would apply it, `in_2672`)
    if (ring.open) { closeMenus(); return; }
    const t = state; if (t.op || t.tool || t.repeat || t.cut || t.picking || t.awaiting || t.fieldFocus || t.motion || t.preview) return;
    dispatch({ type: "menu", x: pointerAt[0], y: pointerAt[1] }, true); return;
  }
  if (menu.open && i.type === "typed" && !recognizer.game) { // (the ⋯ list takes the keys the ring takes: the arrows light a row and Enter chooses it, where any key closed the list with nothing chosen, `in_2689`, `laptop-keyboard-only-stops-at-first-point`)
    if (i.key === "ArrowDown" || i.key === "ArrowUp") { menu.step(i.key === "ArrowDown" ? 1 : -1); dirty = true; return; }
    if (i.key === "Enter" && menu.pickLit()) { dirty = true; return; }
  }
  if (ring.open && i.type === "typed" && !recognizer.game) { // (the arrows go round the ring and Enter chooses the lit one, `in_2672`)
    // (the lit bubble's name is said in the bar: a keyboard has no hover, so its tooltip never comes, `in_2689`, `laptop-ring-keyboard-focus-has-no-name`)
    const named = (): void => { const n = ring.open ? ring.lit() : null; if (n) say(n); };
    if (i.key === "ArrowRight" || i.key === "ArrowDown") { ring.step(1); named(); } else if (i.key === "ArrowLeft" || i.key === "ArrowUp") { ring.step(-1); named(); }
    else if (i.key === "Enter") { const lv = ring.level(); if (!ring.pickSelected()) closeMenus(); else if (ring.open && ring.level() !== lv) named(); } // (a ring of its own opened: its first bubble is lit, and named)
    dirty = true; return;
  }
  if (i.type === "runAction" && i.id === "clipboard:duplicate") { // (Ctrl+D, `in_2691` question 17: copy, then paste; nothing is pasted when nothing could be copied, which is said)
    const had = state.clipboard;
    dispatch({ type: "runAction", id: "clipboard:copy" }, true);
    if (state.clipboard && state.clipboard !== had) dispatch({ type: "runAction", id: "clipboard:paste" }, true);
    return;
  }
  if (i.type === "runAction" && i.id === "clipboard:paste") { // (a body pasted stands alone: its shape is copied, not followed from the original, `in_2685`)
    if (pasteBusy || (selectWhenMade && selectWhenMade.refs.some((r) => state.clipboard?.includes(r)))) return say("the model is still being worked out: try again in a moment"); // (the copy before this one has not arrived: "what was copied is gone" was said of it, and was not true; the press is not made, and that is said, `view-08`, `in_4151`)
    const plan = pasteBodiesPlan(state);
    if (plan) { pasteBusy = true; void pasteBodiesFlow(plan).finally(() => { pasteBusy = false; }); return; }
  }
  if (i.type === "learnHold") { learn.hold(performance.now()); return; }
  if (i.type === "save") { void exportDialogFlow(); return; } // (the key of the ⋯ list's Save…: every file going out, `in_1083`, `in_2728`)
  if (i.type === "open") { void importDialogFlow(); return; } // (the key goes straight to a file of the file system, as it did before the row was Open…: that is Browse files… of the list under Open…; the list itself is the key action "projects", `preferences.ts`, `in_2737`)
  if (i.type === "menuTurn") { if (ring.open) ring.turn(i.dx, i.dy); dirty = true; return; }
  if (ring.open && recognizer.game) {
    if (i.type === "click") { if (!ring.pickSelected()) closeMenus(); dirty = true; return; }
    if (i.type === "menu" && !i.button) { closeMenus(); dirty = true; return; }
  }
  // the ⋯ button again closes its menu (`in_294`)
  if (i.type === "menu" && i.button && menu.open) { closeMenus(); dirty = true; return; }
  if (i.type === "cancelWork" || i.type === "escape") sections.cancel(); // (a wheel's sections being worked out, `in_2475`)
  if (i.type === "cancelWork") engine.cancel?.(); // (stops the kernel's job and what waits; the step is taken back by the escape below, `dec_work_limits_hold`)
  if (!state) return; // (input before the page has started: there is no state to apply it to yet)
  if (scanStart.active) { if (i.type === "escape") scanStart.close(); return; } // (the start page of the scans covers the model: nothing under it is picked or changed)
  if (scan2d.active) { // (the scan's sketch is open and drawn in as any other, `dec_scan_live_sketch`; Esc with nothing to let go does not leave it)
    if (i.type === "escape" && !menu.open && !ring.open && !state.tool && !state.op && !selection(state.session).length) return;
    if ((i.type === "fit" || i.type === "fitAll" || i.type === "resetView") && scan2d.box()) return scan2d.frame();
  }
  if (scan3d.active) { // (the model is out of sight while Scan 3's panel is up: looking goes on, nothing is picked or changed, `dec_scan3d`)
    if (i.type === "escape" && !menu.open && !ring.open) return scan3d.cancel();
    if (i.type === "fit" || i.type === "fitAll" || i.type === "resetView") return scan3d.frame();
    if (i.type === "undo" || i.type === "redo") return scan3d.step(i.type);
    if (!looking(i)) return;
  }
  if (scanViews.active) { // (the model is out of sight while its window is up: looking goes on, nothing is picked or changed, `dec_scan_views`)
    if (i.type === "escape" && !menu.open && !ring.open) return scanViews.close();
    if (i.type === "fit" || i.type === "fitAll" || i.type === "resetView") return scanViews.frame();
    if (i.type === "undo" || i.type === "redo") return;
    if (!looking(i)) return;
  }
  if (scanVideo.active) { // (while the video scan is up, looking goes on and nothing of the model is picked or changed, `dec_scan_fresh_link`)
    if (i.type === "escape" && !menu.open && !ring.open) return scanVideo.escape();
    if (i.type === "fit" || i.type === "fitAll") return scanVideo.frame();
    if (!looking(i)) return;
  }
  if (meshCad.active) { // (Make CAD's window is up: looking goes on, nothing of the model is picked or changed under it, `dec_mesh_to_cad`)
    if (i.type === "escape" && !menu.open && !ring.open) return meshCad.escape();
    if ((i.type === "menu" && !i.button) || !looking(i)) return;
  }
  if (doctor.open) { // (the preview of the file doctor: a click keeps a surface as it was, Esc puts it away, nothing under it is lit, `dec_mesh_restore`)
    if (i.type === "click") return void doctor.tap(i.x, i.y);
    if (i.type === "escape") return doctor.close();
    if (i.type === "hover") return;
  }
  if (i.type === "menu" && !i.button && learn.questionUp()) return; // (no ring over the first questions: a long press or a right click there blurred them out)
  if (i.type === "runAction" && i.id === EXPLODE_ID && state.exploded === null && (hardware || pendingInsert)) { // (the tools the page itself holds, which the controller does not see: the exploded view is not begun over them, `dec_feature_assembly_aids`)
    closeMenus();
    return say(hardware ? "close the Fastener panel first: the exploded view is for looking at the model as it is" : `place ${pendingInsert!.name} first, or let it go (Esc): the exploded view is for looking at the model as it is`);
  }
  if (hardware && i.type === "typed" && /^[0-9.,+*/()\-]$/.test(i.key)) return; // (the fastener panel is open: a number typed outside its boxes is not for the face selected, `in_2582`)
  const undoFrom = i.type === "undo" || i.type === "redo" ? scene(state.session) : null; // (what an undo or a redo changed is shown and said, `in_2670`)
  const before = state, outBefore = state.session.outcome;
  const tried = sections.attempt(() => reduce(state, i, env()));
  if (!tried.ok) { // a wheel whose sections are not worked out yet: they are worked out in a thread of their own and the same thing is done again (`in_899`)
    const wheel = spinner.begin("Working out the wheel", { cancel: () => dispatch({ type: "cancelWork" }) }); // (the wait sign with its Cancel, `in_2817`)
    const gen = projectGen;
    void tried.ready.finally(wheel).then(() => { if (gen !== projectGen) return; /* (asked of the project left) */ if (tried.cancelled()) { say("cancelled"); return; } dispatch({ ...i }, true); });
    return;
  }
  state = tried.value;
  if (hardware && state.repick) holesClose(); // (Pick again began: the Fastener panel would take its Enter, Esc and clicks, and cut into the real model)
  if (doctor.open && state.repick) doctor.close(); // (the file doctor's preview would take its clicks and Esc, likewise)
  if (saysAgain(i.type) && state.session.message && state.session !== before.session) notices.again(state.session.message); // (said again: it opens again, `in_3190`)
  if (i.type !== "holdFlash" && state.flash && state.flash !== before.flash) notices.refusedAgain();
  // a double or triple click that changed nothing (no selection, tool, operation, menu, sketch or view): what people do in other programs and find nothing here (`gesture_unhandled`, `dec_feedback_and_friction` point 3)
  if (i.type === "click" && i.count >= 2 && usage.on && stateUnchanged(before, state)) usage.record({ kind: "gesture_unhandled", gesture: i.count >= 3 ? "tripleclick" : "doubleclick", context: state.tool?.kind ?? (state.sketchOn ? "sketch" : "model") });
  if (pendingInsert && busyNow(state)) dropInsert("another tool was begun", true); // (a file that waited for its click does not wait through a tool or an operation: the next click is that one's)
  if (state.makeIndependent) { state = { ...state, makeIndependent: false }; void independentFlow(); } // (Make independent, chosen by the click it waited for, `in_2689`, `multi-make-independent-flow`)
  if (state.pageRun) { const id = state.pageRun; state = { ...state, pageRun: undefined }; ringPick(id); } // (Material, Path repeat: chosen by the selection they waited for)
  if (state.freezeRepeat) { const f = state.freezeRepeat; state = { ...state, freezeRepeat: null }; void freezeRepeatFlow(f); } // (copies that stand alone are made from the body's shape, which the kernel gives, `in_2685`)
  if (undoFrom) {
    const after = scene(state.session);
    if (after !== undoFrom) {
      const undoing = i.type === "undo";
      const said = `${undoing ? "Undid" : "Redid"}: ${changeWords(undoFrom, after, stepLabelOf, undoing)}`;
      state = { ...state, session: { ...state.session, message: said } };
      view.setUndoGhost(undoing ? goneLines(undoFrom, after) : null, performance.now(), undoing ? goneBodyTris(undoFrom, outBefore, goneBodies(undoFrom, after) as Ref[]) : null);
    }
  }
  recognizer.setDrawing(!!state.tool, state.cam.straight); // (with a sketch tool in hand a click that wanders is still a click: up to the drag that would leave a straight view, `in_463`)
  if (i.type === "menu") {
    // the ⋯ button opens the settings and options; a right click or a long press opens the ring of operations round the pointer (`in_133`)
    // (the ⋯ list holds only what the ring does not: the app's own things; the operations are the ring's, a right click or a long press, `in_291`)
    if (i.button) { ring.hide(); menu.show("icon", 0, [], appRows(typeof __BUILD__ === "string" ? __BUILD__ : "", { learn: learn.running(), drawing: dctx.open, save: saveRow(), helpNew: unreadAll(parseCases(webStore.get(CASES_KEY))) })); }
    else {
      menu.hide();
      if (state.menu && inGame()) { // game mode: the ring stands in the world, ahead of the eye, where it was opened (`in_463`, `in_471`)
        const pg = host.getBoundingClientRect();
        const eye = position(state.cam);
        const fwd = basis(state.cam).forward;
        ringAnchor = [0, 1, 2].map((k) => eye[k]! + fwd[k]! * state.cam.distance * 0.6) as unknown as Vec3;
        ring.show(pg.left + pg.width / 2, pg.top + pg.height / 2, state.menu.items, true);
      } // game mode: the ring stands at the middle and the view is fixed (`in_467`)
      else if (state.menu) ring.show(i.x, i.y, state.menu.items); else ring.hide();
      if (!state.menu && usage.on && stateUnchanged(before, state)) usage.record({ kind: "gesture_unhandled", gesture: i.touch ? "longpress" : "rightclick", context: state.tool?.kind ?? (state.sketchOn ? "sketch" : "model") }); // (a long press or a right click that opened nothing and changed nothing)

    } // (no menu: a right click that applied the mover's orient mode, `in_439`)
  } else {
    // pointing around does not close a menu; any other intent does
    if (!["hover", "hoverEnd", "runAction"].includes(i.type) && (menu.open || (ring.open && !recognizer.game))) closeMenus(); // (in game mode keys and the view do not close the ring, `in_441`, `in_467`)
  }
  if (state.stepEdit && state.stepEdit !== before.stepEdit) { // (a connector's pencil opens the Connect window again)
    const st = scene(state.session).steps.find((x) => x.id === state.stepEdit);
    if (st?.type === "lip") connectReopen(st.id, st.params);
  }
  dirty = true;
}
// which kind of device was used last: a laptop can have a mouse and a touch screen, so it is the event itself that says, not the machine (`in_160`)
let lastDevice: "mouse" | "touch" | "pen" = COARSE ? "touch" : "mouse"; // (a phone is a finger from the first frame: its words are a finger's before it has touched anything, `in_2809` item 4)
setDevice(lastDevice);
setReach(lastDevice === "touch"); // (a finger pulls a point to places from further than a mouse does, `in_2990`)
/** A hole of the fastener tool's preview picked up with the pointer and moved over the surface (`in_965`); true when the pointer's event was for it and the view is not to have it. */
function holesPointer(raw: Extract<RawInput, { id: number }>): boolean {
  if (!hardware || asking() || state.exploded !== null) return false;
  const one = holesValues().mode === "one"; // (the mode in effect, not the choice: places picked and a drawn line selected come before "one, by a click", and their holes are holes of a row)
  const { x, y } = raw;
  const pj = projector(state.cam, view.size().w, view.size().h);
  if (holesTap && raw.id !== holesTap.id) { const down = holesTap; holesTap = null; for (const i of recognizer.feed(down)) dispatch(i); return false; } // (a second finger: the first was no click, and the two are the view's)
  if (raw.kind === "down") {
    if (holesTap) { const down = holesTap; holesTap = null; for (const i of recognizer.feed(down)) dispatch(i); } // (another button while the first is held: the first was no click)
    const i = holesPlan ? pickPlace(holesPlan, pj.project, x, y) : -1;
    if (i >= 0 && holesPlan) {
      holesDrag = { index: i, row: one ? -1 : rowOf(holesPlan, i), one };
      holesPicked = one ? null : (holesPlan.index[i] ?? null); // (the one fastener is not a hole of a row: it has no place the rules put it, and its own two distances)
      holesKey = ""; dirty = true;
      return true;
    }
    // one fastener (`in_2704`): a press on the face selected is a click that puts it there. It is kept from the view until it is let go or moves away: a second click on a face selected would otherwise take the whole body
    if (one && raw.button === 0 && !raw.mods.shift && holesFaceAt(x, y)) { holesTap = raw; holesTapGone = 0; return true; }
    return false;
  }
  if (holesTap) {
    if (raw.kind === "move") {
      const travel = pressTravel(holesTap, raw, holesTapGone);
      holesTapGone = travel.gone;
      if (travel.far <= (raw.device === "touch" ? settings.input.touchSlopPx : settings.view.clickMovePx)) return true;
      const down = holesTap;
      holesTap = null;
      for (const i of recognizer.feed(down)) dispatch(i); // (it moved away: the press was the beginning of a drag of the view, which now has it)
      return false;
    }
    const tap = holesTap;
    holesTap = null;
    const p = raw.kind === "up" ? holesFaceAt(tap.x, tap.y) : null;
    if (p) { hardware = { values: holesLetGo(hardware.values, p) }; holesKey = ""; dirty = true; }
    return true;
  }
  if (holesDrag === null) return false;
  if (raw.kind === "move") {
    if (!holesPlan) return true; // (nothing can be worked out just now: the hole is still held, and the view is not to have its moves)
    const mmPerPx = (pj.halfH * 2) / Math.max(1, view.size().h);
    if (holesDrag.one) { // dragged over the surface, and drawn to the snaps near it (Alt, or the snaps switched off in Settings, holds it free)
      const hit = dragTarget(holesPlan, 0, pj.ray(x, y));
      if (!hit) return true;
      const sn = raw.mods.alt || !settings.sketch.snapOn ? { at: hit } : oneSnapAt(state.session, holesValues().values, hit, settings.fastener.snapPx * mmPerPx);
      holesSnapWhat = sn.what ?? "";
      const next: ReceiverValues = { ...hardware.values, at: sn.at };
      if (sn.line) next.snapLine = sn.line; else delete next.snapLine;
      hardware = { values: next }; holesKey = ""; dirty = true;
      return true;
    }
    const base = holesPlan.base[holesDrag.index];
    const snap = !raw.mods?.alt ? { row: holesDrag.row, mm: holesDrag.row >= 0 ? 22 * mmPerPx : -1, ...(base ? { origin: base, originMm: 14 * mmPerPx } : {}) } : undefined; // (drawn to its line within 22 px, and back to where the rules put it within 14; Alt holds it free)
    const t = dragTarget(holesPlan, holesDrag.index, pj.ray(x, y), snap);
    if (t) { hardware = { values: { ...hardware.values, moved: { ...(hardware.values.moved ?? {}), [holesPlan.index[holesDrag.index] ?? holesDrag.index]: t } } }; holesKey = ""; dirty = true; }
    return true;
  }
  if (raw.kind === "up" || raw.kind === "cancel") {
    holesDrag = null;
    if (hardware.values.snapLine || holesSnapWhat) { const next: ReceiverValues = { ...hardware.values }; delete next.snapLine; hardware = { values: next }; holesSnapWhat = ""; holesKey = ""; dirty = true; } // (the snap's dashed line is there only while the fastener is held)
    return true;
  }
  return false;
}
/** The point of the fastener tool's surface (the face selected) under the pointer, or null when something else is under it: an edge, another face, another body in front. */
function holesFaceAt(x: number, y: number): Vec3 | null {
  const surf = receiverSurface(state.session);
  if (!surf) return null;
  const pv = projector(state.cam, view.size().w, view.size().h).view(x, y);
  const c = candidatesAt(scene(state.session), pv, pickOpts(state))[0];
  return c && c.ref === surf && c.rank === 2 ? surfacePoint(pv, c.score) : null;
}
let gameOn = false;
const gestureWatch = createGestureWatch(); // (a tap of two or three fingers, a double click of the middle button, that did nothing, `dec_feedback_and_friction` point 3)
bus.on("input", (raw) => {
  if ("device" in raw && raw.device !== lastDevice) { lastDevice = raw.device; setDevice(raw.device); setReach(raw.device === "touch"); dirty = true; } // (the words follow the hand in use: tap and the check where a mouse says click and Enter, `shared/words.ts`, `in_2809` item 4)
  { const held = inHand(); if (held && handRaw(held, raw, menu.open || ring.open)) return; } // (a stroke of a brush, a cage's point, a slash: `interaction/inhand.ts`)
  if (connectPointer(raw)) return; // (a connector's place moved by hand, `connectlayout.ts`)
  if ((raw.kind === "down" || raw.kind === "move" || raw.kind === "up" || raw.kind === "cancel") && holesPointer(raw)) return; // (a previewed hole moved by hand is not a click or a drag of the view)
  if ((raw.kind === "down" || raw.kind === "move" || raw.kind === "up" || raw.kind === "cancel") && insertPointer(raw)) return; // (the click that places a file that waits for it, `dec_feature_assembly_aids`)
  if (raw.kind === "key" && raw.key === "Escape" && raw.down && pendingInsert) { dropInsert(); return; } // (Esc gives up the file that waited for its click)
  const escRing = raw.kind === "key" && raw.key === "Escape" && raw.down && ring.open;
  if (raw.kind === "game") dirty = true; // (game mode begun or ended: the frame that puts a straight view away, or back, is drawn now and not at the next movement)
  const made = recognizer.feed(raw);
  // a finger's tap on the view while the ring is open puts the ring away and does nothing else: no pick, no apply, no new ring (a bubble's press never comes here)
  if (raw.kind === "up" && raw.device === "touch" && ring.open && !recognizer.game && made.some((i) => i.type === "click" || i.type === "tapAim" || i.type === "menu")) { closeMenus(); dirty = true; return; }
  const gesture = gestureWatch.feed(raw, made.filter((i) => i.type !== "hover" && i.type !== "hoverEnd").length);
  if (gesture) usage.record({ kind: "gesture_unhandled", gesture, context: state.tool?.kind ?? (state.sketchOn ? "sketch" : "model") });
  viaNow = raw.kind === "key" ? "key" : "device" in raw ? (raw.device === "mouse" ? "pointer" : raw.device) : "pointer";
  for (const i of made) dispatch(i);
  viaNow = "menu"; // (what is dispatched from a menu, a button or the page's own code until the next input)
  if (raw.kind === "game") gameOn = raw.on;
  // a key that nothing took (`key_unbound`): the list of what people expect from other programs and do not find here. A held key's repeats, a modifier alone and the keys the view and typing keep are not it
  if (raw.kind === "key" && raw.down && !made.length && !gameOn && !ring.open && !dctx.open && !/^(Shift|Control|Alt|Meta|AltGraph|CapsLock|Escape|Enter|Tab| |Dead|Unidentified)$|^Arrow/.test(raw.key)) {
    const c = chordOf(raw.key, raw.mods, raw.code);
    usage.record({ kind: "key_unbound", chord: c.ok ? c.spec : clean(raw.key), context: state.tool?.kind ?? (state.sketchOn ? "sketch" : "none") });
  }
  // Esc ends the ring too: in game mode the key leaves the game and sends no intent of its own, so the ring would stay up (`in_542`)
  // (not `closeMenus`: the Esc sent here is what clears `state.menu`; cleared first, it would go on to the next thing open)
  if (escRing && ring.open) { ring.hide(); dispatch({ type: "escape" }); }
});
const input = attachInput(host, bus, () => !!state && (typingFormula(state) || typingNumber(state))); // (Space begins no game mode while a number or a formula is being typed, `dec_game_mode_hold_space` point 6)

/** The kernel's answers are kept between sessions in a built app, or with `?cache=1` while developing (the stamp of the kernel is found when the app is built: a change made after the dev server started would not be seen, `dec_description_cache`). `?cache=0` turns it off. */
let resultStore: ReturnType<typeof openResultStore<KernelResult>> = null;
const resultStoreOn = (): boolean => { const q = new URLSearchParams(location.search).get("cache"); return q === "1" || (q !== "0" && !import.meta.env.DEV); };

let inPage = false; // (the kernel runs on the page's own thread: nothing can stop a long operation there, not even Cancel, as the page itself is what is busy)
/** The copy of the last session (`in_997`): asked about at the start, and when the page stopped on a step it is the project without that step (`dec_frozen_page_recovery`). Not now: the copy stays for the next start. */
/** With projects kept and nothing begun, one line says where they are. */
const projectsHint = (): void => { void backupDue().then((due) => { void projects.list().then((l) => { if (!l.length || state.session.message || state.session.history.commands.length) return; const old = due.filter((m) => Date.now() - m.changedAt > 3 * 86400000).length; if (old) { hintNote = { kind: "status", text: unsavedWords(old), action: { label: "Save", title: "Download the unsaved projects", pulse: "warn", run: () => { void runBackup().then((k) => { if (k) { hintNote = null; say((k === 1 ? `1 project saved to a file` : `${k} projects saved to a file`)); } void checkBackup(); }); } } }; void checkBackup(); } }, () => {}); }, () => {}); };
/**
 * The copy of the last session (`in_2730`): every edit is already in the project's own store, so the copy is only worth asking about when it holds something the store does not: the project as it was before the step the page
 * stopped on (a freeze, `dec_frozen_page_recovery`: opened from Open the project would bring the step back and stop the page again), or work that has no project of its own. Otherwise it is let go with no question.
 */
async function offerKept(kept: NonNullable<ReturnType<typeof autosave.previous>>): Promise<void> {
  const stopped = kept.stoppedOn ? withoutStep(kept.text, kept.stoppedOn) : null;
  const ago = Math.round((Date.now() - kept.savedAt) / 60000); // (minutes: under one it is said as moments)
  // the copy knows which project it is of (`in_2689`, `onshape-reload-empties-tab-no-document-identity`, `print-restore-prompt-contradicts-saved`): the offer names it, says that it is in Projects too (the corner said "Saved" and it was), and a
  // restore goes back into that project and not into a second one called "Restored session"
  const stored = kept.project ? await spinner.wrap("Reading the kept project", projects.load(kept.project.id)) : null;
  const called = stored?.meta.name ?? kept.project?.name ?? "";
  if (!stopped?.step && stored) { autosave.forgetPrevious(); projectsHint(); return; } // (nothing in it that Open does not have)
  // asked in the bar at the bottom, with its two buttons (`in_2725`): it stays there until one is pressed
  const when = ago < 1 ? "last made moments ago" : ago < 60 ? `last made ${ago} min ago` : `last made ${Math.round(ago / 60)} h ago`;
    const about = `${called ? `${called}: ` : ""}${kept.steps === 1 ? "1 change" : `${kept.steps} changes`}, ${when}`;
  const yes = await new Promise<boolean>((resolve) => {
    offer = { kind: "status", text: stopped?.step ? (called ? `The page stopped last time while it was working out step ${stopped.step} of ${called}. Open the project without that step? Everything before it is kept` : `The page stopped last time while it was working out step ${stopped.step}. Open the project without that step? Everything before it is kept`) : `Work from last time was not kept in a project: ${about}. Restore it?`, action: { label: stopped?.step ? "Open without it" : "Restore", title: stopped?.step ? "Open the project as it was before that step: the step is left out, so that it does not stop the page again" : "Open the copy that was kept", run: () => resolve(true) }, also: { label: "Not now", title: "Keep the copy for next time", run: () => resolve(false) } };
    dirty = true;
  });
  offer = null; dirty = true;
  if (!yes) return;
  await reads.done(); // (a file is being read: it is taken up first, then this, so that the read does not put itself over what was asked for, `in_3488`)
  // (read again now: the offer waited for a press, and the project may have been opened and worked on meanwhile; the copy must not put an old state over what the store holds now)
  const fresh = kept.project ? (await projects.load(kept.project.id)) ?? stored : stored;
  const movedOn = !!fresh && !!stored && fresh.meta.changedAt !== stored.meta.changedAt; // (worked on while the offer waited: whatever the copy holds, that work is not put back)
  const newer = fresh && (movedOn || (!stopped?.step && fresh.meta.changedAt > kept.savedAt)) ? fresh.text : null; // (the project was worked on after this copy was made: what the store holds is opened, so the copy does not put it back)
  await reads.done(); // (one may have begun while the store was read)
  const r = await openProjectText(newer ?? (stopped?.step ? stopped.text : kept.text));
  if (r.ok) { adopt(r.value, fresh ? { id: kept.project!.id, name: called } : { name: called || "Restored session" }); autosave.forgetPrevious(); say(stopped?.step ? `restored without step ${stopped.step}, which the page stopped on` : called ? `restored ${called}` : "restored"); } else say(`the kept copy could not be opened: ${r.error}`);
  if (r.ok) void learn.settle(); // (a page opened with the tutorial paused on its practice project shows the person's own, `in_3130`)
}
async function boot() {
  const endLoad = spinner.begin("Loading the geometry kernel", { delayMs: 0 }); // (up from the first paint, `in_2814`, `in_2817`)
  // the kernel works on its own thread so a heavy model does not freeze the page; if that cannot start, it runs here instead
  try {
    if (new URLSearchParams(location.search).get("kernel") === "page") throw new Error(); // (the kernel in this page was asked for: caught just below)
    const worked = createAsyncKernel(() => {
      const before = state.session.history.cursor;
      const session = refresh(state.session);
      // the answer for the last step was an error and it was taken back: what was being worked on is over
      const c = session.conflict;
      state = { ...afterTakenBack({ ...state, session }, before, performance.now()), ...(c && c !== state.session.conflict ? { flash: { ...c, at: performance.now() } } : {}) }; // (a step taken back with its reason: what is the problem flashes red, `in_266`)
      state = fillBooleanBoxes(state); // (a boolean step just opened again: the marks of the bodies it used up, once the model before it is made)
      state = repickAnswered(state); // (the model Pick again shows is made from the answer too)
      if (selectWhenMade && !state.session.outcome.kernel?.stale) { // (the body a paste made has arrived: it is selected, so it can be moved straight away, `in_2689`, `multi-paste-works-once`)
        const w = selectWhenMade, parts = scene(state.session).parts;
        selectWhenMade = null;
        const there = w.refs.filter((q) => q in parts);
        if (there.length && state.session.history.cursor === w.cursor && !selection(state.session).length && !state.op && !state.tool && !state.repeat && !state.awaiting && !state.picking) state = { ...state, session: { ...state.session, click: { ...state.session.click, selection: there } } };
      }
      dirty = true;
    }, undefined, { store: (resultStore = resultStoreOn() ? openResultStore<KernelResult>(typeof __KERNEL__ === "string" ? __KERNEL__ : "unstamped") : null) });
    engine = worked;
    openedStore = resultStoreOn() && typeof __ENGINE__ === "string" && __ENGINE__ !== "unstamped" ? openOpenedStore() : null;
    // not waited for: the view and the first questions come while the thread is still fetching its kernel, and what is asked of it meanwhile waits its turn
    worked.init().then(endLoad, () => { const to = new URL(location.href); to.searchParams.set("kernel", "page"); location.replace(to); }); // (a thread that cannot start: loaded again with the kernel in the page)
  } catch {
    inPage = true;
    const web = await import("./compiler/kernel/web.ts"); // (the kernel in this page: not in the app's own code, which does not need it when the thread starts)
    await web.initKernelWeb();
    // a step worked out on the page's own thread cannot be stopped, and a page that never comes back is closed by the person: what is kept is written before each one and the step is marked, so the next start offers the project without it (`dec_frozen_page_recovery`)
    const real = web.kernel, ask = real.evaluate.bind(real);
    real.evaluate = (graph, tess) => {
      const last = ([...graph.ops].reverse().find((o: { id: string }) => !o.id.startsWith("j_")) ?? graph.ops[graph.ops.length - 1])?.id; // (a join of gears names no step: the step before it is the newest one)
      if (last) autosave.busy(last);
      try { return ask(graph, tess); } finally { if (last) autosave.idle(); }
    };
    engine = real;
    endLoad();
  }
  notices.say("");
  const demo = new URLSearchParams(location.search).get("demo") === "box";
  { const other = autosave.owner(); const mine = !(other && other !== TAB_ID && (await spinner.wrap("Starting", tabOpen(other)))); if (demo) demoTake = mine; else if (mine) autosave.takeOver(); } // (before anything is worked out or kept by this page: see where the copy is offered, below; the demo's page leaves the copy where it is until the demo is changed)
  let session = createSession(engine);
  if (inPage) session = { ...session, message: "The kernel runs in this page, not its own thread: long operations cannot be cancelled. Reload to retry" };
  if (new URLSearchParams(location.search).get("preview") === "tool") { settings.preview.kernelOnly = false; settings.preview.carry = false; } // (the way before `in_2550`: the tool worked out in the page and the region; the address ends with ?preview=tool)
  if (demo) {
    const r = drawRectangle(scene(session), "w/XY" as Ref, [-20, -10, 0], [20, 10, 0], [1, 0, 0], [0, 1, 0]);
    session = run(session, r.command);
    session = run(session, { type: "addStep", step: { id: nextId(scene(session), "s"), type: "extrude", parts: r.lines, params: { depth: 20 } } });
    demoHistory = session.history;
  }
  state = createState(session); if (innerHeight > innerWidth) state = { ...state, cam: { ...state.cam, distance: state.cam.distance * Math.min(2.5, innerHeight / innerWidth) } }; // (a tall screen sees less across: the start distance follows its shape, `in_2661`)
  pageReady = true;
  // (`in_997`, `dec_frozen_page_recovery`) the copy that is there is the session before this one's unless the page that wrote it is still open in another tab: then it is left to that page and nothing is offered from it
  // (`in_2689`, `onshape-second-tab-offers-restore-of-live-session`). Not offered over the demo's box (`print-restore-prompt-contradicts-saved`): it stays for the next start, since the demo's page neither takes the copy over nor keeps one of its own until the demo is changed. With nothing to offer and projects kept, a word of where they are
  // (a reload after an export opened empty with nothing said).
  { const kept = demo ? null : autosave.previous(); if (kept) void offerKept(kept); else if (!demo) projectsHint(); }
  // a hook for scripted checks in a browser (not used by the app)
  (window as unknown as { __cad: unknown }).__cad = {
    get state() { return state; },
    get lastFrame() { return lastFrame; }, // (what the app itself drew last, so a script need not work a frame out again)
    settings,
    size: () => view.size(),
    project: (p: [number, number, number]) => projector(state.cam, view.size().w, view.size().h).project(p),
    candidatesAt: (x: number, y: number) => candidatesAt(scene(state.session), projector(state.cam, view.size().w, view.size().h).view(x, y), { pointTol: settings.pick.pointPx, lineTol: settings.pick.linePx }),
    frame: () => frameOf(state, view.size()),
    get opening() { return openingGhosts?.length ?? 0; },
    get keptSame() { return keptSame; },
    get keptDrawn() { return !!keptDrawn(); }, // (for scripted checks: the picture is the kept model, `interaction/kept.ts`)
    openText: async (text: string) => { const r = await openProjectText(text); if (r.ok) adopt(r.value); else openingGhosts = null; return r.ok ? true : r.error; }, // (for scripted checks: as the open button does it)
    projects, // (for scripted checks: the store of projects and its state)
    load: (text: string) => { const r = openSession(engine, text); if (r.ok) adopt(r.value); return r.ok ? true : r.error },
    snapshot: () => snapshotOf(state, { intents: intentLog, viewport: { w: view.size().w, h: view.size().h, dpr: window.devicePixelRatio }, device: lastDevice, userAgent: navigator.userAgent, build: "", scrollMode: recognizer.scrollMode, timing: timing.summary(), jobs: engine.jobs?.() ?? [], at: new Date().toISOString(), pointer }),
    select: (refs: string[]) => { state = { ...state, session: { ...state.session, click: { ...state.session.click, selection: refs as never } } }; dirty = true; }, // (for scripted checks)
    flash: (victims: string[]) => { state = { ...state, flash: { victims, culprits: [], at: performance.now() } as never }; dirty = true; }, // (a refused change's flash, for scripted checks)
    dispatch, run: (c: Command): void => { const tried = sections.attempt(() => run(state.session, c)); if (tried.ok) { state = { ...state, session: tried.value }; dirty = true; } else { void tried.ready.then(() => (window as unknown as { __cad: { run(c: Command): void } }).__cad.run(c)); } }, // (for scripted checks: a wheel's sections come from their own thread, as for a person's own command)
  };
  requestAnimationFrame(frame);
}
addEventListener("pagehide", () => { autosave.flush(); void projects.flush(); });
// (what a tool in hand has made is in no step yet: leaving the page would lose it, so the browser asks first)
addEventListener("beforeunload", (e) => { if (draftTimer !== null || (!toolDraft && inHand()?.changed())) { e.preventDefault(); e.returnValue = ""; } });
addEventListener("beforeunload", (e) => { if (projects.unsafe()) { e.preventDefault(); e.returnValue = ""; } }); // (only while something is not yet kept: with every edit saved nothing is asked, `dec_save_on_every_edit`)
addEventListener("online", () => void projects.resume());
void projects.resume();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") { autosave.flush(); void projects.flush(); } });
let keptHistory: unknown = null;
let boxedHistory: unknown = null;
startPicturePacker();
startSculptThread();
// a save that went without its picture (still being packed) is made again when it is there, unless the model has changed since (that change saves itself)
onPacked(() => {
  const h = state.session.history;
  if (h !== keptHistory || demoHistory || reading) return;
  autosave.remember(() => keptText(), h.commands.length, (why) => say(why), { id: projects.id, name: projects.name });
  projects.edit(() => keptText(), h.commands.length);
});
let demoHistory: Session["history"] | null = null, demoTake = false; // (the demo's box, untouched: nothing is kept of it, and the copy that was there is taken over only when the demo is changed)
const ahead = createAhead(() => new Worker(new URL("./contact-worker.ts", import.meta.url), { type: "module" })); // (the push worked out ahead of the picture, `in_1096`)
let lastPlayFrame = 0;
const PLAY_FRAME_MS = 26; // (a motion that plays is drawn about 38 times a second, not as fast as the screen refreshes: the play is by the clock, so it is as quick, and the processor and the graphics card work a third less)
let settling = false;
/** A history made again here over a kernel that may not have had its answers (`History.unsettled`, `in_2102`): the kernel's thread makes it once more and its scenes are taken in, if nothing was changed meanwhile. */
function settleHistory() {
  if (settling || !state.session.history.unsettled || !needsKernelReplay(engine, "body/")) return;
  settling = true;
  const text = saveText(state.session);
  void engine.replay!(text).then((made) => {
    settling = false;
    if (saveText(state.session) !== text) return; // (changed meanwhile: the next frame asks again if it is still unsettled)
    const s = made.ok ? settleSession(state.session, text, made.snapshots) : null;
    if (s) { state = { ...state, session: s }; dirty = true; return; }
    if (!made.ok && !made.file) console.warn(`the kernel's thread could not make the history again (${made.error})`);
    state = { ...state, session: { ...state.session, history: { ...state.session.history, unsettled: undefined } } }; // (it cannot be made again, or not by the thread: left as it is)
  });
}
/** While the model is too big to work out it is said, with the way back (`in_3488` answer 9). A step just made is taken back by itself (`session.ts` `refresh`); this is for what has no step to take back: a project opened, Redo. */
function tooBigNote(): Notice[] {
  const k = state.session.outcome.kernel;
  if (!k?.tooBig || k.stale) return [];
  const text = k.tooBig === "kept" ? "Too big to work out. This is the last picture that worked." : "Too big to work out. Some of it is not shown.";
  return [{ kind: "status", text, ...(state.session.history.cursor > 0 ? { action: { label: "Undo", title: "Take back the last step", run: () => stepHistory("undo") } } : {}) }];
}
function setSpeedCheck(on: boolean): void { speedCheck = on; webStore.set(SPEED_KEY, on ? "1" : "0"); speed.reset(); speedAnswered = false; dirty = true; }
const speedState = (): SpeedState => ({ sharp: !settings.view.lightGraphics, glossy: !settings.view.plainSurfaces, software });
/** Drawing was found slow: help is offered in the bottom line until it is opened or turned off; its cross puts it away as any message's (`dec_speed_check`). */
function speedNote(): Notice[] {
  if (!speed.slow || !speedCheck || speedAnswered || (settings.view.quality === "auto" && autoQuality.step > 1) || learn.questionUp() || !speedHelpUseful(speedState())) return []; // (not beside the first visit's questions, which cover the line on a phone)
  return [{ kind: "status", text: "The view is slow to draw here.", action: { label: "Speed help", title: "Speed options and browser advice", run: () => void openSpeedHelp() }, also: { label: "Don't ask again", title: "Stop offering; Settings can turn it on", run: () => setSpeedCheck(false) } }];
}
/** Nothing is changed unless the person says yes with the tick left on. */
async function openSpeedHelp(): Promise<void> {
  speedAnswered = true; dirty = true;
  const answers = await dialog.open(() => speedDialog(speedState(), lastDevice === "touch"), {});
  if (answers?.lower) { setLightGraphics(true); setPlainSurfaces(true); dirty = true; }
}
/** A frame that runs out of memory does not end the drawing: the next one is asked for, and the picture already drawn stays. Any other error goes on as before. */
function frame(now: number) {
  try { drawFrame(now); } catch (e) { if (isMemoryError(e)) requestAnimationFrame(frame); throw e; }
}
function drawFrame(now: number) {
  // a tool that covers the model keeps the pointer's moves to itself (`interaction/inhand.ts`): what was lit under the pointer when it was taken up would stay where it was
  if ((state.session.hover !== undefined || state.hoverPoint) && inHand()?.covers) { state = { ...state, session: hoverOn(state.session, undefined), hoverPoint: null }; dirty = true; }
  settleHistory();
  putJoints();
  if (speedFrameAt !== null) { // (the frame before drew: how long until this one, `dec_speed_check`)
    if (document.visibilityState === "visible") {
      if (settings.view.quality === "auto" && autoQuality.add(now - speedFrameAt, now)) { settings.view.autoQuality = autoQuality.step; settings.view.autoEffects = autoQuality.effects; lookChanged(); }
      // (Automatic at its two last steps gives up no more until the picture is very slow: the speed check's help is offered as ever)
      else if ((settings.view.quality !== "auto" || autoQuality.step <= 1) && speed.add(now - speedFrameAt, now)) { software = drawsInSoftware(view.graphicsName()); dirty = true; }
    }
    speedFrameAt = null;
  }
  learn.frame(now);
  let sliding = false; // (a bubble on its way to its place: another frame is drawn)
  if (dctx.open && dscene() !== dctx.sceneSeen) drawingSceneChanged(); // (the model or the drawings changed under the sheet: an undo or a redo)
  if (learn.live()) dirty = true;
  if (fitUntil && !keptDrawn()) { const b = performance.now() > fitUntil || (projects.id === PRACTICE_ID && state.session.outcome.kernel?.stale) ? null : allBounds(scene(state.session)); /* (a practice part is framed once the kernel has answered for it: until then the part before can stand in, and the view stayed on that) */ if (performance.now() > fitUntil) fitUntil = 0; else if (b) { const key = JSON.stringify([b.centre.map((v) => Math.round(v)), Math.round(b.radius)]); if (key !== fitKey) { fitKey = key; fitSince = now; } else if (now - fitSince > 700) { fitUntil = 0; fitKey = ""; dispatch({ type: "fitAll" }); } } } // (the box of what is made is steady for a moment: a big file is made a part at a time)
  if (state.motion) { const held = motionHolds(scene(state.session), state.motion); if (held !== state.motion) { state = { ...state, motion: held }; dirty = true; } } // (what it moves was deleted or undone: the motion stops and its bar goes, `in_1129`)
  if (state.motion?.playing && now - lastPlayFrame < PLAY_FRAME_MS) { requestAnimationFrame(frame); return; }
  if (state.motion?.playing) lastPlayFrame = now;
  const tStart = performance.now();
  engine.eye = [...position(state.cam)] as [number, number, number]; // (the kernel makes a model of many parts apart nearest the eye first, `dec_progressive_open`)
  if (state.session.history !== keptHistory && state.session.history === demoHistory) { keptHistory = demoHistory; projects.edit(() => keptText(), demoHistory.commands.length); } // (the demo's box as it was made: no copy is kept of it, so the person's own copy is still the one offered at the next start, `print-restore-prompt-contradicts-saved`)
  if (state.session.history !== keptHistory) { const sc = scene(state.session); asTyped.clear(); for (const w of [...Object.values(sc.names ?? {}), ...Object.values(sc.materials ?? {}), projects.name]) if (/mm|module/i.test(w)) asTyped.add(w); } // (the person's own words are not turned to inches, `unitsSaid`)
  if (state.session.history !== keptHistory) { if (demoHistory) { demoHistory = null; if (demoTake) autosave.takeOver(); } keptHistory = state.session.history; const h = state.session.history; autosave.remember(() => keptText(), h.commands.length, (why) => say(why), { id: projects.id, name: projects.name }); projects.edit(() => keptText(), h.commands.length); } // (a moment after the last change, `in_997`)
  // how the exploded view is left is beside the model, no step of it: a change of it is kept like a change of the model
  if (state.explodeKept !== keptExplode && !demoHistory && !reading && !state.explodeDrag) { keptExplode = state.explodeKept; const h = state.session.history; autosave.remember(() => keptText(), h.commands.length, (why) => say(why), { id: projects.id, name: projects.name }); projects.edit(() => keptText(), h.commands.length); }
  // written once more when the kernel has answered for it, so the boxes kept are the model's
  if (state.session.history === keptHistory && keptHistory !== boxedHistory && !demoHistory && !reading && !state.session.outcome.kernel?.stale) { boxedHistory = keptHistory; if (boxesOf(scene(state.session), state.session.outcome.kernel)) projects.edit(() => keptText(), state.session.history.commands.length); }
  settleOpening();
  if (state.moverSphere && !state.drag && !state.fieldFocus && !state.menu && state.orbUsedAt !== null && performance.now() - state.orbUsedAt > settings.orb.idleMs) dispatch({ type: "runAction", id: "mover:idle" }); // (the pulsing orb left unused, `in_3499`)
  if (drawnAt !== null) { timing.add("browser: from a drawn frame to the next one (commit, the graphics card, the screen's refresh)", tStart - drawnAt); drawnAt = null; }
  if (state.anim || state.explodeIn || state.explodeOut || state.flash || state.mixT0 !== null || state.recent || state.sketchHid || state.sketchEnded || state.linkNote || state.canceled?.note || state.rowFlash || state.through !== null || state.tookBack) { state = advance(state, now); dirty = true; }
  if (state.motion && !state.motion.playing && state.motion.contact?.target != null) { state = { ...state, motion: solveContact(scene(state.session), { ...state.motion, amount: state.motion.contact.target }, state.session.outcome) }; dirty = true; } // (a scrub the time ran out on goes on to where it was asked, a part each frame)
  if (state.motion?.playing) { // (a joint that is being played: the clock moves it on, and the picture is made again every frame, `dec_mechanism_motion`)
    // the push is worked out ahead in a thread of its own; the play never goes past the places it has sent back (it goes slower, evenly, when it comes to them), and works its own steps out when there is no thread (`contactahead.ts`)
    const [sc, oc] = [scene(state.session), state.session.outcome];
    let mo = tickMotion(state.motion, now);
    if (mo.contact) { ahead.ensure(sc, oc, state.motion); const reach = ahead.extent(sc, oc, state.motion); if (reach !== null && mo.amount > reach) mo = { ...mo, amount: reach, from: reach, startedAt: null }; }
    state = { ...state, motion: solveContact(sc, mo, oc) }; dirty = true;
  } else if (!state.motion?.playing) ahead.stop(); // (paused or closed: the thread has nothing to work ahead for, and stops using the processor)
  stepWatch();
  // (an IGES import is converted once, in the kernel's idle time, and kept with the project from then on)
  if (!reading && !inPage && !(engine as { pending?: boolean }).pending && !state.session.outcome.kernel?.stale) convertNext(engine, state.session.history.commands);
  // (what could not be kept is said once nothing covers the line, the Settings page or a question, and what was said there has had its time)
  if (notKept === "due" && !settingsPage.isOpen && !asking() && (!state.session.message || now - saidAt > openFor(state.session.message))) { notKept = "told"; say(NOT_KEPT); }
  const spreading = state.spread && now - state.spread.startMs < settings.orb.fillMs + 50;
  if (sculptWanted && state.session.outcome.kernel && !state.session.outcome.kernel.stale) sculptOpen();
  // (the paint tool changed colours on the screen and nothing else: the picture is drawn again without working the page out again, which on a large model is the slow part)
  if (repaint && !(dirty || spreading || state.flash)) view.render(state.cam, lastGrid);
  repaint = false;
  if (dirty || spreading || state.flash) {
    const size = view.size();
    const tFrame = performance.now();
    // while a size is dragged, what is drawn is the kernel's own result for every size, newest request winning: rough and with no faces or edges, the fine and whole one comes when the pointer is let go (`in_358`, `in_362`)
    const dragging = !!state.drag && !!state.op;
    engine.draft = dragging;
    engine.lite = dragging && !hasClearances(state.session.history.scene); // (with surface clearances the preview needs its faces, or the body would be drawn without them while dragged)
    { const k = (repickOf(state)?.view ?? state.session).outcome.kernel; if (k && !k.stale && !state.op && !state.drag) engine.showing?.(k); } // (what the kernel stands in with while it works is what is drawn now, not what it worked out last, `in_2028`; not while an operation is open: what is drawn then is its preview, which is not the session's result, and the stand-in for the next size must stay the last size drawn, not the model before the pull)
    const f = frameOf(state, size, now, lastDevice === "touch");
    lastFrame = f;
    const kept = keptDrawn();
    const m = kept ? frameOf({ ...kept, cam: state.cam }, size, now, false) : f; // (the model of the picture: the kept one while the replay runs, `interaction/kept.ts`; all else is the page's own)
    // a size being dragged back over sizes already worked out is drawn from the answers kept, which the kernel's thread did not make last: it is told, or the next size not yet kept showed, until its own answer came, the answer of the furthest size the thread had made (a face pulled till it was gone and brought back: the body without the face came up for a moment, and the lit face went out, `in_2571`)
    if (dragging && f.answer && !f.answer.stale) engine.showing?.(f.answer);
    engine.draft = false;
    engine.lite = false;
    if (!state.session.outcome.kernel && !state.op && !state.drag) engine.clear?.(); // (the model has nothing the kernel makes and nothing is being set up: the body it drew last must not stand in for the next one, `in_951`)
    const tMade = performance.now();
    const page = host.getBoundingClientRect();
    const buildsBefore = buildStats.runs;
    view.setScene(m.scene, m.mesh);
    view.setTool(m.pending);
    if (doctor.open && meshCad.active) meshCad.close(); // (the file doctor opened from its own row or notice: one preview at a time)
    const looked = { hide: doctor.frame().hide ?? meshCad.frame().hide }; // (the import whose bodies are out of view for a preview: the file doctor's, or Make CAD's)
    view.setHiddenBodies(looked.hide ? [...(m.hiddenBodies ?? []), ...(hiddenItemsOf(m.scene, state.session.outcome, bodiesOfStep(m.scene, looked.hide)) ?? [])] : m.hiddenBodies);
    view.setBodyColors(m.bodyColors);
    view.setThin(m.thin);
    view.setClash(m.clash);
    view.setCutGhosts(m.cutGhosts);
    view.setFitGhosts(m.fitGhosts);
    const standShown = staleSince !== null && performance.now() - staleSince >= STANDIN_MS; // (the discs for gear bodies the kernel has not made: after a short wait, `dec_gear_standin`)
    if (openingGhosts && !reading && !state.session.outcome.kernel?.stale) openingGhosts = null; // (the kernel has answered: the model stands where its boxes did)
    const made = new Set(reading ? [] : (state.session.outcome.kernel?.bodies ?? []).map((b) => b.id));
    const picture = openingGhosts && !kept ? openingPicture : null;
    view.setOpening(picture);
    view.setStandIns(picture || kept ? [] : openingGhosts?.filter((g) => !made.has(g.step)) ?? f.standIns, standShown || !!openingGhosts || f.standIns.some((d) => d.box)); // (the parts of a model made in pieces are drawn at once: there is nothing to wait for, `dec_progressive_open`)
    const pageAt = projector(state.cam, size.w, size.h).project;
    const onPageAt = (p: Vec3): [number, number] | null => { const q = pageAt(p); return q && q[0] > -50 && q[1] > -50 && q[0] < size.w + 50 && q[1] < size.h + 50 ? [q[0] + page.left, q[1] + page.top] : null; };
    const waitSecs = staleSince === null ? 0 : Math.floor((performance.now() - staleSince) / 1000);
    const shownSecs = standLabels.update(f.standIns.filter((d) => !d.box).map((d) => onPageAt([d.centre[0] + d.normal[0] * d.depth / 2, d.centre[1] + d.normal[1] * d.depth / 2, d.centre[2] + d.normal[2] * d.depth / 2])), waitSecs, standShown); // (the label on each disc, and its seconds, `in_847`)
    if (shownSecs !== null && shownSecs !== lastStandSecs) { lastStandSecs = shownSecs; dirty = true; }
    if (buildStats.runs !== buildsBefore) { timing.add("geometry: built again (buildContent)", buildStats.totalMs); timing.add("geometry: of it the sharp edges (cornerEdges)", buildStats.cornersMs); timing.add("geometry: triangles built", buildStats.triangles); }
    view.setBodyMatrix(m.bodyMatrix, m.selectionMoves, m.bodySplit, m.followers.map((q) => ({ matrix: q.matrix, only: q.split })), m.selectionMatrix);
    view.setSketchThrough(m.sketchPlane, m.sketchFocus);
    view.setSketchInk(m.sketchInk); // (the detailed display: the open sketch's lines in the colour of its state, `dec_detailed_display`)
    view.setHighlight(m.highlight, state.cam, now);
    view.setPreview(m.preview, state.cam);
    sketchFading = view.fadeTick(now, m.fadeHold);
    if (view.bodyFadeTick(now)) sketchFading = true; // (a body just hidden or shown, `in_2005`)
    if (view.undoGhostTick(now)) sketchFading = true; // (what an undo took away, red and fading, `in_2670`)
    if (view.pullFadeTick(now)) sketchFading = true; // (the last kernel answer's body fading over the new one while a face is pulled, `in_2554`)
    view.setGizmo(m.gizmo, state.cam);
    panesFading = view.setPanes(m.panes);
    view.setBodyFade(m.fadeBody);
    view.setWireframe(m.wireframe);
    view.setTriangles(m.triangles ? m.mesh : null, m.hiddenBodies);
    view.setCutWire(m.cutWire);
    view.setSectionPlanes(m.sectionPlanes);
    cutMark.update(dctx.open ? null : f.cutMark ?? null);
    if (connectJob && !connectHeld()) connectEnd(true);
    connectWaiting();
    splitSize.update(dctx.open ? null : f.splitMax ?? null, f.splitJoint, f.splitShown);
    view.setSection(m.sections);
    paint.sync();
    if (sculptJob && state.cam !== sculptSeen) { sculptSeen = state.cam; if (sculptPointer) sculptRing(...sculptPointer); } // (zoomed or turned: the disc keeps its size on the screen)
    deformDots(); // (the cage's points stay on the body as the view turns)
    detailChecked();
    view.setUnclipped(m.unclipped);
    view.setWorldHidden(m.worldHidden);
    { const pg = host.getBoundingClientRect(); const pr = projector(state.cam, size.w, size.h); hardMarks.update(f.hardMarks, (q) => { const c = pr.project(q); return c && c[0] > -10 && c[1] > -10 && c[0] < size.w + 10 && c[1] < size.h + 10 ? [c[0] + pg.left, c[1] + pg.top] : null; }); }
    worldOrb.latched(f.keys.shift || f.keys.ctrl); // (a latched key on a phone lets a tap on the origin through to be added, as a held Shift does, `in_2815`)
    worldOrb.passive(!!state.tool || !!state.op || !!state.picking || !!state.awaiting || !!state.sketchOn); // (in an open sketch the origin is a point to click; outside one a plain left click on the dot hides the axes whatever is selected, `in_463`, `in_2698` 30a, and only a Shift or Ctrl click goes through to add the origin to the selection, `worldorb.ts`; `in_2689`, `onshape-dimension-two-things-typed-value-ignored`)
    { const pg = host.getBoundingClientRect(); const c = projector(state.cam, size.w, size.h).project([0, 0, 0]); worldOrb.update(!dctx.open && c && c[0] > -20 && c[1] > -20 && c[0] < size.w + 20 && c[1] < size.h + 20 ? [c[0] + pg.left, c[1] + pg.top] : null, f.worldHidden, view.originHidden(state.cam)); }
    // (the bar's own buttons first: `toolChip.update` lays the row out, and one switched on after it was not in the row until something else drew the screen again, `in_3527`)
    exitExploded.update(!dctx.open && !!f.explodeBar && !f.splitShown); // (a preview of cuts has Draw more cuts in its place)
    reassemble.update(!dctx.open && f.apart && !f.explodeBar && !f.splitShown);
    groupButtons.update(dctx.open ? [] : f.suggest?.items.map((o) => o.id) ?? []); // (the same offers as the bubbles beside the parts: Select similar, Group, Ungroup)
    backButton.update(dctx.open);
    const tool = inHand(), covered = !!tool?.covers;
    clayButton.update(dctx.open || covered || state.tool ? null : clayChoice(scene(state.session))?.cut ?? null);
    slashUi.update(dctx.open || covered || state.tool ? null : slashChoice(scene(state.session))?.kind ?? null);
    if (trimAsking) { // (the shape clicked in the view is taken as the section)
      const got = drawnSection(scene(state.session), state.session.click.selection);
      if (got) {
        state = { ...state, session: { ...state.session, click: { ...state.session.click, selection: [] } } };
        if (got.ok) { useTrim(got.pick); say("Drag along a part to lay trim"); } else say(got.why);
      }
    }
    moldingBar.update(dctx.open || covered || state.tool ? null : moldingChoice(scene(state.session)), state.partCut?.trim ? "points" : slashing?.trim ? "free" : null, trimPick);
    lookCard.update(dctx.open || scan2d.active || scan3d.active || scanViews.active || scanVideo.active || covered ? null : lookShown());
    isolateButtons.update(!dctx.open && f.isolated, !dctx.open && f.canIsolate); // (a sheet of drawings has no bodies to hide or show)
    meshCadButton.update(!dctx.open && !tool && !state.tool && !state.op && !state.repeat && !state.repick && !state.picking && !state.awaiting && state.exploded === null && !meshCad.active && !doctor.open
      && meshCadTarget(scene(state.session), selection(state.session)).ok); // (gone as soon as anything is begun, so the bar stays clear)
    selectBar.update(!dctx.open && !inHand() && (state.dragSelect || (ctrlHeld && !state.tool && !state.op)) ? { set: pickOf(state) } : null); // (before the bar is laid out below: a lone Ctrl press draws one frame)
    toolChip.name(dctx.open ? null : f.selectedName);
    toolChip.normal(!dctx.open);
      barSketchId = f.openCut?.id ?? f.sketchId;
      toolChip.update(dctx.open ? drawingToolFrame() : tool ? null : f.tool, dctx.open ? null : tool ? { ...tool.bar(), ...(tool.stays ? { stays: true as const } : {}) } /* (a mode that stays says so in the bar's tips, `in_4151`) */ : pendingInsert && !f.confirm && !f.tool && !f.sketching ? { kind: "insertfile", label: "Insert file", cancelOnly: true, leaveAction: INSERT_LEAVE_ID } /* (a file that waits for its click has the cross in the bar: nothing to apply, the click places it, `in_2755`) */ : f.confirm, lastDevice === "touch", dctx.open || covered ? [] : f.options, dctx.open ? sheetCanStep() : tool?.canStep?.() ?? f.undoRedo, !dctx.open && f.sketching, !dctx.open && f.sketchCut, dctx.open ? "" : f.sketchName, dctx.open ? null : f.sketchState /* (the detailed display: the sketch's state beside its name, all the time it is open, `dec_detailed_display`; apart from the name, which is typed in, `in_2756`) */, dctx.open ? null : f.openCut?.name ?? null); if (!dctx.open) toolChip.offerTeach(); toolChip.publish(); // (a sheet is a world of its own: none of the model's sketch, options or steps show in the bar, `in_2747`)
    { const pg = host.getBoundingClientRect(); const pj = projector(state.cam, size.w, size.h).project; cutParts.update(f.cut ? f.cut.parts.map((p) => { const q = pj(p.at); return { ...p, at: [q[0] + pg.left, q[1] + pg.top] as [number, number] }; }) : null); }
    { const h = hardware ? holesOptions() : null; holeBar.update(h ? h.bar : null); view.setToolpath(h && h.view ? h.view : connectMarks() ?? f.toolpath, state.cam); } // (the holes the panel would cut are drawn over the model, `dec_parts_tool`)
    previewBar.update(f.previewBar);
    motionBar.update(f.motionBar);
    explodeBar.update(f.explodeBar);
    const scanned = scan2d.active ? scan2d.box() : scan3d.active ? scan3d.box() : scanViews.active ? scanViews.box() : null; // (Scan 3's panel is no body yet: it is looked for by itself)
    resetView.update(scanned ? !state.anim && !inView(state.cam, view.size().w, view.size().h, { id: "scan", ...scanned }, projector(state.cam, view.size().w, view.size().h).project as (p: Vec3) => [number, number]) : !dctx.open && f.resetView); // (a sheet has no 3D view to bring back)
    // game mode and the straight (orthographic) view, in and out, cleanly (`in_467`, `in_469`, `in_471`): going in while a straight view is on or on its way puts it away smoothly (the animation is given up
    // properly, so no half-made view is left); a view that becomes straight or goes on its way to it while in game mode ends the game mode
    if (recognizer.game && !wasGame) {
      const to = state.anim?.to.straight ? state.anim.to : state.cam.straight ? state.cam : null;
      if (state.anim?.to.straight) state = stopView(state);
      if (state.cam.straight) state = { ...state, cam: { ...state.cam, straight: false, mix: 0.03 }, mixT0: -1, mixBase: 0.03, orthoDebt: 0 };
      straightLeft = to && { to, at: state.cam };
    } else if (recognizer.game && (state.cam.straight || state.anim?.to.straight)) input.toggleGame();
    else if (!recognizer.game && wasGame) {
      // Space held and let go with the view not moved at all (a tap, `sw-space-throws-model-out-of-view`): the straight view it put away comes back, so a held flight begun by accident changes nothing
      const l = straightLeft, c = state.cam;
      if (l && settings.input.spaceFly === "hold" && !c.straight && !state.anim && c.distance === l.at.distance && c.azimuth === l.at.azimuth && c.elevation === l.at.elevation && c.target.every((v, k) => v === l.at.target[k])) state = { ...state, anim: { from: c, to: l.to, t0: now }, mixT0: null, orthoDebt: 0 };
      straightLeft = null;
    }
    wasGame = recognizer.game;
    recognizer.setMenu(ring.open && recognizer.game); // (a menu open in game mode fixes the view against the mouse and the keys: the mouse turns the selection round it, `in_467`)
    // a ring opened in game mode stands where it was opened, in the world; the view tilts, just enough, to bring the lit option under the crosshair, and comes back when the menu goes (`in_471`)
    {
      const pg = host.getBoundingClientRect();
      let want: [number, number] = [0, 0]; // (the tilt that is wanted, in swivel units)
      if (ringAnchor && !ring.open) ringAnchor = null;
      if (ringAnchor) {
        const eye = position(state.cam);
        const fwd = basis(state.cam).forward;
        const ahead = [0, 1, 2].reduce((t, k) => t + (ringAnchor![k]! - eye[k]!) * fwd[k]!, 0);
        const p = ahead > 0.05 ? projector(state.cam, size.w, size.h).project(ringAnchor) : null;
        if (!p || p[0] < 0 || p[1] < 0 || p[0] > size.w || p[1] > size.h) { closeMenus(); ringAnchor = null; }
        else {
          ring.moveTo(pg.left + p[0], pg.top + p[1]);
          // the view follows the mouse smoothly (the crosshair goes where the mouse's stick points, in no steps); which option is lit is decided from the same stick, in steps, and a click chooses it (`in_518`)
          const stick = ring.stickOffset();
          if (stick) {
            const focal = size.h / 2 / Math.tan((settings.view.fovDeg * Math.PI) / 360); // (pixels from the eye to the picture, so a number of pixels is an angle)
            const k = focal * settings.view.orbitRadPerPx;
            want = [tilt[0] + (pg.left + p[0] + stick[0] - (pg.left + pg.width / 2)) / k, tilt[1] + (pg.top + p[1] + stick[1] - (pg.top + pg.height / 2)) / k];
          } else want = tilt;
        }
      }
      if (!ringAnchor) want = [0, 0]; // (the ring is gone: the view comes back)
      const d: [number, number] = [(want[0] - tilt[0]) * 0.25, (want[1] - tilt[1]) * 0.25];
      if (Math.abs(d[0]) > 0.02 || Math.abs(d[1]) > 0.02) { state = reduce(state, { type: "swivel", dx: d[0], dy: d[1] }, env()); tilt = [tilt[0] + d[0], tilt[1] + d[1]]; dirty = true; }
      else if (!ringAnchor && (tilt[0] !== 0 || tilt[1] !== 0)) tilt = [0, 0];
    }
    { const pg = host.getBoundingClientRect(); crosshair.update(recognizer.game && document.pointerLockElement !== null, { x: pg.left + pg.width / 2, y: pg.top + pg.height / 2 }); }
    toolCursor.update(dctx.open ? drawingToolFrame().kind : f.tool ? f.tool.kind : inHand()?.held?.holding() ? inHand()!.held!.icon() : null); // (a sheet has its tool at the pointer too: Measure at rest, Note once picked, `in_2743`)
    const project = projector(state.cam, size.w, size.h).project;
    // what comes before the constraint bubbles: the ring, and the number bubbles (and the helper bubble, the suggestions and the hint icons), as they stood on the last frame
    // the pull arrows of the value bubbles are kept clear too, in small steps along each (`in_2132`): a bubble no longer stands on the arrow that is being pulled
    // (and the double arrows of what is selected: the length of an edge stood over the arrow that rounds it, `solid-10`)
    const pullHandles = (f.gizmo?.handles ?? []).flatMap((h) => (h.kind === "arrow" && h.both ? [{ from: h.points[0]!, at: h.points[1]! }] : []));
    const arrowBoxes = [...pullHandles, ...(f.entries.length ? f.entries : f.entry ? [f.entry] : [])].flatMap((e) => {
      if (!e.at || !e.from) return [];
      const [a, b] = [e.from, e.at].map((v) => { const q = project(v); return [q[0] + page.left, q[1] + page.top] as [number, number]; }) as [[number, number], [number, number]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (!Number.isFinite(len)) return []; // (an arrow tip far behind the eye or at the end of the world has no place on the page: the frame went wrong over it and the bodies were not drawn that frame, `in_2251`)
      const n = Math.min(80, Math.max(1, Math.ceil(len / 20)));
      return Array.from({ length: n + 1 }, (_, i) => { const x = a[0] + ((b[0] - a[0]) * i) / n, y = a[1] + ((b[1] - a[1]) * i) / n; return [x - 9, y - 9, x + 9, y + 9] as [number, number, number, number]; });
    });
    const inFront = [...arrowBoxes.map((r) => ({ left: r[0], top: r[1], right: r[2], bottom: r[3] })), ring.rect(), bottomBarRect(), keypad.rect(), controls.rect(), ...chips.map((c) => c.rect()), notices.helpRect(), hintIcons.rect(), ...touchRects].flatMap((r) => (r ? [[r.left, r.top, r.right, r.bottom] as [number, number, number, number]] : []));
    // the box on the page of the body or the face of a body that is selected (`in_1946`): its buttons stand beside it, not on it
    const partBox = ((): [number, number, number, number] | null => {
      const scB = scene(state.session);
      const pts: Vec3[] = [];
      for (const r of selection(state.session)) {
        const q = scB.parts[r];
        if (q?.kind === "body" && q.bbox) { const { min: a, max: b } = q.bbox; for (const x of [a[0], b[0]]) for (const y of [a[1], b[1]]) for (const z of [a[2], b[2]]) pts.push([x, y, z]); }
        else if (q?.kind === "plane" && q.origin === "body" && q.mesh) for (const c of extremes(q.mesh)) pts.push(c);
      }
      if (!pts.length) return null;
      let [l, t, rr, b] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const q of pts) { const c = project(q); if (!c || !Number.isFinite(c[0]) || !Number.isFinite(c[1])) continue; l = Math.min(l, c[0]); t = Math.min(t, c[1]); rr = Math.max(rr, c[0]); b = Math.max(b, c[1]); }
      return Number.isFinite(l) ? [l + page.left, t + page.top, rr + page.left, b + page.top] : null;
    })();
    // the buttons of what is selected are bubbles (`in_1952`; they were a bar of their own, `in_1160`): the icons of a body, a sheet or a cut, the gear with its list, the eye of a hidden body the pointer is over, and what is on
    // offer that is not a constraint of a drawing (select similar, the mates of bodies). They stand in a row beside the part, not on it (`in_1946`): under it, else over it, else to its right or left, the first that is whole
    // on the screen, by where it was clicked; a part that fills the screen leaves no such place, and the row then stands at the edge of the screen nearest under it. Each can be dragged off, as any bubble can.
    const scanIcon = scanIconNow();
    const acts = actAnnotations([
      ...(scanIcon ? [{ id: `scanagain:${scanIcon.step}`, icon: "pencil", title: "Edit this scan" }] : []),
      ...(f.bar?.icons ?? []),
      ...(f.bar?.gear ? [{ id: "gear", icon: f.bar.gear.icon ?? "gear", title: f.bar.gear.title ?? "Gear: edit it or add a meshing one", menu: f.bar.gear }] : []),
      ...(f.suggest ? f.suggest.items.map((o) => ({ id: o.id, icon: o.id === "fixed" ? "unlock" : iconKey(o.id), title: o.id === "mate:horizontal" || o.id === "mate:vertical" ? `Keep this ${o.label.toLowerCase()}: click to lock it so (an offer for what is selected; nothing holds it yet)` : o.id.startsWith("mate:") ? `${o.label}: click to make this constraint (an offer for what is selected; nothing holds it yet)` : o.label, amber: true as const })) : []),
    ], f.suggest?.at ?? f.bar?.at ?? scanIcon?.at ?? [0, 0, 0]);
    const actRow = ((): [number, number] | null => { // (the left and the top of the row, on the page)
      if (!acts.length) return null;
      const toPage = (p: Vec3 | null | undefined): [number, number] | null => { if (!p) return null; const q = project(p); return q && Number.isFinite(q[0]) && Number.isFinite(q[1]) ? [q[0] + page.left, q[1] + page.top] : null; };
      const at = (state.grab && selection(state.session).includes(state.grab.ref) ? toPage(state.grab.point) : null) ?? toPage(f.suggest?.at ?? f.bar?.at ?? scanIcon?.at);
      if (!at) return null;
      const STEP = 30, GAP = 18, w = acts.length * STEP - 4, h = 26;
      const onScreen = (left: number, top: number): [number, number] => [Math.max(10, Math.min(innerWidth - w - 10, left)), Math.max(56, Math.min((controls.rect()?.top ?? innerHeight - 4) - h - 6, top))]; // (the top keeps clear of the tools' bar; the bottom of the row Undo X Y Z Redo, which stands above the bottom bar: the row of icons was drawn on those buttons, `in_2689`, `print-chips-overlap-view-bar`)
      if (!partBox && scanIcon?.pointed && !f.bar && !f.suggest) return onScreen(at[0] - w / 2, at[1] - h - 8); // (pointed at only: just over the top of the scan, a short way for the pointer)
      if (!partBox) return onScreen(at[0] - w / 2, at[1] + 44); // (parts of a drawing, a sheet, a hidden body: under the spot, clear of the bubbles that stand round it)
      const [l, t, r, b] = partBox, cx = Math.max(l, Math.min(r, at[0])) - w / 2, cy = Math.max(t, Math.min(b, at[1])) - h / 2;
      const fits = ([x, y]: [number, number]) => { const [fx, fy] = onScreen(x, y); return Math.abs(fx - x) < 1 && Math.abs(fy - y) < 1; };
      return ([[cx, b + GAP], [cx, t - GAP - h], [r + GAP, cy], [l - GAP - w, cy]] as [number, number][]).find(fits) ?? onScreen(cx, b + GAP);
    })();
    // (the circle menu is open: the bubbles behind it fade, `in_2129`; and while a tool waits for a body to be clicked, Subtract or an operation with nothing selected: a lock's bubble in the middle of the part took the
    // click meant for the body and opened its number, so the Subtract never ran, `in_2689`, `multi-mate-bubble-steals-clicks-on-the-part`)
    bubbles.fade(ring.open || ((!!state.awaiting?.manual || !!state.picking) && !state.op && !state.tool));
    if (bubbles.update([...f.annotations, ...holeNotes(), ...(actRow ? acts : [])], (p, a) => { if (a?.act && actRow) return [actRow[0] + 13 + a.act.row * 30, actRow[1] + 13]; const q = project(p); return [q[0] + page.left, q[1] + page.top]; }, f.flash, f.avoid, inFront)) sliding = true; // (a bubble still sliding to its place: another frame)
    { const sc = scene(state.session); if (namedOf !== sc) { namedOf = sc; named = namedSketches(sc); }
      const pj = projector(state.cam, size.w, size.h).project;
      sketchNames.update(dctx.open || f.operating || scan2d.active && scan2d.box() || scan3d.active && scan3d.box() || scanViews.active && scanViews.box() ? [] : placeSketchNames(named, basis(state.cam), (p) => pj(p) as [number, number] | null, f.sketchFocus).filter((n) => sketchNames.typing(n.id) || n.spots.every((p) => visibleFrom(sc, projector(state.cam, size.w, size.h).view(0, 0), p))) /* (a name behind a body is not drawn through it) */.map((n) => ({ ...n, open: n.id === f.sketchId || n.id === f.openCut?.id, cut: isCutSketch(n.id), picked: n.id === f.sketchFocus })), [...bubbles.shownRects(), ...chips.flatMap((c) => c.rect() ?? [])].map((r) => [r.left, r.top, r.right, r.bottom] as const)); } // (after the numbers: a name does not lie on one)
    view.setNotes(f.annotations.flatMap((a) => a.lines), f.annotations.flatMap((a) => a.dashed ?? []), state.cam.distance * 0.012);
    { // the Measure tab with two overlapping bodies selected asks the kernel for the volume they share, once; the answer is drawn when it comes (`dec_measure_report`, `in_622`)
      const sc = scene(state.session);
      const two = selection(state.session).filter((r) => sc.parts[r]?.kind === "body");
      if (state.panel === "measure" && two.length === 2 && !state.session.outcome.kernel?.stale && clearanceBetween(sc, two[0]!, two[1]!)?.kind === "overlap") requestOverlap(engine, sc, two[0]!, two[1]!, () => { dirty = true; });
    }
    panel.update(dctx.open || !f.panel ? null : (f.panel.kind === "history" || f.panel.kind === "bodies" || f.panel.kind === "sketches" || f.panel.kind === "parameters" || f.panel.kind === "groups") ? { ...f.panel, file: projects.name } : f.panel); // (a drawing has its own window, the one with its list of drawings: the model's History is not shown, `in_2720`)
    const onPage = (p: Vec3 | null | undefined): [number, number] | null => { if (!p) return null; const q = project(p); return [q[0] + page.left, q[1] + page.top]; };
    // the icon stands at the upper left of the handles, out of the way of the arrows and rings (`in_215`)
    const corner = f.modeSwitch ? f.modeSwitch.pts.map((p) => onPage(p)!).reduce<[number, number]>((c, q) => [Math.min(c[0], q[0]), Math.min(c[1], q[1])], [Infinity, Infinity]) : null;
    gearBox.update(f.entry?.panel ? f.entry : null);
    const valueBubbles = (f.entries.length ? f.entries : f.entry ? [f.entry] : []).filter((e) => !e.panel && !(lastDevice === "touch" && state.tool && !state.op && !e.at && !e.model)); // (a finger with a tool armed and no point held or set has nothing to measure: the box went to the bottom middle, over the bar, after the view was turned, `in_2957`)
    // (`in_2808`: a value bubble keeps off the tip of every arrow of the operation, off the finger's drag icons and off the bubbles of the operation already put down, so a finger can take the arrow, and they never stand on each other)
    const tipPad = COARSE ? 30 : 10;
    const topBtn = ICON_AT.size; // (the History and ⋯ buttons stay over everything: a number bubble must not be put under either, `in_2808`)
    const cornerBoxes: [number, number, number, number][] = [[12, 12, 12 + topBtn, 12 + topBtn], [window.innerWidth - 12 - topBtn, 12, window.innerWidth - 12, 12 + topBtn]];
    const tipBoxes = valueBubbles.flatMap((e) => {
      const q = onPage(e.at), o = onPage(e.from);
      if (!q) return [];
      const boxes: [number, number, number, number][] = [[q[0] - tipPad, q[1] - tipPad, q[0] + tipPad, q[1] + tipPad]];
      // the shaft of the arrow too, in small steps from its tip back toward its other end (as the bubbles of the arrows are kept clear in small steps, `in_2132`): a bubble pushed in from the edge of the screen or from a short arrow stood on the arrow it measures
      if (o) { const len = Math.hypot(q[0] - o[0], q[1] - o[1]), n = Math.min(12, Math.floor(len / 14)); for (let k = 1; k <= n; k++) { const t = k / (n + 1), x = q[0] + (o[0] - q[0]) * t, y = q[1] + (o[1] - q[1]) * t; boxes.push([x - 5, y - 5, x + 5, y + 5]); } }
      return boxes;
    });
    const barBoxes = [bottomBarRect(), controls.rect()].flatMap((r) => (r ? [[r.left, r.top, r.right, r.bottom] as [number, number, number, number]] : [])); // (a size bubble keeps off the bar, its words and the row above it, `in_2819`: the one with nothing to stand by too)
    valueBubbles.forEach((e, i) => chipAt(i).update(e.fields, e.unit || "mm", onPage(e.at), onPage(e.from), !!state.tool && lastDevice !== "touch", lastDevice === "touch", !!e.constraint, (e.opacity ?? 1) * (ring.open ? 0.22 : 1), e.swap ?? null, [...barBoxes, ...(!e.at ? [] : [...tipBoxes, ...cornerBoxes, ...(keypad.rect() ? [[keypad.rect()!.left, keypad.rect()!.top, keypad.rect()!.right, keypad.rect()!.bottom] as [number, number, number, number]] : []), ...touchRects.map((r) => [r.left, r.top, r.right, r.bottom] as [number, number, number, number]), ...chips.slice(0, i).flatMap((c) => { const r = c.rect(); return r ? [[r.left, r.top, r.right, r.bottom] as [number, number, number, number]] : []; })])])); // (a mouse draws through the bubble: a finger can tap into it to type a size, `in_289`)
    for (let i = valueBubbles.length; i < chips.length; i++) chips[i]!.update(null, "mm", null);
    modeSwitch.update(f.modeSwitch, corner && Number.isFinite(corner[0]) ? corner : null, chips.flatMap((c) => c.rect() ?? [])); // (after the bubbles: it keeps off them, `in_231`)
    const learnNote = learn.notice(), hiddenNote = learn.hiddenNote();
    const working = kernelSign(f.notices.find((n) => n.kind === "busy"), !!(engine as { pending?: boolean }).pending, now); // (the kernel's wait is the one ring in the bottom line, `in_2817`)
    const shownNotices = f.notices.filter((n) => n.kind !== "busy");
    const lessonLine = learn.line(), // (a phone: the step's words go in the bottom line, over a message that only informs, not over one that refuses)
      withLesson = (l: Notice[]): Notice[] => {
        const st = l.find((n) => n.kind === "status"),
          refused = !!st && (learn.correcting(st.text) || /^(can.?t|cannot|could not|couldn.?t|nothing|no |not |needs|need |too |failed|unable)/i.test(st.text));
        if (!refused) refusedText = "";
        else if (refusedText !== st!.text) { refusedText = st!.text; refusedAt = now; setTimeout(() => { dirty = true; }, 4100); } // (a message that refuses stands over the lesson's line for a few seconds, then the line comes back: it did not clear of itself and the lesson was out of sight, `in_3033`)
        return lessonLine && !(refused && now - refusedAt < 4000) ? [{ kind: "status", text: lessonLine.text, whole: true, lesson: true }, ...l] : l; // (the others stay behind the line: the message button opens them and the bar keeps their buttons, `in_3190`)
      };
    notices.update(withStaleDrawing(withWaitingFile(withLesson([...(toolChip.instruction() ? [{ kind: "status" as const, text: toolChip.instruction() }] : []), ...(offer ? [offer] : []), ...tooBigNote(), ...speedNote(), ...((n) => (n ? [n] : []))(doctor.notice()), ...(hiddenNote ? [hiddenNote] : []), ...(learnNote && !shownNotices.some((n) => n.kind === "done") ? [...shownNotices, learnNote] : shownNotices), ...(!offer && backupNote ? [backupNote] : [])]), lastDevice === "touch")), { onPage, bubble: (id) => bubbles.rectOf(id), touch: lastDevice === "touch", now });
    toolChip.note(notices.folded().on, notices.folded().dot, () => notices.unfold(), notices.folded().warn); // (read after the messages are drawn, so the button is there at once when one is folded or dismissed, `in_3488`)
    toolChip.inline(notices.inline()); // (a sketch's pencil and eye stand in the bar's row, not in the words' line, `in_2970`)
    { const shown = f.done ?? (learnNote && !f.notices.some((n) => n.kind === "done") ? learnNote : null), d = shown?.text ?? ""; if (d && d !== doneWas) { if (shown?.side === "menu") controls.flashMenu(); else if (shown?.side !== "env") controls.flashList(); } doneWas = d; }
    controls.hint(f.lookHint);
    { // (the History list and the ⋯ list are never open together when the page has no room for both side by side: the one opened last stays, `in_2773`)
      const left = dctx.open ? dctx.panel : !!slot.top || !!state.panel, right = menu.open || !!rightSlot.top;
      if (left && right && narrowPage()) {
        if (sides.left && !sides.right) { if (dctx.open) { dctx.panel = false; drawingRender(); } else { slot.closeAll(); if (state.panel) dispatch({ type: "panel", name: state.panel }); } dirty = true; } // (the ⋯ list was opened after: the History list goes)
        else { if (menu.open) closeMenus(); rightSlot.closeAll(); dirty = true; } // (the History list was opened after, or both at once: the ⋯ list goes)
      }
      sides.left = left; sides.right = right;
    }
    controls.menuOpen(menu.open || !!rightSlot.top);
    controls.menuWarn(saveDue);
    controls.listLook(dctx.open ? "insertfile" : "history", dctx.open ? "The selected sheet: its views and settings" : "History: the steps, the bodies and the sketches"); // (on a sheet the corner icon is a page with a plus: the window is about pages, `in_2748`)
    controls.listOpen(slot.top ? "history" : null);
    controls.facing(f.facing);
    controls.behind(stepsBehind(state.session.history)); // (the steps the list fades, not the commands, `in_2689`, `f360-rollback-mark-late-and-miscounted`)
    controls.broken(rowsBroken(state.session.history, state.session.outcome)); // (a step that is not made is marked on the icon too, so it is seen with the list closed, `in_2689`)
    controls.unsure(rowsUnsure(state.session.history, state.session.outcome.doubts));
    { const can = dctx.open ? sheetCanStep() : inHand()?.canStep?.() ?? { undo: state.session.history.cursor > 0 || !!state.canceled, redo: state.session.history.cursor < state.session.history.commands.length || !!state.session.history.undone?.length }; controls.canStep(can.undo, can.redo); } // (on a sheet only the sheets' own steps can be undone, `in_2745`)
    hintIcons.update(f.hint?.kinds ?? [], onPage(f.hint?.at), [toolCursor.rect(), bottomBarRect(), keypad.rect(), ...bubbles.rects()].flatMap((r) => (r ? [r] : [])));
    // a finger has no hover and cannot drag small arrows: each point of a figure being drawn (the ones set, and the next one, held) has a drag icon, joined to it by a dotted line, and so has an arrow or ring that was tapped; a tap anywhere else sets the point held, or applies (`in_283`..`in_288`)
    const th = lastDevice === "touch" ? f.touchHelper : null;
    const clampTo = (q: [number, number]): [number, number] => [Math.max(30, Math.min(size.w - 30, q[0])), Math.max(30, Math.min(size.h - 30, q[1]))];
    const anchors = th ? th.points.map((p) => ({ index: p.index, anchor: project(p.at) as [number, number], pad: p.pad, from: p.from ? (project(p.from) as [number, number]) : null, also: (p.also ?? []).map((o) => ({ anchor: project(o.at) as [number, number], from: project(o.from) as [number, number] })) })).filter((a) => Number.isFinite(a.anchor[0]) && Number.isFinite(a.anchor[1])) : [];
    // (`in_2809`: on a touch screen every pull arrow has a finger-sized pad at its tip from the moment it shows; two that would lie on each other are pushed apart, along the line between them, which is about the way the arrows run, so each can be pressed alone)
    const PAD_APART = CONTROL.touch + 2; // (the pad is that wide: two pushed apart keep a hair between them)
    const padAt = new Map<number, [number, number]>();
    const padKs = anchors.flatMap((a, k) => (a.pad ? [k] : []));
    const handleDrag = !!state.drag && "handle" in state.drag;
    const held = handleDrag ? recognizer.touchHeld() : null; // (the icon the finger holds goes where the finger goes, whatever kind of icon it is: one rule for the tab of an arrow, of a ring, of the orb and of a point of a figure, `in_2959`)
    if (handleDrag && lastPads.length === padKs.length) {
      const own = held ? lastPads.reduce((best, c, n) => (Math.hypot(c[0] - held.icon[0], c[1] - held.icon[1]) < Math.hypot(lastPads[best]![0] - held.icon[0], lastPads[best]![1] - held.icon[1]) ? n : best), 0) : -1;
      padKs.forEach((k, n) => padAt.set(k, n === own && held ? [lastPads[n]![0] + held.dx, lastPads[n]![1] + held.dy] : lastPads[n]!));
    }
    else {
      const placed: [number, number][] = [];
      for (const k of padKs) {
        // the pad stands off the tip, along the way the arrow points, joined to it by a dashed line, so it does not cover what it moves (`in_2954`)
        const A = anchors[k]!, fr = A.from, STAND = 70;
        // (arrows held together share one pad: it stands off the middle of their tips, along the mean of the ways they point, `in_2999`)
        const ways = [A, ...A.also].map((o) => { const f = o === A ? fr : o.from; const [wx, wy] = f ? [o.anchor[0] - f[0], o.anchor[1] - f[1]] : [0, 0]; const wl = Math.hypot(wx, wy); return wl > 1 ? [wx / wl, wy / wl] : [0, 0]; });
        const mid: [number, number] = [[A, ...A.also].reduce((t, o) => t + o.anchor[0], 0) / (1 + A.also.length), [A, ...A.also].reduce((t, o) => t + o.anchor[1], 0) / (1 + A.also.length)];
        let [ux, uy] = [ways.reduce((t, w) => t + w[0]!, 0), ways.reduce((t, w) => t + w[1]!, 0)];
        const ul = Math.hypot(ux, uy);
        [ux, uy] = ul > 0.3 ? [ux / ul, uy / ul] : [0, 1];
        let c = clampTo([mid[0] + ux * STAND, mid[1] + uy * STAND]);
        if (Math.hypot(c[0] - mid[0], c[1] - mid[1]) < 40) c = clampTo([mid[0] - ux * STAND, mid[1] - uy * STAND]); // (no room that way: the other side of the tip)
        for (let pass = 0; pass < 3; pass++) for (const o of placed) {
          const d = Math.hypot(c[0] - o[0], c[1] - o[1]);
          if (d >= PAD_APART) continue;
          const [ux, uy] = d > 0.5 ? [(c[0] - o[0]) / d, (c[1] - o[1]) / d] : [0, 1];
          c = clampTo([o[0] + ux * PAD_APART, o[1] + uy * PAD_APART]);
        }
        placed.push(c);
        padAt.set(k, c);
      }
    }
    if (!handleDrag) lastPads = padKs.map((k) => padAt.get(k)!); // (the base the held one is moved from)
    const icons = anchors.map((a, k) => {
      if (a.pad) return { ...a, icon: padAt.get(k)! };
      if (th!.kind === "handle") {
        if (handleDrag && lastIcon) return { ...a, icon: held ? [lastIcon[0] + held.dx, lastIcon[1] + held.dy] as [number, number] : lastIcon }; // (the icon goes with the finger while an arrow is being dragged)
        const below = clampTo([a.anchor[0], a.anchor[1] + 76]);
        return { ...a, icon: below[1] - a.anchor[1] < 40 ? clampTo([a.anchor[0], a.anchor[1] - 76]) : below }; // (below the arrow, or above it where there is no room)
      }
      // a point of a figure: the icon stands on the side away from the other points, so the icons do not cover each other or the figure
      const others = anchors.filter((_, j) => j !== k);
      const [cx, cy] = others.length ? [others.reduce((t, o) => t + o.anchor[0], 0) / others.length, others.reduce((t, o) => t + o.anchor[1], 0) / others.length] : [a.anchor[0] - 1, a.anchor[1] - 1];
      const [dx, dy] = [a.anchor[0] - cx, a.anchor[1] - cy];
      const len = Math.hypot(dx, dy) || 1;
      return { ...a, icon: clampTo([a.anchor[0] + (dx / len) * 66, a.anchor[1] + (dy / len) * 66]) };
    });
    if (!handleDrag || !th) lastIcon = th?.kind === "handle" && icons[0] && !icons[0].pad ? icons[0].icon : null;
    recognizer.setTouchHelper(th ? { kind: th.kind, icons: icons.map((c) => ({ anchor: c.anchor, icon: c.icon, index: c.index, ...(c.pad ? { pad: c.pad } : {}) })), closes: th.kind === "handle" && th.applies, handles: th.handles.map((p) => p.map((q) => { const r = project(q); return [r[0], r[1]] as [number, number]; })) } : null);
    const room = CONTROL.touch + 4; // (the pad and a hair round it: what the bubbles keep clear of)
    const rects = icons.map((c) => new DOMRect(c.icon[0] + page.left - room / 2, c.icon[1] + page.top - room / 2, room, room));
    const touchMoved = JSON.stringify(rects) !== JSON.stringify(touchRects); // (the bubbles and suggestions are laid out again round them next frame)
    touchRects = rects;
    touchHandle.update(icons.map((c) => ({ icon: [c.icon[0] + page.left, c.icon[1] + page.top] as [number, number], target: [c.anchor[0] + page.left, c.anchor[1] + page.top] as [number, number], vertex: th?.kind === "figure", kind: th?.kind ?? "", index: c.index, also: c.also.map((o) => [o.anchor[0] + page.left, o.anchor[1] + page.top] as [number, number]) })));
    boxView.update(f.box, page.left, page.top);
    host.style.cursor = f.cursor;
    const tBuilt = performance.now();
    view.render(state.cam, f.grid); lastGrid = f.grid;
    const tEnd = performance.now();
    timing.add("frame: work out (frameOf)", tMade - tFrame);
    timing.add("frame: build what is drawn", tBuilt - tMade);
    timing.add("frame: draw (render)", tEnd - tBuilt);
    timing.add("frame: all", tEnd - tFrame);
    drawnAt = tEnd;
    const waiting = !!state.session.outcome.kernel?.stale;
    if ((settings.view.quality === "auto" || (speedCheck && !speedAnswered && !speed.slow)) && !waiting && !reading && !settingsPage.isOpen && !asking() && !navigator.webdriver) speedFrameAt = now; // (a frame while the kernel works says nothing of drawing)
    if (waiting && staleSince === null) staleSince = tFrame;
    else if (!waiting && staleSince !== null) { timing.add("edit: waiting for the kernel until its answer is drawn", tEnd - staleSince); staleSince = null; }
    if (state.building && !waiting) { dispatch({ type: "buildNext" }); dirty = true; } // (a model made a part at a time: the part that was made is drawn, now the next, `dec_gear_models`)
    controls.keysShown(!dctx.open && lastDevice === "touch"); // (Shift and Delete are a finger's keys: a mouse and a keyboard have their own, `in_3018`)
    controls.keysHeld(f.keys.shift, f.keys.ctrl); controls.selected(selection(state.session).length > 0); // (Shift and Delete show only with something selected, `in_2968`) // (the phone's keys beside Undo and Redo: for a finger, not on a sheet, `in_2815`)
    controls.looks(!dctx.open); // (the X Y Z buttons look along the model's axes: a sheet has none, `in_2715`)
    controls.update(window.innerWidth, window.innerHeight, settings.buttons.marginPx, settings.buttons.sizePx);
    lookMenu.update(dctx.open);
    scan3d.sync();
    dirty = sliding || panesFading || sketchFading || !!f.flash || !!f.gizmo?.pulse || f.entries.some((e) => e.opacity !== undefined && e.opacity < 1) || working || !!f.highlight.temp?.length || touchMoved || (f.standIns.length > 0 && !standShown); // keep drawing while a refused change flashes, the "working" sign turns, or the copies of a repeat pulse
  }
  requestAnimationFrame(frame);
}
window.addEventListener("resize", () => { view.resize(); dirty = true; });
void boot();
refreshTranslation(); // (the page in the language chosen, `dec_languages`)
