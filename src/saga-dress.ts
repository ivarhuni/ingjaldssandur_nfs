import * as T from 'three'
import { Parts, dark, steel, red, tau, type Point } from './story-machinery-parts'
import { dressStage, lampOrder, sagaCar, type DressStage } from './saga-car'
import { lampRails } from './saga-lamps'
import { auroraRibbon } from './saga-aurora'
import type { SagaMission } from './saga-chapters'
import type { Car, Vehicle, VehicleModel } from './types'

const gold=0xffb937,orange=0xff7719,ice=0xfff5c4,teal=0x53ffdf
const sides=[-1,1] as const

// Sill steps, two recovery eyes and the pair of rails on top of the
// original gutters. The uprights leave room for the driver's own wing.
function trailKit(parts:Parts,stage:DressStage) {
  const metal=stage>=3?gold:steel
  parts.box(dark,[1.19,.105,.15],[0,.24,2.108],.038)
  for(const s of sides) {
    const x=s*.547
    parts.pipe(metal,.026,[[x,1.373,-.029],[x,1.508,.068],[x,1.523,.57],[x,1.51,1.115],[x,1.422,1.273]])
    parts.bar(metal,.03,[x,1.429,.61],[x,1.526,.61])
    parts.pipe(metal,.033,[[s*.84,.175,-.85],[s*.981,.149,-.732],[s*.981,.149,.794],[s*.84,.175,.9]])
    parts.add(red,new T.TorusGeometry(.055,.016,6,18).rotateX(-.34).translate(s*.465,.22,2.206))
    parts.box(metal,[.118,.055,.048],[s*.465,.267,2.173],.01)
    // The stripe sweeps upwards at the rear arch. Leave the race number
    // and the lettered door intact whichever livery is underneath.
    for(let i=0;i<(stage>=2?2:1);i++) {
      const y=.421+i*.034
      parts.profile(i?gold:orange,.025,s*.929,[[-.109,y],[.43,y+.022],[.814,y+.095],
        [.791,y+.128],[.43,y+.044],[-.109,y+.009]],0)
    }
  }
}

function rallyKit(parts:Parts,lit:Parts,stage:DressStage) {
  const metal=stage>=3?gold:steel
  parts.box(dark,[1.16,.072,.17],[0,1.509,.077],.025)
  for(const x of [-.39,-.13,.13,.39]) {
    parts.bar(dark,.11,[x,1.621,.134],[x,1.621,-.038],18,.124)
    parts.bar(metal,.125,[x,1.621,-.037],[x,1.621,-.064],18)
    lit.bar(ice,.103,[x,1.621,-.065],[x,1.621,-.08],18,.094)
    parts.bar(dark,.011,[x-.091,1.621,-.086],[x+.091,1.621,-.086],6)
  }
  for(const s of sides) {
    const x=s*.42
    parts.pipe(dark,.038,[[x,.235,-2.08],[x,.229,-2.288],[x,.622,-2.288],[x,.651,-2.161]])
    parts.bar(metal,.024,[x,.301,-2.288],[s*.759,.435,-1.99])
    parts.box(metal,[.052,.057,.14],[x,.387,-2.278],.008)
  }
  parts.bar(metal,.029,[-.425,.364,-2.3],[.425,.364,-2.3])
  parts.box(dark,[.45,.085,.128],[0,.288,-2.256],.017)
  parts.bar(steel,.033,[-.178,.283,-2.327],[.178,.283,-2.327])
}

// A bent gold circlet, not a billboard. The jewel is a second, smaller
// star from the grille. The light in the five tips is visible from behind.
function crown(parts:Parts,lit:Parts,lift:number) {
  const peaks:Point[]=[[-.47,1.941,1.252],[-.231,1.984,1.197],[0,2.056,1.17],[.231,1.984,1.197],[.47,1.941,1.252]]
  for(const peak of peaks)peak[1]+=lift
  const band:Point[]=[[-.405,1.756+lift,1.266]]
  const points:Point[]=[]
  peaks.forEach((p,i)=>{
    if(i)points.push([(p[0]+peaks[i-1][0])*.5,1.825+lift,1.258])
    points.push(p)
    lit.oval(i===2?teal:ice,[.037,.037,.037],p)
    band.push([p[0]*.861,1.76+lift,p[2]+.05])
  })
  points.unshift(band[0])
  points.push(band.at(-1)!)
  for(let i=1;i<points.length;i++)parts.bar(gold,.024,points[i-1],points[i])
  parts.pipe(gold,.032,band.slice(1))
  parts.box(gold,[.92,.049,.091],[0,1.737+lift,1.26],.016)
  for(const [r,y,z] of [[.118,.558,-2.279],[.074,1.866+lift,1.262]]) {
    const star=Array.from({length:10},(_,i)=>{
      const a=tau*i/10,d=r*(i%2?.47:1)
      return new T.Vector2(Math.sin(a)*d,Math.cos(a)*d)
    })
    const shape=new T.Shape(star)
    parts.add(gold,new T.ExtrudeGeometry(shape,{depth:.026,bevelSegments:1,bevelSize:.009,bevelThickness:.006}).translate(0,y,z))
    lit.add(ice,new T.ShapeGeometry(shape).scale(.81,.81,1).translate(0,y,z+(z<0?-.008:.034)))
  }
}

