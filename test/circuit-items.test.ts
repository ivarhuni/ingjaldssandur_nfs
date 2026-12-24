import assert from 'node:assert/strict'
import test from 'node:test'
import { baleTime, canAimBack, itemKinds, itemTime, parcelTime, practiceItemKinds, RaceItems, type ItemKind } from '../src/race-items'
import { racingTracks, tracks } from '../src/tracks'
import { airstrip } from '../src/airstrip'
import { withOpenSides } from '../src/open-track'
import type { Drive } from '../src/types'
import { onTodaysDeck } from './item-roster'

const dt=1/120
const go:Drive={steer:0,throttle:1,brake:0,boost:false,shiftUp:false,shiftDown:false,handbrake:false,clutch:0,reset:false}
const driver=(distance=160)=>({distance,lateral:0,speed:36,finished:null})
const track=(id:string)=>racingTracks.find(t=>t.id===id)!
const brekka=track('brekka')

test('the twelve seats draw the same seeded prizes on replay, with no repeats or visiting specialities',()=>onTodaysDeck(()=>{
  const original=['bale','tyre','oil','turbo','shield','magnet']
  const common=[...original,'spring','parcel']
  const extras:Record<string,string>={brekka:'wool',saebol:'wave',airport:'jet'}
  assert.deepEqual(practiceItemKinds,original)
  assert.deepEqual(itemKinds,[...common,...Object.values(extras)])
  for(const scenic of tracks)assert.deepEqual(new RaceItems(scenic,[driver()]).availableKinds,original)
  for(const t of racingTracks){
    const expected=extras[t.id]?[...common,extras[t.id]]:common
    function draw(){
      const drivers=Array.from({length:12},()=>driver())
      const items=new RaceItems(t,drivers)
      items.setSeed(624)
      assert.deepEqual(items.availableKinds,expected)
      const commands=drivers.map(()=>({}))
      const prizes=drivers.map(():ItemKind[]=>[])
      const rows=[...new Set(items.gates.filter(g=>g.kind==='crate').map(g=>g.distance))]
      for(let lap=0;lap<t.laps;lap++)for(const distance of rows){
        const choices=items.gates.filter(g=>g.distance===distance && g.kind==='crate')
        drivers.forEach((d,i)=>{
          d.distance=lap*t.length+distance+.1*i
          d.lateral=choices[i%choices.length].lateral
        })
        items.stepAll(dt,commands)
        items.states.forEach((s,i)=>{
          assert.ok(s.held)
          assert.notEqual(s.held,prizes[i].at(-1))
          prizes[i].push(s.held)
          s.held=null
        })
      }
      return prizes
    }
    const prizes=draw()
    assert.deepEqual(draw(),prizes,t.id)
    assert.deepEqual(new Set(prizes.flat()),new Set(expected),t.id)
  }
}))

test('rear aim belongs to the first tap during the reveal in a local car and a hosted seat',()=>{
  assert.deepEqual(itemKinds.filter(kind=>canAimBack(kind)),['bale','tyre','parcel'])
  for(const network of [false,true])for(const back of [false,true])for(const kind of ['bale','tyre','parcel','oil'] as const){
    const items=new RaceItems(brekka,[driver(),driver()])
    const seat=network?1:0
    Object.assign(items.states[seat],{held:kind,rolling:.3})
    // The first tap slams the reel: at most 0.25 s of it remains.
    for(let frame=0;frame<40;frame++){
      const drive={...go,item:frame===0 || frame===12,itemBack:frame===0?back:!back}
      if(network)items.stepAll(dt,[{},drive])
      else items.step(dt,drive)
      if(frame<28)assert.equal(items.shots.length,0)
    }
    assert.equal(items.shots.length,1)
    const shot=items.shots[0]
    assert.equal(shot.owner,seat)
    assert.equal(shot.kind,kind)
    assert.equal(shot.distance<160,kind==='oil' || back)
    assert.equal(Math.sign(shot.speed),kind==='oil' || kind==='parcel' && back?0:back?-1:1)
  }
})

test('a rear hold cannot change the practice demonstration or a scenic throw',()=>{
  for(const items of [new RaceItems(tracks[0],[driver()]),new RaceItems(brekka,[driver()],'club',true,false,undefined,[{distance:500,prize:'tyre'}])]){
    assert.deepEqual(items.availableKinds,practiceItemKinds)
    items.player.held='tyre'
    items.step(dt,{...go,item:true,itemBack:true})
    assert.ok(items.shots[0].speed>0)
  }
})

