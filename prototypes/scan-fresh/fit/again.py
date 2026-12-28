"""Cut every view out again, zoomed to the rough model. usage: again.py MODEL POSES MASKS MESH_WORLD OUT VIDEO..."""
import sys

import numpy as np

import focus

model, poses, masks, mesh, out = sys.argv[1:6]
verts = np.load(mesh)["verts"]
base = verts.copy()
base[:, 2] = 0
focus.region = lambda *args: np.vstack([verts, base])
focus.main(model, poses, masks, out, sys.argv[6:])
