// The video scan's wiring (`dec_scan_fresh_link`): the one thing the app calls. It may use every layer, as `main.ts` does.
import type { Session } from "../interaction/session.ts";
import { importAny, IMPORT_DEFAULTS } from "../interaction/importfile.ts";
import { webStore } from "../platform/web-files.ts";
import { t } from "../shared/i18n.ts";
import { turnBetween } from "./compiler/turn.ts";
import { advise, bandOf, left, noCoverage, sectorOf, BANDS, BARE_NEEDS, SECTORS, type Advice, type Coverage } from "./compiler/coverage.ts";
import { openCamera, newScanId, sendFile, startScan, scanStatus, scanModel, lastScan, type Camera, type ScanStatus } from "./platform/capture.ts";
import { createCapturePage, type Dome, type PageView } from "./ui/capturepage.ts";

/** What the video scan needs of the app. */
export interface ScanVideoHost {
  session(): Session; made(session: Session): void;
  /** the part just added is brought into view */ frame(): void;
  say(message: string): void;
  /** a fault, kept for a help request */ fault(message: string): void;
}

const PENDING = "cad.scan.pending";
const TURN_EVERY = 230, LOOK_EVERY = 150, ASK_EVERY = 3000;
const ADVICE: Record<Advice, string> = {
  dark: "Too dark: add light.", slower: "Slower.", blurry: "Hold steadier.", showPage: "Show the whole empty page.", lookDown: "Look down at the page more.",
  gotPage: "Got the page.", covered: "All covered.", lower: "Lower the phone.", raise: "Raise the phone.", hold: "Hold here a moment.", turn: "Turn the card a little.",
  higher: "Now go higher.", lowerNow: "Now go lower.",
};
const HEIGHTS = ["Low", "Middle", "High"];

type Stage = "idle" | "starting" | "bare" | "placing" | "object" | "sending" | "working";

