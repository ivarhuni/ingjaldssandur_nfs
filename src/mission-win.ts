import * as T from 'three'
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js'
import { makeView, type View } from './cutscene-camera'
import { heroPose, makeHeroes, type HeroId, type HeroPair } from './cutscene-actors'
import { Company, type Act, type Blocking, type CastId } from './cutscene-cast'
import { activeGraphics } from './graphics'
import { Fireworks, type Paint } from './show/fireworks'
import { ShowDust } from './show/show-dust'
import { skyDirection } from './sky'
import { openScenery } from './open-scenery'
import { houseGap } from './mission-ground'
import { terrainFor } from './terrain-height'
import type { FieldContext } from './field'
import { turnViews, type MissionCut, type Stand } from './mission-cut'
import type { KitHouse } from './mission-kit'
import type { LensTheatre, Wipe } from './mission-lens'
import { MissionMedal, type MedalLook } from './mission-medal'
import type { MissionGroup } from './missions/mission'
import type { HeroAct } from './story-acting'
import type { SuitId } from './story-suits'
import type { VehicleModel } from './types'

// It is done. The lens goes low before both heroes, they jump out, the
// neighbours walk in and clap once, one burst of paper. Then the place from the
// air, as it was and as it is, and a heavy medal falls and hangs.
// From there on nothing new happens: they stand, however long the page is open.

/** What the celebrations of one kind of mission have in common. */
export interface Flavour {
  readonly wipes:readonly Wipe[]
  /** Who comes. */
  readonly who:readonly CastId[]
  readonly suit:SuitId
  readonly paints:readonly Paint[]
  readonly enamel:number
  readonly ribbon:readonly [number,number]
  /** The celebration begins with a dissolve, not with a flight from wherever the ending stood.
   *  They stood on the ground in the picture before, so they stand on it in the first one here. */
  readonly dissolve?:boolean
  /** A quiet evening: they stand there with a cup of cocoa in one hand and wave with the other. */
  readonly cocoa?:boolean
  /** The machine stands still among them: on a meadow its wheels would leave the ground. */
  readonly parked?:boolean
}
export const flavours:Readonly<Record<MissionGroup,Flavour>>={
  sea:{wipes:['wave','bubbles'],who:['betty','siggi','halli'],suit:'rubbish',paints:['blue','white','gold'],enamel:0x0a5f8c,ribbon:[0x0b3c66,0x5fd7ee]},
  road:{wipes:['dust','bale'],who:['gummi','brodir','betty'],suit:'mow',paints:['gold','red','white'],enamel:0xd77a08,ribbon:[0x20242c,0xffc21f]},
  farm:{wipes:['bale','door'],who:['arelia','una','gudni'],suit:'bale',paints:['green','gold','red'],enamel:0x1c7a3c,ribbon:[0x145c2c,0xf4d35e]},
  build:{wipes:['door','paint'],who:['gummi','mundi','una'],suit:'kubb',paints:['red','blue','gold'],enamel:0xb3261a,ribbon:[0x7e1a14,0xf3e6c8]},
  sky:{wipes:['cloud','page'],who:['gummi','logi','eyrun'],suit:'rake',paints:['white','blue','pink'],enamel:0x2b74d9,ribbon:[0x1b3f8f,0xffffff]},
  race:{wipes:['flag','dust'],who:['logi','gauja','halli'],suit:'rally',paints:['red','gold','blue'],enamel:0x23262e,ribbon:[0x111319,0xf5f5f5]},
  winter:{wipes:['snow','aurora'],who:['halli','gauja','arelia'],suit:'snowmobile',paints:['blue','white','green'],enamel:0x243a8c,ribbon:[0x1a2658,0x9fe8ff]},
  surprise:{wipes:['page','door'],who:['una','sigurvins','betty'],suit:'bonfire',paints:['pink','gold','green'],enamel:0x8a2a9c,ribbon:[0x5a1a6c,0xffc8f0]},
}

