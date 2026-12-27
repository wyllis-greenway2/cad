// The page shows which build it is (in the menu), so you can tell at a glance whether the browser has the latest.
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import type { IncomingMessage, ServerResponse } from "node:http";
import { execSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { basename, resolve } from "node:path";
import { cssVariables } from "./src/shared/style.ts";

const git = (cmd: string): string => {
  try { return execSync(cmd, { encoding: "utf8" }).trim(); } catch { return "unknown"; }
};
/** A stamp of the kernel: its source files and the libraries it uses. A kept answer of the kernel is looked for under it, so that a change of any of them never finds an old answer (`dec_description_cache`). */
const kernelStamp = (): string => {
  try {
    const h = createHash("sha256");
    const dir = "src/compiler/kernel";
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`])).sort();
    for (const f of walk(dir)) h.update(f).update(readFileSync(f));
    for (const f of ["src/kernel-worker.ts", "src/kernel-async.ts"]) h.update(readFileSync(f));
    h.update(readFileSync("vendor/manifold/manifold.wasm"));
    h.update(readFileSync("vendor/occt/replicad_single.wasm")); // (the kernel's own WebAssembly build: a new one never finds an old answer)
    for (const lib of ["replicad", "replicad-opencascadejs"]) h.update(lib).update(JSON.parse(readFileSync(`node_modules/${lib}/package.json`, "utf8")).version);
    return h.digest("hex").slice(0, 16);
  } catch { return "unstamped"; }
};
/**
 * A stamp of everything that can steer the result of opening a project (`interaction/kept.ts`): all of the app's code, the vendored files (the kernel's WebAssembly), the build's own settings, the lock file and the
 * versions of the packages as installed. A kept result is found only under it, so that any update of the app drops what was kept. "unstamped" (nothing is kept) when a part cannot be read.
 */
const engineStamp = (): string => {
  try {
    const h = createHash("sha256");
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
    for (const f of [...walk("src"), ...walk("vendor"), "index.html", "package.json", "package-lock.json", "tsconfig.json", "vite.config.ts"].sort()) h.update(f).update("\0").update(readFileSync(f));
    const { dependencies } = JSON.parse(readFileSync("package.json", "utf8")) as { dependencies?: Record<string, string> };
    for (const lib of Object.keys(dependencies ?? {}).sort()) h.update(lib).update(JSON.parse(readFileSync(`node_modules/${lib}/package.json`, "utf8")).version);
    return h.digest("hex").slice(0, 32);
  } catch { return "unstamped"; }
};
/**
 * Starts the kernel's thread at once (`in_990`): the built page gets a small script of its own, ahead of the app's two megabytes, that asks for the thread (which then fetches and compiles the kernel's 23 MB of WebAssembly while
 * the app is still being read). `kernel-async.ts` takes the thread from `window.__earlyKernel`. Only in a build: the bundler's own server has no such file name.
 */
const earlyKernel = (): Plugin => {
  let base = "/";
  return {
    name: "early-kernel",
    configResolved(c) { base = c.base; },
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        const file = Object.keys(ctx.bundle ?? {}).find((f) => /(^|\/)kernel-worker-[^/]*\.js$/.test(f));
        if (!file) return html;
        const url = `${base.endsWith("/") ? base : `${base}/`}${file}`;
        return html.replace("<head>", `<head>\n<script>try{var w=new Worker(${JSON.stringify(url)},{type:"module"});w.addEventListener("message",function(e){w.said=e.data},{once:true});w.addEventListener("error",function(){w.said={failed:"the kernel's thread failed"}},{once:true});window.__earlyKernel=w}catch(e){}</script>`);
      },
    },
  };
};
/**
 * The page's colours (`dec_feature_dark_theme`, `in_2704`): the one table of `src/shared/style.ts` is written into `index.html` as custom properties, so the page has them before any script has run and `index.html` types no colour
 * of its own. `ui/look.ts` sets the same properties again when the app starts (that is where another table would be handed in).
 */
const styleVariables = (): Plugin => ({
  name: "style-variables",
  transformIndexHtml() { return [{ tag: "style", attrs: { id: "cad-style-variables" }, children: `:root{${cssVariables()}}`, injectTo: "head-prepend" }]; },
});
/**
 * The built copy's server (`BUILD=1` of `tools/preview.sh`) sends the kernel compressed: it compresses the scripts but not WebAssembly, and a phone fetched all 25 MB of it (7.7 compressed). The files carry a hash in
 * their names, so a browser may keep them for good.
 */
const compressedKernel = (): Plugin => ({
  name: "compressed-kernel",
  configurePreviewServer(server) {
    const made = new Map<string, Buffer>();
    server.middlewares.use((req, res, next) => {
      const name = basename((req.url ?? "").split("?")[0]!);
      const file = resolve(server.config.root, server.config.build.outDir, "assets", name);
      if (!name.endsWith(".wasm") || !/\bgzip\b/.test(String(req.headers["accept-encoding"] ?? "")) || !existsSync(file)) return next();
      const body = made.get(file) ?? gzipSync(readFileSync(file));
      made.set(file, body);
      res.writeHead(200, { "Content-Type": "application/wasm", "Content-Encoding": "gzip", "Content-Length": body.length, "Cache-Control": "public, max-age=31536000, immutable", Vary: "Accept-Encoding" });
      res.end(body);
    });
  },
});
/**
 * A trial (`q_photo_to_cad`): Scan part picks frames from a video (`src/platform/scan-video.ts`) and sends them here, and they are saved in `scans/` beside
 * `app/` (not kept in git). The dev server has this, and the built copy that `BUILD=1` of `tools/preview.sh` serves (`SCAN_TRIAL`); no other build. It is open to whoever can reach the server (with `LAN=1`, the same network), so it
 * writes only these names, under that folder, up to a size. The content type it asks for keeps other sites' pages from sending without leave.
 * A scan that has been saved whole (`scan.json` comes last) starts the 3D step (`prototypes/scan-3d/run.sh`), one at a time; the page asks how it
 * goes and opens its view, so nothing has to be typed on the computer.
 */
const SCAN_TRIAL = !!process.env.SCAN_TRIAL;
/** https for the live camera (`CAMERA=1` of `tools/preview.sh` makes the certificate): a browser gives no camera over plain http */
const https = process.env.SCAN_CERT && process.env.SCAN_KEY ? { cert: readFileSync(process.env.SCAN_CERT), key: readFileSync(process.env.SCAN_KEY) } : undefined;
const scanFrames = (): Plugin => {
  const jobs = new Map<string, { state: "running" | "done" | "failed"; log: string }>();
  const start = (root: string, name: string): void => {
    if ([...jobs.values()].some((j) => j.state === "running")) { jobs.set(name, { state: "failed", log: "Another scan is still being worked on. Choose the video again when it is done." }); return; }
    const job = { state: "running" as "running" | "done" | "failed", log: "" };
    jobs.set(name, job);
    const run = spawn("bash", [resolve(root, "..", "prototypes", "scan-3d", "run.sh"), resolve(root, "..", "scans", name)], { env: { ...process.env, PYTHONUNBUFFERED: "1" } });
    const hear = (part: Buffer): void => { process.stdout.write(part); job.log = (job.log + part.toString()).slice(-3000); };
    run.stdout.on("data", hear);
    run.stderr.on("data", hear);
    run.on("error", (e) => { job.state = "failed"; job.log += `\n${e.message}`; });
    run.on("close", (code) => { job.state = code === 0 ? "done" : "failed"; });
  };
  const save = (root: string) => (req: IncomingMessage, res: ServerResponse): void => {
      const asked = /^\/(\d{8}-\d{6})\/(status|view\.html|top\.jpg|solid\.stl)$/.exec(req.url ?? "");
      if (req.method === "GET" && asked) {
        const view = resolve(root, "..", "scans", asked[1]!, "3d", "view.html");
        if (asked[2] === "view.html") {
          if (!existsSync(view)) { res.writeHead(404); res.end(); return; }
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
          res.end(readFileSync(view));
          return;
        }
        if (asked[2] === "solid.stl") {
          const solid = resolve(root, "..", "scans", asked[1]!, "3d", "solid.stl");
          if (!existsSync(solid)) { res.writeHead(404); res.end(); return; }
          res.writeHead(200, { "Content-Type": "model/stl", "Cache-Control": "no-store" });
          res.end(readFileSync(solid));
          return;
        }
        if (asked[2] === "top.jpg") {
          const top = resolve(root, "..", "scans", asked[1]!, "3d", "top.jpg");
          if (!existsSync(top)) { res.writeHead(404); res.end(); return; }
          res.writeHead(200, { "Content-Type": "image/jpeg", "Cache-Control": "no-store" });
          res.end(readFileSync(top));
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        res.end(JSON.stringify(jobs.get(asked[1]!) ?? { state: existsSync(view) ? "done" : "none", log: "" }));
        return;
      }
      const answer = (status: number): void => { res.writeHead(status); res.end(); };
      const named = /^\/(\d{8}-\d{6})\/(f\d{3}\.jpg|scan\.json)$/.exec(req.url ?? "");
      const type = named?.[2] === "scan.json" ? "application/json" : "image/jpeg";
      if (req.method !== "PUT" || !named || req.headers["content-type"] !== type) return answer(400);
      const parts: Buffer[] = [];
      let size = 0;
      req.on("data", (part: Buffer) => { size += part.length; if (size <= 8e6) parts.push(part); });
      req.on("end", () => {
        if (size > 8e6) return answer(413);
        try {
          const folder = resolve(root, "..", "scans", named[1]!);
          mkdirSync(folder, { recursive: true });
          writeFileSync(resolve(folder, named[2]!), Buffer.concat(parts));
          if (named[2] === "scan.json") start(root, named[1]!);
          answer(204);
        } catch (e) { console.error(e); answer(500); }
      });
  };
  return {
    name: "scan-frames",
    configureServer(server) { server.middlewares.use("/__scan", save(server.config.root)); },
    configurePreviewServer(server) {
      if (!SCAN_TRIAL) return;
      server.middlewares.use("/__scan", save(server.config.root));
    },
  };
};
/**
 * A trial (`dec_scan_fresh_link`): the guided phone capture of `prototypes/scan-fresh/capture`, served at `/__fresh/` by the dev server only and opened from the ⋯ list. Its files are read, not imported; what the phone sends is saved in its `captures/`
 * folder (not kept in git), under these names only and from this page only.
 */
const scanFresh = (): Plugin => ({
  name: "scan-fresh",
  apply: "serve",
  configureServer(server) {
    const dir = resolve(server.config.root, "..", "prototypes", "scan-fresh", "capture");
    server.middlewares.use("/__fresh", (req, res) => {
      const answer = (status: number, body = "", type = "text/plain"): void => { res.writeHead(status, { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store" }); res.end(body); };
      const url = new URL(req.url ?? "/", "http://x");
      if (req.method === "GET" && url.pathname === "/") {
        if ((req as IncomingMessage & { originalUrl?: string }).originalUrl?.split("?")[0] === "/__fresh") { res.writeHead(301, { Location: "/__fresh/" }); res.end(); return; }
        return answer(200, readFileSync(resolve(dir, "index.html"), "utf8"), "text/html");
      }
      if (req.method === "GET" && url.pathname === "/turn.js") return answer(200, readFileSync(resolve(dir, "turn.js"), "utf8"), "text/javascript");
      const session = url.searchParams.get("session") ?? "", name = url.searchParams.get("name") ?? "";
      const sameSite = !req.headers.origin || new URL(req.headers.origin).host === req.headers.host;
      if (req.method !== "POST" || url.pathname !== "/save" || !sameSite || !/^[0-9-]{1,30}$/.test(session) || !/^(bare|object)\.(webm|mp4)$|^report\.json$/.test(name)) return answer(400, "refused");
      const parts: Buffer[] = [];
      let size = 0;
      req.on("data", (part: Buffer) => { size += part.length; if (size <= 3e8) parts.push(part); });
      req.on("end", () => {
        if (size > 3e8) return answer(413, "too large");
        try {
          const folder = resolve(dir, "captures", session);
          mkdirSync(folder, { recursive: true });
          writeFileSync(resolve(folder, name), Buffer.concat(parts));
          console.log(`saved ${folder}/${name} (${(size / 1e6).toFixed(1)} MB)`);
          answer(200, "ok");
        } catch (e) { console.error(e); answer(500, "could not save"); }
      });
    });
  },
});
export default defineConfig({
  ...(https ? { server: { https }, preview: { https } } : {}),
  optimizeDeps: { exclude: ["harfbuzzjs"] }, // (it finds its WebAssembly beside its own file, which the bundler's packing of a dependency would move)
  plugins: [earlyKernel(), styleVariables(), compressedKernel(), scanFrames(), scanFresh()],
  define: { __SCAN_TRIAL__: JSON.stringify(SCAN_TRIAL), __KERNEL__: JSON.stringify(kernelStamp()), __ENGINE__: JSON.stringify(engineStamp()), __BUILD__: JSON.stringify(`${git("git rev-parse --short HEAD")} ${git("git log -1 --format=%cd --date=format:%m-%d_%H:%M")}`) },
});
