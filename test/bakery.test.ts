import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { Bakery } from '../src/bakery'
import type { FieldContext } from '../src/field'
import type { Drive } from '../src/types'
import { BakeryNoise, type BakerySound, type Hum } from '../src/bakery-sound'
import { bakeryKey, keepBakery, readBakery } from '../src/bakery-save'
import { lummurWords } from '../src/bakery-words'
import { storyVoiceClips } from '../src/story-voices'
import { parts, type Part } from '../src/bakery-station'
import { partsOf } from '../src/openings'
import { golden, toppings, type Topping } from '../src/bakery-cake'
import { fried } from '../src/bakery-fry'
import { belly, firstPot } from '../src/bakery-light'
import { bench, range } from '../src/bakery-range'
import { table } from '../src/bakery-room'
import { activateGraphics, holdGraphics } from '../src/graphics'
import { dispose as clearAway } from '../src/scene-assets'

const still:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,reset:false,item:false,shiftUp:false,shiftDown:false}
const dt=1/30
/** A barn with a kitchen that only counts what it is asked to sound. */
function bake(resume=false,more:Partial<FieldContext>={}) {
  const ends:[string,number|undefined][]=[],calls:string[]=[]
  const sound=new Proxy({} as BakerySound,{get:(_t,name:string)=>name==='frame'?()=>{}:()=>{calls.push(name)}})
  const ctx={root:new T.Group(),hud:undefined,track:{lat:66.05,lon:-23.7},ground:(x:number,z:number)=>.02*x+.3*Math.sin(x*.05)*Math.cos(z*.04),
    draw(){},kitchen:()=>sound,sceneCue:(name:string)=>{calls.push('cue '+name)},end:(line:string,score?:number)=>{ends.push([line,score])},...more} as unknown as FieldContext
  return {game:new Bakery(ctx,resume,()=>''),ends,calls}
}
type Hand=Partial<Drive>|((t:number)=>Partial<Drive>)
function play(game:Bakery,seconds:number,hand:Hand,until?:()=>boolean,each?:()=>void) {
  let t=0
  for(;t<seconds&&!until?.();t+=dt){game.update(dt,{...still,...(typeof hand==='function'?hand(t):hand)});each?.()}
  return t
}
function shelf() {
  const kept=new Map<string,string>()
  return {kept,getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>{kept.set(k,v)},removeItem:(k:string)=>{kept.delete(k)}}
}
/** Seconds one part takes. */
function takes(part:Part,hand:Hand,each?:(game:Bakery)=>void) {
  const {game,ends}=bake()
  game.skipTo(part)
  const t=play(game,120,hand,()=>game.station.id!==part||ends.length>0,()=>each?.(game))
  assert.ok(game.station.id!==part||ends.length,part+' waits for ever')
  return {t,game}
}
const within=(t:number,low:number,high:number,what:string)=>assert.ok(t>=low&&t<=high,what+' took '+t.toFixed(1)+' s')
/** With a shelf to keep things on, as in a browser. */
function kept(then:(store:ReturnType<typeof shelf>)=>void) {
  const store=shelf(),g=globalThis as {window?:unknown}
  g.window={localStorage:store}
  try {then(store)} finally {delete g.window}
}
const pick=(game:Bakery)=>(game.top as unknown as {pick:number}).pick

test('the work is kept where it was left; whoever had begun the bread begins at the basin',()=>{
  const store=shelf()
  for(const old of [1,2,3])store.setItem('sandur.bakery.v'+old,'{"v":'+old+',"part":"oven"}')
  assert.equal(readBakery(store).part,'mix')
  assert.equal(store.kept.size,0)
  keepBakery({v:4,part:'top',tops:['jam','jam'],far:0},store)
  assert.deepEqual(readBakery(store),{v:4,part:'top',tops:['jam','jam'],far:0})
  for(const broken of ['{','null','{"v":4,"part":"soup"}','[]','{"v":3,"part":"fry"}']){store.setItem(bakeryKey,broken);assert.equal(readBakery(store).part,'mix',broken)}
  store.setItem(bakeryKey,'{"v":4,"part":"top","tops":["sugar","snow","jam","berries","jam"]}')
  assert.deepEqual(readBakery(store),{v:4,part:'top',tops:['sugar','jam','berries'],far:0})
  for(const far of ['-1','1e9','null','"3"']){store.setItem(bakeryKey,'{"v":4,"part":"fry","tops":[],"far":'+far+'}');assert.equal(readBakery(store).far,0,far)}
})

test('the kitchen says through which parts it jumps',()=>{
  assert.deepEqual(partsOf(bake().game),['mix','fry','top','feast'])
})

test('stirring: milk, two eggs, a whisk, and a basin that both of them carry to the range',()=>{
  const watch=(game:Bakery)=>{
    const {stir,k}=game
    if(k.shown)for(let i=0;i<k.dough.n;i++)assert.ok(Math.hypot(k.dough.x[3*i]-table.x,k.dough.x[3*i+2]-table.z)<.30,'a point left the basin')
    if(stir.part!=='out')assert.deepEqual([stir.tub.position.x,stir.tub.position.z],[table.x,table.z])
    // While it is under way both mittens are at its rim.
    else if(stir.tub.position.y>table.top+.10)for(const h of k.hands)assert.ok(h.at.distanceTo(stir.tub.position)<.48,'a hand is '+h.at.distanceTo(stir.tub.position).toFixed(2)+' m away')
  }
  const w=takes('mix',{throttle:1},watch)
  within(w.t,20,32,'stirring with W')
  assert.equal(w.game.stir.caught,2)
  const {x,y,z}=w.game.stir.tub.position
  assert.deepEqual([x,y,z],[bench.x,bench.top,bench.z])
  within(takes('mix',{}).t,36,54,'stirring without a key')
})

test('when the whisk is out the batter runs level, on Low and on High',()=>{
  const back=holdGraphics()
  try {
    for(const quality of ['low','high'] as const) {
      activateGraphics({quality})
      const {game}=bake(),{k,stir}=game,tops=Array<number>(4)
      game.skipTo('mix')
      play(game,60,{throttle:1},()=>game.station!==stir,()=>{
        if(!k.shown||stir.part!=='out')return
        tops.fill(0)
        for(let i=0;i<k.dough.n;i++){const r=Math.floor(Math.hypot(k.dough.x[3*i]-table.x,k.dough.x[3*i+2]-table.z)/.05);if(r<4)tops[r]=Math.max(tops[r],k.dough.x[3*i+1])}
      })
      assert.ok(Math.max(...tops)-Math.min(...tops)<.04,quality+': '+tops.map(v=>v.toFixed(3)).join())
      game.dispose()
    }
  } finally {back()}
})

