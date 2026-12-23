"""The other five fighters' heads: Chet's head sculpt (chet_head.py) with their own bone structure (`warp`), hair, beard,
moustache and glasses. Expressions come along for free: the same morphs, carried through the warp. HERO=fady|saf|jav|jam|immy"""
import os, importlib.util, numpy as np
from sdf import *
_s = importlib.util.spec_from_file_location('chet_head_copy', os.path.join(os.path.dirname(__file__), 'chet_head.py'))
b = importlib.util.module_from_spec(_s); _s.loader.exec_module(b)
C, EYE, ER, MY, MW, GAP = b.C, b.EYE, b.ER, b.MY, b.MW, b.GAP
# scale x/y/z, jaw width, chin (drop, forward), nose (width, longer, forward, bridge hump), eye size, eye tilt, cheek, brow (raise in, raise out, forward), lips, mouth width, forehead
HEROES = dict(
    fady=dict(u=1.00, hs=1.00, skin='#BE7D4E', s=(.955, 1.045, .99), jaw=-.09, chin=(.008, .006), nose=(-.06, .008, .006, .0060), eye=1.03, tilt=.0020, cheek=-.003, brow=(.013, .009, -.001), lips=.05, mw=-.02, fore=.05,
              hair='curls', tache='handlebar', beard=None, specs=None, stubble=.22, haircol='#1C1512', hairhi='#4A372B', browcol=None, browk=1.05, sleepy=0),
    saf=dict(u=.93, hs=1.08, skin='#C8895C', s=(1.03, .985, 1.02), jaw=.06, chin=(.0, .004), nose=(.24, .004, .008, .003), eye=.96, tilt=-.001, cheek=.007, brow=(.008, .001, .003), lips=.0, mw=.02, fore=.0,
             hair='swept', tache='bushy', beard='long', specs='aviator', stubble=.05, haircol='#8F8B85', hairhi='#E6E2DA', browcol='#5E5955', browk=1.35, sleepy=0, old=True),
    jav=dict(u=1.20, hs=.98, skin='#C58657', s=(.985, 1.05, .99), jaw=.05, chin=(.006, .002), nose=(.12, .010, .003, .000), eye=1.02, tilt=-.0035, cheek=.004, brow=(.020, .004, -.003), lips=.12, mw=.03, fore=.02,
             hair='messy', tache='trim', beard='boxed', specs='square', stubble=.10, haircol='#1B1512', hairhi='#54443A', browcol=None, browk=1.10, sleepy=.42),
    jam=dict(u=1.16, hs=1.00, skin='#C48456', s=(.93, 1.06, .99), jaw=-.03, chin=(.010, .008), nose=(.05, .010, .004, .004), eye=.97, tilt=.001, cheek=-.006, brow=(.001, .001, .004), lips=-.05, mw=-.03, fore=.02,
             hair=None, tache='trim', beard='short', specs=None, stubble=.10, haircol='#17110E', hairhi='#4A3A30', browcol=None, browk=1.25, sleepy=0),
    immy=dict(u=.80, hs=1.00, skin='#AE6F43', s=(1.045, .985, 1.03), jaw=.10, chin=(.0, .002), nose=(.16, .010, .009, .0055), eye=1.05, tilt=.003, cheek=.008, brow=(.019, .013, -.001), lips=.10, mw=.05, fore=-.03,
              hair=None, tache='bushy', beard='round', specs=None, stubble=.08, haircol='#14100E', hairhi='#4B392E', browcol=None, browk=1.40, sleepy=.12, kohl=True),
)
WHO = os.environ.get('HERO', 'fady'); Q = HEROES[WHO]
b.STUBBLE = Q['stubble']
L = b.L
def wr(u, k=0.45): return np.sin(u) * (1 - k) + k * (1 - 2 * np.abs(np.sin(u * 0.5 + 0.7)) ** 0.8)
def soft(q, seed, f):
    r = np.random.RandomState(seed); s = 0
    for i in range(4):
        d = r.normal(size=3); d /= np.linalg.norm(d); s = s + np.sin(q @ d.astype(np.float32) * f * (0.7 + 0.3 * i) + r.uniform(0, 6.28))
    return s / 2.6

