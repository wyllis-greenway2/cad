// The mini lessons of the Shape group (`dec_mini_lessons`), in the order of the list: each course is a file of its own. Fillet and chamfer are in `fillet.ts`.
import type { Course } from "./kit.ts";
import { PUSH_PULL } from "./pushpull.ts";
import { HOLLOW } from "./hollow.ts";
import { REVOLVE } from "./revolve.ts";
import { LOFT_SWEEP } from "./loftsweep.ts";
import { SCALE } from "./scale.ts";
import { BOOLEANS } from "./booleans.ts";
import { FASTENERS } from "./fasteners.ts";

export const SHAPE: readonly Course[] = [PUSH_PULL, HOLLOW, REVOLVE, LOFT_SWEEP, SCALE, BOOLEANS, FASTENERS];