export function createScanVideo(host: ScanVideoHost): { open(): void; close(): void; readonly active: boolean } {
  let active = false, stage: Stage = "idle", camera: Camera | null = null;
  let cover: Coverage = noCoverage(), turned = 0, turnSeen = 0, chosen = 0, id = "", bare: { type: string; data: Blob } | null = null;
  let previous: Float32Array | null = null, kept: Float32Array | null = null, before: Float32Array | null = null, sharps: number[] = [], followedAt = 0, startedAt = 0;
  let line = "", help = "", sent = 0, status: ScanStatus | null = null, ready: string | null = null, waiting: string | null = null;
  /** what happened, sent along with the videos: for finding out why a scan came out badly */
  let log: unknown[] = [];
  const page = createCapturePage(document.body, {
    main: () => { void next(); },
    height: () => { chosen = (chosen + 1) % BANDS.length; show(); },
    add: () => { if (ready) void add(ready); },
    close: () => close(),
  });

  function dome(): Dome {
    const down = camera?.tilt().down ?? null, row = bandOf(down, chosen), remaining = left(cover), all = BANDS.length * SECTORS;
    return {
      cells: cover.sides.flatMap((counts, r) => counts.map((count, sector) => ({ row: r, sector, count }))),
      turned, now: row >= 0 ? { row, sector: sectorOf(turned) } : null,
      words: remaining ? t("{0} of {1}", all - remaining, all) : t("All covered."),
    };
  }

  function show(): void {
    const filming = stage === "object";
    const v: PageView = { say: line, help, main: null, height: null, add: null, bar: null, dome: filming ? dome() : null };
    if (stage === "idle") { v.main = t("Start"); v.add = ready ? t("Add the last scan") : null; }
    if (stage === "bare") { v.main = t("Next"); v.bar = cover.bare / BARE_NEEDS; }
    if (stage === "placing") v.main = t("Ready");
    if (filming) { v.main = t("Finish"); v.height = camera?.tilt().down == null ? t(HEIGHTS[chosen]!) : null; }
    if (stage === "sending") v.bar = sent;
    if (stage === "working" && status) v.bar = status.step / Math.max(1, status.steps);
    page.show(v);
  }

  function idle(text = ""): void {
    stage = "idle"; camera?.off(); camera = null;
    line = text || t("Video to 3D model");
    help = t("Tape a printed page to stiff card. Lock screen rotation. Turn the card.");
    show();
  }

  function fail(why: string): void {
    host.fault(`video scan: ${why}`); // i18n:ok kept for a help request, not shown
    idle(t("The scan failed: {0}", why));
  }

  function tick(): void {
    if (!camera || (stage !== "bare" && stage !== "object")) return;
    setTimeout(tick, LOOK_EVERY);
    const small = camera.grab(160);
    if (!small) return;
    const { grey, w, h } = small, { down, roll } = camera.tilt();
    let light = 0, edge = 0, edge2 = 0;
    for (const v of grey) light += v;
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x, v = 4 * grey[i]! - grey[i - 1]! - grey[i + 1]! - grey[i - w]! - grey[i + w]!;
        edge += v; edge2 += v * v;
      }
    const n = (w - 2) * (h - 2), sharp = edge2 / n - (edge / n) ** 2;
    const apart = (other: Float32Array | null): number => (other && other.length === grey.length ? grey.reduce((s, v, i) => s + Math.abs(v - other[i]!), 0) / grey.length : 255);
    const motion = apart(previous), change = apart(kept), now = performance.now();
    previous = grey;
    if (stage === "object" && now - followedAt >= TURN_EVERY) {
      followedAt = now;
      const big = camera.grab(320)!;
      const step = before && before.length === big.grey.length ? turnBetween(before, big.grey, big.w, big.h, down ?? (BANDS[chosen]!.from + BANDS[chosen]!.to) / 2, roll) * 180 / Math.PI : 0;
      turned += step;
      if (Math.abs(step) > 0.5) turnSeen = now;
      before = big.grey;
    }
    sharps.push(sharp); if (sharps.length > 60) sharps.shift();
    const usual = [...sharps].sort((a, b) => a - b)[sharps.length >> 1]!;
    const a = advise(cover, stage, { light: light / grey.length, motion, sharp, usual, change }, down, chosen, turned);
    if (a.keep != null) {
      kept = grey;
      if (stage === "bare") cover.bare++;
      else cover.sides[a.keep]![sectorOf(turned)]!++;
    }
    const lost = stage === "object" && now - turnSeen > 6000 && left(cover) > 0 && a.say !== "dark" && a.say !== "slower";
    line = t(lost ? "Turn the card: no turn is seen." : ADVICE[a.say]);
    log.push({ at: Math.round(now - startedAt), stage, say: a.say, down: down && Math.round(down), roll: Math.round(roll), turned: Math.round(turned), motion: +motion.toFixed(1), sharp: Math.round(sharp) });
    show();
  }

  async function film(what: "bare" | "object"): Promise<void> {
    stage = what; previous = kept = before = null; sharps = []; turned = 0; startedAt = turnSeen = performance.now(); help = "";
    await camera!.record();
    tick();
  }

  async function next(): Promise<void> {
    try {
      if (stage === "idle") {
        stage = "starting"; line = t("Starting the camera…"); help = ""; show();
        const opened = await openCamera(page.video);
        if (!("camera" in opened)) {
          host.fault(`camera: ${opened.fault} ${opened.why}`);
          return idle(opened.fault === "insecure" ? t("The browser does not trust {0} with the camera.", opened.why) : opened.fault === "blocked" ? t("Allow the camera for this site, then try again.") : t("The camera is not available."));
        }
        if (!active) return opened.camera.off();
        camera = opened.camera; id = newScanId(); cover = noCoverage(); log = []; line = t(ADVICE.showPage);
        await film("bare");
        show();
      } else if (stage === "bare") {
        stage = "placing";
        bare = await camera!.stop();
        line = t("Put the object on the page, and leave it there.");
        show();
      } else if (stage === "placing") {
        await film("object");
        show();
      } else if (stage === "object") {
        stage = "sending"; sent = 0; line = t("Sending the video: {0}%", 0); show();
        const object = await camera!.stop();
        camera!.off(); camera = null; // the camera goes off while the video is sent
        await sendFile(id, "report.json", JSON.stringify({ device: navigator.userAgent, coverage: cover, log }));
        await sendFile(id, `bare.${bare!.type}`, bare!.data);
        await sendFile(id, `object.${object.type}`, object.data, (share) => { sent = share; line = t("Sending the video: {0}%", Math.round(100 * share)); show(); });
        await startScan(id);
        webStore.set(PENDING, id);
        wait(id);
      }
    } catch (e) { fail((e as Error).message); }
  }

  /** Asks the server how far the model is until it is made. */
  function wait(scan: string): void {
    waiting = scan; stage = "working"; status = null;
    line = t("Making the model…");
    help = t("This takes a few minutes. You may close this page.");
    show();
    const ask = async (): Promise<void> => {
      if (waiting !== scan) return;
      let s: ScanStatus;
      try { s = await scanStatus(scan); } catch { setTimeout(() => void ask(), ASK_EVERY); return; } // (the phone slept or the network blinked: asked again)
      if (waiting !== scan) return;
      status = s;
      if (s.state === "done") {
        waiting = null; webStore.set(PENDING, ""); ready = scan;
        if (active) return void add(scan);
        idle();
        return host.say(t("The scan is ready: open Video to 3D model to add it."));
      }
      if (s.state === "failed" || s.state === "unknown") { waiting = null; webStore.set(PENDING, ""); fail(s.why); if (!active) host.say(t("The scan failed: {0}", s.why)); return; }
      line = s.state === "working" ? t("Making the model: step {0} of {1}", s.step, s.steps) : t("Making the model…");
      if (active) show();
      setTimeout(() => void ask(), ASK_EVERY);
    };
    void ask();
  }

  async function add(scan: string): Promise<void> {
    try {
      const r = await importAny(host.session(), "scan.stl", await scanModel(scan), { ...IMPORT_DEFAULTS, as: "mesh", place: "floor" });
      if (!r.ok) return fail(r.error);
      host.made(r.session);
      idle();
      close();
      host.frame();
      host.say(t("The scan was added to your work."));
    } catch (e) { fail((e as Error).message); }
  }

  function close(): void {
    if (!active) return;
    active = false;
    page.close();
    // a scan half filmed is dropped; one being sent or made goes on
    if (stage !== "working" && stage !== "sending") idle();
  }

  return {
    open(): void {
      active = true;
      page.open();
      if (stage === "working" || stage === "sending") return show();
      const pending = webStore.get(PENDING);
      if (pending) return wait(pending); // (the page was reloaded while the model was being made)
      idle();
      void lastScan().then((last) => { ready = last; if (active && stage === "idle") show(); });
    },
    close,
    get active() { return active; },
  };
}
