// The colours a pinned picture gives its dots, worked on the graphics card (`dec_compute_offload`): the processor says where each dot lies in the plane the picture is thrown from,
// and the card bends that place to the picture and reads it, many at once. `compiler/texels.ts` does the same sum on the processor where the card may not or will not.
// The bend and the fading at the rim are those of `compiler/match.ts` and `compiler/skin.ts` (`falloff`); the self-test holds one to the other at a few places.
import { cardAllowed, cardFailed, setUpOnCard } from "../shared/compute.ts";
import type { Fit } from "./compiler/match.ts";
import { falloff, type Stamp } from "./compiler/skin.ts";
import type { CardColours } from "./compiler/texels.ts";

const WIDE = 2048, HIGH = 512, BUMPS = 16;

const SHADER = `#version 300 es
precision highp float; precision highp int;
uniform highp sampler2D places, picture;
uniform vec4 straight, bumps[${BUMPS}];
uniform float wide, soft;
uniform int count;
out vec4 colour;
void main() {
  vec2 q = texelFetch(places, ivec2(gl_FragCoord.xy), 0).xy;
  vec2 f = vec2(straight.x * q.x - straight.y * q.y, straight.y * q.x + straight.x * q.y) + straight.zw;
  for (int i = 0; i < count; i++) { vec2 d = q - bumps[i].xy; float r = min(1.0, length(d) / wide), k = (1.0 - r) * (1.0 - r); f += k * k * (4.0 * r + 1.0) * bumps[i].zw; }
  float t = length(f), from = 1.0 - max(0.02, soft), k = clamp((1.0 - t) / (1.0 - from), 0.0, 1.0);
  if (t >= 1.0) { colour = vec4(0.0); return; }
  float last = float(textureSize(picture, 0).x - 1);
  vec2 at = clamp(vec2(f.x / 2.0 + 0.5, 0.5 - f.y / 2.0) * last, 0.0, last);
  ivec2 a = ivec2(at), b = min(a + 1, ivec2(int(last)));
  vec2 s = at - vec2(a);
  vec4 c = mix(mix(texelFetch(picture, a, 0), texelFetch(picture, ivec2(b.x, a.y), 0), s.x), mix(texelFetch(picture, ivec2(a.x, b.y), 0), texelFetch(picture, b, 0), s.x), s.y);
  colour = vec4(c.rgb, c.a * (t <= from ? 1.0 : k * k * (3.0 - 2.0 * k)));
}`;

interface Card { run(places: Float32Array, n: number, stamp: Stamp, fit: Pick<Fit, "straight" | "wide" | "bumps">, soft: number): Uint8Array; dispose(): void }

function make(): Card | null {
  const gl = typeof OffscreenCanvas === "undefined" ? null : new OffscreenCanvas(1, 1).getContext("webgl2");
  if (!gl) return null;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  // (a card that is only the processor again would be the slower way)
  if (!cardAllowed("pins", /swiftshader|llvmpipe|software/i.test(String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "")))) return null;
  const program = gl.createProgram()!;
  for (const [kind, text] of [[gl.VERTEX_SHADER, "#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0); }"], [gl.FRAGMENT_SHADER, SHADER]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, text); gl.compileShader(shader); gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? "no program"); // i18n:ok only logged
  gl.useProgram(program);
  const texture = (unit: number): WebGLTexture => {
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    return t;
  };
  const into = texture(2);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, WIDE, HIGH);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, into, 0);
  const placed = texture(0);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RG32F, WIDE, HIGH);
  const pictured = texture(1);
  const at = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name);
  gl.uniform1i(at("places"), 0); gl.uniform1i(at("picture"), 1);
  const rows = new Float32Array(2 * WIDE * HIGH), bumps = new Float32Array(4 * BUMPS);
  let shown: Stamp | null = null;
  return {
    run(places, n, stamp, fit, soft) {
      if (n > WIDE * HIGH || fit.bumps.length > BUMPS) throw new Error("more than the card is set up for"); // i18n:ok only logged
      const high = Math.ceil(n / WIDE);
      rows.fill(0); rows.set(places.subarray(0, 2 * n));
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, placed);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, WIDE, high, gl.RG, gl.FLOAT, rows);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, pictured);
      if (shown !== stamp) { shown = stamp; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, stamp.size, stamp.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(stamp.data.buffer, stamp.data.byteOffset, stamp.data.length)); }
      gl.uniform4f(at("straight"), ...fit.straight);
      bumps.fill(0); fit.bumps.forEach((b, i) => bumps.set(b, 4 * i));
      gl.uniform4fv(at("bumps"), bumps); gl.uniform1i(at("count"), fit.bumps.length); gl.uniform1f(at("wide"), fit.wide); gl.uniform1f(at("soft"), soft);
      gl.viewport(0, 0, WIDE, high);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      const out = new Uint8Array(4 * WIDE * high);
      gl.readPixels(0, 0, WIDE, high, gl.RGBA, gl.UNSIGNED_BYTE, out);
      const wrong = gl.getError();
      if (wrong !== gl.NO_ERROR || gl.isContextLost()) throw new Error(`the graphics card gave an error ${wrong}`); // i18n:ok only logged
      return out;
    },
    dispose() { gl.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}

/** A picture of four colours read at the middle, off it, near the rim and past it: the card must say what the sum says. */
function passes(card: Card): boolean {
  const stamp: Stamp = { size: 2, data: new Uint8ClampedArray([200, 0, 0, 255, 0, 200, 0, 255, 0, 0, 200, 255, 200, 200, 200, 255]) };
  const places = [[0, 0], [-0.4, 0.3], [0.9, 0], [1.2, 0]];
  const out = card.run(Float32Array.from(places.flat()), places.length, stamp, { straight: [1, 0, 0, 0], wide: 1, bumps: [] }, 0.5);
  return places.every(([x, y], i) => {
    const t = Math.hypot(x!, y!), u = Math.max(0, Math.min(1, x! / 2 + 0.5)), v = Math.max(0, Math.min(1, 0.5 - y! / 2));
    const red = 200 * ((1 - u) * (1 - v) + u * v);
    return t >= 1 ? out[4 * i + 3] === 0 : Math.abs(out[4 * i]! - red) < 3 && Math.abs(out[4 * i + 3]! - 255 * falloff(t, 0.5)) < 3;
  });
}

let card: Card | null | undefined;

/** The card's way of colouring the dots of this picture, thrown by this fit; null where the processor is to do it. */
export function cardColours(stamp: Stamp, fit: Fit, soft: number): CardColours | null {
  card ??= setUpOnCard("pins", make, passes);
  const made = card;
  if (!made || !cardAllowed("pins", false)) return null;
  return {
    most: WIDE * HIGH,
    colour(places, n) {
      try { return made.run(places, n, stamp, fit, soft); } catch (e) { cardFailed("pins", e); card = undefined; made.dispose(); return null; }
    },
  };
}
