"""Puts a machine together, bakes the light into it and writes public/cars/<name>.car.

    blender -b --factory-startup -P machine.py -- massey public/cars/massey.car [--quick] [--one]

--quick bakes few samples, --one writes only the close copy: both for looking.
The file is the one of the road cars (art/blender/fleet/bake.py), read by src/coachwork.ts.
"""
import os, sys, time, json, importlib
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'fleet')]
import kit
from kit import Mesh, join
import bake as fleet

# Every bare, painted, plated or rubber thing in one draw. The number picks its colour in src/machine-finish.ts.
TONES = ['iron', 'cast', 'steel', 'zinc', 'chrome', 'black', 'rubber', 'vinyl', 'brass', 'copper', 'alloy', 'silver', 'rust', 'blued',
         'cream', 'accent', 'dark', 'glossy', 'galvanised', 'scarlet', 'leather', 'gauge', 'white', 'yellow', 'crackle', 'polished', 'carbon', 'gold']
# These keep a draw of their own. All but the first are printed or lit.
OWN = ['enamel', 'paint', 'rim', 'guard', 'decal', 'light', 'tail', 'amber', 'lens', 'glass']
CLEAR = {'lens', 'glass'}
CHECK = '--check' in sys.argv
# Nobody misses these from fifty metres.
SMALL = {'catch', 'louvre', 'hinge', 'seam', 'belt', 'pulleys', 'fuel line', 'hook', 'pedal', 'fuel cap', 'clock', 'knob', 'lever boot', 'dynamo', 'starter',
         'cable', 'dipstick', 'leak pipe', 'filter', 'filter head', 'injector', 'fuel hose', 'pump', 'pump lever', 'oil filter head', 'core plug', 'breather',
         'lamp stay', 'lamp wire', 'reflector', 'chain', 'coupling', 'rocker', 'battery', 'tool box', 'piping', 'gasket', 'marker', 'handle', 'gussets',
         'lead', 'cover letters', 'cover breather', 'magneto', 'fuel pump', 'zoomie weld', 'zoomie brace', 'throttle rod', 'fuel rail', 'blower bolts', 'blower slot', 'strap', 'lamp guard',
         'winch hook', 'rivets', 'pane bead', 'wiper', 'splitter stay', 'pod fin', 'lamp cage', 'scoop mesh', 'shield holes', 'lake stay', 'butterfly', 'front shaft', 'aerial', 'diffuser stay',
         'wing foot', 'flap hinge', 'pipe flange', 'pto', 'radius rod', 'seat spring', 'seat arm', 'steering box', 'drop arm', 'grille stays', 'mirror arm'}


class Machine:
    """Parts by name. side parts are drawn once and mirrored; option names a kit, as on the road cars."""

    def __init__(s):
        s.parts = []
        # Set while building what sits on the engine and shakes with it.
        s.rocks = False

    def add(s, label, mat, m, side=False, option='', live=''):
        """live: moves on its own in the game, so it stays a part by itself."""
        if m is None or not len(m.F) or kit.LEVEL == 2 and label in SMALL:
            return
        assert mat in TONES or mat in OWN, mat
        assert np.isfinite(m.P).all() and np.isfinite(m.N).all(), label
        same = (m.F[:, 0] == m.F[:, 1]) | (m.F[:, 1] == m.F[:, 2]) | (m.F[:, 2] == m.F[:, 0])
        if CHECK:
            g = np.cross(m.P[m.F[:, 1]] - m.P[m.F[:, 0]], m.P[m.F[:, 2]] - m.P[m.F[:, 0]])
            n = m.N[m.F].mean(1)
            wrong = ((g * n).sum(1) < -1e-12).mean()
            vol = (m.P[m.F[:, 0]] * np.cross(m.P[m.F[:, 1]], m.P[m.F[:, 2]])).sum() / 6
            odd = np.abs(np.linalg.norm(m.N, axis=1) - 1).max()
            if wrong > .02 or odd > .01 or m.F.max() >= len(m.P) or same.any() or vol < 0:
                print('%-16s %6d faces: %4.1f%% wound against their normals, %d folded, normals off by %.3f, volume %.6f' % (label, len(m.F), wrong * 100, same.sum(), odd, vol))
        if same.any():
            m.F = m.F[~same]
        s.parts.append(dict(label=label, mat=mat, m=m, side=side, rocks=s.rocks and not live, option=(option + ('~' + live if live else ''))))


