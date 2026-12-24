"""The other five fighters' bodies. HERO=fady|saf|jav|jam|immy (+ VARIANT=bare|boxers).
Everything is sculpted in Chet's space (chet.py), then `warp` moves the finished low-poly mesh to the fighter's own build:
torso, legs, arms, hands and feet each get their own thickness, joints land exactly on the rig's joints.
So weights, hidden faces and paint can all keep thinking in Chet's coordinates."""
import os, importlib.util, numpy as np
from sdf import *
_s = importlib.util.spec_from_file_location('chet_copy', os.path.join(os.path.dirname(__file__), 'chet.py'))
h = importlib.util.module_from_spec(_s); _s.loader.exec_module(h)
SH, EL, A, B = h.S, h.E, h.A, h.B   # not called S/E: build.py then uses this module's own cover/weights/ink

YK = [0.93, 1.08, 1.18, 1.27, 1.38, 1.47, 1.56, 1.64, 1.74, 1.86]
HEROES = dict(
    # u: rig scale. kx/kf/kb: torso width / front / back at the heights YK. arm, leg (thigh, knee, shin), hand, foot: thickness
    fady=dict(u=1.00, kx=[.90, .88, .87, .87, .88, .89, .90, .90, .92, .95], kf=[.92, .90, .88, .88, .90, .92, .94, .95, .95, .96], kb=[.94, .92, .90, .90, .92, .94, .95, .95, .95, .96],
              arm=.90, fore=.94, leg=(.92, .92, .94), hand=.96, foot=1.0, skin='#BE7D4E', parts='skin top vest trousers cuffs wrap boot vbuttons', trousers='slim',
              top=dict(hem=1.095, sleeve=.245, vy=1.575, loose=.010), wrap=(.243, .050),
              col=dict(top='#D9CDB2', vest='#5A5A34', trousers='#4B4238', cuffs='#4B4238', wrap='#E5DCCB', boot='#4A2C1A', vbuttons='#D8A93A')),
    saf=dict(u=.93, kx=[1.30, 1.50, 1.58, 1.54, 1.38, 1.24, 1.18, 1.18, 1.18, 1.14], kf=[1.30, 1.72, 1.95, 1.88, 1.52, 1.28, 1.20, 1.15, 1.12, 1.08], kb=[1.22, 1.20, 1.22, 1.24, 1.24, 1.20, 1.18, 1.14, 1.12, 1.08],
             arm=1.26, fore=1.20, leg=(1.30, 1.22, 1.20), hand=1.12, foot=1.10, skin='#C8895C', soft=True, parts='skin top trousers cuffs wrap sole straps buttons', trousers='salwar',
             top=dict(hem=0.965, sleeve=.215, vy=1.600, loose=.013), wrap=(.243, .050),
             col=dict(top='#D8C59C', trousers='#7E6A4A', cuffs='#6E5B3E', wrap='#F0A21C', sole='#2B1A10', straps='#6A3F20', buttons='#E0AE36')),
    jav=dict(u=1.20, kx=[1.16, 1.18, 1.20, 1.24, 1.30, 1.34, 1.36, 1.36, 1.38, 1.30], kf=[1.16, 1.28, 1.36, 1.34, 1.32, 1.32, 1.30, 1.26, 1.22, 1.14], kb=[1.18, 1.18, 1.18, 1.22, 1.28, 1.32, 1.32, 1.28, 1.22, 1.14],
             arm=1.42, fore=1.34, leg=(1.30, 1.24, 1.26), hand=1.20, foot=1.16, skin='#C58657', soft=True, parts='skin top trousers cuffs wrap sole straps cord', trousers='salwar',
             top=dict(hem=0.975, sleeve=.165, vy=1.590, loose=.007, tee=True), wrap=(.243, .044),
             col=dict(top='#6E2B26', trousers='#4B6244', cuffs='#3D5238', wrap='#F3EDE0', sole='#221812', straps='#3A2418', cord='#E9E0CC')),
    jam=dict(u=1.16, kx=[.82, .80, .77, .76, .79, .81, .81, .80, .82, .86], kf=[.84, .80, .76, .76, .79, .82, .83, .83, .84, .88], kb=[.84, .82, .78, .78, .80, .83, .84, .84, .84, .88],
             arm=.78, fore=.84, leg=(.80, .84, .84), hand=.94, foot=.95, skin='#C48456', parts='skin tank trousers cuffs sash wrap boot', trousers='track',
             wrap=(.205, .092),
             col=dict(tank='#F0EADC', trousers='#26344C', cuffs='#1E2A3E', sash='#C4231F', wrap='#F3EDE0', boot='#E8E2D4')),
    immy=dict(u=.80, kx=[1.06, 1.10, 1.12, 1.10, 1.06, 1.04, 1.04, 1.04, 1.06, 1.08], kf=[1.06, 1.14, 1.18, 1.14, 1.08, 1.06, 1.06, 1.05, 1.05, 1.05], kb=[1.08, 1.06, 1.05, 1.05, 1.06, 1.06, 1.06, 1.05, 1.05, 1.05],
              arm=1.14, fore=1.12, leg=(1.06, 1.06, 1.06), hand=1.12, foot=1.12, skin='#AE6F43', parts='skin top trousers cuffs sash wrap sole straps', trousers='salwar',
              top=dict(hem=1.095, sleeve=.205, vy=1.475, loose=.012), wrap=(.243, .052),
              col=dict(top='#5A2A66', trousers='#3A3038', cuffs='#2E262D', sash='#C08A24', wrap='#C4231F', sole='#2B1A10', straps='#5A331C')),
)
import cast
HEROES.update(cast.BODY)
WHO = os.environ.get('HERO', 'fady'); VAR = os.environ.get('VARIANT', ''); Q = HEROES[WHO]
if VAR == 'bare' and WHO == 'saf':   # the old joke stays: under the kurta he is secretly ripped
    Q = dict(Q, soft=False, kx=[1.24, 1.10, 1.00, 1.00, 1.12, 1.20, 1.20, 1.18, 1.18, 1.14], kf=[1.24, 1.12, 1.06, 1.06, 1.12, 1.18, 1.18, 1.15, 1.12, 1.08], kb=[1.22, 1.12, 1.08, 1.10, 1.16, 1.18, 1.18, 1.14, 1.12, 1.08])
if VAR == 'bare': Q = dict(Q, parts='skin trousers cuffs wrap sole straps' if WHO == 'saf' else 'skin wrap sole straps')
if VAR == 'boxers': Q = dict(Q, parts='boxers')
BARE = VAR == 'bare'; T = Q.get('top') if 'top' in Q['parts'].split() else None; PAT = Q.get('pat', {}); LOD = Q.get('lod', False); NAMES = Q['parts'].split()
U = Q['u'] / 1.05                                  # sculpt units -> root-local metres

# ───────── sculpt variations ─────────
if Q.get('soft'):
    def _torso(P):   # heavier men: chest and belly without cut abs
        d = h.torso_core(P)
        d = smin(d, cone(P, (0, 1.66, -0.022), (0, 1.90, 0.006), 0.088, 0.078), 0.05)
        d = smin(d, cone(P, (0.025, 1.80, -0.035), (0.32, 1.685, -0.02), 0.048, 0.064), 0.055)
        Rp = np.stack([unit((1, 0.18, -0.35)), unit((-0.12, 1, 0.1)), unit((0.35, -0.05, 1))])
        d = smin(d, ellipsoid(P, (0.128, 1.515, 0.112), (0.138, 0.092, 0.074), Rp), 0.018)
        d = smin(d, ellipsoid(P, (0.232, 1.475, -0.055), (0.062, 0.125, 0.10)), 0.05)
        d = smin(d, ellipsoid(P, (0.135, 1.56, -0.13), (0.10, 0.11, 0.06)), 0.04)
        d = smin(d, ellipsoid(P, (0.0, 1.235, 0.060), (0.145, 0.135, 0.085)), 0.05)
        d = smax(d, -ellipsoid(P, (0.0, 1.205, 0.150), (0.010, 0.011, 0.016)), 0.008)
        return smin(d, ellipsoid(P, (0.098, 0.955, -0.085), (0.098, 0.105, 0.080)), 0.06)
    h.torso = _torso
STY = Q.get('trousers')
if STY != 'jeans':
    prof = dict(salwar=[1.02, 1.14, 1.36, 1.44, 1.42, 1.36, 1.24, 1.12, 1.03, 1.0], slim=[.98, .97, .96, .96, .97, .97, .98, 1, 1, 1], track=[1.06, 1.10, 1.14, 1.14, 1.10, 1.08, 1.05, 1.03, 1.0, 1.0], shorts=[1.1, 1.1, 1.2, 1.3, 1.42, 1.46, 1.36, 1.22, 1.08, 1.0])[STY]
    def _profile(P):
        x, y, z = P[..., 0], P[..., 1], P[..., 2]
        yy = [0.12, 0.17, 0.25, 0.34, 0.44, 0.52, 0.62, 0.75, 0.88, 0.96]
        rx = np.array([0.066, 0.068, 0.072, 0.080, 0.081, 0.083, 0.093, 0.104, 0.106, 0.092]) * prof
        rz = np.array([0.070, 0.073, 0.080, 0.090, 0.086, 0.088, 0.102, 0.118, 0.126, 0.118]) * prof
        cx = 0.146 - 0.022 * smooth01(y, 0.70, 0.95); cz = -0.012 + 0.014 * smooth01(y, 0.30, 0.50)
        a, b = interp(y, yy, rx), interp(y, yy, rz)
        rho = np.sqrt(((x - cx) / a) ** 2 + ((z - cz) / b) ** 2)
        d = (rho - 1) * np.minimum(a, b)
        if STY == 'salwar':  # soft vertical drapes that gather into the ankle band
            th = np.arctan2(z - cz, x - cx)
            d -= 0.0085 * smooth01(-y, -0.62, -0.30) * h.wrinkle(th * 7 + 1.2 * np.sin(y * 9), 0.3)
        return smax(d, y - 0.97, 0.05)
    h.trouser_profile = _profile

