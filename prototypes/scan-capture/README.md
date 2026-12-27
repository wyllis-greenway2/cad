# Scan capture (throwaway prototype)

**To learn:** does live guidance on the phone get better scan videos (sharp, slow, all heights covered)?

**Learned:** nothing yet; not tried on a phone.

## Run
    LAN=1 bash tools/preview.sh scan-capture

Android Chrome allows the camera only on a secure address. Once, on the phone: open
`chrome://flags/#unsafely-treat-insecure-origin-as-secure`, enter the address the server prints
(`http://<laptop>:5173`), set Enabled, relaunch.

Anyone on the same network can open the page and send files while it runs. Stop it when done.

Videos land in `prototypes/scan-capture/captures/<time>/` (not committed): `bare`, `object`, `report.json`
(what the page said and when, sensor readings, errors, small snapshots, your notes, the moments worth keeping). The processing in `../cup_scan_fit` does not yet
read `report.json`; give it the two videos.
