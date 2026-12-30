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
