import * as T from 'three'
import { hasTallCab } from './cars'
import { castMaterial } from './cast-kit'
import { raceOrder, rank } from './cup'
import { firstHold, guardSeconds, type Cutscene, type Line, type RivalCard } from './cutscene'
import { makeView } from './cutscene-camera'
import { leanOut } from './cutscene-cast'
import { screenAt } from './cutscene-timeline'
import { CutsceneUi } from './cutscene-ui'
import { goldPlate } from './cutscenes/neon-night-set'
import { cupRoster, stringLights } from './cutscenes/set-a7-hall'
import type { FieldContext } from './field'
import { blocksDriver, GridDetail } from './grid-detail'
import { powerIcon } from './hud-item-art'
import { tr } from './i18n'
import { cardBeat, rivalLines } from './kappakort'
import { finishRung, rivalCar, rivalDriver } from './kappalisti'
import { neonDress } from './neon-dress'
import { localGridSize, Race } from './race'
import { Festival } from './race-festival-kit'
import type { ItemKind } from './race-items'
import { applyReaction } from './reaction-pose'
import { fitRoadContact } from './road-contact'
import { dippedBeams } from './roam-lights'
import { rollingStart } from './rolling-start'
import type { SagaDrive } from './saga-beats'
import { stageDress } from './saga-dress'
import type { SceneCue } from './scene-cues'
import { makeSpray } from './spray'
import { chaseView, framing } from './story-chase'
import { storyVoiceClips } from './story-voices'
import { stuntCourse } from './stunt-course'
import { makeJumpPose, stuntFrame } from './stunt-pose'
import { TrackPowers } from './track-powers'
import { racingTracks } from './tracks'
import type { Drive } from './types'
import { makeVehicle } from './vehicle'

export const cupRounds=['alfadalur','villingadalur','airport'].map(id=>racingTracks.find(track=>track.id===id)!)
// In the story a round has two laps: the last race of the tale is no longer than any other. Elsewhere it has its three.
const storyRounds=cupRounds.map(track=>({...track,laps:2}))
export const guests=()=>cupRoster.map(id=>({...rivalCar(id),storyPlate:rivalDriver(id).name}))
const card=cardBeat('eyrun',4.52)
const opening:Line[]=[
  {t:.14,cue:'s10-mid-2',via:'radio',who:'sigurvins',is:'Bikarúrslit í neonljósum! Allur dalurinn er á ráslínunni.',en:'The Cup final in neon! The whole valley is on the grid.',hold:4.2},
  ...card.lines,
]
const hand:Line={t:.04,cue:'s10-mid-3',via:'radio',who:'sigurvins',is:'Logi réttir út höndina: Flott keyrt, litli bróðir!',
  en:'Logi holds out his hand: well driven, little brother!',hold:3.7,shown:{who:'logi',is:'Flott keyrt, litli bróðir!',en:'Well driven, little brother!'}}
const grace={...rivalLines('eyrun').grace,t:3.86}
/** First of all Sigurvins says how it went, by the place they really have after three rounds. */
const result=(won:boolean):Line=>won?
  {t:.04,cue:'s10-mid-6',via:'radio',who:'sigurvins',is:'Þið unnuð bikarinn! Vel gert hjá ykkur.',en:'You won the cup! Well done, you two.'}:
  {t:.04,cue:'s10-mid-7',via:'radio',who:'sigurvins',is:'Við erum samt svo stolt af ykkur!',en:'We are still so proud of you!'}
/** The words after the last round, how long all of them take, and when Logi reaches out his hand. */
export function farewell(won:boolean) {
  const first=result(won),reach=(storyVoiceClips[first.cue]?.duration??2.6)+.4
  return {reach,total:reach+7.46,lines:[{...first,hold:reach-.2},...[hand,grace].map(line=>({...line,t:line.t+reach}))]}
}

/** The regular portrait, subtitle and sound shelf, but the lens and both
 * pedals stay with the road. Each transmission owns its own short clock. */