# ───────── face: Chet's, with wrinkles where age or habit put them ─────────
def face(P):
    d = b.face(P); q = b.close(L(P))
    if Q.get('old'):
        for y0, w in ((0.088, .062), (0.108, .070), (0.127, .060)):
            d = smax(d, -polycap(q, [(0, y0, 0.166 - (y0 - .088) * .35), (w * .6, y0 + .004, 0.155 - (y0 - .088) * .35), (w * 1.15, y0 - .003, 0.128 - (y0 - .088) * .3)], [.0022, .0020, .0008]), 0.006)
        for a in (-.012, .000, .012): d = smax(d, -cone(q, (.110, .008 + a, .117), (.128, .008 + a * 2.0, .092), .0016, .0008), 0.004)
    if WHO in ('saf', 'immy', 'jav'):
        d = smax(d, -polycap(q, [(.030, -.062, .183), (.048, -.088, .166), (.058, -.112, .150)], [.0030, .0032, .0015]), 0.012)
    return d
b_face = b.face
def brow(P):
    k = Q['browk']; q = L(P)
    ln = polycap(q, [(0.0190, 0.0400, 0.180), (0.0360, 0.0480, 0.180), (0.0680, 0.0620, 0.166), (0.0960, 0.0580, 0.132), (0.1130, 0.0440, 0.102)], np.array([0.0072, 0.0098, 0.0088, 0.0056, 0.0016]) * k)
    a = q[..., 0] * 420 + q[..., 1] * 620
    return smax(np.abs(b.face(P) - 0.0010) - 0.0042 * k ** .5, ln, 0.004) - 0.00035 * np.sin(a)

# ───────── beard and moustache ─────────
def bmask(q):
    """1 inside the beard; q = resting face"""
    x, y, z = q[..., 0], q[..., 1], q[..., 2]; k = Q['beard']
    up = {'long': .016, 'round': .014, 'boxed': .000, 'short': -.006}[k]
    j = 0.0025 * np.sin(x * 210 + z * 170) + 0.0018 * np.sin(z * 330 - y * 200)
    line = -0.083 + up + j - 0.30 * np.clip(0.105 - x, 0, 0.055) + 1.25 * np.clip(x - 0.108, 0, 0.04)
    low = smooth01(line - y, -0.004, 0.008)
    side = smooth01(0.028 - np.abs(z - 0.036), 0.0, 0.010) * smooth01(0.022 - y, 0.0, 0.05) * (x > 0.10)
    m = np.maximum(low * smooth01(z, 0.000, 0.016), side)
    m = m * (1 - smooth01(0.060 - x, 0, 0.008) * smooth01(y + 0.114, -.002, .004) * (z > 0.10))     # nothing above the mouth (that is the moustache)
    lips = np.sqrt((x / 0.054) ** 2 + ((y + 0.1275) / 0.0235) ** 2)
    return (m * smooth01(lips, 0.94, 1.14)).astype(np.float32)
