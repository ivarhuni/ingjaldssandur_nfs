import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { ChristmasDrive, christmasStops } from '../src/christmas-drive'
import { readFlight } from '../src/flight-play'
import { KubbMatch, kubbTeams } from '../src/kubb-match'
import { waiting } from '../src/missions'
import { lastStop, openings, partsOf } from '../src/openings'
import { PloughPlay } from '../src/plough-play'
import { skies } from '../src/profile'
import { atlasIds } from '../src/story-atlas'
import { storyBook } from '../src/story-book'
import { StoryPlay } from '../src/story-play'
import { racingTracks } from '../src/tracks'
import { readTrail, trailRoutes } from '../src/trailride-drive'
import { WildlifePlay } from '../src/wildlife-play'

const missions=new URL('../src/missions/',import.meta.url)
const folders=readdirSync(missions,{withFileTypes:true}).filter(d=>d.isDirectory()&&existsSync(new URL(d.name+'/card.ts',missions))).map(d=>d.name)
const shown=folders.filter(id=>!waiting.includes(id))
const list=openings(shown.map(id=>({id})))
const store=(stop:readonly [string,string]|undefined)=>{
  assert.ok(stop)
  const kept=new Map([stop])
  return {getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>{kept.set(k,v)},removeItem:(k:string)=>{kept.delete(k)}}
}

// The folders stand in for the menu here, as node cannot ask the built page. That the menu
// itself shows every one of them is asked by the check in the browser, of the page as built.
test('openings() leaves out nothing it is given, and has each once',()=>{
  const ids=list.map(o=>o.id)
  assert.equal(new Set(ids).size,ids.length)
  assert.ok(shown.length>8)
  for(const id of [...shown,...atlasIds.filter(id=>id!=='year'),...storyBook.map(c=>'page:'+c.id),...racingTracks.map(t=>'race:'+t.id),'drive','roam','trial','training'])
    assert.ok(ids.includes(id),id+' is opened by nobody')
  const grids=list.filter(o=>o.kind==='race')
  for(const light of skies)for(const winter of [false,true])assert.ok(grids.some(o=>o.light===light&&o.winter===winter),light+(winter?' in winter':' in summer'))
  assert.equal(new Set(grids.map(o=>o.car)).size,Math.min(cars.length,racingTracks.length))
})

test('the list comes from the page, and the check is a step of the local CI',()=>{
  const script=readFileSync('scripts/check-missions.mjs','utf8'), ci=readFileSync('scripts/local-ci.zsh','utf8'), main=readFileSync('src/main.ts','utf8')
  assert.match(main,/openings\(missionCards\)/)
  for(const id of [...folders,...atlasIds])if(id!=='year'&&id!=='plough')assert.doesNotMatch(script,new RegExp("'"+id+"'"),'the script keeps a list of its own: '+id)
  assert.match(ci,/browser_steps=\([^)]*\bmissions\b/)
  // It builds first: alone it would sweep the page of yesterday, and pass.
  assert.match(ci,/^\s+missions\) npm run build && node scripts\/check-missions\.mjs/m)
})

test('parts have the names that skipTo takes',()=>{
  const skipTo=()=>{}
  assert.deepEqual(partsOf({parts:3,skipTo}),[1,2,3])
  assert.deepEqual(partsOf({parts:['mix','knead'],skipTo}),['mix','knead'])
  for(const neither of [undefined,{},{update() {}}])assert.deepEqual(partsOf(neither),[])
})

test('a jump without parts and parts without a jump are mistakes, not a short drive',()=>{
  const skipTo=()=>{}
  for(const parts of [undefined,0,-1,1.5,[],'four',[undefined]])assert.throws(()=>partsOf({parts,skipTo}),/through which parts/,String(parts))
  for(const parts of [3,['mix'],0])assert.throws(()=>partsOf({parts}),/no skipTo/,String(parts))
})

test('each game believes the save that takes the check near its end',()=>{
  for(const chapter of storyBook) {
    const play=new StoryPlay(chapter,true,undefined,store(lastStop({kind:'page',name:chapter.id})))
    assert.equal(play.phase,'drive',chapter.id)
    assert.ok(play.game,chapter.id+' opens its drawn page')
  }
  for(const name of ['heli','plane','haywing'] as const)assert.ok(readFlight(name,store(lastStop({kind:'visit',name}))).active!.target>0,name)
  for(const name of ['quad','six','sled'] as const)assert.equal(readTrail(name,store(lastStop({kind:'visit',name}))).target,trailRoutes[name].stops.length-1)
  assert.equal(new ChristmasDrive(true,undefined,store(lastStop({kind:'visit',name:'christmas'}))).leg,christmasStops.length-1)
  assert.equal(new KubbMatch(true,store(lastStop({kind:'visit',name:'kubb'}))).round,kubbTeams.length-1)
  assert.equal(new WildlifePlay(true,store(lastStop({kind:'visit',name:'birds'}))).index,2)
  const massey=cars.find(c=>c.id==='massey')!
  assert.ok(new PloughPlay(massey,makeTune(massey),store(lastStop({kind:'visit',name:'plough'})),true).s>300)
})
