import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { Box3, Group, Mesh, Raycaster, Vector3 } from 'three'
import { cars, makeTune } from '../src/cars'
import { sceneActs, sceneCues, sceneFaults, sceneLines, worldLight, type MarkId } from '../src/cutscene'
import { makeView } from '../src/cutscene-camera'
import { CutscenePlayer } from '../src/cutscene-player'
import { films } from '../src/cutscenes'
import { filmsA2 } from '../src/cutscenes/films-a2'
import { bilinnVaknar, bootMarks, garageBeat, type GaragePlan } from '../src/cutscenes/garage-beat'
import { marksA2 as marks } from '../src/cutscenes/marks-a2'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { neon } from '../src/neon-save'
import { findSigns } from '../src/neon-scene'
import { wrenchTurn } from '../src/neon-signs'
import { road624 } from '../src/road-624'
import type { StoryInput } from '../src/story-controls'
import { SagaBeats } from '../src/saga-beats'
import { beatsA2 } from '../src/saga-beats-a2'
import { capSalute } from '../src/saga-props-a2'
import { CabCrew } from '../src/roadworks-crew'
import { storyBook, storyCast } from '../src/story-book'
import { chaseView, framing } from '../src/story-chase'
import type { StoryId } from '../src/story-book'
import { StoryPlay } from '../src/story-play'
import { storyBody } from '../src/story-profiles'
import { terrainFor } from '../src/terrain-height'
import { storyVoiceClips, voiceParts } from '../src/story-voices'
import { makeScenery } from '../src/scenery'
import { makeVehicle } from '../src/vehicle'

const ground=drivingSurface(road624), adults=new Set(['betty','gummi','brodir','mundi','gudni','una','arelia','kristjan','sigurvins','gauja','halli','halla','eyrun'])
const ids=filmsA2.map(f=>f.scene.id)
function context(vehicle:string,extra:Partial<FieldContext>={}):FieldContext {
  const car=cars.find(c=>c.id===vehicle)!
  return {root:new Group(),hud:{} as HTMLElement,track:road624,light:'day',winter:false,car,tune:makeTune,ground,draw(){},end(){},...extra}
}

test('chapters 2 and 3 register five films in the times the story gives them',()=>{
  assert.deepEqual(Object.fromEntries(ids.map(id=>[id,films[id].scene.total])),
    {'s02-open':30,'s02-end':10,'s03-open':30,'s03-garage':4,'s03-end':10})
  for(const id of ids)assert.deepEqual(sceneFaults(films[id].scene,{opening:id.endsWith('-open'),clip:cue=>storyVoiceClips[cue]?.duration}),[],id)
})

test('all twenty-four recordings are the words on screen, and nobody without a voice speaks',()=>{
  const part=voiceParts['saga-a2'], lines=ids.flatMap(id=>sceneLines(films[id].scene)), spoken=Object.keys(storyCast)
  assert.equal(Object.keys(part).length,24)
  for(const line of lines) {
    const clip=storyVoiceClips[line.cue]
    assert.ok(clip,line.cue)
    assert.equal(clip.speaker,line.who,line.cue)
    if(part[line.cue])assert.equal(clip.text,line.is,line.cue)
    assert.ok(clip.duration<=line.hold!+.01,line.cue+' runs '+clip.duration+' of '+line.hold)
    assert.ok(line.en&&line.is,line.cue)
    assert.ok(!['aron','joi','kolla'].includes(line.who))
  }
  const used=new Set([...lines.map(l=>l.cue),...beatsA2.beats!.flatMap(b=>b.cue??[]),
    // Said by the code of a beat, and by the shared hooks of the chapters.
    's02-mid-2','s03-mid-3','utkall-answer-gummi','utkall-answer-gudni','utkall-answer-betty','utkall-done'])
  for(const [cue,clip] of Object.entries(part)) {
    assert.ok(used.has(cue),cue+' is never heard')
    assert.ok(spoken.includes(clip.speaker))
    assert.ok(existsSync(new URL('../src/story-voices/'+clip.file,import.meta.url)),clip.file)
  }
})

