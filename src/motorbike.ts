import { paintBrand } from './brand-badge'
import * as T from 'three'
import { loft } from './motorbike-loft'
import { BodyMesh, mix, type P } from './body-mesh'
import { bikeWheel, bikeRadius, frontZ, rearZ, wheelWidth } from './motorbike-wheel'
import { turnBikeWheel } from './bike-spokes'
import { bikeRider } from './motorbike-rider'
import { vehicleCanvas, vehicleDetail } from './vehicle-detail'
import { addGround } from './body-ground'
import { lampGlow } from './body-glow'
import { lens, lensUV, roadLamps } from './road-lamps'
import { finishPanels } from './vehicle-finish'
import { makeExhaust } from './exhaust'
import { paintPlate } from './plates'
import { repaintable } from './plate-repaint'
import { SprungBody, springsFor, springsOf } from './sprung-body'
import { Rearing } from './rearing'
import type { Car, Tune, Vehicle, VehicleModel } from './types'
import { drain, type Steps } from './steps'
import { coachOf } from './coachwork'
import { modelledSurtur, surturFittings, surturJoints, surturKit } from './surtur-coach'
import { Surroundings } from './surroundings'

const tau=Math.PI*2
const tips=[-.163,.163] as const
const pipeY=.587, pipeZ=.893
const plateY=.784, plateZ=.976, plateWidth=.294, plateHeight=.136
type Station=[z:number, base:number, top:number, half:number]

function graphics(car:Car,tune:Tune):T.CanvasTexture|null {
  if(typeof document==='undefined')return null
  const {canvas,ctx:c}=vehicleCanvas(1024,512)
  if(!c)return null
  paintPlate(c,'motorbike',0,0,512,128)
  paintBrand(c,car,640,8,168,110)
  // Leave the edges transparent so the inlay follows the curved covers.
  const tint=new T.Color(tune.paint)
  const bright=tint.r*.213+tint.g*.715+tint.b*.072>.24
  c.fillStyle=bright?'#141a24':'#fff8ea'
  c.textAlign='center'
  c.textBaseline='middle'
  c.font='italic 900 212px "Barlow Condensed",Arial,sans-serif'
  c.fillText('SURTUR',506,255,881)
  c.fillRect(111,349,768,12)
  const map=new T.CanvasTexture(canvas)
  map.name='Surtur graphics'
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return repaintable(map,()=>graphics(car,tune))
}

