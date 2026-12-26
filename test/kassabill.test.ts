import assert from 'node:assert/strict'
import test from 'node:test'
import { registerHooks } from 'node:module'
import { Group, Mesh, BufferGeometry, Vector3 } from 'three'
import { Course } from '../src/missions/kassabill/course'
import { Cart, bump, idle, plain } from '../src/missions/kassabill/cart'
import { Pace } from '../src/missions/kassabill/pace'
import { rivals } from '../src/missions/kassabill/art-kids'
import { Noise } from '../src/missions/kassabill/sound'
import { beside } from '../src/missions/kassabill/treats'
import type { FieldContext } from '../src/field'
import { height, landing } from '../src/missions/kassabill/straw'
import { firstBuild, inSlot, keepShed, parts, readShed, slots, traitsOf, type Build } from '../src/missions/kassabill/parts'

registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css')?{url:new URL(specifier,context.parentURL).href,shortCircuit:true}:next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css')?{format:'module',source:'',shortCircuit:true}:next(url,context),
})
const {Kassabill}=await import('../src/missions/kassabill/mission')

// A plain hill with the fall of the real one: the run has to work on any ground.
const hill=(x:number,z:number)=>40+Math.max(0,(z-1330)*.245)+2*Math.sin(x*.05)*Math.sin(z*.04)
const course=new Course(hill), wild=new Course(hill,'wild')
const drive=(build:Partial<Build>,steer:(t:number)=>number=()=>0,seconds=420,course0=course)=>{
const course=course0, cart=new Cart(course,traitsOf(build)), u={...idle(),go:1}, river=course.flight, fell:string[]=[]
cart.put(21,0)
let t=0
for(;cart.s<course.mark('finish')&&t<seconds;t+=1/60) {
  u.steer=steer(t)
  u.hold=!!cart.air
  cart.wind=cart.s>river.from-60&&cart.s<=river.from+1?5.5:0
  u.aloft=cart.carried()
  cart.update(1/60,u)
  if(cart.news.includes('gap'))fell.push(course.gapAt(cart.s)?.name??'')
  cart.news.length=0
  if(!Number.isFinite(cart.s+cart.d+cart.y+cart.v))throw Error('lost at '+t)
}
return {t,cart,fell}
}

