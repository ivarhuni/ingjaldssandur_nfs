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

// Visitors can come at the sign from either side. The two-tone lip stays
// legible against a snowfield and the dark shoulders of the farm tracks.
const ink=0x081c30, ice=0x5de8ee, white=0xf8fffa

function beacon() {
  const positions:number[]=[], colors:number[]=[]
  const color=new T.Color()
  function triangle(hex:number,z:number,...points:number[]) {
    color.setHex(hex)
    for(let i=0;i<points.length;i+=2) {
      positions.push(points[i],points[i+1],z)
      colors.push(color.r,color.g,color.b)
    }
  }
  function arrow(hex:number,z:number,w:number,h:number,base:number) {
    for(const s of [-w,w]) {
      triangle(hex,z,0,base,s,base+.44,s,base+.44+h)
      triangle(hex,z,0,base,s,base+.44+h,0,base+h)
    }
  }
  arrow(ink,0,.84,.65,-.57)
  arrow(ice,.01,.755,.46,-.465)
  arrow(white,.02,.745,.3,-.33)
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const mesh=new T.Mesh(shape,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false}))
  mesh.name='Heim · sign'
  return mesh
}

function waypoint({root,ground,motion}:StorySite,story:StoryPlay):StoryScene {
  const mark=beacon()
  const segments=96
  const shape=new T.BufferGeometry(), indices:number[]=[]
  const pos=new T.BufferAttribute(new Float32Array(segments*12),3)
  const rgb=new T.BufferAttribute(new Float32Array(segments*12),3)
  const color=new T.Color()
  for(let i=0;i<segments;i++) {
    const n=i*4, next=(i+1)%segments*4
    for(let j=0;j<3;j++) {
      indices.push(n+j,next+j,n+j+1,n+j+1,next+j,next+j+1)
    }
  }
  shape.setAttribute('position',pos)
  shape.setAttribute('color',rgb)
  shape.setIndex(indices)
  const ring=new T.Mesh(shape,new T.MeshBasicMaterial({
    vertexColors:true,side:T.DoubleSide,toneMapped:false,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
  }))
  ring.name='Heim · destination'
  // The ring deliberately leaves depth alone. Draw it after the valley
  // floor (9000), so the ground cannot paint over the route marker.
  ring.renderOrder=9001
  root.add(mark,ring)
  const cheer=motion===false?undefined:celebration(root)
  let previous:StoryGoal|undefined, lit=-1, height=0
  return (run,_,time)=>{
    const goal=story.goal
    if(previous)cheer?.(story.spark,previous,height)
    mark.visible=ring.visible=story.phase==='drive' && !!goal
    if(!mark.visible)return
    const {x,z,radius}=goal
    if(previous!==goal) {
      height=ground(x,z)
      // Follow the same triangles as the tyres, even across the lip of a drive.
      const band=Math.min(.47,radius*.13)
      for(let i=0;i<segments;i++) for(let j=0;j<4;j++) {
        const angle=i*Math.PI*2/segments
        const r=radius+band*[-.68,-.47,.34,.55][j]
        const u=x+r*Math.sin(angle),v=z-r*Math.cos(angle)
        pos.setXYZ(i*4+j,u,ground(u,v)+.095,v)
      }
      pos.needsUpdate=true
      shape.computeBoundingSphere()
      previous=goal
      lit=-1
    }
    // Before the grass reaches the pickup, dashed gold twine acknowledges
    // the helper. Only the real winding motion fills the solid progress arc.
    const level=story.baleReady ? -2 : Math.round(story.progress*segments)
    if(level!==lit) {
      for(let i=0;i<segments;i++) for(let j=0;j<4;j++) {
        const gold=story.baleReady ? i%12<8 : i<level
        color.setHex(j===0||j===3?ink:gold?0xffb343:i%12<2?white:ice)
        rgb.setXYZ(i*4+j,color.r,color.g,color.b)
      }
      rgb.needsUpdate=true
      lit=level
    }
    const dx=run.x-x, dz=run.z-z
    const distance=Math.hypot(dx,dz)
    const scale=Math.min(22,.89+distance*.028)
    mark.visible=distance>Math.min(radius*.58,4.6)
    mark.scale.setScalar(scale)
    mark.position.set(x,height+2.27+scale*(.7+(motion===false?0:.11*Math.sin(time*3.5))),z)
    mark.rotation.y=Math.atan2(dx,dz)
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
    this.scenes.push(waypoint(site,story))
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
