// The little moving pictures of the video scan (`dec_scan_fresh_link`): what to do, shown rather than told. Drawn in the app's colours,
// with no words in them. `boardPicture` and `objectPicture` go in the tutorial's cards; `turnPicture` and `heightPicture` lie over the camera.
import { C } from "../../shared/style.ts";

const svg = (box: string, body: string): string => `<svg viewBox="${box}" width="100%" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const loop = 'repeatCount="indefinite"';
/** a board lying flat, seen at a slant, with its marks */
const board = `<path d="M40 78h120l24 36H16Z" style="fill:${C.paper};stroke:${C.ink}" stroke-width="2"/><path d="M58 86l9 1-4 7ZM128 85l11 2-3 6-8-1ZM40 102l8-4 5 8ZM150 100l10 1-2 8-9-3ZM96 106l12-1-5 7ZM80 84h8l-2 5Z" style="fill:${C.ink}"/>`;
const phone = (x: number, y: number, turn = 0): string => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="-11" y="-20" width="22" height="40" rx="4" style="fill:${C.paper};stroke:${C.ink}" stroke-width="2"/><circle cx="0" cy="-12" r="2.5" style="fill:${C.teal}"/></g>`;
const cup = `<path d="M86 66h28v30q0 8-14 8t-14-8Z" style="fill:${C.faded};stroke:${C.ink}" stroke-width="2"/><ellipse cx="100" cy="66" rx="14" ry="4" style="fill:${C.paper};stroke:${C.ink}" stroke-width="2"/><path d="M114 73q14 1 10 12t-12 8" style="stroke:${C.ink}" stroke-width="3"/>`;
/** a flat ring with an arrow running round it */
const spin = (cx: number, cy: number, rx: number, ry: number): string => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" style="stroke:${C.teal}" stroke-width="4" stroke-dasharray="16 10"><animate attributeName="stroke-dashoffset" from="52" to="0" dur="1.2s" ${loop}/></ellipse><path d="M${cx + 6} ${cy + ry - 8}l-13 8 13 8" style="stroke:${C.teal}" stroke-width="4"/>`;

/** The phone looking down at the empty board, moving a little. */
export const boardPicture = (): string => svg("0 0 200 124", `${board}<path d="M100 40L42 78M100 40l58 38" style="stroke:${C.teal}" stroke-width="1.5" stroke-dasharray="4 4"/><g><animateTransform attributeName="transform" type="translate" values="-18 0;18 0;-18 0" dur="4s" ${loop}/>${phone(100, 26, 18)}</g>`);
/** The object put on the board, the board turning, and the phone at three heights. */
export const objectPicture = (): string => svg("0 0 200 130", `${spin(100, 104, 78, 20)}${board}<g><animateTransform attributeName="transform" type="translate" values="0 -44;0 0;0 0" keyTimes="0;0.25;1" dur="6s" ${loop}/>${cup}</g><g>${phone(24, 0, 70)}<animateTransform attributeName="transform" type="translate" values="0 70;0 70;0 46;0 46;0 22;0 70" keyTimes="0;0.3;0.45;0.6;0.75;1" dur="6s" ${loop}/></g>`);
export const turnPicture = (): string => svg("0 0 200 70", spin(100, 30, 80, 22));
export const heightPicture = (up: boolean): string => svg("0 0 60 90", `<g transform="${up ? "" : "rotate(180 30 45)"}"><g><animateTransform attributeName="transform" type="translate" values="0 12;0 -8" dur="0.9s" ${loop}/><path d="M30 20v52M12 40L30 20l18 20" style="stroke:${C.paper}" stroke-width="12"/><path d="M30 20v52M12 40L30 20l18 20" style="stroke:${C.teal}" stroke-width="6"/></g></g>`);

// ---- the pages before the camera

