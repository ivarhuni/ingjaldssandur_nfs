import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { lensFov } from '../src/arena-seats'
import { drivingSurface } from '../src/field-session'
import { feast, men as windMen, stop as hall } from '../src/missions/vindkarlinn/play'
import { FarmKit } from '../src/farm-kit'
import { parcels } from '../src/farm-parcels'
import type { FieldContext } from '../src/field'
import { MissionCut } from '../src/mission-cut'
import { kitHouse } from '../src/mission-house'
import type { KitHouse } from '../src/mission-kit'
import type { LensTheatre } from '../src/mission-lens'
import { Clearing } from '../src/party/clearing'
import { flavours, special, type Flavour, type Win } from '../src/party/flavours'
import { heaps, type OwnHeap } from '../src/party/heap'
import { above, under, ways } from '../src/party/lens'
import { muddy, Party } from '../src/party/party'
import { edge, empty, Photo } from '../src/party/photo'
import { Play, tick, times, type PartyEvent, type Who } from '../src/party/play'
import { apart, resting, Tumbler } from '../src/party/poses'
import { PartySound } from '../src/party/sound'
import { print } from '../src/party/photo'
import { turnOf } from '../src/party/party'
import { callers, countId, counts, spoken } from '../src/party/words'
import { storyVoiceClips } from '../src/story-voices'
import { road624 } from '../src/road-624'
import { card as dilkar } from '../src/missions/dilkar/card'
import { card as jolakafbatur } from '../src/missions/jolakafbatur/card'
import { card as kassabill } from '../src/missions/kassabill/card'
import { card as lopapeysan } from '../src/missions/lopapeysan/card'
import { card as vindkarlinn } from '../src/missions/vindkarlinn/card'
import { storyFloor } from '../src/story-floor'
import { storyRoute } from '../src/story-play'
import { terrainFor } from '../src/terrain-height'

Object.assign(globalThis,{Path2D:class {addPath() {}}})
const shade=()=>({addColorStop() {}})
const brush=new Proxy({createLinearGradient:shade,createRadialGradient:shade,createConicGradient:shade} as object,{get:(o,k)=>Reflect.get(o,k)??(()=>{})})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>brush})}})

// ---------- the rules ----------
/** Plays it to its page. keys: who presses at this moment. */
function run(pair:boolean,seed:number,keys:(t:number,play:Play)=>readonly Who[]) {
  const play=new Play(pair,seed), told:(PartyEvent&{at:number})[]=[]
  while(!play.done&&play.time<90) {
    for(const who of keys(play.time,play))play.press(who)
    play.step()
    for(const e of play.events.splice(0))told.push({...e,at:play.time})
  }
  assert.ok(play.done,'it comes to its page')
  return {play,told,of:(kind:PartyEvent['kind'])=>told.filter(e=>e.kind===kind)}
}
const every=(secs:number,...who:Who[])=>(t:number)=>t%secs<tick?who:[]

test('whoever does nothing at all is thrown three times all the same, lower, and lands',()=>{
  const {of}=run(false,1,()=>[]), pressed=run(false,1,every(.5,0))
  assert.deepEqual(of('count').map(e=>(e as {n:number}).n),[0,1,2])
  assert.equal(of('flump').length,2)
  assert.equal(of('trick').length,0)
  const power=(r:typeof pressed)=>r.of('throw').map(e=>(e as {power:number}).power)
  assert.ok(power({of} as typeof pressed).every((p,i)=>p<power(pressed)[i]),'a press throws higher')
})
test('every press in the air is another thing, and there is no press that does nothing for good',()=>{
  for(const seed of [1,2,3,8,15]) {
    const {of}=run(false,seed,every(1.1,0)), done=of('trick') as {who:Who,trick:string}[]
    assert.ok(done.length>=8,'tricks: '+done.length)
    for(const who of [0,1])done.filter(e=>e.who===who).reduce((a,b)=>{assert.notEqual(a.trick,b.trick,'never the same twice running');return b})
  }
})
test('two who press together go up side by side and clap their hands together, one alone gets a see-saw, and nobody has to wait for anybody',()=>{
  const both=run(true,4,every(1.3,0,1))
  assert.ok(both.of('five').length>=1)
  const alone=run(true,4,every(1.3,0)), thrown=alone.of('throw') as (PartyEvent&{who:Who,n:number,at:number})[]
  assert.equal(thrown.filter(e=>e.who===1).length,3,'the one who does nothing is thrown as well')
  assert.ok(Math.abs(thrown[0].at-thrown[1].at)>.5,'one after the other')
  assert.equal(run(true,4,()=>[]).of('flump').length,2)
})
test('the same number and the same presses are the same play to the last hair',()=>{
  const one=run(false,9,every(.9,0)), two=run(false,9,every(.9,0))
  assert.deepEqual(one.told,two.told)
  assert.notDeepEqual(one.told,run(false,14,every(.9,0)).told)
})
test('the lens lies in the blanket only while both of them are over it',()=>{
  let seen=0
  run(false,1,(_t,play)=>{
    if(under(play)>=0) {seen++;for(const m of play.men)assert.ok(m.state==='air'&&m.thrown===1&&m.y>.8,'nobody lands on it: '+m.y)}
    return []
  })
  assert.ok(seen>60)
  run(true,1,(t,play)=>{const [a,b]=play.men;if(a.state==='in'||b.state==='in')assert.ok(under(play)<0);return every(1.3,0)(t)})
})
test('there is another way for the lens up there than the last time',()=>assert.ok(ways.length>=3))

// ---------- the photograph ----------
test('a picture on which nothing was drawn is no photograph, the darkest night with two faces in it is one',()=>{
  const points=(paint:(i:number)=>readonly [number,number,number])=>Uint8ClampedArray.from({length:4*2400},(_,i)=>i%4===3?255:paint(i>>2)[i%4])
  assert.ok(empty(points(()=>[0,0,0])))
  assert.ok(empty(points(()=>[255,255,255])))
  assert.ok(empty(new Uint8ClampedArray(4*2400)),'not even cleared')
  assert.ok(!empty(points(i=>i%97?[3,5,11]:[120,90,70])))
  assert.ok(!empty(points(i=>[90+i%60,120,150])))
})

