"""Chet's colours, painted per texel from the sculpt (linear RGB)."""
import numpy as np
import chet
from sdf import *
def lin(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)
def noise(p, f, seed=0):
    """cheap smooth 3D noise, about -1..1"""
    r = np.random.RandomState(seed); s = np.zeros(len(p), np.float32)
    for i in range(6):
        d = r.normal(size=3); d /= np.linalg.norm(d); s += np.sin(p @ d.astype(np.float32) * f * (0.7 + 0.25 * i) + r.uniform(0, 6.28))
    return s / 3.2
BASE = dict(skin='#BD7E50', shirt='#2C2C31', trousers='#303C50', cuffs='#6B7890', belt='#4A2A18', loops='#2C374A', buckle='#E0AE36', wrap='#E8E4DA', sole='#2B1A10', straps='#5A331C', buttons='#D9CDB4')
def paint(order, I, P, N, ao, cav):
    out = np.zeros((len(P), 3), np.float32)
    x, y, z = P.T
    val = np.clip(cav, 0, 1); rid = np.clip(-cav, 0, 1)
    for i, name in enumerate(order):
        k = I == i
        if not k.any(): continue
        p = P[k]; X, Y, Z = p.T; c = np.repeat(lin(BASE[name])[None], len(p), 0)
        a, v, r = ao[k], val[k], rid[k]
        m = np.ones(len(p), np.float32)
        if name == 'skin':
            m += 0.05 * noise(p, 38, 1)
            hand = smooth01((p - chet.E) @ chet.A, 0.30, 0.40); foot = smooth01(-Y, -0.10, -0.03)
            red = np.clip(0.55 * hand * (0.4 + r) + 0.4 * foot + 0.35 * np.exp(-(np.linalg.norm(p - chet.E - chet.V(-0.02, 0.05, -0.04), axis=1) / 0.06) ** 2), 0, 0.8)
            c = c * (1 - red[:, None]) + red[:, None] * lin('#B4623C')
            c = c * (1 - 0.55 * v[:, None]) + 0.55 * v[:, None] * lin('#7A3E22')
            nail = np.zeros(len(p))
            for tx, tz, tr in ((-0.034, 0.168, 0.0185), (-0.008, 0.165, 0.0135), (0.012, 0.157, 0.0125), (0.029, 0.146, 0.0118), (0.044, 0.132, 0.0112)):
                nail = np.maximum(nail, smooth01(-np.sqrt(((X - 0.144 - tx) / 0.62) ** 2 + ((Z - tz - 0.004) / 0.62) ** 2) / tr, -1.0, -0.8) * (N[k][:, 1] > 0.35) * (Y < 0.06))
            c = c * (1 - 0.6 * nail[:, None]) + 0.6 * nail[:, None] * lin('#E8B79A')
        elif name == 'shirt':
            m += 0.05 * noise(p, 60, 2) + 0.22 * r - 0.42 * v
            ta = (p - chet.S) @ chet.A
            for t0 in (chet.SLEEVE_T - 0.031, chet.SLEEVE_T + 0.0135): m += 0.35 * np.exp(-((ta - t0) / 0.0016) ** 2) * (np.sin(np.arctan2(Z, (p - chet.S) @ chet.B) * 62) > -0.2) * (X > 0.35)
            m += 0.30 * np.exp(-((X - 0.0165) / 0.0015) ** 2) * (np.sin(Y * 900) > -0.2) * (np.abs(Y - 1.435) < 0.11) * (Z > 0)
        elif name in ('trousers', 'loops'):
            m += 0.07 * noise(p, 45, 3) + 0.40 * r - 0.50 * v
            fade = 0.30 * np.exp(-(((X - 0.142) / 0.055) ** 2 + ((Y - 0.70) / 0.16) ** 2)) * (Z > 0) + 0.26 * np.exp(-(((X - 0.144) / 0.05) ** 2 + ((Y - 0.49) / 0.06) ** 2)) * (Z > 0)
            m += fade
            if name == 'trousers':
                gold = np.exp(-((np.abs(Z + 0.004) - 0.0085) / 0.0016) ** 2) * (X > 0.17) * (np.sin(Y * 780) > -0.3) * (Y < 1.02)
                pk = cone(p, (0.110, 1.085, 0.14), (0.192, 0.985, 0.055), 0.0, 0.0)
                gold = np.maximum(gold, np.exp(-((pk - 0.011) / 0.0017) ** 2) * (Z > 0.02) * (np.sin((X - Y) * 620) > -0.3))
                bp = np.maximum(np.abs(X - 0.105) - 0.050, np.abs(Y - 0.965 - 0.12 * np.abs(X - 0.105)) - 0.052)  # back pocket
                gold = np.maximum(gold, np.exp(-(bp / 0.0018) ** 2) * (Z < -0.06) * (np.sin((X + Y) * 700) > -0.3))
                m -= 0.10 * (bp < 0) * (Z < -0.06)
                c = c * (1 - 0.75 * gold[:, None]) + 0.75 * gold[:, None] * lin('#C98B3C')
        elif name == 'cuffs': m += 0.08 * noise(p, 70, 4) + 0.15 * r - 0.35 * v
        elif name == 'belt':
            m += 0.12 * noise(p, 50, 5) + 0.3 * np.exp(-((np.abs(Y - 1.104) - 0.0185) / 0.0016) ** 2) * (np.sin((X + Z) * 600) > 0)
        elif name == 'wrap': m += 0.05 * noise(p, 60, 6) - 0.35 * v
        elif name == 'straps': m += 0.12 * noise(p, 60, 7) + 0.25 * r - 0.3 * v
        elif name == 'sole': m += 0.35 * (np.abs(Y - 0.003) < 0.003)
        elif name == 'buckle': m += 0.3 * r - 0.4 * v
        shade = 0.36 + 0.64 * a ** 0.9
        c = c * np.maximum(m, 0.25)[:, None]
        # warm, coloured shadow rather than grey
        tint = np.array([1.0, 0.90, 0.88], np.float32) if name == 'skin' else np.array([0.97, 0.96, 1.0], np.float32)
        out[k] = c * shade[:, None] * (tint ** (1 - a)[:, None])
    return out
