"""Field -> high-poly triangle mesh (.npz per part). SCULPT=<module> picks the sculpt (default chet).
usage: mesh.py out_dir [voxel_scale] [part ...]"""
import sys, os, time, numpy as np
from concurrent.futures import ProcessPoolExecutor
import importlib
chet = importlib.import_module(os.environ.get("SCULPT", "chet"))
def run(a):
    name, out, vs = a
    from skimage.measure import marching_cubes
    t0 = time.time()
    f, lo, hi, h = chet.PARTS[name]
    h *= vs
    ax = [np.arange(l, u + h, h, dtype=np.float32) for l, u in zip(lo, hi)]
    # sparse: coarse pass finds the blocks the surface runs through, only those get full detail
    B = 8
    shp = [int(np.ceil(len(x) / B)) * B for x in ax]
    ax = [l + h * np.arange(n, dtype=np.float32) for l, n in zip(lo, shp)]
    cg = np.stack(np.meshgrid(*[l + h * (np.arange(n // B, dtype=np.float32) + 0.5) * B for l, n in zip(lo, shp)], indexing='ij'), -1)
    cd = f(cg.reshape(-1, 3)).reshape(cg.shape[:3])
    vol = np.repeat(np.repeat(np.repeat(cd, B, 0), B, 1), B, 2).astype(np.float32)
    hit = np.argwhere(np.abs(cd) < h * B * 1.5)
    off = np.stack(np.meshgrid(*[np.arange(B)] * 3, indexing='ij'), -1).reshape(-1, 3)
    for i in range(0, len(hit), 400):
        ids = (hit[i:i + 400, None] * B + off).reshape(-1, 3)
        vol[tuple(ids.T)] = f(np.array(lo, np.float32) + ids.astype(np.float32) * h)
    v, tri, _, _ = marching_cubes(vol, 0.0)
    o = np.array([a[0] for a in ax]); p = (v * h + o).astype(np.float32)
    # normals from the field gradient
    e = 0.0016
    nr = np.stack([f(p + d) - f(p - d) for d in np.eye(3, dtype=np.float32) * e], -1)
    nr /= np.linalg.norm(nr, axis=1, keepdims=True) + 1e-9
    np.savez(f'{out}/{name}.npz', p=p, t=tri.astype(np.int32), n=nr.astype(np.float32))
    return f'{name}: {len(p)} v {len(tri)} t {time.time() - t0:.1f}s'
if __name__ == '__main__':
    out = sys.argv[1]; vs = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0
    names = sys.argv[3:] or list(chet.PARTS)
    os.makedirs(out, exist_ok=True)
    with ProcessPoolExecutor(3) as ex:
        for r in ex.map(run, [(n, out, vs) for n in names]): print(r, flush=True)
