// The server's side of the video scan (`dec_scan_fresh_link`), under `/__scan/` on the dev server and on the built copy that `BUILD=1` of
// `tools/preview.sh` serves: it saves what the phone sends, runs the processing of `prototypes/scan-fresh/fit` as a program of its own (one scan
// at a time) and hands out the model. What is sent is kept in `prototypes/scan-fresh/capture/captures/`, not in git.
import { spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { homedir } from "node:os";
import { resolve } from "node:path";

/** the steps `run.py` says it takes */
const STEPS = 8;
const LIMIT = 3e8;
const ID = /^[0-9-]{1,30}$/, NAMES = /^(bare|object)\.(webm|mp4)$|^report\.json$|^thumb\.jpg$/;
type Status = { state: "waiting" | "working" | "done" | "failed" | "stopped" | "unknown"; step: number; steps: number; why: string };
/** what is kept of a scan beside its videos (`meta.json`): how it ended, the long side of the page in mm when the person gave one, and what the model is multiplied by to be the real size */
type Meta = { state?: "done" | "failed"; why?: string; long?: number; scale?: number };

export function scanServer(root: string): (req: IncomingMessage, res: ServerResponse) => void {
  const trial = resolve(root, "..", "prototypes", "scan-fresh");
  const captures = resolve(trial, "capture", "captures");
  const depth = resolve(root, "src", "scan3d", "model", "depth-anything-v2-small.onnx");
  // the Python that has the packages: named, or the usual place of `fit/README.md`, or the system's
  const own = resolve(homedir(), "scan-env", "bin", "python");
  const python = process.env.SCAN_PYTHON || (existsSync(own) ? own : "python3");
  const jobs = new Map<string, Status>();
  let queue: Promise<void> = Promise.resolve();
  const model = (id: string): string => resolve(captures, id, "work", "model.stl");
  const metaOf = (id: string): Meta => { try { return JSON.parse(readFileSync(resolve(captures, id, "meta.json"), "utf8")) as Meta; } catch { return {}; } };
  const keep = (id: string, add: Meta): void => { mkdirSync(resolve(captures, id), { recursive: true }); writeFileSync(resolve(captures, id, "meta.json"), JSON.stringify({ ...metaOf(id), ...add })); };
  // the model is made with the page's short side taken as 210 mm; the page's shape (said by `pages_fast.py`) and its long side give the real size
  const scaleOf = (id: string): number => {
    let ratio = 297 / 210;
    try { ratio = Number(/^sheet shape ([\d.]+)/m.exec(readFileSync(resolve(captures, id, "work", "log.txt"), "utf8"))?.[1]) || ratio; } catch { /* no log: A4 */ }
    const long = metaOf(id).long ?? (Math.abs(ratio - 11 / 8.5) < 0.02 ? 279.4 : 297);
    return long / ratio / 210;
  };
  const statusOf = (id: string): Status & { scale: number } => {
    const meta = metaOf(id), live = jobs.get(id), whole = { step: STEPS, steps: STEPS, why: "" };
    const status: Status = live ?? (existsSync(model(id)) ? { state: "done", ...whole }
      : meta.state === "failed" ? { state: "failed", ...whole, why: meta.why ?? "" }
      : existsSync(resolve(captures, id)) ? { state: "stopped", step: 0, steps: STEPS, why: "" }
      : { state: "unknown", step: 0, steps: STEPS, why: "the server no longer has this scan" });
    return { ...status, scale: meta.scale ?? 1 };
  };

  const run = (id: string): Promise<void> => new Promise((done) => {
    const folder = resolve(captures, id), work = resolve(folder, "work");
    const video = (name: string): string | undefined => ["webm", "mp4"].map((x) => resolve(folder, `${name}.${x}`)).find((f) => existsSync(f));
    const status: Status = { state: "working", step: 0, steps: STEPS, why: "" };
    jobs.set(id, status);
    const bare = video("bare"), object = video("object");
    if (!bare || !object) { Object.assign(status, { state: "failed", why: "a video did not arrive" }); return done(); }
    mkdirSync(work, { recursive: true });
    rmSync(model(id), { force: true });
    const log = resolve(work, "log.txt");
    writeFileSync(log, "");
    console.log(`scan ${id}: making the model (${python}); log in ${log}`);
    const child = spawn(python, ["-u", resolve(trial, "fit", "run.py"), bare, object, depth, work], { env: { ...process.env, START: "" } });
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
        Object.assign(status, { state: ok ? "done" : "failed", why: ok ? "" : lines.find((l) => /^\w*(Error|Exception)\b/.test(l)) ?? lines.at(-1) ?? last });
      }
      keep(id, { state: status.state === "done" ? "done" : "failed", why: status.why, ...(status.state === "done" ? { scale: scaleOf(id) } : {}) });
      console.log(`scan ${id}: ${status.state} ${status.why}`);
      done();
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
    if (req.method === "GET" && url.pathname === "/model") return existsSync(model(id)) ? answer(200, readFileSync(model(id)), "model/stl") : answer(404, "no model");
    // (another site's page cannot post here)
    const sameSite = !req.headers.origin || new URL(req.headers.origin).host === req.headers.host;
    if (req.method !== "POST" || !sameSite) return answer(400, "refused");
    if (url.pathname === "/run") {
      const long = Number(url.searchParams.get("long"));
      if (long > 20 && long < 5000) keep(id, { long });
      if (!["waiting", "working"].includes(jobs.get(id)?.state ?? "")) { jobs.set(id, { state: "waiting", step: 0, steps: STEPS, why: "" }); queue = queue.then(() => run(id)).catch((e) => console.error(e)); }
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
      } catch (e) { console.error(e); answer(500, "could not save"); }
    });
  };
}