test('the bell is answered in time, afi greets once and no line runs into the next',()=>{
  const scenes=ids.map(id=>films[id].scene)
  assert.deepEqual(scenes.flatMap(s=>sceneActs(s).filter(a=>a.do==='greet').map(a=>[s.id,a.who])),[['s02-open','joi']])
  assert.equal(scenes.flatMap(sceneCues).filter(c=>c.cue==='reed').length,0)
  for(const {scene,at,relief} of beatsA2.relief!) {
    assert.ok(relief-at>0&&relief-at<=4,scene)
    assert.ok(sceneCues(films[scene].scene).some(c=>Math.abs(c.at-at)<.06),scene+' has nothing at '+at)
  }
  for(const scene of scenes) {
    const lines=sceneLines(scene).sort((a,b)=>a.t-b.t)
    lines.forEach((l,i)=>{if(i)assert.ok(l.t>=lines[i-1].t+storyVoiceClips[lines[i-1].cue].duration-.001,l.cue)})
  }
})

const chapters:Record<string,StoryId>={'s02-open':'rally','s02-end':'rally','s03-open':'mow','s03-garage':'mow','s03-end':'mow'}
for(const id of ids)test(id+' looks the same at the same time, above ground and four metres from its adults',()=>{
  const {scene,set}=films[id], look=worldLight(scene.world!), ctx=context(scene.handoff.vehicle,{light:look.light,winter:look.winter})
  const seen=makeView()
  ctx.draw=(eye,aim,fov)=>{seen.eye.copy(eye);seen.aim.copy(aim);seen.fov=fov}
  const player=new CutscenePlayer(ctx,scene,set,{framing:framing(chapters[id]),seen:false})
  const samples=scene.shots.flatMap(s=>[.02,.3,.6,.98].map(u=>s.t0+s.dur*u)).concat(scene.total)
  const at=new Vector3(), axis=new Vector3(), right=new Vector3(), up=new Vector3(0,1,0)
  const views=samples.map(t=>{
    player.frame(t)
    assert.ok(Number.isFinite(seen.eye.x+seen.aim.x+seen.fov),id+' '+t)
    assert.ok(seen.eye.y>=ground(seen.eye.x,seen.eye.z)+.1,id+' under the ground at '+t)
    const shot=scene.shots.find(s=>t>=s.t0&&t<s.t0+s.dur)??scene.shots.at(-1)!
    axis.copy(seen.aim).sub(seen.eye).normalize()
    right.crossVectors(axis,up).normalize()
    for(const {who} of shot.acts??[])if(adults.has(who)) {
      player.set.look(who as never,t,at).sub(seen.eye)
      const ahead=at.dot(axis)
      if(ahead>0&&Math.abs(at.dot(right))<ahead*Math.tan(seen.fov*Math.PI/360)*16/9)
        assert.ok(at.length()>=3.95,id+' '+who+' '+at.length().toFixed(2)+' m at '+t.toFixed(2))
    }
    return [seen.eye.clone(),seen.aim.clone(),seen.fov] as const
  })
  samples.forEach((t,i)=>{
    player.frame(t)
    assert.ok(views[i][0].distanceTo(seen.eye)<1e-6&&views[i][1].distanceTo(seen.aim)<1e-6&&views[i][2]===seen.fov,id+' at '+t)
  })
  if(scene.open!==0) {
    // The drive starts from the picture the film leaves.
    player.frame(scene.total)
    const {x,y,z,yaw}=player.set.pose('car',scene.total)
    const chase=chaseView({x,z,h:y,bearing:yaw,speed:scene.handoff.speed},framing(chapters[id]),ground,makeView())
    assert.ok(chase.eye.distanceTo(seen.eye)<.05&&chase.aim.distanceTo(seen.aim)<.05,id+' '+chase.eye.distanceTo(seen.eye))
    const mark=marks[scene.handoff.mark as keyof typeof marks]
    assert.ok(Math.hypot(x-mark.x,z-mark.z)<.05,'the car stands on '+scene.handoff.mark)
    assert.ok(Math.abs(player.set.speed(scene.total)-scene.handoff.speed)<.3)
  }
  player.dispose()
})

// Where a point lands in the picture between the bars, -1 to 1 each way.
const inPicture=(p:Vector3,{eye,aim,fov}:ReturnType<typeof makeView>,screen:number)=>{
  const ahead=aim.clone().sub(eye).normalize(), right=new Vector3().crossVectors(ahead,new Vector3(0,1,0)).normalize(), up=new Vector3().crossVectors(right,ahead)
  const d=p.clone().sub(eye), k=d.dot(ahead)*Math.tan(fov*Math.PI/360)*screen
  return {x:d.dot(right)/k,y:d.dot(up)/k*2.39}
}
const filmed=(id:string)=>{
  const {scene,set}=films[id], view=makeView(), ctx=context(scene.handoff.vehicle,worldLight(scene.world!))
  ctx.draw=(eye,aim,fov)=>{view.eye.copy(eye);view.aim.copy(aim);view.fov=fov}
  return {view,ctx,player:new CutscenePlayer(ctx,scene,set,{framing:framing(chapters[id]),seen:false})}
}

