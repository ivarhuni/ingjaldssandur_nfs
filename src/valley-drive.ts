import * as T from 'three'
import { makeTune } from './cars'
import { FarmKit } from './farm-kit'
import type { FieldContext, FieldMode } from './field'
import { tr } from './i18n'
import { FreeRoam } from './roam'
import { atlasIds, atlasPicture, atlasPlace, type AtlasId } from './story-atlas'
import type { Drive } from './types'
import { ValleyRoute, valleySites, type ValleySite } from './valley-sites'

const gold=0xffc53b,cyan=0x22eff0
const arrow='<svg aria-hidden="true" viewBox="0 0 40 40"><path d="M20 3 36 33 20 26 4 33Z" fill="#fff" stroke="#081c30" stroke-width="3.4" stroke-linejoin="round"/></svg>'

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

function panel(ctx:FieldContext,route:ValleyRoute,done:readonly AtlasId[],confirm:()=>string,enter:(id:AtlasId)=>void) {
  const root=document.createElement('div')
  root.className='valley-drive'
  root.innerHTML=`<div class="valley-target" role="status"><span></span><div><small></small><b></b></div></div>
    <div class="valley-pointer"><span>${arrow}</span><b></b></div>
    <div class="valley-stamps">★ <b>${done.length} / ${atlasIds.length}</b></div>
    <div class="valley-hints">
      <span><kbd></kbd>${tr('Hold for guidance','Haltu inni til að fá leiðsögn')}</span>
      <span><kbd></kbd>${tr('Next stop','Næsti staður')}</span>
      <span><kbd></kbd>${tr('Back to route','Á leiðina')}</span>
    </div>
    <div class="valley-invite" hidden><div></div><button class="valley-play"><kbd></kbd><span></span></button></div>`
  const el=(s:string)=>root.querySelector<HTMLElement>(s)!
  const title=el('.valley-target b'),site=el('.valley-target small'),picture=el('.valley-target span')
  const pointer=el('.valley-pointer span'),metres=el('.valley-pointer b')
  const invite=el('.valley-invite'),options=el('.valley-invite div'),activity=el('.valley-play span')
  const enterKey=el('.valley-play kbd'),hints=el('.valley-hints')
  const keys=hints.querySelectorAll('kbd')
  let previous:AtlasId|undefined,selected:AtlasId|undefined
  const text=(el:HTMLElement,value:string)=>{if(el.textContent!==value)el.textContent=value}
  el('.valley-play').addEventListener('click',()=>enter(route.selected))
  ctx.hud.appendChild(root)
  return {
    update(){
      const arrived=route.nearby===route.goal
      const display=arrived?route.selected:route.target
      if(previous!==display) {
        previous=display
        const place=atlasPlace(previous)
        title.textContent=place.title
        site.textContent=place.site
        picture.innerHTML=atlasPicture(previous)
      }
      pointer.classList.toggle('arrived',arrived)
      pointer.style.transform=arrived?'':'rotate('+route.bearing+'rad)'
      text(metres,arrived?tr('Here!','Komin!'):route.remaining>999?(Math.round(route.remaining/100)/10)+' km':Math.round(route.remaining)+' m')
      const nearby=route.nearby
      invite.hidden=!nearby
      hints.hidden=!!nearby
      if(!nearby) {
        selected=undefined
        text(keys[0],ctx.hint?.('throttle')??'↑')
        text(keys[1],ctx.hint?.('item')??'V')
        text(keys[2],ctx.hint?.('reset')??'R')
        return
      }
      const key=confirm(),helper=ctx.hint?.('item')
      text(enterKey,helper && helper!==key?key+' / '+helper:key)
      if(selected===route.selected)return
      selected=route.selected
      const place=atlasPlace(selected)
      activity.textContent=place.title
      options.innerHTML=nearby.ids.map(id=>
        `<button data-valley="${id}" aria-label="${atlasPlace(id).title}" aria-pressed="${id===selected}">
          ${atlasPicture(id)}${done.includes(id)?'<i>★</i>':''}</button>`).join('')
      options.querySelectorAll('button').forEach((button,i)=>button.addEventListener('click',()=>enter(nearby.ids[i])))
      options.classList.toggle('many',route.grouped)
    },
    dispose(){root.remove()},
  }
}

export class ValleyDrive implements FieldMode {
  readonly phase='drive'
  readonly drive
  readonly route
  private readonly signs
  private readonly hud
  private closed=false
  constructor(private readonly ctx:FieldContext,target:AtlasId,from:AtlasId|undefined,done:readonly AtlasId[],
    private readonly arrive:(id:AtlasId)=>void,confirm:()=>string) {
    this.route=new ValleyRoute(target)
    this.signs=dressStops(ctx,done,this.route)
    // Use the same vehicle rig, ground contact, effects and driving physics
    // as Free Roam. The family Mazda leaves the garage tune untouched.
    this.drive=new FreeRoam({...ctx,tune:car=>({...makeTune(car),wing:false,neon:false})})
    this.route.start(this.drive.run,from)
    this.hud=panel(ctx,this.route,done,confirm,id=>this.enter(id))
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
    const controls=route.controls(dt,run,input)
    this.signs(dt,run.x,run.z)
    drive.update(dt,controls)
    route.observe(run)
    this.hud.update()
  }
  dispose() {
    this.closed=true
    this.hud.dispose()
    this.drive.dispose()
  }
}