export interface Win {
  /** One short sentence for whoever reads aloud, and the number the save keeps. */
  readonly summary:string
  readonly score?:number
  /** Not shown any more: every mission that is done has all three. */
  readonly stars?:0|1|2|3
  /** Not shown any more: there is no last joke. */
  readonly last?:boolean
  /** Not shown any more: nothing counts up at the end. */
  readonly count?:{readonly value:number,readonly unit?:string,readonly best?:number}
  /** Where the two of them stand when it is done, if they are out of their machine already: they leap from there. */
  readonly from?:Readonly<Record<'aron'|'joi',{readonly x:number,readonly y:number,readonly z:number}>>
  /** They stay where `from` has them: whoever stands between them is the one the picture is about. */
  readonly stay?:boolean
  /** Flat, dry ground where they dance, and the way they look. Before the machine unless said. */
  readonly at?:Stand
  /** The machine of the mission. It dances on its springs with them. */
  readonly machine?:T.Object3D
  /** Or it dances its own way: t seconds since the start, beat counts up by one every beat. */
  readonly dance?:(t:number,beat:number)=>void
  /** It begins with a dissolve here too, whatever the mission's group does: the ending stands far from the dance floor, or something is between them. */
  readonly dissolve?:boolean
  /** Neighbours of this mission's own. */
  readonly who?:readonly CastId[]
  /** The enamel, the ribbon and the picture of its medal. */
  readonly medal?:Partial<MedalLook>
}

const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
const mix=(a:number,b:number,u:number)=>a+(b-a)*u
const soft=(u:number)=>{const v=clamp(u);return v*v*v*(v*(6*v-15)+10)}
/** Seconds of a beat, and how many they dance: then everybody stands. */
const bar=.47, beats=12
type Part='party'|'air'|'medal'
const quiet:readonly HeroAct[]=(['aron','joi'] as const).flatMap((who,k):HeroAct[]=>[
  {who,t:-9,dur:1e6,do:'cup',face:'smile'},
  {who,t:.8+k*.9,dur:1.5,do:'wave',face:'grin'},{who,t:3.6,do:'glance',face:'grin'},{who,t:5.4,do:'glance',face:'smile'},
])
const partSeconds:Record<Part,number>={party:5.4,air:3.9,medal:Infinity}
/** Seconds that no press may cut short, and from the fall of the medal to the way on. */
const sure=2, hung=2.7

export class MissionWin {
  readonly root=new T.Group()
  private readonly fireworks:Fireworks
  private readonly dust:ShowDust
  private readonly heroes:HeroPair
  private readonly cast:Company
  readonly medal:MissionMedal
  private readonly lens={fov:44} as T.PerspectiveCamera
  private win?:Win
  private driver?:VehicleModel
  private machine?:T.Object3D
  private rest?:{p:T.Vector3,q:T.Quaternion,lamp?:number}
  private card?:()=>void
  private carded=false
  private part:Part='party'
  private at=0
  /** Seconds since the win began, and since the heroes began to dance. */
  time=0
  private danced=0
  private readonly from=makeView()
  private readonly now=makeView()
  private readonly want=makeView()
  private blend=0
  private stand?:Stand
  private side:1|-1=1
  private paths=new Map<CastId,{path:Blocking,acts:readonly Act[]}>()
  private shells=0
  private fresh=false
  // Before and after.
  private memory?:T.WebGLRenderTarget
  private wanted?:View
  private grab=false
  private canvasCopy?:T.FramebufferTexture
  private readonly recall:FullScreenQuad
  private recalled=0
  private readonly sun:T.Vector3

