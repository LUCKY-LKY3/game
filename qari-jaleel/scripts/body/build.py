"""High-poly parts -> game body: cull hidden faces, decimate, UV, bake colour/normal, weights, pack.
SCULPT=<module> picks the sculpt (default chet); a module may bring its own BUDGET, cover, density, weights, ink, union/AO_*, paint.
usage: build.py mesh_dir out_dir [tex_size]"""
import sys, os, json, struct, numpy as np, bpy, bmesh
from scipy.spatial import cKDTree
from scipy.ndimage import map_coordinates, distance_transform_edt, gaussian_filter
import importlib
from sdf import *
chet = importlib.import_module(os.environ.get('SCULPT', 'chet'))
BODY = hasattr(chet, 'S')  # full body sculpt with limb joints
src, out = sys.argv[1:3]; TS = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
os.makedirs(out, exist_ok=True)
import paint
do_paint = getattr(chet, 'paint', paint.paint)
F = {k: v[0] for k, v in chet.PARTS.items()}
ORDER = list(chet.PARTS)
BUDGET = dict(skin=2300, shirt=1800, trousers=1500, cuffs=200, belt=90, loops=60, buckle=110, wrap=190, sole=110, straps=330, buttons=54)
BUDGET = getattr(chet, 'BUDGET', BUDGET)
if BODY: S, E, A = chet.S, chet.E, chet.A

