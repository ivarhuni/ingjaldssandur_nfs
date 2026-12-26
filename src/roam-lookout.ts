import { MathUtils, Vector3 } from 'three'

// Let go and look. Whoever takes his hands off every key in the valley and
// stands for two and a half seconds is lifted up: the lens rises from behind the
// car, turns to what is worth seeing now and holds still. Any key brings it back
// behind the car in six tenths of a second, and never has to wait for it.
//
// Another module may name a place of its own (nameStand): whoever stands in its
// circle sees the valley from that eye point, as from the door of a hut.

/** Seconds of standing before it begins, of the rise, and of the way back. */
export const lookout={wait:2.5,rise:3,back:.6} as const
/** What the lens may look at, and how the land lies. Bearings are a car's: 0 towards -z, growing to the right. */
export interface LookLand {
  ground(x:number,z:number):number
  /** A house or its garden, or so many metres round it. */
  shut?(x:number,z:number,reach?:number):boolean
}
export interface LookCar { readonly x:number, readonly z:number, readonly yaw:number, /** where its wheels stand */ readonly h:number }
/** An eye point of somebody else's, for whoever stands in its circle. Towards: a bearing, or none for whatever is worth seeing. */
export interface Stand { readonly x:number, readonly z:number, readonly radius:number, readonly eye:{readonly x:number,readonly y:number,readonly z:number}, readonly towards?:number }

const stands=new Set<Stand>()
/** Call the result when the place is gone. */
export function nameStand(stand:Stand) {
  stands.add(stand)
  return ()=>{stands.delete(stand)}
}
export const standAt=(x:number,z:number)=>{
  for(const s of stands)if((s.x-x)**2+(s.z-z)**2<=s.radius**2)return s
}

const far=12,high=7,low=4,clearance=2.6
const fastest=25*Math.PI/180
/** A house within the circle that it would turn in: that is a yard, and there it only rises. */
const yardReach=far
/** The valley's own line: with it one of the eight views goes out to sea and one far inland. */
export const seaward=Math.atan2(-.25,.97)
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a))
const smoother=(u:number)=>u*u*u*(u*(6*u-15)+10)

/** Of eight views the longest: the one with the lowest land in it, and of two that are alike the one he looks at already. */
export function longestView(land:LookLand,{x,z,h,yaw}:LookCar) {
  let best=yaw,least=Infinity
  for(let i=0;i<8;i++) {
    const way=seaward+i*Math.PI/4,sx=Math.sin(way),sz=-Math.cos(way)
    let most=-1
    for(const d of [200,600,1500])most=Math.max(most,(Math.max(0,land.ground(x+d*sx,z+d*sz))-h-high)/d)
    const cost=Math.max(most,-.02)+.03*Math.abs(wrap(way-yaw))/Math.PI
    if(cost<least) {least=cost;best=way}
  }
  return best
}

/** How far back the lens may stand with the view that way: at four places along it there is air under the lens, and no house. */
export function boomFor(land:LookLand,{x,z,h}:LookCar,way:number,up:number) {
  const sx=Math.sin(way),sz=-Math.cos(way)
  let reach=far/4
  for(let i=1;i<=4;i++) {
    const r=far*i/4,px=x-r*sx,pz=z-r*sz
    if(land.ground(px,pz)+clearance>h+up || land.shut?.(px,pz,.6))break
    reach=r
  }
  return reach
}

const spokes=72
/** The same all the way round, without a jump: never farther than any bearing beside it allows. */
export function boomsRound(land:LookLand,car:LookCar,up:number) {
  const raw=Float32Array.from({length:spokes},(_,i)=>boomFor(land,car,i*2*Math.PI/spokes,up))
  const at=(a:Float32Array,i:number)=>a[(i+spokes)%spokes],near=[-3,-2,-1,0,1,2,3]
  const least=raw.map((_,i)=>Math.min(...near.map(k=>at(raw,i+k))))
  return least.map((_,i)=>near.reduce((sum,k)=>sum+at(least,i+k),0)/near.length)
}
function boomAt(round:Float32Array,way:number) {
  const u=((way/(2*Math.PI))%1+1)%1*spokes,i=Math.floor(u),t=u-i
  return round[i%spokes]*(1-t)+round[(i+1)%spokes]*t
}

/** Where the car stands in the picture, from the middle down to the foot: the lower third. */
const lowerThird=.62

