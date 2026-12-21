import { glyphs, stampColors } from './bakery-art'
import type { StampId } from './bakery-play'

// One 2D canvas over the kitchen for flour, batter drops, steam, crumbs,
// sparks and the stamp-shaped fireworks. At most 250 live sprites, each a
// pre-rendered picture, so a frame is a few hundred drawImage calls.
type Kind = 'puff'|'drop'|'steam'|'crumb'|'spark'|'glow'|'heart'|'shape'|'yolk'|'milk'
const MAX=250
type Rocket = {x:number,y:number,vx:number,vy:number,t:number,fuse:number,stamp:StampId}

function sprite(size:number,draw:(c:CanvasRenderingContext2D,s:number)=>void) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')!
  draw(c,size)
  return canvas
}
function soft(c:CanvasRenderingContext2D,s:number,stops:[number,string][]) {
  const g=c.createRadialGradient(s/2,s/2,0,s/2,s/2,s/2)
  for(const [at,color] of stops)g.addColorStop(at,color)
  c.fillStyle=g
  c.fillRect(0,0,s,s)
}

export class BakeFx {
  readonly canvas=document.createElement('canvas')
  private readonly c=this.canvas.getContext('2d')!
  private readonly sprites:Record<string,HTMLCanvasElement>
  private n=0
  private readonly x=new Float32Array(MAX); private readonly y=new Float32Array(MAX)
  private readonly vx=new Float32Array(MAX); private readonly vy=new Float32Array(MAX)
  private readonly life=new Float32Array(MAX); private readonly max=new Float32Array(MAX)
  private readonly size=new Float32Array(MAX); private readonly grow=new Float32Array(MAX)
  private readonly rot=new Float32Array(MAX); private readonly spin=new Float32Array(MAX)
  private readonly gravity=new Float32Array(MAX); private readonly drag=new Float32Array(MAX)
  private readonly kind:(Kind|StampId)[]=[]
  private readonly rockets:Rocket[]=[]
  private scale=1
  private drawn=false

  constructor() {
    this.canvas.className='bk-fx'
    this.canvas.setAttribute('aria-hidden','true')
    this.sprites={
      puff:sprite(64,(c,s)=>soft(c,s,[[0,'rgba(255,253,244,.95)'],[.5,'rgba(255,248,226,.6)'],[1,'rgba(255,244,214,0)']])),
      steam:sprite(64,(c,s)=>soft(c,s,[[0,'rgba(255,255,255,.5)'],[1,'rgba(255,255,255,0)']])),
      glow:sprite(64,(c,s)=>soft(c,s,[[0,'rgba(255,242,170,1)'],[.4,'rgba(255,180,60,.7)'],[1,'rgba(255,110,30,0)']])),
      drop:sprite(32,(c)=>{c.fillStyle='#fff0c4';c.strokeStyle='#c98a45';c.lineWidth=3;c.beginPath();c.ellipse(16,16,11,9,0,0,7);c.fill();c.stroke();c.fillStyle='#fff';c.beginPath();c.arc(12,12,3,0,7);c.fill()}),
      yolk:sprite(32,(c)=>{c.fillStyle='#ffb21e';c.strokeStyle='#a8560f';c.lineWidth=3;c.beginPath();c.arc(16,16,11,0,7);c.fill();c.stroke();c.fillStyle='#fff4b0';c.beginPath();c.arc(12,12,3.5,0,7);c.fill()}),
      milk:sprite(32,(c)=>{c.fillStyle='#fffdf6';c.beginPath();c.ellipse(16,16,8,12,0,0,7);c.fill()}),
      crumb:sprite(16,(c)=>{c.fillStyle='#d9913f';c.strokeStyle='#7d3d1d';c.lineWidth=2;c.beginPath();c.moveTo(3,8);c.lineTo(8,2);c.lineTo(14,7);c.lineTo(10,14);c.closePath();c.fill();c.stroke()}),
      spark:sprite(48,(c,s)=>{soft(c,s,[[0,'rgba(255,250,200,.9)'],[.25,'rgba(255,210,90,.5)'],[1,'rgba(255,150,40,0)']]);c.fillStyle='#fffbe0';c.beginPath();
        for(let i=0;i<8;i++){const a=i*Math.PI/4,r=i%2?4:22;c.lineTo(24+Math.cos(a)*r,24+Math.sin(a)*r)}c.fill()}),
      heart:sprite(48,(c)=>{c.translate(24,26);c.scale(.75,.75);c.fillStyle='#ff4d6a';c.strokeStyle='#fff3d0';c.lineWidth=5;const p=new Path2D(glyphs.heart);c.fill(p);c.stroke(p)}),
    }
    for(const id of Object.keys(glyphs) as StampId[]) {
      this.sprites[id]=sprite(256,(c,s)=>{
        c.translate(s/2,s/2)
        c.scale(3,3)
        const p=new Path2D(glyphs[id])
        c.shadowColor='rgba(255,190,60,.95)'
        c.shadowBlur=14
        c.lineWidth=5
        c.strokeStyle='#fff6c8'
        c.stroke(p)
        c.shadowBlur=0
        c.fillStyle=id==='sheep'?'#fff8e6':stampColors[id]
        c.fill(p)
        c.lineWidth=2.4
        c.strokeStyle='#ffe28a'
        c.stroke(p)
      })
    }
  }

