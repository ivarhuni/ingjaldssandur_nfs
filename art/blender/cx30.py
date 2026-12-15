"""Rebuild the CX-30's control surfaces and baked runtime geometry.

blender --background --factory-startup --python-exit-code 1 --python art/blender/cx30.py

Add -- --save-blend to also save an editable assembly with the street kit
as reference (requires the project's installed Node dependencies). To bake
hand edits replace --factory-startup with art/blender/cx30.blend, omitting
--save-blend. Keep the UV lattice and edit the Form keys or the trim cages.

Model in metres, Z up, nose towards positive Y. A UV lattice tracks each
control net through Blender subdivision. The bonnet and flank export as
displacements from their Basis keys so the game can retain its variable arch
cutouts, decals, hood vents and suspension clearances. The trim exports as
actual vertices. Mirror each positive-X control surface once at assembly.
"""
from pathlib import Path
from math import sin, exp, pi
import json
import sys
import bpy

ROOT = Path(__file__).resolve().parents[2]
END = 2.2025
FLOOR = .143
editing = bool(bpy.data.filepath)
if not editing:
    bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.name = 'CX-30  |  Sandur'


def collection(name):
    if editing:
        return scene.collection.children[name]
    group = bpy.data.collections.new(name)
    scene.collection.children.link(group)
    return group


nets = collection('01   Body pressings')
trim = collection('02   Fascia and tail')

materials = {}
for key, name, colour, metal, rough in [
    ('paint', 'Soul Red Crystal', (.421, .003, .018), .49, .27),
    ('carbon', 'Clear-coated carbon', (.012, .016, .021), .47, .285),
    ('rubber', 'Lower trim', (.023, .025, .035), .18, .55),
    ('black', 'Recesses', (.004, .005, .009), .08, .84),
    ('chrome', 'Polished alloy', (.50, .63, .72), .81, .19),
    ('accent', 'Ember', (1, .063, .013), .3, .26),
]:
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.diffuse_color = (*colour, 1)
    mat.roughness = rough
    mat.metallic = metal
    materials[key] = mat


def smooth(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


def belt(z):
    return (.936 + .055 * smooth((z + .825) / 2.823)
            - .119 * smooth((-.825 - z) / (END - .825))
            - .028 * smooth((z - 1.998) / (END - 1.998)))


def half_width(z, t):
    flare = exp(-min(abs(z + 1.30), abs(z - 1.36)) ** 2 * 5.7)
    tip = max(0, 1 - (END - abs(z)) / .44)
    return (.899 - .094 * (.28 * tip ** 2 + .72 * tip ** 6)
            + (.035 + .035 * sin(t * pi)) * flare
            - .028 * (1 - smooth(t / .32)) + .013 * smooth((t - .52) / .24)
            - .047 * smooth((t - .825) / .175) - .011 * exp(-((t - .64) / .065) ** 2))


def bow(end, x, t):
    a = abs(x) / .884
    recess = (.037 * smooth((t - .35) / .099) * smooth((.684 - t) / .107)
              * smooth((.451 - a) / .144)) if end > 0 else 0
    return (.245 * (a ** 6 + a ** 2 * .23) + recess - .042 * exp(-((t - .312) / .135) ** 2)
            + .058 * (smooth((t - .74) / .26) + smooth((.27 - t) / .27)))


def fascia(end, x, t, offset):
    z = end * END
    width = x * half_width(z, t)
    return width, -z - end * (offset - bow(end, width, t)), FLOOR + t * (belt(z) - FLOOR)


def surface(name, finish, rows, group, level=1):
    """An editable cage with unrelaxed UVs for addressing evaluated vertices."""
    if editing:
        obj = group.objects[name]
        obj.hide_set(False)
        obj.modifiers['Opposite side'].show_viewport = False
        return obj
    w, h = len(rows[0]), len(rows)
    vertices = [p for row in rows for p in row]
    quads = [(i, i + 1, i + w + 1, i + w) for j in range(h - 1)
             for i in range(j * w, j * w + w - 1)]
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], quads)
    data.update()
    uv = data.uv_layers.new(name='Station')
    for loop in data.loops:
        row, col = divmod(loop.vertex_index, w)
        uv.data[loop.index].uv = col / (w - 1), row / (h - 1)
    for poly in data.polygons:
        poly.use_smooth = True
    obj = bpy.data.objects.new(name, data)
    group.objects.link(obj)
    data.materials.append(materials[finish])
    if level:
        mod = obj.modifiers.new('Rolled section', 'SUBSURF')
        mod.levels = mod.render_levels = level
        mod.uv_smooth = 'NONE'
        mod.boundary_smooth = 'PRESERVE_CORNERS'
    obj['columns'] = (w - 1) * 2 ** level
    obj['rows'] = (h - 1) * 2 ** level
    obj['finish'] = finish
    return obj


