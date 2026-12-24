import * as T from 'three'
import type { FieldContext } from './field'
import { BakeryRoom, mouth, room, table } from './bakery-room'
import { Crumbs, FlourMap, RoomAir } from './bakery-air'
import { Mitten } from './bakery-hands'
import { Dough, Slab, kneaded, type Ways } from './bakery-dough'
import { Lawn } from './bakery-ground'
import { Skin } from './bakery-skin'
import { Baker } from './bakery-gummi'
import { shadeNext } from './close-shade'
import { activeGraphics } from './graphics'
import { hum, type BakerySound } from './bakery-sound'
import { parcels } from './farm-parcels'

// Everything that is in the bakehouse at once and lives there all the time: the
// room, the two hands, the dough, Gummi, the flour and the light. The stations
// (bakery-*.ts) borrow them, one after the other.

/** What the players do this frame. Either seat may do it: there is one bread. */
export interface Pedal {down:boolean, /** The fresh edge of it. */ press:boolean, steer:number}
export interface View {eye:readonly [number,number,number],aim:readonly [number,number,number],fov:number}
/** The view the work at the table is seen from. */
export const atTable:View={eye:[0,1.72,1.72],aim:[0,1.08,-.46],fov:44}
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
  readonly pedal:Pedal={down:false,press:false,steer:0}
  readonly dough:Dough
  readonly skin:Skin
  readonly doughMesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
  readonly gummi:Baker
  readonly board=new Slab(table.x-table.half,table.x+table.half,table.z-table.deep,table.z+table.deep,table.top)
  readonly lawn:Lawn
  /** How much of the ground round the aim the sun's own shadows cover, in metres. */
  shade=4.6
  /** Seconds since the door opened. */
  time=0
  /** The dough is there to be seen. */
  shown=true
  fire=.35
  /** The dough is a bread that keeps its shape: it is wrapped anew only when somebody asks. */
  still=false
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
  /** The oven is heard: not out on the meadow. */
  hearth=true
  constructor(readonly ctx:FieldContext,readonly sound:()=>BakerySound|undefined) {
    const tier=activeGraphics().shader,n=this.lumps=tier==='high'?920:tier==='medium'?700:480
    this.fine=fineOf[tier]
    this.dough=new Dough(n+160,.0262*Math.cbrt(920/n))
    this.lawn=new Lawn((x,z)=>this.meadow(x,z))
    this.dough.solids.push(this.board)
    const under=this.crumbs.ground
    this.crumbs.ground=(x,z,y)=>Math.abs(x)<room.x+.26&&Math.abs(z)<room.z+.26?under(x,z,y):this.lawn.at(x,z)
    this.dough.holds.push(this.blue.hold,this.red.hold)
    this.skin=new Skin(tier==='high'?14000:9000)
    this.doughMesh=new T.Mesh(this.skin.geometry,this.light.dough())
    this.doughMesh.name='Bakehouse · dough'
    this.doughMesh.frustumCulled=false
    this.gummi=new Baker(this.light)
    this.crumbs.onFlour=(x,z,much)=>this.flour.fall(x,z,much)
    const {house}=this
    house.name='Bakehouse at Ástún'
    house.add(this.room.root,this.air.mesh,this.crumbs.mesh,this.blue.root,this.red.root,this.blue.arm,this.red.arm,this.doughMesh,this.gummi.root)
    this.place()
    ctx.root.add(house)
    this.light.stand(house)
    // The evening sun as the room sees it.
    ;(this.light.uniforms.beam.value as T.Vector3).set(-.61,.162,-.776).applyAxisAngle(up,-house.rotation.y).normalize()
    this.blue.jump(-.5,.55,.5);this.red.jump(.5,.55,.5)
    this.cut(atTable)
    this.lamps()
  }
  // Twenty-two metres west of the farmhouse, its window square to the evening sun but for thirty degrees.
  private place() {
    const {ctx,house}=this,[,lat,lon]=parcels.find(([model])=>model==='astun')!
    const x=(lon-ctx.track.lon)*45400-22,z=(ctx.track.lat-lat)*111500+6
    let high=-1e9
    for(const a of [-3.6,0,3.6])for(const b of [-3,0,3])high=Math.max(high,ctx.ground(x+a,z+b))
    house.position.set(x,high+.42,z)
    house.rotation.y=.135
    house.updateMatrixWorld(true)
  }
  /** From the room into the valley. */
  world(x:number,y:number,z:number,out=new T.Vector3()) { return out.set(x,y,z).applyMatrix4(this.light.to) }
  /** And back. */
  local(p:T.Vector3) { return p.applyMatrix4(this.light.from) }
  /** Height of the meadow, in the room's own metres, at a place of the room. */
  meadow(x:number,z:number) { const p=this.world(x,0,z,spare);return this.ctx.ground(p.x,p.z)-this.house.position.y }

  ways(w:Ways) { this.dough.ways={...w} }
  /** Out in the open it has the light of the open. */
  private outdoors() {
    const [x,,z]=this.dough.centre,out=Math.max(Math.abs(x)-room.x,Math.abs(z)-room.z),k=Math.max(0,Math.min(1,(out+.2)/.9))
    const m=this.doughMesh.material
    m.userData.dough.inside.value=1-k;m.envMapIntensity=1-.62*k
  }
  rewrap() { if(this.still)this.dough.neighbours();this.skin.wrap(this.dough,this.fine) }
  /** Fresh dough on the table. */
  lump(n=Math.round(this.lumps*.75),x=table.x,z=table.z) {
    this.dough.clear();this.dough.lump(n,x,table.top+.13,z,.9);this.ways(kneaded);this.shown=true
  }
  private dusted=false
  /** A thin dusting of flour on the table, for the hands to leave their prints in. */
  dusting() {
    if(this.dusted)return
    this.dusted=true
    for(let i=0;i<46;i++){const a=i*2.4,r=.62*Math.sqrt((i+.5)/46);this.flour.fall(table.x+Math.cos(a)*r,table.z+.06+Math.sin(a)*r*.52,36,.12)}
  }
  /** What has slipped off the table lies in the middle of the dough again. */
  private strays() {
    const {n,x,o,v,gone,centre}=this.dough
    const low=table.top-.10,cx=Math.max(-.9,Math.min(.9,centre[0])),cz=Math.max(table.z-.3,Math.min(table.z+.3,centre[2]))
    for(let i=0;i<n;i++) {
      const a=3*i
      if(gone[i]||x[a+1]>low)continue
      x[a]=o[a]=cx+.02*((i*.618)%1-.5);x[a+1]=o[a+1]=table.top+.09;x[a+2]=o[a+2]=cz+.02*((i*.37)%1-.5);v[a]=v[a+1]=v[a+2]=0
    }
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
  private lamps() {
    const {light}=this,flicker=.86+.09*Math.sin(this.time*11.3)+.05*Math.sin(this.time*23.7+1)
    this.room.bulb(light.lampAt[0]);light.lampTint[0].set(3.0,2.5,1.85)
    const f=this.fire*flicker
    light.lampAt[1].set(mouth.x+.16,1.02,mouth.z,.16);light.lampTint[1].set(3.4*f,1.18*f,.30*f)
    light.lampAt[2].set(-1.35,1.62,-room.z+.35,.7);light.lampTint[2].set(.70,.76,.98)
    light.lampAt[3].set(.7,2.05,2.0,.8);light.lampTint[3].set(.95,.84,.76)
    const {ball}=light,{dough}=this
    for(const b of ball)b.w=0
    ball[0].set(this.blue.at.x,this.blue.at.y,this.blue.at.z-.04,.075);ball[1].set(this.red.at.x,this.red.at.y,this.red.at.z-.04,.075)
    // The dough: four balls along its longest way.
    if(this.shown&&dough.n) {
      const {x,n,gone,centre}=dough
      let xx=0,yy=0,zz=0,m=0
      for(let i=0;i<n;i+=3){if(gone[i])continue;const a=x[3*i]-centre[0],b=x[3*i+1]-centre[1],c=x[3*i+2]-centre[2];xx+=a*a;yy+=b*b;zz+=c*c;m++}
      const axis=xx>=yy&&xx>=zz?0:yy>=zz?1:2,spread=Math.sqrt(Math.max(xx,yy,zz)/Math.max(1,m))
      sum.fill(0)
      for(let i=0;i<n;i+=2) {
        if(gone[i])continue
        const q=Math.max(0,Math.min(3,Math.floor((x[3*i+axis]-centre[axis])/(spread+1e-4)*1.15+2)))
        sum[4*q]+=x[3*i];sum[4*q+1]+=x[3*i+1];sum[4*q+2]+=x[3*i+2];sum[4*q+3]++
      }
      for(let q=0;q<4;q++){const c=sum[4*q+3];if(c>2)ball[2+q].set(sum[4*q]/c,sum[4*q+1]/c,sum[4*q+2]/c,Math.cbrt(c*2*.24)*dough.d*1.18)}
    }
    this.gummi.shade(ball[6],ball[7])
    for(let i=0;i<this.pots.length&&i<6;i++)ball[8+i].copy(this.pots[i])
  }
  /** Whatever else stands on the table and throws a shadow: up to six balls. */
  readonly pots:T.Vector4[]=[]

  // ---------- blows ----------
  private struckAt=-1
  /** The dough comes down on the table: 0 to 1. The cups hop, a few grains of flour jump, the lens feels it. */
  whump(power:number,x:number=table.x,z:number=table.z,grains=8) {
    // One blow is one blow, though the dough takes a few frames to arrive.
    if(this.time-this.struckAt<.3)return
    this.struckAt=this.time
    const p=Math.min(1,power)
    this.room.whump(p,x,z);this.jolt(.1);this.sound()?.slap(p,x/2)
    if(grains)this.crumbs.throw('flour',Math.min(8,Math.round(grains*p)),x,table.top+.02,z,1.1*p,{up:.8,wide:1.2,spread:.12})
  }
  /** Something is laid down on the table. */
  lay(power:number,x:number,z:number) { this.room.whump(power*.5,x,z);this.sound()?.slap(power,x/2) }

  update(dt:number,wrap=true) {
    this.time+=dt
    for(const h of this.hands)h.update(dt)
    if(this.shown) {
      const {dough}=this
      if(!this.still) {
        for(const h of this.hands)if(h.hold.ids.length)dough.carry(h.hold,h.at.x+h.tip.x,h.at.y+h.tip.y,h.at.z+h.tip.z,Math.max(dt,1/120),1)
        dough.step(dt)
        this.strays()
        if(wrap)this.rewrap()
      }
      this.outdoors()
    }
    this.doughMesh.visible=this.shown
    this.room.update(dt,this.time)
    this.gummi.update(dt)
    this.crumbs.update(dt);this.flour.flush();this.air.update(dt,this.time)
    this.lamps()
    this.lens(dt)
    for(const h of this.hands)h.reach(this.eye,this.aim,this.fov)
    const {hum:h}=this;if(this.hearth)h.fire=Math.max(h.fire,.16*this.fire);this.sound()?.frame?.(dt,h)
    h.fire=h.pour=0
  }
  draw(dt:number) {
    const s=this.shake*.05,t=this.time
    this.world(this.eye.x+s*Math.sin(t*61),this.eye.y+s*Math.sin(t*73+1),this.eye.z,this.outEye)
    this.world(this.aim.x+s*Math.sin(t*67+2),this.aim.y+s*Math.sin(t*59),this.aim.z,this.outAim)
    shadeNext(this.shade)
    this.ctx.draw(this.outEye,this.outAim,this.fov,dt)
  }
  dispose() { this.ctx.root.remove(this.house);this.light.dispose() }
}
const spare=new T.Vector3(),up=new T.Vector3(0,1,0),sum=new Float64Array(16)