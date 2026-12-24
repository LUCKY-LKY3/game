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
import cast
HEROES.update(cast.HEAD)
WHO = os.environ.get('HERO', 'fady'); Q = {'ear': 0, 'eyey': 0, 'wear': None, 'iris': 0, 'buck': False, **HEROES[WHO]}; LOD = Q.get('lod', False)
if LOD:   # coarser lids: keep the eyeball from peeping out at the corners
    def _eye(P):
        q = b.L(P); d = sphere(q, b.EYE + V(0, 0, -.0012), b.ER); return np.maximum(smin(d, ellipsoid(q, b.EYE + V(-0.002, 0.0, b.ER - 0.0077), (0.0165, 0.0165, 0.0085)), 0.004), b.opening(q) - 0.0030)
    b.PARTS['eye'] = (_eye, *b.PARTS['eye'][1:])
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
    if Q.get('menace'):   # frown lines, a hard crease beside the nose, heavier brow bone
        d = smin(d, polycap(q, [(0, .046, .166), (.034, .044, .172), (.078, .054, .150), (.108, .044, .108)], [.013, .017, .016, .009]), .020)
        for x0 in (.0085, .0190): d = smax(d, -cone(q, (x0, .036, .186), (x0 * 1.25, .078, .172), .0020, .0008), .006)
    if WHO in ('saf', 'immy', 'jav') or Q.get('menace'):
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
    elif k == 'huge':     # the village-chief special: wide as his face, tips curling up
        d = polycap(q, [(0.0030, -0.0930, 0.2000), (0.0320, -0.1040, 0.1980), (0.0680, -0.1150, 0.1720), (0.1050, -0.1080, 0.1480), (0.1380, -0.0780, 0.1360), (0.1450, -0.0420, 0.1360), (0.1280, -0.0220, 0.1420)], [0.0150, 0.0215, 0.0190, 0.0140, 0.0098, 0.0072, 0.0040]); fl = x * 190 + y * 240; dep = 0.0018
    elif k == 'walrus':
        d = polycap(q, [(0.0030, -0.0940, 0.1990), (0.0300, -0.1040, 0.1960), (0.0580, -0.1250, 0.1720), (0.0700, -0.1560, 0.1560)], [0.0135, 0.0195, 0.0180, 0.0090]); fl = x * 300 - y * 180; dep = 0.0018
    elif k == 'pencil':
        d = polycap(q, [(0.0040, -0.1020, 0.1930), (0.0260, -0.1060, 0.1840), (0.0520, -0.1130, 0.1620)], [0.0036, 0.0046, 0.0022]); fl = x * 300; dep = 0.0004
    elif k == 'lop':
        d = polycap(q, [(0.0030, -0.0940, 0.1985), (0.0260, -0.1000, 0.1930), (0.0470, -0.1060, 0.1750), (0.0600, -0.0980, 0.1660)], [0.0110, 0.0140, 0.0105, 0.0040]); fl = x * 280 + y * 90; dep = 0.0013
    else:
        f = b.face(P); mo = polycap(q, [(0.0050, -0.0960, 0.195), (0.0280, -0.1010, 0.185), (0.0480, -0.1130, 0.165), (0.0560, -0.1300, 0.155)], [0.0070, 0.0088, 0.0080, 0.0070])
        d = smax(np.abs(f - 0.0025) - 0.0052, mo, 0.004); fl = x * 300 - y * 220; dep = 0.0010
    d = d - dep * np.sin(fl + 1.0 * soft(q, 7, 70))
    return smax(d, 0.0016 - x, 0.004) if k != 'trim' else d    # parted under the nose

# ───────── hair ─────────
def hairline(q):
    """height of the hairline around the head"""
    az = np.arctan2(q[..., 0], q[..., 2] + 0.010)
    k = Q['hair']; top = {'curls': .132, 'swept': .150, 'messy': .128, 'slick': .138, 'mullet': .130}.get(k, .126)
    if k == 'bowl': return interp(az, [0, .9, 1.2, 1.45, 1.62, 1.86, 2.1, 3.15], [.088, .078, .040, .050, .058, .010, -.030, -.040])
    return interp(az, [0, .45, .80, 1.02, 1.20, 1.36, 1.46, 1.62, 1.86, 2.02, 2.4, 3.15], [top, top + .004, top - .018, .066, -.012, -.022, .050, .058, .046, -.050, -.108, -.118])