def pants(P):
    d = h.trousers(P)
    if STY == 'shorts':   # loose, to the knee, with a rolled hem
        y = P[..., 1]; pr = h.trouser_profile(P)
        d = smin(d, np.maximum(np.abs(y - 0.525) - 0.012, pr - 0.006), 0.003); d = smax(d, 0.512 - y, 0.004)
    return d

def nopen(P):
    """neck opening of the top (negative inside)"""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    hole = np.maximum(np.sqrt((x / 1.06) ** 2 + ((z + 0.004) / 0.98) ** 2) - 0.098 - 0.60 * np.maximum(y - 1.735, 0), 1.60 - y)
    if T.get('tee'):  # crew neck
        hole = np.maximum(np.sqrt((x / 1.14) ** 2 + ((z + 0.002) / 1.10) ** 2) - 0.104 - 0.60 * np.maximum(y - 1.735, 0), 1.60 - y)
        return hole
    vee = np.maximum(np.maximum(x - 0.40 * np.maximum(y - T['vy'], 0), T['vy'] - y), 0.02 - z)
    return np.minimum(hole, vee)

def top_cuts(P):
    x, y = P[..., 0], P[..., 1]; ta = (P - SH) @ A
    return np.maximum(np.maximum(ta - T['sleeve'] - 12 * np.maximum(0.37 - x, 0), T['hem'] - y), -nopen(P))

def hipmass(P, g):
    return smin(h.torso_core(P, g), ellipsoid(P, (0.098, 0.955, -0.098), (0.100 + g, 0.108 + g, 0.088 + g)), 0.05)

