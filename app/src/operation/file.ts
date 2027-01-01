// The project file (`prin_graph_is_truth`, `prin_history_additive`): the base scene and the list of commands with the cursor; body parts and derived faces are not saved,
// they are rebuilt. Opening replays the commands, so undo works after opening. Plain JSON, one version number.
import type { Result } from "../shared/result.ts";
import { ok, err } from "../shared/result.ts";
import type { Scene, SceneJson } from "./scene.ts";
import { toJSON, fromJSON } from "./scene.ts";
import { UNKNOWN_COMMAND, ON_RAW_FACE, type Command } from "./commands.ts";
import type { History } from "./history.ts";
import { replaySteps, drain, shown, doneOrder, keptStepIds } from "./history.ts";

/** What made a project file (`dec_import_export_menu`, `in_528`): the app, which build of it, and when it was saved, at the top of the file so a project sent with a bug report says what it came from. Nothing reads it back but the person (and the message on opening). */
export interface About { app: string; build: string; saved: string }
export interface ProjectFile {
  format: "cad-project";
  version: 1;
  about?: About;
  base: SceneJson;
  commands: Command[];
  cursor: number;
  /** when each command was done, where that is not the order of the list (`History.order`, `in_2801`): a number for each command, so that Ctrl+Z after opening still takes back the thing last done. Not written
   *  while the list is in the order it was done, so a file with no change made in the middle is as it was; a file without it (every file saved before) is read as done in the order of its list. */
  order?: number[];
  /** The commands that do nothing because a change at an earlier step left them nothing to work on (`History.failed`, `in_2006`), by their places in `commands`: opening the file keeps them as failed, whatever
   *  they are refused with. Not written when there are none; in a file without it (every file saved before) a failed command is known by the words of its refusal (`operation/history.ts`). */
  failed?: number[];
  /** Written (1) by every file saved since a body can be linked to its sketch (`dec_sketch_body_link`, `in_3057`): a file without it is from before, and an extrusion in it with no `linked` mark is read as not linked (it counts as linked only when linked with the Link button). */
  linkMark?: 1;
}
/** What a file from before the Link button is read as: each extrusion step with no `linked` mark gets `linked: 0` (not those a gear, a planetary or the like makes by its own record, which are made again from the record). */
const LINK_MARK = 1;
const unmarked = (st: { type?: unknown; params?: Record<string, unknown> }): boolean => st.type === "extrude" && !!st.params && st.params.linked === undefined && st.params.gear === undefined && st.params.planetary === undefined;
const markedOff = <T extends { type?: unknown; params?: Record<string, unknown> }>(st: T): T => (unmarked(st) ? { ...st, params: { ...st.params, linked: 0 } } : st);
function beforeLink(base: SceneJson, commands: Command[]): { base: SceneJson; commands: Command[] } {
  const b = base as unknown as { steps?: { type?: unknown; params?: Record<string, unknown> }[] };
  const nb = Array.isArray(b.steps) ? ({ ...b, steps: b.steps.map(markedOff) } as unknown as SceneJson) : base;
  const nc = commands.map((c) => (c.type === "addStep" ? ({ ...c, step: markedOff(c.step as never) } as Command) : c));
  return { base: nb, commands: nc };
}

/** Whether the commands stand in the list in the order they were done: nothing about it is written then. */
const inOrder = (h: History): boolean => !h.order || doneOrder(h).every((v, i, o) => i === 0 || v > o[i - 1]!);
/** The numbers written: 0 for the command done first, 1 for the next (the same model worked to by another way round writes the same file). */
const ranks = (order: readonly number[]): number[] => { const rank = new Map([...order].sort((a, b) => a - b).map((v, i) => [v, i])); return order.map((v) => rank.get(v)!); };
/** Where the failed commands stand in the list (`ProjectFile.failed`). */
const failedAt = (h: History): number[] => h.commands.flatMap((c, i) => (h.failed?.has(c) ? [i] : []));
const toFile = (h: History, about?: About): ProjectFile => {
  const failed = failedAt(h);
  return { format: "cad-project", version: 1, linkMark: LINK_MARK, ...(about ? { about } : {}), base: toJSON(h.base), commands: [...h.commands], cursor: h.cursor, ...(inOrder(h) ? {} : { order: ranks(doneOrder(h)) }), ...(failed.length ? { failed } : {}) };
};
/** The `order` of a file, when it is one number for each command and no two the same; anything else is not read (the list's own order, as for a file without it). */
const orderOf = (f: Partial<ProjectFile>): { order?: number[] } => {
  const o = f.order;
  return Array.isArray(o) && Array.isArray(f.commands) && o.length === f.commands.length && o.every((v) => typeof v === "number" && Number.isFinite(v)) && new Set(o).size === o.length ? { order: o } : {};
};

/** The `failed` of a file, when it is a list (an entry that is no place in the list of commands names none). */
const failedOf = (f: Partial<ProjectFile>): { failed?: ReadonlySet<number> } => (Array.isArray(f.failed) ? { failed: new Set(f.failed) } : {});

/** Every command of the list is an object, and so is every command inside a batch (`in_4151`). */
const wholeCommands = (cs: readonly unknown[]): boolean => cs.every((c) => { if (!c || typeof c !== "object") return false; const inner = (c as { commands?: unknown }).commands; return !Array.isArray(inner) || wholeCommands(inner); });

