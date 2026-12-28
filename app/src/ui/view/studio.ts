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
  // the room is built with y up and the model has z up: it is stood upright, so its ceiling lights a top face and not a wall beside it (its own lowering, along its y, goes along z)
  room.rotation.x = Math.PI / 2;
  room.position.set(0, 0, room.position.y);
  return room;
}
