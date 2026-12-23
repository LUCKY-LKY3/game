"""Chet's body as signed distance fields: right half only (x >= 0, the character's left side); mirrored later.
Units are the rig's root-local metres. Arms are in an A-pose (shoulder z-rotation 0.87), legs straight."""
import numpy as np
from sdf import *

S = V(0.378, 1.640, 0)          # shoulder joint
E = V(0.605, 1.417, 0)          # elbow joint (A-pose)
A = unit(E - S)                 # along the arm
B = V(-A[1], A[0], 0) * 1.0     # across the arm, up/outward
H = V(0.144, 0.945, 0)          # hip joint
K = V(0.144, 0.483, 0)          # knee joint
WR = E + A * 0.285              # wrist
ARM_R = np.stack([A, B, V(0, 0, 1)])  # rows: along, outward, forward
def arm(t, b=0.0, z=0.0, o=S):
    return o + A * t + B * b + V(0, 0, z)

# ───────── anatomy ─────────
TY  = [0.86, 0.93, 1.00, 1.08, 1.16, 1.25, 1.36, 1.46, 1.55, 1.63, 1.70, 1.76]
TW  = [0.130, 0.188, 0.202, 0.194, 0.184, 0.186, 0.220, 0.264, 0.288, 0.268, 0.190, 0.085]
TF  = [0.090, 0.115, 0.128, 0.128, 0.124, 0.128, 0.146, 0.160, 0.158, 0.130, 0.098, 0.078]
TB  = [0.100, 0.135, 0.148, 0.128, 0.112, 0.118, 0.142, 0.162, 0.168, 0.150, 0.115, 0.082]

def torso_core(P, grow=0.0):
    y = P[..., 1]
    w = interp(y, TY, TW) + grow
    f = interp(y, TY, TF) + grow
    b = interp(y, TY, TB) + grow
    x, z = P[..., 0], P[..., 2]
    d = np.where(z > 0, f, b)
    e = 2.35  # slightly boxy cross-section
    rho = (np.abs(x / w) ** e + np.abs(z / d) ** e) ** (1 / e)
    s = (rho - 1) * np.minimum(w, d) * 0.92
    return smax(smax(s, y - 1.76, 0.03), 0.86 - y, 0.05)

def torso(P):
    d = torso_core(P)
    # neck, trapezius
    d = smin(d, cone(P, (0, 1.66, -0.022), (0, 1.90, 0.006), 0.088, 0.078), 0.05)
    d = smin(d, cone(P, (0.025, 1.80, -0.035), (0.32, 1.685, -0.02), 0.048, 0.064), 0.055)
    # pecs with a defined lower edge, lats, shoulder blades, abs, obliques, glutes
    Rp = np.stack([unit((1, 0.18, -0.35)), unit((-0.12, 1, 0.1)), unit((0.35, -0.05, 1))])
    d = smin(d, ellipsoid(P, (0.128, 1.535, 0.118), (0.138, 0.088, 0.072), Rp), 0.022)
    d = smin(d, ellipsoid(P, (0.232, 1.475, -0.055), (0.062, 0.125, 0.10)), 0.05)
    d = smin(d, ellipsoid(P, (0.135, 1.56, -0.13), (0.10, 0.11, 0.06)), 0.04)
    for y0, r in ((1.395, 0.050), (1.305, 0.047), (1.215, 0.046)):
        d = smin(d, ellipsoid(P, (0.052, y0, 0.112), (0.050, r, 0.034)), 0.014)
    d = smin(d, ellipsoid(P, (0.098, 0.955, -0.098), (0.098, 0.105, 0.085)), 0.05)
    return d