def beard(P):
    q0 = L(P); q = b.close(q0); x, y, z = q[..., 0], q[..., 1], q[..., 2]; k = Q['beard']; f = b.face(P)
    th = {'long': .024, 'round': .027, 'boxed': .014, 'short': .0085}[k]
    phi = np.arctan2(x, np.maximum(z + 0.03, 0.01))
    m = bmask(q); grow = smooth01(-y, 0.06, 0.17)
    d = f - (th * (0.45 + 0.55 * grow) + 0.005) * m + 0.005
    ext = dict(long=((0, -0.222, 0.112), (0.094, 0.150, 0.066)), round=((0, -0.190, 0.092), (0.124, 0.110, 0.094)), boxed=((0, -0.190, 0.100), (0.084, 0.050, 0.070)), short=None)[k]
    if ext:
        e = ellipsoid(q, *ext)
        if k == 'long': e = smin(e, cone(q, (0.0, -0.30, 0.118), (0.0, -0.385, 0.108), 0.052, 0.012), 0.05)   # comes to a point
        e = smax(e, y + 0.150, 0.03)
        d = smin(d, e, 0.03)
    cl = {'long': .0060, 'round': .0068, 'boxed': .0036, 'short': .0018}[k]
    hang = smooth01(-y, 0.05, 0.13)
    u = phi * 13 + 2.0 * np.sin(y * 30 + 2 * phi) + 1.8 * soft(q, 3, 24)
    d = d - m * (cl * wr(u) * (0.35 + 0.65 * hang) + 0.0010 * np.sin(phi * 70 + 3.5 * np.sin(y * 38) + 3.0 * soft(q, 5, 45)) * (0.5 + 0.5 * soft(q, 9, 30))) if not ext else d - np.clip(np.maximum(m, hang), 0, 1) * (cl * wr(u) * (0.35 + 0.65 * hang) + 0.0012 * np.sin(phi * 70 + 3.5 * np.sin(y * 38) + 3.0 * soft(q, 5, 45)) * (0.5 + 0.5 * soft(q, 9, 30)))
    d = smax(d, -(f + 0.0040), 0.003)
    lips = (np.sqrt((x / 0.052) ** 2 + ((y + 0.1275) / 0.0215) ** 2) - 1) * 0.020       # keep the lips free
    return smax(d, np.where(z > 0.08, -lips, -1.0), 0.004)
def tache(P):
    q = L(P); x, y, z = q[..., 0], q[..., 1], q[..., 2]; k = Q['tache']
    if k == 'handlebar':
        pts = [(0.0030, -0.0940, 0.1985), (0.0260, -0.1035, 0.1920), (0.0500, -0.1090, 0.1740), (0.0700, -0.1010, 0.1580), (0.0850, -0.0820, 0.1500), (0.0865, -0.0650, 0.1520), (0.0770, -0.0590, 0.1580)]
        d = polycap(q, pts, [0.0110, 0.0145, 0.0115, 0.0078, 0.0052, 0.0038, 0.0022])
        fl = x * 190 + y * 330; dep = 0.0013
    elif k == 'bushy':
        g = 1.12 if WHO == 'immy' else 1.0
        d = polycap(q, [(0.0030, -0.0930, 0.1975), (0.0280, -0.1010, 0.1930), (0.0540, -0.1170, 0.1690), (0.0660, -0.1390, 0.1540)], np.array([0.0115, 0.0165, 0.0145, 0.0070]) * g)
        fl = x * 330 - y * 150; dep = 0.0016
    else:
        f = b.face(P); mo = polycap(q, [(0.0050, -0.0960, 0.195), (0.0280, -0.1010, 0.185), (0.0480, -0.1130, 0.165), (0.0560, -0.1300, 0.155)], [0.0070, 0.0088, 0.0080, 0.0070])
        d = smax(np.abs(f - 0.0025) - 0.0052, mo, 0.004); fl = x * 300 - y * 220; dep = 0.0010
    d = d - dep * np.sin(fl + 1.0 * soft(q, 7, 70))
    return smax(d, 0.0016 - x, 0.004) if k != 'trim' else d    # parted under the nose

# ───────── hair ─────────
def hairline(q):
    """height of the hairline around the head"""
    az = np.arctan2(q[..., 0], q[..., 2] + 0.010)
    top = {'curls': .132, 'swept': .150, 'messy': .128}[Q['hair']]
    return interp(az, [0, .45, .80, 1.02, 1.20, 1.36, 1.46, 1.62, 1.86, 2.02, 2.4, 3.15], [top, top + .004, top - .018, .066, -.012, -.022, .050, .058, .046, -.050, -.108, -.118])
