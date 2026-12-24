import * as T from 'three'
import type { Cabin } from '../cabin-glass'
import { drivers, type DriverId } from '../driver-roster'
import { tractorSeats, type TractorSeat } from '../tractor-seat'
import type { Car, Vehicle } from '../types'
import { Arms, suitOf } from './arms'
import { Bench, silvered } from './bench'
import { Windscreen } from './glass'
import { panesOf, plainHouse } from './house'
import { Dials, revBand } from './dials'
import { bottleStand, Holder, mapScreen, slideBand, stalk } from './fittings'
import { Body, toySheep, type Interior } from './interior'
import { dialsOf } from './looks'
import { liveMirrors, RearView } from './mirror'
import { Lever, Nodder, type Alive } from './motion'
import { onTheBrow, tractorDress, type TractorDress } from './characters'
import { trinket } from './trinkets'
import type { Seat } from './road'
import { alloy, cloth, ease, enamel, gloss, lamp, mix, shell, through, Trim, type P, type Stuff } from './trim'

// The driver's place on the Massey Fergusons. Bonnet, stack, posts and roof
// are the tractor's own. This adds what the driver has in his hands: a big
// thin wheel, round dials in a red binnacle, levers, switches and a sheep.

const turn=(x:number,y:number,z:number,at:P=[0,0,0]) => new T.Matrix4().makeRotationFromEuler(new T.Euler(x,y,z,'YXZ')).setPosition(...at)
const iron=shell(0x26282c,.5)

/** Three triangles, each with a red heart, on a disc. */
function badge(t:Trim, frame:T.Matrix4, r:number, red:number) {
  t.turn(frame,40,[[-.004,r*1.10],[.0005,r*1.10,alloy(0xd5dbe2,.2)],[.0015,r*1.0,alloy(0xd5dbe2,.2)],[.0012,0,gloss(red)]])
  const plate=(x:number,y:number,s:number,z:number,stuff:Stuff)=>t.plate(stuff,frame.clone().multiply(new T.Matrix4().makeTranslation(x,y,z)),[[0,-s],[s*.98,s*.62],[-s*.98,s*.62]],.0008,.0002)
  for (const [x,y] of [[0,.30],[-.27,-.10],[.27,-.10]] as const) {
    plate(x*r,y*r,r*.40,.0022,enamel(0xf7f3ea))
    plate(x*r,y*r+r*.02,r*.225,.0028,gloss(red))
  }
}

/** Drawn about its own axis: X right, Y up, Z to the driver. */
export function tractorWheel(t:Trim, R:number, red:number, {rim,mark,spoke}:TractorDress) {
  const hard=shell(0x0b0b0d,.30)
  t.sheet((u)=>{ const a=u*2*Math.PI; return Math.abs(a-Math.PI/2)<.10 ? mark : rim },120,16,(u,v)=>{
    const a=u*2*Math.PI, q=v*2*Math.PI, r=.0138
    // Finger grooves run round the back of the rim.
    const dent=Math.sin(q)<.2 ? .0011*Math.cos(a*44) : 0, k=R+Math.cos(q)*(r+dent)
    return [k*Math.cos(a),k*Math.sin(a),Math.sin(q)*(r*1.08+dent)]
  })
  // Three flat spokes of pressed steel, each with three round holes' worth of light in it.
  for (const a of [Math.PI*.5+Math.PI,.20,Math.PI-.20]) {
    const c=Math.cos(a), s=Math.sin(a)
    for (const side of [-1,1]) t.tube(spoke,k=>{ const r=mix(.040,R-.008,k), w=side*mix(.016,.009,k); return [c*r-s*w,s*r+c*w,-.050*(1-k)**1.4] },.0042,14,10,[0,0,1],false)
    for (const at of [.34,.62]) { const r=mix(.040,R-.008,at), z=-.050*(1-at)**1.4; t.tube(spoke,k=>{ const w=mix(-1,1,k)*mix(.016,.009,at); return [c*r-s*w,s*r+c*w,z] },.0036,4,8,[0,0,1],false) }
  }
  t.turn(turn(0,0,0),40,[[-.085,.034],[-.050,.046,hard],[-.030,.047,hard],[-.020,.040,hard],[-.0185,.034,spoke],[-.0185,0,hard]])
  badge(t,turn(0,0,0,[0,0,-.0165]),.0285,red)
}

