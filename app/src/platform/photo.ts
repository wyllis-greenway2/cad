// A picture file turned into pixels (`dec_scan_part`). The browser reads it, turned the way its camera held it. A picture with a transparent
// background is laid on black or white, whichever the part is not.

export interface Photo { data: Uint8ClampedArray; w: number; h: number; /** the picture as it was read, to show */ picture: HTMLCanvasElement }

/** The longest side the picture is read at: enough for an outline, and traced in a second or two. */
const LONG_SIDE = 1100;

export async function readPhoto(bytes: Uint8Array): Promise<Photo | null> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(new Blob([bytes as BlobPart])); } catch { return null; }
  const k = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const picture = document.createElement("canvas");
  const w = (picture.width = Math.max(8, Math.round(bitmap.width * k)));
  const h = (picture.height = Math.max(8, Math.round(bitmap.height * k)));
  const g = picture.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  const raw = g.getImageData(0, 0, w, h).data;
  let clear = 0, solid = 0, light = 0;
  for (let i = 0; i < raw.length; i += 4) {
    if (raw[i + 3]! < 128) clear++;
    else { solid++; light += (raw[i]! + raw[i + 1]! + raw[i + 2]!) / 3; }
  }
  if (clear) {
    g.globalCompositeOperation = "destination-over";
    g.fillStyle = solid && light / solid > 128 ? "black" : "white";
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = "source-over";
  }
  return { data: g.getImageData(0, 0, w, h).data, w, h, picture };
}