def hmask(q):
    j = (0.0012 if Q['hair'] == 'swept' else 0.0030) * np.sin(np.arctan2(q[..., 0], q[..., 2]) * 60) + 0.003 * soft(q, 11, 90)
    return smooth01(q[..., 1] - hairline(q) + j, -0.002, 0.012)
if Q['hair'] == 'curls':
    rs = np.random.RandomState(5); cand = []
    for _ in range(9000):   # scatter curl centres over the scalp, evenly
        v = rs.normal(size=3); v /= np.linalg.norm(v); v[0] = abs(v[0])
        c = np.array([0, 0.078, -0.014]) + v * np.array([0.158, 0.160, 0.176])
        if c[1] < float(hairline(c[None].astype(np.float32))[0]) + 0.012 or (c[2] > 0.09 and c[1] < 0.15): continue
        c = np.array([0, 0.078, -0.014]) + v * (np.array([0.158, 0.160, 0.176]) + (0.018 + 0.022 * max(v[1], 0)))
        if c[0] < 0.013: c[0] = 0
        if all(np.linalg.norm(c - o) > 0.040 for o, _ in cand): cand.append((c, v))
    front = [((0.018, .172, .150), (0.1, .4, .9)), ((.058, .166, .140), (.35, .35, .85)), ((.094, .148, .112), (.65, .25, .7)), ((.040, .150, .163), (.2, .1, .95))]
    CURLS = [(c.astype(np.float32), v, r_) for (c, v), r_ in zip(cand, rs.uniform(.026, .036, 999))] + [(np.array(c, np.float32), np.array(v) / np.linalg.norm(v), .024) for c, v in front]
def hair(P):
    q = L(P); x, y, z = q[..., 0], q[..., 1], q[..., 2]; k = Q['hair']; s = b.skull(q); m = hmask(q)
    if k == 'curls':
        d = s - 0.018 * m + 0.005
        for i, (c, v, r) in enumerate(CURLS):
            p = q - c; dist = np.sqrt((p * p).sum(-1)); near = dist < r * 1.8
            if not near.any(): continue
            pn = p[near]; e1 = np.cross(v, (0.3, 1, 0.2)); e1 /= np.linalg.norm(e1); e2 = np.cross(v, e1)
            a, c2 = pn @ e1.astype(np.float32), pn @ e2.astype(np.float32); rho = np.sqrt(a * a + c2 * c2); an = np.arctan2(c2, a) * (1 if i % 2 else -1)
            g = 0.0042 * np.cos(an + rho * 430) * smooth01(rho, 0.001, 0.008)
            dd = dist[near] - r - g
            d[near] = smin(d[near], dd, 0.0035)
    elif k == 'swept':
        vol = 0.012 + 0.016 * smooth01(y, 0.10, 0.22) * smooth01(z, -0.10, 0.10)
        d = s - (vol + 0.005) * m + 0.005
        th = np.arctan2(x, y - 0.02 + 0.25 * np.clip(-z, 0, 1))
        d = d - m * (0.0055 * wr(th * 15 + 1.2 * np.sin(z * 20) + 1.3 * soft(q, 3, 20)) + 0.0010 * np.sin(th * 80 + 2.5 * np.sin(z * 34) + 2.2 * soft(q, 5, 40)) * (0.5 + 0.5 * soft(q, 9, 26)))
        c = V(0, 0.178, -0.182); p = q - c; r = np.sqrt((p * p).sum(-1)); ax = unit((0, 0.45, -0.9))
        h_ = p @ ax; an = np.arctan2(p[..., 0], p @ np.cross(ax, V(1, 0, 0)))
        bun = r - 0.060 - 0.0050 * wr(np.abs(an) * 5 + h_ * 85) - 0.0010 * np.sin(np.abs(an) * 26 + h_ * 420)
        d = smin(d, bun, 0.010)
        e = p + ax * 0.047; hh = e @ ax; rr = np.sqrt(np.maximum((e * e).sum(-1) - hh * hh, 0))
        d = smin(d, np.sqrt((rr - 0.040) ** 2 + hh ** 2) - 0.0085, 0.002)       # hair tie
    else:  # bed hair: short sides, tufts pointing everywhere
        vol = 0.011 + 0.018 * smooth01(y, 0.12, 0.20)
        th = np.arctan2(x, z + 0.02)
        d = s - (vol + 0.005) * m + 0.005 - m * (0.0046 * wr(th * 12 + 1.8 * np.sin(y * 26) + 1.6 * soft(q, 3, 22)) + 0.0009 * np.sin(th * 70 + 3 * np.sin(y * 40) + 2.5 * soft(q, 5, 40)) * (0.5 + 0.5 * soft(q, 9, 26)))
        for c0, tip, r in TUFTS:
            mid = np.array(c0) + (np.array(tip) - np.array(c0)) * 0.92 + np.array([0, -0.006, 0]); t = cone(q, c0, mid, r * 1.05, 0.0075); g = (q - V(*c0)) @ np.cross(unit(np.array(tip) - np.array(c0)), V(0.2, 0.3, 1)).astype(np.float32)
            d = smin(d, t - 0.0014 * np.sin(g * 420), 0.016)
    return smax(d, -(s + 0.0045), 0.003)