def hmask(q):
    j = (0.0012 if Q['hair'] == 'swept' else 0.0030) * np.sin(np.arctan2(q[..., 0], q[..., 2]) * 60) + 0.003 * soft(q, 11, 90)
    m = smooth01(q[..., 1] - hairline(q) + j, -0.002, 0.012)
    if Q['hair'] == 'sides': m = m * smooth01(0.118 - 0.10 * np.clip(q[..., 2], -.1, .1) - q[..., 1], 0, 0.02)      # bald on top
    if Q['hair'] == 'mullet': m = np.maximum(m, smooth01(-q[..., 2], 0.055, 0.075) * smooth01(q[..., 1], -0.215, -0.200))
    return m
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
    elif k in ('crop', 'sides', 'mullet', 'bowl', 'cowlick', 'spiky'):
        th = np.arctan2(x, z + 0.02); T0 = {'crop': .010, 'sides': .017, 'mullet': .020, 'bowl': .026, 'cowlick': .014, 'spiky': .015}[k]
        d = s - (T0 + 0.005) * m + 0.005 - m * (T0 * .22 * wr(th * 14 + 1.5 * np.sin(y * 24) + 1.2 * soft(q, 3, 22)) + 0.0010 * np.sin(th * 66 + 3 * np.sin(y * 40)))
        if k == 'mullet': d = smin(d, ellipsoid(q, (0.045, -0.130, -0.135), (0.085, 0.100, 0.040)) - .005 * wr(x * 90 + y * 12), .025)
        if k in ('cowlick', 'spiky'):
            tf = [((.0, .215, .060), (.004, .335, .120), .024), ((.036, .212, .040), (.088, .318, .080), .021), ((.012, .225, .000), (.030, .325, -.010), .022)] if k == 'cowlick' else [((.0, .205, .085), (.004, .285, .150), .026), ((.050, .195, .080), (.088, .270, .125), .025), ((.0, .230, .020), (.006, .312, .040), .028), ((.058, .215, .010), (.098, .290, .020), .027), ((.105, .160, .020), (.165, .215, .030), .024), ((.0, .220, -.060), (.004, .290, -.100), .027), ((.070, .185, -.070), (.110, .240, -.115), .026)]
            for c0, tip, r in tf: d = smin(d, cone(q, c0, tip, r, .003), .010)
    elif k in ('swept', 'slick'):
        vol = 0.012 + 0.016 * smooth01(y, 0.10, 0.22) * smooth01(z, -0.10, 0.10)
        d = s - (vol + 0.005) * m + 0.005
        th = np.arctan2(x, y - 0.02 + 0.25 * np.clip(-z, 0, 1))
        d = d - m * (0.0055 * wr(th * 15 + 1.2 * np.sin(z * 20) + 1.3 * soft(q, 3, 20)) + 0.0010 * np.sin(th * 80 + 2.5 * np.sin(z * 34) + 2.2 * soft(q, 5, 40)) * (0.5 + 0.5 * soft(q, 9, 26)))
        if k == 'slick': return smax(d, -(s + 0.0045), 0.003)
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

# ───────── headwear ─────────
def turban(P):
    q = L(P) - V(0, Q.get('up', 0), .004 if Q.get('up') else 0); x, y, z = q[..., 0], q[..., 1], q[..., 2]; ax = np.abs(x)
    d = ellipsoid(q, (0, 0.130, -0.020), (0.212, 0.168, 0.224))
    u = (y - 0.05) * 58 + ax * np.where(z > 0, 26, -8) * smooth01(np.abs(z), 0, .08)          # wraps cross in a V at the front
    d = d - 0.0085 * wr(u, .5) - 0.0012 * np.sin(u * 9 + z * 60)
    d = smax(d, (0.050 + 0.10 * np.clip(-z, -.2, .2)) - y, 0.006)
    yb = 0.076 - 0.08 * np.clip(z, -.2, .25); ro = np.sqrt((x / 0.198) ** 2 + ((z + 0.010) / 0.212) ** 2) * 0.205
    d = smin(d, np.sqrt((ro - 0.196) ** 2 + ((y - yb) * .8) ** 2) - 0.026 - 0.003 * np.sin(np.arctan2(x, z) * 16 + y * 70), 0.012)
    tl = rbox(q, (0.030, -0.075, -0.215), (0.040, 0.130, 0.010), 0.008) - 0.003 * np.sin(x * 200)      # the tail down his neck
    return smin(d, tl, 0.02)
def jewel(P):
    q = L(P) - V(0, Q.get('up', 0), .004 if Q.get('up') else 0); zf_ = 0.226
    d = ellipsoid(q, (0, 0.142, zf_ - .012), (0.022, 0.030, 0.014))
    if Q.get('plume'): d = np.minimum(d, polycap(q, [(0, .165, zf_ - .010), (0, .260, zf_ + .004), (.004, .330, zf_ - .030)], [.007, .017, .004]))
    return d
def headband(P):
    q = L(P); x, y, z = q[..., 0], q[..., 1], q[..., 2]; s = b.skull(q); yb = 0.104 - 0.16 * np.clip(z, -.2, .2) * -0.18
    d = np.sqrt(np.maximum(np.abs(y - yb) - 0.020, 0) ** 2 + np.maximum(np.abs(s - 0.011) - 0.006, 0) ** 2) - 0.008 - 0.0030 * wr((y - yb) * 230 + 2 * np.sin(np.arctan2(x, z) * 5))
    for c0, tip, r in (((.028, .128, .176), (.085, .222, .182), .018), ((.020, .110, .182), (.066, .050, .196), .015)):      # floppy knot
        d = smin(d, cone(q, c0, tip, r * .55, r * 1.25) - 0.002 * np.sin(x * 260), 0.007)
    return smin(d, ellipsoid(q, (0, .116, .184), (.026, .022, .018)), 0.006)
