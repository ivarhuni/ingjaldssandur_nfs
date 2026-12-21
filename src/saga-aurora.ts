import * as T from 'three'

// Save the exhaust's path in the car's parent frame, one sample per 40 cm.
// The two curtains still trace the bend when the car turns or crests a rise.
// No particles or engine state survive a teleport, rewind or a new scene.
const reach=12,step=.4,slots=1+reach/step
export function auroraRibbon(car:T.Group) {
  const history=Array.from({length:slots},()=>({p:new T.Vector3(),q:new T.Quaternion(),stamp:0}))
  const position=new T.BufferAttribute(new Float32Array(slots*4*3),3).setUsage(T.DynamicDrawUsage)
  const uv=new T.BufferAttribute(new Float32Array(slots*4*2),2).setUsage(T.DynamicDrawUsage)
  const geometry=new T.BufferGeometry(),indices:number[]=[]
  for(let i=0;i<slots-1;i++)for(const j of [4*i,4*i+2])indices.push(j,j+1,j+4,j+1,j+5,j+4)
  geometry.setIndex(indices)
  geometry.setAttribute('position',position)
  geometry.setAttribute('uv',uv)
  const time={value:0},strength={value:0}
  const material=new T.ShaderMaterial({
    uniforms:{time,strength},transparent:true,side:T.DoubleSide,depthWrite:false,toneMapped:false,
    blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 trail;
      void main(){
        trail=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 trail;
      uniform float time,strength;
      void main(){
        float d=trail.x,t=trail.y;
        float wind=sin(23.*d-6.*time);
        float r=t-.43-.14*wind;
        float edge=exp(-55.*r*r)+.45*exp(-230.*(r-.19)*(r-.19));
        float veil=sin(3.14159*t)*.4;
        float band=.5+.5*sin(11.*d+6.*t-4.2*time);
        vec3 c=mix(vec3(.26,.03,1.),vec3(.03,1.,.69),band);
        float fade=1.-smoothstep(.0,1.,d);
        gl_FragColor=vec4(c+edge*.24,(veil+edge)*fade*strength);
        #include <colorspace_fragment>
      }
    `
  })
  material.forceSinglePass=true
  const mesh=new T.Mesh(geometry,material)
  mesh.name='Sögubíllinn · boost ribbon'
  mesh.frustumCulled=false
  mesh.visible=false
  car.add(mesh)
  const tip=new T.Vector3(),point=new T.Vector3(),inverse=new T.Quaternion()
  let head=0,n=0,last=0
  return (seconds:number,power:number,boost:boolean)=>{
    const delta=seconds-last
    last=time.value=seconds
    tip.set(0,.335,2.115).applyQuaternion(car.quaternion).add(car.position)
    if(!power || delta<0 || delta>.25 || (n && history[head].p.distanceToSquared(tip)>reach*reach)) {
      strength.value=0
      n=0
    }
    mesh.visible=false
    if(!power)return
    strength.value=T.MathUtils.damp(strength.value,boost?.72:0,boost?18:10,Math.max(0,delta))
    if(strength.value<.008 && !boost){n=0;return}
    const dist=n?history[head].p.distanceTo(tip):0
    if(!n || dist>=step) {
      head=(head+1)%slots
      history[head].p.copy(tip)
      history[head].q.copy(car.quaternion)
      history[head].stamp=seconds
      n=Math.min(n+1,slots)
    }
    if(n<2)return
    inverse.copy(car.quaternion).invert()
    let length=0,rows=0
    for(let i=0;i<n;i++) {
      const sample=history[(head-i+slots)%slots]
      const p=i?sample.p:tip,q=i?sample.q:car.quaternion
      if(i)length+=p.distanceTo(i===1?tip:history[(head-i+1+slots)%slots].p)
      const d=Math.min(1,Math.max(length/reach,(seconds-sample.stamp)/.56))
      for(let j=0;j<4;j++) {
        const s=j<2?-1:1,t=j%2
        const wave=.14*d*Math.sin(13*d+4*seconds+s)
        point.set(s*(.666+.32*d+t*(.17+.26*d)+wave),-.1+(.25+.38*d)*t+wave,0)
          .applyQuaternion(q).add(p).sub(car.position).applyQuaternion(inverse)
        position.setXYZ(i*4+j,point.x,point.y,point.z)
        uv.setXY(i*4+j,d,t)
      }
      rows++
      if(d===1)break
    }
    geometry.setDrawRange(0,(rows-1)*12)
    position.needsUpdate=uv.needsUpdate=true
    mesh.visible=rows>1
  }
}
