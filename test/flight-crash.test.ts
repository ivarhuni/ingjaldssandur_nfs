import assert from 'node:assert/strict'
import test from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { corners, HeavyBody, Trail } from '../src/flight-crash-body'
import { Hold, holdSeconds, tapSeconds } from '../src/flight-crash-hold'
import { asks, choose, crashIds, emptyBook, keepBook, readBook, seen, stickers, wayIds, type CrashBook, type Place } from '../src/flight-crash-plan'
import { Arc } from '../src/flight-crash-ways'

const over=(z:number,height=30,y=50):Place=>({x:0,y,z,height,speed:35,pitch:0})
const dice=(seed=1)=>()=>{seed=(seed*16807)%2147483647;return seed/2147483647}

test('only a long press crashes, and letting go gives everything back', () => {
  const hold=new Hold(), dt=1/60, events:string[]=[]
  const press=(seconds:number,down=true)=>{for(let t=0;t<seconds;t+=dt){const e=hold.step(dt,down);if(e)events.push(e)}}
  press(.2,false);press(tapSeconds*.6);press(.5,false)
  assert.deepEqual(events,['press','tap'])
  events.length=0
  press(holdSeconds*.8);press(1,false)
  assert.deepEqual(events,['press','alarm','sigh'])
  assert.equal(hold.full,0)
  events.length=0
  press(holdSeconds*4)
  assert.deepEqual(events,['press','alarm','crash'],'it goes off once, however long it is held')
  events.length=0
  press(.1,false);press(holdSeconds+.1)
  assert.equal(events.at(-1),'crash')
})
test('a key that was already down when the mission began does nothing', () => {
  const hold=new Hold()
  for(let i=0;i<300;i++)assert.equal(hold.step(1/60,true),undefined)
})
test('five crashes and four ways out are all seen in five goes, the terns never, and nothing comes twice in a row', () => {
  for(let seed=1;seed<40;seed++) {
    const roll=dice(seed*7919)
    let book:CrashBook=emptyBook
    const place=over(seed%2?-1000:-2600,seed*3)
    for(let n=0;n<30;n++) {
      const {crash,way}=choose(place,book,roll)
      if(book.last){assert.notEqual(crash,book.last[0]);assert.notEqual(way,book.last[1])}
      book=seen(book,crash,way)
      assert.notEqual(way,'birds')
      if(n===4)assert.equal(stickers(book),9)
    }
  }
})
test('the place has its say when the family has seen them all as often', () => {
  assert.ok(asks('sea',over(-2600))>asks('sea',over(0)))
  assert.equal(choose(over(-2600,20),emptyBook,()=>0).crash,'sea')
  assert.equal(choose(over(0,12),emptyBook,()=>0).crash,'barn')
  assert.equal(choose({...over(0,30),y:180},emptyBook,()=>0).crash,'snow')
})
test('the book of stickers survives a round trip and shrugs at rubbish', () => {
  const box=new Map<string,string>(), store={getItem:(k:string)=>box.get(k)??null,setItem:(k:string,v:string)=>{box.set(k,v)}}
  assert.deepEqual(readBook(store),emptyBook)
  const book=seen(seen(emptyBook,'hay','birds'),'sea','chutes')
  keepBook(book,store)
  assert.deepEqual(readBook(store),book)
  box.set('sandur.crash.v1','{"crashes":{"hay":"many","moon":4},"last":["moon","birds"]}')
  assert.deepEqual(readBook(store),emptyBook)
  box.set('sandur.crash.v1','{{')
  assert.deepEqual(readBook(store),emptyBook)
  assert.equal(crashIds.length+wayIds.length,10)
})
test('a sliding body comes to rest on a slope of any kind without sinking in or flying off', () => {
  for(const slope of [0,.12,-.08]) {
    const ground=(x:number,z:number)=>slope*z+.05*Math.sin(x), half={x:.8,y:.8,z:4}
    const body=new HeavyBody(corners(half,.5),half,{stiff:190,damp:9,air:.045,calm:1.3}), trail=new Trail()
    body.p.set(0,ground(0,0)+1.4,0);body.v.set(0,-3,-30)
    for(let i=0;i<240*12;i++){body.step(ground);if(i%4===0)trail.add(body.p,body.q)}
    const high=body.p.y-ground(body.p.x,body.p.z)
    assert.ok(high>.3&&high<1.6,`slope ${slope}: ${high}`)
    assert.ok(body.v.length()<.6,`slope ${slope} still goes at ${body.v.length()}`)
    const p=new Vector3(), q=new Quaternion()
    trail.at(1.005,p,q)
    assert.ok(p.z<-20&&Math.abs(q.length()-1)<1e-6)
  }
})
test('every way through the air begins in the seat, stays over the ground and ends at the spot', () => {
  const ground=(x:number,z:number)=>8*Math.sin(x*.03)+6*Math.cos(z*.04)
  for(const seconds of [4.6,6,9.8,13.6])for(const far of [20,90,190]) {
    const from=new Vector3(0,ground(0,0)+22,0), arc=new Arc({from,velocity:new Vector3(30,-4,0),to:{x:far,z:14,yaw:1},seconds},ground,.7), p=new Vector3(), last=new Vector3()
    assert.ok(arc.at(0,p).distanceTo(from)<1e-6)
    last.copy(p)
    for(let t=1/60;t<=seconds;t+=1/60) {
      arc.at(t,p)
      assert.ok(p.y>=ground(p.x,p.z)+.69,`under the ground at ${t}`)
      assert.ok(p.distanceTo(last)<1.4,`a leap of ${p.distanceTo(last)} at ${t} of ${seconds}, ${far} m`)
      last.copy(p)
    }
    assert.ok(Math.hypot(p.x-far,p.z-14)<.2)
  }
})