  get live() {return this.n+this.rockets.length}

  resize(scale:number) {
    this.scale=scale
    this.canvas.width=Math.round(1440*scale)
    this.canvas.height=Math.round(800*scale)
    this.drawn=true
  }

  emit(kind:Kind|StampId,x:number,y:number,vx:number,vy:number,life:number,size:number,o:{grow?:number,gravity?:number,drag?:number,spin?:number}={}) {
    let i=this.n
    if(i>=MAX) {
      // Replace the oldest-looking particle rather than dropping the newest.
      i=0
      for(let j=1;j<MAX;j++)if(this.life[j]/this.max[j]>this.life[i]/this.max[i])i=j
    } else this.n++
    this.x[i]=x;this.y[i]=y;this.vx[i]=vx;this.vy[i]=vy;this.life[i]=0;this.max[i]=life
    this.size[i]=size;this.grow[i]=o.grow??0;this.gravity[i]=o.gravity??0;this.drag[i]=o.drag??0
    this.rot[i]=Math.random()*6.28;this.spin[i]=o.spin??0
    this.kind[i]=kind
  }

  flour(x:number,y:number,count=14,spread=1) {
    for(let i=0;i<count;i++) {
      const a=Math.random()*Math.PI*2, v=(60+Math.random()*180)*spread
      this.emit('puff',x+Math.cos(a)*10,y+Math.sin(a)*6,Math.cos(a)*v,Math.sin(a)*v*.55-60,.7+Math.random()*.6,26+Math.random()*30,{grow:70,drag:2.6,gravity:-30})
    }
  }
  stream(kind:'puff'|'milk'|'yolk',x:number,y:number,dx:number) {
    this.emit(kind,x+(Math.random()-.5)*10,y,dx*.3+(Math.random()-.5)*40,120+Math.random()*80,.45,kind==='puff'?20:14,{gravity:900,grow:kind==='puff'?20:0})
  }
  drops(x:number,y:number,count=8) {
    for(let i=0;i<count;i++)this.emit('drop',x,y,(Math.random()-.5)*420,-200-Math.random()*260,.9,12+Math.random()*10,{gravity:1300,spin:8})
  }
  arc(kind:'drop'|'crumb'|'yolk',x:number,y:number,tx:number,ty:number,time:number,size:number) {
    const g=1400
    this.emit(kind,x,y,(tx-x)/time,(ty-y)/time-g*time/2,time,size,{gravity:g,spin:6})
  }
  steam(x:number,y:number,count=3) {
    for(let i=0;i<count;i++)this.emit('steam',x+(Math.random()-.5)*60,y,(Math.random()-.5)*20,-50-Math.random()*40,1.6,30,{grow:40,gravity:-10})
  }
  crumbs(x:number,y:number,count=10) {
    for(let i=0;i<count;i++)this.emit('crumb',x,y,(Math.random()-.5)*360,-120-Math.random()*240,.9,9+Math.random()*6,{gravity:1200,spin:12})
  }
  sparks(x:number,y:number,count=16,speed=420) {
    for(let i=0;i<count;i++) {
      const a=Math.random()*Math.PI*2,v=speed*(.4+Math.random()*.6)
      this.emit('spark',x,y,Math.cos(a)*v,Math.sin(a)*v,.6+Math.random()*.5,20+Math.random()*18,{drag:2.2,gravity:180,spin:4})
    }
  }
  glow(x:number,y:number,size:number,life=.5) {this.emit('glow',x,y,0,0,life,size,{grow:size*1.5})}
  heart(x:number,y:number) {this.emit('heart',x,y,0,-90,1.2,44,{grow:20,gravity:-40})}
  /** A rocket climbs from (x, y) and bursts into the stamp's shape at height. */
  firework(stamp:StampId,x:number,y:number,tx:number,ty:number) {
    const fuse=.55
    this.rockets.push({x,y,vx:(tx-x)/fuse,vy:(ty-y)/fuse,t:0,fuse,stamp})
  }