export function transmission(ctx:FieldContext,lines:Line[],total:number,rivals:RivalCard[]=[],cues:SceneCue[]=[]){
  const scene:Cutscene={id:lines[0].cue,title:{is:'Útvarp Sandur',en:'Radio Sandur'},stamp:'neon',site:'road',total,cast:[],
    handoff:{vehicle:'cx30',mark:'road.north',speed:0,liveAt:total},
    shots:[{t0:0,dur:total,lines,rivals,cam:{kind:'car',on:'car',from:[0,1,4],aim:[0,1,0],fov:46,move:'hold'}}]}
  const audio=ctx.film?.(cues,undefined,total,'valley'),ui=ctx.hud.ownerDocument?new CutsceneUi(ctx.hud):undefined
  ui?.open(scene)
  let spoken=0,done=false
  function stop(){
    if(done)return
    done=true
    audio?.voice?.clear();audio?.stop();ui?.remove()
  }
  return {stop,at(t:number,eye:T.Vector3){
    if(done)return
    if(t>=total){stop();return}
    while(spoken<lines.length&&t>=lines[spoken].t){
      // Advance the caption clock even if the audio device is absent.
      const line=lines[spoken++]
      audio?.voice?.play(line.cue,undefined,true)
    }
    audio?.frame(t,eye,1,0)
    const frame=screenAt(scene,t,k=>storyVoiceClips[k]?.duration)
    frame.bars=0
    ui?.show(frame,{ring:0,meter:audio?.voice?.level??.49,seen:true})
  }}
}

const tick=1/120
type Pedals=Drive & {itemNext?:boolean}
/** Buffer each button edge until there is a physics tick to consume it. */
export class RaceClock {
  private rest=0
  private item=false
  private back=false
  private next=false
  private recover=false
  private skip=0
  age=0
  constructor(readonly race:Race){}
  get skipping(){return this.skip/firstHold}
  advance(dt:number,input:Pedals,after?:(dt:number,drive:Drive)=>void){
    this.age+=dt
    this.skip=this.age>guardSeconds&&input.brake>.72&&input.throttle<.1?this.skip+dt:0
    if(input.item){this.item=true;this.back=!!input.itemBack}
    this.next||=!!input.itemNext
    this.recover||=input.reset
    const drive:Pedals={...input,throttle:input.throttle>.28?1:input.throttle}
    this.rest+=dt
    while(this.rest>=tick&&this.race.player.finished===null){
      drive.item=this.item;drive.itemBack=this.back;drive.itemNext=this.next;drive.reset=this.recover
      this.item=this.back=this.next=this.recover=false
      this.race.step(tick,drive)
      after?.(tick,drive)
      this.rest-=tick
    }
  }
}

export function racePanel(ctx:FieldContext){
  const panel=ctx.hud.ownerDocument?.createElement('div')
  if(panel){
    panel.style.cssText='position:absolute;bottom:5%;left:50%;transform:translateX(-50%);font-weight:800;display:flex;align-items:center;gap:.4em;color:#fff6d4;pointer-events:none'
    ctx.hud.append(panel)
  }
  let previous=''
  return {remove:()=>panel?.remove(),show(text:string,skip:number,items:readonly ItemKind[]=[]){
    if(!panel)return
    if(skip>.1)text=tr('Hold brake to skip','Haltu bremsunni inni til að sleppa')+' · '+Math.floor(skip*100)+'%'
    const key=text+items.join()
    if(previous===key)return
    previous=key
    panel.innerHTML='<span style="background:#142536de;border-radius:2em;padding:.5em 1em;white-space:nowrap">'+text+'</span>'+
      items.map((kind,i)=>'<span style="display:grid;place-items:center;background:#142738e8;border:2px solid '+
        (i?'#87d0bf':'#ffcf6b')+';border-radius:50%;width:'+(i?5.4:6.9)+'vmin;aspect-ratio:1">'+powerIcon(kind)+'</span>').join('')
  }}
}

