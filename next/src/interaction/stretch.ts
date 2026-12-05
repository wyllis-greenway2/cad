// A model scaled by a different factor along each world axis (`dec_scale_axes`, option 1, `in_388`): the recipe is stretched, not the solid (the kernel build has no general transform, and a stretched solid would no longer
// be made of planes and cylinders). Every drawn point, plane and distance of the steps is scaled about a pivot, one factor for each axis, so an extrusion comes out an exact prism again, and the faces keep their names
// because the steps keep theirs. Only what stays exact is done: sketches in planes that face along an axis (a circle only when its two ways across the plane are scaled the same), extrusions along such a plane's
// normal, moves, combines, a linear repeat and a mirror in a plane that faces along an axis. The rest is refused, in words, and the same factor on all three axes is the engine's `scale`. Pure: a recipe in, a recipe or a reason out.
import type { V3 } from "../geometry/vec.ts";
import type { Step } from "../engine/steps/steps.ts";
import { planeOf } from "../engine/steps/plane.ts";

const r6 = (v: number) => Math.round(v * 1e6) / 1e6;
const axisOf = (n: readonly number[]): 0 | 1 | 2 | null => {
  const k = [0, 1, 2].find((i) => Math.abs(Math.abs(n[i]!) - 1) < 1e-6);
  return k === undefined ? null : (k as 0 | 1 | 2);
};
type Where = { ax: 0 | 1 | 2; ay: 0 | 1 | 2; an: 0 | 1 | 2 };

/** which world axes a sketch step's local x, local y and normal run along; null when its plane is tilted */
function whereOf(p: Record<string, any>): Where | null {
  if (p.frame) {
    const f = p.frame as { xDir: V3; normal: V3 },
      n = axisOf(f.normal),
      x = axisOf(f.xDir);
    if (n === null || x === null || n === x) return null;
    return { ax: x, ay: (3 - n - x) as 0 | 1 | 2, an: n };
  }
  const name = planeOf(p).name;
  return name === "XY" ? { ax: 0, ay: 1, an: 2 } : name === "XZ" ? { ax: 0, ay: 2, an: 1 } : { ax: 1, ay: 2, an: 0 };
}

