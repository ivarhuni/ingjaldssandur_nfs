import assert from 'node:assert/strict'
import test from 'node:test'
import { InstancedMesh, LOD, Mesh, PerspectiveCamera, Raycaster, RGBAFormat, ShaderLib, Vector3,
  type MeshLambertMaterial, type WebGLRenderer } from 'three'
import { farmSector } from '../src/descent-scenery'
import { dwelling } from '../src/farm-buildings'
import { farmGrain } from '../src/farm-grain'
import { applySeason } from '../src/season'
import { FarmKit } from '../src/farm-kit'
import type { SkyLight } from '../src/sky'

function brekka(light: SkyLight) {
  const kit = new FarmKit(() => 0, light)
  dwelling(kit.world, 'brekka', 7.1, 13.6)
  const group = kit.finish()
  group.updateMatrixWorld()
  const mesh = group.getObjectByName('Brekka · white cladding, green hip and glazing')
  assert.ok(mesh instanceof Mesh)
  const { position, normal, finish, color } = mesh.geometry.attributes
  const faces = []
  for (let i = 0; i < position.count; i += 4) {
    const from = new Vector3().fromBufferAttribute(position, i)
    const to = new Vector3().fromBufferAttribute(position, i+2)
    const n = new Vector3().fromBufferAttribute(normal, i)
    assert.ok(n.length() > .999)
    const centre = from.clone().lerp(to, .5)
    faces.push({
      centre, n, from, to, type: finish.getX(i), lit: finish.getY(i), style: finish.getW(i),
      width: Math.hypot(to.x-from.x, to.z-from.z), paint: new Vector3().fromBufferAttribute(color, i),
    })
  }
  return { group, mesh, faces, panes: faces.filter(f => f.type === 2) }
}

test('Brekka has two windows per floor on each end and four per floor plus one entrance on each long wall', () => {
  const { faces, panes } = brekka('rain')
  const roof = faces.filter(f => f.type === 1)
  assert.equal(roof.length, 4)
  for (const {n, to, from} of roof) {
    assert.ok(n.y > .9)
    assert.ok(Math.abs(from.y - 5.364) < .001)
    assert.ok(Math.abs(to.y - from.y - 1.27) < .001)
  }
  assert.equal(panes.length, 26)
  for (const sign of [-1,1]) {
    const end = panes.filter(f => f.n.z*sign > .99)
    const side = panes.filter(f => f.n.x*sign > .99)
    const doors = side.filter(f => f.style === 1)
    assert.equal(end.length, 4)
    assert.equal(doors.length, 1)
    assert.ok(Math.abs(doors[0].centre.z - (sign < 0 ? 2.3 : -1.5)) < .001)
    for (const y of [1.48, 4.1]) {
      const onFloor = (f: typeof panes[number]) => !f.style && Math.abs(f.to.y-y-.55) < .001
      assert.equal(end.filter(onFloor).length, 2)
      const row = side.filter(onFloor).sort((a,b) => sign*(b.centre.z-a.centre.z))
      assert.equal(row.length, 4)
      if (sign < 0) {
        // Half-width lower sash north of its upper counterpart on the flag side.
        assert.ok(row[2].centre.z > 0 && row[2].centre.z < doors[0].centre.z)
        assert.equal(row[2].width < .6, y < 2)
        assert.ok(row[3].centre.z > doors[0].centre.z)
      } else {
        assert.ok(row[0].centre.z < 2, 'keep the broad blank corner facing the road')
        assert.ok(row[1].centre.z > doors[0].centre.z && row[2].centre.z < doors[0].centre.z)
      }
    }
  }
})

test('the Brekka surface uses one nearby draw and keeps the simple green hip at distance in every sky', () => {
  for (const light of ['day', 'sunset', 'rain', 'aurora'] as const) {
    const { group, mesh, faces } = brekka(light)
    const lod = mesh.parent
    assert.ok(lod instanceof LOD)
    // Four painted panels per opening, plus roof, glass, plinth and wet treads.
    assert.ok(mesh.geometry.index.count / 3 <= 320)
    assert.equal(group.children.filter(o => o instanceof LOD).length, 1)
    const camera = new PerspectiveCamera()
    for (const distance of [55, 210]) {
      camera.position.set(0, 3, distance)
      camera.updateMatrixWorld()
      lod.update(camera)
      assert.equal(mesh.visible, distance === 55)
    }
    const hip = group.getObjectByName('Farms · hip')
    assert.ok(hip instanceof InstancedMesh && hip.visible && hip.count === 1)
    const color = hip.instanceColor!
    assert.ok(color.getY(0) > color.getX(0) && color.getY(0) > color.getZ(0))
    const paint = new Vector3().fromBufferAttribute(color,0)
    for (const face of faces.filter(f => f.type === 1)) assert.ok(face.paint.equals(paint))
  }
})

test('all 24 sashes and both door lights sit in real cutouts in the white render', () => {
  const { mesh, panes, faces } = brekka('day')
  const walls = faces.filter(f => f.type === 4)
  const view = new Raycaster()
  for (const { n, centre, from, to } of panes) {
    const base = Math.abs(n.x) > .5 ? 7.1/2 : 13.6/2
    const wall = walls.find(f => f.n.dot(n) > .99)!
    assert.ok(Math.abs(wall.centre.dot(n) - base - .085) < .0001)
    assert.ok(Math.abs(centre.dot(n) - base - .037) < .0001)
    // Both diagonals must be clear of any opaque wall panel.
    for (const u of [.01, .99]) for (const v of [.01, .99]) {
      const point = from.clone().lerp(to, u)
      point.y = from.y + (to.y-from.y)*v
      view.set(point.addScaledVector(n, 1), n.clone().negate())
      const hit = view.intersectObject(mesh)[0]
      assert.ok(hit && Math.abs(hit.distance-1) < .0001)
    }
  }
})

