import assert from 'node:assert/strict'
import test from 'node:test'
import { Color, ConeGeometry, Group, LatheGeometry, Mesh, Raycaster, SphereGeometry, Vector3, type Material, type Object3D } from 'three'
import { deltaE, tapeYellow, tapeZone } from '../src/arena-signal'
import { cars, makeTune } from '../src/cars'
import { drivingSurface } from '../src/field-session'
import type { FieldContext } from '../src/field'
import { setLanguage, isIcelandic } from '../src/i18n'
import { Plough, ploughPanel } from '../src/plough'
import { bladeSteel, snowSkittle } from '../src/plough-world'
import { hornAnswer } from '../src/story-horn'
import { road624 } from '../src/road-624'
import { atlasIds, atlasPlace } from '../src/story-atlas'
import { valleySites } from '../src/valley-sites'
import { miniDocument, shownText } from './mini-dom'
import { digitsIn } from './visible-text'
import { PloughPlay, ploughKey, ploughOutro, ploughTuning, readPlough, roadEnd, routeAt, type PloughInput } from '../src/plough-play'

const massey=cars.find(c=>c.id==='massey')!
const idle:PloughInput={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
function memory() {
  const data=new Map<string,string>()
  return {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v)}}
}
type Policy=(play:PloughPlay)=>Partial<PloughInput>
type Run={play:PloughPlay,lampOrder:number[],bumps:Map<number,number>,bettyEarly:boolean,parkedAt:number,outroAt:number}

function drive(policy:Policy,hz:number,store=memory(),limit=400):Run {
  const play=new PloughPlay(massey,makeTune(massey),store)
  const lampOrder:number[]=[],bumps=new Map<number,number>()
  let bettyEarly=false,parkedAt=-1,outroAt=-1
  const dt=1/hz
  for(let f=0;f<limit*hz && play.phase!=='done';f++) {
    const press=play.phase==='outro' && play.time-outroAt>3 && f%hz===0
    play.update(dt,{...idle,...(play.phase==='drive'?policy(play):{}),item:press})
    if(!play.parked && play.bettyOut)bettyEarly=true
    for(const e of play.events) {
      if(e.type==='lamp')lampOrder.push(e.lamp)
      if(e.type==='bite')bumps.set(e.drift,(bumps.get(e.drift)??0)+1)
      if(e.type==='burst' && e.size==='big' && !e.gold)bumps.set(e.drift,(bumps.get(e.drift)??0)+1)
      if(e.type==='parked'){parkedAt=play.time;outroAt=play.time}
    }
  }
  return {play,lampOrder,bumps,bettyEarly,parkedAt,outroAt}
}

const pedal:Policy=()=>({throttle:1})
// A grandparent at the wheel times the boost into each big drift.
const afi:Policy=play=>{
  const next=play.nextDrift
  const near=!!next && next.size==='big' && next.s-play.s<26 && next.s-play.s>4
  return {throttle:1,boost:near}
}

for(const hz of [30,60,120]) {
  test(`pedal alone clears the road at ${hz} Hz, each big drift in three bumps or fewer`,()=>{
    const {play,bumps,bettyEarly,parkedAt}=drive(pedal,hz)
    assert.equal(play.phase,'done')
    assert.ok(parkedAt>0)
    assert.equal(play.bigDrifts.length,5)
    for(const d of play.bigDrifts) {
      assert.ok(d.gone,`big drift ${d.index} still stands`)
      const n=bumps.get(d.index)??0
      assert.ok(n>=1 && n<=3,`big drift ${d.index} took ${n} bumps`)
    }
    assert.ok(play.drifts.every(d=>d.gone))
    assert.equal(bettyEarly,false)
  })
}

test('the same pedal run gives the same road at 30, 60 and 120 Hz',()=>{
  const runs=[30,60,120].map(hz=>drive(pedal,hz).play)
  const shape=(p:PloughPlay)=>p.drifts.map(d=>[d.bites,d.gold])
  assert.deepEqual(shape(runs[0]),shape(runs[2]))
  assert.deepEqual(shape(runs[1]),shape(runs[2]))
})

