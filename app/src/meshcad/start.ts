// Make CAD (`dec_mesh_to_cad`) in the page: the mesh of an import step is read, measured on a thread of its own, and the ways it can be built again as CAD are offered in a window; the one picked is drawn
// over the model (the import's own bodies out of view unless "Show mesh" is ticked), and "Make CAD" puts it into the history as one command, the import switched off in it: one Undo brings the mesh back.
import type { Session } from "../interaction/session.ts";
import { scene as sceneOf } from "../interaction/session.ts";
import type { Scene, Step } from "../operation/scene.ts";
import type { Command } from "../operation/commands.ts";
import { decodeMesh, unpackShells } from "../interaction/enginefiles.ts";
import type { TrialPart } from "../ui/view/trial.ts";
import { t } from "../shared/i18n.ts";
import { DEFAULT_KNOBS, type Knobs, type Mesh, type Plan } from "./interaction/engine.ts";
import { commandsOf, type Refused } from "./interaction/history.ts";
import { createCadPanel, farText, type CadView } from "./ui/cadpanel.ts";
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

/** The triangles an import step holds, its shells joined into one mesh: a mesh body keeps them packed, a faceted solid (and one Repair mesh made exact) as plain text, a shell after a bar. */
export function meshOfStep(step: Step): Mesh | null {
  if (step.type !== "importMesh") return null;
  const data = String(step.params.data ?? "");
  let shells: { vertices: ArrayLike<number>; triangles: ArrayLike<number> }[] | null = null;
  try { shells = step.params.mesh ? unpackShells(data) : data.split("|").filter((x) => x).map((x) => decodeMesh(x)); } catch { shells = null; }
  if (!shells?.length) return null;
  const vertices = new Float32Array(shells.reduce((n, m) => n + m.vertices.length, 0)), triangles = new Uint32Array(shells.reduce((n, m) => n + m.triangles.length, 0));
  let v = 0, k = 0;
  for (const m of shells) {
    vertices.set(m.vertices, v);
    for (let i = 0; i < m.triangles.length; i++) triangles[k++] = m.triangles[i]! + v / 3;
    v += m.vertices.length;
  }
  return triangles.length >= 3 ? { vertices, triangles } : null;
}

interface Open {
  stepId: string; model: string; name: string; maker: Maker;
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
    return { words, wrong: !!o.wrong, plans: a?.plans ?? [], picked: o.picked, used: a?.knobs ?? null, set: o.set, size: a?.size ?? 0, notes, showMesh: o.showMesh, waiting: o.waiting };
  };
  const render = (): void => { if (open) panel.show(view(open)); host.redraw(); };
  const ask = (o: Open): void => { o.waiting = true; o.wrong = null; o.maker.ask({ ...DEFAULT_KNOBS, ...o.set, off: [...o.set.off] }); render(); };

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
    const made = commandsOf(sceneOf(host.session()), plan.recipe, { ...(o.name ? { name: o.name } : {}), replace: o.stepId });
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
      const mesh = step && meshOfStep(step);
      if (!step || !mesh) return host.say(t("This mesh could not be read"));
      const name = (sc.names?.[`x_${stepId}`] ?? String(step.params.name ?? "")).replace(/\.(stl|obj|3mf)$/i, "");
      const o: Open = { stepId, model: model(), name, set: { ...DEFAULT_KNOBS, off: [] }, result: null, parts: [], wrong: null, waiting: true, picked: 0, showMesh: false, serial: 0, drawn: "", maker: null as unknown as Maker };
      o.maker = createMaker(mesh, {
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
