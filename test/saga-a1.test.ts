import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { FogExp2, Group, Line3, Mesh, Raycaster, Scene, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { closing } from '../src/closing'
import { sceneActs, sceneCues, sceneFaults, sceneLines, worldLight } from '../src/cutscene'
import { makeView } from '../src/cutscene-camera'
import { CutscenePlayer } from '../src/cutscene-player'
import { films, reels } from '../src/cutscenes'
import { marksA1 as marks } from '../src/cutscenes/marks-a1'
import { popTimes } from '../src/cutscenes/myrkrid'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { neon,neonPlaces } from '../src/neon-save'
import { Inputs } from '../src/input'
import { StoryControls } from '../src/story-controls'
import { openingDrive, OpeningLap, prologue } from '../src/prologue'
import { keptNow } from './kept-now'
import { lampsNow } from './lamps-now'
import { lampNumber } from '../src/lamp-light'
import { coneStrength, headlightsOff, lampsOver, lampStop } from '../src/vehicle-light'
import { road624 } from '../src/road-624'
import type { FamilyField } from '../src/saga'
import { plateWords } from '../src/saga-plate'
import { SagaBeats } from '../src/saga-beats'
import { beatsA1 } from '../src/saga-beats-a1'
import { gradeUniforms } from '../src/grade'
import { farmSurface, nightFill, roomAtNight } from '../src/farm-surface'
import { activateGraphics, holdGraphics } from '../src/graphics'
import { makeSky } from '../src/sky'
import { Story } from '../src/story'
import { storyBook } from '../src/story-book'
import { chaseView, framing } from '../src/story-chase'
import { storyVoiceClips, voiceParts } from '../src/story-voices'
import type { Drive } from '../src/types'

const pedal:Drive={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,reset:false,shiftUp:false,shiftDown:false}
const car=cars.find(c=>c.id==='cx30')!,ground=drivingSurface(road624)
const ids=['i-fyrra','s01-myrkrid','s01-end']
function context():FieldContext {
  return {root:new Group(),hud:{} as HTMLElement,track:road624,light:'day',winter:false,
    car,tune:makeTune,ground,draw(){},end(){}}
}

test('the three opening films have contiguous shots, ten timed recordings and two silent heroes',()=>{
  const part=voiceParts['saga-a1']
  assert.equal(Object.keys(part).length,10)
  const lines=ids.flatMap(id=>{
    const {scene}=films[id]
    assert.deepEqual(sceneFaults(scene,{opening:id!=='s01-end',clip:k=>storyVoiceClips[k]?.duration}),[])
    return sceneLines(scene)
  })
  // The first word about the light is said over the lever, before the last film begins.
  const lever='s01-end-1'
  assert.equal(part[lever].speaker,'arelia')
  assert.ok(plateWords[lever],'whoever cannot hear it reads it')
  assert.deepEqual([...lines.map(l=>l.cue),lever].sort(),Object.keys(part).sort())
  for(const line of lines){
    const clip=part[line.cue]
    assert.equal(clip.speaker,line.who)
    assert.equal(clip.text,line.is)
    assert.ok(clip.duration>0&&clip.duration<=line.hold!,line.cue)
    assert.ok(existsSync(new URL('../src/story-voices/'+clip.file,import.meta.url)))
    assert.ok(['arelia','sigurvins','betty'].includes(line.who))
  }
})

test('each of the opening reels has a compact cinema frame under its actual reel id',()=>{
  for(const id of ids){
    const reel=reels.find(r=>r.films.includes(films[id]))!
    const bytes=readFileSync(new URL('../src/cutscenes/frames/'+reel.id+'.jpg',import.meta.url))
    assert.equal(bytes.readUInt16BE(),0xffd8)
    assert.equal(bytes.readUInt16BE(bytes.length-2),0xffd9)
    assert.ok(bytes.length<120_000,reel.id)
  }
})

test('the last lamp, answering bleat and two short horn blasts have their own beats',()=>{
  const dark=films['s01-myrkrid'].scene,light=films['s01-end'].scene
  assert.equal(dark.total,25)
  assert.equal(light.total,9.5)
  assert.equal(popTimes.length,24)
  assert.ok(popTimes.every((t,i)=>!i||t>popTimes[i-1]))
  assert.equal(popTimes[0],sceneCues(dark).find(c=>c.cue==='pops')!.at)
  const relief=sceneCues(dark).find(c=>c.cue==='bleat')!.at
  assert.equal(relief-popTimes.at(-1)!,3)
  assert.equal(beatsA1.relief![0].relief,relief)
  assert.deepEqual(sceneActs(light).filter(a=>a.who==='logi').map(a=>a.do),['thumb','slap','me'])
  assert.equal(sceneCues(light).filter(c=>c.cue==='horn-logi').length,1)
  assert.equal(ids.flatMap(id=>sceneCues(films[id].scene)).filter(c=>c.cue==='reed').length,0)
})

for(const id of ids)test(id+' seeks deterministically and keeps the adults back from the lens',()=>{
  const {scene,set}=films[id]
  const ctx={...context(),...worldLight(scene.world!)}
  const seen=makeView()
  ctx.draw=(eye,aim,fov)=>{seen.eye.copy(eye);seen.aim.copy(aim);seen.fov=fov}
  const player=new CutscenePlayer(ctx,scene,set,{framing:framing('sheep'),seen:false})
  const samples=scene.shots.flatMap(s=>[s.t0,s.t0+s.dur*.5,s.t0+s.dur-.001]).concat(scene.total)
  const positions=samples.map(t=>{
    player.frame(t)
    const subject=id==='i-fyrra'?'betty':id==='s01-myrkrid'&&t>=20.6?'arelia':id==='s01-end'&&(t<3||t>=8.12&&t<8.8)?'arelia':id==='s01-end'&&t>=5&&t<8.12?'rival':undefined
    if(subject){
      const at=player.set.look(subject,t,new Vector3())
      const axis=seen.aim.clone().sub(seen.eye).normalize(),delta=at.clone().sub(seen.eye)
      const forward=delta.dot(axis),right=axis.cross(new Vector3(0,1,0)).normalize()
      if(forward>0&&Math.abs(delta.dot(right))-.6<forward*Math.tan(seen.fov*Math.PI/360)*16/9)
        assert.ok(delta.length()>=4,id+' at '+t)
    }
    assert.ok(seen.eye.y>=ctx.ground(seen.eye.x,seen.eye.z)+.2,'above ground at '+t)
    return [seen.eye.clone(),seen.aim.clone(),seen.fov] as const
  })
  for(const [i,t] of samples.entries()){
    player.frame(t)
    const [eye,aim,fov]=positions[i]
    assert.ok(eye.distanceTo(seen.eye)<1e-7&&aim.distanceTo(seen.aim)<1e-7&&seen.fov===fov)
  }
  if(id!=='s01-end'){
    const {x,y,z,yaw}=player.set.pose('car',scene.total)
    const view=chaseView({x,z,bearing:yaw,h:y,speed:scene.handoff.speed},framing('sheep'),ground,makeView())
    assert.ok(view.eye.distanceTo(seen.eye)<.05&&view.aim.distanceTo(seen.aim)<.05)
    if(id==='s01-myrkrid')assert.deepEqual([x,z],[marks['brekka.start'].x,marks['brekka.start'].z])
  }
  player.dispose()
})

test('the CX-30 never blocks the lens or the sight line to Logi’s two taps',()=>{
  const {scene,set}=films['s01-end'],ctx={...context(),...worldLight(scene.world!)}
  const eye=new Vector3(),to=new Vector3(),local=new Vector3(),ray=new Raycaster()
  ctx.draw=p=>{eye.copy(p)}
  const player=new CutscenePlayer(ctx,scene,set,{framing:framing('sheep'),seen:false})
  const mazda=player.set.driver.root
  const body:Mesh[]=[]
  mazda.traverseVisible(o=>{
    if(o instanceof Mesh&&!Array.isArray(o.material)&&!o.material.transparent)body.push(o)
  })
  assert.ok(body.length)
  for(const t of [5.05,5.25,5.45,5.65,5.85,6.05]){
    player.frame(t)
    player.set.root.updateMatrixWorld(true)
    player.set.look('rival',t,to).sub(eye)
    ray.far=to.length()
    ray.set(eye,to.normalize())
    assert.equal(ray.intersectObjects(body,false).length,0,'Mazda hides the arriving Lancer at '+t)
  }
  const logi=player.set.root.getObjectByName('Logi Bróðir')!
  const head=logi.getObjectByName('head')!
  for(const t of [6.10,6.21,6.59,6.97,7.40,7.86,8.08]){
    player.frame(t)
    player.set.root.updateMatrixWorld(true)
    mazda.worldToLocal(local.copy(eye))
    assert.ok(Math.abs(local.x)>1.06||Math.abs(local.z)>2.32,'lens inside the parked car at '+t)
    head.getWorldPosition(to).sub(eye)
    ray.far=to.length()
    assert.ok(ray.far>=4)
    ray.set(eye,to.normalize())
    assert.equal(ray.intersectObjects(body,false).length,0,'Mazda hides Logi at '+t)
  }
  // In Lancer space the head joint is at the base of the skull.
  // Leave room for the whole head under the cabin roof on the way in.
  const lancer=logi.parent!.parent!
  for(let i=0;i<19;i++){
    player.frame(8.04+.02*i)
    lancer.worldToLocal(head.getWorldPosition(local))
    if(Math.abs(local.x)<.8)assert.ok(local.y+.33<1.38,'head through the Lancer roof')
  }
  player.dispose()
})

test('the spring dissolve replaces the real night sky through the chase, even after a seek',()=>{
  const {scene,set}=films['s01-myrkrid'],ctx={...context(),...worldLight(scene.world!)}
  const world=new Scene(),night=makeSky(ctx.track,'aurora')
  const fog=world.fog=new FogExp2(night.fog,night.density)
  const turf=new Mesh()
  turf.name='ÍslandsDEM | valley floor and basalt plateaus'
  assert.ok(!Array.isArray(turf.material))
  const key=turf.material.customProgramCacheKey(),compile=turf.material.onBeforeCompile
  // A wall of Brekka as Medium builds it: at midnight it keeps a little of the light from all sides, and that is blue.
  const back=holdGraphics()
  activateGraphics({quality:'medium'})
  const paint=farmSurface('aurora'),wall=()=>(paint.userData.farm.farmFill.value as Vector3).toArray()
  back()
  const dark=roomAtNight.map(c=>c*nightFill),bright=[nightFill,nightFill,nightFill]
  world.add(ctx.root,night.root,turf,new Mesh(turf.geometry,paint))
  const savedGrade=gradeUniforms.gradeMap.value

  const player=new CutscenePlayer(ctx,scene,set,{framing:framing('sheep'),seen:false})
  assert.ok(neonPlaces.every(place=>neon.state(place)==='off'))
  player.frame(7.32)
  assert.ok(fog.density>.02)
  assert.ok(turf.material.customProgramCacheKey().endsWith('-season-valley'))
  assert.equal(gradeUniforms.gradeMap.value?.name,'Grade · aurora winter')
  assert.deepEqual(wall(),dark)
  player.frame(21.75)
  const sun=world.getObjectByName('Daylight')!
  assert.ok(sun.visible&&!night.root.visible)
  assert.ok(fog.density<.001)
  assert.equal(turf.material.customProgramCacheKey(),key)
  assert.equal(turf.material.onBeforeCompile,compile)
  assert.equal(gradeUniforms.gradeMap.value?.name,'Grade · day')
  assert.deepEqual(wall(),bright,'the walls stand in the spring too')
  player.frame(11)
  assert.ok(!sun.visible&&night.root.visible)
  assert.deepEqual(wall(),dark)
  assert.equal(fog.density,night.density)
  assert.ok(turf.material.customProgramCacheKey().endsWith('-season-valley'))
  player.frame(25)
  assert.ok(sun.visible&&!night.root.visible)
  assert.deepEqual(wall(),bright)
  player.frame(8.22)
  assert.deepEqual(wall(),dark)
  player.frame(24)
  assert.deepEqual(wall(),bright)
  player.dispose()
  assert.deepEqual(wall(),dark,'and whoever leaves in the spring leaves the night behind')
  assert.equal(turf.material.onBeforeCompile,compile)
  assert.equal(turf.material.customProgramCacheKey(),key)
  assert.equal(gradeUniforms.gradeMap.value,savedGrade)
  assert.ok(!sun.visible&&night.root.visible)
  assert.equal(fog.density,night.density)
  assert.equal(neon.showing,false)
})

test('the lamps are as bright as the ground of the flashback asks, and as the spring asks again after it, a seek or a skip',()=>{
  const {scene,set}=films['s01-myrkrid'],ctx={...context(),...worldLight(scene.world!)}
  const world=new Scene(),night=makeSky(ctx.track,'aurora')
  world.fog=new FogExp2(night.fog,night.density)
  world.add(ctx.root,night.root)
  const play=()=>new CutscenePlayer(ctx,scene,set,{framing:framing('sheep'),seen:false})
  // As stage.ts opens the green valley of this film.
  lampsOver(false)
  let player=play()
  for(const [t,strong] of [[7.32,coneStrength.snow],[21.75,coneStrength.ground],[11,coneStrength.snow],[25,coneStrength.ground],[8.22,coneStrength.snow]] as const) {
    player.frame(t)
    assert.equal(lampStop(),strong,'at '+t)
    if(strong===coneStrength.snow)assert.ok(Math.abs(lampNumber(6,3)-strong)<1e-6,'the cone of this very frame at '+t+': '+lampNumber(6,3))
  }
  player.dispose()
  assert.equal(lampStop(),coneStrength.ground,'a skip in the middle of the snow')
  // A valley that opens before the film has gone keeps its own.
  player=play()
  player.frame(7.32)
  lampsOver(true)
  player.dispose()
  assert.equal(lampStop(),coneStrength.snow)
  lampsOver(false)
  headlightsOff()
})

test('on the neon grid the lead car lights the road when its engine catches, not before, from outside and inside',()=>{
  const {scene,set}=films['i-fyrra'],ctx={...context(),...worldLight(scene.world!)}
  headlightsOff()
  const player=new CutscenePlayer(ctx,scene,set,{framing:framing('sheep'),seen:false})
  const wakes=sceneActs(scene).find(a=>a.who==='car'&&a.do==='ignite')!.t
  const lit=(t:number)=>{player.frame(t);return [lampNumber(2,3),lampNumber(7,3)]}
  for(const t of [wakes+2,wakes-.05,.1,wakes-1])assert.deepEqual(lit(t).map(n=>n>0),t<wakes?[false,false]:[true,true],'at '+t)
  const cone=(t:number)=>{player.frame(t);return lampNumber(6,3)}
  const full=cone(wakes+.08),dip=cone(wakes+.22),steady=cone(wakes+1)
  assert.ok(dip<.5*full&&steady>.99*full,'it dips with the starter: '+[full,dip,steady])
  player.dispose()
  headlightsOff()
})

test('the rolling grid starts fully stocked and the one-pedal driver leads until the last gate',()=>{
  const lap=new OpeningLap({car,tune:makeTune,driverHero:()=> 'aron'})
  assert.equal(lap.race.racers.length,12)
  assert.equal(lap.race.countdown,0)
  assert.equal(lap.race.player.speed,12)
  assert.deepEqual(lap.pockets.read(),['turbo','shield','magnet'])
  for(let i=0;i<76*30&&!lap.done;i++){
    lap.step(1/30,pedal)
    assert.ok(lap.race.racers.slice(1).every(r=>r.distance<lap.race.player.distance))
  }
  assert.ok(lap.done&&lap.elapsed>=60&&lap.elapsed<=75,lap.elapsed+' seconds')
  assert.ok(lap.race.player.distance<lap.race.track.length)
})

test('an aimed shot and a pocket switch each reach a single physics tick',()=>{
  assert.ok(prologue.racing)
  const lap=new OpeningLap(context()),ticks:(Drive&{itemNext?:boolean})[]=[]
  lap.race.step=(_dt,drive)=>{ticks.push({...drive})}
  lap.step(.001,{...pedal,item:true,itemBack:true})
  lap.step(.05,pedal)
  assert.equal(ticks.filter(d=>d.item).length,1)
  assert.ok(ticks[0].itemBack)
  lap.step(.05,{...pedal,itemNext:true})
  assert.equal(ticks.filter(d=>d.itemNext).length,1)
})

test('the whole field draws, accepts a helper prize and can skip exactly once',()=>{
  const ctx=context(),track=prologue.track!
  let draws=0,ends=0
  const saved=neon.lit,reds=new Set<number>()
  const field=openingDrive({...ctx,track,ground:drivingSurface(track),winter:true,light:'aurora',
    draw:(eye,aim,_fov,_dt,model,speed)=>{
      assert.ok(eye.distanceTo(aim)>8&&model&&Number.isFinite(speed))
      if(!draws){
        const start=track.at(0),axis=track.at(20)
        assert.ok(start.forward.dot(eye.clone().sub(start.position))>7,'entire chase boom past the truss')
        assert.ok(axis.position.distanceTo(model.root.position)<.15)
      }
      if(draws<20)assert.ok((speed??0)>0)
      if(draws)reds.add(lampsNow(model,'aurora'))
      draws++
    },end:()=>{ends++}})
  assert.ok(neonPlaces.every(place=>neon.state(place)==='on'))
  assert.deepEqual(neon.lit,saved)
  assert.equal(draws,1)
  assert.equal(field.lap.elapsed,0)
  for(let i=0;i<20;i++)field.update(.05,{...pedal,item:i===0})
  assert.equal(draws,21)
  assert.notEqual(field.lap.pockets.read()[0],'turbo')
  for(let i=0;i<105;i++)field.update(.05,{...pedal,throttle:0,brake:1})
  assert.equal(ends,1,'the driver can skip with a sustained brake')
  assert.ok(reds.size>1,'the brake reached the ground')
  assert.equal(neon.showing,false)
  assert.deepEqual(neon.lit,saved)
  field.advance();field.advance()
  field.update(.05,pedal)
  assert.equal(ends,1)
  assert.ok(keptNow(ctx.root)>50)
  field.dispose()
  assert.equal(keptNow(ctx.root),0,'the rivals go with their scene')
})

// The story HUD uses the same DOM-free shell as the chapter's camera tests.
const canvas=new Proxy({}, {get:(_,key)=>key==='canvas'?undefined:()=>key==='measureText'?{width:10}:
  key==='getImageData'?{data:new Uint8ClampedArray(4)}:{addColorStop(){}},set:()=>true})
class Panel extends EventTarget {
  dataset:Record<string,string>={}
  style={setProperty(){}}
  hidden=false
  private first?:Panel
  readonly children:Panel[]=[]
  get firstChild():Panel {return this.first??=new Panel()}
  get firstElementChild():Panel {return this.firstChild}
  nodes=new Map<string,Panel>()
  querySelector(selector:string){
    if(!this.nodes.has(selector))this.nodes.set(selector,new Panel())
    return this.nodes.get(selector)!
  }
  innerHTML=''
  textContent=''
  setAttribute(){}
  getContext(){return null}
  hasAttribute(){return false}
  toggleAttribute(){}
  remove(){}
  appendChild(){}
  replaceChildren(){}
}

test('the guided sheep drive clears the gate, passes the closing gate and saves the ending',t=>{
  const path=Object.getOwnPropertyDescriptor(globalThis,'Path2D')
  t.after(()=>{if(path)Object.defineProperty(globalThis,'Path2D',path);else Reflect.deleteProperty(globalThis,'Path2D')})
  Object.defineProperty(globalThis,'Path2D',{configurable:true,value:function(){return canvas}})
  const original=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'document',original)
    else Reflect.deleteProperty(globalThis,'document')
  })
  Object.defineProperty(globalThis,'document',{configurable:true,value:{documentElement:{lang:''},createElement:(tag:string)=>tag==="canvas"?{getContext:()=>canvas}:new Panel()}})
  const chapter=storyBook.find(c=>c.id==='sheep')!,ctx=context()
  const heard:string[]=[]
  let ends=0,holds=0
  ctx.hud=new Panel() as unknown as HTMLElement
  ctx.sceneCue=name=>{heard.push(name);return undefined}
  ctx.end=()=>{ends++}
  const field:FamilyField&Story=new Story(ctx,chapter,false)
  new SagaBeats().fire({mission:'sheep',moment:'intro',step:0,field,ctx,say(){}})
  // The very first assisted straight from roamStart to (52,8) runs
  // across the mouth of the pen. Project the built timber to the ground
  // and use five overlapping discs enclosing a 4.64 × 2.12 m Mazda.
  const gate=ctx.root.getObjectByName('Brekka · markbogi')!
  gate.updateWorldMatrix(true,true)
  const boards:Line3[]=[]
  gate.traverse(o=>{
    if(!(o instanceof Mesh)||o.name!=='Hlið · láréttur')return
    o.geometry.computeBoundingBox()
    const edge=(x:number)=>o.localToWorld(new Vector3(x,0,0)).setY(0)
    const {min,max}=o.geometry.boundingBox!
    boards.push(new Line3(edge(min.x),edge(max.x)))
  })
  assert.equal(boards.length,4)
  const centre=new Vector3(),nearest=new Vector3()
  let gap=Infinity,samples=0
  field.run.onStep=({x,z,yaw})=>{
    samples++
    for(const board of boards)for(const offset of [-1.68,-.84,0,.84,1.68]){
      centre.set(x+offset*Math.sin(yaw),0,z-offset*Math.cos(yaw))
      board.closestPointToPoint(centre,true,nearest)
      // Allow 1.3 m for the body and 10 cm around the rail.
      gap=Math.min(gap,centre.distanceTo(nearest)-1.4)
    }
  }
  for(let i=0;i<2400&&!ends;i++){
    // The gate falls to in the seconds in which the page ends (closing.ts): nobody presses then.
    if(field.story.phase==='outro'&&holds<closing/.05-1){
      holds++
      // Without a picture to stand in there is no way in this scene; in the game it is hidden with the hud.
      assert.ok(!ctx.root.getObjectByName('The way')?.visible)
    }
    else if(field.story.phase!=='drive')field.advance()
    field.update(i<360?1/60:.05,pedal)
  }
  t.diagnostic('minimum open-gate clearance '+gap.toFixed(3)+' m over '+samples+' fixed ticks')
  assert.ok(samples>3000&&gap>.2,'gates cross the guided route, gap '+gap)
  gate.traverse(o=>{
    if(o.name==='Hlið'||o.name==='Hlið · löm')assert.equal(Math.abs(o.rotation.y),0,'pen closed')
  })
  assert.deepEqual(heard,['thunk'])
  assert.ok(holds>=35&&holds<=36,holds+' held frames')
  assert.equal(ends,1)
  field.dispose()
})

