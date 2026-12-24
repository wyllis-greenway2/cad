import type { Ref } from "../shared/ref.ts";
import { translateText } from "../shared/i18n.ts";
import type { Scene } from "./scene.ts";

/**
 * A name as the app's own words: "Body 3" typed as the language shows it ("Körper 3") is the same name, since the lists show "Body 3" that way.
 */
export function plainBodyName(name: string): string {
  const n = /\d+/.exec(name)?.[0];
  return n !== undefined && translateText(`Body ${n}`) === name ? `Body ${n}` : name;
}

/**
 * The number each body without a given name goes by ("Body 2"): its place among the bodies, moved on past a number a body's given name already takes, so two bodies never go by one name (`in_3341`).
 * Worked out from the model as it is, nothing is written in the file: a file saved with two such names opens with them told apart.
 */
export function bodyNumbers(scene: Scene): Map<Ref, number> {
  const bodies = Object.values(scene.parts).filter((p) => p.kind === "body");
  const taken = new Set(bodies.flatMap((b) => { const name = typeof b.id === "string" ? scene.names?.[b.id] : undefined; return name === undefined ? [] : [plainBodyName(name)]; }));
  const out = new Map<Ref, number>();
  let last = 0;
  bodies.forEach((b, i) => {
    if (typeof b.id === "string" && scene.names?.[b.id] !== undefined) return;
    last = Math.max(i + 1, last + 1);
    while (taken.has(`Body ${last}`)) last++;
    out.set(b.ref, last);
  });
  return out;
}

/** A body as the lists name it: its given name, else its number. */
export function bodyLabel(scene: Scene, ref: Ref): string {
  const b = scene.parts[ref];
  const named = b?.kind === "body" && typeof b.id === "string" ? scene.names?.[b.id] : undefined;
  return named ?? `Body ${bodyNumbers(scene).get(ref) ?? 0}`;
}