test('the finished car with the two of them in it stands alone in the close-up for most of a second',()=>{
  const {view,ctx,player}=filmed('s02-open'), at=new Vector3(), ray=new Raycaster()
  player.frame(20)
  ctx.root.updateMatrixWorld(true)
  const drawing=ctx.root.getObjectByName('Kappalistinn · bíllinn hans Arons') as Mesh, chalk=drawing.geometry, whole=chalk.drawRange.count
  const crowd:Mesh[]=[]
  ctx.root.traverse(o=>{if(o instanceof Mesh&&o!==drawing)crowd.push(o)})
  const points=()=>Array.from({length:whole/6},(_,i)=>drawing.localToWorld(at.fromBufferAttribute(chalk.getAttribute('position'),4*i).clone()))
  const hidden=(t:number)=>{
    player.frame(t)
    ctx.root.updateMatrixWorld(true)
    const seen=crowd.filter(m=>{for(let o:Mesh['parent']=m;o;o=o.parent)if(!o.visible)return false;return true})
    return points().filter(p=>{
      const {x,y}=inPicture(p,view,16/10)
      assert.ok(Math.abs(x)<.95&&Math.abs(y)<.95,'cropped at '+t+' s: '+x.toFixed(2)+' '+y.toFixed(2))
      ray.set(view.eye,p.clone().sub(view.eye).normalize())
      ray.far=view.eye.distanceTo(p)-.004
      return ray.intersectObjects(seen,false).length
    }).length
  }
  assert.ok(hidden(19.5)>10,'his hand is on it while he draws')
  for(let t=20;t<20.99;t+=.12) {
    assert.equal(hidden(t),0,'something in front of it at '+t.toFixed(2))
    assert.equal(chalk.drawRange.count,whole)
  }
  player.frame(20.98)
  const [a,b]=[points()[0],points().at(-1)!].map(p=>inPicture(p,view,16/9))
  assert.ok(Math.abs(a.x-b.x)+Math.abs(a.y-b.y)>.2,'large enough to read')
  player.dispose()
})

test('the spanner over the workshop stays whole in the picture through its quarter turn',()=>{
  const signs=findSigns(makeScenery(road624,'aurora'))!, pivot=signs.tubes.pivot[0], axis=signs.tubes.axis[0]
  const side=new Vector3().crossVectors(new Vector3(0,1,0),axis).normalize(), up=new Vector3().crossVectors(axis,side)
  const {view,player}=filmed('s02-end')
  let highest=-1
  for(const t of [0,1,2,3.2,3.5,3.79])for(let clock=0;clock<2;clock+=.05) {
    player.frame(t)
    // The ring at the far end of the handle, with its glow.
    const turn=.16+wrenchTurn(clock)
    for(let a=0;a<6.28;a+=.5) {
      const x=2.72+.8*Math.cos(a), y=.8*Math.sin(a)
      const p=pivot.clone().addScaledVector(side,x*Math.cos(turn)-y*Math.sin(turn)).addScaledVector(up,x*Math.sin(turn)+y*Math.cos(turn))
      for(const screen of [16/9,16/10]) {
        const at=inPicture(p,view,screen)
        assert.ok(Math.abs(at.x)<.96&&Math.abs(at.y)<.96,at.x.toFixed(2)+' '+at.y.toFixed(2)+' at '+t+' s')
        highest=Math.max(highest,at.y)
      }
    }
    for(const who of ['aron','joi','gummi'] as const) {
      const {x,y,z}=player.set.pose(who,t)
      assert.ok(inPicture(new Vector3(x,y,z),view,16/10).y>-1,who+' stands on the bar')
    }
  }
  assert.ok(highest>.6,'and it still fills the sky')
  player.dispose()
})

