import * as T from 'three'
import type { Track } from '../types'
import type { Instruments } from './dials'
import type { CabinLight } from './material'
import { drawSign } from './pictures'
import { lampsFor, Signals, type Reading, type Sign } from './signals'

// The live faces of the dash: the instruments behind the wheel and, in a
// newer car, the screen in the middle. Both are small canvases that are only
// repainted when something on them has moved.

export interface Song { artist:string, title:string }

/** How much of its lap a car has driven, in whole hundredths: nothing yet on the grid before the line, and never a hundred. */
export const lapShare=(distance:number, length:number)=>Math.min(99,Math.round(100*(Math.max(0,distance)%length)/length))

const face='"Barlow Condensed","Barlow","Helvetica Neue",Arial,sans-serif'
const tau=2*Math.PI

abstract class Panel {
  readonly texture:T.Texture
  protected readonly g?:CanvasRenderingContext2D
  protected readonly w:number
  protected readonly h:number
  constructor(w:number,h:number) {
    this.w=w; this.h=h
    if (typeof document==='undefined') { this.texture=new T.DataTexture(new Uint8Array(4),1,1); return }
    const canvas=document.createElement('canvas')
    canvas.width=w; canvas.height=h
    this.g=canvas.getContext('2d',{alpha:false}) ?? undefined
    this.texture=new T.CanvasTexture(canvas)
    this.texture.colorSpace=T.SRGBColorSpace
    this.texture.anisotropy=8
  }
  protected done() { this.texture.needsUpdate=true }
  dispose() { this.texture.dispose() }
}

/** The instruments of a machine that has a screen for them: revs around the gear, speed, the bottle, and the lamps when they have something to say. */
export class Cluster extends Panel implements Instruments {
  private last=''
  private wait=0
  private clock=0
  private readonly signals:Signals
  constructor(private readonly accent:string, light:CabinLight) { super(1024,384); this.signals=new Signals(light) }

  reset() { this.signals.reset(); this.last='' }

  update(dt:number, r:Reading) {
    this.signals.update(dt,r)
    this.clock+=dt
    const g=this.g
    if (!g) return
    this.wait-=dt
    const lamps=lampsFor(r,this.clock), sweep=this.signals.sweep
    const key=[Math.round(r.speed*3.6),r.gear,Math.round(r.rpm/45),Math.round(r.nitro*40),r.boost,r.place,Math.round(sweep*60),...shown.map(s=>lamps[s])].join()
    if (key===this.last || (this.wait>0 && this.last)) return
    // Thirty repaints a second read as continuous.
    this.wait=1/31
    this.last=key
    this.paint(g,r,lamps,sweep)
    this.done()
  }