def shine(parts, samples, ground=True, distance=.45):
    """How much of the sky every corner sees."""
    import bpy
    sc = bpy.context.scene
    for o in list(sc.collection.objects):
        bpy.data.objects.remove(o)
    P, N, F, span, at = [], [], [], [], 0
    turned = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)
    for p in parts:
        m = p['m']
        if p['mat'] in CLEAR or p.get('ghost') == 'air':
            m.ao = np.ones(len(m.P))
            continue
        q, n = turned(m.P), turned(m.N)
        span.append((p, at, len(q)))
        P.append(q); N.append(n); F.append(m.F + at); at += len(q)
        if p['side']:
            P.append(q * [-1, 1, 1]); N.append(n * [-1, 1, 1]); F.append(m.F[:, ::-1] + at); at += len(q)
    P, N, F = np.vstack(P), np.vstack(N), np.vstack(F)

    def put(name, P, N, F):
        # A face that folds onto itself upsets Blender.
        F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0])]
        F = F[np.unique(np.sort(F, 1), axis=0, return_index=True)[1]]
        me = bpy.data.meshes.new(name)
        me.from_pydata(P.tolist(), [], F.tolist())
        me.validate(clean_customdata=False)
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        me.normals_split_custom_set_from_vertices(N.tolist())
        ob = bpy.data.objects.new(name, me)
        sc.collection.objects.link(ob)
        return ob
    ob = put('machine', P, N, F)
    if ground:
        put('ground', np.array([[-9, -9, 0], [9, -9, 0], [9, 9, 0], [-9, 9, 0.]]), np.tile([0, 0, 1.], (4, 1)), np.array([[0, 1, 2], [0, 2, 3]]))
    me = ob.data
    attr = me.color_attributes.new('light', 'FLOAT_COLOR', 'POINT')
    me.color_attributes.active_color = attr
    me.materials.append(bpy.data.materials.new('m'))
    sc.render.engine = 'CYCLES'
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = d.type == 'METAL'
        sc.cycles.device = 'GPU'
    except Exception as err:
        print('cpu', err)
    sc.cycles.samples = samples
    sc.world = sc.world or bpy.data.worlds.new('w')
    sc.world.light_settings.distance = distance
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    light = np.empty(len(me.vertices) * 4, np.float32)
    attr.data.foreach_get('color', light)
    light = light.reshape(-1, 4)[:, 0].astype(float)
    # A corner stuck inside its neighbour is black. It must not drag its whole face down.
    E = np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    for _ in range(3):
        deep = light < .035
        if not deep.any():
            break
        s, n = np.zeros(len(light)), np.zeros(len(light))
        for a, b in ((0, 1), (1, 0)):
            on = deep[E[:, a]] & ~deep[E[:, b]]
            np.add.at(s, E[on, a], light[E[on, b]])
            np.add.at(n, E[on, a], 1)
        fix = deep & (n > 0)
        light[fix] = .8 * s[fix] / n[fix]
    for p, a, n in span:
        p['m'].ao = light[a:a + n]
    return len(light)


def pack(f, parts):
    groups = {}
    for p in parts:
        mat, m = p['mat'], p['m']
        if mat in TONES:
            # Which stuff, then how worn: both in one number. Oil in the other, and two more if it shakes with the engine.
            m.uv = np.stack([TONES.index(mat) + .04 + np.clip(m.uv[:, 0], 0, 1) * .9, np.clip(m.uv[:, 1], 0, 1) + 2 * bool(p.get('rocks'))], 1)
            mat = 'works'
        # In sheets of fewer than 65536 corners, whose triangles take half the room.
        sheets = groups.setdefault((mat, not p['side'], p['option']), [[]])
        if sum(len(q.P) for q in sheets[-1]) + len(m.P) > 65535:
            sheets.append([])
        sheets[-1].append(m)
    out, count = [], {}
    for mat, whole, option, ms in [(*key, ms) for key, sheets in groups.items() for ms in sheets if ms]:
        m = join(ms)
        low, size = m.P.min(0), np.maximum(np.ptp(m.P, axis=0), 1e-6)
        n = len(m.P)
        e = {'finish': mat, 'whole': whole, 'index': f.put(m.F.ravel().astype('<u2' if n < 65536 else '<u4')),
             'position': {**f.put(np.round((m.P - low) / size * 65535).astype('<u2')), 'low': [round(float(v), 6) for v in low], 'size': [round(float(v), 6) for v in size]},
             'normal': f.put(fleet.octa(m.N)), 'light': f.put(np.round(np.clip(m.ao, 0, 1) * 255).astype('u1'))}
        if m.uv.min() >= 0:
            unit_ = max(1., np.ceil(m.uv.max())) / 65535
            e['uv'] = {**f.put(np.round(m.uv / unit_).astype('<u2')), 'unit': unit_}
        else:
            e['uv'] = f.put(m.uv.astype('<f4'))
        if option:
            e['kit'] = option
        out.append(e)
        count[option or 'all'] = count.get(option or 'all', 0) + len(m.F) * (1 if whole else 2)
    return out, count


# ---- a look without the game ---------------------------------------------