// The wash stays parallel to the tyre shadows while the sprung body leans.
function aurora(model:VehicleModel) {
  const plane=new T.PlaneGeometry(3.65,5.1)
  const material=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false,
    uniforms:{time:{value:0},power:{value:0}},
    vertexShader:`
      varying vec2 at;
      void main(){
        at=uv*2.-1.;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      uniform float time,power;
      varying vec2 at;
      void main(){
        float x=abs(at.x),y=abs(at.y);
        float edge=length(vec2(pow(x*1.85,3.),pow(y*1.25,3.)));
        float pool=exp(-3.1*pow(abs(edge-.93),1.4))*(1.-smoothstep(.8,1.,y));
        float mixAt=.5+.5*sin(4.2*at.y+2.1*time);
        vec3 hue=mix(vec3(.05,.89,.79),vec3(.6,.14,1.),mixAt);
        gl_FragColor=vec4(hue,power*pool*.36);
        #include <colorspace_fragment>
      }
    `
  })
  const wash=new T.Mesh(plane,material)
  wash.name='Sögubíllinn · aurora on the road'
  wash.rotation.x=-Math.PI/2
  wash.position.y=.027
  wash.renderOrder=-1
  model.root.add(wash)
  // Attach to the steering hubs: a ring should never skate over a tyre
  // in a turn. Steering, suspension and even the rim finish are untouched.
  const {front,rear,radius}=model.axles
  const rings:T.Mesh[]=[]
  const hoop=new T.TorusGeometry(radius*.718,.009,5,44).rotateY(Math.PI/2)
  const polar=new T.Color(teal),glass=new T.MeshBasicMaterial({color:ice,toneMapped:false})
  for(const hub of model.root.children)if(hub instanceof T.Group && hub.position.y===radius &&
    (hub.position.z===front || hub.position.z===rear)) {
    const ring=new T.Mesh(hoop,glass)
    ring.name='Sögubíllinn · rim light'
    ring.position.x=Math.sign(hub.position.x)*.952-hub.position.x
    hub.add(ring)
    rings.push(ring)
  }
  return (seconds:number,power:number)=>{
    wash.visible=power>0
    for(const ring of rings)ring.visible=wash.visible
    glass.color.setHex(ice).lerp(polar,.5+.5*Math.sin(seconds*2)).multiplyScalar(power)
    material.uniforms.power.value=power
    material.uniforms.time.value=seconds
  }
}

function fit(model:VehicleModel,stage:DressStage,order:readonly SagaMission[]) {
  const root=new T.Group()
  root.name='Sögubíllinn · '+stage
  model.lamps.frame.add(root)
  const trim=new Parts(),lit=new Parts()
  // Clear both blades of a raised wing, whatever the driver's tune. The
  // body is already batched in the same sprung coordinates as the rails.
  let lift=0
  for(const part of model.lamps.frame.children)if(part instanceof T.Mesh && !part.material.transparent) {
    const g=part.geometry
    if(!g.boundingBox)g.computeBoundingBox()
    if(g.boundingBox.max.y>1.7)lift=.188
  }
  const {anchors,uniforms}=lampRails(root,trim,order,stage>=3,lift)
  if(stage>=1)trailKit(trim,stage)
  if(stage>=2)rallyKit(trim,lit,stage)
  if(stage===4)crown(trim,lit,lift)
  trim.finish(root,'Sögubíllinn · fittings',new T.MeshStandardMaterial({vertexColors:true,metalness:.47,roughness:.3}))
  const lights=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false})
  if(stage>=2)lit.finish(root,'Sögubíllinn · rally pod and jewels',lights)
  const ground=stage>=3?aurora(model):undefined
  const ribbon=stage===4?auroraRibbon(model.root):undefined
  function frame(seconds:number,power=1,count=stage*6) {
    root.visible=count>0
    uniforms.time.value=seconds
    uniforms.power.value=power
    uniforms.count.value=count
    lights.color.setScalar(power)
    ground?.(seconds,root.visible?power:0)
    ribbon?.(seconds,root.visible?power:0,model.lamps.boosting)
  }
  frame(0)
  return {root,anchors,frame}
}

/** A cinematic CX-30. The 24 anchors are local to model.lamps.frame.
    Scrub the scene clock, power, or number of lamps without earning a job. */
export function stageDress(model:VehicleModel,stage:DressStage) {
  return fit(model,stage,lampOrder)
}

/** Local family cars only. Reserve the next socket before entering a job
    so the last pickup wakes its light on the live car, without rebuilding
    a mesh or loading a shader during the shot. */
export function dressSagaCar(car:Car,model:Vehicle,pending?:SagaMission) {
  if(car.id!=='cx30'||!('axles' in model))return
  const done=sagaCar.lamps
  const ids=pending&&!done.includes(pending)?[...done,pending]:[...done]
  if(!ids.length)return
  const order=[...ids,...lampOrder.filter(id=>!ids.includes(id))]
  const final=dressStage(ids.length)
  const before=done.length && final!==sagaCar.stage?fit(model as VehicleModel,sagaCar.stage,order):undefined
  const rig=fit(model as VehicleModel,final,order)
  model.root.userData.sagaLamps=true
  const update=model.update
  let seconds=0,lit=done.length
  function tick(dt:number) {
    if(lit!==done.length) {lit=done.length;seconds=0}
    seconds+=dt
    const waiting=lit<ids.length && !!before
    before?.frame(seconds,1,waiting?lit:0)
    rig.frame(seconds,1,waiting?0:lit)
  }
  tick(0)
  model.update=(...args)=>{update(...args);tick(args[0])}
  return rig
}
