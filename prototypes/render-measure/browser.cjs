// Page side of Phase A step 1: serves page.html and three from next/node_modules, drives headless Chromium, prints the table. Prototype.
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const root = path.resolve(__dirname, "../../next/node_modules/three");
const srv = http.createServer((req, res) => {
  const f = req.url.startsWith("/three/") ? path.join(root, req.url.slice(7)) : path.join(__dirname, "page.html");
  fs.readFile(f, (e, d) => { if (e) { res.writeHead(404); res.end(); } else { res.writeHead(200, { "content-type": f.endsWith(".html") ? "text/html" : "text/javascript" }); res.end(d); } });
}).listen(0, async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const pg = await b.newPage({ viewport: { width: 1280, height: 720 } });
  pg.on("pageerror", (e) => console.log("page error", e.message));
  await pg.goto(`http://localhost:${srv.address().port}/`); await pg.waitForFunction(() => window.ready);
  console.log(JSON.stringify(await pg.evaluate(() => window.info())));
  const cases = JSON.parse(process.argv[2]);
  for (const c of cases) { const r = await pg.evaluate(([k, p]) => window.run(k, p), c); console.log(JSON.stringify(r)); }
  await b.close(); srv.close();
});
