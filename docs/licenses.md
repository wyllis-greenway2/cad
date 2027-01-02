# Dependencies and licenses

Every dependency is recorded here before it is added (CLAUDE.md rule 10). This is a working record, not
legal advice: have an IP lawyer review it before any paid release (see `dec_human_input_log`, and the
planned licensing review).

## Policy
- **The owner's test** (`in_4283`), in their words: "we dont want to have any issues using it commercially". The lists below are how it is applied.
- **Allowed:** MIT, BSD, ISC, Apache-2.0, and similar permissive licenses. Keep the notices.
- **Allowed with care:** MPL-2.0 (file-level copyleft; fine if we don't modify the files and mostly for
  build tools), LGPL-2.1/3 (see OCCT below).
- **Not allowed:** GPL, AGPL (they would force the whole app to be open-sourced). Unknown or missing
  license: ask first.
- Ship a Licenses screen (About) listing every runtime dependency and its notice.
- Re-run `node tools/license_scan.mjs <node_modules dir>` whenever dependencies change. It exits 1 on
  GPL, AGPL or unknown licenses.

## Direct dependencies (as of 2026-11-04)

| Package | Version | License | Used in | Notes |
|---|---|---|---|---|
| replicad | 1.2.0 | MIT | `prototypes/kernel-slice`, `prototypes/sketch-extrude`, `prototypes/cad-ui`, `app/` | Friendly API over OCCT. Prototype only; we may call OCCT directly instead. |
| replicad-opencascadejs | 1.1.0 | **LGPL-2.1-only** | `prototypes/kernel-slice`, `prototypes/sketch-extrude`, `prototypes/cad-ui`, `app/` | OCCT compiled to WASM (about 23 MB, 7 MB gzipped). The LGPL obligations below apply. |
| manifold-3d | 3.5.5 | Apache-2.0 | **Used by the app** (`dec_mesh_bodies`): `app/vendor/manifold/` (its `.js`, `.wasm`, types and licence only); also `prototypes/mesh-fillet`, `prototypes/carved-box` | Mesh booleans in WebAssembly (532 KB wasm). Built with Clipper2 (Boost Software License) inside it. The npm package also installs image and model-file libraries (among them `sharp` with libvips, LGPL-3.0): they are **not** vendored and the app does not depend on the package. |
| fflate | 0.8.3 | MIT | `app/` | Deflate and inflate in plain code, for the packed text of an imported STEP or BREP (`compiler/kernel/occt/pack.mjs`). It was already there as a dependency of three; direct since 2026-11-19 (`in_1038`). |
| meshoptimizer | 1.3.0 | MIT | `app/` (`ui/view/lighten.ts`) | Simplifies a large mesh for drawing while the view moves (its index only; the corners stay the body's own). WebAssembly inside its script. Recorded before it was added. |
| prettier | 3.x | MIT | none now (was the formatter of the removed `next/`, on `archive/next-rebuild`) | Formats the TypeScript so no line is a wall of code (`in_1626`). A development dependency, never in the built app. |
| replicad-opencascadejs, our own build | 1.1.0 recipe | **LGPL-2.1-only** | `app/vendor/occt/replicad_single.wasm` (25 MB) | The same OpenCASCADE package, linked again with three more symbols bound (`IGESControl_Writer`, `IGESControl_Controller`, `IGESControl_Reader`) so that IGES can be read and written (`dec_exchange_gaps`, `in_1038`). The package's own loader script is used with it. **The LGPL points above hold, and this is how:** it is still a separate `.wasm` file loaded at run time (point 3), the build recipe is published in the repository (`tools/kernel-build/`: the package's own recipe plus the three symbols), OCCT itself is not modified, and the Licenses screen's notice for OCCT covers it. Built 2026-11-19 on the human's machine from the image `ghcr.io/taucad/opencascade.js:canary-ebd263f1-single-threaded`. |
| three | 0.187.0 | MIT | `prototypes/kernel-slice`, `prototypes/sketch-extrude`, `prototypes/cad-ui`, `prototypes/cad-ui`, `app/` | Rendering. |
| vite | 8.3.5 | MIT | `prototypes/kernel-slice`, `prototypes/sketch-extrude`, `prototypes/cad-ui`, `prototypes/cad-ui`, `app/` | Dev server and bundler; build time only. |
| three-bvh-csg | 0.0.19 | MIT | `prototypes/csg-preview` | A boolean of two triangle meshes (union, subtract) on the CPU, fast with a BVH. Prototype only (2026-12-10): to measure whether the drag preview can be the base body combined with the tool every frame. Not in `app/`. |
| three-mesh-bvh | 0.10.1 | MIT | `prototypes/csg-preview` | Bounding-volume tree over triangles; three-bvh-csg's own dependency. Prototype only. |
| DejaVu Sans, DejaVu Serif, DejaVu Sans Mono (the regular weight of each) | 2.37 | **Bitstream Vera licence** (permissive; the DejaVu changes are public domain) | `app/src/operation/fonts/` (the letter outlines of the Text tool, `dec_feature_text`, `in_2703`, `in_2704`) | Not a package: the outlines of about 330 characters of each font (Basic Latin, Latin-1, Latin Extended-A and a few signs), taken from the `.ttf` files of Debian's `fonts-dejavu-core` and `fonts-dejavu-mono` by `tools/fonts/make_font_data.mjs` and kept as data files, so the app reads no font file and needs no font library when it runs. **What the licence asks, and how it is met:** the copyright and trademark notices and the permission notice go with every copy (the full text is `app/src/operation/fonts/LICENSE-DejaVu.txt`, and each data file names it at its top; the Licenses screen, when it is built, lists it); a changed font may not be named with the words "Bitstream" or "Vera" (ours are named DejaVu, as the originals are; taking a part of the characters and writing them in another form is a change); the fonts may be sold as part of a larger program but not by themselves. Not GPL: the GPL in Debian's copyright file is for Debian's own packaging files, of which nothing is taken. No kerning table is taken. Recorded 2026-12-13, before the data files were made. |
| harfbuzzjs (HarfBuzz compiled to WASM) | 1.6.4 | MIT (harfbuzzjs); HarfBuzz itself is under the permissive "Old MIT" licence | `app/` (the PDF of a drawing: the shaping of Chinese, Japanese, Korean, Hindi, Bengali, Thai and Vietnamese words, and their glyph outlines, `in_3341`, `in_3342`) | `harfbuzz.wasm` is 444 KB (about 160 KB compressed), fetched only when a PDF needs it. The subset build in the package is not used. Recorded 2026-12-24, before it was added. |
| Noto Sans (Regular): Noto Sans, Noto Sans SC, TC, JP, KR, Devanagari, Bengali, Thai | Google Fonts static TTF, from the npm packages `@expo-google-fonts/noto-sans*` 0.4.2 / 0.4.4 | **SIL Open Font Licence 1.1** (the npm wrapper code, MIT, is not taken) | `app/vendor/fonts/*.ttf.gz` | The whole font files, unchanged, only packed with gzip (no subsetting, so no character is missing that the font has): about 17 MB in the repository and in the build. Each is a separate asset fetched only when a PDF that needs it is saved; a PDF holds only the outlines of the letters used. **What the licence asks:** the copyright notice and the licence go with every copy (`app/vendor/fonts/OFL.txt`; the Licenses screen, when it is built, lists them); the fonts are not sold by themselves; the CJK fonts carry the Reserved Font Name "Source" and are not modified. `@expo-google-fonts` is not a dependency: the `.ttf` files are copied out of its package by `tools/fonts/get_noto.mjs`. Recorded 2026-12-24, before they were added (`in_3342`). |
| opentype.js | 2.0.0 (a tool only) | MIT | `tools/fonts/make_font_data.mjs` | Reads a `.ttf` file's outlines. Used only by the tool that makes the font data files of the Text tool; **the app does not import it** and nothing of it ships because of this use. No new install: it is already in `app/node_modules` as a dependency of replicad, and the tool takes it from there. Recorded 2026-12-13 (`dec_feature_text`). |
| typescript | 5.x (dev only) | Apache-2.0 | `app/` | Type checking only (`tsc --noEmit`); nothing of it ships. Tests run TypeScript directly with Node's built-in type stripping, so no other tool is needed. Added 2026-11-05 (`in_099`). |
| @types/node | 22.x (dev only) | MIT | `app/` | Type declarations for `node:test` in the tests; nothing ships. Added 2026-11-05 (`in_099`). |
| @types/three | 0.187.x (dev only) | MIT | `app/` | Type declarations for three.js; nothing ships. Added 2026-11-05. |
| onnxruntime-web | 1.31.1 | MIT | `prototypes/line-art` (prototype only; not committed, not in `app/`) | Runs a trained model in the browser (WebAssembly, 15 MB). |
| U²-Netp weights (`u2netp.onnx`, npm `@rmbg/model-u2netp` 0.0.1; sha256 `309c8469…f4ddd8`) | u2netp | Apache-2.0 (the authors, github.com/xuebinqin/U-2-Net, as stated by `@flatsolid/bg-remove`'s notices; the npm wrapper states none) | `prototypes/line-art` (not committed) | Finds the subject of a picture, 4.6 MB. **Before any product use:** read the upstream licence itself, and what the licences of its training pictures (DUTS) allow. |
| onnxruntime-web | 1.31.1 | MIT | `app/` (Scan 3 only, `app/src/scan3d/`, `dec_scan3d`) | Runs the depth model in the browser (WebAssembly, about 14 MB, fetched only when used; where a graphics card can run it, the same package's WebGPU build, about 29 MB, in its place). Brings onnxruntime-common (MIT), flatbuffers and long (Apache-2.0), protobufjs (BSD-3-Clause), guid-typescript (ISC), platform (MIT); **as declared by the packages**. Recorded 2026-12-27, before it was added. |
| Depth Anything V2 Small, `model_fp16.onnx` (huggingface.co/onnx-community/depth-anything-v2-small; sha256 `2df6223f206b5164e21f664ace61dabeb9bb6a49b8b5a3e00510b4807d0f5b04`) | the file of 2026-12-27 | **Apache-2.0** (the authors, for the Small size only: Base, Large and Giant are CC-BY-NC-4.0 and may not be used) | `app/src/scan3d/model/` (used by Scan 3, the views scan and Scan to Sketch) | Depth from one picture, 50 MB, unchanged (the 27 MB form, first used, gave a grainy surface). The licence text and the authors go with it (`model/LICENSE.txt`). **Before any paid release:** the terms of its training pictures are not checked (595K synthetic, 62M real pictures of public datasets, some believed research-only): a lawyer's question. |
| onnxruntime-node | 1.31.1 | MIT | `app/` (the local server only, `app/scandepthserver.ts`, `dec_scan3d`; an optional dependency) | Runs the depth model natively on the machine the app is served from (about 300 MB unpacked, all platforms; its NVIDIA files are not fetched, `app/.npmrc`). Brings onnxruntime-common, adm-zip, global-agent (BSD-3-Clause), semver (ISC), type-fest (MIT or CC0-1.0), serialize-error, matcher, globalthis and their small helpers (MIT); **as declared by the packages**. Recorded 2026-12-30, before it was added. |
| Marigold Normals v1-1 weights (huggingface.co/prs-eth/marigold-normals-v1-1, about 2.5 GB, fetched by `app/scandetail/detail.py --fetch`, not in the repository) | v1-1 | **CreativeML Open RAIL++-M** (not one of the permissive licences above; taken on the owner's word, `in_4284`, `in_4286`) | `app/scandetail/` (the local server only, `dec_scan3d`) | Commercial and hosted use allowed, no fee, no claim on what it makes. **Must be done before a release:** a lawyer's clearance (`in_4283`); the licence's forbidden uses passed on in the user terms; which list binds to be settled (Marigold's own copy leaves it blank); the training sets' terms (Hypersim CC BY-SA 3.0; InteriorVerse and Sintel not seen). If the weights are ever shipped, the licence and notices go with them. |
| torch, diffusers, transformers, accelerate, safetensors (Python, installed by hand, beside numpy and pillow) | current | BSD-3-Clause (torch), Apache-2.0 (the others), as the packages declare | `app/scandetail/` | Run the model above. Not part of the built app and not given to users. torch's wheels carry other libraries (NVIDIA's among them), not checked one by one: check before any of it is shipped. Recorded 2027-01-02. |

Transitive dependencies (scan on 2026-11-04: 22 packages in the two OCCT prototypes and 22 in `cad-ui` (which now uses OCCT too, behind `src/kernel/occt/`); same license mix, no GPL/AGPL/unknown): MIT 14, ISC 3, Apache-2.0 1,
BSD-3-Clause 1, LGPL-2.1-only 1 (the OCCT build above), MPL-2.0 2. The two MPL-2.0 packages are
`lightningcss` (a CSS minifier used by Vite at build time; not shipped to users). No GPL, AGPL or
unknown licenses.

Prototype-only: opencv-python-headless (Apache-2.0; its wheel bundles FFmpeg, LGPL), onnxruntime (MIT), U-2-Net weights u2net.onnx (Apache-2.0, fetched, not committed), BiRefNet weights (MIT, fetched, not committed), openvino 2026.5.1 with openvino-telemetry (Apache-2.0; runs the depth model in the scan prototype; the telemetry, which reports to Google Analytics, is blocked before import), protobuf and grpcio-tools (BSD-3 / Apache-2.0, to read dataset files), numpy (BSD-3-Clause and similar), pillow (MIT-CMU); those two were used before this line named them. Not shipped. **Before shipping any of these:** their wheels carry other libraries (OpenCV: FFmpeg and libquadmath, LGPL; libgfortran, GPL with the GCC runtime exception; libvpx, libaom, dav1d, OpenBLAS), not yet checked one by one.

Prototype-only: opencv-python-headless (Apache-2.0; its wheel bundles FFmpeg, LGPL), onnxruntime (MIT), U-2-Net weights u2net.onnx (Apache-2.0, fetched, not committed), BiRefNet weights (MIT, fetched, not committed), protobuf and grpcio-tools (BSD-3 / Apache-2.0, to read dataset files). Not shipped.

**Used by `app/scancad/`** (`dec_video_to_cad`, 2027-01-01): numpy (BSD-3-Clause and similar) and opencv-python-headless (Apache-2.0; its wheel bundles FFmpeg, LGPL). Run on the computer that processes scans, beside the scanner's own Python; not part of the built app and not given to users. The caution above about what their wheels carry applies before either is ever shipped.

## OCCT (LGPL-2.1) obligations
OCCT can be used in closed-source commercial products if we:
1. Keep its copyright and license notices and show them in the app's Licenses screen.
2. Publish the source of any modifications we make to OCCT itself (we make none so far).
3. Let users replace the OCCT component with their own build ("relinking"). For WASM this means shipping
   OCCT as a **separate `.wasm` module** loaded by our app, not merged into our own code, and publishing
   the build recipe. Today's prototype does this by default (the `.wasm` file is a separate asset).
4. Keep our own code out of OCCT's source tree.

Open item: iOS and App Store rules make replacing libraries hard. Get legal advice before an iOS release.
The kernel stays behind our own interface (`prin_never_box_in`), so it can be swapped.

## Considered and not adopted
| Candidate | License | Verdict |
|---|---|---|
| SolveSpace libslvs (2D constraint solver) | GPLv3 | **Rejected**: would require open-sourcing the app. |
| planegcs (FreeCAD's solver) | LGPL | Not used: we write our own small solver (`dec_constraint_solver_small`). |
| Ceres Solver | BSD | Candidate for a custom solver. |
| Eigen | MPL-2.0 | Candidate math library for a custom solver. |
| opencascade.js (original package) | LGPL-2.1-only | Older (last published 2023); the replicad build is smaller and maintained. |
| Manifold | Apache-2.0 | Robust mesh booleans; mesh-only, so not a B-rep kernel. |
| clipper2-js 1.2.4 (a TypeScript port of Clipper2) | Boost Software License | **Not adopted** (`in_569`, 2026-11-16). The licence is permissive and allowed, but in a trial in Node its offset gave wrong results for a plain 10 mm square (`ClipperOffset` and `Clipper.InflatePaths` returned scrambled points, for a miter and a round join, either orientation). It was installed before this entry was written (rule 10 asks for the record first) and removed again the same session; nothing of it was committed. Offsetting is our own code in `manufacturing/core/offset.ts`. Clipper2 itself (the C++ original, Boost) or another port could be tried later. |
