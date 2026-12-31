// The sculpting thread: the heavy brushes work here, so the view stays live while they do (`interaction/sculptwork.ts`).
import { sculptThread, type FromThread, type ToThread } from "./interaction/sculptwork.ts";

const scope = self as unknown as { postMessage(m: FromThread, transfer: ArrayBuffer[]): void; addEventListener(type: "message", f: (e: MessageEvent<ToThread>) => void): void };
const hear = sculptThread((a) => scope.postMessage(a, [a.picture.vertices.buffer as ArrayBuffer, a.picture.normals.buffer as ArrayBuffer, a.picture.triangles.buffer as ArrayBuffer]));
scope.addEventListener("message", (e) => hear(e.data));
