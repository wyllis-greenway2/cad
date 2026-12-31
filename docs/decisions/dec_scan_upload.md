---
id: dec_scan_upload
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_4121, in_4122
date: 2026-12-31
---
# Every scanner is given its picture or video the same way

One control (`ui/uploadbox.ts`), near the top of each scanner's window: **Upload image**, with a box to drop onto, which reads **Change
image** once there is one; on a computer with a camera, **Use webcam**; on a phone or tablet, **Take photo** (the phone's own camera) or
**Choose from gallery**. A file dropped on Image to sketch now goes to it, not to the model import.

The AI's choices while building, **not asked**: Views to 3D model keeps its six places, with the box above them adding to the first empty
one (**Add image**), and no box once all are full; a webcam picture is one frame of the camera, at what the camera gives; Video to 3D model
keeps its guided filming and gains **Upload videos**, two boxes (the empty page's video and the object's, which the processing needs), with
no webcam button there. **Checked (`in_4123`)** in a headless browser at desktop size and as an emulated phone: the buttons, file choice, drop, a stand-in
webcam, and two videos sent to the server. **Not tried:** a real phone or camera, and no model has been made from uploaded videos (the
processing has only run on videos the app filmed itself).

## Rationale

The owner asked for one flow (`in_4121`); this is its first step. The rest of that flow is in `q_scan_unified` and not decided.
