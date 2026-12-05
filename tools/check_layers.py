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
BROWSER = re.compile(r"\b(window|document|navigator|localStorage|sessionStorage|requestAnimationFrame|HTMLElement|HTMLCanvasElement|addEventListener)\b")
IMPORT = re.compile(r"""^\s*(?:import|export)\s+(?:type\s+)?(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]""", re.M)
# the one place the interaction layer asks the engine through, and the one for other programs' files (dec_refactor_old_app item 6, in_1904)
ENGINE_DOORS = ("interaction/engine.ts", "interaction/enginefiles.ts")
KERNEL_PKGS = ("replicad", "replicad-opencascadejs", "opencascade")


def strip_comments(text: str) -> str:
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    return re.sub(r"//[^\n]*", "", text)


def main() -> int:
    problems = []
    if not ROOT.exists():
        print("OK: no app/src yet")
        return 0
    files = [p for p in ROOT.rglob("*.ts")]
    for f in files:
        rel = f.relative_to(ROOT)
        layer = rel.parts[0]
        if len(rel.parts) == 1:
            layer = "root"  # the composition root (src/*.ts: main.ts and the kernel's thread files): wires every layer together; it may import all of them and the browser
        if layer not in ALLOWED:
            problems.append(f"{rel}: not inside a known layer folder ({', '.join(sorted(ALLOWED))})")
            continue
        text = f.read_text()
        code = strip_comments(text)
        for spec in IMPORT.findall(code):
            if spec.startswith("."):
                target = (f.parent / spec).resolve()
                try:
                    tparts = target.relative_to(ROOT).parts
                    tl = "root" if len(tparts) == 1 else tparts[0]  # a file directly in app/src belongs to the composition root (main.ts and the kernel's thread: kernel-async.ts, kernel-worker.ts)
                except ValueError:
                    problems.append(f"{rel}: imports {spec} outside app/src")
                    continue
                if tl != layer and tl not in ALLOWED[layer]:
                    problems.append(f"{rel}: the {layer} layer may not import the {tl} layer ({spec})")
                elif layer == "interaction" and tl == "compiler" and rel.as_posix() not in ENGINE_DOORS:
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
        if layer not in ("ui", "platform", "root") and BROWSER.search(code):
            problems.append(f"{rel}: browser API in the {layer} layer ({BROWSER.search(code).group(1)})")
    if problems:
        print(f"{len(problems)} problem(s):")
        for p in problems:
            print("  -", p)
        return 1
    print(f"OK: {len(files)} files follow the layer rules")
    return 0


if __name__ == "__main__":
    sys.exit(main())
