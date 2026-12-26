// The solids of Shape (`dec_solids`) as exact bodies: flat-faced ones from their faces sewn together, round ones from the kernel's own surfaces.
import { getOC, cast, localGC, makePolygon, makeSolid, makeCylinder, makeSphere, revolution, makeCompound } from "replicad";

export function primitiveSolid(op) {
  if (op.faces) return makeSolid(op.faces.map((f) => makePolygon(f)));
  const { shape, o, u, n, base, height, top, tube } = op, r = base / 2;
  const along = (a, b) => o.map((x, i) => x + u[i] * a + n[i] * b);
  if (shape === "cylinder") return makeCylinder(r, height, o, n);
  if (shape === "sphere") return makeSphere(r).translate(along(0, r));
  if (shape === "cone") {
    const profile = [along(0, 0), along(r, 0), ...(top > 0 ? [along(top / 2, height)] : []), along(0, height)];
    return revolution(makePolygon(profile), o, n);
  }
  const oc = getOC();
  const [keep, gc] = localGC();
  const at = along(0, tube / 2);
  const ax = keep(new oc.gp_Ax2(keep(new oc.gp_Pnt(...at)), keep(new oc.gp_Dir(...n)), keep(new oc.gp_Dir(...u))));
  const ring = makeCompound([cast(new oc.BRepPrimAPI_MakeTorus(ax, r, tube / 2).Shape())]);
  gc();
  return ring;
}