for(const hz of [30,60,120]) {
  test(`a timed boost bursts all five big drifts in one hit at ${hz} Hz`,()=>{
    const {play}=drive(afi,hz)
    assert.equal(play.gold,5)
    assert.ok(play.bigDrifts.every(d=>d.gold && d.bites===0))
    assert.equal(play.phase,'done')
  })
}

// A four-year-old with the stick under his thumb: pedal and any stick
// position still clear the road and park at Sæból.
const stick=(steer:number):Policy=>()=>({throttle:1,steer})
for(const hz of [30,60,120]) {
  for(const steer of [-1,1,.2]) {
    test(`pedal with the stick held at ${steer} still gets to Sæból at ${hz} Hz`,()=>{
      const {play,parkedAt}=drive(stick(steer),hz,memory(),300)
      assert.ok(parkedAt>0,`stalled at ${play.s.toFixed(0)} m`)
      assert.equal(play.phase,'done')
      assert.ok(play.drifts.every(d=>d.gone))
    })
  }
}

test('a drift nobody hit is no dead end: the tractor arrives and the drift sinks with the lights',()=>{
  const play=new PloughPlay(massey,makeTune(massey),memory())
  // Put the last big drift out of the blade's reach, as if steered round.
  for(const q of play.drifts.at(-1)!.slices)(q as {s:number}).s+=2000
  let sank=false
  for(let f=0;f<60*300 && play.phase!=='done';f++) {
    play.update(1/60,{...idle,throttle:play.phase==='drive'?1:0,item:play.phase==='outro'})
    sank||=play.events.some(e=>e.type==='sink' && e.drift===play.drifts.length-1)
  }
  assert.equal(play.phase,'done')
  assert.ok(sank)
  assert.ok(play.drifts.every(d=>d.gone))
})

test('steering by hand lifts the cap enough to burst a big drift in one go',()=>{
  // Hold a hand on the wheel: follow the road, never under the manual threshold.
  const hand:Policy=play=>{
    const ahead=routeAt(play.route,play.s+9+Math.abs(play.run.speed)*.6)
    const err=Math.atan2(Math.sin(Math.atan2(ahead.x-play.run.x,play.run.z-ahead.z)-play.run.yaw),
      Math.cos(Math.atan2(ahead.x-play.run.x,play.run.z-ahead.z)-play.run.yaw))
    const steer=Math.max(-1,Math.min(1,2.4*err))
    return {throttle:1,steer:Math.abs(steer)<.1?(steer<0?-.1:.1):steer}
  }
  const {play}=drive(hand,60)
  assert.ok(play.gold>=1,`hand steering burst ${play.gold}`)
  assert.ok(ploughTuning.manualCap>=ploughTuning.burstSpeed && ploughTuning.guidedCap<ploughTuning.burstSpeed)
})

// Distance from (x, z) to road 624's centre line near the plough's stretch.
function off624(x:number,z:number) {
  let best=Infinity
  for(let d=8100;d<=roadEnd;d+=.5) {
    const {position:p}=road624.at(d)
    best=Math.min(best,Math.hypot(p.x-x,p.z-z))
  }
  return best
}

test('the route follows road 624 to its surveyed end, then the farm track',()=>{
  const play=new PloughPlay(massey,makeTune(massey),memory())
  const {route}=play
  assert.ok(Math.abs(route.length-ploughTuning.length)<2,`route is ${route.length} m`)
  const end=road624.at(roadEnd).position,at=routeAt(route,route.road)
  assert.ok(Math.hypot(end.x-at.x,end.z-at.z)<.05,'the road part stops short of 8910 m')
  for(let s=0;s<=route.road;s+=1) {
    const p=routeAt(route,s)
    const off=off624(p.x,p.z)
    assert.ok(off<.3,`route at ${s} m is ${off.toFixed(2)} m off the road`)
  }
})

