import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Kitchen, atTable } from '../src/bakery-kitchen'
import { view as atGrill } from '../src/bakery-fry'
import { home, view as atBasin } from '../src/bakery-mix'
import { Bakery } from '../src/bakery'
import { barn, door, pane, room, table } from '../src/bakery-plan'
import { bench, range } from '../src/bakery-range'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { brings, parcels } from '../src/farm-parcels'
import { road624 } from '../src/road-624'
import { MissionCut, type FilmOptions, type KitShot } from '../src/mission-cut'
import { missionKit } from '../src/mission-kit'
import type { LensTheatre } from '../src/mission-lens'
import { houseGap } from '../src/mission-ground'
import { MeadowPlan } from '../src/meadow-plan'
import { makeScenery } from '../src/scenery'

// The valley and the ground as main.ts gives them to a visit of the story.
const parcel=parcels.find(([kind])=>kind==='astunBarn')!,ground=drivingSurface(road624)
const field=(more:object={})=>({root:new T.Group(),track:road624,ground,draw(){},...more}) as unknown as FieldContext
const kitchen=()=>new Kitchen(field(),()=>undefined)

test('the lummur are baked in the barn of Ástún: it stands on its place on the map, and is as big as it is there',()=>{
  const k=kitchen(),[,lat,lon,bearing,wide,long]=parcel,turn=(180-bearing)*Math.PI/180
  const mid=k.world((barn.west+barn.east)/2,0,barn.mid),x=(lon-road624.lon)*45400,z=(road624.lat-lat)*111500
  assert.ok(Math.hypot(mid.x-x,mid.z-z)<.01,'its middle is '+Math.hypot(mid.x-x,mid.z-z).toFixed(2)+' m off')
  assert.ok(Math.abs(barn.east-barn.west+2*barn.wall-long)<.05&&Math.abs(barn.south-barn.north+2*barn.wall-wide)<.15)
  // Its long side lies as the barn's does, and the big door looks where the workshop's door looks.
  const east=k.world(barn.east,0,barn.mid).sub(mid).normalize()
  assert.ok(Math.abs(east.x-Math.sin(turn))+Math.abs(east.z-Math.cos(turn))<.001)
  // Table, counter, grill and whoever works at them are within its walls.
  for(const [px,pz] of [[-table.half,table.z],[table.half,table.z],[bench.x-bench.half,bench.z-bench.deep],[range.x+range.half,range.z-range.deep],[atTable.eye[0],atTable.eye[2]],[atGrill.eye[0],atGrill.eye[2]]])
    assert.ok(px>barn.west&&px<barn.east&&pz>barn.north&&pz<barn.south,px+' '+pz)
  assert.equal(barn.north,-room.z);assert.equal(barn.east,room.x)
  assert.ok(pane.x0>barn.west&&pane.x1<barn.east&&door.z0>barn.north&&door.z1<barn.south&&door.high<barn.eaves)
  k.dispose()
})

test('its floor lies clear of the meadow, no step above the yard, and the meadow hears where it stands',()=>{
  const stands:T.Object3D[]=[],game=new Bakery(field({stand:(things:readonly T.Object3D[])=>{stands.push(...things)}}),false,()=>''),{k}=game
  let high=-9,low=9
  for(let x=barn.west;x<=barn.east;x+=.5)for(let z=barn.north;z<=barn.south;z+=.5){const y=k.meadow(x,z);high=Math.max(high,y);low=Math.min(low,y)}
  assert.ok(high<-.06,'the meadow is at '+high.toFixed(2)+' m');assert.ok(low>-.6,'the floor hangs '+(-low).toFixed(2)+' m over the ground')
  // In front of the big door, where one walks in.
  const step=k.meadow(barn.east+1.2,(door.z0+door.z1)/2)
  assert.ok(step>-.45&&step<.05,'the yard before the door is at '+step.toFixed(2)+' m')
  // What keeps the grass down is what one walks on: straight down from knee height, from corner to corner and out through the door to the end of the ramp.
  const soil=new T.PlaneGeometry(1,1);soil.computeBoundingSphere()
  const plan=new MeadowPlan([new T.Mesh(soil,new T.ShaderMaterial())],stands),solid=(plan as unknown as {blocks:{mesh:T.Mesh}[]}).blocks.map(b=>b.mesh)
  const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),from=new T.Vector3()
  const under=(x:number,z:number)=>{ray.set(k.world(x,.45,z,from),down);ray.far=2;const [hit]=ray.intersectObjects(solid,false);return hit?.45-hit.distance:-9},walk=(x:number,z:number)=>Math.max(under(x,z),under(x+.02,z))
  for(const x of [barn.west+.2,-6,-1.2,barn.east-.2])for(const z of [barn.north+.75,1.6,barn.south-.75])assert.ok(under(x,z)>-.05,'grass would grow at '+x+' '+z)
  for(const z of [door.z0+.15,(door.z0+door.z1)/2,door.z1-.15]) {
    let was=walk(barn.east-.5,z)
    // The joints of the floor are narrower than a foot.
    for(let x=barn.east-.4;x<barn.east+1.4;x+=.05){const y=walk(x,z);assert.ok(Math.abs(y-was)<.02,'a step or a hole in the door at '+x.toFixed(2)+' '+z.toFixed(2)+': '+was.toFixed(2)+' to '+y.toFixed(2));was=y}
    assert.ok(was-k.meadow(barn.east+1.5,z)<.35,'a step of '+(was-k.meadow(barn.east+1.5,z)).toFixed(2)+' m from the ramp to the yard')
  }
  plan.dispose();soil.dispose();game.dispose()
})

