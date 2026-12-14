---
id: dec_feedback_and_friction
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2780, in_2781, in_2784, in_2785, in_2786, in_2791, in_2792
date: 2026-12-14
depends_on:
  - dec_accounts_and_entitlement: the funnel events (signup, first save, trial end, convert, lapse) and the trial-reuse flags come from the same stream
  - prin_input_agnostic: input is recorded at the level of intents, the layer that already turns raw events into them
alternative_to:
---
# A feedback and friction system: one event stream, an environment profile, help with its path

Directed by the human (`in_2780`, `in_2781`); the layers below are the AI's proposal, approved as a whole by the go-ahead to build (`in_2785`).

**Built so far (`in_2785`):** the recorder (`app/src/shared/usage.ts`: the closed list of event kinds, the cleaning of every field, the last 200 events in memory, counts for runs of moves), the environment reader (`platform/environment.ts`), the Settings switch and the "show what would be sent" list (`ui/settings.ts`), and the first hooks in `main.ts` (intents with how they came, `key_unbound`, errors, the session's environment, the first-run notice). **Help (`in_2786`):** the ⋯ row "Help and feedback…" (and a key action) opens a window (`interaction/help.ts`, `ui/dialog.ts`): what it is about, the message, the email to answer at, and three ticks, each on by default (the project, a picture of the model taken before the window opens, the last events); the bundle (`helpBundle`) always holds the words, the email, the build, the machine, the tool, the step count and the last errors. It goes out (`platform/help-send.ts`) by a server `endpoint` if one is set, else a mail made from a short summary with the bundle saved as a file to attach, else the file alone; **the owner has given neither address yet** (`shared/settings.ts`, `support`), so today the file is saved. **Not built:** the server endpoint and the support view that shows the path as a timeline, `gesture_unhandled` is wired for a double or triple click that changed nothing (`in_2791`); the `search` kind exists in the recorder but the app has **no command search**, so nothing sends it yet (a search box would be a feature of its own, and it is also an answer to "I cannot find it"); the other gestures (a long press, a pinch, a middle-button double click) are not watched. **Friction rules (`in_2792`, `shared/friction.ts`):** nine patterns found on the events as they come, each recorded once per 30 s as a `friction` event with the tool open: the same unbound key three times in 30 s, the same unhandled gesture three times in 15 s, three errors in a minute, undo and redo back and forth (four in 20 s), an undo within 3 s of what was done three times in two minutes, a tool begun and given up within 5 s three times in 40 s, a menu or the ring opened four times with nothing done from it in 30 s, five clicks in 2 s, and a help request opened within a minute of trouble. The numbers are first guesses (`RULES`) to be tuned on real use. **Not found yet** (no event to see it from): idle with a tool open, a step deleted soon after it was made, a reload after an error. **Not built:** the dashboard, the funnel.

1. **One event stream.** Meaningful events, not pixels: tool opened or cancelled, step made, undone or deleted, error shown, menu opened, search typed, help opened, page or window opened. Each carries a time, an anonymous session id, the app version and the pointer type. One recorder module builds every event, so what is collected is read in one place; the UI calls it, it holds no logic (`inv_no_logic_in_ui`).
2. **An environment profile**, once a session and on every event, error and help request: OS and browser versions, cores and memory, screen, pixel ratio, touch, language and **keyboard layout**, the **graphics renderer and its limits**, availability of workers, shared memory and offscreen drawing, the pointer types seen (a trackpad is guessed from the shape of the wheel events). Extensions are not listable; they show by their effects (a stack from an extension's address, a blocked request to our own server, injected nodes). Errors and friction are shown broken down by these.
3. **Input at the level of intents** (`in_2781`): the intent and how it arrived, every key chord with whether a binding handled it, and **`key_unbound { chord, context }`** and `gesture_unhandled`, which rank what people expect from other CAD programs and do not find here. Typed text in fields is not recorded; a search query is (the clearest "cannot find it"). Pointer moves and frame times are counted on the device and sent as counts or histograms.
4. **Friction signals found by rule**, counted per feature: menus opened and closed with nothing chosen, searches with no result or pick, tools opened and cancelled within seconds, the same error three times in a minute, do-undo-redo, a step deleted soon after it was made, rage clicks, long idle with a tool open, a reload after an error, the tutorial closed. Thresholds are tuned on the first real users.
5. **Help**: a button that sends the person's message with the last ~200 events from a memory buffer, the environment profile, the last errors and kernel messages, the active tool and selection, the step list, and a viewport screenshot and the model file, each a visible choice, on by default; the model is the person's own and goes only with that send. The email carries a link to a support view that shows the path as a timeline and re-runs the steps; it does not carry raw logs.
6. **Conversion and renewal**: the funnel of `dec_accounts_and_entitlement`, one optional skippable question at a lapse or a cancellation ("what stopped you?"), which never stands in the way of export; the friction counts of the trial are joined to its outcome.
7. **Not collected in the routine stream:** geometry, parameter values, file and project names, typed field text. No raw input recording (mouse trails, page video); a recorded session, if ever wanted, is a separate per-session choice.
8. **Own server**, no third-party analytics script. Not used to train AI (`prin_work_never_hostage` 9).

Privacy is not a large worry for a CAD-only tool (`in_2781`); this entry stays within the promises of `prin_work_never_hostage` and the terms still need `q_legal_review_before_launch`.

Decided by the human (`in_2784`):
- **On by default**, with a switch in **Settings**; a first-run notice says it is on.
- **Anonymous.** Events carry a random session id and no account, email or name. They are tied to a person **only when sent with a help request**, which is the person asking to be known; the bundle then names the account.
- **Retention** as the AI recommended: raw events 90 days, then counts only; a help request's bundle is kept as long as the support case.
- **The terms and the privacy page must state all of this** (what is collected, anonymous by default, the help-request exception, retention, the switch, not used to train AI): added to the list of `q_legal_review_before_launch`.

Open: the first-run notice's wording; whether the funnel events of a signed-in person (trial end, convert, lapse) count as anonymous (the AI's reading: they are the account's own business records, kept apart from the usage stream and not joined to it except in counts).

## Rationale

The human wants to find friction without people reading sessions (`in_2780`). Intents and rules do that, are cheap, and compare mouse with touch. Unbound keys are the direct answer to "what do people expect that we lack". The environment profile with a breakdown is what turns "random bugs" into a graphics driver or a keyboard layout. A raw recording is heavy and not needed when the steps and events can rebuild the path.