test('every lamp stands off the carriageway and clear of every drift and its tape',()=>{
  const play=new PloughPlay(massey,makeTune(massey),memory())
  const clear=road624.width/2+1
  for(const lamp of play.lamps) {
    if(lamp.s<=play.route.road)assert.ok(off624(lamp.x,lamp.z)>=clear,`lamp ${lamp.index} is ${off624(lamp.x,lamp.z).toFixed(1)} m from road 624`)
    for(let s=Math.max(0,lamp.s-30);s<=Math.min(play.route.length,lamp.s+30);s+=.5) {
      const p=routeAt(play.route,s)
      assert.ok(Math.hypot(p.x-lamp.x,p.z-lamp.z)>=clear-.05,`lamp ${lamp.index} stands in the way at ${s} m`)
    }
    for(const d of play.drifts) {
      // The tape is strung half a metre in front of the drift.
      const length=d.size==='big'?5.6:2.6
      const from=d.s-length/2-1.5,to=d.s+length/2+1
      assert.ok(lamp.s<from || lamp.s>to,`lamp ${lamp.index} at ${lamp.s} m stands inside drift ${d.index}`)
      if(d.size==='big')assert.ok(Math.abs(lamp.s-d.s)>=10,`lamp ${lamp.index} crowds big drift ${d.index}`)
    }
  }
})

test('the lamps light one by one, in order, as the road opens',()=>{
  const {play,lampOrder}=drive(pedal,60)
  assert.equal(play.lamps.length,19)
  assert.deepEqual(lampOrder,play.lamps.map(l=>l.index))
  for(let i=1;i<play.lamps.length;i++)assert.ok(play.lamps[i].s-play.lamps[i-1].s===ploughTuning.lampEvery)
})

test('Bettý stays indoors until the tractor parks, then the lights come on',()=>{
  const play=new PloughPlay(massey,makeTune(massey),memory())
  let sawLights=false
  for(let f=0;f<60*400 && play.phase==='drive';f++) {
    play.update(1/60,{...idle,throttle:1})
    assert.equal(play.bettyOut,play.parked)
    assert.equal(play.lightsOn,false)
  }
  assert.equal(play.phase,'outro')
  assert.ok(play.bettyOut)
  for(let f=0;f<60*(ploughOutro.lights+1);f++){play.update(1/60,idle);sawLights||=play.lightsOn}
  assert.ok(sawLights)
})

test('a press in the yard before the lights have run hurries nothing',()=>{
  for(const hz of [30,60,120]) {
    const play=new PloughPlay(massey,makeTune(massey),memory())
    let lightsAt=-1,cheers=0
    for(let f=0;f<hz*400 && play.phase!=='done';f++) {
      const outro=play.phase==='outro'
      play.update(1/hz,{...idle,throttle:outro?0:1,item:outro,kvitta:outro})
      if(outro)play.advance()
      if(play.lightsOn && lightsAt<0)lightsAt=play.time
      cheers=play.cheers
    }
    assert.equal(play.phase,'done')
    assert.ok(lightsAt>0)
    assert.ok(play.arrival>=ploughOutro.ready,'finished before the look back and the lights had played')
    assert.ok(play.time-lightsAt>=3.5,`lights on for only ${(play.time-lightsAt).toFixed(2)} s before the finish`)
    assert.ok(cheers>=10,'every press gets a reaction')
  }
})

test('the call never holds the tractor back, and Kvitta answers it',()=>{
  const play=new PloughPlay(massey,makeTune(massey),memory())
  for(let f=0;f<60;f++)play.update(1/60,{...idle,throttle:1})
  assert.ok(play.run.speed>2)
  assert.equal(play.answered,false)
  play.update(1/60,{...idle,kvitta:true})
  assert.equal(play.answered,true)
  const quiet=new PloughPlay(massey,makeTune(massey),memory())
  for(let f=0;f<60*(ploughTuning.callWait+1);f++)quiet.update(1/60,idle)
  assert.equal(quiet.answered,true)
})

test('a finished run records the ploughed road and keeps the best one-hit count',()=>{
  const store=memory()
  assert.deepEqual(readPlough(store),{ploughed:false,best:0})
  drive(afi,60,store)
  assert.deepEqual(readPlough(store),{ploughed:true,best:5})
  drive(pedal,60,store)
  assert.deepEqual(readPlough(store),{ploughed:true,best:5})
  store.setItem(ploughKey,'{"ploughed":true,"best":"lots"}')
  assert.deepEqual(readPlough(store),{ploughed:true,best:0})
})

test('snow skittles stand on the road after the small drift and topple when hit',()=>{
  const {play}=drive(pedal,60)
  assert.equal(play.skittles.length,6)
  assert.ok(play.toppled>=1,`toppled ${play.toppled}`)
})

