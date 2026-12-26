import { cars } from './cars'
import { christmasKey, christmasStops } from './christmas-drive'
import { driftVenues } from './drift-run'
import { flightKey, flightRouteVersion } from './flight-play'
import { flightRoute } from './flight-routes'
import { rungs } from './kappalisti'
import { basePoints, kubbKey, kubbTeams } from './kubb-match'
import type { MissionCard } from './missions'
import { neonPlaces } from './neon-save'
import { ploughAtKey, ploughTuning } from './plough-play'
import { skies } from './profile'
import { sagaEvents } from './saga-chapters'
import type { ArenaLayout } from './arena-sim'
import { atlasIds } from './story-atlas'
import { storyBook, type StoryId } from './story-book'
import { pageStep, storyKey } from './story-play'
import { racingTracks } from './tracks'
import { trailKey, trailRoutes } from './trailride-drive'
import { birdsKey, wildlifeCount } from './wildlife-play'

/**
 * Everything the menus can open, for the check that opens all of it
 * (scripts/check-missions.mjs). There is no list to keep here: each kind comes
 * from the list its own menu draws, so what a player can choose is opened.
 */
export type OpeningKind='mission'|'visit'|'page'|'valley'|'roam'|'lever'|'drive'|'rival'|'drift'|'arena'|'race'|'trial'|'training'
export interface Opening {
  /** Also its name in the report: 'plough', 'page:sheep', 'race:brekka'. */
  readonly id:string
  readonly kind:OpeningKind
  readonly name:string
  /** Two people can sit down to it. */
  readonly two:boolean
  readonly light?:typeof skies[number]
  readonly winter?:boolean
  readonly car?:string
}

const arenas:Record<ArenaLayout,true>={ring:true,town:true}

export function openings(cards:readonly Pick<MissionCard,'id'>[]):Opening[] {
  const all=(kind:OpeningKind,names:readonly string[],two=true,prefix=kind+':')=>names.map(name=>({id:prefix+name,kind,name,two}))
  return [
    ...all('mission',cards.map(c=>c.id),true,''),
    // 'year' is the book itself: its pages follow.
    ...all('visit',atlasIds.filter(id=>id!=='year'),true,''),
    ...all('page',storyBook.map(c=>c.id)),
    ...all('valley',['drive'],true,''),
    ...all('lever',neonPlaces),
    ...all('drive',['prologue','follow',...sagaEvents.filter(id=>!id.startsWith('rung-'))]),
    ...all('rival',rungs.map(String)),
    ...all('drift',driftVenues.map(v=>v.track.id),false),
    ...all('arena',Object.keys(arenas)),
    // Every sky in summer and in winter comes by, and every car stands on a grid.
    ...racingTracks.map((t,i):Opening=>({id:'race:'+t.id,kind:'race',name:t.id,two:true,light:skies[i%skies.length],winter:i%8>3,car:cars[i%cars.length].id})),
    {id:'trial',kind:'trial',name:'trial',two:false},
    {id:'training',kind:'training',name:'training',two:false},
    {id:'roam',kind:'roam',name:'roam',two:false},
  ]
}

/**
 * The parts of a mission by the names it takes in skipTo. Empty for one that has
 * neither parts nor a jump. One without the other is a mistake: the check would
 * drive past everything the parts hold, and pass.
 */
export function partsOf(field:object|undefined):readonly (string|number)[] {
  const {parts,skipTo}=(field??{}) as {parts?:unknown,skipTo?:unknown}
  if(parts===undefined&&skipTo===undefined)return []
  if(typeof skipTo!=='function')throw Error('has parts, but no skipTo that jumps to them')
  const names=Array.isArray(parts)?parts:Number.isSafeInteger(parts)?Array.from({length:Math.max(0,parts as number)},(_,i)=>i+1):[]
  if(!names.length||names.some(n=>typeof n!=='string'&&typeof n!=='number'))throw Error('jumps with skipTo, but does not say through which parts')
  return names
}

/** The save of somebody who left near the end, for those that go on from a save and have no skipTo. */
export function lastStop({kind,name}:Pick<Opening,'kind'|'name'>):readonly [key:string,value:string]|undefined {
  const json=(key:string,value:object)=>[key,JSON.stringify(value)] as const
  if(kind==='page') {
    // Where its drawn page opens.
    const id=name as StoryId, at={id,step:pageStep(id),target:0,game:true}
    return json(storyKey,{completed:[],active:at,checkpoints:{[id]:at}})
  }
  if(kind!=='visit')return
  switch(name) {
    case 'heli':case 'plane':case 'haywing':
      return json(flightKey(name),{route:flightRouteVersion[name],best:0,completed:0,active:{target:flightRoute(name,()=>0).length-1,score:0}})
    case 'quad':case 'six':case 'sled':return json(trailKey(name),{target:trailRoutes[name].stops.length-1,score:0,best:0})
    case 'christmas':return json(christmasKey,{active:{leg:christmasStops.length-1,target:0,phase:'drive',earned:0}})
    case 'kubb':return json(kubbKey,{round:kubbTeams.length-1,score:(kubbTeams.length-1)*basePoints,best:0})
    case 'birds':return [birdsKey,String(wildlifeCount-1)]
    case 'plough':return [ploughAtKey,String(Math.round(ploughTuning.length*.6))]
  }
}
