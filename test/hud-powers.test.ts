import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, makeTune } from '../src/cars'
import { turboSeconds } from '../src/circuit-drift'
import { hitConfirmTime, latestOwnHit, pickupReel, reactionNotice, revealElapsed, revealTier } from '../src/hud-powers'
import { hitNotices } from '../src/item-core'
import { assistedPrompts, autoUsePercent, dodgeSide, driftButton, driftPercent, driftPrompt, driftRewardTier, driftStage, incomingFromFront, incomingLabel, incomingSide, incomingThreat, laneHint, latestPickup, pickupLane, powerEffect, powerFraction, powerIcon, powerSlot, recentSave, recentUse } from '../src/hud-powers'
import { prizeReel, reelFrame, showReel } from '../src/hud-item-art'
import { readFileSync } from 'node:fs'
import { isIcelandic, setLanguage } from '../src/i18n'
import { Race } from '../src/race'
import { raceStunts } from '../src/race-stunts'
import { itemKinds, itemTime, practiceItemKinds, reelKinds } from '../src/race-items'
import { racingTracks, tracks } from '../src/tracks'
import { onTodaysDeck } from './item-roster'

function circuit(turn:0|1=0) {
  return new Race(tracks[0],cars[0],makeTune(cars[0]),false,'rookie',turn)
}

test('the first lane guide names the three choices in their order across the road',()=>{
  const original=isIcelandic()?'is':'en'
  try {
    for (const track of tracks) {
      const {items}=new Race(track,cars[0],makeTune(cars[0]),false,'rookie',0)
      if(!items.competitive)continue
      const first=items.gates[0].distance
      const crates=items.gates.filter(g=>g.distance===first && g.kind==='crate')
      assert.deepEqual(crates.map(g=>Math.sign(g.lateral)),[-1,0,1],track.id)
    }
    for(const lang of ['is','en'] as const) {
      setLanguage(lang)
      const labels=Array.from(laneHint().matchAll(/<b>([^<]+)<\/b>/g),m=>m[1])
      assert.deepEqual(labels,lang==='is'?['Hjálp','Blanda','Sókn']:['Help','Mix','Attack'])
    }
  } finally {setLanguage(original)}
})

test('a cog is taught on approach, conceals the instant award, then clears after use',()=>{
  const race=circuit()
  const {items,player}=race
  const row=items.gates.find(g=>g.kind==='crate')!
  assert.equal(powerSlot(race),undefined)
  player.distance=row.distance-90
  assert.equal(powerSlot(race),'cog')
  player.distance=row.distance
  player.lateral=row.lateral
  items.stepAll(1/60,[{}])
  const kind=items.player.held
  assert.ok(kind)
  assert.equal(powerSlot(race),'rolling')
  for(let i=0;i<=itemTime.rolling*60;i++) items.stepAll(1/60,[{}])
  assert.equal(powerSlot(race),kind)
  items.stepAll(1/60,[{item:true}])
  assert.equal(powerSlot(race),undefined)
  player.distance+=race.track.length-90
  assert.equal(powerSlot(race),undefined)
})

test('time trials have surface feedback without an item slot',()=>{
  const race=circuit(1)
  race.player.distance=race.items.gates[0].distance-90
  assert.equal(powerSlot(race),undefined)
  const state=race.items.player
  assert.equal(powerEffect(state,.35,false),undefined)
  assert.equal(powerEffect(state,.36,false),'grass')
  state.pad=.9
  assert.equal(powerEffect(state,0,false),'pad')
})

test('pickups use the lane actually collected and ignore later rival events',()=>{
  const race=circuit()
  const {items}=race
  const pickup={kind:'pickup' as const,id:1,racer:0,item:'magnet' as const,distance:283,lateral:-2,age:0}
  items.events.push(pickup,{...pickup,racer:1,lateral:0})
  assert.equal(pickupLane(items),'support')
  items.events.push({...pickup,lateral:2})
  assert.equal(pickupLane(items),'attack')
  items.events.push({...pickup,lateral:0,traded:'oil'},{...pickup,racer:2,traded:'shield'})
  assert.equal(pickupLane(items),'mixed')
  assert.equal(latestPickup(items)?.traded,'oil')
})