  constructor(private readonly ctx:FieldContext,private readonly house:KitHouse,private readonly flavour:Flavour,private readonly theatre:LensTheatre,
              private readonly cuts:MissionCut) {
    const {light}=ctx
    this.sun=skyDirection(ctx.track,light)
    this.fireworks=new Fireworks(this.sun,light==='day'?.7:light==='aurora'?.8:1)
    this.dust=new ShowDust(ctx.winter?0xe8eef6:0xa3988a,activeGraphics().shader==='high')
    this.heroes=makeHeroes(flavour.suit)
    this.cast=new Company(flavour.who,(x,z)=>ctx.ground(x,z))
    this.root.name='Celebration'
    this.root.add(this.fireworks.root,this.dust.mesh,this.heroes.root,this.cast.root)
    ctx.root.add(this.root)
    this.night=light==='aurora'
    this.medal=new MissionMedal({enamel:flavour.enamel,ribbon:flavour.ribbon,picture:house.picture})
    this.medal.root.visible=false
    theatre.shelf.add(this.medal.root)
    this.recall=new FullScreenQuad(new T.ShaderMaterial({name:'As it was',depthTest:false,depthWrite:false,toneMapped:false,transparent:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,
      uniforms:{was:{value:null},t:{value:0},aspect:{value:1.6},kept:{value:1.6}},vertexShader:'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy,0.,1.); }',
      fragmentShader:/* glsl */`uniform sampler2D was; uniform float t, aspect, kept; varying vec2 at;
        void main() {
          // The place as it was, and a band of gold that sweeps it away.
          float in_ = smoothstep(0.,.25,t), u = smoothstep(1.05,2.15,t);
          // A window of another shape since then shows less of it, never a stretched one.
          vec2 there = (at - .5)*vec2(min(1.,aspect/kept),min(1.,kept/aspect)) + .5;
          float x = at.x + (at.y - .5)*.22/aspect, edge = mix(-.2,1.2,u), old = smoothstep(edge - .001,edge + .001,x)*in_;
          vec3 c = texture2D(was,there).rgb; float grey = dot(c,vec3(.3,.59,.11));
          c = mix(c,vec3(grey)*vec3(1.04,.98,.88),.42)*(.96 - .30*dot(at - .5,at - .5));
          float d = (x - edge)*aspect, line = exp(-d*d*2600.), glow = exp(-abs(d)*(d > 0. ? 26. : 7.))*step(.001,u)*(1. - step(.999,u));
          vec3 gold = vec3(1.,.78,.30)*(line*1.6 + glow*.55)*step(.001,u)*(1. - step(.999,u));
          gl_FragColor = vec4(c*old + gold,old);
        }`})) 
  }
  /** Shells belong to the dark. By day there are none. */
  private readonly night:boolean
  get on() {return !!this.win}
  /** Counts up by one with every beat of the dance, and stands still at its end. */
  get beat() {return Math.min(beats,this.danced/bar)}
  get done() {return this.carded}

  keepBefore(view:View) {this.wanted=view}
  /** Behind the loading screen, once everything has been drawn: the people wait out of sight. */
  sleep(send:FieldContext['draw']) {
    this.heroes.root.visible=false
    this.cast.only([])
    this.fireworks.reset()
    this.medal.root.visible=false
    if(!this.wanted)return
    const {eye,aim,fov}=this.wanted
    this.grab=true
    send(eye,aim,fov,0)
    this.house.over?.(r=>this.shot(r))
  }

  start(win:Win,driver:VehicleModel|undefined,card:()=>void) {
    this.win=win
    this.driver=driver
    this.card=card
    this.machine=win.machine??driver?.root
    // They have climbed out: nobody sits in it any more.
    this.machine?.traverse(o=>{if(o.visible&&seated.test(o.name)) {o.visible=false;this.empty.push(o)}})
    this.place(win.at)
    this.go('party')
  }
  private readonly empty:T.Object3D[]=[]
  private go(part:Part) {
    this.part=part
    this.at=0
    this.blend=0
    copy(this.now,this.from)
    const {house}=this, {sound}=house
    if(part==='party') {
      sound?.cheer?.()
      if(!this.night)this.guns()
      this.enter()
    }
    if(part==='air'&&this.memory)this.recalled=0
    if(part==='medal') {
      this.recalled=0
      this.theatre.shelf.visible=true
      this.medal.drop()
    }
  }

