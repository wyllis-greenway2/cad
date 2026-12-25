// The one place the interaction layer reads and writes other programs' files through (`dec_refactor_old_app` item 6, `in_1904`): meshes (STL, OBJ, 3MF), flat drawings (SVG, DXF), FreeCAD files, and the packed
// form a mesh is handed to the kernel in. Beside `engine.ts` (the model itself); no other file of `interaction/` imports these from `compiler/`.
export { parseFcstd } from "../compiler/fcstd.ts";
export { boundsOf, dxfText, movedPieces, scaledPieces, svgText } from "../compiler/flatfile.ts";
export type { Piece, V2 } from "../compiler/flatfile.ts";
export { binaryDxfText, parseDxf, parseSvg } from "../compiler/flatparse.ts";
export { decodeMesh, encodeMesh } from "../compiler/kernel/occt/meshdata.mjs";
export { packShells, unpackShells, placings, samePlace, placedMesh } from "../compiler/meshkeep.ts";
export type { Placing } from "../compiler/meshkeep.ts";
export { pack } from "../compiler/kernel/occt/pack.mjs";
export { MAX_MESH_TRIANGLES, parse3mf, parseObj, parseStl, shellsOf, unzip, weld } from "../compiler/meshfile.ts";
export type { Mesh } from "../compiler/meshfile.ts";
export { decimate, fillHoles, meshVolume } from "../compiler/meshrepair.ts";
export { objBytes } from "../compiler/obj.ts";
export { openEdges, pinchedEdges, stlBytes } from "../compiler/stl.ts";
export { threeMfBytes, threeMfObjects, zipStored } from "../compiler/threemf.ts";
export * as photoTrace from "../compiler/phototrace.mjs";
export type { ScanPiece } from "../compiler/phototrace.mjs";
export type { ScanResult } from "../compiler/scantrace.ts";
export type { LineResult, LineSource, Dab } from "../compiler/linetrace.ts";
export type { RepeatResult, CopyBox, GreyImage } from "../compiler/repeat.ts";