// ---------- the whole show, on real ground, without a picture ----------
const machine=()=>{const g=new T.Group();g.add(new T.Mesh(new T.BoxGeometry(2,2,4)));return g}
/** One valley for all of them: to lay it takes twenty seconds. */
const nowhere={id:'none',lat:0,lon:0,width:6,length:900,at:(d:number)=>({position:{x:4000,y:0,z:d},right:{x:1,y:0,z:0},forward:new T.Vector3(0,0,1)})}
function party(flavour:Flavour,aspect=1.6,pair=false,where={x:0,z:0,yaw:0},ground:(x:number,z:number)=>number=()=>2,twin?:T.Object3D,more:Partial<Win>={},sky:{light:string,winter:boolean,lens?:()=>T.PerspectiveCamera}={light:'day',winter:false},house:Partial<KitHouse>={}) {
  const root=new T.Group(), ctx={root,ground,...sky,track:where.x?road624:nowhere} as unknown as FieldContext
  if(twin)root.add(twin)
  const theatre={shelf:new T.Group(),camera:new T.PerspectiveCamera(50,aspect)} as unknown as LensTheatre
  const show=new Party(ctx,{id:'test',pair,...house} as unknown as KitHouse,flavour,theatre,{asked:{eye:new T.Vector3(0,3,-9),aim:new T.Vector3()}} as unknown as MissionCut)
  let cards=0
  show.start({summary:'',at:where,...more},undefined,()=>cards++)
  const asked={eye:new T.Vector3(where.x,ground(where.x,where.z)+3,where.z-9),aim:new T.Vector3(where.x,ground(where.x,where.z),where.z),fov:50}
  return {root,show,theatre,view:()=>show.view(asked,1/60),cards:()=>cards}
}
/** What a mission really has: the kind on its card, and what is its own. */
const cards=[dilkar,jolakafbatur,kassabill,lopapeysan,vindkarlinn], kindOf=(id:string)=>cards.find(c=>c.id===id)?.group??(id==='shepherd'?'sky':'farm')
const kinds:[string,Flavour][]=[...Object.entries(flavours).filter(([,f])=>!f.cocoa),...Object.entries(special).map(([id,own]):[string,Flavour]=>[id,{...flavours[kindOf(id)],...own}])]
for(const [name,flavour] of kinds)test(name+': from the leap to the page, and once more, without a hole in it',()=>{
  const card=cards.find(c=>c.id===name), {show,view,cards:told,root}=party(flavour,1.6,false,undefined,undefined,undefined,{},{light:card?.light??'day',winter:!!card?.winter})
  for(const round of [1,2]) {
    let up=0
    for(let i=0;i<30*45&&!show.done;i++) {
      show.frame(1/30,{aron:i%25<3})
      const {eye,aim,fov}=view()
      for(const v of [...eye,...aim,fov])assert.ok(Number.isFinite(v),'a number, at second '+(i/30).toFixed(1))
      assert.ok(eye.y>2.3,'the lens is over the ground')
      const man=root.getObjectByName('Aron Máni')!.getWorldPosition(new T.Vector3())
      assert.ok(man.y>-1&&Number.isFinite(man.x),'and so is he: '+man.y)
      up=Math.max(up,man.y)
    }
    assert.ok(show.done)
    assert.equal(told(),round)
    assert.ok(up>150*.95,'high: '+up)
    if(round===1)assert.ok(show.again())
  }
  root.traverse(o=>{if(o instanceof T.Mesh) {const p=o.geometry.attributes.position;for(let i=0;p&&i<p.count;i+=7)assert.ok(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)),o.name)}})
  show.dispose()
})
test('every heap that a mission asks for is there, snowmen belong to snow, and nobody is thrown on the quiet evening',()=>{
  for(const [name,f] of kinds) {
    assert.ok(heaps[f.heap],name)
    if(name!=='winter'&&name!=='jolakafbatur')assert.ok(!f.guests.includes('snowman'),name)
  }
  assert.ok(!party({...flavours.surprise,cocoa:true}).show.throws)
})
test('it can be skipped after two seconds and not before, and the page is whole then too',()=>{
  const {show,view,cards}=party(flavours.road)
  for(let i=0;i<100;i++) {show.frame(1/60,{});view()}
  assert.ok(!show.skippable)
  for(let i=0;i<60*8;i++) {show.frame(1/60,{});view()}
  assert.ok(show.skippable)
  show.skip()
  for(let i=0;i<20;i++) {show.frame(1/60,{});view()}
  assert.equal(cards(),1)
  assert.ok(times.wait>0)
})
/** What a renderer has to know to take a photograph, and nothing else. */
const canvas=(wide:number,high:number)=>({domElement:{width:wide,height:high},getDrawingBufferSize:(v:T.Vector2)=>v.set(wide,high),copyFramebufferToTexture() {}}) as unknown as T.WebGLRenderer
type Inside={wantsPhoto:boolean,photo:{crop:T.Vector4},faces:T.Vector3[],stage:T.Object3D,guestIs:string,guestAt:{at:T.Vector3},mud:{value:number},risen:boolean[],signs:{show(key?:string):void,showing:boolean}[]}
/** Where both faces are on the paper, 0 to 1 both ways. */
function faces(show:Party,{eye,aim,fov}:{eye:T.Vector3,aim:T.Vector3,fov:number},aspect:number) {
  const {photo:{crop},faces,stage}=show as unknown as Inside, lens=new T.PerspectiveCamera(lensFov(fov,aspect),aspect)
  lens.position.copy(eye);lens.lookAt(aim);lens.updateMatrixWorld()
  return faces.map(f=>{const p=stage.localToWorld(f.clone()).project(lens);return {x:(p.x/2+.5-crop.x)/crop.z,y:(p.y/2+.5-crop.y)/crop.w,front:p.z<1}})
}
test('whoever skips gets a picture with both of them on it, and nobody is left hanging in the air',()=>{
  for(const [aspect,after,flavour] of [[1.6,180,flavours.road],[16/9,60*14,flavours.race],[1.25,60*17.5,flavours.sea],[1.6,60*19,flavours.farm]] as const) {
    const {show,view}=party(flavour,aspect), inside=show as unknown as Inside
    for(let i=0;i<after;i++) {show.frame(1/60,{});view();inside.wantsPhoto=false}
    assert.ok(show.skippable)
    show.skip()
    let taken=false
    for(let i=0;i<40&&!taken;i++) {
      show.frame(1/60,{})
      const now=view()
      taken=inside.wantsPhoto
      show.shot(canvas(1200*aspect,1200))
      if(!taken)continue
      assert.ok(i<4,'at once')
      for(const {x,y,front} of faces(show,now,aspect))assert.ok(front&&x>.1&&x<.9&&y>.3&&y<.9,'a face at '+x.toFixed(2)+' '+y.toFixed(2)+' after '+after)
      // Up out of the heap, and somebody else in the wool.
      assert.ok(inside.risen.every(Boolean))
      assert.equal(inside.guestIs,'caught')
      assert.ok(inside.guestAt.at.y<1.2)
    }
    assert.ok(taken||after>60*16,'a photograph is asked for after '+after)
    show.dispose()
  }
})
test('on an upright or a square screen too whoever skips has both faces on the photograph',()=>{
  for(const flavour of [flavours.race,flavours.farm,{...flavours.farm,...special.vindkarlinn}])for(const aspect of [390/844,1,1.25]) {
    const {show,view}=party(flavour,aspect), inside=show as unknown as Inside
    for(let i=0;i<150;i++) {show.frame(1/60,{});view()}
    show.skip()
    let taken=false
    for(let i=0;i<10&&!taken;i++) {
      show.frame(1/60,{})
      const now=view()
      taken=inside.wantsPhoto
      show.shot(canvas(1200*aspect,1200))
      if(taken)for(const {x,y,front} of faces(show,now,aspect))assert.ok(front&&x>.12&&x<.88&&y>.3&&y<.85,flavour.heap+' '+aspect.toFixed(2)+': a face at '+x.toFixed(2)+' '+y.toFixed(2))
    }
    assert.ok(taken)
    show.dispose()
  }
})
test('whoever makes the window narrower and then skips has both faces on the photograph as well',()=>{
  for(const flavour of [flavours.race,flavours.farm])for(const aspect of [390/844,4/3]) {
    // The camera of the stage hears of the new size at once, the theatre when it draws the next time.
    const stage=new T.PerspectiveCamera(50,16/9), {show,view}=party(flavour,16/9,false,undefined,undefined,undefined,{},{light:'day',winter:false,lens:()=>stage}), inside=show as unknown as Inside
    for(let i=0;i<150;i++) {show.frame(1/60,{});view()}
    stage.aspect=aspect
    show.skip()
    let taken=false
    for(let i=0;i<10&&!taken;i++) {
      show.frame(1/60,{})
      const now=view()
      taken=inside.wantsPhoto
      show.shot(canvas(1200*aspect,1200))
      if(taken)for(const {x,y,front} of faces(show,now,aspect))assert.ok(front&&x>.12&&x<.88&&y>.3&&y<.85,flavour.heap+' '+aspect.toFixed(2)+': a face at '+x.toFixed(2)+' '+y.toFixed(2))
    }
    assert.ok(taken)
    show.dispose()
  }
})
test('a mission with a crowd of its own gets no second applause',()=>{
  for(const crowd of [undefined,true] as const) {
    let cheers=0
    const {show}=party(flavours.race,1.6,false,undefined,undefined,undefined,{crowd},undefined,{sound:{cheer:()=>{cheers++}}} as unknown as Partial<KitHouse>)
    assert.equal(cheers,crowd?0:1)
    show.dispose()
  }
})
test('of the three wind men that wave in the meadow none stands under the photograph',()=>{
  const ground=drivingSurface(road624)
  for(const aspect of [1.6,16/9]) {
    const car=new T.Group()
    car.position.set(hall.x,ground(hall.x,hall.z),hall.z);car.rotation.y=-hall.yaw
    const {show,view}=party({...flavours.farm,...special.vindkarlinn},aspect,false,feast,ground,undefined,{machine:car})
    for(let i=0;i<30*9;i++) {if(i===80)show.skip();show.frame(1/30,{});view()}
    const {eye,aim,fov}=view(), lens=new T.PerspectiveCamera(fov,aspect)
    lens.position.copy(eye);lens.lookAt(aim);lens.updateMatrixWorld()
    for(const m of windMen)for(const side of [-.12,0,.12]) {
      const right=new T.Vector3(side*m.size,0,0).applyQuaternion(lens.quaternion), p=new T.Vector3(m.x,ground(m.x,m.z),m.z).add(right).project(lens), paper=edge(p.x,aspect)
      assert.ok(paper===undefined||p.y>paper,'the one of '+m.size+' m at '+p.x.toFixed(2)+' '+p.y.toFixed(2)+', the paper ends at '+paper?.toFixed(2))
    }
    show.dispose()
  }
})
test('the photograph from the top has two large faces on it that look at the lens, whatever is pressed and whichever way the lens goes',()=>{
  const aspect=1.6
  // Nothing was drawn when it was asked for: until it is, nobody turns his back.
  for(const id of ['a','b','c']) {
    const {show,view}=party(flavours.farm,aspect,false,undefined,undefined,undefined,{},undefined,{id}), inside=show as unknown as Inside
    let waited=0
    for(let i=0;i<60*25&&waited<70;i++) {
      show.frame(1/60,{aron:i%50<4})
      view()
      if(!inside.wantsPhoto)continue
      waited++
      const turned=show.play.men.map(m=>m.trick?.kind??'')
      assert.ok(turned.every(k=>!['sault','spin','knees','ring'].includes(k)),'after '+waited+' pictures: '+turned)
    }
    assert.equal(waited,70)
    show.dispose()
  }
  for(const [every,id] of [[9,'a'],[31,'b'],[70,'c'],[1e9,'a'],[31,'c'],[9,'b']] as const) {
    const {show,view}=party(flavours.farm,aspect,false,undefined,undefined,undefined,{},undefined,{id}), inside=show as unknown as Inside
    let taken=0
    for(let i=0;i<60*25&&!taken;i++) {
      show.frame(1/60,{aron:i%every<4})
      const now=view()
      if(!inside.wantsPhoto)continue
      taken=i
      const turned=show.play.men.map(m=>m.trick?.kind??'')
      assert.ok(turned.every(k=>!['sault','spin','knees','ring'].includes(k)),'nobody is upside down or turns his back: '+turned)
      show.shot(canvas(1920,1200))
      const {crop}=inside.photo
      assert.ok(crop.w<.9,'nearer than the whole screen: '+crop.w)
      assert.ok(Math.abs(crop.z*aspect/crop.w-print.w/print.h)<.01)
      for(const {x,y,front} of faces(show,now,aspect))assert.ok(front&&x>.08&&x<.92&&y>.12&&y<.92,'a face at '+x.toFixed(2)+' '+y.toFixed(2)+' '+id+' '+every)
    }
    assert.ok(taken,'and it is taken')
    show.dispose()
  }
})
test('every press answers until the page is there, four times a second at the most, and in the still second without a sound',()=>{
  for(const pair of [false,true]) {
    const seen=new Map<string,number>()
    const {told}=run(pair,3,(t,play)=>{
      // As fast as he can, from the moment the cloth has them.
      const go=play.phase==='fall'||play.phase==='still'||play.phase==='up'
      if(go)seen.set(play.phase,(seen.get(play.phase)??0)+1)
      return go&&t%.1<tick?[0]:[]
    })
    const pokes=told.filter(e=>e.kind==='poke') as (PartyEvent&{at:number,how:string,who:Who})[], own=pokes.filter(e=>e.who===0), still=told.find(e=>e.kind==='still')!.at, rise=told.find(e=>e.kind==='rise')!.at, page=told.find(e=>e.kind==='page')!.at
    assert.ok(own.some(e=>e.at>still&&e.at<rise&&e.how==='kick'),'boots kick in the heap')
    assert.ok(own.filter(e=>e.at>rise+1&&e.how==='shake').length>8,'and he shakes his head')
    assert.ok(page-own.at(-1)!.at<.4,'to the last moment')
    own.slice(1).forEach((e,i)=>assert.ok(e.at-own[i].at>.24))
    if(pair)assert.ok(pokes.every(e=>e.who===0),'each has his own')
  }
  // Under what carries them there is no room for a trick, but they are pulled at.
  const play=new Play(false,2)
  play.holds=true
  let yanks=0
  while(!play.done) {if(play.phase==='fall')play.press(0);play.step();for(const e of play.events.splice(0))if(e.kind==='poke'&&e.how==='yank'&&play.men[0].t<2.3&&play.phase==='fall')yanks++}
  assert.ok(yanks>8,'yanks: '+yanks)
})
test('hand in hand in the ring they go round one middle, and never through each other',()=>{
  let rings=0
  for(let seed=1;seed<60;seed++) {
    const play=new Play(false,seed), men=[new Tumbler(0),new Tumbler(1)] as const, at=[new T.Vector3(),new T.Vector3()]
    for(let i=0;!play.done&&i<120*40;i++) {
      if(i%60===0)play.press(0)
      play.step();play.events.length=0
      const [a,b]=play.men
      for(const k of [0,1] as const)men[k].step(tick,play.men[k],resting(play.men[k],k))
      if(a.trick?.kind!=='ring'&&b.trick?.kind!=='ring')continue
      rings++
      assert.equal(a.trick,b.trick,'one clock and one way round')
      for(const k of [0,1] as const)at[k].copy(men[k].place(new T.Vector3(apart[k],play.men[k].y,0),Math.PI,0).at)
      if(a.trick!.t/a.trick!.secs>.02)assert.ok(at[0].distanceTo(at[1])>.8,'they are '+at[0].distanceTo(at[1]).toFixed(2)+' m from each other')
    }
  }
  assert.ok(rings>1000)
})
test('two players have the third throw together: a moment to press both, a high five at the top, one bar of the accordion, and nobody waits longer than for the others',()=>{
  const at=(keys:(t:number,play:Play)=>readonly Who[])=>{const r=run(true,5,keys);return {...r,third:r.told.find(e=>e.kind==='throw'&&e.n===2)!.at,lands:r.told.filter(e=>e.kind==='land'&&e.n===2).map(e=>e.at).at(-1)!}}
  const third=(play:Play)=>play.phase==='throws'&&play.men.every(m=>m.thrown===2&&m.state==='in'&&m.t>.4)
  const none=at(()=>[])
  assert.ok(none.third-none.lands<times.wait+.4,'by itself after '+(none.third-none.lands).toFixed(2))
  // One a tenth of a second after the other is together.
  let first=0
  const both=at((t,play)=>{if(!third(play))return [];first||=t;return t-first<tick?[0]:Math.abs(t-first-.1)<tick/2?[1]:[]})
  assert.ok(both.told.some(e=>e.kind==='trick'&&e.trick==='five'&&e.at>both.third+2),'high five up there')
  assert.ok(both.told.some(e=>e.kind==='five'&&e.at>both.third+2),'and their hands meet')
  first=0
  const one=at((t,play)=>{if(!third(play))return [];first||=t;return t-first<tick?[1]:[]})
  assert.ok(one.third-first<.8&&!one.told.some(e=>e.kind==='trick'&&e.trick==='five'&&e.at>one.third))
  const bars:number[]=[], sound=new Proxy({},{get:(_,name)=>(n:number)=>{if(name==='bar')bars.push(n)}})
  const {show,view}=party(flavours.road,1.6,true)
  ;(show as unknown as {ctx:{soundKit():unknown}}).ctx.soundKit=()=>sound
  for(let i=0;i<60*45&&!show.done;i++) {show.frame(1/60,{aron:i%50<6,joi:i%50<6});view()}
  assert.deepEqual(bars,[0,1,2])
})
test('for the second in which nobody moves nothing is heard: no wind, no cloth, and the mud says blub afterwards',()=>{
  const said:string[]=[]
  for(const flavour of [flavours.race,flavours.sea]) {
    const {show,view}=party(flavour)
    ;(show as unknown as {ctx:{soundKit():unknown}}).ctx.soundKit=()=>new Proxy({},{get:(_,name)=>()=>{said.push(show.play.phase+' '+String(name))}})
    for(let i=0;i<60*45&&!show.done;i++) {show.frame(1/60,{});view()}
  }
  assert.deepEqual([...new Set(said.filter(s=>s.startsWith('still')&&!s.endsWith('hush')&&!s.endsWith('flump')))],[])
  assert.equal(said.filter(s=>s.endsWith(' after')).length,2)
  // Nothing of the landing itself is put off into that second either.
  const starts:number[]=[], node=():object=>new Proxy({},{get:(_,name)=>name==='connect'?()=>node():name==='start'?(t:number)=>{starts.push(t)}:name==='getChannelData'?()=>new Float32Array(9):typeof name==='string'&&/^(gain|frequency|Q|pan|detune)$/.test(name)?{value:0,setValueAtTime() {},linearRampToValueAtTime() {},exponentialRampToValueAtTime() {},setTargetAtTime() {}}:()=>{},set:()=>true})
  const kit=new PartySound(new Proxy({currentTime:0,sampleRate:100},{get:(o,name)=>Reflect.get(o,name)??(()=>node())}) as unknown as BaseAudioContext,{} as AudioNode)
  for(const kind of Object.keys(heaps) as (keyof typeof heaps)[])kit.flump(kind)
  assert.ok(starts.length>20&&Math.max(...starts)<.1,'the last one begins after '+Math.max(...starts))
})
test('once more begins clean: no mud, no paper before the lens, nothing that lies about',()=>{
  const {show,view,theatre}=party(flavours.race), inside=show as unknown as Inside
  for(let i=0;i<60*45&&!show.done;i++) {show.frame(1/60,{});view()}
  assert.ok(inside.mud.value>.3&&inside.mud.value<.6,'and their faces are seen again before the page: '+inside.mud.value)
  assert.ok(show.again())
  assert.equal(inside.mud.value,0)
  assert.ok(!theatre.shelf.visible,'nothing is drawn before the lens until the next photograph')
})
test('a count of visits that is no count opens the mission all the same, and the guests take turns by who was seen',()=>{
  const kept=new Map<string,string>()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>{kept.set(k,v)}}})
  try {
    for(const bad of ['{"x1":0.5}','{"x1":-1}','{"x1":1e9}','{"x1":"3"}','{"x1":null}','[1]','null','7','{']) {
      kept.set('party-turn',bad)
      assert.equal(turnOf('x1'),0,bad)
      const {show}=party(flavours.road,1.6,false,undefined,undefined,undefined,{},undefined,{id:'x1'})
      show.dispose()
    }
    const seen:string[]=[], play=(rounds:number)=>{
      const {show,view,root}=party(flavours.farm,1.6,false,undefined,undefined,undefined,{},undefined,{id:'x2'})
      for(let r=0;r<rounds;r++) {
        let who=''
        for(let i=0;i<30*45&&!show.done;i++) {show.frame(1/30,{aron:i%20<2});view();root.traverse(o=>{if(o.visible&&o.name.startsWith('Guest')&&show.play.phase==='great')who=o.name})}
        seen.push(who)
        if(r<rounds-1)show.again()
      }
      show.dispose()
    }
    // Whoever skips has seen somebody as well.
    const {show,root}=party(flavours.farm,1.6,false,undefined,undefined,undefined,{},undefined,{id:'x3'}), caught:string[]=[]
    for(const r of [1,2]) {
      for(let i=0;i<180;i++)show.frame(1/60,{})
      show.skip()
      root.traverse(o=>{if(o.visible&&o.name.startsWith('Guest'))caught.push(o.name)})
      assert.equal(turnOf('x3'),r)
      for(let i=0;i<60&&!show.done;i++)show.frame(1/60,{})
      show.again()
    }
    show.dispose()
    assert.equal(new Set(caught).size,2,'somebody else each time: '+caught)
    // One that was opened and left again has shown nobody.
    party(flavours.farm,1.6,false,undefined,undefined,undefined,{},undefined,{id:'x2'}).show.dispose()
    assert.equal(turnOf('x2'),0)
    play(2);play(1);play(1);play(1)
    assert.equal(turnOf('x2'),5)
    seen.slice(1).forEach((g,i)=>assert.notEqual(g,seen[i],'somebody else than the last time: '+seen))
    assert.equal(new Set(seen).size,5,'after both of its own the others come: '+seen)
  } finally {Reflect.deleteProperty(globalThis,'localStorage')}
})
test('what stood on the mission\'s own heap is the mission\'s until the heap is raked together again',()=>{
  const yard=new T.Group(), flag=new T.Group()
  let gone=0
  yard.add(flag)
  const {show,view}=party(flavours.farm,1.6,false,undefined,undefined,yard,{pile:{gone:()=>{gone++;return flag}}})
  for(let i=0;i<60*8;i++) {show.frame(1/60,{aron:i%50<6});view()}
  assert.equal(flag.parent,yard,'whoever leaves now leaves it where it is thrown away with the rest')
  assert.equal(gone,0)
  for(let i=0;i<60*45&&!show.done;i++) {show.frame(1/60,{aron:i%50<6});view()}
  assert.equal(gone,1)
  assert.ok(flag.parent!==yard)
})
test('every word that is said over the blanket has a voice, the voice of whoever says it, and the words on the glass are those that are heard',()=>{
  for(const who of callers)for(const n of [0,1,2]) {
    const clip=storyVoiceClips[countId(who,n)]
    assert.ok(clip,countId(who,n))
    assert.deepEqual([clip.speaker,clip.text],[who,counts[n].is])
    assert.ok(clip.duration<.8,'shorter than the way down to the knees and up')
  }
  for(const [id,{who,is}] of Object.entries(spoken))assert.deepEqual([storyVoiceClips[id]?.speaker,storyVoiceClips[id]?.text],[who,is],id)
  for(const f of [...Object.values(flavours),...Object.values(special)])if(f.miss)assert.ok(f.miss in spoken,f.miss)
  for(const who of callers)for(const what of ['miss','end'])assert.ok('party-'+what+'-'+who in spoken)
})
test('the key on the glass is that of whoever has it now, also when the pad is unplugged while it stands there',()=>{
  const {show,view}=party(flavours.road), inside=show as unknown as Inside&{ctx:{hint():string}}, seen:string[]=[]
  let key='A'
  inside.ctx.hint=()=>key
  const sign={showing:false,root:{style:{removeProperty() {}}},show(k?:string) {this.showing=!!k;if(k)seen.push(k)},dispose() {}}
  inside.signs.push(sign as never)
  for(let i=0;i<60*6;i++) {show.frame(1/60,{});view();if(seen.length>5)key='W'}
  assert.ok(seen.includes('A')&&seen.at(-1)==='W')
})
test('out of a machine that stands on a meadow nobody leaps before the first picture, and its wheels stay on the ground',()=>{
  const first=(flavour:Flavour)=>{
    const machine=new T.Group(), body=new T.Mesh(new T.BoxGeometry(2,2,4),new T.MeshBasicMaterial())
    machine.add(body)
    machine.position.set(0,3.4,-9)
    const {show,view,root}=party(flavour,1.6,false,undefined,undefined,undefined,{machine}), men=['Aron Máni','Jói'].map(n=>root.getObjectByName(n)!), feet:number[]=[]
    const before=machine.matrixWorld.clone()
    for(let i=0;i<60*30&&!show.done;i++) {
      show.frame(1/60,{aron:i%50<4});view()
      if(show.play.men.every(m=>m.state==='away'))feet.push(...men.map(m=>m.getWorldPosition(new T.Vector3()).y-2))
      machine.updateMatrixWorld()
      assert.deepEqual(machine.matrixWorld.elements,before.elements,'the machine is not part of the show')
    }
    show.dispose()
    assert.ok(feet.length>20)
    return Math.max(...feet)
  }
  assert.ok(first({...flavours.winter,dissolve:true,parked:true})<.25,'they stood on the ground in the picture before')
  assert.ok(first(flavours.winter)>1,'out of a machine they leap')
})
test('on the page both of them are seen whole beside the photograph, and nobody stands before them',()=>{
  for(const [flavour,yaw,aspect] of [[flavours.sea,0,1.6],[flavours.race,Math.PI,16/9],[flavours.winter,0,16/9],[flavours.farm,Math.PI,1.6]] as const) {
    const {show,view,root}=party({...flavour,dissolve:true,parked:true},aspect,false,{x:0,z:0,yaw},undefined,undefined,{machine:new T.Group()})
    for(let i=0;i<30*45&&!show.done;i++) {show.frame(1/30,{});view()}
    for(let i=0;i<30*5;i++) {show.frame(1/30,{});view()}
    const {eye,aim,fov}=view(), lens=new T.PerspectiveCamera(fov,aspect), at=(o:T.Object3D,up:number)=>o.localToWorld(new T.Vector3(0,up,0))
    lens.position.copy(eye);lens.lookAt(aim);lens.updateMatrixWorld()
    const men=(show as unknown as Inside).faces.map(f=>(show as unknown as Inside).stage.localToWorld(f.clone())), seen=men.map(p=>p.clone().project(lens))
    // The paper with its rim ends at -.27 of the way from the middle to the left edge.
    for(const p of seen)assert.ok(p.x>-.2&&p.x<.9&&Math.abs(p.y)<.85,'beside the photograph: '+seen.map(p=>p.x.toFixed(2)+' '+p.y.toFixed(2)))
    assert.ok(Math.abs(seen[0].x-seen[1].x)>.13)
    for(const o of root.getObjectByName('Cast')!.children)if(o.visible&&o instanceof T.Group) {
      const head=at(o,1.5), h=head.clone().project(lens)
      for(const [k,p] of seen.entries())assert.ok(Math.abs(h.x-p.x)>.07||head.distanceTo(eye)>men[k].distanceTo(eye),o.name+' stands before '+(k?'afi':'the boy'))
    }
    show.dispose()
  }
})
test('with few pictures a second it is the same show as with many',()=>{
  // Two missions that begin at the same place in all that can happen.
  const lot=(id:string)=>{let n=7;for(const c of id)n=(n*31+c.charCodeAt(0))%9973;return n%60}, ids=['hz',...Array.from({length:999},(_,i)=>'hz'+i).filter(id=>lot(id)===lot('hz'))]
  const at=(hz:number)=>{
    const {show,root}=party(flavours.race,1.6,false,undefined,undefined,undefined,{},undefined,{id:ids.pop()}), lens:number[][]=[], wool:{at:number,points:Float32Array,pulled:number}[]=[], asked={eye:new T.Vector3(0,5,-9),aim:new T.Vector3(0,2,0),fov:50}, stage=root.getObjectByName('Tollering')!, own=show as unknown as {cloth:{p:Float32Array},holders:{pulled:number}}
    // The wool thirty times a second, also while it is flung; where that is no whole number of pictures, as often as it is one.
    const often=hz%30?6:30
    for(let i=1;i<=hz*20;i++) {
      show.frame(1/hz,{})
      const {eye}=show.view(asked,1/hz)
      if(times.includes(i/hz))lens.push([eye.x,eye.y,eye.z,stage.rotation.y])
      if(i%(hz/often)===0)wool.push({at:Math.round(i/hz*30),points:own.cloth.p.slice(),pulled:own.holders.pulled})
    }
    show.dispose()
    return {lens,wool}
  }
  const times=[4,8,10,12,13,14,16,18,20], many=at(120), same=new Map(many.wool.map(w=>[w.at,w]))
  assert.equal(many.lens.length,times.length)
  // They are really pulled in when two men come down in the wool, three times, and let go again.
  assert.ok(many.wool.filter(({pulled},i)=>pulled>.08&&many.wool[i-1].pulled<=.08).length>=3,'nobody staggers')
  for(const hz of [30,60,144]) {
    const {lens,wool}=at(hz)
    lens.forEach((row,i)=>row.forEach((v,k)=>assert.ok(Math.abs(v-many.lens[i][k])<[.02,.02,.02,.006][k],hz+' a second, at '+times[i]+' s, number '+k+': '+v.toFixed(3)+' '+many.lens[i][k].toFixed(3))))
    assert.ok(wool.length>=120)
    for(const w of wool) {
      const other=same.get(w.at)!, off=w.points.reduce((n,v,k)=>Math.max(n,Math.abs(v-other.points[k])),0)
      assert.ok(off<.002&&Math.abs(w.pulled-other.pulled)<.001,hz+' a second, at '+(w.at/30).toFixed(2)+' s the wool is '+off.toFixed(3)+' m from where it is with 120')
    }
  }
})
test('by night the two of them have a flash on the photograph, for that picture alone, and by day nobody needs one',()=>{
  for(const [light,flavour] of [['aurora',flavours.farm],['aurora',flavours.race],['day',flavours.farm]] as const) {
    const {show,view,root}=party(flavour,1.6,false,undefined,undefined,undefined,{},{light,winter:false}), own=show as unknown as {wantsPhoto:boolean}
    const skin=root.getObjectByName('Head · surface') as T.Mesh, shader={uniforms:{} as Record<string,{value:number}>,vertexShader:T.ShaderLib.lambert.vertexShader,fragmentShader:T.ShaderLib.lambert.fragmentShader}
    ;(skin.material as T.Material).onBeforeCompile(shader as never,undefined as never)
    const {flash}=shader.uniforms
    assert.equal(!!flash,light==='aurora')
    assert.equal(shader.fragmentShader.includes('outgoingLight+=flash*diffuseColor'),light==='aurora')
    if(flash) {
      let taken=0
      for(let i=0;i<60*30&&!taken;i++) {
        show.frame(1/60,{});view()
        if(own.wantsPhoto) {taken=i;assert.equal(flash.value,1,'in the picture that is taken')}
        else assert.equal(flash.value,0)
      }
      assert.ok(taken)
      own.wantsPhoto=false
      for(let i=0;i<15;i++) {show.frame(1/60,{});view()}
      assert.ok(flash.value<.01,'and gone in a quarter of a second')
    }
    show.dispose()
  }
})
test('nobody stands with his head behind the photograph and his boots under it',()=>{
  // What the page counts on is where the paper really lies.
  for(const aspect of [1.6,16/9]) {
    const photo=new Photo(), size=Math.min(1.05,aspect/1.6)
    photo.drop()
    for(let i=0;i<200;i++)photo.frame(1/60,1.456*aspect*-.565,.20,size*.92)
    photo.root.updateMatrixWorld()
    for(const x of [-.65,0,.7]) {const p=photo.root.localToWorld(new T.Vector3(x,-.68,0)), low=edge(p.x/(1.456*aspect),aspect);assert.ok(low!==undefined&&Math.abs(low-p.y/1.456)<.006,x+': '+low+' '+p.y/1.456)}
    assert.equal(edge(0,aspect),undefined)
    photo.dispose()
  }
  // The ground on one side is worse, so the heap has to lie on the other one: there the photograph hangs before the blanket.
  const worse=(side:number)=>(x:number)=>x*side>3.2?3.1:2
  for(const [name,flavour,side,aspect,early] of [['farm',flavours.farm,-1,1.6,false],['farm',flavours.farm,-1,2.1,true],['race',flavours.race,-1,1.6,true],['race',flavours.race,-1,16/9,false],['sea',flavours.sea,-1,1.6,true],['farm',flavours.farm,1,1.6,true]] as const) {
    const {show,view,root}=party(flavour,aspect,false,undefined,worse(-side)), own=show as unknown as {heapSide:number}
    assert.equal(own.heapSide,side)
    for(let i=0;i<30*45&&!show.done;i++) {if(early&&i===80)show.skip();show.frame(1/30,{});view()}
    for(let i=0;i<90;i++) {show.frame(1/30,{});view()}
    const {eye,aim,fov}=view(), lens=new T.PerspectiveCamera(fov,aspect)
    lens.position.copy(eye);lens.lookAt(aim);lens.updateMatrixWorld()
    for(const o of root.getObjectByName('Cast')!.children)if(o.visible&&o instanceof T.Group)for(const [up,out] of [[.08,0],[.08,.18],[.08,-.18],[.45,0]]) {
      const p=o.getWorldPosition(new T.Vector3())
      p.x+=out;p.y+=up
      p.project(lens)
      const paper=edge(p.x,aspect)
      assert.ok(paper===undefined||p.x<-1||p.y>paper-.03,[name,side,aspect,early,o.name,p.x.toFixed(2),p.y.toFixed(2),'the paper ends at',paper?.toFixed(2)].join(' '))
    }
    show.dispose()
  }
})
test('where the ground is the same the blanket is held on the other side than the photograph',()=>{
  for(const yaw of [0,1.6,3.1,4.7]) {const {show}=party(flavours.farm,1.6,false,{x:0,z:0,yaw});assert.equal((show as unknown as {heapSide:number}).heapSide,1);show.dispose()}
})
test('what the medal in the sky mirrors is there before the valley is linked, so nothing is built while they fly',()=>{
  const asked:((r:unknown)=>void)[]=[], {show,theatre}=party(flavours.farm,1.6,false,undefined,undefined,undefined,{},undefined,{over:((draw:(r:unknown)=>void)=>{asked.push(draw)}) as unknown as KitHouse['over']})
  const seen:unknown[]=[]
  Object.assign(theatre,{polish:(r:unknown)=>{let metal=0;theatre.shelf.traverse(o=>{if(o instanceof T.Mesh&&o.material instanceof T.MeshPhysicalMaterial)metal++});seen.push(r,metal>0)}})
  asked[0]?.('the renderer')
  assert.deepEqual(seen,['the renderer',true])
  show.dispose()
})
test('a key that is still held from the drive throws nobody',()=>{
  const {show,view}=party(flavours.road)
  let first=0
  for(let i=0;i<60*12&&!first;i++) {show.frame(1/60,{aron:true});view();if(show.play.men[0].thrown)first=show.play.time}
  assert.ok(first>times.land+times.wait,'by itself: '+first)
})

