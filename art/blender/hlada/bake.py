"""Lights the workshop with Cycles and keeps what falls on every point.

blender -b -P bake.py -- <folder> [samples] [floor samples]

Three lights are kept apart, so that the game can switch them: the evening that
comes through the door, the warm bulbs, and the cloths over the car. A fourth
and a fifth pass, with every normal leaned along u and along v, say from which
side the light comes, so that relief shows in it.
"""
import os
import sys
import time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import room
from shapes import LAYERS, SIZES, Mesh, join, upright, box
import json

args = sys.argv[sys.argv.index('--') + 1:]
folder = args[0]
samples = int(args[1]) if len(args) > 1 else 64
floor_samples = int(args[2]) if len(args) > 2 else samples
FLOOR = (1024, 1664)       # over 2 * HX and 2 * HZ
LEAN = .75
start = time.time()
say = lambda *a: print('%6.1f' % (time.time() - start), *a, flush=True)


def cloth():
    d = np.load(folder + '/cloth.npz')
    p = d['p']
    du, dv = np.gradient(p, axis=0), np.gradient(p, axis=1)
    n = np.cross(du, dv)
    n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-9)
    if n[..., 1].mean() < 0:
        n = -n
    nx, ny = p.shape[:2]
    u, v = np.meshgrid(np.linspace(0, float(d['W']), nx), np.linspace(0, float(d['L']), ny), indexing='ij')
    s = 2
    p, n, uv = p[::s, ::s], n[::s, ::s], np.stack([u, v], -1)[::s, ::s]
    q = np.arange(p.shape[0] * p.shape[1]).reshape(p.shape[:2])
    tri = np.concatenate([np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:]], -1).reshape(-1, 3), np.stack([q[:-1, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 3)])
    m = Mesh(p, n, uv, tri).paint('canvas', (.62, .68, .60), .8)
    return m


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
room.build()
spot = dict(ry=-24, x=4.75, z=-8.25)
tractor = room.tractor_shape() + [cloth()]
for m in tractor:
    m.turn(ry=spot['ry']).move(spot['x'], 0, spot['z'])
room.add('right', *tractor)

# Where a lens or a car's paint can be. What turns its back on all of it is left out.
SEEN = np.array([[x, y, z] for x in (-5.9, 5.9) for y in (.25, 3.3) for z in (-9.5, 10.5)])


def seen(m):
    a, b, c = (m.p[m.tri[:, i]] for i in range(3))
    g = np.cross(b - a, c - a)
    mid = (a + b + c) / 3
    keep = (np.linalg.norm(g, axis=1) > 2e-9) & ((((SEEN[None] - mid[:, None]) * g[:, None]).sum(2)).max(1) > 0)
    m.tri = m.tri[keep]
    m.tri = m.tri[np.unique(np.sort(m.tri, 1), axis=0, return_index=True)[1]]
    used = np.zeros(len(m.p), bool)
    used[m.tri] = True
    place = np.cumsum(used) - 1
    for k in ('p', 'n', 'uv', 'layer', 'tint', 'rough', 'metal'):
        setattr(m, k, getattr(m, k)[used])
    m.tri = place[m.tri]
    return m


order = ['door', 'left', 'right', 'back', 'roof', 'soft']
meshes, spans, first, corner = [], [], 0, 0
for place in order:
    for piece in room.parts[place]:
        # Tiles repeat, so every piece may start at the first one.
        piece.uv = piece.uv - np.floor(piece.uv.min(0))
    m = seen(upright(join(room.parts[place])))
    spans.append(dict(name=place, at=corner, n=len(m.tri) * 3))
    corner += len(m.tri) * 3
    meshes.append(m)
art = []
for name, m, place in room.pictures:
    seen(upright(m))
    m.layer[:] = 0
    art.append(dict(name=name, place=place, at=corner, n=len(m.tri) * 3, first=sum(len(q.p) for q in meshes), points=len(m.p)))
    corner += len(m.tri) * 3
    meshes.append(m)
