"""Look at a car: blender -b --factory-startup -P view.py -- in.npz out-prefix zebra|clay|beauty side,front,rear"""
import bpy, sys, math, warnings, numpy as np
warnings.filterwarnings('ignore')
from mathutils import Vector
src, out, look, views = sys.argv[sys.argv.index('--') + 1:][:4]
extra = sys.argv[sys.argv.index('--') + 5:]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
data = np.load(src)
paints = {
    'paint': ((.36, .004, .012), .75, .28, 1.), 'glass': ((.012, .018, .022), 0, .05, 0), 'black': ((.004, .004, .005), 0, .6, 0),
    'trim': ((.016, .017, .019), 0, .55, 0), 'gloss': ((.005, .005, .006), 0, .08, 0), 'chrome': ((.72, .74, .76), 1, .07, 0),
    'dark': ((.09, .095, .105), 1, .25, 0), 'carbon': ((.02, .021, .024), .3, .2, 1.), 'accent': ((1, .06, .012), 0, .3, 0),
    'lens': ((.95, .95, .97), 0, .0, 0), 'lens-dark': ((.02, .025, .03), 0, .02, 1.), 'red': ((.75, .012, .012), 0, .0, 0), 'orange': ((1, .30, .01), 0, .0, 0), 'print': ((.8, .8, .8), 0, .3, 1.), 'light': ((1, 1, 1), 0, .3, 0), 'lamp-red': ((1, .02, .01), 0, .3, 0),
    'amber': ((1, .3, .01), 0, .2, 0), 'tyre': ((.012, .012, .013), 0, .8, 0), 'alloy': ((.5, .52, .55), 1, .25, 0), 'white': ((.8, .8, .8), 0, .3, 0)}

def whole(F):
    """Blender's normals crash on a face folded onto itself, and on the same face twice."""
    S = np.sort(F, 1)
    fine = (np.diff(S) > 0).all(1)
    F, S = F[fine], S[fine]
    return F[np.sort(np.unique(S, axis=0, return_index=True)[1])]

def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    n.clear()
    o = n.new('ShaderNodeOutputMaterial')
    if look == 'zebra':
        t = n.new('ShaderNodeTexCoord'); s = n.new('ShaderNodeSeparateXYZ'); a = n.new('ShaderNodeMath'); b = n.new('ShaderNodeMath'); c = n.new('ShaderNodeMath')
        e = n.new('ShaderNodeEmission')
        l.new(t.outputs['Reflection'], s.inputs[0])
        a.operation = 'MULTIPLY'; a.inputs[1].default_value = 26
        b.operation = 'SINE'; c.operation = 'GREATER_THAN'; c.inputs[1].default_value = 0
        l.new(s.outputs['Z'], a.inputs[0]); l.new(a.outputs[0], b.inputs[0]); l.new(b.outputs[0], c.inputs[0]); l.new(c.outputs[0], e.inputs['Strength'])
        l.new(e.outputs[0], o.inputs[0])
        return m
    if name in ('lens', 'red', 'orange') and look == 'beauty':
        a, b, f, x = n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeBsdfGlossy'), n.new('ShaderNodeFresnel'), n.new('ShaderNodeMixShader')
        a.inputs[0].default_value = (1, 1, 1, 1) if name == 'lens' else (1, .32, .01, 1) if name == 'orange' else (.62, .012, .012, 1)
        b.inputs['Roughness'].default_value = 0
        f.inputs[0].default_value = 1.5
        l.new(f.outputs[0], x.inputs[0]); l.new(a.outputs[0], x.inputs[1]); l.new(b.outputs[0], x.inputs[2]); l.new(x.outputs[0], o.inputs[0])
        return m
    p = n.new('ShaderNodeBsdfPrincipled')
    col, metal, rough, coat = paints.get(name, paints['trim'])
    if look == 'clay':
        col, metal, rough, coat = (.32, .33, .35), 0, .35, .6
    p.inputs['Base Color'].default_value = (*col, 1)
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    p.inputs['Coat Weight'].default_value = coat
    p.inputs['Coat Roughness'].default_value = .02
    if name in ('light', 'lamp-red', 'amber') and look == 'beauty':
        p.inputs['Emission Color'].default_value = (*col, 1)
        p.inputs['Emission Strength'].default_value = 4 if name == 'light' else 1.5
    l.new(p.outputs[0], o.inputs[0])
    return m

mats = {}
for key in data.files:
    i, label, mat, kind = key.split('|')
    mat = {'side': 'paint', 'top': 'paint', 'decal': 'white', 'stop': 'lamp-red'}.get(mat, mat)
    if kind != 'P':
        continue
    base = key[:-1]
    P, N, F = data[base + 'P'], data[base + 'N'], data[base + 'F']
    # Game axes (x right, y up, -z ahead) to Blender (x right, y ahead, z up).
    for side in ((1, -1) if 'whole' not in label else (1,)):
        Q = np.stack([P[:, 0] * side, -P[:, 2], P[:, 1]], 1)
        M = np.stack([N[:, 0] * side, -N[:, 2], N[:, 1]], 1)
        T = whole(F if side > 0 else F[:, ::-1])
        me = bpy.data.meshes.new(label)
        me.from_pydata(Q.tolist(), [], T.tolist())
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        if mat not in mats:
            mats[mat] = material(mat)
        me.materials.append(mats[mat])
        me.normals_split_custom_set_from_vertices(M.tolist())
        sc.collection.objects.link(bpy.data.objects.new(label, me))

