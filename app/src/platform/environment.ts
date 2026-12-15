// What the page can say of the machine it runs on (`dec_feedback_and_friction` point 2): read from the browser with no permission asked. Every field is a short word or a number (`shared/usage.ts`).
import type { Environment } from "../shared/usage.ts";

type UAData = { platform?: string; mobile?: boolean; brands?: { brand: string; version: string }[] };
const word = (s: string | undefined, fallback = "unknown"): string => (s && s.trim() ? s.trim() : fallback);

function browserOf(ua: string, data: UAData | undefined): string {
  const brands = data?.brands?.filter((b) => !/not.?a.?brand|chromium/i.test(b.brand));
  if (brands?.length) return `${brands[0]!.brand} ${brands[0]!.version}`;
  const m = /(Edg|OPR|Firefox|Chrome|Version)\/(\d+)/.exec(ua);
  const name = m ? ({ Edg: "Edge", OPR: "Opera", Version: "Safari" } as Record<string, string>)[m[1]!] ?? m[1]! : "unknown";
  return m ? `${name} ${m[2]}` : "unknown";
}
function osOf(ua: string, data: UAData | undefined): string {
  if (data?.platform) return data.platform;
  return /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "unknown";
}
/** The graphics card's name as the driver gives it (the field that explains most "random" drawing faults) and the WebGL version. */
function graphics(): { gpu: string; gl: string } {
  try {
    const c = document.createElement("canvas");
    const gl = (c.getContext("webgl2") ?? c.getContext("webgl")) as WebGL2RenderingContext | null;
    if (!gl) return { gpu: "none", gl: "none" };
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    return { gpu: word(info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "", "hidden"), gl: typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext ? "webgl2" : "webgl1" };
  } catch { return { gpu: "none", gl: "none" }; }
}

export function readEnvironment(): Environment {
  const nav = navigator as Navigator & { userAgentData?: UAData; deviceMemory?: number };
  const g = graphics();
  return {
    os: osOf(nav.userAgent, nav.userAgentData), browser: browserOf(nav.userAgent, nav.userAgentData), mobile: !!nav.userAgentData?.mobile || /Mobi|Android|iPhone|iPad/.test(nav.userAgent),
    cores: nav.hardwareConcurrency || 0, memoryGb: nav.deviceMemory ?? 0,
    screenW: screen.width, screenH: screen.height, dpr: Math.round(devicePixelRatio * 100) / 100, touchPoints: nav.maxTouchPoints || 0, language: word(nav.language),
    dark: matchMedia("(prefers-color-scheme: dark)").matches, reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches, installed: matchMedia("(display-mode: standalone)").matches,
    gpu: g.gpu, gl: g.gl, workers: typeof Worker !== "undefined", sharedMemory: typeof SharedArrayBuffer !== "undefined" && (globalThis as { crossOriginIsolated?: boolean }).crossOriginIsolated === true, offscreen: typeof OffscreenCanvas !== "undefined",
    layout: "",
  };
}

/** The keyboard layout, told late and only by some browsers: the places of Q, Z, Y and A say QWERTY, QWERTZ or AZERTY (a letter key set by its place is found in another place on another layout). */
export async function readLayout(): Promise<string> {
  const kb = (navigator as Navigator & { keyboard?: { getLayoutMap?: () => Promise<Map<string, string>> } }).keyboard;
  if (!kb?.getLayoutMap) return "";
  try {
    const m = await kb.getLayoutMap();
    const [q, a, z, y] = [m.get("KeyQ"), m.get("KeyA"), m.get("KeyZ"), m.get("KeyY")];
    return q === "q" && a === "a" && z === "z" ? "qwerty" : q === "q" && z === "y" && y === "z" ? "qwertz" : q === "a" && a === "q" ? "azerty" : `${q ?? "?"}${a ?? "?"}${z ?? "?"}${y ?? "?"}`;
  } catch { return ""; }
}
