import { defs, frontArt, gummi, kolla, lights, mitt, pictograms, roomBack, roomFront, stationArt } from './bakery-art'
import { BakeFx } from './bakery-fx'
import { BURST, FEAST, OUT, SLIDE, fills, recipe, stampIds, type BakeEvent, type BakePlay, type BakeStep, type StampId } from './bakery-play'

const clamp=(t:number,a=0,b=1)=>t<a?a:t>b?b:t
const smooth=(t:number)=>{t=clamp(t);return t*t*(3-2*t)}
const out3=(t:number)=>1-(1-clamp(t))**3
const mix=(a:number,b:number,t:number)=>a+(b-a)*t
const round=(v:number,k:number)=>Math.round(v*k)/k

/** A picture moved only by CSS transform and opacity. */
export class Sprite {
  readonly x0:number
  readonly y0:number
  private readonly ox:number
  private readonly oy:number
  x:number
  y:number
  r=0
  sx=1
  sy=1
  private t=''
  private o=1
  private shown=true
  constructor(readonly el:SVGSVGElement) {
    const d=el.dataset
    this.x=this.x0=Number(d.x)
    this.y=this.y0=Number(d.y)
    this.ox=Number(d.ox)
    this.oy=Number(d.oy)
  }
  set(x:number,y:number,r=0,sx=1,sy=sx,o=1,squash=false) {
    this.x=x;this.y=y;this.r=r;this.sx=sx;this.sy=sy
    const move='translate('+round(x-this.ox,10)+'px,'+round(y-this.oy,10)+'px)'
    const turn=r?' rotate('+round(r,1000)+'rad)':''
    const size=sx!==1||sy!==1?' scale('+round(sx,1000)+','+round(sy,1000)+')':''
    const t=squash?move+size+turn:move+turn+size
    if(t!==this.t) {
      this.t=t
      this.el.style.transform=t
    }
    o=round(clamp(o),100)
    if(o!==this.o) {
      this.o=o
      this.el.style.opacity=String(o)
    }
    const shown=o>0
    if(shown!==this.shown) {
      this.shown=shown
      this.el.style.visibility=shown?'':'hidden'
    }
  }
  hide() {this.set(this.x,this.y,this.r,this.sx,this.sy,0)}
  /** A point given relative to the anchor, in design coordinates. */
  point(lx:number,ly:number) {
    const c=Math.cos(this.r),s=Math.sin(this.r),x=lx*this.sx,y=ly*this.sy
    return [this.x+c*x-s*y,this.y+s*x+c*y] as const
  }
}

class Spring {
  v=0
  constructor(public x=0,private readonly k=180,private readonly c=14) {}
  to(target:number,dt:number) {
    for(let t=dt;t>0;t-=1/120) {
      const h=Math.min(t,1/120)
      this.v+=(this.k*(target-this.x)-this.c*this.v)*h
      this.x+=this.v*h
    }
    return this.x
  }
  kick(v:number) {this.v+=v}
}

// The bun's five stamps are all drawn; show one, or none on a fresh round.
export function showStamp(el:Element,stamp?:StampId,bite=false) {
  el.querySelectorAll<SVGElement>('.bk-glyph').forEach(g=>{
    const want=g.dataset.stamp===stamp?'':'none'
    if(g.style.display!==want)g.style.display=want
  })
  const b=el.querySelector<SVGElement>('.bk-bite')
  if(b&&b.style.display!==(bite?'':'none'))b.style.display=bite?'':'none'
}

type Station = {el:HTMLElement, sp:Record<string,Sprite>}
export type SceneSound = (name:string,arg?:number)=>void

const landX=(i:number)=>i<6?410+i*104:1050
const LAND_Y=712
const plateX=[483,720,957]