def shoulder_arm(P, bulk=0.0):
    d = cone(P, S - A * 0.02, E, 0.070, 0.047)
    d = smin(d, ellipsoid(P, arm(0.035, 0.012, 0.0), (0.140, 0.084, 0.100), ARM_R), 0.035)     # deltoid
    d = smin(d, ellipsoid(P, arm(0.195, 0.004, 0.030), (0.108, 0.060, 0.058), ARM_R), 0.022)   # biceps
    d = smin(d, ellipsoid(P, arm(0.175, -0.012, -0.034), (0.125, 0.062, 0.056), ARM_R), 0.022) # triceps
    d = smin(d, ellipsoid(P, arm(-0.012, 0.0, -0.012, E), (0.046, 0.044, 0.050), ARM_R), 0.02)  # elbow
    d = smin(d, cone(P, E, WR, 0.050, 0.039), 0.03)
    d = smin(d, ellipsoid(P, arm(0.082, 0.014, 0.014, E), (0.115, 0.052, 0.056), ARM_R), 0.03)  # forearm
    d = smin(d, ellipsoid(P, arm(0.075, -0.018, -0.012, E), (0.110, 0.046, 0.050), ARM_R), 0.03)
    return d

def leg(P):
    d = cone(P, (0.122, 0.93, 0.0), (0.144, 0.50, 0.004), 0.108, 0.062)
    d = smin(d, ellipsoid(P, (0.138, 0.735, 0.036), (0.084, 0.205, 0.076)), 0.03)   # quads
    d = smin(d, ellipsoid(P, (0.140, 0.725, -0.045), (0.074, 0.19, 0.064)), 0.03)   # hamstrings
    d = smin(d, ellipsoid(P, (0.144, 0.488, 0.028), (0.050, 0.056, 0.046)), 0.02)   # kneecap
    d = smin(d, cone(P, (0.144, 0.48, -0.006), (0.144, 0.07, -0.016), 0.056, 0.036), 0.03)
    d = smin(d, ellipsoid(P, (0.146, 0.345, -0.036), (0.058, 0.128, 0.058)), 0.025)  # calf
    return d

def foot(P):
    x0 = 0.144
    d = ellipsoid(P, (x0, 0.040, -0.035), (0.040, 0.036, 0.042))                      # heel
    d = smin(d, cone(P, (x0, 0.085, -0.014), (x0, 0.030, 0.095), 0.038, 0.026), 0.03)  # instep
    d = smin(d, ellipsoid(P, (x0, 0.030, 0.090), (0.052, 0.021, 0.046)), 0.02)         # ball
    d = smin(d, ellipsoid(P, (x0 + 0.002, 0.060, -0.018), (0.043, 0.020, 0.024)), 0.015)  # ankle bones
    toes = [(-0.034, 0.168, 0.0185), (-0.008, 0.165, 0.0135), (0.012, 0.157, 0.0125), (0.029, 0.146, 0.0118), (0.044, 0.132, 0.0112)]
    for tx, tz, r in toes:
        d = smin(d, polycap(P, [(x0 + tx * 0.92, 0.028, tz - 0.055), (x0 + tx, 0.030, tz - 0.018), (x0 + tx, 0.022, tz)], [r * 0.8, r, r * 1.02]), 0.0028)
    return d

# ───────── fist: thumb forward (+z), palm toward the body ─────────
def hand(P):
    O = E + A * 0.300
    s = 1.12
    def h(t, b, z):
        return O + (A * t + B * b + V(0, 0, z)) * s
    r = lambda v: v * s
    d = rbox(P, h(0.052, 0.012, -0.002), (r(0.050), r(0.026), r(0.050)), r(0.022), ARM_R)
    d = smin(d, cone(P, WR - A * 0.03, h(0.03, 0.006, 0), 0.040, r(0.034)), 0.025)
    d = smin(d, rbox(P, h(0.076, -0.016, 0.0), (r(0.024), r(0.016), r(0.044)), r(0.012), ARM_R), 0.006)  # closed fist core
    fz = [0.0385, 0.0135, -0.0115, -0.0350]
    ln = [0.98, 1.04, 1.0, 0.88]
    for z, l in zip(fz, ln):
        rr = r(0.0150 if l > 0.9 else 0.0135)
        kn = h(0.094 + 0.006 * (l - 0.9) * 10 * 0.5, 0.020, z)               # knuckle
        pip = h(0.104 + 0.004 * l, -0.030 * l, z * 0.98)                     # first bend, palm side
        dip = h(0.062, -0.040 * l, z * 0.96)                                 # folded back
        tip = h(0.052, -0.022, z * 0.95)
        f = polycap(P, [kn, pip, dip, tip], [rr * 1.08, rr, rr * 0.96, rr * 0.9])
        d = smin(d, f, 0.0035)
    # thumb: from the wrist's front, across the index and middle fingers
    th = polycap(P, [h(0.018, -0.008, 0.038), h(0.060, -0.030, 0.058), h(0.092, -0.052, 0.040), h(0.094, -0.058, 0.010)],
                 [r(0.022), r(0.0185), r(0.0165), r(0.0140)])
    return smin(d, th, 0.007)

