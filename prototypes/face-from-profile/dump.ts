import { readFileSync, writeFileSync } from "node:fs";
import { faceOf } from "./face.ts";
const job = JSON.parse(readFileSync(process.argv[2]!, "utf8"), (k, x) => (x && x.t && x.d ? new (globalThis as any)[x.t](x.d) : x));
const { front: F, side: S, height: H, deep } = job, ss = H / S.h;
const first = (d: number): number => { const r = Math.min(S.h - 1, Math.floor(d * S.h)); for (let x = 0; x < S.w; x++) if (S.mask[r * S.w + x]) return x * ss; return 0; };
const face = faceOf(F.relief, F.near, F.w, F.h, first, 1.3 * deep), { nx, ny, inside } = F.relief, W = (H * F.w) / F.h;
const id = new Int32Array((nx + 1) * (ny + 1)).fill(-1), V: number[] = [], T: number[] = [];
for (let y = 0; y <= ny; y++) for (let x = 0; x <= nx; x++) { const i = y * (nx + 1) + x; if (inside[i]) { id[i] = V.length / 3; V.push((x / nx - 0.5) * W, face[i]!, H - (y / ny) * H); } }
for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const a = id[y * (nx + 1) + x]!, b = id[y * (nx + 1) + x + 1]!, c = id[(y + 1) * (nx + 1) + x]!, d = id[(y + 1) * (nx + 1) + x + 1]!; if (a >= 0 && b >= 0 && c >= 0) T.push(a, c, b); if (b >= 0 && c >= 0 && d >= 0) T.push(b, c, d); }
writeFileSync(process.argv[3]!, Buffer.concat([Buffer.from(new Uint32Array([V.length, T.length]).buffer), Buffer.from(new Float32Array(V).buffer), Buffer.from(new Uint32Array(T).buffer)]));