/** A pull knob on a short stalk. */
function pull(t:Trim, at:P, lean:number, colour:number) {
  t.turn(turn(lean,0,0,at),20,[[0,.0095],[.0015,.0095,alloy()],[.0025,.0040,alloy()],[.014,.0040,alloy()],[.016,.0095,shell(colour,.3)],[.021,.0105,shell(colour,.3)],[.025,.0075,shell(colour,.3)],[.026,0,shell(colour,.3)]])
}
/** A small round gauge with a needle that rests where a healthy engine keeps it. */
function gauge(t:Trim, at:P, lean:number, r:number, needle:number) {
  const frame=turn(lean,0,0,at)
  t.turn(frame,32,[[-.004,r*1.16],[.004,r*1.16,alloy(0xd5dbe2,.2)],[.005,r*1.02,alloy(0xd5dbe2,.2)],[.002,r*.98,shell(0x0d0e10,.4)],[.002,0,shell(0x0d0e10,.4)]])
  const put=(x:number,y:number,z:number):P=>{ const v=new T.Vector3(x,y,z).applyMatrix4(frame); return [v.x,v.y,v.z] }
  for (let i=0;i<=6;i++) { const a=mix(-2.3,2.3,i/6); t.block(i>4 ? lamp(0xff5030,.35) : lamp(0xf1ead6,.45),put(Math.sin(a)*r*.78,Math.cos(a)*r*.78,.0024),[.0016,r*.22,.0004],.0001,frame.clone().setPosition(0,0,0).multiply(new T.Matrix4().makeRotationZ(-a))) }
  t.block(lamp(0xff6a2a,.7),put(Math.sin(needle)*r*.36,Math.cos(needle)*r*.36,.0034),[.0018,r*.86,.0006],.0002,frame.clone().setPosition(0,0,0).multiply(new T.Matrix4().makeRotationZ(-needle)))
}

