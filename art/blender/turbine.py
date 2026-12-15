"""Build the Turbine 5 insert and bake one sector into the game's metal pass.

Run in the checkout with Blender 5.2 LTS (replace blender with the binary path).
    blender -b --factory-startup --python-exit-code 1 -P art/blender/turbine.py
Append -- --save-blend .studio/blender-rims/turbine.blend for an editable scene.
To rebake hand edits on the Turbine blade cage, replace --factory-startup with
the .blend path. The array, barrel and hub in the scene are preview helpers.
"""
import argparse
import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Vector

ROOT = Path(__file__).resolve().parents[2]
COUNT = 5
RADIUS, HALF_WIDTH = .353, .1285
# Each row controls a loop on the blade. The radii and centre angles shape
# the sweep. The leading and trailing stations bank the face towards the lip.
# radius, centre degrees, half arc, leading edge, trailing edge, underside
STATIONS = (
    (.166, -7, 22, .738, .687, .524),
    (.285, -20, 16, .923, .783, .565),
    (.438, -12, 15, 1.012, .849, .621),
    (.586, 10, 16, .998, .893, .694),
    (.704, 36, 17, .926, .912, .770),
)
NAME = 'Turbine blade'
MATERIALS = [
    ('Glacier steel', (.32, .44, .55), .27),
    ('Diamond cut', (.89, .96, 1.0), .17),
    ('Oxide', (.029, .045, .073), .37),
]


def build():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    metals = []
    for name, rgb, roughness in MATERIALS:
        material = bpy.data.materials.new(name)
        material.diffuse_color = (*rgb, 1)
        material.roughness = roughness
        material.metallic = .68
        metals.append(material)

    vertices, quads = [], []
    for row, (r, angle, half, lead, tail, floor) in enumerate(STATIONS):
        for t, depth in [(-1.12, floor+.062), (-.47, lead), (.47, tail), (1.02, floor)]:
            theta = math.radians(angle + half*t)
            vertices.append((depth * HALF_WIDTH, r*RADIUS*math.cos(theta), r*RADIUS*math.sin(theta)))
        if row:
            # Leave the back hollow, like a pocket-milled casting. The turned
            # lip, hub, rotor and barrel enclose the inboard view in game.
            for col in range(3):
                a = 4*(row-1) + col
                b = a + 1
                quads.append((a,a+4,b+4,b))
    mesh = bpy.data.meshes.new('Canted forging cage')
    mesh.from_pydata(vertices, [], quads)
    for metal in metals:
        mesh.materials.append(metal)
    for face in mesh.polygons:
        face.material_index = (1,0,2)[face.index % 3]
        face.use_smooth = True
    # Two radii of machined edge emerge after subdivision. The raised cutting
    # edge is harder than the folded return on the back of the spoke.
    crease = mesh.attributes.new('crease_edge', 'FLOAT', 'EDGE')
    for edge in mesh.edges:
        a, b = edge.vertices
        if a % 4 == b % 4:
            crease.data[edge.index].value = (.64, .48, .36, .53)[a % 4]
    blade = bpy.data.objects.new(NAME, mesh)
    scene.collection.objects.link(blade)
    surface = blade.modifiers.new('Forge', 'SUBSURF')
    surface.levels = 1
    surface.render_levels = 3
    surface.boundary_smooth = 'PRESERVE_CORNERS'
    repeat = bpy.data.objects.new('Five divisions', None)
    repeat.empty_display_size = .025
    repeat.rotation_euler.x = math.tau/COUNT
    scene.collection.objects.link(repeat)
    ring = blade.modifiers.new('Radial copies', 'ARRAY')
    ring.use_relative_offset = False
    ring.use_object_offset = True
    ring.offset_object = repeat
    ring.count = COUNT

    # A shallow hub and turned lips let artists check seating in Blender.
    # The game supplies the real barrel, cap, rotor and car-specific lugs.
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=.207*RADIUS,
        depth=.275*HALF_WIDTH, location=(.638*HALF_WIDTH,0,0), rotation=(0,math.pi/2,0))
    hub = bpy.context.object
    hub.name = 'Hub fit'
    hub.data.materials.append(metals[2])
    for radius, depth, thickness, metal in [(.70,.864,.033,0), (.73,.941,.023,1), (.184,.770,.012,1)]:
        bpy.ops.mesh.primitive_torus_add(major_segments=96, minor_segments=12, major_radius=radius*RADIUS,
            minor_radius=thickness*RADIUS, location=(depth*HALF_WIDTH,0,0), rotation=(0,math.pi/2,0))
        ring = bpy.context.object
        ring.name = 'Turned reference lip'
        ring.data.materials.append(metals[metal])
        for f in ring.data.polygons:
            f.use_smooth = True
    bpy.ops.object.select_all(action='DESELECT')
    blade.select_set(True)
    bpy.context.view_layer.objects.active = blade
    return blade


