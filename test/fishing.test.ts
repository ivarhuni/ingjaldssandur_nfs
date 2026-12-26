import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Fight, nearest, type Hands } from '../src/fishing-fight'
import { Place, River } from '../src/fishing-river'
import { Fishing, fishingAt, fishingParts, saveKey, type FishingScene } from '../src/fishing'
import { atlasIds } from '../src/story-atlas'
import { ValleyJournal } from '../src/story-journal'
import { Ask, signs } from '../src/fishing-ask'
import { Line } from '../src/fishing-line'
import { lines } from '../src/fishing-words'
import type { FieldContext } from '../src/field'
import { missionKit } from '../src/mission-kit'
import { terrainFor } from '../src/terrain-height'
import { road624 } from '../src/road-624'
import { storyVoiceClips } from '../src/story-voices'
import { miniDocument } from './mini-dom'

// A river of the test's own: it winds, falls a little, and has banks.
const points=Array.from({length:1200},(_,i)=>({x:40*Math.sin(i/21)+300*Math.sin(i/160),y:Math.max(0,i-3)*.05,z:i*5.5}))
const bank=(x:number,z:number)=>{
  const u=Math.max(0,Math.min(points.length-1.001,z/5.5)), i=Math.floor(u), t=u-i, a=points[i], b=points[i+1]
  const slope=Math.hypot(b.x-a.x,b.z-a.z)/5.5, c=Math.abs(x-(a.x+(b.x-a.x)*t))/slope
  return a.y+(b.y-a.y)*t+Math.max(-1.5,(c-6)*.5)
}
const river=new River(points,bank)

test('a place looks out along the water with midstream ahead',()=>{
  for(const dir of [1,-1] as const) {
    const place=new Place(river,{id:'x',s:2500,dir,bank:1}), p=place.world(new T.Vector3(place.mid(10),0,10)), at=river.locate(p.x,p.z,2500)
    assert.ok(Math.abs(at.c)<.6,'midstream '+at.c)
    assert.ok(Math.abs(at.s-2500-dir*10)<.8,'along '+at.s)
    assert.equal(Math.sign(place.current),-dir)
    const left=place.world(new T.Vector3(3,0,0)), mid=place.world(new T.Vector3(0,0,0)), ahead=place.world(new T.Vector3(0,0,1)).sub(mid)
    // x is to the left of whoever looks out.
    assert.ok(new T.Vector3(0,1,0).cross(ahead).dot(left.sub(mid))>2.9)
  }
})

const land=(power:number,seconds:number,hands:(f:Fight)=>Hands)=>{
  const f=new Fight({power,seconds,leaps:power>.5?1:0,seed:77},9), seen=new Set<string>()
  let t=0
  for(;t<200&&!f.done;t+=1/60) {
    for(const e of f.update(1/60,hands(f)))seen.add(e)
    assert.ok(f.dist>=nearest-.2-1e-6&&f.dist<=17&&Math.abs(f.side)<=1&&f.tension>=0&&f.tension<1.2)
  }
  return {f,t,seen}
}
test('holding lands every fish, two hands land it sooner, and it comes in when nobody holds',()=>{
  for(const [power,seconds] of [[.3,11],[.34,11],[.8,30]]) {
    const plain=land(power,seconds,()=>({reel:true,steer:0})), two=land(power,seconds,()=>({reel:true,steer:0,help:true})), idle=land(power,seconds,()=>({reel:false,steer:0}))
    assert.ok(plain.f.done&&two.f.done&&idle.f.done,'landed '+power)
    assert.ok(plain.t<seconds*1.6,power+' took '+plain.t)
    assert.ok(two.t<plain.t,'together '+two.t+' alone '+plain.t)
    assert.ok(idle.t<seconds*3.5,'nobody took '+idle.t)
  }
})

