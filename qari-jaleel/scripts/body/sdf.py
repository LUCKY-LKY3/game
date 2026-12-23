"""Tiny signed-distance toolkit used to sculpt fighter bodies (numpy, float32)."""
import numpy as np

def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)

def smax(a, b, k):
    return -smin(-a, -b, k)

def V(*a):
    return np.array(a, np.float32)

def unit(v):
    v = np.asarray(v, np.float32)
    return v / np.linalg.norm(v)

def sphere(P, c, r):
    return np.sqrt(((P - V(*c)) ** 2).sum(-1)) - r

def ellipsoid(P, c, r, R=None):
    """R: 3x3 whose rows are the local axes"""
    q = P - V(*c)
    if R is not None:
        q = q @ np.asarray(R, np.float32).T
    r = V(*r)
    k0 = np.sqrt(((q / r) ** 2).sum(-1))
    k1 = np.sqrt(((q / (r * r)) ** 2).sum(-1)) + 1e-9
    return k0 * (k0 - 1) / k1

def cone(P, a, b, ra, rb):
    """round cone / tapered capsule"""
    a, b = V(*a), V(*b)
    ba = b - a
    t = np.clip(((P - a) @ ba) / (ba @ ba), 0, 1)
    d = P - a - t[..., None] * ba
    return np.sqrt((d * d).sum(-1)) - (ra + (rb - ra) * t)

def rbox(P, c, h, r, R=None):
    q = P - V(*c)
    if R is not None:
        q = q @ np.asarray(R, np.float32).T
    q = np.abs(q) - (V(*h) - r)
    return np.sqrt((np.maximum(q, 0) ** 2).sum(-1)) + np.minimum(q.max(-1), 0) - r

def polycap(P, pts, r):
    """capsule chain; r scalar or per-point"""
    r = np.broadcast_to(np.asarray(r, np.float32), (len(pts),))
    d = None
    for i in range(len(pts) - 1):
        e = cone(P, pts[i], pts[i + 1], r[i], r[i + 1])
        d = e if d is None else np.minimum(d, e)
    return d

def interp(y, ys, vs):
    """smooth (monotone cubic) profile lookup"""
    from scipy.interpolate import PchipInterpolator
    f = PchipInterpolator(ys, vs, extrapolate=True)
    yy = np.clip(y, ys[0], ys[-1])
    return f(yy).astype(np.float32)

def smooth01(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
