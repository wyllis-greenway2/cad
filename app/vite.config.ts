// The page shows which build it is (in the menu), so you can tell at a glance whether the browser has the latest.
import { defineConfig } from "vite";
import type { Plugin } from "vite";
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { basename, resolve } from "node:path";
import { cssVariables } from "./src/shared/style.ts";
import { scanServer } from "./scanserver.ts";
import { depthServer } from "./scandepthserver.ts";
import { detailServer } from "./scandetailserver.ts";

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
 * The video scan (`dec_scan_fresh_link`): its server's side (`scanserver.ts`) is on the dev server, and on the built copy that `BUILD=1` of `tools/preview.sh` serves (`FRESH_SCAN`); no other build. The row of the ⋯ list that opens the camera page is live only there.
 */
const FRESH_SCAN = !!process.env.FRESH_SCAN;
const scanFresh = (): Plugin => ({
  name: "scan-fresh",
  apply: "serve",
  configureServer(server) { server.middlewares.use("/__scan", scanServer(server.config.root)); },
  configurePreviewServer(server) { if (FRESH_SCAN) server.middlewares.use("/__scan", scanServer(server.config.root)); },
});
/** Scan to Impression's depth read by this machine, outside the browser (`dec_scan3d`, `scandepthserver.ts`). */
const scanDepth = (): Plugin => ({
  name: "scan-depth",
  apply: "serve",
  configureServer(server) { server.middlewares.use("/__depth", depthServer(server.config.root)); server.middlewares.use("/__detail", detailServer(server.config.root)); },
  configurePreviewServer(server) { server.middlewares.use("/__depth", depthServer(server.config.root)); server.middlewares.use("/__detail", detailServer(server.config.root)); },
});
export default defineConfig({
  optimizeDeps: { exclude: ["harfbuzzjs"] }, // (it finds its WebAssembly beside its own file, which the bundler's packing of a dependency would move)
  plugins: [earlyKernel(), styleVariables(), compressedKernel(), scanFresh(), scanDepth()],
  define: { __FRESH_SCAN__: JSON.stringify(FRESH_SCAN), __KERNEL__: JSON.stringify(kernelStamp()), __ENGINE__: JSON.stringify(engineStamp()), __BUILD__: JSON.stringify(`${git("git rev-parse --short HEAD")} ${git("git log -1 --format=%cd --date=format:%m-%d_%H:%M")}`) },
});
