import * as T from 'three'
import { ringUpload } from './ring-upload'
import { fieldSpray } from './field-spray'
import type { FieldContext } from './field'
import type { VehicleModel } from './types'
import { driftGateHalfWidth, type DriftRun } from './drift-run'
import type { DriftLine } from './drift-line'

// The flags, flexible posts, weighted bases, finish boards and dotted crossing
// lines use one batch. Retire each pair as it passes behind the driver's seat.
export function driftCourse(root:T.Group, line:DriftLine, run:DriftRun) {
  const positions:number[]=[], colors:number[]=[], indices:number[]=[]
  const ink=new T.Color(0x061523), hot=new T.Color(0xfe3c14), white=new T.Color(0xf3fbff)
  const lengths:number[]=[], fields:number[][]=[]
  const gates=[...run.gates,{at:run.venue.length,side:0}]
  for(const [i, gate] of gates.entries()) {
    const final=i===run.gates.length
    const tint:number[]=[]
    const span=final?8:driftGateHalfWidth
    const quad=(points:T.Vector3[], color:T.Color)=>{
      const a=positions.length/3
      for(const point of points) {
        positions.push(point.x,point.y,point.z)
        if(color===hot) tint.push(colors.length/3)
        colors.push(color.r,color.g,color.b)
      }
      indices.push(a,a+1,a+2,a,a+2,a+3)
    }
    for(const dir of [-1,1]) {
      const ground=line.at(gate.at,gate.side+span*dir)
      const p=(u:number,v:number,z=0)=>{
        const a=line.at(gate.at+z,gate.side+(span+u)*dir)
        a.y=ground.y+v
        return a
      }
      const face=(color:T.Color,x:number,y:number,w:number,h:number,z=0)=>
        quad([p(x,y,z),p(x+w,y,z),p(x+w,y+h,z),p(x,y+h,z)],color)
      // A wide, flexible foot sits low against the ground.
      face(ink,-.27,-.08,.54,.35)
      face(white,-.24,.13,.48,.054,-.014)
      face(ink,-.045,.25,.09,final?3.5:3.16)
      face(white,-.025,.27,.046,.47,-.012)
      if(final) {
        for(let row=0;row<10;row++) for(let col=0;col<4;col++)
          face((col+row)%2?ink:white,.042+col*.31,.65+row*.31,.31,.31)
      } else {
        // Inward-facing chevrons flag the gap even without colour perception.
        quad([p(0,.73),p(.93,1.06),p(.93,3.23),p(0,3.57)],hot)
        face(ink,.02,1.18,.72,1.6,-.01)
        for(const h of [1.67,2.31]) for(const sign of [-1,1]) {
          quad([p(.1,h,-.026),p(.55,h+.34*sign,-.026),p(.70,h+.34*sign,-.026),p(.34,h,-.026)],white)
        }
        face(white,.04,1.03,.35,.05,-.012)
      }
    }
    const steps=final?26:14
    for(let k=0;k<steps;++k) {
      const step=(2*span)/steps
      const left=gate.side-span+k*step,right=left+(final?1:.62)*step
      const point=(u:number,z:number)=>{
        const a=line.at(gate.at+z,u)
        a.y+=.026
        return a
      }
      for(let row=0;row<(final?2:1);++row) {
        const d=row*.59,w=final?.59:.23
        quad([point(left,d),point(right,d),point(right,d+w),point(left,d+w)],final?((k+row)%2?ink:white):hot)
      }
    }
    fields.push(tint)
    lengths.push(indices.length)
  }
  const geometry=new T.BufferGeometry()
  const colour=new T.Float32BufferAttribute(colors,3)
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',colour)
  geometry.setIndex(indices)
  const mesh=new T.Mesh(geometry,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}))
  mesh.name='Drift flags'
  root.add(mesh)
  const ice=new T.Color(0x53f8fd)
  let active=-1
  return ()=>{
    if(active===run.next) return
    active=run.next
    const start=lengths[active-1] ?? 0
    geometry.setDrawRange(start,indices.length-start)
    for(const index of fields[active]) colour.setXYZ(index,ice.r,ice.g,ice.b)
    colour.needsUpdate=true
  }
}