test('the assisted timer stays visible while waiting for a worthwhile use',()=>{
  assert.equal(autoUsePercent(itemTime.autoUse),100)
  assert.equal(autoUsePercent(itemTime.autoUse/2),50)
  assert.equal(autoUsePercent(.01),8)
  assert.equal(autoUsePercent(0),0)
})

test('an early tap queues the held prize without revealing it to the driver',()=>{
  const race=circuit()
  const {items}=race
  const row=items.gates.find(g=>g.kind==='crate')!
  race.player.distance=row.distance
  race.player.lateral=row.lateral
  items.stepAll(1/60,[{}])
  // The remote-seat simulation cannot see the prize until the next tick.
  items.stepAll(1/60,[{}])
  items.stepAll(1/60,[{item:true}])
  assert.equal(items.itemQueued,true)
  assert.equal(powerSlot(race),'rolling')
  // The tap slammed the reel: the stamp and the use land within 0.4 s.
  assert.ok(items.player.rolling<=.4)
  while(items.player.rolling>0)items.stepAll(1/60,[{}])
  assert.equal(items.itemQueued,false)
  assert.equal(powerSlot(race),undefined)
  assert.equal(recentUse(items),items.events.find(e=>e.racer===items.playerIndex && e.kind==='use')?.item)
  assert.ok(recentUse(items))
})

test('a spent item confirms only the local seat and yields to the next pickup',()=>{
  const {items}=circuit()
  items.playerIndex=2
  const use={kind:'use' as const,id:1,racer:2,item:'magnet' as const,distance:104,lateral:0,age:.08}
  items.events.push(use,{...use,id:2,racer:1,item:'tyre'})
  assert.equal(recentUse(items),'magnet')
  items.events.push({...use,id:3,kind:'pickup',traded:'magnet'})
  assert.equal(recentUse(items),undefined)
  items.events.push({...use,id:4,age:.55})
  assert.equal(recentUse(items),undefined)
})

test('the reel crosses only prizes the seat could draw and stops on the one it drew',()=>onTodaysDeck(()=>{
  assert.equal(powerIcon('rolling'),powerIcon('cog'))
  for(const track of racingTracks) {
    const race=new Race(track,cars[0],makeTune(cars[0]),false,'rookie',0)
    const {items,player}=race
    // One cog per row: a row is collected once per lap.
    const crates=items.gates.filter((g,i,all)=>g.kind==='crate' && all.findIndex(o=>o.distance===g.distance)===i)
    for(const [n,gate] of crates.slice(0,6).entries()) {
      Object.assign(player,{distance:gate.distance,lateral:gate.lateral})
      items.setSeed(n*31+7)
      items.stepAll(1/60,[{}])
      const event=latestPickup(items)!
      assert.ok(event.bucket,track.id)
      const strip=pickupReel(items)
      assert.equal(strip.length,12)
      assert.equal(strip.at(-1),items.player.held)
      const allowed=reelKinds(items.availableKinds,event.bucket,event.lateral)
      for(const kind of strip.slice(0,-1))assert.ok(allowed.includes(kind),track.id+' '+kind)
      // The same pickup always builds the same strip.
      assert.deepEqual(pickupReel(items),strip)
      const reel=prizeReel(strip)
      for(const [kind,id] of [['wool','brekka'],['wave','saebol'],['jet','airport']] as const)
        if(reel.includes(powerIcon(kind)))assert.equal(track.id,id,track.id+' '+kind)
      assert.doesNotMatch(reel,/\bid=|<image|<script/)
      for(let i=0;i<=itemTime.rolling*60+1;i++)items.stepAll(1/60,[{item:i===2}])
      player.distance+=2
    }
  }
  // A leader's reel never shows a prize the lead table cannot award.
  assert.deepEqual(reelKinds(['bale','tyre','oil','turbo','shield','magnet','spring','parcel'],'lead',-1),
    ['oil','turbo','shield','magnet','spring','parcel'])
}))

