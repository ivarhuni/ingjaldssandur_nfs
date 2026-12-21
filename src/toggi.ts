import * as T from 'three'
import { BodyMesh, mix, type P, type UV } from './body-mesh'
import { atlas, brandUV, makeLivery } from './body-livery'
import { lampGlow } from './body-glow'
import { makeExhaust } from './exhaust'
import { roadExhaust } from './road-exhaust'
import { lens, lensUV, roadLamps } from './road-lamps'
import { vehicleDetail } from './vehicle-detail'
import type { Car, Tune, Vehicle } from './types'
import type { RoadShell } from './vehicle'
import type { Steps } from './steps'

const tau = 2*Math.PI
const sides = [-1,1] as const
const front = -1.25, rear = 1.26, r = .418, length = 4.42, width = 1.952
const eyeY = 1.067, eyeX = .544

// Swept sheet metal with four rounded corners. All bands meet on the same
// eight seams, so a narrow chrome gutter follows the cab around the back.
function pressing(g:BodyMesh, mat:T.Material, y:number, top:number, half:number,
                  nose:number, back:number, rad:number, inset=0) {
  const n = vehicleDetail(3,5,7)
  function rim(corner:number,a:number,v:number):P {
    const angle=(corner+a)*Math.PI/2
    const radius=rad-v*inset
    return [(corner===0||corner===3?1:-1)*(half-rad)+radius*Math.cos(angle),
      mix(y,top,v),(corner<2 ? back-rad : nose+rad)+radius*Math.sin(angle)]
  }
  for(let j=0;j<4;j++) {
    g.grid(mat,n,1,(u,v)=>rim(j,u,v))
    g.grid(mat,1,1,(u,v)=>u ? rim((j+1)%4,0,v) : rim(j,1,v))
  }
}

function roundLamp(g:BodyMesh, mat:T.Material, x:number,y:number,z:number,
                   radius:number, tile:number, relief=.009) {
  const n=radius>.1?vehicleDetail(20,28,40):vehicleDetail(12,16,20)
  const angle=(u:number)=>u*tau
  g.grid(mat,n,2,(u,v)=>[x+radius*(1-v)*Math.cos(angle(u)),y+radius*(1-v)*Math.sin(angle(u)),
    z+Math.sign(z)*relief*v*(2-v)],(u,v)=>lensUV(tile,.5+.5*(1-v)*Math.cos(angle(u)),.5+.5*(1-v)*Math.sin(angle(u))))
}

// Both round lamps blink together. The enamel iris, dark aperture and two
// reflected highlights are one moving part with a single vertex-colour draw.
function lampEyes(shell:T.Group) {
  const lids=new T.Group(), gaze=new T.Group()
  lids.name='Toggi · headlamps'
  gaze.name='Toggi · gaze'
  lids.position.set(0,eyeY,-2.116)
  lids.add(gaze)
  shell.add(lids)
  const colors=[0xfff7de,0x113142,0x22bfbd,0x07192a,0xffffff,0xbefcf1].map(hex=>new T.Color(hex))
  const finish=new T.MeshBasicMaterial({name:'Lamp enamel',vertexColors:true,side:T.DoubleSide,toneMapped:false})
  const white=new BodyMesh(), pupils=new BodyMesh()
  function circle(g:BodyMesh,x:number,y:number,z:number,rad:number,tint:number) {
    const n=rad<.04?10:vehicleDetail(20,28,40)
    g.grid(finish,n,1,(u,v)=>[x+v*rad*Math.cos(tau*u),y+v*rad*Math.sin(tau*u),z],()=>[tint,0])
  }
  for(const s of sides) {
    circle(white,s*eyeX,0,0,.165,0)
    const x=s*(eyeX-.018)
    circle(pupils,x,0,-.005,.109,1)
    circle(pupils,x,0,-.008,.097,2)
    circle(pupils,x,.009,-.011,.079,3)
    circle(pupils,x+.035,.047,-.014,.029,4)
    circle(pupils,x-.043,-.025,-.014,.012,5)
  }
  white.finish(lids)
  pupils.finish(gaze)
  lids.traverse(node=>{
    if(!(node instanceof T.Mesh))return
    const uv=node.geometry.getAttribute('uv')
    const rgb=new Float32Array(uv.count*3)
    for(let i=0;i<uv.count;i++)colors[uv.getX(i)].toArray(rgb,3*i)
    node.geometry.setAttribute('color',new T.BufferAttribute(rgb,3))
  })
  return {lids,gaze}
}