test('whoever only leans on left or right is helped as if he touched nothing, from either seat',()=>{
  for(const part of ['mix','fry'] as const)for(const steer of [1,-1]) {
    const {game}=bake()
    game.skipTo(part)
    let began=-1
    const t=play(game,120,{steer},()=>game.station.id!==part,()=>{if(began<0&&(part==='mix'?game.stir.milk>.05:game.fry.n>0))began=game.clock})
    assert.ok(began>0&&began<24,part+' began after '+began.toFixed(1)+' s')
    within(t,36,56,part+' with a direction held')
    game.dispose()
  }
  // The helper's arrow, pressed while the milk runs by itself, does not stop it.
  const hands={driver:{...still},helper:{...still}},{game}=bake(false,{seats:()=>hands})
  game.skipTo('mix')
  play(game,30,{},()=>game.stir.milk>.3)
  hands.helper={...still,steer:1}
  play(game,8,{},()=>game.stir.part!=='milk')
  assert.equal(game.stir.part,'eggs')
  game.dispose()
})

test('uneven frames and a pedal that is tapped never crush the batter',()=>{
  const back=holdGraphics()
  try {
    activateGraphics({quality:'high'})
    const {game}=bake(),{k,stir}=game
    game.skipTo('mix')
    let pairs=0,seen=0
    for(let i=0,t=0;t<240&&game.station===stir;i++) {
      const long=[8,16,33,50,100][i%5]/1000,input={...still,throttle:t%.42<.24?1:0}
      game.kit.frame(long,input);game.update(long,game.kit.pedals(input));t+=long
      if(k.shown){seen++;pairs=Math.max(pairs,k.dough.pairs);for(const v of k.dough.x)assert.ok(v===v)}
    }
    assert.ok(seen>300);assert.equal(game.station.id,'fry')
    assert.ok(pairs<30000,'the batter was crushed: '+pairs+' neighbours')
  } finally {back()}
})

test('sleeves are thin, 64 of 1280 pixels at most at the table and at the range',()=>{
  const eye=new T.Vector3(),ahead=new T.Vector3(),at=new T.Vector3(),c=new T.Vector3()
  let most=0,seen=0,tall=1,long=0,wrist=0
  const {game}=bake(false,{draw:(from,to,fov)=>{eye.copy(from);ahead.copy(to).sub(from).normalize();tall=Math.tan(fov*Math.PI/360)}}),{k}=game
  play(game,90,{throttle:1},()=>game.station.id==='top',()=>{
    for(const h of k.hands) {
      if(!h.arm.visible)continue
      const p=h.arm.geometry.getAttribute('position'),round=19,wide:number[]=[],last=new T.Vector3()
      let gone=0,shown=0;const broad:number[]=[]
      for(let i=0;i<p.count;i+=round) {
        c.set(0,0,0)
        for(let j=0;j<round-1;j++)c.add(at.fromBufferAttribute(p,i+j))
        c.divideScalar(round-1);wide.push(at.fromBufferAttribute(p,i).distanceTo(c))
        const q=k.world(c.x,c.y,c.z).sub(eye),deep=q.dot(ahead),step=i?c.distanceTo(last):0
        last.copy(c);gone+=step
        if(deep>.05&&q.addScaledVector(ahead,-deep).length()/deep<2.04*tall)shown+=step
        broad.push(wide.at(-1)!/Math.max(.05,deep))
        if(deep<.36)continue
        seen++;most=Math.max(most,720*wide.at(-1)!/(tall*deep))
      }
      // It is as long as an arm, and has a wrist.
      long=Math.max(long,shown);if(gone>.25)wrist=Math.max(wrist,Math.min(...broad.slice(3,7))/Math.max(...broad))
    }
  })
  assert.ok(seen>1000&&most<=64,most.toFixed(0)+' px')
  assert.ok(long<.9&&wrist<.92,long.toFixed(2)+' m long, the wrist '+wrist.toFixed(2)+' of the arm')
})

test('frying: one press is one thing done, the lummur are turned after they have bubbled, and nothing burns',()=>{
  const {game}=bake(),{fry}=game
  game.skipTo('fry')
  // Nobody holds anything: a tap starts one act, and it ends by itself.
  play(game,1,{});assert.equal(fry.n,0);assert.equal(fry.act,undefined)
  play(game,.1,{throttle:1});assert.equal(fry.act,'butter')
  play(game,3,{});assert.equal(fry.n,1);assert.equal(fry.act,undefined)
  const acts:string[]=[],up=[0,0,0],{first,second,blisters}=fry as unknown as {first:number[],second:number[],blisters:{mesh:T.Mesh,sizes:Float32Array}}
  // How many bubbles stand in each of the three, and whether all three have been in the air at once.
  const boils=(i:number)=>blisters.mesh.visible?blisters.sizes.slice(15*i,15*i+15).filter(r=>r>.002).length:0
  let seen=[0,0,0],together=0
  let last='',turned=0
  within(play(game,60,{throttle:1},()=>game.station.id!=='fry',()=>{
    const now=fry.act??''
    if(now&&now!==last) {
      acts.push(now)
      // Nothing is turned before it has bubbled, and nothing leaves the pan before its other side is golden.
      if(now==='toss'){for(const v of first)assert.ok(v>=2.7,'thrown after '+v.toFixed(1)+' s');assert.ok(Math.min(...seen)>5,'bubbles before the toss: '+seen.join())}
      if(now==='slide')for(const v of second)assert.ok(v>=1.5,'off the pan after '+v.toFixed(1)+' s')
    }
    if(now==='turn'&&fry.n!==turned){turned=fry.n;assert.ok(seen[turned-4]>5,'bubbles before the turn: '+seen.join());assert.ok(first[turned-4]>=2.7,'turned after '+first[turned-4].toFixed(1)+' s')}
    last=now
    if(now==='butter')seen=[0,0,0]
    if(!now||now==='pour')seen=seen.map((v,i)=>Math.max(v,boils(i)))
    if(now==='toss'&&fry.batch.list.slice(3).every(c=>c.root.visible&&c.root.position.y>range.top+.25))together++
    if(now==='turn')up[fry.n-4]=Math.max(up[fry.n-4],fry.batch.list[fry.n-4].root.position.y-range.top)
    for(const c of fry.batch.list)if(c.root.visible)assert.ok(c.root.position.y>range.top-.02,'a lumma fell through')
  }),14,28,'frying')
  assert.deepEqual(acts,['pour','pour','pour','turn','turn','turn','slide','butter','pour','pour','pour','toss','slide'])
  assert.ok(up[0]<up[1]&&up[1]<up[2],'each one higher: '+up.map(v=>v.toFixed(2)).join())
  assert.equal(fry.n,fried)
  assert.ok(together>8,'all three in the air for '+together+' pictures')
  // All six of them, also those that were thrown.
  for(const c of fry.batch.list){const {first:a,second:b}=c as unknown as {first:number,second:number};for(const v of [a,b])assert.ok(v>golden*.85&&v<=golden+1e-6,'a face is '+v.toFixed(2))}
  game.dispose()
})