def bandana(P):
    q = L(P); x, y, z = q[..., 0], q[..., 1], q[..., 2]; s = b.skull(q); th = np.arctan2(x, z)
    line = interp(th, [0, .8, 1.35, 1.6, 1.95, 2.5, 3.15], [.088, .080, .056, .062, .048, -.040, -.062])
    d = np.maximum(np.maximum(s - 0.012 - 0.0032 * wr(th * 9 + 14 * y) * smooth01(y, .02, .12), -(s + .004)), line - y)
    d = smin(d, np.maximum(np.abs(y - line - .013) - .012, np.abs(s - .013) - .007) - .002, .004)
    kn = ellipsoid(q, (0, -.040, -.190), (.030, .026, .024)); t = np.minimum(cone(q, (.012, -.050, -.196), (.052, -.160, -.232), .012, .024), cone(q, (.010, -.045, -.196), (.092, -.105, -.214), .010, .020)); return smin(smin(d, kn, .01), t - .002 * np.sin(x * 240), .008)
def cap(P):
    q = L(P); x, y, z = q[..., 0], q[..., 1], q[..., 2]; s = b.skull(q); th = np.arctan2(x, z)
    d = np.maximum(np.maximum(s - 0.016 - .010 * smooth01(y, .10, .22), -(s + .004)), .070 + .10 * np.clip(-z, -.2, .2) * -.25 - y)
    d = d + 0.0022 * np.exp(-((np.mod(th + .39, .785) - .39) / .025) ** 2)
    pk = ellipsoid(q, (0, .070, .175), (.112, .0085, .112)); pk = ellipsoid(np.stack([x, y + 1.9 * x ** 2 + .30 * np.maximum(z - .17, 0), z], -1), (0, .082, .165), (.112, .0080, .118))
    d = smin(d, np.maximum(pk, .120 - z), .008); return smin(d, ellipsoid(q, (0, .262, -.012), (.013, .008, .013)), .004)
def beanie(P):
    q = L(P); x, y, z = q[..., 0], q[..., 1], q[..., 2]; s = b.skull(q); th = np.arctan2(x, z)
    line = interp(th, [0, 1.0, 1.6, 2.2, 3.15], [.082, .074, .056, .005, -.020]); d = np.maximum(np.maximum(s - .015 - .0028 * np.cos(th * 44), -(s + .004)), line - y)
    return smin(d, np.maximum(np.abs(y - line - .020) - .020, np.abs(s - .017) - .010) - .003 * np.cos(th * 44), .004)
def pot(P):
    q = L(P); x, y, z = q[..., 0], q[..., 1], q[..., 2]; c = V(0, .082, -.012); p = q - c; r = np.sqrt((p * p).sum(-1))
    d = np.maximum(np.abs(np.sqrt(x ** 2 + ((y - .082) * 1.02) ** 2 + (z + .012) ** 2) - .214) - .006, .082 - y)
    d = np.minimum(d, np.sqrt((np.hypot(x, z + .012) - .220) ** 2 + (y - .086) ** 2) - .013)
    return np.minimum(d, polycap(q, [(.225, .090, .030), (.262, .092, .022), (.270, .092, -.012), (.262, .092, -.046), (.225, .090, -.054)], .0085))
WEAR = dict(turban=turban, headband=headband, bandana=bandana, cap=cap, beanie=beanie, pot=pot)
def buck(P):
    q = L(P); x, y, z = q[..., 0], q[..., 1], q[..., 2]
    return rbox(q, (.0098, MY - .0175, .1905), (.0088, .0165, .0045), .0040)

# ───────── glasses ─────────
def zf(x): return 0.2140 - 1.9 * np.maximum(np.abs(x) - 0.02, 0) ** 2
def GOG(q):
    """welding goggles: two deep cups on a strap"""
    x, y, z = q[..., 0], q[..., 1], q[..., 2]; r = np.hypot(x - .064, y - .010); d = np.maximum(np.abs(r - .044) - .0065, np.abs(z - .190) - .036)
    d = smin(d, np.sqrt((r - .044) ** 2 + (z - .222) ** 2) - .0085, .003); d = smin(d, cone(q, (0, .012, .205), (.024, .012, .205), .009, .008), .004)
    s = b.skull(q); return np.minimum(d, np.maximum(np.maximum(np.abs(y - .018) - .017, np.abs(s - .008) - .005), .085 - x))
