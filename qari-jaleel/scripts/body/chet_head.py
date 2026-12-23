"""Chet's head as signed distance fields (right half, root-local metres; the head joint is at C)."""
import numpy as np
from sdf import *

C = V(0.0, 2.006, 0.013)
EYE = V(0.062, 0.010, 0.131)   # eyeball centre, head-local
ER = 0.0385

def L(P):
    return P - C

# ───────── mouth: sculpted slightly open (so there is an inside), the resting face is the closed version ─────────
MY, MW, GAP = -0.1255, 0.0465, 0.0130   # mouth line height, half width, opening of the sculpt
def mouth_w(x):
    return np.clip(1 - (np.abs(x) / MW) ** 2.2, 0, 1)

def close(q):
    """sculpt space -> resting face: everything below the slit slides up by the gap, fading out down the chin"""
    w = mouth_w(q[..., 0]) * smooth01(q[..., 2], 0.085, 0.120)
    low = q[..., 1] < MY - GAP * w * 0.5
    fade = 1 - smooth01(-q[..., 1], -MY + GAP + 0.018, 0.206)
    out = q.copy()
    out[..., 1] = q[..., 1] + np.where(low, GAP * w * fade, 0)
    return out

def slit(q):
    w = mouth_w(q[..., 0])
    d = np.abs(q[..., 1] - (MY - GAP * w * 0.5)) - GAP * w * 0.5 + 0.0004
    return np.maximum(np.maximum(d, np.abs(q[..., 0]) - MW), 0.137 - q[..., 2])

def teeth(P):
    q = L(P)
    arc = 0.1735 - 13.0 * q[..., 0] ** 2
    shell = np.abs(q[..., 2] - arc) - 0.0035
    up = np.maximum(shell, np.abs(q[..., 1] - (MY + 0.0035)) - 0.0085)
    lo = np.maximum(shell + 0.0012, np.abs(q[..., 1] - (MY - GAP - 0.0040)) - 0.0080)
    d = np.maximum(np.minimum(up, lo), np.abs(q[..., 0]) - 0.0415)
    gaps = np.abs(np.mod(q[..., 0] + 0.0045, 0.0090) - 0.0045)
    return d + 0.0010 * np.exp(-(gaps / 0.0011) ** 2)

def opening(q):
    """signed distance-ish to the almond opening between the lids (negative inside)"""
    x = (q[..., 0] - 0.0635) / 0.0375
    y = q[..., 1] - 0.0085 - 0.10 * (q[..., 0] - 0.0635)   # outer corner a little higher
    up = 0.0104 * (1 - np.abs(x) ** 2.6) + 0.0008 * x
    dn = 0.0118 * (1 - np.abs(x) ** 2.0)
    return np.maximum(np.maximum(y - up, -y - dn), (np.abs(x) - 1) * 0.03)

def skull(q):
    d = ellipsoid(q, (0, 0.078, -0.014), (0.158, 0.160, 0.176))
    d = smin(d, ellipsoid(q, (0, 0.085, 0.060), (0.122, 0.112, 0.112)), 0.05)     # forehead
    d = smin(d, ellipsoid(q, (0, -0.040, 0.066), (0.122, 0.150, 0.110)), 0.05)    # face mass
    d = smin(d, polycap(q, [(0.112, -0.040, -0.008), (0.099, -0.136, 0.022), (0.050, -0.196, 0.108), (0.0, -0.206, 0.130)], [0.030, 0.031, 0.031, 0.033]), 0.055)
    d = smin(d, ellipsoid(q, (0, -0.140, 0.072), (0.092, 0.072, 0.092)), 0.045)
    return d

