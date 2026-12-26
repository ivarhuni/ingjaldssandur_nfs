import * as T from 'three'
import { cars, makeTune } from './cars'
import type { Badge, Cam, MuteId } from './cutscene'
import { myrkrid } from './cutscenes/myrkrid'
import { Glows, neonSign, pictures } from './cutscenes/night-lights'
import type { FieldContext } from './field'
import { allNeon, hallWave, neon, neonColor, stormBlackout, waveStep, type NeonPlace } from './neon-save'
import { Parts } from './story-machinery-parts'
import type { Car } from './types'
import { makeVehicle } from './vehicle'

// The front steals the light. Leave enough cold skylight to read the wood
// of the barn, then let the first torch and the hot lamps do the rest.
/** How far into the film of the storm somebody watched, in seconds: Bettý's first call is in it, and the
 * plough does not call it once more. A skip jumps to the last frame without any time passing. */
export const stormFilm={watched:0,calledAt:11.6}

export function stormExposure(ctx:FieldContext) {
  const lights:{light:T.Light,hue:T.Color,initial:number}[]=[]
  // The farm kit batches the lit panes apart from the dark building.
  // Keep the batches intact. Restore their visibility on every exit.
  const lamps:{mesh:T.Object3D,visible:boolean}[]=[]
  ctx.root.parent?.traverse(light=>{
    if(light.name==='Farms · pane'||light.name==='Farms · archLight'||light.name==='Farms · halo')
      lamps.push({mesh:light,visible:light.visible})
    if(light instanceof T.DirectionalLight||light instanceof T.HemisphereLight)
      lights.push({light,hue:light.color.clone(),initial:light.intensity})
  })
  const sky=ctx.root.parent instanceof T.Scene?ctx.root.parent:undefined
  const initial=sky?.environmentIntensity??1
  const cold=new T.Color(0x82afff)
  return (darkness:number,blackout=false)=>{
    for(const {mesh,visible} of lamps)mesh.visible=visible&&!blackout
    for(const {light,hue,initial} of lights){
      light.color.copy(hue).lerp(cold,darkness*.78)
      light.intensity=initial*(1-.85*darkness)
    }
    if(sky)sky.environmentIntensity=initial*(1-.89*darkness)
  }
}