// The persistent kitchen: built once, then only transforms and opacity
// change per frame. No innerHTML, layout reads or measuring in update().
export class BakeScene {
  readonly stage=document.createElement('div')
  private readonly cam=document.createElement('div')
  private readonly room=document.createElement('div')
  private readonly dim=document.createElement('div')
  readonly fx=new BakeFx()
  private readonly stations={} as Record<BakeStep,Station>
  private readonly sp:Record<string,Sprite>={}
  private current:BakeStep
  private previous?:BakeStep
  private slide=1
  private time=0
  private last=0
  private shake=0
  private readonly zoom=new Spring(1,60,13)
  private readonly gummiHop=new Spring(0,200,12)
  private readonly gummiDuck=new Spring(0,90,15)
  private readonly lean=new Spring(0,60,12)
  private readonly tip=new Spring(0,140,16)
  private readonly squash=new Spring(0,260,10)
  private readonly wobble=new Spring(0,300,9)
  private readonly theta=new Spring(0,40,9)
  private thetaTarget=0
  private readonly toolX=new Spring(440,120,15)
  private readonly slam=new Spring(0,320,16)
  private readonly towel=new Spring(1,90,12)
  private readonly handAngle=new Spring(0,140,11)
  private readonly flare=new Spring(0,90,10)
  private readonly pump=new Spring(0,260,12)
  private readonly bellDrop=new Spring(-340,70,11)
  private readonly bellSwing=new Spring(0,90,2.2)
  private readonly door=new Spring(1,160,9)
  private readonly mittPress=new Spring(0,260,16)
  private readonly discs=stampIds.map(()=>new Spring(0,220,13))
  private readonly kollaRise=new Spring(0,70,11)
  private readonly basketPop=new Spring(0,150,10)
  private giggle=0
  private flip=-1
  private pop=-1
  private noseAt=-1
  private flourOnCap=false
  private pourDone=0
  private stamped=0
  private shownTool=''
  private shownDisc=-1
  private towelGone=-1
  private flights:{i:number,from:[number,number],to:[number,number],t:number,dur:number,h:number,land?:()=>void}[]=[]
  private landed:boolean[]=Array(7).fill(false)
  private bitten:number[]=[-1,-1,-1]
  private hopped=0
  private fired=0
  private kollaSaid=false
  private faceShown=''
  private pressPulse=0
  private assistT=-1
  private flashes=0

  constructor(private readonly sound:SceneSound,private readonly driverHero:()=>'aron'|'joi',step:BakeStep) {
    this.current=step
    this.stage.className='bk-stage'
    this.cam.className='bk-cam'
    this.room.className='bk-roomlayer'
    this.dim.className='bk-dim'
    const back=document.createElement('div')
    back.className='bk-layer'
    // Kolla leans in over the window sill: in front of the frame, cut at the sill.
    back.innerHTML=defs()+roomBack()+[0,1,2,3].map(lights).join('')+'<div class="bk-kolla">'+kolla()+'</div>'+gummi()
    const front=document.createElement('div')
    front.className='bk-layer'
    front.innerHTML=roomFront()
    this.room.append(back,front)
    this.cam.append(this.room)
    for(const s of recipe) {
      const el=document.createElement('div')
      el.className='bk-station'
      el.dataset.station=s
      el.innerHTML=stationArt(s)
      el.hidden=s!==step
      this.stations[s]={el,sp:this.collect(el)}
      this.cam.append(el)
    }
    const layer=document.createElement('div')
    layer.className='bk-layer bk-front'
    layer.innerHTML=frontArt()+mitt('mitt-aron','blue',.82)+mitt('mitt-joi','red',1.12)+pictograms()
    this.cam.append(layer,this.dim,this.fx.canvas)
    this.stage.append(this.cam)
    Object.assign(this.sp,this.collect(back),this.collect(layer))
    for(const i of [0,1,2,3,4,5,6])this.sp['fly'+i].hide()
    this.sp.basket.hide()
    this.sp['gummi-hand'].hide()
    for(const name of ['gummi-flour','gummi-nose','gummi-glow'])this.sp[name].hide()
    for(const s of recipe)this.reset(s)
  }

  private collect(root:Element) {
    const out:Record<string,Sprite>={}
    root.querySelectorAll<SVGSVGElement>('[data-sp]').forEach(el=>{out[el.dataset.sp!]=new Sprite(el)})
    return out
  }

  private reset(step:BakeStep) {
    const sp=this.stations[step].sp
    for(const s of Object.values(sp))s.set(s.x0,s.y0)
    for(const [name,s] of Object.entries(sp))if(name.startsWith('raw')||name.startsWith('risen')||name.startsWith('oven-')||name.startsWith('plate-bun')||name==='tiny')showStamp(s.el)
    if(step==='mix')sp.whirl.set(720,480,0,.4,.1,0,true)
  }

  /** Stamps appear on every later picture of the six buns. */
  private paint(play:BakePlay) {
    const stamps=play.page.stamps
    const st=this.stations
    stamps.forEach((stamp,i)=>{
      for(const name of ['raw'+i,'risen'+i,'oven-raw'+i,'oven-baked'+i])showStamp(st[name.startsWith('raw')?'shape':name.startsWith('risen')?'rise':'bake'].sp[name].el,stamp)
      showStamp(this.sp['fly'+i].el,stamp)
    })
    for(let i=0;i<3;i++)showStamp(st.share.sp['plate-bun'+i].el,stamps[i])
    showStamp(this.sp.fly6.el)
  }

  resize(scale:number) {this.fx.resize(scale)}

  private enter(play:BakePlay,step:BakeStep) {
    if(step===this.current)return
    this.previous=this.current
    this.current=step
    this.slide=0
    const st=this.stations
    st[step].el.hidden=false
    this.reset(step)
    this.paint(play)
    if(step==='mix') {this.theta.x=this.thetaTarget=0}
    if(step==='shape') {this.stamped=play.page.stamps.length}
    this.zoom.x=1
  }

