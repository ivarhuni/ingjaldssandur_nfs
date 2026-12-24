import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { Chase } from '../src/chase'
import { build, fit, mountKinds, type ItemModel, type MountFit } from '../src/item-models'
import { barRoom, mountFor } from '../src/item-mounts'
import type { SceneState } from '../src/replay'
import type { Car, TrackFrame, Tune } from '../src/types'
import { makeVehicle } from '../src/vehicle'
import { keepShot, type ItemBehaviour } from '../src/item-behaviours'
import type { ItemKind } from '../src/item-core'
import type { ItemShow } from '../src/item-show'
import { Race } from '../src/race'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'
import { Cloud, Sight, skin, spread, standing, triangles } from './hull'
import { onRoster } from './item-roster'

// Hand-set mounts (I10) checked against the vehicles they sit on. All
// lengths in metres in the vehicle's sprung frame: y up, +z to the rear.

const cell=.02
const tol=.005
const tall=(id:string)=>id==='toggi' || id.startsWith('massey')

// The highest and lowest surface over each cell of an xz grid.
class Relief {
  readonly nx=200
  readonly nz=360
  readonly x0=-2
  readonly z0=-3.6
  readonly top=new Float32Array(this.nx*this.nz).fill(-Infinity)
  readonly bottom=new Float32Array(this.nx*this.nz).fill(Infinity)
  at(x:number, z:number) {
    const i=Math.floor((x-this.x0)/cell), j=Math.floor((z-this.z0)/cell)
    return i<0 || j<0 || i>=this.nx || j>=this.nz ? -1 : j*this.nx+i
  }
  x(c:number) {return this.x0+(c%this.nx+.5)*cell}
  z(c:number) {return this.z0+(Math.floor(c/this.nx)+.5)*cell}
  point(x:number, y:number, z:number) {
    const c=this.at(x,z)
    if(c<0)return
    if(y>this.top[c])this.top[c]=y
    if(y<this.bottom[c])this.bottom[c]=y
  }
  // Each frame is the root's own, so a part's pose counts as it is now.
  add(root:T.Object3D, keep:(mesh:T.Mesh)=>boolean, frame=root) {
    frame.updateWorldMatrix(true,true)
    root.updateWorldMatrix(true,true)
    eachPoint(root,frame,keep,(x,y,z)=>this.point(x,y,z))
    return this
  }
  peak(x:number, z:number, rx:number, rz:number) {
    let best=-Infinity
    for(let dx=-rx;dx<=rx+1e-9;dx+=cell)for(let dz=-rz;dz<=rz+1e-9;dz+=cell){
      const c=this.at(x+dx,z+dz)
      if(c>=0)best=Math.max(best,this.top[c])
    }
    return best
  }
}

// Points on every visible triangle, no further apart than 0.7 of a cell.
function eachPoint(root:T.Object3D, frame:T.Object3D, keep:(mesh:T.Mesh)=>boolean, visit:(x:number, y:number, z:number)=>void, step=cell*.7) {
  root.traverseVisible(node=>{
    const mesh=node as T.Mesh
    if(mesh.isMesh && keep(mesh))spread(triangles(mesh,standing(mesh,frame)),step,visit)
  })
}

// Bodywork, not glow halos, ground light or tyre shadows.
function solid(mesh:T.Mesh) {
  const materials=Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  if(materials.every(m=>m.transparent && !m.depthWrite))return false
  const box=new T.Box3().setFromObject(mesh,true)
  return box.max.y-box.min.y>.05
}

// Every kit, wing and cab a player can fit (a kit and a wing at a time: the
// two never meet), and every pose of the moving bodywork: Toggi's boom over
// its whole lift, the air brakes fully raised.
function tunes(car:Car):Tune[] {
  const base=makeTune(car)
  const list:Tune[]=[base,{...base,spoiler:'gt',kit:'rally'},{...base,spoiler:'lip',kit:'turbo'}]
  if(!car.id.startsWith('massey'))return list
  return [...list,...list.map(t=>({...t,cab:t.cab==='retro' ? 'glazed' as const : 'retro' as const}))]
}
const swept:[RegExp,number[]][]=[[/lifting boom$/,[-.15,-.3]],[/air brake$/,[-1.073,-.585,.134]]]
interface Worn { name:string, relief:Relief, fit:MountFit }
const bodies=new Map<string,Worn[]>()
// Each of those bodies with the place the game measures on it (item-mounts.ts).
function worn(car:Car):Worn[] {
  let list=bodies.get(car.id)
  if(!list)bodies.set(car.id,list=tunes(car).map(tune=>{
    const {root}=makeVehicle(car,tune), place=mountFor(car.id,root), relief=new Relief().add(root,solid)
    for(const [name,angles] of swept)root.traverse(node=>{
      if(!name.test(node.name))return
      for(const angle of angles){
        node.rotation.x=angle
        relief.add(node,solid,root)
      }
    })
    return {name:[car.id,tune.kit,tune.spoiler,tune.cab].join(' '),relief,fit:place}
  }))
  return list
}
/** The place on the car as the shop sells it. */
const place=(car:Car)=>worn(car)[0].fit