test('the reel follows the shared timer, a slam jumps it to the settle, and Motion off cross-fades',()=>{
  assert.equal(revealElapsed({rolling:itemTime.rolling}),0)
  assert.equal(reelFrame(0,true).position,0)
  assert.ok(Math.abs(reelFrame(1.15,true).position-10)<1e-9)
  assert.equal(reelFrame(itemTime.rolling,true).position,11)
  // A slam early in the draw leaves 0.35 s, which is already the settle.
  assert.ok(reelFrame(revealElapsed({rolling:.35}),true).position>=10)
  const fades=[0,.29,.31,.61,.91,1.2,1.49,1.5].map(t=>reelFrame(t,false).shown)
  assert.deepEqual(fades,[7,7,8,9,10,10,10,11])
  for(const t of [0,.5,1,1.4])assert.notEqual(reelFrame(t,false).shown,11,'the result stays hidden until the stamp')
  const icons=Array.from({length:12},()=>{
    const on=new Set<string>()
    return {on,classList:{toggle:(k:string,v:boolean)=>v?on.add(k):on.delete(k)}}
  })
  const reel={children:icons,classList:{toggle(){}},style:{setProperty(){}}} as unknown as HTMLElement
  showReel(reel,.65,false)
  assert.deepEqual(icons.map(i=>i.on.has('is-shown')),icons.map((_,i)=>i===9))
  assert.equal(revealTier({held:'wave',rolling:.3}),'rare')
  assert.equal(revealTier({held:'wave',rolling:.6}),'')
  assert.equal(revealTier({held:'bale',rolling:.2}),'common')
})

test('Motion off keeps the name and key still: every reveal animation needs Motion on',()=>{
  const css=readFileSync(new URL('../src/hud-item.css',import.meta.url),'utf8')
  for(const name of ['hud-stamp','hud-name','hud-rays','hud-spark','hud-chase','hud-aurora']) {
    const uses=[...css.matchAll(new RegExp('^.*animation:'+name+'\\b.*$','gm'))].map(m=>m[0])
    assert.ok(uses.length,name)
    for(const rule of uses)assert.match(rule,/with-motion/,name)
  }
  // The window grows 1.6x during the reel, from its top-left corner.
  assert.match(css,/\[data-item="rolling"\] \.hud-power-emblem \{transform:scale\(1\.6\)\}/)
  assert.match(css,/transform-origin:0 0/)
})
test('assisted Rookie shows at most two cues and always leaves a guard response',()=>{
  for(let mask=0;mask<128;mask++) {
    const [turn,danger,block,item,drift,target,ready]=[1,2,4,8,16,32,64].map(bit=>!!(mask&bit))
    const prompts=assistedPrompts(turn,danger,block,item,drift,target,ready)
    assert.ok(Object.values(prompts).filter(Boolean).length+Number(danger)<=2)
    if(danger && block && item)assert.equal(prompts.item,true)
    if(turn && !(danger && block))assert.equal(prompts.turn,true)
    if(danger)assert.equal(prompts.drift,false)
    if(!danger && drift && ready)assert.equal(prompts.drift,true)
    if(!danger && item && !ready)assert.equal(prompts.item,true)
  }
})

test('on the calm glass neither the bend nor the slide takes the place of the prize',()=>{
  // It shows neither of them, so the dashboard counts neither (src/hud-powers.ts).
  const css=readFileSync(new URL('../src/hud-race.css',import.meta.url),'utf8'), calm=css.slice(css.indexOf('.race-hud.hud-calm:not(.rival-hud) :is('))
  for(const hidden of ['.hud-drift','.hud-effects','.hud-threat','.hud-target'])assert.ok(calm.slice(0,calm.indexOf('{display:none}')).includes(hidden),hidden)
  assert.match(calm,/\.hud-assisted-rookie:not\(\.rival-hud\) \.hud-turn \{display:none\}/)
  for(const danger of [false,true])for(const block of [false,true])for(const target of [false,true])for(const ready of [false,true])
    assert.equal(assistedPrompts(false,danger,block,true,false,target,ready).item,!danger || block)
})

