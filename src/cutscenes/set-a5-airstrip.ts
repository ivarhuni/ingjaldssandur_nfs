import { fastNormals } from '../fast-normals'
import * as T from 'three'
import { airstrip, airstripFrame } from '../airstrip'
import { cars, makeTune } from '../cars'
import { coachOf } from '../coachwork'
import { sceneActs, type Act, type ActorId, type MarkId, type Shot } from '../cutscene'
import { heroPose, makeHeroes, tappedActs, type HeroId, type HeroPose } from '../cutscene-actors'
import { emptySeat } from '../cutscene-cast'
import { place, type Pose } from '../cutscene-camera'
import { railDistance, railSpeed, settle, type Rail, type SceneSet, type SetBuilder } from '../cutscene-set'
import { DuvetCover } from '../duvet-cover'
import { FarmKit } from '../farm-kit'
import type { FieldContext } from '../field'
import { Kolla, kollaAt, track } from '../kolla-ghost'
import { neon as neonBook } from '../neon-save'
import { withPlate } from '../plates'
import { road624 } from '../road-624'
import { dippedBeams } from '../roam-lights'
import { Shadows } from '../shadows'
import { Parts } from '../story-machinery-parts'
import type { Car, VehicleModel } from '../types'
import { makeVehicle } from '../vehicle'
import { makeCabin } from './cabin'
import { marksA5 } from './marks-a5'
import { Glows, neon, neonSign, Puffs } from './night-lights'

// The verge of the old airstrip at night, in fog, for "Vaktin": the CX-30 dark
// beside a stack of bales, the chevrons of the strip at a tenth, Logi's Lancer
// forty metres off, and a boot with more in it than turnips.
const {smoothstep:smooth,lerp,clamp}=T.MathUtils
const hash=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s)}
/** Up over a seconds from `at`, held until `until`, down over b. */
const window=(t:number,at:number,until:number,a=.2,b=.2)=>smooth(t,at,at+a)-smooth(t,until,until+b)

// ---------- the tailgate ----------
// The road model is one painted shell. The tailgate is cut out of it along its
// own seam (r_gate and hem_rear in art/blender/fleet/cx30.py) and hung on the
// roof, so what opens is the car's own paint, glass, lamps and plate, and shut
// it is the car that was there before.
// Without its file (coachwork.ts) the car is the old one, with a higher sill.
type Plane=(x:number,y:number,z:number)=>number
/** Points on one side of the car, from its middle out. */
type Row=readonly (readonly [x:number,y:number,z:number])[]
type Seam={y:number,z:number,sill:number,planes:readonly Plane[],
  /** How far ahead of the old car's the boot lies: the new tail is shorter. */
  ahead:number,
  /** What hides the back of the paint: a felt sheet on the lid and its two stays, the rubber round the hole, the steel along its sill. */
  felt:readonly Row[], stay:Row, seal:Row, lip:readonly Row[]}
/** Where the boot's own frame has the sill: what lies in it is placed against this. */
const floor=.628
const across=(y:number,xs:readonly number[],zs:readonly number[]):Row=>xs.map((x,i)=>[x,y,zs[i]])
const seams={
  modelled:{y:1.415,z:1.6,sill:.547,ahead:.075,
    felt:([[.575,2.134,2.114,2.089,2.055,2.034],[.64,2.096,2.076,2.071,2.038,2.017],[.79,2.078,2.058,2.033,1.999,1.979],[.93,2.048,2.028,2.003,1.969,1.948]] as const).map(([y,...z])=>across(y,[0,.3,.46,.58,.63],z)),
    stay:[[.6,.93,1.941],[.525,1.37,1.56]], seal:[[.612,.552,2.077],[.684,.592,2.032],[.708,.8,1.964],[.695,.94,1.943],[.65,1.12,1.798],[.575,1.385,1.577]],
    lip:[across(.54,[0,.3,.46,.58,.655],[2.178,2.158,2.133,2.1,2.067]),across(.54,[0,.3,.46,.58,.655],[2.09,2.07,2.045,2.012,1.979])], planes:[
    ...[-1,1].flatMap((s):Plane[]=>[
      x=>.718-s*x, (x,y)=>.718-(y-.86)*.26-s*x, (x,y)=>.718-(.78-y)*.119-s*x,
      // Its lower corners are round.
      (x,y)=>.625-s*x+(y-.547)*1.9,
    ]),
    (_,y)=>y-.547, (_,_y,z)=>z-1.6,
  ] as readonly Plane[]},
  plain:{y:1.425,z:1.385,sill:floor,ahead:0,
    felt:[across(.64,[0,.6],[2.15,2.15]),across(.69,[0,.6],[2.13,2.13]),across(.93,[0,.6],[2.115,2.115])],
    stay:[[.6,.92,2.06],[.52,1.38,1.46]], seal:[[.676,floor,2.17],[.676,.92,2.1],[.6,1.38,1.5]], lip:[across(.616,[0,.65],[2.18,2.18]),across(.616,[0,.65],[2.11,2.11])], planes:[
    x=>.682-x, x=>.682+x, (x,y)=>.682-(y-.93)*.2-x, (x,y)=>.682-(y-.93)*.2+x,
    (_,y)=>y-floor, (_,y,z)=>z-1.385-(1.465-y)*.32,
  ] as readonly Plane[]},
} satisfies Record<string,Seam>
type Corner=number[]
function cutAt(poly:Corner[],plane:Plane):[inside:Corner[],outside:Corner[]] {
  const inside:Corner[]=[], outside:Corner[]=[]
  poly.forEach((a,i)=>{
    const b=poly[(i+1)%poly.length], da=plane(a[0],a[1],a[2]), db=plane(b[0],b[1],b[2])
    ;(da>=0?inside:outside).push(a)
    if((da>=0)===(db>=0))return
    const k=da/(da-db), c=a.map((v,j)=>v+(b[j]-v)*k)
    inside.push(c)
    outside.push(c)
  })
  return [inside,outside]
}
function halve(source:T.BufferGeometry,planes:readonly Plane[]) {
  const names=Object.keys(source.attributes), sizes=names.map(n=>source.attributes[n].itemSize)
  const index=source.index!.array, count=source.attributes.position.count
  const corner=(i:number)=>names.flatMap((n,k)=>Array.from({length:sizes[k]},(_,j)=>source.attributes[n].array[sizes[k]*i+j] as number))
  const kept:number[]=[], extra:Corner[]=[], lid:Corner[]=[], lidIndex:number[]=[], seen=new Map<number,number>()
  const fan=(poly:Corner[],into:Corner[],indices:number[],base:number)=>{
    const first=base+into.length
    into.push(...poly)
    for(let i=2;i<poly.length;i++)indices.push(first,first+i-1,first+i)
  }
  const p=names.indexOf('position')
  if(p!==0)throw new Error('position comes first')
  for(let i=0;i<index.length;i+=3) {
    const ids=[index[i],index[i+1],index[i+2]], at=ids.map(j=>[0,1,2].map(k=>source.attributes.position.array[3*j+k] as number))
    if(planes.some(plane=>at.every(([x,y,z])=>plane(x,y,z)<0))){kept.push(...ids);continue}
    if(planes.every(plane=>at.every(([x,y,z])=>plane(x,y,z)>=0))) {
      for(const j of ids) {
        let own=seen.get(j)
        if(own===undefined){seen.set(j,own=lid.length);lid.push(corner(j))}
        lidIndex.push(own)
      }
      continue
    }
    let rest=ids.map(corner)
    for(const plane of planes) {
      const [inside,outside]=cutAt(rest,plane)
      if(outside.length>2)fan(outside,extra,kept,count)
      rest=inside
      if(rest.length<3)break
    }
    if(rest.length>2)fan(rest,lid,lidIndex,0)
  }
  const build=(base:T.BufferGeometry|undefined,corners:Corner[],indices:number[])=>{
    const g=new T.BufferGeometry()
    let from=0
    for(const [k,n] of names.entries()) {
      const size=sizes[k], old=base?Array.from(base.attributes[n].array as ArrayLike<number>):[]
      for(const c of corners)for(let j=0;j<size;j++)old.push(c[from+j])
      g.setAttribute(n,new T.Float32BufferAttribute(old,size))
      from+=size
    }
    g.setIndex(indices)
    return g
  }
  return lid.length?{body:build(source,extra,kept),lid:build(undefined,lid,lidIndex)}:undefined
}