test('left alone for eighteen seconds the lummur are golden',()=>{
  const {game}=bake(),{fry}=game
  game.skipTo('fry')
  play(game,40,{throttle:1},()=>fry.n===7)
  // Longer than that nobody waits: after twenty seconds the hands go on by themselves.
  const brown=(i:number)=>{const c=fry.batch.list[i] as unknown as {first:number,second:number};return [c.first,c.second]}
  play(game,18,{})
  assert.equal(fry.n,7)
  for(let i=0;i<3;i++)for(const v of brown(i))assert.ok(v>golden*.85&&v<=golden+1e-6,'a face is '+v.toFixed(2))
  game.dispose()
})

/** The mission with the kit's own clock, so that Gummi really speaks. */
function told(game:Bakery,seconds:number,hand:Hand,until?:()=>boolean) {
  let t=0
  for(;t<seconds&&!until?.();t+=dt){const drive={...still,...(typeof hand==='function'?hand(t):hand)};game.kit.frame(dt,drive);game.update(dt,drive)}
  return t
}
test('the first plate waits until he has been told that he may choose, though the pedal is still down',()=>{
  const line='lummur-top',{game}=bake(),{top}=game
  game.skipTo('top')
  told(game,20,{throttle:1},()=>game.kit.host.speaking===line)
  assert.equal(top.tops.length,0)
  told(game,20,{throttle:1},()=>game.kit.host.speaking!==line)
  assert.equal(top.phase,'choose');assert.equal(top.ask,'sides')
  // Now he presses right, once.
  told(game,.2,{throttle:1,steer:1});told(game,20,{throttle:1},()=>top.tops.length>0)
  assert.deepEqual(top.tops,['jam'])
  game.dispose()
  // Nobody chooses: it goes on by itself, and every plate gets something else.
  const other=bake().game
  other.skipTo('top')
  within(told(other,40,{throttle:1},()=>other.top.tops.length>2),10,20,'three plates')
  assert.deepEqual(other.top.tops,[...toppings])
  other.dispose()
})

test('a direction that is already down when the bowls are ready chooses, and a short press on the pedal is enough',()=>{
  const {game}=bake(),{top}=game
  game.skipTo('top')
  play(game,20,{steer:1},()=>top.phase==='choose')
  play(game,.1,{steer:1})
  play(game,.5,{});assert.equal(top.phase,'choose')
  play(game,.1,{throttle:1});play(game,.4,{})
  assert.equal(top.phase,'put')
  play(game,3,{},()=>top.tops.length>0)
  assert.deepEqual(top.tops,['jam'])
  game.dispose()
})

test('whoever comes back with the pedal down is asked before the last plate is served',()=>kept(store=>{
  const line='lummur-top',back=()=>{keepBakery({v:4,part:'top',tops:['jam','sugar'],far:0},store);return bake(true).game}
  // Down since before the door opened: neither letting go nor holding on is a choice.
  const brief=back()
  told(brief,.1,{throttle:1});told(brief,1.5,{})
  assert.equal(brief.top.phase,'choose');assert.equal(brief.top.tops.length,2)
  brief.dispose()
  // The same button closes the pause menu and stays down: after a second it is held, and still no press.
  const long=back(),{pedal}=long.k
  long.resumed();told(long,.9,{throttle:1});assert.equal(pedal.down,false)
  told(long,.2,{throttle:1});assert.equal(pedal.down,true)
  told(long,1.5,{throttle:1});assert.equal(long.top.phase,'choose');assert.equal(long.top.tops.length,2)
  long.dispose()
  const game=back(),{top}=game,waits=()=>{assert.equal(top.phase,'choose');assert.equal(top.tops.length,2)}
  told(game,5,{throttle:1},()=>game.kit.host.speaking===line);assert.equal(game.kit.host.speaking,line);waits()
  told(game,5,{throttle:1},()=>game.kit.host.speaking!==line);assert.notEqual(game.kit.host.speaking,line);waits()
  // Once he has been asked there is time for another bowl than the one that is up.
  assert.equal(toppings[pick(game)],'berries')
  told(game,.15,{throttle:1,steer:1});told(game,20,{throttle:1},()=>game.station.id!=='top')
  assert.deepEqual(top.tops,['jam','sugar','sugar'])
  game.dispose()
}))

test('no mitten leaps: from the milk to the last plate it goes every bit of its way',()=>{
  for(const rate of [30,60]) {
    const {game}=bake(),{k}=game,was=k.hands.map(h=>new T.Vector3())
    game.skipTo('mix');game.update(1/rate,still);k.hands.forEach((h,i)=>was[i].copy(h.at))
    for(let i=0;i<120*rate;i++) {
      const before=game.station.id+' '+(game.fry.act??'')
      game.update(1/rate,{...still,throttle:1})
      if(game.station.id==='feast')break
      k.hands.forEach((h,n)=>{const far=h.at.distanceTo(was[n]);was[n].copy(h.at);assert.ok(far<8/rate,(n?'red':'blue')+' goes '+far.toFixed(2)+' m in one picture at '+rate+' Hz, '+before+' to '+game.station.id+' '+(game.fry.act??''))})
    }
    assert.equal(game.top.tops.length,3)
    game.dispose()
  }
})

test('an empty mitten goes over the rim of the basin and over the lummur that are served, never through them',()=>{
  for(const rate of [30,60]) {
    const {game}=bake(),{k,fry,top}=game,lip=new T.Vector3(),own=top as unknown as {phase:string,t:number}
    game.skipTo('fry')
    let rim=9,stack=9
    for(let i=0;i<90*rate&&game.station.id!=='feast';i++) {
      game.update(1/rate,{...still,throttle:1})
      const {blue:{at:b},red:{at:r}}=k
      if(game.station===fry&&!fry.n)continue
      if(game.station===fry) {
        const x=b.x-bench.x,z=b.z-bench.z,q=Math.hypot(x,z)||1
        rim=Math.min(rim,lip.set(bench.x+x/q*.305,bench.top+.190,bench.z+z/q*.305).distanceTo(b))
      } else if(own.phase==='choose'&&!top.tops.length)for(let n=0;n<3;n++) {
        const {position:p}=top.pair(n)[1].root,side=Math.hypot(r.x-p.x,r.z-p.z)
        // The one it has just let go of lies beside it.
        if(side<.12&&(n||own.t>.1))stack=Math.min(stack,r.y-p.y)
      }
    }
    if(process.env.SAY)console.log(rate,'rim',rim.toFixed(3),'stack',stack.toFixed(3))
    assert.ok(rim>.05,'the blue palm is '+rim.toFixed(3)+' m from the rim at '+rate+' Hz')
    assert.ok(stack>.06,'the red palm is '+stack.toFixed(3)+' m over a served lumma at '+rate+' Hz')
    game.dispose()
  }
})

