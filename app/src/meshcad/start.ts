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
import { DEFAULT_KNOBS, prepared, videoPlan, type Knobs, type Mesh, type Plan, type Prepared, type VideoFile } from "./interaction/engine.ts";
import { buildRecipe, commandsOf, type Refused } from "./interaction/history.ts";
import { createCadPanel, farText, sizeStep, type CadView } from "./ui/cadpanel.ts";
import { createMaker, type Maker } from "./thread.ts";
import { previewOf, type Result } from "./job.ts";

export interface MeshCadHost {
  session(): Session;
  /** a part drawn in the world view beside the model; null takes it away */ show(part: TrialPart | null): void;
  /** the last command taken back */ undo(): void;
  /** the model once the kernel has answered; null when the person has done something else meanwhile */ settled(): Promise<{ scene: Scene; failed: boolean; gone?: boolean } | null>;
  /** the command run as one step of the history; the words of why not, or null when it was done */ run(command: Command): string | null;
  say(message: string): void;
  /** the CAD recipes read from a scan's video (`dec_video_to_cad`); "working": ask again; null: there are none */ videoPlans(scan: string): Promise<VideoFile | "working" | null>;
  redraw(): void;
  /** the app's one wait sign, the turning ring with these words; the answer ends it */ wait(label: string): () => void;
  /** kept for a help request, not shown */ fault(message: string): void;
}

/** The box of a mesh's corners: least x y z, most x y z. */
const boxOf = (v: ArrayLike<number>): number[] => { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < v.length; i++) { const c = i % 3, x = v[i]!; if (x < b[c]!) b[c] = x; if (x > b[c + 3]!) b[c + 3] = x; } return b; };

interface Open {
  /** ends the wait sign for the measuring */ measuring: (() => void) | null; /** the last outcome said on the message line, not said twice */ said: string;
  stepId: string; model: string; name: string; maker: Maker;
  /** where the body stands against the mesh in its step (the mesh measured is the one moved there), and the length of the mesh's box's diagonal, mm */ stands: Standing; size: number;
  /** the knobs as the person set them */ set: Knobs;
  result: Result | null; rows: Row[]; video: Video; wrong: string | null; waiting: boolean;
  picked: number; /** whether the person picked a row: else the first stays picked as rows come */ chose: boolean; showMesh: boolean; /** what is drawn: the answer's number and the plan's */ serial: number; drawn: string;
}

/** How often the server is asked again while it reads the video, and for how long at most, ms. */
const ASK_VIDEO = 3000, ASK_VIDEO_MOST = 10 * 60 * 1000;

const partOf = (p: { positions: Float32Array; triangles: Uint32Array } | null): TrialPart | null => (p ? { positions: p.positions, uvs: new Float32Array((p.positions.length / 3) * 2), triangles: p.triangles, picture: null, beside: true } : null);

