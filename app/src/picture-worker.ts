// The thread that packs the saved picture (`dec_saved_picture`): packing a big mesh's picture took a third of a second of every save.
import { deflateSync } from "fflate";
import { setZip } from "./shared/zip.ts";
import { to64, type PackAsk, type PackAnswer } from "./interaction/picture.ts";

setZip({ deflate: (bytes, level) => deflateSync(bytes, { level: level as 4 }), inflate: () => { throw new Error("this thread only packs"); } }); // i18n:ok an error inside the thread, never shown
addEventListener("message", (e: MessageEvent<PackAsk>) => {
  const { id, arrays } = e.data;
  let answer: PackAnswer;
  try { answer = { id, packed: arrays.map(to64) }; }
  catch (x) { answer = { id, error: x instanceof Error ? x.message : String(x) }; }
  postMessage(answer);
});
