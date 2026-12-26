import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, Mesh, PerspectiveCamera, Vector3 } from 'three'
import { makeTune } from '../src/cars'
import { makeView, shotView } from '../src/cutscene-camera'
import { noTaps } from '../src/cutscene-set'
import { drivingSurface } from '../src/field-session'
import { sceneFaults, sceneLines } from '../src/cutscene'
import { screenAt } from '../src/cutscene-timeline'
import { DriftRun } from '../src/drift-run'
import { GridDetail } from '../src/grid-detail'
import { hornSignature } from '../src/horn-signature'
import { cardBeat, kappakort, rivalLines, rivalReel } from '../src/kappakort'
import { entrance } from '../src/kappakort-set'
import { chalkBook, completedRungs, ladder, ladderKey, nextRung, rivalCar, rungs, storyGrid, type Ladder, type Rival } from '../src/kappalisti'
import { boardArt, chalkboard, porchBoard } from '../src/kappalisti-board'
import { ladderEntry, ladderScreen } from '../src/kappalisti-screen'
import { localGridSize } from '../src/race'
import { chalkGhost, fjaran, RivalRun } from '../src/rival-run'
import { foleyRate, renderCue } from '../src/scene-foley'
import { raceRow } from '../src/rival-hud'
import { shells } from '../src/skeljar'
import { idle } from '../src/story-controls'
import { isRacingTrack } from '../src/tracks'

const named=rungs.flatMap<Rival>(n=>[...ladder[n].drivers])
const all:Ladder=Object.fromEntries(rungs.map(n=>[n,'tick']))
test('finishing marks the actual step, the Cup comes before the bike and gold never fades',()=>{
  const data=new Map<string,string>()
  const store={getItem:(key:string)=>data.get(key)??null,setItem:(key:string,val:string)=>{data.set(key,val)}}
  const book=chalkBook(store)
  data.set(ladderKey,'{"1":"silver","4":false,"6":"tick","9":"gold"}')
  assert.deepEqual(book.read(),{6:'tick'})
  for(const n of [8,7,5,2,4,3,1] as const) {
    assert.equal(nextRung(book.read()),n)
    book.finish(n,false)
  }
  assert.deepEqual(completedRungs(chalkBook(store).read()),['rung-8','rung-7','rung-6','rung-5','cup-3','rung-4','rung-3','road-624'])
  assert.equal(nextRung(book.read()),8)
  chalkBook(store).finish(8,true)
  assert.equal(book.finish(8,false)[8],'gold')
  assert.equal(nextRung(chalkBook(store).read()),7)
  assert.equal(data.size,1)
})

test('a refused save still remembers the visit, and the board never mutates progress',()=>{
  const book=chalkBook({getItem(){throw Error()},setItem(){throw Error()}})
  book.finish(5,true)
  const marks=book.read()
  delete marks[5]
  assert.deepEqual(book.read(),{5:'gold'})
  const slate=boardArt(book.read())
  assert.equal((slate.match(/<text /g)??[]).length,8)
  assert.doesNotMatch(slate,/<text [^>]*>[^<]*[0-9]/)
  assert.doesNotMatch(ladderEntry(),/story-bio/)
  assert.equal((ladderScreen({},8).match(/data-rung=/g)??[]).length,8)
  for(const mark of ['tick','gold'] as const) {
    const fresh=boardArt({5:mark,8:'gold'},5)
    assert.equal(fresh.split('class="fresh-chalk"').length,2)
    assert.equal(fresh.replace(/<g class="fresh-chalk">(.*?)<\/g>/s,'$1'),boardArt({5:mark,8:'gold'}))
    assert.ok(ladderScreen({5:mark,8:'gold'},5,5).includes(fresh))
  }
  const prop=chalkboard({})
  prop.redraw(book.read())
  assert.equal(prop.root.name,'Kappalistinn')
  assert.ok(prop.root.children.length>=6)
  const root=new Group()
  const board=porchBoard({root,track:new RivalRun(1).track,light:'day',ground:()=>0},marks)
  assert.equal(board.root.parent,root)
  assert.ok(Math.abs(board.root.position.x+703.5)<.3)
  assert.ok(board.root.position.y+1.04*board.root.scale.y<2.08)
})