/** One row of the window: a plan and the part drawn for it. */
interface Row { plan: Plan; part: TrialPart | null }
/** What was read from the video, and what laying it needs: the imported mesh, the mesh measured made ready, and how the body was moved. */
interface Video { file: VideoFile | null; asked: boolean; reading: boolean; imported: Mesh; mesh: Mesh; ready: Prepared | null; timer: ReturnType<typeof setTimeout> | null; /** ends the wait sign for the reading */ wait: (() => void) | null }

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

  const planNow = (o: Open): Plan | null => o.rows[o.picked]?.plan ?? null;

  /** The rows of the window: the video's plans that fit its outlines, the mesh's plans, the video's others before "Stays a mesh". The row the person picked stays picked. */
  function layRows(o: Open): void {
    const result = o.result;
    if (!result) return;
    const was = planNow(o);
    const mesh: Row[] = result.answer.plans.map((plan, i) => ({ plan, part: partOf(result.previews[i] ?? null) }));
    const fit: Row[] = [], far: Row[] = [], v = o.video, knobs = { ...DEFAULT_KNOBS, ...o.set, off: [...o.set.off] };
    // (a level of smooth skin or of mesh asked for: the video has neither)
    if (v.file && knobs.level !== 3 && knobs.level !== 4) {
      const motion = o.stands.motion, place = { sheet: v.file.sheet, k: motion.k, move: (p: [number, number, number]): [number, number, number] => { const q = applyPoint(motion, p); return [q[0], q[1], q[2]]; } };
      for (const given of [...v.file.plans].sort((a, b) => Math.max(a.misfit.model_to_seen, a.misfit.seen_to_model) - Math.max(b.misfit.model_to_seen, b.misfit.seen_to_model))) {
        v.ready ??= prepared(v.mesh);
        const plan = videoPlan(given, v.imported, v.ready, place, knobs);
        if (typeof plan === "string") host.fault(`make cad: video plan not used: ${plan}`); // i18n:ok kept for a help request, not shown
        else (given.fits ? fit : far).push({ plan, part: partOf(previewOf(plan.recipe!, result.answer.size)) });
      }
    }
    const last = mesh.findIndex((r) => r.plan.level === 4), cut = last < 0 ? mesh.length : last;
    o.rows = [...fit, ...mesh.slice(0, cut), ...far, ...mesh.slice(cut)];
    // (the same way of making it, from the same source, else the first)
    const again = was && o.chose ? o.rows.findIndex((r) => r.plan.from === was.from && r.plan.level === was.level && r.plan.recipe?.kind === was.recipe?.kind) : -1;
    o.picked = again >= 0 ? again : 0;
    o.serial++;
  }

  /** Says on the message line how it came out, once the mesh is measured and the video is read. */
  function report(o: Open): void {
    const a = o.result?.answer;
    if (o.waiting || o.video.reading) return;
    const plans = o.rows.map((r) => r.plan), fromVideo = plans.some((p) => p.from === "video");
    // (a mesh that nothing fits as allowed: said with what can be done about it, or the person sees a dimmed button and no reason)
    const text = o.wrong ?? (!a ? "" : !plans[0]?.recipe ? (plans.some((p) => p.recipe) ? t("Nothing fits within the limit: the rows under Stays a mesh stand further off") : t("No CAD shape fits this mesh: try a larger Stay within"))
      : fromVideo ? t("Shapes read from the video are listed") : o.video.asked ? t("The video gave no CAD shape") : "");
    const shown = o.rows[o.picked]?.plan.recipe, joins = !!shown && (shown.kind === "revolve" || shown.kind === "prism") && [...(shown.sweeps ?? []), ...(shown.turns ?? [])].some((x) => x.fillet);
    const said = !text && joins ? t("The preview is sharp: Make CAD rounds the joins") : text;
    if (said && said !== o.said) { o.said = said; host.say(said); }
  }

  /** Asks for what the video gave, again while the server reads it; any failure leaves the window as it is without. */
  function askVideo(o: Open, scan: string, since = Date.now()): void {
    o.video.asked = o.video.reading = true;
    o.video.wait ??= host.wait(t("Reading the video…"));
    void host.videoPlans(scan).catch(() => null).then((got) => {
      if (open !== o) return;
      const reading = got === "working" && Date.now() - since < ASK_VIDEO_MOST;
      o.video.reading = reading;
      if (reading) o.video.timer = setTimeout(() => askVideo(o, scan, since), ASK_VIDEO);
      else { o.video.wait?.(); o.video.wait = null; if (got && got !== "working") { o.video.file = got; layRows(o); } report(o); }
      render();
    });
  }
  const view = (o: Open): CadView => {
    const a = o.result?.answer ?? null, plan = planNow(o);
    const words = o.wrong || o.waiting || !o.result ? null : t("{0} triangles, roughness {1}", o.result.triangles.toLocaleString("en-US"), farText(a!.noise));
    const notes = plan ? [...plan.notes, ...(o.result?.reduced && !plan.notes.includes("reduced") ? ["reduced"] : [])] : [];
    const plans = o.rows.map((r) => r.plan);
    return { words, plans, picked: o.picked, used: a?.knobs ?? null, set: o.set, size: a?.size ?? 0, notes, showMesh: o.showMesh, waiting: o.waiting };
  };
  const render = (): void => { if (open) panel.show(view(open)); host.redraw(); };
  // (sizes are rounded to a step of the person's unit: the engine's own is 0.5 or 1 mm, by the size of the part; in inches the like of it, unless the person set one)
  const ask = (o: Open): void => { o.waiting = true; o.wrong = null; o.measuring ??= host.wait(t("Measuring the mesh")); o.maker.ask({ ...DEFAULT_KNOBS, ...o.set, ...(o.set.size < 0 && units.system === "in" ? { size: sizeStep(o.size) } : {}), off: [...o.set.off] }); render(); };

  function close(): void {
    if (!open) return;
    if (open.video.timer !== null) clearTimeout(open.video.timer);
    open.measuring?.(); open.video.wait?.();
    open.maker.close(); open = null;
    panel.close(); host.show(null); host.redraw();
  }
  const panel = createCadPanel(document.body, {
    pick: (index) => { if (!open?.rows[index]) return; open.picked = index; open.chose = true; report(open); render(); },
    knob: (name, value) => { if (!open) return; open.set = { ...open.set, [name]: value }; ask(open); },
    snap: (id, on) => { if (!open) return; open.set = { ...open.set, off: on ? open.set.off.filter((x) => x !== id) : [...new Set([...open.set.off, id])] }; ask(open); },
    showMesh: (on) => { if (!open) return; open.showMesh = on; render(); },
    make: () => make(),
    close: () => close(),
  });

  let making = false;
  /** Make CAD pressed: the window goes, the wait sign is up until the part is built (and looked at: `buildRecipe`). */
  function make(): void {
    const o = open, plan = o && planNow(o);
    if (!o || o.waiting || making || !plan?.recipe) return;
    if (o.model !== model()) return close();
    const before = sceneOf(host.session()), recipe = plan.recipe;
    const made = commandsOf(before, recipe, { ...(o.name ? { name: o.name } : {}), replace: o.stepId, stands: o.stands });
    if ("error" in made) { host.fault(`make cad: ${made.error}`); return host.say(refusedWords(made.error)); } // i18n:ok kept for a help request, not shown
    making = true;
    close();
    const done = host.wait(t("Making the CAD part"));
    // (a moment first, so the sign is painted before the kernel is asked)
    void new Promise((go) => setTimeout(go, 60)).then(() => buildRecipe(made, recipe, before, host)).then((got) => {
      if (typeof got === "object") return host.say(got.why || t("This shape could not be made: pick another row")); // (nothing was done: the mesh stays)
      host.say(got === "sharp" ? t("Made CAD, with sharp joins: Undo brings the mesh back") : t("The mesh is now a CAD part: Undo brings the mesh back"));
    }).finally(() => { making = false; done(); });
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
      const o: Open = { stepId, model: model(), name, stands: { motion: stands.motion, carried: stands.carried }, size, measuring: null, said: "", set: { ...DEFAULT_KNOBS, off: [] }, result: null, rows: [], video: { file: null, asked: false, reading: false, imported: read, mesh, ready: null, timer: null, wait: null }, wrong: null, waiting: true, picked: 0, chose: false, showMesh: false, serial: 0, drawn: "", maker: null as unknown as Maker };
      o.maker = createMaker(mesh, { scan: isScan(step) }, {
        done: (result) => {
          if (open !== o) return;
          o.result = result; o.waiting = false; o.wrong = null;
          o.measuring?.(); o.measuring = null;
          layRows(o);
          report(o);
          render();
        },
        failed: (why) => {
          if (open !== o) return;
          if (why.detail) host.fault(`make cad: ${why.detail}`); // i18n:ok kept for a help request, not shown
          o.waiting = false; o.wrong = why.error === "empty" ? t("This mesh has no triangles") : t("This mesh could not be measured");
          o.measuring?.(); o.measuring = null;
          report(o);
          render();
        },
      });
      open = o;
      panel.open();
      ask(o);
      if (typeof step.params.videoScan === "string") askVideo(o, step.params.videoScan);
    },
    close,
    escape: close,
    frame() {
      if (open && open.model !== model()) close(); // (the steps changed under it: what it read is no longer what is there)
      if (!open) return { hide: null };
      const part = open.rows[open.picked]?.part ?? null, key = `${open.serial}:${open.picked}`;
      if (key !== open.drawn) { open.drawn = key; host.show(part); }
      return { hide: part && !open.showMesh ? open.stepId : null };
    },
    get active(): boolean { return !!open; },
  };
}
