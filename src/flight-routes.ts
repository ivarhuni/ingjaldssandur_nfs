import { airstripFrame } from './airstrip'
import { parcels } from './farm-parcels'
import { tr } from './i18n'
import { road624 } from './road-624'

export type FlightId='heli'|'plane'|'haywing'
export type FlightAction='takeoff'|'ring'|'search'|'lift'|'deliver'|'mail'|'streamer'|'approach'|'land'|'touchdown'
export type FlightGround=(x:number,z:number)=>number
type Site={x:number,z:number}
export type FlightGoal=Site & {
  y:number,yaw:number,radius:number,action:FlightAction,readonly place:string
} & Extra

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
/** An aeroplane's landing is a film of seven seconds at the end of the runway: in the picture, wheels on the ground, standing. Metres along it. */
export const landing={from:319,touch:391,stop:460} as const
const strip='Flugvöllur'
const end='Sæbólsvík'
const hall='Samkomuhúsið'
const valley='Ingjaldssandur'

// cruise caps guided height above the mark between gates, hold keeps the
// hover that many seconds after its job, label names the job [en,is].
type Extra={cruise?:number,hold?:number,label?:readonly [string,string]}
type Mark=Site & {rise:number,action:FlightAction,place:string} & Extra
function mark(x:number,z:number,rise:number,place:string,action:FlightAction='ring',extra:Extra={}):Mark {
  return {x,z,rise,action,place,...extra}
}
function axis(distance:number,rise:number,action:FlightAction='ring') {
  const {x,z}=runway.at(distance)
  return mark(x,z,rise,strip,action)
}
// Þyrlubjörgun (spec heli section 4): Gummi's runaway Massey wheel from the
// sand at Sæbólsvík to the apron, then Kolla's lamb from a gravel bar in Áin
// to Brekka's home field, a lap of two gold rings and a landing on the pad.
const pad=runway.at(60,-30)
const low={cruise:6}
// The winch works for twelve seconds over a load. In them, in seconds: the lens
// is beside the cable, the hook is down, the straps are taut and it waits for
// somebody to hold the pedal, the load is up, and the lens is back.
export const liftSeconds=12
export const liftAt={eye:2.5,hook:5,taut:6,clear:9,home:11.5} as const
/** The hoist hangs outside the left door: this is the place on the ground straight under it, for a machine that hovers over a mark. */
export function underHoist({x,z,yaw}:Site & {yaw:number}):Site {
  const s=Math.sin(yaw),c=Math.cos(yaw)
  return {x:x-1.52*c+.42*s,z:z-1.52*s-.42*c}
}
const rescue=[
  axis(220,35,'takeoff'),axis(430,52),axis(650,56),axis(860,52),
  mark(-800,-2430,46,'Sæból'),mark(-942,-2640,36,end,'search'),
  // Low enough that the hook goes down seven and a half metres.
  mark(-1000,-2700,5.5,end,'lift'),
  mark(-926,-2493,44,'Sæból'),mark(-831,-2229,50,'Sæból'),mark(-747,-1994,50,strip),
  mark(-663,-1759,46,strip),mark(-585,-1540,36,strip),
  mark(pad.x,pad.z,12,valley,'deliver',{hold:2.5}),
  mark(-300,-1450,20,'Áin','ring',low),mark(-130,-1200,20,'Áin','ring',low),
  mark(-60,-1000,20,'Áin','ring',low),mark(-140,-800,20,'Áin','ring',low),
  mark(-180,-600,20,'Áin','ring',low),mark(-170,-400,20,'Áin','ring',low),
  mark(-200,-290,34,'Áin','search',{label:['Find the lamb','Finna lambið']}),
  mark(-196,-200,12,'Áin','lift',{label:['Winch up the lamb','Hífa lambið upp']}),
  mark(-60,-80,12,'Brekka','deliver',{hold:2.5,label:['Lower the lamb','Láta lambið síga']}),
  mark(60,-60,30,'Brekka'),mark(30,50,30,'Brekka'),
  // West of the old wall of the home field, which runs along x -55.
  mark(-73,-30,14,'Brekka','touchdown'),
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
  mark(-289,-555,83,valley),axis(-480,65),axis(-200,38,'approach'),axis(landing.stop,0,'land'),
]
// Heyflug has one job: four gold rings, and in each of them two ribbons that
// hang in the sky until he has landed.
const festival=[
  axis(225,25,'takeoff'),axis(485,41),axis(890,79),
  mark(-815,-2462,63,'Sæból','streamer'),mark(-1006,-2688,55,end),
  mark(-877,-2860,40,end),mark(-457,-2709,85,end),
  mark(-163,-2292,77,'Áin','streamer'),mark(40,-1835,75,valley),
  mark(108,-1324,50,'Ástún'),mark(79,-833,80,hall),
  mark(57,-432,72,valley,'streamer'),mark(133,12,53,'Brekka'),
  mark(201,456,41,'Hraun'),mark(49,763,83,'Hraun'),
  mark(-142,514,68,'Hraun','streamer'),mark(-236,149,64,'Áin'),
  mark(-245,-228,75,'Brekka'),axis(-678,78),axis(-200,38,'approach'),axis(landing.stop,0,'land'),
]
// The houses people live in, and the hall: the frame of the roads, metres.
const homes=parcels.filter(([type])=>['brekka','astun','saebol','hraun','vonarland'].includes(type))
  .map(([,lat,lon])=>({x:(lon-road624.lon)*45400,z:(road624.lat-lat)*111500}))
/** The house a bag or a lamb goes to: the nearest one. */
export function homeOf({x,z}:Site):Site {
  const far=(h:Site)=>Math.hypot(h.x-x,h.z-z)
  return homes.reduce((a,b)=>far(a)<far(b)?a:b)
}

const routes:Record<FlightId,readonly Mark[]>={heli:rescue,plane:post,haywing:festival}

export function flightRoute(id:FlightId,ground:FlightGround):readonly FlightGoal[] {
  return routes[id].map(({x,z,rise,place,action,...extra},i)=>{
    const prev=routes[id][i-1]??flightStart
    const yaw=Math.atan2(x-prev.x,prev.z-z)
    const radius=action==='ring'||action==='search'?26:action==='takeoff'||action==='approach'?21:
      action==='land'?9:id==='heli'?6:27
    return {x,z,y:Math.max(0,ground(x,z))+rise,yaw,action,radius,...extra,
      get place(){return place===strip?tr('Airstrip',strip):place}}
  })
}
