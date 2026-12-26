import * as T from 'three'
import { cars, makeTune } from '../cars'
import { sceneActs, type Act, type ActorId, type Cutscene, type MarkId, type Shot, type Vec3 } from '../cutscene'
import { heroPose, makeHeroes, tappedActs, type HeroId } from '../cutscene-actors'
import { place, type Pose } from '../cutscene-camera'
import { railDistance, railSpeed, settle, type Rail, type SceneSet, type SetBuilder } from '../cutscene-set'
import { FarmKit, type Frame } from '../farm-kit'
import { showHomes, type FilmHomes } from '../lit-homes'
import { parcels } from '../farm-parcels'
import type { FieldContext } from '../field'
import { dippedBeams } from '../roam-lights'
import { withPlate } from '../plates'
import { stageDress } from '../saga-dress'
import { road624 } from '../road-624'
import { Shadows } from '../shadows'
import { startingFlag } from '../story-cinema-props'
import { Lights } from '../christmas-world-lights'
import type { Car, VehicleModel } from '../types'
import { makeVehicle } from '../vehicle'
import { makeCabin } from './cabin'
import { crowd, person, type Stand } from './folk'
import { marks } from './marks'
import { bokeh, Glows, neon, neonSign, neonWord, pictures, Puffs } from './night-lights'

// Neonnóttin at Samkomuhúsið: every sign in the valley lit, a grid of twelve in
// the yard, five abreast at the front, and the neighbours behind them. Staged
// for "Í fyrra".
const palette=[neon.hall,neon.warm,neon.brekka,neon.saebol,neon.hraun,neon.gudnabud,neon.strip,neon.alfadalur]
// Last year nobody sat in the dark.
const lastYear:FilmHomes={brekka:true,astun:true,saebol:true,hall:true,hraun:true}
// Who drives what: family and neighbours, none of them the two heroes. The four
// beside the Sögubíllinn, each with the start it gets, then the seven behind.
const front=[
  {id:'massey',plate:'Guðni',late:.5,jump:4.6,speed:6},
  {id:'volvo',plate:'Siggi',late:.2,jump:7.6,speed:10},
  {id:'corolla',plate:'Halli',late:.05,jump:8.7,speed:11.3},
  {id:'lancer',plate:'Logi',late:-.08,jump:9.5,speed:12},
] as const
const behind=([['massey-rally','Gummi'],['legacy03','Mummi'],['cx3','Halla'],['massey-rod','Mundi'],['legacy01','Una'],['toggi','Gauja'],['massey-super','Óskar']] as const)
  .map(([id,plate],i)=>({id,plate,late:.62+.14*i,jump:4.4-.2*i,speed:7.5-.3*i}))
export const neonGrid=[...front,...behind]
const smooth=T.MathUtils.smoothstep
const hash=(n:number)=>{const s=Math.sin(n*127.1)*43758.5453;return s-Math.floor(s)}

function siteOf(name:string) {
  const [,lat,lon,bearing,w,d]=parcels.find(([id])=>id===name)!
  return {x:(lon-road624.lon)*45400,z:(road624.lat-lat)*111500,yaw:(180-bearing)*Math.PI/180,w,d}
}

function valleySigns(ctx:FieldContext,glows:Glows) {
  const root=new T.Group()
  root.name='Cutscene · valley signs'
  const {ground}=ctx
  // height is the middle of the picture above the ground, size half its width.
  const put=(strokes:Parameters<typeof neonSign>[0],hex:number,x:number,z:number,height:number,size:number,halo=1)=>{
    const sign=neonSign(strokes.map(s=>s.map(([u,v]):[number,number]=>[u*size,v*size])),hex,.05*size,3.6)
    const y=ground(x,z)+height
    sign.root.position.set(x,y,z)
    // Every sign is read from the sea end of the valley, where the film starts.
    sign.root.rotation.y=Math.PI
    root.add(sign.root)
    glows.add(hex,size*3.6*halo,.026*halo,x,y,z,.8,0)
    glows.add(hex,size*9*halo,.07,x,y-height*.4,z,.2,0)
  }
  const at=(name:string)=>siteOf(name)
  const astun=at('astun'),brekka=at('brekka'),hraun=at('hraun'),cellar=at('cellar')
  put(pictures.wrench,neon.astun,astun.x,astun.z,10.5,4)
  put(pictures.roof,neon.brekka,brekka.x,brekka.z,24,14)
  put(pictures.flake,neon.hraun,hraun.x,hraun.z,38,20)
  put(pictures.door,neon.alfadalur,cellar.x,cellar.z,17,10)
  put(pictures.chevrons,neon.strip,-462,-1235,7,5)
  put(pictures.bale,neon.bales,-250,-610,15,9)
  put(pictures.beacon,neon.gudnabud,1180,1500,60,32)
  put(pictures.wave,neon.saebol,-905,-1180,14,8)
  // The bridge wears every colour.
  const bridge=road624.at(6102)
  ;[neon.brekka,neon.saebol,neon.hall,neon.alfadalur,neon.hraun].forEach((hex,i)=>{
    const p=bridge.position,s=(i-2)*3.2
    glows.add(hex,6,.009,p.x+bridge.right.x*s,p.y+3.4,p.z+bridge.right.z*s,.8)
  })
  return root
}

