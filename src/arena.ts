import * as T from 'three'
import { hasTallCab, isTractor, makeTune } from './cars'
import { makeVehicle } from './vehicle'
import { withLanPlate } from './lan'
import { tracks } from './tracks'
import { Shadows } from './shadows'
import type { FieldContext, FieldMode } from './field'
import type { Drive } from './types'
import { arenaFloor, arenaSkids } from './arena-floor'
import { arenaAwardLabel, arenaEdgeTip, arenaPowerTip } from './arena-guidance'
import { ArenaDriver, ArenaRound, arenaDuration, arenaRadius, reentry, trickCooldown, wrapHeading } from './arena-sim'
import { isIcelandic, tr } from './i18n'
import { arenaName } from './arena-name'
import { arenaFx } from './arena-fx'
import './arena.css'

export const arenaTrack=tracks.find(t=>t.id==='airport')!
const english=new Intl.NumberFormat('en')
// Some Chromium builds silently fall back to English for is-IS.
function points(value:number) {
  const text=english.format(value)
  return isIcelandic()?text.replace(/[,.]/g,c=>c===','?'.':','):text
}

function rivalTag(name:string, human:boolean) {
  const c=document.createElement('canvas')
  c.width=320
  c.height=96
  const g=c.getContext('2d')!
  g.transform(1,0,-.16,1,12,0)
  g.fillStyle='#061322f5'
  g.fillRect(0,0,296,71)
  g.fillStyle=human?'#6bf8ff':'#ff592b'
  g.fillRect(0,0,14,71)
  g.beginPath()
  g.moveTo(128,71)
  g.lineTo(150,96)
  g.lineTo(172,71)
  g.fill()
  g.fillStyle='#fff'
  g.font='700 54px "Barlow Condensed", sans-serif'
  g.textAlign='center'
  g.fillText(name.toUpperCase(),153,54,257)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace
  const tag=new T.Sprite(new T.SpriteMaterial({map,transparent:true,depthWrite:false,toneMapped:false}))
  tag.name='Arena rival'
  return tag
}

function flakes(root:T.Group) {
  const count=108
  const batch=new T.InstancedMesh(new T.BoxGeometry(.045,.035,.35),
    new T.MeshBasicMaterial({toneMapped:false}),count)
  batch.name='Impact flecks'
  batch.frustumCulled=false
  batch.count=0
  batch.instanceMatrix.setUsage(T.DynamicDrawUsage)
  root.add(batch)
  const pool=Array.from({length:count},()=>({x:0,z:0,y:0,vx:0,vz:0,vy:0,age:1}))
  const mesh=new T.Object3D(), tint=new T.Color()
  let next=0
  function emit(x:number,z:number) {
    for(let i=0;i<18;i++) {
      const p=pool[next]
      next=(next+1)%count
      p.x=x; p.z=z; p.y=.64; p.age=0
      const a=2.4*i+next, v=2+i*.44
      p.vx=Math.sin(a)*v; p.vz=Math.cos(a)*v; p.vy=2+(i%6)*.62
    }
  }
  function draw(dt:number) {
    batch.count=0
    for(const p of pool) {
      if(p.age>.53 || p.y<0) continue
      p.age+=dt
      p.vy-=23*dt
      p.x+=p.vx*dt; p.y+=p.vy*dt; p.z+=p.vz*dt
      mesh.position.set(p.x,p.y,p.z)
      mesh.rotation.set(-Math.atan2(p.vy,Math.hypot(p.vx,p.vz)),Math.atan2(p.vx,p.vz),0,'YXZ')
      mesh.scale.setScalar(Math.max(0,1-p.age*1.88))
      mesh.updateMatrix()
      batch.setMatrixAt(batch.count,mesh.matrix)
      batch.setColorAt(batch.count,tint.setRGB(1,Math.max(.12,1-p.age*2.3),.036))
      batch.count++
    }
    if(batch.count) {
      batch.instanceMatrix.needsUpdate=true
      if(batch.instanceColor) batch.instanceColor.needsUpdate=true
    }
  }
  return {emit,draw}
}