test('mittens and sleeves go round what lies on a table, and the lumma is laid down, not let go',()=>{
  const {game}=bake(),{k,top,feast,fry}=game,p=new T.Vector3(),was=k.hands.map(h=>h.root.quaternion.clone()),seen=k.hands.map(()=>false)
  game.skipTo('fry')
  let deep=9,twist=0,nearest=9,over=0,down=0
  const slow=1/60,hers=(feast as unknown as {hers:{root:T.Object3D}}).hers.root,own=feast as unknown as {t:number,top:number},{dish}=fry,took=new Set<number>(),beside=new Set<number>(),dressed=new Set<string>()
  for(let t=0;t<150&&!(game.station===feast&&own.t>6);t+=slow) {
    const y=hers.position.y
    game.update(slow,{...still,throttle:1})
    k.hands.forEach((h,i)=>{if(h.root.visible&&seen[i])twist=Math.max(twist,h.root.quaternion.angleTo(was[i]));seen[i]=h.root.visible;was[i].copy(h.root.quaternion)})
    if(game.station===top&&top.phase!=='come'&&top.phase!=='deal')for(const h of k.hands)if(h.arm.visible) {
      const at=h.arm.geometry.getAttribute('position')
      for(let v=0;v<at.count;v++) {
        p.fromBufferAttribute(at,v).applyMatrix4(h.arm.matrix)
        for(let n=0;n<3;n++){const c=top.pair(n)[1].root.position;if(Math.hypot(p.x-c.x,p.z-c.z)<.085){deep=Math.min(deep,p.y-c.y);over++;dressed.add(top.phase)}}
      }
    }
    // While it has one heap by the edge it keeps out of those that still lie beside it on the dish.
    const mine=game.station===top&&top.phase==='deal'?[0,1,2].find(i=>k.red.has(top.pair(i)[1].root)):undefined
    if(mine!==undefined) {
      took.add(mine)
      for(const i of [0,1,2])if(i!==mine)for(const {root:{position:c}} of top.pair(i))if(Math.hypot(c.x-dish.position.x,c.z-dish.position.z)<.2&&k.red.at.y-c.y<.10){nearest=Math.min(nearest,Math.hypot(c.x-k.red.at.x,c.z-k.red.at.z));beside.add(i)}
    }
    if(game.station===feast&&own.t>4.35&&own.t<5.95) {
      for(const h of k.hands)assert.ok(h.at.y>own.top+.02||Math.abs(h.at.z+9.4)>.46,'a mitten in the table at '+own.t.toFixed(2)+' s: '+h.at.toArray().map(v=>v.toFixed(2)))
      if(Math.abs(hers.position.y-y)>.002){down++;assert.ok(k.blue.has(hers),'the lumma goes alone at '+own.t.toFixed(2)+' s')}
    }
  }
  if(process.env.SAY)console.log('sleeve over a lumma',deep.toFixed(3),over,[...dressed],'twist',twist.toFixed(2),'beside',nearest.toFixed(3),[...took],[...beside],'laid down in',down)
  assert.ok(game.station===feast&&own.t>6,'it never came to the table outside')
  assert.ok(over>100&&dressed.has('put'),'no sleeve was ever over a plate');assert.deepEqual([...took],[2,1,0]);assert.ok(beside.size===2,'nothing lay beside what it took')
  assert.ok(down>10,'nobody saw the lumma being laid down')
  assert.ok(deep>.007,'a sleeve lies '+(.0125-deep).toFixed(3)+' m in a lumma')
  assert.ok(twist<.30,'a mitten turns '+twist.toFixed(2)+' in one picture')
  assert.ok(nearest>.13,'the red palm is '+nearest.toFixed(3)+' m from a heap it does not take')
  game.dispose()
})

test('back before the first topping, the hands are at the grill already and carry the dish over',()=>{
  kept(store=>{
    keepBakery({...readBakery(store),part:'top',tops:[],far:0},store)
    const {game}=bake(true),{k}=game,was=k.hands.map(h=>h.at.clone())
    assert.equal(game.station.id,'top')
    let most=0
    for(let i=0;i<30;i++){for(const h of k.hands)assert.ok(h.at.y>table.top,'in the table');game.update(1/60,{...still,throttle:1});k.hands.forEach((h,j)=>{most=Math.max(most,h.at.distanceTo(was[j]));was[j].copy(h.at)})}
    assert.ok(most<.12,'a mitten went '+most.toFixed(2)+' m in one picture')
    game.dispose()
  })
})

test('whatever stands on the table throws a shadow on the place where it stands, and nothing that is not there does',()=>{
  const {game}=bake(),{k,top,stir,fry}=game,seen=new Set<string>(),lifted=new Set<string>()
  const {jug,eggs}=stir as unknown as {jug:T.Group,eggs:{root:T.Group}[]},{plates,bowls}=top as unknown as {plates:T.Mesh[],bowls:T.Mesh[]}
  // What the paint is told. A ball without a radius is none.
  const told=()=>k.light.ball.slice(firstPot).filter(b=>b.w)
  assert.ok(told().length>=4,'nothing has a shadow before the first press')
  const look=()=>{
    // At the grill it is the pan, the basin and the dish, and a lumma that lies on it.
    if(game.station===fry){assert.ok(k.pots.filter(b=>b.w).length>=3);assert.deepEqual(told(),k.pots.filter(b=>b.w));return}
    const all:[string,T.Object3D][]=game.station===stir?[['basin',stir.tub],['jug',jug],...eggs.map((e,i):[string,T.Object3D]=>['egg '+i,e.root])]
      :game.station===top?[...plates.map((m,i):[string,T.Object3D]=>['plate '+i,m]),...bowls.map((m,i):[string,T.Object3D]=>['bowl '+i,m]),['dish',fry.dish]]:[]
    // An egg is in the hand or in the basin once it has been lifted: it is too small to be missed from there.
    const things=all.filter(([name,o])=>{const up=o.position.y>table.top+.06;if(up)lifted.add(name);return o.visible&&!(up&&name.startsWith('egg'))}),balls_=told()
    assert.equal(balls_.length,things.length,game.station.id+': shadows of '+balls_.length+' things, and there are '+things.map(([name])=>name))
    for(const [name,{position:o}] of things) {
      const ball=balls_.find(b=>Math.hypot(b.x-o.x,b.z-o.z)<1e-6&&Math.abs(b.y-o.y)<.13)
      assert.ok(ball,name+' throws none')
      if(name==='basin')assert.ok(Math.abs(ball.y-.09-o.y)<1e-6,'the basin is at '+o.y.toFixed(2)+' and its shadow at '+(ball.y-.09).toFixed(2))
      if(o.y>table.top+.06)continue
      seen.add(name)
      // The table right under it counts as the table: with less room below its belly it would shine there. Of the dish, which is flat, one sees none of that.
      if(name!=='dish')assert.ok(ball.y-belly*Math.abs(ball.w)>(name==='basin'?o.y:table.top)+1e-4,name+' takes the table for itself')
    }
  }
  play(game,150,{throttle:1},()=>game.station.id==='feast',look)
  look()
  assert.equal(game.station.id,'feast')
  assert.deepEqual([...seen].sort(),['basin','bowl 0','bowl 1','bowl 2','dish','egg 0','egg 1','jug','plate 0','plate 1','plate 2'])
  assert.ok(['basin','jug','egg 0','egg 1','bowl 0','bowl 1','bowl 2'].every(name=>lifted.has(name)),'lifted were only '+[...lifted])
  game.dispose()
})

