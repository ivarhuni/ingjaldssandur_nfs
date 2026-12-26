import * as T from 'three'
import { castMaterial, Contacts } from '../../cast-kit'
import { blocking, perform, type Act, type Blocking, type CastFigure, type Pose } from '../../cutscene-cast'
import type { Hero } from '../../story-acting-rig'
import { heroPose } from '../../story-acting'
import type { SubBoat } from '../../sub-boat'
import type { SubSound } from '../../sub-sound'
import type { Hands } from '../../sub-hands'
import { soak } from '../../sub-light'
import { clamp, ease, mix, smooth, type Stuff } from '../../sub-make'
import { brothers } from './boys'
import { snowLight, type Gift } from './gifts'
import { laid } from './pack'
import type { Part } from './part'
import { afloat, floor, holeOut, house, step, type Shore } from './shore'
import type { Sledge } from './sledge'
import { makeToy, type Toy } from './toys'

// The last step. Aron Máni carries one parcel after the other to the boards
// before the door. Viðar opens his, Ragnar Flóki his, and both of them the third
// one. Then Ragnar Flóki sits down in the empty box. All of it is one line of
// time, and held W lets it run.

const X=house.x, Z=house.z, P=Z-1.0, top=step.top
/** Seconds on that line for one second of held W. */
const rate=.86
/** Where each of them has a toy in his hands: before his chest, under his chin. */
const breast=[{x:X+1.15,y:.46},{x:X-1.17,y:.37}] as const
/** Where the sledge stands, across, beside the boards and out of the lens's way to the door. */
const sled={x:X-4.6,z:Z-3.1,yaw:Math.PI/2} as const
/** Jói afi lifts each parcel off it, turns to the door with it, and gives it to Aron Máni, who waits for it beside the boards. */
const gives={x:X-2.88,z:Z-2.05,yaw:Math.PI/2} as const, waitsAt={z:Z-2.05,yaw:-Math.PI/2} as const, begins={x:X-3.9,z:Z-3.0} as const
/** Where each parcel goes, and who opens it. */
const spots=[X+.92,X-.94,X] as const
/** For each of them: Jói afi takes it, has it up (the first one before anybody looks), stands with it before Aron Máni, has let go of it; and Aron Máni puts it down and stands up again. */
const carries=[{take:-.7,up:0,give:1.7,go:2.4,put:4.9,left:5.6},{take:7.2,up:8.0,give:9.6,go:10.4,put:12.6,left:13.3},{take:14.2,up:15.2,give:16.9,go:17.9,put:20.8,left:21.6}] as const
const opens=[5.6,13.6,25.2] as const
/** The three toys are out and lie in small hands at this second of the opening, and an opened parcel is done. */
const out=5.6
const sets=[{from:11.6,to:12.9,x:X+1.52},{from:19.6,to:20.8,x:X-1.52}] as const
const push={from:13.4,to:14.7} as const, rock={from:21.0,to:22.6} as const
/** Viðar's tractor is out of its box. */
const laughs=opens[0]+4.9
const shared=31.6, climb={from:32.3,to:34.0} as const, last=36.6
/** They stand here at the end: beside the boards, turned to the two boys. */
const ends={aron:{x:X-2.42,z:Z-1.30,yaw:Math.PI/2+.42},joi:{x:X-2.98,z:Z-.74,yaw:Math.PI/2+.50}} as const
/** Behind the house, where no picture cuts it in two. */
const stored={x:X-1.5,z:Z+9,yaw:.25} as const
interface View {readonly eye:T.Vector3,readonly aim:T.Vector3,readonly fov:number}
const view=(eye:readonly [number,number,number],aim:readonly [number,number,number],fov:number):View=>({eye:new T.Vector3(...eye),aim:new T.Vector3(...aim),fov})
/** The lens: the two in the door, all of it, nearer to the parcels, and the picture that stays. */
const views=[{at:0,to:0,...view([X+1.45,1.5,holeOut.z+.3],[X+.16,.98,Z-.3],37)},{at:.3,to:3.2,...view([X-.8,2.1,holeOut.z-7.8],[X-.2,1.0,Z-1.4],36)},{at:5.4,to:9.6,...view([X+.06,1.62,holeOut.z-2.7],[X-.24,.90,Z-1],38)},{at:23.6,to:27.6,...view([X+.10,1.42,holeOut.z-1.9],[X+.06,.84,Z-1],25)},{at:33.8,to:last,...view([X-4.3,2.4,holeOut.z-7.6],[X+1.75,1.75,Z-1.2],47)}] as const
const v0=new T.Vector3(), v1=new T.Vector3()
type Spot={x:number,y:number,z:number}

