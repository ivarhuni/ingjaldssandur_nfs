import { MathUtils, Matrix4, Vector3 } from 'three'
import { cars, isTractor, makeTune } from '../../src/cars'
import { plateNames, setPlateSeed } from '../../src/plates'
import type { Stage } from '../../src/stage'
import { tracks } from '../../src/tracks'
import type { Car } from '../../src/types'
import { makeVehicle } from '../../src/vehicle'

// The camera pivots around the rear enamel face in chassis space, not the
// vehicle's origin. Keep the name in the same reading position across cuts.
type Arc = [bearing:number, elevation:number, platePixels:number]
type Shot = [car:Car['id'], y:number, z:number, station:number, speed:number,
  fov:number, from:Arc, to:Arc, route:string, sky:'day'|'rain']
const shots: Shot[] = [
  // Start below a fender, then alternate a pull-out across the sidewalls
  // with a plunge towards the enamel. Hold each name through two beats.
  ['volvo',        .588,2.475,  30, 18,33, [ -4, 3,171], [-10, 4,663], 'saebol', 'day'],
  ['massey',      1.288,1.820,2030, 12,34, [ 10,-7,694], [ 42, 2,285], 'saebol-1', 'day'],
  ['lancer',       .477,2.201,1785, 25,41, [-35, 8,148], [ -2,-3,687], 'vonarland', 'day'],
  ['rover',        .571,1.811,2120, 21,36, [  6, 2,652], [ 41,12,144], 'villingadalur', 'day'],
  ['massey-rod',  1.128,1.820,1890, 18,39, [-42,-7,288], [-12, 3,663], 'hraun', 'rain'],
  ['cx3',          .526,2.191,1130, 24,42, [  6, 1,667], [ 38,16,369], 'astun', 'rain'],
  ['legacy01',     .508,2.411,2015, 27,37, [-31, 5,457], [ -5,-2,682], 'saebol', 'rain'],
  ['corolla',      .482,2.213,1680, 22,38, [  9,-2,622], [ 42, 3,312], 'saebol-3', 'rain'],
  ['massey-rally',1.288,1.820,2110, 22,36, [-34, 8,345], [ -7,-9,667], 'saebol-1', 'day'],
  ['legacy03',     .501,2.382,1880, 26,40, [  5, 0,664], [ 34, 9,158], 'hals', 'day'],
  ['cx30',         .537,2.256,  55, 30,34, [-34, 4,436], [  0, 3,686], 'brekka', 'day'],
]

export function plateShot(stage:Stage,index:number,seconds:number,seed=0): (progress:number,dt:number)=>void {
  const [id,y,z,station,speed,fov,from,to,route,light] = shots[index]
  const car = cars.find(c=>c.id===id)!
  const track = tracks.find(t=>t.id===route)!
  const tune = makeTune(car)
  if (id==='cx30') tune.rim='turbine'
  if (id==='massey-rod' || id==='lancer') tune.kit='turbo'
  setPlateSeed(seed)
  if (new Set(shots.map(([model])=>plateNames[model])).size!==11) {
    throw new Error('The film requires eleven different family plates')
  }
  stage['p'].winter = false
  const root = stage.field(track,light)
  const model = makeVehicle(car,tune)
  stage.prepareVehicle(model)
  const body = model.root
  const up = new Vector3(), basis = new Matrix4()
  const eye = new Vector3(), target = new Vector3()
  const scale = (isTractor(car) ? .75 : .599)*540 / Math.tan(MathUtils.degToRad(fov/2))
  root.add(body)
  stage.prepareField(root)

  return (progress,dt) => {
    const {position,right,forward} = track.at(station + progress*speed*seconds)
    up.crossVectors(right,forward).normalize()
    body.position.copy(position)
    body.position.y += .013
    body.quaternion.setFromRotationMatrix(basis.makeBasis(right,up,forward.negate()))
    model.update(dt,speed,0,false,false)
    body.localToWorld(target.set(0,y+.046,z))
    // Four wider moves establish a whole vehicle and its surroundings.
    // Spend more of each move at the close end so even a long name has
    // an uninterrupted read. Dolly in logarithmic image scale.
    const wide = Math.min(from[2],to[2])<200
    const t = wide ? from[2]<to[2] ? 1-(1-progress)**2.65 : progress**2.65
      : progress - .42*Math.sin(2*Math.PI*progress)/(2*Math.PI)
    const az = MathUtils.degToRad(MathUtils.lerp(from[0],to[0],t))
    const el = MathUtils.degToRad(MathUtils.lerp(from[1],to[1],t))
    // Compensate for foreshortening as the lens swings off the centreline.
    const pixels = wide ? from[2]*(to[2]/from[2])**t : MathUtils.lerp(from[2],to[2],t)
    const distance = scale*Math.cos(az) / pixels
    eye.setFromSphericalCoords(distance,Math.PI/2-el,az)
      .applyQuaternion(body.quaternion).add(target)
    stage.drawField(eye,target,fov,dt,model,speed)
  }
}
