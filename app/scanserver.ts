// The server's side of the video scan (`dec_scan_fresh_link`), under `/__scan/` on the dev server and on the built copy that `BUILD=1` of
// `tools/preview.sh` serves: it saves what the phone sends, runs the processing of `prototypes/scan-fresh/fit` as a program of its own (one scan
// at a time) and hands out the model. Afterwards `app/scancad/cad.py` reads CAD recipes from the same pictures (`dec_video_to_cad`). What is sent is kept in `prototypes/scan-fresh/capture/captures/`, not in git.
import { spawn, type ChildProcess, type ChildProcessWithoutNullStreams } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { homedir } from "node:os";
import { resolve } from "node:path";

/** the steps `run.py` says it takes */
const STEPS = 9;
const LIMIT = 3e8;
const ID = /^[0-9-]{1,30}$/, NAMES = /^(bare|object)\.(webm|mp4)$|^report\.json$|^thumb\.jpg$/;
type Status = { state: "waiting" | "working" | "done" | "failed" | "stopped" | "unknown"; step: number; steps: number; why: string };
/** page finding that runs on a scan while its object is still being filmed: fed the video piece by piece */
type Live = { child: ChildProcessWithoutNullStreams; next: number; bytes: number; done: Promise<boolean>; seen: number; located: number; missed: number; idle: NodeJS.Timeout };
/** the check of the empty page's video takes seconds; one that hangs is ended */
const CHECK = 20 * 1000;
/** a phone that stops sending is given up on */
const IDLE = 15 * 60 * 1000;
/** what is kept of a scan beside its videos (`meta.json`): how it ended, the long side of the page in mm when the person gave one, and what the model is multiplied by to be the real size */
type Meta = { state?: "done" | "failed"; why?: string; long?: number; scale?: number; /** the name the person gave it */ name?: string };