def covered(name, p):
    """hidden inside another part?"""
    if hasattr(chet, 'cover'): return chet.cover(name, p, F)
    ta = (p - S) @ A; x, y = p[:, 0], p[:, 1]
    hide = np.zeros(len(p), bool)
    if name == 'skin':
        neck = (y > 1.49) & (chet.neck_open(p) < 0.003)
        keep = (ta > chet.SLEEVE_T - 0.025) & (x > 0.42) | neck | (y < 0.185)
        hide |= ~keep
    others = dict(skin=['wrap', 'cuffs', 'sole'], shirt=['belt', 'trousers', 'skin'], trousers=['belt', 'cuffs', 'shirt', 'skin'], cuffs=['trousers', 'skin'], belt=['trousers', 'shirt', 'buckle'],
                  loops=['belt', 'trousers', 'shirt'], buckle=['belt'], wrap=['skin'], sole=['skin'], straps=['skin', 'sole'], buttons=['shirt'])[name]
    for o in others:
        f, lo, hi, _ = chet.PARTS[o]
        inb = ((p > np.array(lo)) & (p < np.array(hi))).all(1)
        if inb.any():
            q = np.zeros(len(p), np.float32) + 1; q[inb] = f(p[inb]); q = q < (-0.006 if o != 'skin' else -0.007)
            # the bare body only hides the cut ends of cloth (sleeve, neck, trouser hem), never the cloth itself
            if o == 'skin' and name == 'shirt': q &= (ta > chet.SLEEVE_T - 0.012) & (x > 0.4) | (y > 1.5) & (np.hypot(x, p[:, 2]) < 0.118)
            if o == 'skin' and name == 'trousers': q &= y < 0.165
            if o == 'trousers' and name == 'shirt': q &= y < 1.115
            if o == 'shirt' and name == 'trousers': q &= y > 1.09
            hide |= q
    return hide

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
hi = {}; objs = []
for name in ORDER:
    z = np.load(f'{src}/{name}.npz'); p, t, n = z['p'], z['t'], z['n']
    hi[name] = (p, n)
    hide = covered(name, p)
    t = t[~hide[t].all(1)]
    me = bpy.data.meshes.new(name); me.from_pydata(p.tolist(), [], t.tolist())
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    bm = bmesh.new(); bm.from_mesh(me)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
    if chet.PARTS[name][1][0] < 0:  # clip at the mirror plane
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True, dist=1e-5)
    # drop crumbs
    seen = set(); 
    for v0 in bm.verts:
        if v0 in seen: continue
        st = [v0]; comp = []; seen.add(v0)
        while st:
            v = st.pop(); comp.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w not in seen: seen.add(w); st.append(w)
        if len(comp) < (150 if name not in ('buttons', 'loops') + tuple(getattr(chet, 'SMALL', ())) else 40): 
            for v in comp: v.tag = True
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.tag], context='VERTS')
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=chet.PARTS[name][3] * 0.3)  # marching-cubes slivers block the decimator
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    whole = getattr(chet, 'MIRROR', False) and chet.PARTS[name][1][0] < 0
    if whole:  # light meshes: decimate the whole body and cut it in half afterwards, so the middle never shrinks into a gap
        for v in bm.verts:
            if v.co.x < 1e-4 or (v.is_boundary and v.co.x < chet.PARTS[name][3] * 1.45): v.co.x = 0   # merging slivers nudged the edge
        g2 = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])['geom']
        for v in g2:
            if isinstance(v, bmesh.types.BMVert): v.co.x = -v.co.x
        bmesh.ops.reverse_faces(bm, faces=[f for f in g2 if isinstance(f, bmesh.types.BMFace)])
        bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if v.co.x == 0], dist=1e-5)
    bm.to_mesh(me); bm.free()
    nf = len(me.polygons)
    # more detail where the body bends and on hands/toes, less on flat cloth
    vg = ob.vertex_groups.new(name='w'); co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3); co[:, 0] = np.abs(co[:, 0])
    w = np.full(len(co), 0.35)
    if hasattr(chet, 'density'): w = chet.density(name, co)
    for c, rad in () if not BODY else ((E, 0.09), (S, 0.14), (chet.K, 0.10), (chet.H, 0.16)): w = np.maximum(w, 0.75 * np.exp(-(np.linalg.norm(co - c, axis=1) / rad) ** 4))
    if name == 'skin' and BODY: w = np.where((co - E) @ A > 0.27, 0.62, w); w = np.where(co[:, 1] < 0.1, 0.5, w)
    q = np.round(w, 1)
    for u in np.unique(q): vg.add(np.nonzero(q == u)[0].tolist(), float(u), 'REPLACE')
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, BUDGET[name] * (2 if whole else 1) / nf)
    if name in ('skin', 'shirt', 'trousers', 'face') + tuple(getattr(chet, 'DENSE', ())): m.vertex_group = 'w'; m.invert_vertex_group = True; m.vertex_group_factor = 1.0
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    bpy.ops.object.modifier_apply(modifier='d')
    if whole:
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True, dist=0.0015); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
    if chet.PARTS[name][1][0] < 0:
        for v in me.vertices:
            if v.co.x < (0.0016 if whole else 0.0035): v.co.x = 0
    print(name, nf, '->', len(me.polygons), flush=True)
    for pl in me.polygons: pl.use_smooth = True
    me.validate()
    objs.append(ob)
V_, T_, PT_ = [], [], []; off = 0
for o in objs:  # joined by hand (object.join crashes headless)
    d = o.data; c = np.empty(len(d.vertices) * 3, np.float32); d.vertices.foreach_get('co', c)
    t = np.empty(len(d.polygons) * 3, np.int32); d.loops.foreach_get('vertex_index', t)
    V_.append(c.reshape(-1, 3)); T_.append(t.reshape(-1, 3) + off); PT_ += [ORDER.index(o.name)] * len(d.polygons); off += len(d.vertices)
    sc.collection.objects.unlink(o)
