// The round brush on the graphics card (`dec_spray_paint`): spraying, blending and the brush's circle. Each corner of the body is one dot of a picture; a dab is one pass over that picture, every
// corner worked out at once. Only what every WebGL2 card must have is used (float pictures read dot by dot, plain 8 bit ones drawn into, the "greater of the two" blend), and a self-test is made
// before it is trusted: on any fault `createGpuBrush` gives null and the tool paints on the processor (`shared/compute.ts`).
import * as THREE from "three";
import { setUpOnCard } from "../../shared/compute.ts";

export interface GpuSurface {
  P: Float32Array;
  N: Float32Array;
  start: Int32Array;
  near: Int32Array;
}
export type Dab = { at: readonly [number, number, number]; normal: readonly [number, number, number]; radius: number; soft: number };

/** (the pictures are this many dots across; 2048 rows of them, which every card can make, hold two million corners) */
const WIDE = 1024;
/** how many of a corner's neighbours a blend asks (a corner of a scan has six, rarely more than eight) */
const NEIGHBOURS = 8;

const VERTEX = "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }";
// (the same falling off as `falloff` of `compiler/skin.ts`; and the same rule that a corner facing right away is left: a thin wall is not painted through)
const REACH = `
uniform highp sampler2D places, faces;
uniform int count;
uniform vec3 at, normal;
uniform float radius, soft;
float reach(ivec2 dot_) {
  vec3 p = texelFetch(places, dot_, 0).xyz - at;
  float d = length(p);
  if (d >= radius || dot(texelFetch(faces, dot_, 0).xyz, normal) < -0.3 || abs(dot(p, normal)) > 0.75 * radius) return 0.0;
  float t = d / radius, from = 1.0 - max(0.02, soft);
  if (t <= from) return 1.0;
  float k = (1.0 - t) / (1.0 - from);
  return k * k * (3.0 - 2.0 * k);
}`;
const COVER = `precision highp float; precision highp int;
${REACH}
uniform float part;
out vec4 colour;
void main() {
  ivec2 dot_ = ivec2(gl_FragCoord.xy);
  if (dot_.y * ${WIDE} + dot_.x >= count) discard;
  colour = vec4(reach(dot_) * part);
}`;
const BLEND = `precision highp float; precision highp int;
${REACH}
uniform highp sampler2D now, first, second;
uniform float strength;
out vec4 colour;
void main() {
  ivec2 dot_ = ivec2(gl_FragCoord.xy);
  vec4 had = texelFetch(now, dot_, 0);
  colour = had;
  if (dot_.y * ${WIDE} + dot_.x >= count) return;
  float a = strength * reach(dot_);
  if (a <= 0.0) return;
  vec4 a4 = texelFetch(first, dot_, 0), b4 = texelFetch(second, dot_, 0);
  vec3 sum = vec3(0.0);
  float n = 0.0;
  for (int k = 0; k < ${NEIGHBOURS}; k++) {
    int j = int(k < 4 ? a4[k] : b4[k - 4]);
    if (j < 0) continue;
    sum += texelFetch(now, ivec2(j % ${WIDE}, j / ${WIDE}), 0).rgb;
    n += 1.0;
  }
  if (n > 0.0) colour = vec4(mix(had.rgb, sum / n, a), 1.0);
}`;
const COPY = `precision highp float;
uniform highp sampler2D now;
out vec4 colour;
void main() { colour = texelFetch(now, ivec2(gl_FragCoord.xy), 0); }`;

export interface GpuBrush {
  /** how much the stroke has covered each corner (in the red), for the body's material to show while it goes */
  readonly cover: THREE.Texture;
  /** what each corner may take (in the red): the Low / High choice */
  readonly mask: THREE.Texture;
  setMask(mask: Float32Array): void;
  beginSpray(): void;
  /** `build`: going over a place again adds to it, as an airbrush does */
  spray(dab: Dab, build: boolean): void;
  /** the colours (three bytes a corner) are taken up; what the blend makes of them is `colours()` */
  beginBlend(C: Uint8Array): THREE.Texture;
  blend(dab: Dab, strength: number, passes: number): THREE.Texture;
  /** four bytes a corner, read back from the card; null when the card has been lost */
  read(what: "cover" | "colours", corner?: number): Uint8Array | null;
  dispose(): void;
}

