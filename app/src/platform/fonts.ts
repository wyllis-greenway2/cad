// The bytes of the fonts a drawing's PDF writes other scripts with (`dec_drawings`, `in_3342`): each file (`vendor/fonts/`, licence there) is an asset of its own in the build, fetched only when a PDF needs it
// (the browser keeps it, as every asset with a hash in its name). Which font is needed is decided in `operation/pdfscripts.ts`.
import { gunzipSync } from "fflate";

const URLS: Readonly<Record<string, URL>> = {
  latin: new URL("../../vendor/fonts/NotoSans.ttf.gz", import.meta.url),
  sc: new URL("../../vendor/fonts/NotoSansSC.ttf.gz", import.meta.url),
  tc: new URL("../../vendor/fonts/NotoSansTC.ttf.gz", import.meta.url),
  jp: new URL("../../vendor/fonts/NotoSansJP.ttf.gz", import.meta.url),
  kr: new URL("../../vendor/fonts/NotoSansKR.ttf.gz", import.meta.url),
  deva: new URL("../../vendor/fonts/NotoSansDevanagari.ttf.gz", import.meta.url),
  beng: new URL("../../vendor/fonts/NotoSansBengali.ttf.gz", import.meta.url),
  thai: new URL("../../vendor/fonts/NotoSansThai.ttf.gz", import.meta.url),
};

/** A font's file, unpacked. Throws when it cannot be fetched (no connection and not kept). */
export async function fontBytes(id: string): Promise<Uint8Array> {
  const url = URLS[id];
  if (!url) throw new Error(`no font ${id}`); // i18n:ok never shown: the caller says its own message
  const r = await fetch(url);
  if (!r.ok) throw new Error(`the font was not fetched (${r.status})`); // i18n:ok never shown: the caller says its own message
  const b = new Uint8Array(await r.arrayBuffer());
  return b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b; // (a server may say the file is gzip-encoded, and the browser has then unpacked it already)
}