whole = join(meshes)
say('points', len(whole.p), 'triangles', len(whole.tri))
mean = json.load(open(folder + '/mean.json'))
albedo = np.array([mean[k] for k in LAYERS])[whole.layer] * whole.tint
for a in art:
    albedo[a['first']:a['first'] + a['points']] = .4
albedo = np.clip(albedo, .01, .85)

# Where u and v run on every point, from its triangles.
p, uv, t = whole.p, whole.uv * np.array([SIZES[k] for k in LAYERS])[whole.layer], whole.tri
e1, e2 = p[t[:, 1]] - p[t[:, 0]], p[t[:, 2]] - p[t[:, 0]]
d1, d2 = uv[t[:, 1]] - uv[t[:, 0]], uv[t[:, 2]] - uv[t[:, 0]]
det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
sign = np.where(det < 0, -1, 1)[:, None]
T = (e1 * d2[:, 1:2] - e2 * d1[:, 1:2]) * sign
B = (e2 * d1[:, 0:1] - e1 * d2[:, 0:1]) * sign
tu, tv = np.zeros_like(p), np.zeros_like(p)
for k in range(3):
    np.add.at(tu, t[:, k], T)
    np.add.at(tv, t[:, k], B)
n = whole.n / np.maximum(np.linalg.norm(whole.n, axis=1, keepdims=True), 1e-9)


def flat(v):
    v = v - n * (v * n).sum(1, keepdims=True)
    long = np.linalg.norm(v, axis=1, keepdims=True)
    return np.where(long > 1e-12, v / np.maximum(long, 1e-12), 0)


tu, tv = flat(tu), flat(tv)

flip = lambda v: np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)
data = bpy.data.meshes.new('room')
data.vertices.add(len(p))
data.vertices.foreach_set('co', flip(p).astype(np.float32).ravel())
data.loops.add(len(t) * 3)
data.loops.foreach_set('vertex_index', t.astype(np.int32).ravel())
data.polygons.add(len(t))
data.polygons.foreach_set('loop_start', np.arange(0, len(t) * 3, 3, dtype=np.int32))
data.update(calc_edges=True)
data.polygons.foreach_set('use_smooth', np.ones(len(t), bool))
for name, value in (('albedo', albedo), ('light', np.zeros_like(albedo))):
    a = data.attributes.new(name, 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.c_[value, np.ones(len(p))].astype(np.float32).ravel())
o = bpy.data.objects.new('room', data)
scene.collection.objects.link(o)
data.validate()
assert len(data.vertices) == len(p) and len(data.polygons) == len(t), (len(data.polygons), len(t))


def material(name, colour_from=None, colour=(.2, .2, .2)):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    tree = m.node_tree
    tree.nodes.clear()
    d, out = tree.nodes.new('ShaderNodeBsdfDiffuse'), tree.nodes.new('ShaderNodeOutputMaterial')
    d.inputs[0].default_value = (*colour, 1)
    if colour_from:
        a = tree.nodes.new('ShaderNodeAttribute')
        a.attribute_name = colour_from
        tree.links.new(a.outputs['Color'], d.inputs[0])
    tree.links.new(d.outputs[0], out.inputs[0])
    return m


data.materials.append(material('room', 'albedo'))


def plane(name, w, h, x, y, z, colour):
    d = bpy.data.meshes.new(name)
    d.from_pydata([(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)], [], [(0, 1, 2, 3)])
    q = d.uv_layers.new(name='uv')
    for i, c in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        q.data[i].uv = c
    ob = bpy.data.objects.new(name, d)
    ob.location = (x, -z, y)
    d.materials.append(material(name, None, colour))
    scene.collection.objects.link(ob)
    return ob


