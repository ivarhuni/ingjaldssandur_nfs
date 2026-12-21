import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Mesh, MeshStandardMaterial, PerspectiveCamera, Raycaster, ShaderLib, Vector3, Vector4, type WebGLRenderer } from 'three'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { makeVehicle } from '../src/vehicle'
import { cabinFor } from '../src/vehicle-finish'
import type { DriverId } from '../src/driver-roster'

test.afterEach(() => activateGraphics({ quality:'low' }))

function compile(pane: Mesh, driver?: DriverId) {
  assert.ok(pane.parent instanceof Group)
  const cabin = cabinFor.get(pane.parent)!
  cabin.driver = driver
  assert.ok(pane.material instanceof MeshStandardMaterial)
  const shader = { ...ShaderLib.standard, uniforms:{} } as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
  pane.material.onBeforeCompile(shader, {} as WebGLRenderer)
  const head = shader.uniforms.cabinDriver.value
  assert.ok(head instanceof Vector4)
  const shape = shader.uniforms.cabinHead.value
  assert.ok(shape instanceof Vector4)
  return {head,shape}
}

// The chase lens sees the cabin with the tail pane's compressed vertical
// parallax. Trace the crown through the actual curved glass and recompute
// the outside sight slope at each hit. Leave a margin for the ceramic seal.
function throughGlass(pane: Mesh, point: Vector3, eye: Vector3, id: string) {
  const direction = eye.clone().sub(point).setY(0).normalize()
  const ray = new Raycaster()
  let slope = 0
  for (let i=0;i<4;i++) {
    ray.set(point,direction.clone().setY(slope).normalize())
    const hit = ray.intersectObject(pane,false).find(hit=>hit.uv!.x>1)
    assert.ok(hit?.uv,id)
    if (i===3) return hit
    const outside = eye.clone().sub(hit.point)
    const lift = outside.y / Math.hypot(outside.x,outside.z)
    slope = lift / (1+36*Math.abs(lift))
  }
  assert.fail(id)
}

function checkProfile(pane:Mesh, driver:ReturnType<typeof compile>, belt:number, eye:Vector3, id:string) {
  const {head,shape} = driver
  const camera = new PerspectiveCamera(59,1)
  camera.position.copy(eye)
  camera.lookAt(0,.95,-4)
  camera.updateMatrixWorld()
  const hit = (x:number,y:number) => throughGlass(pane,new Vector3(head.x+x,head.y+belt+y,head.z),eye,id)
  const crown = hit(0,shape.y)
  const uv = crown.uv!
  assert.ok(uv.x>1.08 && uv.x<1.92 && uv.y>.05 && uv.y<.95,id)
  // Measure the upper half, since the headrest hides the chin. Estimate
  // horizontal scale near the centre to avoid the split Rover's two posts.
  const centre = hit(0,shape.w).point.project(camera)
  const radius = .4*(shape.x+shape.z)
  const right = hit(radius,shape.w).point.project(camera)
  const left = hit(-radius,shape.w).point.project(camera)
  const aspect = .8*(crown.point.project(camera).y-centre.y)/(right.x-left.x)
  assert.ok(aspect > .83 && aspect < 1.35,id + ' projected head aspect ' + aspect)
}

test('each road cabin seats a selected driver ahead of the left restraint, independently of car and plate', () => {
  activateGraphics({ quality:'high' })
  let checked = 0
  for (const car of cars) {
    const { frame } = makeVehicle(car,makeTune(car)).lamps
    const cabin = cabinFor.get(frame)
    if (!cabin) continue
    const pane = frame.getObjectByName('Privacy glass')
    assert.ok(pane instanceof Mesh)
    const aron = compile(pane,'aron')
    const joi = compile(pane,'joi')
    const other = compile(pane,'logi')
    const rival = compile(pane)
    assert.deepEqual([aron.head.w,joi.head.w,other.head.w,rival.head.w],[1,2,0,0],car.id)
    assert.ok(aron.head.y < joi.head.y)
    for (const {head} of [aron,joi,rival]) {
      assert.ok(head.x > -cabin.gutter + .125 && head.x < -.125,car.id)
      assert.ok(head.y > .144 && head.y + .144 < cabin.height-cabin.belt,car.id)
      assert.ok(head.z > cabin.cowl + .14 && head.z < cabin.pillar - .14,car.id)
    }
    frame.updateMatrixWorld(true)
    const tall = car.id==='rover' || car.id==='toggi'
    for (const driver of [aron,joi]) {
      checkProfile(pane,driver,cabin.belt,new Vector3(0,tall?3.55:2.68,6.55),car.id)
      checkProfile(pane,driver,cabin.belt,new Vector3(0,tall?2.96:2.09,5.78),car.id)
    }
    checked++
  }
  assert.equal(checked,10)
})
