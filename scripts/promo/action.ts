import { Sprite, Vector3 } from 'three'
import { Arena, arenaTrack } from '../../src/arena'
import { cars, makeTune } from '../../src/cars'
import { Drift, driftVenues } from '../../src/drift'
import type { FieldContext } from '../../src/field'
import { drivingSurface } from '../../src/field-session'
import type { Stage } from '../../src/stage'
import type { Drive, VehicleModel } from '../../src/types'

/** One continuous take. Simulate the same inputs used on the grid, then
 * photograph the moving models independently of the game chase camera. */
export function action(stage:Stage,id:string,seconds:number):(progress:number,dt:number)=>void {
  const beach=id==='fjaran', snow=id==='runway', overhead=id==='ring'
  if(!beach && !snow && !overhead && id!=='arena') throw new Error('Unknown action shot '+id)
  const track=beach?driftVenues[1].track:snow?driftVenues[0].track:arenaTrack
  const light=snow?'aurora':overhead?'day':'sunset'
  const car=cars.find(c=>c.id===(beach?'cx30':snow?'rover':'massey-max'))!
  const root=stage.field(track,light,!beach && !snow)
  let driver:VehicleModel, speed=0
  const ctx:FieldContext={
    root,light,winter:snow,motion:true,track,car,tune:makeTune,
    ground:drivingSurface(track),hud:document.createElement('div'),
    prepareVehicle:vehicle=>stage.prepareVehicle(vehicle),
    grid:n=>stage.fieldLights(n),
    draw:(_eye,_target,_fov,_dt,v,s)=>{ driver=v!; speed=s! },
    end:()=>{}
  }
  const mode=beach || snow?new Drift(ctx):new Arena(ctx)
  // These are live sprites which Arena repositions every tick. Hide the
  // material once, keeping the scene graph intact for normal Stage teardown.
  root.traverse(node=>{
    if(node instanceof Sprite && node.name==='Arena rival') node.material.visible=false
  })
  const controls:Drive={throttle:1,steer:0,brake:0,boost:false,clutch:0,
    handbrake:false,shiftUp:false,shiftDown:false,reset:false}
  const advance=(dt:number)=>{
    if(mode instanceof Drift) {
      const r=mode.run, next=r.gates[r.next]
      controls.steer=Math.sign(next.side)
      controls.handbrake=Math.abs(next.side-r.lateral)>5
    } else {
      const t=mode.game.time
      controls.boost=t%5<1
      controls.shiftDown=t>=.6 && mode.game.field[0].trick===0
      controls.shiftUp=t>2.6 && t<2.66
    }
    mode.update(dt,controls)
  }
  // The arena clock begins at −3. A 60 Hz warm-up preserves bot targeting
  // and the precise impact frames. A half-speed take uses every 120 Hz tick.
  const span=Math.max(0,Math.round(seconds*60)-1)
  const step=snow?1/60:1/120
  const start=beach?9.99-span*step*.5:snow?7.24-span*step*.5:
    overhead?3+3.7-span*step:3+2.95-span*step*.40
  const warm=Math.max(0,Math.round(start*60))
  for(let i=0;i<warm;i++) advance(1/60)
  stage.prepareField(root)
  const eye=new Vector3(), aim=new Vector3(), focus=new Vector3()
  const forward=track.at(100).forward.clone().setY(0).normalize()
  const right=new Vector3(-forward.z,0,forward.x)
  let frame=0
  return (progress,dt)=>{
    const requested=Math.round(progress*span)
    while(frame<requested) {advance(step);frame++}
    const p=progress, curve=p*p*(3-2*p)
    driver.root.getWorldPosition(focus)
    let lens:number
    if(beach) {
      // Beach dolly on the inland shoulder. Look back towards the western
      // sun across the bonnet and keep the spray silhouetted against Sæbólsvík.
      const angle=.87-1.28*p, boom=7.4-2*Math.sin(Math.PI*p)
      eye.set(Math.sin(angle)*boom,.77+1.07*curve,Math.cos(angle)*boom).add(focus)
      aim.set(.38,.97,-.1).add(focus)
      lens=37+4*p
    } else if(snow) {
      // Dive behind the Rover, then skim its right rear quarter, keeping
      // the runway axis steady through the steering reversal.
      const radius=9.5-4.6*curve
      eye.copy(focus).addScaledVector(forward,-radius).addScaledVector(right,-2.3+4.3*curve)
      eye.y+=2.47-1.84*curve
      aim.copy(focus).addScaledVector(forward,1.7-1.5*p)
      aim.y+=1.38-.14*curve
      lens=46+4*curve
    } else if(overhead) {
      // Reveal the entire airfield and spiral towards the gathering pack.
      const origin=driver.root.parent!.position
      const turn=1.14-1.53*p
      const radius=72-51*curve
      aim.copy(origin)
      aim.lerp(focus,.76*curve)
      eye.copy(aim)
      eye.y+=142-125*curve
      eye.x+=Math.sin(turn)*radius
      eye.z+=Math.cos(turn)*radius
      lens=61-14*curve
    } else {
      // Let the pack race across the frame at bumper height. The brief
      // pullback keeps both vehicles in view as the sparks fan out.
      const angle=.67-1.18*p, boom=7.9+2.2*Math.sin(Math.PI*p)
      eye.set(Math.sin(angle)*boom,1.03+7.2*curve,Math.cos(angle)*boom).add(focus)
      aim.set(1.44,.95,-.5).add(focus)
      lens=42+3*Math.sin(Math.PI*p)
    }
    stage.drawField(eye,aim,lens,dt,driver,speed)
  }
}
