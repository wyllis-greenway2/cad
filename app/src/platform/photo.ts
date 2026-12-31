// A picture file turned into pixels (`dec_scan_part`). The browser reads it, turned the way its camera held it. A picture with a transparent
// background is laid on black or white, whichever the part is not.

export interface Photo { data: Uint8ClampedArray; w: number; h: number; /** the picture as it was read, to show */ picture: HTMLCanvasElement; /** the same read larger, when asked for and the file has it */ fine?: Photo }

/** The longest side the picture is read at: enough for an outline, and traced in a second or two. */
const LONG_SIDE = 1100;

export async function readPhoto(bytes: Uint8Array, fineSide = 0): Promise<Photo | null> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(new Blob([bytes as BlobPart])); } catch { return null; }
  const photo = drawn(bitmap, LONG_SIDE);
  if (photo && Math.max(bitmap.width, bitmap.height) > LONG_SIDE && fineSide > LONG_SIDE) { const fine = drawn(bitmap, fineSide); if (fine) photo.fine = fine; }
  bitmap.close();
  return photo;
}

function drawn(bitmap: ImageBitmap, side: number): Photo | null {
  const k = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
  const picture = document.createElement("canvas");
  const w = (picture.width = Math.max(8, Math.round(bitmap.width * k)));
  const h = (picture.height = Math.max(8, Math.round(bitmap.height * k)));
  const g = picture.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(bitmap, 0, 0, w, h);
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

/** A box of a photo, as a photo of its own. */
export function cropPhoto(photo: { data: Uint8ClampedArray; w: number }, [x, y, w, h]: readonly [number, number, number, number]): { data: Uint8ClampedArray; w: number; h: number } {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let row = 0; row < h; row++) data.set(photo.data.subarray(((y + row) * photo.w + x) * 4, ((y + row) * photo.w + x + w) * 4), row * w * 4);
  return { data, w, h };
}
