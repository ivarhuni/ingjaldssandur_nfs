"""A tarpaulin let fall over the big tractor by the door, in Blender's own cloth.

blender -b -P cloth.py -- <out.npz>
"""
import os
import sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import room
from shapes import join, box

out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def solid(name, meshes):
    m = join([q.copy() for q in meshes])
    data = bpy.data.meshes.new(name)
    data.from_pydata([(x, -z, y) for x, y, z in m.p], [], [tuple(int(i) for i in t) for t in m.tri])
    o = bpy.data.objects.new(name, data)
    scene.collection.objects.link(o)
    return o


tractor = room.tractor_shape()
body = solid('tractor', tractor + [box(1.0, .06, 1.2, .02).move(0, 2.02, -.62), box(.05, .9, .05).move(-.48, 1.6, -1.15), box(.05, .9, .05).move(.48, 1.6, -1.15), box(.05, .9, .05).move(-.48, 1.6, -.05), box(.05, .9, .05).move(.48, 1.6, -.05)])
floor = solid('floor', [box(9, .1, 9, .01).move(0, -.05, 0)])
for o, thick in ((body, .012), (floor, .01)):
    o.modifiers.new('hit', 'COLLISION')
    o.collision.thickness_outer = thick
    o.collision.cloth_friction = 22
W, L, NX, NY = 4.3, 5.1, 150, 178
x, y = np.meshgrid(np.linspace(-W / 2, W / 2, NX + 1), np.linspace(-L / 2, L / 2, NY + 1), indexing='ij')
g = np.random.default_rng(5)
v = [(a, b, 2.30 + .012 * np.sin(a * 7 + b * 3) + .004 * g.random()) for a, b in zip(x.ravel(), y.ravel() - .10)]
q = np.arange(x.size).reshape(x.shape)
f = np.stack([q[:-1, :-1], q[1:, :-1], q[1:, 1:], q[:-1, 1:]], -1).reshape(-1, 4)
data = bpy.data.meshes.new('cloth')
data.from_pydata(v, [], [tuple(int(i) for i in t) for t in f])
cloth = bpy.data.objects.new('cloth', data)
scene.collection.objects.link(cloth)
c = cloth.modifiers.new('cloth', 'CLOTH')
s = c.settings
s.quality = 9
s.mass = .42
s.tension_stiffness = s.compression_stiffness = 26
s.shear_stiffness = 9
s.bending_stiffness = 1.4
s.air_damping = 1.6
c.collision_settings.distance_min = .008
c.collision_settings.collision_quality = 4
c.collision_settings.use_self_collision = True
c.collision_settings.self_distance_min = .008
scene.frame_start, scene.frame_end = 1, 130
c.point_cache.frame_start, c.point_cache.frame_end = 1, 130
for frame in range(1, 131):
    scene.frame_set(frame)
    if frame % 30 == 0:
        print('frame', frame, flush=True)
deps = bpy.context.evaluated_depsgraph_get()
done = cloth.evaluated_get(deps).to_mesh()
p = np.array([w.co[:] for w in done.vertices])
np.savez(out, p=np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1).reshape(NX + 1, NY + 1, 3), W=W, L=L)
print('cloth', p.min(0), p.max(0))
