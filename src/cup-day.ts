import { write } from './party/album'
import * as T from 'three'
import { arenaFloor } from './arena-floor'
import { ArenaDriver, arenaRate, TownField, towerPoints, unitPoints } from './arena-sim'
import { TownSet } from './arena-town'
import { townPlan, type TownPlan } from './arena-town-plan'
import { hasTallCab } from './cars'
import { castMaterial } from './cast-kit'
import { Cup, cupName, storyCupKey } from './cup'
import { firstHold, guardSeconds } from './cutscene'
import { leanOut } from './cutscene-cast'
import { makeView } from './cutscene-camera'
import { goldPlate } from './cutscenes/neon-night-set'
import type { FieldContext } from './field'
import { blocksDriver, GridDetail } from './grid-detail'
import { powerIcon } from './hud-item-art'
import { tr } from './i18n'
import { finishRung, ladder, rivalCar, storyGrid } from './kappalisti'
import { Race, localGridSize } from './race'
import type { ItemKind } from './race-items'
import { applyReaction } from './reaction-pose'
import { Motion } from './replay'
import { fitRoadContact } from './road-contact'
import { dippedBeams } from './roam-lights'
import { rollingStart } from './rolling-start'
import type { SagaDrive } from './saga-beats'
import { stageDress } from './saga-dress'
import { wharf } from './saga-props-a3'
import { makeSoapbox } from './soapbox'
import { makeSpray } from './spray'
import { chaseView, framing } from './story-chase'
import { stuntCourse } from './stunt-course'
import { makeJumpPose, stuntFrame } from './stunt-pose'
import { TrackPowers } from './track-powers'
import { racingTracks, tracks } from './tracks'
import type { Drive } from './types'
import { makeVehicle } from './vehicle'

type Leg=0|1|2
const route=ladder[2].tracks.map(id=>racingTracks.find(t=>t.id===id)!)
const grid=()=>[rivalCar('aron'),...storyGrid(2,{8:'tick',7:'tick',6:'tick',5:'tick'})]
const tick=1/120
const titles=[
  ()=>tr('Lights in the hall','Ljós í salnum'),
  ()=>tr('White sand','Hvítur sandur'),
  ()=>tr('South field','Suðurtún'),
]
type Store=Pick<Storage,'getItem'|'setItem'>
let points:string|null=null
/** The points of the last race are not in the storage: what is there is older, or nothing. */
let unsaved=false
export const standingsWait=()=>unsaved
export const journal:Store={
  getItem(key){if(unsaved)return points;try{return localStorage.getItem(key)}catch{return points}},
  setItem(key,value){points=value;unsaved=true;try{write(localStorage,key,value);unsaved=false}catch{/* This visit still has its points. */}},
}

// A replay can start at any race. Without a matching checkpoint the race is
// a single exhibition. It cannot erase a real score or invent earlier wins.
export class CupLeg {
  readonly race:Race
  readonly cup: Cup|undefined
  readonly motion:Motion
  private rest=0
  private item=false
  private back=false
  private change=false
  private reset=false
  private scored=false
  won=false
  constructor(readonly leg:Leg,ctx:Pick<FieldContext,'car'|'tune'|'driverHero'>,private store:Store=journal) {
    const cars=grid()
    this.cup=Cup.story(route,cars,leg,store.getItem(storyCupKey))
    this.race=rollingStart(new Race(route[leg],ctx.car,ctx.tune(ctx.car),false,'rookie',0,true,
      cars.slice(1),undefined,false,localGridSize,ctx.driverHero?.()),10)
    this.motion=new Motion(this.race,true)
  }
  get done(){return this.race.player.finished!==null}
  step(dt:number,input:Drive & {itemNext?:boolean}) {
    this.rest+=dt
    if(input.item){this.item=true;this.back=!!input.itemBack}
    this.change||=!!input.itemNext
    this.reset||=input.reset
    const pad={...input,throttle:input.throttle>.28?1:input.throttle}
    while(this.rest>=tick&&!this.done){
      this.motion.beforeTick()
      pad.item=this.item;pad.itemBack=this.back;pad.itemNext=this.change;pad.reset=this.reset
      this.item=this.change=this.reset=false
      this.race.step(tick,pad)
      this.rest-=tick
    }
    if(this.done&&!this.scored){
      this.scored=true
      const ranks=this.cup?.record(this.race)
      const save=this.cup?.serialize()
      if(save)this.store.setItem(storyCupKey,save)
      this.won=!!this.cup?.complete&&!!ranks?.[0].player
    }
    return this.motion.view(this.done?1:this.rest/tick)
  }
}

