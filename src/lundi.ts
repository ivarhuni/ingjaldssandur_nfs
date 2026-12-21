import * as T from 'three'
import { BodyMesh, mix, smooth, type P, type UV } from './body-mesh'
import { lampGlow } from './body-glow'
import { atlas, brandUV, makeLivery, sideUV } from './body-livery'
import { makeExhaust } from './exhaust'
import { repaintable } from './plate-repaint'
import { roadExhaust } from './road-exhaust'
import { lens, lensUV, roadLamps } from './road-lamps'
import type { Car, Tune } from './types'
import type { RoadShell } from './vehicle'
import type { Steps } from './steps'
import { vehicleDetail } from './vehicle-detail'

const sides = [-1,1] as const
const pi = Math.PI
const ink = '#09203c', ice = '#f7fcff'
const r = .353, front = -1.10, rear = 1.10, end = 1.68
const cowl = -.87, deck = 1.31, roofF = -.29, roofR = .685, gutter = .634
const eyeY = .727, eyeX = .523

// A pair of folded puffin wings. Keep the plate, maker and model tiles
// below them intact, including the driver's chosen plate enamel.
function plumage(car:Car,tune:Tune):T.CanvasTexture|null {
  const wrap = makeLivery(car,tune,'04')
  if (!wrap) return null
  const ctx = (wrap.image as HTMLCanvasElement).getContext('2d')!
  const path = (colour:string,d:string) => {
    ctx.fillStyle = colour
    ctx.fill(new Path2D(d))
  }
  const type = (label:string,x:number,y:number,h:number,colour:string) => {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = 'italic 900 '+h+'px Arial, sans-serif'
    ctx.fillStyle = colour
    ctx.fillText(label,x,y)
  }
  for (const s of sides) {
    ctx.save()
    ctx.translate(0,s>0 ? 384 : 0)
    ctx.beginPath()
    ctx.rect(0,0,1536,384)
    ctx.clip()
    ctx.fillStyle = tune.paint
    ctx.fillRect(0,0,1536,384)
    path(ice,'M24 311Q601 360 781 148Q951 9 1462 7Q1003 104 964 357L31 368Z')
    path(ink,'M0 338Q603 362 814 194Q948 65 1412 26Q1081 122 1031 394H0Z')
    path(tune.accent,'M15 356Q584 353 779 260Q670 348 533 366L0 380Z')
    // Each taper opens onto a different part of the rear haunch.
    path(tune.accent,'M836 206Q968 70 1344 38Q1088 76 986 159Z')
    path(ice,'M832 247Q939 165 1153 124Q1004 190 971 218Z')
    path(tune.paint,'M813 287Q904 228 1032 205L957 265Z')
    path(tune.accent,'M100 38Q462 67 650 162Q418 100 208 95Z')
    ctx.translate(701,192)
    if (s>0) ctx.scale(-1,1)
    // The side tiles represent 3.36 x .8 m. Correct for the UV aspect.
    ctx.scale(1,.98)
    for (const [radius,colour] of [[139,ink],[132,tune.accent],[119,ice]] as const) {
      ctx.beginPath()
      ctx.arc(0,0,radius,0,2*pi)
      ctx.fillStyle = colour
      ctx.fill()
    }
    type('04',-4,8,159,ink)
    type('S A N D U R',0,-76,18,ink)
    type('L U N D I',0,81,21,ink)
    ctx.restore()
  }
  // Two separate squares in the top tile. A puffin crest on the nose
  // and a marshal's number facing the chase camera on the roof.
  ctx.save()
  ctx.translate(1536,0)
  ctx.fillStyle = tune.paint
  ctx.fillRect(0,0,512,512)
  // Black summer cap, white cheek and the three bands of the bill.
  path(ink,'M118 397Q215 316 173 203C171 84 328 23 405 126C473 211 390 316 440 417Z')
  path(ice,'M153 406Q223 343 193 206C221 115 365 95 379 206Q397 277 259 310Q294 379 367 415Z')
  path(ink,'M173 189C101 196 49 258 44 328Q151 290 241 254Q228 206 173 189Z')
  path('#ffcd50','M183 200Q96 206 59 313Q135 292 227 249Q212 216 183 200Z')
  path('#ff5a18','M141 209Q161 225 166 275L59 313Q75 245 141 209Z')
  path(ink,'M185 201L212 231L179 257Q179 226 164 207Z')
  path(ink,'M238 153Q315 173 262 228Q226 222 238 153Z')
  ctx.beginPath()
  ctx.arc(262,187,12,0,2*pi)
  ctx.fillStyle=ice
  ctx.fill()
  path(tune.accent,'M103 403Q231 386 455 416Q263 453 103 403Z')
  ctx.fillStyle = ink
  ctx.fillRect(0,512,512,512)
  path(tune.accent,'M0 512H55L24 1024H0ZM512 512H457L488 1024H512Z')
  path(ice,'M65 512H74L39 921ZM447 512H438L473 921Z')
  type('04',246,837,265,ice)
  type('S A N D U R',256,974,25,tune.accent)
  ctx.restore()
  return repaintable(wrap,()=>plumage(car,tune))
}