const models=Object.fromEntries(mountKinds.map(kind=>[kind,build(kind)])) as Record<typeof mountKinds[number],ItemModel>
const under=(node:T.Object3D|null, parent:T.Object3D|undefined)=>{
  for(;node;node=node.parent)if(node===parent)return true
  return false
}
// Each mount on this fit, held and fired, through its idle animation. A
// fired ride flies under the lifted car and the guard bubble wraps it: both
// leave the rails by design.
function poses(f:MountFit, visit:(model:ItemModel, kind:string, fired:boolean)=>void) {
  for(const kind of mountKinds)for(const fired of [false,true]){
    if(fired && kind==='ride')continue
    const model=models[kind]
    fit(model,f)
    // Two idle phases: the crest and the radar dish swing either way.
    for(const seconds of [.146,.75]){
      model.animate(seconds,+fired,3)
      model.root.updateMatrixWorld(true)
      visit(model,kind,fired)
    }
  }
}
// The surface of each part as it stands, as points of the model's frame.
interface Part { mesh:T.Mesh, points:Float32Array, x:number, y:number, z:number }
function parts(model:ItemModel, keep:(mesh:T.Mesh)=>boolean, frame:T.Object3D=model.root) {
  const list:Part[]=[]
  model.root.traverseVisible(node=>{
    const mesh=node as T.Mesh
    if(!mesh.isMesh || !keep(mesh))return
    const m=standing(mesh,frame), e=m.elements
    list.push({mesh,points:skin(mesh,m),x:e[12],y:e[13],z:e[14]})
  })
  return list
}
function eachOf(list:Part[], visit:(x:number, y:number, z:number, part:string)=>void) {
  for(const {mesh,points,x,y,z} of list)for(let i=0;i<points.length;i+=3)visit(points[i]+x,points[i+1]+y,points[i+2]+z,mesh.name)
}
// What is made to measure for the body (item-models/rack.ts).
const rack=/^(Roof rack|Hoses|Supply hose)$/
const hardware=(model:ItemModel)=>(mesh:T.Mesh)=>mesh!==model.anchors.bubble && mesh.name!=='Boost flame'
// What rides behind the tail instead of on the roof: the hitch, and the
// Hvellur's hoop where the fit stands it on the tow bar.
const offRoof=(model:ItemModel, f:MountFit)=>(mesh:T.Object3D)=>
  under(mesh,model.anchors.tail) || (!!f.hoop && !!model.anchors.emitter && under(mesh,model.anchors.bridge))

test('every vehicle has a hand-set fit, the measured one agrees with it, and both carry every mount',()=>{
  const p=new T.Vector3()
  for(const car of cars)for(const measured of [false,true]){
    // An empty model has no roof to measure: only a hand-set fit survives.
    const table=mountFor(car.id,new T.Group()), f=measured ? place(car) : table
    assert.equal(mountFor(car.id),table,car.id)
    for(const {name,fit} of worn(car))assert.ok(Math.abs(fit.height-table.height)<.06,name+' measures '+fit.height.toFixed(3)+' against '+table.height)
    for(const value of [f.height,f.z,f.halfSpan,...f.tail])assert.ok(Number.isFinite(value),car.id)
    for(const kind of mountKinds){
      const model=models[kind]
      fit(model,f)
      model.animate(.146)
      model.root.updateMatrixWorld(true)
      let parts=0
      model.root.traverseVisible(node=>{
        const mesh=node as T.Mesh
        if(!mesh.isMesh)return
        parts++
        const position=mesh.geometry.attributes.position
        for(let i=0;i<position.count;i+=7){
          p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
          assert.ok(Number.isFinite(p.x+p.y+p.z),car.id+' '+kind)
        }
      })
      assert.ok(parts>0,car.id+' '+kind)
    }
  }
})