export function createGpuBrush(renderer: THREE.WebGLRenderer, s: GpuSurface): GpuBrush | null {
  return setUpOnCard("paint", () => {
    const gl = renderer.getContext(), count = s.P.length / 3, high = Math.ceil(count / WIDE);
    return gl.isContextLost() || high > Math.min(2048, renderer.capabilities.maxTextureSize) ? null : build(renderer, s, count, high);
  }, (brush) => passes(brush, s));
}

/** A dab on the first corner covers it and no corner far from it, and a blend leaves its colour a colour: else the card is not trusted. */
function passes(brush: GpuBrush, s: GpuSurface): boolean {
  const at: [number, number, number] = [s.P[0]!, s.P[1]!, s.P[2]!], normal: [number, number, number] = [s.N[0]!, s.N[1]!, s.N[2]!];
  let far = 0, most = 0;
  for (let i = 0; i < s.P.length; i += 3) { const d = Math.hypot(s.P[i]! - at[0], s.P[i + 1]! - at[1], s.P[i + 2]! - at[2]); if (d > most) { most = d; far = i / 3; } }
  const dab: Dab = { at, normal, radius: most / 4 || 1, soft: 0 };
  brush.beginSpray();
  brush.spray(dab, false);
  const near0 = brush.read("cover", 0), far0 = brush.read("cover", far);
  if (!near0 || !far0 || near0[0]! < 250 || far0[0]! > 5) return false;
  const C = new Uint8Array(s.P.length).fill(100);
  brush.beginBlend(C);
  brush.blend(dab, 1, 3);
  const near1 = brush.read("colours", 0), far1 = brush.read("colours", far);
  brush.beginSpray();
  return !!near1 && !!far1 && Math.abs(near1[0]! - 100) <= 2 && Math.abs(far1[0]! - 100) <= 2 && !faulty(brush);
}
const faults = new WeakMap<GpuBrush, () => boolean>();
const faulty = (brush: GpuBrush): boolean => faults.get(brush)?.() ?? true;

