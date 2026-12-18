import * as T from 'three'
import { cream, Figure, ink, red } from './story-figure'
import { racingJacket, suits, type SuitId } from './story-suits'
import { complexion, face } from './story-faces'
import { aronHead, storyScale, tiers } from './story-aron-head'
import { makeFlagGrip, type StoryGrip } from './story-grip'

const denim=0x334765, rubber=0x1b2932
const smooth=(t:number,a:number,b:number)=>T.MathUtils.smoothstep(t,a,b)
const pulse=(t:number,a:number,b:number,c:number)=>smooth(t,a,b)-smooth(t,b,c)

// Aron at five or six: 116 cm, long legs and arms, and a head about a
// quarter of his height. Centimetres above his soles.
export const kid={hip:51, neck:90.5, shoulder:[14.4,30], upper:17.2, lower:15.2, arm:4.6} as const

function boots(f:Figure,child:boolean,s:number,id:SuitId) {
  const kit=suits[id]
  const x=s*(child?7.8:11.6), base=child?7:10, w=child?5.14:7.1
  const color=child?kit.body:denim
  f.loft(color,child?[
    [base,4.7,4.8],[19,5,5.1],[27,5.5,5.8,1.1],[31,5.2,5.6,.7],[49.5,6.6,6.6],[54,6.5,6.5],
  ]:[
    [base,6.1,6.4],[24,6.6,7.2],[38,7.2,8.3],[42,7.7,8.5,1.1],[46,7.2,8.1,1.4],
    [60,8.6,9.5,.4],[66,9.4,9.5],[70,9,8.6],[73,6.75,6.2],[76,2.5,2.2],
  ],x)
  if(child) {
    f.oval(ink,x,28,6,4.1,4.3,1.25)
    f.oval(kit.stripe,x,28.7,7.2,3.4,2.45,.5)
    f.line(kit.trim,.58,[x+s*4.8,14,1],[x+s*5.2,28,1.9],[x+s*6.2,47,1.9])
  }
  const len=child?9.65:13.6
  const toe=child?3.5:4.8
  f.loft(0x101b26,[[0,w*.95,len-.4,toe],[.64,w,len,toe],[2.7,w,len,toe]],x)
  f.loft(child?kit.sleeve:rubber,[[2.51,w,len,toe],[4.45,w,len,toe],[6,w*.91,len*.93,toe-.3],
    [base+1,w*.82,w*1.12,0],[base+4,w*.93,w*1.1,0]],x)
  const top=child?15:31
  f.loft(child?ink:rubber,[[base,w*.85,w*1.1],[top-4,w+1,w+1.6],[top,w+1.45,w+2.1]],x)
  f.loft(child?kit.trim:0x465843,[[top-2,w+1.58,w+2.24],[top,w+1.61,w+2.26]],x)
  if(!child) f.loft(0x35443e,[[11,w*.98,w*1.17],[12.3,w*.98,w*1.17]],x)
  f.loft(child?cream:0x3b5045,[[2,w+.15,len+.12,toe],[3.1,w+.15,len+.12,toe]],x)
}

function jacket(f:Figure) {
  f.loft(red,[[-6.9,20.5,13.46],[0,19.84,13.12],[11,17,11.2],[24,18.1,12.3],[37,21.2,13],
    [45,22,11.9],[50,17.2,10],[53,10,8.1]])
  f.loft(ink,[[-7,20.9,13.89],[-.1,20.16,13.34]])
  f.loft(ink,[[49,11.2,10],[56,11,9],[58,9.1,8.3]])
  for(const s of [-1,1]) {
    f.line(0xc42232,1.25,[15*s,17,5.9],[10*s,11,9.6],[8*s,9,10.15])
    f.line(0x77192b,.58,[15*s,17,6.26],[10*s,11,9.92],[8*s,9,10.5])
    f.line(cream,1.35,[10*s,44,10.8],[12*s,44.4,10.7],[17*s,46,7],[21*s,45.8,3.1])
  }
  f.patch(ink,13.14,[-9,52],[9,52],[0,35.6])
  f.patch(0xff4e36,13.4,[-12,52],[-8,55],[0,35],[-12,44],[-9,45])
  f.patch(0xb8232d,13.4,[12,52],[8,55],[0,35],[12,44],[9,45])
  f.line(ink,.66,[0,36,13],[0,24,12.4],[0,10,11.2],[0,0,13.12])
  f.line(0xb5c8ce,.31,[0,36,13.5],[0,24,12.92],[0,10,11.7],[0,0,13.62])
  f.oval(cream,0,34.3,13.6,.86,1.96,.47,-.16)
}

