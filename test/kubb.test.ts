import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { isIcelandic, setLanguage } from '../src/i18n'
import { Kubb, kubbReward, kubbTitle } from '../src/kubb'
import { baseline, hand, king, KubbMatch, kubbKey, kubbTeams, lanes, readKubb } from '../src/kubb-match'
import { flight, kubbSite } from '../src/kubb-world'
import { tidy } from '../src/meadow-tidy'
import { road624 } from '../src/road-624'
import type { Drive } from '../src/types'
import { VisitClock } from '../src/visit-clock'
import { miniDocument, shownText } from './mini-dom'

const idle:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
function storage(initial:string|null=null) {
  return {
    getItem:(key:string)=>{assert.equal(key,kubbKey);return initial},
    setItem:(key:string,value:string)=>{assert.equal(key,kubbKey);initial=value},
  }
}
test('begun anew is begun anew, also for whoever leaves in the introduction, and the best stays',()=>{
  const round=100*king+300, s=storage(JSON.stringify({round:2,score:2*round,best:3*round}))
  assert.equal(new KubbMatch(true,s).round,2)
  new KubbMatch(false,s)
  assert.deepEqual(readKubb(s),{round:0,score:0,best:3*round})
})
function playRound(m:KubbMatch,fps=60,misses=0) {
  m.advance()
  for(let i=0;i<fps && !m.ready;i++)m.update(1/fps,idle)
  assert.equal(m.phase,'drive')
  const order:number[]=[]
  let opponents=0
  for(let frame=0;frame<fps*50 && m.phase==='drive';frame++) {
    const press=m.ready && m.onTarget===(misses<=0)
    if(press) {
      if(misses>0)misses--
      order.push(m.lane)
      if(m.lane===king)assert.ok(!m.rivals.includes(true))
    }
    const aim=!m.shot
    m.update(1/fps,press?{...idle,item:true}:idle)
    if(aim && m.shot && !m.shot.home)opponents++
  }
  assert.equal(m.phase,'outro')
  return {order,opponents}
}

test('the tournament is winnable with a single button at different frame rates',()=>{
  for(const fps of [20,30,60,120]) {
    const s=storage()
    const m=new KubbMatch(false,s)
    for(let round=0;round<3;round++) {
      const {order,opponents}=playRound(m,fps)
      assert.equal(m.round,round)
      assert.equal(m.team.farm,['Hraun','Ástún','Sæból'][round])
      assert.equal(m.result,'win')
      assert.deepEqual(order,[0,1,2,3,king])
      assert.equal(opponents,4)
      assert.equal(readKubb(s).round,(round+1)%3)
      assert.equal(m.complete,round===2)
    }
    m.advance()
    assert.equal(m.phase,'done')
    assert.deepEqual(readKubb(s),{round:0,best:2250,score:0})
    assert.equal(new KubbMatch(false,s).best,2250)
  }
  assert.deepEqual(kubbTeams.map(t=>t.captain),['gauja','gummi','gudni'])
})

/** The whole cup as the field plays it, with the same hands on the keys all the time. */
function wholeCup(hands:(m:KubbMatch)=>Partial<Drive>,fps=30) {
  const m=new KubbMatch(false),clock=new VisitClock(3),dt=1/fps
  let seconds=0,misses=0,last:KubbMatch['shot']
  while(m.phase!=='done') {
    const drive={...idle,...hands(m)}
    if(clock.due(m.phase,dt,drive))m.advance()
    m.update(dt,drive)
    if(m.shot && m.shot!==last && m.shot.home && !m.shot.hit)misses++
    last=m.shot
    seconds+=dt
    assert.ok(seconds<900,'the cup ends')
  }
  return {m,seconds,misses}
}

