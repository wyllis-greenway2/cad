// Small icons (inline SVG, 16 x 16, drawn with the current text colour), ported from the prototype. Pure data.
import { BODY_SWATCH, FONT, RAINBOW } from "../shared/style.ts";
const svg = (inner: string): string => `<svg viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

const ICONS: Record<string, string> = {
  // turn the view square to the sketch plane (`in_2147`): a plane with its normal standing out of it
  normalTo: svg('<rect x="2" y="2" width="12" height="12" rx="1.2" stroke-dasharray="2.2 1.8"/><path d="M4 8s1.6-2.7 4-2.7S12 8 12 8s-1.6 2.7-4 2.7S4 8 4 8z" stroke-width="1.2"/><circle cx="8" cy="8" r="1.1" stroke-width="1.2"/>'),
  // Repeat, Path repeat (`in_841`): dots standing along a curved path
  pathrepeat: svg('<path d="M2 12.5C5 12.5 5 4.5 8 4.5S11 11 14 11" stroke-dasharray="1.4 1.6" opacity=".7"/><circle cx="2.6" cy="12.4" r="1.5" fill="currentColor"/><circle cx="8" cy="4.6" r="1.5"/><circle cx="13.4" cy="11" r="1.5"/>'),
  // Shape, Models (`in_812`): a ready-made part, a block with a hexagon on its face; Fasteners: a countersunk screw
  hammer: svg('<path d="M9.5 2.2l4.3 4.3-1.6 1.6-1-1L8.6 9.3 7 7.7 9.6 5l-1-1z" fill="currentColor" fill-opacity=".18"/><path d="M7.2 7.9L2.6 12.5a1.1 1.1 0 0 0 1.6 1.6l4.6-4.6"/><path d="M8.2 3.6l4.2 4.2"/>'),
  models: svg('<path d="M8 1.8l5.5 3v6.4l-5.5 3-5.5-3V4.8z"/><path d="M8 5.2l2.4 1.4v2.8L8 10.8 5.6 9.4V6.6z" stroke-width="1.2"/>'),
  fastener: svg('<path d="M3 2.5h10l-3.2 2.2h-3.6z" fill="currentColor" fill-opacity=".18"/><path d="M6.2 4.7v8.8L8 15l1.8-1.5V4.7"/><path d="M6.2 7.2h3.6M6.2 9.6h3.6M6.2 12h3.6" stroke-width="1"/>'),
  // change the numbers of a step in the History (`dec_history_navigation`)
  history: svg('<path d="M2 8a6 6 0 1 0 6-6 6.5 6.5 0 0 0-4.5 1.83L2 5.33"/><path d="M2 2v3.33h3.33"/><path d="M8 4.7V8l2.6 1.3"/>'), // (an arrow going back round a clock, `in_1999`)
  // a sticking plaster, set slantwise with its pad and two holes each side: Repair mesh
  // a patch of triangles running into a square, ruled corner: Make CAD (`meshcad/`)
  meshcad: svg('<path d="M1.8 12.5 5.5 4l4 5.5zM5.5 4l6-1.7-2 7.2"/><path d="M14.2 6.5v7.7H6.5"/><path d="M11.6 14.2V13M9 14.2V13M14.2 11.6H13M14.2 9H13" stroke-width="1"/>'),
  bandaid: svg('<g transform="rotate(-45 8 8)"><rect x=".8" y="5" width="14.4" height="6" rx="3"/><path d="M5.4 5v6M10.6 5v6"/><path d="M3.2 7.2v.1M3.2 8.8v.1M12.8 7.2v.1M12.8 8.8v.1" stroke-width="1.3"/></g>'),
  restore: svg('<path d="M2.5 11.5L5 5l6-1.5 2.5 7"/><path d="M2.5 11.5C4 5.5 9.500 2 13.5 10.5"/>'),
  pencil: svg('<path d="M2.5 13.5l.8-3.2 7.6-7.6 2.4 2.4-7.6 7.6z"/><path d="M9.2 4.4l2.4 2.4"/>'),
  // a hard body (`in_473`): two blocks that stop against each other
  pivot: svg('<circle cx="8" cy="8" r="1.8" fill="currentColor" stroke="none"/><path d="M12.6 5.4A5.4 5.4 0 1 0 13.4 8.6"/><path d="M13.6 3.6l-.9 2.4-2.4-.9" stroke-width="1.3"/>'),
  unglue: svg('<path d="M2 3v10M14 3v10"/><path d="M6 6l4 4M10 6l-4 4"/>'),
  link: svg('<rect x="1.4" y="5.2" width="8.2" height="5.6" rx="2.8"/><rect x="6.4" y="5.2" width="8.2" height="5.6" rx="2.8"/>'),
  isosprocket: svg(`<text x="8" y="10.4" font-size="6.4" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">ISO</text>`),
  clockrack: svg('<path d="M1.5 13.2h13M1.5 13.2v-2.6M14.5 13.2v-2.6M1.5 10.6h1.2l.6-2h1.2l.6 2h1l.6-2h1.2l.6 2h1l.6-2h1.2l.6 2h.8" stroke-width="1.2"/><circle cx="8" cy="4.2" r="2.7"/><path d="M8 2.8v1.5l1 .7" stroke-width="1.1"/>'),
  collinear: svg('<path d="M2 12.5L14 3.5"/><circle cx="8" cy="8" r="1.9" fill="currentColor"/>'), // (two lines on one line: the old midpoint drawing, `in_2114`)
  statue: svg('<circle cx="8" cy="3.6" r="1.8"/><path d="M5.6 11.6V8.4c0-1.6.9-2.6 2.4-2.6s2.4 1 2.4 2.6v3.2"/><path d="M4 14.6h8M5 11.6h6v3H5z"/>'),
  hard: svg('<rect x="1.8" y="5" width="5.2" height="6" rx=".8"/><rect x="9" y="5" width="5.2" height="6" rx=".8"/><path d="M7.6 8h.8" stroke-width="2"/>'),
  // the world orb (`in_463`): an eye (a click would show the world), a crossed eye (a click would put it away)
  sun: svg('<circle cx="8" cy="8" r="3"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2M3 3l1.4 1.4M11.6 11.6 13 13M13 3l-1.4 1.4M4.4 11.6 3 13"/>'),
  eye: svg('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/>'),
  shake: svg('<path d="M3.5 2.5l-1.5 2.5 1.5 3-1.5 3 1.5 2.5M12.5 2.5l1.5 2.5-1.5 3 1.5 3-1.5 2.5"/><rect x="5.8" y="3.5" width="4.4" height="9" rx="1"/>'),
  iris: svg('<circle cx="8" cy="8" r="6.3"/><path d="M8 1.7l2.2 4M13.5 4.9l-4.6.1M13.5 11.1l-2.3-4M8 14.3l-2.2-4M2.5 11.1l4.6-.1M2.5 4.9l2.3 4" stroke-width="1.2"/>'),
  eyeOff: svg('<path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/><path d="M2.5 13.5l11-11"/>'),
  mirror: svg('<path d="M8 1.5v13" stroke-dasharray="1.8 1.4"/><path d="M6.4 4.5L2.5 11.5h3.9z"/><path d="M9.6 4.5l3.9 7h-3.9z" fill="currentColor" fill-opacity=".35"/>'), // (a shape and its reflection across a dashed line: a mirror copy, `in_433`)
  sweep: svg('<path d="M3 13C3 8 9.6 9.4 9.6 4"/><path d="M6.4 13C6.4 9.6 13 10.6 13 4"/><path d="M3 13h3.4M9.6 4H13"/>'), // (a shape carried along a curved path: a sweep, `in_444`)
  loft: svg('<ellipse cx="8" cy="12" rx="5" ry="2.2"/><path d="M4.5 2.6h7v3.4h-7z"/><path d="M4.5 6L3.2 11M11.5 6l1.3 5"/>'), // (two sketches of different sizes joined: a loft, `in_431`)
  orient: svg('<circle cx="8" cy="8" r="2.1" fill="currentColor"/><path d="M8 5.5V1.8M9.9 9.1l3.3 1.9M6.1 9.1l-3.3 1.9"/><path d="M7 2.8L8 1.7l1 1.1M12.4 10.2l.2 1.5-1.4-.4M3.6 10.2l-.2 1.5 1.4-.4"/>'), // (the mover's sphere with its three axes: orienting the mover, `in_421`)
  // the Select menu's all faces / all edges / all vertices (`in_419`): the same block three ways, so what is chosen is what is picked out of it
  selfaces: svg('<path d="M8 1.6l5.6 3.1v6.6L8 14.4l-5.6-3.1V4.7z" stroke-width="1.1"/><path d="M8 1.6l5.6 3.1L8 7.8 2.4 4.7z" fill="currentColor" fill-opacity=".5"/><path d="M2.4 4.7L8 7.8l5.6-3.1M8 7.8v6.6" stroke-width="1.1"/>'),
  seledges: svg('<path d="M8 1.6l5.6 3.1v6.6L8 14.4l-5.6-3.1V4.7z" stroke-width="1.9"/><path d="M2.4 4.7L8 7.8l5.6-3.1M8 7.8v6.6" stroke-width="1.9"/>'),
  selvertices: svg('<path d="M8 1.6l5.6 3.1v6.6L8 14.4l-5.6-3.1V4.7z" stroke-width=".9"/><path d="M2.4 4.7L8 7.8l5.6-3.1M8 7.8v6.6" stroke-width=".9"/><g fill="currentColor" stroke="none"><circle cx="8" cy="1.6" r="1.5"/><circle cx="13.6" cy="4.7" r="1.5"/><circle cx="13.6" cy="11.3" r="1.5"/><circle cx="8" cy="14.4" r="1.5"/><circle cx="2.4" cy="11.3" r="1.5"/><circle cx="2.4" cy="4.7" r="1.5"/><circle cx="8" cy="7.8" r="1.5"/></g>'),
  mate: svg('<rect x="1.8" y="5" width="7.2" height="6" rx="1.8"/><rect x="7" y="5" width="7.2" height="6" rx="1.8"/>'), // (two links: a mate, `in_316`)
  horizontal: svg('<path d="M2 8h12"/>'),
  // Construction (`dec_feature_construction_geometry`, `in_2704`): a dashed line across a figure drawn in full, the line that is there for reference
  construction: svg('<rect x="2.5" y="3.5" width="11" height="9" rx=".8" opacity=".55" stroke-width="1.2"/><path d="M1.5 14.5L14.5 1.5" stroke-dasharray="2.6 1.9"/>'),
  vertical: svg('<path d="M8 2v12"/>'),
  perpendicular: svg('<path d="M3 13V3"/><path d="M3 13h10"/><path d="M3 9h4v4"/>'),
  parallel: svg('<path d="M5 14L8.5 2"/><path d="M10 14L13.5 2"/>'),
  equal: svg('<path d="M3 6h10"/><path d="M3 10h10"/>'),
  coincident: svg('<circle cx="8" cy="8" r="2.6" fill="currentColor"/>'),
  fixed: svg('<rect x="3.5" y="7.2" width="9" height="6.3" rx="1.3" fill="currentColor" fill-opacity=".18"/><path d="M5.5 7.2V5.4a2.5 2.5 0 0 1 5 0v1.8"/><circle cx="8" cy="10.3" r="0.9" fill="currentColor" stroke="none"/>'), // (a padlock, closed: held in place)
  // the tape measure, seen from the side (`in_2726`): its case with the reel in it, and the tape coming out of it with a hook at the end and a few ticks
  tape: svg('<g transform="rotate(-40 8 8)"><rect x="0.8" y="4.6" width="7.4" height="7.4" rx="2.3"/><circle cx="4.5" cy="8.3" r="1.3"/><path d="M8.2 10.4h6.6v3"/><path d="M10.4 10.4V8.9M12.5 10.4V9.2" stroke-width="1.1"/></g>'),
  // the hidden lines of a drawing (`in_2733`): a dashed line and an eye, the eye struck through to hide them
  hiddenShow: svg('<path d="M2.5 6S4.7 2.4 8 2.4 13.5 6 13.5 6 11.3 9.6 8 9.6 2.5 6 2.5 6z"/><circle cx="8" cy="6" r="1.5"/><path d="M1.8 13h2.6M6.7 13h2.6M11.6 13h2.6"/>'),
  hiddenHide: svg('<path d="M2.5 6S4.7 2.4 8 2.4 13.5 6 13.5 6 11.3 9.6 8 9.6 2.5 6 2.5 6z"/><circle cx="8" cy="6" r="1.5"/><path d="M2.4 9.4L13.6 2.6"/><path d="M1.8 13h2.6M6.7 13h2.6M11.6 13h2.6"/>'),
  // a note: a text message box, a bubble with lines of words in it (`in_2726`)
  note: svg('<path d="M2.4 2.8h11.2v7.6H8.2l-3 2.6v-2.6H2.4z"/><path d="M5 5.4h6M5 7.8h3.8"/>'),
  // add a view: an eye with a plus (`in_2726`)
  viewAdd: svg('<path d="M1 7s2.6-4.2 6.5-4.2S14 7 14 7s-2.6 4.2-6.5 4.2S1 7 1 7z"/><circle cx="7.5" cy="7" r="1.8"/><path d="M12.4 10.4v4.6M10.1 12.7h4.6"/>'),
  dimension: svg('<path d="M2 11.5L11.5 2 14 4.5 4.5 14z"/><path d="M5 8.5l1.6 1.6M7.4 6l1.6 1.6M9.8 3.6l1.2 1.2"/>'),
  angle: svg('<path d="M2.5 13.5h11"/><path d="M2.5 13.5L11 4.5"/><path d="M7.5 13.5a5 5 0 0 0-1.4-3.4"/>'),
  radius: svg('<circle cx="8" cy="8" r="5.5"/><path d="M8 8l3.9-3.9"/>'),
  scissors: svg('<circle cx="4.2" cy="11.6" r="2"/><circle cx="4.2" cy="4.4" r="2"/><path d="M5.9 5.5L14 12M5.9 10.5L14 4"/>'),
  cutter: svg('<circle cx="4.2" cy="11.6" r="2"/><circle cx="4.2" cy="4.4" r="2"/><path d="M5.9 5.5L14 12M5.9 10.5L14 4"/>'),
  lock: svg('<rect x="3.5" y="7.2" width="9" height="6.3" rx="1.3" fill="currentColor" fill-opacity=".18"/><path d="M5.5 7.2V5.4a2.5 2.5 0 0 1 5 0v1.8"/><circle cx="8" cy="10.3" r="0.9" fill="currentColor" stroke="none"/>'), // (closed)
  unlock: svg('<rect x="3.5" y="7.2" width="9" height="6.3" rx="1.3"/><path d="M5.5 7.2V5.4a2.5 2.5 0 0 1 4.8-1"/>'), // (open: the shackle is up on one side)
};