test('W alone, from the first second, comes to the end by itself',()=>{
  for(const hz of [30,60]) {
    const play=new PloughPlay(massey,makeTune(massey),memory())
    let f=0
    for(;f<hz*170 && !play.finished;f++)play.update(1/hz,{...idle,throttle:1})
    assert.ok(play.finished,'not over after 170 s')
    assert.ok(play.arrival>=ploughOutro.end)
    assert.equal(play.answered,true)
  }
})

test('with no key at all the tractor sets off by itself after twenty seconds and the lights come on',()=>{
  const play=new PloughPlay(massey,makeTune(massey),memory())
  for(let f=0;f<30*19;f++)play.update(1/30,idle)
  assert.equal(play.run.speed,0)
  for(let f=0;f<30*300 && !play.finished;f++)play.update(1/30,idle)
  assert.ok(play.finished)
  assert.ok(play.drifts.every(d=>d.gone))
})

test('the HUD shows the drifts, Bettý and one key, and nothing else',t=>{
  const previous=isIcelandic()?'is':'en'
  t.after(()=>setLanguage(previous))
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    const body=miniDocument(t)
    const play=new PloughPlay(massey,makeTune(massey),memory())
    const ctx={hud:body,hint:(key:string)=>key==='boost'?'B':key==='reset'?'R':'W'} as unknown as FieldContext
    const panel=ploughPanel(ctx,play)
    const seen=new Set<string>()
    let sawCall=false,sawOne=false
    assert.ok(body.classList.contains('plough-calm'))
    for(let f=0;f<60*400 && play.phase!=='done';f++) {
      play.update(1/60,{...idle,...(play.phase==='drive'?afi(play):{})})
      if(f%6)continue
      panel.update()
      const shown=shownText(body)
      for(const text of shown)seen.add(text)
      if(play.line?.id==='b1')sawCall||=shown.includes(play.line.text)
      // One key, always the same, and none once the tractor finds its own way in.
      if(play.phase==='drive')assert.equal(body.querySelector('.story-command kbd')!.textContent,play.arriving?'':'W')
      if(play.drifts.length-play.gone===1) {
        sawOne=true
        assert.equal(body.querySelector('[data-left]')!.textContent,lang==='is'?'1 skafl eftir':'1 drift left')
      }
      assert.equal(body.querySelectorAll('[data-track] i').length,10)
      assert.equal(body.querySelectorAll('[data-track] i.past').length,play.gone)
      assert.equal(body.querySelector('button'),null)
    }
    assert.equal(play.phase,'done')
    assert.ok(sawCall,'Bettý’s call shows as a caption')
    assert.ok(sawOne,'the card reached its last drift')
    assert.ok(seen.size>8)
    assert.deepEqual(digitsIn([...seen]),[],lang)
    panel.dispose()
    assert.ok(!body.classList.contains('plough-calm'))
  }
})