def outline(sq):
    t = np.linspace(0, 2 * np.pi, 27)[:-1]
    if sq: c, s = np.cos(t), np.sin(t); e = 0.42; X = .0665 + .0420 * np.sign(c) * np.abs(c) ** e; Y = .0080 + .0275 * np.sign(s) * np.abs(s) ** e
    else: X = .0690 + .0480 * np.cos(t) - .0100 * np.sin(t) * (np.sin(t) < 0) * -1 * .9; Y = -.0020 + .0360 * np.sin(t) - .0060 * (np.sin(t) < 0) * np.sin(t) * -1; X = X + .0060 * np.clip(-np.sin(t), 0, 1)
    return X, Y
def frame(P):
    q = L(P)
    if Q['specs'] == 'goggles': return GOG(q)
    sq = Q['specs'] == 'square'; X, Y = outline(sq)
    if Q['specs'] == 'round': t = np.linspace(0, 2 * np.pi, 21)[:-1]; X, Y = .0660 + .0360 * np.cos(t), .0060 + .0360 * np.sin(t)
    if Q['specs'] == 'star': t = np.linspace(0, 2 * np.pi, 11)[:-1] + np.pi / 2; rr = np.where(np.arange(10) % 2 == 0, .062, .030); X, Y = .0720 + rr * np.cos(t), .0060 + rr * np.sin(t)
    r = .0048 if sq else .0032
    pts = [(a, c, float(zf(a))) for a, c in zip(X, Y)]; d = polycap(q, pts + [pts[0]], r)
    if sq: d = smin(d, polycap(q, [(0, .0150, .2150), (.012, .0155, .2145), (.0265, .0130, .2130)], .0045), .002)
    else:
        d = smin(d, polycap(q, [(0, .0060, .2140), (.022, .0040, .2135)], .0028), .002); d = smin(d, polycap(q, [(0, .0260, .2160), (.030, .0275, .2140), (.050, .0330, .2120)], .0026), .002)
    ex = float(X.max()); d = smin(d, polycap(q, [(ex, .016, float(zf(ex))), (.140, .020, .150), (.1580, .018, .070), (.1620, .012, -.004), (.156, -.018, -.034)], [r * 1.05, r, r * .9, r * .9, r * .8]), .003)
    return d
def lens(P):
    q = L(P)
    if Q['specs'] == 'goggles': return np.maximum(np.hypot(q[..., 0] - .064, q[..., 1] - .010) - .040, np.abs(q[..., 2] - .212 + 1.2 * ((q[..., 0] - .064) ** 2 + (q[..., 1] - .010) ** 2)) - .003)
    X, Y = outline(False)
    if Q['specs'] == 'star':
        x, y = q[..., 0] - .0720, q[..., 1] - .0060; a = np.arctan2(x, y); k = np.abs(np.mod(a + np.pi / 5, 2 * np.pi / 5) - np.pi / 5) / (np.pi / 5); R0 = .062 * .030 * np.sin(np.pi / 5) / (.030 * np.sin(np.pi / 5 * (1 - k)) + .062 * np.sin(np.pi / 5 * k) + 1e-6)
        return np.maximum((np.hypot(x, y) - R0) * .7, np.abs(q[..., 2] - zf(q[..., 0]) - .001) - .0018)
    x, y = q[..., 0], q[..., 1]
    a = np.arctan2((y + .002) / .036, (x - .069) / .048); t = np.linspace(0, 2 * np.pi, 27)[:-1]
    o = np.argsort(np.arctan2((Y + .002) / .036, (X - .069) / .048)); aa = np.arctan2((Y + .002) / .036, (X - .069) / .048)[o]; rr = np.hypot((Y + .002) / .036, (X - .069) / .048)[o]
    R = np.interp(a, np.r_[aa - 2 * np.pi, aa, aa + 2 * np.pi], np.r_[rr, rr, rr]); rho = np.hypot((y + .002) / .036, (x - .069) / .048)
    return np.maximum((rho - R) * .036, np.abs(q[..., 2] - zf(x) - .0035 * (1 - rho ** 2)) - .0016)

PARTS = dict(b.PARTS); PARTS['face'] = (face, *b.PARTS['face'][1:]); PARTS['brow'] = (brow, *b.PARTS['brow'][1:])
if Q['beard']: PARTS['beard'] = (beard, (-0.016, 1.600, -0.02), (0.200, 2.06, 0.235), 0.0021)
if Q['tache']: PARTS['tache'] = (tache, (0.0, 1.825, 0.105), (0.165, 2.000, 0.240), 0.0013)
if Q['hair']: PARTS['hair'] = (hair, (-0.016, 1.76 if Q['hair'] == 'mullet' else 1.86, -0.29), (0.235, 2.36, 0.24), 0.0023)
if Q['specs']: PARTS['frame'] = (frame, (-0.012, 1.93, -0.22 if Q['specs'] == 'goggles' else -0.05), (0.215, 2.085, 0.245), 0.0013 if Q['specs'] != 'goggles' else .0020)
if Q['specs'] in ('aviator', 'star', 'goggles'): PARTS['lens'] = (lens, (0.005, 1.93, 0.170), (0.140, 2.085, 0.235), 0.0011)
if Q['wear']: PARTS['wear'] = (WEAR[Q['wear']], (-0.016, 1.78, -0.29), (0.30, 2.34, 0.32), 0.0026)
if Q['wear'] == 'turban': PARTS['jewel'] = (jewel, (-0.012, 2.10, 0.17), (0.04, 2.36, 0.26), 0.0016)
if Q['buck']: PARTS['buck'] = (buck, (-0.004, 1.84, 0.17), (0.026, 1.885, 0.21), 0.0011)
if LOD:   # street cousins: lighter meshes
    PARTS = {k: (f, lo, hi, v * {'face': 1.7, 'eye': 1.3, 'teeth': 1.3}.get(k, 1.6)) for k, (f, lo, hi, v) in PARTS.items() if not (k == 'brow' and Q['wear'] == 'none')}
