import * as T from 'three'
import type { FieldContext } from './field'
import { BakeryRoom, barn, room, table } from './bakery-room'
import { fireDoor, hobLamp } from './bakery-range'
import { Crumbs, FlourMap, RoomAir } from './bakery-air'
import { balls, firstPot } from './bakery-light'
import { Mitten } from './bakery-hands'
import { Dough, type Ways } from './bakery-dough'
import { Lawn } from './bakery-ground'
import { Skin } from './bakery-skin'
import { Baker } from './bakery-gummi'
import { shadeNext } from './close-shade'
import { activeGraphics } from './graphics'
import { hum, type BakerySound } from './bakery-sound'
import { parcels } from './farm-parcels'

// Everything that is in the kitchen at once and lives there all the time: the
// room, the two hands, the batter, Gummi, the flour and the light. The stations
// (bakery-*.ts) borrow them, one after the other.

/** What the players do this frame. Either seat may do it: there is one batter. */
export interface Pedal {down:boolean, /** The fresh edge of it. */ press:boolean, /** A push to the left or the right that nobody has used yet: -1, 0 or 1. Whoever uses it sets it to 0. */ turn:number}
export interface View {eye:readonly [number,number,number],aim:readonly [number,number,number],fov:number}
/** The view the work at the table is seen from. */
export const atTable:View={eye:[0,1.72,1.72],aim:[0,1.08,-.46],fov:44}
/** How the flames of the grill glow, and how loud they are. */
const fire=.8
const fineOf={high:.52,medium:.66,low:.85} as const

export class Kitchen {
  readonly house=new T.Group()
  readonly room=new BakeryRoom()
  readonly light=this.room.light
  readonly air=new RoomAir(this.light)
  readonly crumbs=new Crumbs(this.light)
  readonly flour=new FlourMap(this.light)
  readonly blue=new Mitten(this.light,1,0x2566b4,0x1f4f99)
  readonly red=new Mitten(this.light,-1,0xb32a24,0xa3221f)
  readonly hands:readonly [Mitten,Mitten]=[this.blue,this.red]
  readonly pedal:Pedal={down:false,press:false,turn:0}
  readonly dough:Dough
  readonly skin:Skin
  readonly doughMesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  readonly gummi:Baker
  readonly lawn:Lawn
  /** How much of the ground round the aim the sun's own shadows cover, in metres. */
  shade=4.6
  /** Seconds since the door opened. */
  time=0
  /** The batter that is being stirred is there to be seen. */
  shown=true
  /** 1 while somebody stands at the grill: the lamp over it is lit. */
  stove=0
  private lit=0
  /** Points of a full measure of flour, milk and eggs, on this machine. */
  readonly lumps:number
  private readonly fine:number
  private readonly eye=new T.Vector3()
  private readonly aim=new T.Vector3()
  private readonly eyeSpeed=new T.Vector3()
  private readonly aimSpeed=new T.Vector3()
  private fov=43
  private fovSpeed=0
  private view:View=atTable
  private pace=1
  private shake=0
  private readonly outEye=new T.Vector3()
  private readonly outAim=new T.Vector3()
  /** What goes on sounding this frame. Every station says it anew. */
  readonly hum=hum()
  /** The grill is heard: not out on the meadow. */
  hearth=true
  constructor(readonly ctx:FieldContext,readonly sound:()=>BakerySound|undefined) {
    const tier=activeGraphics().shader,n=this.lumps=tier==='high'?920:tier==='medium'?700:480
    this.fine=fineOf[tier]
    this.dough=new Dough(n+160,.0262*Math.cbrt(920/n))
    this.lawn=new Lawn((x,z)=>this.meadow(x,z))
    const under=this.crumbs.ground
    this.crumbs.ground=(x,z,y)=>x>barn.west&&x<barn.east+.3&&z>barn.north-.2&&z<barn.south?under(x,z,y):this.lawn.at(x,z)
    this.skin=new Skin(tier==='high'?14000:9000)
    this.doughMesh=new T.Mesh(this.skin.geometry,this.light.dough())
    this.doughMesh.name='Barn · batter'
    this.doughMesh.frustumCulled=false
    this.gummi=new Baker(this.light)
    const {house}=this
    house.name='The barn at Ástún'
    house.add(this.room.root,this.air.mesh,this.crumbs.mesh,this.blue.root,this.red.root,this.blue.arm,this.red.arm,this.doughMesh,this.gummi.root)
    this.place()
    ctx.root.add(house)
    this.light.stand(house)
    // The evening sun as the room sees it.
    ;(this.light.uniforms.beam.value as T.Vector3).set(-.61,.162,-.776).applyAxisAngle(up,-house.rotation.y).normalize()
    this.blue.jump(-.5,.55,.5);this.red.jump(.5,.55,.5)
    this.cut(atTable)
    this.lamps(0)
  }
  // Where the barn stands on the map of the farms, its long wall and the hatch to the evening sun.
  private place() {
    const {ctx,house}=this,[,lat,lon,bearing]=parcels.find(([model])=>model==='astunBarn')!
    const turn=house.rotation.y=(90-bearing)*Math.PI/180,c=Math.cos(turn),s=Math.sin(turn)
    // The parcel's middle is the middle of the barn; the kitchen's own is by its table.
    const mx=(barn.west+barn.east)/2,x=(lon-ctx.track.lon)*45400-mx*c-barn.mid*s,z=(ctx.track.lat-lat)*111500+mx*s-barn.mid*c
    let high=-1e9
    for(let a=barn.west;a<=barn.east+.1;a+=(barn.east-barn.west)/6)for(let b=barn.north;b<=barn.south+.1;b+=(barn.south-barn.north)/4)high=Math.max(high,ctx.ground(x+a*c+b*s,z-a*s+b*c))
    house.position.set(x,high+.10,z)
    house.updateMatrixWorld(true)
  }
  /** From the room into the valley. */
  world(x:number,y:number,z:number,out=new T.Vector3()) { return out.set(x,y,z).applyMatrix4(this.light.to) }
  /** And back. */
  local(p:T.Vector3) { return p.applyMatrix4(this.light.from) }
  /** Height of the meadow, in the room's own metres, at a place of the room. */
  meadow(x:number,z:number) { const p=this.world(x,0,z,spare);return this.ctx.ground(p.x,p.z)-this.house.position.y }

