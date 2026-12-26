import * as T from 'three'
import { brekkaLane, descentDrives } from './descent-drives'
import type { FieldContext } from './field'
import { groundTrail } from './ground-trail'
import type { makeStoryVehicle } from './story-machinery'
import type { terrainFor } from './terrain-height'

type Field=Pick<FieldContext,'root'|'ground'|'light'|'winter'|'motion'>
type Land=Pick<ReturnType<typeof terrainFor>,'wet'|'roadEdge'|'inYard'|'stripOffset'>
const spacing=.36, reach=20, woodReach=8
const contacts=()=>Array.from({length:4},()=>new T.Vector3())

// Match the gravel drives painted separately from 624 on the terrain.
function onDrive(x:number,z:number) {
  for(const {bounds,points,halfWidth} of [...descentDrives,brekkaLane]) {
    if(x<bounds[0][0] || x>bounds[0][1] || z<bounds[1][0] || z>bounds[1][1])continue
    for(let i=1;i<points.length;i++) {
      const [ax,az]=points[i-1], [bx,bz]=points[i], dx=bx-ax,dz=bz-az
      const f=T.MathUtils.clamp(((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1),0,1)
      if(Math.hypot(x-ax-f*dx,z-az-f*dz)<=halfWidth+.36)return true
    }
  }
  return false
}

// stamp = cross-section, signed wheel travel, strength (negative for the
// narrow smooth cart tyres), birth. Filter the tractor lugs at low angles.
function snow(light:Field['light'],wood:boolean) {
  const [blue,rim]={
    day:[0x37578a,0xf7ffff], sunset:[0x63596a,0xffe7cb],
    rain:[0x3a526a,0xc2d2df], aurora:[0x0d1728,0x84a1c4],
  }[light]
  const material=new T.ShaderMaterial({
    transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
    uniforms:{
      age:{value:0},
      blue:{value:new T.Color(blue)},
      rim:{value:new T.Color(rim)}
    },
    vertexShader:`
      attribute vec4 stamp;
      varying vec4 impression;
      void main(){
        impression=stamp;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    // The narrow timber trailer leaves a broad smooth trough. Taper the
    // shoulders without the tractor's chevrons or a subpixel bright lip.
    fragmentShader:wood?`
      varying vec4 impression;
      uniform vec3 blue;
      uniform float age;
      void main(){
        float fade=1.-smoothstep(6.,${woodReach.toFixed(1)},age-impression.w);
        float d=abs(impression.x);
        float press=(.24+.04*smoothstep(.18,.58,d))*(1.-smoothstep(.41,.97,d));
        gl_FragColor=vec4(blue,fade*press*abs(impression.z));
        #include <colorspace_fragment>
      }`:`
      varying vec4 impression;
      uniform vec3 blue, rim;
      uniform float age;
      void main(){
        float travel=impression.y;
        float cart=step(0.,-impression.z);
        float old=age-impression.w;
        float fade=1.-smoothstep(12.,${reach.toFixed(1)},old);
        float x=impression.x;
        float rnd=.023*sin(travel*14.+x*2.)+.013*sin(travel*27.+x*3.);
        float d=abs(x+rnd);
        float sharp=1.-smoothstep(.042,.19,fwidth(travel));
        float body=1.-smoothstep(.48,.85,d);
        float cut=sin(travel*14.+3.7*d+.7*smoothstep(-.06,.06,x));
        float ridge=(1.-smoothstep(.035,.175,abs(d-.788)))*(.55+.39*x);
        float groove=(1.-smoothstep(.0,.22,abs(d-.55)));
        float press=body*(.17+.095*groove+.137*sharp*smoothstep(-.65,.28,cut)*(1.-cart));
        float glint=ridge*.46;
        gl_FragColor=vec4(mix(blue,rim,glint/max(.0001,press+glint)),
          fade*(glint+press)*abs(impression.z));
        #include <colorspace_fragment>
      }`
  })
  material.forceSinglePass=true
  return material
}

export function feedTracks(ctx:Field,land:Land,model:ReturnType<typeof makeStoryVehicle>) {
  return trailerTracks(ctx,land,model,false)
}

export function woodTracks(ctx:Field,land:Land,model:ReturnType<typeof makeStoryVehicle>) {
  return trailerTracks(ctx,land,model,true)
}

function trailerTracks(ctx:Field,land:Land,model:ReturnType<typeof makeStoryVehicle>,wood:boolean) {
  const rear=model.axles.rearTyre, axle=wood?model.woodAxle:model.feedAxle
  if(!ctx.winter || ctx.motion===false || !rear || !axle)return
  const lanes=wood?2:4, distance=wood?woodReach:reach
  const ring=groundTrail(ctx.root,wood?'Heim · timber tracks':'Heim · compacted snow',
    snow(ctx.light,wood),wood?24:61,lanes)
  const {mesh,pos,stamp}=ring
  const {age}=mesh.material.uniforms
  const phase=new Float64Array(4),delta=new Float64Array(4)
  const from=contacts(),now=contacts(),edge=new T.Vector3()
  const prevAxis=[new T.Vector3(),new T.Vector3()],axis=prevAxis.map(()=>new T.Vector3())
  const field=new T.Matrix4(),tractor=new T.Matrix4(),cart=new T.Matrix4()
  const width=[rear.width*.5+.065,axle.width*.5+.045]
  let ready=false,last=-Infinity,carry=0

  function snowy(x:number,z:number,y?:number) {
    return land.roadEdge(x,z)>.4 && land.stripOffset(x,z)>1 && !land.inYard(x,z) &&
      !onDrive(x,z) && !land.wet(x,z,y)
  }
  // A reversing cart can run back into its own groove. Retire the nearby
  // older sample instead of blending the same dark mark over itself.
  let direction=0,retraceUntil=0,refresh=false
  function retire(lane:number,x:number,z:number,birth:number) {
    for(let i=lane*2;i<pos.count;i+=4) {
      if(!stamp.getZ(i) || birth-stamp.getW(i)<spacing*1.5)continue
      const dx=(pos.getX(i)+pos.getX(i+1))*.5-x
      const dz=(pos.getZ(i)+pos.getZ(i+1))*.5-z
      if(dx*dx+dz*dz>.22*.22)continue
      stamp.setZ(i,0)
      stamp.setZ(i+1,0)
      refresh=true
    }
  }
  function place(t:number,birth:number,cargo:number) {
    for(let i=0;i<lanes;i++) {
      const a=from[i],b=now[i],v=ring.start+i*2,j=wood?1:i>>1
      const x=a.x+t*(b.x-a.x),z=a.z+t*(b.z-a.z)
      edge.lerpVectors(prevAxis[j],axis[j],t).multiplyScalar(width[j])
      let amount=snowy(x,z)?(wood?-(.72+.14*cargo):j?-.64:1):0
      for(let k=0;k<2;k++) {
        const offset=k*2-1
        const u=x+offset*edge.x,w=z+offset*edge.z
        const y=ctx.ground(u,w)
        if(amount && !snowy(u,w,y))amount=0
        pos.setXYZ(v+k,u,y+.012,w)
      }
      const grade=Math.abs(pos.getY(v)-pos.getY(v+1))/(2*width[j])
      amount*=1-T.MathUtils.smoothstep(grade,.32,.57)
      if(amount && wood && birth<retraceUntil)retire(i,x,z,birth)
      const tread=phase[i]+delta[i]*t,side=i%2?1:-1
      stamp.setXYZW(v,-side,tread,amount,birth)
      stamp.setXYZW(v+1,side,tread,amount,birth)
    }
    if(ring.commit())last=birth
  }

  return (dt:number,speed:number,reset=false,cargo=0)=>{
    if(ready && !reset && dt===0)return
    // Invert the field transform once. The cart pivots in both yaw and
    // pitch, so its tracks cannot be a fixed offset from the tractor.
    axle.pivot.updateWorldMatrix(true,false)
    field.copy(ctx.root.matrixWorld).invert()
    if(!wood)tractor.multiplyMatrices(field,model.root.matrixWorld)
    cart.multiplyMatrices(field,axle.pivot.matrixWorld)
    for(let i=0;i<2;i++) {
      const side=2*i-1
      if(!wood)now[i].set(side*rear.x,0,model.axles.rear).applyMatrix4(tractor)
      now[wood?i:i+2].set(side*axle.x,-axle.radius,0).applyMatrix4(cart)
    }
    if(!wood)axis[0].setFromMatrixColumn(tractor,0)
    axis[1].setFromMatrixColumn(cart,0)
    // The outer wheel controls sampling. Each tyre keeps its own pattern
    // through tight turns and unwinds the same pattern when reversing.
    let travel=0
    for(let i=0;i<lanes;i++) {
      const step=Math.hypot(now[i].x-from[i].x,now[i].z-from[i].z)
      travel=Math.max(travel,step)
      delta[i]=Math.sign(speed)*step
    }
    const elapsed=wood?travel:Math.max(travel,dt*2.4)
    if(!ready || reset || travel>Math.abs(speed)*Math.min(dt,.1)*2+.62) {
      ready=true
      ring.clear()
      age.value=carry=0
      last=-Infinity
      delta.fill(0)
      phase.fill(0)
      direction=Math.sign(speed)
      retraceUntil=0
      refresh=false
      place(1,0,cargo)
    } else {
      if(wood && speed) {
        if(direction*speed<0)retraceUntil=age.value+distance
        direction=Math.sign(speed)
      }
      age.value+=elapsed
      const count=Math.floor((carry+travel)/spacing)
      for(let i=1;i<=count;i++) {
        const t=(spacing*i-carry)/travel
        place(t,age.value-elapsed*(1-t),cargo)
      }
      carry+=travel-count*spacing
      if(count && age.value-last<distance) {
        ring.upload(refresh)
        refresh=false
      }
      for(let i=0;i<lanes;i++)phase[i]+=delta[i]
    }
    mesh.visible=age.value-last<distance
    for(let i=0;i<lanes;i++)from[i].copy(now[i])
    for(let i=0;i<2;i++)prevAxis[i].copy(axis[i])
  }
}