  private paint(g:CanvasRenderingContext2D, r:Reading, lamps:ReturnType<typeof lampsFor>, sweep:number) {
    const {w,h}=this, cx=w/2, cy=h*.55, R=h*.49, hot=r.rpm>r.redline*.93
    const back=g.createLinearGradient(0,0,0,h)
    back.addColorStop(0,'#04060a'); back.addColorStop(1,'#0b121b')
    g.fillStyle=back; g.fillRect(0,0,w,h)
    const wash=g.createRadialGradient(cx,cy,R*.2,cx,cy,R*2)
    wash.addColorStop(0,r.boost ? 'rgba(60,220,255,.55)' : hot ? 'rgba(255,60,30,.50)' : 'rgba(255,110,50,.20)'); wash.addColorStop(1,'rgba(0,0,0,0)')
    g.fillStyle=wash; g.fillRect(0,0,w,h)
    // Slats round the gear: blue, then the colour of the machine, then red.
    const from=.76*Math.PI, over=1.48*Math.PI, count=54, revs=Math.max(sweep,Math.min(1,r.rpm/(r.redline*1.05)))
    for (let i=0;i<count;i++) {
      const v=(i+.5)/count, a=from+over*v, on=v<=revs, wide=over/count*.36, grow=on ? 1+.05*v : 1
      g.fillStyle=on ? (r.boost ? '#5fe8ff' : v>.86 ? '#ff3420' : v>.55 ? this.accent : '#ffffff') : v>.86 ? '#451411' : '#1b2632'
      g.beginPath(); g.arc(cx,cy,R*.98*grow,a-wide,a+wide); g.arc(cx,cy,R*(.74-.06*v),a+wide,a-wide,true); g.closePath(); g.fill()
    }
    g.textAlign='center'; g.textBaseline='middle'
    g.fillStyle=hot ? '#ff4a30' : '#ffffff'; g.font='italic 800 206px '+face
    g.fillText(r.gear ? String(r.gear) : 'N',cx-6,cy+8)
    g.textAlign='right'; g.fillStyle='#ffffff'; g.font='italic 800 170px '+face
    g.fillText(String(Math.round(r.speed*3.6)),cx-R*1.18,h*.44)
    g.font='600 34px '+face; g.fillStyle='#93a2b4'; g.fillText('km/h',cx-R*1.24,h*.75)
    // The place in its box beside it.
    const first=r.place===1 && r.field>1
    g.fillStyle=first ? '#ffd02e' : '#223040'; g.beginPath(); g.roundRect(34,h*.65,96,h*.24,14); g.fill()
    g.textAlign='center'; g.fillStyle=first ? '#17120a' : '#ffffff'; g.font='italic 800 78px '+face; g.fillText(String(r.place),80,h*.78)
    // The bottle: it fills from its foot.
    const x=cx+R*1.42, top=h*.20, foot=h*.88, wide=92
    g.fillStyle='#d4dbe3'; g.fillRect(x+wide*.36,top-26,wide*.28,20); g.fillStyle='#e0321f'; g.fillRect(x+wide*.22,top-40,wide*.56,14)
    g.beginPath(); g.roundRect(x,top-8,wide,foot-top+8,[38,38,16,16]); g.fillStyle='#152230'; g.fill(); g.lineWidth=6; g.strokeStyle='#d4dbe3'; g.stroke()
    g.save(); g.clip()
    const level=foot-(foot-top)*r.nitro
    g.fillStyle=r.boost ? '#e9fdff' : '#1fc4ff'; g.fillRect(x,level,wide,foot-level)
    g.fillStyle='rgba(255,255,255,.28)'; g.fillRect(x+13,top-8,14,foot-top+8)
    g.restore()
    const icon=(s:Sign,ix:number,iy:number,size:number,ink?:string)=>{ g.save(); g.translate(ix,iy); g.scale(size/24,size/24); drawSign(g,s,ink); g.restore() }
    icon('flame',x+wide*.5-26,h*.44,52,r.boost ? '#0a6f9a' : r.nitro>.12 ? '#ffffff' : '#46586a')
    // Whatever has something to say stands at the far end.
    let y=h*.10
    for (const s of ['shield','skid','flag','beam'] as const) if (lamps[s]) { icon(s,w-88,y,58); y+=78 }
    if (lamps.left) icon('left',cx-R*1.02,h*.02,62)
    if (lamps.right) icon('right',cx+R*.72,h*.02,62)
    if (r.danger) {
      if (lamps.rocket) { g.fillStyle='rgba(214,24,12,.94)'; g.beginPath(); g.roundRect(x-34,8,w-x+26,h-16,26); g.fill(); icon('rocket',x+4,h*.16,h*.68,'#ffffff') }
      else { g.strokeStyle='#ff2a1c'; g.lineWidth=10; g.beginPath(); g.roundRect(x-34,8,w-x+26,h-16,26); g.stroke() }
    }
  }
}
const shown:readonly Sign[]=['rocket','shield','skid','flag','beam','left','right']

export interface Dot { distance:number, lateral:number, self:boolean, gone:boolean, paint?:string }

/** The road from above with everybody on it, the place one holds, and the song that plays. */
export class CentreScreen extends Panel {
  private wait=0
  private track?:Track
  private ground?:HTMLCanvasElement
  private route:{x:number,y:number}[]=[]
  private box={x:0,z:0,s:1}
  constructor(private readonly accent:string) { super(768,336) }

