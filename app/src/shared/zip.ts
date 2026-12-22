// The way a file's pieces are packed and unpacked (the saved picture, `dec_saved_picture`). The packing itself is a library, which only the page's root may import (`inv_layer_adjacency`): the root hands it over here, once, before anything is saved or opened.
export interface Zip { deflate: (bytes: Uint8Array, level: number) => Uint8Array; inflate: (bytes: Uint8Array) => Uint8Array }
let held: Zip | null = null;
export const setZip = (z: Zip): void => { held = z; };
export const zip = (): Zip => { if (!held) throw new Error("no packing has been given (setZip)"); return held; };