VIEWS = {'front': (-3.6, 2.0, -5.6, 0, 1.15, -.35, 44), 'rear': (3.4, 2.3, 6.0, 0, 1.15, .3, 42), 'side': (6.6, 1.35, -.2, 0, 1.25, -.05, 47), 'chase': (0, 3.6, 7.2, 0, 1.3, .2, 38),
         'bfront': (-1.35, 1.05, -2.35, 0, .62, -.12, 40), 'brear': (1.45, 1.15, 2.35, 0, .60, .12, 40), 'bside': (3.1, .75, 0, 0, .58, 0, 40), 'bchase': (0, 1.75, 3.6, 0, .62, 0, 34), 'engine': (-2.3, 1.75, -2.9, -.1, 1.15, -.8, 34), 'nose': (.8, 1.2, -5.2, 0, 1.0, -1.0, 34)}


def view(parts, folder, which):
    """Pictures with sun and sky on the ordinary processor: for shape and colour, not for the game's own light."""
    import bpy, re
    from mathutils import Vector
    text = open(os.path.join(HERE, '..', '..', '..', 'src', 'machine-finish.ts')).read()
    lin = lambda h: tuple((c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4) for c in (((h >> k) & 255) / 255 for k in (16, 8, 0))) + (1.,)
    stuff = {n: (lin(int(c, 16)), float(r), float(k)) for n, c, r, k in re.findall(r"(\w+): \[0x([0-9a-f]{6}), ([\d.]+), ([\d.]+),", text)}
    stuff.update(enamel=(lin(0xb8121c), .3, 0), guard=(lin(0xb8121c), .3, 0), paint=(lin(0xcd192e), .25, 0), rim=(lin(0x8d96a0), .3, .8), decal=(lin(0xe8e4d8), .5, 0), light=(lin(0xf4f2e8), .2, 0), tail=(lin(0xff2010), .3, 0),
                 amber=(lin(0xff8a1f), .3, 0), scarlet=(lin(0xb8121c), .3, 0), accent=(lin(0x1a2027), .3, 0))
    sc = bpy.context.scene
    for o in list(sc.collection.objects):
        bpy.data.objects.remove(o)
    turned = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)
    groups = {}
    for p in parts:
        o = p.get('option', '').split('~')[0]
        if o[:1] != '-' and o not in SHOWN or o[1:] in SHOWN and o[:1] == '-':
            continue
        ms = groups.setdefault(p['mat'], [])
        ms.append(p['m'])
        if p['side']:
            ms.append(p['m'].mirrored())
    for mat, ms in groups.items():
        me = bpy.data.meshes.new(mat)
        P = np.vstack([turned(m.P) for m in ms])
        at = np.cumsum([0] + [len(m.P) for m in ms[:-1]])
        me.from_pydata(P.tolist(), [], np.vstack([m.F + a for m, a in zip(ms, at)]).tolist())
        me.validate()
        me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
        me.set_sharp_from_angle(angle=.7)
        m = bpy.data.materials.new(mat)
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        c, r, k = stuff.get(mat, ((.5, .5, .5, 1), .5, 0))
        b.inputs['Base Color'].default_value, b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value = c, r, k
        if mat in CLEAR:
            b.inputs['Alpha'].default_value = .18
            b.inputs['Roughness'].default_value = .04
        if mat in ('enamel', 'guard', 'paint'):
            b.inputs['Coat Weight'].default_value = .8
        if mat in ('tail', 'light', 'amber'):
            b.inputs['Emission Color'].default_value = c
            b.inputs['Emission Strength'].default_value = .8
        me.materials.append(m)
        sc.collection.objects.link(bpy.data.objects.new(mat, me))
    me = bpy.data.meshes.new('ground')
    me.from_pydata([(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [], [(0, 1, 2, 3)])
    g = bpy.data.materials.new('ground')
    g.use_nodes = True
    g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.22, .19, .15, 1)
    me.materials.append(g)
    sc.collection.objects.link(bpy.data.objects.new('ground', me))
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle, sun.rotation_euler = 4.2, .01, (.85, .1, -.65)
    sc.collection.objects.link(sun)
    sc.world = bpy.data.worlds.new('sky')
    sc.world.use_nodes = True
    n = sc.world.node_tree
    bg = n.nodes['Background']
    grad, tex, ramp = n.nodes.new('ShaderNodeSeparateXYZ'), n.nodes.new('ShaderNodeTexCoord'), n.nodes.new('ShaderNodeValToRGB')
    n.links.new(tex.outputs['Generated'], grad.inputs[0])
    n.links.new(grad.outputs['Z'], ramp.inputs[0])
    n.links.new(ramp.outputs[0], bg.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color, e[1].position, e[1].color = .0, (.75, .82, .9, 1), .7, (.12, .28, .62, 1)
    low = e.new(.0)
    low.color = (.20, .22, .14, 1)
    e[1].position = .012
    bg.inputs[1].default_value = .85
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = 20
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = 1120, 720
    sc.render.image_settings.file_format = 'JPEG'
    sc.view_settings.view_transform = 'AgX'
    os.makedirs(folder, exist_ok=True)
    for w in which:
        nm, _, spec = w.partition(':')
        q = [float(v) for v in spec.split(',')] if spec else VIEWS[nm]
        eye, aim = Vector((q[0], -q[2], q[1])), Vector((q[3], -q[5], q[4]))
        cam.location, cam.rotation_euler = eye, (aim - eye).to_track_quat('-Z', 'Y').to_euler()
        cam.data.angle = np.radians(q[6])
        sc.render.filepath = os.path.join(folder, nm + '.jpg')
        bpy.ops.render.render(write_still=True)


SHOWN = [a.split('=')[1] for a in sys.argv if a.startswith('kit=')] + ['', 'blade', 'glazed']


def main():
    name, path = sys.argv[sys.argv.index('--') + 1:][:2]
    quick, one = '--quick' in sys.argv, '--one' in sys.argv
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    t = time.time()
    mod = importlib.import_module(name.split('-')[0])
    if '--view' in sys.argv:
        # machine.py -- massey-rod <folder> --view front rear side:ex,ey,ez,ax,ay,az,fov
        machine = mod.make(name)
        print('built %.0f s, %d triangles' % (time.time() - t, sum(len(p['m'].F) * (2 if p['side'] else 1) for p in machine.parts)))
        view(machine.parts + [dict(p, option='') for p in getattr(machine, 'ghosts', [])], path, [a for a in sys.argv[sys.argv.index('--view') + 1:] if '=' not in a and a[:2] != '--'] or ['front', 'rear', 'side'])
        print('seen %.0f s' % (time.time() - t))
        return
    if '--count' in sys.argv:
        # What costs what, in every copy, without light.
        for who in path.split(','):
            m_ = importlib.import_module(who.split('-')[0])
            for level in (0, 1, 2):
                kit.level(level)
                parts, by = m_.make(who).parts, {}
                for p in parts:
                    if p['option'].split('~')[0] in ('', '-turbo', 'blade', 'glazed'):
                        by[p['label']] = by.get(p['label'], 0) + len(p['m'].F) * (2 if p['side'] else 1)
                print(who, level, sum(by.values()), ' '.join('%s %d' % kv for kv in sorted(by.items(), key=lambda kv: -kv[1])[:34 if level < 2 else 24]))
        return
    f = fleet.File()
    f.head['copies'] = []
    copies = []
    for level in (0,) if one else (0, 1, 2):
        # What a player sees at once has to fit the budget. Castings give way first.
        begin, most = getattr(mod, 'THRIFT', 1.), getattr(mod, 'BUDGET', (285000, 88000, 16500))[level]
        thrift = begin[level] if isinstance(begin, tuple) else 1.
        for turn_ in range(5):
            kit.level(level, thrift)
            machine = mod.make(name)
            seen = sum(len(p['m'].F) * (2 if p['side'] else 1) for p in machine.parts if p['option'].split('~')[0] in ('', '-turbo', 'blade', 'glazed'))
            print('copy %d at %.2f: %d triangles' % (level, thrift, seen), flush=True)
            if seen <= most:
                break
            thrift *= max(.35, (most * .97 / seen) ** 1.6)
        build = time.time() - t
        ghosts = [dict(p, ghost=True) for p in getattr(machine, 'ghosts', [])]
        corners = shine(machine.parts + ghosts, 16 if quick else 128, getattr(machine, 'ground', True), getattr(machine, 'reach', .45))
        entries, count = pack(f, machine.parts)
        # Parts that stand on their own axle elsewhere, wheels for one, each in its own light.
        for one_ in getattr(machine, 'apart', []):
            shine(one_.parts, 16 if quick else 96, False, .06)
            entries += pack(f, one_.parts)[0]
        copies.append(entries)
        print('copy %d: %s triangles, %d corners, built %.0f s, lit %.0f s' % (level, count, corners, build, time.time() - t))
        if level == 0:
            f.head['measure'] = {'tones': TONES, **getattr(machine, 'measure', {})}
        if True:
            by = {}
            for p in machine.parts:
                by[p['label']] = by.get(p['label'], 0) + len(p['m'].F) * (2 if p['side'] else 1)
            print(' '.join('%s %d' % kv for kv in sorted(by.items(), key=lambda kv: -kv[1])[:40]))
    while len(copies) < 3:
        copies.append(copies[-1])
    f.head['copies'] = copies
    f.head['house'] = {}
    f.save(path)
    print(path, '%.2f MB' % (os.path.getsize(path) / 1e6), '%.0f s' % (time.time() - t))


if __name__ == '__main__':
    main()
