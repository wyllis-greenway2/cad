// The bodies as three.js draws them: the stand-in boxes of the scene's things and the meshes the engine made, each in the look it is asked for (`draw/looks.ts`), a body shown moved by the orb's draft, and the cut of a sketch plane (`draw/cutdraw.ts`).
import * as THREE from "three";
import { createCutDraw, type CutDrawing } from "./cutdraw.ts";
import { SOLID, surfaceOf, type Look } from "./looks.ts";
import { roomTexture } from "./room.ts";
import type { Scene as Model } from "../view/scene.ts";
import { centreOf } from "../view/scene.ts";
import { settings } from "../settings.ts";
import type { BodyMesh } from "../app/studio.ts";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import type { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { strokeOf } from "../sketching/draw.ts";
import { vec } from "./threeutil.ts";
import type { V3 } from "../geometry/vec.ts";
import { coarsen } from "../render/simplify.ts";

/** What the bodies need of a picture. */
export interface BodiesDrawing {
  /** The look of each body by id (default Solid): a body is drawn only in one of the three looks (looks.ts). */
  looks?: Record<string, Look>;
  /** The cut: everything on the side `n` points to is not drawn. */
  cut?: CutDrawing | null;
  /** a body shown moved and turned (the mover orb's draft): the step that made it, and its matrix (column by column) */
  moved?: { body: string; owners: string[]; matrix: number[] } | null;
  /** the bodies (by the step that made them) to draw at their lower level: a simplified surface and no outline (the render ladder's governor decides: `render/governor.ts`) */
  coarse?: ReadonlySet<string>;
}

/** a body's surface as the old app made it: a slight clear coat over the grey, drawn behind its own outline */
const bodyMaterial = (envMap: THREE.Texture) =>
  new THREE.MeshPhysicalMaterial({
    envMap,
    envMapIntensity: settings.light.reflect,
    roughness: settings.light.roughness,
    metalness: 0,
    clearcoat: settings.light.sheen,
    clearcoatRoughness: settings.light.sheenRoughness,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: 1,
    polygonOffsetUnits: 1,
  });
export function createBodies(scene: THREE.Scene, renderer: THREE.WebGLRenderer, model: Model) {
  const envMap = roomTexture(renderer);
  // stand-in bodies (rebuilt when the model changes)
  const bodies = new THREE.Group();
  let solids: readonly BodyMesh[] = [];
  /** the outline of a body: the sketch's own "done" stroke (thin charcoal, a line of a drawing), hidden by what is in front of it; its resolution is set each picture */
  const edgeMaterials: LineMaterial[] = [];
  const outline = (pairs: ArrayLike<number>): THREE.Object3D => {
    const pts: V3[] = [];
    for (let i = 0; i + 2 < pairs.length; i += 3) pts.push([pairs[i]!, pairs[i + 1]!, pairs[i + 2]!]);
    const o = strokeOf({ kind: "done", pairs: true, hidden: true, pts }, 1, 1);
    edgeMaterials.push((o as Line2).material as LineMaterial);
    return o;
  };
  const buildBodies = () => {
    for (const o of [...bodies.children]) {
      o.traverse((q) => {
        const m = q as THREE.Mesh;
        m.geometry?.dispose();
        (m.userData.full as THREE.BufferGeometry | undefined)?.dispose();
        (m.userData.coarseGeo as THREE.BufferGeometry | undefined)?.dispose();
        for (const x of [m.material].flat()) (x as THREE.Material | undefined)?.dispose();
      });
    }
    bodies.clear();
    edgeMaterials.length = 0;
    for (const t of model.things) {
      const size = vec([t.hi[0] - t.lo[0], t.hi[1] - t.lo[1], t.hi[2] - t.lo[2]]);
      const g = new THREE.BoxGeometry(size.x, size.y, size.z);
      const m = new THREE.Mesh(g, bodyMaterial(envMap));
      m.add(outline(new THREE.EdgesGeometry(g).getAttribute("position").array));
      m.userData.thing = t.id;
      m.userData.look = "";
      m.position.copy(vec(centreOf(t)));
      bodies.add(m);
    }
    for (const b of solids) {
      // the bodies the engine made: one thing for each body of the answer (a body can be moved, hidden or looked at alone), sharing the answer's points
      const owners = [...new Set(b.faces.map((f) => f.body ?? ""))];
      for (const owner of owners.length > 1 ? owners : [null]) {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(b.positions, 3));
        g.setAttribute("normal", new THREE.BufferAttribute(b.normals, 3));
        const mine = owner === null ? b.faces : b.faces.filter((f) => (f.body ?? "") === owner),
          idx =
            owner === null
              ? b.indices
              : Uint32Array.from(mine.flatMap((f) => [...b.indices.subarray(f.start, f.start + f.count)])),
          segs =
            owner === null
              ? b.edges
              : Float32Array.from(
                  b.edgeParts
                    .filter((p) => (p.body ?? "") === owner)
                    .flatMap((p) => [...b.edges.subarray(6 * p.from, 6 * p.to)]),
                );
        g.setIndex(new THREE.BufferAttribute(idx, 1));
        const m = new THREE.Mesh(g, bodyMaterial(envMap));
        m.add(outline(segs));
        m.userData.thing = b.id;
        m.userData.owner = owner ?? undefined;
        m.userData.look = "";
        m.userData.full = g;
        m.userData.shown = "full";
        bodies.add(m);
      }
    }
  };
  scene.add(bodies);
  const cut = createCutDraw(scene, bodies, renderer);
  /** Each body in the look asked for (looks.ts: the only place a body's colour and opacity are set), changed only when the look changed. */
  const lookBodies = (looks: Record<string, Look> | undefined) => {
    for (const m of bodies.children as THREE.Mesh[]) {
      const look = looks?.[m.userData.thing as string] ?? SOLID,
        key = `${look.base}/${look.mark ?? ""}`;
      if (m.userData.look === key) continue;
      m.userData.look = key;
      const sf = surfaceOf(look),
        mat = m.material as THREE.MeshPhysicalMaterial,
        em = (m.children[0] as Line2).material as LineMaterial;
      mat.color.setHex(sf.color);
      mat.opacity = sf.opacity;
      mat.transparent = sf.transparent;
      mat.depthWrite = sf.depthWrite;
      mat.needsUpdate = true;
      em.color.setHex(sf.edge);
      em.opacity = sf.edgeOpacity;
      em.transparent = sf.edgeOpacity < 1;
      em.needsUpdate = true;
    }
  };
  /** a body at its lower level (a simplified surface, no outline) or its whole, changed only when it is asked to change; the simplified surface is made the first time it is asked for */
  const levelOf = (m: THREE.Mesh, low: boolean) => {
    const full = m.userData.full as THREE.BufferGeometry | undefined;
    if (!full || (m.userData.shown === "coarse") === low) return;
    if (low) {
      let g = m.userData.coarseGeo as THREE.BufferGeometry | undefined;
      if (!g) {
        const idx = full.getIndex()!.array,
          s = coarsen(full.getAttribute("position").array, idx, (idx.length / 3) * settings.ladder.coarseShare);
        if (!s) return;
        g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.BufferAttribute(s.positions, 3));
        g.setAttribute("normal", new THREE.BufferAttribute(s.normals, 3));
        g.setIndex(new THREE.BufferAttribute(s.indices, 1));
        m.userData.coarseGeo = g;
      }
      m.geometry = g;
    } else m.geometry = full;
    m.children[0]!.visible = !low; // (the outline is the dearest part of a body: fat lines)
    m.userData.shown = low ? "coarse" : "full";
  };
  const rebuildAll = () => {
    buildBodies();
    lookBodies(undefined);
    cut.rebuild();
  };
  rebuildAll();
  return {
    rebuild: rebuildAll,
    /** at which level each body is drawn now, and whether its outline shows (what a check in a page reads) */
    levels: () =>
      (bodies.children as THREE.Mesh[])
        .filter((m) => m.userData.full)
        .map((m) => ({ thing: m.userData.thing as string, shown: m.userData.shown as string, outline: m.children[0]!.visible })),
    /** a new surface in the Solid look (the same as a body's own: a drawing that shows a body to be made uses it) */
    solid: (): THREE.Material => bodyMaterial(envMap),
    /** The bodies the engine made, as the last list given. */
    solids: () => solids,
    /** The bodies the engine made (replaced as a whole). */
    setSolids(list: readonly BodyMesh[]) {
      solids = list;
      rebuildAll();
    },
    update(d: BodiesDrawing, w: number, h: number) {
      for (const e of edgeMaterials) e.resolution.set(w, h);
      lookBodies(d.looks);
      for (const m of bodies.children as THREE.Mesh[]) {
        levelOf(m, d.coarse?.has(m.userData.thing as string) === true);
        // a body shown moved (the mover orb's draft): its own matrix; the others as they were
        if (!solids.some((b) => b.id === m.userData.thing)) continue;
        const mv =
          d.moved &&
          d.moved.body === m.userData.thing &&
          (m.userData.owner === undefined || d.moved.owners.includes(m.userData.owner as string))
            ? d.moved.matrix
            : null;
        if (mv) {
          m.matrixAutoUpdate = false;
          m.matrix.fromArray(mv);
          m.matrixWorldNeedsUpdate = true;
        } else if (!m.matrixAutoUpdate) {
          m.matrixAutoUpdate = true;
          m.matrix.identity();
          m.matrixWorldNeedsUpdate = true;
        }
      }
      cut.update(d.cut ?? null);
    },
  };
}
