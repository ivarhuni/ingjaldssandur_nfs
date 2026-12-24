// The faces of the speedometers. Every machine has its own, painted once into a
// canvas: the rally dial, the old tractor's cream enamel, the brass one of the
// boats, the frosted one of the snowmobile, the one with the horizon, and the
// digger's, which has eyes. Radius 1 is the rim, angles are degrees from the
// top, clockwise.

export type SpeedoKind='car'|'runabout'|'quad'|'bike'|'kart'|'tractor'|'digger'|'boat'|'sub'|'plane'|'heli'|'drone'|'sled'|'soapbox'
export type SpeedoLook='rally'|'enamel'|'friend'|'brass'|'sky'|'frost'

export interface SpeedoFace {
  look:SpeedoLook
  /** The last figure on the scale, in the unit shown. */
  top:number
  /** A figure every so many, and strokes between two of them. */
  every:number, strokes:number
  knots?:boolean
  /** Where the red begins. */
  hot?:number
  /** The needle as a spring: how stiff, how well damped, and how much the engine shakes it. */
  stiff:number, damp:number, shake:number
  /** The needle turns on a hub in the middle; without it only its tip runs round the figures. */
  hub?:boolean
  accent:string
}
const rally=(top:number,every:number,accent:string):SpeedoFace=>({look:'rally',top,every,strokes:4,hot:top*.82,stiff:190,damp:19,shake:.35,accent})
export const speedoFaces:Record<SpeedoKind,SpeedoFace>={
  car:rally(240,40,'#ff4c25'),
  // The same car at work: nobody drives home sheep at two hundred.
  runabout:rally(100,20,'#ff4c25'),
  quad:rally(120,20,'#ff8a1c'),
  bike:rally(160,40,'#ff4c25'),
  kart:rally(120,20,'#5de8ee'),
  tractor:{look:'enamel',top:50,every:10,strokes:5,stiff:62,damp:4.2,shake:2.1,hub:true,accent:'#c8281e'},
  digger:{look:'friend',top:30,every:10,strokes:2,stiff:80,damp:7,shake:1.1,hub:true,accent:'#e2382c'},
  soapbox:{look:'friend',top:140,every:20,strokes:2,stiff:70,damp:4.4,shake:1.7,hub:true,accent:'#e2382c'},
  boat:{look:'brass',top:100,every:20,strokes:4,knots:true,stiff:70,damp:6.5,shake:.8,hub:true,accent:'#ff5a32'},
  sub:{look:'brass',top:20,every:5,strokes:5,knots:true,stiff:60,damp:8,shake:.3,hub:true,accent:'#ffd24c'},
  plane:{look:'sky',top:300,every:50,strokes:5,stiff:90,damp:13,shake:.5,accent:'#ffb52e'},
  heli:{look:'sky',top:240,every:40,strokes:4,stiff:90,damp:11,shake:1.1,accent:'#ffb52e'},
  drone:{look:'sky',top:120,every:20,strokes:4,stiff:140,damp:15,shake:.2,accent:'#5de8ee'},
  sled:{look:'frost',top:160,every:40,strokes:4,hot:130,stiff:150,damp:14,shake:.8,accent:'#ff3a2c'},
}
/** Half of what the scale covers, in degrees. The gap is at the foot. */
export const speedoSweep=132
export const speedoAngle=(share:number)=>-speedoSweep+2*speedoSweep*share