test('the same drift tray teaches pad hops in both languages',()=>{
  const previous=isIcelandic()?'is':'en'
  const labels=()=>(['flags','hop','landed'] as const).map(stage=>driftPrompt(stage,0))
  try {
    setLanguage('is')
    assert.deepEqual(labels(),['Bláar örvar','Hoppaðu!','Pallahopp!'])
    setLanguage('en')
    assert.deepEqual(labels(),['Blue arrows','Tap to hop!','Pad hop!'])
  } finally {setLanguage(previous)}
})

test('alerts distinguish a slick ahead and attacks behind on either side',()=>{
  const previous=isIcelandic()?'is':'en'
  try {
    setLanguage('en')
    assert.equal(incomingLabel('bale',-1,true),'Hay bale behind on the left. Block now!')
    assert.equal(incomingLabel('tyre',0,false),'Spare tyre behind!')
    assert.equal(incomingLabel('tyre',0,false,0,true),'Spare tyre ahead!')
    assert.equal(incomingLabel('parcel',0,false),'Parcel ahead!')
    setLanguage('is')
    assert.equal(incomingLabel('oil',1,false),'Olía fram undan hægra megin!')
    assert.equal(incomingLabel('parcel',0,false),'Pakki fram undan!')
    assert.equal(incomingLabel('bale',1,false,0,true),'Heyrúlla fram undan hægra megin!')
    assert.equal(incomingLabel('bale',-1,true),'Heyrúlla fyrir aftan vinstra megin. Verðu þig!')
    assert.equal(incomingLabel('tyre',1,false,-1),'Varadekk fyrir aftan hægra megin. Beygðu til vinstri!')
  } finally {setLanguage(previous)}
})

test('rear throws, spills and parcel landing sites warn ahead, even during a cast',()=>{
  for(const kind of ['bale','tyre'] as const){
    assert.equal(incomingFromFront({kind,speed:-18}),true)
    assert.equal(incomingFromFront({kind,speed:74}),false)
  }
  assert.equal(incomingFromFront({kind:'oil',speed:0}),true)
  for(const speed of [0,74])assert.equal(incomingFromFront({kind:'parcel',speed}),true)
})

test('Rookie sidestep advice requires a clear lane and an unambiguous threat',()=>{
  const race=circuit()
  const {items,player,racers}=race
  player.lateral=0
  player.speed=30
  for(const rival of racers.slice(1))rival.distance=player.distance+100
  const shot={kind:'bale' as const,target:0,owner:1,distance:player.distance-28,lateral:2,speed:58,sideSpeed:0,life:3}
  items.shots.push(shot)
  assert.equal(dodgeSide(race,shot,0),-1)
  assert.equal(dodgeSide(race,shot,1),0)
  assert.equal(dodgeSide(race,{...shot,kind:'tyre',sideSpeed:7},0),0)
  shot.lateral=0
  assert.equal(dodgeSide(race,shot,0),0)
  shot.lateral=-1
  assert.equal(dodgeSide(race,shot,0),1)
  items.shots.push({...shot,lateral:1})
  assert.equal(dodgeSide(race,shot,0),0)
  items.shots.pop()
  Object.assign(racers[1],{lateral:2,distance:player.distance})
  assert.equal(dodgeSide(race,shot,0),0)
  racers[1].distance=player.distance+100
  player.lateral=race.track.width/2-1
  assert.equal(dodgeSide(race,shot,0),0)
  player.lateral=0
  items.gates.push({kind:'mud',distance:player.distance+10,lateral:2,width:2,length:10,cooldown:0})
  assert.equal(dodgeSide(race,shot,0),0)
})