// Held against one body, is any machine in its roof or its wing?
function buried(car:Car, body:Worn, f=body.fit) {
  const {name,relief}=body
  let found=''
  poses(f,(model,kind,fired)=>{
    if(found)return
    const behind=offRoof(model,f)
    eachOf(parts(model,mesh=>hardware(model)(mesh) && !behind(mesh)),(x,y,z,part)=>{
      const c=relief.at(x,z)
      // A hose may press into what it lies on, and at its end it goes in through a grommet.
      if(!found && c>=0 && y<relief.top[c]-(/hose/i.test(part) ? .035 : tol))
        found=`${name} ${kind}${fired?' fired':''} ${part} at ${x.toFixed(2)}, ${y.toFixed(3)}, ${z.toFixed(2)} is under bodywork at ${relief.top[c].toFixed(3)}`
    })
  })
  return found
}
test('roof mounts stand on the roof and touch no bodywork in any kit, wing or cab',()=>{
  const found:string[]=[]
  for(const car of cars.filter(c=>!mountFor(c.id).rider))for(const body of worn(car)){
    const {name,relief,fit:f}=body
    // The shoes stand a bar's height over the highest point under them, not in
    // the air, or just high enough for the machine to clear a lamp or a beacon beside them.
    let feet=-Infinity, belly=-Infinity
    for(const side of [-1,1]){
      feet=Math.max(feet,relief.peak(side*f.halfSpan,f.z,.26,.26))
      belly=Math.max(belly,relief.peak(side*f.halfSpan,f.z-.12,.19,.68))
    }
    if(!(feet<=f.height+tol && Math.max(feet+barRoom,belly)>=f.height-.012))
      found.push(name+' feet on '+feet.toFixed(3)+' and belly over '+belly.toFixed(3)+' under '+f.height.toFixed(3))
    found.push(buried(car,body))
  }
  assert.deepEqual(found.filter(Boolean),[])
  // And the test itself sees a rack that has sunk by two fingers.
  const body=worn(cars[0])[0]
  assert.match(buried(cars[0],body,{...body.fit,height:body.fit.height-.04}),/is under bodywork/)
})

// The one number of the art direction: folded, a machine is no higher than 35 % of the car above its roof line.
// And beside you, as near as any lens comes to one (2.25 m), no machine fills a quarter of the picture, folded or open.
test('carried, a machine lies low on the roof; beside a lens it is a small part of the picture',()=>{
  const frame=(d:number)=>{const h=2*d*Math.tan(62*Math.PI/360);return h*h*16/9}
  const tooHigh=(f:MountFit,roof:number)=>{
    const found:string[]=[]
    poses(f,(model,kind,fired)=>{
      const behind=offRoof(model,f), box=new T.Box3()
      eachOf(parts(model,mesh=>hardware(model)(mesh) && !behind(mesh)),(x,y,z)=>{box.expandByPoint(at.set(x,y,z))})
      if(box.isEmpty())return
      if(!fired && box.max.y>roof*1.35)found.push(`${kind} stands ${(box.max.y-roof).toFixed(2)} m over a roof of ${roof.toFixed(2)} m`)
      // One side of it: the rails stand apart, so a rival shows one unit whole and the other behind it.
      const share=(box.max.z-box.min.z)*(box.max.y-Math.max(box.min.y,f.height-.05))/frame(2.25)
      if(share>.25)found.push(`${kind}${fired ? ' fired' : ''} fills ${(share*100).toFixed(0)} % of the picture`)
    })
    return found
  }
  const at=new T.Vector3()
  for(const car of cars.filter(c=>!mountFor(c.id).rider)){
    const {relief,fit:f}=worn(car)[0], roof=relief.peak(0,f.z,.3,.3)
    assert.deepEqual(tooHigh(f,roof),[],car.id)
    // The test itself sees a machine on stilts.
    if(car===cars[0])assert.match(tooHigh({...f,height:f.height+.6},roof).join(),/ m over a roof of /)
  }
})

test('the rammer hangs close behind the tail, clear of body and road and under the rear window',()=>{
  const model=models.shockwave
  for(const car of cars)for(const {name,relief,fit:f} of worn(car)){
    let gap=Infinity, high=-Infinity
    for(const fired of [false,true])for(const seconds of [.146,.75]){
      const m=model
      fit(m,f)
      m.animate(seconds,+fired,3)
      m.root.updateMatrixWorld(true)
      // The two arms go into the chassis, as a tow bar does.
      eachOf(parts(m,mesh=>offRoof(m,f)(mesh) && mesh.name!=='Rammer arms'),(x,y,z,part)=>{
        const c=relief.at(x,z)
        if(c>=0 && y>relief.bottom[c]+tol && y<relief.top[c]-tol)
          assert.fail(`${name}${fired?' fired':''} ${part} at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)} is inside the body`)
        if(y<.1)assert.fail(`${name}${fired?' fired':''} ${part} is ${y.toFixed(3)} m above the road`)
        high=Math.max(high,y)
        // Ahead of it stands the tail.
        for(let d=0;d<Math.min(gap,1);d+=cell){
          const q=relief.at(x,z-d)
          if(q>=0 && relief.bottom[q]<=y+.3 && relief.top[q]>=y-.1){gap=d;break}
        }
      })
    }
    assert.ok(gap<=(f.rider ? .13 : .1),name+' rammer '+gap.toFixed(3)+' m behind the body')
    assert.ok(high<f.height-.55 && high<.8,name+' rammer reaches up to '+high.toFixed(2))
  }
})

