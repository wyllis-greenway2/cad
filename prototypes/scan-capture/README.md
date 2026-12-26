# scan-capture (throwaway, `q_photo_to_cad`, step B of `docs/scan_pipeline_plan.md`)

A phone page that takes a video filmed round an object, keeps the sharpest frame of each slice of time (up to 100, 1280 px), and uploads
them 16 to a picture, with a JSON list, as assets of its own artifact (declared: `assets`; owner only):
https://claude.ai/artifact/4EfgaQirhQ1tmVWmNRDjmA. Claude reads them with `list_assets` and `read_asset`, then cuts the sheets into frames.

**Meant to learn:** can casual phone video give camera positions? This page is only the first half.
**Checked:** syntax; one picture uploaded to the artifact and read back byte for byte. **Not opened in a browser** by the AI: reading a
video, the frame picking and the upload from the page are untried. **Learned:** nothing yet.
**On a phone (the owner):** inside the Claude app the video cannot be chosen, with a styled button or the plain one; a computer works. A
phone browser is not yet reported.
**Not done:** frames are spread by time, not by how far the camera moved.
**Since:** the owner moved the trial into the app (`app/scan-video.html`, dev server only), because this page asks for sign-in on a phone.