test('reverse bales and tyres warn the pursuer over the lap seam and permit a dodge or block',()=>onTodaysDeck(()=>{
  for(const kind of ['tyre','bale'] as const)for(const response of ['hit','block','dodge']){
    const racers=[driver(brekka.length+10),driver(brekka.length-52),driver(brekka.length+45)]
    const items=new RaceItems(brekka,racers)
    items.player.held=kind
    let warned=0
    for(let frame=0;frame<180;frame++){
      if(frame===30 && response==='dodge')racers[1].lateral=4
      if(frame===30 && response==='block')items.states[1].held='shield'
      items.stepAll(dt,[{item:frame===0,itemBack:true},{item:frame===30},{}])
      assert.equal(items.states[2].warning,0)
      if(items.states[1].warning)warned+=dt
      if(!items.shots.length)break
      assert.ok(items.shots[0].speed<0)
      for(const d of racers)d.distance+=d.speed*dt
    }
    assert.ok(warned>=baleTime.dodge)
    assert.equal(items.states[1].warning,0)
    assert.equal(racers[1].speed<36,response==='hit')
    assert.equal(items.shots.length,response==='dodge'?1:0)
    assert.equal(items.player.turbo,0)
    if(response!=='dodge')assert.equal(items.events.at(-1)?.kind,response)
  }
}))

test('rear throws stay on either outside runway line instead of striking the adjacent lane',()=>{
  const airport=track('airport')
  for(const side of [-1,1])for(const kind of ['bale','tyre','parcel','oil'] as const){
    const racers=[driver(270),driver(210),driver(210)]
    racers[0].lateral=racers[1].lateral=side*10.9
    racers[2].lateral=side*8.47
    const items=new RaceItems(airport,racers)
    items.player.held=kind
    for(let i=0;i<240;i++){
      items.step(dt,{...go,item:i===0,itemBack:true})
      if(!items.shots.length)break
      assert.equal(items.shots[0].lateral,racers[0].lateral,kind)
      for(const d of racers)d.distance+=d.speed*dt
    }
    assert.ok(items.states[1].hit,kind)
    assert.equal(items.states[2].hit,0)
  }
})

test('tyre aim and warning follow the runway at the lap seam and through the exit taper',()=>{
  // On the marked runway alone: with the field beside it open, a tyre bounces far outside.
  const airport=withOpenSides(track('airport'),false)
  // At the taper a bounce occurs on the wide part, then the tyre reaches
  // the rival on the narrow road. Using either fixed width misses the car.
  const cases=[[airport.length-5,10,4.5],[airstrip.length-airstrip.start-65,8,4]]
  for(const [distance,launch,landing] of cases)for(const side of [-1,1]){
    const p={...driver(distance),lateral:side*launch,steer:side*.5}
    const rival={...driver(p.distance+47.4),lateral:side*landing}
    const items=new RaceItems(airport,[p,rival])
    items.player.held='tyre'
    assert.equal(items.targetRacer,1)
    for(let i=0;i<145;i++){
      items.step(dt,{...go,item:i===0})
      if(i===0)assert.ok(items.states[1].warning)
      if(!items.shots.length)break
      for(const d of [p,rival])d.distance+=d.speed*dt
    }
    assert.ok(items.states[1].hit)
  }
})

test('a parcel arcs over cars or drops behind, then slows one rival without moving them sideways',()=>{
  for(const back of [false,true]){
    const racers=[driver(),driver(back?120:178),driver(back?156:215)]
    const items=new RaceItems(brekka,racers)
    items.player.held='parcel'
    assert.equal(items.inRange,!back)
    let warned=false,settled=false
    for(let frame=0;frame<250;frame++){
      items.stepAll(dt,[{item:frame===0,itemBack:back},{},{}])
      if(items.states[1].warning)warned=true
      if(!items.shots.length)break
      const shot=items.shots[0]
      if(shot.speed>0){
        assert.ok(!back && (frame+1)*dt<parcelTime.cast)
        assert.equal(items.states[2].hit,0)
      }else{
        settled=true
        assert.ok(Math.abs(shot.distance-(back?157:162.4+87*parcelTime.cast))<1e-6)
      }
      for(const d of racers)d.distance+=d.speed*dt
    }
    assert.ok(warned && settled)
    assert.equal(items.shots.length,0)
    assert.equal(items.events.at(-1)?.item,'parcel')
    assert.equal(items.events.at(-1)?.kind,'hit')
    assert.equal(items.events.at(-1)?.racer,1)
    assert.ok(racers[1].speed<36 && racers[1].speed>28)
    assert.equal(racers[1].lateral,0)
    assert.equal(racers[2].speed,36)
    assert.equal(items.player.hit,0)
  }
})