/** One physics grid per round. Stage.field already supplies the ordinary
 * scenery. Carry only our neon strings and the running order across it. */
export function cupRace(ctx:Pick<FieldContext,'car'|'tune'|'driverHero'|'onTrail'>,round:number){
  return rollingStart(new Race((ctx.onTrail?storyRounds:cupRounds)[round],ctx.car,ctx.tune(ctx.car),false,'rookie',0,true,guests(),
    undefined,false,localGridSize,ctx.driverHero?.()),8)
}
function grid(ctx:FieldContext,round:number) {
  const race=cupRace(ctx,round),clock=new RaceClock(race),track=race.track
  const fair=new Festival(track,ctx.light,ctx.ground),detail=new GridDetail(race)
  neonDress(fair,ctx.ground)
  const spray=makeSpray(track,ctx.light,ctx.motion,undefined,ctx.winter),stunts=stuntCourse(track,ctx.light,ctx.winter,'all')
  const powers=new TrackPowers(track,ctx.light,ctx.winter),beam=dippedBeams(ctx,()=>cars[0])
  const cars=race.racers.map(({car},i)=>{
    const model=i?detail.rival(car,i):makeVehicle(car,ctx.tune(car))
    if(i===1)goldPlate(model)
    ctx.prepareVehicle?.(model)
    ctx.root.add(model.root)
    return model
  })
  const material=castMaterial()
  const pair=(['logi','eyrun'] as const).map((id,i)=>leanOut(cars[i+1].root,id,material,{side:cars[i+1].lamps.halfWidth,sill:1.03,ahead:.16}))
  const trim=cars.slice(1).map(stringLights),dress=stageDress(cars[0],4)
  powers.bindCars(cars.map(({root},i)=>({root,id:race.racers[i].car.id})))
  ctx.root.add(fair.root,stunts.root,powers.root,spray.root)
  const jump=makeJumpPose(),up=new T.Vector3(),back=new T.Vector3(),basis=new T.Matrix4()
  const view=makeView(),camera=framing('rally'),p=race.player
  let bearing=NaN,meters=0
  /** end: seconds since the last round, or -1. reach: when Logi reaches out his hand. */
  function frame(dt:number,end:number,input:Drive,reach=0){
    const motion=ctx.motion!==false,after=end>=0,shown=end-reach
    if(after)meters+=dt*(4+input.throttle*6)
    let hidden=0
    for(const [i,model] of cars.entries()){
      const r=race.racers[i],body=model.root
      if(after&&i>2){body.visible=false;continue}
      const d=after?p.distance+meters:r.distance,lateral=after?i===1?-3.12:i===2?3.12:0:r.lateral
      const at=track.at(d),yaw=Math.atan2(at.forward.x,-at.forward.z)
      const elevated=stuntFrame(track,d,lateral,r.speed,at,jump)
      up.crossVectors(at.right,at.forward).normalize()
      body.position.copy(at.position).addScaledVector(at.right,lateral).addScaledVector(up,.013)
      body.quaternion.setFromRotationMatrix(basis.makeBasis(at.right,up,back.copy(at.forward).negate()))
      if(!after)body.rotateY(-r.yaw)
      body.scale.y=motion?1-.046*jump.compression:1
      const state=race.items.states[i]
      const hit=!after&&applyReaction(body,state?.reaction,state?.react,r,track,i,motion,elevated)
      const twist=hit||elevated||after?0:fitRoadContact(body,track,at,r)
      if(!i){
        const {x,y,z}=body.position,delta=yaw-bearing
        bearing=!Number.isFinite(bearing)?yaw:bearing+Math.atan2(Math.sin(delta),Math.cos(delta))*(1-Math.exp(-dt*8))
        chaseView({x,z,h:y,bearing,speed:p.speed,motion},camera,ctx.ground,view)
        if(after){
          const side=shown<3.78?-1:1
          view.eye.copy(body.position).addScaledVector(at.forward,4.8).addScaledVector(at.right,side*1.3)
          view.aim.copy(body.position).addScaledVector(at.right,side*2.65)
          view.eye.y+=1.63;view.aim.y+=1.17;view.fov=38
        }
      }else{
        body.visible=after||!blocksDriver(view.eye,cars[0].root.position,body.position,hasTallCab(r.car))
        if(!body.visible)hidden|=1<<i
        trim[i-1].time.value=clock.age
      }
      model.update(dt,after?6:r.speed,r.steer,r.brake,r.boost,motion,twist)
      // The lamps as they are now, brake and all.
      if(!i)beam({x:body.position.x,z:body.position.z,yaw})
    }
    pair[0].play(shown,[{t:0,do:'palm',dur:3.7}],after?1:0)
    pair[1].play(shown,[{t:3.7,do:'wave',dur:3.42}],after?1:0)
    const nearby=detail.follow(cars,view.eye)
    if(!after)spray.update(dt,race,motion,cars,nearby,race.impactKind)
    stunts.update(dt,race,motion,false,NaN,NaN,hidden)
    fair.update(race.time,p.distance,race.formation,false,race.parade,motion)
    if(after)powers.root.visible=false
    else powers.update(race,race,motion)
    dress.frame(clock.age+Math.max(0,end))
    ctx.engine?.(dt,race)
    ctx.draw(view.eye,view.aim,view.fov,dt,cars[0],p.speed)
  }
  return {race,clock,view,frame,
    // The rivals go with the circuit they are on, or the book of stock cars would hold them for good.
    dispose(){powers.bindCars([]);detail.abandon()}}
}

