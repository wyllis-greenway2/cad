// The video scan's wiring (`dec_scan_fresh_link`): the one thing the app calls. It may use every layer, as `main.ts` does.
import type { Session } from "../interaction/session.ts";
import { importAny, IMPORT_DEFAULTS } from "../interaction/importfile.ts";
import { webFiles, webStore } from "../platform/web-files.ts";
import { t, language } from "../shared/i18n.ts";
import { unitName, lengthTypedText } from "../shared/units.ts";
import { turnBetween } from "./compiler/turn.ts";
import { scanSheet, type Paper } from "./compiler/sheet.ts";
import { findSheet, type Sheet } from "./compiler/findsheet.ts";
import { modelPicture } from "./compiler/modelpicture.ts";
import { advise, bandOf, left, noCoverage, sectorOf, BANDS, BARE_NEEDS, SECTORS, DARK, MOVING, TOP_NEEDS, TOP_FROM, type Advice, type Coverage } from "./compiler/coverage.ts";
import { openCamera, newScanId, sendFile, startScan, startLive, sendPiece, cancelScan, renameScan, listScans, bareNotes, scanModel, pictureUrl, pictureOf, firstPicture, type Camera, type ScanRecord } from "./platform/capture.ts";
import { createCapturePage, type Choices, type Dome, type Filming, type Quality, type Row } from "./ui/capturepage.ts";
import { readStl, writeStl, type Seen } from "./compiler/stl.ts";
import type { Cleaned } from "./compiler/clean.ts";
import { createCleaner, type Cleaner } from "./thread.ts";
import type { TrialPart } from "../ui/view/trial.ts";
import type { Wait } from "../ui/spinner.ts";

/** What the video scan needs of the app. */
export interface ScanVideoHost {
  session(): Session; made(session: Session): void;
  /** the part just added is brought into view */ frame(): void;
  /** a model drawn in the world view in place of the work's; null gives the work back */ show(part: TrialPart | null): void;
  /** the app takes the whole screen, where the browser lets it */ wholeScreen(): void;
  /** full screen is left, if it is on */ windowed(): void;
  /** the view comes to a part of this radius round this point */ lookAt(at: [number, number, number], radius: number): void;
  say(message: string): void;
  /** the app's one wait sign, over the world view, until what it answers is called */ wait(label: string): Wait;
  /** a fault, kept for a help request */ fault(message: string): void;
}

/** the scan this device filmed and waits for */
const PENDING = "cad.scan.pending";
/** a step's tutorial that has been seen and is not shown again by itself */
const SEEN = "cad.scan.coach.";
const TURN_EVERY = 230, LOOK_EVERY = 150, ASK_EVERY = 3000;
const ADVICE: Record<Advice, string> = {
  dark: "Too dark: add light.", slower: "Slower.", blurry: "Hold steadier.", showPage: "Show the whole empty page.", lookDown: "Look down at the page more.",
  gotPage: "Got the page.", covered: "All covered.", lower: "Lower the phone.", raise: "Raise the phone.", hold: "Hold here a moment.", turn: "Keep rotating the sheet and part.",
  higher: "Now go higher.", lowerNow: "Now go lower.", lookStraight: "Now look straight down.",
};
const HEIGHTS = ["Low", "Middle", "High"];
/** what is said while a sign of the picture is not good, and how long it stays after the last poor picture, ms */
const WRONG: Record<Quality["kind"], string> = { light: "Too dark: add light.", steady: "Too shaky: move more slowly.", sharp: "Blurry: hold steady, or wipe the lens." };
const STAYS = 1500;
/** what to do for each code of the processing's notes (`notes.json`, `notes_bare.json`); a code not here is not said */
const BETTER: Record<string, string> = {
  dark: "Add more light.",
  glare: "Avoid reflections: move the lamp, or use softer light.",
  blurry: "Wipe the lens, and move slowly with a steady hand.",
  surface: "Put a darker, plain surface under the page.",
  print: "Use the scan sheet, or a page with crisp, dark print.",
  lost: "Keep the whole page in view while filming.",
  bent: "Use stiffer paper, or tape it flat to a board.",
  low_views: "Also film from low down, almost level with the object.",
  high_views: "Also film from above, looking down at the object.",
  sides: "Turn the page all the way round, to show every side.",
  small: "Film closer, so the object looks larger.",
};
/** the codes that say the shape itself cannot be relied on, the worse one first */
const DOUBTS: Record<string, string> = {
  fallback: "The usual method failed: this shape is very rough.",
  rough: "The shape may be wrong: check it before relying on it.",
};

type Stage = "check" | "placing" | "object";

/** how often the sheet under the object is looked for, and how long one seen is still shown, ms */
const SEEK_EVERY = 400, SEEN_FOR = 1500;
/** how long no good sheet is seen before a scan without one is offered, and before a started film of it is dropped */
const OFFER_AFTER = 8000, LOST_AFTER = 4000;

/** the most the server takes for one video */
const LARGEST = 3e8;