  private fly(i:number,from:[number,number],to:[number,number],dur:number,h:number,land?:()=>void) {
    this.flights.push({i,from,to,t:0,dur,h,land})
  }

  /** Called when the mission resumes at a saved station: no slide. */
  settle(play:BakePlay) {
    const step=play.page.step
    for(const s of recipe)this.stations[s].el.hidden=s!==step
    this.current=step
    this.previous=undefined
    this.slide=1
    this.reset(step)
    this.paint(play)
    this.stamped=play.page.stamps.length
    if(recipe.indexOf(step)>0)this.flourOnCap=true
    if(recipe.indexOf(step)>1)this.noseAt=0
    if(step==='share') {
      for(let i=0;i<7;i++) {
        this.landed[i]=true
        this.sp['fly'+i].set(landX(i),LAND_Y,0,i<6?1:1)
      }
      for(let i=0;i<play.handed;i++)this.handOver(i,true)
    }
  }

  private handOver(i:number,instant=false) {
    const plate=this.stations.share.sp['plate-bun'+i]
    const land=()=>{
      plate.set(plate.x0,plate.y0,0,1,1,1)
      this.wobble.kick(-6)
      this.sound('plate')
      this.bitten[i]=this.time+.55
    }
    this.landed[i]=false
    if(instant) {
      this.sp['fly'+i].hide()
      plate.set(plate.x0,plate.y0)
      this.bitten[i]=0
      showStamp(plate.el,undefined,true)
      return
    }
    this.fly(i,[landX(i),LAND_Y],[plate.x0,plate.y0],.6,220,land)
  }

