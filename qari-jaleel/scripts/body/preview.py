"""Quick look at the high-poly parts (mirrored) with the old head for scale. usage: preview.py mesh_dir rig.json out.png [views] [zoom cx cy cz size]"""
import sys, json, numpy as np, bpy, math
d, rig, out = sys.argv[1:4]; views = sys.argv[4] if len(sys.argv) > 4 else 'front,q,side,back'
focus = [float(x) for x in sys.argv[5:9]] if len(sys.argv) > 8 else None
import os
COL = dict(skin=(.50,.21,.08), shirt=(.05,.055,.07), trousers=(.09,.12,.18), cuffs=(.25,.28,.32), belt=(.05,.02,.01), loops=(.09,.12,.18), buckle=(.7,.4,.05), wrap=(.75,.78,.82), sole=(.03,.015,.008), straps=(.07,.03,.012), buttons=(.4,.35,.3), head=(.50,.21,.08), face=(.50,.21,.08), eye=(.8,.78,.74), brow=(.02,.015,.01), teeth=(.8,.75,.6))
if '--clay' in sys.argv: COL = {k: (.45,.43,.42) for k in COL}
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
def add(name, v, t, col):
    me = bpy.data.meshes.new(name); v = np.asarray(v); me.from_pydata(np.stack([v[:,0], -v[:,2], v[:,1]], 1).tolist(), [], np.asarray(t).tolist())
    me.polygons.foreach_set('use_smooth', [True]*len(me.polygons))
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = .75
    me.materials.append(m)
for f in sorted(os.listdir(d)):
    if not f.endswith('.npz'): continue
    n = f[:-4]; z = np.load(f'{d}/{f}'); p, t = z['p'], z['t']; c = COL.get(n, (.5,.5,.5))
    add(n, p, t, c); add(n+'_m', p*[-1,1,1], t[:, ::-1], c)
for i, o in enumerate(json.load(open(rig))['apose_mesh'] if rig != 'none' else []):
    if o['own'] != 'head': continue
    v = np.array(o['v']).reshape(-1,3); t = np.array(o['idx'] if o['idx'] else range(len(v))).reshape(-1,3)
    h = o['col']; c = COL['head'] if h == 'ffffff' else tuple((int(h[k:k+2],16)/255)**2.2 for k in (0,2,4)); add(f'h{i}', v, t, c)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 12; sc.cycles.use_denoising = False
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55,.6,.7,1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
def sun(rot, e): l = bpy.data.lights.new('s','SUN'); l.energy = e; o = bpy.data.objects.new('s', l); o.rotation_euler = rot; sc.collection.objects.link(o)
sun((math.radians(50), 0, math.radians(35)), 3.6); sun((math.radians(60), 0, math.radians(200)), 1.2)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; sc.collection.objects.link(cam); sc.camera = cam
size = focus[3] if focus else 2.45; C = focus[:3] if focus else (0, 1.13, 0)
cam.data.ortho_scale = size
sc.render.resolution_x, sc.render.resolution_y = (520, 680) if not focus else (560, 560)
ang = dict(front=0, q=38, side=90, back=180, bq=215, in_=-90, top=0)
from mathutils import Vector
ims = []
for vw in views.split(','):
    a = math.radians(ang[vw]); el = 0.0
    dirv = Vector((math.sin(a), -math.cos(a), 0.0)); c = Vector((C[0], -C[2], C[1]))
    if vw == 'top': dirv = Vector((0, -0.25, 1)).normalized()
    cam.location = c + dirv * 4; cam.rotation_euler = (-dirv).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = f'/tmp/claude-0/pv_{vw}.png'; bpy.ops.render.render(write_still=True); ims.append(sc.render.filepath)
from PIL import Image
I = [Image.open(i).convert('RGB') for i in ims]; W = sum(i.width for i in I); o = Image.new('RGB', (W, I[0].height)); x = 0
for i in I: o.paste(i, (x, 0)); x += i.width
o.save(out)
