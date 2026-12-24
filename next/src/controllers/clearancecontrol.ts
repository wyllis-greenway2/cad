// The clearance tool (`dec_clearance_tool`): holds the model's clearances, whether the tool is open and which group it shows; picks faces in its see-through view; says what ghosts to draw and what the panel shows.
// Changes go to undo through the host. It uses the page's one selection (faces of a body).
import { settings } from "../settings.ts";
import { idKey, type Id } from "../engine/kernel/id.ts";
import { facesAlong } from "../interaction/pick.ts";
import { addGroup, assign, groupOf, lostFaces, noClearances, valueOf, type Clearances, type Group } from "../interaction/clearance.ts";
import { adjusted, ghostOf } from "../interaction/offsetmesh.ts";
import { amountWords, readout, shapeOf, type Line } from "../interaction/clearmeasure.ts";
import type { Ghost } from "../draw/ghostdraw.ts";
import type { BodyMesh, FaceInfo } from "../app/studio.ts";
import type { Viewport } from "../view/camera.ts";
import type { Selection as Store } from "./selection.ts";

export interface ClearanceHost {
  view(): Viewport;
  meshes(): readonly BodyMesh[];
  selection: Store;
  /** a change was made: one step for undo */
  record(label: string, merge?: string): void;
}
/** what the panel shows */
export interface PanelState {
  open: boolean;
  data: Clearances;
  /** the one group shown in the tool (null: all) */ only: string | null;
  thicker: boolean;
  /** how many faces are picked */ picked: number;
  /** the group all picked faces are in ("": none of them is in one; null: they differ, or nothing is picked) */ pickedGroup: string | null;
  lines: Line[];
  /** group name → faces of it that are on no body now */ lost: Record<string, number>;
}