function arm(f:Figure,torso:T.Group,child:boolean,s:number,id:SuitId) {
  const kit=suits[id]
  const upper=child?kid.upper:27.4, lower=child?kid.lower:24.6, r=child?kid.arm:6.9
  const suit=child?kit.sleeve:red,skin=complexion(child)
  f.oval(suit,0,0,0,r,r+.45,r)
  f.loft(suit,[[-upper,r*.82,r*.82],[-upper*.7,r*.93,r*.98],[-upper*.25,r,r],[0,r,r]])
  f.loft(child?kit.stripe:cream,[[-upper*.335,r+.15,r+.16],[-upper*.18,r+.2,r+.18]])
  f.loft(child?cream:0xb42334,[[-upper*.45,r+.06,r+.11],[-upper*.38,r+.15,r+.15]])
  f.oval(suit,0,-upper,0,r*.84,r*.86,r*.84)
  const shoulder=f.joint(torso,'Shoulder',s*(child?kid.shoulder[0]:21),child?kid.shoulder[1]:43)
  f.loft(suit,[[-lower,r*.7,r*.68],[-lower*.38,r*.91,r*.9],[-lower*.2,r*.85,r*.88],[0,r*.79,r*.8]])
  f.loft(ink,[[-lower-.4,r*.74,r*.73],[-lower+2.6,r*.82,r*.8]])
  if(child) f.loft(kit.trim,[[-lower+2.3,r*.84,r*.85],[-lower+3.6,r*.87,r*.87]])
  const elbow=f.joint(shoulder,'Elbow',0,-upper)
  const k=child?.75:1
  f.oval(skin,0,-4,0,4.25,5.3,3.75)
  const flagArm=child && s>0 && (id==='snowmobile'||id==='rally')
  if(!flagArm)f.oval(skin,-3.51*s,-4,2.12,1.83,3.49,1.86,s*.33)
  const hand=f.joint(elbow,'Hand',0,-lower)
  hand.scale.setScalar(k)
  for(const i of [-1,0,1]) f.oval(skin,2.13*i,-3.14,0,1.26,i===0?4.65:4.03,1.52,.079*i)
  const fingers=f.joint(hand,'Fingers',-.87*s,-5.91,1.06)
  f.oval(skin,0,-3.57,0,1.27,4.6,1.34)
  const finger=f.joint(hand,'Index',s*2.9,-5.78,.78)
  let thumb:T.Group|undefined
  if(flagArm) {
    f.oval(skin,0,0,0,1.83,3.49,1.86,.33)
    thumb=f.joint(hand,'Thumb',-3.51,-4,2.12)
  }
  return {shoulder,elbow,hand,finger,fingers,s,thumb}
}

// A single transparent patch combines both footprints and the wider penumbra.
// It remains visible on the performance preset without the shadow map.
function contact(child:boolean) {
  const g=new T.PlaneGeometry(1.14,1,28,24).rotateX(-Math.PI/2)
  const p=g.attributes.position, colors=new T.BufferAttribute(new Float32Array(4*p.count),4)
  for(let i=0;i<p.count;i++) {
    const x=p.getX(i), z=p.getZ(i)
    const sole=((Math.abs(x)-.116)/.105)**2+((z-.045)/.17)**2
    const penumbra=(x/.29)**2+(z/.248)**2
    colors.setXYZW(i,.008,.012,.024,.61*Math.exp(-sole)+.4*Math.exp(-penumbra))
  }
  g.setAttribute('color',colors)
  const shadow=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false}))
  shadow.name='Contact'
  shadow.position.y=.018
  if(child) shadow.scale.setScalar(.69)
  return shadow
}

