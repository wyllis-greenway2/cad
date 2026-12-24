// The operation a tool for what is picked on a body opens (`dec_task_handles`): round and chamfer (the arrow out of the edge), push and pull (the arrow on the face, with the kinds the engine says the face has). The page gives the engine's facts; the descriptions are `interaction/operations.ts`.
import { TOL } from "../geometry/tolerance.ts";
import type { Selection } from "./bodyselect.ts";
import { flushPull, type PlaneRef } from "../engine/steps/flush.ts";
import { idKey } from "../engine/kernel/id.ts";
import type { Viewport } from "../view/camera.ts";
import { edgeAnchor, faceAnchor, nearOnFace, nearestOnEdges, normalAt } from "../interaction/anchors.ts";
import { asideMm, spotBeside, wayAcross } from "../interaction/arrowspot.ts";
import { edgesAround } from "../interaction/pick.ts";
import type { Operation } from "../interaction/operation.ts";
import { hollowOp, copyOp, mirrorOp, repeatOp, scaleOp, pushOp, roundOp, splitOp, type PullInfo } from "../interaction/operations.ts";
import { settings } from "../settings.ts";
import type { createStudio } from "../app/studio.ts";
import { add, unit, type V3 } from "../geometry/vec.ts";
import type { Frame } from "../view/planes.ts";