  ways(w:Ways) { this.dough.ways={...w} }
  private dusted=false
  /** A thin dusting of flour on the table. */
  dusting() {
    if(this.dusted)return
    this.dusted=true
    for(let i=0;i<46;i++){const a=i*2.4,r=.62*Math.sqrt((i+.5)/46);this.flour.fall(table.x+Math.cos(a)*r,table.z+.06+Math.sin(a)*r*.52,24,.12)}
  }
  // ---------- the lens ----------
  /** Glide there. pace 1 takes about a second. */
  look(view:View,pace=1) { this.view=view;this.pace=pace }
  cut(view:View) { this.view=view;this.eye.set(...view.eye);this.aim.set(...view.aim);this.fov=view.fov;this.eyeSpeed.setScalar(0);this.aimSpeed.setScalar(0);this.fovSpeed=0 }
  /** Where the lens is on its way to. */
  get viewNow() { return this.view }
  jolt(k:number) { this.shake=Math.min(1,this.shake+k) }
  get eyeAt() { return this.eye }
  private glide(at:T.Vector3,speed:T.Vector3,to:readonly [number,number,number],k:number,c:number,dt:number) {
    for(let left=dt;left>1e-5;) {
      const h=Math.min(left,1/60);left-=h
      speed.x+=((to[0]-at.x)*k-speed.x*c)*h;speed.y+=((to[1]-at.y)*k-speed.y*c)*h;speed.z+=((to[2]-at.z)*k-speed.z*c)*h
      at.addScaledVector(speed,h)
    }
  }
  private lens(dt:number) {
    const k=(5.2*this.pace)**2,c=2*Math.sqrt(k)
    this.glide(this.eye,this.eyeSpeed,this.view.eye,k,c,dt);this.glide(this.aim,this.aimSpeed,this.view.aim,k,c,dt)
    this.fovSpeed+=((this.view.fov-this.fov)*k-this.fovSpeed*c)*Math.min(dt,1/30);this.fov+=this.fovSpeed*Math.min(dt,1/30)
    this.shake*=Math.exp(-7*dt)
  }

