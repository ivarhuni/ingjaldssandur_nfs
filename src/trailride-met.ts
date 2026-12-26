import * as T from 'three'
import { smallRow, coatRow, horseRow, sheepCoats } from './creatures/coats'
import { Fold, type Car, type Home } from './creatures/flock'
import { Herd } from './creatures/herd'
import { packOf } from './creatures/pack'
import { pastureLand } from './creatures/pasture'
import { Beast, dogWay, horseWay, near, Rig, sheepWay } from './creatures/rig'
import type { FieldContext } from './field'
import { terrainFor } from './terrain-height'
import type { TrailDrive } from './trailride-drive'

// What the six-wheeler meets: ewes who have lain down in the way to the jack, two
// horses in the long grass, and Gummi's dog beyond the place where they park.
// Nobody has anything to do for it, nobody is ever touched, and no animal runs
// along or calls to whoever drives. Nothing is put up beside the way: whoever
// steers would drive through it.

const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
/** Metres at which they come into the picture. */
const seen=190
type Place={x:number,z:number,yaw:number}

/** The way of a ride in metres from its beginning, with room beside it. */
export class Way {
  readonly long:number
  constructor(private readonly route:TrailDrive['route']) {this.long=route.distances[0]}
  /** off: metres to the right of whoever drives. yaw as the animals have it: 0 looks along +z. */
  at(s:number,off=0):Place {
    const {path,distances}=this.route,left=clamp(this.long-s,0,this.long)
    let a=0,b=path.length-1
    while(b-a>1) {const m=(a+b)>>1;if(distances[m]>=left)a=m;else b=m}
    const u=(distances[a]-left)/(distances[a]-distances[b]||1),p=path[a],q=path[b],from=path[Math.max(0,a-2)],to=path[Math.min(path.length-1,b+2)]
    const l=Math.hypot(to.x-from.x,to.z-from.z)||1,dx=(to.x-from.x)/l,dz=(to.z-from.z)/l
    return {x:p.x+(q.x-p.x)*u-dz*off,z:p.z+(q.z-p.z)*u+dx*off,yaw:Math.atan2(dx,dz)}
  }
  /** Straight on over the end of it. */
  beyond(past:number,off=0):Place {const p=this.at(this.long,off);return {...p,x:p.x+Math.sin(p.yaw)*past,z:p.z+Math.cos(p.yaw)*past}}
}

/** A horse stands where it grazes, metres along the way and to the right of it: farther up the slope than one pull at the bars takes anybody. */
interface Grazer { at:number, off:number, turn:number }
/** Metres along the way of the six-wheeler. */
export const met={sheep:235,horses:690} as const
/** The dog: metres beyond the end of the way and to the right of it. They park within 7 m of the end, and the machine is 3 m long. */
export const watch={past:12,off:4.6} as const
/** Metres at which a horse lifts its head. */
const hears=62
/** Each ewe and lamb: metres along and across from the middle of them, how they lie, their size and coat. */
const flock:readonly [number,number,number,number,string,boolean?][]=[
  [0,-.4,1.2,1.2,'white'],[3.4,1.9,-.6,1.16,'badger'],[-2.6,-2.8,2.3,1.24,'clean'],[5.8,-1.7,.4,1.14,'black'],[1.1,.8,2.0,.68,'white',true],[4.5,3.1,-1.4,.64,'brown',true],
]
export const grazers:readonly Grazer[]=[{at:met.horses,off:-40,turn:1.9},{at:met.horses+9,off:-44.5,turn:-2.5}]