test('the Massey that starts to mow has its driver, its own wheel and every triangle back',()=>{
  const {scene,set}=films['s03-open'], ctx=context('massey',{light:'sunset'}), tractor=makeVehicle(ctx.car,ctx.tune(ctx.car))
  const parts=()=>{let triangles=0, names=0;tractor.root.traverse(o=>{names++;if(o instanceof Mesh)triangles+=(o.geometry.index??o.geometry.attributes.position).count/3});return [names,triangles]}
  const driver=tractor.root.getObjectByName('Driver and steering wheel')!, before=parts()
  const built=set(ctx,scene,tractor)
  assert.equal(driver.visible,false,'Aron himself sits there in the film')
  assert.ok(parts()[1]>1000)
  built.dispose?.()
  assert.equal(driver.visible,true)
  assert.deepEqual(parts(),before)
})

test('every after-scene gives the signs back the way it found them',()=>{
  const before=JSON.stringify(neon)
  for(const id of ids) {
    const {scene,set}=films[id], look=worldLight(scene.world!), ctx=context(scene.handoff.vehicle,look)
    const player=new CutscenePlayer(ctx,scene,set,{framing:framing('mow'),seen:false})
    player.frame(scene.total/2)
    player.dispose()
  }
  assert.equal(JSON.stringify(neon),before)
})

test('the barn cuts its doorway after terrain and before the room and car',()=>{
  const {scene,set}=bilinnVaknar, ctx=context(scene.handoff.vehicle,worldLight(scene.world!))
  const player=new CutscenePlayer(ctx,scene,set,{framing:framing('mow'),seen:false})
  try {
    player.frame(1)
    const {root,driver}=player.set
    const hole=root.getObjectByName('Dyrnar'), room=root.getObjectByName('Hlaðan · inni')
    assert.ok(hole instanceof Mesh && hole.renderOrder>9000)
    assert.ok(room instanceof Mesh && room.renderOrder>hole.renderOrder)
    let solids=0
    driver.root.traverse(o=>{
      if(!(o instanceof Mesh))return
      const materials=Array.isArray(o.material)?o.material:[o.material]
      if(materials.every(m=>m.transparent))return
      assert.ok(o.renderOrder>hole.renderOrder,o.name)
      solids++
    })
    assert.ok(solids>0)
  } finally { player.dispose() }
})

test('one garage beat of four seconds serves the barn, the beach and the snow',()=>{
  assert.equal(bilinnVaknar.scene.total,4)
  const car={x:-60,z:-300,yaw:.4}, {legacy,mummi,away}=bootMarks(car)
  assert.ok(Math.abs(Math.hypot(away.x-car.x,away.z-car.z)-3)<1e-9,'the car rolls three metres')
  assert.ok(Math.hypot(legacy.x-car.x,legacy.z-car.z)>3&&Math.hypot(mummi.x-car.x,mummi.z-car.z)>1)
  const own={...marks,'test.car':car,'test.legacy':legacy,'test.mummi':mummi,'test.away':away}
  const at=(name:string)=>name as MarkId
  const plans:readonly Pick<GaragePlan,'stage'|'wet'|'snow'|'world'>[]=[
    {stage:2,wet:true,world:{light:'sunset',winter:false}},{stage:3,snow:true,world:{light:'aurora',winter:true}}]
  for(const plan of plans) {
    const film=garageBeat({id:'test-garage',title:{is:'Prófun',en:'Test'},stamp:'sun',site:'brekka',lit:['brekka','astun'],marks:own,
      at:{car:at('test.car'),away:at('test.away'),mummi:at('test.mummi'),legacy:at('test.legacy')},
      line:{cue:'s03-garage-1',is:'Sjáðu, Aron! Bíllinn er að vakna!',en:'Look, Aron! The car is waking up!',hold:2},inserts:['flank','pod','wheel'],...plan})
    assert.equal(film.scene.total,4)
    assert.deepEqual(sceneFaults(film.scene,{opening:false,clip:cue=>storyVoiceClips[cue]?.duration}),[])
    const look=worldLight(film.scene.world!), ctx=context(film.scene.handoff.vehicle,look)
    const player=new CutscenePlayer(ctx,film.scene,film.set,{framing:framing('rally'),seen:false})
    for(const t of [0,.8,1.3,1.8,2.3,3,3.9,4])player.frame(t)
    assert.ok(ctx.root.getObjectByName('Verkstæðið í skottinu'),'a workshop in the boot')
    player.dispose()
  }
})