test('an immediate spring covers the last warned crossing in either seat without adding thrust',()=>{
  for(const hz of [60,120])for(const network of [false,true])for(const seat of [0,1]){
    const tick=1/hz
    const racers=[driver(100),driver(100)]
    racers[1-seat].distance=190
    const items=new RaceItems(brekka,racers)
    const second=network ? undefined : items.secondView([racers[1],racers[0]])
    const target=items.states[seat]
    const step=(respond=false)=>{
      const drives=[{...go,throttle:0,item:respond && seat===0},{...go,throttle:0,item:respond && seat===1}]
      if(network)items.stepAll(tick,drives)
      else items.step(tick,drives[0],drives[1])
    }
    // The tyre is forecast before we ease off. It reaches the car on
    // the last tick of the alert, after the speed burst has ended.
    const tyre={kind:'tyre' as const,owner:1-seat,target:-1,distance:180,lateral:0,speed:-32,sideSpeed:0,life:4}
    items.shots.push(tyre)
    Object.assign(target,{held:'spring',rolling:.3})
    step()
    assert.equal(target.warning,itemTime.warning)
    const ticks=hz*itemTime.warning
    racers[seat].speed=(tyre.distance-100-2.2)/itemTime.warning+tyre.speed
    for(let n=1;n<=ticks;n++){
      racers[seat].distance+=racers[seat].speed*tick
      step(n===1)
      if(n===1){
        assert.equal(target.immune,itemTime.warning)
        assert.equal(target.turbo,itemTime.spring-tick)
      }
      if(n<ticks)assert.equal(items.shots.length,1)
    }
    assert.equal(target.turbo,0)
    assert.equal(target.hit,0)
    assert.equal(items.events.at(-1)?.kind,'block')
    assert.equal(items.events.at(-1)?.racer,seat)
    if(second)assert.equal(second.events.at(-1)?.racer,1-seat)
  }
})

test('spring snapshots one alert and does not gain time from a later warning',()=>{
  for(const alert of [0,.7,1.19,itemTime.warning]){
    const items=new RaceItems(brekka,[driver(),driver(100)])
    Object.assign(items.player,{held:'spring',warning:alert})
    items.step(dt,{...go,item:true})
    const duration=Math.max(itemTime.spring,alert)
    assert.ok(Math.abs(items.player.immune-duration)<1e-8)
    assert.equal(items.turboDuration,itemTime.spring)
    for(let i=0;i<Math.ceil(duration/dt)+1;i++){
      items.player.warning=itemTime.warning
      items.step(dt,go)
    }
    assert.equal(items.player.immune,0)
  }
})

test('spring and wool can answer a warning during the reveal, even on assisted Rookie',()=>{
  for(const assisted of [true,false])for(const kind of ['spring','wool'] as const){
    const items=new RaceItems(brekka,[driver(),driver(100)],'rookie',true,assisted)
    Object.assign(items.player,{held:kind,rolling:.35,warning:.7,slip:.6,slow:.7})
    items.step(dt,{...go,item:!assisted})
    const s=items.player
    assert.equal(s.held,null)
    assert.equal(s.slow+s.slip,0)
    assert.equal(items.turboDuration,itemTime[kind])
    if(kind==='spring')assert.equal(s.immune,itemTime.spring)
    else assert.ok(s.shield>itemTime.shield)
    items.shots.push({kind:'tyre',owner:1,target:-1,distance:159,lateral:0,speed:88,sideSpeed:0,life:1})
    items.step(dt,go)
    assert.equal(items.events.at(-1)?.kind,'block')
    assert.equal(s.shield+s.hit,0)
    for(let i=0;i<150;i++)items.step(dt,go)
    assert.equal(s.turbo+s.immune,0)
  }
})

test('the wave pulls in a distant cog, and the jet kicks harder than turbo with the same limits',()=>onTodaysDeck(()=>{
  const surfer=driver(63)
  const sea=new RaceItems(track('saebol'),[surfer])
  sea.player.held='wave'
  sea.step(dt,{...go,item:true})
  assert.equal(sea.events.at(-1)?.kind,'pickup')
  assert.notEqual(sea.player.held,'magnet')
  assert.equal(sea.player.magnet,itemTime.waveMagnet)
  assert.equal(sea.turboDuration,itemTime.wave)
  const burst=(held:'jet'|'turbo')=>{
    const car={...driver(),boostTop:46}
    const items=new RaceItems(track('airport'),[car])
    items.player.held=held
    items.step(dt,{...go,throttle:0,item:true})
    items.step(dt,{...go,brake:1})
    assert.equal(car.speed,36)
    for(let n=0;n<30;n++)items.step(dt,go)
    const kick=car.speed-36
    for(let n=0;n<120;n++)items.step(dt,go)
    assert.equal(car.speed,46)
    return kick
  }
  assert.ok(burst('jet')>burst('turbo'))
}))

test('bots wait through the reveal and reaction delay before spending any new prize',()=>{
  for(const kind of ['spring','parcel','wool','wave','jet'] as const){
    const t=track(kind==='wave'?'saebol':kind==='jet'?'airport':'brekka')
    const racers=[driver(103),driver(85)]
    const items=new RaceItems(t,racers,'pro')
    items.step(dt,go)
    const bot=items.states[1]
    assert.ok(bot.held && bot.rolling)
    bot.held=kind
    for(let frame=0;frame<480;frame++){
      if(kind==='spring' || kind==='wool')bot.warning=.7
      items.step(dt,go)
      if(frame<(itemTime.rolling+.3)/dt)assert.equal(bot.held,kind)
    }
    assert.equal(bot.held,null)
  }
})