def face(P):
    q0 = L(P)
    q = close(q0)
    d = skull(q)
    d = smin(d, rbox(q, (0, -0.203, 0.146), (0.033, 0.023, 0.026), 0.021), 0.030)                       # square chin
    Rc = np.stack([unit((1, 0.28, -0.75)), unit((-0.2, 1, 0.1)), unit((0.7, 0.05, 1))])
    d = smin(d, ellipsoid(q, (0.092, -0.030, 0.116), (0.050, 0.022, 0.032), Rc), 0.034)                  # cheekbone
    d = smin(d, ellipsoid(q, (0, -0.120, 0.122), (0.064, 0.056, 0.064)), 0.034)                          # muzzle
    d = smax(d, -ellipsoid(q, (0.156, -0.102, 0.118), (0.036, 0.042, 0.060)), 0.06)                     # hollow under the cheekbone
    d = smax(d, -ellipsoid(q, (0.160, 0.075, 0.115), (0.026, 0.045, 0.045)), 0.05)                       # temple
    # brow ridge, sockets
    d = smin(d, polycap(q, [(0.0, 0.046, 0.160), (0.030, 0.049, 0.163), (0.070, 0.058, 0.148), (0.104, 0.046, 0.110), (0.122, 0.020, 0.080)], [0.016, 0.018, 0.017, 0.014, 0.012]), 0.028)
    d = smax(d, -ellipsoid(q, (0.060, 0.010, 0.198), (0.040, 0.026, 0.032)), 0.022)
    # nose: straight bridge, defined tip and wings
    n = cone(q, (0, 0.046, 0.160), (0, -0.040, 0.204), 0.0135, 0.0170)
    n = smin(n, ellipsoid(q, (0, -0.056, 0.206), (0.0200, 0.0165, 0.0215)), 0.012)
    n = smin(n, ellipsoid(q, (0.0205, -0.063, 0.184), (0.0135, 0.0135, 0.0185)), 0.008)
    n = smin(n, cone(q, (0, -0.066, 0.200), (0, -0.074, 0.180), 0.008, 0.008), 0.006)
    d = smin(d, n, 0.020)
    d = smax(d, -ellipsoid(q, (0.0115, -0.0765, 0.193), (0.0062, 0.0070, 0.0090)), 0.004)
    d = smax(d, -cone(q, (0, -0.082, 0.190), (0, -0.104, 0.193), 0.0022, 0.0030), 0.007)                 # philtrum
    # eyelids wrap the eyeball
    e = EYE
    lid = np.maximum(sphere(q, e, ER + 0.0046), -(opening(q)))
    lid = np.maximum(lid, 0.140 - q[..., 2])
    d = smax(d, -np.maximum(sphere(q, e, ER + 0.0005), opening(q) - 0.0005), 0.0015)
    d = smin(d, lid, 0.011)
    d = smax(d, -np.maximum(sphere(q, e, ER + 0.0002), opening(q)), 0.0012)
    crease = cone(q, (0.036, 0.0245, 0.176), (0.066, 0.0345, 0.178), 0.0013, 0.0013)
    d = smax(d, -np.minimum(crease, cone(q, (0.066, 0.0345, 0.178), (0.098, 0.0245, 0.158), 0.0013, 0.0010)), 0.006)
    # lips
    up = polycap(q, [(0.0, -0.1160, 0.1865), (0.0095, -0.1128, 0.1865), (0.028, -0.1182, 0.1770), (0.0455, -0.1245, 0.1600)], [0.0070, 0.0078, 0.0068, 0.0030])
    lo = polycap(q, [(0.0, -0.1370, 0.1835), (0.018, -0.1360, 0.1800), (0.034, -0.1308, 0.1700), (0.0450, -0.1255, 0.1600)], [0.0100, 0.0095, 0.0070, 0.0030])
    d = smin(d, np.minimum(up, lo), 0.0065)
    d = smax(d, -polycap(q, [(0.0, -0.1258, 0.1985), (0.020, -0.1248, 0.1945), (0.0480, -0.1235, 0.1660)], [0.0016, 0.0017, 0.0026]), 0.0035)
    d = smax(d, -slit(q0), 0.0022)
    d = smax(d, -ellipsoid(q, (0, -0.158, 0.194), (0.030, 0.0085, 0.013)), 0.012)                        # under the lower lip
    # ear
    Re = np.stack([unit((1, 0.0, 0.42)), unit((0, 1, -0.16)), np.cross(unit((1, 0.0, 0.42)), unit((0, 1, -0.16)))])
    c0 = (0.152, -0.006, -0.012)
    def er(a, b, c):
        return V(*c0) + V(a, b, c) @ Re
    ear = ellipsoid(q, c0, (0.0125, 0.048, 0.031), Re)
    ear = smax(ear, -ellipsoid(q, er(0.0125, 0.002, 0.006), (0.0125, 0.029, 0.0175), Re), 0.004)
    helix = polycap(q, [er(0.006, 0.006, 0.026), er(0.009, 0.034, 0.018), er(0.010, 0.047, -0.004), er(0.009, 0.034, -0.026), er(0.007, 0.006, -0.031), er(0.005, -0.022, -0.020)], [0.0050, 0.0062, 0.0066, 0.0066, 0.0058, 0.0050])
    ear = smin(ear, helix, 0.004)
    ear = smin(ear, polycap(q, [er(0.008, 0.024, -0.006), er(0.010, 0.004, -0.0155), er(0.009, -0.018, -0.008)], [0.0040, 0.0048, 0.0045]), 0.004)
    ear = smin(ear, ellipsoid(q, er(0.004, -0.043, 0.004), (0.0085, 0.0150, 0.0130), Re), 0.006)          # lobe
    ear = smin(ear, ellipsoid(q, er(0.005, -0.006, 0.0250), (0.0070, 0.0100, 0.0065), Re), 0.004)        # tragus
    d = smin(d, ear, 0.010)
    return d