export function trailMet(ctx:FieldContext,play:TrailDrive) {
  const {ground,light}=ctx,way=new Way(play.route),night=light==='aurora',weather={rain:light==='rain',snow:false,night}
  const terrain=terrainFor(ctx.track),land={...pastureLand(terrain,ground)},root=new T.Group(),herds:Herd[]=[]
  root.name='Á leiðinni'
  const sheepPack=packOf('sheep'),horsePack=packOf('horse'),dogPack=packOf('dog')
  const homes:Home[]=flock.map(([along,off,yaw,size,coat,lamb],i)=>{
    const p=way.at(met.sheep+along,off)
    return {x:p.x,z:p.z,yaw:p.yaw+yaw,size,coat:[...coatRow(sheepCoats[coat]??sheepCoats.white),lamb?0:i%2],lamb,mother:lamb?i-4:undefined}
  })
  const fold=sheepPack?new Fold(land,homes,41,weather):undefined
  const put=(pack:NonNullable<typeof sheepPack>,rig:Rig,bodies:readonly Beast[],name:string)=>{
    const herd=new Herd(pack,rig,bodies.length,name,pack.measure.tall,undefined,night)
    herd.root.name=name;herd.root.visible=false;herd.beasts.push(...bodies);herds.push(herd);root.add(herd.root)
  }
  if(fold)put(sheepPack!,new Rig(sheepPack!,sheepWay),fold.sheep.map(s=>s.body),'Ær á leiðinni')
  const stands=(p:Place,turn:number,body:Beast)=>Object.assign(body,{x:p.x,z:p.z,yaw:p.yaw+turn})
  const horses=horsePack?grazers.map(({at,off,turn},i)=>{
    const body=stands(way.at(at,off),turn,new Beast(0,0,0,1+.04*i,.3+.4*i))
    body.coat=horseRow(i?'chestnut':'bay')
    return body
  }):[]
  if(horses.length)put(horsePack!,new Rig(horsePack!,horseWay),horses,'Hestar á leiðinni')
  // He sits by Gummi's workshop the whole time.
  const dog=dogPack?stands(way.beyond(watch.past,watch.off),Math.PI,new Beast(0,0,0,1.05,.62)):undefined
  if(dog){dog.coat=smallRow('dogBlack');put(dogPack!,new Rig(dogPack!,dogWay),[dog],'Hundurinn á verkstæðinu')}
  ctx.root.add(root)
  const car:Car={x:0,z:0,vx:0,vz:0,speed:0,half:1.5,wide:.85,tall:1.7,noseX:0,noseZ:1,led:true,loose:true},eyes=[new T.Vector3()]
  let clock=0
  return {
    fold,horses,dog,
    update(dt:number,eye:T.Vector3) {
      const {run}=play,{x,z,speed,yaw}=run
      clock+=dt
      const nose=Math.sin(yaw),ahead=-Math.cos(yaw)
      Object.assign(car,{x,z,vx:nose*speed,vz:ahead*speed,speed:Math.abs(speed),noseX:nose,noseZ:ahead})
      if(fold&&Math.hypot(fold.x-x,fold.z-z)<330)fold.step(dt,[car])
      for(const body of horses) {
        // They look up when something comes by, and graze on.
        const up=Math.hypot(body.x-x,body.z-z)<hears
        body.graze=up?0:1;body.chew=1;body.look=up?1:0
        body.lookX=x;body.lookZ=z;body.lookY=body.y+1.2;body.perk=near(body.perk,up?1:0,4,dt)
      }
      if(dog) {
        // He wags when they have stopped, and not before.
        const t=clock%3.7
        Object.assign(dog,{sit:1,look:1,lookX:x,lookZ:z,lookY:dog.y+1.1,perk:1,blink:t<.16?Math.sin(Math.PI*t/.16):0})
        dog.wag=near(dog.wag,play.phase==='outro'||play.phase==='done'?1:0,4,dt)
      }
      eyes[0].copy(eye)
      // Out of sight they are not there.
      for(const herd of herds) {
        herd.root.visible=herd.beasts.some(b=>Math.hypot(b.x-x,b.z-z)<seen)
        if(herd.root.visible)herd.update(dt,eyes,ground)
      }
    },
    dispose() {for(const herd of herds)herd.dispose();root.removeFromParent()},
  }
}