TUFTS = [((.020, .200, .105), (.040, .262, .165), .026), ((.062, .190, .090), (.110, .238, .140), .025), ((.0, .222, .050), (.012, .290, .072), .028), ((.050, .222, .030), (.086, .292, .040), .028),
         ((.096, .185, .035), (.158, .232, .050), .025), ((.030, .232, -.030), (.052, .298, -.062), .029), ((.090, .200, -.040), (.146, .250, -.074), .027), ((.0, .210, -.095), (.010, .262, -.150), .028),
         ((.066, .185, -.105), (.104, .222, -.168), .026), ((.128, .110, -.050), (.186, .140, -.086), .022), ((.0, .130, -.165), (.014, .146, -.226), .026), ((.070, .110, -.150), (.100, .110, -.208), .024), ((.052, .172, .126), (.030, .176, .188), .020)]

# ───────── glasses ─────────
def zf(x): return 0.2140 - 1.9 * np.maximum(np.abs(x) - 0.02, 0) ** 2
def outline(sq):
    t = np.linspace(0, 2 * np.pi, 27)[:-1]
    if sq: c, s = np.cos(t), np.sin(t); e = 0.42; X = .0665 + .0420 * np.sign(c) * np.abs(c) ** e; Y = .0080 + .0275 * np.sign(s) * np.abs(s) ** e
    else: X = .0690 + .0480 * np.cos(t) - .0100 * np.sin(t) * (np.sin(t) < 0) * -1 * .9; Y = -.0020 + .0360 * np.sin(t) - .0060 * (np.sin(t) < 0) * np.sin(t) * -1; X = X + .0060 * np.clip(-np.sin(t), 0, 1)
    return X, Y
def frame(P):
    q = L(P); sq = Q['specs'] == 'square'; X, Y = outline(sq); r = .0048 if sq else .0032
    pts = [(a, c, float(zf(a))) for a, c in zip(X, Y)]; d = polycap(q, pts + [pts[0]], r)
    if sq: d = smin(d, polycap(q, [(0, .0150, .2150), (.012, .0155, .2145), (.0265, .0130, .2130)], .0045), .002)
    else:
        d = smin(d, polycap(q, [(0, .0060, .2140), (.022, .0040, .2135)], .0028), .002); d = smin(d, polycap(q, [(0, .0260, .2160), (.030, .0275, .2140), (.050, .0330, .2120)], .0026), .002)
    ex = float(X.max()); d = smin(d, polycap(q, [(ex, .016, float(zf(ex))), (.140, .020, .150), (.1580, .018, .070), (.1620, .012, -.004), (.156, -.018, -.034)], [r * 1.05, r, r * .9, r * .9, r * .8]), .003)
    return d
