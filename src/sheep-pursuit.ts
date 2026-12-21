import * as T from 'three'
import { FarmKit } from './farm-kit'
import { makeSheep } from './farm-sheep'
import type { BeatContext } from './saga-beats'
import type { Story } from './story'
import { trot } from './story-world-flock'

export const sheepCount=12
export const joined=(t:number)=>Math.min(sheepCount,Math.max(0,1+Math.floor(t*2.78)))

// One live shot. The regular driver advances exactly once and keeps all
// control of the pedal, steering, checkpoints and the actual feed racks.
export function pursuit({field,ctx}:BeatContext) {
  if(!field||!ctx||!('story' in field))return
  const {run,story}=field as Story
  if(ctx.sagaOpening==='s08-open')story.enter(run,['feed-intro-2'])
  const resident=ctx.root.getObjectByName('Heim · flock')
  const {ground,light}=ctx,time=new T.Uniform(0),kit=new FarmKit(ground,light,time)
  const flock=makeSheep(Array.from({length:sheepCount},(_,i)=>({p:kit.world.ground(run.x,run.z,0),black:i===0})),light,time) as T.InstancedMesh<T.BufferGeometry,T.MeshLambertMaterial>
  const stride=new T.InstancedBufferAttribute(new Float32Array(sheepCount*2),2)
  flock.geometry.setAttribute('stride',stride)
  trot(flock.material,new T.Uniform(1))
  trot(flock.customDepthMaterial!,new T.Uniform(1))
  flock.name='Kindaeftirför'
  flock.visible=flock.frustumCulled=false
  ctx.root.add(flock)
  const row=document.createElement('div')
  row.style.cssText='position:absolute;top:17%;left:50%;transform:translateX(-50%);display:flex;border-radius:2em;padding:.25em .66em;background:#0e202dd6;pointer-events:none'
  row.hidden=true
  row.style.display='none'
  const icons=Array.from({length:sheepCount},(_,i)=>{
    const icon=document.createElement('span')
    icon.innerHTML='<svg width="100%" viewBox="0 0 38 36"><path fill="'+(i?'#fff4da':'#65473c')+'" stroke="#fff" stroke-width="1.4" d="M9 19Q1 14 7 9Q8 4 14 6Q19 0 24 6Q32 5 32 12Q37 16 29 21L15 25Z"/><path fill="#32272d" d="M10 18Q1 13 1 19Q2 23 10 22Q13 34 19 33Q27 32 28 22Q37 23 37 19Q36 13 28 18Q20 14 10 18"/><path fill="none" stroke="white" stroke-width="3" stroke-linecap="round" d="M15 22h0m8 0h0"/></svg>'
    icon.style.cssText='display:block;width:min(4vw,5vh);transition:opacity .15s'
    row.append(icon)
    return icon
  })
  const drive=field.update.bind(field),dispose=field.dispose.bind(field)
  const draw=ctx.draw,eye=new T.Vector3(),aim=new T.Vector3(),m=new T.Matrix4(),size=new T.Vector3()
  let distance=0,elapsed=0,finished=false
  const finish=()=>{
    finished=true
    row.remove()
    flock.visible=false
    if(resident)resident.visible=true
  }
  field.dispose=()=>{finish();dispose()}
  field.update=(dt,input)=>{
    if(finished||story.phase!=='drive'||story.step!==1||story.game){drive(dt,input);return}
    if(input.item||elapsed>=5){finish();drive(dt,input);return}
    elapsed+=dt
    time.value=elapsed
    if(!row.parentNode){ctx.hud.append(row);row.hidden=false;row.style.display='flex'}
    const n=joined(elapsed)
    icons.forEach((icon,i)=>{icon.style.opacity=i<n?'1':'.21'})
    flock.visible=true
    if(resident)resident.visible=false
    ctx.draw=(_eye,_aim,_fov,delta,model,speed)=>{
      const {x,z,yaw}=run,s=Math.sin(yaw),c=Math.cos(yaw)
      distance+=Math.abs(run.speed)*dt
      for(let i=0;i<sheepCount;i++){
        const rank=Math.floor(Math.sqrt(i)),side=i-rank*(rank+1)
        const extra=1-T.MathUtils.smoothstep(elapsed,i*.31-.7,i*.31+.29)
        const back=10.65+1.56*rank+3.8*extra+.26*Math.sin(i*43+elapsed*1.86)
        const right=side*(1.21+extra*2.77)+.31*Math.sin(i*15+elapsed*2.04)
        const a=x-s*back+c*right,b=z+c*back+s*right
        const scale=i===0?1.13:.89+.036*(i%4)
        m.makeRotationY(Math.PI-yaw-.08*side).scale(size.setScalar(scale)).setPosition(a,ground(a,b)+.025,b)
        flock.setMatrixAt(i,m)
        stride.setXY(i,distance*3.6+i*5,Math.min(1,Math.abs(run.speed)/2))
      }
      flock.instanceMatrix.needsUpdate=stride.needsUpdate=true
      const boom=6.58+T.MathUtils.smoothstep(elapsed,0,5)*.46
      eye.set(x-s*boom,ground(x-s*boom,z+c*boom)+2.64,z+c*boom)
      aim.set(x-s*12.74,ground(x-s*12.74,z+c*12.74)+.79,z+c*12.74)
      draw(eye,aim,42,delta,model,speed)
    }
    try{drive(dt,input)}finally{ctx.draw=draw}
    if(story.phase!=='drive'||story.game)finish()
  }
}