BUDGET = dict(face=2900, eye=150, teeth=170, brow=280, beard=1000, tache=300, hair=2600 if Q['hair'] == 'curls' else 1500, frame=520, lens=90, wear=900, jewel=90, buck=40)
if LOD: BUDGET = dict(face=1080, eye=60, teeth=60, brow=64, beard=260, tache=110, hair=300, frame=170, lens=24, wear=330, jewel=48, buck=28)
MIRROR = LOD; SMALL = ('lens', 'buck', 'jewel', 'teeth', 'brow'); DENSE = ('beard', 'hair', 'wear'); JOINT_CUT = b.JOINT_CUT; QN = 80 if not LOD else 70; QC = 84 if not LOD else 78; NS = 640 if not LOD else 224; KEEP_SCALE = True; UVM = 0.002 if Q['hair'] == 'curls' else 0.004
def cover(name, p, F):
    if name in ('face', 'eye', 'teeth', 'brow'): h_ = b.cover(name, p, dict(F, face=b.face))
    else: h_ = np.zeros(len(p), bool)
    if name == 'face':
        if Q['hair']: h_ |= F['hair'](p) < -0.0075
        if Q['wear']: h_ |= (F['wear'](p) < -.003) if Q['wear'] == 'headband' else (b.skull(p - C) < .004) & (F['wear'](np.stack([p[:, 0], p[:, 1] - .022, p[:, 2]], 1)) < .016) & (p[:, 1] > C[1] + .07) & (p[:, 0] < .150)
        if Q['beard']: h_ |= F['beard'](p) < -0.0060
    if name == 'beard': h_ |= b.face(p) < -0.0015
    if name == 'tache': h_ |= b.face(p) < -0.0015
    if name == 'wear': h_ |= (b.skull(p - C) < .003) if Q['wear'] != 'pot' else False
    if name == 'hair' and Q['wear']: h_ |= (F['wear'](p) < -.001) | ((p[:, 1] > C[1] + .115) & (Q['wear'] != 'headband'))
    if name == 'hair': h_ |= (b.skull(p - C) < -0.002)
    return h_
def density(name, co):
    if name == 'face': return b.density(name, co)
    return np.full(len(co), 0.4)
def weights(p, prt, order): return b.weights(p, prt, order)
def ink(p, prt, order):
    k = b.ink(p, prt, order)
    for n, w in dict(beard=.0095, hair=.0115, tache=.0050 if not LOD else .0065, wear=.0115).items():
        if n in order: k = np.where(prt == order.index(n), w, k)
    return k.astype(np.float32)
AO_BOX = ((-0.30, 1.58, -0.32), (0.30, 2.38, 0.34), 0.0045 if not LOD else 0.007); AO_RAYS = b.AO_RAYS
def union(q, F):
    d = b.union(q, dict(F, face=b.face))
    for n in ('hair', 'beard', 'tache', 'wear'):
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
    g = _g(q, EYE, (.050, .042, .070)); es = Q['eye'] - 1; d += (q - EYE) * (es * g)[:, None]; d[:, 1] += (y - EYE[1]) * Q['eyey'] * _g(q, EYE, (.050, .040, .070)); d[:, 1] += Q['tilt'] * (x - .062) / .035 * g
    g = _g(q, (.098, -.055, .110), (.040, .045, .050)); d[:, 0] += Q['cheek'] * g; d[:, 2] += Q['cheek'] * .6 * g
    i, o, f = Q['brow']; g = _g(q, (.050, .054, .165), (.070, .020, .040) if not LOD else (.085, .026, .045)); t = smooth01(x, .015, .095); d[:, 1] += (i * (1 - t) + o * t) * g; d[:, 2] += f * g
    if Q.get('fat'): g = _g(q, (.110, -.092, .088), (.050, .058, .062)); d[:, 0] += Q['fat'] * g; d[:, 2] += Q['fat'] * .45 * g; d[:, 1] -= Q['fat'] * .3 * g
    g = _g(q, (0, MY, .175), (.055, .024, .040)); d[:, 1] += (y - MY) * Q['lips'] * g; d[:, 0] += x * Q['mw'] * g
    g = smooth01(x, .136, .160) * _g(q, (.160, -.006, -.014), (.045, .075, .060)); d += (q - V(.146, -.012, -.004)) * (Q['ear'] * g)[:, None]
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
    for n in ('beard', 'tache', 'hair', 'frame', 'lens', 'wear', 'jewel', 'buck'):
        if n in order: q[prt == order.index(n)] = fa if n in ('beard',) or (n == 'tache' and tache_too) else -7
    return q