function strip(ctx:FieldContext,lower=false) {
  const node=ctx.hud.ownerDocument?.createElement('div')
  if(node){
    node.style.cssText='position:absolute;left:50%;'+(lower?'bottom:7%':'top:5%')+';transform:translateX(-50%);display:flex;align-items:center;gap:.6em;padding:.36em .95em;border-radius:1.4em;color:white;background:#101e36dd;border:2px solid #ffcf6b;font-weight:750;pointer-events:none;text-align:center'
    ctx.hud.append(node)
  }
  return node
}

// Use the same sustained brake as the opening lap. A tap on Fire belongs
// to the other seat. A skipped race leaves scored rounds in the journal.
function skipPrompt(ctx:FieldContext){
  const label=strip(ctx,true)
  let held=0
  if(label){
    label.textContent=tr('Hold brake to skip','Haltu bremsunni inni til að sleppa')
    label.style.display='none'
  }
  return {
    step(dt:number,elapsed:number,input:Drive){
      held=elapsed>=guardSeconds&&input.brake>.72&&input.throttle<.1?held+dt:0
      if(label){
        label.style.display=held>.26?'flex':'none'
        if(held>.26)label.style.background='linear-gradient(90deg,#087d66 '+Math.round(held/firstHold*100)+'%,#172534db 0)'
      }
      return held>=firstHold
    },
    dispose(){label?.remove()},
  }
}

