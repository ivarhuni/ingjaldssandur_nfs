import { cars,makeTune } from '../../src/cars'
import { Race,localGridSize } from '../../src/race'
import { tracks,makeTrackFrame } from '../../src/tracks'
import { road624 } from '../../src/road-624'
import type { Drive } from '../../src/types'

const clamp=(v:number)=>Math.max(-1,Math.min(1,v))
export const controls=():Drive=>({throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,
  item:false,shiftUp:false,shiftDown:false,reset:false})
export function vehicle(id:string){
  const car=cars.find(c=>c.id===id)
  if(!car)throw new RangeError('Unknown vehicle '+id)
  return car
}
export type Course={site:string,car?:string,grid?:1|typeof localGridSize,seed?:number,level?:'rookie'|'club'|'pro',auto?:boolean}
// No state edits. Use only the controls, grid and seed exposed to local play.
export function makeDriver({site,car:id='cx30',grid=localGridSize,seed=18,level='club',auto=false}:Course) {
  const car=vehicle(id),tune=makeTune(car)
  const track=site==='road-624'?road624:tracks.find(t=>t.id===site)
  if(!track)throw new RangeError('Unknown circuit '+site)
  const race=new Race(track,car,tune,false,level,grid===1?1:0,true,undefined,undefined,false,grid===1?4:localGridSize)
  race.seedGrid(seed)
  race.items.setSeed(seed)
  const input=controls(),frame=makeTrackFrame()
  let tick=0
  function advance(nextTick:number) {
    if(!Number.isSafeInteger(nextTick)||nextTick<tick)throw new RangeError('Invalid film tick '+nextTick)
    for(;tick<nextTick;tick++){
      const p=race.player,d=p.distance,s=p.speed
      input.throttle=tick>=345?1:tick<58?.3:tick<132?.86:tick<207?.12:tick<280?.94:.35
      input.boost=(tick>=630&&tick<801)||race.track.length*race.track.laps-d<300
      input.handbrake=site==='brekka'&&d>157&&d<214
      input.item=!auto&&!!race.items.player.held && race.items.player.rolling<=0 && tick%30===0
      const curve=race.track.at(d+s*.14,frame).curvature*s*s
      const target=d<108?2:d<262?-3.7:d<585?4:d<770?3:d<925?4:d<1105?3.6:0
      input.steer=site==='road-624'?0:clamp((curve*.46+9*(target-p.lateral)-3.2*p.sideSpeed)/(22*car.grip))
      race.step(1/120,input)
    }
    return race
  }
  return {race,tune,input,advance,get tick(){return tick}}
}