/** A thin sheet through rows of points, the other side of the car mirrored. */
function sheet(rows:readonly Row[]) {
  const all=rows.map(row=>[...row.filter(([x])=>x).map(([x,y,z])=>[-x,y,z]).reverse(),...row]), wide=all[0].length, g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(all.flat(2),3))
  g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(all.length*wide*2),2))
  g.setIndex(all.slice(1).flatMap((_,r)=>Array.from({length:wide-1},(_,c)=>{const a=r*wide+c, b=a+wide;return [a,a+1,b,a+1,b+1,b]}).flat()))
  return fastNormals(g)
}

export interface Tailgate {
  /** Radians the lid stands open. 0 is shut. */
  open(angle:number):void
  /** In the shell's own coordinates, for what lies in the boot. */
  readonly boot:T.Group
}
/** Cuts and hangs the tailgate of a CX-30. Call it once, before the car is prepared. */
export function tailgate(model:VehicleModel):Tailgate {
  const seam:Seam=coachOf('cx30')?seams.modelled:seams.plain
  const shell=model.lamps.frame as T.Group, swing=new T.Group(), lid=new T.Group(), boot=new T.Group()
  swing.name='CX-30 · tailgate'
  boot.name='CX-30 · boot'
  swing.position.set(0,seam.y,seam.z)
  lid.position.set(0,-seam.y,-seam.z)
  boot.position.set(0,seam.sill-floor,-seam.ahead)
  swing.add(lid)
  for(const part of [...shell.children]) {
    if(!(part instanceof T.Mesh))continue
    if(part.name==='Rear wiper'){lid.add(part);continue}
    if(!part.geometry.index || part.name==='Boost exhaust')continue
    const halves=halve(part.geometry,seam.planes)
    if(!halves)continue
    part.geometry=halves.body
    const own=new T.Mesh(halves.lid,part.material)
    own.name=part.name
    own.castShadow=part.castShadow
    own.receiveShadow=part.receiveShadow
    lid.add(own)
  }
  // Behind the paint: a dark lining on the lid, a rubber seal round the hole and
  // the boot itself, which the open lid would otherwise show the road through.
  const lining=new Parts(), rubber=0x0b0f15, felt=0x161d27
  // The boot stands lower and further ahead than the shell it is measured on.
  const inBoot=([x,y,z]:Row[number]):[number,number,number]=>[x,y-boot.position.y,z-boot.position.z]
  const bars=(p:Parts,hex:number,r:number,row:Row)=>{
    for(const s of [-1,1])row.slice(1).forEach(([x,y,z],i)=>p.bar(hex,r,[s*row[i][0],row[i][1],row[i][2]],[s*x,y,z],6))
  }
  lining.add(felt,sheet(seam.felt))
  bars(lining,felt,.028,seam.stay)
  const solid=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  lining.finish(lid,'CX-30 · lid lining',solid)
  const well=new Parts()
  well.box(felt,[1.26,.04,.86],[0,.6,1.71],.01)
  well.box(felt,[1.26,.46,.05],[0,.8,1.3],.02)
  for(const s of [-1,1])well.box(felt,[.04,.34,.84],[s*.645,.76,1.71],.01)
  bars(well,rubber,.013,seam.seal.map(inBoot))
  well.add(0x59646f,sheet(seam.lip.map(row=>row.map(inBoot))))
  well.finish(boot,'CX-30 · boot lining',solid)
  shell.add(swing,boot)
  return {boot,open(angle) {
    swing.rotation.x=-angle
    // Shut, nothing of the boot is worth a draw.
    boot.visible=angle>.002
  }}
}

// ---------- turnips ----------
/** One of Una's turnips, purple above, cream below, with the stubs of its leaves.
 *  `size` is its radius in metres; axis points at the leaves. */
export function turnip(p:Parts,[x,y,z]:readonly [number,number,number],size:number,axis:readonly [number,number,number]=[0,1,0],light=1) {
  const way=new T.Vector3(...axis).normalize(), turn=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),way)
  const tone=(hex:number)=>new T.Color(hex).multiplyScalar(light).getHex()
  const put=(hex:number,g:T.BufferGeometry)=>p.add(tone(hex),g.applyQuaternion(turn).translate(x,y,z))
  const profile=(rows:readonly (readonly [r:number,y:number])[])=>new T.LatheGeometry(rows.map(([r,h])=>new T.Vector2(r*size,h*size)),14)
  put(0xf3dfae,profile([[0,-1.5],[.07,-1.3],[.3,-.98],[.72,-.66],[.95,-.3],[1,.04]]))
  put(0x9a4f8e,profile([[1,.04],[.97,.32],[.78,.66],[.46,.86],[.2,.92],[0,.93]]))
  for(let i=0;i<5;i++) {
    const a=i*2.4, r=.13*size, lean=.42+.2*hash(i+size*31)
    const from=new T.Vector3(r*Math.cos(a),.88*size,r*Math.sin(a)), to=new T.Vector3((.13+lean)*size*Math.cos(a),(1.45+.5*hash(i+7))*size,(.13+lean)*size*Math.sin(a))
    const leaf=new T.CylinderGeometry(.045*size,.09*size,from.distanceTo(to),5).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),to.clone().sub(from).normalize())).translate(...from.clone().lerp(to,.5).toArray())
    put(i%2?0x5f9a3c:0x7fb74e,leaf)
  }
}