/** The gable with VONALAND over it, festoons over the yard. */
export function hall(ctx:FieldContext,glows:Glows) {
  const root=new T.Group()
  root.name='Cutscene · hall'
  // The cold open has its own sign, including the individual letters that
  // fail in Myrkrið. Even unpowered permanent tubes would read as a second word.
  const uncover:(()=>void)[]=[]
  ctx.root.parent?.traverse(node=>{
    const signs=node.userData.neon as import('../neon-signs').NeonSigns|undefined
    if(signs?.mounted.has('hall'))uncover.push(signs.cover('hall'))
  })
  const kit=new FarmKit(ctx.ground,ctx.light), lights=new Lights()
  const {x,z,yaw,w,d}=siteOf('vonarland')
  const home=kit.world.ground(x,z,yaw), front=home.at(0,0,d/2)
  const board=front.at(0,0,.5)
  // A scaffold carries the letters in front of the gable.
  const high=5.15
  for(const s of [-1,1]) {
    board.beam(0x1b2734,[s*3.3,2.9,-.4],[s*3.3,high+.95,0],.09)
    board.beam(0x1b2734,[s*1.2,4.4,-.45],[s*1.2,high+.95,0],.07)
  }
  for(const y of [-.72,.72])board.beam(0x1b2734,[-4.1,high+y,0],[4.1,high+y,0],.07)
  const word=neonWord('VONALAND',1.08,neon.hall,.034)
  const origin=board.point(0,high,.06)
  word.root.position.copy(origin)
  word.root.rotation.y=board.yaw
  root.add(word.root)
  const haloes=[-3,-1,1,3].map(i=>{
    const p=board.point(i*1.02,high,.1)
    return glows.add(neon.hall,2.6,0,p.x,p.y,p.z,.34,0)
  })
  // From the sea the hall is the brightest thing in the valley.
  const far=glows.add(neon.hall,7,.042,origin.x,origin.y,origin.z,.2,.35),near=glows.add(neon.warm,11,.06,origin.x+6,origin.y-3,origin.z,0,0)
  // Bulbs along the eaves and the gable, and festoons over the yard.
  const warm=[neon.warm,neon.alfadalur,neon.warm,neon.gudnabud]
  for(const s of [-1,1]) {
    lights.strand(home,[s*(w/2+.3),3.3,-d/2],[s*(w/2+.3),3.3,d/2+.3],warm,0,.46,.34)
    lights.strand(front,[s*(w/2+.35),3.3,.36],[0,5.55,.36],warm,0,.4,.34)
  }
  const pole=(px:number,pz:number,h:number):Frame=>{
    const p=kit.world.ground(px,pz)
    p.box(0x3a2f28,0,h/2,0,.13,h,.13)
    p.shade(.8,.8,.5,'oval')
    return p
  }
  const poles=[[-691.5,-775.4],[-691.5,-745.6],[-676.5,-775.6],[-676.5,-745.4]] as const
  const tops=poles.map(([px,pz])=>{
    const p=pole(px,pz,5)
    return p.point(0,4.85,0)
  })
  const string=(a:T.Vector3,b:T.Vector3,sag:number,seed:number)=>{
    const world=kit.world
    lights.strand(world,a.toArray() as [number,number,number],b.toArray() as [number,number,number],
      palette.map((_,i)=>palette[(i*3+seed)%palette.length]),sag,.62,.46)
  }
  string(front.point(-3.5,3.4,.4),tops[0],1.1,0)
  string(front.point(3.5,3.4,.4),tops[1],1.1,1)
  string(tops[0],tops[2],1.15,2)
  string(tops[1],tops[3],1.15,3)
  // Frame the letters instead of laying two dark cables across their faces.
  string(front.point(-3.9,4.45,.5),tops[2],1.5,4)
  string(front.point(3.9,4.45,.5),tops[3],1.5,5)
  // All of it hangs on one fat orange plug, in its socket by the corner and over
  // everybody's head. Kolla's foot finds its lead later in the saga.
  const orange=0xff7a14, px=2.72, py=2.1
  front.box(0x46525f,px,py+.3,.12,.66,.56,.24)
  front.box(0x2b333d,px,py+.61,.2,.76,.08,.42)
  front.shape('drum',0x1d232b,px,py-.02,.32,.5,.14,.5)
  front.shape('drum',orange,px,py-.38,.32,.58,.62,.58)
  front.shape('drum',0xc95306,px,py-.22,.32,.65,.1,.65)
  front.shape('drum',orange,px,py-.76,.32,.28,.22,.28)
  // The collar catches the light. The cable hangs low enough to snag a hoof.
  front.shape('pane',0xffac35,px,py-.23,.62,.48,.07,.06)
  for(const edge of [-1,1]) {
    front.box(0xa53c08,px+edge*.17,py-.46,.54,.045,.28,.07)
    front.shape('pane',0xff9838,px+edge*.11,py-.46,.58,.045,.28,.05)
  }
  const cord: [number,number,number][]=[[px,py-.85,.32],[px+.12,.56,.68],[px+.34,.3,.8],
    [px+.6,.32,.75],[px+.77,.59,.57],[3.5,1.6,.4],[3.5,3.4,.4]]
  for(let i=1;i<cord.length;i++)front.beam(orange,cord[i-1],cord[i],.11)
  const plug=front.point(px,py-.36,.7)
  glows.add(orange,1.15,.004,plug.x,plug.y,plug.z,.78,0)
  // A warm wash on the snow in front of the door.
  front.at(0,0,3).pool(16,9,.5)
  const yard=kit.finish(),wash=yard.getObjectByName('Farm contact shadows') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>|undefined
  root.add(yard,lights.mesh())
  return {root,dispose(){for(const restore of uncover.splice(0))restore()},frame(t:number,lit:number,distant:boolean,letters=8) {
    lights.time.value=t
    lights.power.value=2*lit
    if(wash)wash.material.opacity=lit
    word.signs.forEach((sign,i)=>{
      // The second N has a loose contact and blinks every seven seconds.
      const lazy=i===6?Math.max(0,...[0,.17,.4].map(d=>{const a=(t+2.2)%7-d;return a>0&&a<.09?1:0})):0
      sign.level=Number(i<letters)*lit*(1-.94*lazy)*(.965+.035*Math.sin(t*37+i*2.1))
    })
    haloes.forEach((g,i)=>glows.dim(g,Number(i<letters)*lit*(.33+.02*Math.sin(t*9+i))))
    glows.dim(far,lit*(distant?.95:.17))
    glows.dim(near,distant?.34*lit:0)
  }}
}