function rig(root:T.Group) {
  const bank=root.getObjectByName('Lean pivot')!
  const frame=root.getObjectByName('Sprung frame')!
  const front=root.getObjectByName('Front wheel')!
  const rear=root.getObjectByName('Rear wheel')!
  const fork=root.getObjectByName('Steering stem')!
  const helm=root.getObjectByName('Rider helmet')
  const joints=surturJoints(frame,fork,rear)
  let pitch=0, heave=0, angle=0, turn=0
  const rearing=new Rearing('motorbike')
  const forks=new SprungBody(springsFor('motorbike'))
  springsOf.set(root,forks)
  const pose:Vehicle['update']=(dt,speed,steer,brake,boost,motion=true,_,gridRpm,load)=>{
    if(dt===0 && speed!==0)return
    // Two contact patches form the roll axis. Low speeds use the bars.
    // At road speed, the head follows the exit while the body banks.
    const run=T.MathUtils.smoothstep(Math.abs(speed),1.2,22)
    const blend=dt>0?-Math.expm1(-dt*9):1
    // With the forces of the bend at hand it leans as far as they ask, 44 degrees at the most.
    const sprung=load && motion && gridRpm===undefined ? load : undefined
    const tilt=sprung ? -T.MathUtils.clamp(Math.atan(sprung.across/30)+steer*.12,-.77,.77)*run : -steer*run*(motion?.62:.32)
    bank.rotation.z+=(tilt-bank.rotation.z)*blend
    turn+=(-steer*(.38-.32*run)-turn)*blend
    if(!joints)fork.rotation.y=turn
    if(helm) {
      helm.rotation.y=-steer*(motion?.36:.1)
      helm.rotation.z=-bank.rotation.z*.61
      helm.rotation.x=(motion&&boost?.14:0)+run*.062
    }
    const lean=bank.rotation.z
    // Use the support function of the elliptical tyre crown. The rear
    // section is wider, so raise that axle slightly more in a bank.
    const sn=Math.sin(lean),cs=Math.cos(lean)
    const crown=.23*bikeRadius*cs
    const f=Math.hypot(crown,wheelWidth(true)*.5*sn)-crown
    const r=Math.hypot(crown,wheelWidth(false)*.5*sn)-crown
    bank.position.y=(f+r)*.5
    fork.position.y=bikeRadius+(f-r)*.5/cs
    rear.position.y=bikeRadius+(r-f)*.5/cs
    angle=(angle-speed*dt/bikeRadius)%tau
    front.rotation.x=rear.rotation.x=angle
    turnBikeWheel(front,speed,dt)
    turnBikeWheel(rear,speed,dt)
    const squat=motion&&boost?1:0
    const brakeLoad=motion && brake?run:0
    const rev=motion && gridRpm!==undefined?T.MathUtils.clamp((gridRpm-850)/7100,0,1):0
    pitch+=((-.043*brakeLoad+.029*squat+.013*rev)-pitch)*blend
    heave+=((-.026*brakeLoad-.009*squat)-heave)*blend
    if(sprung) {
      rearing.update(dt,boost && speed>2,sprung.air,forks)
      forks.update(dt,sprung)
      pitch=forks.pitch
      heave=forks.heave
    }
    // On its hind wheel, less of it the further it leans into a bend.
    const up=sprung ? rearing.up*(1-.4*Math.min(1,Math.abs(lean)/.7)) : 0
    bank.rotation.x=up
    bank.position.y+=Math.sin(up)*rearZ
    bank.position.z=(1-Math.cos(up))*rearZ
    frame.rotation.x=pitch
    frame.position.set(0,heave,-pitch*bikeRadius)
    joints?.(turn)
  }
  function reset() {
    bank.rotation.z=angle=turn=pitch=heave=0
    forks.reset()
    rearing.reset()
    pose(0,0,0,false,false)
  }
  return {pose,reset}
}

export function makeMotorbike(car:Car,tune:Tune,actor?:T.Group):VehicleModel {
  return drain(motorbikeSteps(car,tune,actor))
}