// Return to the very same lens, tilt and ground marks as Myrkrið.
export const high:Cam=myrkrid.shots[1].cam
export const orders:Badge[]=[
  {t:36.2,who:'gummi',tool:'heli'}, {t:36.9,who:'gudni',tool:'digger'},
  {t:37.6,who:'gauja',tool:'torch'}, {t:38.3,who:'aron',tool:'blade'},
]
interface Answer {id:Car['id'],at:number,who?:MuteId,pitch?:number,slot:number}
export const convoy:readonly Answer[]=[
  {id:'lancer',at:30,who:'logi',slot:0}, {id:'massey-rally',at:30.75,pitch:.62,slot:1},
  {id:'massey',at:31.5,pitch:.5,slot:-1}, {id:'massey-rod',at:32.25,pitch:.73,slot:2},
  {id:'volvo',at:33,who:'siggi',slot:-2}, {id:'cx3',at:33.72,who:'halla',slot:3},
  {id:'motorbike',at:34.56,who:'kristjanG',slot:-3}, {id:'corolla',at:35.21,pitch:1.18,slot:4},
]
const smooth=T.MathUtils.smoothstep
// Each answer casts a growing pool on the snow. The cars themselves are
// stationary. The central pair burn hottest just before the next horn.
export function answers(ctx:FieldContext,parent:T.Group) {
  const lamps=new Glows(40,'Brekka · átta svör')
  parent.add(lamps.mesh)
  const curtain=new T.Mesh(new T.PlaneGeometry(98,51),new T.ShaderMaterial({
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v;
      void main(){
        float h=v.y+.035*sin(v.x*34.)+.017*sin(v.x*85.);
        vec3 c=mix(vec3(.103,.189,.294),vec3(.019,.038,.093),smoothstep(.18,.69,h));
        if(h<.225)c*=.51;
        gl_FragColor=vec4(c,1.);
      }`,
  }))
  curtain.position.set(0,14,-25.3)
  parent.add(curtain)
  const grid=convoy.map(({id,at,slot},i)=>{
    const spec=cars.find(c=>c.id===id)!,car=makeVehicle(spec,makeTune(spec))
    ctx.prepareVehicle?.(car)
    const x=slot*2.72-.86,z=-20.6+Math.abs(slot)*.55,yaw=-x*.019
    car.root.position.set(x,.012,z)
    car.root.rotation.y=Math.PI+yaw
    parent.add(car.root)
    const [halfWidth,height,front]=car.lamps.front
    const tint=i%3===0?0xffd190:i%3===1?0xadf4ff:0xffefd3
    const row:number[]=[]
    for(const side of [-1,1]){
      const dx=side*(id==='motorbike'?.18:halfWidth*.82)
      const cz=-front+.11
      row.push(lamps.add(tint,.83,.024,x+dx+Math.sin(yaw)*cz,height,z+cz))
      row.push(lamps.add(tint,2.13,.046,x+dx,height,z+cz+.2,0,0))
    }
    const beam=new T.Mesh(new T.PlaneGeometry(3.8,14),new T.ShaderMaterial({
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{colour:{value:new T.Color(tint)},power:{value:0}},
      vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`uniform float power;uniform vec3 colour;varying vec2 v;
        void main(){float d=abs(v.x-.5);float a=(1.-smoothstep(.0,.46-.23*v.y,d))*sin(v.y*3.14159);
        gl_FragColor=vec4(colour,power*a*.66);}`,
    }))
    beam.rotation.order='YXZ'
    beam.rotation.set(-Math.PI/2,yaw,0)
    beam.position.set(x+Math.sin(yaw)*8,.032,z+8)
    parent.add(beam)
    return (t:number)=>{
      const appointed=orders[[1,0,1,1,2,2,2,2][i]].t
      const burst=(when:number)=>smooth(t,when,when+.055)*(1-smooth(t,when+.19,when+.53))
      const power=.64*smooth(t,at,at+.12)+.79*burst(at)+.8*burst(appointed)
      car.root.visible=t>=at-.026
      for(const j of row)lamps.dim(j,power)
      beam.material.uniforms.power.value=power
      car.update(0,0,0,false,false,false)
      car.lamps.emission.y=power
    }
  })
  return (t:number)=>grid.forEach(f=>f(t))
}

// The signs occupy the near, middle and far ridges of the same high shot.
// Reading back from the pass tells the story in reverse on the second visit.
const relays:readonly [NeonPlace,keyof typeof pictures,number,number][]=[
  ['hall','roof',-702,-764],['bales','bale',-673,-785],['brekka','roof',-709,-800],
  ['hraun','flake',-637,-828],['alfadalur','door',-741,-813],['astun','wrench',-716,-846],
  ['airstrip','chevrons',-632,-895],['saebol','wave',-757,-883],['gudnabud','beacon',-688,-920],
]
export function relayTime(id:NeonPlace,restore:boolean) {
  const order=(restore?hallWave:stormBlackout).filter(p=>p!=='bridge'&&p!=='gudnabud').findIndex(p=>id===p)
  if(id==='gudnabud')return restore?15.9:Infinity
  return (restore?13:8)+waveStep*order
}
export function valleyLights(ctx:FieldContext,root:T.Group,restore:boolean) {
  const glow=new Glows(22),group=new T.Group()
  group.add(glow.mesh)
  root.add(group)
  const states=allNeon('off')
  const summit=new T.Vector3(),houses=new Parts()
  const marks=relays.map(([id,symbol,x,z],i)=>{
    const colour=neonColor(id),lamp=neonSign(pictures[symbol],colour,.044)
    const h=ctx.ground(x,z),y=h+(i<2?7:9),r=id==='gudnabud'?6.6:i<2?2.66:4.25
    if(i>0){
      const width=5.1+(i%3)*2.7
      houses.box(i%2?0xada891:0x9da3ad,[width,4,6.4],[x,h+1.64,z])
      for(const side of [-1,1]){
        houses.box(0x879fb3,[width+.54,.28,3.91],[x,h+4.34,z+side*1.68],.04,side*.45)
        houses.box(0x26334b,[width*.23,1.11,.22],[x+side*width*.26,h+2.17,z+3.2])
      }
      houses.bar(0x4a5b6b,.12,[x,h+4,z],[x,y,z])
    }
    lamp.root.position.set(x,y,z)
    if(id==='gudnabud')summit.copy(lamp.root.position)
    lamp.root.scale.setScalar(r)
    lamp.root.rotation.x=-.31
    group.add(lamp.root)
    const halo=glow.add(colour,3.62*r,.047,x,y,z,0,0)
    const reflection=glow.add(colour,4.15*r,.053,x,ctx.ground(x,z)+.54,z+1,0,0)
    return (t:number)=>{
      const edge=t-relayTime(id,restore)
      const on=restore?edge>=0:id!=='gudnabud'&&edge<0
      const level=on?.85+.37*Math.exp(-Math.abs(edge)*11):0
      states[id]=on?'on':'off'
      lamp.level=level
      glow.dim(halo,level*(id==='gudnabud'?.96:.59))
      glow.dim(reflection,level*.35)
    }
  })
  houses.finish(group,'Ljósin · bæir')
  // Amber scattering fades along the sweep into the snow.
  const cone=new T.ConeGeometry(6,63,16,7,true).translate(0,-31.5,0).rotateZ(Math.PI/2)
  const point=cone.getAttribute('position'),fade=new T.BufferAttribute(new Float32Array(point.count*4),4)
  for(let i=0;i<point.count;i++)fade.setXYZW(i,1,1,1,1-T.MathUtils.smoothstep(point.getX(i),2,63))
  cone.setAttribute('color',fade)
  const beam=new T.Mesh(cone,new T.MeshBasicMaterial({color:0xff8e19,vertexColors:true,
    transparent:true,opacity:.41,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide}))
  beam.position.copy(summit)
  group.add(beam)
  return (t:number)=>{
    group.visible=restore?t>=13&&t<17:t<4.5||t>=8&&t<13
    beam.visible=restore&&t>=15.9
    beam.rotation.y=-.98+(t-15.9)*Math.PI/2
    marks.forEach(f=>f(t))
    neon.show(states)
  }
}

// Camera-relative volume. Repeatable world-space paths prevent flakes from
// travelling with the camera or blinking out when the cut is replayed.
export function spindrift(root:T.Group,count=860) {
  const geo=new T.BufferGeometry(),pos=new T.BufferAttribute(new Float32Array(count*3),3)
  geo.setAttribute('position',pos)
  const material=new T.PointsMaterial({color:0xe0f4ff,size:.036,opacity:.8,transparent:true,depthWrite:false})
  const cloud=new T.Points(geo,material)
  cloud.frustumCulled=false
  cloud.name='Skafrenningur'
  root.add(cloud)
  const wrap=(v:number,centre:number,d:number)=>v-d*Math.floor((v-centre)/d+.5)
  return (eye:T.Vector3,t:number,wind:number)=>{
    cloud.visible=wind>0
    if(!cloud.visible)return
    material.opacity=Math.min(.89,.75*wind)
    for(let i=0;i<count;i++){
      const gust=.43*Math.sin(t*2.1+i*4.335)
      pos.setXYZ(i,wrap(i*17.37+t*wind*1.6+gust,eye.x,22),wrap(i*3.627-t*(1.34+(i%13)*.07),eye.y,12),
        wrap(i*1.6385+t*.36+gust*.34,eye.z,22))
    }
    pos.needsUpdate=true
  }
}