  clear() {
    this.n=0
    this.rockets.length=0
  }

  update(dt:number) {
    const {c}=this
    for(let r=this.rockets.length-1;r>=0;r--) {
      const k=this.rockets[r]
      k.t+=dt
      k.x+=k.vx*dt
      k.y+=k.vy*dt
      this.emit('spark',k.x,k.y,(Math.random()-.5)*40,60,.35,14,{drag:1,gravity:120})
      if(k.t>=k.fuse) {
        this.rockets.splice(r,1)
        this.emit(k.stamp,k.x,k.y,0,0,1.5,60,{grow:150})
        this.glow(k.x,k.y,160,.6)
        for(let i=0;i<26;i++) {
          const a=i/26*Math.PI*2,v=320+Math.random()*120
          this.emit('spark',k.x,k.y,Math.cos(a)*v,Math.sin(a)*v,.9+Math.random()*.4,22,{drag:1.8,gravity:160,spin:3})
        }
      }
    }
    if(!this.n) {
      if(this.drawn) {
        c.setTransform(1,0,0,1,0,0)
        c.clearRect(0,0,this.canvas.width,this.canvas.height)
        this.drawn=false
      }
      return
    }
    c.setTransform(1,0,0,1,0,0)
    c.clearRect(0,0,this.canvas.width,this.canvas.height)
    this.drawn=true
    const s=this.scale
    for(let i=0;i<this.n;) {
      this.life[i]+=dt
      if(this.life[i]>=this.max[i]) {
        this.n--
        this.x[i]=this.x[this.n];this.y[i]=this.y[this.n];this.vx[i]=this.vx[this.n];this.vy[i]=this.vy[this.n]
        this.life[i]=this.life[this.n];this.max[i]=this.max[this.n];this.size[i]=this.size[this.n];this.grow[i]=this.grow[this.n]
        this.rot[i]=this.rot[this.n];this.spin[i]=this.spin[this.n];this.gravity[i]=this.gravity[this.n];this.drag[i]=this.drag[this.n]
        this.kind[i]=this.kind[this.n]
        continue
      }
      const d=Math.max(0,1-this.drag[i]*dt)
      this.vx[i]*=d
      this.vy[i]=this.vy[i]*d+this.gravity[i]*dt
      this.x[i]+=this.vx[i]*dt
      this.y[i]+=this.vy[i]*dt
      this.size[i]+=this.grow[i]*dt
      this.rot[i]+=this.spin[i]*dt
      const kind=this.kind[i], u=this.life[i]/this.max[i]
      const fade=kind==='shape'||kind in glyphs?(u<.15?u/.15:1-((u-.15)/.85)**2):kind==='spark'||kind==='glow'?1-u:u<.1?u*10:1-u*u
      const img=this.sprites[kind]
      const size=this.size[i]*s
      c.globalAlpha=Math.max(0,fade)
      c.globalCompositeOperation=kind==='spark'||kind==='glow'||kind in glyphs?'lighter':'source-over'
      c.setTransform(s,0,0,s,this.x[i]*s,this.y[i]*s)
      if(this.spin[i])c.rotate(this.rot[i])
      c.drawImage(img,-size/s/2,-size/s/2,size/s,size/s)
      i++
    }
    c.globalAlpha=1
    c.globalCompositeOperation='source-over'
  }
}