floor = plane('floor', 2 * room.HX, 2 * room.HZ, 0, 0, 0, (.17, .165, .155))
yard = plane('yard', 40, 30, 0, -.03, -room.HZ - 15.05, (.22, .19, .15))
walls_out = [plane('lid', 40, 40, 0, 9, 0, (.05, .05, .05))]

# The evening: bright along the edge of the sea, dim overhead. The game gives it its colour,
# so that the sun may stay up or the northern lights come out.
world = bpy.data.worlds.new('evening')
scene.world = world
world.use_nodes = True
W, HH = 512, 256
u, v = np.meshgrid((np.arange(W) + .5) / W, (np.arange(HH) + .5) / HH)
az = -(u - .5) * 2 * np.pi          # atan2(y, x) in Blender's frame; the door looks along +y
el = (v - .5) * np.pi
off = np.abs((az - np.pi / 2 + .25 + np.pi) % (2 * np.pi) - np.pi)
up = np.clip(el / (np.pi / 2), 0, 1)[..., None]
low, mid, high = np.full(3, 1.2), np.full(3, .75), np.full(3, .34)
sky = np.where(up < .22, low + (mid - low) * (up / .22), mid + (high - mid) * np.clip((up - .22) / .5, 0, 1))
sky = sky * (1 + .7 * np.exp(-(off / .6) ** 2) * np.exp(-np.clip(el, 0, 9) / .30))[..., None]
sky = np.where(el[..., None] < 0, np.full(3, .12), sky)
im = bpy.data.images.new('sky', W, HH, float_buffer=True)
im.pixels.foreach_set(np.c_[sky.reshape(-1, 3), np.ones(W * HH)].astype(np.float32).ravel())
tree = world.node_tree
bg = next(q for q in tree.nodes if q.type == 'BACKGROUND')
env = tree.nodes.new('ShaderNodeTexEnvironment')
env.image = im
tree.links.new(env.outputs[0], bg.inputs[0])


def aim(ob, normal, upward):
    from mathutils import Matrix, Vector
    z = -Vector(flip(np.asarray(normal, float)))
    y = Vector(flip(np.asarray(upward, float)))
    x = y.cross(z).normalized()
    y = z.cross(x).normalized()
    ob.matrix_world = Matrix.Translation(ob.location) @ Matrix((x, y, z)).transposed().to_4x4()


SOFT, SKYLIGHT = 4.2, 1.15
lamps = {'door': [], 'sun': [], 'bulbs': [], 'soft': []}
for group, kind, at, more in room.lights:
    d = bpy.data.lights.new(group, {'point': 'POINT', 'spot': 'SPOT', 'area': 'AREA'}[kind])
    ob = bpy.data.objects.new(group, d)
    ob.location = flip(np.asarray(at, float))
    d.color = more['color']
    if kind == 'area':
        d.shape = 'RECTANGLE'
        d.size, d.size_y = more['w'], more['h']
        aim(ob, more['normal'], more['up'])
        radiance = (14. if more.get('bare') else SOFT) if group == 'soft' else SKYLIGHT
        d.energy = radiance * np.pi * more['w'] * more['h'] * more['power']
    else:
        d.shadow_soft_size = more['radius']
        d.energy = more['power'] * 7.
        if kind == 'spot':
            d.spot_size, d.spot_blend = 2.35, .55
            d.energy *= 1.6
    scene.collection.objects.link(ob)
    lamps[group].append(ob)
d = bpy.data.lights.new('portal', 'AREA')
d.shape = 'RECTANGLE'
d.size, d.size_y = 2 * room.DOOR, room.TOP
d.cycles.is_portal = True
portal = bpy.data.objects.new('portal', d)
portal.location = (0, room.HZ + .05, room.TOP / 2)
scene.collection.objects.link(portal)
aim(portal, (0, 0, 1), (0, 1, 0))
lamps['door'].append(portal)