/** The sack in the boot: hessian, its mouth rolled down, and what it is full of.
 *  Lit by the little lamp in the boot, which is baked into its colours. */
export function sackOfTurnips() {
  const root=new T.Group(), roll=new T.Group(), p=new Parts(), loose=new Parts()
  const sack=new T.LatheGeometry([[0,0],[.2,.005],[.27,.05],[.285,.16],[.25,.27],[.215,.315],[.235,.335],[.225,.36],[.19,.35],[.17,.3]].map(([r,y])=>new T.Vector2(r,y)),22)
  const at=sack.attributes.position
  for(let i=0;i<at.count;i++) {
    const a=Math.atan2(at.getZ(i),at.getX(i)), y=at.getY(i), k=1+.05*Math.sin(5*a+y*9)+.035*Math.sin(11*a-y*21)
    at.setXYZ(i,at.getX(i)*k,y+.012*Math.sin(4*a),at.getZ(i)*k)
  }
  fastNormals(sack)
  p.add(0xa9814e,sack)
  for(const [x,y,z,size,ax,az] of [[.05,.37,.09,.082,.5,.5],[-.1,.36,.05,.075,-.6,.4],[0,.42,-.06,.08,.1,.2],[.13,.35,-.05,.07,.8,-.1],[-.08,.36,-.12,.07,-.4,-.5]] as const)
    turnip(p,[x,y,z],size,[ax,1,az])
  root.add(roll)
  const lit=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x59371a})
  p.finish(roll,'Sack of turnips',lit)
  // Two that got out: one leans on the sill, where the lid is ajar.
  const spare=new T.Group()
  turnip(loose,[0,0,0],.084,[.86,.25,.5])
  loose.finish(spare,'A turnip on the sill',lit)
  root.add(spare)
  return {root,roll,spare}
}