  update(dt:number,play:BakePlay,input:{throttle:number,steer:number}) {
    this.time+=dt
    const t=this.time
    for(const e of play.events)this.event(e,play)
    if(play.page.step!==this.current&&play.phase!=='intro')this.enter(play,play.page.step)
    // ---- station slide ----
    if(this.slide<1) {
      this.slide=Math.min(1,this.slide+dt/SLIDE)
      const e=smooth(this.slide)
      this.stations[this.current].el.style.transform='translateX('+round(1440*(1-e),10)+'px)'
      if(this.previous)this.stations[this.previous].el.style.transform='translateX('+round(-1440*e,10)+'px)'
      // The room leans the other way and grows just enough to keep covering both edges.
      const lean=64*Math.sin(Math.PI*e)
      this.room.style.transform='translateX('+round(-lean,10)+'px) scale('+round(1+lean/720,10000)+')'
      if(this.slide>=1) {
        if(this.previous)this.stations[this.previous].el.hidden=true
        this.room.style.transform=''
        this.stations[this.current].el.style.transform=''
      }
    }
    const mode=play.mode, step=this.current, sp=this.stations[step].sp
    const live=mode==='live'||mode==='lead'
    const pedal=clamp(input.throttle), steer=clamp(input.steer,-1,1)
    // ---- the station's own animation ----
    const mitts={driver:[0,0,0,0] as number[],helper:[0,0,0,0] as number[]}
    switch(step) {
      case 'pour': this.pour(dt,play,sp,pedal,mitts); break
      case 'mix': this.mixing(dt,play,sp,steer,mitts); break
      case 'knead': this.knead(dt,play,sp,mitts); break
      case 'shape': this.shape(dt,play,sp,mitts); break
      case 'rise': this.rise(dt,play,sp,pedal,mitts); break
      case 'bake': this.bake(dt,play,sp,pedal,mitts); break
      case 'share': this.share(dt,play,sp,mitts); break
    }
    this.flights=this.flights.filter(f=>{
      f.t+=dt
      const u=clamp(f.t/f.dur), s=this.sp['fly'+f.i]
      const x=mix(f.from[0],f.to[0],u), y=mix(f.from[1],f.to[1],u)-f.h*4*u*(1-u)
      s.set(x,y,(u-.5)*(f.i%2?1.2:-1.2)*Math.sin(Math.PI*u),1,1,1)
      if(u<1)return true
      f.land?.()
      return false
    })
    // ---- Gummi behind the counter ----
    const g=this.sp
    const duck=this.gummiDuck.to(step==='share'||play.phase==='outro'||play.phase==='done'?330:0,dt)
    const hop=this.gummiHop.to(0,dt)
    const leanTo=this.lean.to(step==='bake'?-.08:step==='share'?0:-.04,dt)
    const bob=Math.sin(t*2.2)*4
    const gy=412+duck
    g.gummi.set(1290,gy+hop*.4,leanTo*.5)
    const [hx,hy]=[1290+Math.sin(leanTo)*-60,240+duck+hop+bob]
    g['gummi-head'].set(hx,hy,leanTo+Math.sin(t*1.3)*.03)
    g['gummi-flour'].set(hx-6,hy-112,leanTo,1,1,this.flourOnCap?1:0)
    g['gummi-nose'].set(hx+9,hy-12,0,.55,.55,this.noseAt>=0&&t>=this.noseAt?1:0)
    const glow=step==='bake'?.25+.5*play.notches/5+this.flare.x*.4:mode==='burst'?1:0
    g['gummi-glow'].set(hx-20,hy+10,0,1,1,glow*(1-duck/330))
    // ---- mitts: the driver's seat holds and steers, the helper presses ----
    const driverIsAron=this.driverHero()!=='joi'
    const placeMitt=(name:string,m:number[])=>{
      const s=this.sp[name]
      const show=(play.phase==='drive'&&(live||mode==='show'||mode==='bell'||mode==='slide'))||play.phase==='outro'
      const wave=play.phase==='outro'?Math.sin(t*6+(name==='mitt-joi'?1:0))*.3:0
      s.set(m[0],m[1]+(this.slide<1?(1-smooth(this.slide))*200:0),m[2]+wave,1,1,show&&m[3]!==0?1:0)
    }
    if(play.phase==='outro') {
      mitts.driver=[560,470+Math.sin(t*5)*16,-.2,1]
      mitts.helper=[880,470+Math.cos(t*5)*16,.2,1]
    }
    placeMitt(driverIsAron?'mitt-aron':'mitt-joi',mitts.driver)
    placeMitt(driverIsAron?'mitt-joi':'mitt-aron',mitts.helper)
    // Gummi's hand helps an idle child once every 6 s.
    const assist=this.assistT>=0?t-this.assistT:9
    const handT=assist<1.1?Math.sin(Math.PI*clamp(assist/1.1)):0
    const [ax,ay]=this.focus(step,play)
    this.sp['gummi-hand'].set(mix(1500,ax+60,handT),mix(900,ay+40,handT),-.3+handT*.2,1,1,handT>0?1:0)
    // ---- pictogram: the wanted input, beside the thing it moves ----
    this.pictos(play,dt,t)
    // ---- feast ----
    if(play.phase==='outro'||play.phase==='done')this.feast(dt,play)
    else {
      this.sp.kolla.set(720,560,0,1,1,0)
    }
    // ---- camera: push-in on a new station, shakes, the bell punch-in ----
    let zoom=1,fx=720,fy=480
    if(mode==='live'||mode==='lead')zoom=1.045
    if(mode==='bell') {zoom=1.08;fx=900;fy=330}
    if(mode==='burst') {
      zoom=play.clock<.3?1.12:play.clock<1?1.04:1
      fx=play.clock<.3?1040:720
      fy=play.clock<.3?300:520
    }
    if(play.phase==='outro')zoom=1
    const z=this.zoom.to(zoom,dt)
    this.shake=Math.max(0,this.shake-dt)
    const sx=this.shake>0?(Math.random()-.5)*10*this.shake/.12:0, sy=this.shake>0?(Math.random()-.5)*8*this.shake/.12:0
    this.cam.style.transform='translate('+round(fx*(1-z)+sx,10)+'px,'+round(fy*(1-z)+sy,10)+'px) scale('+round(z,1000)+')'
    this.dim.style.opacity=String(step==='rise'&&live?.28:mode==='bell'?.18:0)
    this.fx.update(dt)
  }

  /** Where the current job is, for Gummi's helping hand. */
  private focus(step:BakeStep,play:BakePlay):[number,number] {
    switch(step) {
      case 'pour': return [720,440]
      case 'mix': return [760,460]
      case 'knead': return [760,470]
      case 'shape': return [this.toolX.x,470]
      case 'rise': return [760,470]
      case 'bake': return play.mode==='bell'?[1040,300]:[720,262]
      case 'share': return [720,560]
    }
  }