def lens(P):
    q = L(P); X, Y = outline(False); x, y = q[..., 0], q[..., 1]
    a = np.arctan2((y + .002) / .036, (x - .069) / .048); t = np.linspace(0, 2 * np.pi, 27)[:-1]
    o = np.argsort(np.arctan2((Y + .002) / .036, (X - .069) / .048)); aa = np.arctan2((Y + .002) / .036, (X - .069) / .048)[o]; rr = np.hypot((Y + .002) / .036, (X - .069) / .048)[o]
    R = np.interp(a, np.r_[aa - 2 * np.pi, aa, aa + 2 * np.pi], np.r_[rr, rr, rr]); rho = np.hypot((y + .002) / .036, (x - .069) / .048)
    return np.maximum((rho - R) * .036, np.abs(q[..., 2] - zf(x) - .0035 * (1 - rho ** 2)) - .0016)

PARTS = dict(b.PARTS); PARTS['face'] = (face, *b.PARTS['face'][1:]); PARTS['brow'] = (brow, *b.PARTS['brow'][1:])
if Q['beard']: PARTS['beard'] = (beard, (-0.016, 1.600, -0.02), (0.200, 2.06, 0.235), 0.0021)
if Q['tache']: PARTS['tache'] = (tache, (0.0, 1.835, 0.125), (0.105, 1.965, 0.235), 0.0013)
if Q['hair']: PARTS['hair'] = (hair, (-0.016, 1.86, -0.29), (0.235, 2.33, 0.24), 0.0023)
if Q['specs']: PARTS['frame'] = (frame, (-0.012, 1.94, -0.05), (0.185, 2.06, 0.235), 0.0013)
if Q['specs'] == 'aviator': PARTS['lens'] = (lens, (0.005, 1.94, 0.170), (0.135, 2.06, 0.235), 0.0011)
BUDGET = dict(face=2900, eye=150, teeth=170, brow=280, beard=1000, tache=300, hair=2600 if Q['hair'] == 'curls' else 1500, frame=520, lens=90)
SMALL = ('lens',); DENSE = ('beard', 'hair'); JOINT_CUT = b.JOINT_CUT; QN = 80; QC = 84; NS = 640; KEEP_SCALE = True; UVM = 0.002 if Q['hair'] == 'curls' else 0.004
def cover(name, p, F):
    if name in ('face', 'eye', 'teeth', 'brow'): h_ = b.cover(name, p, dict(F, face=b.face))
    else: h_ = np.zeros(len(p), bool)
    if name == 'face':
        if Q['hair']: h_ |= F['hair'](p) < -0.0075
        if Q['beard']: h_ |= F['beard'](p) < -0.0060
    if name == 'beard': h_ |= b.face(p) < -0.0015
    if name == 'tache': h_ |= b.face(p) < -0.0015
    if name == 'hair': h_ |= (b.skull(p - C) < -0.002)
    return h_
def density(name, co):
    if name == 'face': return b.density(name, co)
    return np.full(len(co), 0.4)
def weights(p, prt, order): return b.weights(p, prt, order)
def ink(p, prt, order):
    k = b.ink(p, prt, order)
    for n, w in dict(beard=.0095, hair=.0115, tache=.0045).items():
        if n in order: k = np.where(prt == order.index(n), w, k)
    return k.astype(np.float32)
AO_BOX = ((-0.26, 1.58, -0.32), (0.26, 2.36, 0.32), 0.0045); AO_RAYS = b.AO_RAYS
def union(q, F):
    d = b.union(q, dict(F, face=b.face))
    for n in ('hair', 'beard', 'tache'):
        if n in F: d = np.minimum(d, F[n](q))
    return d