// ---------- the quiet evening ----------
test('the bonfire burns beside them on its last picture, not behind anybody, and the lens never flies off',()=>{
  const land=terrainFor(road624), ground=(x:number,z:number)=>land.height(x,z), goal=storyRoute('bonfire').at(-1)![0]
  // Where the W key alone leaves the car, and where the second place is needed.
  for(const car of [{x:-681.3,z:-711.6,yaw:-.82},{x:-690,z:-711,yaw:.4}])for(const aspect of [1.6,16/9]) {
    const root=new T.Group(), ctx={root,ground,light:'aurora',winter:true,track:road624} as unknown as FieldContext
    const camera=new T.PerspectiveCamera(50,aspect), theatre={shelf:new T.Group(),camera} as unknown as LensTheatre
    const win=new Party(ctx,{} as KitHouse,{...flavours.surprise,dissolve:true,parked:true,cocoa:true},theatre,{} as MissionCut), at=storyFloor('bonfire',car,goal)!
    win.start({summary:'',at,machine:new T.Group()},undefined,()=>{})
    const start={eye:new T.Vector3(at.x,ground(at.x,at.z)+2,at.z),aim:new T.Vector3(goal.x,40,goal.z),fov:50}, view=()=>win.view(start,1/60)
    let far=0
    for(let i=0;i<60*12;i++) {
      win.frame(1/60,{})
      const {eye}=view()
      far=Math.max(far,Math.hypot(eye.x-at.x,eye.z-at.z))
    }
    assert.ok(far<8,'the lens is '+far.toFixed(1)+' m away')
    const {eye,aim,fov}=view(), lens=new T.PerspectiveCamera(fov,aspect)
    lens.position.copy(eye)
    lens.lookAt(aim)
    lens.updateMatrixWorld()
    const across=(p:T.Vector3)=>p.clone().project(lens).x, over=(x:number,z:number)=>new T.Vector3(x,ground(x,z)+1.2,z)
    const people=[...['Aron Máni','Jói'].map(name=>root.getObjectByName(name)!),...root.getObjectByName('Cast')!.children.filter(o=>o instanceof T.Group&&o.visible)].map(p=>across(p.getWorldPosition(new T.Vector3())))
    const fire=across(over(goal.x-17,goal.z-12)), rope=new FarmKit(ground,'aurora').world.ground(goal.x,goal.z,Math.atan2(-17,-12)).ground(0,4.5).ground(-3,1.2)
    assert.ok(fire>-.35&&fire<.95,'the fire is in the picture: '+fire.toFixed(2))
    for(const x of people)assert.ok(Math.abs(x-fire)>.1,'nobody hides it: '+fire.toFixed(2)+' '+people.map(x=>x.toFixed(2)))
    for(const s of [-1,1]) {
      const pole=across(rope.ground(9*s,0).origin.clone().setY(ground(goal.x,goal.z)+3))
      assert.ok(Math.abs(pole-fire)>.1)
      for(const x of people)assert.ok(Math.abs(x-pole)>.08,'no pole behind a head: '+pole.toFixed(2)+' '+people.map(x=>x.toFixed(2)))
    }
    // The word on the ridge of the hall, from its first letter to its last.
    const [,lat,lon,bearing,,long]=parcels.find(([id])=>id==='vonarland')!, hall=over((lon-road624.lon)*45400,(road624.lat-lat)*111500)
    const ridge=new FarmKit(ground,'aurora').world.at(hall.x,hall.y,hall.z,(180-bearing)*Math.PI/180).at(0,5.2,long/2)
    const word=[-4.9,4.9].map(x=>across(ridge.at(x,0,0).origin.clone())).sort((a,b)=>a-b)
    for(const x of people)assert.ok(x+.037<word[0]||x-.037>word[1],'no letters out of a head: '+word.map(x=>x.toFixed(2))+' '+people.map(x=>x.toFixed(2)))
  }
})