export interface BodyOpsHost {
  /** the flat faces of the scene, as planes (`engine/steps/flush.ts`): what a pull can be flush with */
  planes(): PlaneRef[];
  studio: Pick<ReturnType<typeof createStudio>, "state" | "ask">;
  /** the camera, to put an arrow a little way from the click in pixels */
  view(): Viewport;
  faceFacts(body: string, id: string): { ne: readonly number[]; ce: readonly number[]; type?: string } | null;
  /** a sentence for the person (why a face cannot be pulled) */
  say(text: string): void;
}
/** the triangles of a face (x y z each) */
function facePositions(
  mesh: { positions: ArrayLike<number>; indices: ArrayLike<number> },
  f: { start: number; count: number },
) {
  const out = new Float32Array(f.count * 3);
  for (let k = 0; k < f.count; k++)
    for (let c = 0; c < 3; c++) out[3 * k + c] = mesh.positions[3 * mesh.indices[f.start + k]! + c]!;
  return out;
}
export function createBodyOps(host: BodyOpsHost) {
  const { studio, faceFacts, planes } = host;
  let opened = 0; // (each mirror opened is a new thing to the orb: it remembers a pose by its name)
  /** how far from the click the arrow stands (`interaction/arrowspot.ts`) */
  const mmNear = (p: V3): number => asideMm(host.view().cam, host.view().h, p);
  return {
    /** the operation for `body:round`, `body:chamfer`, `body:pull` or `body:hollow` on what is picked (null: it has none) */
    async operationFor(id: string, sel: Selection): Promise<Operation | null> {
      const mesh = studio.state().meshes.find((x) => x.id === sel.body),
        f = sel.faces[0];
      // the edges picked, or the edges of the faces picked (a face stands for its edges)
      const edges = sel.edges.length ? sel.edges : mesh ? edgesAround(mesh, sel.faces) : [];
      if ((id === "body:round" || id === "body:chamfer") && edges.length && mesh) {
        // the number is the size: about a tenth of the shortest edge, to type over
        const len = (e: { start: number; count: number }) => {
          let L = 0;
          for (let i = 0; i + 1 < e.count; i++) {
            const k = 3 * (e.start + i);
            L += Math.hypot(
              mesh.lines[k + 3]! - mesh.lines[k]!,
              mesh.lines[k + 4]! - mesh.lines[k + 1]!,
              mesh.lines[k + 5]! - mesh.lines[k + 2]!,
            );
          }
          return L;
        };
        const short = Math.min(...edges.map(len)),
          size = Math.max(0.1, Math.round(Math.min(short / 10, 2) * 10) / 10);
        // the arrow stands on the edge where it was clicked (of a face's edges, the one nearest the click; of edges picked another way, the first, a quarter of the way along a straight one) and points out of the body, between its two faces (pulled out: round; pushed in: chamfer)
        const click = nearestOnEdges(mesh.lines, edges, sel.at),
          // a little way along the edge from the click (the one rule of `interaction/arrowspot.ts`, along the edge)
          spot =
            click &&
            spotBeside(click.at, click.dir, mmNear(sel.at), (p) => nearestOnEdges(mesh.lines, edges, p)?.at ?? p),
          near = spot ? nearestOnEdges(mesh.lines, edges, spot) : null,
          e0 = near?.edge ?? edges[0]!,
          at = near?.at ?? edgeAnchor(mesh.lines, e0);
        // out of the body between the edge's two faces, AT the place the arrow stands: the normals the mesh has there (a round face's, such as a cylinder wall's, turns along the edge, so its one normal from the engine would point the same way all round a rim)
        const ns = [e0.ref.a, e0.ref.b].map((r) => {
          const fi = mesh.faces.find((x) => idKey(x.ref) === idKey(r));
          return fi ? normalAt(mesh, fi, at) : null;
        });
        const sum = ns[0] && ns[1] ? add(ns[0], ns[1]) : null,
          normal = sum && Math.hypot(...sum) > TOL.normal ? unit(sum) : null;
        return roundOp(
          {
            body: sel.body,
            edges: edges.map((e) => e.ref),
            kind: id === "body:chamfer" ? "chamfer" : "fillet",
            at: normal ? at : sel.at,
            normal,
          },
          size,
        );
      }
      if (id === "body:mirror" && mesh && (f || sel.whole.length)) {
        // the plane begins against the +X side of the body, facing out (the copy lands beside it); the orb takes it from there
        const owner = f ? (f.body ?? "") : (sel.whole[0] ?? ""),
          lo: V3 = [Infinity, Infinity, Infinity],
          hi: V3 = [-Infinity, -Infinity, -Infinity];
        for (const g of mesh.faces) {
          if ((g.body ?? "") !== owner) continue;
          for (let k = g.start; k < g.start + g.count; k++)
            for (let c = 0; c < 3; c++) {
              const v = mesh.positions[3 * mesh.indices[k]! + c]!;
              lo[c] = Math.min(lo[c]!, v);
              hi[c] = Math.max(hi[c]!, v);
            }
        }
        if (!isFinite(lo[0])) return null;
        const of = mesh.bodies.length > 1 ? mesh.bodies.find((b) => b.key === owner)?.id : undefined;
        return mirrorOp({
          body: sel.body,
          ...(of ? { of } : {}),
          id: `mirror:${++opened}`,
          frame: { origin: [hi[0]!, (lo[1]! + hi[1]!) / 2, (lo[2]! + hi[2]!) / 2], normal: [1, 0, 0], u: [0, 1, 0] },
        });
      }
      if ((id === "body:repeat" || id === "body:copy" || id === "body:scale") && mesh && (f || sel.whole.length)) {
        // the orb begins at the body's middle, the second copy one width along X on: the human moves it to where the copies go
        const owner = f ? (f.body ?? "") : (sel.whole[0] ?? ""),
          lo: V3 = [Infinity, Infinity, Infinity],
          hi: V3 = [-Infinity, -Infinity, -Infinity];
        for (const g of mesh.faces) {
          if ((g.body ?? "") !== owner) continue;
          for (let k = g.start; k < g.start + g.count; k++)
            for (let c = 0; c < 3; c++) {
              const v = mesh.positions[3 * mesh.indices[k]! + c]!;
              lo[c] = Math.min(lo[c]!, v);
              hi[c] = Math.max(hi[c]!, v);
            }
        }
        if (!isFinite(lo[0])) return null;
        const of = mesh.bodies.length > 1 ? mesh.bodies.find((b) => b.key === owner)?.id : undefined,
          mid: V3 = [(lo[0]! + hi[0]!) / 2, (lo[1]! + hi[1]!) / 2, (lo[2]! + hi[2]!) / 2];
        const frame: Frame = { origin: [mid[0] + (hi[0]! - lo[0]!) * 1.25, mid[1], mid[2]], normal: [0, 0, 1], u: [1, 0, 0] },
          named = { body: sel.body, ...(of ? { of } : {}), start: mid };
        if (id === "body:scale")
          return scaleOp({ body: sel.body, ...(of ? { of } : {}), several: mesh.bodies.length > 1, id: `scale:${++opened}` }, { origin: mid, normal: [0, 0, 1], u: [1, 0, 0] });
        return id === "body:copy" ? copyOp({ ...named, id: `copy:${++opened}` }, frame) : repeatOp({ ...named, id: `repeat:${++opened}` }, frame);
      }
      if (id === "body:hollow" && mesh && (f || sel.whole.length)) {
        // the faces picked are left open; the wall is about a tenth of the body's thinnest side, to type over or pull in
        const lo = [Infinity, Infinity, Infinity],
          hi = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < mesh.positions.length; i++) {
          lo[i % 3] = Math.min(lo[i % 3]!, mesh.positions[i]!);
          hi[i % 3] = Math.max(hi[i % 3]!, mesh.positions[i]!);
        }
        const thin = Math.min(...hi.map((h, k) => h - lo[k]!)),
          t = Math.max(0.2, Math.round(thin) / 10),
          owner = f ? (f.body ?? "") : (sel.whole[0] ?? ""),
          all = mesh.faces.filter((g) => (g.body ?? "") === owner).map((g) => g.ref);
        if (!f) {
          // a whole body: closed, the arrow on the middle of its top, pulled down
          const top = [(lo[0]! + hi[0]!) / 2, (lo[1]! + hi[1]!) / 2, hi[2]!] as V3;
          return hollowOp({ body: sel.body, faces: [], all, at: top, normal: [0, 0, 1] }, t);
        }
        const click = faceAnchor(mesh, f, sel.at),
          at = spotBeside(click, wayAcross(host.view().cam, normalAt(mesh, f, click)), mmNear(click), (p) => nearOnFace(mesh, f, p));
        return hollowOp({ body: sel.body, faces: sel.faces.map((g) => g.ref), all, at, normal: normalAt(mesh, f, at) }, t);
      }
      if (id === "body:split" && mesh && f) {
        const ff = faceFacts(sel.body, f.id);
        if (!ff) return null;
        if (ff.type !== "PLANE") {
          host.say("A body is split parallel to a flat face: pick a flat one");
          return null;
        }
        const normal = ff.ne as unknown as V3,
          at = faceAnchor(mesh, f, sel.at);
        // how far the picked face's body reaches in from the face (the cut must be inside it)
        const mine = mesh.faces.filter((x) => x.body === f.body);
        let extent = 0;
        for (const g of mine)
          for (let k = g.start; k < g.start + g.count; k++) {
            const i = 3 * mesh.indices[k]!;
            extent = Math.max(
              extent,
              (at[0] - mesh.positions[i]!) * normal[0] +
                (at[1] - mesh.positions[i + 1]!) * normal[1] +
                (at[2] - mesh.positions[i + 2]!) * normal[2],
            );
          }
        const name = mesh.bodies.length > 1 ? mesh.bodies.find((b) => b.key === f.body)?.id : undefined;
        return splitOp(
          {
            step: sel.body,
            ...(name ? { body: name } : {}),
            at,
            normal,
            positions: facePositions(mesh, f),
            extent,
            gap: settings.split.gapMm,
          },
          Math.round(extent * 50) / 100, // (half way, to a hundredth of a mm)
        );
      }
      if (id === "body:pull" && mesh && f) {
        const ff = faceFacts(sel.body, f.id);
        if (!ff) return null;
        const positions = facePositions(mesh, f);
        const r = await studio.ask({ what: "pullModes", step: sel.body, face: f.ref }); // the kinds of pull this face has, from the worker
        const kinds = r.ok ? (r.data as PullInfo[]) : [{ mode: "push" as const, ok: true, why: "", suggested: true }];
        if (!kinds.some((k) => k.ok)) {
          // no way to pull this face (never push it by default: a round face is not a prism)
          host.say(`This face cannot be pushed or pulled yet: ${kinds.find((k) => k.why)?.why ?? "no kind of pull applies"}`);
          return null;
        }
        const click = faceAnchor(mesh, f, sel.at),
          nc = normalAt(mesh, f, click),
          at = spotBeside(click, wayAcross(host.view().cam, nc), mmNear(click), (p) => nearOnFace(mesh, f, p)), // (the arrow stands on the face a little way from where it was clicked)
          nm = normalAt(mesh, f, at),
          ne = ff.ne as unknown as V3,
          normal = nm[0] * ne[0] + nm[1] * ne[1] + nm[2] * ne[2] > 0.9999 ? ne : nm, // (a flat face's own normal; a curved face's, where the arrow stands)
          snap = (d: number, reach: number) => {
            const r = flushPull({ p: at, n: normal }, planes(), d, reach);
            return r && { d: r.d, tie: r.to.face };
          };
        // more faces picked: they go with it, each along its own normal
        const more = sel.faces.slice(1).flatMap((g) => {
          const gf = faceFacts(sel.body, g.id);
          return gf ? [{ ref: g.ref, normal: gf.ne as unknown as V3, positions: facePositions(mesh, g) }] : [];
        });
        // a round wall: its diameter is the number (the wall's own radius, and which way a pull goes, from the engine's cylinder)
        const cyl = kinds.find((k) => k.mode === "offset")?.cylinder,
          wall = (() => {
            if (!cyl) return undefined;
            const w = [at[0] - cyl.point[0]!, at[1] - cyl.point[1]!, at[2] - cyl.point[2]!],
              al = w[0]! * cyl.dir[0]! + w[1]! * cyl.dir[1]! + w[2]! * cyl.dir[2]!,
              radial = [w[0]! - cyl.dir[0]! * al, w[1]! - cyl.dir[1]! * al, w[2]! - cyl.dir[2]! * al];
            return { r: cyl.r, grows: radial[0]! * normal[0] + radial[1]! * normal[1] + radial[2]! * normal[2] > 0 };
          })();
        return pushOp({
          ref: f.ref,
          body: sel.body,
          at,
          normal,
          positions,
          kinds,
          snap,
          ...(more.length ? { more } : {}),
          ...(wall ? { wall } : {}),
        });
      }
      return null;
    },
  };
}