// That main.ts says which of the two it is, and hands the answer on to the valley and to the lens, is for the compiler to see: neither may be left out.
test('the farm stands whole on the drive there, and only the visit itself brings the barn',()=>{
  assert.equal(brings('bakery',false),'astunBarn')
  assert.equal(brings('bakery',true),undefined,'one would drive into a wall that nobody sees')
  for(const visit of ['shepherd','kubb',undefined])assert.equal(brings(visit,false),undefined)
})

test('whoever leaves the opening film outside does not come in through the wall',()=>{
  // Each of them comes to a new barn: nobody stands in his place because the one before has put him there.
  for(const skip of [undefined,.6,1.15,2.4,4.2,5.0,6.2]) {
    const ctx=field(),kit=missionKit(ctx);let shots:readonly KitShot[]=[],options:FilmOptions={}
    kit.film=(s,o={})=>{shots=s;options=o}
    const game=new Bakery(ctx,false,()=>''),{k}=game,wiped:string[]=[],room_=new T.Matrix4().copy(k.house.matrixWorld).invert(),p=new T.Vector3()
    const eye=k.world(...atBasin.eye),aim=k.world(...atBasin.aim),{root:him}=k.gummi.figure
    const off=()=>Math.hypot(him.position.x-home.x,him.position.z-home.z)
    assert.ok(off()>.5,'he waves from the hatch when it begins');assert.ok(!k.blue.root.visible)
    let over=0,t=0
    const theatre={begin:(kind:string)=>{wiped.push(kind)},update(){},end(){},wait(){},stock(){},covered:false,running:false,progress:undefined} as unknown as LensTheatre
    const cut=new MissionCut((x,z)=>ground(x,z),{theatre,keep:()=>true,wipes:['bale'],gap:houseGap(road624,'astunBarn')})
    cut.frame(1/60,false);cut.shown(cut.view(eye,aim,atBasin.fov,1/60))
    cut.film(shots,{...options,after:()=>{over++;options.after?.()}})
    wiped.length=0
    for(let i=0;i<12*60&&(!over||i<10);i++) {
      cut.frame(1/60,skip!==undefined&&t>skip)
      const view=cut.view(eye,aim,atBasin.fov,1/60);cut.shown(view);t+=1/60
      k.gummi.update(1/60)
      p.copy(view.eye).applyMatrix4(room_)
      // Within half a metre of the long wall there is one way: the hatch.
      if(Math.abs(p.z-barn.north)<.5&&p.x>barn.west-1&&p.x<barn.east+1)
        assert.ok(p.x>pane.x0&&p.x<pane.x1&&p.y>pane.y0&&p.y<pane.y1,'left at '+skip+' s, the lens is in the wall at '+p.toArray().map(v=>v.toFixed(2)))
    }
    assert.equal(over,1,'left at '+skip+' s')
    assert.deepEqual(wiped,skip===undefined?[]:['fade'],'left at '+skip+' s')
    // The lens is at the table from here on, and so is he: nobody slides through its first picture.
    assert.ok(off()<.01&&Math.abs(him.rotation.y-home.yaw)<.03,'left at '+skip+' s, he is '+off().toFixed(2)+' m from his place')
    assert.ok(k.blue.root.visible&&k.red.root.visible)
    game.dispose()
  }
})

