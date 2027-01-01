// Make CAD (`dec_mesh_to_cad`) in the page: the mesh of an import step is read, measured on a thread of its own, and the ways it can be built again as CAD are offered in a window; the one picked is drawn
// over the model (the import's own bodies out of view unless "Show mesh" is ticked), and "Make CAD" puts it into the history as one command, the import switched off in it: one Undo brings the mesh back.
import type { Session } from "../interaction/session.ts";
import { scene as sceneOf } from "../interaction/session.ts";
import type { Scene } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import type { TrialPart } from "../ui/view/trial.ts";
import { t } from "../shared/i18n.ts";
import { units } from "../shared/units.ts";
import { applyPoint, NONE } from "../operation/frames.ts";
import { isScan, meshCadStanding, meshOfStep, type Standing } from "../interaction/meshcadtarget.ts";
import { DEFAULT_KNOBS, type Knobs, type Mesh, type Plan } from "./interaction/engine.ts";
import { commandsOf, type Refused } from "./interaction/history.ts";
import { createCadPanel, farText, sizeStep, type CadView } from "./ui/cadpanel.ts";
import { createMaker, type Maker } from "./thread.ts";
import type { Result } from "./job.ts";

export interface MeshCadHost {
  session(): Session;
  /** a part drawn in the world view beside the model; null takes it away */ show(part: TrialPart | null): void;
  /** the command run as one step of the history; the words of why not, or null when it was done */ run(command: Command): string | null;
  say(message: string): void;
  redraw(): void;
  /** kept for a help request, not shown */ fault(message: string): void;
}

/** The box of a mesh's corners: least x y z, most x y z. */
const boxOf = (v: ArrayLike<number>): number[] => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < v.length; i++) { const c = i % 3, x = v[i]!; if (x < b[c]!) b[c] = x; if (x > b[c + 3]!) b[c + 3] = x; } return b; };

interface Open {
  stepId: string; model: string; name: string; maker: Maker;
  /** where the body stands against the mesh in its step (the mesh measured is the one moved there), and the length of the mesh's box's diagonal, mm */ stands: Standing; size: number;
  /** the knobs as the person set them */ set: Knobs;
  result: Result | null; parts: (TrialPart | null)[]; wrong: string | null; waiting: boolean;
  picked: number; showMesh: boolean; /** what is drawn: the answer's number and the plan's */ serial: number; drawn: string;
}

const refusedWords = (why: Refused): string => (why === "step" ? t("The mesh is no longer in the model") : t("This shape could not be drawn as CAD: pick another row"));

