import { airstripFrame } from './airstrip'
import { tr } from './i18n'
import { road624 } from './road-624'

export type FlightId='heli'|'plane'|'haywing'
export type FlightAction='takeoff'|'ring'|'search'|'lift'|'deliver'|'mail'|'gust'|'streamer'|'approach'|'land'
export type FlightGround=(x:number,z:number)=>number
type Site={x:number,z:number}
export type FlightGoal=Site & {
  y:number,yaw:number,radius:number,action:FlightAction,readonly place:string
}

export function flightTitle(id:FlightId) {
  if(id==='heli')return tr('Helicopter rescue','Þyrlubjörgun')
  if(id==='plane')return tr('Air mail','Flugpóstur')
  return tr('Hay wings','Heyflug')
}

// Runway metres are measured from the real southern threshold in the same
// 624 frame as the terrain. See docs/airport.md and docs/landmarks.md.
// The flight paths, jobs, helipad and landing marks are game inventions.
export const runway=airstripFrame(road624)
export const runwayYaw=Math.atan2(runway.forward.x,-runway.forward.z)
export const flightStart=runway.at(30)
export const touchdown=175
const strip='Flugvöllur'
const end='Sæbólsvík'
const hall='Samkomuhúsið'
const valley='Ingjaldssandur'

type Mark=Site & {rise:number,action:FlightAction,place:string}
function mark(x:number,z:number,rise:number,place:string,action:FlightAction='ring'):Mark {
  return {x,z,rise,action,place}
}
function axis(distance:number,rise:number,action:FlightAction='ring') {
  const {x,z}=runway.at(distance)
  return mark(x,z,rise,strip,action)
}
const rescue=[
  axis(220,35,'takeoff'),axis(540,58),axis(860,55),
  mark(-719,-2460,52,'Sæból'),mark(-942,-2640,36,end,'search'),
  mark(-1020,-2620,12,end,'lift'),mark(-861,-2450,12,'Sæból','deliver'),
  mark(-482,-2250,64,'Sæból'),mark(-196,-1930,78,'Áin'),
  mark(52,-1505,87,'Ástún'),mark(195,-1070,84,hall),
  mark(237,-640,65,valley),mark(198,-255,47,'Brekka'),
  mark(170,130,36,'Áin','search'),mark(236,165,12,'Áin','lift'),
  mark(61,52,12,'Brekka','deliver'),mark(-178,-164,47,'Brekka'),
  mark(-290,-465,59,'Áin'),axis(-470,55),axis(-200,38,'approach'),axis(312,0,'land'),
]
const post=[
  axis(240,26,'takeoff'),axis(595,65),mark(-713,-2300,59,'Sæból'),
  mark(-934,-2580,44,'Sæból','mail'),mark(-1205,-2660,78,end),
  mark(-1260,-2440,84,end),mark(-988,-1986,85,valley),
  mark(-729,-1602,69,'Ástún'),mark(-628,-1222,44,'Ástún','mail'),
  mark(-642,-733,44,hall,'mail'),mark(-480,-371,70,valley),
  mark(-265,-74,72,'Áin'),mark(-126,328,61,'Áin'),
  mark(88,688,44,'Hraun','mail'),mark(386,891,79,'Hraun'),
  mark(522,646,96,'Hraun'),mark(333,332,70,'Áin'),
  mark(70,24,44,'Brekka','mail'),mark(-165,-262,60,'Brekka'),
  mark(-289,-555,83,valley),axis(-480,65),axis(-200,38,'approach'),axis(460,0,'land'),
]
const festival=[
  axis(225,25,'takeoff'),axis(485,41,'gust'),axis(890,79),
  mark(-815,-2462,63,'Sæból','streamer'),mark(-1006,-2688,55,end),
  mark(-877,-2860,40,end,'gust'),mark(-457,-2709,85,end),
  mark(-163,-2292,77,'Áin','streamer'),mark(40,-1835,75,valley),
  mark(108,-1324,50,'Ástún','gust'),mark(79,-833,80,hall),
  mark(57,-432,72,valley,'streamer'),mark(133,12,53,'Brekka'),
  mark(201,456,41,'Hraun','gust'),mark(49,763,83,'Hraun'),
  mark(-142,514,68,'Hraun','streamer'),mark(-236,149,64,'Áin'),
  mark(-245,-228,75,'Brekka'),axis(-678,78),axis(-200,38,'approach'),axis(460,0,'land'),
]
const routes:Record<FlightId,readonly Mark[]>={heli:rescue,plane:post,haywing:festival}

export function flightRoute(id:FlightId,ground:FlightGround):readonly FlightGoal[] {
  return routes[id].map(({x,z,rise,place,action},i)=>{
    const prev=routes[id][i-1]??flightStart
    const yaw=Math.atan2(x-prev.x,prev.z-z)
    const radius=action==='ring'?26:action==='takeoff'||action==='approach'?21:
      action==='land'?9:id==='heli'?6:27
    return {x,z,y:Math.max(0,ground(x,z))+rise,yaw,action,radius,
      get place(){return place===strip?tr('Airstrip',strip):place}}
  })
}