type G=CanvasRenderingContext2D
const rad=(degrees:number)=>(degrees-90)*Math.PI/180
const px=(degrees:number,r:number)=>Math.cos(rad(degrees))*r,py=(degrees:number,r:number)=>Math.sin(rad(degrees))*r
/** The same scratches every time. */
function dice(seed:number) {
  return ()=>{
    seed=seed+0x6d2b79f5|0
    let t=Math.imul(seed^seed>>>15,1|seed)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}
const font=(size:number,weight=800,italic=true)=>(italic?'italic ':'')+weight+' '+size+'px "Barlow Condensed", sans-serif'

function disc(g:G,r:number,fill:string|CanvasGradient) {
  g.beginPath()
  g.arc(0,0,r,0,7)
  g.fillStyle=fill
  g.fill()
}
function radial(g:G,r:number,...stops:[number,string][]) {
  const fill=g.createRadialGradient(-r*.22,-r*.34,r*.04,0,0,r)
  for(const [at,color] of stops)fill.addColorStop(at,color)
  return fill
}
/** A turned metal rim: bright where the sky is, dark beside it. */
function rim(g:G,out:number,inside:number,colors:readonly string[]) {
  const turn=g.createConicGradient(-1.9,0,0),n=colors.length
  colors.forEach((color,i)=>turn.addColorStop(i/n,color))
  turn.addColorStop(1,colors[0])
  g.beginPath()
  g.arc(0,0,out,0,7)
  g.arc(0,0,inside,7,0,true)
  g.fillStyle=turn
  g.fill()
  g.lineWidth=.012
  g.strokeStyle='#0008'
  g.beginPath()
  g.arc(0,0,inside,0,7)
  g.stroke()
  g.strokeStyle='#fff7'
  g.lineWidth=.008
  g.beginPath()
  g.arc(0,0,out-.008,3.3,5.2)
  g.stroke()
}
function bolts(g:G,count:number,r:number,size:number,light:string,dark:string) {
  for(let i=0;i<count;i++) {
    const a=(i+.5)*360/count,x=px(a,r),y=py(a,r)
    const fill=g.createRadialGradient(x-size*.3,y-size*.4,0,x,y,size)
    fill.addColorStop(0,light)
    fill.addColorStop(1,dark)
    g.beginPath()
    g.arc(x,y,size,0,7)
    g.fillStyle=fill
    g.fill()
    g.beginPath()
    g.moveTo(x-size*.6,y-size*.25)
    g.lineTo(x+size*.6,y+size*.25)
    g.lineWidth=size*.28
    g.strokeStyle='#0007'
    g.stroke()
  }
}
function ring(g:G,r:number,from:number,to:number,wide:number,color:string|CanvasGradient,cap:CanvasLineCap='butt') {
  g.beginPath()
  g.arc(0,0,r,rad(from),rad(to))
  g.lineWidth=wide
  g.lineCap=cap
  g.strokeStyle=color
  g.stroke()
  g.lineCap='butt'
}
function scale(g:G,face:SpeedoFace,{out,major,minor,figures,size,ink,hot,italic=true,weight=800}:{out:number,major:number,minor:number,figures:number,size:number,ink:string,hot?:string,italic?:boolean,weight?:number}) {
  const {top,every,strokes}=face,n=Math.round(top/every)*strokes
  g.textAlign='center'
  g.textBaseline='middle'
  g.font=font(size,weight,italic)
  for(let i=0;i<=n;i++) {
    const value=i*every/strokes,a=speedoAngle(i/n),main=i%strokes===0,color=hot&&face.hot&&value>=face.hot?hot:ink
    g.beginPath()
    g.moveTo(px(a,out),py(a,out))
    g.lineTo(px(a,out-(main?major:minor)),py(a,out-(main?major:minor)))
    g.lineWidth=main?.028:.013
    g.strokeStyle=color
    g.stroke()
    if(main) {
      g.fillStyle=color
      g.fillText(String(value),px(a,figures),py(a,figures)+size*.05)
    }
  }
}

const paint:Record<SpeedoLook,(g:G,face:SpeedoFace,night:boolean,kind:SpeedoKind)=>void>={
  rally(g,face,_night,kind) {
    disc(g,1,'#02060cb0')
    rim(g,.985,.90,['#2a3038','#5e6873','#cfd8df','#525c66','#1a1f25','#3d464f','#8d98a2','#2d343b'])
    disc(g,.90,radial(g,.90,[0,'#1b2530'],[.62,'#0a1017'],[1,'#04070b']))
    // The weave of carbon, only where the light falls.
    g.save()
    g.beginPath()
    g.arc(0,0,.89,0,7)
    g.clip()
    g.lineWidth=.012
    for(let i=-46;i<46;i++) {
      g.strokeStyle=i%2?'#ffffff07':'#00000030'
      g.beginPath()
      g.moveTo(i*.04-.9,-.9)
      g.lineTo(i*.04+.9,.9)
      g.stroke()
    }
    if(kind==='quad'||kind==='bike') {
      // It has been through every bog there is.
      const roll=dice(71)
      for(let i=0;i<46;i++) {
        const a=95+roll()*170,r=.62+roll()*.30,s=.008+roll()**3*.055
        g.beginPath()
        g.ellipse(px(a,r),py(a,r),s,s*(.6+roll()*.9),roll()*3,0,7)
        g.fillStyle=roll()>.4?'#5b432cd0':'#7a5c3bb0'
        g.fill()
      }
    }
    g.restore()
    ring(g,.815,speedoAngle(0),speedoAngle(1),.075,'#a7d8ea22')
    ring(g,.815,speedoAngle(face.hot!/face.top),speedoAngle(1),.075,face.accent+'66')
    scale(g,face,{out:.755,major:.10,minor:.05,figures:.565,size:.158,ink:'#eef6fb',hot:face.accent})
    ring(g,.815,146,214,.075,'#a7d8ea22')
  },
  enamel(g,face,night) {
    disc(g,1,'#02060c90')
    rim(g,.985,.875,['#6b6f72','#d9dcda','#ffffff','#8d9294','#3f4446','#767c7f','#e9ebe8','#55595b'])
    disc(g,.875,night?radial(g,.875,[0,'#f3d596'],[.6,'#d3a961'],[1,'#7c5a2d']):radial(g,.875,[0,'#fffaea'],[.55,'#f4e7c6'],[1,'#cdb27c']))
    const roll=dice(1958)
    g.save()
    g.beginPath()
    g.arc(0,0,.875,0,7)
    g.clip()
    // Sixty summers on the bonnet: fine cracks, and rust that creeps in from the rim.
    for(let i=0;i<34;i++) {
      let a=roll()*360,r=.84-roll()*.1
      g.beginPath()
      g.moveTo(px(a,r),py(a,r))
      for(let k=0;k<5;k++) {a+=(roll()-.5)*14;r-=.03+roll()*.05;g.lineTo(px(a,r),py(a,r))}
      g.lineWidth=.004
      g.strokeStyle='#6b51302c'
      g.stroke()
    }
    for(let i=0;i<60;i++) {
      const a=120+roll()*130,r=.875-roll()**2*.11,s=.008+roll()*.034
      g.beginPath()
      g.arc(px(a,r),py(a,r),s,0,7)
      g.fillStyle=roll()>.5?'#8a4a1f4a':'#b0622a38'
      g.fill()
    }
    const shade=g.createRadialGradient(0,.03,.6,0,.03,.89)
    shade.addColorStop(0,'#3a240000')
    shade.addColorStop(1,'#3a24008c')
    g.fillStyle=shade
    g.fillRect(-1,-1,2,2)
    g.restore()
    ring(g,.80,speedoAngle(0),speedoAngle(.36),.05,'#5f9a3e')
    ring(g,.80,speedoAngle(.36),speedoAngle(.74),.05,'#e6b02c')
    ring(g,.80,speedoAngle(.74),speedoAngle(1),.05,'#c9402a')
    scale(g,face,{out:.775,major:.12,minor:.06,figures:.545,size:.19,ink:'#231a10',italic:false})
    // The tortoise and the hare, as on every tractor's throttle.
    tortoise(g,-.40,.20,.13,'#3b2c1a')
    hare(g,.41,.19,.14,'#3b2c1a')
  },
  friend(g,face) {
    disc(g,1,'#02060c80')
    disc(g,.985,radial(g,.985,[0,'#ffd95c'],[.6,'#f7b21b'],[1,'#c27a08']))
    g.lineWidth=.03
    g.strokeStyle='#fff3'
    g.beginPath()
    g.arc(0,0,.955,3.5,5)
    g.stroke()
    bolts(g,4,.905,.05,'#fff0c0','#8d5a08')
    disc(g,.80,radial(g,.80,[0,'#fffdf3'],[.7,'#fbf0d2'],[1,'#e0c78f']))
    // Fat blocks of colour a small child can name.
    const colors=['#4fb04a','#8cc63c','#ffd02e','#ff9a1f','#ef4a30','#d92a26']
    colors.forEach((color,i)=>ring(g,.665,speedoAngle(i/6)+1.6,speedoAngle((i+1)/6)-1.6,.16,color))
    g.textAlign='center'
    g.textBaseline='middle'
    g.font=font(.17,900)
    g.fillStyle='#33230a'
    for(let i=0;i*face.every<=face.top;i++) {
      const a=speedoAngle(i*face.every/face.top)
      g.fillText(String(i*face.every),px(a,.475),py(a,.475))
    }
  },
  brass(g,face,night,kind) {
    disc(g,1,'#02060c90')
    rim(g,.99,.835,['#6e4c17','#d9a441','#ffeeb0','#b57f28','#5a3b10','#a87424','#f5cf78','#7d5519'])
    bolts(g,8,.912,.043,'#fff1bd','#6b4a14')
    disc(g,.835,kind==='sub'?radial(g,.835,[0,'#1b6f7c'],[.6,'#07313d'],[1,'#03161d']):
      radial(g,.835,[0,night?'#1d5567':'#2d8399'],[.6,'#0d4354'],[1,'#062530']))
    // A compass rose worn thin under the figures.
    g.save()
    g.globalAlpha=.13
    for(let i=0;i<16;i++) {
      const a=i*22.5,r=i%4===0?.56:i%2===0?.40:.27
      g.beginPath()
      g.moveTo(px(a,r),py(a,r))
      g.lineTo(px(a+11,.10),py(a+11,.10))
      g.lineTo(0,0)
      g.closePath()
      g.fillStyle='#eaf8ff'
      g.fill()
    }
    g.restore()
    scale(g,face,{out:.79,major:.11,minor:.055,figures:.575,size:.178,ink:'#f6fbf4'})
  },
  sky(g,face,_night,kind) {
    disc(g,1,'#02060cb0')
    rim(g,.985,.895,kind==='drone'?['#20262d','#39424b','#7d8993','#2a3138','#12161a','#262d33','#59646d','#1a1f24']:
      ['#14171a','#2b3035','#6b7278','#23282c','#0c0e10','#1b1f23','#4a5157','#15181b'])
    if(kind!=='drone')bolts(g,4,.94,.036,'#8b949b','#1a1e22')
    disc(g,.895,radial(g,.895,[0,'#1a2026'],[.7,'#090c0f'],[1,'#030506']))
    const green=[.28,.72],warm=[.72,.88]
    ring(g,.865,speedoAngle(green[0]),speedoAngle(green[1]),.032,'#4cc05a')
    ring(g,.865,speedoAngle(warm[0]),speedoAngle(warm[1]),.032,'#ffc52e')
    ring(g,.865,speedoAngle(.88),speedoAngle(1),.032,'#f0402c')
    scale(g,face,{out:.845,major:.09,minor:.05,figures:.685,size:.115,ink:'#f4f8fa'})
  },
  frost(g,face,night) {
    disc(g,1,'#02102090')
    rim(g,.985,.885,['#9db8cc','#e9f5fd','#ffffff','#aac6da','#5e7d95','#93b0c5','#f3fbff','#7e9db5'])
    disc(g,.885,night?radial(g,.885,[0,'#7fd0ee'],[.6,'#2b7fae'],[1,'#0d3d5f']):radial(g,.885,[0,'#ffffff'],[.55,'#dcf1fc'],[1,'#8cc2e2']))
    ring(g,.815,speedoAngle(0),speedoAngle(1),.07,'#0b3a5a26')
    ring(g,.815,146,214,.07,'#0b3a5a26')
    ring(g,.815,speedoAngle(face.hot!/face.top),speedoAngle(1),.07,'#ff3a2cb0')
    scale(g,face,{out:.76,major:.11,minor:.055,figures:.56,size:.165,ink:night?'#f3fbff':'#0b2c47',hot:'#e02418'})
  },
}

function tortoise(g:G,x:number,y:number,s:number,color:string) {
  g.save()
  g.translate(x,y)
  g.scale(s,s)
  g.fillStyle=color
  g.beginPath()
  g.ellipse(0,.1,.72,.52,0,Math.PI,0)
  g.fill()
  g.fillRect(-.72,.08,1.44,.14)
  for(const at of [-.48,.42]) {
    g.beginPath()
    g.ellipse(at,.32,.17,.2,0,0,7)
    g.fill()
  }
  g.beginPath()
  g.ellipse(.90,-.06,.23,.18,-.3,0,7)
  g.fill()
  g.restore()
}
function hare(g:G,x:number,y:number,s:number,color:string) {
  g.save()
  g.translate(x,y)
  g.scale(s,s)
  g.fillStyle=color
  g.beginPath()
  g.ellipse(-.1,.05,.66,.32,-.12,0,7)
  g.fill()
  g.beginPath()
  g.ellipse(.62,-.22,.25,.19,.2,0,7)
  g.fill()
  for(const tilt of [-.9,-.55]) {
    g.beginPath()
    g.ellipse(.36,-.56,.36,.09,tilt+1.6,0,7)
    g.fill()
  }
  g.lineCap='round'
  g.lineWidth=.16
  g.strokeStyle=color
  g.beginPath()
  g.moveTo(.32,.14)
  g.lineTo(.92,.42)
  g.moveTo(-.55,.12)
  g.lineTo(-1.02,.46)
  g.stroke()
  g.restore()
}

/** Paints a face into a square canvas. */
export function paintFace(canvas:HTMLCanvasElement,kind:SpeedoKind,night:boolean) {
  const g=canvas.getContext('2d')
  if(!g)return
  const half=canvas.width/2,face=speedoFaces[kind]
  g.setTransform(half,0,0,half,half,half)
  g.clearRect(-1,-1,2,2)
  paint[face.look](g,face,night,kind)
}

/** Frost that grows in from the rim: laid over the glass and melted by its opacity. */
export function paintFrost(canvas:HTMLCanvasElement) {
  const g=canvas.getContext('2d')
  if(!g)return
  const half=canvas.width/2,roll=dice(624)
  g.setTransform(half,0,0,half,half,half)
  g.clearRect(-1,-1,2,2)
  const veil=g.createRadialGradient(0,0,.50,0,0,.89)
  veil.addColorStop(0,'#f4fbff00')
  veil.addColorStop(1,'#f4fbffe6')
  disc(g,.885,veil)
  g.lineCap='round'
  const grow=(x:number,y:number,a:number,long:number,wide:number,deep:number)=>{
    const u=x+Math.cos(a)*long,v=y+Math.sin(a)*long
    g.beginPath()
    g.moveTo(x,y)
    g.lineTo(u,v)
    g.lineWidth=wide
    g.stroke()
    if(!deep)return
    for(let k=1;k<5;k++)for(const side of [-1,1])
      grow(x+(u-x)*k/5,y+(v-y)*k/5,a+side*1.047,long*(.42-.06*k)*(.6+.6*roll()),wide*.6,deep-1)
  }
  g.strokeStyle='#ffffffd0'
  for(let i=0;i<22;i++) {
    const a=i*360/22+roll()*12,r=.88
    grow(px(a,r),py(a,r),rad(a)+Math.PI+(roll()-.5)*.7,.16+.24*roll(),.012,2)
  }
}

/** The needle, pointing up, in a square of its own that turns about its middle. */
export function needleArt(kind:SpeedoKind) {
  const {look,accent}=speedoFaces[kind]
  const art:Record<SpeedoLook,string>={
    rally:`<circle r="42" fill="none" stroke="#fff" stroke-opacity=".20" stroke-width="1.600"/><path d="M-3.600 -41 -1.500 -84h3L3.600 -41Z" fill="${accent}"/><path d="M-1 -42 -.4 -82h.8L1 -42Z" fill="#fff1dc"/>`,
    enamel:`<path d="M-3.4 20 -1.300 -76h2.600L3.4 20Z" fill="${accent}"/><circle cy="20" r="6.500" fill="${accent}"/><path d="M-1 14-.4 -74h.8Z" fill="#fff" fill-opacity=".45"/><circle r="9" fill="#2a2a2a"/><circle cx="-2" cy="-2.500" r="4" fill="#fff" fill-opacity=".38"/>`,
    friend:`<path d="M-5.500 4 -3.500 -66Q0 -72 3.500 -66L5.500 4Z" fill="#33230a"/><circle r="14" fill="${accent}"/><circle cx="-4" cy="-5" r="4.600" fill="#fff" fill-opacity=".62"/>`,
    brass:`<path d="M0 -76 6.500 0H-6.500Z" fill="${accent}"/><path d="M0 -76 0 0H-6.500Z" fill="#fff" fill-opacity=".22"/><path d="M0 26 5 0H-5Z" fill="#f3f7f7"/><circle r="7.500" fill="#d9a441" stroke="#6e4c17" stroke-width="1.800"/>`,
    sky:`<path d="M0 -86 5.500 -67H-5.500Z" fill="${accent}" stroke="#05080b" stroke-width="1.500"/><path d="M-1.600 -68h3.200v8h-3.200Z" fill="${accent}"/>`,
    frost:`<circle r="42" fill="none" stroke="#0b3a5a" stroke-opacity=".25" stroke-width="1.600"/><path d="M-3.800 -41 -1.400 -82h2.800L3.800 -41Z" fill="${accent}"/><path d="M-1 -42 -.4 -80h.8L1 -42Z" fill="#fff"/>`,
  }
  return '<svg viewBox="-100 -100 200 200" aria-hidden="true">'+art[look]+'</svg>'
}