me = bpy.data.meshes.new('body'); me.from_pydata(np.concatenate(V_).tolist(), [], np.concatenate(T_).tolist())
me.attributes.new('part', 'INT', 'FACE').data.foreach_set('value', PT_)
me.uv_layers.new(name='uv')
ob = bpy.data.objects.new('body', me); sc.collection.objects.link(ob)
bpy.context.view_layer.objects.active = ob; ob.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.25, island_margin=0.004, area_weight=0.3, correct_aspect=True, scale_to_bounds=False)
# hands get more texture than hidden-ish bits, then repack
if not getattr(chet, 'KEEP_SCALE', False): bpy.ops.uv.average_islands_scale()
bpy.ops.uv.pack_islands(margin=getattr(chet, 'UVM', 0.004), rotate=True)
bpy.ops.object.mode_set(mode='OBJECT')
me = ob.data
co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
tri = np.empty(len(me.polygons) * 3, np.int32); me.loops.foreach_get('vertex_index', tri); tri = tri.reshape(-1, 3)
uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers.active.data.foreach_get('uv', uv); uv = uv.reshape(-1, 3, 2)
part = np.empty(len(me.polygons), np.int32); me.attributes['part'].data.foreach_get('value', part)
uv = np.clip(uv, 0, 1)
vpart = np.zeros(len(co), np.int32); vpart[tri.ravel()] = np.repeat(part, 3)

# low-poly normals = the sculpt's own normals at each vertex, softened a little
nl = np.zeros_like(co)
trees = {}
for i, name in enumerate(ORDER):
    p, n = hi[name]; trees[i] = (cKDTree(p), n)
    k = vpart == i
    if k.any():
        d, j = trees[i][0].query(co[k], k=24); a = n[j].mean(1); nl[k] = a
fn = np.cross(co[tri[:, 1]] - co[tri[:, 0]], co[tri[:, 2]] - co[tri[:, 0]])
g = np.zeros_like(co); [np.add.at(g, tri[:, c], fn) for c in range(3)]
g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-12
nl /= np.linalg.norm(nl, axis=1, keepdims=True) + 1e-9
nl = nl * 0.5 + g * 0.5; nl[co[:, 0] == 0, 0] = 0
nl /= np.linalg.norm(nl, axis=1, keepdims=True) + 1e-9

# ── weights: hips torso head shoulder elbow hip knee (right side; mirrored at pack time) ──
def weights(p, prt):
    x, y = p[:, 0], p[:, 1]
    ta = (p - S) @ A; te = (p - E) @ A
    dt = chet.torso_core(p); da = cone(p, S, E, 0.085, 0.06)
    arm = smooth01(ta, -0.055, 0.085) * smooth01(dt - da, -0.075, 0.045)
    arm = np.where(te > -0.12, np.where(x > 0.4, 1, arm), arm)
    el = smooth01(te, -0.052, 0.052) * (arm > 0.5)
    tor = smooth01(y, 1.055, 1.25)
    hd = smooth01(y, 1.71, 1.90) * (x < 0.14) * (prt == ORDER.index('skin'))
    th = smooth01(1.015 - y, 0, 0.17); cr = smooth01(x, -0.03, 0.11); bl = smooth01(0.90 - y, 0, 0.15)
    th = th * (cr * (1 - bl) + bl) * smooth01(x, 0.0, 0.05)  # the two halves must move as one at x = 0
    kn = smooth01(0.483 + 0.062 - y, 0, 0.124)
    W = np.zeros((len(p), 7), np.float32)
    lower = 1 - tor
    W[:, 3] = arm * (1 - el); W[:, 4] = arm * el
    rest = 1 - arm
    W[:, 2] = rest * hd; rest = rest * (1 - hd)
    W[:, 1] = rest * tor; W[:, 0] = rest * lower * (1 - th); W[:, 5] = rest * lower * th * (1 - kn); W[:, 6] = rest * lower * th * kn
    return W / W.sum(1, keepdims=True)
W = weights(co, vpart) if BODY else chet.weights(co, vpart, ORDER)
SOFT = chet.relax(co, vpart, ORDER) if hasattr(chet, 'relax') else None
if BODY or SOFT is not None:
    # relax the weights over the surface so nothing pinches (hands, feet and small trims stay as they are)
    ed = np.unique(np.sort(np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]), 1), axis=0)
    soft = SOFT if SOFT is not None else np.isin(vpart, [ORDER.index(n) for n in ('skin', 'shirt', 'trousers')]) & ((co - E) @ A < 0.24)
    for _ in range(5):
        acc = np.zeros_like(W); cnt = np.zeros(len(W), np.float32)
        for a, b in ((0, 1), (1, 0)): np.add.at(acc, ed[:, a], W[ed[:, b]]); np.add.at(cnt, ed[:, a], 1)
        W = np.where(soft[:, None], 0.5 * W + 0.5 * acc / np.maximum(cnt, 1)[:, None], W)
        mid = co[:, 0] == 0; W[mid, 0] += W[mid, 5] + W[mid, 6]; W[mid, 1] += W[mid, 3] + W[mid, 4]; W[mid, 3:] = 0
    W /= W.sum(1, keepdims=True)
