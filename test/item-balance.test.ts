import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { LapGhost } from '../src/lap-ghost'
import { Race } from '../src/race'
import { controlLocked } from '../src/reaction-pose'
import type { ReactionClass } from '../src/item-core'
import type { StrikeOptions } from '../src/item-seam'
import { RaceItems, type ItemGate, type ItemShot } from '../src/race-items'
import { styleTag } from '../src/item-style'
import { racingTracks } from '../src/tracks'
import type { Drive, Track } from '../src/types'

const gas:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const seeds=[624,625,626,627,628,629,630,631], holdout=[632,633,634,635,636,637,638,639]

test('a one-driver time trial records identical ghost rows with or without item controls',()=>{
  const track={...racingTracks[0],laps:1}, car=cars[0]
  const record=(press:boolean)=>{
    const race=new Race(track,car,makeTune(car),false,'rookie',1,true)
    const ghost=new LapGhost(track)
    for(let i=0;i<120*300 && race.player.finished===null;i++){
      race.step(1/120,press?{...gas,item:i%120===0,itemHold:i%120<75,itemNext:i%60===35}:gas)
      ghost.record(race)
    }
    assert.ok(ghost.duration)
    assert.equal(race.items.competitive,false)
    assert.equal(race.items.player.sog,0)
    assert.deepEqual(race.items.player.rack,[])
    return ghost
  }
  assert.deepEqual(record(true),record(false))
})

// A controlled draw sample, independent of steering or winning the race.
// Cross one cog row at a time, favouring the red lane and the twin. In the
// pack, preserve a pair, spending a single only to make room before a row.
function collect(track:Track,seed:number) {
  const drivers=[0,1,-1].map(distance=>({distance,speed:36,lateral:0,finished:null}))
  const items=new RaceItems(track,drivers,'club',true,false)
  items.setSeed(seed)
  const rows=new Map<number,ItemGate>()
  for(const gate of items.gates){
    if(gate.kind!=='crate')continue
    const old=rows.get(gate.distance)
    if(!old || gate.twin || (!old.twin && gate.lateral>old.lateral))rows.set(gate.distance,gate)
  }
  let seen=0,pairs=0,triples=0,draws=0
  const step=(input:Drive=gas)=>{
    items.stepAll(.1,[input,gas,gas])
    for(const e of items.events){
      if(e.id<=seen)continue
      seen=e.id
      if(e.racer!==0)continue
      if(e.kind==='pickup')draws++
      if(e.tags===styleTag.fuse)e.level===3?triples++:pairs++
    }
  }
  const rack=items.player.rack
  for(let lap=0;lap<track.laps;lap++)for(const row of rows.values()){
    const d=track.length*lap+row.distance
    for(let i=0;i<3;i++)Object.assign(drivers[i],{distance:d+[0,50,-50][i],lateral:i?5:row.lateral,speed:36})
    for(let n=0;n<21;n++)step()
    if(rack.length<3)continue
    if(rack[0].level===2 && rack.some(p=>p.level===1)){
      step({...gas,itemNext:true});step()
      if(rack[0].level===2){step({...gas,itemNext:true});step()}
    }
    for(let tries=0;rack.length===3 && tries<4;tries++){
      step({...gas,item:true})
      for(let n=0;n<7;n++)step()
    }
    assert.ok(rack.length<3,'the sampler must make room')
  }
  return {draws,pairs,triples}
}

test('seeded pack draws on all eleven layouts produce doubles and triples',()=>{
  const runs=racingTracks.flatMap(track=>[...seeds,...holdout].map(seed=>collect(track,seed)))
  const count=(key:'pairs'|'triples')=>runs.filter(r=>r[key]>0).length
  const sum=(key:keyof typeof runs[number])=>runs.reduce((n,r)=>n+r[key],0)
  const sample={races:runs.length,draws:sum('draws'),pairs:sum('pairs'),triples:sum('triples'),
    racesWithPair:count('pairs'),racesWithTriple:count('triples')}
  console.log('item draw sample',JSON.stringify(sample))
  assert.ok(sample.racesWithPair>sample.races*.5)
  assert.ok(sample.racesWithTriple>=sample.races*.1 && sample.racesWithTriple<=sample.races*.32)
  assert.deepEqual(collect(racingTracks[0],seeds[0]),runs[0])
})

// Re-run the 88 paired Rookie races independently of the long all-kits
// sweep. The paired drive ignores only hits that would get through to us.
// No-hit is a counterfactual race, so later traffic and pickups can differ.
if(process.env.SANDUR_ITEM_SAMPLE==='1'){
  test('Rookie assists retain steering and warn for a full second before every hit',()=>{
    const car=cars.find(c=>c.id==='cx30')!, dt=1/120
    function run(track:Track,seed:number,normal:boolean) {
      const race=new Race(track,car,makeTune(car),false,'rookie',0,true)
      race.seedGrid(seed)
      race.items.setSeed(seed)
      type Strike=(seat:number,shot:ItemShot,reaction:ReactionClass,options?:StrikeOptions)=>void
      const items=race.items as unknown as {strike:Strike,shownFor:number[],assistedSave:(seat:number,shot:ItemShot)=>boolean}
      const before=items.strike.bind(items)
      const s=race.items.player
      let hits=0,flips=0,locked=0,minWarning=Infinity
      items.strike=(seat,shot,reaction,options)=>{
        if(seat===0 && !(s.immune>0 || s.shield>0 || items.assistedSave(0,shot))){
          if(!normal)return
          hits++
          if(reaction==='flip')flips++
          minWarning=Math.min(minWarning,items.shownFor[0])
        }
        before(seat,shot,reaction,options)
      }
      const limit=track.length*track.laps/9+60
      for(let n=0;n<limit/dt && race.player.finished===null;n++){
        race.step(dt,gas)
        if((race as unknown as {reactionLock:boolean}).reactionLock || controlLocked(s))locked++
      }
      assert.ok(race.player.finished,track.id+' '+seed)
      return {finish:race.player.finished,hits,flips,locked,minWarning}
    }
    const rows=racingTracks.flatMap(track=>seeds.map(seed=>{
      const a=run(track,seed,true), b=run(track,seed,false)
      return {track:track.id,seed,...a,lost:a.finish-b.finish}
    }))
    const stats=(key:'lost'|'hits'|'flips')=>{
      const values=rows.map(row=>row[key]).sort((a,b)=>a-b)
      const at=(p:number)=>values[Math.round(p*(values.length-1))]
      return {median:at(.5),p90:at(.9),max:at(1)}
    }
    const sample={races:rows.length,lost:stats('lost'),hits:stats('hits'),flips:stats('flips'),
      locked:rows.reduce((n,row)=>n+row.locked,0),minWarning:Math.min(...rows.map(r=>r.minWarning))}
    console.log('Rookie paired sample',JSON.stringify(sample))
    console.log('paired finishes',JSON.stringify(rows))
    assert.equal(sample.locked,0)
    assert.ok(sample.minWarning+1e-8>=1)
  })
}