export function* lundiBody(car:Car,tune:Tune):Steps<RoadShell> {
  const root = new T.Group(), shell = new T.Group()
  root.name = car.make+' '+car.model
  root.add(shell)
  const g = new BodyMesh()
  const material = (name:string,color:string,roughness=.265,metalness=.33) =>
    new T.MeshStandardMaterial({name,color,roughness,metalness,side:T.DoubleSide})
  const paint = material('Bodywork',tune.paint)
  const accent = material('Accent',tune.accent)
  const carbon = material('Clear-coated carbon',ink,.25,.43)
  const black = material('Recesses','#060c17',.72,.08)
  const chrome = material('Polished alloy','#c7e1ed',.23,.75)
  const glass = material('Privacy glass','#0a203a',.16,.52)
  glass.envMapIntensity = .71
  const wrap = plumage(car,tune)
  const vinyl = material('Motorsport wrap',wrap ? '#ffffff' : tune.paint)
  vinyl.map = wrap
  const decals = new T.MeshBasicMaterial({name:'Lettering',color:'#ffffff',side:T.DoubleSide,
    map:wrap,toneMapped:false,alphaTest:.45})
  const glow = lampGlow(shell)
  const lights = roadLamps(false,glow.taillights)
  const {stop,headlight,tail,amber} = lights
  const emission = new T.Vector4(0,0,0,0)
  const rally = tune.kit==='rally', twin = tune.kit==='turbo'
  const floor = rally ? .209 : .164
  const lamps:RoadShell['lamps'] = {
    frame:shell,front:[eyeX,eyeY,-1.841],rear:[.61,.766,1.807],
    exhaust:[twin ? .581 : .598,floor+.083,1.842],paint:paint.color,halfWidth:.96,
    brake:false,boosting:false,emission
  }

  // A barrel section rolls into a pair of wide haunches. The stations
  // at the wheel lips are shared by the sides, the deck and the liners.
  const opening = r+.067
  const flare = (z:number) => Math.exp(-5.6*(Math.abs(z)-rear)**2)
  const rail = (z:number) => .931 + .025*z + .071*flare(z) - .038*(z/end)**8
  const beam = (z:number,v:number) => .829 + .113*flare(z) - .089*(z/end)**10
    + .035*Math.sin(pi*v) - .041*(1-v)**3 - .062*v**5
  const side = (s:number,z:number,y:number,d=0):P =>
    [s*(beam(z,(y-floor)/(rail(z)-floor))+d),y,z]
  const top = (x:number,z:number,d=0):P => [x*beam(z,1),
    rail(z)+(.078-.048*flare(z))*(1-x**4)+d,
    z+.115*(z/end)**9*(1-x**4)]
  const face = (e:number,x:number,h:number,d=0):P => {
    const z = e*end
    return [x*beam(z,h),mix(floor,rail(z)+(.078-.048*flare(z))*(1-x**4),h),
      z+e*(.115*(1-x**4)+.011*Math.sin(h*pi)-.041*(1-h)**5+d)]
  }
  const edgeSteps = vehicleDetail(14,20,28), across = vehicleDetail(20,26,32)
  const columns:number[] = []
  yield
  for (const s of sides) {
    const flank = (n:number,station:(t:number)=>[number,number]) => {
      g.grid(vinyl,n,8,(u,v)=>{
        const [z,y] = station(u)
        return side(s,z,mix(y,rail(z),v))
      },(_u,_v,[,y,z])=>sideUV(s,.5+z/(2*end),Math.min(1,(y-floor)/.86)))
      if (s===1) for (let i=0;i<n;i++) columns.push(station(i/n)[0])
    }
    flank(5,u=>[mix(-end,front-opening,u),floor])
    for (const axle of [front,rear]) {
      const arc = (u:number,a=opening):[number,number] =>
        [axle-a*Math.cos(pi*u),r+a*Math.sin(pi*u)]
      flank(edgeSteps,u=>arc(u))
      const rim = (u:number,size:number,x:number):P => {
        const [z,y] = arc(u,size)
        return [s*x,y,z]
      }
      // Roll each guard back into the painted shoulder. The inner well
      // stays dark on full lock and through the full suspension stroke.
      g.grid(black,edgeSteps,1,(u,v)=>rim(u,opening,mix(.615,.983,v)))
      g.grid(black,edgeSteps,1,(u,v)=>{
        const [z,y]=arc(u)
        return [s*.618,mix(floor,y,v),z]
      })
      g.grid(carbon,edgeSteps,2,(u,v)=>rim(u,opening+.032*v,.983+.005*Math.sin(pi*v)))
      g.grid(accent,edgeSteps,1,(u,v)=>rim(u,opening+.032+.012*v,.983-.005*v))
      g.grid(paint,edgeSteps,3,(u,v)=>{
        const [z,y] = arc(u,opening+.044+.06*v)
        return [s*mix(.978,Math.abs(side(s,z,y)[0])-.004,v),y,z]
      })
      for (const e of sides) {
        const z = axle+e*opening
        g.box(black,[s*.741,(floor+r)/2,z],.474,r-floor,.015)
        g.box(carbon,[s*.917,(floor+r)/2,z+e*.019],.136,r-floor,.038)
        g.box(accent,[s*.978,(floor+r)/2,z+e*.04],.011,r-floor,.012)
        // Continue the rolled fender down to the sill so looking back
        // from full steering lock never exposes the underside of its lip.
        g.grid(paint,3,3,(u,v)=>{
          const y=mix(floor,r,v), az=z+e*(.044+.06*u)
          return [s*mix(.978,Math.abs(side(s,az,y)[0])-.004,u),y,az]
        })
      }
      if (rally) {
        g.box(black,[s*.844,.226,axle+.454],.26,.304,.034)
        g.box(accent,[s*.844,.111,axle+.472],.253,.035,.007)
      }
      if (axle===front) flank(16,u=>[mix(front+opening,rear-opening,u),floor])
    }
    flank(5,u=>[mix(rear+opening,end,u),floor])
    for (const [mat,y,h,w] of [[carbon,.014,.084,.142],[accent,.029,.021,.153]] as const) {
      g.box(mat,[s*.809,floor+y,0],w,h,1.366)
    }
    if (tune.neon) g.box(amber,[s*.876,floor-.021,0],.013,.014,1.332)
    g.tube(black,u=>side(s,.437-.068*u,.271+.653*u,.004),10,.005,[s,0,0])
    g.oval(carbon,side(s,.207,.834,.008),.023,.029,.119)
    g.oval(chrome,side(s,.207,.84,.021),.024,.013,.091)
  }
  columns.push(end)
  g.grid(paint,across,columns.length-1,(u,v)=>top(2*u-1,columns[Math.round(v*(columns.length-1))]))
  g.box(black,[0,floor+.194,0],1.216,.39,3.365)
  yield
  for (const e of sides) g.grid(paint,across,8,(u,v)=>face(e,2*u-1,v))
  // The crest is read from in front of the car. Its base follows the
  // convex bonnet rather than sitting on a separate horizontal board.
  g.grid(vinyl,14,14,(u,v)=>top((u-.5)*.89,mix(-1.656,-.984,v),.004),
    (u,v)=>atlas(2043-502*u,506-500*v))

  // The canopy has a single curved gutter. Wrap both screens into the
  // same gutter and mark only the actual panes for the cabin reflection.
  const pane = (u:number,v:number):UV => [1+u,v]
  const canopy = (s:number,u:number,v:number,d=0):P => {
    const crown = 1-(2*u-1)**2
    const arc = Math.sin(pi*v)
    const z = mix(mix(cowl,deck,u),mix(roofF,roofR,u),v-.073*arc)
    return [s*(mix(.758,gutter,v)+.041*arc+d),
      mix(rail(z)-.025,1.356+.053*crown,v)+.052*arc,z]
  }
  const roof = (x:number,u:number):P => {
    const [w,h,z] = canopy(1,u,1)
    return [x*w,h+.066*(1-x**4),z+.119*(2*u-1)*(1-x*x)]
  }
  const screen = (e:number,x:number,v:number,d=0):P => {
    const [w,h,z] = canopy(1,e===1?1:0,v)
    return [w*x,h+mix(.017,.066,v)*(1-x**4)+d,z+e*(.119*(1-x*x)+d)]
  }
  const panels = vehicleDetail(12,18,24)
  g.grid(vinyl,panels,panels,(u,v)=>roof(2*u-1,v),
    (u,v)=>atlas(1540+504*u,517+502*v))
  yield
  for (const s of sides) {
    g.grid(carbon,panels,10,(u,v)=>canopy(s,u,v))
    for (const [start,finish] of [[.04,.515],[.552,.925]]) {
      g.grid(glass,12,7,(u,v)=>canopy(s,mix(start,finish,u),
        mix(.088+.057*u**6,.929-.054*(2*u-1)**6,v),.009),pane)
    }
    g.tube(paint,u=>canopy(s,u,.026,.012),panels,.029,[0,1,0])
    g.tube(accent,u=>canopy(s,u,.96,.008),panels,.012,[0,1,0])
    g.grid(paint,6,10,(u,v)=>canopy(s,mix(.89+.064*v,1,u),v,.017))
    g.grid(carbon,panels,12,(u,v)=>screen(s,2*u-1,v))
    g.grid(glass,panels,12,(u,v)=>screen(s,1.89*(u-.5),
      mix(.096+.025*(2*u-1)**4,.934-.053*(2*u-1)**6,v),.009),pane)
    g.tube(black,u=>screen(s,2*u-1,.101,.012),panels,.012,[0,1,0])
    // Orange ear tips stand proud of the blue mirrors, visible at speed.
    g.beam(carbon,canopy(s,.125,.147),[s*.939,1.115,-.514],.052,.046)
    g.oval(accent,[s*.967,1.128,-.507],.119,.064,.080,20)
    g.oval(carbon,[s*.967,1.127,-.465],.11,.059,.041,20)
    g.oval(chrome,[s*.967,1.127,-.441],.098,.049,.021,20)
    g.oval(amber,[s*1.054,1.116,-.53],.028,.011,.04)
  }
  // A low roof scoop with a rolled throat and a pair of internal fences.
  const scoop = (u:number,v:number):P => {
    const x = 2*u-1
    return [.229*x*(1-.31*v),1.414+(.091+.054*(1-x**4))*(1-v*v)-.062*v,
      -.272+.327*v-.032*x*x]
  }
  g.grid(carbon,16,5,scoop)
  g.grid(black,16,1,(u,v)=>{
    const p=scoop(u,0)
    p[1]=mix(1.411,p[1],v)
    return p
  })
  g.tube(accent,u=>scoop(u,0),16,.011,[0,0,1])
  yield
  for (const s of sides) {
    g.grid(carbon,6,1,(u,v)=>{
      const p=scoop(s>0?1:0,u)
      p[1]=mix(1.386,p[1],v)
      return p
    })
    g.box(chrome,[s*.072,1.505,-.277],.009,.089,.008)
  }

  // Two optical modules share one blink transform. The smaller projectors
  // ride a second carriage inside them and glance into the next bend.
  const eyelids = new T.Group(), carriage = new T.Group()
  eyelids.name = 'Lundi eyelids'
  carriage.name = 'Lundi gaze'
  eyelids.position.y = eyeY
  eyelids.add(carriage)
  const eyes = new BodyMesh(), pupils = new BodyMesh()
  // The iris follows the paint picker without inheriting the shell's rain and grit.
  const iris = material('Projector iris',tune.paint)
  const rings = vehicleDetail(24,32,40)
  yield
  for (const s of sides) {
    const x = s*eyeX
    glow.add([x,eyeY,-1.842],[s*.61,.766,1.807])
    const ring = (u:number,radius:number,depth:number):P =>
      [x+radius*Math.cos(2*pi*u),eyeY+radius*Math.sin(2*pi*u),depth]
    // Deep, rounded buckets merge the round lenses into the flared wing.
    g.grid(paint,rings,8,(u,v)=>ring(u,.232*Math.sin(.5*pi*v),-1.291-.508*v))
    g.grid(paint,rings,2,(u,v)=>ring(u,.232-.016*v,-1.799-.006*v))
    g.grid(carbon,rings,3,(u,v)=>ring(u,mix(.216,.195,v),-1.805-.015*Math.sin(v*.5*pi)))
    g.grid(chrome,rings,2,(u,v)=>ring(u,.195-.009*v,-1.82-.004*Math.sin(v*pi)))
    g.grid(black,rings/2,1,(u,v)=>ring((v?1:-1)*u*.5,.187,-1.819))
    g.tube(accent,u=>ring(.04+.42*u,.214,-1.811),rings/2,.012,[0,0,1])
    const disc = (mesh:BodyMesh,mat:T.Material,cx:number,y:number,z:number,a:number,b:number,n:number) =>
      mesh.grid(mat,n,1,(u,v)=>[cx+a*Math.cos(pi*u),y+(v?1:-1)*b*Math.sin(pi*u),z])
    disc(eyes,headlight,x,0,-1.823,.178,.178,rings/2)
    disc(pupils,iris,x-s*.014,0,-1.826,.118,.129,rings/2)
    disc(pupils,black,x-s*.014,0,-1.829,.097,.110,rings/2)
    disc(pupils,headlight,x+.019,.046,-1.832,.033,.033,9)
    disc(pupils,headlight,x-.052,-.042,-1.832,.014,.014,7)
    for (let i=0;i<3;i++) {
      const a=.006*i
      g.oval(amber,[s*(.568+.048*i),.454+a,-1.783+.011*i],.018,.012,.022)
    }
  }
  eyes.finish(eyelids)
  pupils.finish(carriage)
  glow.headlights.opacity=.22
  // The intake and its tangerine return share the same curved sill.
  const smile = (u:number,v:number,d=0):P => {
    const x = 2*u-1
    return [.329*x,.438+.118*x*x+(.115-.086*x*x)*v,-1.82+.002*x*x-d]
  }
  g.grid(black,26,2,smile)
  for (const edge of [0,1]) {
    g.tube(edge?chrome:accent,u=>smile(u,edge,.006),24,edge?.009:.018,[0,0,1])
    g.grid(carbon,24,1,(u,v)=>smile(u,edge,-.051*v))
  }
  for (let i=1;i<5;i++) g.grid(carbon,22,1,(u,v)=>smile(u,.2*i+.04*v,.001))
  yield
  for (const s of sides) {
    g.oval(accent,smile(s>0?1:0,.5,.005),.02,.032,.014)
    // The outer inlets sweep back into the ends of the splitter.
    const duct = (u:number,q:number,d:number):P => {
      const x = Math.sin(2*pi*u), y = Math.cos(2*pi*u)
      const taper = (t:number)=>Math.sign(t)*Math.abs(t)**.63
      return [s*(.548+q*(.177*taper(x)+.023*y)),floor+.128+q*(.093*taper(y)+.021*x),
        -1.815+d+.041*x*q]
    }
    g.grid(carbon,24,2,(u,v)=>duct(u,1-.111*v,.12*(1-v)**2))
    g.grid(carbon,24,1,(u,v)=>duct(u,.889-.118*v,.011*v))
    g.grid(black,24,1,(u,v)=>duct(u,.771*(1-v),.011+.031*v))
    g.grid(amber,12,1,(u,v)=>[s*(.447+.194*u),floor+.102+.031*u+.012*v,-1.812+.044*(u-.5)],
      (u,v)=>lensUV(lens.ribbon,u,v))
    g.tube(chrome,u=>duct(.285+.401*u,.874,-.003),12,.006,[0,0,1])
  }
  const splitter = (u:number,v:number):P => {
    const x=2*u-1
    return [.807*x,floor-.024+.067*x**4+v*.037,-1.838+.111*x**4]
  }
  g.grid(carbon,24,1,splitter)
  g.grid(carbon,24,1,(u,v)=>{
    const p=splitter(u,1)
    p[2]+=.215*v
    return p
  })
  g.tube(accent,u=>splitter(u,0),24,.013,[0,1,0])
  yield
  for (const s of sides) {
    const corner = (u:number,v:number):P => [s*(.807+.171*u),floor+.043+.037*v,
      -1.727+.166*u*u]
    g.grid(carbon,8,1,corner)
    g.grid(carbon,8,1,(u,v)=>{
      const p=corner(u,1)
      p[2]=mix(p[2],-1.547,v)
      return p
    })
    g.tube(accent,u=>corner(u,0),8,.013,[0,1,0])
  }

  // The full-width midnight panel turns up at the corners. Each red
  // feather has a dark gap between its running light and brake filament.
  const fascia = (x:number,h:number,d=0):P =>
    [.776*x,.586+.119*x*x+(.277-.068*x*x)*h,1.823-.103*x**4+d]
  g.grid(carbon,36,4,(u,v)=>fascia(2*u-1,v))
  for (const edge of [0,1]) {
    g.grid(carbon,36,1,(u,v)=>fascia(2*u-1,edge,-.072*v))
  }
  yield
  for (const s of sides) {
    g.grid(carbon,3,1,(u,v)=>fascia(s,u,-.072*v))
    const plume = (x:number,v:number,d:number):P => fascia(s*x,v,d)
    g.grid(tail,20,1,(u,v)=>plume(.17+.792*u,.728+.123*v-.047*u,.006),
      (u,v)=>lensUV(lens.ribbon,u,v))
    for (let i=0;i<3;i++) {
      g.grid(stop,6,2,(u,v)=>plume(.391+.161*i+.115*u+.072*v,.217+.39*v+.03*i,.008),
        (u,v)=>lensUV(lens.fluted,u,v))
    }
    g.grid(headlight,6,1,(u,v)=>plume(.218+.123*u,.244+.078*v,.005))
    g.grid(tail,14,1,(u,v)=>plume(.476+.479*u,.092+.043*v,.006))
    g.tube(accent,u=>plume(.021+.935*u,.994,.004),18,.009,[0,0,1])
    // Wide rear cooling vents and the outer corner of the diffuser.
    const vent=(u:number,v:number,d=0):P=>[s*(.391+.296*u+.039*v),floor+.212+.136*v+.025*u,
      1.808+d-.067*u*u]
    g.grid(black,8,1,(u,v)=>vent(u,v))
    for (let i=0;i<3;i++) g.grid(carbon,8,1,(u,v)=>vent(u,.081+i*.279+v*.147,.007+.014*v))
    // The diffuser wraps around both plated exhaust tips.
    const valance = (u:number,v:number):P=>[s*(.293+.534*u-.033*v),
      floor-.038+.235*v+.036*u**3,1.809-.172*u**5-.026*v*v-.017*(1-v)**5]
    g.grid(carbon,14,6,valance)
    g.grid(carbon,14,1,(u,v)=>{
      const p=valance(u,1)
      p[2]-=.191*v
      return p
    })
    g.tube(accent,u=>valance(u,0),14,.009,[0,1,0])
    g.grid(carbon,5,1,(u,v)=>{
      const p=valance(1,u)
      p[0]=mix(p[0],s*.977,v)
      p[2]=mix(p[2],1.555,v)
      return p
    })
  }
  g.box(carbon,[0,floor+.055,1.786],.602,.179,.052)
  g.grid(stop,20,1,(u,v)=>screen(1,(u-.5)*.75,.833+.047*v,.018),
    (u,v)=>lensUV(lens.diodes,u,v))
  g.grid(decals,1,1,(u,v)=>[(u-.5)*.41,.545+.048*v,1.826],
    (u,v)=>atlas(5+768*u,1011-86*v))
  yield
  for (const e of sides) {
    const y = e>0 ? .439 : floor+.115
    const z = e*1.84
    g.box(black,[0,y,z-e*.034],.623,.17,.062)
    g.grid(decals,1,1,(u,v)=>[e*(u-.5)*.597,y+(v-.5)*.142,z],
      (u,v)=>atlas(2+508*u,902-124*v))
    g.plateRim(chrome,y,z,.597,.142)
    g.grid(decals,1,1,(u,v)=>[e*(u-.5)*.245,(e>0?.725:.712)+(v-.5)*.138,e*1.838],brandUV)
    g.oval(carbon,[0,e>0?.725:.712,e*1.814],.127,.078,.02,20)
  }
  const {outlets,radius} = roadExhaust(g,car.id,floor,1.806,twin,
    {chrome,carbon,black,rubber:carbon,accent,glass})
  const exhaust = makeExhaust(shell,outlets,floor+.083,1.841,radius*.84,twin?1.17:1.1,emission)

  // Pivot at the two post pins. The short lip follows the boot, the GT
  // version carries a second narrow element on the same moving endplates.
  const wing = new T.Group()
  wing.name = 'Lundi air brake'
  const lip = tune.spoiler==='lip', gt = tune.spoiler==='gt'
  if (tune.wing) {
    const foil = new BodyMesh()
    const span = lip ? .734 : gt ? .976 : .897
    wing.position.set(0,lip?1.074:gt?1.412:1.295,lip?1.62:1.588)
    const blade = (u:number,v:number,y:number,z:number,chord:number):P => {
      const x = u*2-1
      const a = 2*pi*v
      return [span*x,y+.049*x**4+.019*Math.sin(a)-.014*Math.cos(a),
        z+.102*x*x+chord*Math.cos(a)]
    }
    const chord = lip?.069:.12
    foil.grid(carbon,24,12,(u,v)=>blade(u,v,0,0,chord))
    foil.grid(accent,24,2,(u,v)=>blade(u,.128*(v-.5),0,.003,chord+.003))
    if (gt) foil.grid(accent,24,10,(u,v)=>blade(u,v,.107,.081,.071))
    for (const s of sides) {
      const pin = s*span*.53
      const foot = top(pin/beam(1.435,1),1.435,-.014)
      const hinge:P = [pin,wing.position.y,wing.position.z+.024]
      g.beam(carbon,foot,hinge,.043,.092)
      g.oval(accent,hinge,.037,.028,.032)
      g.oval(chrome,hinge,.043,.016,.018)
      // Cap the aerofoil at each tip, including the unguarded low lip.
      foil.grid(carbon,6,1,(u,v)=>blade(s>0?1:0,(v?1:-1)*.5*u,0,0,chord))
      if (gt) foil.grid(accent,5,1,(u,v)=>blade(s>0?1:0,(v?1:-1)*.5*u,.107,.081,.071))
      if (lip) continue
      const fin = (u:number,v:number):P => [s*(span+.024*v-.009),
        -.034+(gt?.234:.165)*v+.051*u-.019*(2*u-1)**4,.277*u-.057+.052*v]
      foil.grid(carbon,8,3,fin)
      foil.tube(accent,u=>fin(u,1),8,.011,[1,0,0])
      for (let i=0;i<3;i++) {
        foil.grid(accent,2,1,(u,v)=>{
          const p=fin(.263+.125*i+.073*u+.141*v,.179+.433*v)
          p[0]+=s*.003
          return p
        })
      }
    }
    foil.finish(wing)
  }
  g.finish(shell)
  shell.add(eyelids)
  if (tune.wing) shell.add(wing)
  let phase = 0
  function animate(dt:number,speed:number,steer:number,brake:boolean,boosting:boolean,motion:boolean) {
    // Zero-time photo redraws must not advance a blink or a partially
    // deployed wing. The stationary reset explicitly parks both systems.
    if (!motion) {
      phase = 0
      eyelids.scale.y = 1
      carriage.position.x = 0
      wing.rotation.x = 0
      return
    }
    if (dt<=0) return
    phase = (phase+dt)%8.77
    const close = Math.min(Math.abs(phase-2.61),Math.abs(phase-6.85),Math.abs(phase-7.17))
    eyelids.scale.y = .052+.948*smooth(close/.108)
    const turn = .038*T.MathUtils.clamp(steer,-1,1)
    carriage.position.x += (turn-carriage.position.x)*-Math.expm1(-15*dt)
    const rake = brake ? -.585 : boosting ? .112 : -.148*smooth(Math.abs(speed)/42)
    wing.rotation.x += ((lip?.37:1)*rake-wing.rotation.x)*-Math.expm1(-10*dt)
  }
  return {
    root,front,rear,r,width:1.92,length:3.68,tyreWidth:.261,lights,lamps,exhaust,animate,
    cabin:{belt:.941,height:1.475,gutter,cowl,deck,roofF,roofR,pillar:.225}
  }
}
