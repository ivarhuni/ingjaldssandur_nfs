import {cars,makeTune} from '../../src/cars'
import {Race} from '../../src/race'
import {tracks} from '../../src/tracks'
import {road624} from '../../src/road-624'
export function makeDriver(id:string,carId='cx30'){
 const car=cars.find(c=>c.id===carId)!,tune=makeTune(car)
 const track=id==='road-624'?road624:tracks.find(t=>t.id===id)!
 if(carId==='massey-max')tune.kit='turbo'
 if(carId==='massey-rally')tune.kit='rally'
 const race=new Race(track,car,tune,false,'club',0,id!=='airport')
 const input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
 let tick=0
 function advance(next:number) {
  if(next<tick)throw Error('Reversed '+tick+' to '+next)
  for(;tick<next;tick++){
   const max=carId==='massey-max'
   input.throttle=tick>=345?1:tick<58?.3:tick<132?.86:tick<207?.12:tick<280?.94:.35
   input.boost=max ? tick>=552&&tick<888||tick>=1140&&tick<1320
    : carId==='massey-super' ? tick>680&&tick<980 : false
   if(id==='airport'){
    const p=race.player,x=p.distance,s=p.speed
    const target=x<75?7.8:0
    input.steer=Math.max(-1,Math.min(1,(track.at(x+.14*s).curvature*s*s*.64+7.6*(target-p.lateral)-3.5*p.sideSpeed)/22))
   }
   race.step(1/120,input)
  }
  return race
 }
 return {race,tune,input,advance,get tick(){return tick},get impact(){return race.impact}}
}