  update(dt:number, track:Track, dots:readonly Dot[], song:Song|undefined, beat:number, r?:Reading) {
    const g=this.g
    if (!g) return
    this.wait-=dt
    if (this.wait>0) return
    this.wait=1/15
    const {w,h}=this, mapW=w*.60, self=dots.find(d=>d.self)
    if (this.track!==track) this.survey(track,mapW,h)
    if (this.ground) g.drawImage(this.ground,0,0)
    if (self) {
      // The piece of road already driven on this lap.
      const share=lapShare(self.distance,track.length)/100, n=this.route.length-1
      g.lineJoin=g.lineCap='round'; g.strokeStyle=this.accent; g.lineWidth=11
      g.beginPath(); for (let i=0;i<=Math.floor(share*n);i++) { const p=this.route[i]; if (i) g.lineTo(p.x,p.y); else g.moveTo(p.x,p.y) } g.stroke()
    }
    const spot=(d:number)=>{ const p=track.at(d).position; return [(p.x-this.box.x)*this.box.s+mapW/2,(p.z-this.box.z)*this.box.s+h/2] as const }
    for (const d of dots) {
      if (d.gone || d.self) continue
      const [x,y]=spot(d.distance)
      g.fillStyle='#0a0d12'; g.beginPath(); g.arc(x,y,11.5,0,tau); g.fill()
      g.fillStyle=d.paint ?? '#9fb2c6'; g.beginPath(); g.arc(x,y,8.5,0,tau); g.fill()
      g.fillStyle='rgba(255,255,255,.45)'; g.beginPath(); g.arc(x-2.5,y-3,2.8,0,tau); g.fill()
    }
    if (self) {
      const [x,y]=spot(self.distance), [ax,ay]=spot(self.distance+9), a=Math.atan2(ay-y,ax-x), pulse=1+.10*Math.sin(beat*6)
      g.save(); g.translate(x,y); g.fillStyle='rgba(255,255,255,.18)'; g.beginPath(); g.arc(0,0,27*pulse,0,tau); g.fill()
      g.rotate(a); g.fillStyle='#fff'; g.strokeStyle='#0a0d12'; g.lineWidth=5; g.lineJoin='round'
      g.beginPath(); g.moveTo(22,0); g.lineTo(-14,15); g.lineTo(-7,0); g.lineTo(-14,-15); g.closePath(); g.stroke(); g.fill()
      g.fillStyle=self.paint ?? this.accent; g.beginPath(); g.moveTo(14,0); g.lineTo(-7.5,8.5); g.lineTo(-3,0); g.lineTo(-7.5,-8.5); g.closePath(); g.fill(); g.restore()
    }
    // The place, as large as it goes, and a stand of blocks that says the same without a number.
    const x=mapW+6
    if (r) {
      const first=r.place===1
      g.textBaseline='alphabetic'; g.textAlign='left'; g.fillStyle=first ? '#ffd23a' : '#ffffff'; g.font='italic 800 168px '+face
      g.fillText(String(r.place),x+8,h*.52)
      // One block for everybody in the race, in the room beside the widest number there can be.
      const from=x+34+g.measureText('8'.repeat(String(r.field).length)).width, each=Math.min(17,(w-14-from)/r.field)
      for (let i=0;i<r.field;i++) { const tall=22+(r.field-i)*Math.min(9,108/r.field); g.fillStyle=i===r.place-1 ? (first ? '#ffd23a' : this.accent) : '#2a3644'; g.fillRect(from+i*each,h*.52-tall,each*.7,tall) }
      if (r.laps>1) { for (let i=0;i<Math.min(9,r.laps);i++) { g.fillStyle=i<r.lap ? '#ffffff' : '#2a3644'; g.beginPath(); g.arc(x+18+i*24,h*.62,7.5,0,tau); g.fill() } }
    }
    // The song: a bar for each beat of the picture, its name and who sings.
    for (let i=0;i<5;i++) { const high=song ? 6+26*Math.abs(Math.sin(beat*(2.1+i*.43)+i*1.9)) : 5; g.fillStyle=this.accent; g.fillRect(x+10+i*9,h*.90-high,6,high) }
    g.textAlign='left'; g.fillStyle='#fff'; fit(g,song?.title ?? 'Ingjaldssandur',x+64,h*.80,w-x-78,32,'700')
    g.fillStyle='#93a2b4'; fit(g,song?.artist ?? 'Önundarfjörður',x+64,h*.91,w-x-78,25,'500')
    if (r?.danger) {
      // No camera to show it: the picture itself says what comes.
      const on=.5+.5*Math.sin(beat*20)
      g.fillStyle='rgba('+Math.round(90+150*on)+',10,6,.94)'; g.fillRect(0,0,w,h)
      g.save(); g.translate(w/2-120,h/2-120); g.scale(10,10); drawSign(g,'rocket','#fff'); g.restore()
    }
    this.done()
  }