  private event(e:BakeEvent,play:BakePlay) {
    const s=this.sound, fx=this.fx
    switch(e.kind) {
      case 'beat':
        if(e.hero)this.gummiHop.kick(-260)
        this.pressPulse=1
        break
      case 'tap':
        this.pressPulse=.6
        this.mittPress.kick(14)
        s('tap')
        break
      case 'assist':
        this.assistT=this.time
        break
      case 'show':
        this.gummiHop.kick(-520)
        if(e.step==='pour') {this.flourOnCap=true;fx.flour(1290,140,18,1.2);s('poof')}
        if(e.step==='mix') {
          fx.arc('drop',740,450,1294,262,.55,26)
          this.noseAt=this.time+.55
          s('whirl')
        }
        if(e.step==='knead')s('giggle')
        if(e.step==='shape') {this.pop=this.time;s('tiny')}
        if(e.step==='rise') {this.towelGone=this.time;fx.sparks(720,430,30,520);s('towel')}
        break
      case 'flip':
        this.flip=this.time
        s('flip')
        break
      case 'stamp':
        this.slam.kick(-1400)
        this.stamped=play.page.stamps.length
        this.paint(play)
        this.shake=.12
        s('stamp',stampIds.indexOf(e.stamp))
        break
      case 'choose':
        this.discs[stampIds.indexOf(e.stamp)].kick(-700)
        s('choose',stampIds.indexOf(e.stamp))
        break
      case 'notch':
        this.flare.kick(9)
        this.pump.kick(-14)
        fx.sparks(720,560,10,300)
        s('notch',e.notch)
        break
      case 'bell':
        this.bellDrop.x=-340
        s('bell-ready')
        break
      case 'ring':
        this.bellSwing.kick(9)
        fx.sparks(1040,300,24,500)
        fx.glow(1040,300,260,.6)
        s('ring')
        break
      case 'station':
        if(e.step==='share') {
          for(const i of [0,1,2])this.stations.share.sp['plate-bun'+i].hide()
          this.bitten=[-1,-1,-1]
        }
        break
      case 'hand':
        this.handOver(e.index)
        break
      case 'feast':
        this.fired=0
        this.hopped=0
        this.kollaSaid=false
        break
      case 'firework':
        this.firework(play,play.page.stamps[Math.floor(Math.random()*6)]??'star')
        break
      case 'skip': case 'indoors': case 'out': case 'done': case 'live': case 'hint': break
    }
  }

  private firework(play:BakePlay,stamp:StampId) {
    const i=this.fired%6
    const x=470+((i*173)%500), y=150+((i*71)%150)
    this.fx.firework(stamp,x,700,x+(Math.random()-.5)*60,y)
    this.sound('firework',i)
  }

  private pour(dt:number,play:BakePlay,sp:Record<string,Sprite>,pedal:number,m:{driver:number[],helper:number[]}) {
    const beats=play.page.beats, live=play.mode==='live'
    const k=Math.min(2,Math.floor(beats/2))
    const want=live&&play.page.beats<6?Math.max(pedal,this.pressPulse*.7):0
    this.pressPulse=Math.max(0,this.pressPulse-dt*2.2)
    const tip=clamp(this.tip.to(want,dt),-.1,1.15)
    if(k>this.pourDone&&live) {
      this.pourDone=k
      this.fx.flour(720,470,12,.8)
      this.sound(k===1?'milk':k===2?'egg':'done')
    }
    if(play.mode==='show'&&this.pourDone<3) {this.pourDone=3}
    const gone=(i:number)=>i<k||play.mode==='show'
    // Flour sack: lifts and tips over the bowl as far as the pedal goes.
    const sack=sp.sack, jug=sp.jug
    const a=k===0?tip:0
    if(gone(0))sack.set(mix(sack.x,250,dt*4),mix(sack.y,640,dt*4),0,1,1,mix(1,.0,clamp((sack.x-250)/-190+1)))
    else sack.set(mix(440,560,a),mix(620,440,a),a*1.25)
    const b=k===1?tip:0
    if(gone(1))jug.set(mix(jug.x,1180,dt*4),mix(jug.y,640,dt*4),0,-1,1,clamp((1180-jug.x)/170))
    else jug.set(mix(1010,900,b),mix(620,430,b),-b*1.2,-1,1)
    const c=k===2?tip:0
    for(const i of [0,1]) {
      const egg=sp['egg'+i]
      if(gone(2))egg.set(mix(690,760,i),mix(390,384,i)-40,0,1,1,0)
      else egg.set(mix(1100+i*70,690+i*70,c),mix(600+i*6,390-i*6,c)-Math.sin(Math.PI*c)*80,c*(i?-.6:.6))
    }
    // Pour streams and puffs while tipped.
    if(live&&tip>.45) {
      if(k===0) {const [x,y]=sack.point(-6,-205);if(Math.random()<.8)this.fx.stream('puff',x,y,720-x);if(Math.random()<.15)this.fx.flour(720,450,2,.6)}
      if(k===1) {const [x,y]=jug.point(125,-163);this.fx.stream('milk',x,y,720-x)}
      if(k===2&&Math.random()<.2)this.fx.stream('yolk',720,400,0)
    }
    const level=clamp((beats+(live?tip*.9:0))/6)
    sp.level.set(720,488-level*22,0,.45+.55*level,.24*(.45+.55*level),level>0?1:0,true)
    const holder=k===0?sack.point(30,-110):k===1?jug.point(40,-90):[mix(1130,720,c),mix(620,420,c)]
    m.driver=[holder[0],holder[1],-.3+tip*.4,1]
    m.helper=[1180,560,.3,1]
  }

