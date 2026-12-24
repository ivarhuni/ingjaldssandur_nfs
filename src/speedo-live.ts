import { speedoAngle, speedoFaces, type SpeedoKind } from './speedo-faces'

// What moves behind the glass of a speedometer: the revs round a rally needle,
// the sea in the boat's brass one, and the horizon of whatever flies.

type G=CanvasRenderingContext2D
export interface LiveState {
  /** 0 to 1: where the needle stands, and the revs. */
  needle:number, revs:number
  /** 0 to 1: nitro left, or undefined where there is none. */
  bottle?:number
  /** Sideways and lengthways pull, in g, for the water. */
  side:number, push:number
  pitch:number, roll:number
}
const rad=(degrees:number)=>(degrees-90)*Math.PI/180
const px=(degrees:number,r:number)=>Math.cos(rad(degrees))*r,py=(degrees:number,r:number)=>Math.sin(rad(degrees))*r
const segment=2*Math.PI*.815/360

/** Water in a round glass: columns that push each other, tipped by every turn. */
export class GlassSea {
  static readonly columns=25
  readonly height=new Float32Array(GlassSea.columns)
  private readonly speed=new Float32Array(GlassSea.columns)
  private tilt=0
  private tilting=0
  private left=0
  step(dt:number,side:number,push:number) {
    this.left=Math.min(.1,this.left+dt)
    const {height:h,speed:v}=this,n=GlassSea.columns,step=1/120
    for(;this.left>=step;this.left-=step) {
      // The whole of it tips like a pendulum, and what runs up one side comes back as a wave.
      this.tilting+=((-side*.42-this.tilt)*46-this.tilting*2.6)*step
      this.tilt+=this.tilting*step
      for(let i=0;i<n;i++) {
        const a=h[Math.max(0,i-1)],b=h[Math.min(n-1,i+1)]
        v[i]+=((a+b-2*h[i])*620-h[i]*22-v[i]*1.5)*step
      }
      v[0]+=(side*2.2+push*.6)*step*6
      v[n-1]+=(-side*2.2+push*.6)*step*6
      for(let i=0;i<n;i++)h[i]=Math.max(-.22,Math.min(.22,h[i]+v[i]*step))
    }
  }
  splash(level:number) {
    for(let i=0;i<GlassSea.columns;i++)this.speed[i]+=(Math.random()-.42)*level*5.5
  }
  /** Height above rest at x, -1 to 1 across the glass. */
  at(x:number) {
    const s=Math.max(0,Math.min(.999,(x+1)/2))*(GlassSea.columns-1),i=Math.floor(s),t=s-i
    return this.height[i]*(1-t)+this.height[Math.min(GlassSea.columns-1,i+1)]*t+this.tilt*x
  }
}
interface Drop {x:number,y:number,r:number,v:number,wait:number}

export class SpeedoLive {
  readonly sea?:GlassSea
  private readonly drops:Drop[]=[]
  private time=0
  private readonly half:number
  constructor(private readonly g:G,private readonly kind:SpeedoKind) {
    this.half=g.canvas.width/2
    if(speedoFaces[kind].look==='brass')this.sea=new GlassSea()
  }
  wet(level:number) {
    this.sea?.splash(level)
    if(this.sea)for(let i=0;i<4+level*8&&this.drops.length<18;i++)
      this.drops.push({x:(Math.random()-.5)*1.3,y:-.75+Math.random()*.7,r:.018+Math.random()*.034,v:0,wait:Math.random()*1.6})
  }
  draw(dt:number,s:LiveState) {
    const {g,half}=this,{look}=speedoFaces[this.kind]
    this.time+=dt
    const busy=look==='rally'||look==='frost'||look==='brass'||look==='sky'
    if(!busy)return
    g.setTransform(1,0,0,1,0,0)
    g.clearRect(0,0,2*half,2*half)
    g.setTransform(half,0,0,half,half,half)
    if(look==='rally'||look==='frost')this.revs(s,look==='frost')
    if(look==='brass')this.water(dt,s)
    if(look==='sky')this.horizon(s)
  }

  private revs({revs,bottle}:LiveState,ice:boolean) {
    const {g}=this,parts:[number,number,string][]=[[0,.62,ice?'#1c86c8':'#eef8ff'],[.62,.84,ice?'#0b4f94':'#ffc23a'],[.84,1,ice?'#ff3a2c':'#ff4c25']]
    g.setLineDash([segment*4.6,segment*2])
    g.lineWidth=.075
    for(const [from,to,color] of parts) {
      if(revs<=from)break
      g.beginPath()
      g.arc(0,0,.815,rad(speedoAngle(from)),rad(speedoAngle(Math.min(to,revs))))
      g.strokeStyle=color
      g.stroke()
    }
    g.setLineDash([])
    if(bottle===undefined)return
    // The bottle lies in the gap at the foot and empties to the left.
    g.beginPath()
    g.arc(0,0,.815,rad(214-68*bottle),rad(214))
    g.strokeStyle=ice?'#ff7a1c':bottle>.99?'#fff':'#5de8ee'
    g.stroke()
  }