def evaluate(obj):
    bpy.context.view_layer.update()
    mesh = obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).data
    c, r = obj['columns'], obj['rows']
    out = [None] * ((c + 1) * (r + 1))
    uv = mesh.uv_layers['Station'].data
    for loop in mesh.loops:
        u, v = uv[loop.index].uv
        out[round(v * r) * (c + 1) + round(u * c)] = mesh.vertices[loop.vertex_index].co.copy()
    assert None not in out
    return out


def pressing(name, datum, offsets, axis):
    obj = surface(name, 'paint', datum, nets)
    if editing:
        key = obj.data.shape_keys.key_blocks['Form']
    else:
        obj.shape_key_add(name='Datum')
        key = obj.shape_key_add(name='Form')
        for p, d in zip(key.data, (x for row in offsets for x in row), strict=True):
            p.co[axis] += .001 * d
    key.value = 0
    base = evaluate(obj)
    key.value = 1
    form = evaluate(obj)
    delta = [round((p[axis] - b[axis]) * 10000) for p, b in zip(form, base)]
    print(name, min(delta), max(delta))
    assert min(delta) < 0 < max(delta), 'Missing relief on ' + name
    return dict(cols=obj['columns'], rows=obj['rows'], delta=delta)


# Two long rolled ridges break up the reflection either side of the bonnet.
# Both disappear into the cowl and a softer leading edge above the grille.
hood_form = [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [5, 5, 4, 3, -6, -6, 11, 14, 1, 0],
    [24, 24, 22, 18, -6, -14, 0, 23, 12, 0],
    [35, 35, 33, 29, 7, -19, -9, 26, 15, 0],
    [30, 30, 27, 26, 13, -13, -10, 22, 12, 0],
    [10, 10, 9, 9, 6, -2, -5, 8, 6, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
]


def hood_datum(x, z):
    ridge = .022 * exp(-((x - .78) / .14) ** 2) * smooth((-.825 - z) / .4) * smooth((1 - x) / .15)
    turn = bow(-1, x * half_width(-END, 1), 1) * smooth((-z - END + .47) / .47)
    return x * half_width(z, 1), -z - turn, belt(z) + .046 * (1 - x ** 4) + ridge


hood_grid = [[hood_datum(i / 9, -END + j * (END - .965) / 6) for i in range(10)] for j in range(7)]
hood = pressing('Bonnet   |   centre swell and twin ridges', hood_grid, hood_form, 2)

# A long concavity under the doors reverses towards the rear haunch. The
# cross-section at both ends must stay flush with the bumpers and sill.
side_form = [
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    [0, 6, 8, 5, -7, -18, -22, -18, -11, 1, 10, 8, 0],
    [0, 11, 14, 8, -19, -34, -37, -28, -14, 7, 17, 14, 0],
    [0, 13, 17, 12, -6, -25, -33, -31, -14, 10, 21, 19, 0],
    [0, 15, 20, 14, 7, -4, -17, -26, -18, 4, 27, 22, 0],
    [0, 12, 22, 21, 12, 9, 7, -1, -7, 5, 25, 19, 0],
    [0, 10, 23, 24, 12, 8, 11, 14, 21, 24, 29, 20, 0],
    [0, 3, 14, 12, 5, 3, 5, 9, 18, 31, 35, 21, 0],
    [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
]


def side_datum(z, t):
    end = -1 if z < 0 else 1
    turn = bow(end, half_width(end * END, t), t) * smooth((abs(z) - END + .47) / .47)
    return half_width(z, t), -z + end * turn, FLOOR + t * (belt(z) - FLOOR)


flank_grid = [[side_datum((i / 6 - 1) * END, j / 8) for i in range(13)] for j in range(9)]
flank = pressing('Flank   |   waist and rear haunch', flank_grid, side_form, 0)


def strip(name, end, finish, sections, level=1):
    rows = [[fascia(end, x, t, d * .001) for x, t, d in row] for row in zip(*sections, strict=True)]
    obj = surface(name, finish, rows, trim, level)
    obj['end'] = end


# Polished wing slips below the projector. A black return separates the
# narrow blade from its body-coloured plinth all the way around the corner.
wing = [
    # x, lower edge, upper edge, offset
    (.465, .424, .461, 30),
    (.482, .461, .518, 36),
    (.499, .504, .607, 39),
    (.526, .559, .659, 41),
    (.568, .610, .672, 42),
    (.632, .632, .680, 43),
    (.744, .646, .685, 41),
    (.833, .656, .692, 38),
    (.912, .679, .698, 30),
    (.968, .701, .706, 21),
]
strip('Signature   |   polished wing', -1, 'chrome',
      [[(x, a, d - 7), (x, a + .004, d), (x, b - .003, d + 1), (x, b, d - 6)]
       for x, a, b, d in wing])
strip('Signature   |   shadow return', -1, 'black',
      [[(x, a + .007, d - 3), (x, a - .015, d - 13), (x, a - .025, -4)] for x, a, b, d in wing])

# The inner duct wall grows out of the painted cheek, curls over the opening
# and dies back into the splitter. Keep the fog strip unobstructed.
throat = [
    (.554, .089, .542, .073, 33), (.572, .147, .495, .103, 44),
    (.613, .276, .507, .286, 54), (.651, .414, .551, .432, 51),
    (.670, .471, .596, .554, 49), (.708, .502, .675, .588, 44),
    (.790, .518, .792, .603, 37), (.870, .537, .892, .606, 34),
    (.897, .547, .934, .602, 32), (.924, .535, .978, .565, 36),
    (.929, .430, .987, .425, 39), (.947, .239, .989, .258, 40),
    (.968, .125, .991, .103, 40), (.969, .081, .987, .075, 33),
]
strip('Brake duct   |   swept cheek', -1, 'paint', [
    [(x, t, d - 6), (x * .90 + a * .1, t * .9 + b * .1, d),
     (x * .60 + a * .4, t * .6 + b * .4, d * .79), (a, b, -5)]
    for x, t, a, b, d in throat])
strip('Brake duct   |   carbon reveal', -1, 'carbon', [
    [(x * 1.09 - a * .09, t * 1.09 - b * .09, 16), (x, t, d - 3),
     (x * .96 + a * .04, t * .96 + b * .04, d - 3)] for x, t, a, b, d in throat])

# Nose intake below the grille, with an inset dark throat and a rolled lip.
chin = [(0, .061, .173), (.193, .061, .171), (.347, .062, .162), (.429, .063, .143),
        (.479, .066, .123), (.518, .071, .097), (.532, .076, .081)]
strip('Chin   |   intake', -1, 'black',
      [[(x, a, 31), (x, b, 18)] for x, a, b in chin])
strip('Chin   |   lower edge', -1, 'carbon',
      [[(x, a - .019, 44), (x, a + .006, 46), (x, a + .016, 27)] for x, a, b in chin])

# The tail has a rolled body-coloured eyebrow and a thin, dark underside.
# The crease softens at the corners above the circular lamps.
eyebrow = [(0, .911, 26), (.157, .912, 30), (.321, .914, 35), (.512, .930, 44),
           (.691, .947, 50), (.804, .947, 49), (.891, .943, 40), (.96, .944, 22), (.997, .951, 4)]
strip('Hatch   |   rolled lip', 1, 'paint', [
    [(x, t, -2), (x, t + .002, d + 2), (x, t + .023, d + 4),
     (x, .992, d * .37), (x, 1.008, -7)] for x, t, d in eyebrow])
strip('Hatch   |   lamp reveal', 1, 'carbon', [
    [(x, t - .021, 0), (x, t - .012, d - 2), (x, t + .005, d + 1)] for x, t, d in eyebrow])
# Bridge the paint to the lower valance. The black reveal passes beneath
# the reflectors, then rises up the outer edge of each bumper corner.
valance = [(0, .262, 33), (.235, .265, 35), (.472, .272, 36), (.59, .286, 38),
           (.648, .293, 38), (.793, .291, 39), (.907, .305, 41),
           (.946, .327, 38), (.959, .373, 32), (.965, .41, 24), (.996, .447, 6)]
strip('Valance   |   rolled opening', 1, 'carbon', [
    [(x, t - .062, 9), (x, t - .034, d + 9), (x, t - .008, d + 11),
     (x, t + .004, d - 2), (x, t + .007, -4)] for x, t, d in valance])

# Quantize in 0.1 mm. The vertical coordinate is a fraction of the distance
# from the sill to the belt, so the same mesh fits the lifted rally bumper.
patches = []
for obj in trim.objects:
    end = obj['end']
    points = []
    # Keep the curvature along the path, decimate across the thin section.
    # Even samples are smoothed points, not the original cage vertices.
    for i, (x, y, z) in enumerate(evaluate(obj)):
        if i // (obj['columns'] + 1) % 2:
            continue
        t = (z - FLOOR) / (belt(end * END) - FLOOR)
        points.extend((round(x * 10000), round(t * 10000), round(-y * 10000)))
    patches.append(dict(name=obj.name, end=end, finish=obj['finish'], cols=obj['columns'],
                        rows=obj['rows'] // 2, xyz=points))
for obj in [*nets.objects, *trim.objects]:
    if not editing:
        obj.modifiers.new('Opposite side', 'MIRROR')

dump = lambda x: json.dumps(x, separators=(',', ':'))
output = '// Baked by art/blender/cx30.py. Edit the cages in art/blender/cx30.blend and rebake.\n'
output += 'export const hood = ' + dump(hood) + '\nexport const flank = ' + dump(flank) + '\n'
output += 'export const patches = [\n'
for p in patches:
    output += '  // ' + p.pop('name') + '\n  ' + dump(p) + ',\n'
output += '] as const\n'
(ROOT / 'src/cx30-mesh.ts').write_text(output)
print(len(patches), 'pressings,', sum(4 * p['cols'] * p['rows'] for p in patches), 'additional triangles')


def showroom():
    """Snapshot the assembled street kit behind the live, editable trim."""
    from mathutils import Vector
    import subprocess

    # This preview is for hand fitting only. The exported data above has no
    # dependency on Node or on a previous bake of the model.
    script = """
    import { makeVehicle } from './src/vehicle.ts'
    import { cars, makeTune } from './src/cars.ts'
    const car = cars.find(c => c.id === 'cx30')
    const {root} = makeVehicle(car, makeTune(car))
    root.updateMatrixWorld()
    const meshes = []
    root.traverseVisible(o => {
      if (!o.isMesh || o.material.transparent || !o.geometry.index) return
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld)
      meshes.push([o.name, o.material.color.toArray(), Array.from(g.attributes.position.array),
        Array.from(g.index.array)])
    })
    console.log(JSON.stringify(meshes))
    """
    meshes = json.loads(subprocess.check_output(
        ['node', '--import', 'tsx', '--input-type=module', '-e', script], cwd=ROOT))
    preview = bpy.data.collections.new('03   Street kit reference')
    scene.collection.children.link(preview)
    preview.hide_select = True
    finishes = {'Bodywork': 'paint', 'Clear-coated carbon': 'carbon',
                'Polished alloy': 'chrome', 'Recesses': 'black'}
    colours = {'Tire': (.016, .019, .026), 'Wheel and hub': (.28, .32, .36),
               'Lettering': (.16, .21, .32), 'Stop lamps': (.8, .003, .008)}
    for name, colour, xyz, indices in meshes:
        # The trim is the last addition to each finish in makeVehicle.
        # Leave those objects out of this reference to avoid coplanar faces.
        for patch in patches:
            if patch['finish'] == finishes.get(name):
                del xyz[-2 * len(patch['xyz']):]
                del indices[-12 * patch['cols'] * patch['rows']:]
        data = bpy.data.meshes.new(name)
        vertices = [(x, -z, y) for x, y, z in zip(*[iter(xyz)] * 3)]
        data.from_pydata(vertices, [], list(zip(*[iter(indices)] * 3)))
        data.update()
        for poly in data.polygons:
            poly.use_smooth = True
        obj = bpy.data.objects.new(name, data)
        preview.objects.link(obj)
        mat = materials.get(finishes.get(name)) or bpy.data.materials.get(name)
        if not mat:
            mat = bpy.data.materials.new(name)
            mat.diffuse_color = (*colours.get(name, colour), 1)
        data.materials.append(mat)

    # The evaluated wrap already has the relief baked into its vertices.
    # Unhide the control nets to edit their Form keys.
    for obj in nets.objects:
        obj.hide_set(True)
        obj.hide_render = True
    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.11, .14, .18)
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_cavity = True
    camera = bpy.data.objects.new('Studio view', bpy.data.cameras.new('Studio view'))
    preview.objects.link(camera)
    camera.location = (4.7, 6.1, 3.1)
    camera.data.lens = 48
    camera.rotation_euler = (Vector((0, 0, .71)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = camera
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.color_type = 'MATERIAL'
            view.shading.show_cavity = True
            view.region_3d.view_location = (0, 0, .75)
            view.region_3d.view_distance = 7.8
            view.region_3d.view_rotation = Vector((-4.6, -5.4, -2.3)).to_track_quat('-Z', 'Y')


if '--save-blend' in sys.argv:
    assert not editing, 'Use --factory-startup when generating a fresh preview'
    showroom()
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT / 'art/blender/cx30.blend'), compress=True)