test('a held pedal knocks in no beat: a second of looking after each throw, and no two gaps alike in a row',()=>{
  const m=new KubbMatch(false,undefined),lands:number[]=[]
  m.advance()
  for(let i=0;i<60*60&&m.phase==='drive';i++) {
    const flying=!!m.shot&&m.shot.age<m.shot.time
    m.update(1/60,{throttle:1,item:false})
    if(flying&&m.shot&&m.shot.age>=m.shot.time)lands.push(i/60)
  }
  const gaps=lands.slice(1).map((t,i)=>t-lands[i])
  assert.ok(gaps.length>=5&&Math.min(...gaps)>2.1,gaps.map(g=>g.toFixed(2)).join())
  for(const [i,gap] of gaps.slice(1).entries())assert.ok(Math.abs(gap-gaps[i])>.12,gaps.map(g=>g.toFixed(2)).join())
})
test('a held pedal alone wins the cup, and every throw of it hits',()=>{
  for(const fps of [20,60]) {
    const {m,seconds,misses}=wholeCup(()=>({throttle:1}),fps)
    assert.equal(misses,0)
    assert.equal(m.score,2250)
    assert.ok(seconds<195,seconds.toFixed(0)+' s')
  }
})

test('the cup is won with no key at all, and by a hand that always throws beside',()=>{
  assert.equal(wholeCup(()=>({})).misses,0)
  const wild=wholeCup(m=>({item:m.ready && !m.onTarget}))
  assert.ok(wild.misses>=6)
  assert.ok(wild.m.complete)
})

test('after two misses in a row the arc stands still until the block falls',()=>{
  const m=new KubbMatch(false)
  m.advance()
  const missed=()=>{while(!m.ready||m.onTarget)m.update(1/60,idle);m.update(1/60,{...idle,item:true});assert.equal(m.shot?.hit,false)}
  missed();missed()
  while(!m.ready)m.update(1/60,idle)
  for(let i=0;i<300;i++) {assert.equal(m.offset,0);m.update(1/60,idle)}
  m.update(1/60,{...idle,item:true})
  assert.equal(m.shot?.hit,true)
  while(!m.ready)m.update(1/60,idle)
  let swing=0
  for(let i=0;i<200;i++) {m.update(1/60,idle);swing=Math.max(swing,Math.abs(m.offset))}
  assert.ok(swing>.2)
})

test('the game chooses the leftmost block; a held key is one throw and not a press again',()=>{
  const m=new KubbMatch(false)
  m.advance()
  for(let i=0;i<5;i++)m.update(.04,{...idle,steer:-1})
  assert.equal(m.lane,0)
  m.update(.04,{...idle,throttle:1})
  assert.ok(m.shot)
  assert.deepEqual([m.shot.fromX,m.shot.fromZ],[hand.x,hand.z])
  while(m.shot)m.update(.04,{...idle,throttle:1})
  assert.equal(m.lane,1)
  for(let i=0;i<19;i++)m.update(.04,{...idle,throttle:1})
  assert.equal(m.shot,undefined,'never sooner than 0.8 s after the stick is back')
})

test('a key held through the opening film does not throw when it lands, and a second seat throws beside a held one',()=>{
  const m=new KubbMatch(false)
  m.rest()
  m.advance()
  for(let i=0;i<18;i++) {m.update(.04,{...idle,throttle:1},[true,false]);assert.equal(m.shot,undefined)}
  m.update(.04,{...idle,throttle:1},[true,true])
  assert.ok(m.shot)
})

test('three hundred throws of the neighbours never fell the king',()=>{
  const late=new KubbMatch(false)
  late.advance()
  late.brekka.fill(false)
  let n=0
  while(n<300) {
    late.rivals.fill(true)
    if(late.ready)late.update(1/30,{...idle,item:true})
    const before=late.shot
    late.update(1/30,idle)
    if(late.shot && late.shot!==before && !late.shot.home) {n++;assert.equal(late.shot.lane,king);assert.equal(late.shot.hit,false)}
    assert.equal(late.phase,'drive')
  }
})

test('a malformed or full save does not derail a match, and replay keeps a better trophy',()=>{
  for(const data of ['{','null','{"score":10000,"round":24,"best":1}','{"score":-50,"round":1}']) {
    assert.deepEqual(readKubb(storage(data)),{round:0,score:0,best:0})
  }
  const s=storage('{"round":1,"score":710,"best":2250}')
  s.setItem=()=>{throw Error('full')}
  const m=new KubbMatch(true,s)
  playRound(m,30)
  assert.equal(readKubb(s).round,2)
  playRound(m,30)
  assert.equal(m.score,2210)
  assert.equal(readKubb(s).best,2250)
})

