// Snaps and offers kept paired (`in_1925`, `in_1926`): every snap a point or a line takes while it is drawn or dragged names the constraint that would keep it there, and every constraint of the relations
// table says how it comes to be offered. `tools/check_snaps.py` reads this file and `rows.ts` and fails when a constraint is missing here, or one marked `snap` has no snap; the compiler fails when a hint has no constraint
// (`SNAP_OF` is a `Record` over every kind of hint). A constraint added to the table has to be given a line here before the check passes.
// Pure.
import type { Hint } from "./hints.ts";
import type { Ref } from "../shared/ref.ts";
import { worldRef } from "../shared/ref.ts";

/** The constraint each snap is paired with: taking the snap offers exactly this, on the parts the snap was between. */
export const SNAP_OF: Record<Hint["kind"], string> = {
  horizontal: "horizontal", vertical: "vertical", parallel: "parallel", perpendicular: "perpendicular", onLine: "onLine", onCircle: "onCircle",
  midpoint: "midpoint", concentric: "concentric", tangent: "tangent", equalLength: "equalLength",
};

/**
 * Which switch of Settings a snap's constraint is under (`dec_auto_constraint_toggles`; the switches are `settings.sketch.autoConstraints`): the kind of the constraint it is paired with, but a figure's first point tied
 * to the origin ("Fix to origin", `in_2691` question 2 b) has a switch of its own, apart from a corner joined to another corner. The two guides (`GUIDE_SNAPS`) have a switch each, by the kind they are paired with (`in_2706`). A snap with no switch (a mate of bodies) is always an offer.
 */
export const autoKindOf = (sn: { kind: string; parts: readonly Ref[] }): string => (sn.kind === "coincident" && sn.parts.includes(worldRef("O")) ? "origin" : sn.kind);
/** Whether the person has asked for this snap's constraint to be made by itself, in place of the offer (`in_2693`, `in_2694`: off unless switched on). `on`: `settings.sketch.autoConstraints`. */
export const madeItself = (on: Readonly<Record<string, boolean>>, sn: { kind: string; parts: readonly Ref[] }): boolean => on[autoKindOf(sn)] === true;

/** The snaps that are shown as a dashed guide and are not a hint on the line being drawn (`in_1927`): a point level or upright with another point. `guideSnaps` (`suggest.ts`) records them; with its switch on, the constraint is made in the step that put the point there (`guidesMade`, `control/guides.ts`, `in_2706`). */
export const GUIDE_SNAPS = { level: "sameHeight", upright: "sameAcross" } as const;

/** The snaps between bodies (`bodysnap.ts`, `in_2018`) and the mate each is paired with: a flat face come face to face with another body's, come into its plane facing the same way, and a round face's axis come onto another's. `settleSnaps` names them from here, so a body snap with no offer cannot be written. */
export const BODY_SNAPS = { touching: "mate:flush", level: "mate:level", sameAxis: "mate:coaxial" } as const;
export const BODY_SNAP_OF: { readonly [K in keyof typeof BODY_SNAPS]: string } = BODY_SNAPS;

/**
 * How each constraint of the relations table comes to be offered. `snap`: a snap is paired with it, and it is also offered for a selection when it is nearly true as drawn. `near`: no snap of its own, offered
 * for a selection when nearly true. `list`: never offered by itself, only in the list of everything that fits (the "⋯" bubble) and in the ring. `number`: a size, asked for where it is shown.
 */
export const HOW_OFFERED: Record<string, { by: "snap" | "near" | "list" | "number"; why?: string }> = {
  horizontal: { by: "snap" },
  vertical: { by: "snap" },
  parallel: { by: "snap" },
  perpendicular: { by: "snap" },
  onLine: { by: "snap" },
  onCircle: { by: "snap" },
  midpoint: { by: "snap" },
  concentric: { by: "snap" },
  tangent: { by: "snap" },
  equalLength: { by: "snap" },
  coincident: { by: "near", why: "a point drawn onto a corner becomes that corner, so that snap leaves nothing to offer; a corner dragged onto another is offered Join (`handles.ts`, `in_2617`)" },
  sameHeight: { by: "snap" },
  sameAcross: { by: "snap" },
  equalRadius: { by: "near", why: "no snap takes a radius to another circle's" },
  fixed: { by: "list", why: "nothing drawn says a point should be fixed: it is always possible and never nearly true" },
  symmetric: { by: "list", why: "three parts, and which line is the mirror is the human's to say" },
  length: { by: "number" },
  radius: { by: "number" },
  arcAngle: { by: "number" },
  diameter: { by: "number" },
  distance: { by: "number" },
  hdistance: { by: "number" },
  vdistance: { by: "number" },
  angle: { by: "number" },
};