test('the sign stands until he has done it, is back after six seconds of nothing, and after twenty the step does itself',()=>{
  const ask=new Ask(), wait=(seconds:number,reel=false)=>{for(let t=0;t<seconds;t+=.1)ask.update(.1,reel)}
  ask.begin()
  for(let t=0;t<signs.line-.2;t+=.1) {
    ask.update(.1,false)
    assert.ok(ask.sign&&!ask.told&&!ask.alone,'at '+t)
  }
  wait(1)
  assert.ok(ask.told,'the line once more')
  wait(signs.alone-signs.line)
  assert.ok(ask.alone)
  // Done once, it goes, and comes back when the hands have rested for a while.
  ask.begin()
  wait(.3,true)
  assert.ok(!ask.sign&&!ask.alone)
  wait(signs.again-.5)
  assert.equal(ask.sign,false)
  wait(1)
  assert.equal(ask.sign,true)
})

// The whole trip without a picture: what the lens, the people and the fish do is the same.
// Thirty pictures a second, so that the test is a quick one.
const frame=1/30
type Hold=(t:number,trip:Fishing)=>number
/** What stands in the picture. */
interface Seen { readonly crew:{at:{aron:T.Vector3,joi:T.Vector3}}, readonly float:{root:T.Object3D}, readonly here:{place:Place}, readonly river:River }
const trip=(hold:Hold,{resume=false,part,pair,until=600}:{resume?:boolean,part?:number,pair?:(t:number)=>readonly boolean[],until?:number}={})=>{
  const ground=terrainFor(road624), said:string[]=[], ends:string[]=[], order:FishingScene[]=[], lasted=new Map<string,number>(), keys:string[]=[]
  const last={eye:new T.Vector3(),aim:new T.Vector3(),on:false}, view=new T.PerspectiveCamera(46,16/9,.05,400)
  // How much of the picture he fills while the lens is beside him, and how far out to the side the two ends of the line come: 1 is the edge.
  const seen={bite:Infinity,tug:Infinity,beside:0,fish:0,aron:0,who:''}
  // How near the lens comes to a person and to the float, and where the sign stood.
  // How far the water that is drawn there lies from the float, up and down, place by place.
  const water:{id:string,low:number,high:number}[]=[]
  const close={person:Infinity,at:'',float:Infinity,by:''}, signed=new Set<string>(), spot=new T.Vector3(), one=new T.Vector3()
  // How many pips are full, one after the other, and how long he had been fought from the bank when he leapt.
  const pips:number[]=[], leaps:number[]=[]
  let t=0, draws=0, sudden=0, where='', stood=Infinity
  const ctx={root:new T.Group(),hud:document.createElement('div'),track:road624,light:'day',winter:false,ground:(x:number,z:number)=>ground.height(x,z),
    pedals:()=>pair?.(t),end(){},
    draw:(eye:T.Vector3,aim:T.Vector3,fov:number)=>{
      draws++
      assert.ok(Number.isFinite(eye.lengthSq()+aim.lengthSq()+fov),'lens at '+t)
      // From one place to the next he stands where he stood in the picture, and the old picture goes over into the new one.
      if(last.on&&!(game?.scene==='ready'&&order.at(-1)==='travel'||game?.scene==='fight'&&order.at(-1)==='tug'||game?.scene==='free'&&(game as unknown as {once:number,raise:number}).once===2&&(game as unknown as {raise:number}).raise===0||game?.scene==='fire'&&order.at(-1)==='free')&&eye.distanceTo(last.eye)>sudden) {
        sudden=eye.distanceTo(last.eye)
        where=game?.scene+' '+game?.age.toFixed(2)
      }
      last.on=true
      last.eye.copy(eye)
      last.aim.copy(aim)
      view.fov=fov
      view.position.copy(eye)
      view.lookAt(aim)
      view.updateMatrixWorld()
      view.updateProjectionMatrix()
    }} as unknown as FieldContext
  new T.Scene().add(ctx.root)
  const kit=missionKit(ctx), say=kit.say.bind(kit), step=kit.guide.step.bind(kit.guide)
  kit.say=(id,now)=>{said.push(id);say(id,now)}
  kit.win=win=>{ends.push(win.summary)}
  const written:{ends:number,place:string|null}[]=[]
  kit.won=()=>{written.push({ends:ends.length,place:typeof window==='undefined'?null:window.localStorage?.getItem(saveKey)??null})}
  kit.guide.step=(id,how)=>{if(keys.at(-1)!==id)keys.push(id);signed.add(`${game?.scene}${game?.age===0||game&&game.age<=frame*1.5?' at once':''}`);step(id,how)}
  let game:Fishing|undefined
  game=new Fishing(ctx,resume)
  if(part!==undefined)game.skipTo(part)
  const input={throttle:0,steer:0,brake:0,handbrake:false,boost:false,item:false,reset:false,clutch:0,shiftUp:false,shiftDown:false}
  for(;t<until&&!ends.length;t+=frame) {
    if(order.at(-1)!==game.scene)order.push(game.scene)
    const id=game.scene+(order.filter(s=>s===game!.scene).length)
    lasted.set(id,(lasted.get(id)??0)+frame)
    draws=0
    game.update(frame,{...input,throttle:hold(t,game)})
    assert.equal(draws,1,'one picture an update')
    const {crew:{at},float,here:{place},river:drawn}=game as unknown as Seen
    if(game.scene==='wait'&&order.at(-1)==='wait'&&lasted.get(id)!<frame*2.5) {
      const w={id:place.spot.id,low:Infinity,high:-Infinity}, {x,z}=float.root.position
      drawn.water(place.spot.s-20,place.spot.s+20,spot,()=>{
        place.local(spot)
        if(Math.hypot(spot.x-x,spot.z-z)>2.6)return
        w.low=Math.min(w.low,spot.y)
        w.high=Math.max(w.high,spot.y)
      })
      if(water.at(-1)?.id!==w.id)water.push(w)
    }
    const {scene,age}=game, {hooked,steps,fight}=game as unknown as {hooked?:{at:T.Vector3,long:number},steps:number,fight?:Fight}, out=(x:number,y:number,z:number)=>Math.abs(place.world(one.set(x,y,z)).project(view).x)
    if(pips.at(-1)!==steps)pips.push(steps)
    if(fight?.events.includes('leap'))leaps.push(scene==='fight'?age:-1)
    if(hooked&&(scene==='take'&&age<=frame*1.5||scene==='tug'&&age>1.2)) {
      const wide=hooked.long/(2*Math.tan(view.fov*Math.PI/360)*view.aspect*place.world(one.copy(hooked.at)).distanceTo(last.eye))
      if(scene==='take')seen.bite=Math.min(seen.bite,wide)
      else {
        seen.tug=Math.min(seen.tug,wide)
        seen.beside=Math.max(seen.beside,out(hooked.at.x,hooked.at.y,hooked.at.z))
      }
    }
    if(hooked&&scene==='fight'&&age>2.6) {
      const fish=out(hooked.at.x,hooked.at.y,hooked.at.z), he=out(at.aron.x,.7,at.aron.z)
      if(Math.max(fish,he)>Math.max(seen.fish,seen.aron))seen.who=scene+' '+age.toFixed(1)
      seen.fish=Math.max(seen.fish,fish)
      seen.aron=Math.max(seen.aron,he)
    }
    place.local(spot.copy(last.eye))
    if(spot.y>0) {
      for(const p of [at.aron,at.joi]) {
        const d=Math.hypot(spot.x-p.x,spot.z-p.z)
        if(d<close.person) {close.person=d;close.at=game.scene+' '+game.age.toFixed(2)}
      }
      // The float is drawn from the picture after this one on, when it is.
      const d=spot.distanceTo(one.copy(float.root.position))
      if(float.root.visible&&d<close.float) {close.float=d;close.by=game.scene+' '+game.age.toFixed(2)}
      if(game.scene!=='fire')stood=Math.min(stood,at.joi.y)
    }
  }
  game.update(frame,input)
  return {written,game,seen,pips,leaps,t,said,ends,order,lasted,sudden,where,keys,close,water,signed,stood,stop:()=>game!.dispose()}
}
const all:FishingScene[]=['ready','load','cast','wait','under','take','tug','fight','net','pail','travel','ready','load','cast','wait','under','take','tug','fight','net','pail','travel','ready','load','cast','wait','under','take','tug','fight','net','free','fire']
const spoken=(id:string)=>!!storyVoiceClips[id]
const tell=(r:ReturnType<typeof trip>)=>[...r.lasted].map(([k,v])=>k+' '+v.toFixed(1)).join(', ')