test('the guide follows a gravity arc over the lawn by the hall',()=>{
  const m=new KubbMatch(false),surface=drivingSurface(road624)
  const site=kubbSite(road624)
  assert.ok(Math.hypot(site.x+710,site.z+755)<20)
  const y=(x:number,z:number)=>surface(site.x+x,site.z+z)
  m.advance()
  m.advance()
  const shot=m.shot!
  const point=(t:number)=>flight(new Vector3(),shot,t,y)
  const a=point(0),b=point(shot.time/2),c=point(shot.time)
  assert.ok(a.z>baseline)
  assert.ok(Math.abs(c.z+baseline)<1e-6)
  assert.equal(c.x,lanes[0])
  assert.ok(Math.abs(c.y-y(c.x,c.z)-.39)<1e-6)
  assert.ok(Math.abs((a.y-2*b.y+c.y)/(shot.time/2)**2+9.81)<1e-6)
})

test('the real field tips the timber, says each line once and pays out once, with W held all the time',t=>{
  const language=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(language))
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    const hud=miniDocument(t)
    let end=0,draws=0,rattles=0,early=false,playing=0
    const notes:number[]=[],words=new Set<string>()
    const ctx:FieldContext={
      root:new Group(),car:cars[0],track:road624,winter:false,light:'day',motion:false,tune:makeTune,ground:drivingSurface(road624),
      hud:hud as unknown as HTMLElement,
      draw(eye,aim) {
        const prize=ctx.root.getObjectByName('Trékórónan')!.visible
        assert.ok(eye.distanceTo(aim)>(prize?4:8))
        assert.ok(eye.y-ctx.ground(eye.x,eye.z)>(prize?1:2))
        draws++
      },
      townSound(kind){assert.equal(kind,'topple');rattles++},
      chime(hz){notes.push(hz)},
      hint:()=>'R2',
      end(summary,score) {assert.ok(summary.includes(kubbReward()));assert.equal(score,2250);end++},
    }
    const game=new Kubb(ctx,false)
    const shown=()=>shownText(hud)
    assert.ok(shown().includes(kubbTitle()))
    assert.ok(ctx.root.getObjectByName('Aron Máni') && ctx.root.getObjectByName('Jói'))
    assert.equal(ctx.root.getObjectsByProperty('name','Kubbur').length,8)
    for(let i=0;i<4000 && !end;i++) {
      game.update(.05,{...idle,throttle:1})
      if(end)break
      const texts=shown(),plate=texts.find(s=>s!==kubbTitle()&&s!=='R2')
      if(plate)words.add(plate)
      if(game.phase==='drive') {
        early||=texts.includes('R2')
        // The welcome is heard to its end, five seconds at the most, and then nobody speaks while they throw.
        playing+=.05
        if(playing>5.5)assert.ok(texts.every(s=>s===kubbTitle()||s==='R2'),texts.join('|'))
        if(game.match.shot && !game.match.shot.home)assert.ok(Math.abs(ctx.root.getObjectByName('Kóngur')!.rotation.x)<1e-9)
      }
      else playing=0
      if(game.phase==='outro')assert.equal(ctx.root.getObjectByName('Trékórónan')!.visible,game.match.round===2)
    }
    assert.equal(end,1)
    assert.ok(early,'the key is shown until the first throw')
    // The last word goes on over the leap, so the kit says it (closing.test.ts).
    assert.equal(words.size,3)
    assert.deepEqual(notes,[392,523.25,392,523.25,392,523.25])
    // Twelve of theirs, three kings, and what the neighbours knocked over.
    assert.ok(rattles>=15 && rattles<=27)
    const before=draws
    game.update(.05,idle)
    game.advance()
    assert.equal(draws,before)
    assert.equal(end,1)
    assert.equal(tidy.lawns.length,1)
    game.dispose()
    assert.deepEqual(tidy.lawns,[],'the grass grows back')
    assert.equal(hud.children.length,0)
  }
})