test('assisted dodge cues respect both sides of the fork divider until the merge',()=>{
  const track=racingTracks.find(t=>t.id==='brekka')!
  const race=new Race(track,cars[0],makeTune(cars[0]),false,'rookie',0,true)
  const fork=raceStunts(track).forks[0]
  for(const side of [-1,1]){
    const player=race.player
    Object.assign(player,{distance:fork.start+55,lateral:2*side,speed:36})
    race.keepLane()
    const shot={kind:'bale' as const,target:0,owner:1,distance:player.distance-28,
      lateral:player.lateral,speed:59,sideSpeed:0,life:5}
    assert.equal(dodgeSide(race,shot,0),0)
    player.distance=fork.end+1
    race.keepLane()
    assert.equal(dodgeSide(race,shot,0),-side)
  }
})

test('the turbo clock follows the duration of the actual award',()=>{
  const state=circuit().items.player
  state.turbo=1.75
  assert.equal(powerFraction('turbo',state,3.5),.5)
  assert.equal(powerFraction('turbo',state,itemTime.turbo),1.75/itemTime.turbo)
  state.turbo=4
  assert.equal(powerFraction('turbo',state,3.5),1)
  state.slow=itemTime.slow/2
  assert.equal(powerFraction('mud',state,3.5),.5)
})

test('a sprout save expires and cannot return after a new local threat',()=>{
  const {items}=circuit()
  const save={kind:'block' as const,deflected:true,id:1,racer:0,item:'bale' as const,distance:280,lateral:1,age:.1}
  items.events.push(save)
  assert.equal(recentSave(items),true)
  save.age=.72
  assert.equal(recentSave(items),false)
  save.age=.4
  items.events.push({...save,id:2,racer:1,kind:'warning',deflected:false,age:.2})
  assert.equal(recentSave(items),true)
  items.events.push({...save,id:3,kind:'warning',deflected:false,age:.1})
  assert.equal(recentSave(items),false)
  items.events.push({...save,id:4,age:.05})
  assert.equal(recentSave(items),true)
  items.events.push({...save,id:5,deflected:false,age:0})
  assert.equal(recentSave(items),false)
})

test('danger overrides terrain and benefits until impact or a successful block',()=>{
  const state=circuit().items.player
  Object.assign(state,{magnet:2,slow:.6,warning:.3})
  assert.equal(powerEffect(state,.7,false),'warning')
  assert.equal(powerEffect(state,.7,false,true),'warning')
  assert.equal(powerEffect(state,.7,true),'block')
  state.warning=0
  state.hit=.3
  assert.equal(powerEffect(state,.7,false),'hit')
  state.hit=0
  assert.equal(powerEffect(state,.7,false,true),'assist')
  assert.equal(powerFraction('assist',state,1),1)
  assert.equal(powerEffect(state,.7,false),'mud')
  state.slow=0
  assert.equal(powerEffect(state,0,false),'magnet')
})

test('the warning marks the correct tyre or bale approaching the local seat',()=>{
  const race=circuit()
  const {items,player}=race
  items.playerIndex=2
  const bale={kind:'bale' as const,target:2,owner:1,distance:player.distance-12,lateral:player.lateral-2,speed:41,sideSpeed:0,life:3}
  items.shots.push(bale,{...bale,target:0,lateral:player.lateral+1,distance:player.distance-4})
  assert.equal(incomingThreat(race)?.kind,'bale')
  assert.equal(incomingSide(incomingThreat(race),player.lateral),-1)
  items.shots.push({...bale,kind:'tyre',distance:player.distance-8,lateral:player.lateral+1})
  assert.equal(incomingThreat(race)?.kind,'tyre')
  assert.equal(incomingSide(incomingThreat(race),player.lateral),1)
  player.lateral+=1
  assert.equal(incomingSide(incomingThreat(race),player.lateral),0)
  items.shots.push({...bale,distance:player.distance+race.track.length-3})
  assert.equal(incomingThreat(race)?.kind,'bale')
  Object.assign(items.player,{warning:1,shield:5})
  assert.equal(powerEffect(items.player,0,false),'shield')
})

test('each item has an independent scalable silhouette',()=>onTodaysDeck(()=>{
  const marks=itemKinds.map(kind=>powerIcon(kind))
  assert.equal(new Set(marks).size,itemKinds.length)
  for(const mark of marks) {
    assert.match(mark,/^<svg[^>]+aria-hidden="true">.+<\/svg>$/s)
    assert.doesNotMatch(mark,/undefined|\bid=|<image|<script/)
  }
}))