function binnacle(t:Trim, seat:Seat, s:TractorSeat, {coat,plate,metal}:TractorDress) {
  const y0=seat.eye.y-.325, z0=seat.eye.z-.672, lean=-.30, foot=s.hood-.09
  const frame=turn(lean,0,0,[0,y0,z0]), put=(p:P):P=>{ const v=new T.Vector3(...p).applyMatrix4(frame); return [v.x,v.y,v.z] }
  // A pressed housing: round shoulders, a rolled brow over the glass, a long apron down to the scuttle.
  const wide=(v:number)=>mix(.205,.262,ease(.42,1,v))
  t.sheet(coat,64,34,(u,v)=>{
    const a=u*2*Math.PI, c=Math.cos(a), q=Math.sin(a), p=5, k=1/Math.pow(Math.pow(Math.abs(c),p)+Math.pow(Math.abs(q),p),1/p)
    // v runs from the head to the foot of the housing.
    const y=mix(y0+.092,foot,v), w=wide(v)*(1-.10*(1-ease(0,.10,v))), d=mix(.042,.070,v)*(1-.35*(1-ease(0,.08,v)))
    // Its face lies in the plane of the dials.
    return [c*k*w,y,z0-.002-d-(y-y0)*Math.tan(-lean)+q*k*d]
  },{shade:(_,v)=>mix(1,.55,ease(.4,1,v))})
  t.sheet(coat,40,8,(u,v)=>{ const x=mix(-.186,.186,u), a=v*Math.PI; return [x,y0+.088+.010*Math.sin(a)+.006*(1-(x/.186)**4),z0-.062+.115*v] },{to:[0,1,0]})
  t.sheet(shell(0x111215,.8),40,6,(u,v)=>{ const x=mix(-.186,.186,u); return [x,y0+.083+.006*(1-(x/.186)**4),z0-.030+.083*v] },{to:[0,-1,0],shade:()=>.5})
  t.tube(metal,k=>{ const x=mix(-.186,.186,k); return [x,y0+.088+.006*(1-(x/.186)**4),z0+.053] },.0030,24,8)
  // The plate the dials sit in, with its screws.
  t.block(plate,put([0,0,-.008]),[.352,.146,.014],.010,turn(lean,0,0))
  for (const x of [-.170,.170]) for (const y of [-.067,.067]) t.turn(frame.clone().multiply(new T.Matrix4().makeTranslation(x,y,-.0012)),14,[[0,.0042],[.0014,.0036,alloy()],[.0018,0,alloy()]])
  // Jewels: charge, oil and main beam. Below them switches, the key with its tag, and two pulls.
  for (const [x,c] of [[-.052,0xff3426],[0,0xffa628],[.052,0x35d07a]] as const) t.turn(turn(lean,0,0,put([x,-.086,.012])),20,[[-.002,.0085],[.002,.0085,alloy(0xd5dbe2,.2)],[.003,.0068,alloy(0xd5dbe2,.2)],[.0058,.0040,lamp(c,.55)],[.0062,0,lamp(c,.55)]])
  for (const x of [-.118,-.088]) { t.turn(turn(lean,0,0,put([x,-.086,.012])),18,[[0,.0085],[.002,.0085,alloy()],[.003,.005,alloy()]]); t.tube(alloy(0xe0e5ea,.18),k=>put([x,-.086+.010*k,.014+.018*k]),(k)=>[.0024+.0012*k,.0024+.0012*k],5,10) }
  t.turn(turn(lean,0,0,put([.100,-.086,.012])),24,[[0,.0125],[.003,.0125,alloy(0xd5dbe2,.2)],[.0042,.0095,alloy(0xd5dbe2,.2)],[.0036,0,iron]])
  t.block(alloy(0xb7a162,.3),put([.100,-.086,.026]),[.0030,.017,.022],.0012,turn(lean,0,0))
  t.tube(cloth(0xd7282c),k=>put([.100+.010*Math.sin(k*3),-.098-.050*k,.034-.006*k]),(k)=>[.0052,.0016],12,10,[0,0,1])
  t.block(cloth(0xf4efe2),put([.1015,-.152,.029]),[.020,.026,.004],.0018,turn(lean,0,.12))
  pull(t,put([.142,-.086,.012]),lean,0x101114)
  // Fuel and temperature, one on each shoulder of the housing.
  for (const s of [-1,1]) gauge(t,put([s*.206,-.018,-.001]),lean,.022,s<0 ? .9 : -.2)
}

/** The hand throttle on its quadrant, about the point it turns on. It follows the engine. */
function throttle(t:Trim, {knobs,metal}:TractorDress) {
  const arm=through([[0,0,0],[.045,.008,.005],[.090,.022,.015]]), e=arm(1)
  t.tube(metal,arm,.0042,12,10)
  t.sheet(enamel(knobs[2]),20,14,(u,v)=>{ const a=u*2*Math.PI, q=v*Math.PI, r=.0135; return [e[0]+r*Math.sin(q)*Math.cos(a),e[1]+r*Math.cos(q),e[2]+r*Math.sin(q)*Math.sin(a)] })
}