export function* motorbikeSteps(car:Car,tune:Tune,actor?:T.Group):Steps<VehicleModel> {
  const root=new T.Group(), bank=new T.Group(), frame=new T.Group()
  root.name=car.make+' '+car.model
  bank.name='Lean pivot'
  frame.name='Sprung frame'
  root.add(bank)
  bank.add(frame)
  // With its file at hand she is the modelled machine. The rest of this page is for whoever has none.
  const coach=coachOf('motorbike'), kit=coach && (yield* surturKit(coach,tune))
  const front=kit?.wheels.front.group ?? bikeWheel(true,tune), rear=kit?.wheels.rear.group ?? bikeWheel(false,tune)
  const stem=new T.Group()
  stem.name='Steering stem'
  stem.position.set(0,bikeRadius,frontZ)
  rear.position.set(0,bikeRadius,rearZ)
  stem.add(front)
  bank.add(stem,rear)
  const axles=addGround(root,.614,2.12,tune,
    {x:0,z:frontZ,radius:bikeRadius,width:wheelWidth(true)},
    {x:0,z:rearZ,radius:bikeRadius,width:wheelWidth(false)})
  const g=new BodyMesh()
  const finish=(name:string,color:string,roughness:number,metalness:number)=>
    new T.MeshStandardMaterial({name,color,roughness,metalness,side:T.DoubleSide})
  const paint=finish('Bodywork',tune.paint,.295,.47)
  const wrap=finish('Motorsport wrap',tune.paint,.33,.31)
  const stripe=finish('Accent',tune.accent,.28,.22)
  const carbon=finish('Clear-coated carbon','#242c36',.28,.42)
  const black=finish('Lower trim','#111520',.72,.13)
  const steel=finish('Brushed titanium','#bdc9d6',.29,.79)
  const brass=finish('Anodised forks','#ebb54d',.26,.71)
  const iron=finish('Alloy casing','#535b68',.44,.65)
  const visor=finish('Privacy glass','#064659',.12,.63)
  const lettering=new T.MeshBasicMaterial({name:'Lettering',map:graphics(car,tune),
    side:T.DoubleSide,toneMapped:false,alphaTest:.44})
  const glow=lampGlow(frame),lights=roadLamps(false,glow.taillights)
  const brandUV = (u:number,v:number):[number,number]=>[(640+168*u)/1024,1-(118-110*v)/512]
  function* handmade():Steps<void> {
  const sections=vehicleDetail(16,24,36)
  const rally=tune.kit==='rally'
  const arch=(n:number)=>n*(1.098-.098*n*n)
  function shell(mat:T.Material, path:Station[]){
    const smooth=vehicleDetail(1,2,3)
    const rings=(path.length-1)*smooth
    const slice=loft(path)
    g.grid(mat,sections,rings,(u,v)=>{
      const [z,base,top,x]=slice(Math.round(v*rings)/smooth)
      const a=(u+.5)*tau
      return [x*arch(Math.sin(a)),mix(base,top,.5+.5*arch(Math.cos(a))),z]
    })
  }
  function pipe(mat:T.Material,a:P,b:P,r:number,normal:P=[1,0,0],facets=9) {
    g.tube(mat,t=>t?b:a,1,r,normal,facets)
  }
  // Aluminium twin-spar frame, exposed cases, swept headers and finned
  // cooler. Wheelbase is 1,470 mm, measured between the animated hubs.
  shell(iron,[[-.31,.35,.53,.094],[-.235,.264,.63,.138],[.028,.21,.598,.15],[.16,.301,.476,.083]])
  g.box(black,[0,.517,-.302],.351,.275,.065)
  yield
  for(let i=0;i<11;i++)g.box(iron,[0,.407+i*.023,-.338],.34,.008,.008)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.067
    g.tube(iron,t=>[x*(1-t*.39),.439-.229*Math.sin(t*Math.PI*.55),-.295-.089*Math.sin(t*Math.PI)+.149*t*t*t],
      vehicleDetail(12,16,20),.017,[1,0,0],vehicleDetail(8,10,13))
  }
  shell(carbon,[[-.352,.279,.291,.095],[-.28,.148,.358,.19],[.09,.154,.286,.198],[.24,.19,.235,.125]])
  shell(paint,[[-.473,.745,.861,.099],[-.353,.721,.918,.157],[-.213,.706,.918,.172],
    [-.089,.728,.899,.168],[.031,.754,.864,.15],[.136,.779,.812,.084]])
  shell(black,[[.041,.752,.817,.107],[.223,.746,.797,.138],[.379,.764,.829,.173],[.566,.828,.926,.14],[.653,.892,.963,.096]])
  shell(wrap,[[.288,.684,.749,.136],[.474,.762,.839,.164],[.641,.841,.957,.161],[.788,.895,.994,.15],[.888,.92,.989,.119],[.932,.935,.969,.093]])
  // A continuous painted nose beneath a single smoked light aperture.
  // Its forward edge follows the twin LED strips across the whole width.
  shell(paint,[[-.907,.773,.863,.093],[-.828,.754,.924,.169],[-.709,.743,.968,.207],
    [-.608,.736,.973,.224],[-.47,.704,.937,.214],[-.287,.679,.896,.17]])
  const aperture=(t:number,v:number,d=0):P=>[
    .164*t*(1-2.5*d),.816-.006*t*t+(.04-.008*t*t)*v,-.92+.077*t*t*t*t+d
  ]
  g.grid(carbon,32,2,(u,v)=>aperture(2*u-1,v))
  yield
  for(const edge of [0,1]){
    g.grid(wrap,32,1,(u,v)=>aperture(2*u-1,edge,.099*v))
    g.grid(wrap,3,2,(u,v)=>aperture(edge*2-1,u,.053*v))
  }
  const windscreen=(u:number,v:number):P=>{
    const x=2*u-1
    return [x*(.168-.035*v),.904+v*(rally?.316:.25)-.092*x*x,-.806+.25*v*v+.097*x*x]
  }
  g.grid(visor,18,8,windscreen)
  g.grid(lettering,8,6,(u,v)=>{
    const p=windscreen(.81-.62*u,.19+.54*v)
    p[2]-=.005
    return p
  },brandUV)
  g.tube(carbon,t=>windscreen(t,1),16,.008,[0,0,-1],6)
  for(const edge of [0,1])g.tube(carbon,t=>windscreen(edge,t),8,.01,[1,0,0],6)
  g.beam(carbon,[-.357,1.006,-.349],[.357,1.006,-.349],.035,.037)
  g.box(black,[0,.998,-.465],.182,.079,.089)
  g.box(visor,[0,1.013,-.419],.162,.045,.012)
  // The front mudguard follows the steering stem, separate from wheel spin.
  const fender=new BodyMesh()
  fender.grid(paint,sections/2,12,(u,v)=>{
    const a=-.67+1.22*u, b=(v-.5)*2.4
    const r=.35-.053*(1-Math.cos(b))
    return [.095*Math.sin(b),r*Math.cos(a),r*Math.sin(a)]
  })
  yield
  for(const s of [-1,1]) {
    // The curved two-piston caliper straddles the disc and follows the fork.
    const caliper=(x:number,r:number,a:number):P=>[s*x,r*Math.cos(a),r*Math.sin(a)]
    for(const x of [.058,.086]){
      fender.grid(paint,9,1,(u,v)=>caliper(x,.111+.069*v,.94+u*.71))
    }
    for(const r of [.111,.18]){
      fender.grid(paint,9,1,(u,v)=>caliper(.058+v*.028,r,.94+u*.71))
    }
    for(const angle of [.94,1.65]) fender.grid(iron,1,1,(u,v)=>caliper(.058+v*.028,.111+.069*u,angle))
    for(const a of [1.12,1.45]){
      fender.oval(paint,caliper(.087,.141,a),.012,.025,.026)
      fender.oval(steel,caliper(.099,.141,a),.004,.007,.007,7)
    }
    fender.beam(iron,[s*.094,.057,.128],[s*.101,.008,.019],.017,.025)
    fender.beam(carbon,[s*.081,.296,-.028],[s*.097,.154,.065],.037,.019)
  }
  fender.finish(stem)
  yield
  for(const s of [-1,1]){
    if(rally) {
      // A taller screen, hand guards wrapped around the bar ends and
      // an aluminium sump shield distinguish the loose-surface setup.
      g.tube(iron,t=>[s*(.33+.09*Math.sin(t*Math.PI)),1.009,-.342-.149*t],9,.011,[0,1,0],7)
      g.grid(wrap,10,3,(u,v)=>[s*(.251+.148*u),.989+.069*v+.013*u,-.503+.074*u*u+.008*v])
      g.grid(carbon,10,1,(u,v)=>[s*(.253+.145*u),1.006+.017*v+.014*u,-.509+.074*u*u+.007*v])
      g.beam(iron,[s*.056,.156,-.236],[s*.178,.165,-.211],.288,.025)
    } else if(tune.kit==='turbo'){
      // Compact scroll with a spun lip, visible impeller, and the hose
      // that exits tangentially towards the charge cooler.
      const centre=(x:number,y:number,z:number):P=>[s*x,.487+y,-.178+z]
      const scroll=(t:number)=>{
        const a=.15+tau*t, r=.047+.037*t
        return centre(.224,r*Math.cos(a),r*Math.sin(a))
      }
      g.tube(iron,scroll,32,.025,[1,0,0],10)
      const inlet=(u:number,v:number,x:number,r:number):P=>
        centre(x,.016+(r+.011*v)*Math.cos(tau*u),r*Math.sin(tau*u)+.011*v*Math.sin(tau*u))
      g.grid(steel,28,1,(u,v)=>inlet(u,v,.249,.04))
      g.grid(black,28,1,(u,v)=>inlet(u,0,.238,.04*v))
      for(let i=0;i<9;i++) {
        g.grid(iron,2,2,(u,v)=>inlet(i/9+u*.042+.062*v,0,.24,.012+v*.027))
      }
      g.oval(brass,centre(.242,.016,0),.011,.012,.012,9)
      const hose=(t:number)=>centre(.224-.08*t*t,.082+.041*t*t,.013+.157*t)
      g.tube(iron,hose,12,.024,[1,0,0],10)
      for(const t of [.1,.78])g.tube(brass,u=>hose(t+.07*u),4,.027,[1,0,0],10)
    }
    const fork:P=[s*.099,.312,frontZ], top:P=[s*.136,.991,-.404]
    pipe(steel,fork,top,.023)
    pipe(brass,[s*.108,.536,-.625],top,.035)
    g.oval(iron,fork,.026,.043,.04)
    pipe(iron,[s*.126,.419,.115],[s*.123,.324,rearZ],.032)
    pipe(carbon,[s*.119,.342,.20],[s*.119,.296,rearZ],.024)
    pipe(iron,[s*.119,.35,.414],[s*.12,.393,.253],.018)
    pipe(steel,[s*.119,.318,rearZ],[s*.134,.318,rearZ],.034,[0,1,0],13)
    g.oval(steel,[s*.134,.318,rearZ],.005,.023,.023)
    if(s===1){
      // Duplex chain, above and below the swing arm, with alternating
      // side plates and the rear sprocket visible through the rim.
      for(const sign of [-1,1]) {
        const chain=(t:number):P=>[.113,mix(.365+.055*sign,.318+.111*sign,t),mix(.181,rearZ,t)]
        pipe(black,chain(0),chain(1),.011)
        for(let i=0;i<22;i++)g.beam(iron,chain(i/22),chain((i+.82)/22),.023,.015)
      }
    }
    // Main spar and the cylinder head ribs are visible below the tank.
    pipe(iron,[s*.166,.718,-.39],[s*.175,.468,.217],.035)
    pipe(steel,[s*.193,.647,-.289],[s*.181,.504,.118],.018)
    pipe(iron,[s*.19,.625,-.286],[s*.196,.407,-.186],.015)
    pipe(iron,[s*.189,.41,-.184],[s*.176,.49,.122],.015)
    // Sculpted side covers follow the kick-up in the stepped seat.
    const cover=(u:number,v:number,d=0):P=>[
      s*(.163+.012*Math.sin(u*Math.PI)+d),.578+.196*u+v*(.132-.066*u),.138+.393*u+.025*v
    ]
    g.grid(wrap,12,4,(u,v)=>cover(u,v))
    g.grid(stripe,10,1,(u,v)=>cover(.105+.81*u,.27+v*.103,.003))
    // Crown the underside into the seat pan. The return and end cap
    // use the same edge so they do not open up during a low-angle bank.
    const underSeat=(u:number,v:number):P=>{
      const [x,y,z]=cover(u,0)
      const t=Math.sin(v*Math.PI*.5)
      const crease=.008*Math.exp(-((v-.52)**2)*130)*Math.sin(u*Math.PI)
      return [x*Math.cos(v*Math.PI*.5),y-.041*t-crease,z-.033*t*u]
    }
    g.grid(wrap,12,10,underSeat)
    g.grid(wrap,10,4,(u,v)=>{
      const [x,y,z]=underSeat(1,u)
      return [x*(1-.04*v),y+(.066+.047*u)*v,z+.025*v+.012*Math.sin(v*Math.PI)]
    })
    pipe(iron,[s*.16,.578,.138],[s*.16,.774,.531],.009)
    // Rearsets and foot controls. Keep the exhaust collector below the
    // pegs so the boot rests on the knurled rubber rather than the pipe.
    pipe(iron,[s*.14,.468,.191],[s*.185,.269,.255],.023)
    pipe(steel,[s*.181,.266,.254],[s*.309,.265,.254],.016,[0,1,0])
    pipe(black,[s*.201,.267,.254],[s*.296,.268,.254],.02,[0,1,0])
    pipe(iron,[s*.28,.271,.235],[s*.257,.278,.107],.01)
    pipe(black,[s*.222,.279,.107],[s*.274,.279,.107],.014,[0,1,0])
    g.oval(steel,[s*.309,.265,.254],.007,.021,.021,11)
    g.oval(black,[s*.315,.265,.254],.004,.008,.008,8)
    g.oval(steel,[s*.275,.271,.235],.008,.012,.012,8)
    g.oval(iron,[s*.131,.371,-.016],.052,.139,.142,18)
    g.oval(black,[s*.177,.373,-.016],.012,.108,.108,15)
    g.oval(iron,[s*.184,.373,-.016],.013,.083,.083,15)
    g.oval(brass,[s*.197,.373,-.016],.004,.024,.024)
    for(let i=0;i<8;i++){
      const t=i*tau/8
      g.oval(steel,[s*.182,.373+.115*Math.cos(t),-.016+.115*Math.sin(t)],.005,.007,.007,5)
    }
    for(let i=0;i<7;i++)g.box(i%2?steel:iron,[s*.158,.475+i*.023,-.158],.047,.007,.16)
    // Satin heat shields and the pair of high-mounted silencer mouths.
    g.tube(iron,t=>[s*(.077+.086*Math.sin(t*1.61)),.205+.258*Math.pow(t,5),-.026+.61*t],vehicleDetail(14,20,26),.031,[1,0,0],vehicleDetail(9,12,14))
    const tip=s*tips[1], cap=vehicleDetail(18,24,32)
    const point=(t:number,r:number,a:number):P=>[tip+r*Math.cos(a),.451+.136*t+r*Math.sin(a),.552+.341*t]
    for(const [from,to,rad,mat] of [
      [0,.12,.042,steel],[.12,.85,.052,carbon],[.16,.22,.053,steel],[.85,.97,.053,steel],[.97,1,.04,iron]
    ] as const)g.grid(mat,cap,1,(u,v)=>point(mix(from,to,v),rad,u*tau))
    g.grid(black,cap,1,(u,v)=>point(1,.04*v,u*tau))
    g.tube(steel,t=>point(1,.04,t*tau),cap,.005,[0,0,1],5)
    // The red side fairing is a single clean surface with livery inlays
    // built directly on its silhouette. Its return is behind the graphics.
    const panel=(u:number,v:number,d=0):P=>{
      const curl=T.MathUtils.smoothstep(u,.743,1)*v*v
      return [
        s*(.222+.048*Math.sin(Math.PI*u)*Math.sin(Math.PI*v)+.009*v-.045*u*u*u-.045*curl+d),
        .723+.193*v+.013*Math.sin(Math.PI*u)-.087*Math.sin(Math.PI*.81*u)*(1-v)+.021*u-.058*curl,
        mix(-.566+.313*u,-.659+.539*u,v)-.037*Math.sin(Math.PI*v)-.022*curl
      ]
    }
    g.grid(wrap,20,10,(u,v)=>panel(u,v))
    for(const edge of [0,1]) {
      g.grid(wrap,20,1,(u,v)=>{
        const [x,y,z]=panel(u,edge)
        return [x-s*.101*v,y+v*(edge?-.075:.077),z]
      })
      g.grid(wrap,10,1,(u,v)=>{
        const [x,y,z]=panel(edge,u)
        return [x-s*.092*v,y-.02*v,z+(edge?.032:0)*v]
      })
    }
    g.grid(stripe,14,2,(u,v)=>panel(.125+.819*u,.247+.103*u+v*(.026+.072*u),.005))
    g.grid(carbon,10,2,(u,v)=>panel(.368+.576*u,.175+.074*u+v*(.013+.03*u),.005))
    g.grid(lettering,15,4,(u,v)=>panel(.091+(s<0?u:1-u)*.778,.572+v*.371,.005),
      (u,v)=>[u,.25+.497*v])
    g.quad(wrap,[s*.205,.293,-.274],[s*.206,.173,-.205],[s*.208,.18,.115],[s*.211,.249,.189])
    g.quad(stripe,[s*.213,.242,-.241],[s*.213,.202,-.176],[s*.215,.206,.06],[s*.215,.213,.114])
    // Folded mirror stems and illuminated fingers below the screen.
    pipe(carbon,[s*.153,.965,-.655],[s*.374,1.112,-.625],.013)
    g.oval(carbon,[s*.397,1.109,-.622],.077,.038,.027)
    g.oval(steel,[s*.405,1.11,-.602],.065,.034,.009)
    g.oval(lights.amber,[s*.417,1.102,-.647],.045,.007,.006)
    g.grid(lights.headlight,16,1,(u,v)=>aperture(s*(.09+.85*u),.21+.58*v,-.003),
      (u,v)=>lensUV(lens.diodes,u,v))
    g.grid(lights.tail,5,1,(u,v)=>[s*(.005+u*.111),.942+u*.017+.02*v,.944-.05*u*u],
      (u,v)=>lensUV(lens.ribbon,u,v))
    g.oval(lights.amber,[s*.163,.872,.941],.036,.01,.015)
    g.beam(black,[s*.119,.914,.854],[s*.176,.869,.939],.018,.018)
    g.beam(black,[s*.065,.925,.878],[s*.075,plateY+.035,plateZ-.018],.014,.023)
    if(tune.wing){
      const length=tune.spoiler==='gt'?.184:tune.spoiler==='lip'?.069:.117
      const outer=s*(.21+length)
      const aero=(u:number,v:number,offset=0):P=>[
        mix(.161*s,outer,u),.766+.016*u+.011*v+offset,
        -.808+u*.148+v*(.164-.116*u)
      ]
      g.grid(carbon,9,3,(u,v)=>aero(u,v))
      g.grid(carbon,9,3,(u,v)=>aero(u,v,-.007))
      for(const edge of [0,1])g.grid(iron,9,1,(u,v)=>aero(u,edge,-.007*v))
      g.grid(stripe,9,1,(u,v)=>aero(u,v*.2,.003))
      g.grid(stripe,4,1,(u,v)=>aero(1,u,(.015+.013*u)*v-.011))
      if(tune.spoiler==='gt')g.grid(stripe,9,2,(u,v)=>aero(u,v,.046))
    }
  }
  g.box(black,[0,.892,.879],.133,.046,.086)
  g.box(lights.stop,[0,.922,.947],.142,.019,.01)
  }
  if(kit) surturFittings(g,lights,lettering,brandUV,tune.kit==='rally')
  else yield* handmade()
  for(const s of [-1,1])glow.add([s*.087,.831,-.926],[s*.066,.95,.948])
  g.box(iron,[0,plateY,plateZ-.004],plateWidth+.003,plateHeight+.003,.006)
  yield
  for(const s of [-1,1]) {
    g.beam(black,[s*.023,plateY+.056,plateZ-.014],[s*.093,plateY-.021,plateZ-.014],.012,.014)
    g.oval(black,[s*.122,plateY-.044,plateZ-.008],.006,.006,.005,8)
  }
  g.grid(lettering,1,1,(u,v)=>[(u-.5)*plateWidth,plateY+(v-.5)*plateHeight,plateZ],
    (u,v)=>[u*.5,.75+v*.25])
  g.plateRim(steel,plateY,plateZ,plateWidth,plateHeight)
  g.box(iron,[0,.667,.968],.144,.1,.011)
  g.grid(lettering,1,1,(u,v)=>[(u-.5)*.144,.667+(v-.5)*.097,.975],brandUV)
  // In the close-up at the finish the rider can lift his visor and wave.
  if(actor)frame.add(actor)
  else bikeRider(g,frame,visor,steel,black)
  let move:((dt:number,speed:number,load:number)=>void)|undefined
  if(kit) {
    const made=new T.Group()
    g.finish(made)
    move=yield* modelledSurtur(kit,tune,frame,stem,made,lettering)
    root.userData.lacquer=Surroundings.live
  } else g.finish(frame)
  finishPanels(frame)
  const emission=new T.Vector4(0,0,0,0)
  const exhaust=makeExhaust(frame,tips,pipeY,pipeZ,.036,.66,emission)
  const lamps:Vehicle['lamps']={
    frame,front:[.087,.831,-.926],rear:[.066,.95,.948],exhaust:[tips[1],pipeY,pipeZ],
    paint:(kit?.paint ?? paint).color,halfWidth:.273,emission,brake:false,boosting:false
  }
  const {pose,reset}=rig(root)
  const update:Vehicle['update']=(dt,speed,steer,brake,boost,motion=true,twist,gridRpm,load)=>{
    pose(dt,speed,steer,brake,boost,motion,twist,gridRpm,load)
    move?.(dt,speed,boost ? 1 : gridRpm===undefined ? 0 : T.MathUtils.clamp((gridRpm-850)/7100,0,1))
    lamps.brake=brake
    lamps.boosting=boost
    emission.x=lights.update(dt,brake,motion)
    exhaust(dt,speed,steer,boost,motion)
  }
  function resetMotion(){
    reset()
    update(0,0,0,false,false,false)
  }
  function makeGhost(){
    const copy=root.clone()
    return {root:copy,update:rig(copy).pose}
  }
  return {root,axles,lamps,update,resetMotion,renew:resetMotion,makeGhost}
}