w = bpy.data.worlds.new('w'); sc.world = w
w.use_nodes = True
n, l = w.node_tree.nodes, w.node_tree.links
if look == 'zebra':
    n['Background'].inputs[0].default_value = (.35, .4, .45, 1)
else:
    t = n.new('ShaderNodeTexCoord'); s = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeValToRGB'); l.new(t.outputs['Generated'], s.inputs[0]); l.new(s.outputs['Z'], r.inputs[0])
    e = r.color_ramp.elements
    e[0].position, e[0].color = .0, (.05, .045, .04, 1); e[1].position, e[1].color = 1., (.25, .42, .75, 1)
    for p, c in ((.498, (.09, .08, .07, 1)), (.51, (.95, .72, .5, 1)), (.56, (.95, .85, .75, 1)), (.68, (.55, .68, .9, 1))):
        x = e.new(p); x.color = c
    m = n.new('ShaderNodeMath'); m.operation = 'MULTIPLY_ADD'; m.inputs[1].default_value = .5; m.inputs[2].default_value = .5
    l.new(s.outputs['Z'], m.inputs[0]); l.new(m.outputs[0], r.inputs[0])
    l.new(r.outputs[0], n['Background'].inputs[0])
    sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 2.5; sun.angle = .03; so = bpy.data.objects.new('sun', sun); so.rotation_euler = (math.radians(52), 0, math.radians(-38)); sc.collection.objects.link(so)
    g = bpy.data.meshes.new('ground'); g.from_pydata([(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [], [(0, 1, 2, 3)])
    gm = bpy.data.materials.new('ground'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.09, .085, .08, 1); gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .7
    g.materials.append(gm); sc.collection.objects.link(bpy.data.objects.new('ground', g))

cams = {  # game axes: eye, aim, fov
    'side': ((9, .95, 0), (0, .72, 0), 30), 'front': ((0, .9, -9), (0, .72, 0), 16), 'rear': ((0, 1.0, 9), (0, .75, 0), 16),
    'f34': ((4.1, 1.35, -5.4), (0, .68, -.1), 32), 'r34': ((4.2, 1.7, 5.2), (0, .74, .1), 32), 'top': ((.01, 11, 0), (0, 0, 0), 28),
    'low': ((3.0, .55, -4.6), (0, .66, -.6), 36), 'nose': ((1.5, .85, -4.2), (.25, .62, -1.6), 30), 'lamp': ((1.5, .95, -3.2), (.62, .70, -1.9), 24),
    'tailz': ((1.7, 1.1, 4.3), (.35, .72, 1.7), 30), 'door': ((3.2, 1.2, .4), (.8, .75, .0), 34), 'arch': ((2.6, .8, -2.1), (.8, .5, -1.3), 34),
    'high': ((3.2, 3.2, -4.6), (0, .8, 0), 34), 'rlamp': ((1.6, 1.05, 3.4), (.62, .78, 1.95), 24), 'garage': ((-3.58, 1.56, -4.75), (0, .76, 0), 44),
    'grip': ((2.0, 1.05, .62), (.88, .86, .30), 24), 'lampz': ((1.0, .86, -3.0), (.62, .735, -2.0), 17), 'chase': ((.5, 2.68, 6.5), (0, .75, 0), 24), 'archz': ((2.1, .95, -2.3), (.88, .72, -1.45), 20), 'belt': ((2.4, 1.35, .9), (.8, 1.05, .9), 34), 'rside': ((3.6, 1.0, 3.4), (.7, .75, 1.6), 24)}
for a in extra:
    if a.startswith('cam='):
        nm, vals = a[4:].split(':'); v = [float(x) for x in vals.split(',')]; cams[nm] = (v[:3], v[3:6], v[6])
sc.render.engine = 'CYCLES'
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = d.type == 'METAL'
    sc.cycles.device = 'GPU'
except Exception as err:
    print('cpu', err)
sc.cycles.samples = 12 if look == 'zebra' else 64
sc.cycles.use_denoising = look != 'zebra'
sc.cycles.max_bounces = 6
sc.view_settings.view_transform = 'Standard' if look == 'zebra' else 'AgX'
if look == 'beauty':
    sc.view_settings.look = 'AgX - Medium High Contrast'
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.render.image_settings.file_format = 'JPEG'; sc.render.image_settings.quality = 92
for v in views.split(','):
    eye, aim, fov = cams[v]
    c = bpy.data.cameras.new(v); o = bpy.data.objects.new(v, c); sc.collection.objects.link(o)
    E, A = Vector((eye[0], -eye[2], eye[1])), Vector((aim[0], -aim[2], aim[1]))
    o.location = E; o.rotation_euler = (A - E).to_track_quat('-Z', 'Y').to_euler(); c.angle = math.radians(fov * 1.6); c.clip_start = .05
    sc.camera = o; sc.render.filepath = out + '-' + v + '.jpg'
    bpy.ops.render.render(write_still=True)
