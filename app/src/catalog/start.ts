// The catalogue's wiring (`dec_picture_catalogue`): the one thing the app calls. It may use every layer, as `main.ts` does.
import { straighten, type Pixels } from "../compiler/straighten.ts";
import { turned, whitePaper } from "./compiler/cleanup.ts";
import { createCatalogPanel, type Use } from "./ui/catalogpanel.ts";
import type { Part } from "./ui/viewer.ts";
import { listItems, keepItem, dropItem } from "./platform/catalog-shelf.ts";
import { listShipped } from "./platform/shipped.ts";
import { thumbOf } from "../platform/scan-shelf.ts";
import { WHOLE, type Item, type Shown, type Recipe, type Category } from "./shared/item.ts";

/** What the catalogue needs of the app. */
export interface CatalogHost { /** the picture is given to a scan tool */ use(file: File, what: Use): void }

/** A picture kept before the catalogue was grouped by purpose, put where its old group now is. */
const OLD: Record<string, Category> = { Carving: "Ornaments", Pattern: "Patterns", Profile: "Profiles and cut parts", Part: "Mechanisms", Plan: "Furniture and buildings" };
const regrouped = (item: Item): Item => ({ ...item, category: OLD[item.category] ?? item.category, type: item.type ?? "", style: item.style ?? "" });

/** The longest side a picture is kept at. */
const LONG_SIDE = 2400;

const canvasOf = (p: Pixels): HTMLCanvasElement => {
  const c = document.createElement("canvas");
  c.width = p.w; c.height = p.h;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.w, p.h), 0, 0);
  return c;
};

async function read(file: Blob): Promise<Pixels | null> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file); } catch { return null; }
  const k = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height)), c = document.createElement("canvas");
  c.width = Math.max(8, Math.round(bitmap.width * k)); c.height = Math.max(8, Math.round(bitmap.height * k));
  const g = c.getContext("2d", { willReadFrequently: true });
  if (!g) return null;
  g.fillStyle = "white"; g.fillRect(0, 0, c.width, c.height); // (a see-through picture is laid on white)
  g.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  return { data: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height };
}

/** The picture the recipe makes of the file, turned already. */
function made(source: Pixels, { corners, white }: Recipe): Pixels {
  const cut = corners.every(([x, y], i) => x === WHOLE[i]![0] && y === WHOLE[i]![1])
    ? source
    : straighten(source, corners.map(([x, y]) => [x * (source.w - 1), y * (source.h - 1)]) as Parameters<typeof straighten>[1]);
  return white ? whitePaper(cut) : cut;
}

export function createCatalog(host: CatalogHost): { open(): void; close(): void; readonly active: boolean; /** a picture dropped on the page */ drop(file: File): void } {
  let adding: { file: File; source: Pixels; recipe: Recipe; result: HTMLCanvasElement } | null = null;
  const name = (file: File): string => file.name.replace(/\.[^.]*$/, "");

  const list = async (): Promise<void> => {
    adding = null;
    const [kept, shipped] = await Promise.all([listItems(), listShipped()]);
    const own = kept.map(regrouped);
    if (panel.open && !adding) panel.list([...own, ...shipped]);
  };
  /** The picture, or the marked part of it, as a file; null where it cannot be fetched or read. */
  const fileOf = async ({ name, picture }: Shown, part: Part | null): Promise<File | null> => {
    try {
      let blob = typeof picture === "string" ? await (await fetch(picture)).blob() : picture;
      let kind = typeof picture === "string" ? "webp" : "png";
      if (part) {
        const whole = await createImageBitmap(blob), [x0, y0, x1, y1] = part;
        const c = document.createElement("canvas");
        c.width = Math.max(8, Math.round((x1 - x0) * whole.width)); c.height = Math.max(8, Math.round((y1 - y0) * whole.height));
        c.getContext("2d")!.drawImage(whole, x0 * whole.width, y0 * whole.height, c.width, c.height, 0, 0, c.width, c.height);
        whole.close();
        const cut = await new Promise<Blob | null>((done) => c.toBlob(done, "image/png"));
        if (!cut) return null;
        blob = cut; kind = "png";
      }
      return new File([blob], `${name}.${kind}`, { type: `image/${kind}` });
    } catch { return null; }
  };
  const show = (): void => {
    if (!adding) return;
    const source = turned(adding.source, adding.recipe.turn);
    adding.result = canvasOf(made(source, adding.recipe));
    panel.adding(canvasOf(source), adding.result, adding.recipe, name(adding.file));
  };
  const take = async (file: File, source_ = ""): Promise<void> => {
    const source = await read(file);
    if (!source) return panel.message("This picture cannot be read.");
    adding = { file, source, recipe: { turn: 0, corners: [...WHOLE], white: true }, result: document.createElement("canvas") };
    panel.added(source_);
    show();
  };
  const panel = createCatalogPanel({
    take: (file) => void take(file),
    turn() { if (!adding) return; adding.recipe = { ...adding.recipe, turn: (adding.recipe.turn + 1) % 4, corners: [...WHOLE] }; show(); },
    white(on) { if (!adding) return; adding.recipe = { ...adding.recipe, white: on }; show(); },
    corners(to) { if (!adding) return; adding.recipe = { ...adding.recipe, corners: to }; show(); },
    add(said) {
      const now = adding;
      if (!now) return;
      now.result.toBlob((picture) => {
        if (!picture) return panel.message("This picture cannot be read.");
        const item: Item = { id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, at: Date.now(), ...said, recipe: now.recipe, original: now.file, picture, thumb: thumbOf(now.result) };
        void keepItem(item).then((kept) => (kept ? list() : panel.message("Not kept: the browser's storage is full")));
      }, "image/png");
    },
    use(item, what, part) {
      void fileOf(item, part).then((file) => {
        if (!file) return panel.message("This picture cannot be read.");
        panel.close(); host.use(file, what);
      });
    },
    keepPart(item, part) {
      void fileOf(item, part).then((file) => {
        if (!file) return panel.message("This picture cannot be read.");
        void take(file, item.source);
      });
    },
    download(item, part) {
      void fileOf(item, part).then((file) => {
        if (!file) return panel.message("This picture cannot be read.");
        const a = document.createElement("a"), url = URL.createObjectURL(file);
        a.href = url; a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
    },
    remove(item) { void dropItem(item.id).then(list); },
    list: () => void list(),
  });

  return {
    get active() { return panel.open; },
    open() { panel.list([]); void list(); },
    close() { adding = null; panel.close(); },
    drop: (file) => void take(file),
  };
}