  private survey(track:Track, w:number, h:number) {
    this.track=track
    const points:{x:number,z:number}[]=[], n=240
    for (let i=0;i<=n;i++) { const p=track.at(track.length*i/n).position; points.push({x:p.x,z:p.z}) }
    const xs=points.map(p=>p.x), zs=points.map(p=>p.z), x0=Math.min(...xs), x1=Math.max(...xs), z0=Math.min(...zs), z1=Math.max(...zs)
    this.box={x:(x0+x1)/2,z:(z0+z1)/2,s:Math.min((w-76)/Math.max(1,x1-x0),(h-66)/Math.max(1,z1-z0))}
    this.route=points.map(p=>({x:(p.x-this.box.x)*this.box.s+w/2,y:(p.z-this.box.z)*this.box.s+h/2}))
    // What never changes is painted once: land, road and the line.
    const ground=this.ground ??= document.createElement('canvas')
    ground.width=this.w; ground.height=this.h
    const g=ground.getContext('2d')
    if (!g) return
    const land=g.createLinearGradient(0,0,0,this.h)
    land.addColorStop(0,'#10261f'); land.addColorStop(1,'#0a1516')
    g.fillStyle=land; g.fillRect(0,0,this.w,this.h)
    g.strokeStyle='rgba(140,220,180,.07)'; g.lineWidth=2
    for (let r=40;r<560;r+=34) { g.beginPath(); g.ellipse(w*.24,h*1.05,r*1.25,r*.8,-.3,0,tau); g.stroke() }
    const line=new Path2D()
    this.route.forEach((p,i)=>{ if (i) line.lineTo(p.x,p.y); else line.moveTo(p.x,p.y) })
    g.lineJoin=g.lineCap='round'
    g.strokeStyle='rgba(0,0,0,.55)'; g.lineWidth=27; g.stroke(line)
    g.strokeStyle='#3c4a57'; g.lineWidth=20; g.stroke(line)
    g.strokeStyle='#e9eef4'; g.lineWidth=11; g.stroke(line)
    const [a,b]=this.route, turn=Math.atan2(b.y-a.y,b.x-a.x)
    g.save(); g.translate(a.x,a.y); g.rotate(turn)
    for (let i=0;i<2;i++) for (let j=0;j<6;j++) { g.fillStyle=(i+j)%2 ? '#fff' : '#111'; g.fillRect(-7+i*7,-18+j*6,7,6) }
    g.restore()
    const side=g.createLinearGradient(w,0,this.w,0)
    side.addColorStop(0,'#0c1118'); side.addColorStop(1,'#141c27')
    g.fillStyle=side; g.fillRect(w,0,this.w-w,this.h)
    g.fillStyle='#1d2835'; g.fillRect(w,this.h*.68,this.w-w,2)
  }
}
function fit(g:CanvasRenderingContext2D, text:string, x:number, y:number, wide:number, size:number, weight:string) {
  let s=size
  do { g.font=weight+' '+s+'px '+face; s-=2 } while (g.measureText(text).width>wide && s>18)
  g.fillText(text,x,y,wide)
}