STUBBLE = 0.36   # strength of the beard shadow (0 = clean shaven, ~0.95 = full black beard)
def beard_mask(q):
    """trimmed boxed beard: sideburn, sharp cheek line, moustache, chin; 0..1"""
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    line = -0.083 - 0.30 * np.clip(0.105 - x, 0, 0.055) + 1.25 * np.clip(x - 0.108, 0, 0.04)          # cheek line, dips toward the mouth
    low = smooth01(line - y, -0.0025, 0.0045)
    side = smooth01(0.030 - np.abs(z + 0.000 - 0.034), 0.0, 0.006) * smooth01(0.026 - y, 0.0, 0.05) * (x > 0.10)   # sideburn fades up
    front = smooth01(z, 0.002, 0.012)
    m = np.maximum(low * front, side * 0.9)
    mo = smooth01(0.0115 + 0.10 * np.clip(x, 0, 0.05) - np.abs(y + 0.0985 + 0.33 * np.clip(x - 0.012, 0, 0.06)), 0, 0.004) * smooth01(0.060 - x, 0, 0.006) * (z > 0.12)
    m = np.maximum(m * (1 - ((x < 0.054) & (y > -0.112) & (z > 0.10))), mo)
    lips = np.sqrt((np.maximum(np.abs(x), 0) / 0.052) ** 2 + ((y + 0.1262) / (0.0215 - 0.10 * np.clip(x, 0, 0.05))) ** 2)
    m = m * smooth01(lips, 0.92, 1.08)
    under = ((x / 0.028) ** 2 + ((y + 0.158) / 0.0085) ** 2)
    m = m * np.where(z > 0.12, 0.45 + 0.55 * smooth01(under, 0.5, 1.4), 1)
    return m.astype(np.float32)

def eye(P):
    q = L(P)
    d = sphere(q, EYE, ER)
    d = smin(d, ellipsoid(q, EYE + V(-0.002, 0.0, ER - 0.0065), (0.0165, 0.0165, 0.0085)), 0.004)      # cornea bulge
    return np.maximum(d, opening(q) - 0.0095)

def brow(P):
    q = L(P)
    ln = polycap(q, [(0.0190, 0.0400, 0.180), (0.0360, 0.0480, 0.180), (0.0680, 0.0620, 0.166), (0.0960, 0.0580, 0.132), (0.1130, 0.0440, 0.102)], [0.0072, 0.0098, 0.0088, 0.0056, 0.0016])
    f = face(P)
    d = smax(np.abs(f - 0.0010) - 0.0042, ln * 1.0, 0.004)
    # combed hair ridges
    a = q[..., 0] * 230 + q[..., 1] * 330
    return d + 0.0 * a

PARTS = {
    'face': (face, (-0.016, 1.735, -0.215), (0.205, 2.26, 0.255), 0.0021),
    'eye':  (eye,  (0.02, 1.985, 0.125), (0.11, 2.045, 0.205), 0.0012),
    'teeth': (teeth, (-0.012, 1.845, 0.150), (0.05, 1.90, 0.200), 0.0011),
    'brow': (brow, (0.0, 2.03, 0.09), (0.125, 2.09, 0.21), 0.0012),
}
BUDGET = dict(face=3100, eye=150, teeth=170, brow=300)
JOINT_CUT = 0.024