test('iron is hard: lummur slide over the rim of the pan, and the slice comes in over it and beside them',()=>{
  for(const rate of [30,60,120]) {
    const {game}=bake(),{fry}=game,own=fry as unknown as {pan:T.Object3D,slice:{root:T.Object3D},t:number,flying(i:number):boolean},p=new T.Vector3(),pan=new T.Matrix4()
    game.skipTo('fry')
    let slid=0,cut=0
    for(let i=0;i<60*rate&&game.station===fry;i++) {
      game.update(1/rate,{...still,throttle:1})
      if(game.station!==fry)break
      own.pan.updateMatrix();pan.copy(own.pan.matrix).invert()
      if(fry.act==='slide')for(const c of fry.batch.list)if(c.root.visible) {
        const r=p.copy(c.root.position).applyMatrix4(pan).setY(0).length(),{y}=p.copy(c.root.position).applyMatrix4(pan)
        // A lumma is .0125 m thick each way, the floor .012 m and the rim .056 m high.
        if(r<.16)assert.ok(y>.0244,'in the floor of the pan: '+y.toFixed(3)+' at '+r.toFixed(2)+', '+own.t.toFixed(2)+' s')
        else if(r<.30&&p.x>0)assert.ok(y>.058,'in the rim of the pan: '+y.toFixed(3)+' at '+r.toFixed(2)+', '+own.t.toFixed(2)+' s')
        slid++
      }
      if(fry.act!=='turn')continue
      own.slice.root.updateMatrix()
      for(const x of [-.054,.054])for(const z of [-.056,.056]) {
        p.set(x,.001,z).applyMatrix4(own.slice.root.matrix).applyMatrix4(pan);const r=Math.hypot(p.x,p.z)
        assert.ok(r>.27||p.y>(r<.215?.011:r>.235?.052:.018),'the slice is in the pan: '+p.y.toFixed(3)+' at '+r.toFixed(3)+', '+own.t.toFixed(2)+' s, '+rate+' Hz')
        cut++
      }
      // Its middle never stands in one that still lies there.
      for(const c of fry.batch.list.slice(0,3)){const s=own.slice.root.position,q=c.root.position;if(q.y<range.top+.045&&own.t<.74)assert.ok(s.y>q.y+.02||Math.hypot(s.x-q.x,s.z-q.z)>.09,'the slice is in a lumma at '+own.t.toFixed(2)+' s')}
    }
    assert.ok(slid>rate*8&&cut>rate*8,slid+' '+cut)
    game.dispose()
  }
})

test('a ladle of batter lies on the iron from the first drop',()=>{
  const {game}=bake(),{fry}=game
  game.skipTo('fry')
  let seen=0
  play(game,12,{throttle:1},()=>fry.n===4,()=>{
    if(fry.act!=='pour')return
    const c=fry.batch.list[fry.n-1],bottom=c.root.position.y-.0125*c.root.scale.y
    if(c.root.visible){seen++;assert.ok(Math.abs(bottom-range.top-.014)<1e-6,'it floats '+((bottom-range.top-.014)*1000).toFixed(1)+' mm over the pan')}
  })
  assert.ok(seen>10)
  game.dispose()
})

test('whoever comes back to the whisk has it in his hand',()=>kept(store=>{
  for(const [far,hand] of [[2.5,{throttle:1}],[3,{}]] as const) {
    keepBakery({v:4,part:'mix',tops:[],far},store)
    const {game}=bake(true),whisk=(game.stir as unknown as {whisk:T.Object3D}).whisk,grip=new T.Vector3()
    play(game,.6,hand,undefined,()=>{const off=grip.set(0,.245,0).applyEuler(whisk.rotation).add(whisk.position).distanceTo(game.k.red.at);assert.ok(off<.12,'the whisk is '+off.toFixed(2)+' m from the hand')})
    game.dispose()
  }
}))

test('a pedal that is held through the pause goes on after a second, from whichever seat, and also when the two have changed places',()=>{
  const hands={driver:{...still,throttle:1},helper:{...still}},{game}=bake(false,{seats:()=>hands}),{stir}=game
  game.skipTo('mix');play(game,3,{})
  const milk=stir.milk
  assert.ok(milk>.1);game.resumed();play(game,3.5,{});assert.ok(stir.milk>milk+.05)
  // Let go in the pause, and pressed again to close the menu.
  game.skipTo('mix');play(game,1.6,{});const rest=stir.milk
  assert.ok(rest>.02);game.resumed();play(game,.2,{});hands.driver={...still};play(game,1,{});assert.ok(stir.milk<rest+.03)
  game.skipTo('mix')
  hands.driver={...still,throttle:1};play(game,.5,{});game.resumed();[hands.driver,hands.helper]=[hands.helper,hands.driver]
  play(game,3.5,{});assert.ok(stir.milk>.1)
  game.dispose()
})

test('the button that closes the pause menu tips no bowl and begins nothing',()=>{
  const {game}=bake(),{top,fry}=game
  game.skipTo('fry');play(game,1.5,{})
  game.resumed();play(game,.6,{throttle:1});assert.equal(fry.act,undefined);assert.equal(fry.n,0)
  play(game,.1,{});play(game,.1,{throttle:1});assert.equal(fry.act,'butter')
  game.skipTo('top');play(game,20,{},()=>top.phase==='choose');play(game,6,{})
  game.resumed();play(game,.6,{throttle:1});play(game,1,{});assert.equal(top.phase,'choose')
  play(game,.1,{});play(game,.1,{throttle:1});play(game,.3,{})
  assert.equal(top.phase,'put')
  game.dispose()
})

test('a stick that trembles half way goes one bowl on, and the newest push counts from either seat',()=>{
  const hands={driver:{...still},helper:{...still}},{game}=bake(false,{seats:()=>hands}),{top}=game
  game.skipTo('top');play(game,20,{},()=>top.phase==='choose')
  const before=pick(game)
  for(const steer of [.3,.6,.48,.57,.42,.6,.5]){hands.driver={...still,steer};play(game,.1,{})}
  assert.equal(pick(game),before+1)
  // The child leans on it to the right; the other one goes back to the left, and once more.
  for(let i=0;i<2;i++){hands.helper={...still,steer:-1};play(game,.15,{});hands.helper={...still};play(game,.15,{})}
  assert.equal(pick(game),(before+toppings.length-1)%toppings.length)
  game.dispose()
})

