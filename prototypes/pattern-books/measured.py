"""Fetch HABS/HAER measured drawings from the Library of Congress as one PDF per subject.

    python3 -I measured.py find "QUERY" [...]        list subjects and how many drawing sheets each has
    python3 -I measured.py get OUTDIR NAME=id [...]  build OUTDIR/NAME.pdf (id such as ca1506)

Sheets are the survey's own scans, kept at full size as 1-bit images. Needs Pillow and network
access to www.loc.gov and tile.loc.gov.
"""
import io, json, os, sys, time, urllib.parse, urllib.request, zlib

from PIL import Image

Image.MAX_IMAGE_PIXELS = 200_000_000
UA = {"User-Agent": "generic-research-client/1.0"}


def read(url):
    for wait in (5, 30, 90, None):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=180).read()
        except Exception:
            if wait is None:
                raise
            time.sleep(wait)


def search(params):
    return json.loads(read("https://www.loc.gov/pictures/search/?" + urllib.parse.urlencode(params)))


def sheets(ident):
    d = search({"q": f"Drawing: {ident}", "fi": "number", "op": "PHRASE", "va": "exact", "co": "hh",
                "c": 200, "fo": "json"})
    return [r for r in d["results"] if "/sheet/" in r["image"]["full"]]


def find(queries):
    for q in queries:
        d = search({"q": q, "co": "hh", "c": 25, "fo": "json"})
        print("==", q, d["search"]["hits"])
        for r in d["results"]:
            ident = r["links"]["item"].rstrip("/").split("/")[-1]
            n = len(sheets(ident))
            time.sleep(1)
            if n >= 3:
                print(f"  {ident} sheets={n} | {r.get('title', '')[:90]}", flush=True)


def write_pdf(path, pages):
    offsets = []
    with open(path, "wb") as f:
        def obj(num, body, stream=None):
            offsets.append((num, f.tell()))
            f.write(b"%d 0 obj\n" % num + body)
            if stream is not None:
                f.write(b"\nstream\n" + stream + b"\nendstream")
            f.write(b"\nendobj\n")
        f.write(b"%PDF-1.5\n")
        obj(1, b"<</Type/Catalog/Pages 2 0 R>>")
        kids = b" ".join(b"%d 0 R" % (3 + 3 * k) for k in range(len(pages)))
        obj(2, b"<</Type/Pages/Count %d/Kids[%s]>>" % (len(pages), kids))
        for k, (w, h, bits, data) in enumerate(pages):
            p = 3 + 3 * k
            pw = 36 * 72 if w >= h else 24 * 72  # the sheets are 24 x 36 in.
            ph = pw * h / w
            draw = b"q %.2f 0 0 %.2f 0 0 cm /I Do Q" % (pw, ph)
            obj(p, b"<</Type/Page/Parent 2 0 R/MediaBox[0 0 %.2f %.2f]/Contents %d 0 R"
                   b"/Resources<</XObject<</I %d 0 R>>>>>>" % (pw, ph, p + 1, p + 2))
            obj(p + 1, b"<</Length %d>>" % len(draw), draw)
            obj(p + 2, b"<</Type/XObject/Subtype/Image/Width %d/Height %d/ColorSpace/DeviceGray"
                       b"/BitsPerComponent %d/Filter/FlateDecode/Length %d>>" % (w, h, bits, len(data)), data)
        x = f.tell()
        offsets.sort()
        f.write(b"xref\n0 %d\n0000000000 65535 f \n" % (len(offsets) + 1))
        f.write(b"".join(b"%010d 00000 n \n" % o for _, o in offsets))
        f.write(b"trailer\n<</Size %d/Root 1 0 R>>\nstartxref\n%d\n%%%%EOF\n" % (len(offsets) + 1, x))


def get(out, wanted):
    os.makedirs(out, exist_ok=True)
    for spec in wanted:
        name, ident = spec.split("=")
        if os.path.exists(f"{out}/{name}.pdf"):
            continue
        try:
            pages = []
            for r in sheets(ident):
                # .../sheet/00004r.jpg is the preview of the master scan .../sheet/00004a.tif
                tif = r["image"]["full"].replace("/service/", "/master/")[:-len("r.jpg")] + "a.tif"
                im = Image.open(io.BytesIO(read(tif)))
                bits = 1 if im.mode == "1" else 8
                if bits == 8:
                    im = im.convert("L")
                pages.append((im.width, im.height, bits, zlib.compress(im.tobytes(), 9)))
                time.sleep(1)
            if not pages:
                print(name, "FAILED no drawing sheets", flush=True)
                continue
            write_pdf(f"{out}/{name}.pdf", pages)
            print(name, "sheets", len(pages), flush=True)
        except Exception as e:  # one bad subject must not stop the rest
            print(name, "FAILED", repr(e)[:200], flush=True)


if __name__ == "__main__":
    if sys.argv[1] == "find":
        find(sys.argv[2:])
    else:
        get(sys.argv[2], sys.argv[3:])