  private mixing(dt:number,play:BakePlay,sp:Record<string,Sprite>,steer:number,m:{driver:number[],helper:number[]}) {
    const beats=play.page.beats
    for(const e of play.events)if(e.kind==='beat'&&play.mode==='live')this.thetaTarget+=e.hero?Math.PI:Math.PI/3
    const th=this.theta.to(this.thetaTarget,dt)
    const whirl=clamp((beats-7)/6)+(play.mode==='show'?1:0)
    sp.batter.set(720,486,th*.55,1,.26,1,true)
    sp.whirl.set(720,486,th*1.6+this.time*whirl*3,.4+.6*clamp(whirl),(.4+.6*clamp(whirl))*.26,clamp(whirl),true)
    const x=720+160*Math.cos(th), y=486+30*Math.sin(th)
    sp.spoon.set(x,y,.18*steer+.12*Math.cos(th))
    const [hx,hy]=sp.spoon.point(78,-232)
    m.driver=[hx,hy,.2,1]
    m.helper=[1170,560,.3,1]
    if(play.mode==='live'&&Math.abs(this.theta.v)>2&&Math.random()<.18)this.fx.drops(x,y-10,1)
  }

  private knead(dt:number,play:BakePlay,sp:Record<string,Sprite>,m:{driver:number[],helper:number[]}) {
    for(const e of play.events)if((e.kind==='beat'||e.kind==='tap')&&play.mode==='live') {
      this.squash.kick(e.kind==='tap'?-3:e.hero?-9:-5)
      this.mittPress.kick(e.kind==='beat'&&e.hero?40:20)
      this.giggle=this.time
      this.shake=.12
      this.fx.flour(720,520,5,.5)
      this.sound(e.kind==='beat'&&e.hero?'slap':'pat')
    }
    const p=this.squash.to(0,dt)
    let y=600,r=0
    if(this.flip>=0) {
      const u=(this.time-this.flip)/.95
      if(u<1) {y-=280*Math.sin(Math.PI*u);r=Math.PI*2*smooth(u)}
      else {
        this.flip=-1
        this.squash.kick(-10)
        this.shake=.14
        this.fx.flour(720,600,16,1.1)
        this.sound('land')
      }
    }
    sp.dough.set(720,y,r,1-.22*p+.04*Math.sin(this.time*3),1+.28*p-.03*Math.sin(this.time*3))
    const face=this.time-this.giggle<.45||play.mode==='show'?'giggle':'open'
    if(face!==this.faceShown) {
      this.faceShown=face
      sp.dough.el.querySelector<SVGElement>('.bk-face-open')!.style.display=face==='open'?'':'none'
      sp.dough.el.querySelector<SVGElement>('.bk-face-giggle')!.style.display=face==='giggle'?'':'none'
    }
    const press=this.mittPress.to(0,dt)
    m.helper=[800,400+Math.max(0,press)*2.4,.2,1]
    m.driver=[560,470,-.3,1]
  }

  private shape(dt:number,play:BakePlay,sp:Record<string,Sprite>,m:{driver:number[],helper:number[]}) {
    const roll=play.mode==='slide'?0:play.mode==='lead'?clamp(play.clock/1.5):1
    sp.sheet.set(720,612,0,.35+.65*roll,1,roll<.92?1:Math.max(0,1-(roll-.92)*12))
    sp.pin.set(mix(470,1000,roll),568+Math.sin(roll*20)*4,roll*14,1,1,roll<1?1:Math.max(0,1-(play.clock-0)*3))
    const n=play.page.stamps.length
    for(let i=0;i<6;i++) {
      const b=sp['raw'+i]
      const popIn=roll>=.92
      const wob=i===n-1?this.wobble.x:0
      b.set(b.x0,b.y0,0,popIn?1+wob*.02:.2,popIn?1-wob*.03:.2,popIn?1:0)
    }
    this.wobble.to(0,dt)
    const tinyT=this.pop>=0?clamp((this.time-this.pop)/.4):0
    sp.tiny.set(sp.tiny.x0,sp.tiny.y0,0,out3(tinyT)*1.1,out3(tinyT)*1.1,tinyT>0?1:0)
    const next=Math.min(5,n)
    const tx=this.toolX.to(440+next*112,dt)
    const slam=this.slam.to(0,dt)
    const done=play.mode==='show'
    const toolY=done?mix(470,-200,clamp(play.clock/.6)):470+Math.min(0,slam)*-.1
    const down=Math.max(0,-slam)/130
    sp.tool.set(tx,toolY+down*120-0,0,1,1,roll>=.92?1:0)
    const want=stampIds[play.stamp]
    if(want!==this.shownTool) {
      this.shownTool=want
      showStamp(sp.tool.el,want)
    }
    if(play.stamp!==this.shownDisc) {
      this.shownDisc=play.stamp
      stampIds.forEach((_,i)=>{sp['disc'+i].el.querySelector<SVGElement>('.bk-disc-ring')!.style.display=i===play.stamp?'':'none'})
    }
    stampIds.forEach((_,i)=>{
      const pick=i===play.stamp
      const k=this.discs[i].to(0,dt)
      sp['disc'+i].set(500+i*110,(pick?284:302)+k*.06,0,(pick?1.18:.86)-k*.0008,(pick?1.18:.86)-k*.0008,done?Math.max(0,1-play.clock*2):roll>=.5?1:0)
    })
    m.helper=[tx+10,toolY-120+down*120,.1,roll>=.92&&!done?1:0]
    m.driver=[500+play.stamp*110,400,-.2,roll>=.92&&!done?1:0]
  }