Object.assign(ICONS, {
  revolve: svg('<path d="M9.5 1.5v13" stroke-dasharray="1.5 1.3" stroke-width="1.1"/><path d="M9.5 14H5M7.2 14v-3.4C3.8 9.8 2.8 6.4 3.2 2.8h6.3" fill="currentColor" fill-opacity=".22"/><path d="M11.4 3.2a5 5 0 0 1 2.6 5"/><path d="M12.2 7.4l1.8 1 .9-1.9" stroke-width="1.3"/>'), // (a profile beside its axis turned round it: the arc under it with its head is the turn, `in_427`, `in_1194`)
  clearance: svg('<path d="M2.5 4.5h11v7h-11z"/><path d="M2.5 2h11M2.5 14h11" stroke-dasharray="1.6 1.4"/>'), // (a face and its clearance, `dec_clearance_tool`)
  triangles: svg('<path d="M2.5 13.5h11L8 2.5zM5.3 8h5.4L8 13.5z"/>'), // (a triangle cut into smaller ones)
  wireframe: svg('<path d="M2.5 5.5l5.5-3 5.5 3v6l-5.5 3-5.5-3z"/><path d="M2.5 5.5L8 8.5l5.5-3M8 8.5v6" stroke-dasharray="1.6 1.4"/>'), // (a block seen through, `in_386`)
  // the brushes of Sculpt (`dec_sculpt`): a mound put on, a hollow taken out, a bumpy line made smooth, a surface made flat
  brushAdd: svg('<path d="M1.5 12.5h3c1.5 0 1.5-4 3.5-4s2 4 3.5 4h3"/><path d="M8 1.8v4.4M5.8 4h4.4"/>'),
  brushSub: svg('<path d="M1.5 8h3c1.500 0 1.5 4 3.5 4s2-4 3.5-4h3"/><path d="M5.8 3.5h4.4"/>'),
  brushSmooth: svg('<path d="M1.5 5.5l2-2 2 2 2-2 2 2 2-2 2 2" opacity=".55"/><path d="M1.5 11.5c3.5-2.5 9.5-2.5 13 0"/>'),
  brushFit: svg('<path d="M1.5 11.5C4 4.5 12 4.5 14.5 11.5"/><circle cx="4" cy="4.5" r=".8"/><circle cx="9" cy="3.5" r=".8"/><circle cx="12.5" cy="12.5" r=".8"/>'),
  brushMagic: svg('<path d="M2.5 13.5L10 6"/><path d="M11.5 2v3M10 3.5h3M13.5 8v2M12.5 9h2M5.5 3v2M4.5 4h2" opacity=".6"/>'),
  brushPolish: svg('<path d="M8 2l1.4 4.6L14 8l-4.6 1.4L8 14l-1.4-4.6L2 8l4.6-1.4z"/><path d="M12.5 2v3M11 3.5h3" opacity=".5"/>'),
  brushEdge: svg('<path d="M2 6l1.5-1.5L5 6l1.5-1.5L8 5" opacity=".5"/><path d="M8 5h6"/><path d="M2 5v8M14 5v8" opacity=".5"/>'),
  brushRebuild: svg('<path d="M2 13c4 0 4-8 9-10"/><path d="M2 3v10h12" opacity=".5"/><path d="M11 3h3"/>'),
  brushTension: svg('<path d="M8 2c2.5 3.4 4.3 5.6 4.3 7.7a4.3 4.3 0 0 1-8.6 0C3.7 7.6 5.5 5.4 8 2z"/><path d="M6 10a2 2 0 0 0 2 2" opacity=".5"/>'),
  brushForm: svg('<path d="M8 2c3.8 0 6 2.6 6 6s-2.2 6-6 6-6-2.6-6-6 2.2-6 6-6z"/><path d="M2 8c2 2.2 10 2.2 12 0" opacity=".5"/><path d="M8 2c2.6 2.4 2.6 9.6 0 12" opacity=".5"/>'),
  brushFlat: svg('<path d="M2 9.5h12"/><path d="M2 13h12" opacity=".45"/><path d="M8 1.8v4.7M6 4.6l2 2 2-2"/>'),
  brushGrab: svg('<path d="M1.5 13c2.5 0 3-6.5 6.5-6.5s4 6.5 6.5 6.5"/><path d="M8 6.5V1.8M6 3.6l2-2 2 2"/>'),
  brushInflate: svg('<circle cx="8" cy="8" r="3.2"/><path d="M8 3.2V1.2M8 12.8v2M3.2 8H1.2M12.8 8h2M4.6 4.6L3.2 3.2M11.4 4.6l1.4-1.4M4.6 11.4l-1.4 1.4M11.4 11.4l1.4 1.4"/>'),
  brushCrease: svg('<path d="M1.5 5.5c3 0 5 .8 6.5 7 1.5-6.2 3.5-7 6.5-7"/>'),
  brushPinch: svg('<path d="M1.5 12.5c3.5 0 5.5-2 6.5-8 1 6 3 8 6.5 8"/><path d="M1.5 4.5h3.5M3.4 2.9L5 4.5 3.4 6.1M14.5 4.5H11M12.6 2.9L11 4.5l1.6 1.6"/>'),
  paintbrush: svg('<path d="M14 2c-2.5.8-6 3.8-7.4 6.2l1.200 1.2C10.200 8 13.2 4.500 14 2z"/><path d="M6.2 9.2c-1.8 0-2.6 1.2-2.8 2.4-.1.9-.7 1.500-1.400 1.800 1 .8 4.6.9 5.2-1.400.3-1.200-.1-2.2-1-2.800z" fill="currentColor" fill-opacity=".25"/>'),
  molding: svg('<path d="M1.5 14.5h5.5V13c0-2.4-2.8-1.4-2.8-3.6 0-.6-.4-1-1.2-1H1.5z"/><path d="M1.5 8.4L9 2h2.4l-7.200 6.800M7 13l7.200-6.200V8.300L7 14.5M11.400 2c.2 1.2.3 1.6 1 2 .900.6 1.8 1 1.800 2.800"/>'), // (a stick of ogee molding, its end toward the eye)
  meshdetail: svg('<path d="M8 2L14.5 13.5H1.5ZM4.75 7.75H11.25L8 13.5Z"/>'), // (a triangle split in four)
  deform: svg('<path d="M2 3.5Q8 6.5 14 3.5M2 8Q8 11 14 8M2 12.5Q8 15.5 14 12.5M2 3.5v9M8 5v9M14 3.5v9"/>'), // (a lattice, bowed)
  slash: svg('<path d="M3 4h7l-6 9H3z" opacity=".45"/><path d="M14 1.8L2.5 14.5"/><path d="M11.5 7.5L13 6.5V13H6.5l1-1.2"/>'), // (a part, and the line that takes a side off it)
  // (the two of the Sculpt group: a mesh is a sheet with spikes, a smooth cage a square sheet bent like a saddle, `dec_smooth_cage`)
  detailMesh: svg('<path d="M1.5 13L3 7.2 8 3l5 4.2 1.5 5.8z"/><path d="M3 7.2L8 9l5-1.8M8 3v6M1.5 13L8 9l6.5 4"/>'), // (a shaped mound of triangles)
  cage: svg('<path d="M2 4.5Q8 8.5 14 4.5Q11.5 8.5 14 13Q8 9 2 13Q4.5 8.5 2 4.5z"/><path d="M8 6.6v4.6M3.4 8.7Q8 9.8 12.6 8.7"/>'),
  brushLine: svg('<path d="M2 13.5Q5 3 14 2.5"/><path d="M2 8.5Q4 2.5 8 2M7 14q1-7 7.5-7.5"/>'),
  spray: svg('<rect x="6.5" y="6.5" width="5" height="8" rx="1.5"/><path d="M7.5 6.5v-2h3v2M7.5 4H6"/><path d="M3.8 3.8h.01M2 2.6h.01M2 5h.01M3.6 6h.01" stroke-width="1.8"/>'), // (a spray can)
  // the paint tool's (`dec_spray_paint`): a sticker with its corner up, a net, paint drawn out, two drops run together, a dropper, an eye
  paintSticker: svg('<path d="M9.500 14H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v5.500zM9.500 14v-2.500a2 2 0 0 1 2-2H14"/>'),
  paintCage: svg('<path d="M2.500 2.500h11v11h-11zM2.500 8c4-2 7 2 11 0M8 2.500c-2 4 2 7 0 11"/>'),
  paintStretch: svg('<path d="M2 11c3 0 4-6 8-6h3M10.500 2.500L13.500 5l-3 2.500M2 14h4"/>'),
  paintBlend: svg('<circle cx="6" cy="8" r="4"/><circle cx="10" cy="8" r="4"/>'),
  paintPick: svg('<path d="M10 3.500l2.500 2.500M9 4.500l-6 6V13h2.500l6-6M9.500 3l1.500-1.500a1.800 1.800 0 0 1 2.500 2.500L12 5.500"/>'),
  paintPin: svg('<path d="M8 14.500S3.500 9.800 3.500 6.300a4.500 4.500 0 0 1 9 0C12.500 9.800 8 14.500 8 14.500z"/><circle cx="8" cy="6.300" r="1.500"/>'),
  paintNeon: svg('<path d="M8 1.500v2M8 12.500v2M1.500 8h2M12.500 8h2M3.400 3.400l1.400 1.400M11.200 11.200l1.400 1.400M12.600 3.400l-1.400 1.400M4.800 11.200l-1.400 1.400"/><circle cx="8" cy="8" r="2.500"/>'),
  paintSee: svg('<path d="M1.500 8S4 3.500 8 3.500 14.500 8 14.500 8 12 12.500 8 12.500 1.500 8 1.500 8z"/><circle cx="8" cy="8" r="2"/>'),
  sculpt: svg('<path d="M2.5 13c2-6 4-8 6-6s3 1 5-2"/><circle cx="6" cy="5" r="2.5"/>'), // (a brush circle over a shaped surface)
  connect: svg('<path d="M2.5 2.5h11v4h-4v2h-3v-2h-4z"/><path d="M2.5 9h2.5v2h6v-2h2.5v4.5h-11z"/>'), // (two halves, a tongue of one in the other)
  carve: svg('<path d="M2.5 2.5h11v11h-11z"/><path d="M5 4.5v7M8 4.5v7M11 4.5v7"/>'), // (a face with flutes cut into it)
  hollow: svg('<path d="M2.5 5.5l5.5-3 5.5 3v6l-5.5 3-5.5-3z"/><path d="M2.5 5.5L8 8.5l5.5-3M8 8.5v6"/><path d="M5.3 5.4L8 4l2.7 1.4L8 6.9z" fill="currentColor" fill-opacity=".55" stroke-width="1"/>'), // (a block with a cavity inside, `in_391`)
  split: svg('<path d="M6.5 3.5h-4v9h4z" fill="currentColor" fill-opacity=".22"/><path d="M9.5 3.5h4v9h-4z" fill="currentColor" fill-opacity=".22"/><path d="M8 1.5v13" stroke-dasharray="1.6 1.4"/>'), // (a block cut in two)
  invert: svg('<path d="M3 5.5h8.5"/><path d="M9.5 3.2L12 5.5 9.5 7.8"/><path d="M13 10.5H4.5"/><path d="M6.5 8.2L4 10.5 6.5 12.8"/>'), // (swap: the other way round, `in_393`)
  game: svg('<circle cx="8" cy="8" r="4.2"/><path d="M8 1.5v3M8 11.5v3M1.5 8h3M11.5 8h3"/><circle cx="8" cy="8" r=".9" fill="currentColor" stroke="none"/>'), // (a crosshair: flying through the model, `in_393`)
  // cross section (`in_2147`): a body with a plane through it and a knife cutting it; the half-cut body below is the bar's cut view
  // cross section: a knife through two circles, one behind the blade and one in front, the blade faint through the front one (`in_2162`, after a round of shapes `in_2156` to `in_2161`); the ids are made new for each use
  // (the white and the black typed in it are those of an SVG mask, what shows and what is hidden: they are not colours that are seen, so they are not in `shared/style.ts`, `dec_feature_dark_theme`)
  section: svg('<defs><clipPath id="K-g"><circle cx="5.2" cy="9.3" r="2.3"/></clipPath><mask id="K-k" maskUnits="userSpaceOnUse" x="-4" y="-4" width="24" height="24"><rect x="-4" y="-4" width="24" height="24" fill="#fff"/><circle cx="5.2" cy="9.3" r="3.15" fill="#000"/></mask><mask id="K-c" maskUnits="userSpaceOnUse" x="-4" y="-4" width="24" height="24"><rect x="-4" y="-4" width="24" height="24" fill="#fff"/><circle cx="5.2" cy="9.3" r="3.15" fill="#000"/><g transform="translate(8.3 7.7) rotate(45) scale(.86)"><path d="M4.2 -2Q-3.5 -2.5 -10.4 -.6Q-6.6 3.2 -2 3.2H4.2z" fill="#000"/></g></mask></defs><circle cx="8.8" cy="6.4" r="2.8" mask="url(#K-c)" stroke-width="1.3"/><g mask="url(#K-k)"><g transform="translate(8.3 7.7) rotate(45) scale(.86)"><path d="M4.2 -1.4H8.9a.9.9 0 0 1 .9.9V-.1a.9.9 0 0 1-.9.9H4.2z" stroke-width="1.3"/><path d="M4.2 -1.4Q-3.5 -1.9 -10 -.5Q-6.6 2.6 -2 2.6H4.2z" stroke-width="1.3"/></g></g><g clip-path="url(#K-g)" opacity=".22"><g transform="translate(8.3 7.7) rotate(45) scale(.86)"><path d="M4.2 -1.4H8.9a.9.9 0 0 1 .9.9V-.1a.9.9 0 0 1-.9.9H4.2z" stroke-width="1.3"/><path d="M4.2 -1.4Q-3.5 -1.9 -10 -.5Q-6.6 2.6 -2 2.6H4.2z" stroke-width="1.3"/></g></g><circle cx="5.2" cy="9.3" r="2.8" stroke-width="1.3"/>'),
  dragSelect: svg('<rect x="1.5" y="1.5" width="13" height="13" rx="2" stroke-dasharray="2 1.8"/><g transform="translate(3.6 3.4) scale(.62)"><path d="M6 9.6V3.3a1.2 1.2 0 0 1 2.4 0V8"/><path d="M8.4 7.4a1.1 1.1 0 0 1 2.2 0v.7a1.1 1.1 0 0 1 2.2.2V11a3.5 3.5 0 0 1-3.5 3.5H8.7a3 3 0 0 1-2.3-1L3.6 10.2a1.1 1.1 0 0 1 1.6-1.5L6 9.6"/></g>'), // (the pointing hand in a dashed box: Drag select, `in_2968`)
  pointer: svg('<path d="M6 9.6V3.3a1.2 1.2 0 0 1 2.4 0V8"/><path d="M8.4 7.4a1.1 1.1 0 0 1 2.2 0v.7a1.1 1.1 0 0 1 2.2.2V11a3.5 3.5 0 0 1-3.5 3.5H8.7a3 3 0 0 1-2.3-1L3.6 10.2a1.1 1.1 0 0 1 1.6-1.5L6 9.6"/>'), // (a pointing hand: the Select menu, `in_386`)
  similar: svg('<rect x="2" y="2.5" width="5" height="5" rx=".8"/><rect x="9" y="2.5" width="5" height="5" rx=".8"/><rect x="2" y="9.5" width="5" height="5" rx=".8"/><path d="M9.5 12l1.6 1.6 3.2-3.4"/>'),
  group: svg('<rect x="2" y="2" width="12" height="12" rx="1.6" stroke-dasharray="2.2 1.8"/><rect x="4.6" y="4.6" width="3" height="3"/><rect x="8.6" y="8.6" width="3" height="3"/>'),
  ungroup: svg('<rect x="2" y="2" width="3.6" height="3.6"/><rect x="10.4" y="10.4" width="3.6" height="3.6"/><path d="M7 7l2 2"/>'),
  unlink: svg('<rect x="2" y="6" width="5" height="4" rx="1"/><rect x="9" y="6" width="5" height="4" rx="1"/><path d="M7.5 3.5l1 2M8.5 12.5l-1-2"/>'),
  add: svg('<circle cx="6" cy="8" r="4.2"/><circle cx="10" cy="8" r="4.2"/>'),
  // the Boolean tools (the owner's set D, `in_2702` to `in_2704`): two circles as lines only, solid for what is kept and dashed for what is cut away. Union: the outline of both. Subtract: the left circle in front, all dashed, and the right one behind it, solid where it shows.
  // Intersect: the lens solid, the rest dashed. Parts: every piece solid. (Drawn in `prototypes/boolean-icons`, set D; copied here, not imported.)
  union: svg('<path d="M8 4.31A4.4 4.4 0 1 0 8 11.69"/><path d="M8 4.31A4.4 4.4 0 1 1 8 11.69"/>'),
  subtract: svg('<path d="M8 4.31A4.4 4.4 0 1 0 8 11.69" stroke-dasharray="1.5 1.7"/><path d="M8 4.31A4.4 4.4 0 0 1 8 11.69" stroke-dasharray="1.5 1.7"/><path d="M8 4.31A4.4 4.4 0 1 1 8 11.69"/>'),
  intersect: svg('<path d="M8 4.31A4.4 4.4 0 0 1 8 11.69"/><path d="M8 4.31A4.4 4.4 0 0 0 8 11.69"/><path d="M8 4.31A4.4 4.4 0 1 0 8 11.69" stroke-dasharray="1.5 1.7"/><path d="M8 4.31A4.4 4.4 0 1 1 8 11.69" stroke-dasharray="1.5 1.7"/>'),
  parts: svg('<path d="M8 4.31A4.4 4.4 0 1 0 8 11.69"/><path d="M8 4.31A4.4 4.4 0 0 1 8 11.69"/><path d="M8 4.31A4.4 4.4 0 1 1 8 11.69"/><path d="M8 4.31A4.4 4.4 0 0 0 8 11.69"/>'),
  edge: svg('<path d="M3 13V6.5C3 4.6 4.6 3 6.5 3H13"/><path d="M5.5 13.5L13.5 5.5"/>'),
  arc: svg('<path d="M3 12.5C3 6 8 2.5 13.5 3.5"/><circle cx="3" cy="12.5" r="1"/><circle cx="13.5" cy="3.5" r="1"/>'),
  pause: svg('<path d="M3.8 3.5h2.7v9H3.8zM9.5 3.5h2.7v9H9.5z" fill="currentColor"/>'), // (pause a motion that plays)
  play: svg('<path d="M5 3.5v9l7.5-4.5z" fill="currentColor"/>'), // (play a joint, `dec_mechanism_motion`)
  teach: svg('<path d="M1.5 6L8 3l6.5 3L8 9z"/><path d="M4 7.4V11c1 1 2.4 1.5 4 1.5s3-.5 4-1.5V7.4"/><path d="M14.5 6v4"/>'), // (a graduation cap: Teach me, `dec_mini_lessons`)
  cam: svg('<circle cx="7" cy="8" r="5"/><circle cx="7" cy="8" r="1.2"/><path d="M12 8h2.5"/>'), // (a cam: a disc turned about a point off its middle, `dec_spline_and_cams`)
  spline: svg('<path d="M2.5 11.5C5 3 7 14 9.5 7.5S12 4 13.5 4.5"/><circle cx="2.5" cy="11.5" r="1"/><circle cx="13.5" cy="4.5" r="1"/>'), // (a smooth curve through points, `dec_spline_and_cams`)
  project: svg('<path d="M4.2 2.2h4.6v4.6H4.2z" fill="currentColor" fill-opacity=".18"/><path d="M4.2 6.8v3.4M8.8 6.8v3.4" stroke-dasharray="1.2 1.2" stroke-width="1"/><path d="M1.8 13.6l2-3.4h9l1.4 3.4z"/><path d="M4.2 11.9h4.6" stroke-width="1.6"/>'), // (a body above a plane and its shadow on it, `dec_feature_project_edges`)
  text: svg('<path d="M3 4.6V2.8h10v1.8M8 2.8v10.4M6 13.2h4"/>'), // (a capital T: words as figures of a sketch, `dec_feature_text`)
  offset: svg('<rect x="1.8" y="3.2" width="12.4" height="9.6" rx="1"/><rect x="4.6" y="5.8" width="6.8" height="4.4" rx=".6"/>'),
  concentric: svg('<circle cx="8" cy="8" r="6"/><circle cx="8" cy="8" r="2.6"/>'),
  onCircle: svg('<circle cx="8" cy="8" r="5.5"/><circle cx="12.4" cy="4.6" r="1.6"/>'),
  onLine: svg('<path d="M2 12.5L14 3.5"/><circle cx="8" cy="8" r="1.7"/>'),
  tangent: svg('<circle cx="8" cy="10" r="4"/><path d="M1.5 6h13"/>'),
  rect: svg('<rect x="2.5" y="4" width="11" height="8" rx="0.6"/>'),
  circle: svg('<circle cx="8" cy="8" r="5.5"/>'),
  cylinder: svg('<ellipse cx="8" cy="3.8" rx="4.8" ry="1.9"/><path d="M3.2 3.8v8.4c0 1 2.1 1.9 4.8 1.9s4.8-.9 4.8-1.9V3.8"/>'),
  prism: svg('<path d="M5 2h6l2.5 2.3L11 6.6H5L2.5 4.3z"/><path d="M2.5 4.3v7.4L5 14h6l2.5-2.3V4.3M5 6.6V14M11 6.6V14"/>'),
  sphere: svg('<circle cx="8" cy="8" r="6"/><path d="M2 8c0 1.4 2.7 2.4 6 2.4s6-1 6-2.4"/>'),
  cone: svg('<path d="M8 1.8L3.2 12.2M8 1.8l4.8 10.4"/><ellipse cx="8" cy="12.2" rx="4.8" ry="1.9"/>'),
  pyramid: svg('<path d="M8 1.8L2.2 11.2 9 14.2l4.8-4.4z"/><path d="M8 1.8l1 12.4"/>'),
  geodesic: svg('<path d="M8 1.8l5.4 3.1v6.2L8 14.2l-5.4-3.1V4.9z"/><path d="M8 4.6l3.2 5.6H4.8zM8 1.8v2.8M11.2 10.2l2.2.9M4.8 10.2l-2.2.9"/>'),
  torus: svg('<ellipse cx="8" cy="8" rx="6.2" ry="4.4"/><ellipse cx="8" cy="7.6" rx="2.6" ry="1.4"/>'),
  polygon: svg('<path d="M8 2.2l5.2 3.8-2 6.2H4.8l-2-6.2z"/>'), // (a regular polygon, `dec_polygon_tool`)
  rack: svg('<path d="M1.5 12.5h13M1.5 12.5V8.5M14.5 12.5V8.5M1.5 8.5h1.6l.8-3.5h1.8l.8 3.5h1.2l.8-3.5h1.8l.8 3.5h1.2l.8-3.5h1.8l.8 3.5h.4"/>'), // (a bar with straight-sided teeth: the rack, `in_579`)
  txtGT2: `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><text x="8" y="11.3" font-size="7" font-weight="800" text-anchor="middle" fill="currentColor" font-family="${FONT}">GT2</text></svg>`, // (the pulley's type written in its icon, `in_709`)
  txtGT3: `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><text x="8" y="11.3" font-size="7" font-weight="800" text-anchor="middle" fill="currentColor" font-family="${FONT}">GT3</text></svg>`, // (the pulley's type written in its icon, `in_709`)
  txt5M: `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><text x="8" y="11.6" font-size="7.8" font-weight="800" text-anchor="middle" fill="currentColor" font-family="${FONT}">5M</text></svg>`, // (the pulley's type written in its icon, `in_709`)
  txt8M: `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><text x="8" y="11.6" font-size="7.8" font-weight="800" text-anchor="middle" fill="currentColor" font-family="${FONT}">8M</text></svg>`, // (the pulley's type written in its icon, `in_709`)
  gear: svg('<path d="M12.71 7.06L14.57 7.42L14.57 8.58L12.71 8.94L11.99 10.67L13.06 12.24L12.24 13.06L10.67 11.99L8.94 12.71L8.58 14.57L7.42 14.57L7.06 12.71L5.33 11.99L3.76 13.06L2.94 12.24L4.01 10.67L3.29 8.94L1.43 8.58L1.43 7.42L3.29 7.06L4.01 5.33L2.94 3.76L3.76 2.94L5.33 4.01L7.06 3.29L7.42 1.43L8.58 1.43L8.94 3.29L10.67 4.01L12.24 2.94L13.06 3.76L11.99 5.33z M6 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0z"/>'), // (a toothed wheel with its bore: the gear tool, `dec_gear_tool`; drawn by a script from a trapezoid tooth, `in_691`)
  helical: svg('<path d="M3 13.5C3 11.6 13 11.6 13 9.6C13 7.6 3 7.6 3 5.6C3 4.2 7 3.2 10.5 3.2 M8.6 1.2L11 3.2L8.6 5.2"/>'),
  bevelgear: svg('<ellipse cx="8" cy="12.2" rx="6" ry="2.1"/><path d="M2 12.2L5.6 4.2M14 12.2L10.4 4.2"/><ellipse cx="8" cy="4.2" rx="2.4" ry="0.9"/><path d="M4 13.9L5.7 6M6.6 14.3L7 5.3M9.4 14.3L9 5.3M12 13.9L10.3 6"/>'),
  spiralbevel: svg('<ellipse cx="8" cy="12.2" rx="6" ry="2.1"/><path d="M2 12.2L5.6 4.2M14 12.2L10.4 4.2"/><ellipse cx="8" cy="4.2" rx="2.4" ry="0.9"/><path d="M3.8 13.5C5.4 11 5.6 8.2 5.8 5.8M6.5 14.2C7.8 11.4 7.8 8.2 7.4 5.3M9.5 14.2C10.2 11.4 9.4 8.2 8.8 5.2M12.3 13.5C12 11 10.8 8.2 10.2 5.7"/>'),
  hypoidbevel: svg('<ellipse cx="8" cy="12.2" rx="6" ry="2.1"/><path d="M2 12.2L5.6 4.2M14 12.2L10.4 4.2"/><ellipse cx="8" cy="4.2" rx="2.4" ry="0.9"/><path d="M3.8 13.5C5.4 11 5.6 8.2 5.8 5.8M6.5 14.2C7.8 11.4 7.8 8.2 7.4 5.3M9.5 14.2C10.2 11.4 9.4 8.2 8.8 5.2M12.3 13.5C12 11 10.8 8.2 10.2 5.7"/><path d="M1 8.6h14" stroke-dasharray="1.2 1.2"/><path d="M13.4 6.6v4M12.2 7.8l1.2-1.2 1.2 1.2" />'),
  facegear: svg('<ellipse cx="8" cy="11" rx="6" ry="2.4"/><path d="M2 11v1.5c0 1.3 2.7 2.4 6 2.4s6-1.1 6-2.4V11"/><path d="M4.5 9.6V8M6.5 9V7.5M8.5 8.9V7.4M10.5 9V7.5M12 9.6V8"/><circle cx="8" cy="3.6" r="2"/><path d="M8 5.6v1.6"/>'),
  crowngear: svg('<ellipse cx="8" cy="10.5" rx="6" ry="2.6"/><path d="M2 10.5v1.7c0 1.4 2.7 2.6 6 2.6s6-1.2 6-2.6v-1.7"/><path d="M4.2 9.4V7.6M6.4 8.9V6.8M8.6 8.8V6.6M10.8 9V7M12.4 9.4V7.8" /><path d="M3.8 7.6h1M6 6.8h1M8.2 6.6h1M10.4 7h1M12 7.8h1"/>'),
  worm: svg('<path d="M1.5 8h1.2M13.3 8h1.2 M2.7 5.2l1.5-1.5 1.5 1.5 1.5-1.5 1.5 1.5 1.5-1.5 1.5 1.5 M2.7 10.8l1.5 1.5 1.5-1.5 1.5 1.5 1.5-1.5 1.5 1.5 1.5-1.5 M2.7 5.2v5.6M13.3 5.2v5.6"/>'),
  wormwheel: svg('<path d="M11.9 5.11L13.37 5.46L13.37 6.54L11.9 6.89L11.13 8.49L11.78 9.86L10.92 10.54L9.74 9.6L8 10L7.34 11.36L6.27 11.12L6.26 9.6L4.87 8.49L3.4 8.82L2.92 7.84L4.1 6.89L4.1 5.11L2.92 4.16L3.4 3.18L4.87 3.51L6.26 2.4L6.27 0.88L7.34 0.64L8 2L9.74 2.4L10.92 1.46L11.78 2.14L11.13 3.51z M6.7 6a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0z M2 14.2h12 M4.5 12.6v3.2 M8 12.6v3.2 M11.5 12.6v3.2"/>'),
  ringgear: svg('<path d="M1.2 8a6.8 6.8 0 1 0 13.6 0a6.8 6.8 0 1 0 -13.6 0z M11.19 7.15L12.87 7.48L12.87 8.52L11.19 8.85L10.33 10.33L10.89 11.96L9.99 12.48L8.85 11.19L7.15 11.19L6.01 12.48L5.11 11.96L5.67 10.33L4.81 8.85L3.13 8.52L3.13 7.48L4.81 7.15L5.67 5.67L5.11 4.04L6.01 3.52L7.15 4.81L8.85 4.81L9.99 3.52L10.89 4.04L10.33 5.67z"/>'),
  pulley: svg('<path d="M1 8a4.6 4.6 0 1 0 9.2 0a4.6 4.6 0 1 0 -9.2 0z M4.1 8a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0 -3 0z M6.66 9.06L8.64 11.04M4.54 9.06L2.56 11.04M4.54 6.94L2.56 4.96M6.66 6.94L8.64 4.96 M5.6 3.4H12.8 M5.6 12.6H12.8"/>'),
    sprocketgroup: svg('<path d="M12.76 6.45L14.8 8L12.76 9.55L12.64 9.87L13.21 12.37L10.65 12.24L10.35 12.41L9.18 14.7L7.3 12.95L6.96 12.89L4.6 13.89L4.28 11.35L4.06 11.08L1.61 10.33L3 8.17L3 7.83L1.61 5.67L4.06 4.92L4.28 4.65L4.6 2.11L6.96 3.11L7.3 3.05L9.18 1.3L10.35 3.59L10.65 3.76L13.21 3.63L12.64 6.13z M6.2 8a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0z"/>'),
  sprocket: svg(`<text x="8" y="10.4" font-size="5.4" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">ANSI</text>`),
  clockgear: svg('<path d="M13.14 7.19L14.78 7.52L14.78 8.48L13.14 8.81L12.63 10.36L13.77 11.6L13.21 12.38L11.68 11.68L10.36 12.63L10.55 14.3L9.64 14.6L8.81 13.14L7.19 13.14L6.36 14.6L5.45 14.3L5.64 12.63L4.32 11.68L2.79 12.38L2.23 11.6L3.37 10.36L2.86 8.81L1.22 8.48L1.22 7.52L2.86 7.19L3.37 5.64L2.23 4.4L2.79 3.62L4.32 4.32L5.64 3.37L5.45 1.7L6.36 1.4L7.19 2.86L8.81 2.86L9.64 1.4L10.55 1.7L10.36 3.37L11.68 4.32L13.21 3.62L13.77 4.4L12.63 5.64z M8 8V4.8 M8 8l2.4 1.4"/>'),
  clockring: svg('<path d="M1.2 8a6.8 6.8 0 1 0 13.6 0a6.8 6.8 0 1 0 -13.6 0z M12.4 8A1.5 1.5 0 0 1 10.2 11.81A1.5 1.5 0 0 1 5.8 11.81A1.5 1.5 0 0 1 3.6 8A1.5 1.5 0 0 1 5.8 4.19A1.5 1.5 0 0 1 10.2 4.19A1.5 1.5 0 0 1 12.4 8z"/>'),
  meshgear: svg('<path d="M7.8 9.85L9.07 10.12L9.07 11.08L7.8 11.35L7.05 12.65L7.45 13.89L6.62 14.37L5.75 13.4L4.25 13.4L3.38 14.37L2.55 13.89L2.95 12.65L2.2 11.35L0.93 11.08L0.93 10.12L2.2 9.85L2.95 8.55L2.55 7.31L3.38 6.83L4.25 7.8L5.75 7.8L6.62 6.83L7.45 7.31L7.05 8.55z M14.12 5.88L15.1 6.73L14.64 7.57L13.4 7.2L12.12 7.98L11.88 9.26L10.91 9.28L10.62 8.02L9.3 7.3L8.07 7.73L7.57 6.91L8.52 6.02L8.48 4.52L7.5 3.67L7.96 2.83L9.2 3.2L10.48 2.42L10.72 1.14L11.69 1.12L11.98 2.38L13.3 3.1L14.53 2.67L15.03 3.49L14.08 4.38z"/>'),
  // the assembly aids of the ring's Move group (`dec_feature_assembly_aids`)
  isolate: svg('<rect x="5" y="5" width="6" height="6" rx=".8" fill="currentColor" fill-opacity=".25"/><path d="M1.5 4V1.5H4M12 1.5h2.5V4M14.5 12v2.5H12M4 14.5H1.5V12" stroke-dasharray="1.4 1.4"/>'), // (one body kept, the rest of the view empty)
  explode: svg('<rect x="5.6" y="5.6" width="4.8" height="4.8" rx=".6"/><path d="M8 4.2V1.2M6.8 2.4L8 1.2l1.2 1.2M8 11.8v3M6.8 13.6L8 14.8l1.2-1.2M4.2 8h-3M2.4 6.8L1.2 8l1.2 1.2M11.8 8h3M13.6 6.8L14.8 8l-1.2 1.2"/>'), // (a part with arrows away from it on every side)
  insertfile: svg('<path d="M3.5 1.5h5l3 3v3.2M8.5 1.5v3h3"/><path d="M3.5 1.5v13h4.2"/><path d="M11.6 9.6v5M9.1 12.1h5"/>'), // (a file and a plus)
  screwin: svg('<path d="M1.5 9.5h4.3v5M14.5 9.5h-4.3v5"/><path d="M5.2 2h5.6l-1.6 1.8H6.8z" fill="currentColor" fill-opacity=".18"/><path d="M6.8 3.8v6.4L8 11.4l1.2-1.2V3.8"/><path d="M6.8 5.8h2.4M6.8 7.8h2.4" stroke-width="1"/>'), // (a screw going down into a hole in a face)
  glue: svg('<path d="M2 3v10M14 3v10"/><path d="M4.6 8h5.6M8.4 6l2.2 2-2.2 2"/>'),
  gearbox: svg('<rect x="1.4" y="2" width="13.2" height="12" rx="1.4"/><path stroke-width="1" d="M7.70 9.00L8.46 9.48L8.26 10.19L7.36 10.20L7.03 10.63L7.22 11.51L6.59 11.86L5.94 11.24L5.40 11.30L4.92 12.06L4.21 11.86L4.20 10.96L3.77 10.63L2.89 10.82L2.54 10.19L3.16 9.54L3.10 9.00L2.34 8.52L2.54 7.81L3.44 7.80L3.77 7.37L3.58 6.49L4.21 6.14L4.86 6.76L5.40 6.70L5.88 5.94L6.59 6.14L6.60 7.04L7.03 7.37L7.91 7.18L8.26 7.81L7.64 8.46zM6.2 9a.8.8 0 1 0 -1.6 0a.8.8 0 1 0 1.6 0z"/><path stroke-width="1" d="M12.42 7.56L12.87 8.27L12.37 8.91L11.57 8.63L11.02 8.85L10.64 9.60L9.83 9.48L9.67 8.66L9.21 8.29L8.37 8.33L8.06 7.58L8.70 7.03L8.78 6.44L8.33 5.73L8.83 5.09L9.63 5.37L10.18 5.15L10.56 4.40L11.37 4.52L11.53 5.34L11.99 5.71L12.83 5.67L13.14 6.42L12.50 6.97zM11.299999999999999 7a.7.7 0 1 0 -1.4 0a.7.7 0 1 0 1.4 0z"/>'), // (gears in a box, `in_2124`)
  // the Geneva plate model: a wheel with four slots and its hole (`in_1193`)
  genevaplate: svg('<path d="M14.39 6.8A6.5 6.5 0 0 0 9.2 1.61L9.2 4.6L6.8 4.6L6.8 1.61A6.5 6.5 0 0 0 1.61 6.8L4.6 6.8L4.6 9.2L1.61 9.2A6.5 6.5 0 0 0 6.8 14.39L6.8 11.4L9.2 11.4L9.2 14.39A6.5 6.5 0 0 0 14.39 9.2L11.4 9.2L11.4 6.8L14.39 6.8z"/><circle cx="8" cy="8" r="1" stroke-width="1.2"/>'),
  bearing: svg('<ellipse cx="8" cy="6" rx="6.5" ry="3.2"/><ellipse cx="8" cy="6" rx="2.9" ry="1.3"/><path d="M1.5 6v3.4a6.5 3.2 0 0 0 13 0V6"/><path d="M5.1 6v3.2a2.9 1.3 0 0 0 5.8 0V6" stroke-width="1.1"/><circle cx="8" cy="8.7" r="1.6" fill="currentColor" stroke="none" opacity=".9"/>'), // (a thick ring with a cut-away, `in_2124`)
  wheel: svg('<circle cx="8" cy="8" r="6.4"/><circle cx="8" cy="8" r="1.6"/><path d="M8 1.6V6.4 M8 9.6v4.8 M1.6 8h4.8 M9.6 8h4.8"/>'),
  keyhole: svg('<circle cx="8" cy="8" r="6.4"/><path d="M5.6 8a2.4 2.4 0 1 0 4.8 0 2.4 2.4 0 0 0-4.8 0M7 5.8V4.2h2v1.6"/>'),
  keyshaft: svg('<path d="M6.8 4.74V1.8h2.4v2.94A4.5 4.5 0 1 1 6.8 4.74z" fill="currentColor" fill-opacity=".2"/>'),
  wheelcut: svg('<circle cx="8" cy="8" r="6.4"/><circle cx="8" cy="8" r="1.6"/><path d="M8 2.8l1.6 3.2M13 8l-3.2 1.6M8 13.2L6.4 10M3 8l3.2-1.6" stroke-dasharray="1.6 1.4"/>'),
  rod: svg('<path d="M2.5 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0z M11 8a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0 -2.4 0z M6.4 7h4.6 M6.4 9h4.6"/>'),
  piston: svg('<path d="M4 2.4h8v9H4z M4 5h8 M4 6.8h8 M4 8.6h8 M6.6 9.6a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0z"/>'),
  engine: svg('<circle cx="8" cy="10.4" r="4.2"/><circle cx="8" cy="10.4" r="1.5"/><path d="M3.5 2.2h9M3.5 3.8h9M3.5 5.4h9"/>'), // (a round block with its bore, and the stack of plates over it, `in_2123`)
  differential: svg('<path d="M1.2 8a6.8 6.8 0 1 0 13.6 0a6.8 6.8 0 1 0 -13.6 0z M8 1.4v13.2 M1.4 8h13.2 M9.5 8a1.5 1.5 0 1 0 -3 0a1.5 1.5 0 1 0 3 0z"/>'),
  cycloidal: svg('<circle cx="14.7" cy="8" r=".7" fill="currentColor" stroke="none"/><circle cx="13.42" cy="11.94" r=".7" fill="currentColor" stroke="none"/><circle cx="10.07" cy="14.37" r=".7" fill="currentColor" stroke="none"/><circle cx="5.93" cy="14.37" r=".7" fill="currentColor" stroke="none"/><circle cx="2.58" cy="11.94" r=".7" fill="currentColor" stroke="none"/><circle cx="1.3" cy="8" r=".7" fill="currentColor" stroke="none"/><circle cx="2.58" cy="4.06" r=".7" fill="currentColor" stroke="none"/><circle cx="5.93" cy="1.63" r=".7" fill="currentColor" stroke="none"/><circle cx="10.07" cy="1.63" r=".7" fill="currentColor" stroke="none"/><circle cx="13.42" cy="4.06" r=".7" fill="currentColor" stroke="none"/><path d="M13.2 8L13.14 8.3L12.98 8.59L12.76 8.85L12.55 9.08L12.39 9.32L12.31 9.58L12.3 9.87L12.31 10.2L12.3 10.54L12.21 10.85L12.03 11.1L11.76 11.26L11.44 11.35L11.11 11.4L10.81 11.45L10.55 11.55L10.34 11.72L10.14 11.96L9.93 12.22L9.69 12.45L9.42 12.6L9.11 12.64L8.8 12.56L8.5 12.4L8.22 12.22L7.96 12.09L7.7 12.03L7.42 12.05L7.1 12.11L6.77 12.17L6.44 12.17L6.15 12.07L5.92 11.87L5.75 11.58L5.64 11.26L5.54 10.96L5.41 10.71L5.23 10.51L4.98 10.35L4.69 10.2L4.4 10.02L4.18 9.79L4.05 9.51L4.05 9.19L4.13 8.87L4.25 8.56L4.36 8.27L4.4 8L4.36 7.73L4.25 7.44L4.13 7.13L4.05 6.81L4.05 6.49L4.18 6.21L4.4 5.98L4.69 5.8L4.98 5.65L5.23 5.49L5.41 5.29L5.54 5.04L5.64 4.74L5.75 4.42L5.92 4.13L6.15 3.93L6.44 3.83L6.77 3.83L7.1 3.89L7.42 3.95L7.7 3.97L7.96 3.91L8.22 3.78L8.5 3.6L8.8 3.44L9.11 3.36L9.42 3.4L9.69 3.55L9.93 3.78L10.14 4.04L10.34 4.28L10.55 4.45L10.81 4.55L11.11 4.6L11.44 4.65L11.76 4.74L12.03 4.9L12.21 5.15L12.3 5.46L12.31 5.8L12.3 6.13L12.31 6.42L12.39 6.68L12.55 6.92L12.76 7.15L12.98 7.41L13.14 7.7z" stroke-width="1.2"/><circle cx="8.5" cy="8" r="1.7" stroke-width="1.1"/><circle cx="8" cy="8" r=".6" fill="currentColor" stroke="none"/>'),
  planetary: svg('<path d="M11.50 8.00L10.39 8.99L10.47 10.47L8.99 10.39L8.00 11.50L7.01 10.39L5.53 10.47L5.61 8.99L4.50 8.00L5.61 7.01L5.53 5.53L7.01 5.61L8.00 4.50L8.99 5.61L10.47 5.53L10.39 7.01z" stroke-width="1.2"/><path d="M10.30 2.50L9.47 3.35L9.15 4.49L8.00 4.20L6.85 4.49L6.53 3.35L5.70 2.50L6.53 1.65L6.85 0.51L8.00 0.80L9.15 0.51L9.47 1.65z" stroke-width="1.2"/><path d="M14.82 11.85L13.69 12.20L12.85 13.05L11.98 12.24L10.84 11.95L11.10 10.79L10.78 9.65L11.91 9.30L12.75 8.45L13.62 9.26L14.76 9.55L14.50 10.71z" stroke-width="1.2"/><path d="M5.45 11.21L4.48 11.88L3.93 12.93L2.86 12.42L1.68 12.47L1.59 11.29L0.95 10.29L1.92 9.62L2.47 8.57L3.54 9.08L4.72 9.03L4.81 10.21z" stroke-width="1.2"/>'),
  meshring: svg('<path d="M1.1 8a6.9 6.9 0 1 0 13.8 0a6.9 6.9 0 1 0 -13.8 0z M8.53 8.63L9.68 8.81L9.68 9.59L8.53 9.77L7.96 10.76L8.37 11.84L7.7 12.23L6.97 11.33L5.83 11.33L5.1 12.23L4.43 11.84L4.84 10.76L4.27 9.77L3.12 9.59L3.12 8.81L4.27 8.63L4.84 7.64L4.43 6.56L5.1 6.17L5.83 7.07L6.97 7.07L7.7 6.17L8.37 6.56L7.96 7.64z"/>'),
  meshrack: svg('<path d="M10.92 4.53L12.18 4.78L12.18 5.62L10.92 5.87L10.35 7.07L10.94 8.2L10.27 8.73L9.3 7.9L8 8.2L7.48 9.37L6.66 9.18L6.7 7.9L5.65 7.07L4.42 7.39L4.05 6.63L5.08 5.87L5.08 4.53L4.05 3.77L4.42 3.01L5.65 3.33L6.7 2.5L6.66 1.22L7.48 1.03L8 2.2L9.3 2.5L10.27 1.67L10.94 2.2L10.35 3.33z M1.5 14.8h13 M1.5 14.8l.9-3h2.2l.9 3 M6.5 14.8l.9-3h2.2l.9 3 M11.5 14.8l.9-3h1.6"/>'),
  line: svg('<path d="M3 13L13 3"/><circle cx="3" cy="13" r="1" /><circle cx="13" cy="3" r="1"/>'),
  offsetplane: svg('<path d="M2.5 13L8 10.6l5.5 2.4L8 15.4z"/><path d="M2.5 7.5L8 5.1l5.5 2.4L8 9.9z"/><path d="M8 4V1.5"/>'), // (two planes, one over the other, and a short arrow: a plane at a distance)
  pushpull: svg('<path d="M2.5 11.5L8 8.7l5.5 2.8L8 14.3z"/><path d="M8 7V2"/><path d="M5.6 4.4L8 2l2.4 2.4"/>'), // (a face and one arrow up from it: simple, `in_538`)
  move: svg('<path d="M8 2v12M2 8h12"/><path d="M6 4l2-2 2 2M6 12l2 2 2-2M4 6L2 8l2 2M12 6l2 2-2 2"/>'),
  rotate: svg('<path d="M13 8a5 5 0 11-1.6-3.7"/><path d="M13.2 2.4v3h-3"/>'),
  scale: svg('<rect x="2.5" y="2.5" width="11" height="11" rx=".8"/><rect x="2.5" y="9" width="4.5" height="4.5" rx=".6" fill="currentColor" fill-opacity=".22"/><path d="M10.2 4.6v3.8M8.3 6.5h3.8"/>'),
  paste: svg('<rect x="3" y="3.2" width="10" height="11" rx="1.2"/><path d="M6 3.2V2.4a.9.9 0 01.9-.9h2.2a.9.9 0 01.9.9v.8"/><path d="M5.6 8h4.8M5.6 10.6h4.8"/>'), // (a clipboard, `in_538`)
  selbodies: svg('<rect x="2" y="6" width="7" height="7" rx=".8"/><rect x="8" y="2.5" width="6" height="6" rx=".8"/>'), // (blocks: all the bodies, `in_538`)
  copy: svg('<rect x="5.5" y="5.5" width="8" height="8" rx="1"/><path d="M10.5 3.5v-.5a1 1 0 00-1-1h-6a1 1 0 00-1 1v6a1 1 0 001 1h.5"/>'),
  linear: svg('<rect x="1.5" y="5.5" width="3.6" height="5" rx="0.5"/><rect x="6.2" y="5.5" width="3.6" height="5" rx="0.5"/><rect x="10.9" y="5.5" width="3.6" height="5" rx="0.5"/>'),
  circular: svg('<circle cx="8" cy="2.8" r="1.6"/><circle cx="13.2" cy="8" r="1.6"/><circle cx="8" cy="13.2" r="1.6"/><circle cx="2.8" cy="8" r="1.6"/>'),
  // suppress a step (`dec_feature_history_rows`, `in_2704`): a circle with a bar across it, "switched off" (not the bin: nothing is thrown away)
  suppress: svg('<circle cx="8" cy="8" r="5.5"/><path d="M4.1 11.9l7.8-7.8"/>'),
  trash: svg('<path d="M3 4.5h10"/><path d="M6 4.5V3h4v1.5"/><path d="M4.5 4.5l.6 8.5h5.8l.6-8.5"/><path d="M7 7v4M9 7v4"/>'),
  sketch: svg('<path d="M2.5 13.5l.8-3L11 2.8a1.4 1.4 0 012 2L5.5 12.7z"/><path d="M9.8 4l2.2 2.2"/>'),
  constraint: svg('<rect x="3.5" y="7.2" width="9" height="6.3" rx="1.3" fill="currentColor" fill-opacity=".18"/><path d="M5.5 7.2V5.4a2.5 2.5 0 0 1 5 0v1.8"/><circle cx="8" cy="10.3" r="0.9" fill="currentColor" stroke="none"/>'), // (just a lock, `in_386`)
  body: svg('<path d="M8 1.8l5.5 3v6.4l-5.5 3-5.5-3V4.8z"/><path d="M2.5 4.8L8 8l5.5-3.2"/><path d="M8 8v6.2"/>'),
  undo: svg('<path d="M3.5 6.5h5.8a3.2 3.2 0 010 6.4H5.5"/><path d="M6 3.5L3 6.5l3 3"/>'),
  redo: svg('<path d="M12.5 6.5H6.7a3.2 3.2 0 000 6.4h3.8"/><path d="M10 3.5l3 3-3 3"/>'),
  fingerdrag: svg('<path d="M6.4 8.6V3.3a1.1 1.1 0 012.2 0v4.1"/><path d="M8.6 7.4V6.6a1.1 1.1 0 012.2 0v1.2"/><path d="M10.8 7.8a1.1 1.1 0 012.2 0v2.4a4 4 0 01-4 4H8a3.2 3.2 0 01-2.6-1.3L3.2 9.9a1.1 1.1 0 011.8-1.2l1.4 1.5"/><path d="M1.6 3.3l1.3-1.2M1.6 3.3l1.3 1.2M1.6 3.3h3.2M14.4 3.3l-1.3-1.2M14.4 3.3l-1.3 1.2M14.4 3.3h-3.2"/>'),
  search: svg('<circle cx="7" cy="7" r="4.5"/><path d="M10.4 10.4L14 14"/>'), // (a looking glass: the search of the settings page)
  plus: svg('<path d="M8 3v10M3 8h10"/>'),
  minus: svg('<path d="M3 8h10"/>'),
  check: svg('<path d="M3 8.5l3.2 3.2L13 4.5"/>'),
  collapse: svg('<path d="M3 5.5l5 5 5-5"/>'), // (a down angle: put the keypad away, `in_3001`)
  // paint (`in_2748`): a paint roller, for a sheet's look (its text, lines, paper and title block)
  // the ⋯ list's own rows (`in_2759`)
  save: svg('<path d="M3 2.5h8.2l2.3 2.3V13a.5.5 0 0 1-.5.5H3a.5.5 0 0 1-.5-.5V3a.5.5 0 0 1 .5-.5z"/><path d="M5 2.5v3.3h5V2.5"/><path d="M5 13.5V9.5h6v4"/>'),
  open: svg('<path d="M2 4.5a1 1 0 0 1 1-1h3l1.5 1.5H13a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z"/>'),
  settings: svg('<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/><circle cx="10.5" cy="4.5" r="1.4" fill="currentColor"/><circle cx="5.5" cy="8" r="1.4" fill="currentColor"/><circle cx="9" cy="11.5" r="1.4" fill="currentColor"/>'),
  cog: svg('<path d="M12.88 6.93L14.55 7.17L14.55 8.83L12.88 9.07L12.21 10.70L13.22 12.05L12.05 13.22L10.70 12.21L9.07 12.88L8.83 14.55L7.17 14.55L6.93 12.88L5.30 12.21L3.95 13.22L2.78 12.05L3.79 10.70L3.12 9.07L1.45 8.83L1.45 7.17L3.12 6.93L3.79 5.30L2.78 3.95L3.95 2.78L5.30 3.79L6.93 3.12L7.17 1.45L8.83 1.45L9.07 3.12L10.70 3.79L12.05 2.78L13.22 3.95L12.21 5.30z"/><circle cx="8" cy="8" r="2.2"/>'),
  translate: svg('<path d="M1.8 4h6.4M5 2.6V4M3 4c.5 2.6 2 4.4 4.4 5.6M7.2 4c-.6 2.8-2.4 4.8-5 5.8"/><path d="M8.6 14l2.6-7 2.6 7M9.5 11.8h3.4"/>'),
  speak: svg('<path d="M2 6.2h2.5L8 3.2v9.6L4.5 9.8H2z"/><path d="M10.4 5.6a3.4 3.4 0 0 1 0 4.8M12.4 3.8a6 6 0 0 1 0 8.4"/>'),
  person: svg('<circle cx="8" cy="5.3" r="2.6"/><path d="M2.8 13.6c.5-2.8 2.5-4.2 5.2-4.2s4.7 1.4 5.2 4.2"/>'),
  keyboard: svg('<rect x="1.4" y="3.8" width="13.2" height="8.4" rx="1.5"/><path d="M4.2 6.6h.1M6.8 6.6h.1M9.4 6.6h.1M12 6.6h.1M4.2 9.4h.1M12 9.4h.1M6.4 9.4h3.2"/>'),
  database: svg('<ellipse cx="8" cy="4" rx="5" ry="2"/><path d="M3 4v4c0 1.1 2.2 2 5 2s5-.9 5-2V4M3 8v4c0 1.1 2.2 2 5 2s5-.9 5-2V8"/>'),
  mouse: svg('<rect x="4.4" y="1.6" width="7.2" height="12.8" rx="3.6"/><path d="M8 1.8v4.4"/>'),
  gauge: svg('<path d="M2.4 12a5.8 5.8 0 1 1 11.2 0"/><path d="M8 11.6l2.7-3.8"/><circle cx="8" cy="11.6" r=".8" fill="currentColor"/>'),
  bars: svg('<path d="M3.5 13V8.4M8 13V3M12.5 13V6"/>'),
  help: svg('<circle cx="8" cy="8" r="6"/><path d="M6.2 6.4a1.9 1.9 0 1 1 2.8 1.6c-.7.4-1 .8-1 1.5"/><circle cx="8" cy="11.7" r=".7" fill="currentColor"/>'),
  // support and the tutorial (`in_2851`): a speech bubble for the help window and the messages of the people who answer; a graduation cap for the tutorial
  chat: svg('<path d="M2.5 3.5h11a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H8l-3.2 2.6V11.5H2.5a1 1 0 0 1-1-1v-6a1 1 0 0 1 1-1z"/><path d="M5 6.6h6M5 8.8h3.6"/>'),
  fullscreenExit: svg('<path d="M6 2.5V6H2.5M13.5 6H10V2.5M10 13.5V10h3.5M2.5 10H6v3.5"/>'),
  chevronUp: svg('<path d="M4 10l4-4 4 4"/>'),
  chevronDown: svg('<path d="M4 6l4 4 4-4"/>'),
  fullscreen: svg('<path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10"/>'),
  gradcap: svg('<path d="M8 3L1.5 6.2 8 9.4l6.5-3.2z"/><path d="M4 7.6v3c0 1 1.8 2 4 2s4-1 4-2v-3"/><path d="M14.5 6.2v4"/>'),
  warn: svg('<path d="M8 2.5v7.2"/><circle cx="8" cy="12.7" r="1.1" fill="currentColor"/>'),
  palette: svg('<path d="M8 2C4.4 2 2 4.6 2 7.6c0 3.2 2.6 5.6 5.6 5.6 1 0 1.5-.6 1.5-1.3 0-.9-.8-1.1-.8-1.9 0-.7.6-1.2 1.3-1.2h1.7c1.6 0 2.7-1 2.7-2.6C14 3.6 11.5 2 8 2z"/><circle cx="5" cy="7" r=".6"/><circle cx="7.3" cy="4.6" r=".6"/><circle cx="10.4" cy="5" r=".6"/>'),
  glassTint: svg(`<path d="M4 2.5h8l-.9 6.3a3.1 3.1 0 0 1-6.2 0z"/><path d="M8 11.9v2.1M5.6 14h4.8M4.6 5.4h6.8"/><circle cx="8" cy="7.6" r="1.6" fill="${BODY_SWATCH.orange}" stroke="none"/>`),
  cube: svg('<path d="M8 1.8l5.4 3.1v6.2L8 14.2l-5.4-3.1V4.9z"/><path d="M2.6 4.9L8 8l5.4-3.1M8 8v6.2"/>'),
  glass: svg('<path d="M4 2.5h8l-.9 6.3a3.1 3.1 0 0 1-6.2 0z"/><path d="M8 11.9v2.1M5.6 14h4.8M4.6 5.4h6.8"/>'),
  paint: svg('<rect x="2.5" y="2.2" width="9.5" height="3.8" rx="1"/><path d="M12 4.1h1.7v3.5H8.6v2"/><rect x="7.2" y="9.6" width="2.8" height="4.4" rx=".8"/>'),
  back: svg('<path d="M13 8H3.5M7.5 3.8L3.3 8l4.2 4.2"/>'),
  cross: svg('<path d="M3.5 3.5l9 9M12.5 3.5l-9 9"/>'),
  // the mates between faces and axes of two bodies (`in_338`): what each one does, drawn as the faces or axes it joins; not the measure stick
  cutBoth: svg('<path d="M8 1.6v12.8" stroke-dasharray="2.4 1.6"/><path d="M4.6 5L8 1.6 11.4 5M4.6 11L8 14.4 11.4 11"/><rect x="5" y="6.6" width="6" height="2.8" rx="1"/>'), // (a cut that goes through both ways from its plane, `in_1348`)
  "mate:horizontal": svg('<path d="M2 8h12"/>'), // (a face made level or upright: the sketch's own two, `in_2046`; they had none and showed the measuring stick)
  "mate:vertical": svg('<path d="M8 2v12"/>'),
  "mate:flush": svg('<rect x="3" y="2.2" width="10" height="5.3" rx=".8"/><rect x="3" y="8.5" width="10" height="5.3" rx=".8"/><path d="M1.4 8h13.2" stroke-width="1.9"/>'),
  "mate:coaxial": svg('<circle cx="8" cy="8" r="5"/><circle cx="8" cy="8" r="2"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2"/>'),
  "mate:parallel": svg('<path d="M2.5 6.2l3.2-3h8l-3.2 3z"/><path d="M2.5 12.7l3.2-3h8l-3.2 3z"/>'),
  "mate:perpendicular": svg('<path d="M2.5 13.5h11l-2.4-3h-11z"/><path d="M2.5 13.5V2.5h3.2v8.2"/>'),
  "mate:angle": svg('<path d="M2 13.5h12"/><path d="M2 13.5L11.8 4.6"/><path d="M12.4 3.8l1.6 1.8"/><path d="M7.4 13.5a5.2 5.2 0 0 0-1.6-3.6"/>'),
  "mate:parallelAxes": svg('<path d="M5 14.5L7.6 1.5" stroke-dasharray="2.4 1.6"/><path d="M10.4 14.5L13 1.5" stroke-dasharray="2.4 1.6"/>'),
  "mate:perpendicularAxes": svg('<path d="M3 2v11.5" stroke-dasharray="2.4 1.6"/><path d="M3 13.5h11" stroke-dasharray="2.4 1.6"/><path d="M3 10h3.5v3.5"/>'),
  "mate:angleAxes": svg('<path d="M2.5 13.5h11" stroke-dasharray="2.4 1.6"/><path d="M2.5 13.5L11.5 4.5" stroke-dasharray="2.4 1.6"/><path d="M7.5 13.5a5 5 0 0 0-1.4-3.4"/>'),
  "mate:tangent": svg('<circle cx="8" cy="10" r="4"/><path d="M1.5 6h13"/>'),
  "mate:axisToFace": svg('<path d="M1.8 12.8l3.2-3.2h9.2l-3.2 3.2z"/><path d="M8 9.6V1.8" stroke-dasharray="2.4 1.6"/><path d="M8 9.6h2.6"/><path d="M10.6 9.6V7"/>'),
  "mate:level": svg('<rect x="1.8" y="5" width="5" height="8.5" rx=".8"/><rect x="9.2" y="5" width="5" height="5.5" rx=".8"/><path d="M1 5h14" stroke-width="1.9"/>'), // (faces level with each other, the snap of a dragged body: two blocks with their tops in one plane; it had none and showed the measuring stick)
  "mate:pointOnPoint": svg('<circle cx="8" cy="8" r="4.6"/><circle cx="8" cy="8" r="1.9" fill="currentColor" stroke="none"/>'), // the locks of the alignments of corners, straight edges and flat faces (`dec_body_alignment` stage 4, `in_2662`): each has the picture of the row of the table it keeps (`align:together`), one icon for a relation wherever it is offered (rule 4)
  "mate:pointOnLine": svg('<path d="M2 11h12"/><circle cx="8" cy="11" r="1.7" fill="currentColor" stroke="none"/><path d="M8 3v4.2" stroke-dasharray="1.4 1.4"/>'), // (as `align:onLine`)
  "mate:pointOnPlane": svg('<path d="M1.8 13.2l3.2-4.4h9.2l-3.2 4.4z"/><circle cx="8" cy="11" r="1.4" fill="currentColor" stroke="none"/><path d="M8 2.8v4.6" stroke-dasharray="1.4 1.4"/>'), // (as `align:onPlane`)
  "mate:lineOnLine": svg('<path d="M1.5 8h4.6M9.9 8h4.6" stroke-width="1.9"/><path d="M6.6 8h2.8" stroke-dasharray="1.1 1.1"/>'), // (as `align:inLine`)
  "mate:lineInPlane": svg('<path d="M1.8 12.6l3.2-6.2h9.2l-3.2 6.2z"/><path d="M5.2 9.5h6" stroke-width="1.9"/>'), // (as `align:lyingIn`)
  "mate:centred": svg('<rect x="2" y="2" width="12" height="12" rx="1"/><rect x="5.6" y="5.6" width="4.8" height="4.8" rx=".6" fill="currentColor" fill-opacity=".25"/><path d="M8 .8v2.4M8 12.8v2.4M.8 8h2.4M12.8 8h2.4" stroke-width="1.2"/>'), // (as `align:centred`)
  "align:together": svg('<circle cx="8" cy="8" r="4.6"/><circle cx="8" cy="8" r="1.9" fill="currentColor" stroke="none"/>'), // the alignments of two bodies' parts (`dec_body_alignment`, `in_2662`): one picture for each row of the table (`operation/aligntable.ts`), the mate's own where the row is kept by a mate
  "align:levelX": svg(`<circle cx="3.6" cy="11.4" r="1.5"/><circle cx="12.4" cy="11.4" r="1.5"/><path d="M5.5 11.4h5" stroke-dasharray="1.4 1.6"/><text x="8" y="7" font-size="6.4" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">X</text>`),
  "align:levelY": svg(`<circle cx="3.6" cy="11.4" r="1.5"/><circle cx="12.4" cy="11.4" r="1.5"/><path d="M5.5 11.4h5" stroke-dasharray="1.4 1.6"/><text x="8" y="7" font-size="6.4" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">Y</text>`),
  "align:levelZ": svg(`<circle cx="3.6" cy="11.4" r="1.5"/><circle cx="12.4" cy="11.4" r="1.5"/><path d="M5.5 11.4h5" stroke-dasharray="1.4 1.6"/><text x="8" y="7" font-size="6.4" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">Z</text>`),
  "align:onLine": svg('<path d="M2 11h12"/><circle cx="8" cy="11" r="1.7" fill="currentColor" stroke="none"/><path d="M8 3v4.2" stroke-dasharray="1.4 1.4"/>'),
  "align:onPlane": svg('<path d="M1.8 13.2l3.2-4.4h9.2l-3.2 4.4z"/><circle cx="8" cy="11" r="1.4" fill="currentColor" stroke="none"/><path d="M8 2.8v4.6" stroke-dasharray="1.4 1.4"/>'),
  "align:inLine": svg('<path d="M1.5 8h4.6M9.9 8h4.6" stroke-width="1.9"/><path d="M6.6 8h2.8" stroke-dasharray="1.1 1.1"/>'),
  "align:lockAll": svg('<rect x="2.2" y="8" width="7.6" height="5.6" rx="1.2" fill="currentColor" fill-opacity=".18"/><path d="M3.9 8V6.6a2.1 2.1 0 0 1 4.2 0V8"/><path d="M11.4 8.6h2.4v5h-2.4M11.6 6.4a1.6 1.6 0 0 1 2.2 1.4"/>'), // (every alignment that is held kept at once: a padlock with another behind it, `dec_body_alignment` section 4 rule 2)
  "align:sameAxis": svg('<circle cx="8" cy="8" r="5"/><circle cx="8" cy="8" r="2"/><path d="M8 1v2M8 13v2M1 8h2M13 8h2"/>'), // (in one line, between the axes of two round faces: the coaxial mate's picture)
  "align:parallelLines": svg('<path d="M3 13.2L7.6 2.8M8.4 13.2L13 2.8"/>'),
  "align:middles": svg('<path d="M2 4.8h12M4.2 11.2h7.6"/><path d="M8 4.8v6.4" stroke-dasharray="1.4 1.4"/><circle cx="8" cy="4.8" r="1.3" fill="currentColor" stroke="none"/><circle cx="8" cy="11.2" r="1.3" fill="currentColor" stroke="none"/>'),
  "align:lyingIn": svg('<path d="M1.8 12.6l3.2-6.2h9.2l-3.2 6.2z"/><path d="M5.2 9.5h6" stroke-width="1.9"/>'),
  "align:parallelTo": svg('<path d="M1.8 13.6l3.2-4.4h9.2l-3.2 4.4z"/><path d="M4.4 4.6h8" stroke-width="1.9"/>'),
  "align:touching": svg('<rect x="3" y="2.2" width="10" height="5.3" rx=".8"/><rect x="3" y="8.5" width="10" height="5.3" rx=".8"/><path d="M1.4 8h13.2" stroke-width="1.9"/>'),
  "align:level": svg('<rect x="1.8" y="5" width="5" height="8.5" rx=".8"/><rect x="9.2" y="5" width="5" height="5.5" rx=".8"/><path d="M1 5h14" stroke-width="1.9"/>'),
  "align:parallelAt": svg('<path d="M2.5 6.2l3.2-3h8l-3.2 3z"/><path d="M2.5 12.7l3.2-3h8l-3.2 3z"/>'),
  "align:centred": svg('<rect x="2" y="2" width="12" height="12" rx="1"/><rect x="5.6" y="5.6" width="4.8" height="4.8" rx=".6" fill="currentColor" fill-opacity=".25"/><path d="M8 .8v2.4M8 12.8v2.4M.8 8h2.4M12.8 8h2.4" stroke-width="1.2"/>'),
  align: svg('<path d="M2.5 1.8v12.4" stroke-width="1.9"/><rect x="4.6" y="3.2" width="9" height="3.6" rx=".7"/><rect x="4.6" y="9.2" width="5.6" height="3.6" rx=".7"/>'), // the Align tool (ring, Move, Align) and, below, one picture for each row between whole bodies (`dec_body_alignment` section 4, "by the tool"; `operation/aligntable.ts` `BODY_ROWS`)
  "align:lowX": svg(`<path d="M1 14.3h14" stroke-width="1.9"/><rect x="2.2" y="8.3" width="4.4" height="6" rx=".7"/><rect x="9.4" y="10.8" width="4.4" height="3.5" rx=".7"/><text x="8" y="5.4" font-size="5.6" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">X</text>`),
  "align:midX": svg(`<path d="M1 10.7h14" stroke-dasharray="1.6 1.4"/><rect x="2.2" y="7.2" width="4.4" height="7" rx=".7"/><rect x="9.4" y="8.9" width="4.4" height="3.6" rx=".7"/><text x="8" y="5.4" font-size="5.6" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">X</text>`),
  "align:highX": svg(`<path d="M1 7.2h14" stroke-width="1.9"/><rect x="2.2" y="7.2" width="4.4" height="7" rx=".7"/><rect x="9.4" y="7.2" width="4.4" height="4" rx=".7"/><text x="8" y="5.4" font-size="5.6" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">X</text>`),
  "align:lowY": svg(`<path d="M1 14.3h14" stroke-width="1.9"/><rect x="2.2" y="8.3" width="4.4" height="6" rx=".7"/><rect x="9.4" y="10.8" width="4.4" height="3.5" rx=".7"/><text x="8" y="5.4" font-size="5.6" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">Y</text>`),
  "align:midY": svg(`<path d="M1 10.7h14" stroke-dasharray="1.6 1.4"/><rect x="2.2" y="7.2" width="4.4" height="7" rx=".7"/><rect x="9.4" y="8.9" width="4.4" height="3.6" rx=".7"/><text x="8" y="5.4" font-size="5.6" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">Y</text>`),
  "align:highY": svg(`<path d="M1 7.2h14" stroke-width="1.9"/><rect x="2.2" y="7.2" width="4.4" height="7" rx=".7"/><rect x="9.4" y="7.2" width="4.4" height="4" rx=".7"/><text x="8" y="5.4" font-size="5.6" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">Y</text>`),
  "align:lowZ": svg(`<path d="M1 14.3h14" stroke-width="1.9"/><rect x="2.2" y="8.3" width="4.4" height="6" rx=".7"/><rect x="9.4" y="10.8" width="4.4" height="3.5" rx=".7"/><text x="8" y="5.4" font-size="5.6" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">Z</text>`),
  "align:midZ": svg(`<path d="M1 10.7h14" stroke-dasharray="1.6 1.4"/><rect x="2.2" y="7.2" width="4.4" height="7" rx=".7"/><rect x="9.4" y="8.9" width="4.4" height="3.6" rx=".7"/><text x="8" y="5.4" font-size="5.6" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">Z</text>`),
  "align:highZ": svg(`<path d="M1 7.2h14" stroke-width="1.9"/><rect x="2.2" y="7.2" width="4.4" height="7" rx=".7"/><rect x="9.4" y="7.2" width="4.4" height="4" rx=".7"/><text x="8" y="5.4" font-size="5.6" font-weight="800" text-anchor="middle" fill="currentColor" stroke="none" font-family="${FONT}">Z</text>`),
  "align:centres": svg('<rect x="2" y="4.2" width="12" height="7.6" rx="1"/><rect x="5.4" y="1.8" width="5.2" height="12.4" rx="1"/><circle cx="8" cy="8" r="1.4" fill="currentColor" stroke="none"/>'),
  "align:ground": svg('<path d="M1.5 13.8h13" stroke-width="1.9"/><rect x="5" y="1.8" width="6" height="5" rx=".8"/><path d="M8 8.2v3.6M6.4 10.4L8 12l1.6-1.6"/>'),
  "align:gaps": svg('<rect x="1.4" y="4.5" width="3" height="7" rx=".6"/><rect x="6.5" y="4.5" width="3" height="7" rx=".6"/><rect x="11.6" y="4.5" width="3" height="7" rx=".6"/><path d="M4.9 13.6h1.1M10 13.6h1.1" stroke-width="1.2"/>'),
  sameHeight: svg('<circle cx="3.6" cy="8" r="1.5"/><circle cx="12.4" cy="8" r="1.5"/><path d="M5.5 8h5" stroke-dasharray="1.4 1.6"/>'),
  midpoint: svg('<path d="M2 12h12"/><path d="M8 12V3" stroke-dasharray="1.6 1.6"/><circle cx="8" cy="12" r="1.5" fill="currentColor" stroke="none"/>'),
  symmetric: svg('<path d="M8 1.8v12.4" stroke-dasharray="2.2 1.6"/><circle cx="3.6" cy="8" r="1.5"/><circle cx="12.4" cy="8" r="1.5"/>'),
  extrude: svg('<path d="M2.5 9.5h11v4.5h-11z" fill="currentColor" fill-opacity=".22"/><path d="M8 9V2"/><path d="M5.6 4.4L8 2l2.4 2.4"/>'), // (a flat figure drawn up into a solid)
  hdistance: svg('<path d="M2.5 4v8"/><path d="M13.5 4v8"/><path d="M4.5 8h7"/><path d="M6 6.5L4.5 8L6 9.5"/><path d="M10 6.5L11.5 8L10 9.5"/>'),
  vdistance: svg('<path d="M4 2.5h8"/><path d="M4 13.5h8"/><path d="M8 4.5v7"/><path d="M6.5 6L8 4.5L9.5 6"/><path d="M6.5 10L8 11.5L9.5 10"/>'),
  more: svg('<circle cx="3.5" cy="8" r="1.3" fill="currentColor" stroke="none"/><circle cx="8" cy="8" r="1.3" fill="currentColor" stroke="none"/><circle cx="12.5" cy="8" r="1.3" fill="currentColor" stroke="none"/>'),
  sameAcross: svg('<circle cx="8" cy="3.6" r="1.5"/><circle cx="8" cy="12.4" r="1.5"/><path d="M8 5.5v5" stroke-dasharray="1.4 1.6"/>'),
});

