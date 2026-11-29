// How close is close enough, said once. The tolerances the code used were ten numbers written 200 times, and two of them were fixed numbers of mm where a fraction of a size was meant (a part
// that fits at one size and not at another: `in_1759`). There are five levels, and a tolerance is one of them, or a level times a size:
//
//   noise    1e-12  what is left of a calculation that should have given zero (a guard before a division, a number that is "nothing" whatever the size)
//   tight    1e-9   the same place or direction, to the solver's own accuracy (a place that is where it was asked to be; two directions that are one)
//   fine     1e-7   two things the kernel made at the same place (an edge's end, a face's plane); and what the sketch solver calls "holds"
//   normal   1e-6   the default "the same": a millionth, of a size when there is one (`TOL.normal * size`)
//   visible  1e-3   the smallest thing that counts as something (a thousandth of a mm: a line, a depth in front of the eye, a size below which a part is nothing)
//
// A number that is compared with a length of a drawing or a part is `TOL.level * size` (size of the drawing, the part, the thing compared), not the level alone, so it does not pass at one scale and fail at the next.
export const TOL = { noise: 1e-12, tight: 1e-9, fine: 1e-7, normal: 1e-6, visible: 1e-3 } as const;