/** The project's text read: its base, its commands and where the cursor stands; or why it is not a project. */
function readProject(text: string): Result<{ base: Scene; commands: Command[]; cursor: number; order?: number[]; failed?: ReadonlySet<number> }> {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    return err("this is not a project file (not valid JSON)");
  }
  const f = j as Partial<ProjectFile> | null;
  if (!f || f.format !== "cad-project") return err("this is not a project file");
  if (f.version !== 1) return err(`this project file is from a newer version (${String(f.version)})`);
  if (!f.base || !Array.isArray(f.commands) || typeof f.cursor !== "number") return err("this project file is damaged");
  if (!(f.cursor >= 0) || !wholeCommands(f.commands)) return err("this project file is damaged"); // (a cursor below 0 would be undone towards for ever, and a command that is no object gave the program's own error text: `in_4151`)
  try {
    const read = f.linkMark === LINK_MARK ? { base: f.base, commands: f.commands } : beforeLink(f.base, f.commands);
    return ok({ base: fromJSON(read.base), commands: read.commands, cursor: f.cursor, ...orderOf(f), ...failedOf(f) });
  } catch (e) {
    return err(`this project file is damaged: ${String((e as Error).message)}`);
  }
}

/** Read a project from text, replaying its commands through `derive` (the compiler). A file that is not ours, or does not replay, is refused with the reason. */
export function fromText(text: string, derive: (s: Scene) => Scene): Result<History> {
  return drain(fromTextSteps(text, derive));
}
/** `fromText` with a pause between commands (`replaySteps`). */
export function* fromTextSteps(text: string, derive: (s: Scene) => Scene): Generator<void, Result<History>> {
  const f = readProject(text);
  if (!f.ok) return f;
  let r: Result<History>;
  try { r = yield* replaySteps(f.value.base, f.value.commands, f.value.cursor, derive, undefined, f.value.failed); } catch (e) { return err(`this project file is damaged: ${String((e as Error).message)}`); }
  if (r.ok) return ok(openedInserting(f.value.order ? { ...r.value, order: f.value.order } : r.value));
  if (r.error === ON_RAW_FACE) return err("this project cannot be opened: it has a sketch straight on a body face"); // (what is said of the command tells how to draw, which cannot be done in a file that does not open)
  return err(r.error === UNKNOWN_COMMAND ? "this project file is damaged" : `this project file does not replay: ${r.error}`);
}
/** A project opened with its cursor before the last step is worked on there as the session that saved it did (inserting on, `dec_insert_step`): the flag is not in the file, and with it off the first new step would drop every later one. */
const openedInserting = (h: History): History => { if (h.cursor >= h.commands.length) return h; const n = { ...h, inserting: true }; return { ...n, scene: shown(n, h.scene) }; }; // (with the counter of the whole history, as `goTo` gives it)

/**
 * Whether making the model from its commands reads the body the kernel makes (`in_2100`): a relation to an edge of the body, a sketch on a face of it, a line made of its edges. Their names say `body/`. Such a
 * history can only be replayed against the answers of the kernel for each step; one that never names the body does not need them.
 */
export const readsBody = (text: string): boolean => text.includes("body/") || text.includes('"addProjection"'); // (a reference projection is made from the body, `dec_feature_project_edges`)

/**
 * A history from the scenes a replay made against the kernel's answers (`in_2100`, made where the kernel answers at once: `kernel-replay.ts`): the scenes after each command, without their body parts (`lean`), as they
 * are in a history that has been worked on for long; the scene at the cursor is made whole from its own, with whatever answer the kernel has now (`sceneAt`). The commands are the file's own, with the step ids these scenes give them (`keptStepIds`), so `failed` and the like name them.
 */
export function fromSettled(text: string, snapshots: readonly Scene[], derive: (s: Scene) => Scene, failed?: readonly (readonly [number, string])[]): Result<History> {
  const f = readProject(text);
  if (!f.ok) return f;
  const { base, cursor, order } = f.value;
  if (snapshots.length !== f.value.commands.length + 1 || cursor < 0 || cursor > f.value.commands.length) return err("this project file does not replay: the replay and the file do not agree");
  const leaned = snapshots.map((s) => (s.lean ? s : { ...s, lean: true as const }));
  const commands = f.value.commands.map((c, i) => keptStepIds(c, leaned[i]!, leaned[i + 1]!));
  const h: History = { base, commands, cursor, scene: base, snapshots: leaned, derive, ...(order ? { order } : {}), ...(failed?.length ? { failed: new Map(failed.map(([i, why]) => [commands[i]!, why] as const)) } : {}) };
  const { lean: _lean, ...whole } = leaned[cursor]! as Scene & { lean?: true };
  return ok(openedInserting({ ...h, scene: derive(whole as Scene) })); // (derived itself, not by `sceneAt`: that hands back a copy, and the compiler keeps its outcome by the very scene it made, which the session reads)
}
export const toText = (h: History, about?: About): string => JSON.stringify(toFile(h, about));

/** The `about` block of a project file's text, or null when it has none (a file saved before it) or is not a project. */
export function aboutOf(text: string): About | null {
  try {
    const a = (JSON.parse(text) as { about?: Partial<About> } | null)?.about;
    return a && typeof a.app === "string" && typeof a.build === "string" && typeof a.saved === "string" ? { app: a.app, build: a.build, saved: a.saved } : null;
  } catch { return null; }
}
