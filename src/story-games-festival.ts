import { driverPortrait } from './driver-art'
import { tr } from './i18n'
import { box, ink, line, oval, poly, ring, star, type GameInput, type Pen, type StoryGame } from './story-game-kit'
import { sheep } from './story-games-flock'
import { noteColors, pitches } from './story-song'

const cream='#fff9e4', gold='#ffcd4c', tau=2*Math.PI
const {sin,cos,PI}=Math
const clamp=(v:number)=>Math.max(0,Math.min(1,v))
const ease=(v:number)=>v*v*(3-2*v)
const mix=(a:number,b:number,v:number)=>a+(b-a)*v

// Reuse fixed silhouettes across transforms. Animated curves pass a fresh Path2D.
const drawings=new Map<string,Path2D>()
function fixed(d:string) {
  const cached=drawings.get(d)
  if(cached)return cached
  const p=new Path2D(d)
  if(drawings.size<64)drawings.set(d,p)
  return p
}
// Never admit an in-flight wing, a steam curl or a vibrating string
// into the finite catalogue of standing poses.
function curve(d:string,moving:boolean) {
  return moving?new Path2D(d):fixed(d)
}
function paint(c:Pen,p:Path2D,fill:string|CanvasGradient,stroke=ink,width=4) {
  if(fill) {c.fillStyle=fill;c.fill(p)}
  if(stroke) {c.lineWidth=width;c.strokeStyle=stroke;c.stroke(p)}
}
function shade(c:Pen,x:number,y:number,w:number,h:number,...colors:string[]) {
  const g=c.createLinearGradient(x,y,x+w,y+h)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function glow(c:Pen,x:number,y:number,r:number,color:string) {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
  oval(c,x,y,r,r,g,'')
}

// Sæbólsvík. The same drawings appear on the bags and in the air. Even
// without colour the pull tab, narrow neck and open box read differently.
const bags=[208,480,752]
const litter=[1,2,0,2,1,0]
const fabric=[
  ['#ff8563','#d13c35','#9a263d'],
  ['#66e3ec','#168baa','#174a6f'],
  ['#ffd773','#ed942e','#b3532d'],
]

function item(c:Pen,kind:number,x:number,y:number,scale:number,turn=0) {
  c.save()
  c.translate(x,y);c.scale(scale,scale);c.rotate(turn)
  if(kind===0) {
    paint(c,fixed('M-26 -39 L26 -39 L31 -28 V29 L26 39 Q0 46 -26 39 L-31 29 V-28 Z'),
      shade(c,-31,0,62,0,'#df352a','#ff7652','#ea3a33','#a52c3b'))
    paint(c,fixed('M-30 4 Q-5 -20 30 -16 L30 -4 Q11 -6 -30 21Z'),cream,'')
    line(c,[-21,-25,-21,-16],'#ffb487',4)
    oval(c,0,-38,27,7,'#fffae3')
    oval(c,2,-38,9,3,'#81a4b4',ink,2)
    paint(c,fixed('M-25 35 Q0 42 25 35'),'','#e2eff0',5)
  } else if(kind===1) {
    paint(c,fixed('M-10 -39 L10 -39 L12 -24 Q27 -17 27 -4 V7 L24 11 L27 16 V35 Q26 49 0 42 Q-26 49 -27 35 V16 L-24 11 L-27 7 V-4 Q-27 -17 -12 -24 Z'),
      shade(c,-27,0,54,0,'#31afcf','#9ffff4','#42cdde','#167caa'))
    box(c,-14,-48,28,13,4,'#2779bd',ink,3)
    paint(c,fixed('M-27 -5 Q-4 1 27 -5 V19 Q0 27 -27 19Z'),cream,ink,2.5)
    paint(c,fixed('M-8 12 Q-9 8 0 0 Q12 12 6 16 Q-1 22 -8 12Z'),'#1680ad','')
    line(c,[-16,-14,-10,-19],cream,4)
    line(c,[-16,28,-16,34],cream,4)
  } else {
    poly(c,[-31,-20,0,-36,31,-20,0,2],'#9b522c')
    poly(c,[-31,-20,0,-5,0,40,-31,24],'#f4aa3a')
    poly(c,[0,-5,31,-20,31,24,0,40],'#d87332')
    poly(c,[-31,-20,-18,-37,10,-24,0,-5],'#ffe998')
    poly(c,[0,-5,31,-20,43,-6,12,10],'#ffcf55')
    poly(c,[0,-5,-31,-20,-43,-5,-11,11],'#ffdf79')
    line(c,[-23,10,-12,15],cream,4)
  }
  c.restore()
}

function beachBag(c:Pen,i:number,n:number,bump:number,lift:number) {
  const [light,bright,dark]=fabric[i]
  c.save()
  c.translate(bags[i],427)
  oval(c,0,2,116,15,'#77412b3b','')
  c.translate(0,-lift)
  c.scale(1+bump*.07,1-bump*.09+n*.045)
  const cloth=shade(c,-88,0,193,0,dark,bright,light,bright,dark)
  paint(c,fixed(n===2
    ?'M-10 -148 Q-108 -114 -100 -34 Q-92 2 -61 0 Q-29 14 48 5 Q103 6 100 -46 Q100 -110 12 -148Z'
    :'M-77 -144 Q-106 -67 -100 -34 Q-92 2 -61 0 Q-29 14 48 5 Q103 6 100 -46 Q102 -84 77 -144Z'),cloth)
  paint(c,fixed('M-95 -46 Q-90 -5 -48 -5 Q59 4 90 -34 Q82 9 -9 4 Q-80 5 -95 -24Z'),'#101c4635','')
  paint(c,fixed('M-84 -61 Q-81 -94 -63 -113 M55 -20 Q76 -28 82 -54'),'',light,5)
  if(n===2) {
    paint(c,fixed('M-10 -148 L-36 -170 L-10 -184 L-2 -166 L9 -185 L33 -172 L12 -148Z'),bright)
    box(c,-22,-156,44,13,6,gold,ink,3)
    line(c,[-31,-115,-10,-139],dark,4);line(c,[7,-138,38,-111],dark,4)
  } else {
    oval(c,0,-143,91,27,light)
    oval(c,0,-143,79,17,'#163349',dark,5)
    paint(c,fixed('M-88 -143 Q0 -111 88 -143 L82 -123 Q-5 -94 -82 -123Z'),bright,ink,3)
    paint(c,fixed('M-73 -130 Q-41 -120 -15 -121'),'',light,4)
  }
  oval(c,0,-61,51,48,cream,ink,3)
  c.setLineDash([5,5])
  oval(c,0,-61,45,42,'transparent',dark,2)
  c.setLineDash([])
  item(c,i,0,-60,.7)
  c.restore()
}

function shore(c:Pen,t:number,motion:boolean) {
  for(const [x,y,size] of [[65,58,.66],[843,98,.7],[897,73,.42]]) {
    c.save()
    c.translate(x+sin(t*.6+x)*26,y+sin(t+x)*5)
    c.scale(size,size)
    const flap=sin(2*t+x)*12-10
    paint(c,curve(`M-44 ${flap} Q-18 ${flap-16} 0 -4 Q24 ${flap-16} 43 ${flap} Q19 ${flap-7} 0 9 Q-23 ${flap-7} -44 ${flap}Z`,motion),cream,ink,3)
    c.restore()
  }
  for(const [x,y,r] of [[34,369,18],[923,374,24],[886,403,13],[88,435,8],[291,455,8]]) {
    oval(c,x,y,r*1.2,r*.55,'#ac745a75','')
    oval(c,x,y-r*.28,r,r*.65,'#758992',ink,2)
    oval(c,x-r*.2,y-r*.55,r*.55,r*.22,'#c1c8bd','')
  }
}

function shell(c:Pen,scale:number) {
  c.save();c.translate(bags[0],394);c.scale(scale,scale);c.rotate(-.24)
  glow(c,0,0,106,'#fff097ed')
  oval(c,0,39,51,9,'#71463245','')
  paint(c,fixed('M-12 18 L-44 -6 Q-53 -21 -37 -26 Q-33 -40 -20 -36 Q-16 -50 0 -43 Q16 -50 20 -36 Q33 -40 37 -26 Q53 -21 44 -6 L12 18 L21 33 Q0 41 -21 33Z'),
    shade(c,0,-46,0,76,cream,'#ffebc4','#ff9c75'))
  for(const i of [-2,-1,0,1,2])line(c,[i*3,15,i*17,-35+4*i*i],'#ce755f',3)
  paint(c,fixed('M-16 21 Q0 27 16 21'),'',cream,5)
  star(c,-48,-37,12,cream);star(c,43,-53,9,cream)
  c.restore()
}

// A little audience gathers in the shallows, one seal for every find.
// Leave the three landing lanes clear even when all six are here.
const shallows=[[68,181],[892,178],[345,194],[614,177],[138,168],[822,180]]
function beachSeal(c:Pen,i:number,t:number,rise:number,matched:boolean) {
  const [x,y]=shallows[i]
  const bob=sin(3*t+i)*3
  c.save();c.translate(x,y)
  oval(c,0,0,38,7,'#247f9c','#bffff8',3)
  c.scale(rise,rise)
  c.translate(0,bob-20)
  c.rotate((x<480?1:-1)*(.12+.1*sin(t*3)))
  oval(c,0,-2,29,26,i%2?'#afc5d3':'#889eb8',ink,3)
  for(const side of [-1,1]){
    oval(c,side*13,-7,5,6,ink,'')
    oval(c,side*13-1,-9,2,2,cream,'')
    oval(c,side*19,2,5,3,'#ffad97','')
    oval(c,side*6,7,10,8,cream,'')
    for(const d of [-1,1])line(c,[side*14,8+d*2,side*30,8+d*6],ink,2)
  }
  oval(c,0,2,6,4,ink,'')
  if(matched)star(c,0,-42,18,gold,ink,3)
  c.restore()
}
const bagAt=(x:number)=>Math.max(0,Math.min(2,Math.round((x-bags[0])/272)))

function pointerGlove(c:Pen) {
  paint(c,fixed('M-19 23 L-34 1 Q-39 -12 -26 -11 L-13 -1 L-13 -34 Q-13 -48 0 -43 Q5 -41 5 -34 L5 -16 Q13 -21 19 -13 Q29 -15 31 -5 Q39 -4 37 9 L29 27 Z'),cream,ink,5)
  line(c,[5,-16,5,-5],ink,3)
  line(c,[19,-13,18,-3],ink,3)
  box(c,-21,22,52,19,5,'#277ad4',ink,4)
  line(c,[-12,29,22,29],'#6ce8ff',3)
}

class Sorting implements StoryGame {
  get title() {return tr('Find the matching bag','Finndu rétta pokann')}
  get hint() {return tr('Match the picture or hold','Veldu mynd eða haltu inni')}
  total=litter.length
  score=0
  private clock=0
  private pick=1
  private drop=0
  private last=0
  private impulse=-10
  private manual=false
  private x=bags[1]
  private y=103
  private grip?:{x:number,y:number,released?:GameInput['pointer']}
  private still=0
  private matched=new Set<number>()
  note?:number

  // A partner may already have thrown the item before the finger lifts.
  release(point:NonNullable<GameInput['pointer']>) {
    if(this.grip)this.grip.released??=point
  }

  private carry(point:NonNullable<GameInput['pointer']>) {
    this.x=88+784*clamp((point.x-88)/784)
    this.y=66+154*clamp((point.y-66)/154)
    this.pick=bagAt(this.x)
  }

  update(dt:number,input:GameInput) {
    if(this.score>=this.total)return
    this.clock+=dt
    const kind=litter[this.score],point=input.pointer
    if(input.tap)this.impulse=this.clock
    if(!this.drop) {
      const grab=!this.grip&&input.tap&&input.held&&point&&point.y<180
      if(grab) {
        this.grip={x:point.x,y:point.y}
        this.still=0
      }
      if(this.grip) {
        // Follow a small hand until release. Resting a finger still plays
        // the whole page, and a second player can press to let go.
        if(this.grip.released){
          this.carry(this.grip.released)
        }else if(point&&input.held){
          // Measure accumulated travel so even a very slow drag counts.
          if(Math.hypot(point.x-this.grip.x,point.y-this.grip.y)>4){
            this.grip.x=point.x;this.grip.y=point.y
            this.still=0
          }else this.still+=dt
          this.carry(point)
          if(this.still<1&&(!input.tap||grab))return
        }
      } else {
        if(Math.abs(input.steer)>.35) {
          this.pick=input.steer<0?0:2
          this.manual=true
        } else if(this.manual)this.pick=1
        // Offer a real choice from the centre, then demonstrate the match.
        // A continuous hold still steers directly to each bag.
        else this.pick=input.held&&!input.tap||this.clock-this.last>2.4?kind:1
        this.x=mix(this.x,bags[this.pick],input.motion?clamp(dt*13):1)
        if(!input.tap&&!input.held)return
        if(input.tap&&point)this.pick=bagAt(point.x)
      }
      if(this.pick===kind&&(input.tap||this.grip||this.manual))this.matched.add(this.score)
      this.grip=undefined
      this.drop=.001
    }
    // A mismatch bounces off the rim and into the right pocket. A child
    // who recognises the symbol immediately gets the satisfying short toss.
    const before=this.drop
    this.drop+=dt/(this.pick===kind?1.08:1.53)+(input.tap&&this.drop>.01?.16:0)
    if(before<.5&&this.drop>=.5&&this.matched.has(this.score))this.note=6
    if(this.drop>=1) {
      this.y=103
      this.score++
      this.drop=0
      this.last=this.clock
      this.manual=false
      this.pick=1
      this.x=bags[this.pick]
    }
  }

  draw(c:Pen,time:number,motion:boolean) {
    const t=motion?time:0, age=time-this.last
    const reveal=this.score===this.total?(motion?ease(clamp(age*2.2)):1):0
    shore(c,t,motion)
    for(let i=0;i<this.score;i++){
      const rise=motion&&i===this.score-1?ease(clamp(age*4)):1
      const cheer=motion&&i===this.score-1?.28*sin(PI*clamp((age-.14)*1.6)):0
      beachSeal(c,i,t,rise+cheer,this.matched.has(i))
    }
    for(let i=0;i<3;i++) {
      const count=litter.slice(0,this.score).filter(k=>k===i).length
      const settled=litter[this.score-1]===i
      const rebound=i===this.pick&&i!==litter[this.score]?Math.max(0,1-Math.abs(this.drop-.38)*10):0
      const bump=motion?(settled?Math.max(0,1-age*3):0)+rebound:0
      beachBag(c,i,count,bump,i===0?reveal*116:0)
    }
    if(this.score===this.total) {
      shell(c,reveal)
      return
    }
    const kind=litter[this.score], miss=this.pick!==kind
    const bounce=miss?.38:0
    const f=clamp((this.drop-bounce)/(1-bounce))
    const u=miss?ease(f):0
    const aim=this.grip?this.x:mix(this.x,bags[this.pick],motion?ease(clamp(this.drop*4)):1)
    const x=mix(aim,bags[kind],u)
    const y=this.drop<bounce?mix(this.y,225,ease(this.drop/bounce))
      :mix(miss?225:this.y,279,ease(f))-(motion?sin(PI*f)*(miss?118:24):0)
    if(!this.drop) {
      const target=bags[kind]
      if(this.grip||age>2.4)ring(c,target,365,57,time,motion)
      if(this.grip&&miss) {
        c.save();c.setLineDash([11,14])
        c.lineDashOffset=-t*45
        line(c,[x,y,target,235],ink,8)
        line(c,[x,y,target,235],cream,4)
        c.restore()
      }
      if(!this.grip)ring(c,x,103,64,time,motion)
      if(!miss&&this.y<164&&(this.manual||this.grip||age>2.4)) {
        glow(c,target,234,54,'#fff585d2')
        const d=motion?sin(t*5)*4:0
        poly(c,[target-23,191+d,target,202+d,target+23,191+d,target+23,206+d,target,220+d,target-23,206+d],gold)
      }
    }
    const size=(1.14+Math.max(0,.14-(time-this.impulse)))*(1-ease(clamp((f-.76)/.24)))
    item(c,kind,x,y,size,motion?.12*sin(3*t)+u*tau:0)
    if(this.score===0&&!this.drop&&!this.grip&&!this.manual&&age<2.4){
      const slide=motion?ease(clamp((age-.35)/1.2)):0
      c.save()
      if(motion)c.globalAlpha=1-ease(clamp((age-1.8)*2))
      c.translate(x+50-43*slide,155+110*slide)
      c.rotate(-.35);c.scale(.85,.85)
      pointerGlove(c)
      c.restore()
    }
  }
}

// Mummi's four chord buttons let Aron write his own little tune. Hold
// alone plays a phrase. Each new note plucks the strings and lifts the sky.
const frets=[429,541,653,765]
// G, B, D, E. Kolla echoes each with a fourth or fifth in the same scale.
const bells=[4,5,6,2]
const tune=[0,1,2,1,3,2,1,0]
const fretY=(x:number)=>286-(x-400)*.118
const strum=.9,rest=.5
type Chord={key:number,at:number,onBeat:boolean}

// Each strum starts the next bounce. Wait as many beats as you like.
// A quick second tap is still a note, but the star needs time to come back.
function starReady(age:number) {
  const beats=Math.round(age/strum)
  return beats>0 && Math.abs(age-beats*strum)<=rest/2+1e-8
}

function note(c:Pen,x:number,y:number,size:number,key:number,fill:string) {
  c.save()
  c.translate(x,y);c.scale(size,size)
  c.rotate(-.15)
  const double=key%2===1
  c.translate(double?-10:0,0)
  if(double) {
    line(c,[3,10,3,-16,24,-21,24,5],fill,5)
    if(key===3)line(c,[3,-9,24,-14],fill,4)
    oval(c,17,7,9,6,fill,'')
  } else {
    line(c,[3,10,3,-21],fill,5)
    if(key===2)paint(c,fixed('M3 -22 C7 -13 22 -16 15 2 Q14 -8 3 -10Z'),fill,'')
  }
  oval(c,-4,11,10,7,fill,'')
  c.restore()
}

function aurora(c:Pen,t:number,age:number,key:number,motion:boolean) {
  // The bright lower hem ripples out from the actual fret played.
  const x0=frets[key],pulse=motion?clamp(1-age/1.4):0
  const wave=(x:number)=>85+18*cos(.009*x+t*.7)+8*sin(.024*x-t)
    -30*pulse*Math.exp(-(((Math.abs(x-x0)-age*500)/93)**2))
  const light=shade(c,0,4,0,109, '#67ffde00','#72ffee36',noteColors[key]+'bf')
  c.beginPath()
  c.moveTo(-8,-10)
  for(let x=-8;x<=968;x+=8)c.lineTo(x,wave(x))
  c.lineTo(968,-10);c.closePath()
  c.fillStyle=light;c.fill()
  for(let i=0;i<81;i++) {
    const x=i*12,y=wave(x)
    line(c,[x-15,y-51-15*sin(x),x,y],'#caffef22',4+2*cos(x))
    line(c,[x,y,x+12,wave(x+12)],noteColors[key]+'80',3)
  }
}

function cocoa(c:Pen,x:number,y:number,s:number,blue:boolean,t:number,motion:boolean) {
  c.save();c.translate(x,y);c.scale(s,s)
  const light=blue?'#67edf1':'#ff7656',dark=blue?'#0d7193':'#b92838'
  oval(c,2,0,61,11,'#19355a66','')
  paint(c,fixed('M37 -63 C95 -78 76 -12 32 -21'),'',ink,18)
  paint(c,fixed('M37 -63 C95 -78 76 -12 32 -21'),'',light,10)
  paint(c,fixed('M-47 -78 L-39 -13 Q-35 2 0 2 Q35 2 39 -13 L47 -78Z'),shade(c,-46,0,92,0,dark,light,light,dark))
  paint(c,fixed('M-34 -57 L-30 -24'),'',cream,4)
  oval(c,0,-78,47,13,cream,ink,4)
  oval(c,0,-76,40,9,'#67362c','')
  for(const [dx,dy] of [[-18,-80],[11,-76],[0,-85]])box(c,dx-9,dy-5,17,11,4,cream,'#d69e76',2)
  star(c,3,-37,21,cream,dark,3)
  for(const i of [-1,1]) {
    const a=sin(t*3+i)*7
    paint(c,curve(`M${i*15} -99 q${a+12} -7 1 -13 t${a} -14`,motion),'','#fffde8b0',5)
  }
  c.restore()
}

function guitar(c:Pen,t:number,pulse:number,active:number,played:number,motion:boolean,finished:boolean) {
  oval(c,292,435,240,25,'#1f385670','')
  c.save()
  c.translate(400,286);c.rotate(-.117)
  const body=fixed('M-139 -98 C-55 -57 -54 -125 12 -105 C95 -79 95 81 15 105 C-52 125 -74 68 -140 101 C-269 178 -372 109 -366 -16 C-361 -132 -259 -174 -139 -98Z')
  c.save()
  c.translate(0,15)
  paint(c,body,'#8b3930',ink,6)
  c.restore()
  paint(c,body,shade(c,0,-143,0,152,'#fff1a0','#ffbd4b','#ee712a','#bd442a'),ink,6)
  c.save();c.scale(.971,.938);c.translate(-4,0)
  paint(c,body,'','#ffea9a',4)
  c.restore()
  paint(c,fixed('M-326 -73 Q-259 -151 -164 -95 M-340 49 Q-315 121 -231 120 M-331 57 Q-278 133 -168 96 M-187 -103 Q-123 -64 -70 -80'),
    '','#a44b283d',3)
  paint(c,fixed('M-182 60 C-122 98 -81 25 -135 -12 L-70 -9 Q-25 70 -87 76 Q-145 68 -182 60Z'),'#ab4332',ink,3)
  for(const [r,color] of [[77,'#94342c'],[70,cream],[61,'#803832'],[55,'#231d32']] as const)
    oval(c,-134,0,r,r,color,ink,2)
  for(let i=0;i<24;i++)oval(c,-134+66*cos(i*tau/24),66*sin(i*tau/24),3,3,'#a14d31','')
  box(c,-279,-63,38,126,10,'#663538',ink,4)
  box(c,-251,-47,6,94,3,cream,'')
  box(c,-57,-48,463,98,7,'#694034',ink,5)
  box(c,-55,-40,457,81,4,'#402638','')
  for(let i=0;i<10;i++)line(c,[i*45-42,-39,i*45-42,39],'#eac299',4)
  paint(c,fixed('M399 -43 L416 -55 L498 -44 L512 -15 L512 13 L498 43 L416 55 L399 43Z'),
    shade(c,407,-43,78,92,'#ffda7a','#dc7332','#ad4b2a'))
  for(const side of [-1,1])for(let i=0;i<3;i++) {
    const x=423+29*i,y=side*(64-4*i)
    line(c,[x,y,x,side*43],ink,7)
    box(c,x-11,y-7,22,14,6,'#aad6dd',ink,3)
    oval(c,x,side*25,7,7,cream,ink,3)
  }
  for(let i=0;i<6;i++) {
    const y=i*13-32.5,dy=sin(t*40+i*2)*pulse*12
    oval(c,-265,y,4,4,cream,'')
    paint(c,curve(`M-259 ${y} Q-142 ${y+dy} -57 ${y} L401 ${y} L${423+29*(i%3)} ${i<3?-25:25}`,pulse>0),'',cream,2)
  }
  // A plectrum with a sheep on it, shared with the driving log's first page.
  c.save()
  c.translate(-134,-22+pulse*44)
  c.rotate(-.12+pulse*.33)
  paint(c,fixed('M-35 -24 C-24 -42 34 -37 35 -17 Q31 5 8 37 Q1 44 -9 35 Q-33 3 -35 -24Z'),noteColors[played],cream,4)
  oval(c,0,-2,17,13,cream,ink,2)
  for(const x of [-8,7])line(c,[x,6,x,15],ink,4)
  oval(c,13,-7,8,9,ink,'');oval(c,16,-8,2,2,cream,'')
  c.restore()
  c.restore()
  frets.forEach((x,i)=>{
    const y=fretY(x),chosen=i===active
    if(chosen&&!finished)ring(c,x,y,50,t,motion)
    if(chosen||i===played&&pulse)glow(c,x,y,45+(i===played?pulse*35:0),noteColors[i]+'b0')
    oval(c,x,y+5,40,40,ink,'')
    oval(c,x,y,40,40,shade(c,0,y-40,0,69,cream,noteColors[i],noteColors[i]))
    note(c,x,y,1.38,i,ink)
  })
}

function bouncingStar(c:Pen,key:number,age:number,motion:boolean) {
  // Bounce straight away after a strum, then rest on the fret for the
  // entire response window. The next bounce starts as the pulse fades.
  const ready=!motion||starReady(age)
  const flight=age<strum?age/(strum-rest/2):((age-rest/2)%strum)/(strum-rest)
  const hop=ready?0:sin(PI*flight)**2
  const x=frets[key],fret=fretY(x),y=fret-53-30*hop
  const pulse=!motion?1:ready?.68+.32*cos(tau*age/strum):0
  if(pulse>0) {
    c.save();c.globalAlpha*=pulse
    oval(c,x,fret,39+4*pulse,39+4*pulse,'',gold,8)
    oval(c,x,fret,35+4*pulse,35+4*pulse,'',cream,3)
    for(const s of [-1,1])line(c,[x+22*s,y-6,x+31*s,y-12],cream,4)
    c.restore()
  }
  glow(c,x,y,38+12*pulse,'#ffef83d9')
  star(c,x,y,22,gold,ink,3)
}

// Kolla's little bell answers halfway between two beats, at the top of
// her jump. A free strum gets a smaller bounce and keeps its own pitch.
function dancingKolla(c:Pen,t:number,age:number,last:Chord|undefined,motion:boolean,finished:boolean) {
  const leap=motion?clamp((age-.17)/.56):0
  const lift=sin(PI*leap)*(last?.onBeat?1:.3)
  const look=last?(last.key-1.5)*.53:0
  oval(c,551,458,60-17*lift,10-3*lift,'#19355a66','')
  c.save()
  c.translate(551,416-31*lift)
  c.rotate(lift*look*.2)
  c.scale(.85,.85)
  sheep(c,0,t,last?.onBeat?leap:0,look,finished,motion&&last&&starReady(age)?1:0)
  if(last?.onBeat && lift>.1) {
    glow(c,0,29,34*lift,'#ffec66bf')
    for(const s of [-1,1])star(c,s*(57+lift*14),25-22*leap,13*lift,gold,cream,2)
  }
  c.restore()
}

// A child's own melody makes a constellation. Pitch sets its silhouette.
// Once the last note lands the light runs along their tune from left to right.
function constellation(c:Pen,song:Chord[],time:number,t:number,motion:boolean,finished:boolean) {
  const path:number[]=[]
  const skyY=(i:number)=>109-song[i].key*19+sin(t*2+i)*4
  for(let i=0;i<song.length;i++) {
    if(motion&&(time-song[i].at)*2.15<1)break
    path.push(118+i*104,skyY(i))
  }
  if(path.length>=4) {
    line(c,path,'#122c5466',7)
    line(c,path,'#fff9e4c0',2.5)
  }
  const sweep=motion&&finished?(time-song[song.length-1].at-.51)*10:-2
  song.forEach(({key,at},i)=>{
    const f=motion?ease(clamp((time-at)*2.15)):1
    const x=mix(frets[key],118+i*104,f)
    const y=mix(fretY(frets[key]),skyY(i),f)-sin(f*PI)*44
    const flash=clamp(1-Math.abs(sweep-i))
    c.save();c.translate(x,y);c.scale(1+.2*flash,1+.2*flash)
    glow(c,0,0,46,noteColors[key]+'da')
    // Every strum lights a star. Timing only changes Kolla's response.
    star(c,0,0,35,gold,ink,3)
    star(c,0,0,31,'',cream,2)
    note(c,0,0,.9,key,ink)
    c.restore()
  })
}

class Guitar implements StoryGame {
  get title() {return tr('Kolla’s song','Lagið hennar Kollu')}
  get hint() {return tr('Pick a note as the star lands or hold','Veldu nótu þegar stjarnan lendir eða haltu inni')}
  total=tune.length
  score=0
  note=0
  private clock=0
  private key=0
  private steering=0
  private heldFret=-1
  private chosen=false
  private queued=false
  private song:Chord[]=[]

  get melody() {
    if(this.score===this.total)return this.song.map(chord=>chord.key)
  }

  update(dt:number,input:GameInput) {
    if(this.score>=this.total)return
    const before=this.clock
    this.clock+=dt
    const last=this.song.at(-1)
    const age=this.clock-(last?.at??-10)
    const turning=Math.abs(input.steer)>.4?Math.sign(input.steer):0
    if(turning&&turning!==this.steering) {
      this.key=(this.key+turning+frets.length)%frets.length
      this.chosen=true
    }
    this.steering=turning

    // Choose once on contact or when sliding to a different fret. A still
    // finger keeps the rhythm while the guide or a partner picks the notes.
    const {pointer}=input
    const fret=pointer&&pointer.y>145&&pointer.y<350
      ?frets.findIndex(x=>Math.abs(x-pointer.x)<=54):-1
    if(fret>=0&&(fret!==this.heldFret||input.tap&&!input.held)) {
      this.key=fret
      this.chosen=true
    }
    if(!input.held||!pointer)this.heldFret=-1
    else if(fret>=0)this.heldFret=fret

    // Two players may press almost together. Keep one early strum, while
    // letting a player composing a melody change pitch immediately.
    if(input.tap)this.queued=true
    const changed=input.tap&&this.chosen&&this.key!==last?.key
    if(!(changed||this.queued&&age>=.3-1e-8||input.held&&age>=strum-1e-8)) {
      if(last?.onBeat && before<last.at+strum/2 && this.clock>=last.at+strum/2)this.note=bells[last.key]
      return
    }
    this.queued=this.chosen=false
    this.song.push({key:this.key,at:this.clock,onBeat:!last||!input.motion||starReady(age)})
    this.note=pitches[this.key]
    this.score++
    this.key=tune[this.score]??this.key
  }

  draw(c:Pen,time:number,motion:boolean) {
    const t=motion?time:0,last=this.song.at(-1)
    const age=time-(last?.at??-10), key=last?.key??this.key
    const pulse=motion?clamp(1-age/.48):0
    aurora(c,t,age,key,motion)
    const finished=this.score===this.total
    guitar(c,t,pulse,this.key,key,motion,finished)
    cocoa(c,781,438,1.06,true,t,motion)
    cocoa(c,680,454,.86,false,t+1,motion)
    dancingKolla(c,t,age,last,motion,finished)
    if(!finished)bouncingStar(c,this.key,last?age:time,motion)
    constellation(c,this.song,time,t,motion,finished)
  }
}

// Start by the bridge. The car remains stationary until the flag drops.
// Aron is outside waving the flag. Only Jói is in the car.
function rallyDriver() {
  if(typeof Image==='undefined')return
  const image=new Image()
  image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(driverPortrait('joi'))
  return image
}
const joi=rallyDriver()

function wheel(c:Pen,x:number,turn:number) {
  c.save()
  c.translate(x,-49);c.rotate(turn)
  oval(c,0,0,55,55,'#303648',ink,6)
  oval(c,0,0,40,40,'#566079',ink,4)
  oval(c,0,0,36,36,ink,'#cfdfeb',3)
  for(let i=0;i<8;i++) {
    c.rotate(PI/4)
    poly(c,[-6,5,0,10,8,34,-2,35],'#bcc9dd','')
    line(c,[-2,11,2,32],cream,2)
    line(c,[-9,50,4,50],'#687187',2)
  }
  oval(c,0,0,13,13,'#8396b1',ink,3)
  oval(c,0,0,7,7,ink,'')
  c.restore()
}

function cx30(c:Pen,x:number,turn:number,bounce:number) {
  c.save();c.translate(x,406)
  oval(c,303,2,302,22,'#52283655','')
  oval(c,313,1,249,11,'#261c3980','')
  c.save();c.translate(0,bounce)
  const red=shade(c,0,-202,0,186,'#ac0922','#ff5346','#ac0922','#7d1232','#c81225')
  paint(c,fixed('M31 -109 L56 -147 L84 -189 L71 -201 Q204 -216 318 -204 Q355 -201 447 -143 L546 -127 Q579 -121 587 -98 L594 -55 L583 -32 Q493 -16 84 -21 L25 -44 L18 -77Z'),red,ink,6)
  // Sloping glass, black pillars, wraparound rear quarter and a silver sill.
  const window=fixed('M100 -180 Q226 -202 308 -190 Q349 -184 421 -134 Q239 -121 79 -139Z')
  paint(c,window,shade(c,0,-190,0,61,'#70cfe2','#37638a'),'#1b2137',8)
  c.save();c.clip(window)
  if(joi?.naturalWidth)c.drawImage(joi,279,-194,86,86)
  poly(c,[83,-141,111,-187,140,-191,110,-137],'#c4ffff6b','')
  poly(c,[209,-125,243,-199,264,-197,229,-125],'#fff9d843','')
  c.restore()
  line(c,[245,-189,251,-130],'#1b2137',12)
  line(c,[142,-182,143,-138],'#1b2137',8)
  paint(c,fixed('M79 -136 Q231 -117 421 -131'),'','#c7d3de',4)
  paint(c,fixed('M76 -200 Q241 -215 315 -201 L376 -171 M457 -138 L544 -123'),'',cream,3)
  paint(c,fixed('M235 -124 L241 -53 L255 -35 M394 -124 Q410 -105 392 -36 M125 -130 L128 -113'),'','#5a142b',2)
  paint(c,fixed('M88 -108 Q231 -81 494 -113 Q304 -84 205 -56 Q330 -87 431 -66 L394 -45 L212 -39Z'),'#ff544447','')
  paint(c,fixed('M181 -55 Q295 -40 391 -60 Q323 -34 211 -42Z'),'#ff765d','')
  for(const door of [199,282])box(c,door,-116,28,8,4,'#fc8777','#721331',2)
  paint(c,fixed('M19 -87 L56 -81 L63 -59 Q112 -169 195 -102 Q222 -83 225 -49 L395 -46 Q406 -123 471 -124 Q543 -129 555 -61 L593 -73 L589 -28 L530 -19 L88 -16 L20 -40Z'),
    '#263249',ink,4)
  for(const center of [148,475]) {
    oval(c,center,-49,63,63,'#151b2b','')
    c.beginPath();c.arc(center,-49,63,PI,tau);c.strokeStyle='#7190a2';c.lineWidth=3;c.stroke()
  }
  line(c,[219,-34,398,-34],'#97b5c4',4)
  line(c,[379,-123,382,-142],ink,8)
  paint(c,fixed('M351 -146 Q373 -161 397 -141 L394 -132 L357 -132Z'),'#cc1834')
  line(c,[357,-137,390,-137],cream,3)
  paint(c,fixed('M29 -111 L96 -104 L76 -89 L28 -94Z'),'#fe5356')
  oval(c,58,-100,9,8,'#ffdc8f',ink,3)
  paint(c,fixed('M510 -116 L572 -108 L584 -88 L544 -91Z'),cream)
  oval(c,558,-101,11,9,'#b5f6ff',ink,3)
  poly(c,[579,-85,593,-83,594,-58,575,-57],'#111e2f')
  line(c,[578,-49,566,-46],cream,5)
  c.restore()
  wheel(c,148,turn);wheel(c,475,turn)
  c.restore()
}

function gravel(c:Pen) {
  // A compressed view of Áin at sunset. See docs/tracks.md for the
  // crossing. The temporary start gantry belongs to the story only.
  paint(c,fixed('M-10 183 Q171 225 382 199 T729 221 Q884 256 970 204 L970 254 Q868 293 699 248 T370 216 Q191 250 -10 202Z'),
    shade(c,0,190,0,76,'#729eaa','#ffd49c','#51a8c4'),'')
  for(const [x,y,w] of [[6,197,25],[437,208,54],[633,221,28],[706,236,41],[723,243,61],[916,251,35],[848,256,53]])
    line(c,[x,y,x+w,y-1],'#fff8cbad',3)
  box(c,-3,303,966,137,0,shade(c,0,303,0,137,'#ad7661','#d5a179','#a57165','#cb996e'),'')
  for(let i=0;i<117;i++) {
    const x=(i*173+1920)%977
    const y=305+(i*71)%133
    oval(c,x,y,i%9+1,i%2+1,['#8a615b','#e9b689','#77555b'][i%3],'')
  }
  for(let i=0;i<21;i++) {
    const x=i*46,y=440+7*sin(7*i)
    poly(c,[x-22,464,x-12,y,x,y+10,x+8,y-14,x+18,y+8,x+33,y+21,x+37,468],'#cd874c75','')
  }
}

const lamps=[165,323,481]
const beat=(time:number)=>(1+cos((time-.17)*PI))*.5
function gantry(c:Pen,lit:number,time:number,motion:boolean,bonuses:readonly boolean[],age:number) {
  for(const x of [86,560]) {
    box(c,x-11,143,22,159,5,'#475266')
    for(let j=0;j<3;j++)box(c,x-10,161+47*j,20,23,2,cream,'')
    box(c,x-26,283,52,19,4,'#455364')
  }
  box(c,60,32,526,130,26,'#20364c',ink,6)
  box(c,64,25,518,128,24,shade(c,0,23,0,125,'#55607c','#25455b','#162f44'))
  line(c,[97,33,550,33],'#92afbd',4)
  for(const x of [83,563])for(const y of [47,130])oval(c,x,y,5,5,'#d0d8d7',ink,2)
  for(let i=0;i<3;i++) {
    const x=lamps[i],on=i<lit,color=lit===4?'#52fbd3':['#ff6547','#ffce49','#65ffbf'][i]
    if(i===lit)ring(c,x,88,54,time,motion)
    oval(c,x,88,46,46,'#111c32','#6d829c',3)
    oval(c,x,88,38,38,on?color:'#364454',ink,3)
    if(on) {
      glow(c,x,88,76,color+'89')
      poly(c,[x-16,65,x-1,65,x+20,88,x-1,111,x-16,111,x+4,88],ink,'')
      if(lit===4||bonuses[i]) {
        // Leave an earned star lit as the child moves on to the next lamp.
        const fresh=lit===4||i===lit-1
        const pop=motion&&fresh?sin(PI*clamp((age-(lit===4?i*.09:0))/.38)):0
        star(c,x+37,52-pop*6,23+pop*6,cream,cream,3)
        star(c,x+37,52-pop*6,20+pop*6,gold,ink,3)
      }
    } else {
      for(let j=-1;j<=1;j++)line(c,[x-23,88+j*14,x+23,88+j*14],'#7c92a4',4)
      if(i===lit) {
        const pulse=motion?beat(time):1
        glow(c,x,88,10+34*pulse,color+'aa')
        star(c,x,88,10+pulse*16,pulse>.7?cream:gold)
      }
    }
  }
}

// Aron's glove demonstrates the swipe directly on the cloth. As soon as
// the child moves the stick or a finger, the glove follows their hand.
function waveCue(c:Pen,t:number,move:number,motion:boolean) {
  const guide=Math.abs(move)>.08?move:motion?sin(t*3.7):0
  c.save()
  c.translate(-117,-215)
  const arrow=[-99,0,-60,-34,-60,-13,60,-13,60,-34,99,0,60,34,60,13,-60,13,-60,34]
  poly(c,arrow,cream,cream,12)
  poly(c,arrow,gold,ink,5)
  // A thumbstick with a springy button cap shows both ways to start.
  // The player's own movement takes priority over the demonstration.
  const press=motion&&Math.abs(move)<=.08?Math.pow((1+cos(t*7.4))*.5,3):0
  const dx=28*guide,dy=-29+9*press
  oval(c,0,7,30,16,ink,cream,4)
  line(c,[0,6,dx,dy],ink,19)
  line(c,[0,6,dx,dy],'#96bdd8',10)
  oval(c,dx,dy,26,19,ink,cream,4)
  oval(c,dx,dy-4,22,15,press>.55?gold:'#f64932',ink,4)
  line(c,[dx-11,dy-9,dx+5,dy-11],cream,3)
  c.translate(dx+5,dy+41)
  c.scale(.87,.87)
  pointerGlove(c)
  c.restore()
}

// Divide the cloth into moving checks. The top and bottom edges share the
// mast's rotation while the free end lags behind the child's hand.
function flag(c:Pen,t:number,swing:number,ready:boolean,motion:boolean,move:number) {
  c.save()
  c.translate(swing*26,0)
  c.save()
  c.translate(851,383);c.rotate(swing)
  line(c,[0,76,0,-325],ink,20)
  line(c,[0,76,0,-325],'#df9953',12)
  line(c,[-3,76,-3,-325],'#ffdd83',4)
  oval(c,0,-326,13,13,gold)
  const point=(i:number,j:number)=>{
    const d=i/7
    return [-6-i*32,-303+32*j+d*(sin(d*7-t*5)*19+j*sin(d*6-t*4)*1.3+21)]
  }
  for(let i=0;i<7;i++)for(let j=0;j<5;j++)
    poly(c,[...point(i,j),...point(i+1,j),...point(i+1,j+1),...point(i,j+1)],(i+j)%2?cream:ink,(i+j)%2?cream:ink,1.3)
  const edge:number[]=[]
  for(let i=0;i<=7;i++)edge.push(...point(i,0))
  for(let i=7;i>=0;i--)edge.push(...point(i,5))
  poly(c,edge,'',ink,5)
  if(ready)waveCue(c,t,move,motion)
  c.restore()
  // Aron's orange rally sleeve: a dark cuff and the knitted band of gold diamonds.
  paint(c,fixed('M895 492 L842 431 L888 387 L985 450 L986 492Z'),'#ff631f',ink,5)
  paint(c,fixed('M895 413 L958 452 L912 433 L903 441 L877 426Z'),'#ff9a63','')
  paint(c,fixed('M843 423 Q807 414 816 384 Q803 370 812 360 Q812 341 841 342 L864 342 Q883 344 880 361 Q895 362 890 380 L897 404 L865 429Z'),
    '#f8f5de',ink,5)
  paint(c,fixed('M816 384 L846 385 Q855 377 845 366 L813 365 M879 360 L860 361 Q848 365 858 388'),'',ink,4)
  poly(c,[838,429,894,392,905,408,853,449],ink)
  poly(c,[939,424,959,436,925,490,900,488],cream)
  for(const [x,y] of [[940,443],[927,464]])poly(c,[x-5,y+8,x+6,y+4,x+5,y-8,x-6,y-4],gold)
  c.restore()
}

const launchTravel=(seconds:number)=>978*clamp(seconds/1.16)**2

class Rally implements StoryGame {
  get title() {return tr('Aron starts the race!','Aron ræsir!')}
  get hint() {return tr('Light the lamps and wave the flag','Kveiktu á ljósunum og veifaðu fánanum')}
  total=4
  score=0
  note?:number
  private clock=0
  private last=-10
  private bonuses:boolean[]=[]
  private carried=0
  private grip?:GameInput['pointer']
  private pressedAt?:number
  private move=0

  private wave(input:GameInput,age:number) {
    const {pointer,steer}=input
    // Steering used before the last lamp must return to centre or change
    // direction. A second player can always start with a tap or swipe.
    if(Math.abs(steer)<.18||Math.sign(steer)!==this.carried)this.carried=0
    const stick=this.carried||Math.abs(steer)<.18?0:steer/.56
    let swipe=0
    if(pointer&&this.grip) {
      const dx=pointer.x-this.grip.x,dy=pointer.y-this.grip.y
      swipe=(Math.abs(dx)>=Math.abs(dy)?dx:-dy)/56
    }
    this.move=Math.max(-1,Math.min(1,Math.abs(stick)>Math.abs(swipe)?stick:swipe))
    if(Math.abs(this.move)>=1)return true

    // A new finger can drag before the fourth tap commits. A quick tap
    // still starts on release, and a stationary hold needs no swipe.
    const newTouch=pointer&&!this.grip&&input.held
    if(newTouch) {
      this.grip=pointer
      if(input.tap)this.pressedAt=this.clock
    }
    if(!pointer)this.grip=undefined
    if(this.pressedAt!==undefined&&(!pointer||this.clock-this.pressedAt>=.65))return true
    return input.tap&&!newTouch||input.held&&this.pressedAt===undefined&&age>=2.08
  }

  update(dt:number,input:GameInput) {
    if(this.score>=this.total)return
    this.clock+=dt
    const age=this.clock-this.last
    if(this.score===3) {
      if(!this.wave(input,age))return
    } else {
      if(!input.tap&&(!input.held||age<2.08))return
      this.bonuses[this.score]=!input.motion||beat(this.clock)>.7||!!input.pointer&&Math.abs(input.pointer.x-lamps[this.score])<93
    }
    this.last=this.clock
    this.note=this.score*2
    this.score++
    if(this.score===3) {
      this.carried=Math.abs(input.steer)>=.18?Math.sign(input.steer):0
      this.grip=input.held?input.pointer:undefined
    }
  }

  draw(c:Pen,time:number,motion:boolean) {
    const t=motion?time:0, age=time-this.last
    const go=this.score===this.total
    // Hold the camera at the gantry. Accelerate all the way through the
    // foreground flag and clear the right edge before the cheer ends.
    const travel=go&&motion?launchTravel(age):0
    const kick=motion?clamp(1-age/.68):0
    gravel(c)
    gantry(c,this.score,time,motion,this.bonuses,age)
    const x=33+travel
    if(motion&&this.score) {
      for(let i=0;i<(this.bonuses[this.score-1]||go?12:6);i++) {
        const released=i*.055
        const f=go?(age-released)/.62:(1-kick)*1.5-i*.045
        if(f<=0||f>=1)continue
        const r=(go?40:21)*sin(PI*f)
        // Dust stays where the tyre kicked it up, then drifts away.
        const source=go?33+launchTravel(released):x
        oval(c,source+116-f*(113+i%4*11),386-f*(28+i%4*15),r*1.34,r,'#ffe0a1bc','')
      }
    }
    if(x<960)cx30(c,x,travel/55,kick*4*sin(t*23))
    // Keep the pole still while the lamps fill. Carry a real wave into
    // the start, then let the cloth recoil and clear the car's windows.
    let swing=.045+.15*this.move
    if(go&&motion) {
      const right=this.move>0
      swing=mix(swing,right?.24:-.53,ease(clamp(age/.2)))
      swing=mix(swing,right?-.22:.12,ease(clamp((age-.2)/.36)))
      swing=mix(swing,.045,ease(clamp((age-.56)/.42)))
    }
    flag(c,t,swing,this.score===3,motion,this.move)
  }
}

export function festivalGame(id:'rubbish'|'bonfire'|'rally'):StoryGame {
  switch(id) {
    case 'rubbish':return new Sorting()
    case 'bonfire':return new Guitar()
    case 'rally':return new Rally()
  }
}
