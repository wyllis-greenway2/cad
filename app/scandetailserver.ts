// The server's side of Scan to Impression's surface detail (`dec_scan3d`), at `/__detail` on the dev server and on the built copy that
// `tools/preview.sh` serves. It keeps `scandetail/detail.py` running (a surface-direction model on the graphics card) and passes it one panel at a
// time: the picture and its depth in, the depth with the detail in it out. Nothing is kept or written. Where Python, its packages, the model or a
// graphics card are missing, it says so (GET) and the page goes on with the depth model alone.
import type { IncomingMessage, ServerResponse } from "node:http";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";

const SIDE = 2600, POINTS = 4_200_000, IDLE = 15 * 60 * 1000, LOADING = 5 * 60 * 1000, ONE = 45 * 60 * 1000;

interface Head { ready?: boolean; ok?: boolean; device?: string; why?: string }
interface Worker { child: ChildProcessWithoutNullStreams; ready: Promise<Head>; next(bytes: number, wait: number): Promise<{ head: Head; data: Buffer }> }

export function detailServer(root: string): (req: IncomingMessage, res: ServerResponse) => void {
  const own = resolve(homedir(), "scan-env", "bin", "python");
  const python = process.env.SCAN_PYTHON || (existsSync(own) ? own : "python3");
  let worker: Worker | null = null, idle: NodeJS.Timeout | null = null, busy = 0;
  // (what was said when it could not start: asked again only after a restart)
  let never = "";
  let queue: Promise<void> = Promise.resolve();

  function start(): Worker {
    const child = spawn(python, ["-u", resolve(root, "scandetail", "detail.py")]);
    let held = Buffer.alloc(0), ended = false, wake = (): void => {};
    child.stdout.on("data", (d: Buffer) => { held = Buffer.concat([held, d]); wake(); });
    child.stderr.on("data", (d: Buffer) => { if (process.env.SCAN_DETAIL_LOG) process.stderr.write(d); });
    child.stdin.on("error", () => {});
    const gone = (): void => { ended = true; if (worker?.child === child) worker = null; wake(); };
    child.on("error", gone);
    child.on("exit", gone);
    /** The next line, and `bytes` of numbers after it when the line says ok. */
    const next = (bytes: number, wait: number): Promise<{ head: Head; data: Buffer }> => new Promise((done, fail) => {
      const timer = setTimeout(() => { child.kill(); }, wait);
      wake = () => {
        const end = held.indexOf(10);
        if (end >= 0) {
          const head = JSON.parse(held.subarray(0, end).toString()) as Head, want = head.ok ? bytes : 0;
          if (held.length >= end + 1 + want) {
            const data = Buffer.from(held.subarray(end + 1, end + 1 + want));
            held = held.subarray(end + 1 + want);
            clearTimeout(timer); wake = () => {};
            return done({ head, data });
          }
        }
        if (ended) { clearTimeout(timer); wake = () => {}; fail(new Error("the detail model stopped")); }
      };
      wake();
    });
    return { child, next, ready: next(0, LOADING).then((x) => x.head) };
  }
  /** The worker, loaded; null where there can be none. */
  async function loaded(): Promise<Worker | null> {
    if (never) return null;
    const mine = (worker ??= start());
    const head = await mine.ready.catch((e: unknown): Head => ({ ready: false, why: String(e) }));
    if (head.ready) return mine;
    never = head.why || "not available";
    console.info(`Scan to Impression: no surface detail model here (${python}): ${never}`);
    mine.child.kill();
    return null;
  }
  const rest = (): void => {
    if (idle) clearTimeout(idle);
    // (the graphics card's memory is given back after a while)
    idle = setTimeout(() => { if (!busy) worker?.child.kill(); }, IDLE);
    idle.unref();
  };

  async function answer(res: ServerResponse, body: Buffer, w: number, h: number, rise: number): Promise<void> {
    if (res.destroyed) return; // (the person has given up while it waited)
    busy++;
    let mine: Worker | null = null;
    // (given up while it works: the worker is ended, and the next panel starts a new one)
    const drop = (): void => { if (!res.writableEnded) mine?.child.kill(); };
    res.on("close", drop);
    try {
      mine = await loaded();
      if (!mine || res.destroyed) return void res.writeHead(501).end();
      mine.child.stdin.write(`${JSON.stringify({ w, h, rise })}\n`);
      mine.child.stdin.write(body);
      const got = await mine.next(4 * w * h, ONE);
      if (!got.head.ok) throw new Error(got.head.why);
      res.writeHead(200, { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" });
      res.end(got.data);
    } catch (e) {
      console.warn("Scan to Impression: the surface detail could not be read:", e);
      if (!res.destroyed) res.writeHead(501).end();
    } finally {
      res.off("close", drop);
      busy--;
      rest();
    }
  }

  return (req, res) => {
    // (the header of its own keeps other sites' pages from asking: a browser sends it across sites only when told it may)
    if (req.headers["x-detail"] !== "1") return void res.writeHead(400).end();
    if (req.method === "GET") {
      return void loaded().then((got) => {
        rest();
        res.writeHead(got ? 204 : 501).end();
      });
    }
    const asked = new URL(req.url ?? "/", "http://here").searchParams;
    const w = Number(asked.get("w")), h = Number(asked.get("h")), rise = Number(asked.get("rise"));
    const fits = (n: number): boolean => Number.isInteger(n) && n >= 16 && n <= SIDE;
    if (req.method !== "POST" || !fits(w) || !fits(h) || w * h > POINTS || !(rise > 0 && rise < 10)) return void res.writeHead(400).end();
    const want = 7 * w * h, parts: Buffer[] = [];
    let have = 0;
    req.on("data", (part: Buffer) => {
      have += part.length;
      if (have > want) return void req.destroy();
      parts.push(part);
    });
    req.on("end", () => {
      if (have !== want) return void res.writeHead(400).end();
      queue = queue.then(() => answer(res, Buffer.concat(parts), w, h, rise));
    });
  };
}
