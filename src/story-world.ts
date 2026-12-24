import * as T from 'three'
import type { FieldContext } from './field'
import type { StoryGoal, StoryPlay } from './story-play'
import type { Baler } from './story-machinery'
import { pasture } from './story-world-meadow'
import { flock } from './story-world-flock'
import { farmWork } from './story-world-festival'

export type StorySite = Pick<FieldContext,'root'|'ground'|'motion'|'light'|'winter'|'chime'|'horn'>
export type StoryDriver = {x:number,z:number,yaw:number,speed:number,recovered?:boolean}
export type StoryScene = (driver:StoryDriver,dt:number,time:number)=>void

const ice=0x5de8ee, white=0xf8fffa

// The way to a stop, its light and its ring belong to way.ts. What is left
// here is the cheer at a gate or a finish. At a pickup the load landing on
// the trailer is the answer.
function cheers({root,ground}:StorySite,story:StoryPlay):StoryScene {
  const cheer=celebration(root)
  let previous:StoryGoal|undefined, height=0
  const flagged=(goal:StoryGoal)=>goal.action==='snow'||goal.action==='gate'||goal.action==='finish'
  return ()=>{
    const goal=story.goal
    if(previous && flagged(previous))cheer(story.spark,previous,height)
    if(story.phase!=='drive' || !goal || previous===goal)return
    height=ground(goal.x,goal.z)
    previous=goal
  }
}

// A short spray of cut-paper stars on both sides of the goal. Anchor the
// burst to the marker just earned even when the next one is far away.
function celebration(root:T.Group) {
  const stars=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({toneMapped:false}),28)
  stars.name='Heim · celebration'
  stars.frustumCulled=false
  stars.visible=false
  const colors=[0xff5325,ice,0xffdc69,white]
  const pose=new T.Matrix4(), size=new T.Vector3(), spin=new T.Euler()
  const color=new T.Color()
  for(let i=0;i<stars.count;i++)stars.setColorAt(i,color.setHex(colors[i%colors.length]))
  root.add(stars)
  let last=0
  return (spark:number,goal:StoryGoal,height:number)=>{
    if(spark>last)stars.position.set(goal.x,height,goal.z)
    last=spark
    stars.visible=spark>0
    if(!stars.visible)return
    const t=1-spark
    for(let i=0;i<stars.count;i++) {
      const a=i*2.4,r=2+t*(2.8+Math.sin(i))
      const h=1+t*(8+Math.sin(i*3.21)*3-7*t)
      pose.makeRotationFromEuler(spin.set(a+t*5,t*6,a+t*8))
      pose.scale(size.set(.079,.202,.045).multiplyScalar(Math.min(1,spark*3)))
      stars.setMatrixAt(i,pose.setPosition(Math.sin(a)*r,h,Math.cos(a)*r))
    }
    stars.instanceMatrix.needsUpdate=true
  }
}

// Stage owns all scene resources, including instanced buffers. Keep the
// subtree attached until its normal teardown on retry, exit or chapter cut.
export class StoryWorld {
  private readonly root=new T.Group()
  private readonly scenes:StoryScene[]=[]
  private time=0
  private readonly animated:boolean

  constructor(ctx:StorySite,story:StoryPlay,wrappingTable?:T.Group,baler?:Baler) {
    const site={root:this.root,ground:ctx.ground,light:ctx.light,motion:ctx.motion,winter:ctx.winter,chime:ctx.chime,horn:ctx.horn}
    this.animated=ctx.motion!==false
    this.root.name='Heim · chapter '+story.chapter.id
    ctx.root.add(this.root)
    if(ctx.motion!==false)this.scenes.push(cheers(site,story))
    switch(story.chapter.id) {
      case 'sheep':this.scenes.push(flock(site,story));break
      case 'mow': case 'rake': case 'bale': case 'wrap':
        this.scenes.push(pasture(site,story,wrappingTable,baler));break
      case 'feed':this.scenes.push(flock(site,story),farmWork(site,story));break
      default:this.scenes.push(farmWork(site,story))
    }
  }

  update(dt:number,run:StoryDriver) {
    if(this.animated)this.time+=dt
    for(const scene of this.scenes)scene(run,dt,this.time)
  }

  dispose() {
    this.root.visible=false
    this.scenes.length=0
  }
}