// Lens rig constants of the race view (src/stage.ts drawDriver): the chase
// distance and height for a car, a Rover or Toggi and a tall tractor, and the
// wide camera's. The rig's own motion comes from the real Chase class.
function lens(id:string) {
  const heavy=tall(id), rover=id==='rover' || id==='toggi'
  return {
    heavy, follow:heavy ? 8.65 : 6.55, rest:heavy ? 4 : rover ? 3.55 : 2.68,
    wideFollow:10.3, wideRest:heavy ? 4.95 : rover ? 4.6 : 4.16,
  }
}
const ground={forward:new T.Vector3(0,0,-1)} as TrackFrame
// Drive the Chase rig (src/chase.ts) through a speed and boost script at
// 60 Hz; each frame gives the lens offset it returns.
function rig(script:(t:number)=>{speed:number, boost:boolean}, seconds:number, heavy:boolean, wide=false) {
  const chase=new Chase(), frames:{back:number, height:number, side:number}[]=[]
  for(let t=0;t<seconds;t+=1/60){
    const {speed,boost}=script(t)
    const state={countdown:0, player:{speed, boost, steer:0, yaw:0, sideSpeed:0}} as unknown as SceneState
    chase.update(state,ground,ground,1/60,true,heavy,wide,false)
    frames.push({back:chase.back, height:chase.height, side:chase.side})
  }
  return frames
}
// The settled lens at a steady speed: drive runs 0..1 with speed.
const settled=(speed:number, heavy:boolean, wide=false)=>rig(()=>({speed, boost:false}),4,heavy,wide).at(-1)!
const drives:[string,number][]=[['0',0],['.25',19.9],['.5',26.5],['.75',33.1],['1',62]]
// The eye in the vehicle frame for a lens offset; yaw is the car's slip
// against the road, which turns the car under the lens (src/stage.ts).
function eyeAt(base:{follow:number, rest:number}, back:number, height:number, lateral=0, yaw=0) {
  return new T.Vector3(lateral-.52*yaw,base.rest+height,base.follow+back).applyAxisAngle(new T.Vector3(0,1,0),yaw)
}
// The set-piece director's takeovers (src/set-piece-director.ts): push drops
// the eye 0.4 m over the roof in every tunnel, run and pop; kerb sits 2.2 m
// inside and 1.1 m lower.
const push=(eye:T.Vector3)=>eye.clone().setY(eye.y-.4)
const kerb=(eye:T.Vector3, side:number)=>eye.clone().setX(eye.x+2.2*side).setY(eye.y-1.1)

// Every lens a player races behind (bumper view hides the player's car, and
// no item is held during the line-up): the chase at rest or Motion off and
// settled at four speeds, the wide camera slow and fast, push and kerb.
function eyes(id:string) {
  const base=lens(id), wide={follow:base.wideFollow, rest:base.wideRest}
  const list:[string,T.Vector3][]=[]
  for(const [name,speed] of drives){
    const s=settled(speed,base.heavy)
    list.push(['chase drive '+name,eyeAt(base,s.back,s.height)])
  }
  for(const [name,speed] of [drives[0],drives[4]]){
    const s=settled(speed,base.heavy,true)
    list.push(['wide drive '+name,eyeAt(wide,s.back,s.height)])
  }
  const fast=list[4][1]
  list.push(['push',push(fast)],['push half speed',push(list[2][1])],['kerb left',kerb(fast,-1)],['kerb right',kerb(fast,1)])
  return list
}