// Deposit a pair of tyre prints in road coordinates. The two wheels travel
// different distances through each swing, so each keeps its own previous edge.
export function driftWake(ctx:FieldContext,line:DriftLine,vehicle:VehicleModel,tractor:boolean) {
  const segments=240
  const geometry=new T.BufferGeometry()
  const vertices=new T.BufferAttribute(new Float32Array(segments*2*4*3),3).setUsage(T.DynamicDrawUsage)
  const times=new T.BufferAttribute(new Float32Array(segments*2*4*2),2).setUsage(T.DynamicDrawUsage)
  const uploadVertices=ringUpload(vertices,segments), uploadTimes=ringUpload(times,segments)
  const indices:number[]=[]
  for(let i=0;i<segments*8;i+=4) indices.push(i,i+1,i+2,i+1,i+3,i+2)
  geometry.setAttribute('position',vertices)
  geometry.setAttribute('trace',times)
  geometry.setIndex(indices)
  geometry.setDrawRange(0,0)
  const time={value:0}
  const marks=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{time},side:T.DoubleSide,forceSinglePass:true,transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec2 trace;
      varying float strength;
      varying float side;
      uniform float time;
      void main(){
        strength=abs(trace.y)*(1.-smoothstep(1.,4.,time-trace.x));
        side=sign(trace.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying float strength;
      varying float side;
      void main(){
        gl_FragColor=vec4(.085,.064,.041,strength*(1.-smoothstep(.54,1.,abs(side))));
      }`,
  }))
  marks.frustumCulled=false
  marks.name='Drift contact patches'
  ctx.root.add(marks)
  const sediment=line.beach ? (ctx.winter ? .29 : .66) : 0
  const rain=ctx.light==='rain'
    ? fieldSpray(ctx,{sediment})
    : undefined
  const plume=ctx.motion===false || ctx.light==='rain'?undefined:dryPlume(ctx,line,time)
  const tyre=vehicle.axles.rearTyre
  const x=tyre?.x ?? (tractor ? .87 : .81)
  const radius=tyre ? tyre.width*.5 : (tractor ? .32 : .145)
  let size=0,index=0,last=-1,lastLateral=0,resetHeld=false
  let previousTime=0,previousAlpha=0
  const wheel=new T.Vector3(),previous=Array.from({length:4},()=>new T.Vector3())
  return (run:DriftRun,reset=false)=>{
    const recovered=reset && !resetHeld
    resetHeld=reset
    if(recovered) last=-1
    // Water leaves each fitted tyre as it rolls. Do this before the
    // coarser spacing test for ground marks, including between slides.
    rain?.(run.elapsed-time.value,vehicle,run.speed,recovered,run.slip)
    time.value=run.elapsed
    const step=run.distance-last
    if(step<.33) return
    const continuous=last>=0 && step<3.6 && Math.abs(lastLateral-run.lateral)<2.8
    last=run.distance
    lastLateral=run.lateral
    const alpha=run.sliding?Math.min(.54,run.angle*.015):.015
    const cs=Math.cos(run.yaw),sn=Math.sin(run.yaw)
    const rear=vehicle.axles.rear
    for(let side=0;side<2;side++) {
      const sign=side*2-1
      for(let edge=0;edge<2;edge++) {
        const lateral=x*sign+radius*(edge*2-1)
        line.at(run.distance-rear*cs-lateral*sn,run.lateral-rear*sn+lateral*cs,wheel)
        wheel.y+=.024
        const prev=previous[side*2+edge]
        if(continuous && (alpha>.02 || previousAlpha>.02)) {
          const first=index*8+side*4+edge
          vertices.setXYZ(first,prev.x,prev.y,prev.z)
          vertices.setXYZ(first+2,wheel.x,wheel.y,wheel.z)
          times.setXY(first,previousTime,(edge*2-1)*previousAlpha)
          times.setXY(first+2,run.elapsed,(edge*2-1)*alpha)
        }
        prev.copy(wheel)
      }
      if(plume && run.sliding) {
        // Use the centre of the contact strip on both sides of the car.
        wheel.lerp(previous[side*2],.5)
        plume(run,wheel,sign,alpha,step)
      }
    }
    if(continuous && (alpha>.02 || previousAlpha>.02)) {
      index=(index+1)%segments
      size=Math.min(segments,size+1)
      geometry.setDrawRange(0,size*12)
      uploadVertices(index)
      uploadTimes(index)
    }
    previousTime=run.elapsed
    previousAlpha=alpha
  }
}

function dryPlume(ctx:FieldContext,line:DriftLine,time:{value:number}) {
  const count=128
  const dust=new T.InstancedBufferGeometry()
  dust.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
  dust.setIndex([0,1,2,0,2,3])
  const birth=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
  const gust=new T.InstancedBufferAttribute(new Float32Array(count*4),4).setUsage(T.DynamicDrawUsage)
  const uploadBirth=ringUpload(birth,count), uploadGust=ringUpload(gust,count)
  dust.setAttribute('birth',birth)
  dust.setAttribute('gust',gust)
  dust.instanceCount=0
  const tint=new T.Color(ctx.winter?0xe8edff:line.beach?0xf8dfb3:0xd2b495)
  if(ctx.light==='aurora') tint.multiplyScalar(.35)
  const plume=new T.Mesh(dust,new T.ShaderMaterial({
    uniforms:{time,tint:{value:tint}},transparent:true,depthWrite:false,
    vertexShader:`
      attribute vec4 birth, gust;
      varying vec2 offset;
      varying float presence;
      uniform float time;
      void main(){
        float t=clamp((time-birth.w)/1.18,0.,1.);
        vec3 p=birth.xyz+gust.xyz*(1.-exp(-t*4.));
        // Lift even the lower edge off the sand as each sheet blooms.
        // Otherwise a vertical billboard cuts a straight line into the beach.
        float radius=.26+2.55*sqrt(t);
        p.y+=radius*.54;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        eye.xy+=position.xy*vec2(radius,radius*.64);
        offset=position.xy;
        presence=gust.w*smoothstep(0.,.055,t)*(1.-t)*(1.-t);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform vec3 tint;
      varying vec2 offset;
      varying float presence;
      void main(){
        float edge=max(0.,1.-dot(offset,offset));
        gl_FragColor=vec4(tint,presence*edge*edge);
        #include <colorspace_fragment>
      }`,
  }))
  plume.frustumCulled=false
  plume.name='Drift slipstream'
  ctx.root.add(plume)
  let particles=0,tail=0
  return (run:DriftRun,wheel:T.Vector3,sign:number,alpha:number,step:number)=>{
    const theta=line.heading(run.distance)
    const spread=sign*(1.1+.65*Math.sin(3.88*tail))-.23*run.sideSpeed
    const drag=run.speed*.1
    birth.setXYZW(tail,wheel.x,wheel.y+.14,wheel.z,run.elapsed)
    gust.setXYZW(tail,Math.cos(theta)*spread+Math.sin(theta)*drag,
      .51+.46*Math.sin(tail*1.85),Math.sin(theta)*spread-Math.cos(theta)*drag,alpha*Math.min(1.1,step))
    tail=(tail+1)%count
    dust.instanceCount=particles=Math.min(count,particles+1)
    uploadBirth(tail)
    uploadGust(tail)
  }
}
