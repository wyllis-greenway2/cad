// A flat thing cut out of a photo by its four corners and laid flat, as if seen straight on (`dec_scan3d`, `dec_picture_catalogue`). Pure: pixels in, pixels out.
/** A picture as rows of RGBA bytes. */
export type Pixels = { data: Uint8ClampedArray; w: number; h: number };

/** A place in the photo, in its pixels. The four corners go round: top left, top right, bottom right, bottom left. */
export type Corner = [number, number];
export type Corners = [Corner, Corner, Corner, Corner];

/** Where the point (u, v) of the unit square falls in the four corners, as a camera sees a flat rectangle. */
export function over([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]: Corners): (u: number, v: number) => Corner {
  const dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3;
  const det = dx1 * dy2 - dx2 * dy1 || 1e-9, g = (sx * dy2 - dx2 * sy) / det, h = (dx1 * sy - sx * dy1) / det;
  return (u, v) => {
    const w = g * u + h * v + 1;
    return [((x1 - x0 + g * x1) * u + (x3 - x0 + h * x3) * v + x0) / w, ((y1 - y0 + g * y1) * u + (y3 - y0 + h * y3) * v + y0) / w];
  };
}

export function straighten(picture: Pixels, corners: Corners): Pixels {
  const long = (a: Corner, b: Corner): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const [a, b, c, d] = corners;
  const w = Math.max(8, Math.round((long(a, b) + long(d, c)) / 2)), h = Math.max(8, Math.round((long(a, d) + long(b, c)) / 2));
  const data = new Uint8ClampedArray(w * h * 4), at = over(corners);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [px, py] = at(i / (w - 1), j / (h - 1));
    const x = Math.min(picture.w - 1, Math.max(0, px)), y = Math.min(picture.h - 1, Math.max(0, py));
    const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(picture.w - 1, x0 + 1), y1 = Math.min(picture.h - 1, y0 + 1), fx = x - x0, fy = y - y0;
    for (let k = 0; k < 4; k++) {
      const p = (qx: number, qy: number): number => picture.data[4 * (qy * picture.w + qx) + k]!;
      data[4 * (j * w + i) + k] = (p(x0, y0) * (1 - fx) + p(x1, y0) * fx) * (1 - fy) + (p(x0, y1) * (1 - fx) + p(x1, y1) * fx) * fy;
    }
  }
  return { data, w, h };
}
