import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { Mesh, MeshStandardMaterial, ShaderLib, type Group, type WebGLRenderer } from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { compounds, finishes, rims, tractorRims } from '../src/parts'
import { roadRim } from '../src/road-rims'
import { turbineCount, turbinePoints, turbineQuads, turbineSweep } from '../src/turbine'
import { makeVehicle } from '../src/vehicle'
import { makeWheel, setWheelSpeed } from '../src/wheel'

function inspect(wheel: Group, name = 'Wheel and hub') {
  assert.equal(wheel.children.length, 3)
  const mesh = wheel.getObjectByName(name)
  assert.ok(mesh instanceof Mesh && mesh.material instanceof MeshStandardMaterial)
  const shader = { ...ShaderLib.standard, uniforms: {} } as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
  mesh.material.onBeforeCompile(shader, {} as WebGLRenderer)
  const {position, color} = mesh.geometry.attributes
  const digest = (values: Float32Array) => createHash('sha256').update(values).digest('hex')
  return { position, uniforms: shader.uniforms, shape: digest(position.array), colours: digest(color.array) }
}

test('every rim, finish and tyre stays inside the stock draw and triangle budgets', () => {
  for (const broad of [true,false]) for (const rim of broad ? tractorRims : rims) {
    for (const finish of finishes) for (const tyres of compounds) {
      const wheel = makeWheel(.4,.26,'#fd2131',1,broad,broad?undefined:'front',broad?'massey':'cx30',{rim,finish,tyres})
      let triangles = 0
      assert.equal(wheel.children.length,3)
      for (const child of wheel.children) {
        assert.ok(child instanceof Mesh)
        assert.equal(child.material.transparent,false)
        assert.equal(child.geometry.groups.length,0)
        triangles += child.geometry.index.count / 3
      }
      assert.ok(triangles <= (broad ? 2400 : 2600))
    }
  }
})

test('all eight castings fit each road car without changing its hub or losing heat and rolling highlights', () => {
  for (const car of cars.filter(c => !isTractor(c))) {
    const original = roadRim(car.id)!
    const shapes = new Set<string>()
    for (const rim of rims) {
      const wheel = makeWheel(.32,.257,car.accent,1,false,'front',car.id,{rim,finish:'bronze',tyres:'standard'})
      const { shape, uniforms } = inspect(wheel)
      shapes.add(shape)
      const selected = roadRim(car.id,rim,'bronze')!
      assert.equal(selected.lugs,original.lugs)
      assert.equal(selected.style,rim === 'stock' ? original.style : rim)
      assert.deepEqual(uniforms.rimMetal.value,selected.metal)
      setWheelSpeed(wheel,41,.32,.125,true)
      assert.ok(uniforms.brakeFrame.value.w > 0 && uniforms.rimPhase.value > 0)
    }
    assert.equal(shapes.size,8)
    assert.equal(roadRim(car.id),original)
  }
})

test('the Turbine 5 forging meets its seat, clears the rotor and follows the swept highlight', () => {
  const rim = roadRim('cx30','turbine')!
  assert.equal(rim.count,turbineCount)
  assert.equal(rim.profile.w,turbineSweep[2])
  assert.equal(turbinePoints.length%4,0)
  assert.equal(turbineQuads.length%4,0)
  const radii: number[] = [], [c,b,a] = turbineSweep
  for (let i = 0; i < turbinePoints.length; i += 4) {
    const [x,y,z,finish] = turbinePoints.slice(i,i+4)
    const r = Math.hypot(y,z)/10000
    radii.push(r)
    assert.ok(x > 4100 && x <= 10000 && r < .724)
    assert.ok(finish === 0 || finish === 1 || finish === 2)
    // The sleeve covers the wider root up to r=.207.
    if (finish === 0 && r > .207) assert.ok(Math.abs(Math.atan2(z,y) - ((a*r+b)*r+c)) < .22)
  }
  assert.ok(Math.min(...radii) < .19 && Math.max(...radii) > rim.seat)
  for (let i = 0; i < turbineQuads.length; i += 4) {
    const corners = turbineQuads.slice(i,i+4)
    assert.equal(new Set(corners).size,4)
    assert.ok(corners.every(v => Number.isInteger(v) && v >= 0 && v < radii.length))
    assert.equal(new Set(corners.map(v => turbinePoints[4*v+3])).size,1)
  }
})

test('four finishes colour the moving and parked metal independently of the rubber and other cars', () => {
  for (const broad of [true,false]) {
    const paint = new Set<string>(), spin = new Set<string>(), rubber = new Set<string>()
    for (const finish of finishes) {
      const wheel = makeWheel(.4,.26,'#fd2131',1,broad,broad?undefined:'rear',broad?'massey':'cx30',
        {rim:'mesh',finish,tyres:'gravel'})
      const { colours, uniforms } = inspect(wheel)
      paint.add(colours)
      spin.add((uniforms.rimMetal ?? uniforms.wheelCoating).value.toArray().join())
      rubber.add(inspect(wheel,'Tire').colours)
    }
    assert.equal(paint.size,4)
    assert.equal(spin.size,4)
    assert.equal(rubber.size,1)
  }
})

test('slicks and gravel tyres change the contact face while preserving radius, wheel width and the ground plane', () => {
  for (const side of [-1,1] as const) for (const broad of [true,false]) {
    const profiles = new Set<string>()
    for (const tyres of compounds) {
      const wheel = makeWheel(.52,.33,'#f82210',side,broad,undefined,'massey',{rim:'stock',finish:'stock',tyres})
      const {position,shape,uniforms} = inspect(wheel,'Tire')
      profiles.add(shape)
      assert.equal(!!uniforms.treadPhase,broad && tyres !== 'slick')
      let bottom = Infinity
      for (let i = 0; i < position.count; i++) {
        assert.ok(Math.abs(position.getX(i)) <= 1)
        assert.ok(Math.hypot(position.getY(i),position.getZ(i)) <= 1.000001)
        bottom = Math.min(bottom,position.getY(i))
      }
      assert.equal(bottom,-1)
    }
    assert.equal(profiles.size,3)
  }
})

test('each red 135 receives all three physical centres on both axles and slicks disable the chevron print', () => {
  for (const car of cars.filter(isTractor)) {
    const shapes = Array.from({length:4}, () => new Set<string>())
    for (const rim of tractorRims) {
      const tyres = rim === 'rally' ? 'slick' : 'gravel'
      const model = makeVehicle(car,{...makeTune(car),rim,tyres,finish:'polished'})
      assert.equal(!!model.root.userData.slick,tyres === 'slick')
      const wheels: Group[] = []
      model.root.traverse(node => {
        if (node.name === 'Tire') wheels.push(node.parent as Group)
      })
      assert.equal(wheels.length,4)
      const hubs = wheels.map((wheel,i) => {
        const {shape,uniforms} = inspect(wheel)
        shapes[i].add(shape)
        return uniforms
      })
      model.update(.2,41,.3,true,false)
      for (const u of hubs) {
        assert.ok(u.wheelSpin.value > 0)
        if (u.brakeFrame) assert.ok(u.brakeFrame.value.w > 0)
      }
      model.resetMotion!()
      for (const u of hubs) {
        assert.equal(u.wheelSpin.value,0)
        if (u.brakeFrame) assert.equal(u.brakeFrame.value.w,0)
      }
    }
    for (const shape of shapes) assert.equal(shape.size,3)
  }
})
