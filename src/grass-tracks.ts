import * as T from 'three'
import type { FieldContext } from './field'
import { groundTrail } from './ground-trail'
import type { terrainFor } from './terrain-height'
import type { VehicleModel } from './types'

type Land=Pick<ReturnType<typeof terrainFor>,'nearbyRoad'|'nearbyRiver'|'stripOffset'|'inYard'|'wet'|'shoreline'>
type Field=Pick<FieldContext,'root'|'ground'|'winter'|'light'|'motion'>
const profiles=61, spacing=.45, reach=(profiles-1)*spacing
const smooth=T.MathUtils.smoothstep

function pressedGrass(light:Field['light']) {
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    uniforms:{
      distanceNow:{value:0},seconds:{value:0},
      straw:{value:new T.Color({day:0x9aa95c,sunset:0xa08546,rain:0x7c8d5e,aurora:0x4d6961}[light])}
    },
    vertexShader:`
      attribute vec4 stamp;
      varying vec4 mark;
      void main(){
        mark=stamp;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform vec3 straw;
      uniform float distanceNow, seconds;
      varying vec4 mark;
      void main(){
        // The lowered blades catch light along one edge. Irregular tufts
        // break up the other. Filter out fine fibres at grazing angles.
        float age=seconds-mark.w;
        float old=distanceNow-mark.y;
        float fade=(1.-smoothstep(3.,9.,age))*(1.-smoothstep(16.,${reach.toFixed(1)},old));
        float grain=sin(mark.y*5.67+mark.x*2.1)*sin(mark.y*10.4-mark.x*4.8);
        float fine=1.-smoothstep(.03,.21,fwidth(mark.y));
        float blades=grain+.46*fine*sin(41.*mark.y+19.*mark.x);
        float x=mark.x+.104*blades;
        float band=1.-smoothstep(.29,.96,abs(x));
        float sheen=1.-smoothstep(.035,.32,abs(x-.43));
        float shade=band*(.26+.069*blades);
        // A laid leaf is a little paler than a standing one. It is no line of light.
        float glint=sheen*(.085+.05*grain);
        gl_FragColor=vec4(mix(straw*vec3(.034,.053,.024),straw,glint/max(.001,glint+shade)),
          (glint+shade)*mark.z*fade);
        #include <colorspace_fragment>
      }`
  })
  mat.forceSinglePass=true
  return mat
}

// Follow the fitted rear axle, including pitch and roll.
function axle() {
  return {x:0,z:0,rx:0,rz:0}
}
type Axle=ReturnType<typeof axle>
function read(model:VehicleModel,p:Axle) {
  model.root.updateMatrix()
  const m=model.root.matrix.elements, rear=model.axles.rear
  p.x=m[12]+m[8]*rear
  p.z=m[14]+m[10]*rear
  p.rx=m[0]
  p.rz=m[2]
}

export function grassTracks(ctx:Field,land:Land) {
  if(ctx.winter || ctx.motion===false)return
  const ring=groundTrail(ctx.root,'Grass · tyre paths',pressedGrass(ctx.light),profiles,2)
  const {mesh,pos,stamp}=ring
  const {distanceNow,seconds}=mesh.material.uniforms
  const car=axle(),from=axle()
  let driver:VehicleModel|undefined
  let carry=0,last=-Infinity,lastTime=-Infinity

  function cover(cx:number,cz:number) {
    const road=land.nearbyRoad(cx,cz)
    if(road<=5.4 || land.inYard(cx,cz))return 0
    const strip=land.stripOffset(cx,cz), inland=cz-land.shoreline(cx)
    if(strip<2 || inland<76 || land.wet(cx,cz))return 0
    return smooth(road,5.4,7.8)*smooth(strip,2,5)*smooth(inland,76,93)*
      smooth(land.nearbyRiver(cx,cz),10,16)
  }

  function wheels(start:number,a:Axle,b:Axle,t:number,tyre:{x:number,width:number}) {
    const px=a.x+(b.x-a.x)*t,pz=a.z+(b.z-a.z)*t
    const rightX=a.rx+(b.rx-a.rx)*t, rightZ=a.rz+(b.rz-a.rz)*t
    const half=tyre.width*.76
    for(let side=0;side<2;side++) {
      const offset=(side*2-1)*tyre.x, v=start+side*2
      const cx=px+offset*rightX, cz=pz+offset*rightZ
      // Keep the fixed two-strip ring but do not double the opacity of
      // a single rear contact when the motorcycle crosses a meadow.
      let amount=side && !tyre.x ? 0 : cover(cx,cz)
      if(amount) {
        for(let i=0;i<2;i++) {
          const edge=(2*i-1)*half, a=cx+edge*rightX, b=cz+edge*rightZ
          const y=ctx.ground(a,b)
          if(land.wet(a,b,y))amount=0
          pos.setXYZ(v+i,a,y+.012,b)
        }
        const elevation=pos.getY(v)
        const grade=Math.abs(elevation-pos.getY(v+1))/(2*half)
        amount*=smooth(elevation,3.8,8)*(1-smooth(elevation,109,156))*(1-smooth(grade,.28,.55))
      }
      stamp.setXYZW(v,-1,distanceNow.value,amount,seconds.value)
      stamp.setXYZW(v+1,1,distanceNow.value,amount,seconds.value)
    }
  }

  function sample(t:number,model:VehicleModel) {
    wheels(ring.start,from,car,t,model.axles.rearTyre!)
    if(ring.commit()) {
      last=distanceNow.value
      lastTime=seconds.value
    }
  }

  return (dt:number,model:VehicleModel,speed:number,reset=false)=>{
    if(!model.axles.rearTyre) {
      ring.clear()
      driver=undefined
      return
    }
    read(model,car)
    const travel=Math.hypot(car.x-from.x,car.z-from.z)
    seconds.value+=dt
    if(reset || driver!==model || travel>Math.abs(speed)*Math.min(.1,dt)+.55) {
      ring.clear()
      driver=model
      distanceNow.value=seconds.value=carry=0
      last=lastTime=-Infinity
      sample(1,model)
    } else if(travel>0) {
      const steps=Math.floor((carry+travel)/spacing)
      for(let i=1;i<=steps;i++) {
        distanceNow.value+=spacing
        sample((i*spacing-carry)/travel,model)
      }
      carry+=travel-steps*spacing
      if(steps && distanceNow.value-last<reach)ring.upload()
    }
    mesh.visible=distanceNow.value-last<reach && seconds.value-lastTime<9
    Object.assign(from,car)
  }
}
