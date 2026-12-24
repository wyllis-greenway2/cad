// The file doctor in the page (`dec_mesh_restore`): after a mesh is imported it is looked at in a thread of its own, and when curves can be restored the bottom line offers it; the preview is drawn over the model
// (the import's own bodies out of view while the restored shape is shown) with a bar that saves it. The project is not changed by any of it.
import type { DoctorAsk, DoctorAnswer } from "./doctor-mesh.ts";
import { stlBytes, threeMfBytes } from "./interaction/enginefiles.ts";
import type { Result } from "./compiler/meshrestore/restore.ts";
import type { Notice } from "./interaction/notice.ts";
import type { Scene } from "./operation/scene.ts";
import { createDoctorBar } from "./ui/doctorbar.ts";

export interface DoctorHost {
  scene(): Scene;
  say(text: string): void;
  redraw(): void;
  save(name: string, bytes: Uint8Array, mime: string): void;
  draw(shape: { vertices: ArrayLike<number>; triangles: ArrayLike<number>; tags: ArrayLike<number> } | null): void;
  pick(x: number, y: number): number | null;
}

export function createDoctor(host: DoctorHost) {
  let worker: Worker | null = null, asked = 0;
  const waiting = new Map<number, (a: DoctorAnswer) => void>();
  const ask = (data: string, off: number[]): Promise<DoctorAnswer> => {
    if (!worker) {
      worker = new Worker(new URL("./doctor-worker.ts", import.meta.url), { type: "module" });
      worker.addEventListener("message", (e: MessageEvent<DoctorAnswer>) => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id); });
      worker.addEventListener("error", () => { for (const [id, done] of waiting) done({ id, error: "the file doctor stopped" }); waiting.clear(); worker?.terminate(); worker = null; }); // i18n:ok not shown
    }
    const id = ++asked;
    return new Promise((done) => { waiting.set(id, done); worker!.postMessage({ id, data, off } satisfies DoctorAsk); });
  };
  const stepOf = (stepId: string) => host.scene().steps.find((s) => s.id === stepId && s.type === "importMesh") ?? null;

  let offered: { stepId: string; scene: Scene } | null = null;
  let open: { stepId: string; scene: Scene; data: string; name: string; off: Set<number>; after: boolean; result: Result; drawn: string } | null = null;
  const bar = createDoctorBar(document.body, {
    show: (after) => { if (open) { open.after = after; host.redraw(); } },
    save: (format) => {
      if (!open) return;
      const { result: r, name } = open, file = `${name.replace(/\.[^.]*$/, "")}-restored.${format}`;
      host.save(file, format === "stl" ? stlBytes(r.vertices, r.triangles, name) : threeMfBytes(r.vertices, r.triangles, name), format === "stl" ? "model/stl" : "model/3mf");
    },
    close: () => close(),
  });
  const close = (): void => { if (!open) return; open = null; bar.update(null); host.draw(null); host.redraw(); };

  async function show(stepId: string): Promise<void> {
    const step = stepOf(stepId);
    if (!step) return;
    offered = null;
    const data = String(step.params.data ?? ""), scene = host.scene();
    host.say("Looking for curves");
    const a = await ask(data, []);
    if (host.scene() !== scene) return;
    host.say("");
    if ("error" in a || !a.result.curves) return host.say("No curves to restore in this mesh");
    open = { stepId, scene, data, name: String(step.params.name ?? "mesh"), off: new Set(), after: true, result: a.result, drawn: "" };
    bar.update({ curves: a.result.curves, moved: a.result.moved, after: true, changed: scene.steps.at(-1)?.id !== stepId });
    host.redraw();
  }

  return {
    /** A mesh was just imported: offered only when there is something to restore. */
    async offer(stepId: string): Promise<void> {
      const step = stepOf(stepId);
      if (!step) return;
      const scene = host.scene(), a = await ask(String(step.params.data ?? ""), []);
      if (host.scene() !== scene || "error" in a || !a.result.curves) return;
      offered = { stepId, scene };
      host.redraw();
    },
    /** The offer for the bottom line, gone once the model is changed. */
    notice(): Notice | null {
      if (offered && offered.scene !== host.scene()) offered = null;
      const o = offered;
      return o && !open ? { kind: "status", text: "Curved surfaces in this mesh can be restored", keep: true, action: { label: "Restore", title: "Restore the curves of this coarse mesh", run: () => void show(o.stepId) } } : null;
    },
    show,
    close,
    get open(): boolean { return !!open; },
    /** A click in the view while the preview is up: a teal surface is kept as it was. */
    async tap(x: number, y: number): Promise<void> {
      if (!open || !open.after) return;
      const t = host.pick(x, y), tag = t === null ? -1 : open.result.tags[t]!;
      if (tag < 0) return;
      const now = open, off = new Set([...now.off, tag]);
      const a = await ask(now.data, [...off]);
      if (open !== now || "error" in a) return;
      now.off = off; now.result = a.result; now.drawn = "";
      bar.update({ curves: a.result.curves, moved: a.result.moved, after: now.after, changed: now.scene.steps.at(-1)?.id !== now.stepId });
      host.redraw();
    },
    /** At each frame: the preview drawn, and the step whose bodies are out of view for it. A changed model puts it away. */
    frame(): { hide: string | null } {
      if (open && open.scene !== host.scene()) close();
      if (!open) return { hide: null };
      const key = open.after ? `after ${[...open.off].join()}` : "before";
      if (key !== open.drawn) {
        open.drawn = key;
        host.draw(open.after ? open.result : null);
        bar.update({ curves: open.result.curves, moved: open.result.moved, after: open.after, changed: open.scene.steps.at(-1)?.id !== open.stepId });
      }
      return { hide: open.after ? open.stepId : null };
    },
  };
}