test('a slick ahead uses the oil mark while ignoring other drivers and old spills',()=>{
  const race=circuit()
  const {items,player}=race
  const slick={kind:'oil' as const,target:0,owner:1,distance:player.distance+27,lateral:player.lateral+1,speed:0,sideSpeed:0,life:4}
  items.shots.push({...slick,target:-1,distance:player.distance+8},{...slick,target:2,distance:player.distance+12})
  assert.equal(incomingThreat(race),undefined)
  items.shots.push(slick)
  assert.equal(incomingThreat(race),slick)
  assert.equal(incomingSide(incomingThreat(race),player.lateral),1)
  slick.target=-1
  assert.equal(incomingThreat(race),undefined)
})

test('manual and assisted charging teach different release actions with throttle held',()=>{
  const drift={assisted:false,assistBraking:0,autoDrift:false,driftTier:0,driftCharge:0,miniTurbo:0,miniTurboTier:0,throttle:1,grass:0}
  assert.equal(driftStage(drift,false),undefined)
  assert.equal(driftStage(drift,true),'hold')
  assert.equal(driftStage({...drift,assisted:true},true),undefined)
  drift.driftCharge=.18
  assert.equal(driftStage(drift,false),'charging')
  assert.equal(driftStage({...drift,autoDrift:true},false),'steering')
  drift.driftCharge=.4
  drift.driftTier=1
  assert.equal(driftStage({...drift,assisted:true},false),'release')
  assert.equal(driftStage({...drift,autoDrift:true},false),'straighten')
  assert.equal(driftStage({...drift,throttle:0},false),'accelerate')
  assert.equal(driftStage({...drift,throttle:0,assisted:true,autoDrift:true},false),'straighten')
  assert.equal(driftStage({...drift,grass:.4},false),'recover')
  assert.equal(driftPercent(drift),40)
  assert.equal(driftPercent({...drift,driftCharge:.999}),99)
  assert.equal(driftStage({...drift,miniTurboTier:1,miniTurbo:.3},false),'boost')
})

test('the gas key stays visible through a catch and either kind of boost hold',()=>{
  for(const stage of ['catch','accelerate','banked'] as const) {
    assert.equal(driftButton(stage,key=>key==='throttle'?'ZR':'R'),'ZR')
    assert.equal(driftButton(stage,key=>key==='throttle'?'R2':'R1'),'R2')
    assert.match(driftButton(stage,()=>''),/^(Gas|Gjöf)$/)
  }
  assert.equal(driftButton('release',key=>key==='handbrake'?'R':'ZR'),'R')
  assert.equal(driftButton('boost',()=> 'ZR'),'')
})

test('a missed pedal and a pending corner exit each show their own remaining time',()=>{
  const race=circuit()
  race.driftExit={stage:'catch',tier:2,fill:.5}
  assert.equal(driftStage(race,true),'catch')
  assert.equal(driftPercent(race),50)
  race.driftExit={stage:'banked',tier:2,fill:.8}
  assert.equal(driftStage(race,true),'banked')
  assert.equal(driftPercent(race),80)
})

test('the drift reward belongs to each driver even when both timer bars look full',()=>{
  const a=circuit(), b=circuit()
  a.driftExit={stage:'banked',tier:1,fill:1}
  b.miniTurboTier=3
  b.miniTurbo=turboSeconds[3]
  assert.equal(driftPercent(a),100)
  assert.equal(driftPercent(b),100)
  assert.equal(driftRewardTier(a,driftStage(a,false)),1)
  assert.equal(driftRewardTier(b,driftStage(b,false)),3)
  b.items.player.pad=.1
  assert.equal(driftStage(b,false),'banked')
  assert.equal(driftRewardTier(b,driftStage(b,false)),3)
  a.driftExit=undefined
  a.driftTier=2
  a.driftCharge=.71
  assert.equal(driftRewardTier(a,driftStage(a,false)),2)
})