// The scored order never moves after the beam. Only the two actors in the
// rolling horn lesson keep driving, in their own display poses.
function round(ctx:FieldContext,leg:Leg) {
  const lap=new CupLeg(leg,ctx),{race}=lap,{track}=race
  const {light,motion=true,winter}=ctx
  const spray=makeSpray(track,light,motion,undefined,winter)
  const stunts=stuntCourse(track,light,winter,'all')
  const powers=new TrackPowers(track,light,winter)
  const detail=new GridDetail(race),view=makeView(),camera=framing('rally')
  const models=race.racers.map(({car},i)=>{
    const model=i?detail.rival(car,i):makeVehicle(car,{...ctx.tune(car),paint:car.paint,wing:false,neon:false})
    if(car.id==='lancer')goldPlate(model)
    ctx.prepareVehicle?.(model)
    ctx.root.add(model.root)
    return model
  })
  const logi=race.racers.findIndex(r=>r.car.id==='lancer')
  const hand=leg===1?leanOut(models[logi].root,'logi',castMaterial(),{side:models[logi].lamps.halfWidth,sill:1.02,ahead:.12}):undefined
  if(hand)hand.root.visible=false
  const dress=stageDress(models[0],2)
  const beam=dippedBeams(ctx,models[0])
  ctx.root.add(spray.root,stunts.root,powers.root)
  powers.bindCars(models.map(({root},i)=>({root,id:race.racers[i].car.id})))
  const normal=new T.Vector3(),back=new T.Vector3(),basis=new T.Matrix4(),jump=makeJumpPose()
  const panel=strip(ctx),skip=skipPrompt(ctx)
  let key='',bearing=0,first=true,ended=false,after=0,coast=0,velocity=0
  const finish=()=>{
    if(ended)return
    ended=true
    if(leg===2)finishRung(2,lap.won)
    ctx.end(cupName+' · '+titles[leg]())
  }
  const field={
    phase:'drive',lap,say:(_cue:string)=>{},
    update(dt:number,input:Drive){
      if(ended)return
      if(!lap.done&&skip.step(dt,race.time,input)){finish();return}
      const frame=lap.step(dt,input),p=frame.racers[0]
      if(lap.done){
        if(leg===2){finish();return}
        if(after===0){
          // The standings are written, or held: the mark on the trail goes with them, before the points are seen.
          ctx.kit?.won()
          skip.dispose()
          velocity=p.speed
          field.say(leg?'s05-mid-2':'s05-mid-1')
          if(leg)ctx.sceneCue?.('horn-logi')
        }
        after+=dt
        velocity=T.MathUtils.damp(velocity,4+9*input.throttle-4*input.brake,3,dt)
        coast+=velocity*dt
        if(after>=(leg?5:3.35)||input.item&&after>.5){finish();return}
      }
      const enter=T.MathUtils.smoothstep(after,0,1.7)
      let hidden=0
      for(const [i,model] of models.entries()){
        const r=frame.racers[i],body=model.root
        if(lap.done&&i&&!(leg&&i===logi)){body.visible=false;hidden|=1<<i;continue}
        if(lap.done){
          r.speed=velocity;r.distance=race.player.distance+coast+(i?-.5-7*(1-enter):0)
          r.lateral=p.lateral*(i?1:1-enter)+(i?3.55:0)
          r.yaw=r.steer=0
        }
        const at=track.at(r.distance),yaw=Math.atan2(at.forward.x,-at.forward.z)
        const elevated=stuntFrame(track,r.distance,r.lateral,r.speed,at,jump)
        normal.crossVectors(at.right,at.forward).normalize()
        body.position.copy(at.position).addScaledVector(at.right,r.lateral).addScaledVector(normal,.013)
        body.quaternion.setFromRotationMatrix(basis.makeBasis(at.right,normal,back.copy(at.forward).negate()))
        body.rotateY(-r.yaw)
        body.scale.y=motion?1-.046*jump.compression:1
        const hit=applyReaction(body,r.reaction,r.react,r,track,i,motion,elevated)
        const twist=hit||elevated?0:fitRoadContact(body,track,at,r)
        if(!i){
          const {x,y,z}=body.position,delta=yaw-bearing
          bearing=first?yaw:bearing+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*8))
          chaseView({x,z,h:y,bearing,speed:r.speed,motion},camera,ctx.ground,view)
          first=false
          if(leg===1&&after){
            view.eye.addScaledVector(at.right,-2*enter).addScaledVector(at.forward,4*enter)
            view.aim.addScaledVector(at.right,2*enter).addScaledVector(at.forward,-6*enter)
          }
        } else {
          body.visible=!!after||!blocksDriver(view.eye,models[0].root.position,body.position,hasTallCab(r.car))
          if(!body.visible)hidden|=1<<i
        }
        model.update(dt,r.speed,r.steer,r.brake,r.boost,motion,twist)
        // The lamps as they are now, brake and all.
        if(!i)beam({x:body.position.x,z:body.position.z,yaw})
      }
      if(hand&&after)hand.play(after,[{t:.63,do:'thumb',arm:'L',dur:3.7}],enter)
      const near=detail.follow(models,view.eye)
      spray.update(dt,frame,motion,models,near,race.impactKind)
      stunts.update(dt,frame,motion,false,NaN,NaN,hidden)
      // After the beam this is Logi's salute. Clear the held models from
      // his window and the pickups on the road, keeping the score intact.
      powers.root.visible=!after
      if(!after)powers.update(race,frame,motion)
      dress.frame(race.time+after)
      const seat=race.items.player
      const rack=(seat as typeof seat & {rack?:{kind:ItemKind}[]}).rack
      const prizes=rack?rack.map(p=>p.kind):seat.held?[seat.held]:[]
      const next=[race.lap,race.position,...prizes,!!after].join('/')
      if(panel&&key!==next){
        key=next
        const result=lap.cup?.standings.find(row=>row.player)
        panel.innerHTML=after&&result?cupName+' · '+result.place+'. · '+result.points+' '+tr('points','stig'):
          '<span>⚑ '+race.lap+'/'+track.laps+'</span><span>'+race.position+' / '+localGridSize+'</span>'+
          prizes.map((kind,i)=>'<span style="display:grid;width:'+(i?4.25:5.5)+'vmin">'+powerIcon(kind)+'</span>').join('')
      }
      ctx.engine?.(dt,race)
      ctx.draw(view.eye,view.aim,view.fov,dt,models[0],p.speed)
    },
    advance(){if(lap.done)finish()},
    // The rivals go with the scene they are in, or the book of stock cars would hold them for good.
    dispose(){ended=true;panel?.remove();skip.dispose();detail.abandon()},
  }
  return field
}
export const cupRace=(leg:Leg):SagaDrive=>({
  title:titles[leg],errand:()=>tr('Race to the finish','Keppið í mark'),car:'cx30',light:ladder[2].light[leg],track:route[leg],racing:true,build:ctx=>round(ctx,leg),
})