def cover(name, p, F):
    q = p - C
    if name == 'face':
        return ((q[:, 1] < -0.155) & (np.hypot(q[:, 0], (q[:, 2] + 0.02) / 1.0) < 0.060)) | ((np.linalg.norm(q - EYE, axis=1) < ER - 0.002))
    if name == 'teeth':
        return q[:, 2] < 0.1735 - 13.0 * q[:, 0] ** 2 - 0.001
    if name == 'eye':
        return (q[:, 2] < 0.140) | (opening(q) > 0.0088)
    return F['face'](p) < -0.0012

def density(name, co):
    q = co - C
    w = np.full(len(co), 0.12)
    if name == 'face':
        for c, r, s in (((0.063, 0.012, 0.17), 0.045, 1.0), ((0, -0.06, 0.20), 0.045, 0.9), ((0.02, -0.125, 0.18), 0.045, 1.0), ((0.17, -0.005, -0.015), 0.055, 0.85), ((0.03, -0.20, 0.13), 0.06, 0.35), ((0.09, -0.12, 0.05), 0.09, 0.3)):
            w = np.maximum(w, s * np.exp(-(np.linalg.norm(q - np.array(c), axis=1) / r) ** 4))
    return w

def weights(p, prt, order):
    W = np.zeros((len(p), 7), np.float32); W[:, 2] = 1
    return W

def ink(p, prt, order):
    q = p - C
    k = np.where(prt == order.index('face'), 0.0135, 0.0)
    ear = (q[:, 0] > 0.142) & (np.abs(q[:, 1] + 0.005) < 0.07) & (np.abs(q[:, 2] + 0.016) < 0.045)
    k = np.where(ear, 0.0055, k)
    fr = (q[:, 2] > 0.125) & (q[:, 1] < 0.03) & (q[:, 1] > -0.16) & (np.abs(q[:, 0]) < 0.10)      # nose, lids, lips: finer line
    k = np.where(fr & (prt == order.index('face')), 0.0042, k)
    return k.astype(np.float32)

AO_BOX = ((-0.24, 1.62, -0.28), (0.24, 2.32, 0.32), 0.0045)
AO_RAYS = ((0.006, .8), (0.014, 1), (0.03, .9), (0.06, .55), (0.11, .3))
def union(q, F):
    neck = cone(q, (0, 1.60, -0.022), (0, 1.90, 0.006), 0.090, 0.080)
    return np.minimum(np.minimum(F['face'](q), F['eye'](q)), neck)

