// The room that is reflected in the body (`in_157`): three.js's soft studio, with a few black panels ("dark sources", like the flags a photographer puts beside a shiny part) so the shine has
// dark as well as light in it, and moves across a face as the view turns.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { HEX } from "../../shared/style.ts";

export function studio(): THREE.Scene {
  const room = new RoomEnvironment() as unknown as THREE.Scene;
  const black = new THREE.MeshBasicMaterial({ color: HEX.black, side: THREE.DoubleSide });
  // [x, y, z, width, height, turn about the vertical axis]: tall panels standing round the middle, facing it
  for (const [x, y, z, w, h, turn] of [[-3.4, 2.2, 0.6, 3.4, 3.2, Math.PI / 2], [3.1, 2.4, -1.4, 2.6, 3.4, -Math.PI / 2], [0.6, 2.2, -3.6, 3.0, 2.6, 0],
    // (`in_2561`: more dark in the reflections for contrast: narrow tall flags between the wide ones and one toward the eye's side, so a dark band lies beside each light one)
    [-2.6, 2.4, -2.8, 1.1, 4.0, Math.PI / 4], [2.7, 2.4, 2.6, 1.1, 4.0, -Math.PI * 3 / 4], [-1.2, 2.4, 3.7, 2.2, 3.4, Math.PI], [2.4, 3.2, -3.2, 0.8, 4.4, -Math.PI / 4]] as const) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), black);
    panel.position.set(x, y, z);
    panel.rotation.y = turn;
    room.add(panel);
  }
  // (the owner: from some angles no reflection showed at all. More black, at more heights and tilts, so a face seen from almost any side has a dark band or a light one in its mirror: strips lying low
  // round the middle (the shine of a face turned down or seen from above), strips tilted over it (a face turned up), and narrow tilted ones between the standing flags)
  // [x, y, z, width, height, turn about the vertical axis, tilt about the panel's own horizontal axis]
  for (const [x, y, z, w, h, turn, tilt] of [[0, 0.5, 3.4, 4.0, 1.2, Math.PI, 0], [-3.3, 0.6, -1.2, 3.6, 1.1, Math.PI / 2, 0.3], [3.4, 0.5, 1.4, 3.6, 1.1, -Math.PI / 2, -0.3], [0.8, 0.4, -3.5, 3.4, 1.0, 0, 0.3],
    [-1.4, 4.4, 0.4, 1.4, 4.2, Math.PI / 5, -Math.PI / 2.4], [1.6, 4.4, -0.6, 1.4, 4.2, -Math.PI / 3, -Math.PI / 2.4], [0, 4.6, 1.6, 3.4, 1.2, Math.PI, -Math.PI / 2.2],
    [-3.0, 1.5, 2.4, 0.9, 3.0, Math.PI * 3 / 4, 0.25], [3.2, 1.6, -2.6, 0.9, 3.0, -Math.PI / 4, -0.25], [-0.2, 1.2, -3.4, 0.8, 2.6, 0.2, 0.2], [3.4, 1.0, 0.2, 0.8, 2.8, -Math.PI / 2, 0.2]] as const) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w, h), black);
    panel.position.set(x, y, z);
    panel.rotation.set(tilt, turn, 0, "YXZ");
    room.add(panel);
  }
  return room;
}