test('a saved drift keeps the remaining rail while another boost or braking help has priority',()=>{
  const race=circuit()
  race.miniTurboTier=2
  race.miniTurbo=turboSeconds[2]*.5
  for(const effect of ['turbo','pad'] as const){
    race.items.player[effect]=.1
    assert.equal(driftStage(race,false),'banked')
    assert.equal(driftPercent(race),50)
    race.items.player[effect]=0
  }
  race.assistBraking=.1
  assert.equal(driftStage(race,false),'banked')
  race.assistBraking=0
  assert.equal(driftStage(race,false),'boost')
  race.miniTurbo=.001
  assert.equal(driftPercent(race),1)
})

test('the meter drains over the correct tier duration and localized prompts change with language',()=>{
  const race=circuit()
  const previous=isIcelandic()?'is':'en'
  try {
    for(const tier of [1,2,3]){
      race.miniTurboTier=tier
      race.miniTurbo=turboSeconds[tier]*.5
      assert.equal(driftStage(race,false),'boost')
      assert.equal(driftPercent(race),50)
    }
    for(const stage of ['hold','charging','steering','accelerate','recover','release','straighten','catch','banked','boost'] as const){
      setLanguage('is')
      const is=driftPrompt(stage,2)
      setLanguage('en')
      assert.notEqual(is,driftPrompt(stage,2))
    }
  } finally {setLanguage(previous)}
})

test('the HUD names a spin or a flip for the whole pose, and shows "Hitti!" to the attacker',()=>{
  const race=circuit()
  const {items}=race
  const state=items.player
  assert.equal(powerEffect(state,0,false),undefined)
  for(const [kind,notice] of [['spin','spin'],['flip','flip'],['bounce',undefined],['wobble',undefined]] as const){
    state.reaction={kind,pose:'spin',soft:true}
    state.react=.7
    assert.equal(reactionNotice(state),notice)
    // Motion on or off, assisted or not: the reaction is named in words.
    assert.equal(powerEffect(state,0,false),notice ? 'hit' : undefined)
  }
  // A tractor or the Surtur 900 hops and spins upright, so a flip reads as a spin.
  state.reaction={kind:'flip',pose:'hopSpin',soft:false}
  assert.equal(reactionNotice(state),'spin')
  state.reaction={kind:'flip',pose:'whirl',soft:false}
  assert.equal(reactionNotice(state),'spin')
  const original=isIcelandic()?'is':'en'
  try {
    setLanguage('is')
    assert.deepEqual([hitNotices.direct(),hitNotices.flip(),hitNotices.spin()],['Hitti!','Bylta!','Snerist!'])
    setLanguage('en')
    assert.deepEqual([hitNotices.direct(),hitNotices.flip(),hitNotices.spin()],['Direct hit!','Flipped!','Spun!'])
  } finally {setLanguage(original)}
  const hit={id:7,kind:'hit' as const,racer:1,owner:0,item:'tyre' as const,reaction:'spin' as const,distance:30,lateral:0,age:0}
  items.events.push({...hit,id:6,racer:0,owner:1},{...hit,kind:'block'})
  assert.equal(latestOwnHit(items),undefined)
  items.events.push(hit)
  assert.equal(latestOwnHit(items),hit)
  assert.equal(hitConfirmTime,1.5)
})

test('the dizzy stars and the hit confirmation hide with the HUD rules',()=>{
  const css=readFileSync(new URL('../src/hud-item.css',import.meta.url),'utf8')
  assert.match(css,/\.hud-hit-confirm\[hidden\], \.hud-dizzy\[hidden\] \{display:none\}/)
  // The stars only turn with Motion on and no reduced-motion preference.
  const turning=css.split('\n').filter(line=>line.includes('hud-dizzy') && line.includes('animation'))
  assert.equal(turning.length,1)
  const block=css.slice(css.lastIndexOf('@media (prefers-reduced-motion:no-preference)',css.indexOf(turning[0])),css.indexOf(turning[0]))
  assert.ok(block.length>0 && turning[0].includes('.with-motion'))
})
