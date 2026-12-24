import * as T from 'three'
import { bridge, descentLength, ribbonLength } from './descent'
import { makeGhostCar } from './ghost-car'
import { LapGhost } from './lap-ghost'
import { road624 } from './road-624'
import { Glows } from './cutscenes/night-lights'
import type { Car, Racer, Tune, VehicleModel } from './types'

const smooth=T.MathUtils.smoothstep

/** Clip the inside of the bend a little before the apex, leaving room to
 * unwind. All the way onto the narrow deck the line is dead centre. */
export function ribbonAt(d:number) {
  return Math.tanh(road624.at(d+4).curvature*36)*1.35*smooth(Math.abs(d-bridge),15,58)
}

/** A strip of aurora. Width and colour taper separately, so a fine white
 * leading edge survives a distant lens without a second transparent face. */
export function silk(steps=48) {
  const geometry=new T.BufferGeometry(),indices=[] as number[]
  const vertex=new T.BufferAttribute(new Float32Array((steps+1)*6),3).setUsage(T.DynamicDrawUsage)
  const uv=new T.BufferAttribute(new Float32Array((steps+1)*4),2)
  for(let i=0;i<=steps;i++){
    const k=2*i
    uv.setXY(k,0,i/steps);uv.setXY(k+1,1,i/steps)
    if(i)indices.push(k-2,k-1,k,k-1,k+1,k)
  }
  geometry.setIndex(indices);geometry.setAttribute('position',vertex);geometry.setAttribute('uv',uv)
  const time={value:0},power={value:1}
  const mesh=new T.Mesh(geometry,new T.ShaderMaterial({
    uniforms:{time,power},transparent:true,side:T.DoubleSide,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v; uniform float time, power;
      void main(){
        float core=min(1.,abs(v.x*2.-1.));
        float ribs=.64+.36*sin(64.*v.y+3.*time+5.*v.x);
        vec3 light=mix(vec3(.12,1.,.58),vec3(.24,.57,1.),v.y*v.y);
        gl_FragColor=vec4(light+vec3(.45*pow(1.-core,10.)),power*(1.-v.y)*(1.-core*core)*ribs);
      }`
  }))
  mesh.frustumCulled=false
  mesh.name='Norðurljós · borði'
  const p=new T.Vector3(),a=new T.Vector3()
  return {mesh,draw(t:number,alpha:number,trace:(u:number,p:T.Vector3,a:T.Vector3)=>void){
    mesh.visible=alpha>.001
    if(!mesh.visible)return
    time.value=t;power.value=alpha
    for(let i=0;i<=steps;i++){
      trace(i/steps,p,a)
      vertex.setXYZ(2*i,p.x-a.x,p.y-a.y,p.z-a.z)
      vertex.setXYZ(2*i+1,p.x+a.x,p.y+a.y,p.z+a.z)
    }
    vertex.needsUpdate=true
  }}
}

export function ribbon(t:number,d:number,strip:ReturnType<typeof silk>,alpha=1) {
  strip.draw(t,alpha,(u,p,a)=>{
    const at=d-ribbonLength*u,r=road624.at(at)
    p.copy(r.position).addScaledVector(r.right,ribbonAt(at))
    p.y+=.084+.03*Math.sin(t*6+u*13)
    a.copy(r.right).multiplyScalar(.73-.34*u)
  })
}

/** A private coating on the standard depth-writing ghost. The only thing
 * with a solid outline inside it is the wheel and the answer to Jói. */
export function auroraCar(car:Car,tune:Tune,own?:VehicleModel){
  const ghost=makeGhostCar(car,tune,road624,own),{root}=ghost
  const time={value:0},light={value:1}
  const shellFromWorld={value:new T.Matrix4()}
  const surfaces=new Set<T.ShaderMaterial>()
  root.traverse(child=>{
    if(child instanceof T.Mesh&&child.material instanceof T.ShaderMaterial)surfaces.add(child.material)
  })
  for(const material of surfaces) {
    if(!material.uniforms.strength)continue
    Object.assign(material.uniforms,{time,light,shellFromWorld})
    // A wheel, a door and the bonnet each have their own local axes. Sample
    // one sheet of light across them all, independent of speed along the road.
    material.vertexShader=`
      varying vec3 surface, sight, shell;
      uniform mat4 shellFromWorld;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        sight=-p.xyz;
        surface=normalMatrix*normal;
        shell=(shellFromWorld*(modelMatrix*vec4(position,1.))).xyz;
        gl_Position=projectionMatrix*p;
      }`
    material.fragmentShader=`
      varying vec3 surface, sight, shell;
      uniform float strength, light, time;
      void main(){
        float grain=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));

        vec3 eye=normalize(sight), normal=normalize(surface);
        normal*=dot(normal,eye)<0.?-1.:1.;
        vec3 reflected=reflect(-eye,normal)*mat3(viewMatrix);
        float up=(normal*mat3(viewMatrix)).y;
        float edge=1.-max(0.,dot(normal,eye));
        float rim=edge*edge*(.48+.52*edge);
        float sky=smoothstep(-.07,.24,reflected.y);

        // Dark jade below the horizon. The pale edge of the reflected
        // curtain runs over the arches as the car turns under the sky.
        float clock=time*.42;
        float arch=reflected.y-.37-.15*sin(reflected.x*4.5+clock)-.10*reflected.z;
        float crest=1.-smoothstep(.0,.075+fwidth(arch),abs(arch));
        if(grain>=min(.92,.33+strength)*light)discard;
        float fan=(1.-smoothstep(.02,.48,arch))*smoothstep(-.04,.035,arch);
        float fold=dot(shell.xz,vec2(2.6,1.86))+clock;
        float y=shell.y+.10*sin(fold)+.045*sin(2.7*fold-.7*clock);
        float pulse=.5+.5*sin(6.4*y-1.3*clock);
        float silk=smoothstep(.52,.99,pulse)*smoothstep(.14,.72,shell.y);
        float body=smoothstep(-.65,.72,up);
        vec3 jade=mix(vec3(.004,.062,.073),vec3(.021,.44,.23),body);
        jade+=vec3(.013,.20,.09)*silk+vec3(.033,.13,.16)*sky;
        jade+=vec3(.035,.25,.14)*fan+vec3(.26,.42,.31)*crest;
        vec3 frost=vec3(.67,1.,.86);
        gl_FragColor=vec4(mix(jade,frost,rim),1.);
      }`
  }
  const ring=new T.Group(),white=new T.MeshBasicMaterial({color:0xe4ffdc,depthTest:false,depthWrite:false,transparent:true})
  ring.position.set(-.37,.997,-.37);ring.rotation.x=-.4
  ring.add(new T.Mesh(new T.TorusGeometry(.21,.017,8,42),white))
  root.add(ring)
  const strokes=[-1,1].map(s=>{
    const finger=new T.Group(),stroke=new T.Mesh(new T.CapsuleGeometry(.018,.165,5,10),white)
    stroke.position.y=.091;finger.add(stroke)
    finger.position.set(.049*s,.2,0);finger.rotation.z=-s*.19
    ring.add(finger)
    return finger
  })
  ring.traverse(node=>node.renderOrder=7)
  const lamps=new Glows(3),one=lamps.add(0xbaffd6,1.27,.004),two=lamps.add(0xbaffd6,1.27,.004)
  root.add(lamps.mesh)
  lamps.move(one,{x:-.67,y:.67,z:-2.12});lamps.move(two,{x:.67,y:.67,z:-2.12})
  return {root,ghost,shine(t:number,amount:number,heads:number,hello=-1){
    root.updateWorldMatrix(true,false)
    shellFromWorld.value.copy(root.matrixWorld).invert()
    time.value=t;light.value=amount
    lamps.dim(one,heads);lamps.dim(two,heads)
    const up=smooth(hello,0,.26)*(1-smooth(hello,1.06,1.32))
    ring.visible=hello>=-.3&&hello<2.22
    white.opacity=smooth(hello,-.3,0)*(1-smooth(hello,1.91,2.22))
    for(const finger of strokes)finger.rotation.x=(1-up)*1.8
  }}
}

/** A parked frame uses exactly the same shell and contact as the run. */
export function waitingCar(car:Car,tune:Tune,d=6){
  const frame=new LapGhost(road624),p:Racer={car,distance:d,lateral:1.53,speed:0,yaw:0,steer:0,brake:false,boost:false,finished:null}
  frame.recordFrame(p,0,d,true)
  const shell=auroraCar(car,tune)
  shell.ghost.update(frame,0,0,d-5,0)
  return shell
}

export function liftOff(d:number) {return smooth(d,descentLength-21,descentLength)}