function vehicleEntry(ctx:FieldContext, arena:T.Group, d:ArenaDriver, mine:boolean) {
  const build=()=>makeVehicle(d.car,mine?ctx.tune(d.car):makeTune(d.car))
  const car=ctx.lan?withLanPlate(ctx.lan,d.slot,d.car.id,build):build()
  ctx.prepareVehicle?.(car)
  Shadows.prepare(car.root)
  arena.add(car.root)
  const name=ctx.lan?.players[d.slot]?.name ?? d.car.model
  const tag=mine ? undefined : rivalTag(name,!!ctx.lan?.players[d.slot])
  if(tag) arena.add(tag)
  const height=hasTallCab(d.car)?3.27:d.car.id==='rover'?2.93:2.32
  return {car,tag,name,height,x:d.x,z:d.z,yaw:d.yaw,impact:0,off:false,depth:0,across:0}
}

function label(element:Element,value:string) {
  if(element.textContent!==value) element.textContent=value
}

const coast:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}

export class Arena implements FieldMode {
  readonly game: ArenaRound
  private readonly local:number
  private readonly root:T.Group
  private readonly eye=new T.Vector3()
  private readonly target=new T.Vector3()
  private readonly drivers: ReturnType<typeof vehicleEntry>[]
  private readonly impact:ReturnType<typeof flakes>
  private readonly powers:ReturnType<typeof arenaFx>
  private lastSound=0
  private selected=-1
  private readonly skids:ReturnType<typeof arenaSkids>
  private readonly controls:(Drive|undefined)[]=[]
  private readonly panel=document.createElement('div')
  private readonly fields:Record<string,HTMLElement>={}
  private readonly markers: SVGCircleElement[]
  private readonly arrow: SVGPathElement
  private readonly stick:SVGCircleElement
  private previous:unknown
  private transmitted=-1
  private elapsed=0
  private ended=false
  private azimuth:number
  private nearEdge=false
  // Key names follow the active device and bindings. Look them up four times
  // a second on the frame clock, so they also refresh while the round waits.
  private readonly keys={boost:'Shift',use:'E',swap:'Q',brake:'S'}
  private keyAge=Infinity
  constructor(private ctx:FieldContext) {
    const lan=ctx.lan
    this.game=new ArenaRound(lan?.players.map(p=>p.car) ?? [ctx.car.id])
    this.local=lan?.slot ?? 0
    this.root=arenaFloor(ctx,this.game.field.length)
    this.drivers=this.game.field.map(d=>vehicleEntry(ctx,this.root,d,d.slot===this.local))
    this.impact=flakes(this.root)
    this.skids=arenaSkids(this.root)
    this.powers=arenaFx(this.root,this.game)
    this.azimuth=this.drivers[this.local].yaw
    this.panel.className='arena-hud'
    this.panel.innerHTML=`
      <div class="arena-standing"><span>${tr('Place','Sæti')} <strong data-ring="place"></strong></span><span>${tr('Points','Stig')} <strong data-ring="score"></strong></span></div>
      <div class="arena-clock" data-ring="clock"></div>
      <div class="arena-top"><span data-ring="rival"></span><strong data-ring="leader"></strong></div>
      <div class="arena-call" data-ring="cue" role="status"></div>
      <div class="arena-combo" data-ring="combo"></div>
      <div class="arena-map">
        <svg viewBox="-37 -37 74 74" aria-label="${tr('Arena radar','Ratsjá á keppnisvellinum')}">
          <circle r="33" fill="#051422e8" stroke="#fd5f39" stroke-width="1.25"/>
          <circle r="28" fill="none" stroke="#ff744c" stroke-width=".8" stroke-dasharray="2 3"/>
          <circle r="8.3" fill="none" stroke="#91b9c4" stroke-width=".6"/>
          ${this.game.field.map(d=>`<circle r="2.32" fill="${lan?.players[d.slot]?'#a3c2ff':'#ff7044'}" stroke="#141d29" stroke-width=".45" />`).join('')}
          <circle r="3.6" fill="#07111b" stroke="#07111b" stroke-width="1"/>
          <path d="M0-4L3.5 3.4L0 2.2L-3.5 3.4Z" fill="#71f7ff" stroke="#fff" stroke-width=".5"/>
        </svg>
      </div>
      <div class="arena-power" data-ring="power">
        <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.25" aria-hidden="true">
          <g><circle cx="12" cy="20" r="9"/><circle cx="22" cy="8" r="5"/><circle cx="26" cy="21" r="3"/><path d="M7 20q0-5 5-5"/></g>
          <g><path d="M4 12L15 5Q27 1 29 15L28 20L16 28M12 8Q22 5 24 22"/><ellipse cx="11" cy="20" rx="8" ry="9"/><path d="M9 18q4-4 6 2t-7 4"/></g>
          <g><circle cx="16" cy="16" r="5"/><path d="M16 11V3H9m7 18v8h7m-2-13h8V9m-18 7H3v7"/></g>
        </svg>
        <span><strong data-ring="tool"></strong><span class="arena-reload"><i data-ring="load"></i></span>
        <b data-ring="use"></b> <span data-ring="state"></span> <b data-ring="swap"></b> ${tr('Switch','Skipta')}</span>
      </div>
      <div class="arena-charge"><strong data-ring="speed"></strong> km/h
        <div><span data-ring="tank"></span></div>
        <b data-ring="key"></b> ${tr('Boost','Nitró')}</div>
      <div class="arena-tip" data-ring="tip"></div>`
    for(const el of this.panel.querySelectorAll<HTMLElement>('[data-ring]')) this.fields[el.dataset.ring!]=el
    const circles=this.panel.querySelectorAll('.arena-map circle')
    this.markers=Array.from(circles).slice(3,-1) as SVGCircleElement[]
    this.stick=this.panel.querySelector('.arena-map circle:last-of-type')!
    this.arrow=this.panel.querySelector('.arena-map path')!
    ctx.hud.append(this.panel)
  }