test('the mission plays end to end: bursts thump, lamps chime, Bettý waits for the tractor',t=>{
  const body=miniDocument(t)
  // The tractor paints its decals on a canvas. Here every drawing call is a no-op.
  const paint:object=new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>0:paint,apply:()=>paint,set:()=>true})
  const page=document as unknown as {createElement:(tag:string)=>unknown}
  const make=page.createElement
  page.createElement=tag=>tag==='canvas'?{width:0,height:0,style:{},getContext:()=>paint}:make(tag)
  if(!('Path2D' in globalThis)) {
    Object.defineProperty(globalThis,'Path2D',{configurable:true,value:class{addPath(){}}})
    t.after(()=>Reflect.deleteProperty(globalThis,'Path2D'))
  }
  const root=new Group()
  const sounds:string[]=[]
  let ended:[string,number|undefined]|undefined
  const ctx:FieldContext={root,hud:body as unknown as HTMLElement,track:road624,light:'aurora',winter:true,car:massey,
    tune:makeTune,ground:drivingSurface(road624),draw(){},end:(title,score)=>{ended=[title,score]},
    chime:hz=>sounds.push('chime '+hz),impact:kind=>sounds.push('impact '+kind),
    townSound:kind=>sounds.push('town '+kind),hint:()=>'W'}
  const field=new Plough(ctx,false,()=>'Enter')
  const betty=root.getObjectByName('Ljósin · Bettý')!
  const church=root.getObjectByName('Ljósin · church')!.getObjectByName('Jólaljós · bulbs')!
  const bulbs=root.getObjectByName('Ljósin · lamp posts')!.getObjectByName('Jólaljós · bulbs') as Mesh
  const power=(bulbs.material as unknown as {uniforms:{power:{value:number}}}).uniforms.power
  // The lamp shader's own ramp: lamp n wakes from n*0.2 to n*0.2+0.18.
  const warm=(n:number)=>{const t=Math.min(1,Math.max(0,(power.value-n*.2)/.18));return t*t*(3-2*t)}
  // Fresh snow on the road part of the run, in this mission's own root.
  const snow=root.getObjectByName('Ljósin · road snow') as Mesh
  const lane=root.getObjectByName('Ljósin · farm lane') as Mesh
  assert.equal(snow.parent?.name,'Ljósin á Sæbóli')
  const roadRows=Math.floor(field.play.route.road)
  const across=snow.geometry.getAttribute('position').count/(roadRows+1)
  assert.equal(across%1,0)
  const snowRow=(across-1)*6,laneRow=lane.geometry.getIndex()!.count/Math.floor(field.play.route.length)
  const edge=root.getObjectByName('Ljósin · cut edge') as Mesh
  const spot=(mesh:Mesh,row:number,column:number)=>{
    const at=mesh.geometry.getAttribute('position'),i=row*across+column
    return [at.getX(i),at.getY(i),at.getZ(i)]
  }
  const edgeRows=edge.geometry.getAttribute('position').count/across
  assert.ok(snow.geometry.drawRange.start<=5*snowRow,'the road starts under snow')
  let cleared=0
  // The press that answers Bettý, a second in, is heard as the radio
  // where the player hears it; the next press is the tractor's horn.
  for(let f=0;f<60;f++)field.update(1/60,idle)
  field.update(1/60,{...idle,kvitta:true} as PloughInput)
  assert.equal(field.play.answered,true)
  assert.equal(hornAnswer(field.phase,'tractor',!!field.calling),'radio')
  field.update(1/60,{...idle,kvitta:true} as PloughInput)
  assert.equal(hornAnswer(field.phase,'tractor',!!field.calling),'tractor')
  let sinceLamp=0,checked=0
  for(let f=0;f<60*400 && !ended;f++) {
    const outro=field.phase==='outro'
    field.update(1/60,{...idle,throttle:outro?0:1})
    // The snow ends at the blade and never grows back. The edge patch
    // fills the few metres to the ploughed lane with no gap: its first row
    // is the lane's last and its last row the snow's first.
    const {start}=snow.geometry.drawRange
    assert.ok(start>=cleared)
    cleared=start
    const snowFrom=start/snowRow,laneTo=lane.geometry.drawRange.count/laneRow,blade=field.play.far+2.5
    assert.ok(laneTo<blade && laneTo>=Math.min(blade-6.5,Math.floor(field.play.route.length)),`the lane ends at ${laneTo} m, the blade is at ${blade}`)
    for(let j=0;j<across;j++) {
      if(laneTo>0) {
        assert.deepEqual(spot(edge,0,j),spot(lane,laneTo,j))
        const a=edge.geometry.getAttribute('uv'),b=lane.geometry.getAttribute('uv')
        assert.equal(a.getX(j),b.getX(laneTo*across+j))
        assert.equal(a.getY(j),laneTo)
      }
      if(snowFrom<roadRows) {
        assert.ok(snowFrom>blade && snowFrom<=blade+2.5)
        assert.deepEqual(spot(edge,edgeRows-1,j),spot(snow,snowFrom,j))
      }
    }
    assert.equal(betty.visible,field.play.parked)
    if(!field.play.lightsOn)assert.equal(church.visible,false)
    if(outro && f%60===0)field.advance()
    // Settled after each lamp: the newest at full, the next still dark.
    sinceLamp=field.play.events.some(e=>e.type==='lamp')?0:sinceLamp+1/60
    if(!outro && field.play.lit>0 && sinceLamp>1) {
      assert.equal(warm(field.play.lit-1),1,`lamp ${field.play.lit-1} is not at full`)
      if(field.play.lit<field.play.lamps.length)assert.equal(warm(field.play.lit),0,`lamp ${field.play.lit} glows early`)
      checked++
    }
  }
  assert.ok(checked>field.play.lamps.length*30)
  assert.ok(ended)
  assert.equal(ended[1],field.play.gold)
  assert.ok(church.visible)
  assert.equal(cleared,roadRows*snowRow,'the whole road part is ploughed')
  assert.equal(sounds.filter(s=>s.startsWith('impact')).length,15+5,'every bite and burst thumps')
  assert.equal(sounds.filter(s=>s.startsWith('chime')).length,19+8,'one note for every lamp and eight for the yard, no other')
  assert.ok(sounds.includes('town topple'))
  field.dispose()
})