  private rise(dt:number,play:BakePlay,sp:Record<string,Sprite>,pedal:number,m:{driver:number[],helper:number[]}) {
    const beats=play.page.beats, live=play.mode==='live'
    const grow=beats/16
    const target=1+.5*grow+(live?.07*pedal-.03*(1-pedal):0)
    const s=this.towel.to(target,dt)
    if(this.towelGone>=0) {
      const u=(this.time-this.towelGone)/.9
      sp.towel.set(720+u*600,600-u*620+u*u*300,u*3,1+.2*u,s,1-u)
    } else sp.towel.set(720,600,0,1+.06*grow,s+.012*Math.sin(this.time*2.6))
    const shown=this.towelGone>=0?out3((this.time-this.towelGone)/.45):0
    for(let i=0;i<6;i++) {
      const b=sp['risen'+i]
      b.set(b.x0,b.y0,0,.7+.4*shown,.7+.4*shown,shown)
    }
    if(live&&pedal>.12&&Math.random()<.08)this.fx.steam(720,470,1)
    m.driver=[700,470+30*s*pedal-20*grow,-.1,this.towelGone>=0?0:1]
    m.helper=[1170,560,.3,1]
  }

  private bake(dt:number,play:BakePlay,sp:Record<string,Sprite>,pedal:number,m:{driver:number[],helper:number[]}) {
    const n=play.notches, mode=play.mode
    const flare=this.flare.to(0,dt)
    const flick=Math.sin(this.time*13)*.03+Math.sin(this.time*7.7)*.04
    const burstT=mode==='burst'?play.clock:-1
    sp.fire.set(720,560,0,1+flick+flare*.02,1+flick+flare*.03,clamp(.45+.1*n+flare*.05+(burstT>=0?.4:0)))
    const baked=clamp(n/5)
    const launched=burstT>=.45
    for(let i=0;i<6;i++) {
      sp['oven-raw'+i].set(sp['oven-raw'+i].x0,sp['oven-raw'+i].y0+Math.sin(this.time*3+i)*1.5,0,1+.04*baked,1+.04*baked,launched?0:1)
      sp['oven-baked'+i].set(sp['oven-baked'+i].x0,sp['oven-baked'+i].y0+Math.sin(this.time*3+i)*1.5,0,1+.04*baked,1+.04*baked,launched?0:baked)
    }
    const doorOpen=burstT>=.3
    const d=this.door.to(doorOpen?-.22:1,dt)
    sp.door.set(720,720,0,1,d)
    if(doorOpen&&burstT-dt<.3) {
      this.fx.glow(720,560,700,.7)
      this.fx.sparks(720,560,40,700)
      this.fx.steam(720,500,6)
      this.shake=.25
      this.flashes++
      this.sound('burst')
      for(let i=0;i<7;i++) {
        const from:[number,number]=[560+(i%6)*64,620]
        this.flights.push({i,from,to:[landX(i),LAND_Y],t:-.15-i*.07,dur:.85,h:380+(i%3)*60,land:()=>{
          this.landed[i]=true
          this.fx.flour(landX(i),LAND_Y-10,4,.4)
          this.sound('land-bun',i)
        }})
      }
    }
    this.handAngle.to(n*Math.PI*2/5,dt)
    sp.hand.set(720,262,this.handAngle.x)
    sp.dial.set(720,262,0,1+flare*.004,1+flare*.004)
    const pump=this.pump.to(0,dt)
    sp.bellows.set(1110,470,-.2+pump*.02,1+pump*.03,1-pump*.04)
    if(mode==='live'&&Math.random()<.04)this.fx.steam(720,430,1)
    // The brass bell swings down and glows until it is rung.
    const bellIn=mode==='bell'||mode==='burst'
    const drop=this.bellDrop.to(bellIn?40:-340,dt)
    const swing=this.bellSwing.to(0,dt)+(mode==='bell'?Math.sin(this.time*2.4)*.06:0)
    sp.bell.set(1040,drop,swing)
    const [bx,by]=sp.bell.point(0,-260+270)
    const pulse=mode==='bell'?.6+.4*Math.sin(this.time*5):mode==='burst'?clamp(1-play.clock):0
    sp['bell-glow'].set(bx,by,0,.8+.3*pulse,.8+.3*pulse,pulse)
    m.driver=[720+Math.cos(this.handAngle.x-1.2)*70,262+Math.sin(this.handAngle.x-1.2)*70+30,.2,mode==='live'?1:0]
    m.helper=mode==='bell'?[bx-90,by+60,.4,1]:[1180,600,.3,mode==='burst'?0:1]
  }