// The nearest the lens comes: a boost released at top speed, the hardest
// stop (15.5 m/s², src/race.ts) and both at once, with the car slipping
// either way, plus the takeovers at speed.
const top=62
const transients:Record<string,(t:number)=>{speed:number, boost:boolean}>={
  'boost release':t=>({speed:top, boost:t>4 && t<6}),
  'hard brake':t=>({speed:t<4 ? top : Math.max(12,top-15.5*(t-4)), boost:false}),
  'release and brake':t=>({speed:t<6 ? top : Math.max(12,top-15.5*(t-6)), boost:t>4 && t<6}),
}
function nearEyes(id:string) {
  const base=lens(id), list:[string,T.Vector3][]=[]
  for(const [name,script] of Object.entries(transients)){
    const frames=rig(script,10,base.heavy)
    for(let i=0;i<frames.length;i+=6)for(const yaw of [-.3,0,.3]){
      const f=frames[i]
      list.push([name,eyeAt(base,f.back,f.height,f.side,yaw)])
    }
  }
  for(const [name,eye] of eyes(id))list.push([name,eye])
  return list
}
// The race near plane is 0.32 m (src/stage.ts); a held mount stays a
// readable shape down to 2.25 m from the lens (models review, I10 review).
const nearVolume=2.25

function tooClose(car:Car, f=place(car)) {
  const lenses=nearEyes(car.id)
  // Mount surfaces as 2 cm voxels: the idle phases mostly coincide.
  const seen=new Set<number>(), points:number[]=[], names:string[]=[]
  poses(f,(model,kind,fired)=>eachOf(parts(model,mesh=>mesh!==model.anchors.bubble),(x,y,z,part)=>{
    const key=((Math.round(x*50)+512)*1024+Math.round(y*50)+512)*1024+Math.round(z*50)+512
    if(seen.has(key))return
    seen.add(key)
    points.push(x,y,z)
    names.push(kind+(fired ? ' fired ' : ' ')+part)
  }))
  // A point's gap to the box round every lens is a floor on its distance.
  const box=new T.Box3().setFromPoints(lenses.map(([,eye])=>eye)), p=new T.Vector3()
  let nearest=nearVolume, what=''
  const close:number[]=[]
  for(let i=0;i<points.length;i+=3)if(box.distanceToPoint(p.set(points[i],points[i+1],points[i+2]))<nearVolume)close.push(i)
  for(const [name,eye] of lenses)for(const i of close){
    const d=Math.hypot(points[i]-eye.x,points[i+1]-eye.y,points[i+2]-eye.z)
    if(d>=nearest)continue
    nearest=d
    what=car.id+' '+names[i/3]+' at '+d.toFixed(2)+' m from the '+name+' lens'
  }
  return what
}
test("no mount comes within 2.25 m of any race lens",()=>{
  assert.deepEqual(cars.map(car=>tooClose(car)).filter(Boolean),[])
  // And the test itself sees a rack that stands too far back.
  const f=place(cars[0])
  assert.match(tooClose(cars[0],{...f,z:f.z+3}),/ m from the /)
})

// Sight lines from every lens to a rival 20, 35 and 60 m ahead and to the
// road from 30 to 250 m. Lines the player's own body already blocks don't
// count; of the rest, a mount held or fired may cut at most a tenth. Where a
// lens looks so low over a cab that hardly any are left, it may cut one in
// twenty-five of all.
const outlook:[string,T.Vector3[]][]=[20,35,60].map(distance=>{
  const rival:T.Vector3[]=[]
  for(let x=-.96;x<=.97;x+=.24)for(let y=.115;y<1.51;y+=.2)rival.push(new T.Vector3(x,y,-distance))
  return ['a rival '+distance+' m ahead',rival]
})
const road:T.Vector3[]=[]
for(let distance=30;distance<=250;distance+=20)for(let x=-3;x<=3;x+=1.5)road.push(new T.Vector3(x,0,-distance))
outlook.push(['the road 30-250 m ahead',road])
function blinded(car:Car, f=place(car)) {
  const sight=new Sight(), views:{name:string, from:number, to:number, free:number, all:number}[]=[]
  for(const [lensName,eye] of eyes(car.id))for(const [what,points] of outlook){
    const from=sight.count
    sight.add(eye,points)
    views.push({name:lensName+' to '+what,from,to:sight.count,free:0,all:points.length})
  }
  const {root}=makeVehicle(car,makeTune(car)), body=new Uint8Array(sight.count)
  root.updateMatrixWorld(true)
  root.traverseVisible(node=>{
    const mesh=node as T.Mesh
    if(mesh.isMesh && solid(mesh))sight.cut(triangles(mesh,standing(mesh,root)),body)
  })
  for(const view of views)for(let i=view.from;i<view.to;i++)if(!body[i])view.free++
  // A part that stands still through the poses is looked at once.
  const done=new Map<string,Uint8Array>()
  let found=''
  poses(f,(model,kind,fired)=>{
    const cuts:[string,Uint8Array][]=[]
    model.root.traverseVisible(node=>{
      const mesh=node as T.Mesh
      if(!mesh.isMesh || mesh===model.anchors.bubble)return
      const m=standing(mesh,model.root), key=mesh.geometry.uuid+m.elements.map(e=>+e.toFixed(5)).join()
      let marks=done.get(key)
      if(!marks)done.set(key,marks=sight.cut(triangles(mesh,m)))
      cuts.push([mesh.name,marks])
    })
    for(const {name,from,to,free,all} of views){
      let hidden=0
      const guilty=new Set<string>()
      for(let i=from;i<to;i++){
        const by=body[i] ? undefined : cuts.find(([,marks])=>marks[i])
        if(!by)continue
        hidden++
        guilty.add(by[0])
      }
      if(!found && hidden>Math.max(free/10,all/25))found=`${car.id} ${kind}${fired?' fired':''} hides ${hidden} of ${free} lines from the ${name} with ${[...guilty].join(', ')}`
    }
  })
  return found
}
test('every lens keeps the car ahead and the road in sight past every mount',()=>{
  assert.deepEqual(cars.map(car=>blinded(car)).filter(Boolean),[])
  // And the test itself sees a rack that stands too tall.
  const f=place(cars[0])
  assert.match(blinded(cars[0],{...f,height:f.height+.3}),/hides \d+ of/)
})

