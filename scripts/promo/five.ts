import * as T from 'three'
import { cars, makeTune } from '../../src/cars'
import type { SceneState } from '../../src/replay'
import { makeSpray } from '../../src/spray'
import type { Stage } from '../../src/stage'
import { tracks } from '../../src/tracks'
import type { Track, VehicleModel } from '../../src/types'
import { makeVehicle } from '../../src/vehicle'

const { smoothstep } = T.MathUtils
const variants = ['massey-rod', 'massey-rally', 'massey', 'massey-super', 'massey-max']

// Bring up just the two round fender lamps. The rally floodlights, roof bar
// and splitter LEDs normally share the very same lens batch.
function ignition({ lamps }: VehicleModel) {
  const { frame, front: [x, y, z] } = lamps
  const lenses = frame.getObjectByName('Headlights') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
  const p = lenses.geometry.getAttribute('position')
  const rgb = new Float32Array(3*p.count)
  for (let i=0;i<p.count;i++) {
    const main = Math.abs(p.getZ(i)-z)<.04 && Math.abs(p.getY(i)-y)<.13
    rgb.fill(main ? 1 : .004, 3*i, 3*i+3)
  }
  lenses.geometry.setAttribute('color',new T.BufferAttribute(rgb,3))
  lenses.material.vertexColors=true
  for (const name of ['Headlight glow','Brake glow','Fjall beacon']) {
    const node=frame.getObjectByName(name)
    if (node) node.visible=false
  }
  const markers=frame.getObjectByName('Markers') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial> | undefined
  if (markers) markers.material.color.multiplyScalar(.009)
  const gain={ value:0 }
  const flare=new T.ShaderMaterial({
    uniforms:{gain},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying vec2 offset;
      void main() {
        offset=position.xy;
        vec4 center=modelViewMatrix*vec4(0.,0.,0.,1.);
        center.xy+=offset;
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader:`
      varying vec2 offset;
      uniform float gain;
      void main() {
        float r=length(offset);
        float iris=exp(-r*r*105.);
        float halo=exp(-r*4.8);
        float streak=exp(-abs(offset.y)*115.-abs(offset.x)*2.35);
        vec3 beam=vec3(1.,.88,.67)*iris+vec3(.6,.76,1.)*(.48*halo+.28*streak);
        gl_FragColor=vec4(beam*gain,1.);
      }`
  })
  const spots:T.SpotLight[]=[]
  for (const s of [-1,1]) {
    const lens = new T.Mesh(new T.PlaneGeometry(5,3),flare)
    lens.position.set(s*x,y,z-.048)
    lens.renderOrder=60
    const spot=new T.SpotLight(0xffe7be,0,16,.30,.79,2)
    spot.position.set(s*x,y,z-.06)
    spot.target.position.set(s*(x+.21),.015,z-5.1)
    frame.add(lens,spot,spot.target)
    spots.push(spot)
  }
  return (age:number)=>{
    // The score lands on frames 0, 36, 72, 108, and 144. Integrate the
    // leading frame too, so its first exposure already contains light.
    const charge=smoothstep(age+1/60,0,.032)
    const surge=charge*(1+.48*Math.exp(-Math.max(0,age-.052)*10))
    gain.value=surge
    lenses.material.color.setHex(0xfff6d9).multiplyScalar(.007+charge)
    for (const spot of spots) spot.intensity=surge*68
  }
}

// Dim the entire runway behind the flares. The blackout lifts in response
// to the first ignition, leaving silhouettes legible against the fjord.
function twilight(root:T.Group) {
  const exposure={value:0}
  const screen=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:{exposure},transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 q; void main(){q=position.xy; gl_Position=vec4(q,0.,1.);}`,
    fragmentShader:`
      uniform float exposure;
      varying vec2 q;
      void main(){
        float w=exposure*(1.-.22*dot(q,q));
        gl_FragColor=vec4(vec3(.009,.017,.037)*exposure,1.-w);
      }`
  }))
  screen.frustumCulled=false
  screen.renderOrder=50
  root.add(screen)
  return (clock:number)=>{exposure.value=.14*smoothstep(clock,0,.25)+.44*smoothstep(clock,.25,2.75)}
}

export function five(stage:Stage,id:string,seconds:number):(progress:number,dt:number)=>void {
  if (id!=='lights' && id!=='lineup') throw Error('Unknown tractor shot '+id)
  const night=id==='lights'
  const field=tracks.find(t=>t.id==='airport')!
  const root=stage.field(field,night?'aurora':'sunset',true)
  // Photograph the five southbound, looking into the evening light. Reverse
  // both axes for the production spray so every print sits under its tyre.
  const track:Track={...field,width:24,at(d,out) {
    const frame=field.at(368-d,out)
    frame.forward.negate()
    frame.right.negate()
    frame.curvature*=-1
    return frame
  }}
  const fleet=variants.map((id,i)=>{
    const car=cars.find(c=>c.id===id)!
    const model=makeVehicle(car,{...makeTune(car),neon:false})
    root.add(model.root)
    stage.prepareVehicle(model)
    const switchOn=night?ignition(model):undefined
    const pose:SceneState['player'] & {boostTop:number}={
      car, distance:0,lateral:(2-i)*3.32,yaw:0,speed:0,steer:0,brake:false,boost:false,
      boostTop:car.topSpeed/3.6,sideSpeed:0,halfWidth:1.265,halfLength:2.3,limit:10.7,finished:null,
    }
    return {model,pose,switchOn}
  })
  // Each spray pool supports a maximum of four racers.
  const wakes=night?[]:[fleet.slice(0,3),fleet.slice(3)].map((group,i)=>{
    const dust=makeSpray({...track,seed:track.seed+i},'sunset')
    const racers=group.map(v=>v.pose)
    const state:SceneState={track,racers,player:racers[0],countdown:0,time:0,impact:0,drifting:false}
    root.add(dust.root)
    return {dust,state}
  })
  const grade=night?twilight(root):undefined
  const eye=new T.Vector3(),target=new T.Vector3(),rotation=new T.Matrix4()
  const up=new T.Vector3(), back=new T.Vector3()
  const travel=(t:number)=>night?0:23*t+1.8*t*t
  function advance(t:number,dt:number) {
    for (let i=0;i<fleet.length;i++) {
      const {model,pose,switchOn}=fleet[i]
      pose.distance=travel(t)-(night?0:Math.abs(i-2)*(.69+.72*smoothstep(t,0,seconds)))
      pose.speed=night?0:23+3.6*t
      const {forward,position,right}=track.at(pose.distance)
      up.crossVectors(right,forward).normalize()
      model.root.position.copy(position).addScaledVector(right,pose.lateral).addScaledVector(up,.013)
      model.root.quaternion.setFromRotationMatrix(rotation.makeBasis(right,up,back.copy(forward).negate()))
      const age=t-i*seconds/fleet.length
      model.update(dt,pose.speed,0,false,false,true,0,night && age>0?1100+800*Math.exp(-age*3):undefined)
      switchOn?.(age)
    }
    for (const {dust,state} of wakes) {
      state.time=t+1
      dust.update(dt,state,true)
    }
  }
  const fps=60, last=Math.round(seconds*fps)-1
  let frame=night?0:-42
  advance(frame/fps,0)
  stage.prepareField(root)
  return (progress,dt)=>{
    const end=Math.round(progress*last)
    if (frame>end) {
      for (const {model} of fleet) model.resetMotion?.()
      for (const {dust} of wakes) dust.reset()
      frame=night?0:-42
      advance(frame/fps,0)
    }
    while(frame<end) advance(++frame/fps,1/fps)
    const t=end/fps
    grade?.(t)
    const {position,right,forward}=track.at(travel(t))
    const p=progress, ease=p*p*(3-2*p)
    const boom=night?24.1-3.05*p:18.9-3.45*p
    const lateral=night?1.43-2.3*p:-5.3+6.9*ease
    eye.copy(position).addScaledVector(forward,boom).addScaledVector(right,lateral)
    eye.y+=night?.41+.34*p:.5+1.94*ease
    target.copy(position).addScaledVector(right,night?0:lateral*.11)
    target.y+=night?1.41:1.25+.17*ease
    stage.drawField(eye,target,night?28.6:31.6+3*p,dt,fleet[2].model,fleet[2].pose.speed)
  }
}