test('a push counts once: not again when the seats change places, nor when the other one has pushed while a bowl was tipped',()=>{
  const hands={driver:{...still},helper:{...still}},{game}=bake(false,{seats:()=>hands}),{top}=game
  game.skipTo('top');play(game,20,{},()=>top.phase==='choose')
  hands.driver={...still,steer:1};play(game,.3,{});assert.equal(toppings[pick(game)],'jam')
  game.resumed();[hands.driver,hands.helper]=[hands.helper,hands.driver];play(game,.5,{});assert.equal(toppings[pick(game)],'jam')
  hands.driver={...still,throttle:1};play(game,3,{},()=>top.phase==='put')
  hands.driver={...still,steer:-1};play(game,.2,{});hands.driver={...still}
  play(game,3,{},()=>top.phase==='choose');play(game,.3,{});assert.equal(toppings[pick(game)],'sugar')
  game.dispose()
})

test('one seat holds the pedal and the other one still goes two bowls on',()=>{
  const hands={driver:{...still,throttle:1},helper:{...still}},{game}=bake(false,{seats:()=>hands}),{top}=game
  const run=(seconds:number,until?:()=>boolean)=>{for(let t=0;t<seconds&&!until?.();t+=dt){game.kit.frame(dt,hands.driver);game.update(dt,hands.driver)}}
  game.skipTo('top')
  run(20,()=>game.kit.host.speaking==='lummur-top');run(1.2)
  for(let i=0;i<2;i++){hands.helper={...still,steer:1};run(.15);hands.helper={...still};run(.15)}
  assert.equal(top.phase,'choose')
  run(20,()=>top.tops.length>0)
  assert.deepEqual(top.tops,['berries'])
  game.dispose()
})

test('a stick that is only leaned on keeps nobody from choosing',()=>{
  const hands={driver:{...still,steer:.4},helper:{...still,steer:1}},{game}=bake(false,{seats:()=>hands}),{top}=game
  game.skipTo('top')
  play(game,20,{},()=>top.phase==='choose');play(game,.2,{})
  assert.equal(toppings[pick(game)],'jam')
  game.dispose()
})

test('the stick is let go while a bowl is tipped: the next push chooses for the next plate',()=>{
  const {game}=bake(),{top}=game
  game.skipTo('top');play(game,20,{},()=>top.phase==='choose')
  play(game,.4,{steer:1});play(game,2,{steer:1,throttle:1},()=>top.phase==='put')
  play(game,.6,{});play(game,3,{steer:-1},()=>top.phase==='choose')
  assert.equal(toppings[pick(game)],'sugar')
  play(game,.2,{steer:-1})
  assert.equal(toppings[pick(game)],'berries')
  game.dispose()
})

test('whoever comes back finds Gummi in his place',()=>kept(store=>{
  for(const [part,far,tops] of [['mix',1.2,[]],['fry',5,[]],['top',0,['jam']]] as const) {
    keepBakery({v:4,part,tops:[...tops],far},store)
    const {game}=bake(true),{position}=game.k.gummi.root,x=position.x
    play(game,1,{});assert.ok(Math.abs(position.x-x)<.05,part+': he walks '+(position.x-x).toFixed(2)+' m')
    game.dispose()
  }
}))

test('back at the range the lens stands there in the first picture, and what was golden still is',()=>kept(store=>{
  keepBakery({v:4,part:'fry',tops:[],far:7},store)
  const eyes:T.Vector3[]=[],{game}=bake(true,{draw:from=>{eyes.push(from.clone())}})
  play(game,.2,{})
  for(const e of eyes)assert.ok(e.distanceTo(eyes[0])<.02,'the lens starts '+e.distanceTo(eyes[0]).toFixed(2)+' m away')
  for(let i=0;i<3;i++){const {first}=game.fry.batch.list[i] as unknown as {first:number};assert.ok(first>golden*.99,'the face is '+first.toFixed(2))}
  game.dispose()
}))

test('a tool is where the mitten is that holds it, and moves only when it is held',()=>{
  for(const rate of [30,60,120]) {
    const {game}=bake(),{fry,k}=game
    type Held={root:T.Object3D,grip:T.Vector3,palm:T.Vector3}
    const own=fry as unknown as {ladle:Held,slice:Held,pan:T.Object3D},seen={pour:0,turn:0},spot=new T.Vector3()
    // From the palm to where it belongs on the handle.
    const gap=({root,grip,palm}:Held,at:T.Vector3)=>spot.copy(grip).applyEuler(root.rotation).add(root.position).add(palm).distanceTo(at)
    game.skipTo('mix')
    // On the rail with the copper pans.
    assert.ok(own.ladle.root.position.distanceTo(new T.Vector3(-.13,1.019,-2.55))<.06,own.ladle.root.position.toArray().join())
    game.skipTo('fry')
    const was=[own.ladle.root.position.clone(),own.slice.root.position.clone()]
    for(let i=0;i<60*rate&&game.station===fry;i++) {
      game.update(1/rate,{...still,throttle:1})
      if(game.station!==fry)break
      const {act}=fry,both=act==='toss'||act==='slide'
      for(const [n,[tool,hand]] of ([[own.ladle,k.blue],[own.slice,k.red]] as const).entries()) {
        const p=tool.root.position,went=p.distanceTo(was[n]);was[n].copy(p)
        if(went<.002)continue
        assert.ok(!both,'a tool moves while both hands have the pan')
        assert.ok(gap(tool,hand.at)<.03,(n?'slice':'ladle')+' goes alone at '+rate+' Hz, '+gap(tool,hand.at).toFixed(3)+' m')
        if(act==='pour'&&!n)seen.pour++
        if(act==='turn'&&n)seen.turn++
      }
      const s=own.slice.root.position
      if(Math.hypot(s.x-1.65,s.z+2.25)<.20)assert.ok(s.y>range.top+.014,'the slice is in the iron')
      assert.ok(own.pan.position.y>=range.top,'the pan is in the hob')
      if(both&&Math.abs(own.pan.position.y-range.top-.002)>.004)for(const h of k.hands)assert.ok(h.has(own.pan),'nobody lifts the pan')
    }
    assert.ok(seen.pour>rate*3&&seen.turn>rate*1.5,JSON.stringify(seen))
    game.dispose()
  }
})

test('the butter falls alike at every frame rate, and is down when it hisses',()=>{
  const fall=(rate:number)=>{
    const {game,calls}=bake(),{fry}=game,own=fry as unknown as {pat:T.Object3D,t:number},high:number[]=[]
    game.skipTo('fry')
    let last=9,hiss=0
    for(let i=0;i<4*rate&&!hiss;i++) {
      game.update(1/rate,{...still,throttle:1})
      const y=own.pat.position.y
      if(fry.act==='butter'&&own.t>.86){assert.ok(y<=last+1e-9);last=y}
      if(calls.includes('sizz'))hiss=y
      if(fry.act==='butter'&&Math.abs(own.t*30-Math.round(own.t*30))<1e-4)high[Math.round(own.t*30)]=y
    }
    assert.ok(Math.abs(hiss-range.top-.014)<1e-6)
    game.dispose()
    return high
  }
  const [slow,mid,fast]=[30,60,120].map(fall)
  assert.ok(slow.length>28)
  slow.forEach((y,i)=>{for(const other of [mid,fast])if(i>12&&other[i]!==undefined)assert.ok(Math.abs(other[i]-y)<1e-3,'at '+(i/30).toFixed(2)+' s '+y+' and '+other[i])})
})

