// A part not yet in the model, drawn in the world view with the body's own material while the model is put out of sight (Scan 3, `dec_scan3d`).
import * as THREE from "three";
import { settings, plainNow } from "../../shared/settings.ts";
import { bodyMaterial, worn } from "./content.ts";

export interface TrialPart { positions: Float32Array; uvs: Float32Array; triangles: Uint32Array; /** worn on the surface in place of the body's colour */ picture: HTMLCanvasElement | null }

export function createTrial(scene3: THREE.Scene, envMap: THREE.Texture, others: () => THREE.Object3D[]) {
  const group = new THREE.Group();
  scene3.add(group);
  let mesh: THREE.Mesh | null = null, shown: TrialPart | null = null, texture: THREE.Texture | null = null, pictured: HTMLCanvasElement | null = null;
  const putAway: THREE.Object3D[] = [];
  /** how much of the picture is seen, the grey it fades into, and the finish */
  const own = { photo: { value: 1 }, plain: { value: new THREE.Color() }, finish: { value: 0 } };
  const drop = (): void => { if (!mesh) return; group.remove(mesh); mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); mesh = null; };
  return {
    set(part: TrialPart | null): void {
      if (!part) {
        drop(); shown = null;
        for (const o of putAway) o.visible = true;
        putAway.length = 0;
        return;
      }
      if (!putAway.length) for (const o of others()) if (o.visible) { o.visible = false; putAway.push(o); }
      if (shown?.positions === part.positions && shown.picture === part.picture) return;
      shown = part;
      drop();
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(part.positions, 3));
      g.setAttribute("uv", new THREE.BufferAttribute(part.uvs, 2));
      g.setIndex(new THREE.BufferAttribute(part.triangles, 1));
      g.computeVertexNormals();
      const material = bodyMaterial(envMap);
      if (part.picture) {
        if (pictured !== part.picture) {
          texture?.dispose();
          texture = new THREE.CanvasTexture((pictured = part.picture));
          texture.colorSpace = THREE.SRGBColorSpace;
          texture.flipY = false; // (the corners' places are counted from the top of the picture)
          texture.anisotropy = 8;
        }
        material.map = texture;
        material.color.set(0xffffff);
        own.plain.value.setHex(settings.theme.bodyColor);
        worn(material, own);
      } else material.color.set(settings.theme.bodyColor);
      mesh = new THREE.Mesh(g, material);
      group.add(mesh);
    },
    /** The quality has changed: the clear coat follows it, as the model's own material does when it is built again. */
    refresh(): void {
      const material = mesh?.material as THREE.MeshPhysicalMaterial | undefined;
      if (!material) return;
      material.clearcoat = plainNow() ? 0 : settings.light.sheen;
      material.needsUpdate = true;
    },
    /** `photo`: how much of the picture is seen, 0 to 1; `finish`: 0 matte to 1 glossy. */
    look(photo: number, finish: number): void { own.photo.value = photo; own.finish.value = finish; },
    /** The corners of the part shown are moved, as many as it has. */
    move(positions: Float32Array): void {
      if (!mesh) return;
      const at = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      if (at.array.length !== positions.length) return;
      if (at.array !== positions) (at.array as Float32Array).set(positions);
      at.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingSphere();
    },
  };
}