  /** Room for the dance: before the machine if it can be, on ground that is level, dry and free. */
  private place(at?:Stand) {
    const {ground,track}=this.ctx, m=this.machine, p=new T.Vector3()
    let yaw=0, front=0
    if(m) {
      m.updateWorldMatrix(true,false)
      p.setFromMatrixPosition(m.matrixWorld)
      const f=new T.Vector3(0,0,-1).transformDirection(m.matrixWorld)
      yaw=Math.atan2(f.x,-f.z)
      front=this.driver&&m===this.driver.root?-this.driver.axles.front+2.5:4.2
    } else {
      const {eye,aim}=this.cuts.asked, d=Math.min(9,Math.hypot(eye.x-aim.x,eye.z-aim.z))
      yaw=Math.atan2(eye.x-aim.x,-(eye.z-aim.z))
      p.set(eye.x-Math.sin(yaw)*d*.75,0,eye.z+Math.cos(yaw)*d*.75)
    }
    if(at)this.stand=at
    else {
      const land=terrainFor(track), things=openScenery(track), wall=houseGap(track)
      let least=Infinity
      for(const far of [front,front+4,11,17,25,35,48])for(let i=0;i<16;i++) {
        // The first bearings are the ones the machine itself looks along.
        const y=yaw+(i%2?-1:1)*Math.ceil(i/2)*Math.PI/8, s=Math.sin(y), c=Math.cos(y), x=p.x+s*far, z=p.z-c*far, h=ground(x,z)
        let cost=Math.ceil(i/2)*.10+(far-front)*.16
        if(cost>=least)continue
        for(const [r,k] of [[0,0],[3,0],[6.4,2],[6.4,-2],[0,3.2],[0,-3.2],[-2,0]]) {
          const px=x+s*r+c*k, pz=z-c*r+s*k, g=ground(px,pz)
          cost+=Math.abs(g-h)*.9+(land.wet(px,pz,g)||g<1.1?40:0)+(things?.occupied(px,pz,1.2)?14:0)+(wall(px,pz)<1.4?40:0)
        }
        if(cost<least) {least=cost;this.stand={x,z,yaw:y}}
      }
    }
    // The lens goes to the side of the sun, so that faces are lit.
    const {yaw:way}=this.stand!
    this.side=this.sun.x*Math.cos(way)+this.sun.z*Math.sin(way)>=0?1:-1
  }
  /** Right of the dance floor, above it and ahead of it, as those see it who look out from it. */
  private spot(right:number,up:number,ahead:number,out=new T.Vector3()) {
    const {x,z,yaw}=this.stand!, s=Math.sin(yaw), c=Math.cos(yaw), px=x+right*c+ahead*s, pz=z+right*s-ahead*c
    return out.set(px,this.ctx.ground(px,pz)+up,pz)
  }
  /** Lifts a lens until it sees the dance floor over the land between them. */
  private over(eye:T.Vector3,room:number) {
    const floor=this.spot(0,1.3,0,sight), {ground}=this.ctx
    let lift=0
    for(let u=.1;u<1.05;u+=.1)
      lift=Math.max(lift,(ground(mix(floor.x,eye.x,u),mix(floor.z,eye.z,u))+room*u-mix(floor.y,eye.y,u))/u)
    eye.y+=lift
  }
  /** The heading of the people (0 faces +z) that look out from the floor, turned a little. */
  private facing(turn=0) {return Math.PI-this.stand!.yaw+turn}