// No face: no eyes, mouth, nose, buttons or arms. The pin is one turned
// shape of snow; the only other thing on it is the band of tape.
test('snow skittles have no face, and wear the tape because they break',()=>{
  const skittle=snowSkittle()
  assert.ok(skittle instanceof Mesh)
  assert.ok(skittle.geometry instanceof LatheGeometry)
  assert.ok(!Array.isArray(skittle.material))
  assert.equal(skittle.geometry.getAttribute('color'),undefined)
  const parts:Object3D[]=[]
  skittle.traverse(o=>{if(o!==skittle && o instanceof Mesh)parts.push(o)})
  assert.ok(parts.length>0,'no tape band')
  for(const part of parts) {
    assert.match(part.name,/tape/)
    const g=(part as Mesh).geometry
    assert.ok(!(g instanceof SphereGeometry) && !(g instanceof ConeGeometry),part.name)
    g.computeBoundingBox()
    const box=g.boundingBox!
    assert.ok(box.max.y-box.min.y<.25,'the band is a band, not an arm')
    assert.ok(box.min.y>.2 && box.max.y<.6,'the band sits on the belly, below any face')
  }
  const colours=parts.map(p=>((p as Mesh).material as unknown as {color:Color}).color.getHex())
  assert.ok(colours.some(c=>deltaE(c,tapeYellow)<1))
})

test('everything the blade breaks wears the tape; nothing else near the road comes close to its yellow',t=>{
  const body=miniDocument(t)
  const root=new Group()
  const ctx:FieldContext={root,hud:body as unknown as HTMLElement,track:road624,light:'aurora',winter:true,car:massey,
    tune:makeTune,ground:drivingSurface(road624),draw(){},end(){}}
  const paint:object=new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>0:paint,apply:()=>paint,set:()=>true})
  const page=document as unknown as {createElement:(tag:string)=>unknown}
  const make=page.createElement
  page.createElement=tag=>tag==='canvas'?{width:0,height:0,style:{},getContext:()=>paint}:make(tag)
  t.after(()=>{page.createElement=make})
  if(!('Path2D' in globalThis)) {
    Object.defineProperty(globalThis,'Path2D',{configurable:true,value:class{addPath(){}}})
    t.after(()=>Reflect.deleteProperty(globalThis,'Path2D'))
  }
  const field=new Plough(ctx,false,()=>'Enter')
  const world=root.getObjectByName('Ljósin á Sæbóli')!
  const tapes:Object3D[]=[]
  world.traverse(o=>{if(/tape (yellow|ink)$/.test(o.name))tapes.push(o)})
  // A band on every drift's face, a band on every skittle, a tape across the road before every drift.
  const bands=(name:string)=>{let n=0;world.traverse(o=>{if(o.name===name)n++});return n}
  assert.equal(bands('Ljósin · drift tape band'),field.play.drifts.length)
  assert.equal(bands('Ljósin · skittle tape band'),field.play.skittles.length)
  assert.equal(bands('Ljósin · road tape'),field.play.drifts.length)
  // From a low approach the blade must see every stripe, even on a lumpy bank.
  world.updateMatrixWorld(true)
  for(const drift of field.play.drifts) {
    const snow=world.getObjectByName('Ljósin · drift '+drift.index+' slice 0')!
    const before=routeAt(field.play.route,drift.s-1)
    const into=new Vector3(drift.x-before.x,-.6,drift.z-before.z).normalize()
    const point=new Vector3(), ray=new Raycaster()
    for(const tape of snow.getObjectByName('Ljósin · drift tape band')!.children) {
      assert.ok(tape instanceof Mesh)
      const p=tape.geometry.getAttribute('position')
      for(let i=0;i<p.count;i+=3) {
        point.set(0,0,0)
        for(let j=i;j<i+3;j++)point.add(new Vector3().fromBufferAttribute(p,j))
        tape.localToWorld(point.multiplyScalar(1/3))
        ray.set(point.addScaledVector(into,-1),into)
        const hit=ray.intersectObject(snow,false)[0]
        const gap=hit?.distance-1
        assert.ok(gap>.003&&gap<.07,'drift '+drift.index+' stripe '+i/3+' clearance '+gap)
      }
    }
  }
  const inTape=(o:Object3D)=>{for(let p:Object3D|null=o;p;p=p.parent)if(/tape/.test(p.name))return true;return false}
  const near:string[]=[]
  const check=(o:Object3D,hex:number)=>{if(deltaE(hex,tapeYellow)<tapeZone)near.push(o.name+' #'+hex.toString(16))}
  const colour=new Color()
  // Everything this mission puts by the road. The farms' own Christmas
  // dressing stands in the yards, far from any drift. The gold stars of a
  // one-hit burst are the reward itself and fly for two seconds.
  const own=world.children.filter(o=>o.name.startsWith('Ljósin') && o.name!=='Ljósin · gold stars')
  assert.ok(own.length>10)
  for(const top of own)top.traverse(o=>{
    if(!(o instanceof Mesh) || inTape(o))return
    for(const m of ([] as Material[]).concat(o.material)) {
      const c=(m as unknown as {color?:Color}).color
      if(c)check(o,c.getHex())
    }
    const rgb=o.geometry.getAttribute('color')
    if(rgb && rgb.itemSize===3)for(let i=0;i<rgb.count;i+=7)check(o,colour.setRGB(rgb.getX(i),rgb.getY(i),rgb.getZ(i)).getHex())
  })
  // The blade rides on the tractor.
  root.getObjectByName('Ljósin · blade')!.traverse(o=>{
    if(o instanceof Mesh)check(o,((o.material as unknown as {color:Color}).color).getHex())
  })
  assert.deepEqual([...new Set(near)],[])
  assert.ok(deltaE(bladeSteel,tapeYellow)>=tapeZone)
  field.dispose()
})

