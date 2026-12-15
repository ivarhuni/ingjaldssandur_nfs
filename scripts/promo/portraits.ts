import { MathUtils, Matrix4, Vector3 } from 'three'
import { cars, makeTune } from '../../src/cars'
import type { SkyLight } from '../../src/sky'
import type { Stage } from '../../src/stage'
import { tracks } from '../../src/tracks'
import type { Car } from '../../src/types'
import { makeVehicle } from '../../src/vehicle'

// The lenses move in local chassis metres, forward along -Z.
type Point = [number, number, number]
type Lens = [eye: Point, aim: Point, fov: number]
type Rig = {
  car: Car['id']
  light: SkyLight
  // Metres along and across the circuit, then heading and steering lock.
  mark: [number, number, number, number]
  start: Lens
  bow?: Point // Dolly offset at mid-travel for an arc around the front wing.
  end: Lens
}

const mazda: Rig['mark'] = [129, 2.3, 36.5, -.23]
const rigs: Record<string, Rig> = {
  brekka: {
    car:'cx30', light:'sunset', mark:mazda,
    start:[[-4.77,2.18,-7.28],[0,1.55,0],37],
    end:[[-7.52,2.4,-5.62],[0,1.69,0],36],
  },
  rim: {
    car:'cx30', light:'sunset', mark:mazda,
    start:[[-2.4,.36,-1.6],[-.94,.35,-1.40],29],
    bow:[-.65,.06,-.43],
    end:[[-1.26,.81,-3.32],[-.61,.68,-2.02],20],
  },
  rover: {
    car:'rover', light:'day', mark:[2255,1,5,.21],
    start:[[6.9,.41,-3.8],[0,1.1,0],29],
    end:[[3.4,.86,-6.25],[0,1.1,0],32],
  },
  heritage: {
    car:'massey', light:'day', mark:[126,1,42,-.1],
    start:[[3.42,1.07,-1.27],[.45,1.34,-1.01],26],
    end:[[3.33,.86,-5.39],[.17,1.19,-.87],35.5],
  },
  redline: {
    car:'massey-max', light:'aurora', mark:[900,1,-19,0],
    start:[[.82,.68,-4.5],[0,1.3,-1.8],37],
    end:[[-.88,1.54,-2.78],[0,1.86,-1.47],24],
  },
}

export function portrait(stage:Stage,id:string): (progress:number,dt:number)=>void {
  const rig = rigs[id]
  if (!rig) throw Error('Unknown portrait '+id)
  const track = tracks.find(t=>t.id==='brekka')!
  const car = cars.find(c=>c.id===rig.car)!
  const tune = makeTune(car)
  if (car.id==='cx30') tune.rim='turbine'
  if (car.id==='massey-max') tune.kit='turbo'
  if (car.id==='massey' || car.id==='rover') tune.neon=false
  stage['p'].winter = id==='rover'
  const root = stage.field(track,rig.light)
  const model = makeVehicle(car,tune)
  stage.prepareVehicle(model)
  const [station,offset,yaw,steer] = rig.mark
  const {position,right,forward} = track.at(station)
  const up = new Vector3().crossVectors(right,forward).normalize()
  const body = model.root
  body.position.copy(position).addScaledVector(right,offset)
  body.position.y += .013
  body.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(right,up,forward.negate()))
  body.rotateY(MathUtils.degToRad(yaw))
  model.update(0,0,steer,false,false)
  root.add(body)
  stage.prepareField(root)
  body.updateMatrixWorld()
  const point = (p: Point) => new Vector3(...p).applyMatrix4(body.matrixWorld)
  const [a,b,f] = rig.start, [c,d,g] = rig.end
  const start=point(a), end=point(c), from=point(b), to=point(d)
  const bow=rig.bow && new Vector3(...rig.bow).applyQuaternion(body.quaternion)
  const eye=new Vector3(), target=new Vector3()
  return (progress,dt) => {
    // Keep moving through the edit, with a gentle acceleration in the middle.
    const t = progress - .26*Math.sin(Math.PI*2*progress)/(Math.PI*2)
    eye.lerpVectors(start,end,t)
    if (bow) eye.addScaledVector(bow,4*t*(1-t))
    target.lerpVectors(from,to,t)
    stage.drawField(eye,target,MathUtils.lerp(f,g,t),dt,model,0)
  }
}