// Give the show the harbour's own seven stacks and two steel posts. The
// perimeter tyres, whole-site restocks, assist and scoring come from town.
const harbourPlan:TownPlan={
  ...townPlan,apothem:23,
  sites:townPlan.sites.filter(s=>s.district==='harbour').map(s=>({...s,x:s.x+28,z:s.z+6})),
  solids:townPlan.solids.filter(s=>s.kind==='bollard').map(s=>({...s,shape:{...s.shape,x:s.shape.x+28,z:s.shape.z+6}})),
  starts:[{slot:0,x:-5,z:18,yaw:0}],surfaces:[],pads:[],setPieces:[],prizes:[],
}
export class Harbour {
  readonly town=new TownField(harbourPlan)
  readonly driver=new ArenaDriver(rivalCar('aron'),0)
  private readonly field=[this.driver]
  private rest=0
  private ticks=0
  private reset=false
  hit: (solid:string,strength:number)=>void=()=>{}
  constructor(){Object.assign(this.driver,harbourPlan.starts[0])}
  get time(){return this.ticks/arenaRate}
  get done(){return this.time>=120}
  step(dt:number,input:Drive){
    const {town,driver:d}=this
    this.rest+=dt
    this.reset||=input.reset
    while(this.rest>=tick&&!this.done){
      this.rest-=tick
      ++this.ticks
      if(this.reset){
        Object.assign(d,harbourPlan.starts[0],{vx:0,vz:0,spin:0,goal:-1,backUntil:0})
        this.reset=false
      }
      if(Math.abs(input.steer)<.12&&input.throttle>.1&&input.brake<.05&&!input.handbrake){
        const aim=d.townAi(town,this.field,this.time,true),back=this.time<d.backUntil
        d.move({...input,steer:aim.steer,handbrake:aim.handbrake,throttle:back?0:input.throttle,brake:back?1:0},this.time,undefined,false)
      } else d.move(input,this.time,undefined,false)
      for(const c of town.world.collide(d,d.radius))if(c.speed>1.5)this.hit(c.solid,Math.min(c.speed/12,1))
      town.breakables.touch(this.ticks,d)
      town.block(d)
      town.breakables.step(this.ticks,this.field)
      for(const event of town.breakables.events.since(town.cursor)){
        if(event.kind==='break'&&town.ledger.claim(event)){d.units++;d.score+=unitPoints}
        if(event.kind==='tower'){d.towers++;d.score+=towerPoints}
      }
      town.cursor=town.breakables.events.head
    }
  }
}

const showName=()=>tr('Harbour show','Sýningarlota í Höfninni')
export const harbourShow:SagaDrive={
  title:showName,errand:()=>tr('Break the yellow things','Brjótið gulu hlutina'),car:'cx30',track:tracks.find(t=>t.id==='airport')!,light:'sunset',
  build(ctx){
    const show=new Harbour(),{driver,town}=show
    const deck=arenaFloor(ctx,1,'town'),car=makeSoapbox(ctx.car),boats=wharf(deck)
    const set=new TownSet(town.breakables,{plan:town.plan,motion:ctx.motion})
    // The kit always includes a loop. No track or moving toys in this round.
    const rides=set.root.getObjectByName('Kassaborgin · loop, turntable, springs, loft, pipes')
    if(rides)rides.visible=false
    deck.add(car.root,set.root)
    show.hit=(id,k)=>{
      car.hit(k,driver.steer<0?-1:1)
      set.hit(id)
      ctx.townSound?.(id.startsWith('wall')?'tyre':'solid',k,0)
    }
    const panel=strip(ctx),caption=strip(ctx,true),skip=skipPrompt(ctx)
    if(caption)caption.textContent=tr('Show round in the harbour! Yellow breaks. Everything else bounces!',
      'Sýningarlota í Höfninni! Gult brotnar. Allt annað skoppar!')
    const aim=new T.Vector3(),eye=new T.Vector3()
    let finished=false,bearing=0
    const finish=()=>{if(!finished){finished=true;ctx.end(showName(),driver.score)}}
    return {phase:'drive',show,advance(){if(show.done)finish()},dispose(){finished=true;set.dispose();car.dispose();panel?.remove();caption?.remove();skip.dispose()},
      update(dt,input){
        if(finished)return
        if(skip.step(dt,show.time,input)){finish();return}
        const before=driver.units
        show.step(dt,input)
        if(show.done){finish();return}
        if(before!==driver.units)ctx.townSound?.('break',.82,0)
        if(show.time>4.3)caption?.remove()
        if(panel)panel.textContent='⚑ '+Math.ceil(120-show.time)+' s · '+driver.score+' '+tr('points','stig')
        const {x,z,yaw,vx,vz}=driver,speed=Math.hypot(vx,vz)
        car.root.position.set(x,0,z)
        car.root.rotation.y=-yaw
        car.update(dt,speed,ctx.motion)
        if(ctx.motion!==false)boats(show.time)
        set.props.highlight(x,z,yaw)
        set.update(dt)
        bearing+=Math.atan2(Math.sin(yaw-bearing),Math.cos(yaw-bearing))*(1-Math.exp(-dt*6))
        const dx=Math.sin(bearing),dz=-Math.cos(bearing)
        aim.set(x+dx*3,.6,z+dz*3).add(deck.position)
        eye.set(x-dx*8.2,5.3,z-dz*8.2).add(deck.position)
        ctx.motor?.(dt,speed,input.throttle,false,0,input.boost)
        ctx.draw(eye,aim,59,dt)
      },
    }
  },
}