# ───────── bone structure ─────────
def _g(q, c, r): return np.exp(-(((q - V(*c)) / np.asarray(r, np.float32)) ** 2).sum(-1))
def shape(q):
    x, y, z = q.T; d = np.zeros_like(q); fr = smooth01(z, 0.0, 0.10)
    jw = smooth01(-y, 0.02, 0.16) * (1 - 0.6 * smooth01(-y, 0.24, 0.36)); d[:, 0] += x * Q['jaw'] * jw
    g = _g(q, (0, -.205, .135), (.055, .050, .055)); d[:, 1] -= Q['chin'][0] * g; d[:, 2] += Q['chin'][1] * g
    nw, nl_, nf, nh = Q['nose']
    g = _g(q, (0, -.062, .190), (.040, .022, .040)); d[:, 0] += x * nw * g; d[:, 1] -= nl_ * _g(q, (0, -.058, .200), (.026, .026, .030)); d[:, 2] += nf * _g(q, (0, -.048, .205), (.022, .032, .030)) + nh * _g(q, (0, -.008, .185), (.016, .022, .030))
    g = _g(q, EYE, (.050, .042, .070)); es = Q['eye'] - 1; d += (q - EYE) * (es * g)[:, None]; d[:, 1] += Q['tilt'] * (x - .062) / .035 * g
    g = _g(q, (.098, -.055, .110), (.040, .045, .050)); d[:, 0] += Q['cheek'] * g; d[:, 2] += Q['cheek'] * .6 * g
    i, o, f = Q['brow']; g = _g(q, (.050, .054, .165), (.070, .020, .040)); t = smooth01(x, .015, .095); d[:, 1] += (i * (1 - t) + o * t) * g; d[:, 2] += f * g
    g = _g(q, (0, MY, .175), (.055, .024, .040)); d[:, 1] += (y - MY) * Q['lips'] * g; d[:, 0] += x * Q['mw'] * g
    d[:, 1] += np.maximum(y - 0.06, 0) * Q['fore']
    out = (q + d) * V(*Q['s'])
    return out
C1 = V(0, 1.91 * Q['u'], 0.015 * Q['u'])
def warp(p):
    out = C1 + shape(np.asarray(p, np.float32) - C) * (Q['hs'] / .98)
    out[:, 0] = np.where(p[:, 0] <= 0, 0, out[:, 0]); return out.astype(np.float32)

# ───────── expressions: Chet's, with the beard riding the jaw and the moustache the upper lip ─────────
def _asface(prt, order, tache_too=False):
    q = prt.copy(); fa = order.index('face')
    for n in ('beard', 'tache', 'hair', 'frame', 'lens'):
        if n in order: q[prt == order.index(n)] = fa if n in ('beard',) or (n == 'tache' and tache_too) else -7
    return q
_rest = {}
def base(co, prt, order):
    r = b.base(co, _asface(prt, order), order); _rest['b'] = r.copy()
    if Q['sleepy']: r = r + Q['sleepy'] * _morphs(r, co, prt, order)['blink'][1]
    return r.astype(np.float32)
def _morphs(r, co, prt, order):
    r = r.copy(); o = co.copy()
    if 'tache' in order:   # judged as if it sat just above the mouth line
        k = prt == order.index('tache'); lim = C[1] + MY + 0.004; o[k, 1] = np.maximum(o[k, 1], lim); r[k] = o[k]
    M = b.morphs(r, o, _asface(prt, order, True), order)
    if 'tache' in order: M['jaw'][1][k] = 0
    return M
def morphs(r, co, prt, order):
    M = _morphs(_rest['b'], co, prt, order); s = Q['sleepy']
    if s:
        bl = M['blink'][1].copy()
        for n, f in (('blink', s), ('pain', s), ('grit', s * .8)): M[n] = (M[n][0], M[n][1] - f * bl)
    return M

