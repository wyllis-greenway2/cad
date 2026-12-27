#!/bin/sh
# usage: run_render.sh MODEL.onnx OUTDIR "SHAPE"...   render a known shape and run the whole pipeline on it
model=$1 out=$2; shift 2
for name in "$@"; do
  d="$out/$(echo "$name" | tr ' ' _)"; mkdir -p "$d"
  python3 render.py "$d" "$name" &&
  python3 pages.py "$d" "$d/empty.mp4" "$d/object.mp4" &&
  python3 cutouts.py "$model" "$d/poses.npz" "$d/masks.npz" none "$d/v1.mp4" &&
  python3 focus.py "$model" "$d/poses.npz" "$d/masks.npz" "$d/masks2.npz" none "$d/v1.mp4" &&
  python3 carve.py "$d/poses.npz" "$d/masks2.npz" "$d" && python3 score.py "$d" || echo "FAILED $name"
done