  private enter() {
    this.danced=.001
    this.heroes.root.visible=true
    const {flavour,win,side}=this, who=(win?.who??flavour.who).filter(id=>this.cast.ids.includes(id))
    // Nobody stands behind another where the last picture is seen from.
    const places:readonly [number,number][]=[[2.0*side,-.6],[-1.6*side,-.2],[-2.8*side,-.6],[3.2*side,-1.5]]
    this.paths.clear()
    who.forEach((id,i)=>{
      const [right,ahead]=places[i%4], far=right+Math.sign(right)*(6+i*.6), a=this.spot(far,0,ahead-1.6), b=this.spot(right,0,ahead), start=Math.atan2(b.x-a.x,b.z-a.z)
      const t0=.05+i*.15, path=this.cast.path(id,{x:a.x,z:a.z,yaw:start},[{t:t0,to:[b.x,b.z],speed:2.6,face:this.facing(right*.12)}]), t1=path.end
      // They walk in, clap once and stay.
      this.paths.set(id,{path,acts:[{do:'smile',t:0},{do:'clap',t:t1,dur:2.6}]})
    })
    // In their places before the next picture is drawn.
    this.people(0)
  }
  private readonly acts:readonly HeroAct[]=[
    ...(['aron','joi'] as const).flatMap((who,k):HeroAct[]=>[
      {who,t:.75+k*.12,dur:1.38,do:'hop',face:'grin'},{who,t:.8+k*.1,dur:1.5,do:'raise',face:'grin'},
      {who,t:2.75,dur:.6,do:'greet',face:'grin'},
      {who,t:3.75,dur:1.84,do:'hop',face:'grin'},{who,t:3.7,dur:1.9,do:'wave',face:'grin'},
      {who,t:5.6,do:'glance',face:'smile'},
    ]),
  ]
  private people(dt:number) {
    if(!this.danced||!this.stand)return
    this.danced+=dt
    const t=this.danced, {heroes,ctx,side,win}=this, stay=!!win?.stay&&!!win.from, stood=stay||!!this.flavour.dissolve&&!win?.from
    for(const [k,who] of (['aron','joi'] as const).entries()) {
      // With the cups they stand a little further apart: the letters on the roof of the hall do not grow out of Jói's head.
      const hero=heroes[who], right=(k?this.flavour.cocoa?.88:.62:-.52)*side, u=stood?1:clamp((t-.05-k*.14)/.62), out=win?.from?.[who]
      const to=stay&&out?this.a.set(out.x,out.y,out.z):this.spot(right,0,0,this.a), from=out?this.b.set(out.x,out.y,out.z):this.spot(right*2.4,0,-3.1,this.b)
      hero.rig.position.lerpVectors(from,to,u)
      // From where he stands, or out of the machine in one leap, from its own door.
      if(out)hero.rig.position.y+=stay?0:Math.sin(Math.PI*u)*.55
      else hero.rig.position.y=ctx.ground(hero.rig.position.x,hero.rig.position.z)+(u<1?((1-u)*.9+Math.sin(Math.PI*u)*.95)*(1-u**6):0)
      hero.rig.rotation.set(0,this.facing(-right*.25)+(out?0:(1-soft(u*1.1))*side*.9),0)
      hero.rig.visible=!!out||u>0
      hero.apply(heroPose(who as HeroId,this.flavour.cocoa?quiet:this.acts,t))
      if(!stood&&u>=1&&!(this.landed&1<<k)) {
        this.landed|=1<<k
        for(let i=0;i<9;i++) {const a=i/9*6.283;this.dust.puff({x:to.x,y:to.y+.05,z:to.z,vx:Math.cos(a)*2.2,vy:.35,vz:Math.sin(a)*2.2,size:.75,life:.9,cover:.30,rise:.2})}
      }
    }
    for(const [id,{path,acts}] of this.paths)this.cast.play(id,t,acts,{blocking:path})
  }
  private landed=0
  private readonly a=new T.Vector3()
  private readonly b=new T.Vector3()

  private dance() {
    const {machine,win,driver}=this
    if(!this.danced)return
    if(win?.dance) {win.dance(this.danced,this.beat);return}
    if(this.flavour.parked)return
    if(!machine||machine===win?.machine&&!win.machine)return
    this.rest??={p:machine.position.clone(),q:machine.quaternion.clone(),lamp:driver?.lamps?.emission.y}
    const {p,q,lamp}=this.rest, b=this.beat, up=clamp(this.danced/1.2), hop=Math.abs(Math.sin(b*Math.PI))**1.6
    machine.position.set(p.x,p.y+hop*.11*up,p.z)
    tilt.set(Math.sin(b*Math.PI*.5)*.035*up,0,Math.sin(b*Math.PI)*.062*up)
    machine.quaternion.copy(q).multiply(turn.setFromEuler(tilt))
    if(driver?.lamps&&lamp!==undefined)driver.lamps.emission.y=lamp*(1+1.6*up*Math.max(0,Math.sin(b*Math.PI*2)))
  }