export function createScanVideo(host: ScanVideoHost): { open(): void; close(): void; /** Escape: a step back */ escape(): void; /** the view brought back to the scan shown */ frame(): void; readonly active: boolean; shelf(give: (list: { id: string; name: string; at: number; thumb: string | null }[]) => void): Promise<void>; openKept(scan: string): void } {
  let active = false, screen: "overview" | "sheet" | "make" | "home" | "files" | "camera" | "scan" = "overview";
  /** the scan whose own window is open, the one being read for it, and the wait sign while it is made */
  let current: string | null = null, reading: string | null = null, sign: Wait | null = null;
  /** videos filmed beforehand, given instead of filming now */
  let given: { bare: File | null; object: File | null } = { bare: null, object: null };
  // cleaning a finished scan before it is added
  let tidy: { id: string; scan: Seen; /** the object's largest length, mm */ size: number; choices: Choices; result: Cleaned | null; working: boolean; cleaner: Cleaner } | null = null;
  // getting ready
  let paper: Paper = "A4";
  // filming
  let camera: Camera | null = null, stage: Stage = "check", cover: Coverage = noCoverage(), turned = 0, turnSeen = 0, chosen = 0, id = "";
  let bare: { type: string; data: Blob } | null = null, thumb: Blob | null = null;
  let previous: Float32Array | null = null, kept: Float32Array | null = null, before: Float32Array | null = null, sharps: number[] = [], followedAt = 0, startedAt = 0;
  // the sheet in view: what was last seen of it, how often of late, and whether its film runs
  let sheet: (Sheet & { w: number; h: number }) | null = null, recent: boolean[] = [], filmingSheet = false, turning = false, anyway = false, goodAt = 0, openedAt = 0;
  /** the sheet under the object, last seen, and when */
  let under: { w: number; h: number; corners: [number, number][]; at: number } | null = null, underSought = 0, turnWanted = false;
  /** the phone held turned from the screen's up (0, 90, 180 or -90 degrees), and whether starting again is being asked */
  let upright = 0, restarting = false;
  /** until when each sign of the picture stays up, and how bad it was */
  const poor: Partial<Record<Quality["kind"], { level: 1 | 2; until: number }>> = {};
  let warned = false;
  /** pictures of the scans made from their models */
  const pictures = new Map<string, string>();
  let picturing = false, objectKept = 0;
  /** what the check of the empty page's video said, as codes */
  let advised: string[] = [];
  let line = "", coach: "board" | "object" | null = null, asking = false, helper: Filming["helper"] = null, quality: Filming["quality"] = [], opening = false;
  /** what happened, sent along with the videos: for finding out why a scan came out badly */
  let log: unknown[] = [];
  // what is sent while filming
  let unsent: string | null = null, bareSent: Promise<boolean> = Promise.resolve(false), live: { pieces: Promise<void>; broken: boolean; missed: number } | null = null;
  /** the scan shown in the world view, and the rough ones that were shown by themselves already */
  let shown: { id: string; rough: boolean; at: [number, number, number]; radius: number } | null = null;
  // the scans
  let scans: ScanRecord[] | null = null, sending = new Map<string, number>(), // (the share sent of each scan on its way)
    asked: ReturnType<typeof setTimeout> | null = null;

  const page = createCapturePage(document.body, {
    close: () => close(),
    home: () => home(),
    fresh: () => { unshow(); toScreen("overview"); },
    back: () => back(),
    toSheet: () => { dropCamera(); toScreen("sheet"); },
    toMake: () => { toScreen("make"); },
    paper: (chosenPaper) => { paper = chosenPaper; show(); },
    scanAnyway: () => { anyway = true; void filmSheet(); },
    files: () => { screen = "files"; show(); },
    video: (which, file) => { if (file.size > LARGEST) return host.say(t("The video is too large.")); given = { ...given, [which]: file }; show(); },
    send: () => { void sendGiven(); },
    sheet: () => webFiles.saveBytes("scan-sheet.pdf", scanSheet(paper), "application/pdf"),
    camera: () => { void openTheCamera(); },
    main: () => { void next(); },
    again: () => { emptyAgain(); },
    height: () => { chosen = (chosen + 1) % BANDS.length; show(); },
    help: () => { coach = stage === "check" ? "board" : "object"; show(); },
    gotIt: () => { if (coach) webStore.set(SEEN + coach, "1"); coach = null; show(); },
    row: (scan) => { openScan(scan); },
    rename: (scan, name) => {
      const record = scans?.find((s) => s.id === scan);
      if (record) record.name = name.trim();
      renameScan(scan, name);
      show();
    },
    retry: (scan) => { void retry(scan); },
    clean: (change) => { changeTidy(change); },
    add: () => { void addTidy(); },
    keepOn: () => { asking = false; restarting = false; tick(); },
    restart: () => { if (stage !== "object" || opening) return; asking = restarting = true; show(); },
    restartNow: () => { void restart(); },
    anyway: () => { asking = false; void finish(); },
  });

  /** what a scan is called: the name given it, else when it was filmed */
  const when = (scan: string): string => {
    const given = scans?.find((s) => s.id === scan)?.name;
    if (given) return given;
    const [y, m, d, h, min] = scan.split("-").map(Number);
    return new Date(Date.UTC(y!, m! - 1, d!, h!, min!)).toLocaleString(language.code, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  const better = (codes: string[]): string[] => codes.flatMap((c) => (Object.hasOwn(BETTER, c) ? [t(BETTER[c]!)] : []));
  const doubt = (codes: string[]): string | null => { const c = Object.keys(DOUBTS).find((k) => codes.includes(k)); return c ? t(DOUBTS[c]!) : null; };
  const notesOf = (scan: string): string[] => scans?.find((s) => s.id === scan)?.notes ?? [];

  function row(s: ScanRecord): Row {
    const base = { id: s.id, when: when(s.id), picture: pictures.get(s.id) ?? (s.picture ? pictureUrl(s.id) : null), bar: null as number | null, retry: false, doubt: null as string | null, better: [] as string[] };
    if (s.state === "done") return { ...base, status: t("Ready to add"), tone: "green", doubt: doubt(s.notes ?? []), better: better(s.notes ?? []).slice(0, 3) };
    if (s.state === "working") return { ...base, status: t("Making the model: step {0} of {1}", s.step, s.steps), tone: "teal", bar: s.step / Math.max(1, s.steps) };
    if (s.state === "waiting") return { ...base, status: t("Waiting"), tone: "teal" };
    if (s.state === "failed") return { ...base, status: t("The scan failed: {0}", s.why), tone: "red", retry: true, better: better(s.notes ?? []).slice(0, 3) };
    return { ...base, status: t("Not finished"), tone: "amber", retry: true };
  }

  const onItsWay = (scan: string, share: number): Row => ({ id: scan, when: when(scan), picture: null, retry: false, status: t("Sending the video: {0}%", Math.round(100 * share)), tone: "teal", bar: share, doubt: null, better: [] });

  /** The newest first: those still on their way, then the server's. */
  function rows(): Row[] {
    return [...[...sending].reverse().map(([scan, share]) => onItsWay(scan, share)), ...(scans ?? []).filter((s) => !sending.has(s.id)).map(row)];
  }

  /** How the scan with its window open stands; null: not known yet. */
  function currentRow(): Row | null {
    if (!current) return null;
    const share = sending.get(current);
    if (share !== undefined) return onItsWay(current, share);
    const record = scans?.find((s) => s.id === current);
    return record ? row(record) : null;
  }

  /** The app's wait sign is up while the scan looked at is being sent or made. */
  function signal(): void {
    const r = active && screen === "scan" ? currentRow() : null;
    // (also while a finished model is read and cleaned, which the window alone said)
    const mine = !!current && (reading === current || (tidy?.id === current && tidy.working));
    const words = r && (r.bar !== null || r.tone === "teal") ? r.status : r && mine ? t("Working…") : null;
    if (words) {
      if (sign) sign.update(words); else sign = host.wait(words);
    } else { sign?.(); sign = null; }
  }

  function dome(): Dome {
    const down = camera?.tilt().down ?? null, row = bandOf(down, chosen);
    // (the face on top counts where the phone says its tilt)
    const remaining = left(cover) + (down != null && cover.top < TOP_NEEDS ? 1 : 0), all = BANDS.length * SECTORS + (down != null ? 1 : 0);
    return {
      cells: cover.sides.flatMap((counts, r) => counts.map((count, sector) => ({ row: r, sector, count }))),
      turned: Math.round(turned), now: row >= 0 ? { row, sector: sectorOf(turned) } : null,
      top: { count: cover.top, now: down != null && down >= TOP_FROM },
      words: remaining ? t("{0} of {1}", all - remaining, all) : t("All covered."),
    };
  }

  function show(): void {
    if (!active) return;
    signal();
    if (screen === "overview") return page.show({ screen });
    if (screen === "sheet") return page.show({ screen, paper });
    if (screen === "make") return page.show({ screen });
    if (screen === "home") return page.show({ screen, rows: rows(), note: scans ? t("No scans yet.") : "…" });
    if (screen === "scan") {
      if (!tidy || tidy.id !== current) return page.show({ screen, row: currentRow(), rough: !!shown?.rough });
      const { choices, result, working } = tidy, found: string[] = [];
      const long = (mm: number): string => `${lengthTypedText(Math.round(10 * mm) / 10)} ${unitName("mm")}`;
      if (result) found.push(t("Moved at most {0}, typically {1}.", long(result.most), long(result.typical)));
      if (result && result.held >= 0.005) found.push(t("Held at the limit: {0}% of the surface.", Math.round(100 * result.held)));
      if (result && choices.flat) found.push(t("Flat faces: {0}", result.flats));
      if (result && choices.round) found.push(result.round > 0 ? t("Made round: {0}%", Math.round(100 * result.round)) : t("Not round enough to make round."));
      return page.show({ screen: "tidy", when: when(tidy.id), choices, working, found, doubt: doubt(notesOf(tidy.id)), better: better(notesOf(tidy.id)), within: tidy.size ? long(choices.within) : "", width: tidy.size ? long(choices.width) : "", most: Math.max(10, Math.round(tidy.size / 10)) });
    }
    if (screen === "files") return page.show({ screen, bare: given.bare?.name ?? null, object: given.object?.name ?? null });
    const check = stage === "check", good = !!sheet?.good;
    const v: Filming = {
      say: line, warn: warned, main: null, urge: false, height: null, bar: null, dome: null,
      helper: null, seen: check ? sheet : null, cue: null, help: null, place: stage === "placing", quality: [], advice: stage === "placing" ? better(advised).slice(0, 3) : [], coach: null, ask: asking ? t(restarting ? "Start this scan again?" : "Some sides are missing.") : null, restart: stage === "object", restarting, upright,
    };
    if (coach) { v.place = false; v.coach = { kind: coach, lines: (coach === "board" ? ["Film the empty board with all corners in view."] : ["Put the object on the page, and leave it there.", "Turn the board slowly, at three heights.", "You may move the phone around it instead."]).map((w) => t(w)) }; }
    else if (check && camera) {
      if (filmingSheet) { v.main = t("Next"); v.urge = cover.bare >= BARE_NEEDS; v.bar = cover.bare / BARE_NEEDS; v.quality = quality; }
      if (!good && !anyway && cover.bare < BARE_NEEDS) {
        const late = performance.now() - openedAt > OFFER_AFTER;
        v.help = sheet
          ? { words: t("Draw spirals, squares, circles and triangles all over it."), draw: true, create: true, anyway: late && !filmingSheet }
          : { words: t("A scan sheet is a piece of paper or other flat surface with track-able markings on it."), draw: false, create: true, anyway: late && !filmingSheet };
      }
    } else if (stage === "object") { v.main = t("Finish"); v.urge = !left(cover) && (camera?.tilt().down == null || cover.top >= TOP_NEEDS); v.dome = dome(); v.quality = quality; v.helper = helper;
      // (the sign to turn goes on the sheet itself while it is seen; else the ring stays at the foot)
      if (turnWanted) { if (under) { v.cue = { w: under.w, h: under.h, corners: under.corners, way: turned < 0 ? -1 : 1 }; v.helper = null; } else v.helper = "turn"; }
      v.height = camera?.tilt().down == null ? t(HEIGHTS[chosen]!) : null; }
    page.show({ screen, ...v });
  }

  function unshow(): void {
    if (!shown) return;
    shown = null;
    host.show(null);
  }

  /** A scan's model is put in the world view: the finished one, or the rough one while it is being made. */
  async function look(scan: string): Promise<void> {
    const record = scans?.find((s) => s.id === scan);
    if (!record) return;
    const rough = record.state !== "done";
    try {
      const seen = readStl(await scanModel(scan, rough), rough ? 1 : record.scale);
      if (!active || screen !== "scan" || current !== scan) return;
      host.show({ positions: seen.positions, uvs: seen.uvs, triangles: seen.triangles, picture: null });
      shown = { id: scan, rough, at: seen.at, radius: seen.radius };
      host.lookAt(seen.at, seen.radius);
      show();
    } catch (e) { host.fault(`video scan: ${(e as Error).message}`); } // i18n:ok kept for a help request, not shown
  }

  /** The scan, raw or cleaned, put in the world view. */
  function showTidy(): void {
    if (!tidy) return;
    const { scan, result, choices } = tidy;
    if (!result || choices.raw) return host.show({ positions: scan.positions, uvs: scan.uvs, triangles: scan.triangles, picture: null });
    const n = result.triangles.length, positions = new Float32Array(3 * n), uvs = new Float32Array(2 * n), marked = new Uint8Array(n);
    result.triangles.forEach((v, i) => {
      for (let k = 0; k < 3; k++) positions[3 * i + k] = result.vertices[3 * v + k]!;
      marked[i] = result.kind[Math.floor(i / 3)] ? 1 : 0;
    });
    host.show({ positions, uvs, triangles: Uint32Array.from({ length: n }, (_, i) => i), picture: null, ...(choices.colour ? { marked } : {}) });
  }

  /** A finished scan's picture is its model: made one at a time, as the list is read. */
  async function picture(): Promise<void> {
    if (picturing) return;
    picturing = true;
    for (const s of scans ?? []) {
      if (s.state !== "done" || pictures.has(s.id)) continue;
      try {
        const seen = readStl(await scanModel(s.id), s.scale);
        pictures.set(s.id, pictureOf(modelPicture(seen.positions, seen.triangles, 168, 126), 168, 126));
      } catch (e) { host.fault(`scan picture: ${(e as Error).message}`); pictures.set(s.id, pictureUrl(s.id)); } // i18n:ok kept for a help request, not shown
      if (active && screen === "home") show();
    }
    picturing = false;
  }

  /** A scan's own window, beside the world view: how it stands, its model as far as it is made, and its cleanup when done. */
  function openScan(scan: string): void {
    dropCamera(); dropTidy(); unshow();
    current = scan; screen = "scan";
    show();
    follow();
    watch();
  }

  /** What there is of the scan looked at is brought into the world view. */
  function follow(): void {
    const scan = current, record = scans?.find((s) => s.id === scan);
    if (!active || screen !== "scan" || !record || sending.has(record.id) || reading === record.id) return;
    if (record.state === "done") { if (tidy?.id !== record.id) void openTidy(record.id); }
    else if (record.preview && shown?.id !== record.id) { reading = record.id; void look(record.id).finally(() => { reading = null; }); }
  }

  /** A scan that was not finished, or failed, is made again. */
  async function retry(scan: string): Promise<void> {
    try { await startScan(scan); expect(scan); } catch (e) { fail((e as Error).message); }
  }

  /** The server has been asked for this scan's model: it is waited for. */
  function expect(scan: string): void {
    webStore.set(PENDING, scan);
    const record = scans?.find((s) => s.id === scan);
    if (record) Object.assign(record, { state: "waiting", why: "", notes: [] });
    else scans = [{ id: scan, state: "waiting", step: 0, steps: 1, why: "", scale: 1, picture: true, preview: false }, ...(scans ?? [])]; // (until the server's list has it)
    watch();
    show();
  }

  function toScreen(next: "overview" | "sheet" | "make" | "home"): void { screen = next; show(); }

  /** One step back: from the camera to the first page, from the first page out. */
  function back(): void {
    if (screen === "overview") return close();
    if (screen === "make") return toScreen("sheet");
    if (screen === "scan") return home();
    dropCamera(); dropTidy(); toScreen("overview");
  }

  function dropTidy(): void {
    if (!tidy) return;
    tidy.cleaner.close();
    tidy = null;
    host.show(null);
  }

  function askClean(): void {
    if (!tidy) return;
    const { within, width, smooth, flat, round } = tidy.choices;
    tidy.working = true;
    tidy.cleaner.clean({ within, width, smooth, flat, round });
    show();
  }

  function changeTidy(change: Partial<Choices>): void {
    if (!tidy) return;
    Object.assign(tidy.choices, change);
    if ("raw" in change || "colour" in change) { showTidy(); show(); } else askClean();
  }

  /** A finished scan is opened for cleaning: shown as it came, then cleaned as usual. */
  async function openTidy(scan: string): Promise<void> {
    reading = scan;
    signal();
    try {
      const seen = readStl(await scanModel(scan), scans?.find((s) => s.id === scan)?.scale ?? 1);
      if (!active || screen !== "scan" || current !== scan) return;
      dropTidy(); unshow();
      const cleaner = createCleaner(seen.positions, {
        read: (size, within, width) => { if (tidy?.id !== scan) return; tidy.size = size; Object.assign(tidy.choices, { within, width }); askClean(); },
        done: (result) => { if (tidy?.id !== scan) return; tidy.result = result; tidy.working = false; showTidy(); show(); },
        failed: (why) => { if (tidy?.id !== scan) return; host.fault(`scan cleanup: ${why}`); tidy.working = false; show(); }, // i18n:ok kept for a help request, not shown
      });
      tidy = { id: scan, scan: seen, size: 0, choices: { within: 2, width: 20, smooth: true, flat: true, round: true, raw: false, colour: false }, result: null, working: true, cleaner };
      showTidy();
      host.lookAt(seen.at, seen.radius);
      show();
    } catch (e) { fail((e as Error).message); } finally { if (reading === scan) reading = null; signal(); }
  }

  /** What is shown, raw or cleaned, is added to the work. */
  async function addTidy(): Promise<void> {
    if (!tidy || tidy.working) return;
    const { result, choices, id: scan } = tidy;
    if (!result || choices.raw) return add(scan);
    await add(scan, writeStl(result.vertices, result.triangles));
  }

  function dropCamera(): void {
    if (unsent) { cancelScan(unsent); unsent = null; live = null; }
    camera?.off(); camera = null; coach = null; asking = restarting = false; upright = 0; sheet = null; filmingSheet = false; anyway = false;
  }

  function home(): void {
    dropCamera(); dropTidy(); unshow(); current = null; screen = "home"; show(); watch();
  }

  function fail(why: string): void {
    host.fault(`video scan: ${why}`); // i18n:ok kept for a help request, not shown
    host.say(t("The scan failed: {0}", why));
    home();
  }

  /** The sheet is looked for anew. */
  function lookForSheet(): void {
    for (const kind of ["light", "steady", "sharp"] as const) delete poor[kind];
    warned = false; stage = "check"; sheet = null; recent = []; filmingSheet = false; anyway = false; cover = noCoverage(); quality = []; previous = kept = before = null; sharps = []; helper = null;
    goodAt = openedAt = performance.now();
    line = t("No sheet detected, please put a scan sheet in view.");
    tick();
    show();
  }

  async function openTheCamera(): Promise<void> {
    if (opening) return;
    opening = true;
    unshow();
    dropCamera();
    screen = "camera"; stage = "check"; line = t("Starting the camera…"); coach = null; show();
    const opened = await openCamera(page.video);
    opening = false;
    if (!("camera" in opened)) {
      host.fault(`camera: ${opened.fault} ${opened.why}`);
      line = opened.fault === "insecure" ? t("The browser does not trust {0} with the camera.", opened.why) : opened.fault === "blocked" ? t("Allow the camera for this site, then try again.") : t("The camera is not available.");
      return show();
    }
    if (!active || screen !== "camera") return opened.camera.off();
    camera = opened.camera; id = newScanId(); log = []; advised = [];
    lookForSheet();
  }

  /** The film of the empty sheet starts: it has been seen, or the person goes on without. */
  async function filmSheet(): Promise<void> {
    if (!camera || stage !== "check" || filmingSheet || turning) return;
    turning = true;
    try {
      thumb = null; startedAt = turnSeen = goodAt = performance.now(); cover = noCoverage();
      await camera.record();
      filmingSheet = true;
    } catch (e) { fail((e as Error).message); } finally { turning = false; }
    show();
  }

  /** What is seen of the sheet, and its film started or dropped by it. */
  function checkSheet(now: number): void {
    const small = camera!.grab(480);
    if (!small) return;
    const found = findSheet(small.grey, small.w, small.h);
    // (a picture or two without it do not count: it must be good in most of the last few)
    recent = [...recent.slice(-4), !!found?.good];
    const good = recent.filter(Boolean).length >= 3;
    sheet = found ? { ...found, good, w: small.w, h: small.h } : null;
    if (good) { goodAt = now; void filmSheet(); }
    else if (filmingSheet && !anyway && cover.bare < BARE_NEEDS && now - goodAt > LOST_AFTER && !turning) {
      turning = true; filmingSheet = false; cover = noCoverage();
      void camera!.stop().finally(() => { turning = false; });
    }
  }

  function tick(): void {
    if (!camera || asking || (stage !== "check" && stage !== "object")) return;
    setTimeout(tick, LOOK_EVERY);
    const small = camera.grab(160);
    if (!small || coach) return;
    if (stage === "check") checkSheet(performance.now());
    const { grey, w, h } = small, { down, roll } = camera.tilt();
    // (turned well past half way to the next quarter before it is taken; looking nearly straight down says nothing)
    if (down != null && down < 70 && Math.abs(((roll - upright + 540) % 360) - 180) > 55) upright = Math.round(roll / 90) * 90;
    let light = 0, edge = 0, edge2 = 0;
    for (const v of grey) light += v;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x, v = 4 * grey[i]! - grey[i - 1]! - grey[i + 1]! - grey[i - w]! - grey[i + w]!;
        edge += v; edge2 += v * v;
      }
    const n = (w - 2) * (h - 2), sharp = edge2 / n - (edge / n) ** 2;
    const apart = (other: Float32Array | null): number => (other && other.length === grey.length ? grey.reduce((s, v, i) => s + Math.abs(v - other[i]!), 0) / grey.length : 255);
    const first = !previous, motion = apart(previous), change = apart(kept), now = performance.now();
    previous = grey;
    if (first) return show();
    if (stage === "object" && now - followedAt >= TURN_EVERY) {
      followedAt = now;
      const big = camera.grab(320)!;
      const step = before && before.length === big.grey.length ? turnBetween(before, big.grey, big.w, big.h, down ?? (BANDS[chosen]!.from + BANDS[chosen]!.to) / 2, roll) * 180 / Math.PI : 0;
      turned += step;
      if (Math.abs(step) > 0.5) turnSeen = now;
      before = big.grey;
    }
    if (stage === "object") {
      // turning is asked for at the start and when it is wanted again, and not while it is being done
      turnWanted = left(cover) > 0 && now - turnSeen > 1200 && helper !== "up" && helper !== "down" && (Math.abs(turned) < 20 || helper === "turn");
      if (turnWanted && now - underSought >= SEEK_EVERY) {
        underSought = now;
        const view = camera.grab(480)!, found = findSheet(view.grey, view.w, view.h, true);
        if (found) under = { w: view.w, h: view.h, corners: found.corners, at: now };
      }
      if (under && now - under.at > SEEN_FOR) under = null;
    }
    sharps.push(sharp); if (sharps.length > 60) sharps.shift();
    const usual = [...sharps].sort((a, b) => a - b)[sharps.length >> 1]!;
    const a = advise(cover, stage === "check" ? "bare" : "object", { light: light / grey.length, motion, sharp, usual, change }, down, chosen, turned);
    // (the empty sheet's pictures count only while it is filmed and seen, unless the person goes on without)
    const counts = stage === "object" || (filmingSheet && (anyway || !!sheet?.good));
    if (a.keep != null && counts) {
      kept = grey;
      if (stage === "check") cover.bare++;
      else {
        cover.sides[a.keep]![sectorOf(turned)]!++;
        // (the picture for the list: the object, a few pictures in)
        if (++objectKept === 3) void camera.picture().then((p) => { thumb = p; });
      }
    }
    if (a.top) { kept = grey; cover.top++; }
    // (looked at from high enough, a page that is not found for some seconds is out of the picture or hidden)
    const unfound = stage === "object" && (live?.missed ?? 0) >= 3 && (down == null || down > 32);
    const lost = stage === "object" && now - turnSeen > 6000 && left(cover) > 0 && a.say !== "dark" && a.say !== "slower";
    if (stage === "check" && !sheet?.good && !anyway && cover.bare < BARE_NEEDS) line = t(sheet ? "The sheet needs more marks." : "No sheet detected, please put a scan sheet in view.");
    else line = t(unfound ? "The page is not being found: show more of it." : lost ? "No turn seen: keep rotating the sheet and part." : ADVICE[a.say]);
    helper = stage === "check" ? null : a.say === "higher" || a.say === "raise" || a.say === "lookStraight" ? "up" : a.say === "lowerNow" || a.say === "lower" ? "down" : lost || a.say === "turn" ? "turn" : null;
    const usualNow = Math.max(usual, 1e-6), seen: Record<Quality["kind"], 0 | 1 | 2> = {
      light: light / grey.length >= DARK ? 0 : light / grey.length >= 0.7 * DARK ? 1 : 2,
      steady: motion <= MOVING ? 0 : motion <= 2 * MOVING ? 1 : 2,
      sharp: a.say !== "blurry" ? 0 : sharp >= 0.35 * usualNow ? 1 : 2,
    };
    quality = (["light", "steady", "sharp"] as const).map((kind) => {
      const was = poor[kind];
      if (seen[kind]) poor[kind] = { level: was && was.until > now && was.level > seen[kind] ? was.level : (seen[kind] as 1 | 2), until: now + STAYS };
      const held = poor[kind];
      return { kind, level: held && held.until > now ? held.level : 0 };
    });
    // (what is wrong with the picture is said before anything else: it is why the rest is not going on)
    const wrong = quality.find((q) => q.level);
    warned = !!wrong;
    if (wrong) line = t(WRONG[wrong.kind]);
    if (stage === "object" || filmingSheet) log.push({ at: Math.round(now - startedAt), stage, say: a.say, down: down && Math.round(down), roll: Math.round(roll), turned: Math.round(turned), motion: +motion.toFixed(1), sharp: Math.round(sharp) });
    show();
  }

  async function filmObject(): Promise<void> {
    let piece: ((part: Blob) => void) | undefined;
    // the page is looked for on the server while this is filmed, when the empty page's video got there
    line = t("Starting the camera…"); show();
    const scan = id;
    if (await bareSent && await startLive(scan, camera!.kind())) {
      const sent = { pieces: Promise.resolve(), broken: false, missed: 0 };
      let n = 0;
      live = sent;
      piece = (part) => {
        const k = n++;
        sent.pieces = sent.pieces.then(() => (sent.broken ? undefined : sendPiece(scan, k, part).then((a) => { sent.missed = a.missed; }, () => { sent.broken = true; })));
      };
    }
    if (!camera) return;
    warned = false; stage = "object"; under = null; turnWanted = false; previous = kept = before = null; sharps = []; turned = 0; objectKept = 0; helper = null; quality = []; startedAt = turnSeen = performance.now();
    line = t(ADVICE.hold);
    await camera!.record(piece);
    tick();
    show();
  }

  async function next(): Promise<void> {
    if (!camera) return;
    try {
      if (stage === "check") {
        if (!filmingSheet || turning) return;
        stage = "placing"; quality = []; filmingSheet = false; sheet = null;
        bare = await camera.stop();
        page.done(); // (the sheet is scanned)
        // sent at once, so the page can be looked for while the object is filmed
        const scan = id, video = bare;
        unsent = scan;
        bareSent = sendFile(scan, `bare.${video.type}`, video.data).then(() => true, () => false);
        // what could be better is said while the object is put down; nothing waits for it
        advised = [];
        void bareSent.then((ok) => (ok ? bareNotes(scan) : [])).then((codes) => { if (id === scan && stage === "placing") { advised = codes; show(); } });
        line = "";
        show();
      } else if (stage === "placing") {
        if (opening) return; // (a second tap while the first is still getting ready)
        opening = true;
        try { await filmObject(); } finally { opening = false; }
      }
      else if (left(cover) > 0 && cover.sides.flat().some((c) => c > 0)) { asking = true; show(); }
      else await finish();
    } catch (e) { fail((e as Error).message); }
  }

  /** The object's film is thrown away and the object is put down again: the empty page's video is kept, under a new scan. */
  async function restart(): Promise<void> {
    if (!camera || stage !== "object" || opening) return;
    opening = true;
    try {
      const old = id, first = bare!, sent = live;
      stage = "placing"; asking = restarting = false; live = null; quality = []; thumb = null;
      await camera.stop();
      void Promise.all([bareSent, sent?.pieces]).then(() => cancelScan(old)); // (after what was on its way has arrived)
      const scan = id = newScanId();
      unsent = scan; log = [];
      bareSent = sendFile(scan, `bare.${first.type}`, first.data).then(() => true, () => false);
      line = "";
    } catch (e) { fail((e as Error).message); } finally { opening = false; }
    show();
  }

  /** The empty page is filmed again, as a new scan: what was sent of this one is dropped. */
  function emptyAgain(): void {
    if (!camera || stage !== "placing" || opening) return;
    const old = id;
    void bareSent.then(() => cancelScan(old)); // (after it has arrived, or the server would keep it)
    unsent = null; bare = null; thumb = null;
    id = newScanId(); log = []; advised = []; coach = null;
    lookForSheet();
  }

  /** The object's video is stopped, both are sent and the model is asked for. */
  async function finish(): Promise<void> {
    const scan = id, first = bare!, picture = thumb, seen = { device: navigator.userAgent, coverage: cover, log };
    try {
      stage = "placing"; // (nothing more is looked at while the film is stopped)
      const object = await camera!.stop(), sent = live;
      unsent = null; live = null;
      sending.set(scan, 0);
      openScan(scan); // (the camera goes off while the video is sent)
      page.done(); // (the object is scanned)
      host.windowed(); // (the scan is filmed: its window stands beside the world view, out of full screen, `in_4223`)
      await sendFile(scan, "report.json", JSON.stringify(seen));
      if (picture) await sendFile(scan, "thumb.jpg", picture);
      if (!(await bareSent)) await sendFile(scan, `bare.${first.type}`, first.data);
      await sent?.pieces;
      if (!sent || sent.broken || !(await startScan(scan, null, object.data.size))) {
        await sendFile(scan, `object.${object.type}`, object.data, (share) => { sending.set(scan, share); if (screen === "home" || screen === "scan") show(); });
        await startScan(scan);
      }
      sending.delete(scan);
      expect(scan);
    } catch (e) { sending.delete(scan); fail((e as Error).message); }
  }

  /** The two videos given are sent and the model is asked for, as after filming. */
  async function sendGiven(): Promise<void> {
    const { bare: page_, object } = given;
    if (!page_ || !object) return;
    const scan = newScanId(), kind = (file: File): string => (file.type.includes("webm") || file.name.toLowerCase().endsWith(".webm") ? "webm" : "mp4"); // (a phone's .mov is read as mp4)
    given = { bare: null, object: null };
    sending.set(scan, 0);
    openScan(scan);
    host.windowed();
    try {
      await sendFile(scan, "report.json", JSON.stringify({ device: navigator.userAgent, given: true }));
      const picture = await firstPicture(object);
      if (picture) await sendFile(scan, "thumb.jpg", picture);
      await sendFile(scan, `bare.${kind(page_)}`, page_);
      await sendFile(scan, `object.${kind(object)}`, object, (share) => { sending.set(scan, share); if (screen === "home" || screen === "scan") show(); });
      await startScan(scan);
      sending.delete(scan);
      expect(scan);
    } catch (e) { sending.delete(scan); fail((e as Error).message); }
  }

  /** Asks the server how its scans stand, again and again while the page is up or a scan of this device is being made. */
  function watch(): void {
    if (asked) clearTimeout(asked);
    asked = null;
    const ask = async (): Promise<void> => {
      asked = null;
      const got = await listScans(); // (null: the phone slept or the network blinked: asked again)
      if (got) { scans = got; void picture(); }
      const mine = webStore.get(PENDING), record = scans?.find((s) => s.id === mine);
      if (got && record && record.state !== "working" && record.state !== "waiting") {
        webStore.set(PENDING, "");
        if (!(active && screen === "scan" && current === mine)) host.say(record.state === "done" ? t("The scan is ready: open Video to 3D model to add it.") : t("The scan failed: {0}", record.why));
      }
      follow();
      if (active && (screen === "home" || screen === "overview" || screen === "scan")) show();
      const busy = scans?.some((s) => s.state === "working" || s.state === "waiting");
      if ((active && (busy || !got)) || webStore.get(PENDING)) asked ??= setTimeout(() => void ask(), ASK_EVERY);
    };
    void ask();
  }

  /** The scan is added: the server's model, or `made` from it, which is already its real size. */
  async function add(scan: string, made?: Uint8Array): Promise<void> {
    try {
      const r = await importAny(host.session(), "scan.stl", made ?? await scanModel(scan), { ...IMPORT_DEFAULTS, as: "mesh", place: "floor", videoScan: scan, scale: made ? 1 : scans?.find((s) => s.id === scan)?.scale ?? 1 });
      if (!r.ok) return fail(r.error);
      close(); // (the model shown for looking goes first, so the work is back)
      host.made(r.session);
      host.frame();
      host.say(doubt(notesOf(scan)) ? t("The scan was added. Its shape may be wrong: check it.") : t("The scan was added to your work."));
    } catch (e) { fail((e as Error).message); }
  }

  function close(): void {
    if (!active) return;
    dropCamera(); // (a scan half filmed is dropped; one being sent or made goes on)
    dropTidy(); unshow();
    sign?.(); sign = null; current = null;
    screen = "overview";
    active = false;
    page.close();
  }

  /** The scans the server keeps, for "Your scans" on the Scan Part page: given at once, and again when the finished ones have their model's picture. */
  async function shelf(give: (list: { id: string; name: string; at: number; thumb: string | null }[]) => void): Promise<void> {
    const got = await listScans();
    if (!got) return;
    scans = got;
    const list = () => got.map((s) => { const [y, m, d, h, min] = s.id.split("-").map(Number); return { id: s.id, name: when(s.id), at: Date.UTC(y!, m! - 1, d!, h!, min!), thumb: pictures.get(s.id) ?? (s.picture ? pictureUrl(s.id) : null) }; });
    give(list());
    await picture();
    give(list());
  }

  return {
    shelf,
    /** A scan of that list is chosen: its own window. */
    openKept(scan: string): void { active = true; page.open(); openScan(scan); },
    open(): void {
      active = true;
      // (a scan being waited for: to the list, where it is; else the first page)
      screen = "overview";
      page.open();
      const waited = webStore.get(PENDING);
      if (waited) return openScan(waited);
      host.wholeScreen();
      show();
      watch();
    },
    close,
    escape(): void { if (screen === "home") close(); else back(); },
    frame(): void { const at = tidy?.scan ?? shown; if (at) host.lookAt(at.at, at.radius); },
    get active() { return active; },
  };
}