function actor(parent:T.Group,material:T.Material,child:boolean,id:SuitId,radio?:T.Group) {
  const f=new Figure(material), rig=new T.Group()
  rig.name=child?'Aron Máni':'Jói'
  rig.position.x=child?.48:-.48
  parent.add(rig)
  const hip=child?kid.hip:81
  const legs=new T.Group()
  legs.scale.setScalar(.01)
  const shadow=contact(child)
  rig.add(legs,shadow)
  for(const s of [-1,1]) boots(f,child,s,id)
  f.oval(child?suits[id].body:denim,0,hip-(child?1:6.2),0,child?13.4:17.55,child?7.4:8.9,child?8.2:9.2)
  f.joint(legs,'Boots')
  if(child)racingJacket(f,id)
  else jacket(f)
  // The overall carries Aron's neck. His head is scaled as a whole so the
  // cab seats can choose their own size for the same model.
  const neck=(child?kid.neck:142.5)-hip
  if(!child)f.oval(complexion(false),0,neck-1,0,7.2,10,6.6)
  const torso=f.joint(legs,'Body',0,hip)
  const grandpa=child?undefined:face(f,torso,neck)
  const boy=child?aronHead(f,torso,neck,tiers.L0,['smile','grin']):undefined
  boy?.pivot.scale.setScalar(storyScale)
  const pivot=(boy?.pivot??grandpa?.pivot)!
  const arms=[arm(f,torso,child,-1,id),arm(f,torso,child,1,id)]

  const right=arms[1]
  const grasp=right.thumb?makeFlagGrip(rig,torso,{...right,thumb:right.thumb}):undefined
  if(radio)arms[0].hand.add(radio)
  function pose(time:number,outro:boolean,motion:boolean,listen=0,grip?:StoryGrip) {
    // Sample the director's clock directly. Pauses, skips and a return
    // from the insert never depend on the preceding frame.
    const t=motion?Math.min(time,5.8):time<1?0:time<4.2?1.84:5.68
    const back=child&&outro?.75:0
    const glance=(delay:number)=>smooth(t,.73+delay,1.22+delay)-smooth(t,3.76+delay+back,4.41+delay+back)
    const reach=smooth(t,1.11,1.6)-smooth(t,2.33,3.33)
    const response=smooth(t,4.14,5.01)
    const bounce=motion?pulse(t,4.26,4.55,4.88):0
    const nod=motion?pulse(t,4.58,4.86,5.26):0
    const gaze=glance(child?0:.28), turn=glance(child?.1:.38), follow=glance(child?.24:.5)
    const towards=child?-1:1
    const lean=child?.111:.198
    torso.rotation.set(child?-.025+.076*follow:.063+.062*response,
      child?-.23+.5*follow:.18+.13*follow,-towards*(.03+lean*response)+.02*follow)
    // Shift the weight across the planted feet before the lean.
    torso.position.x=child?-.89*response:2.94*response+.82*follow
    torso.position.y=hip+(child?1.4:.49)*bounce
    pivot.rotation.order='YXZ'
    pivot.rotation.set(child?-.42+.43*turn+.155*nod-.12*bounce:.34-.44*turn+.25*nod,
      child?-.53+1.05*turn:.54-.09*turn,child?.075-.14*turn-.12*bounce:-.078+.11*turn)
    const blink=motion?(child?pulse(t,.78,.855,.96)+pulse(t,4.17,4.25,4.35)
      :pulse(t,1.18,1.26,1.38)+pulse(t,4.76,4.86,4.98)):0
    for(const {eye,iris,brow,s,rest} of grandpa?.eyes??[]) {
      eye.scale.y=1-.937*blink
      iris.position.x=.39-.05*gaze
      iris.position.y=-.34*(1-gaze)
      brow.position.y=rest+.46*turn+.54*response+(s<0?.38:0)
      brow.rotation.z=s*-.08*(1-blink)
    }
    // Aron's wave hand is free unless it holds the flag.
    const waving=child&&outro&&!(grasp&&grip)?pulse(t,4.1,4.57,5.49):0
    if(boy) {
      // The bounce and the wave open his smile into a grin. A blink swaps
      // the eyeballs for drawn lids. The irises turn inside the eyeballs.
      const g=Math.max(bounce,waving)
      boy.smile(g>.35?'grin':'smile')
      const yaw=.5*(-.47+.96*gaze), pitch=.04*(1-gaze), closed=blink>.5
      for(const {eye,iris,brow,lid,s,rest} of boy.eyes) {
        eye.visible=!closed
        lid.visible=closed
        eye.scale.y=1-.26*g
        eye.position.y=rest.eye.y+.12*g
        iris.rotation.set(-pitch,yaw,0)
        brow.position.y=rest.brow.y+.68*reach+.57*bounce+(s<0?.38:0)+.38*g
        brow.rotation.z=rest.tilt+s*(.02*(1-blink)+.04*g)
      }
    }
    for(const {s,shoulder,elbow,hand,finger,fingers} of arms) {
      // Replace the point through the staff, including the release before
      // the insert. Both arms are free for the rally cheer after the cut.
      const gesture=child && s>0 && !(grasp && grip)
      const point=gesture?reach:0
      const wave=gesture?waving:0
      const cheer=child&&(!outro||s<0)?(outro?1:.64)*bounce:0
      const invite=!child&&s>0?(.4*turn+.65*response):0
      shoulder.rotation.order='ZXY'
      shoulder.rotation.set(-.087+.071*wave-.27*invite,-.47*point,s*(.15+.24*cheer+.48*invite)+1.404*point+1.73*wave)
      elbow.rotation.set(-.25+.22*point+.13*wave-1.01*invite-1.24*cheer,0,s*(.034+.07*invite)+.133*point+1.08*wave)
      hand.rotation.set(0,0,.075*s+wave*(.21+.49*Math.sin((t-4.2)*18)))
      fingers.rotation.x=-.91-.37*point+.91*wave
      finger.rotation.x=-.85*(1-point-wave)
      if(radio && s<0) {
        radio.visible=!outro
        if(outro) {
          fingers.position.set(.87,-5.91,1.06)
          finger.position.set(-2.9,-5.78,.78)
          fingers.rotation.set(-.91,0,0)
          finger.rotation.set(-.85,0,0)
        } else {
          // Bring the receiver up to listen, then ease it down as the
          // starter steps in. Keep the antenna clear of the face.
          shoulder.rotation.set(-.29-.83*listen,.06,-.27+.14*listen)
          elbow.rotation.set(-.68-1.34*listen,0,-.09)
          // Curl the existing fingers around the right side of the casing.
          fingers.position.set(5.3,-4.9,-5.7)
          finger.position.set(5.3,-9.2,-5.7)
          fingers.rotation.set(0,-.38,-1.53,'YZX')
          finger.rotation.set(0,-.38,-1.53,'YZX')
        }
      }
    }
    grasp?.(grip)
  }
  function ground(height:(x:number,z:number)=>number) {
    // Sample the tangent once when the director places a mark. The sole
    // shadows follow the hill while the bodies stay upright.
    function sample(dx:number,dz:number) {
      const point=rig.localToWorld(new T.Vector3(dx,0,dz))
      return height(point.x,point.z)
    }
    const dx=sample(-.2,0)-sample(.2,0), dz=sample(0,-.2)-sample(0,.2)
    shadow.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(dx,.4,dz).normalize())
  }
  return {rig,pose,ground}
}

