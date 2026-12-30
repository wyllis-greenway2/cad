import numpy as np
from scipy.interpolate import PchipInterpolator
F, CX, CY, RIM = 1325.0, 462.0, 1000.0, 42.5
K = np.array([0, .03, .08, .15, .25, .38, .52, .68, .84, 1.0])   # heights (of the whole) where the radius is solved

def profile(p, n=90):
    H, r = p[0], np.r_[p[1:10], RIM]
    s = np.linspace(0, 1, n)
    return s * H, PchipInterpolator(K, r)(s)

def camera(c):
    D, Zc, pitch, yaw, roll = c
    cp, sp, cy, sy, cr, sr = np.cos(pitch), np.sin(pitch), np.cos(yaw), np.sin(yaw), np.cos(roll), np.sin(roll)
    fwd = np.array([sy * cp, cy * cp, -sp]); right = np.array([cy, -sy, 0.0]); down = np.cross(fwd, right)
    right, down = cr * right + sr * down, cr * down - sr * right
    return np.array([0, -D, Zc]), np.stack([right, down, fwd])

def project(P, c):
    eye, R = camera(c)
    q = (P - eye) @ R.T
    return np.stack([CX + F * q[..., 0] / q[..., 2], CY + F * q[..., 1] / q[..., 2]], -1)

