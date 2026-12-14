---
id: dec_feedback_and_friction
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_2780, in_2781
date: 2026-12-14
depends_on:
  - dec_accounts_and_entitlement: the funnel events (signup, first save, trial end, convert, lapse) and the trial-reuse flags come from the same stream
  - prin_input_agnostic: input is recorded at the level of intents, the layer that already turns raw events into them
alternative_to:
---
# A feedback and friction system: one event stream, an environment profile, help with its path

Directed by the human (`in_2780`, `in_2781`); the layers below are the AI's proposal, provisional until the human approves them as a whole.

1. **One event stream.** Meaningful events, not pixels: tool opened or cancelled, step made, undone or deleted, error shown, menu opened, search typed, help opened, page or window opened. Each carries a time, an anonymous session id, the app version and the pointer type. One recorder module builds every event, so what is collected is read in one place; the UI calls it, it holds no logic (`inv_no_logic_in_ui`).
2. **An environment profile**, once a session and on every event, error and help request: OS and browser versions, cores and memory, screen, pixel ratio, touch, language and **keyboard layout**, the **graphics renderer and its limits**, availability of workers, shared memory and offscreen drawing, the pointer types seen (a trackpad is guessed from the shape of the wheel events). Extensions are not listable; they show by their effects (a stack from an extension's address, a blocked request to our own server, injected nodes). Errors and friction are shown broken down by these.
3. **Input at the level of intents** (`in_2781`): the intent and how it arrived, every key chord with whether a binding handled it, and **`key_unbound { chord, context }`** and `gesture_unhandled`, which rank what people expect from other CAD programs and do not find here. Typed text in fields is not recorded; a search query is (the clearest "cannot find it"). Pointer moves and frame times are counted on the device and sent as counts or histograms.
4. **Friction signals found by rule**, counted per feature: menus opened and closed with nothing chosen, searches with no result or pick, tools opened and cancelled within seconds, the same error three times in a minute, do-undo-redo, a step deleted soon after it was made, rage clicks, long idle with a tool open, a reload after an error, the tutorial closed. Thresholds are tuned on the first real users.
5. **Help**: a button that sends the person's message with the last ~200 events from a memory buffer, the environment profile, the last errors and kernel messages, the active tool and selection, the step list, and a viewport screenshot and the model file, each a visible choice, on by default; the model is the person's own and goes only with that send. The email carries a link to a support view that shows the path as a timeline and re-runs the steps; it does not carry raw logs.
6. **Conversion and renewal**: the funnel of `dec_accounts_and_entitlement`, one optional skippable question at a lapse or a cancellation ("what stopped you?"), which never stands in the way of export; the friction counts of the trial are joined to its outcome.
7. **Not collected in the routine stream:** geometry, parameter values, file and project names, typed field text. No raw input recording (mouse trails, page video); a recorded session, if ever wanted, is a separate per-session choice.
8. **Own server**, no third-party analytics script. Not used to train AI (`prin_work_never_hostage` 9).

Privacy is not a large worry for a CAD-only tool (`in_2781`); this entry stays within the promises of `prin_work_never_hostage` and the terms still need `q_legal_review_before_launch`.

Open: whether the stream is on unless switched off in Settings or off unless switched on (the AI's recommendation: on, with a first-run notice and an off switch; waiting for the human), and how long raw events are kept (the AI's guess: 90 days, then counts only).

## Rationale

The human wants to find friction without people reading sessions (`in_2780`). Intents and rules do that, are cheap, and compare mouse with touch. Unbound keys are the direct answer to "what do people expect that we lack". The environment profile with a breakdown is what turns "random bugs" into a graphics driver or a keyboard layout. A raw recording is heavy and not needed when the steps and events can rebuild the path.