  private water(dt:number,{side,push}:LiveState) {
    const {g,sea,drops,time}=this,deep=this.kind==='sub',rest=deep?-.1:.30
    sea!.step(dt,side,push)
    g.save()
    g.beginPath()
    g.arc(0,0,.832,0,7)
    g.clip()
    const surface=(x:number)=>rest-sea!.at(x)-.014*Math.sin(x*9+time*2.6)-.008*Math.sin(x*17-time*3.7)
    const shape=(lift:number)=>{
      g.beginPath()
      g.moveTo(-.86,.9)
      for(let i=0;i<=30;i++) {const x=-.86+1.72*i/30;g.lineTo(x,surface(x)+lift)}
      g.lineTo(.86,.9)
      g.closePath()
    }
    const fill=g.createLinearGradient(0,rest-.1,0,.84)
    fill.addColorStop(0,'#58d6e8a0')
    fill.addColorStop(.35,'#1a93b4b4')
    fill.addColorStop(1,'#04384ee0')
    shape(.045)
    g.fillStyle='#8df0f840'
    g.fill()
    shape(0)
    g.fillStyle=fill
    g.fill()
    // Foam on the edge of the light.
    g.beginPath()
    for(let i=0;i<=30;i++) {const x=-.86+1.72*i/30;g.lineTo(x,surface(x))}
    g.lineWidth=.020+.03*Math.min(1,Math.abs(side))
    g.strokeStyle='#f2feffe0'
    g.stroke()
    for(let i=0;i<7;i++) {
      const t=(time*(.10+.03*(i%3))+i*.37)%1,x=Math.sin(i*2.4+time*.5)*.55,y=.78-t*(.78-surface(x))
      g.beginPath()
      g.arc(x,y,.010+.007*(i%3),0,7)
      g.lineWidth=.007
      g.strokeStyle='#e8fdff90'
      g.stroke()
    }
    // Drops cling, let go, run and gather speed.
    for(let i=drops.length-1;i>=0;i--) {
      const d=drops[i]
      if((d.wait-=dt)<0) {
        d.v=Math.min(1.5,d.v+dt*(1.1+14*d.r))
        d.y+=d.v*dt
        d.x+=(side*.5+.10*Math.sin(d.y*19+i))*dt
        if(Math.random()<dt*1.1) {d.wait=.12+Math.random()*.4;d.v*=.2}
      }
      if(d.y>surface(d.x)) {
        sea!.height[Math.max(0,Math.min(24,Math.round((d.x+1)*12)))]-=.03
        drops.splice(i,1)
        continue
      }
      const long=1+d.v*1.4
      g.beginPath()
      g.ellipse(d.x,d.y,d.r,d.r*long,0,0,7)
      g.fillStyle='#d6f6ff52'
      g.fill()
      g.lineWidth=.006
      g.strokeStyle='#04222f70'
      g.stroke()
      g.beginPath()
      g.arc(d.x-d.r*.3,d.y-d.r*.4*long,d.r*.3,0,7)
      g.fillStyle='#fffffff0'
      g.fill()
    }
    g.restore()
  }

  private horizon({pitch,roll}:LiveState) {
    const {g}=this,r=.575
    g.save()
    g.beginPath()
    g.arc(0,0,r,0,7)
    g.clip()
    g.save()
    g.rotate(-roll)
    g.translate(0,Math.max(-.42,Math.min(.42,pitch*.95)))
    const sky=g.createLinearGradient(0,-1,0,0)
    sky.addColorStop(0,'#0b4f9e')
    sky.addColorStop(1,'#62c4f5')
    g.fillStyle=sky
    g.fillRect(-1.2,-1.5,2.4,1.5)
    // The mountains of the fjord stand on the line.
    g.beginPath()
    g.moveTo(-1.2,0)
    for(const [x,y] of [[-.62,-.02],[-.44,-.13],[-.34,-.13],[-.22,-.03],[-.10,-.10],[.04,-.10],[.16,-.02],[.30,-.15],[.46,-.15],[.60,-.02],[1.2,0]] as const)g.lineTo(x,y)
    g.fillStyle='#2f6b86'
    g.fill()
    const land=g.createLinearGradient(0,0,0,.9)
    land.addColorStop(0,'#5da843')
    land.addColorStop(1,'#1f4a22')
    g.fillStyle=land
    g.fillRect(-1.2,0,2.4,1.5)
    g.fillStyle='#fff'
    g.fillRect(-1.2,-.010,2.4,.020)
    g.lineWidth=.013
    g.strokeStyle='#ffffffc0'
    for(const at of [-.30,-.18,.18,.30]) {
      const w=Math.abs(at)>.2?.17:.10
      g.beginPath()
      g.moveTo(-w,at)
      g.lineTo(w,at)
      g.stroke()
    }
    g.restore()
    g.restore()
    g.beginPath()
    g.arc(0,0,r,0,7)
    g.lineWidth=.03
    g.strokeStyle='#05080bd0'
    g.stroke()
    // The wings that stay where they are.
    for(const [wide,color] of [[.066,'#05080b'],[.036,'#ffc52e']] as const) {
      g.lineWidth=wide
      g.strokeStyle=color
      g.lineCap='round'
      g.beginPath()
      g.moveTo(-.40,0)
      g.lineTo(-.15,0)
      g.lineTo(-.08,.065)
      g.moveTo(.40,0)
      g.lineTo(.15,0)
      g.lineTo(.08,.065)
      g.stroke()
      g.lineCap='butt'
    }
  }
}
