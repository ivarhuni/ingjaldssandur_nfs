import * as T from 'three'
import type { Bench } from './bench'
import { bottleOf } from './dials'
import { Holder } from './holder'
import { CentreScreen } from './instruments'
import type { RearView } from './mirror'
import type { Reading } from './signals'
import { alloy, cloth, enamel, gloss, mix, shell, strip, through, Trim, type P, type Stuff } from './trim'

// What the drivers have put into their machines themselves, the same in every
// one: a screen with the map, the bottle of blue, a cup for what they hold and
// a band of lights that fills while the car slides.

/** The band that fills from the middle outwards. line runs from 0 at the left to 1 at the right end. */
export function slideBand(t:Trim, line:(k:number)=>P, face:P, count=34, high=.0062) {
  const n=new T.Vector3(...face).normalize()
  t.sheet(shell(0x0b0c0e,.45),count,6,(u,v)=>{ const p=line(u), a=mix(-.5,Math.PI+.5,v); return [p[0],p[1]+Math.sin(a)*high*.95,p[2]-Math.cos(a)*high*.5] },{to:face})
  for (let i=0;i<count;i++) {
    const k=(i+.5)/count, a=line(k-.40/count), b=line(k+.40/count), at=Math.abs(2*k-1), s=strip(1,Math.max(0,at-.5/count))
    t.sheet(s,2,2,(u,v)=>{ const x=mix(a[0],b[0],u), y=mix(a[1],b[1],u), z=mix(a[2],b[2],u), q=mix(.30,1.25,v); return [x+n.x*.0008,y+Math.sin(q)*high*1.05+n.y*.0008,z+Math.cos(q)*high*.62+n.z*.0012] },{to:face})
  }
}

/** The screen on its mount. wide is the width of its picture. */
export function mapScreen(bench:Bench, mount:T.Object3D, accent:string, wide:number, rear:RearView|undefined, built:boolean) {
  const screen=bench.own(new CentreScreen(accent)), high=wide*336/768
  bench.add('Map screen',t=>{
    const rim=built ? .006 : .0085, black=built ? gloss(0x07080a,.10) : shell(0x141519,.5)
    t.block(black,[0,0,-.0065],[wide+2*rim,high+2*rim,.013],built ? .0055 : .0062)
    if (built) t.block(alloy(0x9aa1a9,.3),[0,-high/2-rim-.0005,-.0065],[wide*.62,.003,.010],.0014)
    else {
      // A sleeve of rubber with four corners to hold it by, and a big round key.
      for (const x of [-1,1]) for (const y of [-1,1]) t.block(shell(0x1d1f24,.75),[x*(wide/2+rim*.55),y*(high/2+rim*.55),-.0055],[.020,.020,.0165],.0060)
    }
  },mount)
  const face=bench.face(screen.texture,wide,high,mount)
  face.position.z=.0006
  let camera:T.Mesh|undefined
  if (rear) {
    camera=new T.Mesh(face.geometry,rear.glass('camera',new T.Color()))
    camera.name='Rear camera'
    camera.position.z=.0014
    camera.visible=false
    camera.frustumCulled=false
    mount.add(camera)
  }
  const pane=bench.glass(wide,high,mount)
  pane.position.z=.0022
  // It stays on for a moment after the danger has passed.
  let hold=0
  return { screen, warn(dt:number, r:Reading, anew=false) {
    if (!camera || !rear) return
    hold=r.danger ? .8 : anew ? 0 : Math.max(0,hold-dt)
    rear.alarm.value+=dt
    camera.visible=hold>0
  } }
}

/** A foot of rubber that sticks to the dash, a ball, and an arm up to the back of a screen or a cup. */
export function stalk(t:Trim, foot:P, to:P, stuff:Stuff=shell(0x141519,.5)) {
  t.turn(new T.Matrix4().makeRotationX(-Math.PI/2).setPosition(...foot),30,[[-.004,.030],[.002,.030,stuff],[.007,.022,stuff],[.012,.014,stuff],[.016,.012,stuff],[.016,0,stuff]])
  t.tube(stuff,through([[foot[0],foot[1]+.010,foot[2]],[mix(foot[0],to[0],.45),mix(foot[1],to[1],.62),mix(foot[2],to[2],.2)],to]),(k)=>[mix(.0085,.0060,k),mix(.0085,.0060,k)],14,12,[0,0,1])
  t.sheet(stuff,16,10,(u,v)=>{ const a=u*2*Math.PI, q=v*Math.PI, r=.0105; return [to[0]+r*Math.sin(q)*Math.cos(a),to[1]+r*Math.cos(q),to[2]+r*Math.sin(q)*Math.sin(a)] })
}

/** The bottle in its cradle with a strap, standing at a place on the dash. */
export function bottleStand(t:Trim, at:P, high:number, lean=0, coat:Stuff=enamel(0x1b49c4,.18)) {
  const frame=new T.Matrix4().makeRotationY(lean).setPosition(at[0],at[1]+.006,at[2])
  t.turn(new T.Matrix4().makeRotationX(-Math.PI/2).setPosition(at[0],at[1],at[2]),30,[[-.006,high*.30],[.003,high*.30,shell(0x15161a,.5)],[.008,high*.25,shell(0x15161a,.5)],[.008,0,shell(0x15161a,.5)]])
  bottleOf(t,frame,high,coat)
  t.block(cloth(0xd62a20),[at[0],at[1]+high*.40,at[2]-high*.21],[high*.16,high*.05,.006],.002)
}

export { Holder }
