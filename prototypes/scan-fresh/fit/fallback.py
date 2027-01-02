"""Hands out a coarser mesh as the model, where the normal method found nothing.  usage: fallback.py MESH.npz OUTDIR"""
import sys

import numpy as np

import carve

z = np.load(sys.argv[1])
if not len(z["tris"]):
    sys.exit("No model could be made: the part could not be told apart from the sheet")
carve.save(z["verts"], z["tris"], sys.argv[2])