test('both duels are on the path and each beat fires once in its own mission',()=>{
  assert.deepEqual(beatsA2.events,{'rung-8':'duel','rung-7':'duel'})
  const said:string[]=[], beats=new SagaBeats(beatsA2.beats)
  for(let i=0;i<3;i++)beats.fire({mission:'rake',moment:'outro',step:1,say:cue=>said.push(cue)})
  beats.fire({mission:'wrap',moment:'outro',step:1,say:cue=>said.push(cue)})
  assert.deepEqual(said,['s03-mid-2'])
})

// A field that only counts, so a cut can be told from the drive it interrupts.
function job(extra:object) {
  const drawn:number[]=[], said:string[]=[], hud={hidden:false} as HTMLElement
  const ctx=context('massey',{hud,draw:(eye,aim)=>{drawn.push(eye.distanceTo(aim))}})
  let updates=0, advanced=0
  const field={phase:'drive',sagaBusy:false,update(){updates++},advance(){advanced++},dispose(){},...extra}
  const fire=(mission:'quad'|'bale'|'mow'|'roadworks')=>new SagaBeats(beatsA2.beats).fire({mission,moment:'intro',step:0,field:field as never,ctx,say:cue=>said.push(cue)})
  return {ctx,field,said,drawn,fire,get updates(){return updates},get advanced(){return advanced}}
}
const pedal={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,reset:false,shiftUp:false,shiftDown:false,item:false} as StoryInput

test('the missing bell holds the quad for six seconds and lets go on a press',async()=>{
  const {trailRoutes}=await import('../src/trailride-drive')
  const route=trailRoutes.quad, last=route.path[route.stops.at(-2)!]
  for(const press of [false,true]) {
    const run={x:last.x,z:last.z}, play={phase:'drive',home:true,route}
    const j=job({kind:'quad',play,run})
    j.fire('quad')
    const {field}=j
    ;(field.update as (dt:number,input:StoryInput)=>void)(1/30,pedal)
    assert.equal(field.sagaBusy,false,'not before the quad is there')
    const post=j.ctx.root.getObjectByName('Tómur krókur')!.position
    run.x=post.x-6;run.z=post.z-6
    ;(field.update as (dt:number,input:StoryInput)=>void)(1/30,pedal)
    assert.equal(field.sagaBusy,true)
    assert.equal(j.ctx.hud.hidden,true)
    const held=j.updates
    let t=0
    while(field.sagaBusy&&t<9) {
      t+=1/30
      ;(field.update as (dt:number,input:StoryInput)=>void)(1/30,{...pedal,item:press&&t>1.5})
    }
    assert.equal(j.updates,held,'the quad waits')
    assert.ok(press?t<1.6:Math.abs(t-6)<.1,t+' s')
    assert.equal(j.ctx.hud.hidden,false)
    assert.deepEqual(j.said,['s02-mid-2'])
    ;(field.update as (dt:number,input:StoryInput)=>void)(1/30,pedal)
    assert.equal(field.sagaBusy,false,'once a ride')
  }
})

test('the tasted turnip waits for the way to the third row, and Confirm ends it',()=>{
  const story={phase:'drive',step:0,target:1,game:undefined,progress:0}, j=job({story})
  j.fire('bale')
  const go=(n:number)=>{for(let i=0;i<n;i++)(j.field.update as (dt:number,input:StoryInput)=>void)(1/30,pedal)}
  go(60)
  assert.equal(j.field.sagaBusy,false)
  story.target=2
  go(30)
  assert.equal(j.field.sagaBusy,true)
  go(45)
  assert.deepEqual(j.said,['s03-mid-3'])
  j.field.advance()
  assert.equal(j.field.sagaBusy,false)
  assert.equal(j.advanced,0,'the press belonged to the cut')
  assert.equal(j.ctx.root.getObjectByName('Rófurnar hennar Unu')!.children.length,2)
  const bed=j.ctx.root.getObjectByName('Rófugarðurinn hennar Unu')!, middle=new Box3().setFromObject(bed).getCenter(new Vector3())
  assert.ok(Math.hypot(middle.x+7.4,middle.z+18.4)>7.8&&Math.hypot(middle.x+7.4,middle.z+18.4)<9.5,'between the house and its garden fence')
})