// Two lamps each way on a car, and a cold-weather exhaust.
function lamps(model:VehicleModel,glows:Glows) {
  const {front,rear,exhaust}=model.lamps
  const one=(pair:readonly [number,number,number],hex:number,size:number,far:number)=>
    [-1,1].map(s=>({i:glows.add(hex,size,far),at:new T.Vector3(s*pair[0],pair[1],pair[2])}))
  const heads=one(front,0xfff0d2,.62,.0016),tails=one(rear,neon.tail,.4,.0022)
  const p=new T.Vector3()
  return {pipe:new T.Vector3(exhaust[0],exhaust[1],exhaust[2]),frame(head:number,tail:number,eye:T.Vector3) {
    model.root.updateMatrixWorld(true)
    // A lamp throws its light ahead. Seen from behind it is dark.
    const ahead=p.set(0,0,-1).transformDirection(model.root.matrixWorld)
    const look=new T.Vector3().subVectors(eye,model.root.position).normalize().dot(ahead)
    for(const {i,at} of heads) {
      glows.move(i,p.copy(at).applyMatrix4(model.root.matrixWorld))
      glows.dim(i,head*(.16+1.15*smooth(look,-.05,.9)))
    }
    for(const {i,at} of tails) {
      glows.move(i,p.copy(at).applyMatrix4(model.root.matrixWorld))
      glows.dim(i,tail*smooth(-look,-.2,.35))
    }
  }}
}