test('the worm hangs on a line that is still, and a line that comes tight sings for a moment',()=>{
  const float=new T.Vector3(0,0,8), worm=new T.Vector3(0,-1,8.06), line=new Line(), shake=()=>line.mesh.material.uniforms.shake.value as number
  for(let i=0;i<3;i++) {line.reset(float,worm);line.update(0,float,worm,0)}
  assert.equal(shake(),0)
  const far=new T.Vector3(0,0,11.1)
  line.length=6
  for(let i=0;i<30;i++)line.update(1/30,float,far,0)
  assert.equal(line.taut,0)
  line.length=3
  line.update(1/30,float,far,0)
  assert.ok(shake()>.02,'sings '+shake())
  for(let i=0;i<60;i++)line.update(1/30,float,far,0)
  assert.ok(shake()<.001,'still sings '+shake())
})

test('holding W from the first second to the last is the whole trip',t=>{
  miniDocument(t)
  const r=trip(()=>1)
  t.diagnostic(r.t.toFixed(1)+' s: '+tell(r)+'; fastest lens '+(r.sudden/frame).toFixed(1)+' m/s in '+r.where)
  t.diagnostic(`nearest to a person ${r.close.person.toFixed(2)} m in ${r.close.at}, to the float ${r.close.float.toFixed(2)} m in ${r.close.by}; the sign in ${[...r.signed].join(', ')}`)
  assert.deepEqual(r.order,['film',...all])
  assert.equal(r.ends.length,1)
  // With the page before it and the feast after it that is three minutes.
  assert.ok(r.t>=160&&r.t<=190,'took '+r.t)
  assert.ok((r.lasted.get('film1')??0)<=7)
  // A pip for every fish that is in the pail, or has swum off.
  assert.deepEqual(r.pips,[0,1,2,3])
  // The salmon is up there for a quarter of a minute, and leaps once, where one sees it.
  assert.ok(Math.abs((r.lasted.get('fight3')??0)-15)<=1.5,'fight '+r.lasted.get('fight3'))
  assert.ok(r.leaps.length===1&&r.leaps[0]>=1.5,'leaps '+r.leaps)
  assert.ok((r.lasted.get('wait1')??0)>=6)
  // The key stands there from the first moment of each place, also under a finger that is down already.
  assert.ok(r.signed.has('ready at once'),[...r.signed].join())
  // Nobody and nothing fills the glass, and afi stays on the stone.
  assert.ok(r.close.person>=2.5,`${r.close.person} m in ${r.close.at}`)
  assert.ok(r.close.float>=2,`float ${r.close.float} m in ${r.close.by}`)
  assert.ok(r.stood>.2,'afi stands on the stone: '+r.stood)
  // One sees him bite and pull: large while the lens is with him, and from the bank both ends of the line.
  const {bite,tug,beside,fish,aron,who}=r.seen
  t.diagnostic(`he fills ${bite.toFixed(2)} of the picture as he bites, ${tug.toFixed(2)} on the line, ${beside.toFixed(2)} out; from the bank the fish ${fish.toFixed(2)}, Aron ${aron.toFixed(2)} out in ${who}`)
  assert.ok(bite>=.33,'bite '+bite)
  assert.ok(tug>=.2&&beside<.5,`beside him ${tug} ${beside}`)
  assert.ok(fish<.95&&aron<.95,`fish ${fish} aron ${aron} in ${who}`)
  // The float lies on the water that one sees, not under it and not over it.
  t.diagnostic('drawn water by the float: '+r.water.map(w=>`${w.id} ${w.low.toFixed(2)} to ${w.high.toFixed(2)}`).join(', '))
  assert.equal(r.water.length,3)
  for(const w of r.water)assert.ok(w.low>-.09&&w.high<.05,`${w.id} ${w.low} to ${w.high}`)
  // It travels; it never jumps.
  assert.ok(r.sudden/frame<18,'lens '+r.sudden+' in '+r.where)
  // Why they are here, what becomes of the salmon, and what came of it.
  // Only what somebody has spoken: no line stands there without a voice.
  assert.deepEqual(r.said,['fishing-start','fishing-salmon','fishing-pan'].filter(spoken))
  assert.equal(r.game.play.index,fishingParts)
  r.stop()
})
test('a hand that never presses gets there too, and either of two seats does the work',t=>{
  miniDocument(t)
  const nobody=trip(()=>0,{part:4})
  t.diagnostic('nobody: '+nobody.t.toFixed(1)+' s: '+tell(nobody))
  assert.equal(nobody.ends.length,1)
  assert.deepEqual(nobody.order,all.slice(-nobody.order.length))
  // The line of the step comes once more after twelve seconds of nothing.
  assert.deepEqual(nobody.said,['fishing-salmon','fishing-salmon','fishing-pan'].filter(spoken))
  nobody.stop()
  const helper=trip(()=>0,{part:4,pair:()=>[false,true]}), both=trip(()=>1,{part:4,pair:()=>[true,true]})
  t.diagnostic(`helper ${helper.t.toFixed(1)}, both ${both.t.toFixed(1)}`)
  assert.equal(helper.ends.length,1)
  assert.ok(both.t<helper.t&&helper.t<nobody.t)
  helper.stop()
  both.stop()
})
test('every part can be reached and ends, and whoever comes back begins where he was',t=>{
  miniDocument(t)
  const from:FishingScene[]=['ready','wait','net','ready','ready']
  for(let part=0;part<=fishingParts;part++) {
    // What comes after them the whole trip above has shown.
    const r=trip(()=>1,{part,until:.5})
    assert.equal(r.order[0],from[part],'part '+part)
    assert.equal(r.game.play.index,Math.min(3,part))
    r.stop()
  }
  const kept=new Map<string,string>(), localStorage={getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>{kept.set(k,v)},removeItem:(k:string)=>{kept.delete(k)}}
  const old=Object.getOwnPropertyDescriptor(globalThis,'window')
  Object.defineProperty(globalThis,'window',{configurable:true,value:{localStorage}})
  t.after(()=>{if(old)Object.defineProperty(globalThis,'window',old);else delete (globalThis as {window?:unknown}).window})
  const half=trip(()=>1,{part:3,until:3})
  const stage=Number(kept.get(saveKey))
  assert.equal(stage,3)
  half.stop()
  const back=trip(()=>1,{resume:true,until:3})
  assert.equal(back.order[0],from[stage])
  assert.equal(back.game.play.index,3)
  back.stop()
  const last=trip(()=>1,{part:4})
  assert.equal(last.ends.length,1)
  assert.equal(kept.has(saveKey),false,'a trip that is over begins anew')
  // Whoever leaves while the trout are in the pan has the trip: the win is written first, and then the place is cleared.
  assert.deepEqual(last.written.map(w=>[w.ends,w.place!==null]),[[0,true]])
  last.stop()
})