test('they keep the clothes of their page for the dance',()=>{
  for(const page of ['snowmobile','feed','rally','bonfire','rubbish'] as const) {
    const {flavour}=kitHouse({card:undefined,id:page,page,winter:true,title:'',stage:{},audio:{}} as unknown as Parameters<typeof kitHouse>[0])
    assert.equal(flavour?.suit,page)
    assert.equal(!!flavour?.cocoa,page==='bonfire','cocoa in their hands under the stars, and only there')
  }
})
test('nothing sweeps over the frame of the pages from the rubbish to the rally: one picture goes over into the next',()=>{
  for(const page of ['snowmobile','feed','rally','bonfire','rubbish'] as const) {
    const {flavour}=kitHouse({card:undefined,id:page,page,winter:true,title:'',stage:{},audio:{}} as unknown as Parameters<typeof kitHouse>[0])
    assert.deepEqual(flavour?.wipes,['fade'])
    assert.ok(flavour?.dissolve)
  }
})
test('they are not thrown under the gate of the road, behind netting or among the flags',()=>{
  const ground=()=>2, root=new T.Group(), gate=road624.at(2.5).position
  const ctx={root,ground,track:road624} as unknown as FieldContext
  assert.ok(new Clearing(ctx,gate,[]).at(gate.x+3,gate.z,2,true)>=14)
  const far={x:gate.x+400,z:gate.z+400}
  const lod=new T.Object3D()
  lod.userData.fence={garden:false,owner:[],posts:[-9,-3,3,9].map(d=>({x:far.x+d,y:2,z:far.z,gate:false})),net:new T.BufferGeometry()}
  assert.equal(new Clearing(ctx,far,[]).at(far.x+1,far.z+.5,2,true),0)
  // A slide that lies over the whole road is one piece, wider than any machine: where it is flat one can stand, where it is high nobody can.
  const slide=new T.PlaneGeometry(80,80,80,80).rotateX(-Math.PI/2), p=slide.attributes.position
  for(let i=0;i<p.count;i++)p.setY(i,2+3*Math.exp(-((p.getX(i)-12)**2+p.getZ(i)**2)/30))
  const heap=new T.Mesh(slide,new T.MeshBasicMaterial())
  heap.position.set(far.x,0,far.z)
  root.add(heap)
  const over=new Clearing(ctx,far,[])
  assert.ok(over.at(far.x+12,far.z,2,true)>=14&&over.lens(far.x+9,far.z,2)>=14&&over.air(far.x+14,far.z,2)>=14)
  assert.equal(over.at(far.x-20,far.z,2,true)+over.lens(far.x-20,far.z,2)+over.air(far.x-20,far.z,2),0)
  heap.removeFromParent()
  root.add(lod)
  assert.ok(new Clearing(ctx,far,[]).at(far.x+1,far.z+.5,2,false)>=14)
  assert.equal(new Clearing(ctx,far,[]).at(far.x+1,far.z+4,2,false),0)
})
test('nothing that stands there comes between the lens and the two in the air, or hangs into the picture from near by',()=>{
  // Where the lens and the two of them go in an open field, from a stand that looks north: once for each side of the lens and of the heap.
  type Way={eye:T.Vector3,men:T.Vector3[],when:string}[]
  type Put={stand:{x:number,z:number,yaw:number},side:number,heapSide:number,place(at:{x:number,z:number,yaw:number}):void}
  const north=(p:T.Vector3,{stand:{x,z,yaw}}:Put)=>p.clone().sub(new T.Vector3(x,0,z)).applyAxisAngle(up,yaw), up=new T.Vector3(0,1,0)
  const known=new Map<string,Way>()
  for(const yaw of [0,Math.PI])for(const heap of [1,-1]) {
    const drum=new T.Mesh(new T.BoxGeometry(1,1.2,1),new T.MeshBasicMaterial()), c=Math.cos(yaw)
    drum.position.set(-heap*5.5*c,2.6,-2*c)
    const {show,view,root}=party(flavours.road,1.6,false,{x:0,z:0,yaw},undefined,drum), put=show as unknown as Put, way:Way=[]
    const heads=['Aron Máni','Jói'].map(n=>root.getObjectByName(n)!)
    for(let k=0;k<30*30&&!show.done;k++) {
      show.frame(1/30,{aron:k%25<3})
      const {eye}=view()
      // The first second is still the mission's own picture that turns over into this one.
      if(k>36&&k%3===0)way.push({eye:north(eye,put),men:heads.map(h=>north(h.getWorldPosition(new T.Vector3()).add(up),put)),when:show.play.phase+' at '+(k/30).toFixed(1)})
    }
    known.set(put.side+' '+put.heapSide,way)
    show.dispose()
  }
  assert.equal(known.size,4)
  // From one picture to the next it may cut, but it never swings round behind them near the ground.
  for(const way of known.values())for(const {eye,men,when} of way)if(men[0].y<8&&!when.startsWith('great'))assert.ok(eye.z<1.5,'behind them in '+when+': '+eye.z.toFixed(1))
  // A hut, an arch, a mast, a wall and a drum: each of them in the way on every side of where the mission would like to have it.
  const things:[string,number,number,number][]=[['hut',5,3.4,4],['arch',9,7,.6],['mast',.4,16,.4],['wall',12,2.6,.5],['drum',.9,1.3,.9]], on=new T.Vector3()
  const standing=new T.Group(), {show}=party(flavours.road,1.6,false,undefined,undefined,standing), put=show as unknown as Put
  for(const [name,wide,tall,deep] of things)for(const far of [1.5,4,6.5])for(let i=0;i<8;i++) {
    const a=i/8*2*Math.PI, one=new T.Mesh(new T.BoxGeometry(wide,tall,deep),new T.MeshBasicMaterial())
    one.position.set(Math.sin(a)*far,2+tall/2,-Math.cos(a)*far)
    standing.clear().add(one)
    standing.updateMatrixWorld(true)
    put.place({x:0,z:0,yaw:0})
    const box=new T.Box3().setFromObject(one)
    const back=(p:T.Vector3)=>p.clone().applyAxisAngle(up,-put.stand.yaw).add(new T.Vector3(put.stand.x,0,put.stand.z))
    for(const {eye,men,when} of known.get(put.side+' '+put.heapSide)!) {
      const from=back(eye), who=name+' '+far+' m away at '+i+', '+when+' '+JSON.stringify([put.stand,put.side,put.heapSide])
      assert.ok(box.distanceToPoint(from)>1.2,who+': '+box.distanceToPoint(from).toFixed(2)+' m from the lens')
      for(const m of men) {
        const to=back(m)
        for(let u=.1;u<1;u+=.1)assert.ok(!box.containsPoint(on.lerpVectors(from,to,u)),who+': between them and the lens')
      }
    }
  }
  show.dispose()
})
/** What is asked of the sounds, with the second it was asked in. */
const listen=(show:Party)=>{
  const heard:[string,number,number][]=[]
  ;(show as unknown as {ctx:{soundKit():unknown}}).ctx.soundKit=()=>new Proxy({},{get:(_,name)=>(n:number)=>{heard.push([String(name),n,show.play.time])}})
  return heard
}
test('both pull at their umbrellas in the same moment: over they go once, with one pop, and what both begin at once is one note',()=>{
  const {show,view}=party(flavours.build,1.6,true), heard=listen(show), own=show as unknown as {flip:boolean}
  let pulled=0
  for(let i=0;i<60*45&&!show.done;i++) {
    const [a]=show.play.men, now=!pulled&&show.play.phase==='fall'&&a.t>.9
    if(now)pulled=show.play.time
    const air=a.state==='air'&&a.thrown===1&&a.t>.3&&a.t<.4
    show.frame(1/60,{aron:now||air||show.play.phase==='throws'&&a.state==='in'&&a.t>.5&&a.t<.6,joi:now||air||show.play.phase==='throws'&&a.state==='in'&&a.t>.5&&a.t<.6});view()
    if(now) {
      assert.ok(own.flip,'they are inside out')
      assert.equal(heard.filter(h=>h[0]==='pop'&&Math.abs(h[2]-pulled)<.1).length,1)
    }
  }
  assert.ok(pulled)
  const notes=heard.filter(h=>h[0]==='note')
  assert.ok(notes.length>0)
  notes.forEach((h,i)=>assert.ok(!notes.slice(0,i).some(o=>o[1]===h[1]&&Math.abs(o[2]-h[2])<.02),'note '+h[1]+' twice at '+h[2].toFixed(2)))
})
test('whoever has fallen into the heap does not fall into it once more when the rest is skipped',()=>{
  for(const [when,rounds] of [['still',1],['come',2],['fall',1]] as const) {
    const hits:number[]=[], heap=new T.Group()
    let raked=0
    const {show,view}=party(flavours.farm,1.6,false,undefined,undefined,heap,{heap:{root:heap,at:{x:8,z:4},look:{wide:1.8,high:1.2},top:1.2,lay() {},update() {},reset() {raked++;hits.length=0},hit(k) {hits.push(k)}}})
    for(let r=1;r<=rounds;r++) {
      for(let i=0;i<60*45&&!show.done;i++) {
        show.frame(1/60,{});view()
        if(r===rounds&&show.play.time>2.1&&(show.play.phase===when||when==='come')) {show.skip();break}
      }
      for(let i=0;i<30&&!show.done;i++) {show.frame(1/60,{});view()}
      assert.deepEqual([...hits,raked],[0,1,r],when+': raked together once for every time, and each falls into it once')
      if(r<rounds)show.again()
    }
    show.dispose()
  }
})
test('whoever is thrown again at once hears none of the notes of the medal that has gone',()=>{
  const notes:number[]=[], {show,view}=party(flavours.race,1.6,false,undefined,undefined,undefined,{},undefined,{sound:{note:(n:number)=>{notes.push(n)}} as unknown as KitHouse['sound']})
  const {photo}=show as unknown as {photo:{small?:string,paper:{uniforms:{there:{value:number}}}}}
  photo.paper.uniforms.there.value=1
  for(let i=0;i<60*45&&!show.done;i++) {show.frame(1/60,{});view();photo.paper.uniforms.there.value=1}
  for(let i=0;i<45;i++) {show.frame(1/60,{});view()}
  const were=notes.length
  assert.ok(show.again())
  for(let i=0;i<60*4;i++) {show.frame(1/60,{});view()}
  assert.equal(notes.length,were)
})
test('a photograph for which nothing was drawn while they hung there is taken on the page, not of two who are falling',()=>{
  const {show,view}=party(flavours.road), own=show as unknown as {wantsPhoto:boolean}
  let asked=false
  for(let i=0;i<60*45&&!show.done;i++) {
    show.frame(1/60,{});view()
    asked||=own.wantsPhoto&&show.play.phase==='great'
    if(show.play.phase==='fall')assert.ok(!own.wantsPhoto)
  }
  assert.ok(asked&&own.wantsPhoto,'asked for once more where both of them stand still')
})
test('a heap from under a parent of another size comes back as it was, seen or not',()=>{
  const yard=new T.Group(), heap=new T.Group(), body=new T.Mesh(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial())
  yard.scale.setScalar(2)
  heap.scale.setScalar(.5)
  heap.visible=false
  heap.add(body);yard.add(heap)
  const {show,view}=party(flavours.farm,1.6,false,undefined,undefined,yard,{heap:{root:heap,at:{x:8,z:4},look:{wide:1.8,high:1.2},top:1.2,lay() {},update() {},reset() {},hit() {}}})
  for(let i=0;i<60;i++) {show.frame(1/60,{});view()}
  assert.ok(heap.visible&&Math.abs(heap.getWorldScale(new T.Vector3()).x-1)<1e-6)
  show.dispose()
  assert.equal(heap.parent,yard)
  assert.ok(!heap.visible&&Math.abs(heap.scale.x-.5)<1e-9)
})
test('a mission may hand over the heap it has made: they land in it where it lies, and it is the mission\'s again afterwards',()=>{
  for(const at of [{x:9,z:5},{x:-6,z:-14}]) {
    const yard=new T.Group(), heap=new T.Group(), hits:[number,T.Vector3][]=[]
    let gone=false, again=0
    const body=new T.Mesh(new T.BoxGeometry(3,1.4,3),new T.MeshBasicMaterial())
    body.geometry.dispose=()=>{gone=true}
    heap.add(body)
    heap.position.set(at.x,2,at.z)
    heap.rotation.y=.7
    yard.add(heap)
    const own:OwnHeap={root:heap,at,look:{wide:1.8,high:1.2},top:1.2,lay() {},update() {},reset() {again++},hit(k) {hits.push([k,root.getObjectByName(k?'Jói':'Aron Máni')!.getWorldPosition(new T.Vector3())])}}
    const {show,view,root}=party(flavours.farm,1.6,false,undefined,undefined,yard,{heap:own})
    for(const round of [1,2]) {
      for(let i=0;i<60*45&&!show.done;i++) {
        show.frame(1/60,{aron:i%50<6});view()
        const p=heap.getWorldPosition(new T.Vector3())
        if(['come','throws','still','up'].includes(show.play.phase))assert.ok(Math.hypot(p.x-at.x,p.z-at.z)<.01,'it lies where it lay')
        assert.ok(heap.visible)
      }
      assert.deepEqual(hits.map(h=>h[0]).sort(),[0,1])
      for(const [,p] of hits.splice(0))assert.ok(Math.hypot(p.x-at.x,p.z-at.z)<1.8,'into it: '+p.x.toFixed(1)+' '+p.z.toFixed(1))
      assert.ok(again>=round)
      if(round===1)assert.ok(show.again())
    }
    show.dispose()
    assert.equal(heap.parent,yard)
    assert.ok(Math.abs(heap.position.x-at.x)<1e-9&&Math.abs(heap.rotation.y-.7)<1e-9)
    assert.ok(!gone,'nobody threw it away')
  }
})
test('by night the lens stays under the northern lights, by day it goes over them',()=>{
  for(const [way] of ways.entries())for(let t=0;t<5;t+=.1) {
    const play={phase:'great',men:[{state:'hang',t}]} as unknown as Play
    assert.ok(above(way,play,true)<=.121)
  }
  assert.ok(ways.some((_,way)=>above(way,{phase:'great',men:[{state:'hang',t:3.4}]} as unknown as Play)>.8))
})
test('the two who fly stand nowhere else in the valley, and are there again afterwards',()=>{
  const twin=new T.Group(), body=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
  twin.name='Aron Máni';twin.add(body)
  const {show}=party(flavours.farm,1.6,false,undefined,undefined,twin)
  assert.equal(body.layers.mask,0)
  show.dispose()
  assert.equal(body.layers.mask,1)
})
test('whoever comes along sits behind the two of them in the blanket: nobody has to look for himself behind a tractor',()=>{
  for(const flavour of [flavours.road,flavours.farm]) {
    const {show,view,root}=party(flavour), inside=show as unknown as Inside, man=new T.Vector3(), there=new T.Vector3()
    let seen=0
    for(let i=0;i<60*45&&!show.done;i++) {
      show.frame(1/60,{aron:i%50<6})
      const {eye}=view()
      if(inside.guestIs!=='in'||eye.y<3)continue
      seen++
      const far=inside.stage.localToWorld(there.copy(inside.guestAt.at)).distanceTo(eye)
      for(const name of ['Aron Máni','Jói'])assert.ok(far>root.getObjectByName(name)!.getWorldPosition(man).distanceTo(eye)-.05,name+' is nearer the lens than the guest')
    }
    assert.ok(seen>10,'he was in it with them')
    show.dispose()
  }
})
test('nobody holds a blanket in the surf: where the mission names no place they stand where the last wave does not reach',()=>{
  // A beach that falls one metre in eight towards the west, the waves four metres from where they come from.
  const sand=(x:number)=>1.6+x/8, {show}=party(flavours.sea,1.6,false,undefined,sand,undefined,{at:undefined})
  const {x,z}=(show as unknown as {stand:{x:number,z:number}}).stand
  for(let i=0;i<16;i++)assert.ok(sand(x+9*Math.sin(i*Math.PI/8))>=1.1,'dry all round at '+x.toFixed(1)+' '+z.toFixed(1))
  show.dispose()
})

