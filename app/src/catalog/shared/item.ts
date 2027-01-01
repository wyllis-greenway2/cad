// A picture in the catalogue (`dec_picture_catalogue`): the file as given and how it was cleaned (so it can be cleaned again, better, later),
// and the cleaned picture that is used.

export const CATEGORIES = ["Carving", "Pattern", "Profile", "Part", "Plan"] as const;
export type Category = (typeof CATEGORIES)[number];

/** A place on the picture as parts of its width and height, 0 to 1. */
export type At = [number, number];

/** How the picture is made from the file: turned by quarters, cut by four corners (top left, then clockwise), paper made white. */
export interface Recipe { turn: number; corners: [At, At, At, At]; white: boolean }

export interface Item { id: string; /** when it was added */ at: number; name: string; category: Category; /** where it is from, and what may be done with it */ source: string; repeats: boolean; recipe: Recipe; original: Blob; picture: Blob; thumb: string }

export const WHOLE: Recipe["corners"] = [[0, 0], [1, 0], [1, 1], [0, 1]];
