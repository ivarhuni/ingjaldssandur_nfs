import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, makeTune } from '../src/cars'
import { Chase } from '../src/chase'
import { build, fit, mountKinds, type ItemModel, type MountFit } from '../src/item-models'
import { mountFor } from '../src/item-mounts'
import type { SceneState } from '../src/replay'
import type { Car, TrackFrame, Tune } from '../src/types'
import { makeVehicle } from '../src/vehicle'
import { keepShot, type ItemBehaviour } from '../src/item-behaviours'
import type { ItemKind } from '../src/item-core'
import type { ItemShow } from '../src/item-show'
import { Race } from '../src/race'
import { TrackPowers } from '../src/track-powers'
import { racingTracks } from '../src/tracks'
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
  point(p:T.Vector3) {
    const c=this.at(p.x,p.z)
    if(c<0)return
    this.top[c]=Math.max(this.top[c],p.y)
    this.bottom[c]=Math.min(this.bottom[c],p.y)
  }
  // Each frame is the root's own, so a part's pose counts as it is now.
  add(root:T.Object3D, keep:(mesh:T.Mesh)=>boolean, frame=root) {
    frame.updateWorldMatrix(true,true)
    root.updateWorldMatrix(true,true)
    eachPoint(root,frame,keep,p=>this.point(p))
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
function eachPoint(root:T.Object3D, frame:T.Object3D, keep:(mesh:T.Mesh)=>boolean, visit:(p:T.Vector3, mesh:T.Mesh)=>void, step=cell*.7) {
  const inverse=new T.Matrix4().copy(frame.matrixWorld).invert(), m=new T.Matrix4()
  const a=new T.Vector3(), b=new T.Vector3(), c=new T.Vector3(), p=new T.Vector3(), u=new T.Vector3(), v=new T.Vector3()
  root.traverseVisible(node=>{
    const mesh=node as T.Mesh
    if(!mesh.isMesh || !keep(mesh))return
    const position=mesh.geometry.attributes.position, index=mesh.geometry.index
    m.multiplyMatrices(inverse,mesh.matrixWorld)
    const count=index ? index.count : position.count
    for(let t=0;t+2<count;t+=3){
      a.fromBufferAttribute(position,index ? index.getX(t) : t).applyMatrix4(m)
      b.fromBufferAttribute(position,index ? index.getX(t+1) : t+1).applyMatrix4(m)
      c.fromBufferAttribute(position,index ? index.getX(t+2) : t+2).applyMatrix4(m)
      const n=Math.max(1,Math.ceil(Math.max(a.distanceTo(b),b.distanceTo(c),c.distanceTo(a))/step))
      u.subVectors(b,a).divideScalar(n)
      v.subVectors(c,a).divideScalar(n)
      for(let i=0;i<=n;i++)for(let j=0;j<=n-i;j++)visit(p.copy(a).addScaledVector(u,i).addScaledVector(v,j),mesh)
    }
  })
}

// Bodywork, not glow halos, ground light or tyre shadows.
function solid(mesh:T.Mesh) {
  const materials=Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  if(materials.every(m=>m.transparent && !m.depthWrite))return false
  const box=new T.Box3().setFromObject(mesh,true)
  return box.max.y-box.min.y>.05
}

// Every kit, wing and cab a player can fit, and every pose of the moving
// bodywork: Toggi's boom over its whole lift, the air brakes fully raised.
function tunes(car:Car):Tune[] {
  const base=makeTune(car)
  const list:Tune[]=[base,{...base,spoiler:'gt'},{...base,spoiler:'lip'},{...base,kit:'rally'},{...base,kit:'turbo'}]
  if(!car.id.startsWith('massey'))return list
  return [...list,...list.map(t=>({...t,cab:t.cab==='retro' ? 'glazed' as const : 'retro' as const}))]
}
const swept:[RegExp,number[]][]=[[/lifting boom$/,[-.15,-.3]],[/air brake$/,[-1.073,-.585,.134]]]
const bodies=new Map<string,Relief>()
function body(car:Car) {
  let relief=bodies.get(car.id)
  if(relief)return relief
  relief=new Relief()
  for(const tune of tunes(car)){
    const {root}=makeVehicle(car,tune)
    relief.add(root,solid)
    for(const [name,angles] of swept)root.traverse(node=>{
      if(!name.test(node.name))return
      for(const angle of angles){
        node.rotation.x=angle
        relief!.add(node,solid,root)
      }
    })
  }
  bodies.set(car.id,relief)
  return relief
}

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
const hardware=(model:ItemModel)=>(mesh:T.Mesh)=>mesh!==model.anchors.bubble && mesh.name!=='Boost flame'
// What rides behind the tail instead of on the roof: the hitch, and the
// Hvellur's hoop where the fit stands it on the tow bar.
const offRoof=(model:ItemModel, f:MountFit)=>(mesh:T.Object3D)=>
  under(mesh,model.anchors.tail) || (!!f.hoop && !!model.anchors.emitter && under(mesh,model.anchors.bridge))

test('every vehicle has a hand-set fit that carries every mount',()=>{
  const p=new T.Vector3()
  for(const car of cars){
    // An empty model has no box to measure: only a hand-set fit survives.
    const f=mountFor(car.id,new T.Group())
    assert.equal(mountFor(car.id,makeVehicle(car,{...makeTune(car),kit:'rally'}).root),f,car.id)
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

test('roof mounts stand on the roof and touch no bodywork in any kit, wing or cab',()=>{
  for(const car of cars.filter(c=>!mountFor(c.id).rider)){
    const relief=body(car), f=mountFor(car.id)
    // The feet rest on the highest point under them, not in the air.
    let feet=-Infinity
    for(const side of [-1,1])feet=Math.max(feet,relief.peak(side*f.halfSpan,f.z,.26,.26))
    assert.ok(feet<=f.height+tol && feet>=f.height-.03,car.id+' feet on '+feet.toFixed(3)+' under '+f.height)
    poses(f,(model,kind,fired)=>{
      const behind=offRoof(model,f)
      eachPoint(model.root,model.root,mesh=>hardware(model)(mesh) && !behind(mesh),p=>{
        const c=relief.at(p.x,p.z)
        if(c>=0 && p.y<relief.top[c]-tol)assert.fail(`${car.id} ${kind}${fired?' fired':''} at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)} is under bodywork at ${relief.top[c].toFixed(2)}`)
      })
    })
  }
})

test('the hitch reaches the tail, and the mine and the hoop behind it clear the body',()=>{
  for(const car of cars){
    const relief=body(car), f=mountFor(car.id)
    let front=Infinity, low=Infinity, high=-Infinity
    poses(f,(model,kind,fired)=>{
      const behind=offRoof(model,f)
      eachPoint(model.root,model.root,mesh=>hardware(model)(mesh) && behind(mesh),(p,mesh)=>{
        const c=relief.at(p.x,p.z)
        if(c>=0 && Math.min(p.y,relief.top[c])-Math.max(p.y,relief.bottom[c])>=-tol && p.y>relief.bottom[c]+tol && p.y<relief.top[c]-tol)
          assert.fail(`${car.id} ${kind}${fired?' fired':''} ${mesh.name} at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)} is inside the body`)
        if(mesh.name==='Hitch fork' && Math.abs(p.x)<.36){
          front=Math.min(front,p.z)
          low=Math.min(low,p.y)
          high=Math.max(high,p.y)
        }
      })
    })
    // Something on the body sits at the fork's height just ahead of it.
    let rear=-Infinity
    for(let c=0;c<relief.top.length;c++){
      if(Math.abs(relief.x(c))<.36 && relief.bottom[c]<=high && relief.top[c]>=low)rear=Math.max(rear,relief.z(c))
    }
    assert.ok(front-rear<=.08,car.id+' hitch '+(front-rear).toFixed(3)+' m behind the body')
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

test("no mount comes within 2.25 m of any race lens",()=>{
  for(const car of cars){
    const f=mountFor(car.id), lenses=nearEyes(car.id)
    // Mount surfaces as 2 cm voxels: the idle phases mostly coincide.
    const seen=new Set<number>(), points:number[]=[], names:string[]=[]
    poses(f,(model,kind,fired)=>{
      eachPoint(model.root,model.root,mesh=>mesh!==model.anchors.bubble,(p,mesh)=>{
        const key=(Math.round(p.x*50)+512)*1048576+(Math.round(p.y*50)+512)*1024+Math.round(p.z*50)+512
        if(seen.has(key))return
        seen.add(key)
        points.push(p.x,p.y,p.z)
        names.push(kind+(fired ? ' fired ' : ' ')+mesh.name)
      },.03)
    })
    // Only points that could beat the first lens's nearest need a look:
    // a point's gap to the box round every lens is a floor on its distance.
    const box=new T.Box3().setFromPoints(lenses.map(([,eye])=>eye)), p=new T.Vector3()
    let ceiling=Infinity
    const first=lenses[0][1]
    for(let i=0;i<points.length;i+=3)ceiling=Math.min(ceiling,Math.hypot(points[i]-first.x,points[i+1]-first.y,points[i+2]-first.z))
    const close:number[]=[]
    for(let i=0;i<points.length;i+=3)if(box.distanceToPoint(p.set(points[i],points[i+1],points[i+2]))<=ceiling)close.push(i)
    let nearest=Infinity, what=''
    for(const [name,eye] of lenses)for(const i of close){
      const d=Math.hypot(points[i]-eye.x,points[i+1]-eye.y,points[i+2]-eye.z)
      if(d<nearest){
        nearest=d
        what=names[i/3]+' from the '+name+' lens'
      }
    }
    assert.ok(nearest>=nearVolume,car.id+' '+what+' at '+nearest.toFixed(2)+' m')
  }
})

// Sight lines from every lens to a rival 20, 35 and 60 m ahead and to the
// road from 30 to 250 m. Lines the player's own body already blocks don't
// count; of the rest, a mount held or fired may cut at most a tenth.
test('every lens keeps the car ahead and the road in sight past every mount',()=>{
  const ray=new T.Raycaster()
  const targets:[string,T.Vector3[]][]=[]
  for(const distance of [20,35,60]){
    const rival:T.Vector3[]=[]
    for(let x=-.96;x<=.97;x+=.24)for(let y=.115;y<1.51;y+=.2)rival.push(new T.Vector3(x,y,-distance))
    targets.push(['a rival '+distance+' m ahead',rival])
  }
  const road:T.Vector3[]=[]
  for(let distance=30;distance<=250;distance+=20)for(let x=-3;x<=3;x+=1.5)road.push(new T.Vector3(x,0,-distance))
  targets.push(['the road 30-250 m ahead',road])
  for(const car of cars){
    const {root}=makeVehicle(car,makeTune(car))
    root.updateMatrixWorld(true)
    const shell:T.Object3D[]=[]
    root.traverseVisible(node=>{if((node as T.Mesh).isMesh && solid(node as T.Mesh))shell.push(node)})
    const groups:{name:string, lines:[T.Vector3,T.Vector3,number][]}[]=[]
    for(const [lensName,eye] of eyes(car.id))for(const [what,points] of targets){
      const lines:[T.Vector3,T.Vector3,number][]=[]
      for(const p of points){
        const to=p.clone().sub(eye), far=to.length()
        ray.set(eye,to.normalize())
        ray.far=far
        if(!ray.intersectObjects(shell,false).length)lines.push([eye,to,far])
      }
      groups.push({name:lensName+' to '+what, lines})
    }
    poses(mountFor(car.id),(model,kind,fired)=>{
      const parts:T.Object3D[]=[]
      model.root.traverseVisible(node=>{if((node as T.Mesh).isMesh && node!==model.anchors.bubble)parts.push(node)})
      for(const {name,lines} of groups){
        let hidden=0
        for(const [eye,to,far] of lines){
          ray.set(eye,to)
          ray.far=far
          if(ray.intersectObjects(parts,false).length)hidden++
        }
        assert.ok(hidden<=lines.length/10,`${car.id} ${kind}${fired?' fired':''} hides ${hidden} of ${lines.length} lines from the ${name}`)
      }
    })
  }
})

test('Massey mounts sit above the cab roof and leave roof and uprights untouched',()=>{
  const p=new T.Vector3()
  for(const car of cars.filter(c=>c.id.startsWith('massey'))){
    const f=mountFor(car.id)
    {
      // The cab: roof, steel uprights and cross rails between the post and
      // the rear rail (src/tractor-cab.ts), across the cab's width, in
      // either cab style. The roof panel is the commonest top height over
      // the cab; the beacon and roof rails stand above it.
      const cab=body(car), count=new Map<number,number>()
      for(let c=0;c<cab.top.length;c++)if(Math.abs(cab.x(c))<=.5 && cab.z(c)>=.079 && cab.z(c)<=1.414 && cab.top[c]>2){
        const level=Math.round(cab.top[c]*100)
        count.set(level,(count.get(level) ?? 0)+1)
      }
      assert.ok(count.size,car.id+' found no cab roof')
      const roof=[...count].reduce((a,b)=>b[1]>a[1] ? b : a)[0]/100+.005
      // The rails stand on that panel, over the cab, not on a mast above it.
      assert.ok(Math.abs(f.height-roof)<=.03 && f.z>=.079 && f.z<=1.414,`${car.id} rails at ${f.height.toFixed(3)}, z ${f.z} over a roof at ${roof.toFixed(3)}`)
      poses(f,(model,kind)=>{
        const tail=model.anchors.tail
        model.root.traverseVisible(node=>{
          const mesh=node as T.Mesh
          if(!mesh.isMesh || mesh===model.anchors.bubble || under(mesh,tail))return
          const position=mesh.geometry.attributes.position
          for(let i=0;i<position.count;i++){
            p.fromBufferAttribute(position,i).applyMatrix4(mesh.matrixWorld)
            // Over the cab; anything beside it answers to the bodywork test.
            if(Math.abs(p.x)<=.6 && p.z>=.079 && p.z<=1.414 && p.y<roof-tol)assert.fail(`${car.id} ${kind} ${mesh.name} dips to ${p.y.toFixed(3)} below the roof at ${roof.toFixed(3)}`)
          }
        })
      })
    }
  }
})

test("Toggi's boom stays clear of every mount through its whole lift",()=>{
  const car=cars.find(c=>c.id==='toggi')!, f=mountFor(car.id)
  const {root}=makeVehicle(car,makeTune(car))
  const boom=root.getObjectByName('Toggi · lifting boom')!
  assert.ok(boom)
  const boxes:T.Box3[]=[]
  for(const angle of [0,-.1,-.2,-.3]){
    boom.rotation.x=angle
    root.updateMatrixWorld(true)
    boom.traverseVisible(node=>{if((node as T.Mesh).isMesh)boxes.push(new T.Box3().setFromObject(node,true).expandByScalar(.15))})
  }
  poses(f,(model,kind,fired)=>{
    eachPoint(model.root,model.root,mesh=>mesh!==model.anchors.bubble,p=>{
      if(boxes.some(box=>box.containsPoint(p)))assert.fail(`toggi ${kind}${fired?' fired':''} reaches the boom at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}`)
    })
  })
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
  // The rider's points binned by 0.12 m, so a part looks only next door.
  const bin=(x:number)=>Math.floor(x/.12), bins=new Map<string,T.Vector3[]>()
  for(const q of rider){
    const k=bin(q.x)+','+bin(q.y)+','+bin(q.z)
    bins.set(k,[...bins.get(k) ?? [],q])
  }
  const near=(p:T.Vector3)=>{
    const found:T.Vector3[]=[]
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)found.push(...bins.get((bin(p.x)+i)+','+(bin(p.y)+j)+','+(bin(p.z)+k)) ?? [])
    return found
  }
  // The bike as 1.5 cm voxels: no mount part may share one.
  const size=.015, key=(p:T.Vector3)=>Math.floor(p.x/size)+','+Math.floor(p.y/size)+','+Math.floor(p.z/size)
  const bike=new Set<string>()
  root.updateMatrixWorld(true)
  eachPoint(root,root,mesh=>solid(mesh),p=>{bike.add(key(p))})
  let rack=0
  poses(f,(model,kind,fired)=>{
    eachPoint(model.root,model.root,hardware(model),(p,mesh)=>{
      if(bike.has(key(p)))assert.fail(`${kind}${fired?' fired':''} ${mesh.name} touches the bike at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}`)
      for(const q of near(p))if(p.distanceTo(q)<.12)
        assert.fail(`${kind} ${mesh.name} passes within 0.12 m of the rider`)
      // The frame carrying both cases crosses the tail behind the rider.
      if(mesh.name==='Pannier frame' && Math.abs(p.x)<.2){
        rack++
        assert.ok(p.z>riderRear,kind+' rack at '+p.z.toFixed(2)+' beside the rider')
      }
    })
  })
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
    // Points binned by 5 cm: a probe looks only next door, and stops at the first hit.
    const size=.05, slot=(i:number,j:number,k:number)=>(i+512)*1048576+(j+512)*1024+k+512
    const binned=(points:T.Vector3[])=>{
      const bins=new Map<number,T.Vector3[]>()
      for(const q of points){
        const k=slot(Math.floor(q.x/size),Math.floor(q.y/size),Math.floor(q.z/size)), bin=bins.get(k)
        if(bin)bin.push(q)
        else bins.set(k,[q])
      }
      return (p:T.Vector3, reach:number)=>{
        const x=Math.floor(p.x/size), y=Math.floor(p.y/size), z=Math.floor(p.z/size)
        for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)
          for(const q of bins.get(slot(x+i,y+j,z+k)) ?? [])if(p.distanceToSquared(q)<reach*reach)return true
        return false
      }
    }
    let leaned=0
    // Full lean with Motion on (0.62 rad), Motion off (0.32), and hard braking at full lean.
    for(const [steer,motion,brake] of [[1,true,false],[-1,true,false],[1,false,false],[-1,false,false],[1,true,true],[-1,true,true]] as const){
      for(let i=0;i<40;i++)bike.update(.1,30,steer,brake,false,motion)
      const lean=root.getObjectByName('Lean pivot')!.rotation.z
      assert.ok(Math.abs(Math.abs(lean)-(motion ? .62 : .32))<.01,'lean '+lean.toFixed(3))
      leaned++
      root.updateMatrixWorld(true)
      const rider:T.Vector3[]=[], frame:T.Vector3[]=[]
      eachPoint(root,root,mesh=>riderMesh(mesh),p=>{rider.push(p.clone())})
      eachPoint(root,root,mesh=>solid(mesh) && !riderMesh(mesh),p=>{frame.push(p.clone())},.02)
      const nearRider=binned(rider), nearBike=binned(frame)
      for(const kind of mountKinds)for(const fired of [false,true]){
        if(fired && kind==='ride')continue
        const state=race.items.states[1]
        Object.assign(state,{held:kind,charges:3,rolling:0,active:null})
        race.time+=1/60
        fx.update(race,race,true)
        const model=held.get(kind)
        assert.ok(model && model.root.visible,kind+' is not shown on the bike')
        const behind=offRoof(model,f)
        for(const seconds of [.146,.75]){
          model.animate(seconds,+fired,3)
          fx.root.updateMatrixWorld(true)
          eachPoint(model.root,root,hardware(model),(p,mesh)=>{
            const where=()=>`${kind}${fired?' fired':''} ${mesh.name} at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}, lean ${lean.toFixed(2)}`
            if(p.y<.1)assert.fail(where()+' is under 0.10 m above the road')
            if(nearRider(p,.05))assert.fail(where()+' is within 0.05 m of the rider')
            // The fork and the hoop's foot meet the tail by design.
            const foot=behind(mesh) && (mesh.name==='Hitch fork' || (!!f.hoop && p.y<f.hoop.y+.12))
            if(!foot && nearBike(p,.05))assert.fail(where()+' is within 0.05 m of the bike')
          },cell*1.5)
        }
      }
    }
    assert.equal(leaned,6)
  })
})

test('barrels on a Massey pass well clear of the driver',()=>{
  for(const car of cars.filter(c=>c.id.startsWith('massey'))){
    const {root}=makeVehicle(car,makeTune(car)), driver=figure(root,car.id), f=mountFor(car.id)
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