test('Massey mounts sit above the cab roof and leave roof and uprights untouched',()=>{
  for(const car of cars.filter(c=>c.id.startsWith('massey'))){
    for(const {relief:cab,fit:f} of worn(car)){
      // The cab: roof, steel uprights and cross rails between the post and
      // the rear rail (src/tractor-cab.ts), across the cab's width, in
      // either cab style. The roof panel is the commonest top height over
      // the cab; the beacon and roof rails stand above it.
      const count=new Map<number,number>()
      for(let c=0;c<cab.top.length;c++)if(Math.abs(cab.x(c))<=.5 && cab.z(c)>=.079 && cab.z(c)<=1.414 && cab.top[c]>2){
        const level=Math.round(cab.top[c]*100)
        count.set(level,(count.get(level) ?? 0)+1)
      }
      assert.ok(count.size,car.id+' found no cab roof')
      const roof=[...count].reduce((a,b)=>b[1]>a[1] ? b : a)[0]/100+.005
      // The rack stands on that panel or on the rails over it (the bodywork test
      // holds how close), over the cab, not on a mast above it.
      assert.ok(f.height>=roof-.01 && f.height-roof<=barRoom+.17 && f.z>=.079 && f.z<=1.414,`${car.id} rails at ${f.height.toFixed(3)}, z ${f.z} over a roof at ${roof.toFixed(3)}`)
      poses(f,(model,kind)=>{
        const tail=model.anchors.tail
        eachOf(parts(model,mesh=>mesh!==model.anchors.bubble && !under(mesh,tail) && !rack.test(mesh.name)),(x,y,z,part)=>{
          // Over the cab; anything beside it answers to the bodywork test.
          if(Math.abs(x)<=.6 && z>=.079 && z<=1.414 && y<roof-tol)assert.fail(`${car.id} ${kind} ${part} dips to ${y.toFixed(3)} below the roof at ${roof.toFixed(3)}`)
        })
      })
    }
  }
})

test("Toggi's boom stays clear of every mount through its whole lift",()=>{
  const car=cars.find(c=>c.id==='toggi')!, f=place(car)
  const {root}=makeVehicle(car,makeTune(car))
  const boom=root.getObjectByName('Toggi · lifting boom')!
  assert.ok(boom)
  const boxes:T.Box3[]=[]
  for(const angle of [0,-.1,-.2,-.3]){
    boom.rotation.x=angle
    root.updateMatrixWorld(true)
    boom.traverseVisible(node=>{if((node as T.Mesh).isMesh)boxes.push(new T.Box3().setFromObject(node,true).expandByScalar(.15))})
  }
  const p=new T.Vector3()
  poses(f,(model,kind,fired)=>eachOf(parts(model,mesh=>mesh!==model.anchors.bubble),(x,y,z)=>{
    p.set(x,y,z)
    if(boxes.some(box=>box.containsPoint(p)))assert.fail(`toggi ${kind}${fired?' fired':''} reaches the boom at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`)
  }))
})