export function createClearanceControl(host: ClearanceHost) {
  let data: Clearances = noClearances(),
    open = false,
    only: string | null = null,
    thicker = true,
    last: { x: number; y: number } | null = null; // (where the last click in the tool was: a click again there takes the face behind)
  let cache: { meshes: readonly BodyMesh[]; data: Clearances; pick: string; open: boolean; only: string | null; thicker: boolean; ghosts: Ghost[] | null } | null = null;

  let told: { key: readonly unknown[]; state: PanelState } | null = null; // (the panel's words are worked out when something changed, not each picture)

  const picked = (): FaceInfo[] => host.selection.body()?.faces ?? [];
  const pickedMesh = (): BodyMesh | undefined => host.meshes().find((m) => m.id === host.selection.body()?.body);
  const ids = (): Id[] => picked().map((f) => f.ref);
  /** the groups whose ghosts show: in the tool the chosen one or all; else those of the picked faces */
  const shownGroups = (): Group[] => {
    if (open) return data.groups.filter((g) => only === null || g.name === only);
    return data.groups.filter((g) => picked().some((f) => groupOf(data, f.ref) === g));
  };
  const build = (): Ghost[] | null => {
    const shown = shownGroups();
    if (!shown.length) return null;
    const look = settings.clearance,
      marked = new Set(picked().map((f) => f.id)),
      out: Ghost[] = [];
    for (const m of host.meshes()) {
      const groups = m.faces.map((f) => groupOf(data, f.ref)),
        moved = adjusted(m, groups.map((g) => valueOf(data, g) * (thicker ? look.thicker : 1)));
      m.faces.forEach((f, i) => {
        const g = groups[i],
          v = valueOf(data, g);
        if (!g || !v || !shown.includes(g)) return;
        out.push({ ...ghostOf(m, moved, f), color: v > 0 ? look.adds : look.removes, opacity: marked.has(f.id) ? look.pickedOpacity : look.opacity });
      });
    }
    return out;
  };

  return {
    data: (): Clearances => data,
    /** what undo, redo, a file opened or a new model bring back */
    restore(next: Clearances): void {
      data = next;
      if (only !== null && !data.groups.some((g) => g.name === only)) only = null;
    },
    change(next: Clearances, label: string, merge?: string): void {
      if (next === data) return;
      data = next;
      if (only !== null && !data.groups.some((g) => g.name === only)) only = null;
      host.record(label, merge);
    },
    /** put the picked faces in a group (null: take them out) */
    assignPicked(group: string | null): void {
      if (!picked().length) return;
      this.change(assign(data, ids(), group), group === null ? "Remove from group" : "Add to group");
    },
    /** a new group, shown; faces picked that are in no group go into it, in the same step */
    newGroup(name: string): boolean {
      let next = addGroup(data, name);
      if (next === data) return false;
      if (picked().length && picked().every((f) => !groupOf(data, f.ref))) next = assign(next, ids(), name.trim());
      this.change(next, "Add group");
      only = name.trim();
      return true;
    },
    isOpen: (): boolean => open,
    open(): void {
      open = true;
      last = null;
      const f = picked()[0];
      only = f ? (groupOf(data, f.ref)?.name ?? null) : null;
    },
    close(): boolean {
      if (!open) return false;
      open = false;
      return true;
    },
    show(group: string | null): void {
      only = group;
    },
    setThicker(on: boolean): void {
      thicker = on;
    },
    /** a click in the tool: the face in front; again on the same place, the one behind it; Shift adds a face of the same body or takes it out */
    click(x: number, y: number, shift: boolean): void {
      const { cam, w, h } = host.view(),
        stack = facesAlong(host.meshes(), cam, w, h, x, y),
        cur = host.selection.body();
      const again = !!last && Math.hypot(x - last.x, y - last.y) < 5;
      last = { x, y };
      if (!stack.length) {
        if (!shift) host.selection.clear();
        return;
      }
      const now = cur ? stack.findIndex((s) => s.body === cur.body && cur.faces.some((f) => f.id === s.face.id)) : -1,
        hit = stack[!shift && again && now >= 0 ? (now + 1) % stack.length : 0]!;
      let faces = [hit.face];
      if (shift && cur && cur.body === hit.body)
        faces = cur.faces.some((f) => f.id === hit.face.id) ? cur.faces.filter((f) => f.id !== hit.face.id) : [...cur.faces, hit.face];
      if (!faces.length) host.selection.clear();
      else host.selection.setBody({ body: hit.body, faces, edges: [], vertices: [], whole: [], at: hit.point });
    },
    /** the ghosts to draw now; the same list while nothing changed */
    ghosts(): readonly Ghost[] | null {
      const meshes = host.meshes(),
        pick = picked().map((f) => f.id).join("|");
      if (!cache || cache.meshes !== meshes || cache.data !== data || cache.pick !== pick || cache.open !== open || cache.only !== only || cache.thicker !== thicker)
        cache = { meshes, data, pick, open, only, thicker, ghosts: build() };
      return cache.ghosts;
    },
    panel(): PanelState {
      const key = [host.meshes(), data, picked().map((f) => f.id).join("|"), open, only, thicker];
      if (told && told.key.every((k, i) => k === key[i])) return told.state;
      const faces = picked(),
        mesh = pickedMesh(),
        groups = faces.map((f) => groupOf(data, f.ref)?.name ?? ""),
        pickedGroup = groups.length && groups.every((g) => g === groups[0]) ? groups[0]! : null;
      const present = host.meshes().flatMap((m) => m.faces.map((f) => f.ref));
      let lines: Line[] = [];
      if (mesh && faces.length && faces.length <= 2)
        lines = readout(faces.map((f) => ({ shape: shapeOf(mesh, f), amount: valueOf(data, groupOf(data, f.ref)) })));
      else if (faces.length) {
        const amounts = faces.map((f) => valueOf(data, groupOf(data, f.ref)));
        lines = [{ label: "Clearance", value: amounts.every((a) => a === amounts[0]) ? amountWords(amounts[0]!) : "differs between these faces" }];
      }
      const state: PanelState = {
        open,
        data,
        only,
        thicker,
        picked: faces.length,
        pickedGroup,
        lines,
        lost: Object.fromEntries(data.groups.map((g) => [g.name, lostFaces(g, present)])),
      };
      told = { key, state };
      return state;
    },
    /** for checks */
    debug: () => ({ open, only, faces: ids().map(idKey), data }),
  };
}
export type ClearanceControl = ReturnType<typeof createClearanceControl>;