if BODY:
    # ink outline width per vertex (metres): full on the big shapes, thin on fingers and straps, none on tiny trims
    INK = dict(skin=.014, shirt=.016, trousers=.014, cuffs=.012, belt=.008, loops=0, buckle=0, wrap=.010, sole=.010, straps=.005, buttons=0)
    ink = np.array([INK[n] for n in ORDER], np.float32)[vpart]
    sk = vpart == ORDER.index('skin')
    ink = np.where(sk & (co[:, 1] > 1.45), 0.0, ink)                       # neck and chest inside the collar
    ink = np.where(sk & ((co - E) @ A > 0.33), 0.009, ink)                   # fist
    ink = np.where(sk & (co[:, 1] < 0.12), 0.007, ink)                      # foot
    neckline = (vpart == ORDER.index('shirt')) & (np.hypot(co[:, 0], co[:, 2]) < 0.15) & (co[:, 1] > 1.5)
    ink = np.where(neckline, 0.0, ink)
else:
    ink = chet.ink(co, vpart, ORDER)

# ── rasterise the UV layout ──
pos = np.zeros((TS, TS, 3), np.float32); nrm = np.zeros((TS, TS, 3), np.float32); T = np.zeros((TS, TS, 3), np.float32); Bt = np.zeros((TS, TS, 3), np.float32)
pid = np.full((TS, TS), -1, np.int32)
for f in range(len(tri)):
    q = uv[f] * TS - 0.5; lo = np.maximum(np.floor(q.min(0)).astype(int) - 1, 0); hi_ = np.minimum(np.ceil(q.max(0)).astype(int) + 1, TS - 1)
    xs, ys = np.meshgrid(np.arange(lo[0], hi_[0] + 1), np.arange(lo[1], hi_[1] + 1))
    d1, d2 = q[1] - q[0], q[2] - q[0]; det = d1[0] * d2[1] - d1[1] * d2[0]
    if abs(det) < 1e-9: continue
    rx, ry = xs - q[0, 0], ys - q[0, 1]
    b1 = (rx * d2[1] - ry * d2[0]) / det; b2 = (d1[0] * ry - d1[1] * rx) / det; b0 = 1 - b1 - b2
    e = 0.7 / max(1, np.sqrt(abs(det)))  # a touch of overdraw to cover edge texels
    k = (b0 >= -e) & (b1 >= -e) & (b2 >= -e)
    inside = (b0 >= 0) & (b1 >= 0) & (b2 >= 0)
    k &= inside | (pid[ys, xs] < 0)
    if not k.any(): continue
    b = np.stack([b0[k], b1[k], b2[k]], 1); v = tri[f]
    pos[ys[k], xs[k]] = b @ co[v]; nrm[ys[k], xs[k]] = b @ nl[v]; pid[ys[k], xs[k]] = part[f]
    e1, e2 = co[v[1]] - co[v[0]], co[v[2]] - co[v[0]]
    T[ys[k], xs[k]] = (e1 * d2[1] - e2 * d1[1]) / det; Bt[ys[k], xs[k]] = (e2 * d1[0] - e1 * d2[0]) / det
m = pid >= 0; print('uv fill %.2f' % m.mean(), flush=True)
P, N, I = pos[m], nrm[m], pid[m]; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
HN = np.zeros_like(N); HP = P.copy()
for i, name in enumerate(ORDER):
    k = I == i
    if not k.any(): continue
    d, j = trees[i][0].query(P[k], k=4, workers=4); w = 1 / (d + 6e-4); w /= w.sum(1, keepdims=True)
    HN[k] = (trees[i][1][j] * w[..., None]).sum(1); HP[k] = (hi[name][0][j] * w[..., None]).sum(1)