// Snow, pools, banks and the farm lane are seen from above: each surface's
// triangles must face the sky, or the light falls on their undersides and
// a FrontSide material drops them altogether.
test('every ground-level surface of the mission faces up',t=>{
  const body=miniDocument(t)
  const root=new Group()
  const ctx:FieldContext={root,hud:body as unknown as HTMLElement,track:road624,light:'aurora',winter:true,car:massey,
    tune:makeTune,ground:drivingSurface(road624),draw(){},end(){}}
  const paint:object=new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>0:paint,apply:()=>paint,set:()=>true})
  const page=document as unknown as {createElement:(tag:string)=>unknown}
  const make=page.createElement
  page.createElement=tag=>tag==='canvas'?{width:0,height:0,style:{},getContext:()=>paint}:make(tag)
  t.after(()=>{page.createElement=make})
  if(!('Path2D' in globalThis)) {
    Object.defineProperty(globalThis,'Path2D',{configurable:true,value:class{addPath(){}}})
    t.after(()=>Reflect.deleteProperty(globalThis,'Path2D'))
  }
  const field=new Plough(ctx,false,()=>'Enter')
  const surfaces:Mesh[]=[]
  root.traverse(o=>{if(o instanceof Mesh && /drift \d+ slice|lamp pools|windrow|farm lane|road snow|cut edge/.test(o.name))surfaces.push(o)})
  // Twenty drift slices, the pools, twenty windrows, the lane, the snow and
  // the edge between them.
  assert.equal(surfaces.length,20+1+20+1+1+1)
  // The fresh snow lies on the road the player sees down the whole road
  // part, past the end of the timed course too, where the driving surface
  // is the terrain under the road.
  const snow=root.getObjectByName('Ljósin · road snow') as Mesh
  const at=snow.geometry.getAttribute('position'),{route}=field.play
  const across=at.count/(Math.floor(route.road)+1),centre=(across-1)/2
  for(let s=4;s<=Math.floor(route.road);s++) {
    const y=at.getY(s*across+centre),road=road624.at(route.from+s).position.y
    assert.ok(y>road+.1,`snow at ${s} m is ${(road-y).toFixed(2)} m under the road`)
  }
  for(const mesh of surfaces) {
    const g=mesh.geometry,p=g.getAttribute('position'),index=g.getIndex()!
    let up=0,area=0
    for(let i=0;i<index.count;i+=3) {
      const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
      const ux=p.getX(b)-p.getX(a),uy=p.getY(b)-p.getY(a),uz=p.getZ(b)-p.getZ(a)
      const vx=p.getX(c)-p.getX(a),vy=p.getY(c)-p.getY(a),vz=p.getZ(c)-p.getZ(a)
      const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
      up+=ny/2
      area+=Math.hypot(nx,ny,nz)/2
    }
    assert.ok(up>.3*area,`${mesh.name} faces down (${(up/area).toFixed(2)})`)
  }
  field.dispose()
})