def export(blade, destination):
    # Evaluate the actual Blender subdivision. One copy carries the cage's
    # material boundaries. Repeating the sector in the game saves four copies.
    array = blade.modifiers['Radial copies']
    assert array.count == COUNT
    array.show_viewport = False
    graph = bpy.context.evaluated_depsgraph_get()
    evaluated = blade.evaluated_get(graph)
    mesh = evaluated.to_mesh()
    vertices, indices, lookup = [], [], {}
    for face in mesh.polygons:
        assert len(face.vertices) == 4
        for vid in face.vertices:
            key = (vid, face.material_index)
            if key not in lookup:
                x, y, z = mesh.vertices[vid].co
                # Machine the tip to the turned seat after smoothing. The
                # centre of a wide arc otherwise shrinks clear of the lip.
                r = math.hypot(y,z)/RADIUS
                if r > .665:
                    y, z = y*.706/r, z*.706/r
                v = [round(n * 10000) for n in (x/HALF_WIDTH, y/RADIUS, z/RADIUS)]
                assert .41 < x/HALF_WIDTH <= 1
                assert .13 < math.hypot(y,z)/RADIUS < .724
                lookup[key] = len(vertices)
                vertices.append([*v, face.material_index])
            indices.append(lookup[key])
    print(f'{len(mesh.vertices)} Blender vertices, {len(vertices)} after material splits, '
          f'{len(mesh.polygons)*COUNT*2} triangles per wheel')
    assert 0 < len(mesh.polygons) <= 48
    evaluated.to_mesh_clear()
    array.show_viewport = True
    # Fit the swept face angle as a quadratic of radius. At high speed the
    # exposure uses the measured bend after individual vanes cease to resolve.
    face = [(math.hypot(y,z)/10000, math.atan2(z,y)) for _,y,z,m in vertices if m == 0]
    lhs = Matrix([[sum(r**(i+j) for r,a in face) for j in range(3)] for i in range(3)])
    rhs = Vector([sum(a*r**i for r,a in face) for i in range(3)])
    bend = [round(k, 4) for k in lhs.inverted() @ rhs]
    assert bend[2] > 1, 'A turbine needs a swept tip for the curved exposure'
    def lines(values, width):
        return '\n'.join('  '+','.join(map(str,values[i:i+width]))+',' for i in range(0,len(values),width))
    text = '// Generated from art/blender/turbine.py. One sector in ten-thousandths of\n'
    text += '// wheel half-width and radius, followed by the finish index at each point.\n'
    text += f'export const turbineCount = {COUNT}\n'
    text += f'export const turbineSweep = {bend}\n'
    text += 'export const turbinePoints = [\n' + lines(sum(vertices, []),16) + '\n]\n'
    text += 'export const turbineQuads = [\n' + lines(indices,24) + '\n]\n'
    destination.write_text(text)


args = argparse.ArgumentParser()
args.add_argument('--save-blend', type=Path)
args.add_argument('--output', type=Path, default=ROOT/'src'/'turbine.ts')
options = args.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
source = bpy.data.objects.get(NAME)
if source is None:
    if bpy.data.filepath:
        raise ValueError('Choose a generated Turbine scene or use --factory-startup')
    source = build()
export(source, options.output)
if options.save_blend:
    bpy.ops.wm.save_as_mainfile(filepath=str(options.save_blend.resolve()), compress=True)