// Coloured bulbs along a rival's roof line and bumper.
function dress(model:VehicleModel,seed:number) {
  const box=new T.Box3()
  for(const child of model.root.children)if(!/shadow|pool|beam/i.test(child.name))box.expandByObject(child)
  const lights=new Lights()
  const {front}=model.lamps
  const w=front[0]+.1,n=9
  for(let i=0;i<n;i++)lights.bulb(new T.Vector3((i/(n-1)-.5)*2*w,front[1]-.16-.05*Math.sin(i/(n-1)*Math.PI),front[2]-.09),
    palette[(i+seed)%palette.length],.2)
  return lights
}

/** The holder of Vorblóms Bikarinn wears a gold plate on each front door. */
export function goldPlate(model:VehicleModel) {
  const gold=new T.MeshStandardMaterial({color:0xffc440,metalness:.85,roughness:.24,emissive:0x3a2300})
  const rim=new T.MeshStandardMaterial({color:0x8a5c10,metalness:.8,roughness:.4,emissive:0x140c00})
  const face=new T.BoxGeometry(.014,.085,.34), edge=new T.BoxGeometry(.01,.115,.37), bolt=new T.SphereGeometry(.011,6,5)
  const ray=new T.Raycaster(), from=new T.Vector3(), way=new T.Vector3()
  model.root.updateMatrixWorld(true)
  const skin:T.Mesh[]=[], at={y:.775,z:-.45}
  model.root.traverse(o=>{if(o instanceof T.Mesh && o.visible && !/shadow|pool|beam|bulb|light/i.test(o.name))skin.push(o)})
  for(const s of [-1,1]) {
    // On the door's own skin, above the number and under the window.
    from.set(s*3,at.y,at.z).applyMatrix4(model.root.matrixWorld)
    ray.set(from,way.set(-s,0,0).transformDirection(model.root.matrixWorld))
    const [hit]=ray.intersectObjects(skin,false)
    const x=hit?model.root.worldToLocal(hit.point).x:s*model.lamps.halfWidth
    const plate=new T.Group()
    plate.name='Cutscene · gold plate'
    plate.position.set(x+s*.008,at.y,at.z)
    const front=new T.Mesh(face,gold)
    front.position.x=s*.006
    plate.add(new T.Mesh(edge,rim),front)
    for(const z of [-.15,.15]) {
      const head=new T.Mesh(bolt,rim)
      head.position.set(s*.014,0,z)
      plate.add(head)
    }
    model.root.add(plate)
  }
}

function betty(kit:FarmKit,ctx:FieldContext) {
  const mark=marks['hall.flag']
  const root=new T.Group()
  root.name='Cutscene · Bettý'
  const figure=new FarmKit(()=>0,ctx.light)
  person(figure.world,{height:1.68,coat:0x28687a,scarf:0xde4145,hair:0xc4d4da})
  root.add(figure.finish())
  root.position.set(mark.x,ctx.ground(mark.x,mark.z),mark.z)
  root.rotation.y=Math.PI-mark.yaw
  // Her right arm and the flag are one piece on the shoulder.
  const arm=new T.Group()
  arm.position.set(.22,1.33,0)
  const sleeve=new T.Mesh(new T.CapsuleGeometry(.075,.46,3,7).translate(0,.28,0),new T.MeshLambertMaterial({color:0x28687a}))
  const mitten=new T.Mesh(new T.SphereGeometry(.09,8,6).translate(0,.6,0),new T.MeshLambertMaterial({color:0xde4145}))
  const flag=startingFlag()
  flag.root.position.set(0,.56,0)
  flag.root.scale.setScalar(.84)
  arm.add(sleeve,mitten,flag.root)
  root.add(arm)
  kit.world.ground(mark.x,mark.z).shade(1,.8,.5,'oval')
  return {root,arm,flag,frame(t:number,drop:number,answer?:Act) {
    // Up in the wind until the word, then down in half a second.
    const down=smooth(t,drop,drop+.5),lift=smooth(t,drop-.62,drop-.2)
    // Before that, one dip of the flag for whoever greeted her.
    const dip=answer?smooth(t,answer.t,answer.t+.2)-smooth(t,answer.t+(answer.dur??.3),answer.t+(answer.dur??.3)+.24):0
    // Keep the cloth broadside through the snap, clear of the ice.
    arm.rotation.set(-.1+.5*lift-.22*down+.2*dip,0,-.16+.06*lift-1.57*down-.78*dip)
    flag.pose(t*1.6+down*2.4)
    root.rotation.z=.02*Math.sin(t*1.1)
  }}
}

