// The little pictures of the Scan Part list (`dec_scan_menu`): what goes in on the left, what comes out on the right.
import { C } from "../shared/style.ts";

const svg = (body: string): string => `<svg viewBox="0 0 76 40" width="76" height="40" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
/** A photo: its frame, a sun and a hill. */
const PHOTO = '<rect x="2" y="9" width="24" height="22" rx="3"/><circle cx="9.5" cy="16.5" r="2.5"/><path d="M4 29l7.5-7.5 5 5 3.5-3.5 5 5"/>';
const ARROW = '<path d="M30 20h9M35.5 16.5 39 20l-3.5 3.5"/>';
const teal = (body: string): string => `<g stroke="${C.tealStrong}">${body}</g>`;

export const SCAN_ART: Record<string, string> = {
  // a flat outline with a hole and its points
  "scan:part": svg(PHOTO + ARROW + teal('<path d="M46 31V13l5-5h14v9h8v14z"/><circle cx="54" cy="21" r="3.5"/><path d="M46 31h.01M46 13h.01M51 8h.01M65 8h.01M73 31h.01" stroke-width="3.5"/>')),
  // a panel with a relief standing out of it
  "scan:three": svg(PHOTO + ARROW + teal('<path d="M44 27l9-10h21l-9 10z"/><path d="M44 27v5h21v-5M65 32l9-10v-5"/><path d="M52 23c2-9 12-9 15-1"/><path d="M56 22c1.5-3.5 5.500-3.500 7-.5"/>')),
  // two views and a solid made of them
  "scan:views": svg('<rect x="2" y="3" width="15" height="15" rx="2"/><rect x="2" y="22" width="15" height="15" rx="2"/><circle cx="9.5" cy="10.5" r="4"/><path d="M6 33l3.5-8 3.5 8z"/>' + ARROW + teal('<path d="M59 8l12 6.500v12L59 33l-12-6.500v-12z"/><path d="M47 14.500L59 21l12-6.500M59 21v12"/>')),
  // a film camera and a solid seen all round
  "scan:fresh": svg('<rect x="2" y="12" width="17" height="16" rx="3"/><path d="M19 18l7-4v12l-7-4M7 17.500l5 2.500-5 2.500z"/>' + ARROW + teal('<path d="M59 8l12 6.500v12L59 33l-12-6.500v-12z"/><path d="M47 14.500L59 21l12-6.500M59 21v12"/>')),
};
