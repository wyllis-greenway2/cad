// The thread the file doctor works in (`dec_mesh_restore`): a big mesh takes a while, and the page is not held up.
import { type DoctorAsk, type DoctorAnswer } from "./doctor-mesh.ts";
import { mergedShells } from "./compiler/meshrestore/merge.ts";
import { restore } from "./compiler/meshrestore/restore.ts";

addEventListener("message", (e: MessageEvent<DoctorAsk>) => {
  const { id, data, off } = e.data;
  let answer: DoctorAnswer;
  try { const { faces, ...result } = restore(mergedShells(data), new Set(off)); answer = { id, result: { ...result, curved: faces.filter((f) => f.surface.type !== "plane").length } }; }
  catch (x) { answer = { id, error: x instanceof Error ? x.message : String(x) }; }
  postMessage(answer);
});
