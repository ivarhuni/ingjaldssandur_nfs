import { cars,makeTune } from '../../src/cars'
import { Race } from '../../src/race'
import { tracks,makeTrackFrame } from '../../src/tracks'
import { road624 } from '../../src/road-624'
import type { Drive } from '../../src/types'

const grid=['massey','motorbike','lancer','cx30']
const clamp=(v:number)=>Math.max(-1,Math.min(1,v))
const vehicle=(id:string)=>{
  const car=cars.find(c=>c.id===id)
  if(!car)throw new RangeError('Unknown vehicle '+id)
  return car
}

// Film the same live race from multiple cameras. The driver only touches
// controls available on a gamepad. All motion, traffic and items are live.
export function makeDriver(site:string,carId='cx30',solo=false){
  const car=vehicle(carId),tune=makeTune(car)
  const track=site==='road-624'?road624:tracks.find(t=>t.id===site)
  if(!track)throw new RangeError('Unknown circuit '+site)
  const rivals=grid.filter(id=>id!==carId).slice(0,3).map(vehicle)
  const race=new Race(track,car,tune,false,site==='brekka'?'pro':'club',solo?1:0,site!=='airport',rivals)
  race.items.setSeed(site==='brekka'?18:624)
  const input:Drive={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,
    item:false,shiftUp:false,shiftDown:false,reset:false}
  const frame=makeTrackFrame()
  let tick=0
  function advance(nextTick:number){
    if(!Number.isSafeInteger(nextTick)||nextTick<tick)throw new RangeError('Invalid film tick '+nextTick)
    for(;tick<nextTick;tick++){
      const p=race.player,d=p.distance,s=p.speed
      input.throttle=tick>=345?1:tick<58?.3:tick<132?.86:tick<207?.12:tick<280?.94:.35
      input.boost=(tick>=608&&tick<761)||race.track.length*race.track.laps-d<280
      input.handbrake=site==='brekka'&&d>157&&d<198
      input.item=!!race.items.player.held && race.items.player.rolling<=0 && tick%30===0
      const curve=race.track.at(d+s*.14,frame).curvature*s*s
      if(site==='airport'){
        const target=d<28?4:d<65?-5:d<152?6:0
        input.steer=clamp((curve*.89+8*(target-p.lateral)-3.2*p.sideSpeed)/(30*car.grip))
      }else{
        const target=d<108?2:d<262?-3.7:d<585?4:d<770?3:d<925?4:d<1105?3.6:0
        input.steer=clamp((curve*.46+9*(target-p.lateral)-3.2*p.sideSpeed)/(22*car.grip))
      }
      race.step(1/120,input)
    }
    return race
  }
  return {race,tune,input,advance,get tick(){return tick}}
}