/** Which icon a relation uses: the table's kinds share icons (equal length and equal radius are both "equal"; every number is a "dimension" or an "angle"). */
export const iconKey = (kind: string): string => ({ equalLength: "equal", equalRadius: "equal", distance: "dimension", length: "dimension", diameter: "radius", arcAngle: "angle", "offers:all": "more", "select:similar": "similar", "select:ungroup": "ungroup", "select:group": "group" }[kind as "equalLength"] ?? kind);
let useCount = 0;
/** An icon's picture. One that has ids in it (a mask) gets new ones for each use, so a copy that is hidden or shown again does not lose its mask. */
/** An icon that is words: the key `t:` and the words ("1:2", "5:1"), as small as they must be to stand in the 16 square (the scales of a drawing's ring, `in_2733`). */
const wordsIcon = (text: string): string => { const n = text.length, size = n <= 2 ? 9 : n === 3 ? 7.4 : n === 4 ? 6 : 5; return `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><text x="8" y="${8 + size * 0.36}" font-size="${size}" font-weight="600" text-anchor="middle" fill="currentColor" font-family="${FONT}">${text.replace(/[&<>]/g, "")}</text></svg>`; };
/** A colour as its own icon (`dec_body_colours`): the key `c:` and a colour, `c:rainbow` for the one that opens the chooser of any colour. */
const swatchIcon = (c: string): string => c === "rainbow"
  ? `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true">${RAINBOW.map((h, i) => { const a0 = (i / 7) * Math.PI * 2 - Math.PI / 2, a1 = ((i + 1) / 7) * Math.PI * 2 - Math.PI / 2; return `<path d="M8 8L${(8 + 6.6 * Math.cos(a0)).toFixed(2)} ${(8 + 6.6 * Math.sin(a0)).toFixed(2)}A6.6 6.6 0 0 1 ${(8 + 6.6 * Math.cos(a1)).toFixed(2)} ${(8 + 6.6 * Math.sin(a1)).toFixed(2)}z" fill="${h}"/>`; }).join("")}</svg>`
  : `<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><circle cx="8" cy="8" r="6.2" fill="${c}" stroke="#00000044" stroke-width="1"/></svg>`;
export const iconSvg = (key: string): string => { if (key.startsWith("t:")) return wordsIcon(key.slice(2)); if (key.startsWith("c:")) return swatchIcon(key.slice(2)); const s = ICONS[key === "trim" ? "scissors" : key === "model" ? "models" : key === "seladd" ? "dragSelect" : key] /* (the trim tool is the scissors of its ring; a library part being placed and the drag select in the bar are their ring items' icons: each fell back to the ruler) */ ?? ICONS.dimension!; return s.includes("K-") ? s.replaceAll("K-", `K${++useCount}-`) : s; };
