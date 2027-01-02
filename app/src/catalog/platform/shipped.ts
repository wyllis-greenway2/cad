// The pictures that come with the app: `app/public/catalogue/` (`index.json`, the pictures, their small ones), written by the cad-catalog repository's
// export (`docs/catalog/recipe.md`), not by hand. The addresses are beside the page's. Where they cannot be read the list is simply empty.
import type { Category, Shipped } from "../shared/item.ts";

const ROOT = "catalogue/";
interface Row { id: string; name: string; category: Category; type: string; style: string; source: string; repeats: boolean; /** changes when the picture does, so a browser does not show an old one it saved */ v: string }

let kept: Promise<Shipped[]> | null = null;

async function read(): Promise<Shipped[]> {
  const r = await fetch(`${ROOT}index.json`, { cache: "no-cache" });
  if (!r.ok) throw new Error(r.statusText);
  return ((await r.json()) as Row[]).map(({ id, name, category, type, style, source, repeats, v }) => ({ id, name, category, type, style, source, repeats, picture: `${ROOT}${id}.webp?v=${v}`, thumb: `${ROOT}thumb/${id}.webp?v=${v}` }));
}

/** A failed read is tried again the next time. */
export const listShipped = (): Promise<Shipped[]> => (kept ??= read().catch(() => { kept = null; return []; }));
