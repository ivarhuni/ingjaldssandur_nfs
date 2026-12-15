import assert from 'node:assert/strict'
import test from 'node:test'
import { Matrix4, Mesh, Plane, Ray, Triangle, Uniform, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { bridge } from '../src/descent'
import { road624 } from '../src/road-624'
import { fitRoadContact } from '../src/road-contact'
import { roadSurface } from '../src/road-surface'
import { tracks } from '../src/tracks'
import type { Racer, Track } from '../src/types'
import { makeVehicle } from '../src/vehicle'

// Freeze the steering and yaw measured on a run. With the wheels stopped the
// tread vertices are the actual contact surface, without the exposure sweep.
function checkPose(track: Track, id: Racer['car']['id'], distance: number, lateral: number, yaw: number, steer: number) {
  const car = cars.find(c => c.id === id)!
  const driver: Racer = { car, distance, lateral, yaw, steer, speed:0, brake:false, boost:false, finished:null }
  const vehicle = makeVehicle(car, makeTune(car))
  const { root } = vehicle
  const tyres: Mesh[] = []
  root.traverse(obj => {
    if (obj instanceof Mesh && obj.name === 'Tire') tyres.push(obj)
  })
  assert.equal(tyres.length, 4)
  const heights = () => tyres.map(tyre => tyre.parent!.parent!.position.y)
  const rest = heights()

  const frame = track.at(distance)
  const up = new Vector3().crossVectors(frame.right,frame.forward).normalize()
  root.position.copy(frame.position).addScaledVector(frame.right,lateral)
  root.position.y += .013
  root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(frame.right,up,frame.forward.clone().negate()))
  root.rotateY(-yaw)
  const twist = fitRoadContact(root,track,frame,driver)
  vehicle.update(0,0,steer,false,false,true,twist)
  root.updateMatrixWorld(true)

  // Use the rendered triangles, including the two shoulder slopes. Sampling
  // the centreline under each axle would miss the gap on the outside tyres.
  const { index, attributes: { position, uv } } = roadSurface(track,new Uniform(0),'day').geometry
  assert.ok(index)
  const nearby: Triangle[] = []
  const vertex = (i: number) => new Vector3().fromBufferAttribute(position,index.getX(i))
  for (let i = 0; i < index.count; i += 3) {
    if (Math.abs(uv.getY(index.getX(i)) - distance) > 6) continue
    nearby.push(new Triangle(vertex(i),vertex(i+1),vertex(i+2)))
  }
  const pool = root.getObjectByName('Tyre shadows and sill light')!
  const shadow = new Plane(new Vector3(0,0,1)).applyMatrix4(pool.matrixWorld)
  const ray = new Ray(new Vector3(),new Vector3(0,-1,0))
  const point = new Vector3(), hit = new Vector3()
  for (const tyre of tyres) {
    let gap = Infinity, shadowGap = Infinity
    const tread = tyre.geometry.getAttribute('position')
    for (let i = 0; i < tread.count; ++i) {
      point.fromBufferAttribute(tread,i).applyMatrix4(tyre.matrixWorld)
      if (point.y > frame.position.y + .5) continue
      ray.origin.set(point.x,frame.position.y + 4,point.z)
      for (const face of nearby) {
        if (!ray.intersectTriangle(face.a,face.b,face.c,false,hit)) continue
        if (point.y - hit.y < gap) {
          gap = point.y - hit.y
          shadowGap = -shadow.distanceToPoint(hit) / shadow.normal.y
        }
        break
      }
    }
    assert.ok(gap > -.005 && gap < .035, `${id} tyre gap ${gap} m`)
    assert.ok(shadowGap > 0 && shadowGap < .075, `${id} contact shadow gap ${shadowGap} m`)
  }
  return { root, vehicle, driver, heights, rest }
}

test('Road 624 keeps both diagonals in contact through the lower hairpin and releases wheel travel on the bridge', () => {
  for (const [id,d,x,yaw,steer] of [
    ['massey-super',3862.498,-1.652,-.06368,-.977],
    ['cx30',3862.852,-1.515,-.08842,-.310],
  ] as const) {
    const { root, vehicle, driver, heights, rest } = checkPose(road624,id,d,x,yaw,steer)
    assert.notDeepEqual(heights(),rest)
    const level = road624.at(bridge)
    const twist = fitRoadContact(root,road624,level,{ ...driver, distance:bridge, lateral:0 })
    assert.equal(twist,0)
    vehicle.update(0,0,0,false,false,true,twist)
    assert.deepEqual(heights(),rest)
  }
})

test('the CX-30 settles onto the Álfadalur shoulder without altering its pose in the centre lane', () => {
  const track = tracks.find(t => t.id === 'alfadalur')!
  const { root, driver } = checkPose(track,'cx30',1846.853,-7.2,.00052,0)
  const frame = track.at(driver.distance)
  root.position.copy(frame.position)
  root.rotation.set(.01,.23,0)
  const position = root.position.clone(), rotation = root.quaternion.clone()
  assert.equal(fitRoadContact(root,track,frame,{ ...driver, lateral:0 }),0)
  assert.ok(root.position.equals(position))
  assert.ok(root.quaternion.equals(rotation))
})