def paint(order, I, P, N, ao, cav):
    from paint import lin, noise
    out = np.zeros((len(P), 3), np.float32)
    q = P - C; x, y, z = q.T
    val = np.clip(cav, 0, 1); rid = np.clip(-cav, 0, 1)
    mix = lambda a, b, t: a * (1 - t[:, None]) + b * t[:, None]
    k = I == order.index('face')
    Q0 = q[k]; Q = close(Q0); X, Y, Z = Q.T; v, r, a = val[k], rid[k], ao[k]
    c = np.repeat(lin('#BD7E50')[None], k.sum(), 0)
    c = c * (1 + 0.045 * noise(Q, 45, 11))[:, None]
    # colour zones: warm cheeks, nose and ears; lighter forehead; cooler jaw
    warm = 0.42 * np.exp(-(np.linalg.norm(Q - V(0.092, -0.050, 0.12), axis=1) / 0.045) ** 2) + 0.45 * np.exp(-(np.linalg.norm(Q - V(0, -0.058, 0.215), axis=1) / 0.028) ** 2) + 0.50 * smooth01(X, 0.140, 0.158) * (np.abs(Y + 0.005) < 0.07)
    c = mix(c, lin('#B45F3A'), np.clip(warm, 0, 0.6))
    c = mix(c, lin('#D79A68'), 0.35 * smooth01(Y, 0.06, 0.12) * smooth01(Z, 0.08, 0.14))
    # shaved scalp: a cool shadow with a clean hairline
    hl = Y - (0.135 - 0.9 * np.clip(Z - 0.105, 0, 0.1) * 0 + 0.05 * np.cos(X * 26) - 1.7 * np.clip(0.10 - Z, 0, 0.055))
    back = smooth01(-Z, 0.0, 0.05) * smooth01(Y, -0.095, -0.045)
    scalp = np.maximum(smooth01(hl, -0.012, 0.034), back) * (X < 0.168)
    c = mix(c, lin('#7A5540'), 0.30 * scalp * (0.85 + 0.15 * noise(Q, 420, 5)))
    # sockets and lids
    eyeD = np.sqrt(((X - 0.063) / 0.050) ** 2 + ((Y - 0.012) / 0.030) ** 2)
    c = mix(c, lin('#8A4F31'), 0.45 * (1 - smooth01(eyeD, 0.55, 1.15)) * (Z > 0.10))
    op = opening(Q); lash = np.exp(-((op - 0.0012) / 0.0022) ** 2) * (Z > 0.13) * (Y > 0.0075 + 0.10 * (X - 0.0635))
    lowl = np.exp(-((op - 0.0010) / 0.0016) ** 2) * (Z > 0.13)
    c = mix(c, lin('#8A4A36'), 0.6 * lowl); c = mix(c, lin('#160D09'), np.clip(1.15 * lash, 0, 0.95))
    # lips
    lp = np.sqrt((X / 0.047) ** 2 + ((Y + 0.1262) / (0.0195 - 0.20 * np.clip(X, 0, 0.05))) ** 2)
    lips = (1 - smooth01(lp, 0.86, 1.02)) * (Z > 0.13)
    c = mix(c, lin('#93503B'), 0.85 * lips)
    c = mix(c, lin('#4A1F16'), np.clip(1.3 * np.exp(-((Y + 0.1253 - 0.045 * X) / 0.0022) ** 2), 0, 1) * (X < 0.047) * (Z > 0.13))
    # light stubble: a faint cool shadow with fine speckle, soft at the edges
    b = beard_mask(Q); speck = np.clip(0.5 + 0.9 * noise(Q, 2100, 8) * noise(Q, 1700, 9), 0, 1)
    c = mix(c, lin('#33302F'), np.clip(b * (STUBBLE + 0.26 * (speck - 0.4)), 0, 1))
    c = mix(c, lin('#3A1A10'), np.exp(-(np.linalg.norm(Q - V(0.0115, -0.0765, 0.193), axis=1) / 0.0080) ** 2))
    # inside of the mouth
    ins = smooth01(0.1775 - 9.0 * X ** 2 - Q0[:, 2], 0, 0.006) * (slit(Q0) < 0.004) * (Q0[:, 2] > 0.12)
    c = mix(c, lin('#2A0B09'), ins)
    m = 1 + 0.16 * r - 0.42 * v
    c = c * np.maximum(m, 0.3)[:, None] * (0.34 + 0.66 * a ** 0.9)[:, None] * (V(1.0, 0.86, 0.82) ** (1 - a)[:, None])
    out[k] = c
    # eye
    k = I == order.index('eye'); Q = q[k]; d = np.hypot(Q[:, 0] - 0.0610, Q[:, 1] - 0.0105)
    c = np.repeat(lin('#F1EAE0')[None], k.sum(), 0)
    c = mix(c, lin('#D99C86'), 0.6 * smooth01(np.abs(Q[:, 0] - 0.0635), 0.024, 0.036))
    ang = np.arctan2(Q[:, 1] - 0.0105, Q[:, 0] - 0.0610)
    iris = lin('#472612') * (0.75 + 0.45 * smooth01(-(Q[:, 1] - 0.0105), -0.006, 0.012) + 0.16 * np.sin(ang * 26))[:, None]
    c = mix(c, iris, 1 - smooth01(d, 0.0142, 0.0156))
    c = mix(c, lin('#1C0E07'), np.exp(-((d - 0.0144) / 0.0019) ** 2) * 0.95)
    c = mix(c, lin('#060404'), 1 - smooth01(d, 0.0066, 0.0078))
    sh = smooth01(opening(Q) + 0.0085, 0.0, 0.0085) * (Q[:, 1] > 0.010)
    c = c * (1 - 0.62 * sh)[:, None]
    c = mix(c, V(1.0, 1.0, 1.0), 1 - smooth01(np.hypot(Q[:, 0] - 0.0555, Q[:, 1] - 0.0160), 0.0030, 0.0040))
    out[k] = c
    k = I == order.index('teeth'); Q = q[k]
    g = np.abs(np.mod(Q[:, 0] + 0.0045, 0.0090) - 0.0045)
    c = np.repeat(lin('#EFE6D2')[None], k.sum(), 0) * (1 - 0.45 * np.exp(-(g / 0.0009) ** 2))[:, None]
    out[k] = c * (0.55 + 0.45 * smooth01(0.040 - Q[:, 0], 0, 0.020))[:, None]
    k = I == order.index('brow'); Q = q[k]
    s = 0.5 + 0.5 * np.sin(Q[:, 0] * 690 + Q[:, 1] * 990 + 2 * noise(Q, 120, 4))
    out[k] = lin('#0F0A08') * (0.7 + 0.9 * s)[:, None]
    return out