def body(P):
    d = torso(P)
    d = smin(d, shoulder_arm(P), 0.035)
    d = smin(d, leg(P), 0.03)
    return d

def skin(P):
    d = smin(body(P), foot(P), 0.02)
    return smin(d, hand(P), 0.008)

# ───────── clothes ─────────
def wrinkle(u, sharp=0.6):
    """rounded ridges with tighter valleys, range about -1..1"""
    s = np.sin(u)
    return s * (1 - sharp) + sharp * (1 - 2 * np.abs(np.sin(u * 0.5 + 0.7)) ** 0.8)

def cloth_base(P):
    """body with muscles softened, for cloth to drape over"""
    d = torso_core(P, 0.004)
    d = smin(d, cone(P, (0.025, 1.785, -0.035), (0.32, 1.685, -0.02), 0.048, 0.064), 0.06)
    Rp = np.stack([unit((1, 0.18, -0.35)), unit((-0.12, 1, 0.1)), unit((0.35, -0.05, 1))])
    d = smin(d, ellipsoid(P, (0.126, 1.535, 0.116), (0.138, 0.090, 0.072), Rp), 0.035)
    d = smin(d, ellipsoid(P, (0.232, 1.475, -0.055), (0.062, 0.125, 0.10)), 0.06)
    d = smin(d, ellipsoid(P, (0.135, 1.56, -0.13), (0.10, 0.11, 0.06)), 0.05)
    d = smin(d, ellipsoid(P, (0.05, 1.30, 0.105), (0.055, 0.16, 0.032)), 0.03)
    return smin(d, shoulder_arm(P), 0.045)

def neck_open(P):
    """the collar opening: round hole plus a short front V (negative inside)"""
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    neck_c = np.sqrt((x / 1.06) ** 2 + ((z + 0.004) / 0.98) ** 2)
    hole_r = 0.098 + 0.60 * np.maximum(y - 1.735, 0)
    hole = np.maximum(neck_c - hole_r, 1.60 - y)
    vee = np.maximum(np.maximum(x - 0.42 * np.maximum(y - 1.555, 0), 1.555 - y), 0.02 - z)
    return np.minimum(hole, vee)

