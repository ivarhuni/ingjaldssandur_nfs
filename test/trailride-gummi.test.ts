import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { makeTrailVehicle } from '../src/trail-vehicles'
import { TrailDrive } from '../src/trailride-drive'
import { gummiAtHome } from '../src/trailride-gummi'

const bike = cars.find(c => c.id === 'motorbike')!, ground = drivingSurface(road624)
const gas = { throttle: 1, brake: 0, steer: 0, boost: false, clutch: 0, shiftDown: false, shiftUp: false, handbrake: false, reset: false, item: false }

test('Gummi waves the six-wheeler off, stands clear of its way and lifts the jack off the rack when it is home', () => {
  const root = new Group(), play = new TrailDrive('six', bike, makeTune(bike), false, { getItem: () => null, setItem() {} })
  const six = makeTrailVehicle('six', bike, makeTune(bike), ground)
  root.add(six.root)
  const gummi = gummiAtHome({ root, ground, light: 'day', motion: true } as unknown as FieldContext, play, six.root)
  const place = () => {
    six.root.position.set(play.run.x, ground(play.run.x, play.run.z), play.run.z)
    six.root.rotation.y = -play.run.yaw
    six.setLoad(play.phase === 'outro' ? 3 : play.target)
    six.root.updateMatrixWorld(true)
  }
  place()
  gummi(0)
  const crowd = root.getObjectByName('Gummi á Ástúni')!, man = crowd.children[1]
  assert.ok(crowd.visible)
  const off = () => { const p = man.getWorldPosition(new Vector3()); return play.route.path.reduce((d, q) => Math.min(d, Math.hypot(q.x - p.x, q.z - p.z)), Infinity) }
  assert.ok(off() > 1.6, 'he stands ' + off().toFixed(1) + ' m from the way')
  play.advance()
  for (let i = 0; i < 420 * 30 && play.phase === 'drive'; i++) { play.update(1 / 30, gas); place(); gummi(1 / 30) }
  assert.equal(play.phase, 'outro')
  const jack = six.root.getObjectByName('Jack')!, on = jack.position.clone()
  assert.ok(crowd.visible)
  // He is quick about it: he has it before the blanket takes the two of them.
  for (let i = 0; i < 1.75 * 30; i++) { play.update(1 / 30, gas); place(); gummi(1 / 30) }
  assert.equal(play.phase, 'outro')
  assert.ok(jack.position.y > on.y + .15 && jack.position.z > on.z + .4, 'the jack is off the rack')
  const a = man.getWorldPosition(new Vector3()), b = jack.getWorldPosition(new Vector3())
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1.1, 'he stands ' + Math.hypot(a.x - b.x, a.z - b.z).toFixed(2) + ' m from the jack he holds')
})