HN /= np.linalg.norm(HN, axis=1, keepdims=True) + 1e-9
HN = np.where((HN * N).sum(1, keepdims=True) < 0.05, N, HN)
t_ = T[m]; t_ -= N * (t_ * N).sum(1, keepdims=True); t_ /= np.linalg.norm(t_, axis=1, keepdims=True) + 1e-9
b_ = Bt[m]; b_ -= N * (b_ * N).sum(1, keepdims=True); b_ -= t_ * (b_ * t_).sum(1, keepdims=True); b_ /= np.linalg.norm(b_, axis=1, keepdims=True) + 1e-9
TN = np.stack([(HN * t_).sum(1), (HN * b_).sum(1), (HN * N).sum(1)], 1)

# ── ambient occlusion from the combined field ──
AB = getattr(chet, 'AO_BOX', ((-0.35, -0.03, -0.34), (1.0, 1.95, 0.34), 0.0075)); gh = AB[2]; lo = np.array(AB[0], np.float32); shp = [int((b - a) / gh) for a, b in zip(AB[0], AB[1])]
def union(p):
    q = p.copy(); q[:, 0] = np.abs(q[:, 0])
    if hasattr(chet, 'union'): return chet.union(q, F)
    d = np.full(len(q), 1.0, np.float32)
    head = ellipsoid(q, (0, 2.0, 0.02), (0.19, 0.26, 0.21)); d = np.minimum(d, head)
    return np.minimum(np.minimum(np.minimum(d, F['shirt'](q)), np.where(q[:, 1] < 1.14, F['trousers'](q), 1)), F['skin'](q))
