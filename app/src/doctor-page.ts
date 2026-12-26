// The file doctor in the page (`dec_mesh_restore`): after a mesh is imported it is looked at in a thread of its own, and when curves can be restored the bottom line offers it; the preview is drawn over the model
// (the import's own bodies out of view while the restored shape is shown) with a bar that applies it: the import is then an exact solid in the project (`restore` on its step, the mesh kept).
import type { DoctorAsk, DoctorAnswer, DoctorResult } from "./doctor-mesh.ts";
import type { Notice } from "./interaction/notice.ts";
import type { Scene } from "./operation/scene.ts";
import { doctorData } from "./interaction/doctormesh.ts";
import { createDoctorBar } from "./ui/doctorbar.ts";

export interface DoctorHost {
  scene(): Scene;
  say(text: string): void;
  redraw(): void;
  /** The import step is made as an exact solid from now on; the words of why not, or null. */
  apply(stepId: string, off: string): string | null;
  draw(shape: { vertices: ArrayLike<number>; triangles: ArrayLike<number>; tags: ArrayLike<number> } | null): void;
  pick(x: number, y: number): number | null;
}

// a mesh already fine has nothing to gain: a restored one read back moves about 0.01 mm (`restore` cuts to that), a coarse one ten times that
const worth = (r: DoctorResult): boolean => r.curves > 0 && r.moved > 0.03;
// one already fine that has curved surfaces, every triangle made out, is offered as a solid part instead (a box of flat faces can be pushed and pulled as it is, so it is not offered one)
const solidable = (r: DoctorResult): boolean => !worth(r) && r.curved > 0 && r.left === 0;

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
  // what the steps say, not the scene's object: the scene is made again whenever the kernel answers (as `frame.ts` keys its own), and the offer was gone the moment the imported body was built
  const said = new WeakMap<Scene, string>();
  const model = (): string => { const s = host.scene(); let k = said.get(s); if (k === undefined) said.set(s, (k = JSON.stringify(s.steps))); return k; };
  const stepOf = (stepId: string) => host.scene().steps.find((s) => s.id === stepId && s.type === "importMesh") ?? null;

  let offered: { stepId: string; model: string; fine: boolean } | null = null;
  let open: { stepId: string; model: string; data: string; name: string; off: Set<number>; after: boolean; result: DoctorResult; fine: boolean; drawn: string } | null = null;
  const bar = createDoctorBar(document.body, {
    show: (after) => { if (open) { open.after = after; host.redraw(); } },
    apply: () => {
      if (!open) return;
      const { stepId, off, fine } = open;
      close();
      const no = host.apply(stepId, [...off].join());
      host.say(no ?? (fine ? "It is now a solid part" : "Restored: it is now a solid part"));
    },
    close: () => close(),
  });
  const close = (): void => { if (!open) return; open = null; bar.update(null); host.draw(null); host.redraw(); };

  async function show(stepId: string): Promise<void> {
    const step = stepOf(stepId);
    if (!step) return;
    offered = null;
    const data = doctorData(step), was = model();
    if (data === null) return;
    host.say("Looking for curves");
    const a = await ask(data, []);
    if (model() !== was) return;
    host.say("");
    if ("error" in a) return host.say("No curves to restore in this mesh");
    const fine = !worth(a.result); // (nothing to smooth: what is left to do is to make it a solid part)
    open = { stepId, model: was, data, name: String(step.params.name ?? "mesh"), off: new Set(), after: true, result: a.result, fine, drawn: "" };
    bar.update({ curves: a.result.curves, moved: a.result.moved, after: true, fine, unsure: a.result.left > 0 });
    host.redraw();
  }

  return {
    /** A mesh was just imported: offered only when there is something to restore. */
    async offer(stepId: string): Promise<void> {
      const step = stepOf(stepId);
      const data = step && doctorData(step);
      if (data === null) return;
      const was = model(), a = await ask(data, []);
      if (model() !== was || "error" in a || !(worth(a.result) || solidable(a.result))) return;
      offered = { stepId, model: was, fine: !worth(a.result) };
      host.redraw();
    },
    /** The offer for the bottom line, gone once the model is changed. */
    notice(): Notice | null {
      if (offered && offered.model !== model()) offered = null;
      const o = offered;
      if (!o || open) return null;
      return o.fine ? { kind: "status", text: "This mesh can be made a solid part", keep: true, action: { label: "Make solid", title: "Make this part a solid", run: () => void show(o.stepId) } }
        : { kind: "status", text: "Curved surfaces in this mesh can be restored", keep: true, action: { label: "Restore", title: "Restore the curves of this coarse mesh", run: () => void show(o.stepId) } };
    },
    show,
    close,
    get open(): boolean { return !!open; },
    /** A click in the view while the preview is up: a teal surface is kept as it was. */
    async tap(x: number, y: number): Promise<void> {
      if (!open || !open.after || open.fine) return;
      const t = host.pick(x, y), tag = t === null ? -1 : open.result.tags[t]!;
      if (tag < 0) return;
      const now = open, off = new Set([...now.off, tag]);
      const a = await ask(now.data, [...off]);
      if (open !== now || "error" in a) return;
      now.off = off; now.result = a.result; now.drawn = "";
      bar.update({ curves: a.result.curves, moved: a.result.moved, after: now.after, fine: now.fine, unsure: a.result.left > 0 });
      host.redraw();
    },
    /** At each frame: the preview drawn, and the step whose bodies are out of view for it. A changed model puts it away. */
    frame(): { hide: string | null } {
      if (open && open.model !== model()) close();
      if (!open) return { hide: null };
      const key = open.after ? `after ${[...open.off].join()}` : "before";
      if (key !== open.drawn) {
        open.drawn = key;
        host.draw(open.after ? open.result : null);
        bar.update({ curves: open.result.curves, moved: open.result.moved, after: open.after, fine: open.fine, unsure: open.result.left > 0 });
      }
      return { hide: open.after ? open.stepId : null };
    },
  };
}