/** the recipe with every step stretched by `f` (each above nothing) about `pivot`, or why that cannot be done exactly */
export function stretchRecipe(recipe: readonly Step[], f: V3, pivot: V3): { steps: Step[] } | { why: string } {
  if (!f.every((k) => k > 1e-6 && Number.isFinite(k))) return { why: "a scale must be more than nothing" };
  const same = (a: number, b: number) => Math.abs(a - b) < 1e-9 * Math.max(1, Math.abs(a));
  const to = (p: readonly number[]): V3 => [0, 1, 2].map((i) => r6(pivot[i]! + (p[i]! - pivot[i]!) * f[i]!)) as V3;
  const by = (v: readonly number[]): V3 => [r6(v[0]! * f[0]), r6(v[1]! * f[1]), r6(v[2]! * f[2])];
  const sketches = new Map<string, Where>();
  const out: Step[] = [];
  try {
    for (const s of recipe) {
      const p = { ...s.params } as Record<string, any>;
      switch (s.kind) {
        case "sketchPolygon":
        case "sketchCircle": {
          const w = whereOf(p);
          if (!w)
            return {
              why: "a sketch on a tilted plane cannot be stretched along one axis (scale all together instead)",
            };
          const fx = f[w.ax],
            fy = f[w.ay];
          if (s.kind === "sketchCircle" && !same(fx, fy))
            return { why: "a circle would become an ellipse: scale the two ways across its plane the same" };
          if (s.kind === "sketchPolygon" && (p.mids as unknown[] | undefined)?.some((m) => m) && !same(fx, fy))
            return { why: "an arc would become an ellipse's: scale the two ways across its plane the same" };
          // a point of the sketch is (u, v) in the plane; named planes lie at the world origin, a frame at its own, which is stretched with the rest
          const at = p.frame ? [0, 0] : [pivot[w.ax], pivot[w.ay]],
            pt = (q: readonly number[]): [number, number] => [
              r6(at[0]! + (q[0]! - at[0]!) * fx),
              r6(at[1]! + (q[1]! - at[1]!) * fy),
            ];
          if (s.kind === "sketchPolygon") {
            p.points = (p.points as [number, number][]).map(pt);
            if (p.mids) p.mids = (p.mids as ([number, number] | null)[]).map((m) => (m ? pt(m) : m));
          } else {
            p.r = r6((p.r as number) * fx);
            if (p.center) p.center = pt(p.center);
          }
          if (p.frame) p.frame = { ...p.frame, origin: to(p.frame.origin) };
          else if (typeof p.offset === "number") p.offset = r6(pivot[w.an] + (p.offset - pivot[w.an]) * f[w.an]);
          sketches.set(s.id, w);
          break;
        }
        case "sketch": {
          // the sketch the page makes: named points, lines, circles and arcs, and constraints, some with numbers
          if (p.face || (p.anchors as unknown[] | undefined)?.length)
            return {
              why: "a sketch on a face of a body, or held to a body's edges, cannot be stretched along one axis yet (scale all together instead)",
            };
          const w = whereOf(p);
          if (!w)
            return {
              why: "a sketch on a tilted plane cannot be stretched along one axis (scale all together instead)",
            };
          const lx = f[w.ax],
            ly = f[w.ay],
            alike = same(lx, ly);
          if (!alike && ((p.circles as unknown[] | undefined)?.length || (p.arcs as unknown[] | undefined)?.length))
            return {
              why: "a circle or an arc would become an ellipse's: scale the two ways across its plane the same",
            };
          const at = p.frame ? [0, 0] : [pivot[w.ax], pivot[w.ay]],
            pt = (q: readonly number[]): [number, number] => [
              r6(at[0]! + (q[0]! - at[0]!) * lx),
              r6(at[1]! + (q[1]! - at[1]!) * ly),
            ];
          const pts = p.points as { id: string; x: number; y: number }[],
            lines = (p.lines ?? []) as { id: string; a: string; b: string }[],
            spot = (id: string) => pts.find((q) => q.id === id),
            // a line or the span between two points that lies along local x or local y (null: slanting)
            along = (a?: { x: number; y: number }, b?: { x: number; y: number }): "x" | "y" | null =>
              !a || !b ? null : Math.abs(a.y - b.y) < 1e-9 ? "x" : Math.abs(a.x - b.x) < 1e-9 ? "y" : null,
            lineAlong = (id: string): "x" | "y" | null => {
              const l = lines.find((q) => q.id === id);
              return l ? along(spot(l.a), spot(l.b)) : null;
            };
          const cons = (
            (p.constraints ?? []) as {
              id: string;
              kind: string;
              parts: string[];
              value?: number;
              min?: number;
              max?: number;
              at?: [number, number];
            }[]
          ).map((c) => {
            const o = { ...c };
            let k = 1; // what its number is scaled by
            const slant = (): never => {
              throw new Error(
                `the ${c.kind} ${c.id} is of a slanting line: it cannot be stretched along one axis (scale all together instead)`,
              );
            };
            if (c.kind === "fixed" && c.at) o.at = pt(c.at);
            else if (c.kind === "horizontalDistance") k = lx;
            else if (c.kind === "verticalDistance") k = ly;
            else if (c.kind === "distance" || c.kind === "length") {
              if (alike) k = lx;
              else {
                const a =
                    c.kind === "length" ? lines.find((q) => q.id === c.parts[0]) : { a: c.parts[0]!, b: c.parts[1]! },
                  d = a ? along(spot(a.a), spot(a.b)) : null;
                k = d === "x" ? lx : d === "y" ? ly : slant();
              }
            } else if (c.kind === "pointLineDistance") {
              const d = lineAlong(c.parts[1]!);
              k = alike ? lx : d === "x" ? ly : d === "y" ? lx : slant();
            } else if (!alike) {
              if (c.kind === "perpendicular") {
                if (!c.parts.every((id) => lineAlong(id))) slant();
              } else if (!["coincident", "horizontal", "vertical", "parallel", "midpoint", "on"].includes(c.kind))
                throw new Error(
                  `the ${c.kind} ${c.id} would not hold when stretched along one axis only (scale all together instead)`,
                );
            } else if (c.kind === "radius") k = lx;
            if (k !== 1) {
              if (typeof c.value === "number") o.value = r6(c.value * k);
              if (typeof c.min === "number") o.min = r6(c.min * k);
              if (typeof c.max === "number") o.max = r6(c.max * k);
            }
            return o;
          });
          p.points = pts.map((q) => {
            const [x, y] = pt([q.x, q.y]);
            return { ...q, x, y };
          });
          if (p.circles) p.circles = (p.circles as { r: number }[]).map((c) => ({ ...c, r: r6(c.r * lx) }));
          if (p.pick) p.pick = (p.pick as [number, number][]).map(pt);
          if (p.constraints) p.constraints = cons;
          if (p.frame) p.frame = { ...p.frame, origin: to(p.frame.origin) };
          else if (typeof p.offset === "number") p.offset = r6(pivot[w.an] + (p.offset - pivot[w.an]) * f[w.an]);
          sketches.set(s.id, w);
          break;
        }
        case "extrude": {
          const w = s.inputs.map((i) => sketches.get(i));
          if (w.some((x) => !x))
            return { why: "an extrusion of a sketch that is not drawn in a plane cannot be stretched along one axis" };
          const an = w[0]!.an;
          if (w.some((x) => x!.an !== an))
            return { why: "the holes of an extrusion lie in another plane than its profile" };
          if (p.dir && axisOf(p.dir as V3) !== an)
            return {
              why: "an extrusion along a slant cannot be stretched along one axis (scale all together instead)",
            };
          p.d = r6((p.d as number) * f[an]);
          break;
        }
        case "move":
          p.by = by(p.by as V3);
          break;
        case "combine":
          break;
        case "pattern":
          if (p.kind !== "linear")
            return { why: "a repeat round an axis cannot be stretched along one axis (scale all together instead)" };
          p.by = by(p.by as V3);
          break;
        case "mirror": {
          const pl = p.plane as { point: V3; normal: V3 };
          if (axisOf(pl.normal) === null)
            return {
              why: "a mirror in a slanting plane cannot be stretched along one axis (scale all together instead)",
            };
          p.plane = { point: to(pl.point), normal: pl.normal };
          break;
        }
        default:
          return {
            why: `a body with a ${s.kind} step cannot be stretched along one axis yet (scale all together instead)`,
          };
      }
      out.push({ ...s, params: p });
    }
  } catch (e) {
    return { why: e instanceof Error ? e.message : String(e) };
  }
  return { steps: out };
}
