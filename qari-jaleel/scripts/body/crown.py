"""The gold turban elite cousins wear over whatever is on their head (its own little mesh, head-joint space)."""
import os
os.environ['HERO'] = 'bade_tau'
import numpy as np
import hero_head as H
from sdf import *
H.Q.update(wearcol='#F0B41C', plume=True)
C = H.C; _S = 1.045
def turban(P): return H.turban(C + (P - C) / _S) * _S
def jewel(P): return H.jewel(C + (P - C) / _S) * _S
PARTS = dict(wear=(turban, (-0.016, 1.78, -0.31), (0.30, 2.36, 0.32), 0.0042), jewel=(jewel, (-0.012, 2.10, 0.17), (0.04, 2.38, 0.28), 0.0026))
BUDGET = dict(wear=420, jewel=50); SMALL = ('jewel',); DENSE = ('wear',); QC = 78; QN = 70; NS = 160
def cover(name, p, F): return H.b.skull(p - C) < .004
def density(name, co): return np.full(len(co), .4)
def weights(p, prt, order): W = np.zeros((len(p), 7), np.float32); W[:, 2] = 1; return W
def ink(p, prt, order): return np.where(prt == 0, .0115, 0).astype(np.float32)
AO_BOX = H.AO_BOX; AO_RAYS = H.AO_RAYS
def union(q, F): return np.minimum(F['wear'](q), H.b.skull(q - C))
def warp(p): return np.asarray(p, np.float32) - C     # around the head joint, natural size
def paint(order, I, P, N, ao, cav):
    from paint import lin, noise
    out = np.zeros((len(P), 3), np.float32); q = P - C; x, y, z = (q / _S).T; v, r = np.clip(cav, 0, 1), np.clip(-cav, 0, 1)
    u = (y - .05) * 58 + np.abs(x) * np.where(z > 0, 26, -8) * smooth01(np.abs(z), 0, .08); t = (.85 * (np.abs(np.mod(u, 6.283) - 3.1) < .30))[:, None]
    c = lin('#F0B41C') * (1 - t) + lin('#C4231F') * t; c = c * (1 + .3 * r - .45 * v + .3 * np.clip(N[:, 1], 0, 1))[:, None]
    j = I == 1; g = np.hypot(x / .012, (y - .142) / .018) < 1; c = np.where((j & g)[:, None], lin('#D31F3A'), np.where((j & ~g & (y < .185))[:, None], lin('#FFE08A'), np.where((j & (y >= .185))[:, None], lin('#F4F0E4'), c)))
    return (c * (.4 + .6 * ao ** .9)[:, None]).astype(np.float32)