test('the real baling reaches the turnip, and a thumb still busy with the second bale neither ends it nor eats its line',()=>{
  const chapter=storyBook.find(c=>c.id==='bale')!
  for(const mash of [false,true]) {
    const story=new StoryPlay(chapter,false,undefined,null as never), run=storyBody(terrainFor(road624),chapter,cars.find(c=>c.id===chapter.car)!)
    story.place(run)
    story.advance()
    const j=job({story,run,advance(){story.advance()},update(dt:number,input:StoryInput){run.update(dt,story.controls(dt,run,input));story.update(dt,run,input)}})
    j.fire('bale')
    let cut=0
    for(let t=0;t<60&&!story.game;t+=1/30) {
      const input={...pedal,steer:Math.max(-1,Math.min(1,story.bearing*2)),item:mash&&Math.round(t*30)%9===0}
      ;(j.field.update as (dt:number,input:StoryInput)=>void)(1/30,input)
      if(j.field.sagaBusy)cut+=1/30
    }
    assert.ok(story.game,'the page comes after the third row')
    assert.deepEqual(j.said,['s03-mid-3'])
    assert.ok(mash?cut>=.8&&cut<1.4:Math.abs(cut-5)<.1,cut+' s')
  }
})

test('a job answers the call two seconds in, and not when it is picked up again halfway',()=>{
  for(const target of [0,3]) {
    const story={phase:'intro',step:0,target}, j=job({story})
    j.fire('mow')
    const go=(n:number)=>{for(let i=0;i<n;i++)(j.field.update as (dt:number,input:StoryInput)=>void)(.1,pedal)}
    go(40)
    assert.deepEqual(j.said,[])
    story.phase='drive'
    go(19)
    assert.deepEqual(j.said,[])
    go(4)
    assert.deepEqual(j.said,target?[]:['utkall-answer-gudni'])
  }
})

test('the mowing starts without the two lines its film has said, and still owes the ones that were skipped',()=>{
  const {scene,set}=films['s03-open'], look=worldLight(scene.world!), chapter=storyBook.find(c=>c.id==='mow')!
  const begin=(sagaOpening?:string)=>{
    const story=new StoryPlay(chapter,false,undefined,null as never), run=storyBody(terrainFor(road624),chapter,cars.find(c=>c.id==='massey')!)
    story.place(run)
    const field={story,run,phase:'drive',update(){},advance(){},dispose(){}}
    new SagaBeats(beatsA2.beats).fire({mission:'mow',moment:'intro',step:0,field:field as never,ctx:context('massey',{sagaOpening}),say(){}})
    return {story,run}
  }
  assert.equal(begin().story.phase,'intro','a replay from the map')
  for(const [seconds,owed] of [[.3,0],[2,1],[30,undefined]] as const) {
    const player=new CutscenePlayer(context('massey',{light:look.light,winter:look.winter}),scene,set,{framing:framing('mow')})
    for(let i=0;i<seconds*20&&player.update(.05,{aron:0,joi:0});i++);
    if(!player.done)player.jump()
    const said=scene.shots.flatMap(s=>s.lines??[]).filter(l=>l.cue.startsWith('mow-intro')&&!player.unheard.includes(l)).length
    player.dispose()
    const {story,run}=begin('s03-open')
    assert.equal(said,owed??2)
    assert.equal(story.phase,'drive')
    assert.equal(story.step+story.target,0,'its first step')
    assert.ok(run.speed>5)
    assert.equal(story.carried,owed!==undefined)
    if(owed!==undefined)assert.equal(story.line,chapter.intro[owed])
  }
})

test('afi bends his own arm to his hat and puts it back exactly',()=>{
  const crew=new CabCrew(()=>'aron'), cab=new Group()
  crew.board({parent:cab,x:0,base:1.38,z:0,width:1.66,length:1.48,height:1.75})
  const joi=crew.joi.root, body=joi.getObjectByName('Hi-vis and hard hat') as Mesh, at=body.geometry.attributes.position
  const rest=Float32Array.from(at.array), salute=capSalute(joi)
  salute(1)
  const moved=new Set<number>()
  let top=0
  for(let i=0;i<at.count;i++)if(Math.abs(at.array[3*i]-rest[3*i])+Math.abs(at.array[3*i+1]-rest[3*i+1])+Math.abs(at.array[3*i+2]-rest[3*i+2])>1e-4) {
    moved.add(i)
    top=Math.max(top,at.array[3*i+1])
    assert.ok(rest[3*i]>.1,'only the outer arm')
  }
  assert.ok(moved.size>250&&moved.size<at.count/3,moved.size+' vertices')
  assert.ok(top>.88&&top<1,'the hand is at the peak, '+top)
  salute(0)
  for(let i=0;i<rest.length;i++)assert.ok(Math.abs(at.array[i]-rest[i])<1e-3)
})