/** The two levers over the gearbox and the cover they grow out of. */
function levers(t:Trim, seat:Seat, {knobs,metal}:TractorDress) {
  const {y,z}=seat.wheel
  for (const [x,back,ball] of [[.128,.085,knobs[0]],[.205,.135,knobs[1]]] as const) {
    const rod=through([[x*.55,y-.52,z-.10],[x*.85,y-.30,z-.06+back*.4],[x,y-.135,z-.02+back]])
    t.tube(metal,rod,(k)=>[mix(.0085,.0060,k),mix(.0085,.0060,k)],16,12,[0,0,1])
    const k=rod(1)
    t.sheet(gloss(ball),24,16,(u,v)=>{ const a=u*2*Math.PI, q=v*Math.PI, r=.0215*(1-.10*Math.cos(q)); return [k[0]+r*Math.sin(q)*Math.cos(a),k[1]+.010+r*1.12*Math.cos(q),k[2]+r*Math.sin(q)*Math.sin(a)] })
  }
}

/** The steering column in its sleeve. Drawn in the wheel's frame. */
function sleeve(t:Trim, paint:number) {
  t.tube(iron,k=>[0,-.002-.01*k,-.065-.20*k],()=>[.026,.026],8,20,[0,1,0])
  t.turn(turn(0,0,0),28,[[-.120,.030],[-.112,.034,enamel(paint)],[-.092,.034,enamel(paint)],[-.084,.028,enamel(paint)]])
}

/** The mirror on its rod. Returns where it hangs. */
function frameTrim(t:Trim, s:TractorSeat, seat:Seat):T.Vector3 {
  // The mirror hangs from the head of the windscreen on a bent rod. Close to the eyes a smaller one will do.
  const z=s.wind+.075, near=mirrorSize(seat,z), at=new T.Vector3(.30*(seat.eye.z-z)-.012,Math.min(seat.eye.y+.33*(seat.eye.z-z),s.brow-.075),z)
  t.tube(iron,through([[at.x-.05,s.brow-.030,s.wind+.02],[at.x-.03,s.brow-.040,s.wind+.05],[at.x,at.y+.03*near,at.z-.012]]),.0065,14,10,[0,0,1])
  t.sheet(shell(0x0b0c0e,.35),40,10,(u,v)=>{
    const a=u*2*Math.PI, c=Math.cos(a), q=Math.sin(a), k=1/Math.pow(Math.pow(Math.abs(c),6)+Math.pow(Math.abs(q),6),1/6), e=Math.cos(v*Math.PI/2)**.7
    const p=new T.Vector3(c*k*.112*e,q*k*.034*e,-.022*Math.sin(v*Math.PI/2)).multiplyScalar(near).applyEuler(tilt)
    return [at.x+p.x,at.y+p.y,at.z+p.z]
  })
  // The lip that holds the glass.
  t.sheet(shell(0x0b0c0e,.35),40,2,(u,v)=>{
    const a=u*2*Math.PI, c=Math.cos(a), q=Math.sin(a), k=1/Math.pow(Math.pow(Math.abs(c),6)+Math.pow(Math.abs(q),6),1/6)
    const p=new T.Vector3(c*k*mix(.112,.103,v),q*k*mix(.034,.027,v),.0004*v).multiplyScalar(near).applyEuler(tilt)
    return [at.x+p.x,at.y+p.y,at.z+p.z]
  },{to:[0,0,1]})
  return at
}
const tilt=new T.Euler(.10,-.24,0,'YXZ')
const mirrorSize=(seat:Seat, z:number)=>T.MathUtils.clamp((seat.eye.z-z)/.66,.6,1)

