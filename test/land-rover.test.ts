import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Mesh, Raycaster, Vector3 } from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { makeVehicle } from '../src/vehicle'

const rover = cars.find(c => c.id === 'rover')!

test('the 1975 short wheelbase uses a sprung hardtop and a fixed fifth tyre', () => {
  assert.equal(rover.year, 1975)
  assert.equal(isTractor(rover), false)
  const { root, axles, lamps, update } = makeVehicle(rover, {...makeTune(rover), wing:false})
  assert.ok(Math.abs(axles.rear - axles.front - 88 * .0254) < .001)
  const roof = root.getObjectByName('Limestone hardtop')!
  const rubber = root.getObjectByName('Lower trim')!
  assert.equal(roof.parent, lamps.frame)
  assert.equal(rubber.parent, lamps.frame)
  const bounds = new Box3().setFromObject(roof)
  assert.ok(bounds.max.y > 1.93 && bounds.max.y < 1.97)
  assert.ok(new Box3().setFromObject(rubber).max.z > 2)
  const tyres = root.getObjectsByProperty('name','Tire')
  assert.equal(tyres.length, 4)
  update(.1, 17, .5, true, false, true, .023)
  for (const tyre of tyres) {
    const wheel = tyre.parent!, hub = wheel.parent!
    assert.ok(Math.abs(wheel.rotation.x) > 1)
    assert.equal(hub.rotation.y < 0, hub.position.z === axles.front)
    assert.ok(Math.abs(Math.abs(hub.position.y - axles.radius) - .023) < .0001)
  }
  assert.notEqual(lamps.frame.rotation.z, 0)
})

test('the Series III light bezels, spare and bumper leave each beam and tail stop visible', () => {
  const {lamps} = makeVehicle(rover, {...makeTune(rover), kit:'turbo', spoiler:'gt'})
  const body = lamps.frame.children.filter(o => o instanceof Mesh && !o.material.transparent)
  const ray = new Raycaster()
  for (const s of [-1,1]) {
    for (const [pair,name] of [[lamps.front,'Projectors'], [lamps.rear,'Stop lamps']] as const) {
      const [x,y,z] = pair
      ray.set(new Vector3(s*x+.003,y+.004,Math.sign(z)*3), new Vector3(0,0,-Math.sign(z)))
      const hit = ray.intersectObjects(body, false)[0]
      assert.equal(hit.object.name, name)
      assert.ok(Math.abs(hit.point.z - z) < .018)
    }
    for (const x of [.508,.654]) {
      ray.set(new Vector3(s*x,lamps.exhaust[1],3),new Vector3(0,0,-1))
      assert.equal(ray.intersectObjects(body,false)[0].object.name,'Recesses')
    }
  }
})

test('High Series III keeps rolled seams and rubber seals around inset glass in the existing batches',t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  function build(shader:'high'|'medium') {
    activateGraphics({quality:'high',graphics:{shader}})
    return makeVehicle(rover,{...makeTune(rover),wing:false}).lamps.frame
  }
  const frame=build('high')
  const names=(body:typeof frame)=>body.children.filter(node=>node instanceof Mesh).map(node=>node.name).sort()
  assert.deepEqual(names(frame),names(build('medium')))
  const panels=frame.children.filter((o):o is Mesh=>o instanceof Mesh && !o.material.transparent)
  const rear=(x:number,y:number)=>new Raycaster(new Vector3(x,y,3),new Vector3(0,0,-1)).intersectObjects(panels,false)[0]
  for(const side of [-1,1]) {
    const pane=rear(side*.624,1.496)
    const seal=rear(side*.735,1.496)
    assert.equal(pane.object.name,'Privacy glass')
    assert.equal(seal.object.name,'Lower trim')
    assert.ok(seal.point.z>pane.point.z)
    assert.equal(rear(side*.74,1.703).object.name,'Limestone hardtop')
  }
  const crown=rear(0,1.941), edge=rear(0,1.878)
  assert.equal(crown.object.name,'Limestone hardtop')
  assert.equal(edge.object.name,'Limestone hardtop')
  assert.ok(edge.point.z-crown.point.z>.02)
})