# ───────── expressions ─────────
def base(co, prt, order):
    """resting face: mouth closed (teeth together)"""
    q = co - C
    b = np.where((prt == order.index('face'))[:, None], close(q), q)
    t = prt == order.index('teeth')
    low = t & (q[:, 1] < MY - 0.0070)
    b[low, 1] += GAP
    return b + C

def morphs(b, co, prt, order):
    """name -> (mode, displacement of the right half). mode: both | side (one half at a time) | anti (eyes turn together)"""
    q = b - C; o = co - C
    x, y, z = q.T
    F_, E_, B_, T_ = (prt == order.index(n) for n in ('face', 'eye', 'brow', 'teeth'))
    Z3 = np.zeros_like(q)
    front = smooth01(z, 0.06, 0.12)
    lower_sk = o[:, 1] < MY - GAP * mouth_w(o[:, 0]) * 0.5          # below the slit
    lowT = T_ & (o[:, 1] < MY - 0.0070)
    # lids
    u = np.clip((x - 0.0635) / 0.0375, -1, 1)
    mid = 0.0085 + 0.10 * (x - 0.0635)
    eu = mid + np.maximum(0.0104 * (1 - np.abs(u) ** 2.6) + 0.0008 * u, 0); el = mid - 0.0118 * (1 - np.abs(u) ** 2.0)
    meet = el + 0.18 * (eu - el)
    rv = q - EYE; rad = np.linalg.norm(rv, axis=1)
    near = F_ * (1 - smooth01(rad - ER, 0.008, 0.017)) * smooth01(z, 0.135, 0.150)
    def lids(amt, low_amt=1.0):
        up = y > (eu + el) / 2
        k = np.where(up, near * (1 - smooth01(y - eu, 0.0015, 0.0200)), near * (1 - smooth01(el - y, 0.0015, 0.0150)) * low_amt)
        ty = y + np.where(up, meet - eu, meet - el) * k * amt
        ryz = np.hypot(rv[:, 1], rv[:, 2]); a = np.arcsin(np.clip((ty - EYE[1]) / np.maximum(ryz, 1e-6), -0.98, 0.98)); a0 = np.arcsin(np.clip(rv[:, 1] / np.maximum(ryz, 1e-6), -0.98, 0.98))
        n = rv.copy(); n[:, 1] = ryz * np.sin(a); n[:, 2] = np.where(np.abs(a - a0) > 1e-5, ryz * np.cos(a), rv[:, 2])
        rr = np.linalg.norm(n, axis=1); want = np.maximum(rr, ER + 0.0042); hit = (k * amt > 0.05)
        n = np.where(hit[:, None], n * (want / np.maximum(rr, 1e-6))[:, None], n)
        return (n - rv) * F_[:, None]
    # brows: the hair strip and the skin under it move together
    bm = np.exp(-((y - (0.040 + 0.24 * np.clip(x, 0, 0.09))) / 0.026) ** 2) * front * (1 - smooth01(x, 0.085, 0.135)) * (F_ | B_)
    bm = np.where(B_, np.maximum(bm, 0.9), bm)
    inner = 1 - smooth01(x, 0.015, 0.085)
    def brow_move(dy_in, dy_out, dx_in, dz=0.0):
        d = Z3.copy(); d[:, 1] = bm * (dy_in * inner + dy_out * (1 - inner)); d[:, 0] = bm * dx_in * inner * smooth01(x, 0.0, 0.02); d[:, 2] = bm * dz; return d
    # mouth pieces
    mw = np.clip(1 - (np.abs(x) / 0.060) ** 2, 0, 1) * smooth01(z, 0.12, 0.15) * F_
    upL = mw * (~lower_sk) * (1 - smooth01(y - MY, 0.012, 0.040)) * (y < -0.080)
    loL = mw * lower_sk * (1 - smooth01(MY - y, 0.016, 0.045))
    corner = np.exp(-(np.linalg.norm((q - V(MW, MY, 0.163)) / V(1, 1, 1.4), axis=1) / 0.024) ** 2) * smooth01(x, 0.0, 0.020) * F_
    cheek = np.exp(-(np.linalg.norm(q - V(0.078, -0.048, 0.150), axis=1) / 0.034) ** 2) * F_ * smooth01(-y, 0.012, 0.030)
    nost = np.exp(-(np.linalg.norm(q - V(0.022, -0.062, 0.185), axis=1) / 0.014) ** 2) * F_ * smooth01(x, 0.0, 0.010)
    def add(d, w, dx=0.0, dy=0.0, dz=0.0):
        d[:, 0] += w * dx; d[:, 1] += w * dy; d[:, 2] += w * dz; return d
    # jaw: the slit opens back to the sculpt, then everything under the mouth swings on the hinge by the ears
    def jaw(open_, ang):
        d = (o - q) * open_ * F_[:, None]
        width = 0.004 + 1.1 * np.maximum(np.abs(x) - MW + 0.004, 0) + 0.05 * (1 - smooth01(z, 0.06, 0.14))
        jw = np.where(np.abs(x) < MW - 0.002, lower_sk.astype(np.float32), smooth01((MY - y) / width + 0.5, 0, 1)) * smooth01(z, -0.015, 0.060) * F_
        jw = np.where(lowT, 1.0, jw)
        hy, hz = -0.045, -0.005
        ry, rz = y - hy, z - hz
        ny = ry * np.cos(ang) - rz * np.sin(ang); nz = ry * np.sin(ang) + rz * np.cos(ang)
        d[:, 1] += jw * (ny - ry); d[:, 2] += jw * (nz - rz)
        d[lowT, 1] -= GAP * open_ * 0.6
        return d
    grit = lids(0.34) + brow_move(-0.0125, -0.0030, -0.0045, 0.0035)
    add(grit, upL, 0, 0.0085, 0.001); add(grit, loL, 0, -0.0105, 0.001); add(grit, corner, 0.0070, -0.0015, -0.003); add(grit, cheek, 0.001, 0.0045, 0.002); add(grit, nost, 0.0035, 0.0020)
    pain = lids(0.96) + brow_move(0.0050, -0.0075, -0.0060, 0.0025) + jaw(0.9, 0.075)
    add(pain, upL, 0, 0.0065); add(pain, corner, 0.0085, -0.0030, -0.003); add(pain, cheek, 0.0, 0.0085, 0.003); add(pain, nost, 0.0025, 0.0025)
    smirk = lids(0.16, 1.8); add(smirk, corner, 0.0085, 0.0165, -0.002); add(smirk, cheek, 0.001, 0.0085, 0.0040)
    look = Z3.copy(); a = 0.23
    look[:, 0] = np.where(E_, rv[:, 0] * (np.cos(a) - 1) + rv[:, 2] * np.sin(a), 0); look[:, 2] = np.where(E_, -rv[:, 0] * np.sin(a) + rv[:, 2] * (np.cos(a) - 1), 0) * 0.6
    out = dict(blink=('side', lids(1.0)), jaw=('both', jaw(1.0, 0.125)), grit=('both', grit), pain=('both', pain), smirk=('side', smirk), brow=('side', brow_move(0.0095, 0.0110, 0.0, 0.0010)), look=('anti', look))
    c0 = co[:, 0] == 0
    for k, (mode, d) in out.items():
        if mode == 'both': d[c0, 0] = 0
        else: d[c0] = 0
        if mode == 'side': d *= smooth01(x, 0.0, 0.012)[:, None]
    return out
