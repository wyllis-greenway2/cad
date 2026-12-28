# Scan capture (throwaway prototype)

**To learn:** does live guidance on the phone get better scan videos (sharp, slow, all heights covered)?

**Learned:** first phone try (Brave, 2026-12-27): counting "the picture changed" filled a height within a quarter turn,
so it now measures how far the sheet has turned (`turn.js`) and wants snapshots all round. Low views never registered,
most likely because Brave blocks motion sensors; the page now says so and lets the height be picked by hand.

## Run
With the app (`LAN=1 bash tools/preview.sh app`): the ⋯ list, "Scan 3D (trial)", or `/__fresh/` on the app's address.
On its own:
    LAN=1 bash tools/preview.sh scan-fresh/capture

Android Chrome allows the camera only on a secure address. Once, on the phone: open
`chrome://flags/#unsafely-treat-insecure-origin-as-secure`, enter the address the server prints
(`http://<laptop>:5173`), set Enabled, relaunch.

Anyone on the same network can open the page and send files while it runs. Stop it when done.

Videos land in `prototypes/scan-fresh/capture/captures/<time>/` (not committed): `bare`, `object`, `report.json`
(what the page said and when, sensor readings, errors, small snapshots, your notes, the moments worth keeping). The processing in `../fit` does not yet
read `report.json`; give it the two videos.

Turn **screen rotation lock on** before recording: the phone may then be held on its side for low views, and the video keeps
one size. Second try: low views still did not register; the cause is not known until a `report.json` comes back.

Now one dial of sides instead of three heights; the page only notes the lowest view reached and never blocks Finish.

The object is now filmed in three passes (low, middle, high), one turn each, in one video. With the tilt sensor, snapshots
count only at the pass's angle; without it the page trusts you. "Skip this pass" is always there. Not yet tried on a phone.

Full-screen version (2026-12-28): the camera fills the screen, a see-through dome of 3 rows by 12 sides fills as views
are taken (any order, no passes), one line says what to do, sending shows a percentage with the camera off. The video is
recorded at 10 frames a second to stay small. **Not tried on a phone.**