test('all 24 windows survive the 624 skyline cull with the same rooms lit at night', () => {
  for (const light of ['day','aurora'] as const) {
    const { group, panes } = brekka(light)
    const sector = farmSector(group)
    sector.updateMatrixWorld(true)
    const distant = sector.children[1]
    for (const { n, centre, lit, style } of panes) {
      if (style) continue
      const ray = new Raycaster(centre.clone().addScaledVector(n,.05), n.clone().negate())
      const hit = ray.intersectObject(distant, true)[0]
      assert.ok(hit && Math.abs(hit.distance-.059) < .001)
      assert.equal(hit.object.name, light === 'aurora' && lit ? 'Distant Farms · pane' : 'Distant Farms · box')
    }
  }
})

test('the sea stair climbs east to a supported landing below the upper windows', () => {
  const { group, faces, panes } = brekka('day')
  const treads = faces.filter(f => f.type === 3 && f.n.y > .99 && f.centre.z < -6.8)
    .sort((a,b) => a.centre.x-b.centre.x)
  assert.equal(treads.length, 17)
  const boxes = group.getObjectByName('Farms · box')
  assert.ok(boxes instanceof InstancedMesh)
  for (const [i, tread] of treads.entries()) {
    assert.ok(Math.abs(tread.centre.y - (i+1)*2.65/17 - .004) < .001)
    assert.ok(Math.min(...tread.paint.toArray()) > .85, 'wet surface retains the white paint')
    assert.ok(Math.abs(tread.from.z + 6.8) < .001 && tread.to.z < -8.2)
    const inner = new Vector3(tread.centre.x, tread.centre.y+.05, -6.805)
    // The lowest risers also intersect the protruding foundation lip.
    const joint = new Raycaster(inner, new Vector3(0,-1,0)).intersectObject(boxes)
    assert.ok(joint.some(hit => Math.abs(hit.distance-.054) < .001), 'concrete reaches the structural wall')
    // A real step remains under every weather surface beyond detail range.
    for (const offset of [-.13, .13]) {
      const eye = tread.centre.clone().add(new Vector3(offset,.1,0))
      const hit = new Raycaster(eye, new Vector3(0,-1,0)).intersectObject(boxes)[0]
      assert.ok(hit && Math.abs(hit.distance-.104) < .001)
    }
    if (i > 1 && i < 16) {
      const eye = tread.centre.clone().add(new Vector3(.13,-.65,0))
      const underside = new Raycaster(eye, new Vector3(0,1,0)).intersectObject(boxes)[0]
      assert.ok(underside?.face && underside.face.normal.y < -.99)
      assert.ok(underside.point.y < tread.centre.y - .21, 'toes should be inside the diagonal slab')
      assert.ok(boxes.instanceColor!.getX(underside.instanceId!) > .85, 'painted soffit')
    }
  }
  const landing = treads.at(-1)!
  assert.ok(treads[0].centre.x < -2.7 && landing.centre.x > 2)
  const upper = panes.filter(f => f.n.z < -.99 && f.centre.y > 3)
  const cap = new Raycaster(new Vector3(landing.centre.x,5,-8.32), new Vector3(0,-1,0))
    .intersectObject(boxes)[0].point
  assert.ok(cap.y > landing.centre.y + .72)
  assert.ok(upper.every(f => f.from.y - .16 > cap.y + .14), 'clear gap below the sill and flashing')
  const lower = panes.find(f => f.n.z < -.99 && f.centre.y < 2 && f.centre.x < 0)!
  const cheek = new Raycaster(new Vector3(lower.centre.x,5,-8.32), new Vector3(0,-1,0))
    .intersectObject(boxes)[0].point
  assert.ok(cheek.y < lower.centre.y - .24, 'most of the low window stays visible')
  const props = new Raycaster(new Vector3(0,1.4,-8.25), new Vector3(1,0,0))
  assert.ok(props.intersectObject(boxes).some(hit => hit.point.x > 3))
})

test('the glass sees distant water to the north and rising terrain on both valley sides', () => {
  const { mesh } = brekka('day')
  const first = mesh.material.map
  const next = brekka('rain').mesh.material.map
  assert.notEqual(first, next)
  assert.equal(first.format, RGBAFormat)
  const { data, width, height } = first.image
  assert.equal(data, next.image.data)
  const grain = farmGrain(173)
  for (let y=0; y<height; y++) {
    for (let x=0; x<width; x++) {
      const i = y*width+x
      assert.equal(data[i*4],grain.image.data[i])
      assert.equal(data[i*4+1],data[x*4+1])
    }
  }
  const horizon = (turn: number) => data[Math.floor(turn*width)*4+1] / 255
  assert.ok(horizon(.75) < .03)
  assert.ok(horizon(.5) > .17)
  assert.ok(horizon(0) > .3)
  grain.dispose()
})

test('winter reuses the same Brekka surface and opts in to the snow shader once', () => {
  const { group, mesh } = brekka('day')
  const material = mesh.material as MeshLambertMaterial
  const key = material.customProgramCacheKey()
  applySeason(group,'day',true)
  assert.notEqual(material.customProgramCacheKey(),key)
  const first = material.customProgramCacheKey()
  applySeason(group,'day',true)
  assert.equal(material.customProgramCacheKey(),first)
  const shader = {...ShaderLib.lambert, uniforms:{}} as Parameters<MeshLambertMaterial['onBeforeCompile']>[0]
  material.onBeforeCompile(shader,{} as WebGLRenderer)
  assert.equal(shader.defines?.WINTER,1)
  assert.match(shader.fragmentShader,/float settled =/)
  assert.equal(material,mesh.material)
})
