import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { isIcelandic, setLanguage } from '../src/i18n'
import { Kubb, kubbReward, kubbTitle } from '../src/kubb'
import { baseline, king, KubbMatch, kubbKey, kubbTeams, lanes, readKubb } from '../src/kubb-match'
import { flight, kubbSite } from '../src/kubb-world'
import { road624 } from '../src/road-624'
import type { Drive } from '../src/types'

const idle:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
function storage(initial:string|null=null) {
  return {
    getItem:(key:string)=>{assert.equal(key,kubbKey);return initial},
    setItem:(key:string,value:string)=>{assert.equal(key,kubbKey);initial=value},
  }
}
function playRound(m:KubbMatch,fps=60,misses=0) {
  m.advance()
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

test('steering picks a standing block and either player can release a throw once',()=>{
  const m=new KubbMatch(false)
  m.advance()
  for(let i=0;i<5;i++)m.update(.04,{...idle,steer:-1})
  assert.equal(m.lane,lanes.length-1)
  m.update(.04,{...idle,throttle:1})
  assert.ok(m.shot && m.shot.x>1.6)
  for(let i=0;i<60;i++)m.update(.04,{...idle,throttle:1})
  assert.equal(m.shot,undefined,'holding the pedal does not throw twice')
  assert.equal(m.left,1)
  assert.deepEqual(m.rivals,[true,true,true,false])
  m.update(.04,{...idle,steer:-1})
  assert.equal(m.lane,2,'skip fallen neighbour')
  m.update(.04,{...idle,item:true})
  assert.ok(m.shot)
  for(let i=0;i<200;i++)m.update(.04,{...idle,item:true})
  assert.equal(m.ready,true)
  assert.equal(m.left,2)
  assert.equal(m.shot,undefined,'holding the helper input cannot throw on the next turn')
})

test('a rival win offers a rematch of that final, preserving the earlier farm wins',()=>{
  const s=storage()
  const first=new KubbMatch(false,s)
  playRound(first)
  playRound(first)
  const m=new KubbMatch(true,s)
  assert.equal(m.round,2)
  assert.equal(m.score,1500)
  playRound(m,60,2)
  assert.equal(m.result,'loss')
  assert.equal(m.complete,false)
  assert.equal(m.shot?.lane,king)
  assert.equal(m.shot?.home,false)
  assert.deepEqual(readKubb(s),{round:2,score:1500,best:0})
  playRound(m,30,1)
  assert.equal(m.result,'win')
  assert.equal(m.score,2240)
  assert.equal(m.complete,true)
  assert.equal(readKubb(s).best,2240)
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

class Stub extends EventTarget {
  dataset:Record<string,string>={}
  style={setProperty(){}}
  classList={toggle(){}}
  nodes=new Map<string,Stub>()
  removed=false
  textContent=''
  innerHTML=''
  querySelector(selector:string):Stub {
    if(!this.nodes.has(selector))this.nodes.set(selector,new Stub())
    return this.nodes.get(selector)!
  }
  setAttribute() {}
  remove(){this.removed=true}
}

test('the real field tips the timber, cues both languages and pays out once',t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'document')
  const language=isIcelandic()?'is':'en'
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'document',previous)
    else Reflect.deleteProperty(globalThis,'document')
    setLanguage(language)
  })
  for(const lang of ['is','en'] as const) {
    const panel=new Stub()
    setLanguage(lang)
    Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>panel,documentElement:{}}})
    let end=0,draws=0,hits=0
    const ctx:FieldContext={
      root:new Group(),car:cars[0],track:road624,winter:false,light:'day',motion:false,tune:makeTune,ground:drivingSurface(road624),
      hud:{appendChild:(node:Stub)=>assert.equal(node,panel)} as unknown as HTMLElement,
      draw(eye,aim) {
        const prize=ctx.root.getObjectByName('Trékórónan')!.visible
        assert.ok(eye.distanceTo(aim)>(prize?4:8))
        assert.ok(eye.y-ctx.ground(eye.x,eye.z)>(prize?1:2))
        draws++
      },
      trick(){hits++},
      hint:action=>action==='throttle'?'R2':'×',
      end(summary,score) {assert.ok(summary.includes(kubbReward()));assert.equal(score,2250);end++},
    }
    const game=new Kubb(ctx,false,()=>'A')
    assert.equal(panel.querySelector('h2').textContent,kubbTitle())
    assert.match(panel.querySelector('[data-message]').textContent,lang==='is'?/kubbana okkar fjóra/:/our four blocks/)
    assert.ok(ctx.root.getObjectByName('Aron Máni') && ctx.root.getObjectByName('Jói'))
    assert.equal(ctx.root.getObjectsByProperty('name','Kubbur').length,8)
    for(let round=0;round<3;round++) {
      panel.querySelector('button').dispatchEvent(new Event('click'))
      assert.equal(panel.querySelector('kbd').textContent,'R2 / ×')
      for(let frame=0;frame<600 && game.phase==='drive';frame++) {
        game.update(.08,{...idle,item:game.match.ready && game.match.onTarget})
      }
      assert.equal(game.phase,'outro')
      assert.ok(Math.abs(ctx.root.getObjectByName('Kóngur')!.rotation.x)>1.5)
      assert.equal(ctx.root.getObjectByName('Trékórónan')!.visible,round===2)
      assert.equal(game.match.round,round)
      assert.equal(end,0)
    }
    assert.ok(hits>=15)
    game.advance()
    game.advance()
    assert.equal(end,1)
    const before=draws
    game.update(.05,idle)
    assert.equal(draws,before)
    game.dispose()
    assert.ok(panel.removed)
  }
})
