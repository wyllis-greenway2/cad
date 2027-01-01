#!/bin/sh
# usage: run_objectron.sh SCHEMA_DIR MODEL.onnx OUTDIR ID...   cutouts and mesh for real Objectron videos
schema=$1 model=$2 out=$3; shift 3
for id in "$@"; do
  d="$out/$(echo "$id" | tr / _)"; mkdir -p "$d"
  python3 objectron.py "$schema" "$d" "$id" &&
  python3 cutouts.py "$model" "$d/poses.npz" "$d/masks.npz" none "$d/v1.mp4" &&
  python3 focus.py "$model" "$d/poses.npz" "$d/masks.npz" "$d/masks2.npz" none "$d/v1.mp4" &&
  python3 carve.py "$d/poses.npz" "$d/masks2.npz" "$d" || echo "FAILED $id"
done
