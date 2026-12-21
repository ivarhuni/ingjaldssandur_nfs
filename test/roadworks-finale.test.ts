import assert from 'node:assert/strict'
import test from 'node:test'
import { drumFront, RoadworksFinale, stopAt, tapeAt } from '../src/roadworks-finale'
import { RoadworksPlay } from '../src/roadworks-play'

function run(finale:RoadworksFinale,input:(t:number)=>{throttle:number,kvitta?:boolean},advance?:(t:number)=>boolean) {
  const events:{kind:string,value?:number,t:number}[]=[]
  let t=0
  for(let i=0;i<60*40&&!finale.ended;i++) {
    finale.update(1/60,input(t))
    if(advance?.(t))finale.advance()
    for(const e of finale.events)events.push({...e,t})
    finale.events.length=0
    t+=1/60
  }
  return {events,t}
}

test('T14: the tape snaps when the drum reaches it and the roller stops beside the done-row',()=>{
  const f=new RoadworksFinale(6392)
  let snapAt=-1
  const {events}=run(f,()=>({throttle:1}))
  for(const e of events)if(e.kind==='snap')snapAt=e.t
  assert.ok(snapAt>0)
  assert.equal(events.filter(e=>e.kind==='snap').length,1)
  assert.equal(f.station,stopAt)
  assert.ok(tapeAt-drumFront<stopAt)
})

test('T14: horn presses are answered in row order, the sixth by all',()=>{
  const f=new RoadworksFinale(6392)
  let honks=0
  const {events}=run(f,()=>{
    const press=f.beat==='F2'&&f.beatTime>.5&&honks<6&&Math.round(f.beatTime*60)%30===0
    if(press)honks++
    return {throttle:1,kvitta:press}
  })
  assert.deepEqual(events.filter(e=>e.kind==='answer').map(e=>e.value),[0,1,2,3,4])
  assert.equal(events.filter(e=>e.kind==='all-answer').length,1)
})

test('T14: with no input the finisher still ends at about 25 s, and ends once when confirm is mashed',()=>{
  const idle=run(new RoadworksFinale(6392),()=>({throttle:0}))
  assert.ok(idle.t>20&&idle.t<32,idle.t.toFixed(1))
  assert.equal(idle.events.filter(e=>e.kind==='end').length,1)
  assert.equal(idle.events.filter(e=>e.kind==='answer').length,5,'the roll-call runs itself')
  const mashed=new RoadworksFinale(6392)
  const m=run(mashed,()=>({throttle:1}),()=>true)
  assert.equal(m.events.filter(e=>e.kind==='end').length,1)
  assert.ok(m.events.some(e=>e.kind==='snap'),'confirm cannot skip the tape')
  // The play hands ctx.end its done phase exactly once.
  const store=new Map<string,string>()
  const play=new RoadworksPlay(false,{getItem:k=>store.get(k)??null,setItem:(k,v)=>{store.set(k,v)}})
  let ends=0
  for(let i=0;i<30*700&&play.phase==='drive';i++) {
    play.update(1/30,{throttle:1,steer:0,press:i%10===0,held:true})
    play.advance()
    ends+=play.events.filter(e=>e.kind==='end').length
  }
  assert.equal(play.phase,'done')
  assert.equal(ends,1)
})