// The rider's figure and the driver's: helmet, suit, gloves and pads.
function figure(root:T.Object3D, id:string) {
  const points:T.Vector3[]=[]
  root.updateMatrixWorld(true)
  const inverse=new T.Matrix4().copy(root.matrixWorld).invert()
  const take=(node:T.Object3D)=>node.traverseVisible(o=>{
    const mesh=o as T.Mesh
    if(!mesh.isMesh)return
    const position=mesh.geometry.attributes.position
    const m=new T.Matrix4().multiplyMatrices(inverse,mesh.matrixWorld)
    for(let i=0;i<position.count;i++)points.push(new T.Vector3().fromBufferAttribute(position,i).applyMatrix4(m))
  })
  if(id==='motorbike'){
    take(root.getObjectByName('Rider helmet')!)
    root.traverseVisible(o=>{
      const material=(o as T.Mesh).material as T.Material|undefined
      if(material && /leathers|armour|Vermilion panels|Reflective piping/i.test(material.name))take(o)
    })
  } else {
    const driver=root.getObjectByName('Driver and steering wheel')
    if(driver)take(driver)
  }
  return points
}

test('the Surtur 900 carries its weapons on the tail rack, clear of the rider and the bike',()=>{
  const car=cars.find(c=>c.id==='motorbike')!, f=mountFor(car.id)
  assert.ok(f.rider)
  const {root}=makeVehicle(car,makeTune(car))
  const rider=figure(root,car.id)
  const helmet=root.getObjectByName('Rider helmet')!.getWorldPosition(new T.Vector3())
  const riderRear=Math.max(...rider.map(p=>p.z))
  const body=new Cloud(.12)
  for(const q of rider)body.add(q.x,q.y,q.z)
  // The bike as 1.5 cm voxels: no mount part may share one.
  const size=.015, key=(x:number, y:number, z:number)=>((Math.floor(x/size)+1024)*2048+Math.floor(y/size)+1024)*2048+Math.floor(z/size)+1024
  const bike=new Set<number>()
  root.updateMatrixWorld(true)
  eachPoint(root,root,mesh=>solid(mesh),(x,y,z)=>{bike.add(key(x,y,z))})
  let rack=0
  poses(f,(model,kind,fired)=>eachOf(parts(model,hardware(model)),(x,y,z,part)=>{
    if(bike.has(key(x,y,z)))assert.fail(`${kind}${fired?' fired':''} ${part} touches the bike at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}`)
    if(body.near(x,y,z))assert.fail(`${kind} ${part} passes within 0.12 m of the rider`)
    // The frame carrying both cases crosses the tail behind the rider.
    if(part==='Pannier frame' && Math.abs(x)<.2){
      rack++
      assert.ok(z>riderRear,kind+' rack at '+z.toFixed(2)+' beside the rider')
    }
  }))
  assert.ok(rack>0,'no rack crosses the tail')
  // Barrels point past the rider: axis gap at least 0.35 m, muzzle ahead of the helmet.
  for(const kind of ['bazooka','homing','gatling'] as const){
    const model=models[kind]
    fit(model,f)
    model.animate(.146)
    model.root.updateMatrixWorld(true)
    const muzzle=model.anchors.muzzle!.getWorldPosition(new T.Vector3())
    const gap=Math.min(...rider.map(q=>Math.hypot(q.x-muzzle.x,q.y-muzzle.y)))
    assert.ok(gap>=.35 && muzzle.z<helmet.z,kind+' axis gap '+gap.toFixed(3)+' muzzle z '+muzzle.z.toFixed(2))
  }
})

// The rider's own meshes, as figure() reads them.
function riderMesh(mesh:T.Mesh) {
  for(let node:T.Object3D|null=mesh;node;node=node.parent)if(node.name==='Rider helmet')return true
  const materials=Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  return materials.some(m=>/leathers|armour|Vermilion panels|Reflective piping/i.test(m.name))
}