# ───────── paint ─────────
def paint(order, I, P, N, ao, cav):
    from paint import lin, noise
    mix = lambda a, c, t: a * (1 - np.clip(t, 0, 1)[:, None]) + c * np.clip(t, 0, 1)[:, None]
    out = b.paint(order, I, P, N, ao, cav); q = P - C; val = np.clip(cav, 0, 1); rid = np.clip(-cav, 0, 1)
    k = I == order.index('face'); out[k] *= lin(Q['skin']) / lin('#BD7E50')
    X, Y, Z = q[k].T
    if Q['hair']:    # scalp shadow under the hair
        out[k] = mix(out[k], lin(Q['haircol']) * .8, .9 * hmask(q[k]))
    if Q['beard']: out[k] = mix(out[k], lin(Q['haircol']) * .8, .85 * bmask(b.close(q[k])))
    if Q.get('kohl'):
        op = b.opening(q[k]); out[k] = mix(out[k], lin('#120B09'), .85 * np.exp(-((op - .0016) / .0026) ** 2) * (Z > .13))
    if Q['browcol']:
        k = I == order.index('brow'); s = .5 + .5 * np.sin(q[k][:, 0] * 690 + q[k][:, 1] * 990); out[k] = lin(Q['browcol']) * (.65 + .9 * s)[:, None]
    lo, hi_ = lin(Q['haircol']), lin(Q['hairhi'])
    for n in ('beard', 'tache', 'hair'):
        if n not in order: continue
        k = I == order.index(n); p = q[k]; a, v, r = ao[k], val[k], rid[k]
        if n == 'hair': th = np.arctan2(p[:, 0], p[:, 1] - .02) if Q['hair'] == 'swept' else np.arctan2(p[:, 0], p[:, 2]); st = np.sin(th * 150 + 2 * noise(p, 40, 3))
        elif n == 'beard': st = np.sin(np.arctan2(p[:, 0], p[:, 2] + .03) * 130 + 2.5 * np.sin(p[:, 1] * 45) + noise(p, 60, 5))
        else: st = np.sin(p[:, 0] * 700 - p[:, 1] * 420)
        t = np.clip(.20 + .40 * r - .5 * v + .07 * st + .12 * noise(p, 22, 6) + .14 * noise(p, 60, 7), 0, 1)
        if WHO == 'saf':
            t = np.clip(t * 1.25 + .06, 0, 1)
            if n == 'beard': t = np.clip(t + .25 * smooth01(-p[:, 1], .12, .22) - .35 * np.exp(-((p[:, 0] - .035) / .016) ** 2) * (p[:, 1] < -.14), 0, 1)   # dark streaks either side of the chin
            if n == 'tache': t = np.clip(t - .20, 0, 1)
        c = mix(np.repeat(lo[None], k.sum(), 0), hi_, t)
        if WHO == 'saf' and n == 'hair':
            c0 = V(0, 0.178, -0.182); ax = unit((0, 0.45, -0.9)); e = p - c0 + ax * .047; hh = e @ ax; rr = np.sqrt(np.maximum((e * e).sum(-1) - hh * hh, 0)); c = mix(c, lin('#C98A1E'), 1.0 * (np.abs(np.sqrt((rr - .040) ** 2 + hh ** 2)) < .0115))
        out[k] = c * (.40 + .60 * a ** .9)[:, None] * (1 - .35 * v)[:, None]
    if 'frame' in order:
        k = I == order.index('frame'); n_ = N[k]
        if Q['specs'] == 'square': out[k] = lin('#15110F') * (1 + 2.2 * np.clip(n_[:, 1], 0, 1) ** 3)[:, None]
        else: out[k] = mix(np.repeat(lin('#C98C1C')[None], k.sum(), 0), lin('#FFE08A'), np.clip(n_[:, 1] * .9 + .25, 0, 1) ** 2)
    if 'lens' in order:   # dark glass with a painted sky glint
        k = I == order.index('lens'); p = q[k]; u = (p[:, 1] + .036) / .072
        c = mix(np.repeat(lin('#2A1A12')[None], k.sum(), 0), lin('#A8692C'), smooth01(1 - u, .45, 1.15) * .8)
        s1 = np.abs((p[:, 0] - .062) + .55 * (p[:, 1] - .004)); c = mix(c, lin('#F6E7C8'), .75 * ((s1 < .0065) | (np.abs(s1 - .0125) < .0016)) * smooth01(u, .10, .20) * (1 - smooth01(u, .88, .97)))
        out[k] = c
    return out
