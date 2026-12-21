import { activeGraphics } from './graphics'
import { vehicleDetail } from './vehicle-detail'
import * as T from 'three'
import { BodyMesh, mix, type P } from './body-mesh'
import { lampGlow } from './body-glow'
import { lens, lensUV, roadLamps } from './road-lamps'
import { makeExhaust } from './exhaust'
import { repaintable } from './plate-repaint'
import { roadExhaust } from './road-exhaust'
import { fitSpoiler } from './road-spoilers'
import { atlas, brandUV, makeLivery } from './body-livery'
import type { Car, Tune, Vehicle } from './types'

const sides = [-1,1] as const
const tau = 2 * Math.PI
const front = -1.1176, rear = 1.1176, r = .393
const width = 1.842, length = 3.62
const cab = -.587, tail = 1.695
const side = .838

// The 88-inch Series III has separate front wings, a recessed radiator,
// and a removable roof above the high tub. Dimensions follow the 1975
// Leyland brochure. Arches, track and aero are the Sandur racing conversion.
export function* roverBody(car:Car, tune:Tune) {
  const root = new T.Group()
  root.name = car.make + ' ' + car.model
  const shell = new T.Group()
  root.add(shell)
  const g = new BodyMesh()
  const graphics=activeGraphics()
  const high=graphics.model==='high' && graphics.shader==='high'
  const rally = tune.kit==='rally', twin = tune.kit==='turbo'
  const finish = (name:string,color:string,roughness:number,metalness:number) =>
    new T.MeshStandardMaterial({name,color,roughness,metalness,side:T.DoubleSide})
  const paint = finish('Bodywork',tune.paint,.28,.34)
  const cream = finish('Limestone hardtop','#eee3c4',.347,.21)
  const chrome = finish('Polished alloy','#b3bcc2',.26,.76)
  const carbon = finish('Clear-coated carbon','#1a2328',.29,.41)
  const black = finish('Recesses','#0a0e12',.78,.09)
  const rubber = finish('Lower trim','#202329',.63,.12)
  const glass = finish('Privacy glass','#102535',.16,.55)
  glass.envMapIntensity = .71
  if(high) glass.userData.uprightGlass=true
  const accent = finish('Accent',tune.accent,.28,.36)
  const decals = new T.MeshBasicMaterial({name:'Lettering',color:'#fff',side:T.DoubleSide,toneMapped:false})
  const vinyl = finish('Motorsport wrap','#ffffff',.29,.32)
  const livery = makeLivery(car,tune,'88')
  decals.map = vinyl.map = livery
  decals.alphaTest = .45
  if (!livery) vinyl.color.copy(paint.color)
  const glow = lampGlow(shell)
  const lights = roadLamps(false,glow.taillights)
  const {headlight,stop,amber,tail:running} = lights
  const emission = new T.Vector4(0,0,0,0)
  const floor = rally ? .245 : .209
  const lamps:Vehicle['lamps'] = {
    emission,frame:shell,front:[.617,.785,-1.716],rear:[.717,.784,1.751],
    exhaust:[twin?.581:.598,floor+.083,2.098],paint:paint.color,halfWidth:width/2,
    brake:false,boosting:false
  }
  const stripe = (material:T.Material,x:number,y:number,z:number,dx:number,dy:number,dz:number)=>
    g.box(material,[x,y,z],dx,dy,dz)
  // Circular pressed lens and retaining ring. The flutes and roundel share
  // one lens texture with the rest of the fleet.
  function disc(mat:T.Material,x:number,y:number,z:number,rad:number,depth:number,tile=0) {
    const ring = (u:number,k:number,d:number):P=>[x+Math.cos(tau*u)*rad*k,y+Math.sin(tau*u)*rad*k,z+d*depth]
    const n=rad>.073?vehicleDetail(24,32,40):vehicleDetail(12,16,20)
    g.grid(mat,n,1,(u,v)=>ring(u,1,v))
    g.grid(mat,n,1,(u,v)=>ring(u,1-v*.16,1+v*.21), (u,v)=>
      lensUV(tile,.5+.5*(1-v*.16)*Math.cos(tau*u),.5+.5*(1-v*.16)*Math.sin(tau*u)))
    g.grid(mat,n/2,1,(u,v)=>ring((v?1:-1)*u/2,.84,1.21),
      (u,v)=>lensUV(tile,.5+.42*Math.cos(u*Math.PI),.5+(v?1:-1)*.42*Math.sin(u*Math.PI)))
  }
  const tag = (x:number,y:number,z:number,w:number,h:number,x0:number,y0:number,x1:number,y1:number) => {
    g.grid(decals,1,1,(u,v)=>[x+(u-.5)*w,y+(v-.5)*h,z],(u,v)=>atlas(mix(x0,x1,z<0?1-u:u),mix(y1,y0,v)))
  }

  // Ladder chassis, differential housings, running boards and undertray.
  stripe(black,0,.456,0,1.25,.233,3.29)
  yield
  for(const axle of [front,rear]) {
    stripe(carbon,0,.351,axle,1.53,.111,.12)
    g.oval(black,[0,.336,axle],.18,.14,.16,12)
  }
  stripe(paint,0,.775,.575,1.30,.706,2.236)
  stripe(paint,0,.732,-1.016,1.23,.54,1.178)
  stripe(black,0,.83,-1.593,.873,.42,.08)
  // Radiator surround with stepped shoulders, recessed body-colour nose,
  // vertical mesh and the wider central slats characteristic of the Series III.
  for(let i=-16;i<=16;i++) stripe(chrome,i*.025,.784,-1.641,.004,.405,.009)
  for(let i=-8;i<=8;i++) stripe(rubber,0,.784+i*.025,-1.646,.838,.006,.009)
  for(let i=-4;i<=4;i++) stripe(chrome,0,.804+i*.051,-1.656,.385,.014,.014)
  for(const s of sides) stripe(chrome,s*.201,.804,-1.655,.017,.445,.021)
  stripe(black,0,1.021,-1.673,.35,.056,.027)
  tag(0,1.022,-1.688,.33,.045,3,919,776,1015)
  g.grid(decals,1,1,(u,v)=>[(.5-u)*.349,.815+(v-.5)*.201,-1.672],brandUV)
  stripe(paint,0,.55,-1.64,.88,.093,.076)
  stripe(chrome,0,.469,-1.742,1.765,.104,.135)
  stripe(carbon,0,.416,-1.746,1.789,.026,.144)
  stripe(accent,0,.395,-1.766,1.676,.017,.093)
  stripe(black,0,.472,-1.815,.585,.148,.024)
  tag(0,.472,-1.83,.566,.133,2,778,510,902)
  g.plateRim(chrome,.472,-1.83,.566,.133)
  g.quad(chrome,[-.413,.342,-1.715],[.413,.342,-1.715],[.36,.22,-1.33],[-.36,.22,-1.33])
  for(let i=-3;i<=3;i++) {
    const x=i*.078
    g.beam(carbon,[x,.304,-1.621],[x,.244,-1.437],.02,.009)
  }
  // Shallow crown on the bonnet and two rolled edges with exposed latches.
  const bonnet=(x:number,z:number):P=>[x*.476,1.096-.042*x**4+.037*z,-1.647+1.043*z]
  g.grid(paint,20,4,(u,v)=>bonnet(2*u-1,v))
  g.grid(paint,20,1,(u,v)=>{const p=bonnet(2*u-1,0);p[1]-=.082*v;return p})
  yield
  for(const s of sides) {
    g.grid(paint,4,1,(u,v)=>{const p=bonnet(s,u);p[1]-=.064*v;return p})
    g.grid(accent,2,3,(u,v)=>{const p=bonnet(s*(.582+u*.092),v);p[1]+=.003;return p})
    stripe(chrome,s*.426,1.062,-1.47,.039,.055,.064)
    stripe(carbon,s*.426,1.083,-1.47,.023,.045,.047)
    const [x,y,z]=lamps.front, [rx,ry,rz]=lamps.rear
    glow.add([s*x,y,z],[s*rx,ry,rz])
    // Fender face with round projector, recessed module, two side lights.
    stripe(paint,s*.616,.762,-1.635,.432,.494,.109)
    stripe(paint,s*.612,.987,-1.135,.431,.082,1.023)
    stripe(paint,s*.44,.788,-1.106,.075,.424,1.041)
    stripe(carbon,s*.614,.782,-1.692,.348,.295,.016)
    disc(chrome,s*x,y,-1.693,.126,-.014)
    disc(headlight,s*x,y,-1.707,.102,-.012,lens.halogen)
    for (const yy of [.691,.868]) {
      disc(black,s*.764,yy,-1.693,.04,-.011)
      disc(yy>.8?amber:headlight,s*.764,yy,-1.704,.031,-.014,lens.round)
    }
    for (const offs of [-.026,.026]) stripe(chrome,s*.86,.466+offs,-1.812,.02,.016,.007)
    g.tube(accent,u=>[s*.46+.044*Math.sin(u*tau),.392+.057*Math.cos(u*tau),-1.766],14,.012,[0,0,1])
    // The wide race guards roll around the open wheel arches. The curved
    // inner liner remains behind the edge of the steered front tyre.
    for(const axle of [front,rear]) {
      const count=vehicleDetail(26,34,44)
      const arch=(t:number,radius:number,x:number):P=>[s*x,r+radius*Math.sin(t*Math.PI),axle+radius*Math.cos(t*Math.PI)]
      const top=axle===front?1.013:1.119
      g.grid(paint,count,2,(u,v)=>{
        const p=arch(u,.456,side)
        p[1]=mix(p[1],top,v)
        return p
      })
      g.grid(black,count,1,(u,v)=>arch(u,.445,mix(.53,.88,v)))
      g.grid(rubber,count,3,(u,v)=>arch(u,.449+.052*v,.924-.014*v))
      g.grid(carbon,count,3,(u,v)=>arch(u,.501+.029*v,.91-.086*v))
      g.grid(rubber,count,1,(u,v)=>arch(u,.437+.012*v,.924))
      for(let i=1;i<8;i++) stripe(chrome,...arch(i/8,.476,.927),.011,.013,.013)
      stripe(rubber,s*.795,.295,axle+.467,.259,.335,.039)
      stripe(accent,s*.801,.149,axle+.49,.236,.028,.012)
    }
    stripe(paint,s*.731,.72,-1.617,.212,.58,.088)
    if(high) {
      // Turn the quarter into the gate without changing the wheel opening.
      stripe(paint,s*.746,.78,1.615,.184,.686,.078)
      g.grid(paint,6,1,(u,v)=>{
        const a=u*Math.PI*.5
        return [s*(.789+.049*Math.cos(a)),.438+.678*v,1.654+.062*Math.sin(a)]
      })
    } else stripe(paint,s*.746,.78,1.635,.184,.686,.118)
    stripe(paint,s*.727,.763,0,.219,.689,1.326)
    stripe(carbon,s*.806,.396,0,.183,.066,1.304)
    stripe(chrome,s*.893,.404,0,.019,.042,1.303)
    if (tune.neon) stripe(accent,s*.859,.368,0,.061,.009,1.241)
  }

  // A hand-painted door roundel, broken hill ribbon and two gold sashes.
  // Only the top row of the vehicle's private livery atlas is repurposed.
  const paintDoors=(sheet:T.Texture)=>{
    const c = (sheet.image as HTMLCanvasElement).getContext('2d')!
    for (const s of sides) {
      const x=(px:number)=>s>0?1536-px:px
      c.save()
      c.translate(0,s>0?384:0)
      c.scale(1,.5)
      c.fillStyle=tune.paint
      c.fillRect(0,0,1536,768)
      c.fillStyle='#0c1b21'
      c.beginPath()
      c.moveTo(x(0),589)
      c.lineTo(x(836),589)
      c.lineTo(x(1338),98)
      c.lineTo(x(1560),98)
      c.lineTo(x(1560),768)
      c.lineTo(x(0),768)
      c.fill()
      c.lineWidth=34
      c.strokeStyle=tune.accent
      c.stroke()
      for(const [rad,color] of [[226,'#102128'],[213,tune.accent],[202,'#f9f0d6']] as const){
        c.fillStyle=color
        c.beginPath()
        c.ellipse(x(592),321,rad*1.07,rad,0,0,tau)
        c.fill()
      }
      c.fillStyle='#102128'
      c.textAlign='center'
      c.font='900 275px Arial, sans-serif'
      c.fillText('88',x(592),439,365)
      c.font='bold 46px Arial, sans-serif'
      c.fillText('6 2 4',x(592),201,268)
      c.fillStyle='#faefcf'
      c.font='900 italic 71px Arial, sans-serif'
      c.fillText('INGJALDSSANDUR',x(590),711,980)
      c.fillStyle=tune.accent
      c.fillRect(0,735,1536,16)
      c.restore()
    }
    return sheet
  }
  if(livery) repaintable(paintDoors(livery),()=>{
    const sheet=makeLivery(car,tune,'88')
    return sheet && paintDoors(sheet)
  })
  // All visible faces use the touring cars' pane space. The rubber
  // returns to the metal behind the pane and stays out of the cabin.
  const paneUV=(u:number,v:number):[number,number]=>[1+u,v]
  function windowPanel(x:number,y:number,z:number,dx:number,dy:number,dz:number,radius=.044) {
    if(!high) return stripe(glass,x,y,z,dx,dy,dz)
    const sideWindow=dx<dz
    const halfW=Math.max(dx,dz)*.5, halfH=dy*.5
    const w=halfW-radius,h=halfH-radius
    function point(u:number,v:number,depth:number):P {
      return sideWindow ? [x+Math.sign(x)*(dx*.5+depth),y+v,z+u]
        : [x+u,y+v,z+dz*.5+depth]
    }
    // Four stations around each corner. Both LODs keep the same border.
    g.grid(glass,16,2,(u,v)=>{
      const a=Math.max(-1,Math.min(1,4*u-2))
      const theta=(4*u-2-a)*Math.PI*.5
      const across=w*a+radius*Math.sin(theta)
      const up=(2*v-1)*(h+radius*Math.cos(theta))
      const lift=Math.min(.0035,.012*halfW)*(1-(across/halfW)**2)*(1-(2*v-1)**2)
      return point(across,up,lift)
    },(_,__,p)=>paneUV(.5+(sideWindow ? p[2]-z : p[0]-x)/(2*halfW),.5+(p[1]-y)/dy))
    g.grid(rubber,20,2,(u,v)=>{
      const k=Math.round(20*u),corner=Math.floor(k/5)%4
      const a=(corner+(k%5)/4)*Math.PI*.5
      const r=radius-.002+.018*v
      const depth=v===1 ? -.028 : .003+.012*v
      return point((corner===0||corner===3 ? w : -w)+r*Math.cos(a),
        (corner<2 ? h : -h)+r*Math.sin(a),depth)
    })
  }
  // Sample the corners densely to round the rubber gaskets of the quarter lights.
  const pane = (s:number,mat:T.Material,x:number,y:number,z:number,w:number,h:number,radius:number) => {
    g.grid(mat, 17, 1,(u,v)=>{
      const a=Math.min(u,1-u)*17*Math.PI/16
      const dx=(w*.5-radius)+radius*Math.cos(a)
      const dy=h*.5-radius+radius*Math.sin(a)
      return [s*x,y+(2*v-1)*dy,z+Math.sign(u-.5)*dx]
    })
  }
  stripe(paint,0,1.108,.55,1.666,.105,2.273)
  // Set the recessed interior behind the rake of the split windscreen.
  if(high) stripe(black,0,1.454,.605,1.526,.622,2.036)
  else stripe(black,0,1.454,.568,1.526,.622,2.11)
  stripe(paint,0,1.165,-.546,1.596,.143,.121)
  if(high) stripe(cream,0,1.464,1.654,1.548,.583,.081)
  else stripe(cream,0,1.497,1.654,1.584,.562,.081)
  yield
  for (const s of sides) {
    // Sliding split door window, upright B pillar and exposed hinges.
    g.grid(vinyl,2,1,(u,v)=>[s*.84,mix(.432,1.106,v),mix(-.598,.646,u)],
      (u,v)=>atlas(4+(s>0?1-u:u)*1525,(s>0?384:0)+380-376*v))
    stripe(black,s*.843,.793,cab,.009,.689,.011)
    stripe(black,s*.843,.793,.375,.009,.689,.01)
    stripe(black,s*.848,.954,.265,.029,.139,.079)
    stripe(chrome,s*.865,.958,.274,.017,.087,.017)
    for(const h of [.547,1.048]) {
      stripe(paint,s*.858,h,cab,.031,.073,.121)
      stripe(chrome,s*.88,h,cab,.018,.092,.017)
      stripe(chrome,s*.874,h,cab+.042,.009,.017,.015)
    }
    // Cappings around the tub, polished sill and exposed rivets.
    stripe(chrome,s*.835,1.122,.54,.038,.037,2.307)
    stripe(paint,s*.802,1.176,-.107,.069,.098,.958)
    stripe(black,s*.796,1.485,-.044,.042,.532,.836)
    windowPanel(s*.818,1.484,-.029,.007,.478,.773)
    stripe(chrome,s*.824,1.49,-.074,.009,.482,.018)
    stripe(paint,s*.804,1.483,.358,.048,.576,.057)
    if(high) {
      // The hardtop turns into the rear corner light above a rolled
      // capping. Keep the square pillar and the 88's full tub width.
      stripe(cream,s*.792,1.464,1.019,.044,.583,1.271)
      g.grid(cream,6,1,(u,v)=>{
        const a=u*Math.PI*.5
        return [s*(.774+.04*Math.cos(a)),1.173+.583*v,1.6545+.04*Math.sin(a)]
      })
      g.grid(chrome,6,1,(u,v)=>{
        const a=u*Math.PI*.5
        return [s*(.796+.055*Math.cos(a)),1.115+.069*v,1.668+.055*Math.sin(a)]
      })
      stripe(rubber,s*.819,1.186,1.037,.012,.015,1.27)
      stripe(rubber,s*.614,1.183,1.698,.32,.014,.012)
      stripe(chrome,s*.82,1.46,.406,.011,.524,.017)
    } else stripe(cream,s*.792,1.486,1.038,.044,.627,1.309)
    stripe(paint,s*.802,1.16,1.035,.043,.057,1.311)
    if(high) windowPanel(s*.818,1.523,1.043,.006,.375,1.072,.077)
    else {
      pane(s,black,.818,1.523,1.043,1.119,.415,.095)
      pane(s,glass,.821,1.523,1.043,1.072,.375,.077)
    }
    stripe(chrome,s*.825,1.523,1.044,.009,.375,.017)
    for(const k of [.48,.79,1.092,1.392,1.628]) stripe(chrome,s*.84,1.077,k,.018,.014,.014)
    // Two narrow ribs in the waist carry the sash over the back arch.
    stripe(accent,s*.841,1.018,1.143,.008,.041,.985)
    stripe(cream,s*.841,.973,1.143,.008,.017,.985)
    stripe(accent,s*.84,.982,-1.08,.008,.038,.956)
    stripe(cream,s*.84,.949,-1.08,.008,.013,.956)
    // A sloping screen post catches the leading edge of each side window.
    g.grid(glass,1,1,(u,v)=>[s*.809,1.215+.521*v,mix(cab+.158*v,-.36,u)],high ? paneUV : undefined)
    g.beam(paint,[s*.81,1.203,cab],[s*.799,1.762,-.443],.048,.052)
    g.beam(chrome,[s*.815,1.223,cab],[s*.953,1.31,-.532],.024,.021)
    stripe(carbon,s*.971,1.364,-.515,.119,.156,.058)
    stripe(glass,s*.971,1.364,-.48,.094,.126,.012)
    // The front is divided into two hinged windscreen lights and two vents.
    const panel=(u:number,v:number,d:number):P=>[s*u*.79,1.231+.512*v,cab+.152*v-d]
    g.grid(glass,3,1,(u,v)=>panel(u,v,.013),high ? paneUV : undefined)
    g.beam(chrome,panel(0,0,.029),panel(1,0,.029),.032,.034)
    g.beam(chrome,panel(0,1,.029),panel(1,1,.029),.032,.034)
    g.beam(chrome,panel(1,0,.027),panel(1,1,.027),.045,.044)
    g.beam(black,panel(.25,.028,.048),panel(.66,.13,.048),.013,.019)
    g.beam(black,panel(.45,.078,.056),panel(.91,.163,.056),.015,.013)
    stripe(carbon,s*.391,1.173,-.612,.706,.078,.023)
    stripe(paint,s*.391,1.17,-.629,.681,.06,.02)
  }
  g.beam(chrome,[0,1.225,cab-.024],[0,1.747,-.463],.026,.029)
  // The high centre sweeps into the gutter, then rolls over both ends.
  // Separate the seal from the polished rim so it remains legible in sun.
  const inset=high ? .046 : 0
  function roofPoint(u:number,v:number,angle=0):P {
    const a=(u-.5)*Math.PI
    const turn=1-Math.cos(angle)
    const depth=inset*(1-Math.sin(angle))
    return [Math.sin(a)*(.835-.023*turn),1.779+.165*Math.cos(a)**.57-.023*turn,
      mix(-.467+depth,1.726-depth,v)]
  }
  g.grid(cream,36,high ? 1 : 3,(u,v)=>roofPoint(u,v))
  yield
  for(const end of [0,1]) {
    if(high) {
      g.grid(cream,36,3,(u,v)=>roofPoint(u,end,v*Math.PI*.5))
      stripe(rubber,0,1.741,end?1.728:-.469,1.658,.014,.016)
    }
    g.grid(cream,36,1,(u,v)=>{
      const pt=roofPoint(u,end,high ? Math.PI*.5 : 0)
      pt[1]=mix(1.752,pt[1],v)
      return pt
    })
    stripe(chrome,0,1.758,end?1.729:-.468,1.694,.024,.022)
  }
  for(const s of sides) {
    stripe(chrome,s*.837,1.758,.625,.033,.021,2.215)
    if(high) {
      // The folded skirt closes the overhang right into each curved end.
      g.grid(cream,7,1,(u,v)=>{
        const angle=Math.max(0,Math.abs(u*7-3.5)-.5)*Math.PI/6
        const pt=roofPoint(s>0 ? 1 : 0,u>.5 ? 1 : 0,angle)
        pt[1]=mix(1.756,pt[1],v)
        return pt
      })
      stripe(rubber,s*.824,1.741,.625,.024,.015,2.194)
    }
    for(const n of [.25,.49]) {
      if(!high) stripe(cream,s*n,n<.4?1.944:1.929,.617,.031,.013,1.922)
      else g.grid(cream,4,3,(u,v)=>{
        const x=n+.044*(u-.5)
        const crown=1.779+.165*(1-(x/.835)**2)**.285
        const h=.016*Math.sin(u*Math.PI)*Math.min(1,3*v,3-3*v)
        return [s*x,crown-.002+h,.617+1.922*(v-.5)]
      })
    }
  }

  // Rear swing gate with narrow corner panes and a full-size spare in a
  // fixed bracket. Its tread, sidewall and steel centre use the body batches.
  stripe(paint,0,.803,tail,high ? 1.578 : 1.66,.73,.042)
  stripe(carbon,0,.346,1.632,1.555,.191,.198)
  stripe(black,0,.277,1.693,.725,.111,.091)
  stripe(black,0,1.121,1.715,.91,1.262,.022)
  stripe(paint,0,1.121,1.729,.887,1.245,.018)
  if(!high) stripe(rubber,0,1.494,1.742,.802,.429,.013)
  windowPanel(0,1.494,1.752,.766,.395,.012)
  yield
  for (const s of sides) {
    if(!high) stripe(black,s*.624,1.496,1.699,.234,.434,.024)
    windowPanel(s*.624,1.496,1.714,.207,.404,.013,.032)
    stripe(chrome,s*.639,1.161,1.717,.363,.025,.022)
    stripe(carbon,s*.717,.844,1.726,.155,.288,.017)
    disc(black,s*.717,.934,1.737,.064,.009)
    disc(amber,s*.717,.934,1.744,.05,.019,lens.round)
    disc(chrome,s*.717,.784,1.736,.064,.008)
    disc(running,s*.717,.784,1.744,.056,.013,lens.round)
    disc(stop,s*.717,.784,1.755,.042,.009,lens.round)
    disc(running,s*.729,.604,1.716,.034,.011,lens.prism)
    stripe(accent,s*.572,1.03,1.731,.041,.212,.016)
    stripe(cream,s*.532,1.03,1.731,.017,.212,.016)
    for(const h of [.734,1.137]) {
      stripe(chrome,s*.478,h,1.745,.113,.045,.033)
      stripe(rubber,s*.453,h,1.764,.019,.052,.014)
      stripe(black,s*.508,h,1.763,.014,.011,.012)
    }
  }
  if(high) {
    // Break the bright edge of the galvanised rear bumper. The dark
    // underside and the zinc face remain in the original material batches.
    const section=[[.397,1.766],[.407,1.802],[.419,1.809],[.484,1.809],[.5,1.794],[.5,1.699]]
    for(let i=1;i<section.length;i++) {
      const [a,b]=section[i-1], [c,d]=section[i]
      g.quad(chrome,[-.858,a,b],[.858,a,b],[.858,c,d],[-.858,c,d])
    }
    for(const s of sides) {
      stripe(chrome,s*.84,.448,1.75,.036,.097,.1)
      for(const x of [.453,.758]) stripe(rubber,s*x,.452,1.813,.028,.018,.008)
    }
  } else stripe(chrome,0,.448,1.754,1.716,.103,.109)
  stripe(rubber,0,.408,1.797,1.74,.031,.033)
  stripe(stop,0,1.726,1.752,.46,.03,.012)
  for(const s of sides) stripe(carbon,s*.148,.902,1.783,.046,.47,.119)
  const spareY=1.103
  const spare = (u:number,rad:number,z:number):P=>[Math.sin(tau*u)*rad,spareY+Math.cos(tau*u)*rad,z]
  const profile = [[.223,1.778],[.334,1.779],[.364,1.803],[.364,1.979],[.335,1.999],[.233,2.004],[.214,1.987],[.212,1.79]]
  // Half-rings retain the 40-sided outline at the detail switch.
  const arcs=high ? 2 : 1
  yield
  for(let i=1;i<profile.length;i++) {
    const a=profile[i-1],b=profile[i]
    for(let j=0;j<arcs;j++) g.grid(rubber,40/arcs,1,(u,v)=>
      spare((u+j)/arcs,mix(a[0],b[0],v),mix(a[1],b[1],v)))
  }
  for(let j=0;j<40;j++) {
    const a=(j+.1)/40,b=(j+.9)/40
    g.grid(black,1,1,(u,v)=>spare(mix(a,b,u)+v*.006,.369,1.804+.174*v))
  }
  disc(chrome,0,spareY,1.956,.223,.029)
  disc(carbon,0,spareY,1.994,.195,.009)
  for(let j=0;j<8;j++) {
    const p=spare(j/8,.155,2.006)
    disc(black,...p,.028,.006)
  }
  disc(cream,0,spareY,2.008,.124,.014)
  disc(black,0,spareY,2.027,.055,.026)
  for(let j=0;j<5;j++) disc(chrome,...spare(j/5,.087,2.025),.013,.012)
  stripe(black,0,.571,1.787,.618,.159,.036)
  tag(0,.571,1.811,.599,.144,2,778,510,902)
  g.plateRim(chrome,.571,1.811,.599,.144)
  tag(-.596,.555,1.739,.27,.053,4,918,780,1016)
  g.grid(decals,1,1,(u,v)=>[(u-.5)*.329,spareY+(v-.5)*.187,2.063],brandUV)
  const {outlets,radius}=roadExhaust(g,car.id,floor,1.788,twin,{chrome,carbon,black,rubber,accent,glass})
  const exhaust=makeExhaust(shell,outlets,floor+.083,1.823,radius*.84,twin?1.22:1.15,emission)
  if(tune.wing) {
    if(tune.spoiler!=='blade') {
      fitSpoiler(g,tune.spoiler,{paint,carbon,accent,chrome,decals},{
        hatch:true,halfWidth:.886,centre:1.689,elevation:2.063,
        foot:x=>[x*.79,1.918,1.453],edge:x=>[x*.75,1.94-.078*x**4,1.658]
      })
    } else {
      for(const s of sides) {
        g.beam(carbon,[s*.481,1.899,1.469],[s*.481,2.055,1.67],.061,.098)
        stripe(carbon,s*.842,2.063,1.703,.021,.128,.282)
        stripe(accent,s*.842,2.124,1.703,.023,.018,.284)
      }
      stripe(carbon,0,2.055,1.69,1.682,.041,.225)
      stripe(accent,0,2.059,1.806,1.681,.031,.012)
    }
  }
  g.finish(shell)
  const cabin=high ? {belt:1.165,height:1.794,gutter:.744,cowl:cab,deck:1.752,
    roofF:-.435,roofR:1.726,pillar:.358} : undefined
  return {root,front,rear,r,width,length,tyreWidth:.281,lights,lamps,exhaust,cabin}
}