test('current rivals lead twelve, a tick brings them back, Mamma has a heart but no rung',()=>{
  assert.equal(named.length,8)
  const early=storyGrid(7,{8:'tick'})
  assert.deepEqual(early.slice(0,3).map(c=>c.storyPlate),['Guðni','Mundi','Gummi í Ástúni'])
  assert.ok(!early.some(c=>c.storyPlate==='Logi Bróðir'))
  const {plates}=new GridDetail(new RivalRun(7,{8:'tick'}).race('aron'))
  const strip=raceRow(new RivalRun(8,{}).race('joi'))
  assert.equal((strip.match(/<i>/g)??[]).length,12)
  assert.equal((strip.match(/<svg /g)??[]).length,2)
  assert.deepEqual(plates.slice(1,4),['Guðni','Mundi','Gummi í Ástúni'])
  assert.ok(plates.slice(4).every(plate=>/^SANDUR [0-9]{2}$/.test(plate)))
  assert.equal(new Set(plates).size,localGridSize)
  for(const n of [...rungs,'neon-cup'] as const) {
    const grid=storyGrid(n,all)
    assert.equal(grid.length,localGridSize-1)
    assert.equal(new Set(grid.map(c=>c.id)).size,grid.length)
    for(const id of named)assert.ok(grid.some(c=>c.storyPlate && c.id===rivalCar(id).id))
    assert.equal(grid.some(c=>c.id==='cx30'),n==='neon-cup')
  }
  assert.ok(kappakort('eyrun').heart)
  assert.equal(kappakort('gudni').mate,'mundi')
  assert.ok(kappakort('outline').empty)
  assert.equal(cardBeat('outline').lines.length,0)
})

test('six signatures have their own rhythms and register, generated on the scene clock',()=>{
  for(const [who,durations,pitch] of [
    ['logi',[.15,.15],1],['eyrun',[.5,.15],1],['siggi',[.5],1],['halla',[.15,.15,.15],1],
    ['kristjanG',[.15],1.5],['oskar',[.5],.5],
  ] as const) {
    let at=2
    const calls=hornSignature(who,at)
    assert.equal(calls.length,durations.length)
    for(const [i,c] of calls.entries()) {
      assert.equal(c.at,at)
      assert.equal(c.until,at+durations[i])
      assert.equal(c.pitch,pitch)
      const audio=renderCue(c.cue,{seconds:c.until!-at,pitch})
      assert.ok(audio.every(v=>Math.abs(v)<=1))
      assert.ok(audio.some(v=>v>.15))
      assert.ok(Math.abs(audio.length/foleyRate-durations[i])<.0001)
      at+=durations[i]+.12
    }
  }
})

test('the card, the silent racer’s caption, the horn and the host agree in eight introductions and replies',()=>{
  const cues=new Set<string>()
  for(const driver of [...named.filter(d=>d!=='mundi'),'eyrun'] as const) {
    const intro=rivalReel(driver).films[0].scene
    const reply=rivalReel(driver,true).films[0].scene
    for(const scene of [intro,reply]) {
      assert.deepEqual(sceneFaults(scene,{opening:false}),[])
      for(const word of sceneLines(scene)) {
        assert.ok(!cues.has(word.cue))
        cues.add(word.cue)
      }
    }
    assert.equal(sceneLines(intro)[0].t,1.2)
    assert.equal(screenAt(intro,5.95).rivals[0].card.dur,6)
    assert.equal(screenAt(intro,6).rivals.length,0)
    const {boast,silent}=rivalLines(driver)
    assert.equal(boast.t,silent?2.2:2)
    if(silent) {
      assert.equal(boast.who,'sigurvins')
      assert.equal(boast.shown?.who,silent)
      assert.equal(boast.shown?.is,boast.is.split(': ')[1])
      assert.equal(kappakort(driver).line?.en,boast.shown?.en)
      assert.equal(intro.shots[0].cues?.find(c=>c.cue==='horn')?.at,2)
    }
  }
  assert.equal(cues.size,26)
  assert.equal(cardBeat('gudni').lines[2].t,5.4)
  assert.deepEqual(cardBeat('logi',16).lines.map(c=>c.t),[17.2,18.2])
})

test('a return visit from the board calls the name once and wipes after three seconds',()=>{
  for(const id of named.filter(id=>id!=='mundi')) {
    const scene=rivalReel(id,false,true).films[0].scene
    assert.deepEqual(sceneFaults(scene,{opening:false}),[])
    assert.equal(scene.total,3)
    assert.deepEqual(sceneLines(scene).map(w=>w.cue),[rivalLines(id).name.cue])
    const card=screenAt(scene,1).rivals[0].card
    assert.equal(card.line,undefined)
    assert.equal(card.half,undefined)
    assert.equal(card.dur,3)
    assert.equal(scene.shots[0].cues?.at(-1)?.at,2.4)
  }
})