test('through a corner the Surtur 900 banks its side cases with the rider, and the hoop stays on the road',()=>{
  const car=cars.find(c=>c.id==='motorbike')!, f=mountFor(car.id)
  const weapon=(kind:ItemKind):ItemBehaviour=>({kind, replaces:[], shots:[], aimBack:false, guard:false,
    use:()=>{}, step:()=>keepShot, collide:()=>{}, forecast:()=>-1, bot:()=>false, validShot:()=>true})
  // The mount layer as a race draws it: the real holder on a leaning bike.
  const held=new Map<string,ItemModel>()
  const shows:ItemShow[]=mountKinds.map(kind=>({kind, icon:'<circle r="9"/>', color:0xff0000, mount:kind,
    car:(_state,view)=>{if(view.index===1 && view.model)held.set(kind,view.model)}}))
  onRoster(mountKinds.map(weapon),shows,()=>{
    const track=racingTracks[0], fx=new TrackPowers(track,'day')
    const race=new Race(track,cars[0],makeTune(cars[0]),false,'club')
    race.countdown=0
    fx.update(race,race,true,true)
    const bike=makeVehicle(car,makeTune(car)), root=bike.root
    root.position.set(12,.4,-30)
    root.rotation.set(0,.7,0)
    fx.bindCars([{root:new T.Group(),id:race.racers[0].car.id},{root,id:car.id}])
    // Full lean with Motion on (0.62 rad), Motion off (0.32), and hard braking at full lean.
    const leans=[[1,true,false],[-1,true,false],[1,false,false],[-1,false,false],[1,true,true],[-1,true,true]] as const
    const lay=([steer,motion,brake]:typeof leans[number])=>{
      for(let i=0;i<40;i++)bike.update(.1,30,steer,brake,false,motion)
      const lean=root.getObjectByName('Lean pivot')!.rotation.z
      assert.ok(Math.abs(Math.abs(lean)-(motion ? .62 : .32))<.01,'lean '+lean.toFixed(3))
      root.updateMatrixWorld(true)
      return lean
    }
    const bodies=leans.map(how=>{
      lay(how)
      const rider=new Cloud(.05), frame=new Cloud(.05)
      eachPoint(root,root,mesh=>riderMesh(mesh),(x,y,z)=>rider.add(x,y,z))
      eachPoint(root,root,mesh=>solid(mesh) && !riderMesh(mesh),(x,y,z)=>frame.add(x,y,z),.02)
      return {rider,frame}
    })
    let looks=0
    for(const kind of mountKinds){
      Object.assign(race.items.states[1],{held:kind,charges:3,rolling:0,active:null})
      // What was carried before folds away first, then this one comes up.
      const frames=(n:number)=>{
        for(let i=0;i<n;i++){
          race.time+=1/60
          fx.update(race,race,true)
        }
      }
      for(let n=0;n<90 && (!n || !held.get(kind)?.root.visible);n++)frames(1)
      frames(30)
      const model=held.get(kind)!
      assert.ok(model?.root.visible,kind+' is not shown on the bike')
      const behind=offRoof(model,f)
      leans.forEach((how,n)=>{
        const lean=lay(how), {rider,frame}=bodies[n]
        frames(1)
        for(const fired of [false,true])for(const seconds of [.146,.75]){
          if(fired && kind==='ride')continue
          model.animate(seconds,+fired,3)
          fx.root.updateMatrixWorld(true)
          looks++
          for(const part of parts(model,hardware(model),root)){
            const {name}=part.mesh, tail=behind(part.mesh)
            eachOf([part],(x,y,z)=>{
              const where=()=>`${kind}${fired?' fired':''} ${name} at ${x.toFixed(2)}, ${y.toFixed(2)}, ${z.toFixed(2)}, lean ${lean.toFixed(2)}`
              if(y<.1)assert.fail(where()+' is under 0.10 m above the road')
              if(rider.near(x,y,z))assert.fail(where()+' is within 0.05 m of the rider')
              // The fork and the hoop's foot meet the tail by design.
              const foot=tail && (name==='Hitch fork' || (!!f.hoop && y<f.hoop.y+.12))
              if(!foot && frame.near(x,y,z))assert.fail(where()+' is within 0.05 m of the bike')
            })
          }
        }
      })
    }
    assert.equal(looks,leans.length*2*(mountKinds.length*2-1))
    // Whatever hides the bike hides what it carries with it (stage.ts, a lens that is blocked).
    const holder=fx.carriedBy(root)
    assert.equal(holder?.name,'Weapon mounts '+car.id)
    assert.equal(fx.carriedBy(new T.Group()),undefined)
    root.visible=false
    fx.update(race,race,true)
    assert.equal(fx.carriedBy(root),undefined)
  })
})

test('barrels on a Massey pass well clear of the driver',()=>{
  for(const car of cars.filter(c=>c.id.startsWith('massey'))){
    const {root}=makeVehicle(car,makeTune(car)), driver=figure(root,car.id), f=mountFor(car.id,root)
    // The closed Fjall and Redline cabs build no visible driver.
    if(!driver.length)continue
    for(const kind of ['bazooka','homing','gatling'] as const){
      const model=models[kind]
      fit(model,f)
      model.animate(.146)
      model.root.updateMatrixWorld(true)
      const muzzle=model.anchors.muzzle!.getWorldPosition(new T.Vector3())
      const gap=Math.min(...driver.map(q=>Math.hypot(q.x-muzzle.x,q.y-muzzle.y)))
      assert.ok(gap>=.35,car.id+' '+kind+' axis gap '+gap.toFixed(3))
    }
  }
})
