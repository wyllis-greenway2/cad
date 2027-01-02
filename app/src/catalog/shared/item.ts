// A picture in the catalogue (`dec_picture_catalogue`): the file as given and how it was cleaned (so it can be cleaned again, better, later),
// and the cleaned picture that is used.

/** Inspiration is to be looked at (solid things, views from an angle), not used as a texture: it is left out of All and has no scan tools. */
export const CATEGORIES = ["Carving", "Pattern", "Profile", "Part", "Plan", "Inspiration"] as const;
export type Category = (typeof CATEGORIES)[number];

/** A place on the picture as parts of its width and height, 0 to 1. */
export type At = [number, number];

/** How the picture is made from the file: turned by quarters, cut by four corners (top left, then clockwise), paper made white. */
export interface Recipe { turn: number; corners: [At, At, At, At]; white: boolean }

interface Entry { id: string; name: string; category: Category; /** where it is from, and what may be done with it */ source: string; repeats: boolean; /** a small picture's address */ thumb: string }

/** One added in this browser. */
export interface Item extends Entry { /** when it was added */ at: number; recipe: Recipe; original: Blob; picture: Blob }

/** One that comes with the app (`app/public/catalogue/`); `picture` is its address. */
export interface Shipped extends Entry { picture: string }

export type Shown = Item | Shipped;

export const WHOLE: Recipe["corners"] = [[0, 0], [1, 0], [1, 1], [0, 1]];