def top(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; ta = (P - SH) @ A; ST = T['sleeve']; tucked = T['hem'] > 1.05; tee = T.get('tee')
    d = h.cloth_base(P) - T['loose']
    if not tucked:
        fl = 0.004 + 0.020 * smooth01(-y, -1.30, -1.14) + 0.008 * smooth01(-y, -1.12, -0.97)
        d = smin(d, hipmass(P, 0.0) - fl + 0.35 * np.maximum(y - 1.27, 0), 0.03)
        d = smin(d, h.trouser_profile(P) - 0.016 + 3 * np.maximum(y - 1.02, 0), 0.05)
    W = h.wrinkle
    side = smooth01(x, 0.02, 0.16); pit = np.sqrt((x - 0.29) ** 2 + (y - 1.50) ** 2)
    pull = np.exp(-((pit - 0.10) / 0.09) ** 2) * smooth01(-ta, -0.10, 0.02); ang = np.arctan2(y - 1.52, 0.30 - x)
    d -= (0.0070 if tee else 0.0100) * pull * W(ang * 9 + 1.5 * np.sign(z) + pit * 8)
    if tucked:
        low = smooth01(-y, -1.33, -1.17) * (1 - 0.75 * smooth01(-y, -1.145, -1.115))
        d -= 0.0115 * low * W(y * 56 + 6.0 * x * np.where(z > 0, 1, -1) + 1.1 * np.sin(x * 17 + z * 9))
        d -= 0.017 * smooth01(-y, -1.25, -1.17) * smooth01(y, 1.118, 1.150)
    else:   # hangs: long soft drapes from the chest, a few cross pulls at the waist
        th = np.arctan2(z, x)
        d -= 0.0075 * smooth01(-y, -1.34, -1.05) * W(th * 9 + 0.8 * np.sin(y * 13), 0.35)
        d -= 0.0060 * smooth01(-np.abs(y - 1.16), -0.13, 0) * W(y * 40 + 9 * x * np.where(z > 0, 1, -1))
    slv = smooth01(ta, 0.07, 0.13) * smooth01(x, 0.34, 0.40)
    d -= 0.0060 * slv * W(ta * 80 + 1.4 * np.arctan2(z, (P - SH) @ B))
    d -= (0.0040 if tee else 0.0075) * side * smooth01(-np.abs(y - 1.36), -0.12, 0.0) * W(y * 34 + x * 24 + np.where(z > 0, 0, 2))
    d = np.minimum(d, np.minimum(h.cloth_base(P) - 0.003, h.torso(P) - 0.004))
    d = smax(d, ta - ST - 12 * np.maximum(0.37 - x, 0), 0.006)
    d = smax(d, T['hem'] - y - (0 if tucked else 0.006 * np.sin(np.arctan2(z, x) * 5)), 0.004)
    rad = h.shoulder_arm(P)
    for t0, g in (((ST - 0.008, 0.0165),) if tee else ((ST - 0.018, 0.0225), (ST + 0.004, 0.0200))):
        hw = 0.008 if tee else 0.007
        band = np.sqrt((np.maximum(np.abs(ta - t0) - hw, 0)) ** 2 + np.maximum(rad - g + 0.010, 0) ** 2) - 0.010
        d = smin(d, band + 5 * np.maximum(0.40 - x, 0), 0.003)
    cut = nopen(P)
    rim = np.maximum(np.maximum(np.abs(cut) - (0.011 if tee else 0.013), d - 0.0055), T['vy'] - 0.010 - y)
    d = smin(d, rim, 0.003)
    if not tucked:   # hem stitch roll
        d = smin(d, np.maximum(np.abs(y - T['hem'] - 0.010) - 0.007, d - 0.0030), 0.002)
    d = smax(d, -cut, 0.004)
    if not tee:
        y1, y0 = T['vy'] - 0.008, T['vy'] - 0.232
        d = smin(d, np.maximum(np.maximum(x - 0.021, np.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2), np.maximum(d - 0.0045, -z)), 0.0025)
    return d

def vest_cuts(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; ta = (P - SH) @ A
    vee = np.where((z > 0) & (y > 1.345), (0.50 * (y - 1.345) - 0.55 * np.maximum(y - 1.60, 0)) - x, -1.0)
    neck = 0.112 + 0.3 * np.maximum(y - 1.70, 0) - np.sqrt(x ** 2 + (z + 0.004) ** 2)
    hem = 1.062 - 0.030 * np.exp(-((x - 0.055) / 0.035) ** 2) * (z > 0) - y
    arm = ta + 0.012 - 0.25 * np.maximum(1.52 - y, 0) - 12 * np.maximum(0.235 - x, 0)
    side = np.maximum(np.maximum(vee, np.where(y > 1.55, neck, -1)), hem)
    return np.maximum(side, np.where((x > 0.2) & (y > 1.30), arm, -1))
def vest(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    lift = 0.021 if T else 0.010
    base = np.minimum(h.cloth_base(P) - lift, h.torso(P) - lift + 0.002)
    d = smin(base, hipmass(P, 0.0) - 0.006 - 0.022 * smooth01(-y, -1.30, -1.10) + 0.35 * np.maximum(y - 1.27, 0), 0.03)
    pit = np.sqrt((x - 0.29) ** 2 + (y - 1.50) ** 2); ang = np.arctan2(y - 1.52, 0.30 - x)
    d -= 0.0055 * np.exp(-((pit - 0.12) / 0.08) ** 2) * h.wrinkle(ang * 8 + 1.5 * np.sign(z))
    d -= 0.0050 * smooth01(-np.abs(y - 1.17), -0.10, 0.0) * h.wrinkle(y * 50 + 7 * x * np.where(z > 0, 1, -1))
    c = vest_cuts(P)
    if T: d = np.minimum(d, top(P) - 0.006 + 4 * np.maximum((P - SH) @ A + 0.06, 0) * (x > 0.2))     # always outside the shirt
    d = smin(d, np.maximum(np.maximum(x - 0.019, y - 1.345), np.maximum(d - 0.0040, -z)), 0.002)     # button band
    d = smin(d, np.maximum(np.abs(c + 0.006) - 0.006, d - 0.0030), 0.002)      # bound edges
    pk = np.maximum(np.maximum(np.abs(x - 0.105) - 0.040, np.abs(y - 1.185 - 0.10 * (x - 0.105)) - 0.008), -z)
    d = smin(d, np.maximum(pk, d - 0.0040), 0.002)                              # welt pockets
    return smax(d, c, 0.004)
def vbuttons(P):
    d = None; v = vest(P)
    for y0 in (1.310, 1.245, 1.180, 1.115):
        b = np.maximum(np.sqrt((P[..., 0]) ** 2 + (P[..., 1] - y0) ** 2) - 0.0105, h.torso_core(P) - 0.040)
        b = np.where(P[..., 2] < 0.08, 1.0, np.maximum(b, 0.012 - h.torso_core(P)))
        d = b if d is None else np.minimum(d, b)
    return d

def tank_cuts(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    dn = np.where(z > 0, 0.225, 0.120)
    scoop = (1 - np.sqrt((x / 0.128) ** 2 + ((np.minimum(y, 1.80) - 1.80) / dn) ** 2)) * 0.10
    arm = (1 - np.sqrt(((x - 0.400) / 0.182) ** 2 + ((np.minimum(y, 1.66) - 1.66) / 0.235) ** 2)) * 0.12
    arm = np.where(x > 0.40, 0.12, arm); arm = np.where((y < 1.43) & (x < 0.40), -0.05, arm)
    return np.maximum(np.maximum(scoop, arm), 1.095 - y)
def tank(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    d = smin(h.torso(P) - 0.007, h.torso_core(P) - 0.006, 0.03)
    d -= 0.0045 * smooth01(-np.abs(y - 1.22), -0.14, 0.0) * h.wrinkle(y * 48 + 8 * x * np.where(z > 0, 1, -1) + np.sin(x * 14))
    d -= 0.010 * smooth01(-y, -1.21, -1.16) * smooth01(y, 1.125, 1.150)
    d = np.minimum(d, h.torso(P) - 0.005)
    c = tank_cuts(P)
    d = smin(d, np.maximum(np.abs(c + 0.007) - 0.006, d - 0.0028), 0.002)
    return smax(d, c, 0.003)

def sash(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    c = np.minimum(h.torso_core(P), hipmass(P, 0.0))
    ph = np.arctan2(z, x)
    fold = 0.0060 * h.wrinkle((y - 1.095) * 210 + 1.6 * np.sin(ph * 2 + 0.5) + 2.0 * np.sin(ph), 0.4)
    d = np.sqrt(np.maximum(np.abs(y - 1.096 - 0.008 * np.sin(ph)) - 0.036, 0) ** 2 + np.maximum(np.abs(c - 0.014) - 0.012, 0) ** 2) - 0.007 - fold * (c > 0)
    zf = 0.128 + 0.040
    kn = ellipsoid(P, (0.0, 1.092, zf + 0.004), (0.036, 0.034, 0.022)) - 0.003 * np.sin(x * 260 + y * 120)
    tail = rbox(P, (0.034, 1.005, zf - 0.004), (0.026, 0.085, 0.0075), 0.006, np.stack([unit((1, 0.22, 0)), unit((-0.22, 1, 0)), V(0, 0, 1)])) - 0.0020 * np.sin(x * 330)
    return smin(smin(d, kn, 0.008), tail, 0.006)

def cord(P):
    zf = 0.128 + 0.040
    a = polycap(P, [(0.004, 0.985, zf), (0.022, 0.945, zf + 0.006), (0.020, 0.880, zf - 0.004)], 0.0048)
    return np.minimum(a, ellipsoid(P, (0.020, 0.872, zf - 0.005), (0.0075, 0.013, 0.0075)))

def bootline(P):
    top = 0.205 if WHO == 'jam' else 0.225 if WHO == 'raju_bike' else 0.135 if WHO in ('chintu', 'bowler_bablu') else 0.165
    return P[..., 1] - top
def boot(P):
    x0 = 0.144; x, y, z = P[..., 0] - x0, P[..., 1], P[..., 2]
    d = ellipsoid(P, (x0, 0.050, -0.030), (0.050, 0.050, 0.056))
    d = smin(d, cone(P, (x0, 0.105, -0.012), (x0 + 0.002, 0.052, 0.092), 0.054, 0.041), 0.03)
    d = smin(d, ellipsoid(P, (x0 + 0.004, 0.042, 0.122), (0.056, 0.038, 0.066)), 0.03)
    d = smin(d, cone(P, (x0, 0.26, -0.016), (x0, 0.09, -0.014), 0.050, 0.050), 0.03)
    d = np.minimum(d, h.foot(P) - 0.006)
    d -= 0.0035 * np.exp(-((y - 0.115) / 0.035) ** 2) * h.wrinkle(y * 150 + 30 * z)
    lace = (np.abs(x) < 0.024) & (z > 0.0) & (y > 0.075)
    d -= np.where(lace, 0.0045 * np.clip(np.cos((y - 0.5 * z) * 330), 0, 1), 0)
    d = smin(d, np.maximum(np.abs(bootline(P) + 0.008) - 0.007, d - 0.0035), 0.003)
    d = smax(d, bootline(P), 0.004); d = smax(d, 0.008 - y, 0.004)
    o = h.sole_outline(P, 0.010)
    s = smax(o, np.abs(y - 0.0055) - 0.0145, 0.004)
    return smin(d, s, 0.002)

def lungi(P):
    """half-folded lungi: one tube of checked cloth to just above the knee, tucked in a knot at the front"""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; th = np.arctan2(z, x)
    w = interp(y, [0.52, 0.72, 0.92, 1.04, 1.12], [0.262, 0.256, 0.240, 0.222, 0.206]); d_ = interp(y, [0.52, 0.72, 0.92, 1.04, 1.12], [0.150, 0.158, 0.172, 0.166, 0.150])
    rho = (np.abs(x / w) ** 2.3 + np.abs(z / d_) ** 2.3) ** (1 / 2.3); d = (rho - 1) * np.minimum(w, d_)
    d = np.minimum(d, np.where(y > 0.86, hipmass(P, 0.0) - 0.016, 1))
    fr = smooth01(-y, -1.06, -0.70)
    d -= 0.0110 * fr * h.wrinkle(th * 10 + 1.3 * np.sin(y * 9), 0.35) + 0.0045 * (1 - fr) * h.wrinkle(y * 60 + 6 * x)
    d = smin(d, np.maximum(np.abs(y - 1.085) - 0.020, d - 0.010 - 0.003 * np.sin(th * 30 + y * 200)), 0.004)     # rolled waist
    zf = float(0.172)
    d = smin(d, ellipsoid(P, (0.022, 1.075, zf + 0.006), (0.034, 0.030, 0.020)) - 0.003 * np.sin(x * 240 + y * 160), 0.008)
    d = smin(d, np.maximum(np.maximum(np.abs(x - 0.050 - 0.10 * (1.06 - y)) - 0.020, 0.56 - y), np.maximum(d - 0.010, -z)), 0.008)   # front pleat
    return smax(smax(d, y - 1.112, 0.004), 0.515 - y + 0.006 * np.sin(th * 5), 0.004)

def surf(P):
    """outermost cloth on the upper body"""
    d = h.torso(P)
    if 'top' in NAMES: d = np.minimum(d, top(P))
    if 'tank' in NAMES: d = np.minimum(d, tank(P))
    if 'vest' in NAMES: d = np.minimum(d, vest(P))
    return d
def surf_near(P, near):
    """surf() only where it matters (the clothes are slow to evaluate)"""
    b = np.full(P.shape[:-1], 0.05, np.float32)
    if near.any(): b[near] = surf(P[near])
    return b
def laid(P, pts, hw, thick, base=None, fold=0.0):
    """a band of cloth or leather lying on the clothes along a path"""
    e = polycap(P, pts, hw); b = surf_near(P, e < 0.045) if base is None else base
    d = np.sqrt(np.maximum(np.abs(b - thick * .6) - thick * .5, 0) ** 2 + np.maximum(e, 0) ** 2) - thick * .5
    return d - fold * (e < 0) * (b > 0) * np.sin(e * 330)
STOLE = [(0.0, 1.735, -0.130), (0.085, 1.748, -0.085), (0.150, 1.720, 0.010), (0.140, 1.640, 0.120), (0.122, 1.500, 0.185), (0.116, 1.360, 0.170), (0.112, 1.225, 0.150)]
def gamcha(P):
    b = surf_near(P, polycap(P, STOLE + [(0.112, 1.15, 0.150)], 0.044) < 0.045); d = laid(P, STOLE, 0.044, 0.013, b, 0.0022)
    y = P[..., 1]; fr = (y < 1.20) & (P[..., 2] > 0)
    d = smin(d, np.maximum(np.maximum(np.abs(P[..., 0] - 0.112) - 0.042, np.abs(y - 1.168) - 0.022), np.abs(b - 0.008) - 0.005 + 0.004 * np.sin(P[..., 0] * 520) ** 2), 0.002)   # fringe
    return d
def shawl(P): return laid(P, [(0.0, 1.700, -0.170), (0.150, 1.700, -0.110), (0.262, 1.660, 0.000), (0.215, 1.590, 0.120), (0.165, 1.440, 0.185), (0.150, 1.200, 0.170)], 0.076, 0.016, None, 0.0024)
def chain(P):
    b = surf_near(P, polycap(P, [(0.0, 1.375, 0.185), (0.040, 1.420, 0.185), (0.085, 1.500, 0.185), (0.115, 1.620, 0.130), (0.120, 1.700, 0.030), (0.080, 1.740, -0.070), (0, 1.745, -0.105)], 0.03) < 0.045); d = laid(P, [(0.0, 1.400, 0.185), (0.040, 1.420, 0.185), (0.085, 1.500, 0.185), (0.115, 1.620, 0.130), (0.120, 1.700, 0.030), (0.080, 1.740, -0.070), (0, 1.745, -0.105)], 0.0095, 0.020, b)
    t = P[..., 1] * 170 + P[..., 0] * 90 + P[..., 2] * 60; d = d + 0.0030 * (0.5 + 0.5 * np.sin(t))
    p = np.maximum(np.sqrt(P[..., 0] ** 2 + (P[..., 1] - 1.375) ** 2) - 0.032, np.abs(b - 0.012) - 0.009); return np.minimum(d, np.where(P[..., 2] > 0, p, 1))
BAND = [[(0.205, 1.690, 0.020), (0.150, 1.600, 0.150), (0.0, 1.370, 0.190)], [(0.0, 1.370, 0.190), (0.115, 1.215, 0.180), (0.220, 1.090, 0.080)]]
def bandolier(P):
    b = surf_near(P, np.minimum(polycap(P, BAND[0], .027), polycap(P, BAND[1], .027)) < 0.045); return np.minimum(laid(P, BAND[0], 0.027, 0.012, b), laid(P, BAND[1], 0.027, 0.012, b))
def slip(P):
    """spare chappals in the bandolier"""
    b = surf_near(P, np.minimum(polycap(P, BAND[0], .06), polycap(P, BAND[1], .06)) < 0.05); d = None
    for c, a in (((0.128, 1.555), .95), ((0.062, 1.462), .95), ((0.068, 1.288), 2.25), ((0.150, 1.178), 2.25)):
        u = (P[..., 0] - c[0]) * np.sin(a) - (P[..., 1] - c[1]) * np.cos(a); v = (P[..., 0] - c[0]) * np.cos(a) + (P[..., 1] - c[1]) * np.sin(a)
        e = np.sqrt((v / 0.028) ** 2 + (u / 0.062) ** 2) - 1; e = e * 0.028
        s_ = np.maximum(e, np.abs(b - 0.024) - 0.008); s_ = np.minimum(s_, np.maximum(np.maximum(np.abs(np.abs(v) - 0.012 - 0.25 * np.maximum(u, 0)) - 0.005, np.abs(u - 0.005) - 0.026), np.abs(b - 0.036) - 0.006))
        s_ = np.where(P[..., 2] > 0, s_, 1); d = s_ if d is None else np.minimum(d, s_)
    return d
def pads(P):
    x, y, z = P[..., 0] - 0.144, P[..., 1], P[..., 2]; pr = h.trouser_profile(P)
    d = np.maximum(pr - 0.034, np.maximum(np.abs(x) - 0.062, np.abs(y - 0.345) - 0.225)); d = smax(d, -(z - 0.004), 0.004)
    d = d + 0.0045 * np.exp(-((np.mod(x + 0.0125, 0.025) - 0.0125) / 0.0030) ** 2) * (np.abs(y - 0.470) > 0.028)
    st = np.maximum(np.abs(np.abs(y - 0.33) - 0.13) - 0.010, np.abs(pr - 0.006) - 0.006)      # straps round the calf
    return np.minimum(d, st)

# ───────── the bosses' wardrobe ─────────
def pbase(P):
    b = smin(h.shoulder_arm(P), h.torso(P), .03)
    return np.minimum(b, top(P) + .004) if T else b
def pauldron(P):
    """spiked shoulder plates, two overlapping lames"""
    ta = (P - SH) @ A; b = pbase(P); up = (P - SH) @ B
    d = None
    for t0, t1, g in ((-0.085, 0.045, 0.030), (0.020, 0.125, 0.021)):
        r = np.maximum(np.maximum(t0 - ta, ta - t1), -0.050 - up - 0.35 * np.abs(P[..., 2]))
        e = np.maximum(np.abs(b - g) - 0.0065, r); e = smin(e, np.maximum(np.abs(b - g - 0.003) - 0.0095, np.abs(r + 0.009) - 0.008), 0.003)
        d = e if d is None else np.minimum(d, e)
    for t, f, l in ((-0.050, 0.05, .125), (0.012, 0.70, .100), (0.012, -0.70, .100), (0.070, 0.05, .105)):
        n = B * np.cos(f) + V(0, 0, 1) * np.sin(f); o = SH + A * t + n * 0.092
        d = smin(d, cone(P, o, o + n * (l + .02), 0.030, 0.0015), 0.008)
    return np.where(P[..., 0] < 0.15, np.maximum(d, 0.15 - P[..., 0]), d)
FURP = [(0.0, 1.725, -0.165), (0.120, 1.735, -0.120), (0.205, 1.705, -0.010), (0.175, 1.640, 0.105), (0.095, 1.520, 0.185)]
def fur(P):
    d = polycap(P, FURP, [.066, .080, .086, .080, .060]); q = P
    n = np.sin(q[..., 0] * 95 + 3 * np.sin(q[..., 1] * 60)) * np.sin(q[..., 1] * 105 + 2.4 * np.sin(q[..., 2] * 70)) * np.sin(q[..., 2] * 90 + 2 * np.sin(q[..., 0] * 66))
    return d - 0.0150 * np.abs(n) ** .6 - 0.004 * np.sin(q[..., 1] * 260 + 5 * n)
def cape(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; dn = smooth01(-y, -1.62, -0.70)
    zc = -(0.200 + 0.135 * dn) + 2.1 * x ** 2 * smooth01(y, 1.25, 1.66) - (0.006 + 0.030 * dn) * h.wrinkle(x * 34 + 1.2 * np.sin(y * 5), .25)
    w = 0.235 + 0.125 * dn; hem = 0.560 + 0.055 * np.abs(np.sin(x * 26 + .6)) + .030 * np.sin(x * 71)      # torn
    return smax(np.maximum(np.abs(z - zc) * .8 - 0.0075, np.maximum(x - w, y - 1.735)), hem - y, 0.004)
def skullb(P):
    """skull belt buckle"""
    x, y, z = np.abs(P[..., 0]), P[..., 1] - 1.100, P[..., 2] - 0.170
    d = ellipsoid(P, (0, 1.112, 0.166), (.052, .046, .030)); d = smin(d, rbox(P, (0, 1.066, 0.172), (.027, .022, .018), .010), .012)
    d = smax(d, -sphere(np.stack([x, y, z], -1), (.020, .010, .028), .0145), .004); d = smax(d, -cone(np.stack([x, y, z], -1), (0, -.006, .030), (.004, -.018, .030), .004, .007), .003)
    return d + 0.0035 * np.exp(-((np.mod(x, .0105) - .005) / .0014) ** 2) * (y < -.030)
def bracer(P):
    t = (P - EL) @ A; ph = np.arctan2(P[..., 2], (P - EL) @ B); b = smin(h.shoulder_arm(P), h.hand(P), .01)
    r = np.maximum(b - 0.0105, -(b + .008)); r = np.minimum(r, np.maximum(np.abs(b - .010) - .006, np.abs(np.abs(t - .205) - .078) - .009))
    u = (np.mod(ph / (2 * np.pi) * 6 + .5 * np.floor((t - .13) / .038), 1) - .5) * .052; w = np.mod(t - .13, .038) - .019
    return smax(r - .0155 * np.clip(1 - np.hypot(u, w) / .0115, 0, 1) * (np.abs(t - .205) < .060), np.abs(t - .205) - .090, .003)
def apron(P):
    """butcher's leather apron: bib, belly and a flap to the knees"""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; lo_ = np.minimum(surf(P), lungi(P) + 6 * np.maximum(y - 1.02, 0) - .004)
    w = interp(y, [.62, .95, 1.20, 1.30, 1.40, 1.56], [.215, .205, .190, .165, .108, .092])
    reg = np.maximum(np.maximum(x - w, np.maximum(y - 1.560, .640 - y - .02 * np.sin(x * 40))), .015 - z)
    d = np.maximum(np.abs(lo_ - .014) - .0065, reg); d = smin(d, np.maximum(np.abs(lo_ - .017) - .0085, np.abs(reg + .008) - .007), .003)
    d = np.minimum(d, laid(P, [(.080, 1.550, .185), (.112, 1.660, .100), (.105, 1.730, -.02), (0, 1.745, -.11)], .014, .010))
    pk = np.maximum(np.maximum(np.abs(x - 0) - .095, np.abs(y - 1.02) - .055), np.abs(lo_ - .024) - .007); return np.minimum(d, np.where(z > 0, pk, 1))

def boxers(P):
    x, y = P[..., 0], P[..., 1]
    d = smin(hipmass(P, 0.010), smin(h.leg(P) - 0.020, h.trouser_profile(P) - 0.004, 0.02), 0.04)
    th = np.arctan2(P[..., 2], x - 0.144)
    d -= 0.004 * smooth01(-y, -0.95, -0.75) * h.wrinkle(th * 7)
    d = smin(d, np.maximum(np.abs(y - 1.045) - 0.016, d - 0.005), 0.003)
    return smax(smax(d, y - 1.060, 0.004), 0.690 - y, 0.004)

def skin(P): return h.skin(P)
def wrap(P):
    c, hl = Q['wrap']; t = (P - EL) @ A
    ph = np.arctan2(P[..., 2], (P - EL) @ B)
    b = smin(h.shoulder_arm(P), h.hand(P), 0.01)
    ridge = 0.0022 * np.abs(np.sin((t * 150 + ph) * 0.5)) ** 0.6
    return smax(np.maximum(b - 0.0065 - ridge, -(b + 0.008)), np.abs(t - c) - hl - 0.006, 0.004)
def buttons(P):
    d = None; v = top(P)
    for k in (0.045, 0.110, 0.175):
        b = np.maximum(np.sqrt(P[..., 0] ** 2 + (P[..., 1] - T['vy'] + k) ** 2) - 0.0095, v - 0.0035)
        b = np.where(P[..., 2] < 0.08, 1.0, b); d = b if d is None else np.minimum(d, b)
    return d

hem = T['hem'] if T else 1.09
ALL = {
    'skin': (skin, (-0.02, 0.005, -0.26), (0.98, 1.92, 0.26), 0.0045),
    'top': (top, (-0.02, hem - 0.03, -0.29), (0.68, 1.86, 0.29), 0.0034),
    'vest': (vest, (-0.02, 1.0, -0.29), (0.40, 1.84, 0.29), 0.0034),
    'tank': (tank, (-0.02, 1.07, -0.27), (0.36, 1.84, 0.27), 0.0034),
    'trousers': (pants, (-0.02, 0.13, -0.26), (0.34, 1.13, 0.26), 0.0034),
    'cuffs': (h.cuffs, (0.02, 0.11, -0.14), (0.27, 0.21, 0.13), 0.0028),
    'sash': (sash, (-0.02, 0.89, -0.24), (0.28, 1.17, 0.24), 0.0030),
    'cord': (cord, (-0.012, 0.85, 0.12), (0.05, 1.00, 0.20), 0.0018),
    'wrap': (wrap, (0.60, 1.10, -0.12), (0.94, 1.40, 0.12), 0.0024),
    'sole': (h.sandal_sole, (0.06, -0.02, -0.11), (0.23, 0.03, 0.21), 0.0022),
    'straps': (h.straps, (0.06, 0.0, -0.11), (0.23, 0.12, 0.17), 0.0022),
    'boot': (boot, (0.05, -0.02, -0.13), (0.24, 0.23, 0.23), 0.0026),
    'buttons': (buttons, (-0.02, (T or {}).get('vy', 1.5) - 0.20, 0.08), (0.03, (T or {}).get('vy', 1.5) - 0.02, 0.24), 0.0016),
    'vbuttons': (vbuttons, (-0.02, 1.09, 0.10), (0.03, 1.33, 0.24), 0.0016),
    'lungi': (lungi, (-0.02, 0.50, -0.24), (0.32, 1.13, 0.26), 0.0036),
    'gamcha': (gamcha, (-0.02, 1.13, -0.22), (0.24, 1.80, 0.27), 0.0032),
    'shawl': (shawl, (-0.02, 1.10, -0.26), (0.36, 1.80, 0.30), 0.0036),
    'chain': (chain, (-0.012, 1.32, -0.16), (0.16, 1.78, 0.27), 0.0028),
    'bandolier': (bandolier, (-0.02, 1.05, -0.02), (0.27, 1.74, 0.29), 0.0028),
    'slip': (slip, (-0.0, 1.10, 0.05), (0.24, 1.64, 0.31), 0.0026),
    'pads': (pads, (0.05, 0.10, -0.13), (0.24, 0.60, 0.22), 0.0030),
    'pauldron': (pauldron, (0.14, 1.42, -0.24), (0.66, 1.92, 0.24), 0.0030),
    'fur': (fur, (-0.02, 1.40, -0.31), (0.35, 1.87, 0.31), 0.0036),
    'cape': (cape, (-0.02, 0.50, -0.46), (0.40, 1.76, 0.10), 0.0040),
    'skullb': (skullb, (-0.012, 1.02, 0.12), (0.07, 1.17, 0.21), 0.0020),
    'bracer': (bracer, (0.60, 1.08, -0.13), (0.95, 1.42, 0.13), 0.0025),
    'apron': (apron, (-0.02, 0.60, -0.20), (0.26, 1.78, 0.30), 0.0034),
    'belt': (h.belt, (-0.02, 1.06, -0.18), (0.25, 1.15, 0.18), 0.0030),
    'buckle': (h.buckle, (-0.02, 1.05, 0.12), (0.07, 1.16, 0.19), 0.0024),
    'boxers': (boxers, (-0.02, 0.66, -0.26), (0.32, 1.09, 0.24), 0.0034),
}
PARTS = {k: ALL[k] for k in NAMES}
BUDGET = dict(skin=3300 if BARE else 1900, top=1750, vest=950, tank=1150, trousers=1350, cuffs=180, sash=420, cord=60, wrap=190, sole=100, straps=300, boot=430, buttons=54, vbuttons=72, boxers=700, lungi=900, gamcha=360, shawl=480, chain=220, bandolier=160, slip=220, pads=260, belt=90, buckle=70, pauldron=520, fur=620, cape=520, skullb=260, bracer=420, apron=620)
if LOD: BUDGET = dict(skin=560 if 'top' in NAMES else 760, top=430, vest=300, tank=300, trousers=330, cuffs=64, sash=130, cord=30, wrap=60, sole=48, straps=84, boot=170, buttons=20, vbuttons=24, lungi=270, gamcha=130, shawl=170, chain=90, bandolier=70, slip=96, pads=110, belt=44, buckle=30, boxers=300, pauldron=330, fur=260, cape=170, skullb=90, bracer=130, apron=200)
QC = 84; QN = 80; NS = 640
MIRROR = LOD
DENSE = ('skin', 'top', 'vest', 'tank', 'trousers', 'boxers', 'lungi', 'cape', 'fur', 'apron')
if LOD: QC = 78; QN = 72; NS = 320
SMALL = ('buttons', 'vbuttons', 'cord')

def cover(name, p, F):
    x, y = p[:, 0], p[:, 1]; hide = np.zeros(len(p), bool); on = lambda n: n in NAMES
    def inside(o, m=-0.006):
        f, lo, hi, _ = ALL[o]; inb = ((p > np.array(lo)) & (p < np.array(hi))).all(1); r = np.zeros(len(p), bool)
        if inb.any(): r[inb] = f(p[inb]) < m
        return r
    if name == 'skin':
        if on('top'): hide |= top_cuts(p) < -0.024
        if on('tank'): hide |= tank_cuts(p) < -0.024
        if on('trousers'): hide |= (y > (0.545 if STY == 'shorts' else 0.190)) & (y < 1.075) & (x < 0.36)
        if on('lungi'): hide |= (y > 0.555) & (y < 1.075) & (x < 0.36)
        if on('vest') and not T: hide |= (vest_cuts(p) < -0.024) & (x < 0.34) & (y > 1.06) & (armness(p)[0] < 0.5)
        if on('boot'): hide |= bootline(p) < -0.012
        for o in ('wrap', 'sole'): 
            if on(o): hide |= inside(o)
    if name in ('top', 'tank'):
        if (on('trousers') or on('lungi')) and (hem > 1.05 or name == 'tank'): hide |= y < 1.10
        if on('vest'): hide |= vest_cuts(p) < -0.022
        if on('sash'): hide |= y < 1.10
        hide |= inside('skin', -0.007) & ((y > 1.5) & (np.hypot(x, p[:, 2]) < 0.118))
        if name == 'top': hide |= inside('skin', -0.007) & (((p - SH) @ A > T['sleeve'] - 0.012) & (x > 0.4))
    if name == 'vest': hide |= (inside('top', -0.012) if T else inside('skin', -0.004)) | inside('trousers', -0.02)
    if name == 'lungi': hide |= (y > hem + 0.035) if (on('top') and hem < 1.05) else (h.torso_core(p) < -0.004)
    if name == 'pauldron': hide |= h.shoulder_arm(p) < 0.004
    if name == 'fur': hide |= surf(p) < -0.012
    if name == 'apron': hide |= surf(p) < 0.002
    if name == 'skullb': hide |= h.torso_core(p) < 0.012
    if name == 'bracer': hide |= inside('skin', -0.005)
    if name in ('gamcha', 'shawl', 'chain', 'bandolier'): hide |= surf(p) < -0.001
    if name == 'slip': hide |= surf(p) < 0.012
    if name == 'pads': hide |= inside('trousers', -0.002)
    if name == 'belt': hide |= inside('trousers') | inside('buckle')
    if name == 'buckle': hide |= inside('belt')
    if name == 'trousers':
        if on('top') and hem < 1.05: hide |= y > hem + 0.035
        if on('vest'): hide |= y > 1.09
        if on('sash'): hide |= y > 1.085
        hide |= inside('cuffs') | (y < 0.165) & (inside('skin', -0.007) if not on('boot') else inside('boot'))
    if name == 'cuffs': hide |= inside('trousers') | inside('skin', -0.007)
    if name == 'sash': hide |= inside('trousers', -0.002) & (h.torso_core(p) < 0.0)
    if name == 'boot' and STY != 'shorts': hide |= inside('trousers') & (y > 0.17)
    if name in ('wrap', 'sole'): hide |= inside('skin', -0.007)
    if name == 'straps': hide |= inside('skin', -0.007) | inside('sole')
    if name == 'buttons': hide |= inside('top')
    if name == 'vbuttons': hide |= inside('vest')
    return hide

def density(name, co):
    w = np.full(len(co), 0.35)
    for c, r in ((EL, 0.09), (SH, 0.14), (h.K, 0.10), (h.H, 0.16)): w = np.maximum(w, 0.75 * np.exp(-(np.linalg.norm(co - c, axis=1) / r) ** 4))
    if name == 'skin': w = np.where((co - EL) @ A > 0.27, 0.62, w); w = np.where(co[:, 1] < 0.1, 0.5, w)
    return w

def armness(p):
    x = p[:, 0]; ta = (p - SH) @ A; te = (p - EL) @ A
    a = smooth01(ta, -0.055, 0.085) * smooth01(h.torso_core(p) - cone(p, SH, EL, 0.085, 0.06), -0.075, 0.045)
    return np.where(te > -0.12, np.where(x > 0.4, 1, a), a), te

def weights(p, prt, order):
    x, y = p[:, 0], p[:, 1]; arm, te = armness(p)
    el = smooth01(te, -0.052, 0.052) * (arm > 0.5)
    hd = smooth01(y, 1.71, 1.90) * (x < 0.14) * (prt == (order.index('skin') if 'skin' in order else -1))
    tor = smooth01(y, 1.055, 1.25)
    th = smooth01(1.015 - y, 0, 0.17); cr = smooth01(x, -0.03, 0.11); bl = smooth01(0.90 - y, 0, 0.15)
    th = th * (cr * (1 - bl) + bl) * smooth01(x, 0.0, 0.05)
    kn = smooth01(0.483 + 0.062 - y, 0, 0.124)
    for n in ('sash', 'cord'):
        if n in order: k = prt == order.index(n); tor = np.where(k, 0, tor); th = np.where(k, 0.12 * smooth01(1.02 - y, 0, 0.1) * smooth01(x, 0, 0.05), th)
    if 'lungi' in order: k = prt == order.index('lungi'); th = np.where(k, 0.80 * smooth01(1.0 - y, 0, 0.35) * smooth01(x, 0.0, 0.15), th); kn = np.where(k, 0, kn)
    for n in ('gamcha', 'shawl', 'chain', 'bandolier', 'slip'):
        if n in order: arm = np.where(prt == order.index(n), arm * (0.55 if n == 'shawl' else 0), arm)
    if 'pauldron' in order: k = prt == order.index('pauldron'); arm = np.where(k, .55 * smooth01((p - SH) @ A, -.06, .06), arm); el = np.where(k, 0, el)
    if 'fur' in order: k = prt == order.index('fur'); arm = np.where(k, 0, arm); tor = np.where(k, 1, tor)
    for n, f in (('cape', .30), ('apron', .45)):
        if n in order: k = prt == order.index(n); arm = np.where(k, 0, arm); th = np.where(k, f * smooth01(1.0 - y, 0, .3) * smooth01(x, 0, .14), th); kn = np.where(k, 0, kn)
    if 'skullb' in order: k = prt == order.index('skullb'); tor = np.where(k, 0, tor); th = np.where(k, 0, th)
    W = np.zeros((len(p), 7), np.float32)
    W[:, 3] = arm * (1 - el); W[:, 4] = arm * el; rest = 1 - arm
    W[:, 2] = rest * hd; rest = rest * (1 - hd); low = 1 - tor
    W[:, 1] = rest * tor; W[:, 0] = rest * low * (1 - th); W[:, 5] = rest * low * th * (1 - kn); W[:, 6] = rest * low * th * kn
    return W / W.sum(1, keepdims=True)
def relax(p, prt, order):   # which vertices get their weights smoothed over the surface
    return np.isin(prt, [order.index(n) for n in DENSE if n in order]) & ((p - EL) @ A < 0.24)

INK = dict(skin=.014, top=.016, vest=.012, tank=.013, trousers=.014, cuffs=.010, sash=.008, cord=0, wrap=.009, sole=.010, straps=.005, boot=.011, buttons=0, vbuttons=0, boxers=.012, lungi=.012, gamcha=.008, shawl=.010, chain=0, bandolier=.006, slip=0, pads=.009, belt=.007, buckle=0, pauldron=.008, fur=.013, cape=.012, skullb=.004, bracer=.007, apron=.010)
def ink(p, prt, order):
    k = np.array([INK[n] for n in order], np.float32)[prt]; y = p[:, 1]
    if 'skin' in order:
        sk = prt == order.index('skin')
        k = np.where(sk & (y > 1.45) & (p[:, 0] < 0.3) & ('top' in order) & (not BARE), 0.0, k)
        k = np.where(sk & ((p - EL) @ A > 0.33), 0.009, k); k = np.where(sk & (y < 0.12), 0.007, k)
        k = np.where(sk & (y > 1.72) & (p[:, 0] < 0.2), 0.006, k)
    if 'top' in order: k = np.where((prt == order.index('top')) & (np.hypot(p[:, 0], p[:, 2]) < 0.15) & (y > 1.5), 0.0, k)
    return k.astype(np.float32)

def union(q, F):
    d = ellipsoid(q, (0, 2.0, 0.02), (0.19, 0.26, 0.21))
    for n in ('top', 'tank', 'vest', 'skin', 'boxers', 'boot', 'lungi', 'gamcha', 'shawl', 'fur', 'cape', 'apron', 'pauldron'):
        if n in F: d = np.minimum(d, F[n](q))
    if 'trousers' in F: d = np.minimum(d, np.where(q[:, 1] < 1.14, F['trousers'](q), 1))
    return d
AO_BOX = ((-0.35, -0.03, -0.36), (1.0, 1.95, 0.36), 0.011 if LOD else 0.0075)

# ───────── Chet's space -> this fighter's build ─────────
E1off = V(0.2523, -0.2128, 0) * 1.05                  # elbow from shoulder on the uniformly scaled rig
def _k(y, vals): return interp(y, YK, vals)
S1 = V(SH[0] * float(_k(np.array([1.64]), Q['kx'])[0]), SH[1], 0)
E1 = S1 + E1off; A1 = unit(E1off); B1 = V(-A1[1], A1[0], 0); LA = float(np.linalg.norm(E1off) / np.linalg.norm(EL - SH))
HX = 0.144 * Q['leg'][0]
def warp(p):
    p = np.asarray(p, np.float32); x, y, z = p.T
    # torso column
    kz = np.where(z > 0, _k(y, Q['kf']), _k(y, Q['kb'])); tx = x * _k(y, Q['kx']); tz = z * kz
    # legs
    rl = interp(y, [0.10, 0.30, 0.48, 0.78, 0.95], [Q['leg'][2], Q['leg'][2], Q['leg'][1], Q['leg'][0], Q['leg'][0]])
    ft = 1 - smooth01(y, 0.08, 0.17); rl = rl * (1 - ft) + Q['foot'] * ft
    lx = HX + (x - 0.144) * rl; lz = z * rl
    w = smooth01(-y, -1.02, -0.84)
    cx = tx * (1 - w) + lx * w; cz = tz * (1 - w) + lz * w
    c = np.stack([cx, y, cz], 1)
    # arms and hands
    r = p - SH; t = r @ A; b = r @ B; tw = np.linalg.norm(EL - SH) + 0.285
    ra = Q['arm'] + (Q['fore'] - Q['arm']) * smooth01(t, 0.24, 0.42)
    hw = smooth01(t, tw - 0.03, tw + 0.05); ra = ra * (1 - hw) + Q['hand'] * hw
    t1 = np.where(t < tw, t * LA, tw * LA + (t - tw) * Q['hand'])
    a = S1 + A1 * t1[:, None] + B1 * (b * ra)[:, None] + V(0, 0, 1) * (z * ra)[:, None]
    m = armness(p)[0][:, None]
    out = c * (1 - m) + a * m
    out[:, 0] = np.where(x <= 0, 0, out[:, 0])
    return (out * U).astype(np.float32)
GIRTH = float(np.mean([Q['kf'][3], Q['kx'][5]]))
RIG = dict(girth=GIRTH, shoulderX=float(S1[0] / 1.05), hipX=float(HX / 1.05), scale=Q['u'])

# ───────── paint ─────────
def pattern(kind, c2, p, n, c, m, ta, lin):
    X, Y, Z = p.T; mix = lambda a, b, t: a * (1 - np.clip(t, 0, 1)[:, None]) + b * np.clip(t, 0, 1)[:, None]
    arm = smooth01(ta, 0.02, 0.05) * (X > 0.30); th = np.arctan2(Z, X); u = np.where(arm > .5, (p - SH) @ B * .9 + Z * .5, th * 0.19); w = np.where(arm > .5, ta, Y)
    c2 = lin(c2) if c2 else c * .55
    if kind == 'leather' or kind == 'plain': pass
    if kind == 'check': a = np.abs(np.mod(w, 0.052) - 0.026) < 0.011; b = np.abs(np.mod(u, 0.052) - 0.026) < 0.011; c = mix(c, lin('#F6EBD2') if c2.ndim > 1 else c2, 0.42 * a + 0.42 * b); l = np.abs(np.mod(w, 0.052) - 0.004) < 0.0018; c = mix(c, c * .4, .8 * l)
    elif kind == 'stripe': c = mix(c, c2, 0.92 * (np.abs(np.mod(u, 0.046) - 0.023) < 0.0085))
    elif kind == 'burglar': c = mix(c, c2, 0.96 * (np.mod(w + 0.01, 0.058) < 0.029))
    elif kind == 'dots': q = np.mod(np.stack([u + 0.018 * np.floor(w / 0.036), w], 1), 0.036) - 0.018; c = mix(c, c2, 0.9 * (np.hypot(q[:, 0], q[:, 1]) < 0.0065))
    elif kind == 'bolt':   # lightning flash on the chest, piping on the sleeves
        z = np.abs(X - 0.05 + 0.055 * np.sign(np.sin((Y - 1.30) * 40)) * 0.5) ; c = mix(c, c2, 0.96 * ((Y < 1.50) & (Y > 1.18) & (Z > 0) & (z < 0.022))); c = mix(c, c2, 0.95 * (np.abs(ta - 0.10) < 0.010) * (X > 0.35))
    elif kind == 'shield': r = np.hypot(X, Y - 1.42); c = mix(c, c2, 0.95 * (Z > 0) * (((r < 0.090) & (r > 0.074)) | (r < 0.030) | ((np.abs(np.mod(np.arctan2(Y - 1.42, X) + .39, .785) - .39) < .09) & (r < .080)))); c = mix(c, c2, .9 * (np.abs(ta - 0.110) < 0.008) * (X > .35))
    elif kind == 'cricket': e = nopen(p); c = mix(c, lin('#1D4ED8'), 0.95 * (((e > -.002) & (e < .012)) | (np.abs(ta - T['sleeve'] + 0.045) < 0.006) * (X > .35) | (np.abs(Y - T['hem'] - 0.030) < 0.006))); c = mix(c, lin('#C4231F'), 0.95 * (np.abs(ta - T['sleeve'] + 0.060) < 0.004) * (X > .35))
    elif kind == 'gold':   # festival kurta: gold thread at the neck, placket, hem and sleeves
        e = nopen(p); g = lin('#F0BE32') if WHO != 'mama_ji' else lin('#C98A1E'); y1 = T['vy']; hv = Y - T['hem']; wav = np.sin(th * 46)
        t = ((e > .003) & (e < .020)) | ((np.abs(X - .031 - .0045 * np.sin(Y * 200)) < .0032) & (Y < y1) & (Y > y1 - .235) & (Z > 0)) | (np.abs(hv - .040 - .010 * wav) < .0042) | (np.abs(hv - .020) < .0030) | (np.abs(hv - .060) < .0030) | ((np.abs(ta - T['sleeve'] + .052) < .0050) & (X > .35)); c = mix(c, g, .95 * t)
    elif kind == 'thakur':   # black sherwani, heavy gold work
        e = nopen(p); g = lin('#E0A526'); y1 = T['vy']; vine = (np.abs(np.sin(u * 60 + 2.4 * np.sin(w * 34)) * np.sin(w * 44)) > .86); hv = Y - T['hem']
        t = ((e > .002) & (e < .026)) | ((X < .046) & (X > .022) & (Z > 0) & (Y < y1)) | (hv < .050) & (hv > .012) | (np.abs(ta - T['sleeve'] + .055) < .012) & (X > .35); c = mix(c, g, .92 * t * (.55 + .45 * (np.sin(Y * 260) * np.sin(u * 260) > -.2))); c = mix(c, g, .55 * vine * (~t))
    elif kind == 'leather': m = m + .14 * np.clip(n[:, 1], 0, 1) + .10 * np.sin(u * 40) * np.sin(w * 31); st = np.hypot(np.mod(u, .040) - .020, np.mod(w, .046) - .023) < .0055; c = mix(c, lin('#C9CED6'), .9 * st * (np.abs(Y - 1.30) > .0) * (ta < .04))
    elif kind == 'tornblack': m = m + .10 * np.clip(n[:, 1], 0, 1); s = np.abs(np.sin(w * 46 + 3 * np.sin(u * 20))) ; c = mix(c, lin('#7A1512'), .85 * (np.abs(ta - T['sleeve'] + .012) < .006) * (X > .35)) if T else c
    elif kind == 'sequin': s = np.sin(u * 700) * np.sin(w * 520); m = m + 0.55 * (s > .55) - .12 * (s < -.4)
    elif kind == 'denim': m = m + 0.05 * np.sin((X + Y) * 1100) + .22 * np.exp(-((Y - 1.50) / .06) ** 2) * (Z > 0); c = mix(c, lin('#D79A3C'), .8 * ((np.abs(Y - 1.535) < .0018) | (np.abs(np.abs(X - .120) - .042) < .0016) & (Y < 1.535) & (Y > 1.40)) * (np.sin((X + Y) * 700) > -.2) * (Z > 0))
    elif kind == 'tribal': e = vest_cuts(p); c = mix(c, lin('#E9B02A'), .92 * (np.abs(-e - .034 - .007 * np.sin((X + Y * 1.3) * 240)) < .0042)); c = mix(c, lin('#EDE0C0'), .9 * (np.abs(-e - .052) < .0022))
    return c, m
def paint(order, I, P, N, ao, cav):
    from paint import lin, noise
    out = np.zeros((len(P), 3), np.float32); val = np.clip(cav, 0, 1); rid = np.clip(-cav, 0, 1)
    mix = lambda a, b, t: a * (1 - np.clip(t, 0, 1)[:, None]) + b * np.clip(t, 0, 1)[:, None]
    for i, name in enumerate(order):
        k = I == i
        if not k.any(): continue
        p = P[k]; X, Y, Z = p.T; a, v, r = ao[k], val[k], rid[k]; n = N[k]; ta = (p - SH) @ A; te = (p - EL) @ A
        c = np.repeat(lin(Q['skin'] if name == 'skin' else '#F4EEE4' if name == 'boxers' else Q['col'][name])[None], len(p), 0); m = np.ones(len(p), np.float32)
        if name == 'skin':
            m += 0.05 * noise(p, 38, 1)
            red = np.clip(0.55 * smooth01(te, 0.30, 0.40) * (0.4 + r) + 0.4 * smooth01(-Y, -0.10, -0.03) + 0.35 * np.exp(-(np.linalg.norm(p - EL - V(-0.02, 0.05, -0.04), axis=1) / 0.06) ** 2), 0, 0.8)
            c = mix(c, lin('#B4623C'), red); c = mix(c, lin('#7A3E22'), 0.55 * v)
            nail = np.zeros(len(p)); 
            for tx, tz, tr in ((-0.034, 0.168, 0.0185), (-0.008, 0.165, 0.0135), (0.012, 0.157, 0.0125), (0.029, 0.146, 0.0118), (0.044, 0.132, 0.0112)):
                nail = np.maximum(nail, smooth01(-np.sqrt(((X - 0.144 - tx) / 0.62) ** 2 + ((Z - tz - 0.004) / 0.62) ** 2) / tr, -1.0, -0.8) * (n[:, 1] > 0.35) * (Y < 0.06))
            c = mix(c, lin('#E8B79A'), 0.6 * nail)
            if BARE or not T or T['vy'] < 1.5:   # chest hair, light
                ch = np.exp(-((X / 0.085) ** 2 + ((Y - 1.52) / 0.075) ** 2)) * (Z > 0.06)
                c = mix(c, lin('#5A4538' if WHO != 'saf' else '#8C8078'), 0.42 * ch * np.clip(0.4 + 0.9 * noise(p, 900, 8) * noise(p, 700, 9), 0, 1))
            if BARE: c = mix(c, lin('#8E4F34'), 0.7 * np.exp(-(np.linalg.norm((p - V(0.150, 1.500, 0.185)) / V(1, 1, 4), axis=1) / 0.0125) ** 4))
        elif name == 'top':
            m += 0.05 * noise(p, 60, 2) + 0.20 * r - 0.40 * v
            dash = lambda q_: np.sin(q_) > -0.2
            if 'top' in PAT: c, m = pattern(PAT['top'], PAT.get('top2'), p, n, c, m, ta, lin)
            if 'top' in PAT:
                for t0 in ((T['sleeve'] - 0.018,) if T.get('tee') else (T['sleeve'] - 0.031, T['sleeve'] + 0.0135)): m += 0.30 * np.exp(-((ta - t0) / 0.0018) ** 2) * dash(np.arctan2(Z, (p - SH) @ B) * 62) * (X > 0.35)
                e = nopen(p); m -= 0.14 * ((e > -0.002) & (e < 0.012))
            elif T.get('tee'):
                m += 0.045 * np.sin(np.arctan2(Z, X) * 260) * (Y < 1.55)              # ribbed knit
                yoke = smooth01(Y, 1.535, 1.539) * (ta < 0.02); c = mix(c, lin('#4A1B1A'), 0.85 * yoke)
                m += 0.45 * np.exp(-((Y - 1.532) / 0.0016) ** 2) * (ta < 0.02) * dash(X * 700)
                for t0 in (T['sleeve'] - 0.020,): c = mix(c, lin('#D9A441'), 0.9 * np.exp(-((ta - t0) / 0.0045) ** 4) * (X > 0.35))
            else:
                for t0 in (T['sleeve'] - 0.031, T['sleeve'] + 0.0135): m += 0.35 * np.exp(-((ta - t0) / 0.0016) ** 2) * dash(np.arctan2(Z, (p - SH) @ B) * 62) * (X > 0.35)
                y1 = T['vy']
                if WHO == 'saf':      # gold thread work round the neck, placket, hem and sleeve
                    gold = lin('#B06E14'); e = nopen(p); fl = 0.5 + 0.5 * np.sin(Y * 420) * np.sin(X * 420 + Z * 200)
                    band = ((e > 0.004) & (e < 0.024)) * 1.0
                    pl = ((X > 0.0225) & (X < 0.040) & (Y < y1 + 0.02) & (Y > y1 - 0.245) & (Z > 0)) * 1.0
                    vine = (np.abs(X - 0.0315 - 0.0045 * np.sin(Y * 200)) < 0.0022) | (np.abs(X - 0.0235) < 0.0012) | (np.abs(X - 0.0395) < 0.0012)
                    he = ((Y < T['hem'] + 0.050) & (Y > T['hem'] + 0.022)); wav = np.arctan2(Z, X)
                    hv = (np.abs(Y - T['hem'] - 0.036 - 0.008 * np.sin(wav * 46)) < 0.0026) | (np.abs(Y - T['hem'] - 0.023) < 0.0016) | (np.abs(Y - T['hem'] - 0.049) < 0.0016)
                    c = mix(c, gold, 0.92 * np.maximum(np.maximum(band * (fl > 0.42), pl * vine), he * hv))
                    c = mix(c, gold, 0.9 * (np.abs(ta - T['sleeve'] + 0.050) < 0.003) * (X > 0.35))
                elif WHO == 'immy':   # gold piping on neck and placket
                    e = nopen(p); c = mix(c, lin('#D9A02E'), 0.95 * ((e > -0.002) & (e < 0.010)))
                    c = mix(c, lin('#D9A02E'), 0.95 * (np.abs(X - 0.0215) < 0.003) * (Z > 0) * (Y < y1) * (Y > y1 - 0.235))
                else:
                    m += 0.30 * np.exp(-((X - 0.0165) / 0.0015) ** 2) * dash(Y * 900) * (np.abs(Y - y1 + 0.12) < 0.11) * (Z > 0)
                    st = np.abs(np.mod(X + 0.3 * np.abs(Z) + 0.012, 0.024) - 0.012); m -= 0.14 * np.exp(-(st / 0.0014) ** 2) * (ta < 0.05)   # fine shirt stripe
        elif name == 'vest':
            if PAT.get('vest') in ('sequin', 'denim', 'tribal', 'plain', 'leather'):
                c, m = pattern(PAT['vest'], None, p, n, c, m, ta, lin); m += 0.05 * noise(p, 60, 2) + 0.24 * r - 0.42 * v; e = vest_cuts(p); m += 0.45 * np.exp(-((e + 0.0145) / 0.0016) ** 2) * (np.sin((X + Y + Z) * 640) > -0.2)
                out[k] = c * np.maximum(m, 0.25)[:, None] * (0.36 + 0.64 * a ** 0.9)[:, None] * (np.array([0.98, 0.95, 0.96], np.float32) ** (1 - a)[:, None]); continue
            hb = np.sin((X * (np.where(np.mod(Y * 60, 2) < 1, 1, -1)) + Y) * 900)            # herringbone
            m += 0.05 * noise(p, 60, 2) + 0.055 * hb + 0.24 * r - 0.42 * v
            e = vest_cuts(p); c = mix(c, lin('#3C3B22'), 0.8 * (e > -0.0115)); m += 0.4 * np.exp(-((e + 0.0145) / 0.0014) ** 2) * (np.sin((X + Y + Z) * 640) > -0.2)
        elif name == 'tank':
            m += 0.035 * np.sin(np.arctan2(Z, X) * 230) + 0.18 * r - 0.38 * v; e = tank_cuts(p); c = mix(c, lin({'plain': '#D8D0BE', 'gold': '#F0BE32'}.get(PAT.get('tank'), '#C4231F')), 0.95 * (e > -0.0125) * (Y > 1.2))
        elif name in ('trousers', 'cuffs'):
            m += 0.07 * noise(p, 45, 3) + 0.32 * r - 0.46 * v
            if STY == 'track':
                sd = np.abs(Z + 0.004); on = X > 0.150
                c = mix(c, lin('#F1ECE0'), 0.95 * on * (sd < 0.0125)); c = mix(c, lin('#C4231F'), 0.95 * on * (sd < 0.0045))
            elif STY == 'slim' and name == 'trousers':
                m += 0.05 * np.sin((X + Y) * 700) - 0.10 * (np.abs(np.mod(Y + 0.4 * X, 0.05) - 0.025) < 0.001)
                m += 0.18 * np.exp(-((X - 0.148) / 0.006) ** 2) * (Z > 0.02) * (Y < 0.9)      # pressed crease
            elif STY == 'salwar': m += 0.035 * np.sin((X - 0.144) * 900) * np.sin(Y * 900)
        elif name == 'lungi':
            c, m = pattern(PAT.get('lungi', 'plain'), None, p, n, c, m, ta, lin); m += 0.05 * noise(p, 60, 2) + 0.28 * r - 0.42 * v; c = mix(c, lin('#F2E3B8'), 0.9 * ((np.abs(Y - 0.535) < 0.005) | (np.abs(Y - 0.552) < 0.003)))
        elif name in ('gamcha', 'shawl'):
            q2 = Y + 0.6 * np.minimum(Z, 0) + 0.5 * np.maximum(Y - 1.66, 0); ck = 0.5 * (np.abs(np.mod(q2, 0.030) - 0.015) < 0.0065) + 0.5 * (np.abs(np.mod(X + 0.3 * (Y > 1.66) * Z, 0.030) - 0.015) < 0.0065)
            if name == 'gamcha': c = mix(c, lin('#F7EFDD'), 0.80 * ck); m += 0.25 * r - 0.35 * v
            else: e = np.abs(X - 0.160 - 0.05 * (Y > 1.6)); c = mix(c, lin('#E9B02A'), 0.92 * (((e > 0.056) & (e < 0.068)) | (np.abs(np.mod(q2, 0.090) - 0.045) + e * .8 < 0.016))); m += 0.25 * r - 0.35 * v
        elif name in ('pauldron', 'skullb'):
            m += 0.10 * noise(p, 30, 3) + 1.0 * np.clip(n[:, 1] * .8 + n[:, 2] * .3, 0, 1) ** 3 + 0.5 * r - 0.55 * v
            if name == 'pauldron': c = mix(c, lin(Q['col'].get('spike', '#C9CED6')), .95 * smooth01(pbase(p), .046, .054))
        elif name == 'fur': m += 0.55 * r - 0.6 * v + 0.22 * noise(p, 70, 4); c = mix(c, lin(Q['col'].get('fur2', '#8A7A68')), np.clip(.55 * r + .25 * noise(p, 40, 5), 0, .7))
        elif name == 'cape':
            m += 0.30 * r - 0.35 * v + .05 * noise(p, 30, 2); c = mix(c, lin(Q['col'].get('lining', '#1A1014')), .92 * (n[:, 2] > .15)); c = mix(c, lin(Q['col'].get('capetrim', '#C08A24')), .9 * ((X > .205 + .125 * smooth01(-Y, -1.62, -.70)) & (n[:, 2] < .15)))
        elif name == 'bracer': st = h.shoulder_arm(p) > .0165; m += .12 * noise(p, 50, 5) + .3 * r - .4 * v; c = mix(c, lin('#D7DCE2'), .95 * st); m = m + .6 * st * np.clip(n[:, 1], 0, 1)
        elif name == 'apron':
            m += .16 * noise(p, 22, 5) + .25 * r - .4 * v; e = np.maximum(X - .20, 0); sp = noise(p, 34, 9) * noise(p, 51, 10); c = mix(c, lin('#7E1410'), .85 * smooth01(sp, .42, .55) * (Y < 1.45)); c = mix(c, lin('#4F7A1C'), .75 * smooth01(noise(p, 29, 12) * noise(p, 44, 13), .52, .64))     # chutney. Probably.
            m += .35 * (np.sin((X + Y) * 620) > 0) * (np.abs(np.abs(X) - .185) < .0022)
        elif name == 'chain': m += 0.9 * np.clip(n[:, 1], 0, 1) ** 2 + 0.3 * r - 0.5 * v
        elif name == 'bandolier': m += 0.10 * noise(p, 60, 5); 
        elif name == 'slip': c = mix(c, lin('#F4F4EE'), 0.95 * (surf(p) > 0.034))
        elif name == 'pads': m += 0.1 * r - 0.35 * v; c = mix(c, lin('#2B5FD0'), 0.9 * (np.abs(Y - 0.470) < 0.020) * (h.trouser_profile(p) > 0.02)); c = mix(c, lin('#3A3F4A'), 0.9 * (h.trouser_profile(p) < 0.013))
        elif name == 'belt': m += 0.12 * noise(p, 50, 5) + 0.3 * np.exp(-((np.abs(Y - 1.104) - 0.0185) / 0.0016) ** 2) * (np.sin((X + Z) * 600) > 0)
        elif name == 'buckle': m += 0.3 * r - 0.4 * v
        elif name == 'sash':
            m += 0.08 * noise(p, 60, 4) + 0.35 * r - 0.45 * v; c = mix(c, lin('#E0AE36' if WHO == 'jam' else '#7E2A1E'), 0.95 * ((Y < 0.945) & (np.sin(Y * 520) > 0.0)) * (Z > 0.1))
        elif name == 'wrap':
            m += 0.05 * noise(p, 60, 6) - 0.35 * v
        elif name == 'straps': m += 0.12 * noise(p, 60, 7) + 0.25 * r - 0.3 * v
        elif name == 'sole': m += 0.35 * (np.abs(Y - 0.003) < 0.003)
        elif name == 'boot':
            m += 0.08 * noise(p, 50, 7) + 0.35 * r - 0.45 * v; o = h.sole_outline(p, 0.0)
            c = mix(c, lin({'jam': '#B8201C', 'chintu': '#F4F4EE', 'bowler_bablu': '#C4231F'}.get(WHO, '#241710')), 1.0 * (Y < 0.0205) * (o > -0.02))
            if WHO == 'jam':
                c = mix(c, lin('#C4231F'), 0.95 * ((np.abs(Y - 0.175) < 0.007) | (np.abs(Y - 0.158) < 0.003))); c = mix(c, lin('#C4231F'), 0.9 * smooth01(Z, 0.128, 0.132) * (Y < 0.07) * (Y > 0.02))
                c = mix(c, lin('#26344C'), 0.95 * (np.abs(Z - 0.02 + 0.35 * (Y - 0.08)) < 0.010) * (np.abs(X - 0.144) > 0.030) * (Y > 0.02) * (Y < 0.12))
            lace = (np.abs(X - 0.144) < 0.021) & (Z > 0) & (Y > 0.08) & (Y < 0.155) & (np.cos((Y - 0.5 * Z) * 330) > 0.45); c = mix(c, lin('#F1ECE0' if WHO in ('jam', 'chintu', 'bowler_bablu') else '#C89A5C'), 0.95 * lace)
        elif name == 'boxers':
            m += 0.05 * noise(p, 60, 2) + 0.15 * r - 0.35 * v; th = np.arctan2(Z + 0.01, X - 0.10)
            u_, w_ = np.mod(th / 0.62 + 0.5 * np.floor(Y / 0.075), 1) - 0.5, np.mod(Y / 0.075, 1) - 0.5
            hx, hy = u_ * 3.0, w_ * 2.8 + 0.1; heart = (hx ** 2 + hy ** 2 - 0.55) ** 3 - 1.4 * hx ** 2 * hy ** 3 < 0
            c = mix(c, lin('#D3222A'), 0.95 * heart * (Y < 1.02)); c = mix(c, lin('#D3222A'), 0.95 * ((Y > 1.029) | (Y < 0.703)))
        elif name in ('buttons', 'vbuttons', 'cord'): m += 0.3 * r - 0.35 * v
        shade = 0.36 + 0.64 * a ** 0.9
        tint = np.array([1.0, 0.90, 0.88], np.float32) if name == 'skin' else np.array([0.98, 0.95, 0.96], np.float32)
        out[k] = c * np.maximum(m, 0.25)[:, None] * shade[:, None] * (tint ** (1 - a)[:, None])
    return out
