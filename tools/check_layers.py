#!/usr/bin/env python3
"""Enforce the layer rules of the clean app (`app/src`, inv_layer_adjacency, dec_clean_engine_design).

Each layer may import only the layers listed below; only `ui` and `platform` may use the browser (window, document, DOM, three.js);
only the kernel adapter folder (`compiler/kernel/occt`) may import a kernel library; the interaction layer imports the compiler only in
`interaction/engine.ts` and `interaction/enginefiles.ts` (dec_refactor_old_app item 6). Run: python3 tools/check_layers.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "app" / "src"
# top to bottom (the human's blueprint): ui, interaction, compiler, operation, platform; math and shared are support layers
ALLOWED = {
    "math": set(),
    "shared": set(),
    "operation": {"math", "shared"},
    "compiler": {"operation", "math", "shared"},
    "interaction": {"compiler", "operation", "manufacturing", "math", "shared"},
    "ui": {"interaction", "shared"},
    "platform": {"shared"},
    "manufacturing": set(),  # routes and the contract (inv_manufacturing_boundary): imports only itself; tools/check_manufacturing_boundary.py holds the finer rules
    "root": {"ui", "interaction", "compiler", "operation", "platform", "manufacturing", "math", "shared"},
}
# (`window` as the name of a field, "window: 20px", is a word of the app's own, not the browser's window; the same word inside a text is taken out below)
BROWSER = re.compile(r"\b(?:window\b(?!\s*:)|(document|navigator|localStorage|sessionStorage|requestAnimationFrame|HTMLElement|HTMLCanvasElement|addEventListener)\b)")
IMPORT = re.compile(r"""^\s*(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]""", re.M)
# the one place the interaction layer asks the engine through, and the one for other programs' files (dec_refactor_old_app item 6, in_1904)
ENGINE_DOORS = ("interaction/engine.ts", "interaction/enginefiles.ts")
# A part of the app kept in one folder so that it can be taken out (scan2d/: the 2D scan system). Inside it the layer folders mean what they
# mean outside, a file directly in it is wiring (as src/*.ts is), and from outside only main.ts may import it.
FEATURES = ("scan2d", "scan3d", "scanvideo", "scanviews", "paint", "meshcad", "catalog")


def layered(parts: tuple) -> tuple:
    """The path's parts as the layer rules read them."""
    return parts[1:] if parts and parts[0] in FEATURES else parts


KERNEL_PKGS = ("replicad", "replicad-opencascadejs", "opencascade")


def strip_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return re.sub(r"//[^\n]*", "", text)


def strip_texts(code: str) -> str:
    """The code without the words of its texts: what is inside "..." and '...' is taken out, and of a `...` only what is inside ${ }, so that a sentence that says "window" is not the browser's window, while code that is run inside a text still is looked at."""
    n = len(code)

    def scan(i: int, inside: bool) -> tuple[str, int]:
        # code from i; `inside`: stops at the } that closes a ${ } (the text's own code)
        out, depth = [], 0
        while i < n:
            c = code[i]
            if c in "\"'":
                j = i + 1
                while j < n and code[j] != c and code[j] != "\n":
                    j += 2 if code[j] == "\\" else 1
                out.append(c + c)
                i = j + 1
            elif c == "`":
                out.append("``")
                i += 1
                while i < n and code[i] != "`":
                    if code[i] == "\\":
                        i += 2
                    elif code[i] == "$" and code[i + 1:i + 2] == "{":
                        inner, i = scan(i + 2, True)
                        out.append(" " + inner + " ")
                    else:
                        i += 1
                i += 1
            elif inside and c == "}" and depth == 0:
                return "".join(out), i + 1
            else:
                if c == "{":
                    depth += 1
                elif c == "}":
                    depth -= 1
                out.append(c)
                i += 1
        return "".join(out), i

    return scan(0, False)[0]


def main() -> int:
    problems = []
    if not ROOT.exists():
        print("OK: no app/src yet")
        return 0
    files = [p for p in ROOT.rglob("*.ts")]
    for f in files:
        rel = f.relative_to(ROOT)
        parts = layered(rel.parts)
        layer = parts[0]
        layer = "shared" if layer == "locales" else layer  # (the translation tables are data of the shared layer: `shared/i18n.ts` reads them, `dec_languages`)
        if len(parts) == 1:
            layer = "root"  # the composition root (src/*.ts: main.ts and the kernel's thread files): wires every layer together; it may import all of them and the browser
        if layer not in ALLOWED:
            problems.append(f"{rel}: not inside a known layer folder ({', '.join(sorted(ALLOWED))})")
            continue
        text = f.read_text()
        code = strip_comments(text)
        words = strip_texts(code)  # (the imports are read from the code as it is; the browser words from the code without its texts)
        for spec in IMPORT.findall(code):
            if spec.startswith("."):
                target = (f.parent / spec).resolve()
                try:
                    whole = target.relative_to(ROOT).parts
                    if whole[0] in FEATURES and rel.parts[0] != whole[0] and rel.as_posix() != "main.ts":
                        problems.append(f"{rel}: only main.ts may import from {whole[0]}/, so that it can be taken out ({spec})")
                        continue
                    tparts = layered(whole)
                    tl = "root" if len(tparts) == 1 else ("shared" if tparts[0] == "locales" else tparts[0])  # a file directly in app/src belongs to the composition root (main.ts and the kernel's thread: kernel-async.ts, kernel-worker.ts)
                except ValueError:
                    # (the one library kept in app/vendor that code imports: the mesh library, by the mesh kernel only, `dec_mesh_bodies`)
                    if target.parent == ROOT.parent / "vendor" / "manifold" and rel.parts[:3] == ("compiler", "kernel", "mesh"):
                        continue
                    problems.append(f"{rel}: imports {spec} outside app/src")
                    continue
                if tl != layer and tl not in ALLOWED[layer]:
                    problems.append(f"{rel}: the {layer} layer may not import the {tl} layer ({spec})")
                elif layer == "interaction" and tl == "compiler" and "/".join(parts) not in ENGINE_DOORS:
                    problems.append(f"{rel}: the interaction layer reaches the compiler only through interaction/engine.ts or interaction/enginefiles.ts ({spec})")
            else:
                bare = spec.split("/")[0] if not spec.startswith("@") else "/".join(spec.split("/")[:2])
                if spec.startswith("node:"):
                    if layer in ("ui",):
                        problems.append(f"{rel}: the ui layer may not import {spec}")
                    continue
                in_adapter = rel.parts[:4] == ("compiler", "kernel", "occt") or rel.parts[:3] == ("compiler", "kernel", "occt")
                if bare in KERNEL_PKGS and not in_adapter:
                    problems.append(f"{rel}: only compiler/kernel/occt may import {spec}")
                elif bare not in KERNEL_PKGS and layer not in ("ui", "platform", "root", "manufacturing"):  # (manufacturing: the permitted libraries are listed in check_manufacturing_boundary.py)
                    problems.append(f"{rel}: the {layer} layer may not import the package {spec}")
        hit = BROWSER.search(words) if layer not in ("ui", "platform", "root") else None
        if hit:
            problems.append(f"{rel}: browser API in the {layer} layer ({hit.group(1) or 'window'})")
    if problems:
        print(f"{len(problems)} problem(s):")
        for p in problems:
            print("  -", p)
        return 1
    print(f"OK: {len(files)} files follow the layer rules")
    return 0


if __name__ == "__main__":
    sys.exit(main())