  private share(dt:number,play:BakePlay,sp:Record<string,Sprite>,m:{driver:number[],helper:number[]}) {
    const enter=play.mode==='slide'?0:1
    for(let i=0;i<3;i++) {
      const plate=sp['plate'+i]
      const has=this.bitten[i]>=0
      const happy=has?Math.sin(clamp((this.time-this.bitten[i]+.55)/.5)*Math.PI)*.08:0
      plate.set(plate.x0,plate.y0+(1-enter)*260,0,1+happy,1+happy)
      const bun=sp['plate-bun'+i]
      if(this.bitten[i]>0&&this.time>=this.bitten[i]) {
        this.bitten[i]=0
        showStamp(bun.el,play.page.stamps[i],true)
        this.fx.crumbs(bun.x0+40,bun.y0-60,12)
        this.fx.heart(plate.x0+70,plate.y0-300)
        this.sound('bite',i)
        if(i===2)this.gummiHop.kick(-500)
      }
    }
    for(let i=0;i<7;i++)if(this.landed[i])this.sp['fly'+i].set(landX(i),LAND_Y+Math.sin(this.time*2+i)*1.5,0,1,1,1)
    const next=Math.min(2,play.handed)
    m.helper=[landX(next)+40,LAND_Y-120,.2,play.handed<3?1:0]
    m.driver=[200,560,-.2,0]
  }

  private feast(dt:number,play:BakePlay) {
    const f=play.feast, t=this.time
    for(let i=0;i<7;i++)if(this.landed[i]&&!this.flights.some(x=>x.i===i))this.sp['fly'+i].set(landX(i),LAND_Y+Math.sin(t*2+i)*1.5,0,1,1,1)
    // Kolla at the window, then the tiny bun is hers.
    const k=this.kollaRise.to(f>=1&&f<10.5?1:0,dt)
    const sniff=f>1.2?Math.sin(t*8)*4:0
    // Between Jói's and Gummi's plates, above Aron's: the window's free middle.
    this.sp.kolla.set(720,mix(560,306,k)+sniff,Math.sin(t*1.7)*.06,1,1,k>.02?1:0)
    if(f>=1.6&&!this.kollaSaid) {
      this.kollaSaid=true
      this.sound('bleat')
    }
    if(f>=2.3&&this.landed[6]) {
      this.landed[6]=false
      this.fly(6,[landX(6),LAND_Y],[720,318],.8,260,()=>{
        this.sp.fly6.hide()
        this.fx.crumbs(720,318,10)
        this.fx.heart(800,220)
        this.sound('bite',3)
      })
    }
    // Fireworks in the shapes they stamped, in the order they stamped them.
    while(this.fired<6&&f>=3+this.fired*1.05) {
      this.firework(play,play.page.stamps[this.fired]??'star')
      this.fired++
    }
    // Three buns hop into the basket for the neighbours.
    const pop=this.basketPop.to(f>=5.4?1:0,dt)
    this.sp.basket.set(250,690,0,pop,pop,pop>.02?1:0)
    while(this.hopped<3&&f>=6+this.hopped*.55) {
      const i=3+this.hopped
      this.landed[i]=false
      this.fly(i,[landX(i),LAND_Y],[200+this.hopped*50,640],.6,200,()=>{
        this.sp['fly'+i].set(200+(i-3)*50,640,0,.9,.9,1)
        this.basketPop.kick(-3)
        this.sound('hop',i)
      })
      this.hopped++
    }
  }

  private pictos(play:BakePlay,dt:number,t:number) {
    const step=this.current, mode=play.mode
    const live=mode==='live'
    const want:Record<string,[number,number]|undefined>={}
    if(live) {
      if(step==='pour'||step==='rise'||(step==='bake'&&play.page.beats<fills.bake))want.pedal=step==='bake'?[440,250]:step==='pour'?[560,300]:[1010,430]
      if(step==='mix')want.steer=[720,330]
      if(step==='shape')want.steer=[1080,300]
      if(step==='knead')want.button=[960,400]
      if(step==='shape')want.button=[this.toolX.x+170,470]
      if(step==='share'&&play.handed<3)want.button=[landX(Math.min(2,play.handed))+40,560]
    }
    if(mode==='bell')want.button=[880,250]
    const grow=1+.22*play.hintLevel
    for(const kind of ['pedal','steer','button']) {
      const s=this.sp['picto-'+kind], at=want[kind]
      if(!at) {s.set(s.x,s.y,0,.6,.6,0);continue}
      const bounce=Math.abs(Math.sin(t*(3+play.hintLevel)))*8*grow
      s.set(at[0],at[1]-bounce,0,grow,grow,1)
    }
  }
}