test('the tractor lifts 30 cm, the two paths cross at different times, and the circle closes',()=>{
  assert.equal(entrance('gummi',.4+.425*5.6).lift,.3)
  for(const id of named)assert.deepEqual(entrance(id,0),entrance(id,.4))
  for(const t of Array.from({length:121},(_,i)=>i/20)) {
    const a=entrance('mundi',t),b=entrance('gudni',t)
    // The Masseys are perpendicular. Along either axle they need half
    // a length, half a width and a hand's breadth for the wheel guards.
    const dx=a.x-b.x, dz=a.z-b.z
    const clearance=Math.max(Math.abs(dx+dz),Math.abs(dx-dz))/Math.SQRT2
    assert.ok(clearance>2.2+1.31+.18,'tractors meet at '+t)
  }
  for(const id of ['halla','halli'] as const) {
    const p=entrance(id,6)
    assert.ok(Math.hypot(p.x,p.z)<.001)
    assert.equal(p.yaw,-Math.PI*2)
  }
})

test('every local launch uses the authored course and light, with a full grid on each circuit',()=>{
  for(const n of rungs) {
    const run=new RivalRun(n,{})
    assert.equal(run.track.id,ladder[n].tracks[0])
    assert.equal(run.sky.winter,n===3)
    assert.equal(run.sky.light,n===1?'aurora':n===2||n===6?'day':'sunset') // Kristján's duel is driven at dusk, in fog.
    if(n===5) {
      const drift=new DriftRun(fjaran,run.car,run.tune)
      assert.equal(drift.gates.length,10)
      assert.equal((shells(drift.gates).match(/class="fan"/g)??[]).length,10)
      const drive={...idle(),throttle:1}
      for(let i=0;i<120*90 && !drift.finished;i++)drift.advance(1/120,drive)
      assert.ok(drift.finished)
      continue
    }
    const race=run.race('aron')
    assert.equal(race.racers.length,n===1?1:12)
    assert.equal(isRacingTrack(race.track),n!==1)
    assert.throws(()=>run.crossed(race))
    if(n===8)assert.equal(race.track.laps,2)
    if(n===7)assert.equal(race.items.player.held,'balebomb')
    if(n===6)assert.equal(race.items.player.held,'wave')
    if(n===1)assert.ok(chalkGhost()?.duration)
  }
})

test('the board Cup uses three rounds and survives a retry without awarding a tick early',()=>{
  const run=new RivalRun(2,{})
  const route=[]
  for(const win of [true,true,false]) {
    const race=run.race('joi')
    route.push(race.track.id)
    assert.equal(run.race('aron').track.id,race.track.id)
    race.player.distance=race.track.length*race.track.laps
    race.player.finished=160
    if(!win)race.racers[1].finished=150
    assert.equal(run.crossed(race),win?'next':'gold')
  }
  assert.deepEqual(route,['vonarland','saebol','saebol-3'])
})

test('the lead vehicle stays left of the card and the tyre tracks grow under the car',()=>{
  const camera=new PerspectiveCamera(37,16/9,.1,100)
  const view=makeView(), point=new Vector3()
  for(const id of [...named.filter(id=>id!=='mundi'),'eyrun'] as const) {
    const run=new RivalRun(rungs.find(n=>(ladder[n].drivers as readonly Rival[]).includes(id))??2)
    const {scene,set}=rivalReel(id).films[0], shot=scene.shots[0]
    const props=set({root:new Group(),track:run.track,...run.sky,car:run.car,tune:makeTune,ground:drivingSurface(run.track),
      hud:{} as HTMLElement,draw(){},end(){}},scene)
    const marks=props.root.getObjectByName(id==='halla'?'Kappakort · fjara':'Kappakort · snjór')
    let drawn=-1
    for(let frame=0;frame<=54;frame++) {
      const t=frame/10
      shotView(shot,t,props,view)
      props.frame(t,1/60,shot,noTaps,view.eye)
      camera.position.copy(view.eye)
      camera.lookAt(view.aim)
      camera.fov=view.fov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      point.copy(props.driver.root.position)
      point.y+=.86
      point.project(camera)
      const x=(point.x+1)/2
      assert.ok(x>.075 && x<.53 && Math.abs(point.y)<.75,`${id} ${t}s at ${x},${point.y}`)
      // The centre can be in shot with the whole nose outside it. Project
      // all four lights during the shove, broadside, crossing and drift.
      const {lamps}=props.driver
      for(const [half,y,z] of [lamps.front,lamps.rear])for(const side of [-1,1]) {
        lamps.frame.localToWorld(point.set(half*side,y,z)).project(camera)
        const screenX=(point.x+1)/2
        assert.ok(screenX>0 && screenX<.57,`${id} at ${t}s has a lamp outside the live shot (${screenX})`)
      }
      if(id==='halli'||id==='halla') {
        assert.ok(marks instanceof Mesh)
        const count=marks.geometry.drawRange.count
        assert.ok((t<=.4?count===0:count>drawn) && count<=marks.geometry.index!.count)
        drawn=count
      }
    }
    if(id==='logi')assert.ok(props.root.getObjectByName('Cutscene · gold plate'))
    props.dispose?.()
  }
})