export function tractorInterior(car:Car, vehicle:Vehicle, alone:boolean, person?:DriverId):Interior|undefined {
  const frame=vehicle.lamps.frame, s=tractorSeats.get(frame)
  if (!s) return
  const paint=new T.Color(car.paint).getHex(), red=0xc4161c
  // Where the glass leans over the dials, everything moves back out from under it.
  const glass=T.MathUtils.lerp(s.post,s.wind,T.MathUtils.clamp((s.eye-.213-s.hood-.066)/(s.brow-s.hood-.066),0,1)), back=T.MathUtils.clamp(glass-.058,0,.22)
  const seat:Seat={ eye:new T.Vector3(0,s.eye+.012,.80+back), wheel:new T.Vector3(0,s.eye-.372,.262+back), tilt:.50, rim:.205 }
  const shape={ belt:s.hood+.066, height:s.brow, cowl:s.post, deck:s.rear, roofF:s.wind, roofR:s.back, pillar:9 } as unknown as Cabin
  const house=plainHouse(shape,s.width-.028,s.width-.028)
  const bench=new Bench(panesOf(house),new T.Vector3(0,s.hood+.4,.7)), {root,light}=bench
  let hook=new T.Vector3()
  const dress=tractorDress(car.id,paint)
  bench.add('Binnacle',t=>binnacle(t,seat,s,dress))
  bench.add('Levers',t=>levers(t,seat,dress))
  const gas=new T.Group()
  gas.position.set(.060,seat.wheel.y-.012,seat.wheel.z-.055)
  root.add(gas)
  bench.add('Hand throttle',t=>throttle(t,dress),gas,'moving')
  bench.add('Cab trim',t=>{ hook=frameTrim(t,s,seat) })
  const rake=new T.Matrix4().makeRotationX(-seat.tilt).setPosition(seat.wheel), post=new T.Group(), wheel=new T.Group()
  rake.decompose(post.position,post.quaternion,post.scale)
  root.add(post)
  bench.add('Column',t=>sleeve(t,paint),post)
  post.add(wheel)
  bench.add('Steering wheel',t=>tractorWheel(t,seat.rim,red,dress),wheel,'moving')
  const hood=new T.Group(), y0=seat.eye.y-.325, z0=seat.eye.z-.672
  hood.position.set(0,y0,z0)
  hood.rotation.x=-.30
  hood.translateZ(.0100)
  root.add(hood)
  const dials=dialsOf(car.id,car.topSpeed>240 ? 280 : 240), cluster=new Dials(bench,hood,dials)
  light.lamps.value[0].set(0,y0+.015,z0+.022,.022)
  light.tints.value[0].copy(light.ink.value.set(dials.dusk))
  const rear=alone && liveMirrors() ? bench.own(new RearView(s.eye+.05,s.rear+.95)) : undefined
  // Bolted to the brow: the bands of light. On arms beside it: the map, and the cup with what one holds.
  const brow=(q:number):P=>{ const x=mix(-.150,.150,q); return [x,y0+.0965+.006*(1-(x/.186)**4),z0+.052] }, mapAt:P=[.316,y0+.142,z0+.012], cup:P=[-.285,y0+.030,z0+.020]
  bench.add('Fittings',t=>{
    revBand(t,q=>{ const x=mix(-.105,.105,q); return [x,y0+.0815+.006*(1-(x/.186)**4),z0+.0535] },[0,.1,1])
    slideBand(t,brow,[0,.15,1])
    for (const x of [-.11,.11]) t.tube(iron,k=>[x,y0+.085+.012*k,z0+.040+.010*k],.0035,3,8,[1,0,0])
    // The bottle rides on the shoulder of the housing.
    bottleStand(t,[.143,y0+.0985,z0-.030],.092,-.30)
    onTheBrow(t,car.id,bench.prints,[-.004,y0+.0985,z0-.032])
    t.tube(alloy(0xc6ccd3,.24),through([[.186,y0-.060,z0-.030],[.272,y0+.010,z0-.026],[mapAt[0]-.010,mapAt[1]-.020,mapAt[2]-.018]]),.0062,16,10,[0,0,1])
    t.tube(alloy(0xc6ccd3,.24),through([[-.186,y0-.060,z0-.030],[-.250,y0-.050,z0-.010],[cup[0],cup[1]-.004,cup[2]]]),.0062,16,10,[0,0,1])
  })
  const mount=new T.Group()
  mount.position.set(...mapAt)
  mount.rotation.set(-.16,-.36,0,'YXZ')
  root.add(mount)
  const {screen,warn}=mapScreen(bench,mount,'#ffc42e',.170,rear,false)
  light.lamps.value[1].set(mapAt[0],mapAt[1],mapAt[2]+.01,.010)
  light.tints.value[1].set(0x9fc4ff)
  const holder=new Holder(bench,cup,.112,-1,.35)
  const mirror=new T.Mesh(bench.own(silvered(.106,.030,6)),rear?.glass('inside',new T.Color(car.paint)) ?? bench.silver())
  mirror.position.copy(hook).add(new T.Vector3(0,0,.0012).applyEuler(tilt))
  mirror.rotation.copy(tilt)
  mirror.scale.setScalar(mirrorSize(seat,s.wind+.075))
  root.add(mirror)
  let windscreen:Windscreen|undefined
  if (s.glazed) {
    // The sheet itself reaches under the rubber of the modelled cab.
    const half=Math.max(.508,s.width-.010), sheet=plainHouse({...shape,belt:s.hood-.018} as Cabin,half,half)
    windscreen=bench.own(new Windscreen(sheet,bench.trim,9,light,bench.sun,{high:s.hood+.02,edge:s.post+.10,half:s.width-.04,paint:0x15161a}))
    root.add(windscreen.root)
  }
  // It stands on the brow over the dials, where the wheel leaves it in view.
  const alive:Alive[]=[new Lever(gas,(f,r)=>f.brake ? 0 : Math.min(1,.12+r.rpm/9000+(r.boost ? .15 : 0)),(g,at)=>{ g.rotation.z=-.10-.62*at },3,.6),new Nodder(toySheep(bench,[-.140,seat.eye.y-.2238,seat.eye.z-.676]))], charm=trinket(bench,car.id,hook.clone().add(new T.Vector3(0,-.034*mirrorSize(seat,s.wind+.075),-.008)),1.05)
  if (charm) alive.push(charm)
  const driver=person ?? drivers.find(d=>d.car===car.id)?.id
  const size=driver==='aron' ? .84 : 1
  const arms=new Arms(bench.trim,suitOf(driver,paint),{
    shoulders:[new T.Vector3(-.195*size,seat.eye.y-.27,seat.eye.z+.03),new T.Vector3(.195*size,seat.eye.y-.27,seat.eye.z+.03)],
    upper:.30,fore:.262,
  },seat.rim,size)
  const lever=new T.Matrix4().compose(new T.Vector3(.205,seat.wheel.y-.115,seat.wheel.z+.115),new T.Quaternion().setFromEuler(new T.Euler(-1.05,-.10,-.25)),new T.Vector3(1,1,1))
  // The driver one sees from outside gets up, and takes wheel, column and any dark glass along.
  const body=new Body(frame)
  body.hide(frame.getObjectByName('Driver and steering wheel'))
  // The one wiper of the modelled cab lies across the view. Two that work take its place.
  const plane=(y:number)=>T.MathUtils.mapLinear(y,s.hood+.03,s.brow,s.post,s.wind)
  body.clear(name=>name==='Polarized glass' ? ()=>true
    : name==='Polished steel' && s.glazed ? (x,y,z)=>Math.abs(x)<.20 && y>s.hood+.045 && y<s.hood+.54 && Math.abs(z-plane(y)+.035)<.075
    : name==='Graphite' ? (x,y,z)=>Math.abs(x)<.075 && y>s.hood-.16 && z>.09 && z<.50 || Math.abs(x)<.36 && y>s.hood+.02 && z<-1.4
    : undefined,true)
  // A tall blower sinks into the bonnet until the road shows over it.
  body.sink(/Polished steel|Cast iron|Coach enamel|Pinstripes/,(x,y,z)=>Math.abs(x)<.38 && y>s.hood+.02 && z<-.55 && z>-1.6,seat.eye,.092)
  return { bench, seat, column:rake, wheel, lock:[1.9,.85], arms, lever, cluster, screen, warn, holder, windscreen, rear, alive, pitch:.120, fov:60, body }
}
