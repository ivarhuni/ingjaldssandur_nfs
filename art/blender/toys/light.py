"""The sky and the lamps that reach every corner of a building: blender -b -P light.py -- in.npz out.npz [samples]"""
import bpy, sys, numpy as np
src, out = sys.argv[sys.argv.index('--') + 1:][:2]
samples = int((sys.argv[sys.argv.index('--') + 3:] or ['96'])[0])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
data = np.load(src)
keys = list(dict.fromkeys(k[:-2] for k in data.files))
turn = lambda P: np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1)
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
white = bpy.data.materials.new('white')
result = {}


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
    me.materials.append(white)
    ob = bpy.data.objects.new(name, me)
    sc.collection.objects.link(ob)
    return ob


for k in keys:
    for ob in list(bpy.data.objects): bpy.data.objects.remove(ob)
    P, N, F, S = turn(data[k + '|P']), turn(data[k + '|N']), data[k + '|F'], data[k + '|S']
    ground, reach = data[k + '|G']
    # A lamp's own glass must not shut its light in.
    F = F[S[F[:, 0]] != 11]
    ob = add('model', P, N, F)
    if ground > -90:
        g = 60.
        add('ground', np.array([[-g, -g, ground], [g, -g, ground], [g, g, ground], [-g, g, ground]]), np.tile([0, 0, 1.], (4, 1)), np.array([[0, 1, 2], [0, 2, 3]]))
    me = ob.data
    for what, letter in (('AO', 'A'), ('DIFFUSE', 'W')):
        lamps = turn(data[k + '|L'][:, :3]) if len(data[k + '|L']) else []
        if what == 'DIFFUSE':
            if not len(lamps):
                result[k + '|W'] = np.zeros(len(P))
                continue
            for p, power in zip(lamps, data[k + '|L'][:, 3]):
                L = bpy.data.lights.new('l', 'POINT'); L.energy = 40 * power; L.shadow_soft_size = .06
                o = bpy.data.objects.new('l', L); o.location = p; sc.collection.objects.link(o)
        attr = me.color_attributes.new(letter, 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color = attr
        sc.world.light_settings.distance = reach
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active = ob
        ob.select_set(True)
        if what == 'AO':
            bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        else:
            bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT'}, target='VERTEX_COLORS')
        v = np.empty(len(me.vertices) * 4, np.float32)
        attr.data.foreach_get('color', v)
        v = v.reshape(-1, 4)[:, 0]
        result[k + '|' + letter] = v if what == 'AO' else np.clip(v / 1.6, 0, 1) ** .5
    print(k, len(P), 'corners, open %.2f' % result[k + '|A'].mean())
np.savez(out, **result)
