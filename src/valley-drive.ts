import * as T from 'three'
import { makeTune } from './cars'
import { FarmKit } from './farm-kit'
import type { FieldContext, FieldMode } from './field'
import { FreeRoam } from './roam'
import { atlasPicture, type AtlasId } from './story-atlas'
import type { Drive } from './types'
import { valleyPanel } from './valley-panel'
import { ValleyRoute, valleySites, type ValleySite } from './valley-sites'

const gold=0xffc53b,cyan=0x22eff0

// Reuse the illustrated atlas pictures at the roadside. One local texture
// per stop carries every activity there and its own earned gold stars.
function sign(site:ValleySite,done:readonly AtlasId[]) {
  const width=site.ids.length*82+10
  const art=site.ids.map((id,index)=>{
    const x=10+82*index
    const icon=atlasPicture(id).replace('<svg ',`<svg x="${x}" y="9" width="72" height="72" `)
    return icon+(done.includes(id)?
      `<path transform="translate(${x+64} 16)" d="M0-14 4-5 15-4 7 3 9 14 0 9-9 14-7 3-15-4-4-5Z" fill="#ffd13d" stroke="#30200c" stroke-width="2"/>`:'')
  }).join('')
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${width*3}" height="330" viewBox="0 0 ${width} 110">
    <rect x="3" y="3" width="${width-6}" height="84" rx="20" fill="#fff9da" stroke="#07243b" stroke-width="6"/>
    ${art}<path transform="translate(${width/2} 86)" d="M-14 0H14L0 21Z" stroke="#07243b" stroke-width="3" fill="#61f9e0"/></svg>`
  const map=new T.TextureLoader().load('data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg))
  map.colorSpace=T.SRGBColorSpace
  const sprite=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,toneMapped:false}))
  sprite.name='Valley · '+site.ids.join(' / ')
  return {sprite,aspect:width/110}
}

function dressStops(ctx:FieldContext,done:readonly AtlasId[],route:ValleyRoute) {
  const kit=new FarmKit(ctx.ground,ctx.light)
  const signs=valleySites().map(site=>{
    const {sprite,aspect}=sign(site,done)
    const won=site.ids.filter(id=>done.includes(id)).length
    const frames=kit.world.ground(site.x,site.z,-site.yaw)
    const accent=won?gold:cyan
    for(const side of [-1,1]) {
      const post=frames.ground(4.7*side,0)
      post.box(0x713f27,0,1.57,0,.16,3.24,.16)
      post.box(0xfbf2df,0,.65,0,.19,.78,.19)
      post.box(accent,0,2.74,0,.18,.92,.18)
      for(let i=0;i<4;i++)post.box(i%2?0xf9f3eb:accent,side*(.25+i*.35),2.76-i*.09,0,.36,.88-i*.18,.075)
      if(won) {
        post.shape('rock',gold,0,3.37,0,.55,.55,.55)
        for(const k of [-1,1])post.beam(gold,[0,3.36,0],[k*.42,3.79,0],.12)
      }
    }
    ctx.root.add(sprite)
    return {sprite,aspect,site,y:frames.origin.y,won}
  })
  ctx.root.add(kit.finish())

  const chevron=new T.Shape()
  chevron.moveTo(-1.32,-.7)
  for(const [x,z] of [[0,.45],[1.32,-.7],[1.32,.04],[0,1.2],[-1.32,.04]])chevron.lineTo(x,z)
  chevron.closePath()
  const arrows=new T.InstancedMesh(new T.ExtrudeGeometry(chevron,{depth:.085,bevelEnabled:false}).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({toneMapped:false}),10)
  arrows.name='Valley · guiding arrows'
  arrows.frustumCulled=false
  const paper=new T.InstancedMesh(new T.BoxGeometry(.095,.22,.04),new T.MeshBasicMaterial({toneMapped:false}),32)
  paper.name='Valley · welcome confetti'
  paper.frustumCulled=false
  const mat=new T.Matrix4(),rot=new T.Euler(),color=new T.Color(),cream=new T.Color(0xf6ffe6)
  for(let i=0;i<paper.count;i++)paper.setColorAt(i,color.setHex([0xf65024,cyan,gold,0xfff7e0][i%4]))
  ctx.root.add(arrows,paper)
  let time=0,burst=0
  let last:ValleySite|undefined
  return (dt:number,x:number,z:number)=>{
    if(ctx.motion!==false)time+=dt
    if(last!==route.nearby) {
      last=route.nearby
      burst=last && ctx.motion!==false?1:0
      if(last)ctx.chime?.(last===route.goal?880:660)
    }
    for(const {site,y,sprite,aspect,won} of signs) {
      const d=Math.hypot(site.x-x,site.z-z)
      sprite.visible=d<225 && !!sprite.material.map?.image
      if(!sprite.visible)continue
      const size=T.MathUtils.clamp(d*.145,2.65,13)
      sprite.scale.set(size*aspect,size,1)
      sprite.position.set(site.x,y+size*.56+1.13+Math.sin(time*(won?3:2)+site.at)*.16,site.z)
    }
    arrows.count=0
    for(let i=0;i<10;i++) {
      const p=route.mark(i)
      if(!p)break
      const glow=Math.max(0,Math.cos(i*.95-time*4))
      const dx=Math.sin(p.yaw),dz=-Math.cos(p.yaw)
      const rise=ctx.ground(p.x+dx,p.z+dz)-ctx.ground(p.x-dx,p.z-dz)
      const slope=ctx.ground(p.x-dz,p.z+dx)-ctx.ground(p.x+dz,p.z-dx)
      rot.set(Math.atan2(rise,2),-p.yaw,Math.atan2(slope,2),'YXZ')
      mat.makeRotationFromEuler(rot).setPosition(p.x,ctx.ground(p.x,p.z)+.19+glow*.13,p.z)
      arrows.setMatrixAt(i,mat)
      arrows.setColorAt(i,color.setHex(cyan).lerp(cream,glow*.8))
      arrows.count++
    }
    arrows.instanceMatrix.needsUpdate=true
    if(arrows.instanceColor)arrows.instanceColor.needsUpdate=true
    burst=Math.max(0,burst-dt*.62)
    paper.visible=burst>0
    if(last && burst>0) {
      const y=ctx.ground(last.x,last.z),t=1-burst
      for(let i=0;i<paper.count;i++) {
        const a=i*2.4,r=2+3*t+(i%5)*.31
        mat.makeRotationFromEuler(rot.set(a+3*t,a+5*t,t*9))
        mat.setPosition(last.x+r*Math.sin(a),y+1+Math.sin(t*Math.PI)*(3+i%4)-t,last.z+r*Math.cos(a))
        paper.setMatrixAt(i,mat)
      }
      paper.instanceMatrix.needsUpdate=true
    }
  }
}

// Item picks the next destination here. It never borrows a ride at a station.
export const destinationInput=(input:Drive):Drive=>input.item?{...input,item:false}:input

// The scene and HUD parts of the drive. Tests replace them to run the
// drive's own input handling without WebGL or a document.
export type ValleyParts = {
  roam(ctx:FieldContext):Pick<FreeRoam,'run'|'update'|'dispose'>
  stops:typeof dressStops
  panel:typeof valleyPanel
}
const sceneParts:ValleyParts={roam:ctx=>new FreeRoam(ctx),stops:dressStops,panel:valleyPanel}

export class ValleyDrive implements FieldMode {
  readonly phase='drive'
  readonly drive
  readonly route
  private readonly signs
  private readonly hud
  private closed=false
  private travelled=0
  get metres() {return this.travelled}
  constructor(private readonly ctx:FieldContext,target:AtlasId,from:AtlasId|undefined,done:readonly AtlasId[],
    private readonly arrive:(id:AtlasId)=>void,confirm:()=>string,parts:ValleyParts=sceneParts) {
    this.route=new ValleyRoute(target)
    this.signs=parts.stops(ctx,done,this.route)
    // Use the same vehicle rig, ground contact, effects and driving physics
    // as Free Roam. The family Mazda leaves the garage tune untouched.
    this.drive=parts.roam({...ctx,tune:car=>({...makeTune(car),wing:false,neon:false})})
    this.route.start(this.drive.run,from)
    this.hud=parts.panel(ctx,this.route,done,confirm,id=>this.enter(id))
    this.update(0,{throttle:0,steer:0,brake:0,boost:false,handbrake:false,clutch:0,
      shiftUp:false,shiftDown:false,reset:false})
  }
  get nearby(){return !!this.route.nearby}
  private enter(id:AtlasId) {
    if(this.closed || !this.route.nearby?.ids.includes(id))return
    this.closed=true
    this.arrive(id)
  }
  advance(){this.enter(this.route.selected)}
  update(dt:number,input:Drive) {
    if(this.closed)return
    const {drive,route}=this
    const {run}=drive
    if(input.item) {
      if(this.nearby){this.advance();return}
      route.cycle()
      route.observe(run)
      this.ctx.chime?.(554)
    }
    const controls=route.controls(dt,run,destinationInput(input))
    this.signs(dt,run.x,run.z)
    const {x,z}=run
    drive.update(dt,controls)
    // A reset places the car back on the road without driving there.
    if(!controls.reset)this.travelled+=Math.hypot(run.x-x,run.z-z)
    route.observe(run)
    this.hud.update()
  }
  dispose() {
    this.closed=true
    this.hud.dispose()
    this.drive.dispose()
  }
}
