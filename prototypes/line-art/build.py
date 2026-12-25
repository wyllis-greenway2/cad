#!/usr/bin/env python3
"""index.html with the cut-out model inside, as one page that opens from a file.

  python3 build.py <onnxruntime-web/dist> <u2netp.onnx> <out.html>

Neither input is kept in the repository (docs/licenses.md says where each comes from)."""
import base64, hashlib, pathlib, sys

dist, model, out = map(pathlib.Path, sys.argv[1:4])
data = model.read_bytes()
want = "309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8"
if hashlib.sha256(data).hexdigest() != want:
    sys.exit("this is not the u2netp.onnx that was looked at (sha256 differs)")
parts = {"ort": (dist / "ort.wasm.bundle.min.mjs").read_bytes(), "wasm": (dist / "ort-wasm-simd-threaded.wasm").read_bytes(), "model": data}
inline = "<script>window.CUTOUT = {" + ",".join(f'{k}:"{base64.b64encode(v).decode()}"' for k, v in parts.items()) + "};</script>"
page = (pathlib.Path(__file__).parent / "index.html").read_text(encoding="utf-8")
out.write_text(page.replace("<!-- CUTOUT -->", inline, 1), encoding="utf-8")