ug_file = f'{src}/union.npy'
if os.path.exists(ug_file) and os.path.getmtime(ug_file) > os.path.getmtime(chet.__file__): ug = np.load(ug_file)
else:
    gx = [l + gh * 2 * np.arange(n // 2 + 1, dtype=np.float32) for l, n in zip(lo, shp)]
    G = np.stack(np.meshgrid(*gx, indexing='ij'), -1); ug = union(G.reshape(-1, 3)).reshape(G.shape[:3]); np.save(ug_file, ug)
gs = gh * 2
def usdf(p): return map_coordinates(ug, ((p - lo) / gs).T, order=1, mode='nearest')
ao = np.zeros(len(HP), np.float32); tot = 0
for r, w in getattr(chet, 'AO_RAYS', ((0.018, .9), (0.035, 1), (0.07, .8), (0.13, .55), (0.22, .3))):
    ao += w * np.clip((r - usdf(HP + (HN * 0.6 + N * 0.4) * r)) / r, 0, 1); tot += w
ao = np.clip(1 - 1.15 * ao / tot, 0, 1)
# cavity: how much finer creases dip, from the change of the sculpt's normal around the texel
cav = np.zeros(len(HP), np.float32)
for i in range(len(ORDER)):
    k = I == i
    if not k.any(): continue
    tr, nn = trees[i]; d, j = tr.query(HP[k], k=14, workers=4); dp = hi[ORDER[i]][0][j] - HP[k][:, None]
    cav[k] = ((dp * HN[k][:, None]).sum(2) / (d + 1e-3)).mean(1)
cav = np.clip(cav / 0.16, -1, 1)  # + = valley, - = ridge
rgb = do_paint(ORDER, I, HP, HN, ao, cav)

def dilate(img, mask):
    _, ix = distance_transform_edt(~mask, return_indices=True); return img[ix[0], ix[1]]
C = np.zeros((TS, TS, 3), np.float32); C[m] = rgb; C = dilate(C, m)
NM = np.zeros((TS, TS, 3), np.float32); NM[..., 2] = 1; NM[m] = TN; NM = dilate(NM, m)
from PIL import Image
srgb = lambda c: np.where(c <= 0.0031308, 12.92 * c, 1.055 * np.maximum(c, 0) ** (1 / 2.4) - 0.055)
Image.fromarray((np.clip(srgb(C), 0, 1) * 255 + .5).astype(np.uint8)[::-1]).save(f'{out}/color.webp', quality=getattr(chet, 'QC', 86), method=6)
nim = Image.fromarray((np.clip(NM * .5 + .5, 0, 1) * 255 + .5).astype(np.uint8)[::-1])
if getattr(chet, 'NS', TS) < TS: nim = nim.resize((chet.NS, chet.NS), Image.LANCZOS)
nim.save(f'{out}/normal.webp', quality=getattr(chet, 'QN', 88), method=6)

# ── pack (half body; the game mirrors it) ──
rest = chet.base(co, vpart, ORDER).astype(np.float32) if hasattr(chet, 'base') else co  # the stored pose may differ from the sculpt
if hasattr(chet, 'warp'):  # sculpted in Chet's space, worn by another build: move the vertices, turn the normals with them
    e_ = 0.004; J = np.stack([(chet.warp(rest + d) - chet.warp(rest - d)) / (2 * e_) for d in np.eye(3, dtype=np.float32) * e_], 2)
    J[rest[:, 0] < e_ * 1.5, 0, 0] = np.maximum(J[rest[:, 0] < e_ * 1.5, 0, 0], 0.5)
    nl = np.einsum('nij,nj->ni', np.linalg.inv(J).transpose(0, 2, 1), nl); nl[co[:, 0] == 0, 0] = 0; nl /= np.linalg.norm(nl, axis=1, keepdims=True) + 1e-9
    unwarped = rest; rest = chet.warp(rest)
vm = {}; vi = []; vu = []; idx = []
for f in range(len(tri)):
    for c in range(3):
        u = tuple(np.round(uv[f, c] * 65535).astype(int)); key = (tri[f, c], u)
        if key not in vm: vm[key] = len(vi); vi.append(tri[f, c]); vu.append(u)
        idx.append(vm[key])
vi = np.array(vi); n = len(vi); lo_, hi_ = rest.min(0), rest.max(0); lo_[0] = 0
o4 = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, o4, 1); w4 /= w4.sum(1, keepdims=True); wq = np.round(w4 * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
buf = struct.pack('<4sII6f', b'BODY', n, len(idx), *lo_, *(hi_ - lo_))
buf += np.round((rest[vi] - lo_) / (hi_ - lo_) * 65535).astype('<u2').tobytes()
buf += np.array(vu, '<u2').tobytes()
buf += np.array(idx, '<u2').tobytes()
buf += np.round(nl[vi] * 127).astype(np.int8).tobytes()
buf += o4[vi].astype(np.uint8).tobytes() + wq[vi].astype(np.uint8).tobytes() + np.round(ink[vi] / 0.02 * 255).astype(np.uint8).tobytes()
if hasattr(chet, 'morphs'):  # expressions: name, mode, scale, int8 deltas
    M = chet.morphs(unwarped if hasattr(chet, 'warp') else rest, co, vpart, ORDER)
    if hasattr(chet, 'warp'): M = {k: (md, chet.warp(unwarped + d) - rest) for k, (md, d) in M.items()}
    buf += struct.pack('<4sI', b'MRPH', len(M))
    for k, (mode, d) in M.items():
        sc_ = float(np.abs(d).max()) + 1e-9; buf += struct.pack('<8s4sf', k.encode(), mode.encode(), sc_) + np.round(d[vi] / sc_ * 127).astype(np.int8).tobytes(); print(' morph', k, mode, 'max mm %.1f' % (sc_ * 1000))
import zlib; buf = zlib.compress(buf, 9); open(f'{out}/body.bin', 'wb').write(buf)
print('verts', n * 2, 'tris', len(tri) * 2, 'bin', len(buf), 'color', os.path.getsize(f'{out}/color.webp'), 'normal', os.path.getsize(f'{out}/normal.webp'))