function build(renderer: THREE.WebGLRenderer, s: GpuSurface, count: number, high: number): GpuBrush {
  const made: { dispose(): void }[] = [];
  const data = <T extends THREE.DataTexture>(t: T): T => { t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; made.push(t); return t; };
  const floats = (fill: (out: Float32Array) => void): THREE.DataTexture => { const out = new Float32Array(4 * WIDE * high); fill(out); return data(new THREE.DataTexture(out, WIDE, high, THREE.RGBAFormat, THREE.FloatType)); };
  const places = floats((o) => { for (let i = 0; i < count; i++) o.set(s.P.subarray(3 * i, 3 * i + 3), 4 * i); });
  const faces = floats((o) => { for (let i = 0; i < count; i++) o.set(s.N.subarray(3 * i, 3 * i + 3), 4 * i); });
  // each corner's neighbours by their numbers, -1 where there are no more
  const lists = [new Float32Array(4 * WIDE * high).fill(-1), new Float32Array(4 * WIDE * high).fill(-1)];
  const seen: number[] = [];
  for (let i = 0; i < count; i++) {
    seen.length = 0;
    for (let k = s.start[i]!; k < s.start[i + 1]! && seen.length < NEIGHBOURS; k++) if (s.near[k]! !== i && !seen.includes(s.near[k]!)) seen.push(s.near[k]!);
    seen.forEach((j, k) => { lists[k >> 2]![4 * i + (k & 3)] = j; });
  }
  const [first, second] = lists.map((l) => data(new THREE.DataTexture(l, WIDE, high, THREE.RGBAFormat, THREE.FloatType)));
  const maskBytes = new Uint8Array(4 * WIDE * high).fill(255), mask = data(new THREE.DataTexture(maskBytes, WIDE, high));
  const upload = new Uint8Array(4 * WIDE * high), source = data(new THREE.DataTexture(upload, WIDE, high));
  const target = (): THREE.WebGLRenderTarget => { const t = new THREE.WebGLRenderTarget(WIDE, high, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); made.push(t); return t; };
  const cover = target();
  let colA = target(), colB = target();

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.of(-1, -1, 0, 3, -1, 0, -1, 3, 0), 3));
  const quad = new THREE.Mesh(geometry);
  quad.frustumCulled = false;
  const scene = new THREE.Scene(), eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  scene.add(quad);
  made.push(geometry);
  const shared = { places: { value: places }, faces: { value: faces }, count: { value: count }, at: { value: new THREE.Vector3() }, normal: { value: new THREE.Vector3() }, radius: { value: 1 }, soft: { value: 0 } };
  const material = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial => {
    const m = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });
    made.push(m);
    return m;
  };
  const coverPass = material(COVER, { ...shared, part: { value: 1 } });
  const blendPass = material(BLEND, { ...shared, now: { value: null }, first: { value: first }, second: { value: second }, strength: { value: 1 } });
  const copyPass = material(COPY, { now: { value: source } });
  coverPass.blending = THREE.CustomBlending;

  function run(into: THREE.WebGLRenderTarget, pass: THREE.ShaderMaterial): void {
    const had = renderer.getRenderTarget(), clears = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(into);
    quad.material = pass;
    renderer.render(scene, eye);
    renderer.setRenderTarget(had);
    renderer.autoClear = clears;
  }
  function empty(into: THREE.WebGLRenderTarget): void {
    const had = renderer.getRenderTarget(), colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha();
    renderer.setRenderTarget(into);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);
    renderer.setRenderTarget(had);
    renderer.setClearColor(colour, alpha);
  }
  const aim = (d: Dab): void => { shared.at.value.set(...d.at); shared.normal.value.set(...d.normal); shared.radius.value = d.radius; shared.soft.value = d.soft; };

  const brush: GpuBrush = {
    cover: cover.texture,
    mask,
    setMask(m): void { for (let i = 0; i < count; i++) maskBytes[4 * i] = Math.round(255 * m[i]!); mask.needsUpdate = true; },
    beginSpray(): void { empty(cover); },
    spray(d, builds): void {
      aim(d);
      coverPass.uniforms.part!.value = builds ? 0.25 : 1;
      // (plain: the greater of what was covered and this dab; an airbrush: this dab over what is there)
      coverPass.blendEquation = builds ? THREE.AddEquation : THREE.MaxEquation;
      coverPass.blendSrc = THREE.OneFactor;
      coverPass.blendDst = builds ? THREE.OneMinusSrcColorFactor : THREE.OneFactor;
      run(cover, coverPass);
    },
    beginBlend(C): THREE.Texture {
      for (let i = 0; i < count; i++) { upload[4 * i] = C[3 * i]!; upload[4 * i + 1] = C[3 * i + 1]!; upload[4 * i + 2] = C[3 * i + 2]!; upload[4 * i + 3] = 255; }
      source.needsUpdate = true;
      run(colA, copyPass);
      return colA.texture;
    },
    blend(d, strength, passes): THREE.Texture {
      aim(d);
      blendPass.uniforms.strength!.value = strength;
      for (let pass = 0; pass < passes; pass++) {
        blendPass.uniforms.now!.value = colA.texture;
        run(colB, blendPass);
        [colA, colB] = [colB, colA];
      }
      return colA.texture;
    },
    read(what, corner): Uint8Array | null {
      if (renderer.getContext().isContextLost()) return null;
      const all = corner === undefined, out = new Uint8Array(all ? 4 * WIDE * high : 4);
      renderer.readRenderTargetPixels(what === "cover" ? cover : colA, all ? 0 : corner % WIDE, all ? 0 : Math.floor(corner / WIDE), all ? WIDE : 1, all ? high : 1, out);
      return out;
    },
    dispose(): void { for (const m of made) m.dispose(); },
  };
  faults.set(brush, () => renderer.getContext().getError() !== 0);
  return brush;
}
