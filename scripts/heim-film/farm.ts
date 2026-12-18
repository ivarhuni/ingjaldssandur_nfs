import { Vector3 } from 'three'
import { makeTune } from '../../src/cars'
import { road624 } from '../../src/road-624'
import { storyBook } from '../../src/story-book'
import { storySuccess } from '../../src/story-hud'
import { Story } from '../../src/story'
import { terrainFor } from '../../src/terrain-height'
import type { Stage } from '../../src/stage'
import { controls,vehicle } from './drive'
import type { Shot,Mic } from './director'

// Leave the wrapper one tick before it reloads bare straw for the next bale.
export const chapters:Record<string,[string,number]>={flock:['sheep',210],wrap:['wrap',213],snow:['snowmobile',465],return:['feed',915]}

export function farming(stage:Stage,id:string,mic:Mic[]):Shot {
  const [key,first]=chapters[id]
  const chapter=storyBook.find(c=>c.id===key)!
  const {winter,light}=chapter
  stage['p'].winter=winter
  const root=stage.field(road624,light)
  const ground=terrainFor(road624).height,car=vehicle(chapter.car)
  const mode=new Story({
    track:road624,car,light,winter,motion:true,root,ground,tune:makeTune,hud:document.createElement('div'),
    prepareVehicle:v=>stage.prepareVehicle(v),draw(){},end(){},
  },chapter,false,()=>'Enter')
  const {story,run}=mode,model=mode['model'],input=controls()
  while(story.phase==='intro')mode.advance()
  const eye=new Vector3(),focus=new Vector3()
  let frame=0
  function step(){
    const dt=1/60
    input.item=story.interact&&story.inRange
    if(id==='return'&&story.target===1)input.throttle=0
    mode.update(dt,input)
    frame++
  }
  while(frame<first)step()
  return (u,dt,visible)=>{
    step()
    const {x,z,yaw,speed}=run
    const dx=Math.sin(yaw),dz=-Math.cos(yaw)
    const set=(p:Vector3,X:number,y:number,Z:number)=>p.set(X,ground(X,Z)+y,Z)
    const relative=(p:Vector3,forward:number,side:number,h:number)=>set(p,x+forward*dx-side*dz,h,z+forward*dz+side*dx)
    let fov=39
    switch(id){
      case 'flock':
        set(eye,57+11*u,1.62+1.44*u,1.9+5*u)
        set(focus,49+11*u,1.1,7+8*u)
        fov=38+4*u
        break
      case 'return':
        set(eye,68-2*u,2.98-1.25*u,17.6-1.2*u)
        set(focus,56+2*u,1.08-u*.32,7+2*u)
        fov=37
        break
      case 'wrap':
        relative(eye,-7.92+u*.83,3.33-2.7*u,2.19-.44*u)
        relative(focus,-3.61,0,1.28)
        fov=34+2*u
        break
      default:
        relative(eye,-6.15+u,-3.83+6.22*u,2.85-1.67*u)
        relative(focus,.84,0,.94)
        fov=46+u
    }
    if(visible)stage.drawField(eye,focus,fov,dt,model,speed)
    mic.push({tick:frame*2,id:car.id,speed,d:eye.distanceTo(model.root.position),pan:0,events:[],boost:false,
      rpm:950+speed*146,gear:1,throttle:speed>0?.42:.12,drift:0,release:0,progress:story.progress,cargo:story.cargo,streak:story.streak,success:storySuccess(story)})
  }
}