export function scanServer(root: string): (req: IncomingMessage, res: ServerResponse) => void {
  const trial = resolve(root, "..", "prototypes", "scan-fresh");
  const captures = resolve(trial, "capture", "captures");
  const depth = resolve(root, "src", "scan3d", "model", "depth-anything-v2-small.onnx");
  // the Python that has the packages: named, or the usual place of `fit/README.md`, or the system's
  const own = resolve(homedir(), "scan-env", "bin", "python");
  const python = process.env.SCAN_PYTHON || (existsSync(own) ? own : "python3");
  const jobs = new Map<string, Status>();
  const lives = new Map<string, Live>();
  const checks = new Map<string, { child: ChildProcess; done: Promise<void> }>();
  let queue: Promise<void> = Promise.resolve();
  // CAD read from a finished scan's pictures (`dec_video_to_cad`): one program at a time, and never beside a scan being made (they would share the processor)
  const cadWanted = new Set<string>(), cadGivenUp = new Set<string>();
  type CadRun = { id: string; child: ChildProcessWithoutNullStreams; stopped: boolean };
  let cad: CadRun | null = null;
  const model = (id: string): string => resolve(captures, id, "work", "model.stl");
  const metaOf = (id: string): Meta => { try { return JSON.parse(readFileSync(resolve(captures, id, "meta.json"), "utf8")) as Meta; } catch { return {}; } };
  const keep = (id: string, add: Meta): void => { mkdirSync(resolve(captures, id), { recursive: true }); writeFileSync(resolve(captures, id, "meta.json"), JSON.stringify({ ...metaOf(id), ...add })); };
  // the model is made with the page's short side taken as 210 mm; the page's shape (said by `pages_fast.py`) and its long side give the real size
  const scaleOf = (id: string): number => {
    let ratio = 297 / 210;
    try { ratio = Number([...readFileSync(resolve(captures, id, "work", "log.txt"), "utf8").matchAll(/^sheet shape ([\d.]+)/gm)].at(-1)?.[1]) || ratio; } catch { /* no log: A4 */ }
    const long = metaOf(id).long ?? (Math.abs(ratio - 11 / 8.5) < 0.02 ? 279.4 : 297);
    return long / ratio / 210;
  };
  /** What the processing says would make a better model, as codes, most important first (`work/notes*.json`); none: nothing said, or it cannot be read. */
  const notesOf = (id: string, file: "notes.json" | "notes_bare.json"): string[] => {
    try {
      const { notes } = JSON.parse(readFileSync(resolve(captures, id, "work", file), "utf8")) as { notes?: unknown };
      return Array.isArray(notes) ? notes.filter((x): x is string => typeof x === "string") : [];
    } catch { return []; }
  };
  const statusOf = (id: string): Status & { scale: number; preview: boolean; notes: string[]; name: string } => {
    const meta = metaOf(id), live = jobs.get(id), whole = { step: STEPS, steps: STEPS, why: "" };
    const status: Status = live ?? (existsSync(model(id)) ? { state: "done", ...whole }
      : meta.state === "failed" ? { state: "failed", ...whole, why: meta.why ?? "" }
      : existsSync(resolve(captures, id)) ? { state: "stopped", step: 0, steps: STEPS, why: "" }
      : { state: "unknown", step: 0, steps: STEPS, why: "the server no longer has this scan" });
    const preview = status.state === "working" && status.step >= 7 && existsSync(resolve(captures, id, "work", "rough", "mesh.stl"));
    return { ...status, name: meta.name ?? "", scale: meta.scale ?? 1, preview, notes: status.state === "done" || status.state === "failed" ? notesOf(id, "notes.json") : [] };
  };

  const videoOf = (id: string, name: string): string | undefined => ["webm", "mp4"].map((x) => resolve(captures, id, `${name}.${x}`)).find((f) => existsSync(f));

  const cadFile = (id: string): string => resolve(captures, id, "work", "cad.json");
  const scanning = (): boolean => [...jobs.values()].some((s) => s.state === "waiting" || s.state === "working") || [...lives.values()].some((l) => l.child.exitCode === null && l.child.signalCode === null);
  const nextCad = (): void => {
    const id = cadWanted.values().next().value;
    if (cad || id === undefined || scanning()) return;
    const work = resolve(captures, id, "work"), log = resolve(work, "cad.log");
    let mine: CadRun;
    try {
      writeFileSync(log, "");
      // (the program ends itself after three minutes; the time limit here is for one that hangs)
      mine = cad = { id, child: spawn(python, ["-u", resolve(root, "scancad", "cad.py"), work], { timeout: 6 * 60 * 1000 }), stopped: false };
    } catch (e) { console.error(e); cadWanted.delete(id); cadGivenUp.add(id); return nextCad(); }
    const said = (data: Buffer): void => { try { appendFileSync(log, data); } catch { /* the scan was dropped */ } };
    mine.child.stdout.on("data", said);
    mine.child.stderr.on("data", said);
    let ended = false;
    const end = (): void => {
      if (ended) return;
      ended = true;
      cad = null;
      if (!mine.stopped) { cadWanted.delete(id); if (!existsSync(cadFile(id))) { cadGivenUp.add(id); console.log(`scan ${id}: no CAD was read from the video; log in ${log}`); } }
      nextCad();
    };
    mine.child.on("error", (e) => { said(Buffer.from(String(e))); end(); });
    mine.child.on("close", end);
  };
  /** Ends the reading that runs, for a scan about to be made; it stays wanted and is begun again after. */
  const stopCad = (): void => { if (!cad) return; cad.stopped = true; cad.child.kill(); };
  const wantCad = (id: string): void => { cadWanted.add(id); nextCad(); };

  const endCheck = (id: string): void => { checks.get(id)?.child.kill(); checks.delete(id); };

  /** Looks at the empty page's video alone, beside everything else: nothing waits for it but the phone that asks what it said. */
  const checkBare = (id: string, video: string): void => {
    endCheck(id);
    const work = resolve(captures, id, "work");
    mkdirSync(work, { recursive: true });
    rmSync(resolve(work, "notes_bare.json"), { force: true });
    const child = spawn(python, ["-u", resolve(trial, "fit", "notes.py"), "bare", video, work], { stdio: "ignore", timeout: CHECK });
    const done = new Promise<void>((end) => {
      child.on("error", (e) => { console.log(`scan ${id}: the empty page was not checked: ${e.message}`); end(); });
      child.on("close", (code) => { if (code !== 0) console.log(`scan ${id}: the check of the empty page ended with ${code}`); end(); });
    });
    checks.set(id, { child, done });
  };

  /** Starts finding the page in the object's video before it has all been filmed; `ext`: the video's kind. */
  const startLive = (id: string, ext: string): boolean => {
    const bare = videoOf(id, "bare"), work = resolve(captures, id, "work");
    if (!bare) return false;
    stopCad();
    mkdirSync(work, { recursive: true });
    writeFileSync(resolve(captures, id, `object.${ext}`), "");
    const log = resolve(work, "log.txt");
    writeFileSync(log, "");
    const child = spawn(python, ["-u", resolve(trial, "fit", "pages_fast.py"), work, bare, "pipe:0"]);
    let rest = "";
    const done = new Promise<boolean>((end) => {
      child.on("error", () => end(false));
      child.on("close", (code) => end(code === 0 && existsSync(resolve(work, "poses.npz"))));
    });
    const live: Live = { child, next: 0, bytes: 0, done, seen: 0, located: 0, missed: 0, idle: setTimeout(() => child.kill(), IDLE) };
    child.stdin.on("error", () => {}); // (it has ended: `done` says how)
    child.stdout.on("data", (data: Buffer) => {
      appendFileSync(log, data);
      const lines = (rest + data.toString()).split("\n");
      rest = lines.pop() ?? "";
      for (const line of lines) {
        const m = /^seen (\d+) (\d+)/.exec(line);
        if (!m) continue;
        live.missed = Number(m[2]) > live.located ? 0 : live.missed + 1;
        live.seen = Number(m[1]); live.located = Number(m[2]);
      }
    });
    child.stderr.on("data", (data: Buffer) => appendFileSync(log, data));
    lives.set(id, live);
    console.log(`scan ${id}: finding the page while it is filmed`);
    return true;
  };

  const endLive = (id: string): void => { const live = lives.get(id); if (!live) return; clearTimeout(live.idle); live.child.kill(); lives.delete(id); };

  const run = (id: string, ahead: Promise<boolean> | null): Promise<void> => new Promise((done) => {
    void (ahead ?? Promise.resolve(false)).then((found) => {
    const folder = resolve(captures, id), work = resolve(folder, "work");
    const status: Status = { state: "working", step: found ? 1 : 0, steps: STEPS, why: "" }; // (found: the first step is done)
    jobs.set(id, status);
    const bare = videoOf(id, "bare"), object = videoOf(id, "object");
    if (!bare || !object) { Object.assign(status, { state: "failed", why: "a video did not arrive" }); done(); return nextCad(); }
    mkdirSync(work, { recursive: true });
    rmSync(model(id), { force: true });
    rmSync(cadFile(id), { force: true }); // (of an earlier run)
    cadGivenUp.delete(id);
    cadWanted.delete(id);
    rmSync(resolve(work, "rough", "mesh.stl"), { force: true });
    const log = resolve(work, "log.txt");
    if (!found) rmSync(resolve(work, "notes.json"), { force: true }); // (of an earlier run)
    if (!found) writeFileSync(log, ""); // (else it holds what was said while filming, the page's shape among it)
    console.log(`scan ${id}: making the model (${python}); log in ${log}`);
    const child = spawn(python, ["-u", resolve(trial, "fit", "run.py"), bare, object, depth, work], { env: { ...process.env, START: found ? "calibrate.py" : "" } });
    let last = "";
    const read = (data: Buffer): void => {
      appendFileSync(log, data);
      for (const line of data.toString().split("\n")) {
        if (line.startsWith("--- ")) { status.step++; console.log(`scan ${id}: ${line.slice(4)}`); }
        if (line.trim()) last = line.trim();
      }
    };
    let trouble = "";
    child.stdout.on("data", read);
    child.stderr.on("data", (data: Buffer) => { trouble = (trouble + data.toString()).slice(-4000); appendFileSync(log, data); });
    child.on("error", (e) => { Object.assign(status, { state: "failed", why: `${python}: ${e.message}` }); done(); });
    child.on("close", (code) => {
      if (status.state !== "failed") {
        const ok = code === 0 && existsSync(model(id));
        const lines = trouble.trim().split("\n");
        Object.assign(status, { state: ok ? "done" : "failed", why: ok ? "" : lines.find((l) => /^\w*(Error|Exception)\b/.test(l)) ?? (lines.at(-1) || last || "the processing stopped without saying why") });
      }
      keep(id, { state: status.state === "done" ? "done" : "failed", why: status.why, ...(status.state === "done" ? { scale: scaleOf(id) } : {}) });
      console.log(`scan ${id}: ${status.state} ${status.why}`);
      if (status.state === "done") cadWanted.add(id); // (begun when no scan waits: `nextCad` below)
      done();
      nextCad();
    });
    });
  });

  return (req, res) => {
    const answer = (status: number, body: string | Buffer = "", type = "text/plain; charset=utf-8"): void => { res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" }); res.end(body); };
    const json = (value: unknown): void => answer(200, JSON.stringify(value), "application/json");
    const url = new URL(req.url ?? "/", "http://x");
    const id = url.searchParams.get("session") ?? "", name = url.searchParams.get("name") ?? "";
    if (req.method === "GET" && url.pathname === "/list") {
      const all = existsSync(captures) ? readdirSync(captures).filter((x) => ID.test(x)).sort().reverse() : [];
      return json(all.map((x) => ({ id: x, ...statusOf(x), picture: existsSync(resolve(captures, x, "thumb.jpg")) })));
    }
    if (!ID.test(id)) return answer(400, "refused");
    if (req.method === "GET" && url.pathname === "/thumb") return existsSync(resolve(captures, id, "thumb.jpg")) ? answer(200, readFileSync(resolve(captures, id, "thumb.jpg")), "image/jpeg") : answer(404, "no picture");
    if (req.method === "GET" && url.pathname === "/model") {
      const file = url.searchParams.has("rough") ? resolve(captures, id, "work", "rough", "mesh.stl") : model(id);
      return existsSync(file) ? answer(200, readFileSync(file), "model/stl") : answer(404, "no model");
    }
    if (req.method === "GET" && url.pathname === "/cad") {
      if (existsSync(cadFile(id))) {
        // (`sheet`: what the app multiplied the model by, which the recipes have to be multiplied by too)
        try { return json({ ...(JSON.parse(readFileSync(cadFile(id), "utf8")) as object), sheet: metaOf(id).scale ?? scaleOf(id) }); } catch { return answer(404, "no CAD"); }
      }
      if (cadGivenUp.has(id)) return answer(404, "no CAD");
      if (!cadWanted.has(id)) { if (!existsSync(model(id)) || ["waiting", "working"].includes(jobs.get(id)?.state ?? "")) return answer(404, "no CAD"); wantCad(id); } // (an older scan: asked for now)
      nextCad(); // (a reading may wait with nothing left to begin it, as after a phone that stopped sending)
      return answer(202, JSON.stringify({ state: "working" }), "application/json");
    }
    if (req.method === "GET" && url.pathname === "/bare") {
      void (checks.get(id)?.done ?? Promise.resolve()).then(() => json({ notes: notesOf(id, "notes_bare.json") }));
      return;
    }
    // (another site's page cannot post here)
    const sameSite = !req.headers.origin || new URL(req.headers.origin).host === req.headers.host;
    if (req.method !== "POST" || !sameSite) return answer(400, "refused");
    const busy = ["waiting", "working"].includes(jobs.get(id)?.state ?? "");
    if (url.pathname === "/live") {
      const ext = url.searchParams.get("ext") === "mp4" ? "mp4" : "webm";
      return !busy && !lives.has(id) && startLive(id, ext) ? answer(200, "ok") : answer(409, "not now");
    }
    if (url.pathname === "/chunk") {
      const live = lives.get(id), video = videoOf(id, "object");
      if (!live || !video || Number(url.searchParams.get("n")) !== live.next) return answer(409, "out of step");
      const pieces: Buffer[] = [];
      let length = 0;
      req.on("data", (part: Buffer) => { length += part.length; if (live.bytes + length <= LIMIT) pieces.push(part); });
      req.on("end", () => {
        if (live.bytes + length > LIMIT) return answer(413, "too large");
        const piece = Buffer.concat(pieces);
        appendFileSync(video, piece);
        live.child.stdin.write(piece);
        live.bytes += piece.length; live.next++;
        live.idle.refresh();
        json({ seen: live.seen, located: live.located, missed: live.missed });
      });
      return;
    }
    if (url.pathname === "/name") {
      if (!existsSync(resolve(captures, id))) return answer(404, "no such scan");
      keep(id, { name: (url.searchParams.get("label") ?? "").trim().slice(0, 80) });
      return answer(200, "ok");
    }
    if (url.pathname === "/cancel") {
      endLive(id);
      endCheck(id);
      setTimeout(nextCad, 1000); // (the page finding ended has let go of the processor)
      if (!busy && !existsSync(model(id))) rmSync(resolve(captures, id), { recursive: true, force: true }); // (a scan dropped half filmed)
      return answer(200, "ok");
    }
    if (url.pathname === "/run") {
      const long = Number(url.searchParams.get("long"));
      if (long > 20 && long < 5000) keep(id, { long });
      const live = lives.get(id);
      // what was found while filming is used only if the whole video arrived piece by piece
      const whole = !!live && Number(url.searchParams.get("bytes")) === live.bytes;
      if (url.searchParams.has("bytes") && !whole) { endLive(id); return answer(409, "send the video"); }
      if (!busy) {
        let ahead: Promise<boolean> | null = null;
        if (live && whole) { clearTimeout(live.idle); live.child.stdin.end(); ahead = live.done; lives.delete(id); } else endLive(id);
        jobs.set(id, { state: "waiting", step: 0, steps: STEPS, why: "" });
        stopCad();
        queue = queue.then(() => run(id, ahead)).catch((e) => console.error(e));
      }
      return answer(200, "ok");
    }
    if (url.pathname !== "/save" || !NAMES.test(name)) return answer(400, "refused");
    const parts: Buffer[] = [];
    let size = 0;
    req.on("data", (part: Buffer) => { size += part.length; if (size <= LIMIT) parts.push(part); });
    req.on("end", () => {
      if (size > LIMIT) return answer(413, "too large");
      try {
        const folder = resolve(captures, id);
        mkdirSync(folder, { recursive: true });
        writeFileSync(resolve(folder, name), Buffer.concat(parts));
        console.log(`saved ${folder}/${name} (${(size / 1e6).toFixed(1)} MB)`);
        answer(200, "ok");
      } catch (e) { console.error(e); return answer(500, "could not save"); }
      if (name.startsWith("bare.")) try { checkBare(id, resolve(captures, id, name)); } catch (e) { console.error(e); }
    });
  };
}