const flakes=420, plumes=12, vapour=(1+front.length+behind.length)*plumes
export const neonNight:SetBuilder=(ctx,scene):SceneSet=>{
  const {ground}=ctx
  const root=new T.Group()
  root.name='Cutscene · '+scene.id
  ctx.root.add(root)
  const acts=sceneActs(scene)
  const when=(who:ActorId,what:string)=>acts.find(a=>a.who===who&&a.do===what)
  const glows=new Glows(440), kit=new FarmKit(ground,ctx.light)
  root.add(valleySigns(ctx,glows))
  const house=hall(ctx,glows)
  root.add(house.root)

  // The player's machine is the last of the five in front.
  const own:Car=ctx.car
  const prepare=(car:Car,tune=makeTune(car))=>{
    const model=makeVehicle(car,{...tune,wing:false,neon:false})
    ctx.prepareVehicle?.(model)
    Shadows.prepare(model.root)
    root.add(model.root)
    return model
  }
  const go=when('car','launch')?.t??scene.total
  const rail:Rail={launch:go,at:scene.handoff.liveAt,speed:scene.handoff.speed,jump:9}
  const rivals=neonGrid.map(({id,plate,late,jump,speed},i)=>{
    const car=cars.find(c=>c.id===id)!
    const model=withPlate(id,plate,()=>prepare(car))
    const bulbs=dress(model,i*2)
    model.root.add(bulbs.mesh())
    if(id==='lancer')goldPlate(model)
    return {model,bulbs,lamps:lamps(model,glows),mark:marks[`hall.grid.${id}`],i,rail:{launch:go+late,at:rail.at,jump,speed}}
  })
  const saga=prepare(own,{...ctx.tune(own),paint:own.paint}), sagaLight=lamps(saga,glows), storyCar=stageDress(saga,4)
  const beams=dippedBeams(ctx,saga)
  const start=marks['hall.grid.saga']
  const ignite=when('grid','ignite'), own1=when('car','ignite')?.t??0
  // The four wake along the lens, and those behind them in between.
  const fires=(i:number)=>(ignite?.t??0)+(ignite?.dur??0)*(i<front.length?i/front.length:(i-front.length+.6)/behind.length)

  // A lane of coloured lanterns on sticks, all the way to the road: clear of
  // the Sögubíllinn on both sides and of the Lancer beside it.
  for(let i=0;i<19;i++)for(const s of [-1,1]) {
    const lx=-664+i*11.5,lz=start.z+s*2.3,ly=ground(lx,lz),hex=palette[(i*2+(s>0?1:0))%palette.length]
    const stick=kit.world.ground(lx,lz)
    stick.box(0x2c3541,0,.55,0,.06,1.1,.06)
    stick.shape('pane',hex,0,1.18,0,.17,.24,.17)
    stick.box(0x2c3541,0,1.33,0,.24,.05,.24)
    glows.add(hex,1.15,.0065,lx,ly+1.18,lz,.9,.5)
    glows.add(hex,2.6,0,lx,ly+.25,lz,.26,0)
  }

  // Tail-lights of the neighbours still on their way to the hall.
  const road=Array.from({length:13},(_,i)=>({at:7395+i*44+hash(i)*18,a:glows.add(neon.tail,.8,.0052,0,0,0,1,.25),b:glows.add(neon.tail,.8,.0052,0,0,0,1,.25),
    head:glows.add(neon.warm,3.4,.008,0,0,0,.3,0)}))

  const spots:Stand[]=[]
  // Behind the grid, then a lane of them each side of the way out.
  for(let i=0;i<15;i++)spots.push({x:-696.2-1.2*(i%2)-.5*hash(i),z:-758.6+i*.94+.3*hash(i+40),yaw:Math.PI/2+.1*(hash(i+9)-.5)})
  for(let i=0;i<9;i++)spots.push({x:-677.4+i*1.6+.4*hash(i+70),z:-774.6-.9*(i%2),yaw:Math.PI-.5+.3*hash(i)})
  for(let i=0;i<7;i++)spots.push({x:-680.5+i*1.9+.4*hash(i+90),z:-746.9+.9*(i%2),yaw:-.35+.3*hash(i+3)})
  const people=crowd(spots,ground,ctx.light,glows,palette)
  root.add(people.root)
  const starter=betty(kit,ctx)
  root.add(starter.root)

  const heroes=makeHeroes('rally'), cabin=makeCabin(palette)
  heroes.root.visible=true
  const seated=new T.Group()
  seated.add(cabin.root,heroes.root)
  for(const who of ['aron','joi'] as const) {
    const hero=heroes[who],seat=cabin.seats[who]
    hero.rig.position.set(seat.x,seat.y-hero.eyeHeight,seat.z)
    hero.bust(true)
  }
  const home=settle(saga,ground,start.x,start.z,start.yaw)
  seated.position.set(home.x,home.y-.023,home.z)
  seated.rotation.y=Math.PI-start.yaw
  root.add(seated)
  // The dash lights their faces from below; constant, so no shader changes.
  const dash=new T.PointLight(0xffb27a,0,2.6,1.6)
  dash.position.set(home.x+.62,home.y+1.0,home.z)
  const key=new T.PointLight(0xbfd8ff,0,4.5,1.2)
  key.position.set(home.x+2.2,home.y+1.75,home.z-1.1)
  root.add(dash,key)

  // The yard behind them, thrown out of focus.
  const far=bokeh(Array.from({length:34},(_,i)=>({x:(hash(i)-.5)*(i%3?17:9),y:1.15+1.9*hash(i+.2)+(i%4?0:.9),z:-7-7*hash(i+.4),
    size:.2+.24*hash(i+.6),hex:palette[i%palette.length]})))
  seated.add(far.mesh)

  // Night for a film: the moon and the sky step back so the signs can speak.
  const dimmed:(()=>void)[]=[]
  const world=ctx.root.parent
  world?.traverse(o=>{
    if(o instanceof T.Light && o!==dash && o!==key) {
      const was=o.intensity
      o.intensity*=.58
      dimmed.push(()=>{o.intensity=was})
    }
  })

  const snow=new Puffs(flakes,0xdfeaff,'Cutscene · snowfall')
  const breath=new Puffs(vapour,0xb9c9dd,'Cutscene · exhaust')
  // One draw for the whole front row. Spend most of its particles on the
  // CX-30 and the Lancer alongside it in the low tracking shot.
  const emitters=[{model:saga,mark:start,rail,count:384},
    ...rivals.slice(0,front.length).map(r=>({...r,count:r.mark===marks['hall.grid.lancer']?240:64}))]
  const plume=new Puffs(emitters.reduce((n,e)=>n+e.count,0),0xdde8f6,'Cutscene · snow spray')
  root.add(kit.finish(),glows.mesh,snow.mesh,breath.mesh,plume.mesh)

  const carPose:Pose={...home}
  function sagaAt(t:number):Pose {
    const s=railDistance(rail,t)
    return {x:start.x+s,z:start.z,y:0,yaw:start.yaw}
  }
  function carAt(t:number):Pose {
    const {x,z,yaw}=sagaAt(t)
    const f=ground(x-saga.axles.front,z),b=ground(x-saga.axles.rear,z)
    const front=-saga.axles.front,rear=saga.axles.rear
    return {x,z,yaw,y:(b*front+f*rear)/(front+rear)+.023}
  }
  const p=new T.Vector3(),q=new T.Vector3()
  const mark=(id:string)=>{
    const m=(marks as Record<string,{x:number,z:number,yaw:number}>)[id]
    if(!m)throw new Error('No mark '+id)
    return m
  }
  const heads=(who:HeroId)=>{
    const seat=cabin.seats[who]
    return p.set(seat.x,seat.y,seat.z).applyAxisAngle(T.Object3D.DEFAULT_UP,seated.rotation.y).add(seated.position)
  }

  const set:SceneSet={
    root,driver:saga,ground,
    pose(id:MarkId|ActorId,t) {
      if(id==='car')return carAt(t)
      if(id==='betty')return {...marks['hall.flag'],y:ground(marks['hall.flag'].x,marks['hall.flag'].z)}
      if(id==='aron'||id==='joi') {const h=heads(id);return {x:h.x,y:seated.position.y,z:h.z,yaw:start.yaw}}
      const m=mark(id)
      return {...m,y:ground(m.x,m.z)}
    },
    look(id,t,out) {
      if(id==='car')return place(carAt(t),[0,.8,0],out)
      if(id==='aron'||id==='joi')return out.copy(heads(id))
      const m=id==='betty'?marks['hall.flag']:mark(id)
      return out.set(m.x,ground(m.x,m.z)+(id==='betty'?1.6:1.5),m.z)
    },
    rides:id=>id==='car'||id==='aron'||id==='joi',
    speed:t=>railSpeed(rail,t),
    frame(t,dt,shot:Shot,taps,eye) {
      const inside=!!shot.props?.includes('cabin')
      house.frame(t,1,shot.cam.kind==='drone')
      showHomes(lastYear)
      people.frame(t,t>go-.3?1:.45+.35*smooth(t,3.5,5))
      starter.frame(t,when('betty','drop')?.t??go,when('betty','arm'))
      starter.root.visible=t>3
      far.mesh.visible=people.root.visible=true
      if(shot.cam.kind==='close')people.root.visible=false
      else far.mesh.visible=false
      // Vehicles.
      Object.assign(carPose,sagaAt(t))
      settle(saga,ground,carPose.x,carPose.z,carPose.yaw)
      saga.root.visible=!inside
      const speed=railSpeed(rail,t), running=t>=own1
      saga.update(dt,speed,0,false,false,true,0,running&&speed<.1?1100+500*Math.max(0,Math.sin(t*5.2)):undefined)
      const starterKick=(at:number)=>smooth(t,at,at+.06)*(1-.75*smooth(t,at+.1,at+.2)*(1-smooth(t,at+.24,at+.34)))
      const catching=starterKick(own1)
      sagaLight.frame(catching*Number(!inside),Number(running&&!inside),eye)
      storyCar.frame(t,Number(!inside))
      // Its light on the road comes with the lamps, seen from inside as well.
      if(catching>0)beams(carPose,catching)
      else beams.off()
      for(const {model,bulbs,lamps:light,mark:m,i,rail:own} of rivals) {
        const s=railDistance(own,t)
        // Through the windscreen the yard behind them is out of focus.
        model.root.visible=i<front.length||shot.cam.kind!=='close'
        settle(model,ground,m.x+s,m.z,m.yaw)
        model.update(dt,railSpeed(own,t),0,false,false,true)
        light.frame(starterKick(fires(i))*Number(model.root.visible),Number(t>=fires(i)&&model.root.visible),eye)
        bulbs.time.value=t
        bulbs.power.value=2
      }
      for(const [i,c] of road.entries()) {
        const f=road624.at(c.at-t*7.5),v=f.position
        for(const [g,s] of [[c.a,-.7],[c.b,.7]] as const) {
          glows.move(g,p.set(v.x+f.right.x*s,v.y+.8,v.z+f.right.z*s))
          glows.dim(g,t<3.6?.9:0)
        }
        glows.move(c.head,p.set(v.x-f.forward.x*9,v.y+.3,v.z-f.forward.z*9))
        glows.dim(c.head,t<3.6?.42:0)
      }
      // The two of them.
      seated.visible=inside
      dash.intensity=inside?1.15:0
      key.intensity=inside?1.25:0
      if(inside) {
        cabin.frame(t)
        far.frame(t)
        const played=tappedActs(acts,taps.history??{})
        for(const who of ['aron','joi'] as const) {
          const at=cabin.seats[who]
          const pose=heroPose(who,played,t,act=>{
            const to=act.toward
            if(!to)return
            if(to==='aron'||to==='joi')q.copy(cabin.seats[to])
            else {
              set.look(to,t,q).sub(seated.position).applyAxisAngle(T.Object3D.DEFAULT_UP,-seated.rotation.y)
            }
            q.sub(at)
            return {yaw:Math.atan2(q.x,q.z),pitch:-Math.atan2(q.y,Math.hypot(q.x,q.z))}
          },taps[who],{seat:'car',drives:who==='joi'})
          heroes[who].apply(pose)
        }
      }
      // Weather, round the lens. Near flakes are few and pass quickly.
      const reach=11
      for(let i=0;i<flakes;i++) {
        const wrap=(v:number,c:number,span:number)=>c+((v-c)%span+1.5*span)%span-.5*span
        const fall=.62+.3*hash(i+.3)
        const x=wrap(hash(i)*40+t*.55+.35*Math.sin(t*.9+i),eye.x,reach*2)
        const z=wrap(hash(i+.5)*40+t*.2+.3*Math.cos(t*.7+i*1.3),eye.z,reach*2)
        const y=wrap(hash(i+.7)*40-t*fall,eye.y,9)
        const near=Math.hypot(x-eye.x,y-eye.y,z-eye.z)
        snow.set(i,x,y,z,.012+.014*hash(i+.9),inside&&near<2.4?0:.75*smooth(reach-near,0,3))
      }
      snow.commit()
      // Exhaust: a puff every third of a second from each running engine.
      let n=0
      for(const {model,at,pipe} of [...rivals.map(r=>({model:r.model,at:fires(r.i),pipe:r.lamps.pipe})),{model:saga,at:own1,pipe:sagaLight.pipe}]) {
        for(let k=0;k<plumes;k++,n++) {
          const period=1.7,age=((t-at)-k*period/plumes)%period
          if(t<at+k*period/plumes || age<0 || t>go+.8 || inside){breath.set(n,0,-50,0,.1,0);continue}
          p.copy(pipe).applyMatrix4(model.root.matrixWorld)
          breath.set(n,p.x-age*.9,p.y+age*(.34+.2*hash(n)),p.z+.25*age*(hash(n+.4)-.5),.1+.34*age,.17*(1-age/period)*smooth(age,0,.1))
        }
      }
      breath.commit()
      // Replay from the contact patch at birth, even on a seek. The light
      // powder curls outwards, while chunks skip once and settle on the snow.
      let active=0
      for(const {model,mark,rail:run,count} of emitters) {
        if(inside||t<=run.launch)continue
        const tyre=model.axles.rearTyre
        const track=tyre?.x??model.lamps.halfWidth-.1, width=tyre?.width??.2
        const life=1.1, rate=count/life, last=Math.floor((t-run.launch)*rate)
        for(let j=last;j>=0&&j>last-count;j--) {
          const born=run.launch+j/rate, age=t-born
          const seed=j+mark.z*17, side=j%2?1:-1, chip=hash(seed)<.58
          const speed=railSpeed(run,born), kick=Math.min(1,speed/7)
          const up=(1.4+3.2*hash(seed+.1))*(.55+.45*kick)
          const drag=chip?age:(1-Math.exp(-3*age))/3
          const across=(.4+2.9*hash(seed+.2))*(.45+.55*kick)
          const back=(.6+3.5*hash(seed+.3))*(.4+.6*kick)
          const x=mark.x+railDistance(run,born)-model.axles.rear-.08-back*drag
          const z=mark.z+side*(track+width*(hash(seed+.4)-.5)+across*drag)
          const size=hash(seed+.5)
          const fade=(1-age/life)*smooth(age,0,.05)*smooth(speed,0,1.8)
          if(chip) {
            const since=age-2*up/9.81
            const h=since<0?age*(up-4.905*age):since*(up*.35-4.905*since)
            if(h<=0)continue
            plume.set(active++,x,ground(x,z)+.025+h,z,.012+.038*size,.9*fade,1)
          } else {
            const h=.07+drag*up*.75+.09*Math.sin(11*age+seed)*age
            plume.set(active++,x,ground(x,z)+h,z,(.09+.75*age)*(.75+.6*size),.28*fade)
          }
        }
      }
      plume.commit(active)
    },
    dispose() {house.dispose();showHomes();for(const undo of dimmed)undo()},
  }
  return set
}
export const bonnet:Vec3=[0,.8,2]
