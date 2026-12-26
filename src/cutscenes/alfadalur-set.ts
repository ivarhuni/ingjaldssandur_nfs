import { fastNormals } from '../fast-normals'
import * as T from 'three'
import { castMaterial } from '../cast-kit'
import { kollaProps, weldingMask } from '../cast-props'
import type { Act as CastAct, Mark } from '../cast-acts'
import { cars, makeTune } from '../cars'
import { sceneActs, type Act, type ActorId, type Cutscene, type MarkId, type Shot } from '../cutscene'
import { heroPose, makeHeroes, tappedActs, type HeroId } from '../cutscene-actors'
import { Company, partOf, type CastId, type Hire, type SceneAct } from '../cutscene-cast'
import type { MarkPoint, SceneSet, SceneTaps, SetBuilder } from '../cutscene-set'
import { settle } from '../cutscene-set'
import { lineAt } from '../cutscene-timeline'
import { DuvetCover, overArm, overFigure, pulledOver } from '../duvet-cover'
import { cellar } from '../farm-cellar'
import { FarmKit } from '../farm-kit'
import type { FieldContext } from '../field'
import { chalkboard } from '../kappalisti-board'
import { Kolla, kollaAt, track, type KollaAct } from '../kolla-ghost'
import { neon as neonBook } from '../neon-save'
import { road624 } from '../road-624'
import { Shadows } from '../shadows'
import { makeSoapbox } from '../soapbox'
import { Parts, pivot, type Point } from '../story-machinery-parts'
import { clueNote } from '../suspects-page'
import { terrainFor } from '../terrain-height'
import { makeTrackFrame } from '../tracks'
import { makeTrailVehicle } from '../trail-vehicles'
import type { Car, VehicleModel } from '../types'
import { makeVehicle } from '../vehicle'
import { marksA5 } from './marks-a5'
import { Glows, Puffs } from './night-lights'
import { turnip } from './set-a5-airstrip'

// Bolaflöt in Álfadalur: the potato cellar from inside, where langafi has been
// welding every night, and the yard in front of its door, where a lantern has
// just been lit. The cellar's room lies well under the turf it belongs to, so
// the hill outside can keep its own shape and nothing of one shows in the other.
const {smoothstep:smooth,lerp,clamp}=T.MathUtils
const hash=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s)}
const window=(t:number,at:number,until:number,a=.2,b=.2)=>smooth(t,at,at+a)-smooth(t,until,until+b)
const solid=()=>new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
const marks=marksA5 as Record<string,MarkPoint>
const markOf=(id:string)=>{
  const m=marks[id]
  if(!m)throw new Error('No mark '+id)
  return m
}
/** A scene mark's bearing as the cast count it: 0 looks towards +z. */
const facing=({x,z,yaw}:MarkPoint):Mark=>({x,z,yaw:Math.PI-yaw})
/** A group that stands on a mark and looks the way it looks: +z ahead, +x to its left. */
function on(id:string,y:number,name:string) {
  const g=new T.Group(), {x,z,yaw}=markOf(id)
  g.name=name
  g.position.set(x,y,z)
  g.rotation.y=Math.PI-yaw
  return g
}

// ---------- things other scenes of the saga show again ----------
/** Vorblómsbikarinn. `handle` 0 is as crooked as it was, 1 is as straight as langafi made it. +y up, standing on 0. */
export function theCup({size=1,handle=1,tin=false}:{size?:number,handle?:number,tin?:boolean}={}) {
  const root=new T.Group(), p=new Parts(), metal=tin?0xa9b7c0:0xf0c052, dark=tin?0x7f8f9b:0xb9812a
  root.name=tin?'Kolla · the small cup':'Vorblómsbikarinn'
  const turn=(hex:number,rows:readonly (readonly [number,number])[])=>p.add(hex,new T.LatheGeometry(rows.map(([r,y])=>new T.Vector2(r*size,y*size)),26))
  turn(0x4a2f22,[[0,0],[.105,0],[.105,.05],[.088,.058],[0,.058]])
  turn(dark,[[.075,.058],[.07,.075],[.03,.095],[.022,.13],[.034,.142],[.022,.155],[.03,.172]])
  turn(metal,[[.03,.17],[.085,.195],[.118,.245],[.126,.31],[.12,.36],[.128,.368],[.12,.372],[.112,.36],[.116,.31],[.106,.25],[.07,.205],[0,.195]])
  if(!tin)turn(dark,[[.1255,.292],[.1275,.3],[.1255,.308]])
  for(const s of [-1,1]) {
    const bend=s>0?(1-handle)*.07:0
    p.pipe(metal,.0085*size,([[.112,.345],[.175,.352],[.197,.3],[.17,.246],[.108,.236]] as const).map(([x,y],i)=>[s*x*size,(y-bend*[0,.9,1.4,1.1,.2][i])*size,bend*.5*size] as Point),16)
  }
  p.finish(root,root.name+' · metal',new T.MeshStandardMaterial({vertexColors:true,metalness:.55,roughness:.26,side:T.DoubleSide}))
  return root
}

/** Kollubíllinn: a soapbox car for a sheep, cream like a fleece and coral like her collar, with `wheels` of its four wheels on. */
export function kollasCar(wheels:3|4=3) {
  const volvo=cars.find(c=>c.id==='volvo')!, box=makeSoapbox(volvo,{portrait:null}), {root}=box
  root.name='Kollubíllinn'
  const repaint:Record<string,number>={'Soapbox paint':0xf3e7cf,'Soapbox trim':0xff5b43}
  let bare:T.Object3D|undefined
  root.traverse(o=>{
    if(!(o instanceof T.Mesh))return
    const m=o.material as T.MeshStandardMaterial
    if(m.name in repaint)m.color.setHex(repaint[m.name])
    if(/key|Plate|flag/i.test(o.name))o.visible=false
    // The last one leans against the trestle until chapter eight.
    if(o.name==='Wheel'&&o.position.x>0&&o.position.z<0)bare=o
  })
  const key=root.getObjectByName('Wind-up key')
  if(key)key.visible=false
  const p=new Parts()
  // A bell for a horn, a sheepskin for a seat, and a rope to hold on to.
  p.oval(0xd9a441,[.075,.082,.075],[0,1.03,-.86])
  p.bar(0xb9812a,.012,[0,1.1,-.86],[0,1.16,-.86],6)
  for(let i=0;i<11;i++)p.oval(i%3?0xf7efdf:0xe8dcc6,[.15,.09,.15],[.3*(hash(i)-.5)*1.7,.955+.04*hash(i+.3),.34+.42*(hash(i+.6)-.5)])
  if(bare&&wheels===3) {
    bare.visible=false
    const {x,y,z}=bare.position
    p.bar(0xb8c3cc,.035,[x-.2,y,z],[x+.08,y,z],10)
    p.bar(0x7f8f9b,.06,[x-.08,y,z],[x-.04,y,z],12)
  }
  p.finish(root,'Kollubíllinn · bell, fleece and axle',solid())
  return {root,box}
}