# The sun, or the moon, low over the sea: one long patch of light on the floor and the wall across.
d = bpy.data.lights.new('sun', 'SUN')
d.angle, d.energy = .045, np.pi
ob = bpy.data.objects.new('sun', d)
scene.collection.objects.link(ob)
aim(ob, (-.46, -.115, 1.), (0, 1, 0))
lamps['sun'].append(ob)

scene.render.engine = 'CYCLES'
c = scene.cycles
c.device = 'CPU'
c.use_adaptive_sampling = False
c.max_bounces, c.diffuse_bounces = 7, 7
c.sample_clamp_indirect = 12
c.use_light_tree = True
c.use_denoising = False
scene.render.use_persistent_data = True
b = scene.render.bake
b.use_pass_direct = b.use_pass_indirect = True
b.use_pass_color = False
b.margin = 2


def light(*groups):
    for g, many in lamps.items():
        for ob in many:
            ob.hide_render = g not in groups
    bg.inputs[1].default_value = 1. if 'door' in groups else 0.


def lean(way, k):
    v = n + way * k
    v /= np.linalg.norm(v, axis=1, keepdims=True)
    data.normals_split_custom_set_from_vertices([tuple(q) for q in flip(v)])


def points(n_samples):
    data.color_attributes.active_color = data.color_attributes['light']
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    c.samples = n_samples
    b.target = 'VERTEX_COLORS'
    bpy.ops.object.bake(type='DIFFUSE')
    out = np.zeros(len(p) * 4, np.float32)
    data.attributes['light'].data.foreach_get('color', out)
    return out.reshape(-1, 4)[:, :3]


def ground(n_samples):
    image = bpy.data.images.new('ground', *FLOOR, float_buffer=True)
    tree = floor.data.materials[0].node_tree
    node = tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    tree.nodes.active = node
    bpy.ops.object.select_all(action='DESELECT')
    floor.select_set(True)
    bpy.context.view_layer.objects.active = floor
    c.samples = n_samples
    b.target = 'IMAGE_TEXTURES'
    bpy.ops.object.bake(type='DIFFUSE')
    out = np.zeros(FLOOR[0] * FLOOR[1] * 4, np.float32)
    image.pixels.foreach_get(out)
    tree.nodes.remove(node)
    bpy.data.images.remove(image)
    # First row is the bottom of the picture: v = 0, the camera's end of the room.
    return out.reshape(FLOOR[1], FLOOR[0], 4)[..., :3]


keep = {}
lean(tu, 0.)
for g in ('door', 'sun', 'bulbs', 'soft'):
    light(g)
    keep['point_' + g] = points(samples)
    say(g, 'points, mean', np.round(keep['point_' + g].mean(0), 4))
    keep['floor_' + g] = ground(floor_samples)
    say(g, 'floor, mean', np.round(keep['floor_' + g].mean((0, 1)), 4))
light('door', 'bulbs', 'soft')
for name, way in (('u', tu), ('v', tv)):
    lean(way, LEAN)
    keep['lean_' + name] = points(samples).mean(1)
    say('leaned along', name)
shine = []
for group, m, kind in room.glow:
    upright(m)
    shine.append((group, kind, m.p, m.n, m.uv, m.tri))
gp = np.concatenate([q[2] for q in shine])
gn = np.concatenate([q[3] for q in shine])
gt = np.concatenate([q[5] + sum(len(r[2]) for r in shine[:i]) for i, q in enumerate(shine)])
guv = np.concatenate([q[4] for q in shine])
gk = np.concatenate([np.full(len(q[2]), ['skylight', 'bulb', 'lamp', 'cloth', 'tube'].index(q[1])) for q in shine])
np.savez(folder + '/baked.npz', p=p, n=n, uv=whole.uv, tri=t, layer=whole.layer, tint=whole.tint, rough=whole.rough, metal=whole.metal,
         spans=json.dumps(spans), art=json.dumps(art), gp=gp, gn=gn, gt=gt, guv=guv, gk=gk, **keep)
say('kept')