test('out of the good heap the faces are cut in the shader, and the mud of every other mission knows nothing of it',()=>{
  for(const dung of [false,true]) {
    const paint=new T.MeshLambertMaterial(), head=new T.Group(), g=new T.SphereGeometry(9,24,18)
    g.setAttribute('surf',new T.BufferAttribute(new Float32Array(g.attributes.position.count),1))
    const skin=new T.Mesh(g,paint); skin.name='Head · surface'; head.add(skin)
    for(const s of [-1,1]) {const eye=new T.Group(); eye.name='Eye'; eye.position.set(s*3,2,8); head.add(eye)}
    muddy({root:head} as unknown as Parameters<typeof muddy>[0],{value:1},dung)
    const shader={uniforms:{},vertexShader:'vSurf = surf;',fragmentShader:'#include <color_fragment>\n#include <opaque_fragment>'}
    paint.onBeforeCompile(shader as never,undefined as never)
    assert.equal(!!g.attributes.faceOpen,dung); assert.equal(/faceOpen|vOpen/.test(shader.vertexShader+shader.fragmentShader),dung)
    if(!dung)continue
    const open=g.attributes.faceOpen, at=g.attributes.position
    let face=0
    for(let i=0;i<open.count;i++) {if(open.getX(i)>1)face++; if(at.getZ(i)<1.9)assert.ok(open.getX(i)<1,'the back of the head stays in it')}
    assert.ok(face>10,'a face: '+face)
  }
})

test('whoever skips the blanket hears the closing lines at the photograph all the same, once',()=>{
  for(const wait of [3,0]) {
    const {show,view,cards}=party(flavours.farm), said:string[]=[]
    Object.assign(show,{host:{parting:['mow-outro-1','mow-outro-2'],say:(id:string)=>{said.push(id)},silence:99,busy:false}})
    const go=(secs:number)=>{for(let i=0;i<60*secs;i++){show.frame(1/60,{});view()}}
    if(wait) {go(wait);assert.ok(show.skippable);show.skip();go(6)}
    else go(45)
    assert.equal(cards(),1)
    assert.deepEqual(said.filter(id=>/outro/.test(id)),['mow-outro-1','mow-outro-2'],wait?'skipped':'played')
  }
})