/**
 * The car nobody can explain: slow green light in the shape of a car. Nobody
 * is in it, its cabin is only light, and it has no headlamps and no sound.
 */
export function greenCar(car:Car=cars[0]) {
  const model=makeVehicle(car,{...makeTune(car),wing:false,neon:false}), power={value:0}, clock={value:0}
  const skin=new T.ShaderMaterial({uniforms:{power,clock},
    vertexShader:'varying vec3 n,v,at;void main(){at=(modelMatrix*vec4(position,1.)).xyz;vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader:`uniform float power,clock;varying vec3 n,v,at;
      void main(){
        float rim=1.-abs(dot(normalize(n),normalize(v)));
        float veil=.6+.4*sin(at.y*5.-clock*1.7+sin(at.x*1.3+at.z*.9+clock)*1.6);
        vec3 hue=mix(vec3(.05,.95,.42),vec3(.5,1.,.86),rim*rim);
        gl_FragColor=vec4(hue,power*(.3+.7*rim)*veil);
        #include <colorspace_fragment>
      }`,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,fog:false})
  model.root.name='A car of green light'
  model.root.traverse(o=>{
    o.castShadow=o.receiveShadow=false
    if(o instanceof T.Sprite||o instanceof T.Light)o.visible=false
    else if(o instanceof T.Mesh)o.material=skin
  })
  return {root:model.root,model,frame(level:number,t:number) {
    model.root.visible=level>.004
    power.value=level
    clock.value=t
  }}
}

/** The note langafi left in the cabinet: a cup, an arrow, a low door in a hill. The page Aron has had in his book since chapter 6. */
export function theNote(width=.3) {
  const root=new T.Group(), page=clueNote()
  root.name='Teikningin'
  page.scale.setScalar(width/.24)
  // The page is its own light in the book. Down here it is paper under one lamp.
  ;(page.material as T.MeshBasicMaterial).color.setHex(0xc4b494)
  root.add(page)
  return root
}

// ---------- who is there ----------
interface HeroStand {x:number,z:number,yaw:number,hide?:boolean}
/** Neighbours and heroes read from a scene's own acts, on marks of this unit. */
function company(scene:Cutscene,ground:(x:number,z:number)=>number,hires:readonly (CastId|Hire)[],aimAt:(id:string,t:number)=>T.Vector3|undefined,cuts:readonly number[]=[]) {
  const cast=new Company(hires,ground), heroes=makeHeroes('rally'), root=new T.Group(), acts=sceneActs(scene), v=new T.Vector3()
  root.name='Cutscene · the people of '+scene.id
  heroes.root.visible=true
  root.add(cast.root,heroes.root)
  const point=(id:string,t:number)=>{
    const p=aimAt(id,t)
    if(p)return p
    const m=markOf(id)
    return v.set(m.x,ground(m.x,m.z)+1.4,m.z)
  }
  // Nobody walks across a cut: each stretch between two of them starts on its own marks.
  const starts=[-Infinity,...cuts], stretches=starts.map((from,i)=>{
    const own=(acts as readonly SceneAct[]).filter(a=>a.t>=from&&a.t<(starts[i+1]??Infinity))
    return new Map(cast.ids.map(id=>[id,partOf(id,own,cast.figure(id),mark=>facing(markOf(mark)),(to,t)=>point(to,t).toArray() as [number,number,number])] as const))
  })
  return {root,cast,heroes,
    /** Everybody for scene second t. extra adds what no scene can write down, such as a hand on a real thing. */
    frame(t:number,taps:SceneTaps,{only,extra,hero}:{only?:readonly CastId[],extra?:Partial<Record<CastId,readonly CastAct[]>>,hero:(who:HeroId)=>HeroStand}) {
      const said=lineAt(scene,t), parts=stretches[starts.findLastIndex(from=>t>=from)]
      for(const id of cast.ids) {
        const part=parts.get(id)
        if(!part||only&&!only.includes(id)){cast.exit(id);continue}
        const voice=said?.line.who===id&&said.age<said.length?.3+.6*Math.abs(Math.sin(said.age*11.3)*Math.sin(said.age*4.1+.6)):0
        cast.play(id,t,[...part.acts,...extra?.[id]??[]],{blocking:part.blocking,voice})
      }
      const played=tappedActs(acts,taps.history??{})
      for(const who of ['aron','joi'] as const) {
        const {rig,eyeHeight}=heroes[who], stand=hero(who)
        rig.visible=!stand.hide
        if(stand.hide)continue
        const y=ground(stand.x,stand.z)
        rig.position.set(stand.x,y,stand.z)
        rig.rotation.y=Math.PI-stand.yaw
        heroes[who].apply(heroPose(who,played,t,act=>{
          if(!act.toward)return
          const q=point(act.toward,t), dx=q.x-stand.x, dz=q.z-stand.z, a=Math.atan2(dx,dz)-rig.rotation.y
          return {yaw:Math.atan2(Math.sin(a),Math.cos(a)),pitch:-Math.atan2(q.y-y-eyeHeight,Math.hypot(dx,dz))}
        },taps[who],{apart:74}))
      }
    }}
}
/** Turns the world's own lights down to k while a scene has lamps of its own. */
export function dimWorld(ctx:FieldContext,k:number,own:readonly T.Light[]) {
  const back:(()=>void)[]=[]
  ctx.root.parent?.traverse(o=>{
    if(!(o instanceof T.Light)||own.includes(o))return
    const was=o.intensity
    o.intensity*=k
    back.push(()=>{o.intensity=was})
  })
  return ()=>{for(const undo of back)undo()}
}

// ---------- the cellar ----------
const under=16
const wide=2.25, deep=6.4, eave=1.62, ridge=2.72
/** Where things stand in the room, in its own metres: x to the left of whoever comes in, z in from the door. */
const inside={car:[.95,2.95],bench:[-.1,5.75],lamp:[.62,2.12,2.95],cup:[-.12,.655,5.6],small:[.33,.655,5.52]} as const

function cellarRoom() {
  const root=new T.Group(), stone=new Parts(), wood=new Parts(), things=new Parts()
  // Dry stone to the eaves, each one its own shape.
  const rock=(x:number,y:number,z:number,w:number,h:number,d:number,seed:number)=>{
    const g=new T.DodecahedronGeometry(1,0), at=g.attributes.position
    for(let i=0;i<at.count;i++) {
      const k=.9+.16*Math.sin(at.getX(i)*9+at.getY(i)*7+at.getZ(i)*5+seed*3)
      at.setXYZ(i,at.getX(i)*w*k,at.getY(i)*h*k,at.getZ(i)*d*k)
    }
    fastNormals(g)
    stone.add([0x5c5a55,0x6e6a60,0x4e4e4d,0x676052,0x565a5c][Math.floor(hash(seed)*5)],g.rotateY(.5*(hash(seed+.4)-.5)).translate(x,y,z))
  }
  let n=0
  for(const s of [-1,1])for(let row=0;row<6;row++)for(let z=-.05+.16*(row%2);z<deep;) {
    const w=.2+.17*hash(++n)
    rock(s*(wide+.1),.1+row*.272,z+w,.24,.165,w*1.12,n+.1)
    z+=2*w
  }
  for(const s of [-1,1])for(let row=0;row<8;row++)for(let x=.72+.1*(row%2);x<3.6;) {
    const w=.18+.14*hash(++n)
    rock(s*(x+w),.12+row*.29,-.1,w*1.12,.175,.24,n+.1)
    x+=2*w
  }
  stone.add(0x3b352c,new T.PlaneGeometry(2*wide+.4,deep+.8,8,12).rotateX(-Math.PI/2).translate(0,0,deep/2))
  stone.box(0x2a2620,[7.4,1.2,.2],[0,2.72,-.22])
  // Earth behind the stones, or the night shines in between them.
  for(const s of [-1,1]) {
    stone.box(0x0d0c0b,[.06,3,deep+.8],[s*(wide+.3),1.45,deep/2])
    stone.box(0x0d0c0b,[3.1,3,.05],[s*2.27,1.45,-.03])
  }
  // Posts, rafters and the boards that hold the turf up.
  const timber=[0x6d4a2d,0x7c5533,0x5e4029]
  for(let i=0;i<5;i++) {
    const z=.35+i*1.42
    for(const s of [-1,1]) {
      wood.box(timber[(i+(s>0?1:0))%3],[.13,eave,.13],[s*(wide-.1),eave/2,z],.012)
      wood.bar(timber[i%3],.066,[s*(wide-.02),eave-.02,z],[0,ridge-.06,z],6)
    }
    wood.box(timber[(i+2)%3],[2*wide-.3,.09,.09],[0,eave+.34,z],.01)
  }
  wood.box(timber[1],[.15,.17,deep],[0,ridge-.03,deep/2],.012)
  const slope=Math.hypot(wide,ridge-eave)+.1, tilt=Math.atan2(ridge-eave,wide)
  for(const s of [-1,1])for(let i=0;i<8;i++) {
    const u=(i+.5)/8
    wood.add([0x4b3524,0x553c28,0x422f21][i%3],new T.BoxGeometry(slope/8-.012,.03,deep+.3).rotateZ(-s*tilt).translate(s*wide*(1-u),lerp(eave+.07,ridge+.05,u),deep/2))
  }
  for(let i=0;i<17;i++)wood.box([0x6b4b30,0x7a5636,0x5c4029,0x70503a][i%4],[.262,2.8,.05],[-wide+.13+i*.272,1.4,deep+.03])
  // The frame of the door, seen from both sides.
  for(const s of [-1,1])wood.box(0x7b5a38,[.12,2.06,.34],[s*.66,1.03,-.08],.012)
  wood.box(0x7b5a38,[1.5,.14,.36],[0,2.12,-.08],.012)
  wood.box(0x59442e,[1.24,.05,.4],[0,.02,-.08],.01)
  // Boards to walk on, from the door to the bench.
  for(let i=0;i<3;i++)wood.box([0x5d452f,0x6a4f36,0x533d2a][i],[.24,.035,deep-.6],[-.62+i*.255,.02,deep/2-.1],.008)

  // The bench is an old chest with a plank on it.
  const [bx,bz]=inside.bench
  wood.box(0x8a633d,[2.5,.06,.62],[bx,.625,bz],.012)
  for(const s of [-1,1])wood.box(0x5e4029,[.12,.6,.5],[bx+s*1.05,.3,bz],.01)
  things.box(0x2f5f86,[.92,.46,.44],[bx+.42,.25,bz+.02],.03)
  things.box(0x274f70,[.96,.05,.48],[bx+.42,.49,bz+.02],.015)
  // Under it, the welder and its cable. So that was the blue light.
  things.box(0x2d8a5b,[.36,.32,.4],[bx-.52,.2,bz-.04],.03)
  things.box(0x12171d,[.24,.13,.01],[bx-.52,.26,bz-.245],.01)
  things.oval(0xf0e6cf,[.035,.035,.012],[bx-.58,.27,bz-.255])
  things.oval(0xe04a34,[.02,.02,.012],[bx-.46,.27,bz-.255])
  things.bar(0x15191e,.014,[bx-.66,.38,bz-.04],[bx-.38,.38,bz-.04],6)
  things.pipe(0x15191e,.013,[[bx-.4,.12,bz-.22],[bx-.2,.02,bz-.42],[bx-.5,.018,bz-.62],[bx-.86,.02,bz-.5],[bx-1.02,.3,bz-.32],[bx-.92,.67,bz-.16]],26)
  things.bar(0xc46a2d,.02,[bx-.92,.665,bz-.16],[bx-.74,.67,bz-.12],8)
  // Files, a tin funnel with a piece cut out of it, tins of paint.
  things.bar(0x9aa7b1,.012,[bx+.72,.665,bz-.14],[bx+.98,.665,bz-.02],6)
  things.bar(0xb5532f,.018,[bx+.98,.667,bz-.02],[bx+1.09,.667,bz+.03],8)
  things.add(0x93a2ad,new T.CylinderGeometry(.1,.018,.17,18,1,true,.7,5).translate(bx+.86,.74,bz+.17))
  for(const [i,hex] of [0xff5b43,0xf3e7cf,0x3f7fb8].entries()) {
    things.add(0xaab4bb,new T.CylinderGeometry(.062,.062,.13,16).translate(bx-.98+.15*i,.72,bz+.19))
    things.add(hex,new T.CylinderGeometry(.056,.056,.012,16).translate(bx-.98+.15*i,.787,bz+.19))
  }
  // Last autumn's potatoes along both walls, in boxes.
  const crate=(x:number,y:number,z:number,turn:number)=>{
    const parts=[[0,.02,0,.5,.03,.36],[0,.13,.175,.5,.2,.02],[0,.13,-.175,.5,.2,.02],[.245,.13,0,.02,.2,.36],[-.245,.13,0,.02,.2,.36]] as const
    for(const [a,b,c,w,h,d] of parts)things.add(0x8b6a45,new T.BoxGeometry(w,h,d).translate(a,b,c).rotateY(turn).translate(x,y,z))
    for(let i=0;i<9;i++) {
      const g=new T.SphereGeometry(1,8,6).scale(.062+.02*hash(i+x),.048,.052).rotateY(i*1.7).translate(-.17+.17*(i%3),.2+.03*hash(i+z),-.11+.11*Math.floor(i/3)).rotateY(turn).translate(x,y,z)
      things.add([0xc79a5b,0xb8874b,0xd3aa6c][i%3],g)
    }
  }
  for(const [x,y,z,turn] of [[-1.86,0,1.2,.1],[-1.88,.25,1.24,-.06],[-1.84,0,1.8,-.08],[-1.86,0,2.45,.05],[-1.85,.25,2.4,.14],[-1.88,.5,1.26,.05],[1.86,0,.75,.06],[1.86,.25,.78,-.1],[1.84,0,4.7,1.5],[-1.86,0,3.1,-.1]] as const)crate(x,y,z,turn)
  // A sack that is only half full any more.
  things.oval(0xa9814e,[.25,.27,.23],[-1.75,.25,4.0])
  things.oval(0x94703f,[.12,.09,.11],[-1.72,.52,3.98])
  // Two trestles for the car.
  const [cx,cz]=inside.car
  for(const s of [-1,1]) {
    const z=cz+s*.55
    wood.box(0xa67846,[1.25,.09,.11],[cx,.5,z],.01)
    for(const a of [-1,1])for(const b of [-1,1])wood.bar(0x8d6338,.027,[cx+a*.54,0,z+b*.19],[cx+a*.46,.49,z],6)
  }
  stone.finish(root,'Kjallarinn · grjót',solid())
  wood.finish(root,'Kjallarinn · timbur',solid())
  things.finish(root,'Kjallarinn · dót',solid())
  return root
}
/** The plank door, hung on its left post as you come in. open runs from shut to flat against the wall. */
function plankDoor() {
  const hinge=new T.Group(), p=new Parts()
  for(let i=0;i<6;i++)p.box([0x8f6540,0x7c5735,0x9a6f47][i%3],[.188,1.98,.045],[-.1-.196*i,1.02,0],.006)
  for(const y of [.4,1.62])p.box(0x3a3a3c,[1.02,.07,.02],[-.55,y,.032],.004)
  p.box(0x6b4a2d,[1.1,.12,.03],[-.59,1.02,.034],.004)
  p.pipe(0x2b2c30,.014,[[-1.1,.94,.03],[-1.1,.96,.1],[-1.1,1.1,.1],[-1.1,1.12,.03]],10)
  p.finish(hinge,'Kjallarinn · hurð',solid())
  hinge.position.set(.59,0,-.02)
  return hinge
}
/** The hall's porch one afternoon last week: a cabinet with its door open. */
function porchCabinet() {
  const root=new T.Group(), p=new Parts()
  for(let i=0;i<30;i++)p.box(i%2?0xd9c79a:0xe2d1a6,[.2,1.1,.04],[-2.95+.203*i,.55,-.02],.004)
  p.box(0xe9ddb9,[6.2,1.7,.04],[0,1.95,-.03])
  p.box(0x9b5a36,[6.2,.09,.09],[0,1.12,.01],.01)
  p.box(0x8a6a48,[6.2,.03,3.4],[0,-.015,1.6])
  for(let i=0;i<9;i++)p.box(0x7a5b3c,[6.2,.004,.012],[0,.002,.2+i*.36])
  // The cabinet itself, at the height of a small nose.
  const oak=0x8c4f2b, inner=0x6b3a20
  p.box(inner,[1.02,1.06,.03],[0,1.2,.03])
  for(const s of [-1,1])p.box(oak,[.06,1.12,.36],[s*.52,1.2,.18],.008)
  for(const y of [.66,1.74])p.box(oak,[1.16,.06,.4],[0,y,.18],.01)
  p.box(0xb98a55,[.98,.03,.3],[0,.86,.18],.004)
  p.box(0xb98a55,[.98,.025,.28],[0,1.36,.17],.004)
  // What else a hall keeps: a ribbon, a photo of a car, a small bell.
  p.box(0xf4ecd8,[.2,.15,.012],[-.3,1.45,.1],.002)
  p.box(0xc22230,[.12,.05,.006],[-.3,1.44,.108])
  p.oval(0xd9a441,[.045,.05,.045],[.26,1.42,.15])
  p.oval(0x3f7fb8,[.05,.05,.01],[.02,1.44,.1])
  p.finish(root,'Samkomuhúsið · skápur',new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:0x2c2012}))
  const door=new T.Group(), f=new Parts()
  for(const s of [0,1])f.box(oak,[.05,1.02,.03],[-.025-.97*s,0,0],.006)
  for(const s of [-1,1])f.box(oak,[1.02,.05,.03],[-.51,s*.49,0],.006)
  // The brass latch that will keep a thread.
  f.box(0xe0a93c,[.028,.09,.02],[-.99,0,.025],.004)
  f.bar(0xe0a93c,.009,[-.99,0,.03],[-1.05,.0,.055],8)
  f.finish(door,'Samkomuhúsið · skáphurð',new T.MeshLambertMaterial({vertexColors:true,emissive:0x1c140a}))
  const glass=new T.Mesh(new T.PlaneGeometry(.92,.94).translate(-.51,0,.004),new T.MeshBasicMaterial({color:0xcfe9ff,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide}))
  door.add(glass)
  door.position.set(.52,1.2,.37)
  root.add(door)
  return {root,door}
}

export const kjallariSet:SetBuilder=(ctx,scene,own):SceneSet=>{
  const root=new T.Group(), home=markOf('alfadalur.kjallari'), floor=ctx.ground(home.x,home.z)-under, ground=()=>floor
  root.name='Cutscene · Kjallarinn'
  ctx.root.add(root)
  const saga=own??makeVehicle(ctx.car,ctx.tune(ctx.car))
  if(!own){ctx.prepareVehicle?.(saga);root.add(saga.root)}
  const parked=markOf('alfadalur.bill')
  settle(saga,ctx.ground,parked.x,parked.z,parked.yaw)

  const room=on('alfadalur.kjallari',floor,'Kjallarinn'), door=plankDoor(), glows=new Glows(8)
  room.add(cellarRoom(),door)
  root.add(room)
  const at=(x:number,y:number,z:number,out=new T.Vector3())=>out.set(x,y,z).applyAxisAngle(T.Object3D.DEFAULT_UP,room.rotation.y).add(room.position)
  // Night, seen from the room when the door stands open.
  const outside=new T.Mesh(new T.PlaneGeometry(9,6),new T.MeshBasicMaterial({color:0x0c1930,fog:false}))
  outside.name='Kjallarinn · nóttin úti'
  outside.position.set(0,1.8,-4.4)
  room.add(outside)

  const kart=kollasCar(3)
  kart.root.position.set(inside.car[0],.545,inside.car[1])
  // Nose to the door: it wants out.
  kart.root.rotation.y=.16
  const wheel=new T.Group(), rubber=new Parts()
  rubber.add(0x1d1f22,new T.CylinderGeometry(.26,.26,.2,20).rotateX(Math.PI/2))
  rubber.add(0xff5b43,new T.CylinderGeometry(.12,.12,.215,14).rotateX(Math.PI/2))
  rubber.finish(wheel,'Kollubíllinn · fjórða hjólið',solid())
  wheel.position.set(inside.car[0]-.98,.26,inside.car[1]-1.1)
  wheel.rotation.set(-.2,.5,0)
  room.add(kart.root,wheel)

  const cup=theCup(), small=theCup({size:.36,tin:true}), feed=new T.Group(), root1=new Parts()
  cup.position.set(...inside.cup)
  small.position.set(...inside.small)
  turnip(root1,[0,0,0],.1,[.22,1,.1])
  root1.finish(feed,'Rófan í bikarnum',new T.MeshLambertMaterial({vertexColors:true}))
  feed.position.set(inside.cup[0],inside.cup[1]+.4,inside.cup[2])
  room.add(cup,small,feed)

  // The work lamp hangs from the ridge, in a cage, and has not hung still since the door opened.
  const lamp=new T.Group(), cage=new Parts(), drop=ridge-.1-inside.lamp[1]
  cage.bar(0x15191e,.008,[0,0,0],[0,-drop+.1,0],5)
  cage.add(0x2f7a55,new T.CylinderGeometry(.04,.17,.12,18,1,true).translate(0,-drop+.05,0))
  for(let i=0;i<6;i++){const a=i*Math.PI/3;cage.pipe(0x9aa7b1,.004,[[.1*Math.cos(a),-drop,.1*Math.sin(a)],[.085*Math.cos(a),-drop-.1,.085*Math.sin(a)],[0,-drop-.16,0]],6)}
  cage.finish(lamp,'Kjallarinn · vinnuljós',solid())
  const glass=new T.Mesh(new T.SphereGeometry(.055,14,10).translate(0,-drop-.04,0),new T.MeshBasicMaterial({color:0xfff0c4,toneMapped:false}))
  lamp.add(glass)
  lamp.position.set(inside.lamp[0],ridge-.1,inside.lamp[2])
  room.add(lamp)
  const work=new T.PointLight(0xffcf94,0,11,1.25), fill=new T.PointLight(0x9fbcff,0,8,1.2)
  root.add(work,fill)
  const halo=glows.add(0xffc46a,.95,0,0,0,0,0,.35), shine=glows.add(0xfff3c8,.2,0,0,0,0,0,1), wink=glows.add(0xffffff,.09,0,0,0,0,0,1), spill=glows.add(0xffb45a,2.3,0,0,0,0,0,0)

  // ---------- the hall, last week ----------
  const hall=on('alfadalur.skapur',floor,'Anddyrið'), cabinet=porchCabinet(), old=theCup({handle:0}), note=theNote(.27), thread=new T.Mesh(new T.BufferGeometry(),new T.MeshBasicMaterial({color:0xffffff}))
  cabinet.door.rotation.y=2.05
  hall.add(cabinet.root,old,note,thread)
  root.add(hall)
  const inHall=(x:number,y:number,z:number,out=new T.Vector3())=>out.set(x,y,z).applyAxisAngle(T.Object3D.DEFAULT_UP,hall.rotation.y).add(hall.position)

  // ---------- Kolla, twice ----------
  const kolla=new Kolla(), props=kollaProps(kolla,castMaterial()), cover=new DuvetCover()
  kolla.dress({lights:false,bells:1})
  for(const o of [props.hay,props.rope,props.snow,props.cup])o.visible=false
  root.add(kolla.root,cover.mesh)
  const lane=(points:readonly (readonly [number,number])[],to:(x:number,y:number,z:number)=>T.Vector3)=>track(points.map(([x,z])=>{const p=to(x,0,z);return [p.x,p.z] as const}))
  const toCup=lane([[-2.5,4.5],[-1.9,4.86],[-1.35,5.06],[-.72,5.16]],at), toShelf=lane([[-2.6,1.6],[-1.5,1.15],[-.7,.86],[-.28,.76]],inHall)

  const people=company(scene,ground,['kristjan','arelia'],(id,t)=>{
    if(id==='car')return at(inside.car[0],1.1,inside.car[1])
    if(id==='kolla')return kolla.root.position.clone().setY(floor+.95)
    if(id==='alfadalur.bikar')return at(inside.cup[0],.95,inside.cup[2])
    if(id==='aron'||id==='joi'||id==='arelia'||id==='kristjan') {
      const last=sceneActs(scene).filter(a=>a.who===id&&a.t<=t).at(-1)
      if(!last)return
      const m=markOf(last.at)
      return new T.Vector3(m.x,floor+(id==='aron'?1:1.55),m.z)
    }
    return undefined
  },[2,3.5,8,10.5])
  root.add(people.root)
  const kristjan=people.cast.figure('kristjan'), mask=weldingMask(kristjan,people.cast.material)
  mask.raise(1)
  const card=theNote(30)
  // Clue five has been in Aron's book since chapter six. Now it is in his fist.
  card.position.set(0,17,0)
  card.rotation.set(0,Math.PI/2,0)
  people.heroes.aron.hand(1).add(card)
  // The cord by the door: driftwood, rope, and a ring worn smooth.
  const cord=new T.Group(), hemp=new Parts()
  hemp.bar(0xc9a368,.011,[0,0,0],[0,-1.0,0],7)
  hemp.add(0x9a6a3c,new T.TorusGeometry(.062,.015,9,22).translate(0,-1.065,0))
  hemp.finish(cord,'Álfasnúran',solid())
  cord.position.set(-.17,ridge-.35,3.86)
  room.add(cord)
  root.add(glows.mesh)
  Shadows.prepare(room)

  const undim=dimWorld(ctx,.13,[work,fill]), p=new T.Vector3()
  const acts=sceneActs(scene)
  const standing=(who:HeroId,t:number):MarkPoint&{hide?:boolean}=>{
    const last=acts.filter(a=>a.who===who&&a.t<=t).at(-1)??acts.find(a=>a.who===who)
    return markOf(last!.at)
  }
  const lookAt=(id:string,t:number,out:T.Vector3)=>{
    if(id==='kolla')return out.copy(kolla.root.position).setY(floor+.95)
    if(id==='car')return out.set(parked.x,ctx.ground(parked.x,parked.z)+.8,parked.z)
    if(id==='aron'||id==='joi'||id==='arelia'||id==='kristjan') {
      const m=standing(id as HeroId,t)
      return out.set(m.x,floor+(id==='aron'?1:1.5),m.z)
    }
    const m=markOf(id)
    return out.set(m.x,floor+1.3,m.z)
  }
  return {
    root,driver:saga,ground,
    pose(id:MarkId|ActorId,t) {
      if(id==='car')return {...parked,y:ctx.ground(parked.x,parked.z)}
      if(id==='kolla')return {x:kolla.root.position.x,z:kolla.root.position.z,y:floor,yaw:Math.PI-kolla.root.rotation.y}
      const m=(marks as Record<string,MarkPoint|undefined>)[id]??standing(id as HeroId,t)
      return {...m,y:floor}
    },
    look:lookAt,
    rides:()=>false,
    speed:()=>0,
    frame(t,dt,shot:Shot,taps) {
      const past=!!shot.props?.includes('hall')
      room.visible=!past
      hall.visible=past
      // The door swings in with a shove, and rests against the stones.
      door.rotation.y=lerp(.05,1.86,smooth(t,.35,1.45))+.05*Math.sin((t-1.45)*9)*Math.exp(-Math.max(0,t-1.45)*4)*Number(t>1.45)
      const swing=.05*Math.sin(t*1.7)+.05*Math.sin(t*2.9)*Math.exp(-Math.max(0,t-1.2)*.5)
      lamp.rotation.set(swing*.6,0,swing)
      const open=smooth(t,.3,1.2)
      if(past) {
        work.color.setHex(0xffdca0);work.intensity=shot.props?.includes('nose')?1.9:3.4;work.position.copy(inHall(1.7,2.3,2.7))
        fill.color.setHex(0xfff1d8);fill.intensity=shot.props?.includes('nose')?.7:1.5;fill.position.copy(inHall(-1.5,1.7,2.9))
      } else {
        work.color.setHex(0xffcf94);work.intensity=3.5
        glass.getWorldPosition(p)
        lamp.updateWorldMatrix(true,false)
        p.set(0,-drop-.04,0).applyMatrix4(lamp.matrixWorld)
        work.position.copy(p)
        glows.move(halo,p)
        // Whoever stands between the lamp and the lens has a face too.
        const near=shot.props?.includes('door')?at(-.2,1.7,-1.6):shot.props?.includes('bench')?at(-1.1,1.7,3.6):at(-.6,1.75,5.3)
        fill.color.setHex(shot.props?.includes('door')?0x86a4e8:0xffd9b0)
        fill.intensity=shot.props?.includes('door')?.8:1.25
        fill.position.copy(near)
      }
      glows.dim(halo,past?0:.8)
      // A gleam runs round the new handle, and one star at the end of it.
      const run=clamp((t-4.7)/.9,0,1), gleam=past?0:window(t,4.7,5.6,.1,.35)
      const a=lerp(1.25,-1.35,run), hx=inside.cup[0]+.14+.055*Math.cos(a), hy=inside.cup[1]+.294+.055*Math.sin(a)
      glows.move(shine,at(hx,hy,inside.cup[2]-.02))
      glows.dim(shine,.9*gleam)
      glows.move(wink,at(inside.small[0]+.04,inside.small[1]+.12,inside.small[2]-.03))
      glows.dim(wink,past?0:.9*window(t,6.05,6.2,.08,.3))
      glows.move(spill,at(0,.5,-.6))
      glows.dim(spill,past?0:.26*open*Number(t<3.5))

      // ---------- last week ----------
      if(past) {
        const lift=smooth(t,8.05,8.55), away=smooth(t,8.9,9.35)
        // The Cup goes with langafi; the note stays, until a nose arrives.
        const hands=lerp(1.02,1.28,lift)
        old.visible=t<9.35
        old.position.set(lerp(-.05,-.42,lift)-1.1*away,hands-.12+.02*Math.sin(lift*Math.PI),lerp(.2,.62,lift)+.55*away)
        old.rotation.y=.5*lift
        const placed=smooth(t,8.35,8.72), bump=t-9.78, fallen=Math.max(0,bump)
        const drift=clamp(fallen/.62,0,1)
        note.position.set(lerp(-.3,.06,placed)+.05*drift,lerp(1.24,.99,placed)-.62*drift**1.5,lerp(.5,.14,placed)-.07*drift)
        note.rotation.set(lerp(-.4,-.16,placed)-1.1*drift,.35*(1-placed)+.5*Math.sin(fallen*13)*drift,.12*Math.sin(fallen*17)*drift)
        note.visible=t<10.42
      }
      // ---------- Kolla ----------
      const there=!past&&t>5.2&&t<8||past&&t>=9.35||!past&&t>=10.5
      kolla.root.visible=there
      cover.mesh.visible=past&&t>=9.35
      props.turnip.visible=!past&&t>=7.12
      feed.visible=!past&&t<7.12
      if(there) {
        const doing:KollaAct[]=past?[{do:'headUp',t:9.3,dur:2,amount:.35}]:t<8?[{do:'reach',t:6.5,dur:.55,amount:.36},{do:'headUp',t:7.2,dur:1.2,amount:.5},{do:'chew',t:7.35}]:[{do:'chew',t:10}]
        const stage=past?{track:toShelf,distance:(s:number)=>toShelf.length-.72-.8*(1-smooth(s,9.25,9.74))+.08*window(s,9.74,9.92,.06,.1)-.6*smooth(s,10.0,10.45),covered:true}
          :{track:toCup,distance:(s:number)=>s<8?toCup.length-1.15*(1-smooth(s,5.4,6.85))-.26*smooth(s,7.15,7.7):toCup.length-.5}
        kolla.pose(kollaAt(doing,t,stage),ground,t)
        if(past)cover.haunt(kolla,{t,speed:.6,beat:t*4,glow:0,eyes:.9})
      }
      thread.visible=past&&t>9.95
      if(thread.visible) {
        // From the hem to the latch. It tightens, and stays.
        cabinet.door.updateWorldMatrix(true,false)
        const from=hall.worldToLocal(new T.Vector3(-1.05,0,.055).applyMatrix4(cabinet.door.matrixWorld)), k=smooth(t,10.05,10.4)
        const to=hall.worldToLocal(kolla.root.position.clone().setY(floor+.62)).add(new T.Vector3(.78,0,.12)), mid=from.clone().lerp(to,.5).add(new T.Vector3(0,-.12*(1-k),0))
        thread.geometry.dispose()
        thread.geometry=new T.TubeGeometry(new T.QuadraticBezierCurve3(from,mid,to),14,.0035,5)
      }

      // ---------- people ----------
      const holds=t>=10.5
      card.visible=holds
      cord.visible=holds
      const reach=smooth(t,11.9,12.5)
      cord.rotation.set(0,0,(1-reach)*1.25+.13*Math.sin((t-12.5)*5.2)*Math.exp(-Math.max(0,t-12.5)*1.1)*Number(t>12.5))
      const shelf=(x:number,y:number,z:number)=>inHall(x,y,z).toArray() as [number,number,number]
      const extra:readonly CastAct[]=past?[
        {do:'hold',t:7.6,dur:3,at:{R:shelf(old.position.x+.16,old.position.y+.2,old.position.z+.02),L:t<8.8?shelf(note.position.x-.1,note.position.y-.02,note.position.z+.03):shelf(old.position.x-.16,old.position.y+.2,old.position.z+.02)}},
      ]:t<2?[{do:'hold',t:-1,dur:1.85,at:{L:at(...doorHand(door.rotation.y)).toArray() as [number,number,number]}}]:[]
      people.frame(t,taps,{
        only:past?t<9.35?['kristjan']:[]:t<3.5?['kristjan']:t<10.5?[]:['arelia'],
        extra:{kristjan:extra},
        hero:who=>({...standing(who,t),hide:past||!!shot.props?.includes('bench')}),
      })
      kart.box.update(dt,0,false)
    },
    dispose() {undim();kart.box.dispose()},
  }
}
/** Where the handle of the cellar door is while it stands at this angle, in the room's metres. */
const doorHand=(angle:number):[number,number,number]=>[.59-1.1*Math.cos(angle)+.1*Math.sin(angle),1.02,-.02+1.1*Math.sin(angle)+.1*Math.cos(angle)]

// ---------- the yard ----------
const trailBits=64
/** Green light on the bends of 624, seen from the valley through a long lens. */
function bends() {
  const car=greenCar(), root=new T.Group(), glows=new Glows(3), sample=makeTrackFrame(), up=new T.Vector3(), back=new T.Vector3(), basis=new T.Matrix4()
  root.name='Cutscene · green light on the bends'
  const ribbon=new T.BufferGeometry(), at=new T.BufferAttribute(new Float32Array((trailBits+1)*6),3).setUsage(T.DynamicDrawUsage), tone=new Float32Array((trailBits+1)*8), index:number[]=[]
  for(let i=0;i<=trailBits;i++)for(const s of [0,1])tone.set([.12,1,.55,.62*(1-i/trailBits)**1.6],8*i+4*s)
  for(let i=0;i<trailBits;i++)index.push(2*i,2*i+1,2*i+2,2*i+2,2*i+1,2*i+3)
  ribbon.setAttribute('position',at)
  ribbon.setAttribute('color',new T.BufferAttribute(tone,4))
  ribbon.setIndex(index)
  const light=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,toneMapped:false,fog:false})
  const tail=new T.Mesh(ribbon,light)
  tail.name='Cutscene · green wake'
  tail.frustumCulled=false
  const wide=glows.add(0x2bff8f,30,0,0,0,0,0,0), near=glows.add(0x8dffd0,8,0,0,0,0,0,.25), road=glows.add(0x2bff8f,13,0,0,0,0,0,0)
  root.add(car.root,tail,glows.mesh)
  const from=3548, to=3908
  return {root,frame(t:number) {
    // It comes round the first bend as if somebody had poured it, and it is gone before the third.
    const u=clamp((t-6)/2.6,0,1), level=window(t,6,8.28,.55,.32), d=lerp(from,to,u*(.78+.22*u))
    root.visible=level>.003
    if(!root.visible)return
    const here=road624.at(d,sample)
    up.crossVectors(here.right,here.forward).normalize()
    car.root.position.copy(here.position).addScaledVector(up,.02)
    // A long way off, and larger than a car has any right to be.
    car.root.scale.setScalar(1.9)
    car.root.quaternion.setFromRotationMatrix(basis.makeBasis(here.right,up,back.copy(here.forward).negate()))
    car.frame(level*1.5,t)
    const p=here.position.clone()
    glows.move(wide,p.clone().setY(p.y+1.6))
    glows.move(near,p.clone().setY(p.y+1))
    glows.dim(wide,.5*level)
    glows.dim(near,.26*level)
    for(let i=0;i<=trailBits;i++) {
      const q=road624.at(Math.max(from-60,d-2-i*2.1),sample), half=1.05+.35*Math.sin(i*.31-t*4)
      at.setXYZ(2*i,q.position.x-q.right.x*half,q.position.y+.35,q.position.z-q.right.z*half)
      at.setXYZ(2*i+1,q.position.x+q.right.x*half,q.position.y+.35+.5*(1-i/trailBits),q.position.z+q.right.z*half)
      if(i===9)glows.move(road,q.position)
    }
    at.needsUpdate=true
    glows.dim(road,.5*level)
    light.opacity=level
  }}
}

export const hladSet:SetBuilder=(ctx,scene,own):SceneSet=>{
  const root=new T.Group(), {ground}=ctx, land=terrainFor(road624), home=markOf('alfadalur.hlad'), glows=new Glows(16)
  root.name='Cutscene · Álfadalur'
  ctx.root.add(root)
  // The lantern and the small window were lit a minute ago, whatever the save says.
  neonBook.show({alfadalur:'on'})
  // The cellar as the Álfadalur circuit shows it, stones and all, in place of the valley's plain one.
  const kit=new FarmKit(ground,ctx.light), cx=-680.1, cz=-468.3
  cellar(kit.world.ground(cx,cz,Math.PI/2),{...land,track:{...land.track,id:'alfadalur'}} as Parameters<typeof cellar>[1])
  root.add(kit.finish())
  const hidden:T.Object3D[]=[]
  ctx.root.parent?.traverse(o=>{if(o.name==='Álfadalur | Bolaflöt'&&o.visible&&!root.getObjectById(o.id)){o.visible=false;hidden.push(o)}})

  const saga=own??makeVehicle(ctx.car,ctx.tune(ctx.car))
  if(!own){ctx.prepareVehicle?.(saga);root.add(saga.root)}
  const parked=markOf('alfadalur.bill')
  settle(saga,ground,parked.x,parked.z,parked.yaw)
  // The quad they followed here, with four bells hung back on its bars. The fifth is Kolla's own, and she has it on.
  const quad:VehicleModel=makeTrailVehicle('quad',ctx.car,ctx.tune(ctx.car)), q=markOf('alfadalur.fjorhjol')
  settle(quad,ground,q.x,q.z,q.yaw)
  // Parked: whoever rode it here is standing by the door.
  for(const o of [...quad.root.getObjectByName('Tandem saddle')?.children??[]])if(o.name!=='Passenger rails and bars')o.removeFromParent()
  Shadows.prepare(quad.root)
  const bells=new T.Group(), brass=new Parts()
  brass.pipe(0xc9a368,.008,[[-.34,.02,0],[-.17,-.06,0],[0,-.08,0],[.17,-.06,0],[.34,.02,0]],18)
  for(const i of [0,1,3,4]) {
    const x=-.28+.14*i, y=-.05-.045*Math.cos((x/.34)*1.5)
    brass.add(0xd9a441,new T.LatheGeometry(([[.004,0],[.02,-.004],[.03,-.03],[.034,-.06],[.045,-.075],[.04,-.078]] as const).map(([r,h])=>new T.Vector2(r,h)),12).translate(x,y,0))
    brass.oval(0x8a6320,[.009,.009,.009],[x,y-.08,0])
  }
  brass.finish(bells,'Bjöllurnar fjórar',new T.MeshStandardMaterial({vertexColors:true,metalness:.5,roughness:.3,side:T.DoubleSide}))
  bells.position.set(0,1.06,-.52)
  quad.root.add(bells)
  root.add(quad.root)

  const kolla=new Kolla(), props=kollaProps(kolla,castMaterial()), stand=facing(markOf('alfadalur.kolla')), cover=new DuvetCover()
  kolla.dress({lights:false,bells:1})
  for(const o of [props.hay,props.rope,props.snow,props.cup])o.visible=false
  root.add(kolla.root,cover.mesh)
  const nose=new T.Vector3(stand.x,ground(stand.x,stand.z)+1,stand.z)
  const seen=road624.at(3730).position.clone()
  const spot=(id:string,t:number,out=new T.Vector3())=>{
    if(id==='kolla')return out.copy(nose)
    if(id==='car')return out.set(parked.x,ground(parked.x,parked.z)+.8,parked.z)
    if(id==='road.beygjur')return out.copy(seen)
    if(id==='alfadalur.gluggi')return out.set(-675.2,ground(-675.2,-474.8)+.92,-474.8)
    const last=marks[id]?undefined:acts.filter(a=>a.who===id&&a.t<=t).at(-1)??acts.find(a=>a.who===id), m=last?markOf(last.at):markOf(id)
    return out.set(m.x,ground(m.x,m.z)+(id==='aron'?1:1.5),m.z)
  }
  const acts=sceneActs(scene)
  const people=company(scene,ground,['kristjan','arelia','betty','logi'],(id,t)=>spot(id,t))
  root.add(people.root)
  const mask=weldingMask(people.cast.figure('kristjan'),people.cast.material)
  let inHand=false
  const wear=(held:boolean)=>{
    if(held&&!inHand)mask.take('R')
    if(!held)mask.raise(1)
    inHand=held
  }
  wear(false)

  const far=bends()
  root.add(far.root)
  // The board in the porch of the hall, for one look at its top rung.
  const board=chalkboard(), deepFloor=ground(home.x,home.z)-under, porch=on('alfadalur.tafla',deepFloor,'Kappalistinn · efsta þrep'), wall=new Parts()
  board.root.position.y=1.27
  for(let i=0;i<14;i++)wall.box(i%2?0x3d3226:0x463a2c,[.3,3,.04],[-2+.302*i,1.4,-.09],.004)
  wall.finish(porch,'Kappalistinn · þil',new T.MeshLambertMaterial({vertexColors:true,emissive:0x100c08}))
  porch.add(board.root)
  root.add(porch)
  const chalk=new Puffs(26,0xf4f7ee,'Kappalistinn · krít')
  root.add(chalk.mesh)
  // Cover the terrain, the sky and the last glow of the lantern.
  // Transparent draws come after all solid draws, even with opacity one.
  const night=new T.Mesh(new T.SphereGeometry(.6,10,8),new T.MeshBasicMaterial({color:0,side:T.BackSide,fog:false,transparent:true,depthTest:false,depthWrite:false,toneMapped:false}))
  night.name='Cutscene · black'
  night.renderOrder=10_002
  night.frustumCulled=false
  root.add(night)

  const y=ground(home.x,home.z), lantern=new T.PointLight(0xffb347,0,17,1.15), sky=new T.PointLight(0x8fd9ff,0,16,1)
  root.add(lantern,sky,glows.mesh)
  const flame=glows.add(0xffc04a,1.5,.004,cx+2.86,y+3.35,cz,0,.3), breath=glows.add(0xffb347,5.2,0,cx+3.1,y+2.7,cz,0,0)
  const small=glows.add(0xffc861,.8,0,-675.15,y+.9,-474.8,0,.2)
  const undim=dimWorld(ctx,.72,[lantern,sky])
  const chewing:readonly KollaAct[]=[{do:'chew',t:-3,dur:6.1},{do:'headUp',t:3.15,dur:5.6,amount:1},{do:'look',t:5.15,dur:3.6,toward:[seen.x,ground(seen.x,seen.z)*.02+44,seen.z]},
    {do:'look',t:9.7,dur:2.6,toward:spot('logi',9,new T.Vector3()).toArray() as [number,number,number]},{do:'chew',t:13.4,dur:.8},{do:'baa',t:14.3,dur:.75},{do:'chew',t:15.1}]
  Shadows.prepare(kolla.root)
  return {
    root,driver:saga,
    // The board hangs in the porch of the hall, which this scene keeps under the grass.
    ground:(x,z)=>Math.hypot(x-porch.position.x,z-porch.position.z)<6?deepFloor:ground(x,z),
    pose(id:MarkId|ActorId,t) {
      if(id==='car')return {...parked,y:ground(parked.x,parked.z)}
      const m=markOf(id==='kolla'?'alfadalur.kolla':marks[id]?id:(acts.filter(a=>a.who===id&&a.t<=t).at(-1)??acts.find(a=>a.who===id))!.at)
      return {...m,y:id==='alfadalur.tafla'?deepFloor:ground(m.x,m.z)}
    },
    look:(id,t,out)=>spot(id,t,out),
    rides:()=>false,
    speed:()=>0,
    frame(t,dt,shot:Shot,taps,eye) {
      const away=!!shot.props?.includes('bends'), boarded=!!shot.props?.includes('board'), black=!!shot.props?.includes('black')
      night.visible=black
      if(black)night.position.copy(eye)
      const flicker=.94+.06*Math.sin(t*7.3)*Math.sin(t*2.9)
      lantern.intensity=away?0:boarded?2.1:5.4*flicker
      if(boarded)lantern.position.set(0,2.4,1.9).applyAxisAngle(T.Object3D.DEFAULT_UP,porch.rotation.y).add(porch.position)
      else lantern.position.set(cx+3.35,y+3.15,cz)
      sky.intensity=away||boarded?0:1.35
      sky.position.set(home.x+8.5,y+4.2,home.z+3.5)
      glows.dim(flame,away?0:.62*flicker)
      glows.dim(breath,away?0:.3*flicker)
      glows.dim(small,away?0:.5*flicker)
      far.frame(away?t:0)
      porch.visible=boarded
      chalk.mesh.visible=boarded
      if(boarded) {
        // Somebody breathed on it. A little dust lets go of the slate.
        for(let i=0;i<26;i++) {
          const age=t-12.75-.75*hash(i+.2), k=clamp(age/1.1,0,1), x=-.76+.62*hash(i)+.03*Math.sin(age*5+i), h=2.02-.1*hash(i+.4)-.62*k*k
          const p=new T.Vector3(x,h,.07+.05*hash(i+.7)).applyAxisAngle(T.Object3D.DEFAULT_UP,porch.rotation.y).add(porch.position)
          chalk.set(i,p.x,p.y,p.z,.006+.012*hash(i+.9),age>0?.75*(1-k):0)
        }
        chalk.commit()
      }
      kolla.pose(kollaAt(chewing,t,{stand}),ground,t)
      props.turnip.visible=t<4.6||t>=13.9
      bells.rotation.x=.18*Math.sin(t*5.1)*Math.exp(-Math.max(0,t-.9)*.8)
      wear(t>=9)
      people.frame(t,taps,{hero:who=>standAt(who,t)})
      // Bettý has it folded in two seconds. Logi has other plans for it.
      const betty=people.cast.figure('betty'), folded=overArm(betty,'L')
      const shaken=(x:number,z:number,out:T.Vector3)=>{
        folded(x,z,out)
        const loose=1-smooth(t,.2,1.9)
        if(loose>0) {
          const p=betty.root.position
          out.lerp(new T.Vector3(p.x+.42+.05*Math.sin(z*6-t*8),p.y+1.5-(z+1.25)*.5+.05*Math.sin(x*7+t*7),p.z+x*.62-.1),loose)
        }
      }
      const steal=clamp((t-9.55)/2.35,0,1)
      cover.drape(steal>0?pulledOver(folded,people.cast.figure('logi'),steal,t):shaken,{t})
      if(steal>=1)cover.drape(overFigure(people.cast.figure('logi'),t),{t})
      quad.update(dt,0,0,false,false,true)
    },
    dispose() {
      undim()
      neonBook.show()
      for(const o of hidden)o.visible=true
    },
  }
  function standAt(who:HeroId,t:number):HeroStand {
    return markOf((acts.filter(a=>a.who===who&&a.t<=t).at(-1)??acts.find(a=>a.who===who))!.at)
  }
}