export class RoamLookout {
  /** Seconds since he let go of the last key and the car stood still. */
  private stood=0
  /** Whoever has touched nothing yet has nothing to let go of: he needs to see his key first. */
  private held=false
  /** 0 behind the car, 1 up there; by the clock, not eased. */
  private lift=0
  private back=0
  private from=0
  private up=high
  private yard=false
  private way=0
  private pace=0
  private round?:Float32Array
  private longest=0
  private wide=0
  /** 0 behind the car, 1 up there. */
  share=0
  private stand?:Stand
  private readonly behind=new Vector3()
  private readonly view=new Vector3()
  constructor(private readonly land:LookLand) {}

  /** He is up there, or on the way: the dial and the plates are out of the picture. */
  get open() {return this.stood>=lookout.wait}
  /** Down again at once: the car was set down somewhere else. */
  reset() {this.stood=this.lift=this.back=this.share=0}

  /**
   * Once a frame, after the chase view is worked out: eye and target come in as that
   * view and leave as what is to be drawn. Hands: some key is down. Subject: the
   * bearing of what is worth seeing now, or none; wide: degrees more for what is broader than the picture.
   * Returns the angle of the lens.
   */
  update(dt:number,hands:boolean,speed:number,car:LookCar,subject:number|undefined,eye:Vector3,target:Vector3,fov:number,wide=0) {
    const was=this.open
    this.held||=hands
    this.stood=!this.held||hands||Math.abs(speed)>.12?0:this.stood+dt
    if(this.open) {
      if(!was)this.begin(car,eye)
      this.lift=Math.min(1,this.lift+dt/lookout.rise)
      this.turn(dt,car,subject)
    } else {
      if(was) {this.from=smoother(this.lift);this.back=1}
      this.lift=0
      this.back=Math.max(0,this.back-dt/lookout.back)
    }
    this.wide+=MathUtils.clamp(wide-this.wide,-dt*3,dt*3)
    const s=this.share=this.open?smoother(this.lift):this.from*smoother(this.back)
    if(!(s>0))return fov
    const angle=fov+s*this.wide
    this.place(s,car,eye,target,angle)
    return angle
  }

  private begin(car:LookCar,eye:Vector3) {
    const {land}=this
    this.stand=standAt(car.x,car.z)
    this.yard=!this.stand&&!!land.shut?.(car.x,car.z,yardReach)
    this.up=this.yard?low:high
    this.round=boomsRound(land,car,this.up)
    this.longest=longestView(land,car)
    // It begins where the lens is.
    this.way=Math.atan2(car.x-eye.x,eye.z-car.z)
    this.pace=0
    this.lift=0
  }

  // Towards what is worth seeing, never faster than 25 degrees a second, and there it stands still.
  private turn(dt:number,car:LookCar,subject:number|undefined) {
    const goal=this.stand?.towards??(this.yard?car.yaw:subject??this.longest),gap=wrap(goal-this.way)
    if(Math.abs(gap)<.012&&Math.abs(this.pace)<.02) {this.pace=0;return}
    const wish=MathUtils.clamp(gap*.9,-fastest,fastest)
    this.pace+=MathUtils.clamp(wish-this.pace,-dt*.4,dt*.4)
    this.way+=this.pace*dt
  }

  private place(s:number,{x,z,h}:LookCar,eye:Vector3,target:Vector3,fov:number) {
    const {behind,view,stand,land}=this
    // The chase view as a bearing, a distance, a height and a pitch round the car.
    behind.copy(eye)
    view.subVectors(target,eye)
    const home=Math.atan2(x-eye.x,eye.z-z),pitch=Math.atan2(view.y,Math.hypot(view.x,view.z))
    // On the way up the bearing is the lens's own; on the way back it swings home with the rest.
    const way=this.open?this.way:home+wrap(this.way-home)*s
    const sx=Math.sin(way),sz=-Math.cos(way)
    const boom=boomAt(this.round!,way),down=Math.atan2(this.up-.8,boom)
    const high=MathUtils.clamp(Math.atan(lowerThird*Math.tan(fov*Math.PI/360))-down,-.30,-.02)
    let tilt=pitch+(high-pitch)*s
    if(stand) {
      eye.lerp(view.set(stand.eye.x,stand.eye.y,stand.eye.z),s)
      tilt=pitch+(-.06-pitch)*s
    } else {
      const reach=Math.hypot(behind.x-x,behind.z-z),r=reach+(boom-reach)*s
      eye.set(x-r*sx,behind.y+(h+this.up-behind.y)*s,z-r*sz)
      eye.y=Math.max(eye.y,land.ground(eye.x,eye.z)+clearance)
    }
    const flat=Math.cos(tilt)*20
    target.set(eye.x+flat*sx,eye.y+20*Math.sin(tilt),eye.z+flat*sz)
  }
}
