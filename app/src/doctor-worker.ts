// The thread the file doctor works in (`dec_mesh_restore`): a big mesh takes a while, and the page is not held up.
import { meshOfStep, type DoctorAsk, type DoctorAnswer } from "./doctor-mesh.ts";
import { restore } from "./compiler/meshrestore/restore.ts";

addEventListener("message", (e: MessageEvent<DoctorAsk>) => {
  const { id, data, off } = e.data;
  let answer: DoctorAnswer;
  try { answer = { id, result: restore(meshOfStep(data), new Set(off)) }; }
  catch (x) { answer = { id, error: x instanceof Error ? x.message : String(x) }; }
  postMessage(answer);
});
