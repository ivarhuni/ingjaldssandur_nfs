"""Bake the light that reaches every corner of a car: blender -b -P light.py -- in.npz out.npz [samples] [air]
air leaves out the ground, for what turns."""
import bpy, sys, numpy as np
src, out = sys.argv[sys.argv.index('--') + 1:][:2]
samples = int((sys.argv[sys.argv.index('--') + 3:] or ['96'])[0])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
data = np.load(src)
keys = [k[:-1] for k in data.files if k.endswith('|P')]
open_to_light = {'glass', 'lens', 'red', 'orange', 'print', 'decal'}          # these let it through, or lie flat on the paint


def whole(F):
    """Blender's normals crash on a face folded onto itself, and on the same face twice."""
    S = np.sort(F, 1)
    fine = (np.diff(S) > 0).all(1)
    F, S = F[fine], S[fine]
    return F[np.sort(np.unique(S, axis=0, return_index=True)[1])]


def add(name, P, N, F):
    me = bpy.data.meshes.new(name)
    me.from_pydata(P.tolist(), [], whole(F).tolist())
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    me.normals_split_custom_set_from_vertices(N.tolist())
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    return ob


turn = lambda P: np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
P, N, F, span, at = [], [], [], [], 0
for k in keys:
    i, label, mat, _ = k.split('|')
    p, n, f = turn(data[k + 'P']), turn(data[k + 'N']), data[k + 'F']
    flip = np.array([-1, 1, 1])
    if mat in open_to_light or label.startswith('print'):      # printed on the paint: bake.py gives it the light beneath
        continue
    span.append((k, at, len(p)))
    P.append(p); N.append(n); F.append(f + at); at += len(p)
    if 'whole' not in label:
        P.append(p * flip); N.append(n * flip); F.append(f[:, ::-1] + at); at += len(p)
car = add('car', np.vstack(P), np.vstack(N), np.vstack(F))
if 'air' not in sys.argv:
    add('ground', np.array([[-9, -9, 0], [9, -9, 0], [9, 9, 0], [-9, 9, 0.]]), np.tile([0, 0, 1.], (4, 1)), np.array([[0, 1, 2], [0, 2, 3]]))
me = car.data
attr = me.color_attributes.new('light', 'FLOAT_COLOR', 'POINT')
me.color_attributes.active_color = attr
me.materials.append(bpy.data.materials.new('m'))
sc.render.engine = 'CYCLES'
try:
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'; prefs.get_devices()
    for d in prefs.devices: d.use = d.type == 'METAL'
    sc.cycles.device = 'GPU'
except Exception as err:
    print('cpu', err)
sc.cycles.samples = samples
sc.world = bpy.data.worlds.new('w')
sc.world.light_settings.distance = .45
bpy.context.view_layer.objects.active = car
car.select_set(True)
bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
light = np.empty(len(me.vertices) * 4, np.float32)
attr.data.foreach_get('color', light)
light = light.reshape(-1, 4)[:, 0]
np.savez(out, **{k + 'A': light[a:a + n] for k, a, n in span})
print('light', len(light), 'corners, mean %.2f' % light.mean())