export class Door implements Part {
  readonly place='shore'
  readonly eye=new T.Vector3()
  readonly aim=new T.Vector3()
  fov=views[0].fov as number
  done=false
  /** Seconds on the line of time. */
  s=0
  readonly vidar:CastFigure
  readonly ragnar:CastFigure
  readonly toys:readonly Toy[]
  readonly view=views[0]
  private t=0
  private rate=0
  private rustled=-9
  private landed=false
  private readonly ways:{vidar:Blocking,ragnar:Blocking}
  /** The soft dark under small feet. */
  private readonly under=new Contacts(2)
  constructor(private readonly shore:Shore,of:Stuff,private readonly boat:SubBoat,private readonly sledge:Sledge,private readonly gifts:readonly Gift[],private readonly sound:SubSound,
    /** One of the two brothers is heard. */
    private readonly glad:(name:'kid-vidar-laugh'|'kid-ragnar-squeal',pan:number)=>void=()=>{}) {
    const {vidar,ragnar}=brothers(soak(castMaterial()));this.vidar=vidar;this.ragnar=ragnar
    const {root}=shore;root.add(vidar.root,ragnar.root,this.under.mesh);for(const h of [boat.pair.aron,boat.pair.joi])wholeShadow(h.rig)
    this.toys=[makeToy('tractor',of),makeToy('sheep',of),makeToy('boat',of)];for(const t of this.toys)root.add(t.root)
    const face=Math.PI
    this.ways={
      vidar:blocking({x:X+.25,z:Z+.20,yaw:face-.10},[{t:2.4,to:[X+.32,Z-.26],speed:.85},{t:3.0,to:[X+1.22,Z-.55],speed:.85,face},{t:22.4,to:[X+.30,Z-.42],speed:.75,face},{t:shared,to:[X+.64,Z-.46],speed:.5,face}],vidar),
      ragnar:blocking({x:X-.24,z:Z+.12,yaw:face+.10},[{t:3.2,to:[X-.32,Z-.26],speed:.7},{t:3.9,to:[X-1.24,Z-.54],speed:.7,face},{t:22.5,to:[X-.29,Z-.42],speed:.75,face}],ragnar),
    }
    this.ready()
  }
  /** Everybody where they are when the submarine comes up: the boys in the door, the parcels still aboard. */
  ready() {
    this.s=0;this.rate=0;this.done=false;this.landed=false;this.rustled=-9;this.toys.forEach(t=>{t.root.visible=false;t.move(0)})
    // Her lamps would shine into the lens as it leaves her for the door. They come on again when she has turned.
    this.boat.lamps=0;this.boys()
  }
  enter() {
    const {boat,shore:{root},sledge}=this
    this.ready()
    // Nobody looks this way yet: the two are out on the ice, and the sledge with them, untied.
    root.add(boat.root);boat.root.position.set(holeOut.x,afloat,holeOut.z+.4);boat.root.rotation.set(0,Math.PI,0);boat.root.updateMatrixWorld()
    boat.manned=false;boat.lampTurn.set(.55,.10)
    root.add(boat.pair.aron.rig,boat.pair.joi.rig);boat.pair.aron.rig.visible=boat.pair.joi.rig.visible=true
    sledge.load();sledge.hitched(false);sledge.ropes.visible=false;root.add(sledge.root);sledge.root.position.set(sled.x,floor(sled.x,sled.z)+.004,sled.z);sledge.root.rotation.set(0,sled.yaw,0)
    root.updateMatrixWorld(true);sledge.root.updateMatrixWorld(true)
    this.waits=this.gifts.map(g=>{const at=new T.Vector3();g.root.getWorldPosition(at);root.worldToLocal(at);root.add(g.root);const {steep,edge}=g.paper;steep.far=0;steep.near=1.6;edge.far=step.deep-(Z-P)-g.size.d/2;edge.near=9;g.root.position.copy(at);g.root.rotation.set(0,sled.yaw,0);return at})
    this.set(0);this.look()
  }
  private waits:readonly T.Vector3[]=[]
  /** While the submarine is still coming up. */
  wait(dt:number) {this.t+=dt;this.boys()}
  update(dt:number,hands:Hands) {
    this.t+=dt;this.rate=ease(this.rate,hands.pace||(this.s>=climb.from&&this.s>0?.8:0),4,dt)
    const before=this.s;this.s=Math.min(last,before+dt*rate*this.rate)
    this.set(before);this.look()
    this.float(dt)
    if(this.s>=last)this.done=true
  }
  /** She lies in the hole, and her lamps look over to the door. */
  private float(dt:number) {
    const {boat,t}=this, {root}=boat
    // Slowly round, until her face is towards the door.
    root.position.y=afloat+.045*Math.sin(t*1.1);root.rotation.set(.018*Math.sin(t*.8+1),Math.PI-.5*smooth(this.s,.6,7),.022*Math.sin(t*.95),'YXZ')
    boat.lamps=smooth(this.s,3.5,6);boat.update(dt,{speed:0,turn:0,climb:0})
    // Her motor stops; a little water laps at the ice.
    this.sound.run(0,.5*(1-smooth(this.s,0,2.5)),.35)
  }
  /** Everything at this second of the line. */
  private set(before:number) {
    const {s,gifts,toys,sound}=this, now=(at:number)=>before<at&&s>=at
    const carried=this.heroes()
    gifts.forEach((g,i)=>{
      const {put}=carries[i], p=s-opens[i], {h,w}=g.size
      if(!carried[i]) {if(s<carries[i].take)g.root.position.copy(this.waits[i]??g.root.position);else {g.root.position.set(spots[i],top,P);g.root.rotation.set(0,0,0)}}
      if(now(put+.5))sound.cue('thump',.26+.05*i,{pitch:.95-.07*i,pan:-.1+.1*i})
      // Opened, the wrapping goes backwards: bow, ribbon, paper, lid.
      if(p<=0)g.whole()
      else {
        g.dress(1-smooth(p,2.3,3.6),1-clamp((p-1.3)/1.7),1-clamp((p-.45)/.95),1-smooth(p,0,.6))
        const up=smooth(p,3.5,4.0), away=smooth(p,3.9,4.7), side=-1, lean=1.32;g.lid.position.set(mix(0,side*(w/2+.035+w/2*Math.cos(lean)),away),mix(h-.006,w/2*Math.sin(lean)+.01,away)+.26*up*(1-smooth(p,4.2,4.7)),0);g.lid.rotation.z=-side*lean*away
      }
      for(const at of [opens[i]+1.35,opens[i]+2.7])if(now(at)&&this.t-this.rustled>.8) {this.rustled=this.t;sound.cue('paper',.26,{pitch:at===opens[i]+1.35?1.04:.93})}
      toys[i].root.visible=p>3.4
      const {x,y,z}=this.toyAt(i);toys[i].root.position.set(x,y,z)
      toys[i].root.rotation.set(0,Math.PI+(i===1?.62*smooth(s,sets[1].from,sets[1].to):i===0?-.30*smooth(s,sets[0].from,sets[0].to):.42*smooth(s,shared,shared+.9)),0)
    })
    // Viðar laughs as his tractor comes out of the box, and Ragnar Flóki shouts for joy as he sits down in his.
    if(now(laughs))this.glad('kid-vidar-laugh',-.2)
    if(now(climb.to+.1))this.glad('kid-ragnar-squeal',0)
    // A hand's breadth, and the wheels turn. And she rocks twice, and stands.
    toys[0].move(.13*smooth(s,push.from,push.to))
    const r=clamp((s-rock.from)/(rock.to-rock.from));toys[1].move(.17*Math.sin(r*Math.PI*4)*(1-r))
    this.boys()
  }
  /** Where a toy is: in its box, up in the hands, and down on the boards. */
  private toyAt(i:number):Spot {
    const {s}=this, p=s-opens[i], x=spots[i], up=smooth(p,4.6,out), near=smooth(p,5.0,out+.2)
    if(i===2) {
      const own=smooth(s,shared,shared+.9);return {x:mix(x,X+.60,own),y:top+mix(.02,mix(.60,.52,own),up),z:mix(mix(P,Z-.70,near),Z-.73,own)}
    }
    const {from,to,x:side}=sets[i], away=smooth(s,from,to-.3), down=smooth(s,from+.45,to), {x:hx,y:high}=breast[i], along=i?0:.13*smooth(s,push.from,push.to)
    return {x:mix(mix(x,hx,near),side,away)+along*.30,y:top+mix(mix(.02,high,up),.002,down),z:mix(mix(P,Z-(i?.80:.82),near),Z-.93,down)-along*.95}
  }
  /** Jói afi lifts each parcel off the sledge and gives it to Aron Máni, and Aron Máni carries it to the boards. Tells which parcels are in somebody's arms. */
  private heroes():boolean[] {
    const {s,t,gifts,boat:{pair:{aron,joi}}}=this, taken=[false,false,false]
    if(this.boat.manned)return taken
    type Man={x:number,y:number,z:number,yaw:number,air:number,arms:number,stoop:number}
    const kid:Man={...begins,yaw:1.1,y:floor(begins.x,begins.z),air:0,arms:0,stoop:0}, afi:Man={...kid}
    const goes=(who:Man,from:number,to:number,a:{x:number,z:number},b:{x:number,z:number},stride:number,face:number)=>{if(s>=from)Object.assign(who,walk(s,from,to,a,b,who.yaw,stride,face,.34))}
    // Where each of them stands for this parcel. Aron Máni stands as far from his grandfather as the parcel is deep.
    const by=(i:number)=>({x:this.waits[i].x,z:Z-2.22}), takes=(i:number)=>({x:gives.x+.52+gifts[i].size.d,z:waitsAt.z}), mark=(i:number)=>({x:spots[i],z:P-.20-gifts[i].size.d/2-.05})
    afi.x=by(0).x;afi.z=by(0).z;afi.yaw=Math.PI;afi.y=floor(afi.x,afi.z)
    goes(kid,.1,1.6,begins,takes(0),.46,waitsAt.yaw)
    let gift=-1
    for(const [i,c] of carries.entries()) {
      const next=carries[i+1], g=gifts[i].root, {d}=gifts[i].size
      if(i)goes(afi,c.take-1.7,c.take-.1,gives,by(i),.5,Math.PI)
      if(s<c.take)break
      const up=smooth(s,c.take,c.up), over=smooth(s,c.give+.1,c.go-.1), down=smooth(s,c.put,c.put+.5)
      gift=i;goes(afi,c.up,c.give,by(i),gives,.5,gives.yaw)
      goes(kid,c.go,c.put,takes(i),mark(i),.46,0)
      afi.arms=up*(1-smooth(s,c.go-.3,c.go+.1));afi.stoop=smooth(s,c.take-.35,c.take+.1)*(1-smooth(s,c.take+.2,c.up+.1))+.75*smooth(s,c.give-.1,c.give+.4)*(1-smooth(s,c.go-.2,c.go+.5))
      kid.arms=smooth(s,c.give-.35,c.give+.25)*(1-smooth(s,c.put+.5,c.left));kid.stoop=smooth(s,c.put,c.put+.35)*(1-smooth(s,c.put+.5,c.left))
      if(s<c.put+.5) {
        // Off the sledge into the one pair of arms, from there into the other, and down on the boards.
        taken[i]=true;const from=this.waits[i], held=(m:Man,high:number,far:number)=>v0.set(m.x+Math.sin(m.yaw)*(far+d/2),m.y+high+m.air/100,m.z+Math.cos(m.yaw)*(far+d/2))
        held(afi,.72,.27);g.position.set(mix(from.x,v0.x,up),mix(from.y,v0.y,up)+.10*Math.sin(Math.PI*up),mix(from.z,v0.z,up))
        g.position.lerp(held(kid,.40,.19),over);g.position.set(mix(g.position.x,spots[i],down),mix(g.position.y,top,down),mix(g.position.z,P,down))
        g.rotation.set(0,s<c.go-.1?mix(sled.yaw,afi.yaw-Math.PI,up):kid.yaw*(1-down),0)
      }
      // He looks after it, and goes back for the next one, or stands with Aron Máni.
      if(s>=c.go+.3)afi.yaw=turnTo(gives.yaw,gives.yaw-.35,smooth(s,c.go+.3,c.go+1))
      if(!next)goes(afi,c.go+.9,c.go+2.6,gives,ends.joi,.5,ends.joi.yaw)
      if(s>=c.left) {if(next)goes(kid,c.left,next.give-.6,mark(i),takes(i+1),.46,waitsAt.yaw);else goes(kid,c.left,c.left+2.0,mark(i),ends.aron,.46,ends.aron.yaw)}
    }
    for(const [hero,m] of [[aron,kid],[joi,afi]] as const) {hero.rig.position.set(m.x,m.y,m.z);hero.rig.rotation.set(0,m.yaw,0)}
    const glad=smooth(s,climb.to,climb.to+.6)
    for(const [hero,m] of [[aron,kid],[joi,afi]] as const) {
      const young=m===kid, pose=heroPose(hero.who,[{who:hero.who,t:-3,do:'glance'}],t,undefined,Infinity), {arms,stoop}=m
      // They look at whoever has a parcel in front of him.
      const {position:o,rotation}=hero.rig, busy=s<opens[1]-.6?spots[0]:s<22.6?spots[1]:X, look=Math.atan2(busy-o.x,Z-.6-o.z)-rotation.y, far=Math.atan2(Math.sin(look),Math.cos(look)), free=(1-arms)*(1-Math.min(1,stoop))
      pose.yaw+=clamp(far,-1,1)*.72*free;pose.eyeYaw+=clamp(far,-1,1)*.25*free;pose.pitch+=(young?.08:.22)*free+(young?0:.20)*arms;pose.face=glad>.4||!young||s>carries[2].left?'smile':'closed'
      pose.air+=m.air;pose.lean+=(young?.10*arms+.20*stoop:.30*stoop);pose.drop+=(young?4:9)*stoop
      if(gift>=0&&arms>.02)for(const i of [0,1] as const) {
        // One hand at each side of it, on the half that is his.
        const g=gifts[gift], side=i?1:-1, {w,h}=g.size, a=g.root.rotation.y+(young?0:Math.PI), c=Math.cos(a), sn=Math.sin(a), out=side*(w/2+.005), back=-.10
        v0.set(g.root.position.x+out*c+back*sn,g.root.position.y+h*.34,g.root.position.z-out*sn+back*c);pose.hands[i].layers.push({shape:laid(hero,i,v0,.15),w:arms});pose.hands[i].curl=[.2,.2,.2,.22,.25]
      }
      hero.apply(pose)
    }
    return taken
  }
  private boys() {
    const {s,t,vidar,ragnar,toys,gifts}=this, hello=1-smooth(s,.9,1.7)
    const play=(who:'vidar'|'ragnar',figure:CastFigure,more:readonly Act[],hands:{L:Spot,R:Spot,k:number}|undefined,tweak?:(p:Pose)=>void,seat=false)=>{
      const place=this.ways[who], acts:Act[]=[{do:'smile',t:-9},...more], y=hands&&hands.k>.01?hands:undefined
      if(y)acts.push({do:'hold',t:-9,amount:y.k,at:{L:[y.L.x,y.L.y,y.L.z],R:[y.R.x,y.R.y,y.R.z]}})
      const pose=perform(figure,acts,t,{blocking:{...place,at:()=>place.at(s)},seat:seat?sitting:undefined});tweak?.(pose);figure.pose(pose,floor)
      if(seat)this.under.hide(1);else this.under.place(who==='vidar'?0:1,pose.x,pose.z,pose.yaw,.36*(1-pose.rise),.30*(1-pose.rise),floor)
    }
    const eyes=(x:number,y:number,z:number,k=1):Act=>({do:'look',t:-9,amount:k,toward:[x,y,z]})
    // Viðar: the red one, his tractor, the third one, and then he holds the little submarine.
    {
      const p=s-opens[0], q=s-opens[2], down=smooth(s,sets[0].from+.3,sets[0].to)*(1-smooth(s,push.to+.2,push.to+1.1)), {position:toy}=toys[0].root, {position:third}=toys[2].root
      const mine=p>-.5&&s<push.to+.7?this.reach(gifts[0],p,toy,.105,smooth(s,sets[0].to-.2,push.from-.1),1-smooth(s,push.to+.1,push.to+.7)):undefined, both=q>-.5?this.half(q,1,third,s):undefined
      const at=s<opens[0]-.3?v1.set(X+1.0,1,Z-2.6):p<out-1?v1.set(spots[0],top+.4,P):s<push.to+1?v1.copy(toy):s<22.4?v1.set(spots[1],.8,P):s<climb.from?v1.set(X,top+.5,P):v1.set(X,top+.62,P)
      play('vidar',vidar,[eyes(at.x,at.y,at.z,.9*smooth(s,.8,1.6)),{do:'wave',t:-9,arm:'L',amount:hello},...(s>laughs?[{do:'laugh',t:t-(s-laughs)/rate,dur:1.4} as Act]:[])],
        mine??both,pose=>{pose.lean+=.24*(mine?smooth(p,-.3,.3)*(1-smooth(p,out-.4,out)):both?smooth(q,-.3,.3)*(1-smooth(q,out-.4,out)):0)+.64*down;pose.drop+=.22*down})
    }
    {
      const p=s-opens[1], q=s-opens[2], down=smooth(s,sets[1].from+.3,sets[1].to)*(1-smooth(s,rock.from+.8,rock.to-.1)), {position:toy}=toys[1].root, {position:third}=toys[2].root
      const mine=p>-.5&&s<rock.to-.4?this.reach(gifts[1],p,toy,.085,smooth(s,sets[1].to-.3,rock.from),1-smooth(s,rock.from+.5,rock.to-.4)):undefined, both=q>-.5&&s<shared+.3?this.half(q,-1,third,s):undefined
      const at=s<carries[1].put?v1.set(spots[0],.8,P):p<out-1?v1.set(spots[1],top+.4,P):s<rock.to?v1.copy(toy):s<shared?v1.set(X,top+.5,P):v1.copy(third)
      // Both hands on the edge, one hop with his feet drawn up, and down he sits.
      const u=clamp((s-climb.from)/(climb.to-climb.from)), air=clamp((u-.24)/.30), over=smooth(air), sit=u>=.72, front=P+(u<.5?.27:-.24)
      const hands=s>=climb.from-.5?{L:{x:X-.24,y:top+.415,z:front},R:{x:X+.20,y:top+.415,z:front},k:smooth(s,climb.from-.5,climb.from)*(1-smooth(u,.27,.40))+smooth(u,.68,.90)}:undefined
      play('ragnar',ragnar,[eyes(at.x,at.y,at.z,(.9-.5*smooth(s,climb.to,climb.to+.8))*smooth(s,1.4,2.2)),{do:'wave',t:-8.6,arm:'R',amount:hello},...(s>climb.to+.1?[{do:'laugh',t:t-(s-climb.to-.1)/rate,dur:1.7} as Act]:[])],mine??both??hands,pose=>{
        pose.lean+=.22*(mine?smooth(p,-.3,.3)*(1-smooth(p,out-.4,out)):both?smooth(q,-.3,.3)*(1-smooth(q,out-.4,out)):0)+.60*down;pose.drop+=.17*down
        if(!u)return
        pose.z=mix(pose.z,P+.05,over);pose.x=mix(pose.x,X,over)
        if(sit)pose.rise+=.012+.13*(1-smooth(u,.72,1))
        else {
          pose.rise+=1.5*air*(1-air);pose.drop+=.09*smooth(u,.06,.22)*(1-smooth(air,0,.2))+.15*smooth(u,.53,.72);pose.lean+=.16*smooth(u,.06,.2)*(1-smooth(air,.1,.6))
          for(const f of pose.feet)f.lift+=.16*Math.sin(Math.PI*air)
        }
        ragnar.plant(pose)
      },sit)
    }
  }
  /** Two hands on a parcel while it is opened, and then on what was in it. */
  private reach(g:Gift,p:number,toy:Spot,half:number,one:number,hold:number) {
    const {x,y,z}=g.root.position, {w,h}=g.size, wide=p<1.4?mix(.05,.10,Math.sin(Math.PI*clamp(p/1.4))):p<3.2?mix(.08,w/2+.02,smooth(p,1.4,2.9)):w/2+.01, high=y+h+(p<1.4?.05:p<3.2?.03:.02+.26*smooth(p,3.5,4.0)*(1-smooth(p,4.1,4.5))), get=smooth(p,4.2,4.7), back=z+mix(.02,.10,smooth(p,1.4,2.9))
    const pull=smooth(p,1.2,1.5)*(1-smooth(p,2.5,3.1)), sheet=this.sheet(g)
    const hand=(m:number):Spot=>({x:mix(mix(x+m*wide,x+m*.13,pull),toy.x+m*half,get),y:mix(mix(high,sheet.y,pull),toy.y+mix(.13,.24,one),get),z:mix(mix(back,sheet.z,pull),toy.z+mix(.02,.06,one),get)})
    return {L:hand(-1),R:hand(1),k:smooth(p,-.4,.1)*hold}
  }
  /** The flap on their own side is pulled up towards them: hands behind it, a hand's breadth below its edge. */
  private sheet(g:Gift) {const {position:o}=g.root, {y,z,turn}=g.paper.near;return {y:o.y+y-Math.cos(turn)*.04,z:o.z+z+Math.sin(turn)*.09}}
  /** The third one: each brother has his own half of the work. */
  private half(p:number,m:1|-1,toy:Spot,s:number) {
    const {w,h}=this.gifts[2].size, y=top+h, wide=p<1.4?.09:mix(.10,w/2,smooth(p,1.4,2.9)), get=smooth(p,4.2,4.7), own=m>0?smooth(s,shared-.1,shared+.6):0, lift=.26*smooth(p,3.5,4.0)*(1-smooth(p,4.1,4.5))
    const pull=smooth(p,1.2,1.5)*(1-smooth(p,2.5,3.1)), sheet=this.sheet(this.gifts[2])
    const hand=(k:number):Spot=>({x:mix(mix(X+m*wide+k*.06,X+m*.21+k*.07,pull),toy.x+mix(m*.095,k*.10,own),get),y:mix(mix(y+.04+lift,sheet.y,pull),toy.y+.08,get),z:mix(mix(P+.12,sheet.z,pull),toy.z+mix(k*m*.05,.02,own),get)})
    return {L:hand(-1),R:hand(1),k:smooth(p,-.4,.1)*(m>0?1:1-smooth(s,shared-.1,shared+.3))}
  }
  /** The frame's own end takes the two of them from here: where they stand, and where there is room on the snow. In the valley's metres. */
  over() {
    const {pair}=this.boat, from=(h:Hero)=>h.rig.getWorldPosition(new T.Vector3()), {position:o}=this.shore.root, stand={from:{aron:from(pair.aron),joi:from(pair.joi)},at:{x:o.x+X-3.0,z:o.z+Z-2.2,yaw:0}}
    pair.aron.rig.visible=pair.joi.rig.visible=false
    // The empty sledge stands by the gable, out of the way of whoever is glad. The last picture does not see it go.
    const {x,z,yaw}=stored;this.sledge.root.position.set(x,floor(x,z)+.004,z);this.sledge.root.rotation.set(0,yaw,0)
    return stand
  }
  private look() {
    const {s}=this;this.eye.copy(views[0].eye);this.aim.copy(views[0].aim);let {fov}=views[0] as View
    for(const v of views) {const u=v.to>v.at?smooth(s,v.at,v.to):0;this.eye.lerp(v.eye,u);this.aim.lerp(v.aim,u);fov=mix(fov,v.fov,u)}
    this.fov=fov
  }
  light() {
    this.shore.light();this.boat.light(.35)
    // What the snow gives back of the light from the door: without it a parcel is black on the side one sees.
    snowLight.value.set(.30,.22,.14)
  }
}
/** Of the two from Brekka only the hands threw a shadow, and two dark spots stood on the white wall. Now all of a man does. */
export function wholeShadow(root:T.Object3D) {root.traverse(o=>{if(o instanceof T.Mesh&&/^(Boots|Body|Head|Shoulder|Elbow|Fingers|Index)\b/.test(o.name))o.castShadow=true})}
/** On the paper in the box, so that he can look over its edge. */
const sitting={height:.12,reach:.27,drop:.03,wide:.085} as const
/** In small steps from a to b between two seconds, the face along the way and at the end where it should be. */
function walk(s:number,from:number,to:number,a:{x:number,z:number},b:{x:number,z:number},yaw:number,stride:number,face?:number,bend=.16) {
  const far=Math.hypot(b.x-a.x,b.z-a.z), hops=Math.max(1,Math.round(far/stride)), u=clamp((s-from)/(to-from)), soft=u*u*(3-2*u)*.35+u*.65, k=soft*hops, n=Math.min(hops-1,Math.floor(k)), f=k-n, q=(n+smooth(f))/hops, at=(j:number)=>floor(mix(a.x,b.x,j/hops),mix(a.z,b.z,j/hops))
  let turn=turnTo(yaw,Math.atan2(b.x-a.x,b.z-a.z),smooth(u,0,bend));if(face!==undefined)turn=turnTo(turn,face,smooth(u,.84,1))
  return {x:mix(a.x,b.x,q),y:mix(at(n),at(n+1),smooth(f,.1,.7)),z:mix(a.z,b.z,q),yaw:turn,air:u>0&&u<1?3.4*4*f*(1-f)+(at(n+1)>at(n)+.1?9*4*f*(1-f):0):0}
}
const turnTo=(from:number,to:number,k:number)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*k