// ---------- air ----------
/** Banks of fog that lie over the ground and drift, brighter where they are thick. */
export function fogBanks(ground:(x:number,z:number)=>number,centre:{x:number,z:number},count=54,reach=34,/** They stay where they are in the valley while the centre moves through them. */still=false) {
  const banks=new Puffs(count,0x8fa9cc,'Cutscene · fog banks')
  return {mesh:banks.mesh,frame(t:number,eye:T.Vector3,thick=1) {
    const wrap=(v:number,span:number)=>((v+span)%(2*span)+2*span)%(2*span)-span
    for(let i=0;i<count;i++) {
      const drift=.32+.3*hash(i+.6)
      const dx=wrap(hash(i)*2*reach+t*drift-(still?centre.x:0),reach), dz=wrap(hash(i+.31)*2*reach+t*.11-(still?centre.z:0),reach)
      const x=centre.x+dx, z=centre.z+dz, size=2.4+4.4*hash(i+.7)
      const y=ground(x,z)+.25*size+.8*hash(i+.2)
      const near=Math.hypot(x-eye.x,y-eye.y,z-eye.z)
      // Born and gone at the rim, and never a grey sheet across the lens.
      const rim=1-smooth(Math.hypot(dx,dz),reach*.72,reach), open=smooth(near,size*.75,size*1.9)
      banks.set(i,x,y,z,size,thick*(.055+.055*hash(i+.9))*rim*open)
    }
    banks.commit()
  }}
}
/** The fog closes over the valley: everything past it is the fog's own colour, thinning towards the zenith. */
function fogDome(radius=74) {
  const g=new T.SphereGeometry(radius,28,14,0,2*Math.PI,0,Math.PI*.56), at=g.attributes.position, colour=new Float32Array(at.count*4)
  for(let i=0;i<at.count;i++)colour[4*i+3]=1-.86*smooth(at.getY(i)/radius,.12,.78)
  g.setAttribute('color',new T.BufferAttribute(colour,4))
  const dome=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.BackSide,fog:true}))
  dome.name='Cutscene · fog overhead'
  dome.frustumCulled=false
  dome.renderOrder=-2
  return dome
}
/** Two cones of light in fog. Seen from beside they are walls, from ahead two suns. */
export function fogLamps(model:VehicleModel) {
  const root=new T.Group(), long=30, {front}=model.lamps
  root.name='Cutscene · headlights in fog'
  const uniforms={power:{value:0},clock:{value:0}}
  const material=new T.ShaderMaterial({uniforms,
    vertexShader:'varying vec3 n,v;varying float d;varying vec3 at;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;d=-position.z/'+long.toFixed(1)+';at=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader:`uniform float power,clock;varying vec3 n,v,at;varying float d;
      void main(){
        float edge=pow(abs(dot(normalize(n),normalize(v))),1.6);
        float swirl=.78+.22*sin(at.x*1.7+clock*.9+sin(at.z*1.3-clock*.5)*1.4)*sin(at.y*2.3-clock*.4+at.z*.8);
        float fall=pow(1.-clamp(d,0.,1.),1.7);
        float mist=(.21*fall+.42*exp(-15.*d))*swirl;
        gl_FragColor=vec4(1.,.93,.78,edge*mist*power);
        #include <colorspace_fragment>
      }`,
    blending:T.AdditiveBlending,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false})
  material.forceSinglePass=true
  for(const s of [-1,1]) {
    const cone=new T.Mesh(new T.CylinderGeometry(3.1,.11,long,36,14,true).translate(0,long/2,0).rotateX(-Math.PI/2),material)
    cone.position.set(s*front[0],front[1],front[2]-.02)
    cone.rotation.set(-.028,-s*.03,0)
    cone.renderOrder=4
    cone.frustumCulled=false
    root.add(cone)
  }
  return {root,frame(power:number,t:number) {
    root.visible=power>.003
    uniforms.power.value=power
    uniforms.clock.value=t
  }}
}

/** The car's own lamps, all of them, as one dimmer. A parked car on watch is dark. */
export function lampSwitch(model:VehicleModel) {
  const names=new Set(['Projectors','Running lamps','Stop lamps','Turn signals']), seen=new Map<T.MeshBasicMaterial,T.Color>(), glows:T.Sprite[]=[]
  model.root.traverse(o=>{
    if(o instanceof T.Sprite)glows.push(o)
    else if(o instanceof T.Mesh && names.has((o.material as T.Material).name)) {
      const m=o.material as T.MeshBasicMaterial
      if(!seen.has(m))seen.set(m,m.color.clone())
    }
  })
  return (head:number,tail:number)=>{
    for(const [m,base] of seen) {
      const k=/Stop/.test(m.name)?tail:head
      m.color.copy(base).multiplyScalar(.045+.955*k)
    }
    for(const s of glows)s.visible=(/Head/.test(s.name)?head:tail)>.04
  }
}

/** The headland across the fjord is seven kilometres off and carries a haze of its own, so in
 *  a fog it hangs in the air by itself. This takes it out, and returns the way back. */
export function noFarShore(root:T.Object3D) {
  const shore=root.parent?.getObjectByName('Sauðanes | Önundarfjörður')
  if(shore)shore.visible=false
  return ()=>{if(shore)shore.visible=true}
}

// ---------- the chevrons of the strip ----------
// The strip's own neon, dimmed for the watch. The valley's row is switched off
// while the scene runs and this one, on the same marks, takes its place.
function chevrons(ground:(x:number,z:number)=>number,glows:Glows) {
  const root=new T.Group(), runway=airstripFrame(road624), step=(airstrip.length-120)/27
  root.name='Cutscene · dim chevrons'
  const north=Math.atan2(-runway.forward.x,-runway.forward.z)
  const row=Array.from({length:12},(_,k)=>{
    const along=75+k*step, {x,z}=runway.at(along), y=ground(x,z)+.17
    const sign=neonSign([[[-6,-3.4],[-3,0],[0,3.4],[3,0],[6,-3.4]]],neon.strip,.1,7)
    // Drawn standing, laid flat, and turned to point at the sea.
    sign.root.rotation.set(-Math.PI/2,north,0,'YXZ')
    sign.root.position.set(x,y,z)
    root.add(sign.root)
    const halo=glows.add(neon.strip,7.5,0,x,y+.5,z,0,0)
    return {x,y,z,sign,halo}
  })
  return {root,row,frame(eye:T.Vector3,level:(k:number,x:number,z:number)=>number) {
    row.forEach((c,k)=>{
      const d=Math.hypot(c.x-eye.x,c.z-eye.z), veil=Math.exp(-((d/46)**2)), power=level(k,c.x,c.z)
      c.sign.root.visible=veil>.02
      c.sign.level=power*veil
      glows.dim(c.halo,.62*power*(.25+.75*veil)*Number(d<95))
    })
  }}
}

// ---------- on the dash ----------
/** Three empty bowls, a spoon, and the handset they are sitting on. +z ahead. */
function supper() {
  const root=new T.Group(), p=new Parts(), solid=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  root.name='Vaktin · three bowls'
  // The handset lies across the pad, talk key down under the stack.
  p.box(0x1b222c,[.175,.036,.066],[.075,.991,.62],.01)
  p.box(0x2b3542,[.05,.04,.07],[.125,.992,.62],.008)
  for(let i=0;i<5;i++)p.box(0x0c1016,[.004,.014,.05],[.045+i*.011,.993,.632])
  p.bar(0x0f141b,.0075,[.16,.995,.612],[.262,1.013,.602],7,.004)
  p.box(0xffb51c,[.03,.012,.004],[.123,.99,.6555])
  p.finish(root,'Vaktin · handset',solid)
  const stack=new T.Group(), bowls=new Parts()
  stack.position.set(-.012,1.006,.618)
  stack.rotation.set(.05,0,.085)
  const shape=(y:number)=>new T.LatheGeometry(([[0,.004],[.04,.004],[.043,0],[.052,0],[.055,.01],[.085,.036],[.099,.074],[.104,.077],[.106,.073],[.092,.032],[.05,.004]] as const)
    .map(([r,h])=>new T.Vector2(r,h)),30).translate(0,y,0)
  for(const [i,[hex,rim]] of ([[0x3f7fb8,0xf4efe2],[0xf0e7d2,0xc23a34],[0xe2a52c,0xf4efe2]] as const).entries()) {
    const y=i*.0315
    bowls.add(hex,shape(y))
    bowls.add(rim,new T.TorusGeometry(.105,.0042,6,34).rotateX(Math.PI/2).translate(0,y+.0755,0))
  }
  // What is left of the soup.
  bowls.add(0xb99a3a,new T.CircleGeometry(.05,18).rotateX(-Math.PI/2).translate(0,.0315*2+.011,0))
  bowls.finish(stack,'Vaktin · bowls',solid)
  const spoon=new T.Group(), s=new Parts()
  s.oval(0xc9d2da,[.021,.006,.03],[0,-.01,0],.9)
  s.bar(0xc9d2da,.0045,[0,0,.012],[0,.15,.075],6,.006)
  s.finish(spoon,'Vaktin · spoon',solid)
  spoon.position.set(.03,.09,-.02)
  stack.add(spoon)
  root.add(stack)
  const lamp=new T.Mesh(new T.SphereGeometry(.0085,10,8),new T.MeshBasicMaterial({color:0xff2415,toneMapped:false}))
  lamp.position.set(.146,1.014,.6535)
  lamp.name='Vaktin · talk lamp'
  root.add(lamp)
  return {root,stack,spoon,lamp}
}
/** Afi's steel thermos, for his fist: +y runs out past the thumb. Centimetres. */
function thermos() {
  const root=new T.Group(), p=new Parts()
  const ring=(hex:number,rows:readonly (readonly [number,number])[])=>p.add(hex,new T.LatheGeometry(rows.map(([r,y])=>new T.Vector2(r,y)),20))
  ring(0x8f9ca8,[[0,-13],[3.3,-13],[3.7,-12.3],[3.7,7.2],[3.2,8.6]])
  ring(0x39434e,[[3.74,-8.4],[3.86,-8.2],[3.86,-5.6],[3.74,-5.4]])
  ring(0xc22230,[[3.1,8.2],[3.55,8.4],[3.5,13.4],[3,14.2],[0,14.3]])
  ring(0xf4efe2,[[3.58,9.4],[3.64,9.5],[3.63,10.2],[3.56,10.3]])
  p.finish(root,'Vaktin · thermos',new T.MeshLambertMaterial({vertexColors:true}))
  return root
}
const thermosGrip={of:'chest',at:[21,41,21],by:'fist',fingers:[-1,0,.32],palm:[-.32,0,-1],elbow:[.8,-1,-.15],curl:[.75,.62,.64,.66,.7]} as const

// ---------- the thing from the boot, far behind the focus ----------
// A lens that holds two faces at four metres turns whatever is at nine into
// soft discs of light. So this one is drawn as those discs.
const outline=[[0,.76,.52],[.34,.74,.46],[-.32,.8,.46],[-.6,.98,.33],[-.74,1.06,.24],[.56,.52,.36],[-.42,.44,.36],[.06,.4,.44],[-.24,.2,.26],[.32,.2,.27],[.62,.24,.24]] as const
function blurred() {
  const mist=new Puffs(outline.length*2,0xdbe7f8,'Vaktin · something pale')
  return {mesh:mist.mesh,frame(home:Pose,at:{x:number,y:number,z:number,way:number,squash:number,level:number}|undefined) {
    if(!at || at.level<=0){mist.commit(0);return}
    outline.forEach(([dx,dy,r],i)=>{
      const p=place(home,[at.x-dx*at.way,at.y+dy*(1-at.squash),at.z])
      mist.set(2*i,p.x,p.y,p.z,r*(1+.35*at.squash),.5*at.level)
      mist.set(2*i+1,p.x,p.y,p.z,r*1.9,.09*at.level)
    })
    mist.commit()
  }}
}

const straws=130, chips=420, dusts=90
export const vaktinSet:SetBuilder=(ctx:FieldContext,scene,given):SceneSet=>{
  const {ground}=ctx, root=new T.Group()
  root.name='Cutscene · '+scene.id
  ctx.root.add(root)
  const start=marksA5['astun.vaktin'], acts=sceneActs(scene)
  const when=(who:ActorId,what:string)=>acts.find(a=>a.who===who&&a.do===what)
  const go=when('car','launch')?.t??scene.total, wake=when('car','ignite')?.t??go
  const rail:Rail={launch:go,at:scene.handoff.liveAt,speed:scene.handoff.speed,jump:4.4}
  const glows=new Glows(90)

  // ---------- the two cars ----------
  const prepare=(car:Car,tune=makeTune(car),own?:VehicleModel)=>{
    const model=own??makeVehicle(car,{...tune,wing:false,neon:false})
    const gate=car.id==='cx30'?tailgate(model):undefined
    ctx.prepareVehicle?.(model)
    Shadows.prepare(model.root)
    if(!model.root.parent)root.add(model.root)
    return {model,gate}
  }
  const {model:saga,gate}=prepare(ctx.car,ctx.tune(ctx.car),given)
  const sagaLamps=lampSwitch(saga), cones=fogLamps(saga), beams=dippedBeams(ctx)
  saga.root.add(cones.root)
  const pool=ctx.root.getObjectByName('Free Roam · dipped beams')
  const lancer=withPlate('lancer','Logi',()=>prepare(cars.find(c=>c.id==='lancer')!).model)
  const lancerLamps=lampSwitch(lancer)
  const home=settle(saga,ground,start.x,start.z,start.yaw)
  const world=([x,y,z]:readonly [number,number,number],out=new T.Vector3())=>place(home,[x,y,z],out)
  // On the far verge, nose towards them, so its windscreen looks across the strip.
  const watch=world([21.5,0,35]), watchYaw=start.yaw+Math.PI+.42
  settle(lancer,ground,watch.x,watch.z,watchYaw)

  // ---------- what is in the boot ----------
  const load=sackOfTurnips()
  load.root.position.set(.16,.62,1.86)
  gate?.boot.add(load.root)
  const lampGlow=glows.add(0xffb765,.62,0,0,0,0,0,0)

  // ---------- the verge ----------
  const kit=new FarmKit(ground,ctx.light), stack=[[-3.6,-.5,0],[-4.9,-.35,0],[-4.24,-.42,1.13],[-3.75,1.35,0],[-6.6,-2.4,0]] as const
  for(const [i,[x,z,up]] of stack.entries()) {
    const p=world([x,0,z]), frame=kit.world.ground(p.x,p.z,Math.PI-start.yaw+[.03,-.05,.02,1.62,.7][i])
    if(up)frame.origin.y+=up
    else frame.shade(1.9,2,.62,'oval')
    kit.bales.push(frame)
  }
  const strip=chevrons(ground,glows), banks=fogBanks(ground,start), dome=fogDome()
  root.add(kit.finish(),strip.root,dome)

  // ---------- the cabin ----------
  const heroes=makeHeroes('rally'), cabin=makeCabin([0x070d15,0x0a121d,0x060c13,0x09111a,0x070e16])
  const seated=new T.Group(), table=supper(), flask=thermos()
  seated.add(cabin.root,heroes.root,table.root)
  for(const who of ['aron','joi'] as const) {
    heroes[who].bust(true)
  }
  heroes.joi.hand(1).add(flask)
  // The lock of the ignition, on the column.
  const lock=new Parts()
  lock.bar(0x0f141c,.05,[.37,.83,.5],[.37,.9,.38],12,.04)
  lock.bar(0x0f141c,.022,[.31,.836,.45],[.2,.832,.425],10)
  lock.bar(0xaab6c1,.017,[.192,.832,.425],[.192,.832,.397],14)
  lock.bar(0x161d27,.012,[.192,.832,.4],[.192,.832,.395],10)
  lock.bar(0x0f141c,.026,[.192,.826,.48],[.192,.83,.415],12)
  // Seen from above, the two of them sit on something, in something.
  lock.box(0x121822,[1.52,.04,2.3],[0,.4,-.45],.01)
  for(const x of [.37,-.37])lock.box(0x1d2735,[.5,.17,.56],[x,.53,.0],.06,.05)
  lock.finish(cabin.root,'Cabin · lock',new T.MeshLambertMaterial({vertexColors:true}))
  // What wakes when the key turns: a ring of light round the lock.
  const woke=new T.MeshBasicMaterial({color:0x7fe0ff,transparent:true,toneMapped:false}), dials=new T.Mesh(new T.TorusGeometry(.031,.0045,8,34).translate(.192,.832,.409),woke)
  dials.name='Cabin · ignition ring'
  cabin.root.add(dials)
  seated.position.set(home.x,home.y-.023,home.z)
  seated.rotation.y=Math.PI-start.yaw
  root.add(seated)
  const inCabin=(x:number,y:number,z:number,out=new T.Vector3())=>out.set(x,y,z).applyAxisAngle(T.Object3D.DEFAULT_UP,seated.rotation.y).add(seated.position)
  const talk=glows.add(0xff2a18,.16,0,0,0,0,0,.6), talkWide=glows.add(0xff2a18,.62,0,0,0,0,0,0)
  glows.move(talk,inCabin(.146,1.014,.67))
  glows.move(talkWide,inCabin(.1,1.02,.7))
  // The dials under their chins and the fog over the bonnet: two lamps the whole
  // scene long, moved between shots, so no shader is ever built again.
  const dash=new T.PointLight(0xffa765,0,2.4,1.5), key=new T.PointLight(0xb9d2ff,0,9,1.1)
  root.add(dash,key)

  // ---------- the ghost ----------
  const kolla=new Kolla(), cover=new DuvetCover(), pale=blurred()
  kolla.dress({lights:true,bells:2,glow:1})
  root.add(kolla.root,cover.mesh,pale.mesh)
  const crossing=track([[-17,25.7],[-9,26],[1,26.6],[11,27.6],[24,29.5]].map(([x,z])=>{const p=world([x,0,z]);return [p.x,p.z] as const}))
  const runs=34.05, pace=8.1
  const stage={track:crossing,distance:(t:number)=>clamp((t-runs)*pace,0,crossing.length),covered:true}
  const wisps=[0xffd54a,0x54e08a,0xff6a5a].map((hex,i)=>({hex,off:[(i-1)*.45,.82+.16*(i%2)] as const,i:glows.add(hex,.85,.011,0,0,0,0,.4)}))
  const shine=glows.add(0xe6efff,2.6,.02,0,0,0,0,0), bulb=glows.add(0xffc94a,.36,0,0,0,0,0,.15), bulbWide=glows.add(0xffa52a,1.1,0,0,0,0,0,0)

  // ---------- the Lancer's torch ----------
  const torch=glows.add(0xfff0c8,.95,.006,0,0,0,0,1), torchWide=glows.add(0xffe0a0,4.6,.05,0,0,0,0,0)
  const inLancer=new T.Vector3(.33,1.02,-.35)
  // It clicks on, off, on, off in shot four and has a fright of its own in shot nine.
  const clicks=[[13.9,14.55],[15.2,16],[32.9,33.4],[34.2,34.55],[35.32,38]] as const

  // ---------- straw on the roof, gravel under the wheels ----------
  // They have hidden a red car under a handful of hay.
  const straw=new T.InstancedMesh(new T.BoxGeometry(.0065,.005,1),new T.MeshLambertMaterial(),straws)
  straw.name='Vaktin · hay on the roof'
  straw.frustumCulled=false
  const blades=Array.from({length:straws},(_,i)=>{
    const front=hash(i+.8)<.2, x=(hash(i)-.5)*(front?1.15:1.05), z=front?-.95-.75*hash(i+.3):.02+1.12*hash(i+.3)
    const crown=front?.985-.05*(x/.6)**2-.05*(-.95-z):1.468-.045*(x/.55)**2-.035*((z-.6)/.6)**2
    straw.setColorAt(i,new T.Color(0xd9bd6b).lerp(new T.Color(0x9c8040),hash(i+.55)))
    return {x,y:crown+.012+.05*hash(i+.9)**2,z,yaw:hash(i+.21)*Math.PI,tip:(hash(i+.4)-.5)*.5,long:.09+.13*hash(i+.12),off:go+.35+1.5*hash(i+.66)}
  })
  const gravel=new Puffs(chips,0x4c463f,'Vaktin · gravel'), dust=new Puffs(dusts,0x8d7f7c,'Vaktin · dust')
  root.add(straw,glows.mesh,gravel.mesh,dust.mesh,banks.mesh)

  // The valley's own row of chevrons rests while this one works, and the night
  // steps back for the lamps.
  neonBook.show({airstrip:'off'})
  const dimmed:(()=>void)[]=[()=>neonBook.show()]
  ctx.root.parent?.traverse(o=>{
    if(o instanceof T.Light && o!==dash && o!==key) {
      const was=o.intensity
      o.intensity*=.62
      dimmed.push(()=>{o.intensity=was})
    }
  })

  const p=new T.Vector3(), q=new T.Vector3(), m=new T.Matrix4(), turn=new T.Quaternion(), size=new T.Vector3()
  const ahead={x:Math.sin(start.yaw),z:-Math.cos(start.yaw)}
  function carAt(t:number):Pose {
    const s=railDistance(rail,t), x=start.x+s*ahead.x, z=start.z+s*ahead.z, front=-saga.axles.front, rear=saga.axles.rear
    const f=ground(x+front*ahead.x,z+front*ahead.z), b=ground(x-rear*ahead.x,z-rear*ahead.z)
    return {x,z,yaw:start.yaw,y:(b*front+f*rear)/(front+rear)+.023}
  }
  // Out of the window past the pillar: the road model is wider than the cabin.
  const seatOf=(who:HeroId,out:boolean)=>{
    const hero=heroes[who], seat=cabin.seats[who], s=who==='joi'?1:-1
    hero.rig.position.set(seat.x+(out?s*.13:0),seat.y-hero.eyeHeight+(out?.07:0),seat.z+(out?.2:0))
  }
  /** How far the lid stands open: a hand's width, up when she pushes, and shut by the start. */
  const falls=go+.34
  const lidAt=(t:number)=>{
    const nudge=.05*window(t,26.72,26.86,.1,.14)+.028*window(t,11.42,11.5,.06,.2)
    const up=smooth(t,27,27.75), down=clamp((t-falls)/.34,0,1), after=t-falls-.34
    const bounce=after>0?.09*Math.exp(-after*9)*Math.abs(Math.sin(after*17)):0
    return Math.max(0,lerp(.155+nudge,1.72+.03*Math.sin((t-27.75)*7)*Math.exp(-Math.max(0,t-27.75)*3),up)*(1-down*down)+bounce)
  }
  /** Something pale: down from the boot, a shake, and away behind the bales. */
  function paleAt(t:number) {
    if(t<28.3||t>30.6)return undefined
    const drop=clamp((t-28.38)/.3,0,1), hop=smooth(t,28.74,29.02), shake=window(t,29.04,29.4,.05,.08), go=Math.max(0,t-29.52)
    const run=go<.3?go*go*7:.63+(go-.3)*4.2
    const x=lerp(-1.25,-1.62,drop)-1.75*hop-run+.05*shake*Math.sin((t-29.04)*31)
    const y=lerp(.62,0,drop*drop)+.34*Math.sin(Math.PI*hop)+.1*Math.abs(Math.sin(go*13))*Number(go>0)
    const squash=.32*window(t,28.64,28.72,.05,.14)+.24*window(t,29,29.05,.04,.1)
    return {x,y,z:-3.1-1.3*hop-.25*run,way:1,squash,level:smooth(t,28.36,28.5)}
  }
  const mark=(id:string)=>{
    const m=(marksA5 as Record<string,{x:number,z:number,yaw:number}>)[id]
    if(!m)throw new Error('No mark '+id)
    return m
  }
  const heads=(who:HeroId,out=new T.Vector3())=>{
    const seat=cabin.seats[who]
    return inCabin(seat.x,seat.y,seat.z,out)
  }
  const spot=new T.Vector3()

  const set:SceneSet={
    root,driver:saga,ground,
    pose(id:MarkId|ActorId,t) {
      if(id==='car')return carAt(t)
      if(id==='rival')return {x:watch.x,z:watch.z,y:ground(watch.x,watch.z),yaw:watchYaw}
      if(id==='aron'||id==='joi'){const h=heads(id);return {x:h.x,y:seated.position.y,z:h.z,yaw:start.yaw}}
      if(id==='kolla'){const k=crossing.at(stage.distance(t));return {x:k.x,z:k.z,y:ground(k.x,k.z),yaw:Math.PI-k.yaw}}
      const m=mark(id)
      return {...m,y:ground(m.x,m.z)}
    },
    look(id,t,out) {
      if(id==='car')return place(carAt(t),[0,.8,0],out)
      if(id==='rival')return out.set(watch.x,ground(watch.x,watch.z)+1,watch.z)
      if(id==='aron'||id==='joi')return heads(id,out)
      if(id==='kolla'){const k=crossing.at(stage.distance(t));return out.set(k.x,ground(k.x,k.z)+.95,k.z)}
      const m=mark(id)
      return out.set(m.x,ground(m.x,m.z)+1.4,m.z)
    },
    rides:id=>id==='car'||id==='aron'||id==='joi',
    speed:t=>railSpeed(rail,t),
    frame(t,dt,shot:Shot,taps,eye) {
      const inside=!!shot.props?.includes('cabin'), heads=!!shot.props?.includes('heads')
      const pose=carAt(t), speed=railSpeed(rail,t), running=t>=wake, lit=smooth(t,wake+.42,wake+.5)
      // ---------- the CX-30 ----------
      settle(saga,ground,pose.x,pose.z,pose.yaw)
      saga.root.visible=!inside
      saga.update(dt,speed,0,false,false,true,0,running&&speed<.1?900+260*Math.exp(-Math.max(0,t-wake)*2):undefined)
      const catching=running?lit*(1-.55*window(t,wake+.52,wake+.56,.03,.07)):0
      sagaLamps(catching*Number(!inside),.5*lit*Number(!inside))
      cones.frame(catching*Number(!inside),t)
      if(pool)pool.visible=lit>0&&!inside
      if(lit>0)beams(pose)
      emptySeat(saga.root,heads?1:0)
      const open=lidAt(t)
      gate?.open(open)
      // The sack moves by itself, two centimetres. A turnip thinks about it.
      const shift=smooth(t,11.4,11.52)
      load.roll.position.set(-.022*shift,.006*window(t,11.4,11.46,.05,.12),.01*shift)
      load.roll.rotation.set(lerp(1.05,.2,smooth(open,.4,1.2)),0,.04+.05*shift)
      load.spare.position.set(-.33-.012*shift,.085,.235)
      load.spare.rotation.set(0,0,-.3*shift+.1*Math.sin((t-11.5)*13)*Math.exp(-Math.max(0,t-11.5)*4)*Number(t>11.5))
      glows.move(lampGlow,p.set(.05,.95,1.95).applyMatrix4(saga.root.matrixWorld))
      glows.dim(lampGlow,inside?0:.34*smooth(open,.05,.4)*(1-smooth(t,falls,falls+.3)))

      // ---------- Logi's Lancer ----------
      const jump=window(t,35.3,35.5,.03,.1)
      lancer.root.visible=shot.cam.kind!=='insert'
      lancer.update(dt,0,0,false,false,true)
      lancerLamps(jump,jump)
      const on=clicks.some(([a,b])=>t>=a&&t<b)
      p.copy(inLancer)
      if(t>32)p.x+=.16*Math.sin(t*9)
      glows.move(torch,p.applyMatrix4(lancer.root.matrixWorld))
      glows.move(torchWide,p)
      glows.dim(torch,on?.95:0)
      glows.dim(torchWide,(on?.2:0)+.3*jump)

      // ---------- the strip ----------
      // A tenth, a loose flicker once the wind has a tune in it, a breath on each
      // of its notes, and full under whoever crosses.
      const stir=smooth(t,32.5,32.9)*(1-smooth(t,38,40)), ghost=stage.distance(t), k=crossing.at(ghost)
      const crossed=t>runs+.2&&t<38
      strip.frame(eye,(n,x,z)=>{
        const loose=stir*(Math.sin(t*41+n*5)*Math.sin(t*17.3+n*3.1)>.35?.12:0)
        const note=[32.86,33.52,34.62].reduce((sum,at,i)=>sum+[.2,.34,.3][i]*Math.exp(-Math.max(0,t-at-.05*n)*2.6)*smooth(t,at+.05*n,at+.05*n+.12),0)
        const under=crossed?.95*Math.exp(-((Math.hypot(k.x-x,k.z-z)/6.5)**2)):0
        return .1+loose+note*stir+under
      })
      banks.frame(t,eye,inside?.9:1)
      dome.position.copy(eye)

      // ---------- the ghost ----------
      const soft=heads?paleAt(t):undefined
      pale.frame(home,soft)
      if(soft) {
        const blink=t>29.2?(t<29.27||t>29.34?1:.1):0
        world([soft.x-.2,soft.y+.86,soft.z+.3],spot)
        glows.move(bulb,spot)
        glows.move(bulbWide,spot)
        glows.dim(bulb,1.1*blink*soft.level)
        glows.dim(bulbWide,.5*blink*soft.level)
      } else {glows.dim(bulb,0);glows.dim(bulbWide,0)}
      const there=inside&&crossed
      kolla.root.visible=cover.mesh.visible=there
      if(there) {
        const stand=kollaAt([],t,stage)
        kolla.pose(stand,ground,t)
        cover.haunt(kolla,{t,speed:pace,beat:ghost*4,glow:1.5,eyes:.4})
      }
      const fade=there?smooth(ghost,2.5,6)*(1-smooth(ghost,crossing.length-9,crossing.length-2)):0
      for(const {i,off:[along,high]} of wisps) {
        glows.move(i,p.set(k.x+Math.sin(k.yaw)*along,ground(k.x,k.z)+high,k.z+Math.cos(k.yaw)*along))
        glows.dim(i,.85*fade*(.8+.2*Math.sin(t*7+i)))
      }
      glows.move(shine,p.set(k.x,ground(k.x,k.z)+.8,k.z))
      glows.dim(shine,.34*fade)

      // ---------- the two of them ----------
      seated.visible=inside||heads
      cabin.root.visible=table.root.visible=inside
      const turning=!!shot.props?.includes('key'), belly=!!shot.props?.includes('belly')
      const awake=smooth(t,38.34,38.46)
      dash.intensity=inside?turning?.85+.6*awake:.72:0
      key.intensity=inside?turning?.75:belly?1.1:1.5:heads?2.4:0
      inCabin(turning?.3:.06,turning?1.0:1.06,turning?.3:.36,dash.position)
      dials.visible=turning
      woke.opacity=.12+.88*awake
      if(heads)world([.5,2.5,4.1],key.position)
      else inCabin(turning?-.5:-.75,turning?1.4:1.95,turning?-.3:1.7,key.position)
      const channel=inside&&shot.cam.kind==='close'?.86+.14*Math.sin(t*5):0
      glows.dim(talk,channel)
      glows.dim(talkWide,.2*channel)
      if(seated.visible) {
        cabin.frame(t)
        // The spoon slides round the rim and settles.
        const since=t-5.95, ring=since>0?Math.exp(-since*3.6)*Math.sin(since*24):0
        table.spoon.rotation.set(.18*ring,lerp(-.7,.5,smooth(since,-.1,.35)),-.34+.12*ring)
        const played=tappedActs(acts,taps.history??{})
        for(const who of ['aron','joi'] as const) {
          const at=cabin.seats[who]
          const pose=heroPose(who,played,t,act=>aim(act,at,t),taps[who],{seat:'car',drives:who==='joi'})
          lift(pose,who)
          seatOf(who,heads)
          if(who==='joi') {
            flask.visible=t<38&&!heads
            if(flask.visible) {
              pose.hands[1].layers.push({shape:thermosGrip,w:1})
              pose.hands[1].curl=thermosGrip.curl
            }
          }
          heroes[who].apply(pose)
        }
      }

      // ---------- hay and gravel ----------
      const away=t>go
      straw.visible=!inside
      if(straw.visible) {
        for(const [i,b] of blades.entries()) {
          const age=t-b.off, at=age>0?carAt(b.off):pose
          place(at,[b.x,b.y,-b.z],p)
          turn.setFromEuler(new T.Euler(b.tip,b.yaw-start.yaw,0,'YXZ'))
          if(age>0) {
            const v=railSpeed(rail,b.off), drag=(1-Math.exp(-2.2*age))/2.2
            p.x+=ahead.x*v*drag*.45+1.9*(hash(i+.5)-.5)*age
            p.z+=ahead.z*v*drag*.45+1.9*(hash(i+.15)-.5)*age
            p.y+=(.18+.4*hash(i+.33))*Math.sin(Math.min(1,age*1.4)*Math.PI*.62)-Math.max(0,age-.3)*(.7+.5*hash(i+.9))
            p.y=Math.max(p.y,ground(p.x,p.z)+.02)
            turn.setFromEuler(new T.Euler(b.tip+.6*Math.sin(age*(5+4*hash(i))),b.yaw+age*(3-6*hash(i+.7)),0,'YXZ'))
          }
          // Never a log across the lens.
          const near=smooth(p.distanceTo(eye),.9,2.6)
          straw.setMatrixAt(i,m.compose(p,turn,size.set(near,near,b.long*near)))
        }
        straw.instanceMatrix.needsUpdate=true
      }
      let n=0, d=0
      if(away&&!inside) {
        const life=1.05, rate=chips/life/1.5, last=Math.floor((t-go)*rate), {rearTyre}=saga.axles
        const side=rearTyre?.x??.82
        for(let j=last;j>=0&&j>last-chips&&n<chips;j--) {
          const born=go+j/rate, age=t-born
          if(age>life)break
          const kick=Math.max(.15,1-(born-go)/2.6), s=j%2?1:-1, own=carAt(born)
          place(own,[s*(side+.11*(hash(j)-.5)),0,-saga.axles.rear-.1],p)
          const up=(1.2+3.4*hash(j+.1))*kick, back=(1.2+4.6*hash(j+.3))*kick, out=(hash(j+.2)-.35)*1.7*s
          const h=age*(up-4.9*age)
          if(h<-.05)continue
          p.x+=-ahead.x*back*age-ahead.z*out*age
          p.z+=-ahead.z*back*age+ahead.x*out*age
          gravel.set(n++,p.x,ground(p.x,p.z)+Math.max(.015,h),p.z,.006+.015*hash(j+.5),.95*(1-smooth(age,life*.7,life)))
        }
        const dustRate=26, lastDust=Math.floor((t-go)*dustRate)
        for(let j=lastDust;j>=0&&d<dusts;j--) {
          const born=go+j/dustRate, age=t-born, span=2.3
          if(age>span)break
          const s=j%2?1:-1, own=carAt(born)
          place(own,[s*side,0,-saga.axles.rear-.2],p)
          p.x+=-ahead.x*(.9*age)+.3*(hash(j)-.5)*age
          p.z+=-ahead.z*(.9*age)+.3*(hash(j+.4)-.5)*age
          dust.set(d++,p.x,ground(p.x,p.z)+.16+.42*age,p.z,.2+.75*age,.24*(1-age/span)*smooth(age,0,.12))
        }
      }
      gravel.commit(n)
      dust.commit(d)
    },
    dispose() {for(const undo of dimmed)undo()},
  }
  function aim(act:Act,at:T.Vector3,t:number) {
    const to=act.toward
    if(!to)return
    if(to==='aron'||to==='joi')q.copy(cabin.seats[to])
    else set.look(to,t,q).sub(seated.position).applyAxisAngle(T.Object3D.DEFAULT_UP,-seated.rotation.y)
    q.sub(at)
    return {yaw:Math.atan2(q.x,q.z),pitch:-Math.atan2(q.y,Math.hypot(q.x,q.z))}
  }
  return set
}
// Behind this dash a finger pointed at chest height is a finger nobody sees, and
// so is a torch in a lap. These meet over the bowls, tip to tip.
function lift(pose:HeroPose,who:HeroId) {
  for(const hand of pose.hands)for(const [i,layer] of hand.layers.entries()) {
    const {by,of,at:[x,y,z]}=layer.shape
    const up=by==='tip'&&of==='floor'?who==='aron'?16:19:by==='fist'&&of==='chest'&&pose.torch?14:by==='palm'&&of==='chest'&&who==='joi'?5:0
    if(up)hand.layers[i]={...layer,shape:{...layer.shape,at:[x,y+up,z+(by==='tip'?4:0)]}}
  }
}