test('the soap-box race knows its places in order', () => {
  const at=['top','pipe','brink','chute','runout','rollers','barn','turf','wash','lip1','shelf','turnin','lip4','valley','finish','end'].map(n=>course.mark(n))
  assert.deepEqual([...at].sort((a,b)=>a-b),at)
  assert.ok(course.length>2600)
  assert.deepEqual(course.gaps.map(g=>g.name),['road1','road2','road3','river'])
})
test('the wild way starts on the same tower, ends in the same haystack and never crosses the road by a jump', () => {
  const at=['top','pipe','brink','chute','runout','rollers','barn','turf','wash','lip1','lip4','valley','brook','finish','end'].map(n=>wild.mark(n))
  assert.deepEqual([...at].sort((a,b)=>a-b),at)
  for(const s of [0,20,40]) {const a=course.spot(s,0), b=wild.spot(s,0);assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1.5,'the tower moved at '+s)}
  const a=course.spot(course.mark('finish'),0), b=wild.spot(wild.mark('finish'),0)
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<1)
  assert.ok(!wild.gaps.some(g=>g.name.startsWith('road')))
  const {cart,fell,t}=drive(firstBuild,()=>0,420,wild)
  assert.ok(cart.s>=wild.mark('finish'));assert.deepEqual(fell,[]);assert.ok(t<330)
})
test('the anchor finds a post at every sharp bend, away from the leaps, and slings the cart round faster', () => {
  for(const c of [course,wild]) {
    const posts=c.hairpins()
    assert.ok(posts.length>=2)
    for(const p of posts) {
      assert.ok(!c.gapAt(p.at))
      const go=(swing:number)=>{const k=new Cart(c,plain);k.put(p.at-14,0,20);for(let i=0;i<70;i++)k.update(1/60,{...idle(),go:1,swing:swing*p.side,more:true});return k}
      const held=go(1), free=go(0)
      assert.ok(held.v>free.v+2)
      assert.ok(Math.sign(held.drift)===p.side&&Math.abs(held.d)<c.width(held.s))
    }
  }
})
test('the soap-box race finds the way back from a place in the valley', () => {
  for(const [s,d] of [[40,3],[600,-4],[1500,6],[2650,0]] as const) {
    const p=course.spot(s,d), n=course.near(p.x,p.z)!
    assert.ok(Math.abs(n.s-s)<1.6)
    assert.ok(Math.abs(n.d-d)<.4)
  }
})
test('the soap-box race brings a child who only holds W down the whole mountain, whatever was nailed on', () => {
  for(const slot of slots)for(const part of inSlot(slot)) {
    const {t,cart,fell}=drive({...firstBuild,[slot]:part.id})
    assert.ok(cart.s>=course.mark('finish'),part.id+' stopped at '+cart.s)
    assert.ok(t<330,part.id+' took '+t)
    assert.deepEqual(fell,[],part.id)
  }
})
test('the soap-box race keeps the cart between the banks when somebody pulls hard to one side', () => {
  const {cart}=drive(firstBuild,t=>Math.sin(t*.7)>0?1:-1)
  assert.ok(cart.s>=course.mark('finish'))
  for(const s of [300,900,1500]) {
    const c=new Cart(course,plain);c.put(s,0,16)
    for(let i=0;i<200;i++){c.update(1/60,{...idle(),steer:1,go:1});if(!course.gapAt(c.s))assert.ok(Math.abs(c.d)<course.edge(c.s)+.3)}
  }
})
test('the soap-box race gives every find something it is good at', () => {
  const base=traitsOf({})
  for(const p of parts) {
    const t=traitsOf({[p.slot]:p.id})
    const better=t.drag<base.drag||t.grip>base.grip||t.turn>base.turn||t.push>base.push||t.float>base.float||t.bounce>base.bounce||Object.values(t.roll).some((r,i)=>r<Object.values(base.roll)[i])
    assert.ok(better,p.id)
  }
})
test('the soap-box race bounces two carts apart and stops neither', () => {
  const a=new Cart(course,plain), b=new Cart(course,plain)
  a.put(200,0,12);b.put(200.4,.6,10)
  assert.ok(bump(a,b))
  assert.ok(b.d-a.d>.6)
  assert.ok(Math.min(a.v,b.v)>8)
})
test('the soap-box race remembers the car in the shed, and a broken note never stops the race', () => {
  let note:string|null=null
  const store={getItem:()=>note,setItem:(_:string,v:string)=>{note=v}}
  assert.deepEqual(readShed(store).build,firstBuild)
  keepShed({build:{...firstBuild,wheels:'churns'},paint:3,best:900,wins:2,marks:[[0,1,4,120,90],[1,0,2,10,10,40,60]],runs:3,way:'wild'},store)
  {const s=readShed(store);assert.deepEqual([s.build.wheels,s.paint,s.best,s.wins,s.marks.length,s.way],['churns',3,900,2,2,'wild'])}
  // Finger paint that nobody can read is left out, and the wild way stays shut before the first run.
  note='{"marks":[[0,1,4,120],[0,1,99,1,1],"x",[1,2,3,4,5]],"way":"wild","runs":0}'
  {const s=readShed(store);assert.deepEqual([s.marks,s.way],[[[1,2,3,4,5]],'heath'])}
  note='{"build":{"wheels":"rocket"},"paint":77,"wins":"x"}'
  {const s=readShed(store);assert.deepEqual([s.build,s.paint,s.wins],[firstBuild,5,0])}
  note='{{'
  assert.deepEqual(readShed(store).build,firstBuild)
})
test('the other children of the soap-box race stay behind him, and never come up to the lens', () => {
  for(const steer of [()=>0,(t:number)=>Math.sin(t*1.3)]) {
    const cart=new Cart(course,traitsOf(firstBuild)), pace=new Pace(course), river=course.flight
    const others=rivals.map((rival,i)=>({rival,i,cart:new Cart(course,rival.traits)}))
    cart.put(27.2,0,1.2);others.forEach((o,i)=>o.cart.put(20.6-i*1.5,(i%2?1:-1)*3.7,1.2))
    let least=99
    for(let t=0;t<300&&cart.s<course.mark('finish');t+=1/60) {
      cart.wind=cart.s>river.from-112&&cart.s<=river.from+1?5.5:0
      cart.update(1/60,{...idle(),go:1,steer:steer(t),hold:cart.air,aloft:cart.carried()});cart.news.length=0
      for(const {rival,cart:c,i} of others) {const u=pace.urge(rival.id,i,c,cart,t);u.aloft=c.carried();pace.keep(c,cart);c.update(1/60,u);c.news.length=0}
      const gap=cart.s-Math.max(...others.map(o=>o.cart.s))
      assert.ok(gap>6.4,'one came to '+gap+' m at '+cart.s)
      if(cart.s>60)least=Math.min(least,gap)
    }
    assert.ok(cart.s>=course.mark('finish'));assert.ok(least>10,'nearest below the tower: '+least)
    assert.ok(others.every(o=>cart.s-o.cart.s<120),'somebody was lost')
  }
})
test('the soap-box race sounds of wind and wood: the wind stays low and no bell rings on the road', () => {
  const heard:string[]=[];let wind=0
  const ctx={sceneCue:(name:string)=>{heard.push(name);return {move:({gain}:{gain:number})=>{wind=Math.max(wind,gain)},stop(){}}}} as unknown as FieldContext
  const noise=new Noise(ctx)
  for(let t=0;t<60;t+=1/30)noise.ride(1/30,10+t*.5,t%7>6,1,t<4?'planks':'gravel')
  assert.ok(wind<=.5&&wind>.2);assert.ok(!heard.includes('bell')&&!heard.some(n=>n.startsWith('kid')))
  // Nothing on the road sings: no tin, no creaking timber.
  assert.deepEqual([...new Set(heard)].sort(),['thunk','wind'])
  assert.ok(heard.length<140,heard.length+' knocks in a minute')
})
test('every blade of the haystack comes down to the ground it was thrown over', () => {
  for(const over of [.02,.5,2,5])for(const up of [0,3,12,20]) {
    const t=landing(over,up)
    assert.ok(t>0&&t<9);assert.ok(Math.abs(over+height(up,t))<.01);assert.ok(height(up,t*.5)+over>0)
  }
})
test('no kleina of the soap-box race is drawn between the lens and the car', () => {
  assert.equal(beside(2,5),0);assert.equal(beside(4.5,5),0);assert.equal(beside(6.1,5),1);assert.equal(beside(30,5),1)
})

test('the flag of the finish stays with the race until the heap is raked together again, so whoever goes home early leaves nothing behind', () => {
  const root=new Group(), heap=new Group(), flag=new Mesh(new BufferGeometry()), won:{pile?:{gone():Group}}[]=[], man=()=>({position:new Vector3(),visible:true})
  flag.name='Finish flag'
  root.add(heap,flag)
  const race={phase:'drive',crew:{aron:man(),afi:man()},built:{chunks:[flag],heap},course,model:{root:new Group()},blown:[{o:flag}],kit:{win:(w:typeof won[0])=>{won.push(w)}}}
  ;(Kassabill.prototype as unknown as {finish(this:unknown):void}).finish.call(race)
  assert.equal(won.length,1)
  assert.equal(flag.parent,root,'home before the third throw: it goes with the race')
  assert.ok(heap.visible)
  assert.equal(race.blown.length,1)
  const again=won[0].pile!.gone()
  assert.equal(flag.parent,again)
  assert.equal(heap.visible,false)
  assert.equal(race.blown.length,0)
})
