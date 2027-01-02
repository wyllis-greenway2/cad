// A picture in the catalogue (`dec_picture_catalogue`): the file as given and how it was cleaned (so it can be cleaned again, better, later),
// and the cleaned picture that is used.

/** What a picture is for, and the kinds under each. Inspiration is to be looked at (solid things, views from an angle), not used as a texture:
 *  it is left out of All and has no scan tools. The export of the pictures that come with the app writes these words. */
export const TYPES = {
  "Trim and borders": ["Mouldings and cornices", "Friezes", "Borders", "Rails and crestings"],
  "Panels": ["Carved panels", "Ceilings", "Grilles and gates", "Frames"],
  "Ornaments": ["Rosettes and bosses", "Animals and figures", "Scrolls and leaves", "Capitals and brackets", "Shields and medallions", "Metalwork"],
  "Patterns": ["Geometric", "Floral", "Interlace"],
  "Sculpture": ["Figures", "Vases and furnishings"],
  "Profiles and cut parts": ["Turnings", "Fretwork", "Brackets", "Silhouettes"],
  "Mechanisms": ["Clocks", "Engines", "Gears and linkages", "Electrical"],
  "Models": ["Planes and kites", "Trains", "Boats", "Vehicles", "Toys"],
  "Furniture and buildings": ["Fireplaces", "Furniture", "Bird houses", "House plans", "Structures"],
  "Inspiration": ["Figures", "Vases and furnishings", "Carved panels", "Furniture", "Houses", "Structures", "Boats", "Vehicles", "Engines", "Toys", "Objects"],
} as const;
export type Category = keyof typeof TYPES;
export const CATEGORIES = Object.keys(TYPES) as Category[];

export const STYLES = ["Classical", "Gothic and medieval", "Renaissance", "Baroque and Rococo", "Neoclassical", "Victorian", "Art Nouveau",
  "Celtic and Norse", "Islamic", "Chinese", "Japanese", "Other"] as const;

/** A place on the picture as parts of its width and height, 0 to 1. */
export type At = [number, number];

/** How the picture is made from the file: turned by quarters, cut by four corners (top left, then clockwise), paper made white. */
export interface Recipe { turn: number; corners: [At, At, At, At]; white: boolean }

interface Entry { id: string; name: string; category: Category; /** a kind of `TYPES[category]`, or none */ type: string; /** one of `STYLES`, or none */ style: string; /** where it is from, and what may be done with it */ source: string; repeats: boolean; /** a small picture's address */ thumb: string }

/** One added in this browser. */
export interface Item extends Entry { /** when it was added */ at: number; recipe: Recipe; original: Blob; picture: Blob }

/** One that comes with the app (`app/public/catalogue/`); `picture` is its address. */
export interface Shipped extends Entry { picture: string }

export type Shown = Item | Shipped;

export const WHOLE: Recipe["corners"] = [[0, 0], [1, 0], [1, 1], [0, 1]];