export function createMeshCad(host: MeshCadHost): { open(stepId: string): void; close(): void; /** Escape: the window is put away */ escape(): void; /** at each frame: the preview drawn, and the step whose bodies are out of view for it */ frame(): { hide: string | null }; readonly active: boolean } {
  // what the steps say, not the scene's object, which is made again whenever the kernel answers (as the file doctor keys its own, `doctor-page.ts`). A long text (a mesh) is told by its length and its ends:
  // this is asked at every frame, and a mesh body's is megabytes
  const said = new WeakMap<Scene, string>();
  const short = (v: number | string): string => (typeof v === "string" && v.length > 80 ? `${v.length}:${v.slice(0, 24)}:${v.slice(-24)}` : String(v));
  const model = (): string => {
    const s = host.session().history.scene;
    let k = said.get(s);
    if (k === undefined) said.set(s, (k = s.steps.map((x) => `${x.id} ${x.type} ${x.suppressed ? 1 : 0} ${x.parts.join()} ${Object.entries(x.params).map(([n, v]) => `${n}=${short(v)}`).join()}`).join("\n")));
    return k;
  };
  let open: Open | null = null;

  const planNow = (o: Open): Plan | null => o.result?.answer.plans[o.picked] ?? null;
  const view = (o: Open): CadView => {
    const a = o.result?.answer ?? null, plan = planNow(o);
    const words = o.wrong ?? (o.waiting || !o.result ? t("Measuring the mesh") : t("{0} triangles, roughness {1}", o.result.triangles.toLocaleString("en-US"), farText(a!.noise)));
    const notes = plan ? [...plan.notes, ...(o.result?.reduced && !plan.notes.includes("reduced") ? ["reduced"] : [])] : [];
    // (the mesh itself comes first when nothing fits it as allowed: said, with what can be done about it, or the person sees a dimmed button and no reason)
    const drawn = a ? a.plans.filter((p) => p.recipe).length : 0;
    const advice = !a || o.wrong || a.plans[0]?.recipe ? null : drawn ? t("Nothing fits within the limit: the rows under Stays a mesh stand further off") : t("No CAD shape fits this mesh: try a larger Stay within");
    return { words, wrong: !!o.wrong, advice, plans: a?.plans ?? [], picked: o.picked, used: a?.knobs ?? null, set: o.set, size: a?.size ?? 0, notes, showMesh: o.showMesh, waiting: o.waiting };
  };
  const render = (): void => { if (open) panel.show(view(open)); host.redraw(); };
  // (sizes are rounded to a step of the person's unit: the engine's own is 0.5 or 1 mm, by the size of the part; in inches the like of it, unless the person set one)
  const ask = (o: Open): void => { o.waiting = true; o.wrong = null; o.maker.ask({ ...DEFAULT_KNOBS, ...o.set, ...(o.set.size < 0 && units.system === "in" ? { size: sizeStep(o.size) } : {}), off: [...o.set.off] }); render(); };

  function close(): void {
    if (!open) return;
    open.maker.close(); open = null;
    panel.close(); host.show(null); host.redraw();
  }
  const panel = createCadPanel(document.body, {
    pick: (index) => { if (!open?.result?.answer.plans[index]) return; open.picked = index; render(); },
    knob: (name, value) => { if (!open) return; open.set = { ...open.set, [name]: value }; ask(open); },
    snap: (id, on) => { if (!open) return; open.set = { ...open.set, off: on ? open.set.off.filter((x) => x !== id) : [...new Set([...open.set.off, id])] }; ask(open); },
    showMesh: (on) => { if (!open) return; open.showMesh = on; render(); },
    make: () => make(),
    close: () => close(),
  });

  function make(): void {
    const o = open, plan = o && planNow(o);
    if (!o || o.waiting || !plan?.recipe) return;
    if (o.model !== model()) return close();
    const made = commandsOf(sceneOf(host.session()), plan.recipe, { ...(o.name ? { name: o.name } : {}), replace: o.stepId, stands: o.stands });
    if ("error" in made) { host.fault(`make cad: ${made.error}`); return host.say(refusedWords(made.error)); } // i18n:ok kept for a help request, not shown
    const no = host.run(made.command);
    if (no !== null) return host.say(no || t("This shape could not be made: pick another row")); // (refused: the mesh stays, and so does the window)
    close();
    host.say(t("The mesh is now a CAD part: Undo brings the mesh back"));
  }

  return {
    open(stepId) {
      close();
      const sc = sceneOf(host.session()), step = sc.steps.find((s) => s.id === stepId && s.type === "importMesh");
      const read = step && meshOfStep(step);
      if (!step || !read) return host.say(t("This mesh could not be read"));
      // the step holds the mesh as the file had it: the body may stand elsewhere by now (moved, turned, scaled by steps after the import). The mesh is measured where the body stands, so the CAD part
      // is made there; a part changed in another way is not read at all (the ring says so on the dimmed item; this is for what the steps do not say by name)
      const stands = meshCadStanding(sc, stepId);
      if (!stands.ok) return host.say(t(stands.why));
      let mesh: Mesh = read;
      if (stands.motion !== NONE) {
        const moved = Float32Array.from(read.vertices);
        for (let i = 0; i < moved.length; i += 3) { const p = applyPoint(stands.motion, [moved[i]!, moved[i + 1]!, moved[i + 2]!]); moved[i] = p[0]; moved[i + 1] = p[1]; moved[i + 2] = p[2]; }
        mesh = { vertices: moved, triangles: read.triangles };
      }
      const box = boxOf(mesh.vertices), size = Math.hypot(box[3]! - box[0]!, box[4]! - box[1]!, box[5]! - box[2]!);
      if (!(size > 0) || !Number.isFinite(size)) return host.say(t("This mesh could not be read"));
      { // the mesh laid against the body as the model has it (its box): a cut, a push or a sculpt after the import names no body, and the part made would be the file's, not the one on the screen.
        // Not for a mesh that was smoothed, cleaned or made exact in its own step (the body is that mesh worked on), nor while the model is still being worked out (the boxes are the older model's)
        const bodies = Object.values(sc.parts).filter((p) => p.kind === "body" && !!p.id && (p.id === `x_${stepId}` || p.id.startsWith(`x_${stepId}.`)));
        const plain = !step.params.restore && !Number(step.params.smooth ?? 0) && !Number(step.params.crumbs ?? 0) && !host.session().outcome.kernel?.stale;
        if (plain && bodies.length && bodies.every((p) => p.kind === "body" && p.bbox)) {
          const has = [0, 1, 2].map((j) => Math.min(...bodies.map((p) => (p.kind === "body" ? p.bbox!.min[j]! : 0)))).concat([0, 1, 2].map((j) => Math.max(...bodies.map((p) => (p.kind === "body" ? p.bbox!.max[j]! : 0)))));
          if (has.some((x, i) => Math.abs(x - box[i]!) > Math.max(0.5, 0.02 * size))) return host.say(t("this part was changed after it was imported: undo that first"));
        }
      }
      const name = (sc.names?.[`x_${stepId}`] ?? String(step.params.name ?? "")).replace(/\.(stl|obj|3mf)$/i, "");
      const o: Open = { stepId, model: model(), name, stands: { motion: stands.motion, carried: stands.carried }, size, set: { ...DEFAULT_KNOBS, off: [] }, result: null, parts: [], wrong: null, waiting: true, picked: 0, showMesh: false, serial: 0, drawn: "", maker: null as unknown as Maker };
      o.maker = createMaker(mesh, { scan: isScan(step) }, {
        done: (result) => {
          if (open !== o) return;
          // (the row picked stays picked when the plans come again: the same level made the same way, else the best)
          const was = planNow(o), again = was ? result.answer.plans.findIndex((p) => p.level === was.level && p.recipe?.kind === was.recipe?.kind) : -1;
          o.result = result; o.waiting = false; o.wrong = null; o.serial++;
          o.picked = again >= 0 ? again : 0;
          o.parts = result.previews.map((p) => (p ? { positions: p.positions, uvs: new Float32Array((p.positions.length / 3) * 2), triangles: p.triangles, picture: null, beside: true } : null));
          render();
        },
        failed: (why) => {
          if (open !== o) return;
          if (why.detail) host.fault(`make cad: ${why.detail}`); // i18n:ok kept for a help request, not shown
          o.waiting = false; o.wrong = why.error === "empty" ? t("This mesh has no triangles") : t("This mesh could not be measured");
          render();
        },
      });
      open = o;
      panel.open();
      ask(o);
    },
    close,
    escape: close,
    frame() {
      if (open && open.model !== model()) close(); // (the steps changed under it: what it read is no longer what is there)
      if (!open) return { hide: null };
      const part = open.parts[open.picked] ?? null, key = `${open.serial}:${open.picked}`;
      if (key !== open.drawn) { open.drawn = key; host.show(part); }
      return { hide: part && !open.showMesh ? open.stepId : null };
    },
    get active(): boolean { return !!open; },
  };
}