  private simulate(dt:number,drive:Drive) {
    const lan=this.ctx.lan
    if(lan && !lan.ready()) { this.elapsed=0; return false }
    if(lan && !lan.host) {
      this.elapsed+=dt
      lan.send(drive)
      if(lan.snapshot!==this.previous) {
        this.previous=lan.snapshot
        if(this.game.receive(lan.snapshot)) this.elapsed=0
      }
      return true
    }
    this.controls[0]=drive
    if(lan) for(let i=1;i<lan.players.length;i++) {
      this.controls[i]=lan.connected(i) ? lan.input(i) ?? coast : undefined
    }
    this.game.advance(dt,this.controls)
    if(lan && (this.game.done || this.game.tick-this.transmitted>=5)) {
      lan.publish(this.game.snapshot())
      this.transmitted=this.game.tick
    }
    return true
  }

  private keyNames(dt:number) {
    this.keyAge+=dt
    if(this.keyAge<.25) return
    this.keyAge=0
    const hint=this.ctx.hint, keys=this.keys
    keys.boost=hint?.('boost') ?? 'Shift'
    keys.use=hint?.('shiftUp') ?? 'E'
    keys.swap=hint?.('shiftDown') ?? 'Q'
    keys.brake=hint?.('brake') ?? 'S'
  }

