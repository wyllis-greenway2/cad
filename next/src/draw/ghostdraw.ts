// The ghosts of clearances (`dec_clearance_tool`): translucent, over the true surface where they coincide, hidden by a solid body like anything else. They are only drawn: picking is from the body's own mesh.
import * as THREE from "three";

export interface Ghost {
  /** loose triangles, x y z each */ triangles: Float32Array;
  /** pairs of points */ lines: Float32Array;
  color: number;
  opacity: number;
}

export function createGhosts(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);
  let shown: readonly Ghost[] | null = null;
  const points = (a: Float32Array) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(a, 3));
    return g;
  };
  return {
    /** the ghosts to show; drawn again only when the list is another one */
    update(list: readonly Ghost[] | null): void {
      if (list === shown) return;
      shown = list;
      for (const o of [...group.children] as THREE.Mesh[]) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
      group.clear();
      for (const g of list ?? []) {
        const skin = new THREE.Mesh(
          points(g.triangles),
          new THREE.MeshBasicMaterial({ color: g.color, transparent: true, opacity: g.opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
        );
        skin.renderOrder = 2;
        group.add(skin);
        const rim = new THREE.LineSegments(points(g.lines), new THREE.LineBasicMaterial({ color: g.color }));
        rim.renderOrder = 3;
        group.add(rim);
      }
    },
  };
}
