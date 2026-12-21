import { Vector3 } from 'three'
import { auroraDrive } from './aurora-run'
import { settle } from './cutscene-set'
import { neonCup, transmission } from './neon-cup'
import type { BeatContext, SagaUnit } from './saga-beats'
import type { Story } from './story'
import type { VehicleModel } from './types'

/** Hold only the story-trail finish. Story still awards its lamp, moves
 * the chassis and saves at its ordinary final checkpoint. Keep updating
 * that very same car so its twenty-fourth lamp and crown come on in shot. */
export function rallyFinale({field,ctx}:BeatContext){
  if(!field||!ctx?.holdRally||!('story' in field))return
  const {story,run}=field as Story
  if(ctx.sagaOpening==='s10-open'&&story.phase==='intro'){
    story.enter(run)
    // The flag has already come down in Í ár. Keep the normal page on
    // standalone visits and replays, and roll straight onto the first gate.
    story.game=undefined
    run.speed=8
  }
  const draw=ctx.draw,end=ctx.end,drive=field.update.bind(field),dispose=field.dispose.bind(field),advance=field.advance.bind(field)
  let car:VehicleModel|undefined,age=-1,summary='',radio:ReturnType<typeof transmission>|undefined,done=false
  const eye=new Vector3(),aim=new Vector3()
  ctx.draw=(...a)=>{car=a[4]??car;draw(...a)}
  ctx.end=title=>{
    if(!car){end(title);return}
    if(age>=0)return
    field.sagaBusy=true;age=0;summary=title
    radio=transmission(ctx,[{t:.64,cue:'s10-mid-1',who:'brodir',via:'radio',hold:3.3,
      is:'Síðasta ljósið! Nú er bíllinn alveg vaknaður.',en:'The last light! Now the car is wide awake.'}],5.82)
    radio.at(0,eye)
  }
  function finish(){
    if(done)return
    done=true;field!.sagaBusy=false;radio?.stop();end(summary)
  }
  field.advance=()=>{if(age<0)advance();else if(age>=3)finish()}
  field.update=(dt,input)=>{
    if(done)return
    if(age<0||!car){drive(dt,input);return}
    age+=dt
    if(age>=6){finish();return}
    // The page has already ended, so the normal paired story merge
    // is silent. The two independent pedal readings remain live.
    const pedals=ctx.heroPedals?.()
    const gas=Math.max(input.throttle,pedals?.aron??0,pedals?.joi??0)
    run.update(dt,{...input,throttle:Math.min(.48,gas)})
    const {x,z,yaw,speed}=run,{y}=settle(car,ctx.ground,x,z,yaw)
    car.update(dt,speed,run.steer,run.braking,run.boosting,ctx.motion)
    const a=yaw+1.15+.95*age/6
    eye.set(x+4.6*Math.sin(a),y+1.14,z-4.6*Math.cos(a))
    eye.y=Math.max(eye.y,ctx.ground(eye.x,eye.z)+.43)
    aim.set(x,y+.8,z)
    radio?.at(age,eye)
    ctx.motor?.(dt,speed,gas,false,run.impact,run.boosting)
    draw(eye,aim,40,dt,car,speed)
  }
  field.dispose=()=>{ctx.draw=draw;ctx.end=end;radio?.stop();dispose()}
}

export const beatsA7:SagaUnit={
  events:{'neon-cup':neonCup,'road-624':auroraDrive},
  relief:[{scene:'s10-pipur',at:8,relief:9.37}],
  beats:[{mission:'rally',moment:'intro',run:rallyFinale}],
}