test('the dish: six side by side and on top of each other, carried by its rim',()=>{
  const {game}=bake(),{fry,k,top}=game,at=Array.from({length:6},(_,i)=>fry.heap(i,new T.Vector3()))
  for(let i=0;i<6;i++)for(let j=0;j<i;j++){const d=Math.hypot(at[i].x-at[j].x,at[i].z-at[j].z);assert.ok(j===i-3?d<1e-9&&at[i].y-at[j].y>.0249:d>.184,i+' lies in '+j)}
  game.skipTo('top')
  let moved=0,last=fry.dish.position.x
  play(game,10,{},()=>top.phase!=='come',()=>{
    const {x}=fry.dish.position
    if(Math.abs(x-last)>.004){moved++;for(const h of k.hands)assert.ok(Math.abs(Math.abs(h.at.x-x)-.275)<.05,'a hand is '+(h.at.x-x).toFixed(2)+' m to the side')}
    last=x
  })
  assert.ok(moved>20)
  game.dispose()
})

test('when it is over every shape of the kitchen is freed, also the one the bite put away',()=>{
  for(const eaten of [false,true]) {
    const root=new T.Group(),{game}=bake(false,{root}),freed=new Set<T.BufferGeometry>(),all=new Set<T.BufferGeometry>()
    if(eaten){game.skipTo('feast');play(game,6,{});assert.ok(game.fry.batch.list[3].bitten)}
    const third=game.fry.batch.list[3] as unknown as {whole:T.BufferGeometry,eaten:T.BufferGeometry}
    // The guests and the dogs as well.
    root.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Points)all.add(o.geometry)});assert.ok(root.children.length>1);all.add(third.whole).add(third.eaten)
    for(const g of all)g.addEventListener('dispose',()=>freed.add(g))
    game.dispose();clearAway(root)
    assert.ok(all.size>20);assert.equal(freed.size,all.size)
  }
})

/** Chooses these, one after the other, with single presses. */
function choose(game:Bakery,want:readonly Topping[]) {
  let up=true
  play(game,60,()=>{
    const {phase,tops}=game.top
    if(phase!=='choose')return {}
    if(toppings[pick(game)]===want[tops.length]&&up)return {throttle:1}
    up=!up
    return {steer:up?0:1}
  },()=>game.station.id!=='top'||game.top.tops.length>=want.length&&game.top.phase!=='put')
}
test('what he put on a plate stays on it: on the table, after quitting, and at the feast',()=>kept(store=>{
  const want=['berries','jam','berries'] as const,on=(game:Bakery)=>[0,1,2].map(i=>game.top.pair(i)[1].topping)
  const {game}=bake()
  game.skipTo('top');choose(game,want)
  assert.deepEqual(on(game),want)
  assert.deepEqual(readBakery(store).tops,want)
  play(game,20,{},()=>game.station.id==='feast')
  assert.deepEqual(on(game),want)
  game.dispose()
  const again=bake(true).game
  assert.equal(again.station.id,'feast')
  assert.deepEqual(on(again),want)
  again.dispose()
}))

test('whoever leaves in the middle of a part and comes back finds his work as he left it',()=>kept(store=>{
  // Until when he works, and what is there when he is back.
  const stops:[Part,(game:Bakery)=>boolean,(game:Bakery)=>void][]=[
    ['mix',b=>b.stir.milk>.6,b=>{assert.equal(b.stir.part,'milk');assert.ok(b.stir.milk>.3)}],
    ['mix',b=>b.stir.caught===1&&b.stir.part==='eggs',b=>{assert.equal(b.stir.part,'eggs');assert.equal(b.stir.caught,1)}],
    ['mix',b=>b.stir.part==='stir'&&b.stir.far>2.5,b=>{assert.equal(b.stir.part,'stir');assert.equal(b.stir.caught,2);assert.ok(b.stir.far>2.4)}],
    ['mix',b=>b.stir.part==='out',b=>assert.ok(b.stir.far>2.9)],
    ['fry',b=>b.fry.n===3,b=>assert.ok(b.fry.n>=3&&b.fry.batch.list[0].root.visible)],
    ['fry',b=>b.fry.n===6,b=>assert.ok(b.fry.n>=6)],
    ['fry',b=>b.fry.n===10,b=>{assert.ok(b.fry.n>=10);assert.equal(b.fry.batch.list.filter(c=>c.root.visible).length,b.fry.n-9+3)}],
  ]
  for(const [part,until,then] of stops) {
    const {game}=bake()
    game.skipTo(part);play(game,60,{throttle:1},()=>until(game));play(game,1.1,{})
    assert.equal(game.station.id,part)
    game.dispose()
    const {game:again}=bake(true)
    assert.equal(again.station.id,part);assert.equal(again.phase,'drive',part+' begins with the film again')
    play(again,.05,{});then(again)
    // And it goes on from there to the next part.
    play(again,60,{throttle:1},()=>again.station.id!==part)
    assert.notEqual(again.station.id,part,part+' never ended')
    again.dispose()
    // Beginning anew is a new batter.
    const {game:anew}=bake(false)
    assert.equal(anew.station.id,'mix');assert.equal(readBakery(store).far,0)
    anew.dispose()
  }
}))

test('back at the table he is asked again while a plate is bare, and not when all three are dressed',()=>kept(store=>{
  for(const tops of [['jam'],['jam','sugar','berries']] as const) {
    keepBakery({v:4,part:'top',tops:[...tops],far:0},store)
    const {game}=bake(true),said:string[]=[]
    told(game,9,()=>{const now=game.kit.host.speaking;if(now&&!said.includes(now))said.push(now);return {}},()=>game.station.id!=='top')
    assert.equal(said.includes('lummur-top'),tops.length<3,said.join())
    game.dispose()
  }
}))

test('the end: one bite out of her lumma, nine seconds, no number',()=>{
  const {game,ends,calls}=bake()
  game.skipTo('feast')
  within(play(game,30,{},()=>game.phase==='outro'),8,10,'the table')
  assert.equal(calls.filter(c=>c==='chomp').length,1)
  assert.equal(calls.some(c=>c.startsWith('cue')),false)
  assert.deepEqual(game.fry.batch.list.map(c=>c.bitten),[false,false,false,true,false,false])
  assert.deepEqual(ends.map(e=>e[1]),[undefined])
  play(game,2,{})
  game.dispose()
})

test('either seat does the same thing',()=>{
  for(const seat of ['driver','helper'] as const) {
    const hands={driver:{...still},helper:{...still}}
    const {game}=bake(false,{seats:()=>hands})
    game.skipTo('fry')
    hands[seat]={...still,throttle:1};play(game,.2,{})
    assert.equal(game.fry.act,'butter',seat)
    hands[seat]={...still}
    game.skipTo('top')
    play(game,20,{},()=>game.top.phase==='choose')
    const before=pick(game)
    hands[seat]={...still,steer:1};play(game,.3,{})
    hands[seat]={...still};play(game,.2,{})
    assert.equal(pick(game),before+1)
    hands[seat]={...still,throttle:1};play(game,.5,{})
    assert.equal(game.top.phase,'put')
    game.dispose()
  }
})

