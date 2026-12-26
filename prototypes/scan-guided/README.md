# scan-guided (throwaway, `q_photo_to_cad`)

**Meant to learn:** how the guided flow feels: it runs by itself, asks where it is unsure, and takes the person's word
(`docs/scan_pipeline_plan.md`, "Automatic first, guided when wanted").

Open `index.html` (one file; the photo does not leave the page). After editing `page.html`, `engine.mjs`, the tracer or the rule:

```bash
node prototypes/scan-guided/build.mjs
```

- Choose a photo or a sample. **Snapping** off, careful or bold; what a bolder look would add is asked as a question.
- **Done for you**: each inference, with **Not so**. **You said**: each correction, with a cross. **Undo**.
- Select pieces on the drawing to say: same size, same column or row, square, straight, one circle, keep as seen, a diameter.
- **Paint over** starts with the colour pressed on and hides glare or shadow; **Pick object** chooses which thing to trace.
- What the person said is kept by place on the photo, so it holds after painting traces the picture again.

**Checked:** syntax; the logic run in Node on four samples (corrections apply; a correction is found again after a re-trace).
**Not opened in a browser** by the AI: taps, painting and layout are untried. **Learned:** nothing yet; waiting on the owner's use.

The typed size is the part's longest length (the trace is turned level, so its width would not be the person's).

**Missing:** adding an edge that was not traced (only painting), symmetry and repeats, tilt, saving or export.