test('a split keyboard or a helper on a pad can drive the lap and fire the forward pocket',()=>{
  for(const gamepad of [false,true]){
    const pad={id:'Xbox Controller',index:0,connected:true,mapping:'standard',axes:[0,0,0,0],
      buttons:Array.from({length:18},()=>({pressed:false,value:0}))}
    const host=Object.assign(new EventTarget(),{
      navigator:{getGamepads:()=>gamepad?[pad]:[]},localStorage:{getItem:()=>null},
    }) as unknown as Window
    const key=(code:string)=>host.dispatchEvent(Object.assign(new Event('keydown'),{code,repeat:false}))
    const input=new Inputs(host)
    input.poll()
    const crew=new StoryControls(input,'aron',true)
    const controls=()=>{
      input.poll()
      input.actions(true)
      return crew.raceDrive()
    }
    const lap=new OpeningLap({car,tune:makeTune,driverHero:()=>crew.driver})
    if(gamepad){
      pad.buttons[7].value=.64
      pad.buttons[4].value=1
    } else {key('ArrowUp');key('Enter')}
    const start=controls()
    assert.ok(start.throttle>.3)
    assert.equal(start.item,true)
    lap.step(.05,start)
    pad.buttons[4].value=0
    const drive=controls()
    for(let i=0;i<1600&&!lap.done;i++)lap.step(.05,drive)
    assert.ok(lap.done&&lap.elapsed>=60&&lap.elapsed<=75)
    crew.dispose()
  }
})