export function makeStoryActors(radio?:T.Group,id:SuitId='rake') {
  const root=new T.Group()
  root.name='Heim · parked family'
  root.visible=false
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  // Wrap the sun around the rounded faces, keep a warm bounce on cheeks and
  // clothing regardless of the valley sun angle, and add a cool rim that
  // separates both silhouettes from the meadow.
  material.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>',T.ShaderChunk.lights_lambert_pars_fragment.replace(
        'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
        'float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + 0.4 ) / 1.4 );'))
      .replace('#include <opaque_fragment>',`float facing = clamp( dot( normalize( normal ), normalize( vViewPosition ) ), 0.0, 1.0 );
outgoingLight = .8 * outgoingLight + diffuseColor.rgb * vec3( .30, .27, .25 ) + pow( 1.0 - facing, 3.0 ) * vec3( .22, .25, .30 );
#include <opaque_fragment>`)
  }
  const adult=actor(root,material,false,id,radio), boy=actor(root,material,true,id)
  function pose(time:number,outro:boolean,motion:boolean,listen=0,grip?:StoryGrip) {
    adult.pose(time,outro,motion,listen)
    boy.pose(time,outro,motion,0,grip)
  }
  function ground(height:(x:number,z:number)=>number) {
    adult.ground(height)
    boy.ground(height)
  }
  pose(0,false,true)
  return {root,joi:adult.rig,aron:boy.rig,pose,ground}
}