export function cupDrive(ctx:FieldContext){
  const orders:number[][]=[],panel=racePanel(ctx)
  let live=grid(ctx,0),done=false,age=0,after=-1
  let radio=transmission(ctx,opening,10.63,card.rivals,card.cues),words=farewell(false)
  function finish(){
    if(done)return
    done=true
    radio.stop()
    ctx.end(neonCup.title())
  }
  return {phase:'drive',get race(){return live.race},orders,
    update(dt:number,input:Drive){
      if(done)return
      age+=dt
      if(after<0){
        live.clock.advance(dt,input)
        if(live.clock.skipping>=1){finish();return}
        const {race}=live,seat=race.items.player
        const rack=(seat as typeof seat & {rack?:{kind:ItemKind}[]}).rack
        panel.show((orders.length+1)+'/3 · '+race.track.name+' · '+race.lap+'/'+race.track.laps+' · '+race.position+'/12',
          live.clock.skipping,rack?rack.map(p=>p.kind):seat.held?[seat.held]:[])
        if(race.player.finished!==null){
          orders.push(raceOrder(race.racers).map(r=>r.seat))
          if(orders.length<3){
            live.dispose()
            ctx.nextCircuit?.(cupRounds[orders.length],'aurora',ctx.winter)
            live=grid(ctx,orders.length)
          }else{
            const won=rank([ctx.car,...guests()],orders)[0].player
            finishRung(2,won)
            ctx.kit?.won()
            panel.remove();radio.stop();after=0
            words=farewell(won)
            radio=transmission(ctx,words.lines,words.total)
          }
        }
      }else if((after+=dt)>=words.total){finish();return}
      live.frame(dt,after,input,words.reach)
      radio.at(after>=0?after:age,live.view.eye)
    },
    advance(){if(after>=0)finish()},
    dispose(){done=true;radio.stop();panel.remove();live.dispose()}}
}
export const neonCup:SagaDrive={car:'cx30',light:'sunset',winter:true,track:cupRounds[0],title:()=>tr('The Cup Final','Bikarúrslitin'),errand:()=>tr('Race to the finish','Keppið í mark'),racing:true,build:cupDrive}