/** An audio context that only writes down what is made and what every gain is told to become. */
function silentRoom() {
  const made:string[]=[],goals:number[]=[],ends:number[]=[]
  const param=(told=false)=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){},setTargetAtTime(v:number){if(told)goals.push(v)}})
  const node=(name:string)=>()=>{made.push(name);return {gain:param(true),frequency:param(),Q:param(),pan:param(),delayTime:param(),connect(to:unknown){return to},disconnect(){},start(){},stop(at?:number){if(at!==undefined)ends.push(at)}}}
  const ctx={currentTime:0,sampleRate:8000,createGain:node('gain'),createBiquadFilter:node('filter'),createDelay:node('delay'),createStereoPanner:node('pan'),createBufferSource:node('clip'),createOscillator:node('tone'),createBuffer:(_c:number,n:number)=>({getChannelData:()=>new Float32Array(n)})}
  return {ctx:ctx as unknown as AudioContext,made,goals,ends}
}
test('every sound of the kitchen is a noise and none is a tone; with the fire low nothing crackles, and outdoors it is silent',()=>{
  const idle=bake().game;let low=1
  Object.assign(idle.k,{sound:()=>new Proxy({} as BakerySound,{get:(_t,name)=>name==='frame'?(_dt:number,h:Hum)=>{low=h.fire}:()=>{}})})
  idle.skipTo('top');play(idle,1,{});idle.dispose()
  assert.ok(low>.05&&low<.2,'the fire of a kitchen where nobody fries: '+low)
  const {ctx,made,goals,ends}=silentRoom(),noise=new BakeryNoise(ctx,{} as AudioNode),before=made.length,clips=6
  assert.equal(made.filter(m=>m==='tone').length,0)
  assert.equal(made.filter(m=>m==='clip').length,clips)
  for(let i=0;i<120;i++)noise.frame(1/60,{fire:0,pour:0,fry:0})
  assert.equal(made.length,before)
  assert.ok(goals.every(v=>v===0))
  for(let i=0;i<600;i++)noise.frame(1/60,{fire:low,pour:0,fry:0})
  assert.equal(made.length,before)
  // What is touched, and what fries: noise as well, and over in about a second.
  const touched:readonly (()=>void)[]=[()=>noise.slap(.9,.2),()=>noise.slap(.15),()=>noise.clink(1),()=>noise.crack(),()=>noise.sizz(1),()=>noise.chomp(1)]
  for(const touch of touched){const was=made.length;touch();assert.ok(made.length>was)}
  for(let i=0;i<600;i++)noise.frame(1/60,{fire:.3,pour:1,fry:1})
  assert.equal(made.filter(m=>m==='tone').length,0)
  assert.ok(ends.length>20&&Math.max(...ends)<1.1,'a sound lasts '+Math.max(...ends).toFixed(2)+' s')
  const {game}=bake(),{k}=game,heard:number[]=[]
  game.skipTo('feast')
  const quiet=new Proxy({} as BakerySound,{get:(_t,name)=>name==='frame'?(_dt:number,h:Hum)=>{heard.push(h.fire,h.pour,h.fry)}:()=>{}})
  Object.assign(k,{sound:()=>quiet})
  play(game,4,{})
  assert.ok(heard.length>100&&heard.every(v=>v===0))
  game.dispose()
})

test('every line in both languages, and the recorded ones say what the recording says',()=>{
  const lines=Object.entries(lummurWords)
  assert.equal(lines.length,7)
  for(const [id,line] of lines) {
    assert.ok(line.is.length>3&&line.en.length>3&&line.is.length<=(id==='lummur-open'?60:44),id)
    assert.equal(storyVoiceClips[id]?.text,line.is,id)
    // Gummi says all of it, in the recording and under the picture.
    assert.deepEqual([line.who,storyVoiceClips[id]?.speaker],['gummi','gummi'],id)
  }
})

test('butter that has melted stays melted, however long it takes',()=>{
  const {game}=bake(),own=game.fry as unknown as {fat:T.Mesh}
  game.skipTo('fry');play(game,.2,{throttle:1});play(game,3,{})
  let t=0
  for(let i=0;i<7;i++){t+=play(game,15.5,{});assert.ok(own.fat.visible,'gone after '+t.toFixed(0)+' s');if(i<6)play(game,.1,{throttle:1})}
  assert.equal(game.fry.n,7);assert.ok(t>100)
  game.dispose()
})

test('a ladle that waits leans on the rim of the basin, and all of its own rim is out of the batter',()=>{
  const {game}=bake(),{fry,stir}=game,seen=new Set<number>(),p=new T.Vector3()
  const {ladle}=fry as unknown as {ladle:{root:T.Group,to:T.Vector4}},{tub,batter}=stir as unknown as {tub:T.Object3D,batter:T.Mesh}
  const [shape]=ladle.root.children as T.Mesh[],at=shape.geometry.getAttribute('position')
  game.skipTo('fry')
  for(let i=0;i<60*60&&game.station===fry;i++) {
    game.update(1/60,{...still,throttle:1})
    const {root,to}=ladle
    if(game.station!==fry||fry.act!=='turn'&&fry.act!=='toss'||root.position.distanceTo(p.set(to.x,to.y,to.z))>.002)continue
    if(seen.has(fry.n))continue
    seen.add(fry.n);root.updateWorldMatrix(true,true);tub.updateWorldMatrix(true,true)
    // In the basin's own place: its foot is at 0, and its inner rim .281 m wide at .185 m.
    const top=batter.position.y+.112;let rim=9,foot=9,lean=9
    for(let j=0;j<at.count;j++) {
      const y=at.getY(j),wide=Math.hypot(at.getX(j),at.getZ(j))
      tub.worldToLocal(shape.localToWorld(p.fromBufferAttribute(at,j)))
      if(y>.004&&y<.010&&wide>.048&&wide<.058)rim=Math.min(rim,p.y)
      foot=Math.min(foot,p.y)
      if(Math.abs(p.y-.19)<.03&&y>.05)lean=Math.min(lean,Math.abs(.281-Math.hypot(p.x,p.z)))
    }
    assert.ok(rim>top,'its rim is '+((top-rim)*1000).toFixed(0)+' mm under the batter')
    assert.ok(foot>.018,'it goes through the bottom of the basin: '+foot.toFixed(3))
    assert.ok(lean<.012,'it leans on nothing, '+(lean*1000).toFixed(0)+' mm from the rim')
  }
  // Three are turned one by one, and the other three with a toss.
  assert.ok(seen.size>=4&&Math.max(...seen)>6,[...seen].join())
  game.dispose()
})