_rest = {}
def base(co, prt, order):
    r = b.base(co, _asface(prt, order), order); _rest['b'] = r.copy()
    if Q['sleepy'] or Q.get('snarl'):
        M = _morphs(r, co, prt, order); r = r + Q['sleepy'] * M['blink'][1] + Q.get('snarl', 0) * M['grit'][1]
    return r.astype(np.float32)
def _morphs(r, co, prt, order):
    r = r.copy(); o = co.copy()
    if 'tache' in order:   # judged as if it sat just above the mouth line
        k = prt == order.index('tache'); lim = C[1] + MY + 0.004; o[k, 1] = np.maximum(o[k, 1], lim); r[k] = o[k]
    M = b.morphs(r, o, _asface(prt, order, True), order)
    if 'tache' in order: M['jaw'][1][k] = 0
    return M
def morphs(r, co, prt, order):
    M = _morphs(_rest['b'], co, prt, order); s = Q['sleepy']; sn = Q.get('snarl', 0)
    if sn:   # his resting face is already a snarl: the others start from there
        gr = M['grit'][1].copy(); M['grit'] = ('both', gr * (1 - sn)); M['pain'] = ('both', M['pain'][1] - gr * sn * .6)
    if s:
        bl = M['blink'][1].copy()
        for n, f in (('blink', s), ('pain', s), ('grit', s * .8)): M[n] = (M[n][0], M[n][1] - f * bl)
    if LOD: M = {k: M[k] for k in ('blink', 'jaw', 'grit', 'pain', 'look')}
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
    fk = I == order.index('face'); FQ = q[fk]; X, Y, Z = FQ.T
    if LOD:   # small textures smear the nostril shadow over a big nose, and hollows make everybody gaunt: lift both
        t = np.clip(1.1 * np.exp(-(((FQ - V(0, -.052, .205)) / V(.032, .022, .034)) ** 2).sum(1)), 0, 1) * smooth01(Y, -.072, -.064)
        out[fk] = mix(out[fk], lin(Q['skin']) * V(.95, .78, .70) * (.80 + .25 * np.clip(N[fk][:, 2], 0, 1))[:, None], .85 * t)
        g = np.exp(-(((FQ - V(.120, -.070, .090)) / V(.045, .055, .060)) ** 2).sum(1)); out[fk] = mix(out[fk], lin(Q['skin']) * V(1., .90, .86), np.clip(.35 + 14 * Q.get('fat', 0), 0, .8) * g)
    if Q.get('mask'): e = np.maximum(np.abs(Y - .012 - .10 * np.minimum(X, .1)) - .036, 0) ; out[fk] = mix(out[fk], lin('#17151B') * (.55 + .45 * ao[fk])[:, None], .97 * (e < .001) * (b.opening(FQ) > .0035) * (Z > -.10) * (Y < .056))
    if Q.get('zinc'): out[fk] = mix(out[fk], lin('#F4F2EA'), .92 * ((np.abs(Y + .050 + .25 * np.abs(X - .085)) < .0085) & (X > .052) & (X < .122) | (np.abs(Y + .040) < .008) & (X < .022) & (Z > .17)))
    if Q.get('scar'): sc = np.maximum(np.abs((X - .086) + .30 * (Y - .02)) - .0022, np.abs(Y - .010) - .062); st = np.maximum(np.abs(np.mod(Y, .018) - .009) - .0014, np.abs((X - .086) + .30 * (Y - .02)) - .0085); out[fk] = mix(out[fk], lin('#E3A987'), .85 * ((sc < 0) | (st < 0) & (np.abs(Y - .010) < .055)) * (b.opening(FQ) > .003))
    sk = Q.get('sockets', 0)
    if sk: e = np.sqrt(((X - .062) / .052) ** 2 + ((Y - .008) / .036) ** 2); out[fk] = mix(out[fk], lin('#2A1210') * .8, sk * (1 - smooth01(e, .55, 1.25)) * (Z > .08) * (b.opening(FQ) > .0006))
    wp = Q.get('paint')
    if wp:   # war paint
        n3 = noise(FQ, 46, 21) * .004; col = lin(Q.get('paintcol', '#B3150F'))
        if wp == 'claws': t = np.zeros(len(FQ)); 
        if wp == 'claws':
            for o in (.056, .076, .096): t = np.maximum(t, (np.abs(X - o + .32 * (Y - .02) + n3) < .0052 * (1 - ((Y + .012) / .090) ** 2)) & (np.abs(Y + .012) < .090) & (Z > .04))
            t = t * (b.opening(FQ) > .003)
        if wp == 'band': t = ((np.abs(Y - .010 + n3) < .027) & (Z > -.02) & (b.opening(FQ) > .002)) | ((np.abs(X) < .0075) & (Y < -.13) & (Z > .08))
        if wp == 'skull':
            e = np.sqrt(((X - .062) / .047) ** 2 + ((Y - .008) / .040) ** 2); bone = smooth01(Y, -.23, -.19) * (Z > .0) * (X < .135 + n3 * 3); out[fk] = mix(out[fk], lin('#D9D2C2') * (.55 + .45 * ao[fk])[:, None], .90 * bone); col = lin('#0E0B0C')
            t = ((e < 1.0 + n3 * 20) & (b.opening(FQ) > .001)) | ((X < .020 - .5 * np.maximum(Y + .062, 0)) & (Y > -.080) & (Y < -.030) & (Z > .15)) | ((np.abs(Y + .1255) < .0042) & (X > .040) & (X < .100)) | ((np.abs(np.mod(X, .017) - .0085) < .0022) & (np.abs(Y + .1255) < .026) & (X < .098) & (Z > .06)) | ((X > .098) & (Y < -.035) & (Y > -.12) & (Z > .02) & (Z < .11))
        if wp == 'flames':   # chilli fire licking up from the jaw
            f = -.075 + .060 * np.abs(np.sin(np.arctan2(X, Z) * 7 + .5)) + .018 * np.sin(np.arctan2(X, Z) * 19); t = (Y < f) & (Z > -.02); out[fk] = mix(out[fk], lin('#F08A1A') * (.6 + .4 * ao[fk])[:, None], .92 * ((Y < f + .013) & (Z > -.02) & (b.opening(FQ) > .003)))
        out[fk] = mix(out[fk], col * (.6 + .4 * ao[fk])[:, None], .93 * t)
    if Q.get('gold'): k = I == order.index('teeth'); E = q[k]; out[k] = np.where(((E[:, 0] > .0045) & (E[:, 0] < .0225))[:, None], lin('#F0B62A') * (.75 + .5 * (E[:, 1] > MY))[:, None], out[k] * .85)
    if Q.get('eyecol'):   # burning (or dead) eyes
        k = I == order.index('eye'); E = q[k]; d = np.hypot(E[:, 0] - .0610, E[:, 1] - .0105); dead = Q['eyecol'] == 'dead'
        c = np.repeat(lin('#E8DCC8' if not dead else '#D5DAD8')[None], k.sum(), 0); vein = np.abs(np.sin(np.arctan2(E[:, 1] - .0105, E[:, 0] - .061) * 11 + 30 * d)) > .93; c = mix(c, lin('#B4241C'), .6 * vein * (d > .015) + .35 * smooth01(d, .018, .034))
        ir = lin('#8FA3A6') if dead else lin(Q['eyecol']); c = mix(c, ir * (.65 + .9 * smooth01(-d, -.012, -.004))[:, None], 1 - smooth01(d, .0132, .0148)); c = mix(c, lin('#1A0503'), np.exp(-((d - .0138) / .0014) ** 2)); c = mix(c, lin('#050202') if not dead else lin('#5F7073'), 1 - smooth01(d, .0036 if not dead else .0050, .0050 if not dead else .0066))
        c = mix(c, V(1., 1., 1.), 1 - smooth01(np.hypot(E[:, 0] - .0555, E[:, 1] - .0160), .0024, .0034)); out[k] = c * (1 - .6 * smooth01(b.opening(E) + .0085, 0, .0085) * (E[:, 1] > .010))[:, None]
    if Q['iris']:    # crossed or wandering eyes
        k = I == order.index('eye'); E = q[k]; d = np.hypot(E[:, 0] - .0610 + Q['iris'], E[:, 1] - .0105); c = np.repeat(lin('#F6F0E6')[None], k.sum(), 0); c = mix(c, lin('#D99C86'), .5 * smooth01(np.abs(E[:, 0] - .0635), .026, .037))
        c = mix(c, lin('#4F2B14'), 1 - smooth01(d, .0125, .0140)); c = mix(c, lin('#060404'), 1 - smooth01(d, .0062, .0074)); c = mix(c, V(1., 1., 1.), 1 - smooth01(np.hypot(E[:, 0] - .0555 + Q['iris'], E[:, 1] - .0160), .0028, .0038)); out[k] = c * (1 - .5 * smooth01(b.opening(E) + .0085, 0, .0085) * (E[:, 1] > .010))[:, None]
    if Q.get('gappy'):
        k = I == order.index('teeth'); E = q[k]; out[k] = np.where(((np.abs(E[:, 0] - .0225) < .0085) & (E[:, 1] > MY - .006))[:, None], out[k], lin('#2A0B09'))
    if 'buck' in order: k = I == order.index('buck'); E = q[k]; out[k] = lin('#F3EBD6') * (.72 + .28 * ao[k])[:, None] * (1 - .35 * (E[:, 0] < .0022))[:, None]
    if 'jewel' in order: k = I == order.index('jewel'); E = q[k] - V(0, Q.get('up', 0), 0); out[k] = mix(np.repeat(lin('#F0BE32')[None], k.sum(), 0) * (.7 + .8 * np.clip(N[k][:, 1], 0, 1))[:, None], lin('#D31F3A'), 1.0 * (np.hypot(E[:, 0] / .012, (E[:, 1] - .142) / .018) < 1)); out[k] = mix(out[k], lin('#F4F0E4'), 1.0 * (E[:, 1] > .185))
    if 'wear' in order:
        k = I == order.index('wear'); E = q[k] - V(0, Q.get('up', 0) if Q['wear'] == 'turban' else 0, 0); x, y, z = E.T; a, v, r = ao[k], val[k], rid[k]; w = Q['wear']; c = np.repeat(lin(Q['wearcol'])[None], k.sum(), 0); m = 1 + .28 * r - .45 * v + .05 * noise(E, 60, 2); th = np.arctan2(x, z)
        if w in ('headband', 'bandana'): c = mix(c, lin('#F7EFDD'), .75 * (.5 * (np.abs(np.mod(y + .3 * z, .030) - .015) < .0065) + .5 * (np.abs(np.mod(th * .17, .030) - .015) < .0065)) if w == 'headband' else .9 * (np.hypot(np.mod(th * .17 + .018 * np.floor(y / .036), .036) - .018, np.mod(y, .036) - .018) < .0072))
        elif w == 'turban': u = (y - .05) * 58 + np.abs(x) * np.where(z > 0, 26, -8) * smooth01(np.abs(z), 0, .08); c = mix(c, lin('#F0BE32' if Q['wearcol'] != '#E9B71C' else '#C4231F'), .85 * (np.abs(np.mod(u, 6.283) - 3.1) < .30))
        elif w == 'cap': c = mix(c, lin('#F4F4EE'), .95 * ((np.abs(x) < .034) & (np.abs(y - .128) < .024) & (z > .1) & ~((np.abs(x) < .008) | (np.abs(y - .128) < .006))))
        elif w == 'pot': m = .75 + .75 * np.clip(N[k][:, 1] * .5 + .4 * np.sin(th * 3 + 1), 0, 1) ** 2 - .4 * v; c = mix(c, lin('#33302E'), .55 * smooth01(noise(E, 26, 4), .2, .9))
        elif w == 'beanie': c = mix(c, lin('#8A1F1F'), .9 * (np.abs(y - .135) < .010))
        out[k] = c * np.maximum(m, .25)[:, None] * (.40 + .60 * a ** .9)[:, None]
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
        elif Q['specs'] == 'goggles': fr = q[k][:, 2] > .15; out[k] = np.where(fr[:, None], lin('#B07A35') * (.7 + 1.1 * np.clip(n_[:, 1] * .7 + n_[:, 2] * .3, 0, 1) ** 2)[:, None], lin('#2A1A10'))
        elif Q['specs'] == 'star': out[k] = lin('#E63C8C') * (1 + .8 * np.clip(n_[:, 1], 0, 1) ** 2)[:, None]
        else: out[k] = mix(np.repeat(lin('#C98C1C')[None], k.sum(), 0), lin('#FFE08A'), np.clip(n_[:, 1] * .9 + .25, 0, 1) ** 2)
    if 'lens' in order:   # dark glass with a painted sky glint
        k = I == order.index('lens'); p = q[k]
        if Q['specs'] == 'goggles':
            e = np.hypot(p[:, 0] - .064, p[:, 1] - .010) / .040; c = mix(np.repeat(lin('#B8FF3A')[None], k.sum(), 0), lin('#1E7A1E'), smooth01(e, .25, .95)); c = mix(c, lin('#0A2A0A'), .8 * ((np.abs(p[:, 1] - .010) < .0022) | (np.abs(p[:, 0] - .064) < .0022)) * (e > .3)); out[k] = mix(c, V(1., 1., 1.), 1. * (np.hypot(p[:, 0] - .050, p[:, 1] - .024) < .0065)); return out
        u = (p[:, 1] + .036) / .072
        c = mix(np.repeat(lin('#2A1A12')[None], k.sum(), 0), lin('#A8692C'), smooth01(1 - u, .45, 1.15) * .8)
        s1 = np.abs((p[:, 0] - .062) + .55 * (p[:, 1] - .004)); c = mix(c, lin('#F6E7C8'), .75 * ((s1 < .0065) | (np.abs(s1 - .0125) < .0016)) * smooth01(u, .10, .20) * (1 - smooth01(u, .88, .97)))
        out[k] = c
    return out
