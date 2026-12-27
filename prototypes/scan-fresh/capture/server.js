// Serves the capture page and saves what the phone sends into captures/. No packages.
// Run: LAN=1 bash tools/preview.sh scan-fresh/capture
import { createServer } from "node:http";
import { createWriteStream, mkdirSync, readFileSync, rm } from "node:fs";
import { networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const flag = (name) => process.argv.indexOf(name);
const port = flag("--port") > -1 ? Number(process.argv[flag("--port") + 1]) : 5173;
const host = flag("--host") > -1 ? "0.0.0.0" : "127.0.0.1"; // only reachable from the network when asked (LAN=1)
const LIMIT = 500 * 1024 * 1024;

createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "GET" && url.pathname === "/") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(readFileSync(join(here, "index.html")));
  }
  if (req.method === "GET" && url.pathname === "/turn.js") {
    res.writeHead(200, { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-store" });
    return res.end(readFileSync(join(here, "turn.js")));
  }
  if (req.method === "POST" && url.pathname === "/save") {
    const session = url.searchParams.get("session") ?? "";
    const name = url.searchParams.get("name") ?? "";
    // Fixed shapes only, so nothing can be written outside captures/. Another site's page cannot post here.
    const sameSite = !req.headers.origin || new URL(req.headers.origin).host === req.headers.host;
    if (!sameSite || !/^[0-9-]{1,30}$/.test(session) || !/^(bare|object)\.(webm|mp4)$|^report\.json$/.test(name)) {
      res.writeHead(400);
      return res.end("refused");
    }
    const dir = join(here, "captures", session);
    mkdirSync(dir, { recursive: true });
    const file = join(dir, name);
    const out = createWriteStream(file);
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > LIMIT) { req.destroy(); out.destroy(); rm(file, { force: true }, () => {}); }
    });
    req.pipe(out);
    out.on("finish", () => { console.log(`saved captures/${session}/${name} (${(size / 1e6).toFixed(1)} MB)`); res.end("ok"); });
    out.on("error", () => { res.writeHead(500); res.end("could not save"); });
    return;
  }
  res.writeHead(404);
  res.end();
}).listen(port, host, () => {
  console.log(`Capture page: http://localhost:${port}`);
  if (host === "0.0.0.0") {
    for (const list of Object.values(networkInterfaces()))
      for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) console.log(`On the phone:  http://${a.address}:${port}`);
  }
});
