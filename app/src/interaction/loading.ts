// What the page does while a project is being loaded (`in_3097`): the box of each body, saved in the file for the preview, and the few things the person may do while the file is read.
import type { Scene } from "../operation/scene.ts";

export type Vec3 = [number, number, number];
export interface SavedBox { id: string; min: Vec3; max: Vec3 }
interface Answer { stale?: boolean; bbox: { min: readonly number[]; max: readonly number[] } | null; bodies?: readonly { id: string; min: readonly number[]; max: readonly number[] }[] | null }

/** The longest the page reads before it draws again (ms). */
export const READ_SLICE_MS = 30;
/** What the person may do while a file is being read: look about. The model on the page is still the one being left, so nothing may change it. */
export const WHILE_READING: ReadonlySet<string> = new Set(["hover", "hoverEnd", "orbit", "pan", "zoom", "walk", "swivel", "turn", "look", "standardView", "home", "fitAll", "resetView", "dragEnd"]);

/** Counts the reads of files that are going on, so that what would be put over by one of them can wait for the last to end (`in_3488`). */
export function createReadGate() {
  let count = 0;
  let waiting: (() => void)[] = [];
  const busy = (): boolean => count > 0;
  return {
    busy,
    /** A read begins; call what is returned when it is over (once or more: it counts once). */
    hold(): () => void {
      let open = true;
      count++;
      return () => {
        if (!open) return;
        open = false;
        if (--count) return;
        const w = waiting; waiting = [];
        for (const f of w) f();
      };
    },
    /** Resolves when no read is going on, after whoever asked for the last one has taken its answer up (that is done in the promise's own turn, so this waits a task). */
    async done(): Promise<void> {
      while (count) {
        await new Promise<void>((resolve) => waiting.push(resolve));
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    },
  };
}

/** The boxes to save with a project: one for each body shown. Null when the kernel has not answered for the model as it stands, or there is no body. */
export function boxesOf(sc: Scene, kernel: Answer | null | undefined): SavedBox[] | null {
  if (!kernel || kernel.stale) return null;
  const hidden = new Set((sc.hiddenBodies ?? []).map((r) => (sc.parts[r] as { id?: string } | undefined)?.id));
  const all = kernel.bodies?.length ? kernel.bodies : kernel.bbox ? [{ id: "model", min: kernel.bbox.min, max: kernel.bbox.max }] : [];
  const out = all.filter((b) => !hidden.has(b.id)).map((b) => ({ id: b.id, min: [...b.min] as Vec3, max: [...b.max] as Vec3 }));
  return out.length ? out : null;
}

const isPoint = (v: unknown): v is Vec3 => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === "number" && Number.isFinite(n));
/** The boxes a project file was saved with, or null (a file saved before there were any). */
export function savedBoxes(text: string): SavedBox[] | null {
  try {
    const list = (JSON.parse(text) as { boxes?: unknown }).boxes;
    if (!Array.isArray(list)) return null;
    const out = (list as SavedBox[]).filter((b) => b && typeof b.id === "string" && isPoint(b.min) && isPoint(b.max));
    return out.length ? out : null;
  } catch { return null; }
}

/** The middle and the radius of a set of boxes, for the camera to come to them. */
export function aroundBoxes(list: readonly { min: readonly number[]; max: readonly number[] }[]): { centre: Vec3; radius: number } {
  const min = [0, 1, 2].map((k) => Math.min(...list.map((b) => b.min[k]!))), max = [0, 1, 2].map((k) => Math.max(...list.map((b) => b.max[k]!)));
  return { centre: [0, 1, 2].map((k) => (min[k]! + max[k]!) / 2) as Vec3, radius: Math.max(1, Math.hypot(max[0]! - min[0]!, max[1]! - min[1]!, max[2]! - min[2]!) / 2) };
}