/** one loop of the overview: each part comes at its own moment of it */
const STORY = "10s";
const timed = (attribute: string, values: string, times: string, type = ""): string => `<animate${type ? "Transform" : ""} attributeName="${attribute}"${type ? ` type="${type}"` : ""} values="${values}" keyTimes="${times}" dur="${STORY}" ${loop}/>`;
/** a sheet seen flat, its marks on it, about the middle */
const flatSheet = `<rect x="-62" y="-46" width="124" height="92" rx="2" style="fill:${C.paper};stroke:${C.ink}" stroke-width="2"/><path d="M-48-32l10 2-7 9ZM20-36l13 3-4 7-9-2ZM-50 18l9-5 6 10ZM34 22l11 1-2 9-10-4ZM-8 28l13-1-5 8ZM-20-30h9l-2 6ZM44-10l8 8-9 4Z" style="fill:${C.ink}"/><circle cx="-36" cy="2" r="5" style="stroke:${C.ink}" stroke-width="3"/><rect x="36" y="-34" width="9" height="9" style="stroke:${C.ink}" stroke-width="3"/>`;
const block = `<path d="M-16-26h32v30q0 8-16 8t-16-8Z" style="fill:${C.faded};stroke:${C.ink}" stroke-width="2"/><ellipse cx="0" cy="-26" rx="16" ry="5" style="fill:${C.paper};stroke:${C.ink}" stroke-width="2"/>`;
const hand = `<path d="M0 0q-7-2-6-9l2-16q1-5 5-4t4 6l-1 9 5-2q4-1 5 2 4-2 6 2 4-1 5 3l-2 12q-2 8-11 8t-12-11Z" style="fill:${C.paper};stroke:${C.ink}" stroke-width="2"/>`;

/** The sheet comes, the object is put on it, the phone comes and stays, and a hand turns the sheet. */
export const overviewPicture = (): string => svg("0 0 240 170", `<g transform="translate(130 118)"><g transform="scale(1 0.5)"><g>${timed("transform", "0;1.1;1;1", "0;0.07;0.1;1", "scale")}<g>${timed("transform", "0;0;360;360", "0;0.55;0.92;1", "rotate")}${flatSheet}</g></g></g></g>`
  + `<g opacity="0">${timed("opacity", "0;0;1;1;0", "0;0.17;0.22;0.97;1")}<g>${timed("transform", "130 40;130 40;130 112;130 112", "0;0.18;0.3;1", "translate")}${block}</g></g>`
  + `<g opacity="0">${timed("opacity", "0;0;1;1;0", "0;0.34;0.38;0.97;1")}<g>${timed("transform", "-30 50;-30 50;38 50;38 50", "0;0.34;0.46;1", "translate")}${phone(0, 0, 55)}<path d="M14 10l38 30" style="stroke:${C.teal}" stroke-width="1.5" stroke-dasharray="4 4"/></g></g>`
  + `<g opacity="0">${timed("opacity", "0;0;1;1;0", "0;0.5;0.55;0.95;1")}<g>${timed("transform", "230 165;230 165;196 128;170 146;120 150;84 132;84 132", "0;0.5;0.56;0.65;0.74;0.84;1", "translate")}${hand}</g></g>`);

/** The object comes down onto the sheet. */
export const placePicture = (): string => svg("0 0 240 130", `<g transform="translate(120 96) scale(1 0.5)">${flatSheet}</g><g><animateTransform attributeName="transform" type="translate" values="120 26;120 90;120 90" keyTimes="0;0.4;1" dur="3s" ${loop}/>${block}</g>`);

const marker = `<path d="M0 0l3-9 20-26q3-3 7 0t1 7L11-2Z" style="fill:${C.teal};stroke:${C.ink}" stroke-width="2"/>`;
const drawnMarks = ["M52 42c8-8 18 2 10 8s-16-6-6-14 26 4 16 18", "M100 36h22v22h-22z", "M158 38a12 12 0 1 0 .1 0", "M52 112l14-26 14 26Z", "M100 104l10-18 8 18 8-18 8 18", "M152 88l22 22M174 88l-22 22"];
/** A marker drawing shapes on a blank sheet, one after the other. */
export const markerPicture = (): string => svg("0 0 220 140", `<rect x="30" y="18" width="164" height="112" rx="3" style="fill:${C.paper};stroke:${C.ink}" stroke-width="2"/>${drawnMarks.map((d, i) => `<path d="${d}" pathLength="1" stroke-dasharray="1" style="stroke:${C.ink}" stroke-width="3"><animate attributeName="stroke-dashoffset" values="1;1;0;0" keyTimes="0;${(i / 7).toFixed(3)};${((i + 0.9) / 7).toFixed(3)};1" dur="7s" ${loop}/></path>`).join("")}<g><animateTransform attributeName="transform" type="translate" values="52 42;100 36;158 38;52 112;100 104;152 88;174 110;174 110" keyTimes="0;0.143;0.286;0.429;0.571;0.714;0.857;1" dur="7s" ${loop}/>${marker}</g>`);