  private readout(ready:boolean,stalled:boolean) {
    const {field,time}=this.game
    const me=field[this.local], h=this.fields, keys=this.keys
    let leader=field[0]
    for(const d of field) if(d.score>leader.score) leader=d
    const left=Math.ceil(arenaDuration-time)
    const rank=this.game.place(this.local)
    label(h.place,rank+' / '+field.length)
    label(h.score,points(me.score))
    label(h.clock,time<0?'1:30':Math.floor(left/60)+':'+String(left%60).padStart(2,'0'))
    h.clock.classList.toggle('urgent',time>arenaDuration-10)
    label(h.rival,rank===1?tr('Ring outs','Ýtt út'):tr('Leader · ','Í forystu · ')+this.drivers[leader.slot].name)
    label(h.leader,rank===1 ? String(me.shoves) : points(leader.score))
    label(h.speed,String(Math.round(Math.hypot(me.vx,me.vz)*3.6)))
    label(h.key,keys.boost)
    h.tank.style.transform='scaleX('+me.charge.toFixed(3)+')'
    if(this.selected!==me.trick) {
      this.selected=me.trick
      h.power.dataset.kind=String(me.trick)
      label(h.tool,[tr('Foam blaster','Froðubyssa'),tr('Hay bale','Heyrúlla'),tr('Hay tedder','Heyþyrla')][me.trick])
    }
    const wait=Math.max(0,me.readyAt-Math.max(time,0))
    label(h.use,keys.use)
    label(h.swap,keys.swap)
    label(h.state,wait>0 ? Math.ceil(wait)+' s' : tr('Use','Nota'))
    h.load.style.transform='scaleX('+Math.max(0,1-wait/trickCooldown).toFixed(3)+')'
    h.power.classList.toggle('charging',wait>0)
    const scale=31/arenaRadius
    for(const d of field) {
      const mark=this.markers[d.slot], p=this.drivers[d.slot]
      mark.style.display=d.outUntil||d===me?'none':''
      if(d.slot===this.local) {
        this.arrow.setAttribute('transform','translate('+p.x*scale+' '+p.z*scale+') rotate('+p.yaw*180/Math.PI+')')
        this.stick.setAttribute('transform','translate('+p.x*scale+' '+p.z*scale+')')
      } else mark.setAttribute('transform','translate('+p.x*scale+' '+p.z*scale+')')
    }
    // Radar rotates with the lens so a dot on the left always means steer left.
    this.arrow.ownerSVGElement!.style.transform='rotate('+(-this.azimuth)+'rad)'
    const edge=ready && !stalled && time>=0 ? arenaEdgeTip(me,keys.brake,this.nearEdge) : ''
    const danger=!!edge
    if(danger!==this.nearEdge) {
      this.nearEdge=danger
      this.panel.classList.toggle('edge',danger)
    }
    const cue=!ready?tr('Waiting for drivers','Beðið eftir ökumönnum'):
      stalled?tr('Waiting for host','Beðið eftir gestgjafa'):
      time<0?String(Math.ceil(-time)):time<.66?tr('Go','Af stað'):
      me.outUntil?tr('Ring out','Út fyrir hringinn'):''
    label(h.cue,cue)
    h.cue.classList.toggle('long',cue.length>7)
    const bonus=me.chain && me.chainUntil-time>3.05 ? arenaAwardLabel(me.award/me.chain)+' +'+points(me.award)+'  ' : ''
    label(h.combo,!me.outUntil && !cue ? bonus+(me.chain>=2 ? '×'+me.chain+tr(' chain',' í röð'):'') : '')
    if(me.chain) h.combo.style.setProperty('--remaining',Math.min(1,Math.max(0,(me.chainUntil-time)/4.5)).toFixed(3))
    const tip = !ready || stalled?'':time<0?tr('Bump rivals out · Most points wins','Ýttu bílum út · Flest stig vinna'):
      me.outUntil?tr('Returning to the ring','Aftur inn í hringinn'):
      edge?edge:
      me.charge===0?tr('Release boost to recharge','Slepptu nitróinu til að hlaða'):
      me.chain===1?tr('Chain hits within 4.5 s','Hittu aftur innan 4,5 s'):arenaPowerTip(me.trick)
    label(h.tip,tip)
  }

  private cue(kind:ArenaDriver['trick']|'out',x:number,z:number) {
    if(!this.ctx.trick) return
    const me=this.game.field[this.local], dx=x-me.x, dz=z-me.z
    const distance=Math.hypot(dx,dz)
    if(distance>52) return
    const across=dx*Math.cos(this.azimuth)+dz*Math.sin(this.azimuth)
    this.ctx.trick(kind,1/(1+distance*.11),across/(distance+5))
  }