  // ---------- the light ----------
  private lamps(dt:number) {
    const {light}=this,flicker=.86+.09*Math.sin(this.time*11.3)+.05*Math.sin(this.time*23.7+1)
    this.room.bulb(light.lampAt[0]);light.lampTint[0].set(3.0,2.5,1.85)
    const f=fire*flicker
    light.lampAt[1].set(...fireDoor,.14);light.lampTint[1].set(1.5*f,.50*f,.13*f)
    this.lit+=(this.stove-this.lit)*(1-Math.exp(-3.7*dt));const l=this.lit<.01?0:this.lit;light.lampAt[4].set(...hobLamp);light.lampTint[4].set(1.02*l,.83*l,.60*l)
    light.lampAt[2].set(-1.35,1.62,-room.z+.35,.7);light.lampTint[2].set(.70,.76,.98)
    light.lampAt[3].set(.7,2.05,2.0,.8);light.lampTint[3].set(.95,.84,.76)
    const {ball}=light,{dough}=this
    for(const b of ball)b.w=0
    ball[0].set(this.blue.at.x,this.blue.at.y,this.blue.at.z-.04,.075);ball[1].set(this.red.at.x,this.red.at.y,this.red.at.z-.04,.075)
    // The batter: four balls along its longest way.
    if(this.shown&&dough.n) {
      const {x,n,centre}=dough
      let xx=0,yy=0,zz=0,m=0
      for(let i=0;i<n;i+=3){const a=x[3*i]-centre[0],b=x[3*i+1]-centre[1],c=x[3*i+2]-centre[2];xx+=a*a;yy+=b*b;zz+=c*c;m++}
      const axis=xx>=yy&&xx>=zz?0:yy>=zz?1:2,spread=Math.sqrt(Math.max(xx,yy,zz)/Math.max(1,m))
      sum.fill(0)
      for(let i=0;i<n;i+=2) {
        const q=Math.max(0,Math.min(3,Math.floor((x[3*i+axis]-centre[axis])/(spread+1e-4)*1.15+2)))
        sum[4*q]+=x[3*i];sum[4*q+1]+=x[3*i+1];sum[4*q+2]+=x[3*i+2];sum[4*q+3]++
      }
      for(let q=0;q<4;q++){const c=sum[4*q+3];if(c>2)ball[2+q].set(sum[4*q]/c,sum[4*q+1]/c,sum[4*q+2]/c,Math.cbrt(c*2*.24)*dough.d*1.18)}
    }
    this.gummi.shade(ball[6],ball[7])
    for(let i=0;i<this.pots.length&&firstPot+i<balls;i++)ball[firstPot+i].copy(this.pots[i])
  }
  /** Whatever else stands on the table and throws a shadow: up to seven balls. */
  readonly pots:T.Vector4[]=[]

  /** Something is laid down on the table. */
  lay(power:number,x:number,z:number) { this.room.whump(power*.5,x,z);this.sound()?.slap(power,x/2) }

  update(dt:number,wrap=true) {
    this.time+=dt
    for(const h of this.hands)h.update(dt)
    if(this.shown) {
      this.dough.step(dt)
      if(wrap)this.skin.wrap(this.dough,this.fine)
    }
    this.doughMesh.visible=this.shown
    this.room.update(dt,this.time)
    this.gummi.update(dt)
    this.crumbs.update(dt);this.flour.flush();this.air.update(dt,this.time)
    this.lamps(dt)
    this.lens(dt)
    for(const h of this.hands)h.reach(this.eye,this.aim,this.fov)
    const {hum:h}=this;if(this.hearth)h.fire=Math.max(h.fire,.16*fire);this.sound()?.frame?.(dt,h)
    h.fire=h.pour=h.fry=0
  }
  draw(dt:number) {
    const s=this.shake*.05,t=this.time
    this.world(this.eye.x+s*Math.sin(t*61),this.eye.y+s*Math.sin(t*73+1),this.eye.z,this.outEye)
    this.world(this.aim.x+s*Math.sin(t*67+2),this.aim.y+s*Math.sin(t*59),this.aim.z,this.outAim)
    shadeNext(this.shade)
    this.ctx.draw(this.outEye,this.outAim,this.fov,dt)
  }
  /** The barn stays where it is: whoever clears the scene away frees every shape that is in it. */
  dispose() { this.light.dispose() }
}
const spare=new T.Vector3(),up=new T.Vector3(0,1,0),sum=new Float64Array(16)