// Toggi is a fictional compact cab-over recovery truck. The sprung deck
// carries the tackle, so the bridle follows the boom over a rough shoulder.
export function* toggiBody(car:Car,tune:Tune):Steps<RoadShell> {
  const root=new T.Group(), shell=new T.Group()
  root.name=car.make+' '+car.model
  shell.name='Toggi · cab and recovery bed'
  root.add(shell)
  const g=new BodyMesh(), rally=tune.kit==='rally', twin=tune.kit==='turbo'
  const floor=rally?.298:.237
  const finish=(name:string,color:string,roughness:number,metalness:number)=>
    new T.MeshStandardMaterial({name,color,roughness,metalness,side:T.DoubleSide})
  const paint=finish('Bodywork',tune.paint,.254,.37)
  // Solid vinyl follows the accent picker. Keep the lamp surrounds, mirror
  // caps and moving tackle on their own trim finish, clear of road spray.
  const vinyl=finish('Motorsport wrap',tune.accent,.27,.41)
  const accent=finish('Accent',tune.accent,.27,.41)
  const cream=finish('Porcelain','#fff4d8',.34,.28)
  const chrome=finish('Polished alloy','#c7d8df',.234,.78)
  const black=finish('Recesses','#071522',.63,.14)
  const rubber=finish('Lower trim','#243441',.54,.18)
  const glass=finish('Privacy glass','#143947',.14,.59)
  glass.userData.uprightGlass=true
  const decals=new T.MeshBasicMaterial({name:'Lettering',map:makeLivery(car,tune,'24'),
    alphaTest:.45,side:T.DoubleSide,toneMapped:false})
  const glow=lampGlow(shell)
  glow.headlights.opacity=.115
  const lights=roadLamps(false,glow.taillights)
  const {headlight,stop,amber,tail}=lights
  const emission=new T.Vector4(0,0,0,0)
  const lamps:Vehicle['lamps']={frame:shell,front:[eyeX,eyeY,-2.145],rear:[.755,.755,2.188],
    exhaust:[twin?.581:.598,floor+.083,2.176],halfWidth:width/2,emission,paint:paint.color,brake:false,boosting:false}
  const box=(m:T.Material,x:number,y:number,z:number,w:number,h:number,d:number)=>g.box(m,[x,y,z],w,h,d)
  const bead=(m:T.Material,p:P,q:P,rad:number,normal:P=[0,0,1])=>
    g.tube(m,t=>t?q:p,1,rad,normal,vehicleDetail(5,6,8))
  const label=(x:number,y:number,z:number,w:number,h:number,l:number,t:number,d:number,b:number)=>
    g.grid(decals,1,1,(u,v)=>[x+(u-.5)*w,y+(v-.5)*h,z],(u,v)=>atlas(mix(l,d,z<0 ? 1-u : u),mix(b,t,v)))
  // Ladder frame, axle casings and curved mudguards with bright rolled rims.
  box(black,0,.514,0,1.139,.341,4.04)
  yield
  for(const z of [front,rear]) {
    box(rubber,0,r,z,1.64,.133,.15)
    g.oval(black,[0,r,z],.18,.16,.177)
    for(const s of sides) {
      const arc=(u:number,rad:number,x:number):P=>[s*x,r+rad*Math.sin(Math.PI*u),z+rad*Math.cos(Math.PI*u)]
      const n=vehicleDetail(18,26,36)
      g.grid(black,n,1,(u,v)=>arc(u,.495,mix(.54,.974,v)))
      // The wheel well has a dark inner wall even when the front tyre
      // steers away from the camera during rim inspection.
      g.grid(black,n,1,(u,v)=>arc(u,.498*v,.54))
      g.grid(z===rear?vinyl:paint,n,1,(u,v)=>arc(u,.547,mix(.56,.979,v)))
      g.grid(cream,n,1,(u,v)=>arc(u,.494+.054*v,.981))
      g.grid(chrome,n,1,(u,v)=>arc(u,.502+.009*v,.984))
      for(let i=1;i<8;i++)box(rubber,...arc(i/8,.532,.986),.008,.012,.012)
      box(rubber,s*.816,.306,z+.536,.309,.277,.032)
      box(cream,s*.816,.2,z+.553,.294,.021,.007)
    }
  }
  // Flat nose, radiused belt and inset panoramic glass under a cream cap.
  // Roll the upright nose around both indicator pods to meet the doors.
  const nose=(u:number,s:number):P=>[s*(.775+.151*Math.sin(u*Math.PI/2)),0,-1.907-.151*Math.cos(u*Math.PI/2)]
  box(paint,0,.678,-1.922,1.55,.518,.272)
  yield
  for(const s of sides) {
    g.grid(paint,vehicleDetail(4,6,9),1,(u,v)=>{
      const [x,,z]=nose(u,s)
      return [x,.419+.518*v,z]
    })
    box(paint,s*.923,.678,-1.845,.006,.518,.124)
    const point=(u:number):P=>{
      const [x,,z]=nose(u,s)
      return [x,.631,z]
    }
    g.tube(chrome,point,9,.012,[0,1,0],6)
  }
  box(chrome,0,.631,-2.061,1.552,.022,.011)
  box(paint,0,.756,-.356,1.775,.495,.677)
  pressing(g,paint,.937,1.423,.926,-2.058,.074,.151)
  pressing(g,vinyl,1.313,1.423,.93,-2.062,.078,.155)
  pressing(g,cream,1.352,1.372,.933,-2.065,.081,.158)
  pressing(g,chrome,1.415,1.431,.937,-2.069,.085,.162)
  pressing(g,paint,1.427,2.082,.921,-2.049,.067,.154,.072)
  pressing(g,chrome,2.068,2.092,.91,-2.075,.072,.158)
  pressing(g,cream,2.092,2.179,.91,-2.075,.072,.158,.077)
  box(cream,0,2.152,-1.001,1.53,.059,1.977)
  // The top skin follows the curved corner radii under the beacon rack.
  g.grid(cream,22,5,(u,v)=>{
    const k=2*u-1, edge=Math.max(0,(Math.abs(k)*.833-.752)/.081)
    const radius=.081*Math.sqrt(Math.max(0,1-edge*edge))
    return [.833*k,2.182+.021*(1-k*k)*Math.sin(Math.PI*v),mix(-1.917-radius,-.086+radius,v)]
  })
  const pane=(u:number,v:number):UV=>[1+u,v]
  yield
  for(const s of sides) {
    const wind=(u:number,v:number,offset=0):P=>[s*(.019+.725*u),1.472+.56*v,-2.05+.062*v+offset]
    g.grid(glass,6,3,(u,v)=>wind(u,v,-.008),pane)
    for(const i of [0,1]) {
      bead(rubber,wind(i,0,-.012),wind(i,1,-.012),.019)
      bead(rubber,wind(0,i,-.012),wind(1,i,-.012),.019)
    }
    // Parallel blades, chrome spindles and mirrors on a triangulated arm.
    const hinge=wind(.81,-.048,-.027)
    bead(black,hinge,wind(.393,.141,-.026),.012)
    bead(rubber,wind(.057,.079,-.033),wind(.78,.2,-.033),.012)
    box(chrome,...hinge,.037,.027,.021)
    const sidePane=(u:number,v:number):P=>[s*(.926-.062*v),1.475+.556*v,mix(-1.798,-.15,u)]
    g.grid(glass,4,2,sidePane,pane)
    for(const i of [0,1]) {
      bead(rubber,sidePane(i,0),sidePane(i,1),.019,[1,0,0])
      bead(rubber,sidePane(0,i),sidePane(1,i),.019,[1,0,0])
    }
    bead(chrome,sidePane(.312,0),sidePane(.312,1),.019,[1,0,0])
    for(const y of [1.43,1.812]) bead(rubber,[s*.904,y,-1.705],[s*1.06,1.65,-1.878],.018,[0,0,1])
    box(accent,s*1.076,1.711,-1.88,.157,.24,.076)
    box(chrome,s*1.076,1.711,-1.835,.139,.215,.023)
    box(amber,s*1.076,1.658,-1.922,.111,.036,.011)
    box(black,s*.937,1.232,-.288,.018,.057,.163)
    box(chrome,s*.949,1.246,-.288,.019,.022,.143)
    box(rubber,s*.929,1.16,-.134,.012,.438,.011)
    for(const y of [1.032,1.261])box(chrome,s*.937,y,-1.774,.019,.041,.067)
    // Vinyl side flash folds into the step, with the maker's enamel badge.
    g.grid(vinyl,1,1,(u,v)=>[s*.931,1.007+.239*v,-1.73+.91*u+.135*v])
    g.grid(cream,1,1,(u,v)=>[s*.932,1.007+.239*v,-.775+.045*u+.135*v])
    g.grid(decals,1,1,(u,v)=>[s*.934,1.021+.203*v,-1.202+s*(.5-u)*.375],brandUV)
    box(rubber,s*.892,.729,-.134,.013,.426,.011)
    box(chrome,s*.896,.554,-.401,.016,.025,.532)
    for(let i=0;i<3;i++) {
      const z=-.609+.091*i
      g.beam(accent,[s*.894,.587,z],[s*.894,.693,z+.056],.012,.041)
    }
    box(rubber,s*.789,.463,-.351,.328,.082,.664)
    box(chrome,s*.944,.465,-.351,.051,.051,.661)
    for(let i=0;i<8;i++)box(chrome,s*.823,.514,-.644+i*.082,.155,.018,.016)
    if(tune.neon)box(accent,s*.948,.43,-.351,.039,.019,.651)
  }
  const backPane=(u:number,v:number):P=>[(u-.5)*1.381,1.523+.469*v,.066-.052*v]
  g.grid(glass,6,2,backPane,pane)
  yield
  for(const i of [0,1]) {
    bead(rubber,backPane(i,0),backPane(i,1),.017)
    bead(rubber,backPane(0,i),backPane(1,i),.017)
    bead(chrome,backPane(i,0),backPane(i,1),.009)
  }
  box(rubber,0,2.035,.019,.473,.051,.048)
  g.grid(stop,1,1,(u,v)=>[(u-.5)*.433,2.018+.032*v,.046],(u,v)=>lensUV(lens.diodes,u,v))

  // The smile is the air intake itself, with a rolled bright lower lip.
  // A pair of small halogen work lights leaves the headlamp faces clear.
  const lip=(u:number,t:number,z:number):P=>{
    const k=2*u-1, shape=1-k*k
    return [.406*k,.894-shape*(.072+.13*t),z]
  }
  g.grid(black,32,1,(u,v)=>lip(u,v,-2.066))
  for(const edge of [0,1])g.tube(chrome,t=>lip(t,edge,-2.082),22,edge?.016:.009,[0,0,1],6)
  for(let i=-7;i<=7;i++) {
    const u=.5+i/16
    bead(rubber,lip(u,.15,-2.072),lip(u,.81,-2.072),.005)
  }
  g.grid(decals,1,1,(u,v)=>[(.5-u)*.296,1.111+.161*v,-2.075],brandUV)
  box(accent,0,1.037,-2.065,.289,.098,.026)
  label(0,1.037,-2.08,.25,.068,6,923,771,1009)
  box(chrome,0,.536,-2.1,1.823,.144,.151)
  box(accent,0,.461,-2.116,1.858,.037,.14)
  box(black,0,.543,-2.183,.663,.164,.019)
  label(0,.543,-2.196,.63,.145,2,778,510,902)
  g.plateRim(chrome,.543,-2.196,.63,.145)
  box(rubber,0,.362,-2.029,1.36,.171,.228)
  for(let i=-6;i<=6;i++)box(chrome,i*.092,.36,-2.148,.027,.087,.015)
  const {lids,gaze}=lampEyes(shell)
  yield
  for(const s of sides) {
    const x=s*eyeX
    const ring=(t:number,rad:number,z:number):P=>[x+rad*Math.cos(t*tau),eyeY+rad*Math.sin(t*tau),z]
    g.grid(accent,32,2,(u,v)=>ring(u,.221-.008*v,-2.047-.044*v))
    g.grid(cream,32,1,(u,v)=>ring(u,.213-.035*v,-2.091-.013*v))
    g.grid(chrome,32,1,(u,v)=>ring(u,.18-.013*v,-2.104-.008*v))
    // A blink reveals a body-colour shutter with a smiling seam. Leave
    // a millimetre between the seam and the open lens at full height.
    roundLamp(g,paint,x,eyeY,-2.101,.169,0)
    g.grid(black,16,1,(u,v)=>{
      const k=2*u-1
      return [x+.149*k,eyeY+.032-.049*k*k+(.5-v)*(.023-.014*k*k),-2.115]
    })
    // The curved brows lift toward the outside, as if looking up at the
    // falling snow. Neither glass pane on the cab carries a face.
    g.tube(accent,u=>[x+s*(u-.5)*.312,1.255+.028*Math.sin(u*Math.PI)+.017*u,-2.098],12,.014,[0,0,1],6)
    roundLamp(g,chrome,s*.82,.902,-2.069,.065,0)
    roundLamp(g,amber,s*.82,.902,-2.081,.054,lens.round)
    const spotX=s*(rally?.55:.661)
    box(black,spotX,.546,-2.174,.228,.158,.057)
    roundLamp(g,headlight,spotX,.546,-2.205,rally?.077:.059,lens.halogen)
    if(rally)roundLamp(g,headlight,s*.779,.546,-2.19,.069,lens.halogen)
    for(const dx of [-.017,.017])box(rubber,s*.846+dx,.541,-2.179,.016,.128,.012)
    glow.add([x,eyeY,-2.145],[s*.755,.755,2.188])
  }

  // Cream visor and a low amber light rack. The masked reflector sweeps
  // gently over the lenses, leaving the projected light continuous.
  box(accent,0,2.058,-2.061,1.595,.039,.153)
  box(chrome,0,2.047,-2.136,1.535,.016,.019)
  box(rubber,0,2.246,-.864,1.474,.061,.246)
  box(chrome,0,2.281,-.864,1.486,.019,.25)
  yield
  for(const s of sides) {
    box(accent,s*.523,2.219,-.864,.086,.068,.234)
    box(black,s*.496,2.34,-.864,.481,.114,.19)
    for(const face of sides) {
      for(let i=0;i<3;i++) {
        const x=s*(.348+.148*i)
        g.grid(amber,1,1,(u,v)=>[x+.139*(u-.5),2.298+.091*v,-.864+face*.097],
          (u,v)=>lensUV(lens.fluted,u,v))
      }
    }
    box(amber,s*.74,2.337,-.864,.011,.086,.168)
    box(cream,s*.497,2.405,-.864,.492,.018,.195)
    for(let i=0;i<3;i++)box(amber,s*(.151+.23*i),2.131,-2.058,.083,.035,.051)
  }

  // Open deck and side lockers. The running boards and the low cabin
  // skin meet the *outside* of the arches, clear of the steering wheels.
  box(rubber,0,.74,1.091,1.35,.216,2.046)
  for(let i=-6;i<=6;i++)box(chrome,.082*i,.855,1.097,.018,.022,1.973)
  yield
  for(const s of sides) {
    const steel=(y:number,z:number,h:number,d:number)=>
      box(chrome,s*.962,y,z,.019,h,d)
    for(const axle of [front,rear]) {
      const half=.556
      for(const side of sides) {
        g.grid(axle===front?paint:vinyl,vehicleDetail(9,13,18),1,(u,v)=>{
          const a=u*Math.PI/2
          return [s*.916,r+mix(.539*Math.sin(a),.566,v),axle+side*half*Math.cos(a)]
        })
      }
    }
    box(vinyl,s*.761,.718,.422,.386,.529,.606)
    box(paint,s*.761,1.034,1.104,.383,.143,1.968)
    box(chrome,s*.761,1.117,1.104,.386,.026,1.977)
    box(paint,s*.748,.716,1.937,.404,.527,.268)
    box(black,s*.958,.732,.422,.018,.381,.515)
    box(cream,s*.971,.732,.422,.015,.347,.477)
    box(vinyl,s*.981,.734,.422,.01,.303,.427)
    box(chrome,s*.991,.824,.423,.012,.051,.102)
    for(let i=0;i<3;i++)steel(1.047,.195+.058*i,.071,.021)
    for(const z of [.19,.673,1.272,1.853]) {
      steel(1.052,z,.111,.025)
      box(amber,s*.971,1.045,z,.014,.041,.062)
    }
  }
  // Rear lighting and reflective strips share three lens batches. Leave
  // the centre of the beam clear for the family's chosen number plate.
  box(vinyl,0,.733,2.076,1.875,.517,.124)
  box(rubber,0,.515,2.103,1.909,.095,.147)
  box(chrome,0,.573,2.139,1.839,.029,.07)
  box(chrome,0,.99,2.093,1.848,.033,.108)
  box(black,0,.734,2.145,.733,.21,.029)
  label(0,.735,2.165,.694,.17,2,778,510,902)
  g.plateRim(chrome,.735,2.165,.694,.17)
  g.grid(decals,1,1,(u,v)=>[(u-.5)*.23,.85+.122*v,2.15],brandUV)
  yield
  for(const s of sides) {
    box(chrome,s*.225,.911,2.143,.166,.011,.017)
    box(chrome,s*.225,.891,2.143,.113,.009,.017)
  }
  for(const s of sides) {
    box(rubber,s*.748,.783,2.153,.295,.323,.053)
    roundLamp(g,chrome,s*.751,.792,2.178,.113,0)
    roundLamp(g,tail,s*.751,.792,2.187,.1,lens.round)
    roundLamp(g,stop,s*.751,.792,2.199,.067,lens.diodes)
    for(const face of sides)g.grid(face===s?amber:headlight,1,1,(u,v)=>
      [s*.75+face*.061+(u-.5)*.105,.628+.046*v,2.184],(u,v)=>lensUV(lens.prism,u,v))
    for(let j=0;j<3;j++) {
      const y=.594+.119*j
      g.grid(j===1?cream:paint,1,1,(u,v)=>[s*(.389+.188*u),y+.096*u+.077*v,2.145])
    }
    for(let i=0;i<4;i++) {
      const x=.133+.161*i
      g.grid(i%2?paint:cream,1,1,(u,v)=>[s*(x+.092*u+.074*v),.466+.085*v,2.18])
    }
  }
  const {outlets,radius}=roadExhaust(g,car.id,floor,2.146,twin,
    {chrome,carbon:rubber,black,rubber,accent,glass})
  const exhaust=makeExhaust(shell,outlets,floor+.083,2.176,radius*.84,twin?1.22:1.15,emission)

  // The twin spars, winch drum and pulley turn on a single trunnion.
  // Draw each finish once per joint, including both sides of the tackle.
  const boom=new T.Group(), drum=new T.Group(), pulley=new T.Group()
  const cable=new T.Group(), sling=new T.Group()
  boom.name='Toggi · lifting boom'
  drum.name='Toggi · winch drum'
  pulley.name='Toggi · pulley'
  cable.name='Toggi · cable'
  sling.name='Toggi · lifting sling'
  boom.add(drum,pulley)
  pulley.add(cable,sling)
  boom.position.set(0,1.154,.357)
  pulley.position.set(0,.719,1.509)
  drum.position.set(0,.123,.266)
  const arm=new BodyMesh(), reel=new BodyMesh(), line=new BodyMesh(), bridle=new BodyMesh()
  const spindle=(batch:BodyMesh,m:T.Material,from:number,to:number,y:number,z:number,rad:number)=>
    batch.grid(m,vehicleDetail(14,18,24),1,(u,v)=>[mix(from,to,v),y+rad*Math.sin(tau*u),z+rad*Math.cos(tau*u)])
  spindle(reel,rubber,-.335,.335,0,0,.123)
  yield
  for(const s of sides) {
    // Braced support plates remain fixed to the flatbed.
    g.beam(accent,[s*.44,.867,.196],[s*.414,1.174,.358],.117,.128)
    g.beam(accent,[s*.44,.867,.788],[s*.414,1.174,.358],.126,.096)
    g.beam(chrome,[s*.337,1.154,.357],[s*.501,1.154,.357],.105,.105)
    arm.beam(paint,[s*.319,0,0],[s*.087,.711,1.492],.129,.163,.707)
    arm.beam(accent,[s*.319,-.042,.041],[s*.088,.653,1.51],.134,.056,.725)
    arm.beam(chrome,[s*.316,.096,0],[s*.082,.786,1.445],.027,.028)
    for(let i=0;i<4;i++) {
      const t=.4+.145*i
      arm.beam(rubber,[s*(.319-.232*t),.71*t-.036,1.492*t-.015],
        [s*(.319-.232*t),.71*t+.026,1.492*t+.06],.143-.032*t,.162-.033*t)
    }
    arm.beam(accent,[s*.321,0,.017],[s*.332,.132,.269],.091,.09)
    spindle(arm,chrome,.064*s,.14*s,.703,1.488,.111)
    arm.oval(paint,[s*.134,.703,1.488],.017,.088,.088)
    arm.oval(rubber,[s*.15,.703,1.488],.01,.041,.041)
    spindle(reel,paint,.264*s,.311*s,0,0,.151)
    reel.beam(chrome,[.314*s,-.125,0],[.314*s,.125,0],.018,.023)
    // The cable pays off the drum, over the pulley and back down to
    // the cradle. Only the free section changes length.
    arm.tube(rubber,u=>[s*.038,.229+.589*u,.22+1.267*u],1,.014,[1,0,0],7)
    arm.tube(rubber,u=>[s*.038,.711+.11*Math.cos(1.59*u),1.49+.11*Math.sin(1.59*u)],9,.014,[1,0,0],7)
    line.tube(rubber,t=>[s*.038,-t,.091],1,.014,[1,0,0],7)
    bridle.beam(accent,[s*.033,-.013,.091],[s*.221,-.19,.091],.044,.031)
    bridle.beam(paint,[s*.207,-.188,.093],[s*.257,-.116,.091],.04,.061)
  }
  for(let i=-7;i<=7;i++) {
    const x=.031*i
    reel.tube(chrome,t=>[x+.031*t,.122*Math.sin(tau*t),.122*Math.cos(tau*t)],16,.013,[1,0,0],5)
  }
  spindle(arm,rubber,-.071,.071,.71,1.49,.107)
  arm.beam(accent,[-.332,0,0],[.332,0,0],.106,.115)
  arm.beam(accent,[-.216,.325,.68],[.216,.325,.68],.073,.071)
  bridle.box(paint,[0,0,.091],.137,.094,.084)
  bridle.box(accent,[0,-.187,.091],.461,.046,.079)
  for(let i=-2;i<=2;i++)bridle.box(paint,[i*.082,-.186,.136],.039,.039,.013)
  arm.finish(boom)
  reel.finish(drum)
  line.finish(cable)
  bridle.finish(sling)
  yield
  for(const s of sides) {
    // Two individual side foils leave a clear slot for the winch cable.
    if(tune.wing) {
      const gt=tune.spoiler==='gt', flat=tune.spoiler==='lip'
      const y=flat?1.161:gt?1.361:1.279
      for(const x of [.596,.857])g.beam(rubber,[x*s,1.117,1.759],[x*s,y,1.904],.042,.078)
      const span=gt?.539:flat?.381:.486
      box(accent,s*.729,y,1.901,span,.043,flat?.154:.274)
      box(cream,s*.729,y+.019,flat?1.978:2.033,span,.026,.021)
      if(!flat)box(paint,s*(.73+span/2),y,1.901,.029,.137,.285)
    }
  }
  g.finish(shell)
  shell.add(boom)

  let time=0, lean=0, thrust=0
  function animate(dt:number,speed:number,steer:number,brake:boolean,boosting:boolean,motion:boolean) {
    if(!motion)time=lean=thrust=0
    else {
      if(dt<=0)return
      time+=dt
      lean+=(steer-lean)*-Math.expm1(-7*dt)
      thrust+=(Number(boosting)-Number(brake)*.36-thrust)*-Math.expm1(-6*dt)
    }
    const idle=motion ? 1-T.MathUtils.smoothstep(Math.abs(speed),1,13) : 0
    const look=Math.sin(time*1.63)
    const blink=Math.abs(time%4.61-2.41)
    lids.scale.y=.001+.999*T.MathUtils.smoothstep(blink,.015,.118)
    lids.visible=lids.scale.y>.055
    gaze.position.x=.039*lean+.016*idle*look
    gaze.position.y=.007*idle*Math.sin(time*2.47)+.01*thrust
    const lift=.068*idle*(1-Math.cos(time*1.6))+.064*thrust
    const take=.073*idle*(1-Math.cos(time*2.15))+.078*thrust
    boom.rotation.x=-lift
    drum.rotation.x=take/.133
    pulley.rotation.x=lift+.087*thrust+.024*idle*look
    pulley.rotation.z=-.186*lean+.021*idle*look
    cable.scale.y=.467-take
    sling.position.y=-cable.scale.y
    // All amber lenses share one warm reflection. No strobing lights.
    amber.color.setRGB(1,.293+.084*Math.sin(time*4.18),.011)
  }
  animate(0,0,0,false,false,false)
  return {root,front,rear,r,width,length,tyreWidth:.294,lights,lamps,exhaust,animate,
    cabin:{belt:1.451,height:2.051,gutter:.861,cowl:-2.055,deck:.066,roofF:-1.955,roofR:-.158,pillar:-.747}}
}
