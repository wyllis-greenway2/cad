# kernel-drag: a pull or push drawn from the kernel's answers alone, made smooth (`in_2543`, `in_2544`)

**Meant to learn:** where the time goes between the arrow and the kernel's picture of it, and whether the kernel's answers alone can look smooth, so that the tools worked out in the page (the sampled tool, perhaps the region) can go.

**What is here.**
- `measure.mjs` (a page; needs `npx vite --port 5210 --strictPort` in `app/`): drags `model_97`'s wall in the real app and notes every message to and from the kernel's thread. `KO=1` draws the kernel's answers alone, `CARRY=1` carries the face between answers, `MM=-2` pushes, `SHOTS=name` takes pictures, `ROWS=1` lists every answer.
- `kernel-time.mjs` (node): what one drag answer costs in the kernel, op by op.
- The switch itself is in the app, off unless asked for: `settings.preview.kernelOnly` and `.carry` (`app/src/shared/settings.ts`; `carried` and the first line of `toolOf` in `app/src/interaction/frame.ts`), turned on by ending the page's address with `?preview=kernel`. It is not prototype code imported by the app: it is app code behind a switch, to be tried by the human and then kept or taken out.

**Learned (headless Chromium, software graphics, few cores: good for comparing only).**
- `model_97`, the wall pulled, the kernel's answers alone: an answer is on the screen a median 118 to 134 ms after the arrow reached its value. Of that the kernel's own work is about 100 ms (80 to 135), the message back 18 ms, the wait for the next frame 10 ms. Nothing else is in the way: no whole answer is asked between rough ones, and the request leaves the moment the value changes.
- The kernel's 100 ms is two steps: the pull itself 30 ms (two booleans) and **the round made again after it 60 to 70 ms**, because this round does not fit as a smooth one and is made "as a region" by two more booleans. A push is 69 ms. The steps before are kept and cost nothing. Rough and lite save little here (100 ms against 115 for the whole answer).
- With the face carried (`CARRY=1`) the drawn wall is where the arrow is in every frame sampled, and the frame time does not change (median 19 ms with and without). The round beside the wall waits for the next answer (a tenth of a second).
- Not tried: asking ahead of the arrow; `model_90`; a large model (the carried copy of the mesh is made each frame the value changes; left out above 200000 points); a face whose plane holds other faces over the same place.

**Since `in_2550`:** the switch is on by default (`?preview=tool` turns it off), the pulled face and its round are lit (`litFace`), and `two-pulls.mjs` (written, not run: refused) is the page check of a first and a second pull. `measure.mjs`'s `KO` and `CARRY` now only matter when set against the default.