test('three lines at the most, short ones, in both languages',()=>{
  const said=Object.entries(lines)
  assert.ok(said.length<=3)
  for(const [id,l] of said) {
    assert.ok(id.startsWith('fishing-'))
    assert.ok((l.secs??9)<=3,id)
    for(const text of [l.is,l.en])assert.ok(text.split(/\s+/).length<=8,text)
  }
})

test('what lies in the old key is a scene, gives no stamp and takes none',t=>{
  miniDocument(t)
  const stamp='{"last":"fishing","records":{"fishing":3}}'
  for(const [place,scene] of [[1,'wait'],[2,'net'],[3,'ready'],[4,'ready']] as const)for(const had of [false,true]) {
    const kept=new Map([['sandur.wildlife.v1.fishing',String(place)],...had?[['sandur.story.valley.v1',stamp] as const]:[]])
    const store={getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>{kept.set(k,v)},removeItem:(k:string)=>{kept.delete(k)}}
    const valley=new ValleyJournal(atlasIds,()=>store)
    assert.equal(fishingAt(store),place)
    assert.equal(valley.stamps(0).includes('fishing'),had,place+' and a stamp from before')
    const r=trip(()=>1,{part:fishingAt(store),until:.5})
    assert.equal(r.order[0],scene,'it opens at scene '+place)
    r.stop()
  }
  // Nobody reads it for anything else.
  assert.equal(saveKey,'sandur.wildlife.v1.fishing')
})