  update(dt:number,drive:Drive) {
    if(this.ended) return
    const ctx=this.ctx, ready=this.simulate(dt,drive)
    const {time,field}=this.game, motion=ctx.motion!==false
    const guest=ctx.lan && !ctx.lan.host
    const stalled=!!guest && this.elapsed>=1
    const lag=guest ? Math.min(.06,this.elapsed) : 0
    const lerp=guest ? -Math.expm1(-30*dt) : 1
    for(const d of field) {
      const p=this.drivers[d.slot]
      const out=!!d.outUntil
      const reset=p.off!==out || Math.hypot(d.x-p.x,d.z-p.z)>6
      const amount=reset ? 1 : lerp
      if(reset && !out) {
        p.car.resetMotion?.()
        if(d.slot===this.local) this.azimuth=d.yaw
      }
      p.x+=(d.x+d.vx*lag-p.x)*amount
      p.z+=(d.z+d.vz*lag-p.z)*amount
      p.yaw=wrapHeading(p.yaw+wrapHeading(d.yaw-p.yaw)*amount)
      const exit=out && motion ? Math.max(0,reentry-d.outUntil+time) : 0
      const distance=Math.min(exit,.5)
      const model=p.car.root
      model.visible=!out || (motion && exit<.48)
      model.position.set(p.x+d.vx*distance*.55, .006+distance*(2-8*distance), p.z+d.vz*distance*.55)
      model.rotation.set(out?distance*.3:0,-p.yaw,distance*1.43,'YXZ')
      if(model.visible) p.car.update(dt,d.speed,d.steer,d.brake,d.boosting,motion)
      const slip=Math.abs(d.vx*Math.cos(p.yaw)+d.vz*Math.sin(p.yaw))
      const strength=reset || out || !motion ? 0 : Math.min(.56,Math.max(0,
        (slip-1.2)*.082,d.impact*.62,d.brake && Math.abs(d.speed)>4?.36:0,d.boosting?.29:0))
      this.skids(time,d.slot,p.x,p.z,p.yaw,p.car.axles.rear,isTractor(d.car),strength)
      if(motion && d.impact>p.impact+.16 && !out) {
        let nearest: ArenaDriver|undefined, limit=5.6
        for(const b of field) if(b!==d && !b.outUntil) {
          const gap=Math.hypot(b.x-d.x,b.z-d.z)
          if(gap<limit) { nearest=b; limit=gap }
        }
        if(nearest && nearest.slot>d.slot) this.impact.emit((nearest.x+p.x)/2,(nearest.z+p.z)/2)
      }
      if(out && !p.off && ready && !stalled) this.cue('out',p.x,p.z)
      p.off=out
      p.impact=d.impact
    }
    this.powers(dt,motion)
    for(const burst of this.game.bursts) if(burst.id>this.lastSound) {
      this.lastSound=burst.id
      if(ready && !stalled && time-burst.at<.25) this.cue(burst.kind,burst.x,burst.z)
    }
    this.impact.draw(dt)
    const me=field[this.local], player=this.drivers[this.local]
    const turn=wrapHeading(player.yaw-this.azimuth)
    this.azimuth=wrapHeading(this.azimuth+turn*(motion?-Math.expm1(-10.2*dt):1))
    const fx=Math.sin(this.azimuth), fz=-Math.cos(this.azimuth)
    const pace=Math.abs(me.speed)
    const hit=motion ? me.impact*.13*Math.sin(time*57) : 0
    const tall=hasTallCab(me.car) || me.car.id==='rover', boom=tall?9.65:8.65
    const range=boom+(motion?pace*.04:0)
    this.eye.set(player.x-fx*range, (tall?6.35:5.25)+hit, player.z-fz*range)
    this.target.set(player.x+fx*4,.62,player.z+fz*4)
    for(const p of this.drivers) if(p.tag) {
      const x=p.x-this.eye.x, z=p.z-this.eye.z
      p.depth=x*fx+z*fz
      p.across=(-x*fz+z*fx)/Math.max(1,p.depth)
    }
    for(const p of this.drivers) if(p.tag) {
      p.tag.visible=!p.off && p.depth>9
      // In a pack, prefer the nearer car's label over two overlapping names.
      for(const q of this.drivers) if(q.tag && !q.off && q.depth>9 && q.depth<p.depth &&
        Math.abs(p.across-q.across)<.155 &&
        Math.abs((p.height-this.eye.y)/p.depth-(q.height-this.eye.y)/q.depth)<.046) {
        p.tag.visible=false
        break
      }
      if(p.tag.visible) {
        p.tag.position.set(p.x,p.height,p.z)
        const size=Math.max(2,Math.min(5.5,p.depth*.15))
        p.tag.scale.set(size,size*.3,1)
      }
    }
    this.eye.add(this.root.position)
    this.target.add(this.root.position)
    this.keyNames(dt)
    this.readout(ready,stalled)
    if(ready && !stalled) {
      ctx.grid?.(Math.max(0,-time))
      ctx.motor?.(dt,pace,drive.throttle,drive.handbrake,me.impact,me.boosting)
    }
    ctx.draw(this.eye,this.target,55+(motion && me.boosting?2:0),dt,player.car,me.speed)
    if(this.game.done) {
      this.ended=true
      const rank=this.game.place(this.local)
      const tied=field.filter(d=>d.score===me.score).length>1
      const finish=rank===1?(tied?tr('Joint first','Deildur sigur'):tr(arenaName()+' winner','Sigur í '+arenaName())):
        tr((tied?'Tied for place ':'Place ')+rank+' of '+field.length,
          (tied?'Jafnt í ':'')+rank+'. sæti af '+field.length)
      const singular=me.shoves%10===1 && me.shoves%100!==11
      const shoves=me.shoves+tr(me.shoves===1?' ring out':' ring outs',singular?' bíl ýtt út':' bílum ýtt út')
      ctx.end(finish+' · '+shoves,me.score)
    }
  }

  dispose() { this.panel.remove() }
}