  /** One burst of paper, behind the people and above their heads: none before the lens, none over the grass. */
  private guns() {
    for(const s of [0,1] as const)this.fireworks.paperFrom(s,this.spot(s?7:-7,3,-9),true)
  }
  private readonly out=new T.Vector3()
  private shell() {
    const k=this.shells++, {dust,fireworks,now,flavour}=this, way=this.out.subVectors(now.aim,now.eye).setY(0).normalize()
    const beyond=78+50*dust.lot(), across=((k*.618+dust.lot()*.2)%1-.5)*beyond*1.2
    const at=new T.Vector3().copy(now.eye).addScaledVector(way,beyond)
    at.x-=way.z*across
    at.z+=way.x*across
    const ground=this.ctx.ground(at.x,at.z)
    at.y=Math.max(ground,now.eye.y-6)+beyond*(.27+.18*dust.lot())
    const {paints}=flavour
    fireworks.launch(at,ground,'peony',paints[k%paints.length],way,.85+.4*dust.lot())
  }
  /** The smoke that is left where a shell opened. */
  private flowers() {
    const {fireworks,dust}=this, lot=()=>dust.lot()-.5
    for(const {x,y,z} of fireworks.opened)for(let i=0;i<6;i++)
      dust.puff({x:x+lot()*14,y:y+lot()*14,z:z+lot()*14,vx:lot()*9,vy:lot()*6,vz:lot()*9,size:11+6*dust.lot(),life:4.5,cover:.13,smoke:1,rise:-.4})
  }

  /** press: a pedal or confirm is down. A new one goes on. */
  frame(dt:number,press:boolean) {
    if(!this.win)return
    this.time+=dt
    this.at+=dt
    if(!press)this.fresh=true
    else if(this.fresh&&this.time>sure) {
      this.fresh=false
      if(this.part!=='medal') {this.go('medal');return}
      if(this.at>.9)this.at=Math.max(this.at,hung)
    }
    if(this.at>=partSeconds[this.part])this.go(this.part==='party'&&!this.stand?.near?'air':'medal')
    this.people(dt)
    this.dance()
    // At night three shells while they dance, and none after.
    if(this.night&&this.part==='party'&&this.shells<3&&this.at>.7+this.shells*.7)this.shell()
    this.lens.fov=this.now.fov
    this.fireworks.update(dt,this.lens,typeof innerHeight==='number'?innerHeight*(globalThis.devicePixelRatio||1):900)
    this.flowers()
    this.dust.update(dt)
    if(this.part==='medal')this.prize(dt)
  }
  private prize(dt:number) {
    const {medal,house:{sound},theatre}=this
    // It hangs on the left of those who stand there.
    const {aspect}=theatre.camera, wide=1.456*aspect, scale=clamp(aspect/1.6,.6,1.05)*.57
    medal.root.position.set(-wide*.60,.39,0)
    medal.root.scale.setScalar(scale)
    medal.update(dt)
    // Its three notes.
    for(const i of medal.landed)if(i)sound?.note?.([587.33,739.99,880][i-1])
    if(!this.carded&&this.at>=hung) {this.carded=true;this.card?.()}
  }