test('the farm leaves its own barn out for the mission, and nothing else',()=>{
  const mid=new T.Vector3((parcel[2]-road624.lon)*45400,0,(road624.lat-parcel[1])*111500),p=new T.Vector3(),m=new T.Matrix4()
  // Everything with its name, its size and its place, and every single copy of what stands there many times.
  const things=(without?:string)=>{
    const list=new Map<string,T.Vector3|undefined>(),world=makeScenery(road624,'sunset',false,without),add=(line:string,at?:T.Vector3)=>{let k=line,n=1;while(list.has(k))k=line+' #'+ ++n;list.set(k,at)}
    world.updateMatrixWorld(true)
    world.traverse(o=>{
      const size=o instanceof T.Mesh?' '+o.geometry.attributes.position?.count:''
      if(o instanceof T.InstancedMesh)for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);p.setFromMatrixPosition(m);add(o.name+size+' '+m.elements.map(v=>v.toFixed(2)),p.clone())}
      else add((o.name||o.type)+size+' '+p.setFromMatrixPosition(o.matrixWorld).toArray().map(v=>v.toFixed(1)),p.lengthSq()>1?p.clone():undefined)
    })
    return list
  }
  const all=things(),less=things('astunBarn'),shade=/^Farm contact shadows /
  const near=(at:T.Vector3|undefined)=>!!at&&Math.hypot(at.x-mid.x,at.z-mid.z)<11
  for(const line of less.keys())assert.ok(all.has(line)||shade.test(line),'new or moved: '+line)
  const gone=[...all].filter(([line])=>!less.has(line)&&!shade.test(line))
  assert.ok(gone.some(([line])=>line.startsWith('Ástún · barn')),'it stands there twice')
  for(const [line,at] of gone)assert.ok(line.startsWith('Ástún · barn')||near(at),'gone with it: '+line)
})

test('no house but the one it has brought is in the way of the lens',()=>{
  const [,lat,lon]=parcel,x=(lon-road624.lon)*45400,z=(road624.lat-lat)*111500,home=parcels.find(([kind])=>kind==='astun')!,hx=(home[2]-road624.lon)*45400,hz=(road624.lat-home[1])*111500
  assert.equal(houseGap(road624)(x,z),0);assert.ok(houseGap(road624,'astunBarn')(x,z)>5)
  assert.equal(houseGap(road624,'astunBarn')(hx,hz),0)
})

// Two faces in one plane flicker: timber, plaster and red frame meet at the hatch, right beside whoever is baking.
test('nothing else lies in the plane of the timber in the hatch and in the big door',()=>{
  const ctx=field(),k=new Kitchen(ctx,()=>undefined),ray=new T.Raycaster(),from=new T.Vector3(),way=new T.Vector3();ctx.root.updateMatrixWorld(true)
  const walls:T.Mesh[]=[];ctx.root.traverse(o=>{if(o instanceof T.Mesh&&/^Barn/.test(o.name))walls.push(o)})
  let looks=0
  const look=(x:number,y:number,z:number,dx:number,dy:number,dz:number)=>{
    k.world(x,y,z,from);ray.set(from,k.world(x+dx,y+dy,z+dz,way).sub(from).normalize());ray.far=3
    // The rounded edges do not count: there two faces only cross.
    const [a,b]=ray.intersectObjects(walls,false).filter(h=>way.copy(h.face!.normal).transformDirection(h.object.matrixWorld).dot(ray.ray.direction)<-.995);if(!a)return
    looks++
    assert.ok(!b||b.distance-a.distance>.0015,'two faces in one plane, seen from '+[x,y,z].map(v=>v.toFixed(3)).join(' ')+' towards '+[dx,dy,dz])
  }
  const cx=(pane.x0+pane.x1)/2+.013,cy=(pane.y0+pane.y1)/2+.017,mid=(door.z0+door.z1)/2+.013
  for(let d=.02;d<barn.wall+.05;d+=.009) {
    for(const y of [cy-.4,cy,cy+.4])for(const s of [-1,1])look(cx,y,barn.north-d,s,0,0)
    for(const x of [cx-.6,cx,cx+.6])for(const s of [-1,1])look(x,cy,barn.north-d,0,s,0)
    for(const y of [.5,1.31,2.2])for(const s of [-1,1])look(barn.east+d,y,mid,0,0,s)
    for(const z of [mid-1,mid,mid+1])look(barn.east+d,1.3,z,0,1,0)
  }
  assert.ok(looks>400,'only '+looks+' looks met a wall')
  k.dispose()
})