SLEEVE_T = 0.195  # sleeve ends this far down the arm
def shirt(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    ta = (P - S) @ A
    d = cloth_base(P) - 0.010
    # fabric folds: pulls from the armpit across the chest and back, stacked rolls above the belt, sleeve twists
    side = smooth01(x, 0.02, 0.16)
    pit = np.sqrt((x - 0.29) ** 2 + (y - 1.50) ** 2)
    pull = np.exp(-((pit - 0.10) / 0.09) ** 2) * smooth01(-ta, -0.10, 0.02)
    ang = np.arctan2(y - 1.52, 0.30 - x)
    d -= 0.0095 * pull * wrinkle(ang * 9 + 1.5 * np.sign(z) + pit * 8)
    low = smooth01(-y, -1.33, -1.17) * (1 - 0.75 * smooth01(-y, -1.145, -1.115))
    d -= 0.0115 * low * wrinkle((y * 56 + 6.0 * x * np.where(z > 0, 1, -1) + 1.1 * np.sin(x * 17 + z * 9)))
    d -= 0.017 * smooth01(-y, -1.25, -1.17) * smooth01(y, 1.118, 1.150)  # blouses out just above the belt
    slv = smooth01(ta, 0.07, 0.13) * smooth01(x, 0.34, 0.40)
    d -= 0.0060 * slv * wrinkle(ta * 80 + 1.4 * np.arctan2(z, (P - S) @ B))
    d -= 0.0075 * side * smooth01(-np.abs(y - 1.36), -0.12, 0.0) * wrinkle(y * 34 + x * 24 + np.where(z > 0, 0, 2))
    d = np.minimum(d, np.minimum(cloth_base(P) - 0.003, torso(P) - 0.004))  # valleys never dip under the body
    # ends: sleeve, hem inside the belt, V neck
    d = smax(d, ta - SLEEVE_T - 12 * np.maximum(0.37 - x, 0), 0.006)
    d = smax(d, 1.095 - y, 0.004)
    # rolled sleeve: two stacked bands
    rad = shoulder_arm(P)
    for t0, g in ((SLEEVE_T - 0.018, 0.0215), (SLEEVE_T + 0.004, 0.0190)):
        band = np.sqrt((np.maximum(np.abs(ta - t0) - 0.007, 0)) ** 2 + np.maximum(rad - g + 0.010, 0) ** 2) - 0.010
        d = smin(d, band, 0.003)
    # neckline: round at the back, a short open V at the front with a raised collar band
    cut = neck_open(P)
    rim = np.maximum(np.abs(cut + 0.0) - 0.013, d - 0.0055)
    rim = np.maximum(rim, 1.545 - y)
    d = smin(d, rim, 0.003)
    d = smax(d, -cut, 0.004)
    # placket strip below the V
    plk = np.maximum(np.maximum(x - 0.021, np.abs(y - 1.435) - 0.112), np.maximum(d - 0.0045, -z))
    d = smin(d, plk, 0.0025)
    return d

def trouser_profile(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    yy = [0.12, 0.17, 0.25, 0.34, 0.44, 0.52, 0.62, 0.75, 0.88, 0.96]
    rx = [0.066, 0.068, 0.072, 0.080, 0.081, 0.083, 0.093, 0.104, 0.106, 0.092]
    rz = [0.070, 0.073, 0.080, 0.090, 0.086, 0.088, 0.102, 0.118, 0.126, 0.118]
    cx = 0.146 - 0.022 * smooth01(y, 0.70, 0.95)
    cz = -0.012 + 0.014 * smooth01(y, 0.30, 0.50)
    a, b = interp(y, yy, rx), interp(y, yy, rz)
    rho = np.sqrt(((x - cx) / a) ** 2 + ((z - cz) / b) ** 2)
    return smax((rho - 1) * np.minimum(a, b), y - 0.97, 0.05)

def trousers(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    d = smin(torso_core(P, 0.008), ellipsoid(P, (0.098, 0.955, -0.098), (0.100, 0.108, 0.088)), 0.05)
    d = smax(d, y - 1.115, 0.004)
    lg = smin(trouser_profile(P), leg(P) - 0.010, 0.02)
    d = smin(d, lg, 0.045)
    th = np.arctan2(z + 0.004, x - 0.144)
    # knee: folds bunch behind, a few pulls in front; shin: stacked breaks above the cuff; crotch: rays
    kn = np.exp(-((y - 0.475) / 0.075) ** 2)
    back = smooth01(-z, -0.02, 0.05)
    d -= 0.0120 * kn * back * wrinkle(y * 88 + 0.9 * np.sin(th * 2))
    d -= 0.0070 * kn * (1 - back) * wrinkle(y * 70 + 1.6 * np.sin(th * 2 + 1))
    st = smooth01(-y, -0.36, -0.22)
    d -= 0.0110 * st * wrinkle(y * 84 + 1.5 * np.sin(th + 0.6) + 0.6 * np.sin(3 * th))
    cr = np.sqrt((x - 0.02) ** 2 + (y - 0.875) ** 2)
    ray = np.arctan2(y - 0.875, x - 0.0)
    d -= 0.0105 * np.exp(-((cr - 0.11) / 0.075) ** 2) * wrinkle(ray * 9.5 + np.where(z > 0, 0.4, 2.2) + cr * 10)
    d -= 0.0060 * smooth01(-np.abs(y - 0.69), -0.14, 0.0) * wrinkle(y * 30 + 2.2 * np.sin(th + 1.0) + x * 12)
    d = np.minimum(d, smin(torso_core(P, 0.003), leg(P) - 0.003, 0.03) + 200 * np.maximum(y - 1.10, 0))
    # side seam and pocket mouth
    seam = np.abs(z + 0.004) + 10 * (x < 0.15)
    d += 0.0035 * np.exp(-(seam / 0.0045) ** 2) * smooth01(-y, -1.05, -1.0)
    pk = cone(P, (0.110, 1.085, 0.14), (0.192, 0.985, 0.055), 0.004, 0.004)
    d += 0.0050 * np.exp(-(np.maximum(pk, 0) / 0.005) ** 2) * (z > 0)
    # fly
    fly = np.maximum(np.maximum(x - 0.016, 0.965 - y), np.maximum(d - 0.0035, -z))
    d = smin(d, fly, 0.002)
    d = smax(d, 0.150 - y, 0.004)
    return d

def cuffs(P):
    x, y, z = P[..., 0], P[..., 1], P[..., 2]
    p = trouser_profile(P)
    d = None
    for y0, g in ((0.170, 0.014), (0.143, 0.0165)):
        b = np.sqrt(np.maximum(np.abs(y - y0 - 0.004 * np.sin(np.arctan2(z, x - 0.144) + 1)) - 0.010, 0) ** 2 + np.maximum(np.abs(p - 0.004) - g + 0.009, 0) ** 2) - 0.009
        d = b if d is None else smin(d, b, 0.004)
    return smax(d, -(p + 0.010), 0.003)

def belt(P):
    x, y = P[..., 0], P[..., 1]
    c = torso_core(P, 0.0)
    d = np.sqrt(np.maximum(np.abs(y - 1.104) - 0.022, 0) ** 2 + np.maximum(np.abs(c - 0.014) - 0.010, 0) ** 2) - 0.006
    return d

def belt_loops(P):
    d = None
    for x0, z0 in ((0.108, 0.1), (0.172, -0.06), (0.03, -0.14)):
        c = torso_core(P, 0.0)
        q = np.abs(P[..., 0] - x0) if abs(z0) != 0.06 else np.abs(P[..., 2] - z0)
        sgn = P[..., 2] * np.sign(z0) < 0 if abs(z0) != 0.06 else P[..., 0] < 0.1
        b = np.maximum(np.maximum(q - 0.010, np.abs(P[..., 1] - 1.104) - 0.036), np.abs(c - 0.020) - 0.0145) - 0.002
        b = np.where(sgn, 1.0, b)
        d = b if d is None else np.minimum(d, b)
    return d

def buckle(P):
    zf = 0.128 + 0.030
    o = rbox(P, (0, 1.104, zf), (0.042, 0.033, 0.009), 0.006)
    i = rbox(P, (0, 1.104, zf), (0.029, 0.020, 0.05), 0.004)
    pin = rbox(P, (0.014, 1.104, zf + 0.002), (0.030, 0.005, 0.008), 0.003)
    return np.minimum(smax(o, -i, 0.003), pin)

def wrap(P):
    """cloth tape: spirals round the wrist and across the back of the hand"""
    t = (P - E) @ A
    ph = np.arctan2(P[..., 2], (P - E) @ B)
    b = smin(shoulder_arm(P), hand(P), 0.01)
    ridge = 0.0022 * np.abs(np.sin((t * 150 + ph) * 0.5)) ** 0.6
    d1 = np.maximum(np.maximum(b - 0.0065 - ridge, -(b + 0.008)), np.abs(t - 0.243) - 0.056)
    return smax(d1, np.abs(t - 0.243) - 0.056, 0.004)

def sole_outline(P, g=0.0):
    x, z = P[..., 0] - 0.144, P[..., 2]
    zz = [-0.088, -0.06, 0.0, 0.05, 0.10, 0.145, 0.185, 0.196]
    wi = [0.020, 0.040, 0.041, 0.048, 0.056, 0.055, 0.034, 0.010]
    w = interp(z, zz, wi) + g
    c = 0.004 * smooth01(z, 0.02, 0.12) - 0.012 * smooth01(z, 0.13, 0.19)
    return np.maximum((np.abs(x - c) - w) * 0.9, np.maximum(-0.088 - g - z, z - 0.196 - g))

def sandal_sole(P):
    y = P[..., 1]
    o = sole_outline(P)
    d = smax(o, np.abs(y - 0.0035) - 0.0125, 0.004)
    welt = np.abs(y - 0.003) - 0.002
    return smax(d, -np.maximum(welt, -(o + 0.003)), 0.001)

def straps(P):
    f = smin(foot(P), leg(P), 0.02)
    x, y, z = P[..., 0] - 0.144, P[..., 1], P[..., 2]
    sh = np.abs(f - 0.0045) - 0.0040
    a = np.abs((z - 0.062) - 0.75 * x) * 0.8 - 0.0125
    b = np.abs((z - 0.062) + 0.75 * x) * 0.8 - 0.0125
    t = np.abs(z - 0.118 - 0.15 * x) - 0.0095
    d = np.minimum(np.minimum(a, b), t)
    d = smax(sh, d, 0.003)
    # heel strap
    h = smax(sh, np.maximum(np.abs(y - 0.062 - 0.10 * z) - 0.0105, z - 0.035), 0.003)
    return smax(np.minimum(d, h), 0.012 - y, 0.002)

def buttons(P):
    d = None
    for y0 in (1.505, 1.435, 1.365):
        zf = 0.182 if y0 > 1.47 else (0.172 if y0 > 1.4 else 0.164)
        b = np.maximum(np.sqrt(P[..., 0] ** 2 + (P[..., 1] - y0) ** 2) - 0.0095, shirt(P) - 0.0035)
        b = np.where(P[..., 2] < 0.08, 1.0, b)
        d = b if d is None else np.minimum(d, b)
    return d

# name -> (field, bounds lo, bounds hi, fine voxel)
PARTS = {
    'skin':     (skin,     (-0.02, 0.005, -0.24), (0.98, 1.92, 0.24), 0.0045),
    'shirt':    (shirt,    (-0.02, 1.07, -0.26), (0.64, 1.86, 0.26), 0.0034),
    'trousers': (trousers, (-0.02, 0.13, -0.24), (0.32, 1.13, 0.22), 0.0034),
    'cuffs':    (cuffs,    (0.03, 0.11, -0.13), (0.26, 0.21, 0.12), 0.0028),
    'belt':     (belt,     (-0.02, 1.06, -0.18), (0.25, 1.15, 0.18), 0.0028),
    'loops':    (belt_loops, (0.0, 1.05, -0.19), (0.25, 1.16, 0.19), 0.0024),
    'buckle':   (buckle,   (-0.02, 1.05, 0.12), (0.07, 1.16, 0.19), 0.0022),
    'wrap':     (wrap,     (0.68, 1.12, -0.10), (0.92, 1.36, 0.10), 0.0024),
    'sole':     (sandal_sole, (0.06, -0.02, -0.11), (0.23, 0.03, 0.21), 0.0022),
    'straps':   (straps,   (0.06, 0.0, -0.11), (0.23, 0.12, 0.17), 0.0022),
    'buttons':  (buttons,  (-0.02, 1.33, 0.08), (0.03, 1.53, 0.22), 0.0016),
}