// The edge follows the blade, not the metre, so it never jumps: between any
// two nearby blade positions no point of it moves further than the blade did.
test('the cut edge of the snow glides with the blade',t=>{
  const body=miniDocument(t)
  const root=new Group()
  const paint:object=new Proxy(function(){},{get:(_,key)=>key===Symbol.toPrimitive?()=>0:paint,apply:()=>paint,set:()=>true})
  const page=document as unknown as {createElement:(tag:string)=>unknown}
  const make=page.createElement
  page.createElement=tag=>tag==='canvas'?{width:0,height:0,style:{},getContext:()=>paint}:make(tag)
  t.after(()=>{page.createElement=make})
  if(!('Path2D' in globalThis)) {
    Object.defineProperty(globalThis,'Path2D',{configurable:true,value:class{addPath(){}}})
    t.after(()=>Reflect.deleteProperty(globalThis,'Path2D'))
  }
  const ctx:FieldContext={root,hud:body as unknown as HTMLElement,track:road624,light:'aurora',winter:true,car:massey,
    tune:makeTune,ground:drivingSurface(road624),draw(){},end(){}}
  const field=new Plough(ctx,false,()=>'Enter')
  const edge=root.getObjectByName('Ljósin · cut edge') as Mesh
  const lane=root.getObjectByName('Ljósin · farm lane') as Mesh
  const across=lane.geometry.getAttribute('position').count/(Math.floor(field.play.route.length)+1)
  const at=edge.geometry.getAttribute('position'),rows=at.count/across
  const still={x:0,z:0,yaw:0,speed:0}
  const points=(far:number)=>{
    field.play.far=far
    ;(field as unknown as {world:{update(dt:number,model:typeof still):void}}).world.update(0,still)
    return Array.from(at.array)
  }
  for(const from of [160,523,field.play.route.road-4]) {
    let last=points(from)
    for(let far=from+.05;far<from+3;far+=.05) {
      const now=points(far)
      for(let i=0;i<now.length;i++)assert.ok(Number.isFinite(now[i]))
      // The inner rows; the two border rows step with the strips they join.
      for(let r=1;r<rows-1;r++)for(let j=0;j<across;j++) {
        const i=(r*across+j)*3,step=Math.hypot(now[i]-last[i],now[i+1]-last[i+1],now[i+2]-last[i+2])
        assert.ok(step<.12,`row ${r}, column ${j} jumps ${step.toFixed(2)} m at ${far.toFixed(2)} m`)
      }
      last=now
    }
    // The bank rises out of the cut edge: no open end stands beside the blade.
    for(let r=1;r<rows;r++)for(let j=1;j<across;j++) {
      const i=(r*across+j)*3,p=((r-1)*across+j)*3
      const run=Math.hypot(last[i]-last[p],last[i+2]-last[p+2]),climb=Math.abs(last[i+1]-last[p+1])
      assert.ok(climb<.3+run*.5,`a ${climb.toFixed(2)} m step in ${run.toFixed(2)} m`)
    }
  }
  field.dispose()
})

test('the valley map and drive lead to Sæból for the plough',()=>{
  assert.ok(atlasIds.includes('plough'))
  assert.equal(atlasPlace('plough').site,'Sæból')
  const site=valleySites().find(s=>s.ids.includes('plough'))!
  const start=routeAt(new PloughPlay(massey,makeTune(massey),memory()).route,0)
  assert.ok(Math.hypot(site.x-start.x,site.z-start.z)<3)
})
