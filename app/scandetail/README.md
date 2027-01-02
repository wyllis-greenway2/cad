# Surface detail for Scan to Impression (`dec_scan3d`)

`detail.py` runs **Marigold Normals v1-1** on the computer the app is served from, and `../scandetailserver.ts` (`/__detail`) hands it the panel's
picture and depth. It tells which way each point of the carving faces; the depth model still says how far each part stands out. **Sharp detail**
sets how much of it is used (100% is all of it). Without it, Sharp detail works as before, with the depth model's larger readings.

It needs a graphics card (NVIDIA, or an Apple chip). Set it up once, in the Python the scan server uses (`SCAN_PYTHON`, else `~/scan-env`):

    python3 -m venv ~/scan-env
    ~/scan-env/bin/pip install torch diffusers transformers accelerate safetensors numpy pillow
    ~/scan-env/bin/python app/scandetail/detail.py --fetch     # the model, about 2.5 GB

Then restart the preview. `SCAN_DETAIL_CPU=1` allows the processor (some 15 minutes a panel on 4 cores), for trying it.

**Licences** (`docs/licenses.md`). The model is Open RAIL++-M: commercial use allowed, with a list of forbidden uses that must be passed on to
users. **Do not release before a lawyer has cleared it** (`in_4283`).