  /** Where the lens is. asked: what the mission would show. */
  view(asked:View,dt:number):View {
    const {want,now,from,part,at,side}=this
    if(!this.time||this.blend===0&&part!=='medal'&&!now.eye.lengthSq())copy(asked,now),copy(asked,from)
    // A long way takes longer.
    const far=this.stand?Math.hypot(from.eye.x-this.stand.x,from.eye.z-this.stand.z):0
    this.blend=Math.min(1,this.blend+dt/({party:1.15+clamp((far-8)*.022,0,.9),air:1.5,medal:1.3} as const)[part])
    const u=at/Math.min(partSeconds[part],8), dissolve=this.flavour.dissolve||this.win?.dissolve
    if(dissolve&&part==='party')this.blend=1
    if(part==='party') {
      // Low before them, and round to the other side.
      const w=soft(u)
      this.spot(side*mix(3.6,-1.4,w),mix(dissolve?1.25:.62,1.15,w),mix(4.6,5.6,w),want.eye)
      this.spot(side*mix(.1,-.1,w),mix(1.35,1.15,w),-1.2,want.aim)
      want.fov=mix(50,44,w)
    } else if(part==='air') {
      if(this.memory&&this.wanted)copy(this.wanted,want)
      else {
        const w=u*.7+.2, a=side*mix(-.5,.65,w)
        this.spot(Math.sin(a)*mix(12,23,w),mix(4.5,11,w),Math.cos(a)*mix(12,23,w),want.eye)
        this.over(want.eye,3)
        this.spot(0,5.2,-12,want.aim)
        want.fov=56
      }
      if(this.memory&&this.blend>=1)this.recalled+=dt
    } else {
      this.spot(side*1.9,1.25,6.2,want.eye)
      // The medal has the left of the picture, so they stand on the right.
      this.spot(0,1.28,-.6,want.aim)
      right.subVectors(want.aim,want.eye).cross(up).normalize()
      const shift=clamp(this.theatre.camera.aspect/1.6,.4,1.2)*1.45
      want.aim.addScaledVector(right,-shift)
      want.eye.addScaledVector(right,-shift*.55)
      want.fov=44
    }
    turnViews(from,want,soft(this.blend),now)
    if(part==='air'&&!(this.memory&&this.wanted))this.over(now.eye,.35)
    now.eye.y=Math.max(now.eye.y,this.ctx.ground(now.eye.x,now.eye.z)+.35)
    return now
  }

  /** Called with every finished picture on the canvas: keeps the first one, or lays it over the last. */
  shot(r:T.WebGLRenderer) {
    const material=this.recall.material as T.ShaderMaterial, clear=r.autoClear
    if(this.grab) {
      this.grab=false
      r.getDrawingBufferSize(size)
      const whole=this.canvasCopy=new T.FramebufferTexture(size.x,size.y)
      whole.minFilter=whole.magFilter=T.LinearFilter
      r.copyFramebufferToTexture(whole)
      const wide=Math.min(1920,size.x), target=this.memory=new T.WebGLRenderTarget(wide,Math.round(wide*size.y/size.x),{depthBuffer:false})
      const lay=new FullScreenQuad(new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:{was:{value:whole}},
        vertexShader:'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy,0.,1.); }',fragmentShader:'uniform sampler2D was; varying vec2 at; void main() { gl_FragColor = vec4(texture2D(was,at).rgb,1.); }'}))
      r.setRenderTarget(target)
      lay.render(r)
      r.setRenderTarget(null)
      lay.material.dispose()
      lay.dispose()
      whole.dispose()
      this.canvasCopy=undefined
      material.uniforms.was.value=target.texture
      material.uniforms.kept.value=size.x/Math.max(1,size.y)
      // Once now, so that it is linked when it is wanted.
      material.uniforms.t.value=9
      r.autoClear=false
      this.recall.render(r)
      r.autoClear=clear
      return
    }
    if(!this.memory||this.part!=='air'||!this.recalled||this.recalled>2.4)return
    material.uniforms.t.value=this.recalled
    r.getDrawingBufferSize(size)
    material.uniforms.aspect.value=size.x/Math.max(1,size.y)
    r.autoClear=false
    this.recall.render(r)
    r.autoClear=clear
  }

  dispose() {
    const {rest,machine,driver}=this
    if(rest&&machine) {
      machine.position.copy(rest.p)
      machine.quaternion.copy(rest.q)
      if(driver?.lamps&&rest.lamp!==undefined)driver.lamps.emission.y=rest.lamp
    }
    for(const o of this.empty)o.visible=true
    this.medal.dispose()
    this.memory?.dispose()
    this.canvasCopy?.dispose()
    this.recall.material.dispose()
    this.recall.dispose()
  }
}
const copy=(from:View,to:View)=>{to.eye.copy(from.eye);to.aim.copy(from.aim);to.fov=from.fov;return to}
/** Whoever sits in a machine, by the names their makers gave them. */
const seated=/^(Jói|Aron Máni|Driver|Road crew · Aron|Rider)/
const tilt=new T.Euler(), turn=new T.Quaternion(), right=new T.Vector3(), sight=new T.Vector3(), up=new T.Vector3(0,1,0), size=new T.Vector2()
