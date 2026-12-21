import assert from 'node:assert/strict'
import { statSync } from 'node:fs'
import test from 'node:test'
import { Group, InstancedMesh, Mesh, Raycaster, SkinnedMesh, Vector3, Scene, FogExp2, PerspectiveCamera } from 'three'
import { cars, makeTune } from '../src/cars'
import { sceneActs, sceneCues, sceneFaults, sceneLines, worldLight, type ActorId } from '../src/cutscene'
import { makeView } from '../src/cutscene-camera'
import { CutscenePlayer } from '../src/cutscene-player'
import { filmsA4 } from '../src/cutscenes/films-a4'
import { marksA4 } from '../src/cutscenes/marks-a4'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { runway } from '../src/flight-routes'
import { ClueBook, clueRoad, clueStops, firstLight, searchLeg, stone } from '../src/ghost-clues'
import { flightClues, ovalPoint, ovalReveal } from '../src/ghost-oval'
import { road624 } from '../src/road-624'
import { RoamDiscoveries, roamFinds } from '../src/roam-discoveries'
import type { RoamDrive } from '../src/roam-drive'
import { courtesyStar, makeRoamTreasures } from '../src/roam-treasures'
import { beatsA4 } from '../src/saga-beats-a4'
import { markSeen, forgetSeen } from '../src/cutscene-seen'
import { finishRung } from '../src/kappalisti'
import type { FamilyField } from '../src/saga'
import { miniDocument } from './mini-dom'
import { chaseView, framing } from '../src/story-chase'
import { storyVoiceClips, voiceParts } from '../src/story-voices'
import { clueNote, cluePicture, suspectsPage } from '../src/suspects-page'

const ground=drivingSurface(road624)
const gap=(a:{x:number,z:number},b:{x:number,z:number})=>Math.hypot(a.x-b.x,a.z-b.z)

test('chapter six keeps the ghost, two verses and a silent pair of heroes',()=>{
  const clips=voiceParts['saga-a4']
  const ordered=[...Array.from({length:4},(_,i)=>'s06-open-'+(i+1)),...Array.from({length:11},(_,i)=>'s06-mid-'+(i+1)),
    's06-end-1','s06-end-2','visa-ghost-arelia','visa-ghost-kristjan']
  const caps=[2.9,4.5,3.6,3.9,4.2,3,3.7,4.1,3.7,4.2,5,4.4,3.9,4.3,3.4,2.8,2.2,7.8,7.6]
  assert.deepEqual(Object.keys(clips).sort(),[...ordered].sort())
  for(const [i,id] of ordered.entries()) {
    const c=clips[id]
    assert.equal(storyVoiceClips[id],c)
    assert.ok(c.duration>0&&c.duration<=caps[i],id+' '+c.duration)
    assert.ok(statSync(new URL('../src/story-voices/'+c.file,import.meta.url)).size>4000)
    assert.ok(['arelia','gummi','kristjan','brodir','una','sigurvins','betty'].includes(c.speaker))
  }
})

test('the two reels play contiguously, with subtitles, room for every line and a turnip within four seconds',()=>{
  assert.deepEqual(filmsA4.map(f=>[f.scene.id,f.scene.total]),[['s06-open',30],['s06-end',12]])
  for(const {scene} of filmsA4) {
    assert.deepEqual(sceneFaults(scene,{opening:scene.id.endsWith('-open'),clip:cue=>storyVoiceClips[cue]?.duration}),[])
    assert.ok(!sceneCues(scene).some(c=>c.cue==='reed'))
    assert.ok(!sceneActs(scene).some(a=>a.do==='greet'))
    for(const line of sceneLines(scene)) {
      assert.equal(storyVoiceClips[line.cue]?.speaker,line.who,line.cue)
      assert.equal(storyVoiceClips[line.cue].text,line.is)
    }
  }
  assert.equal(beatsA4.events?.['rung-4'],'duel')
  const [{scene,at,relief}]=beatsA4.relief!
  assert.equal(scene,'s06-end')
  assert.ok(relief-at<=4)
  assert.ok(sceneCues(filmsA4[1].scene).some(c=>c.cue==='plip'&&Math.abs(c.at-relief)<.05))
})

for(const {scene,set,chapter} of filmsA4)test(scene.id+' gives the same framing on a rewatch, keeps clear of adults and accepts a skip from the other seat',()=>{
  const view=makeView()
  const ctx={root:new Group(),hud:{} as HTMLElement,ground,track:road624,...worldLight(scene.world!),motion:true,
    car:cars.find(x=>x.id===scene.handoff.vehicle)!,tune:makeTune,end(){},
    draw:(eye,aim,fov)=>{view.eye.copy(eye);view.aim.copy(aim);view.fov=fov}} as FieldContext
  const lens=framing(chapter!)
  const player=new CutscenePlayer(ctx,scene,set,{framing:lens,seen:true})
  const times=Array.from({length:scene.total*10+1},(_,i)=>i/10)
  const frames=times.map(t=>{
    player.frame(t)
    const {eye,aim,fov}=view
    const faces:ActorId[]=scene.id==='s06-open'?
      t>=7.3&&t<10?['kristjan']:t>=13.4&&t<14.58?['logi']:
      t>=15.3&&t<17.7?['arelia','logi']:t>=17.7&&t<19.5?['arelia']:[]:
      t>=4.5&&t<8.5?['logi','gummi']:[]
    for(const who of faces) {
      const d=eye.distanceTo(player.set.look(who,t,new Vector3()))
      assert.ok(d>=4,who+' at '+t+' is '+d+' m from the lens')
    }
    if(scene.id==='s06-end'&&t<4.5) {
      const visible=new Set<string>()
      ctx.root.traverseVisible(o=>{if(o.name)visible.add(o.name)})
      assert.ok(visible.has('Bettý · duvet cover')&&!visible.has('Kolla · figure'),'Only the sheet at '+t)
      assert.equal(visible.has('Runway · two glints'),t<3)
      const distance=eye.distanceTo(player.set.look('kolla',t,new Vector3()))
      assert.ok(distance>=(t<1.74?199:32),'Ghost is only '+distance+' m from the lens at '+t)
    }
    assert.ok(Number.isFinite(eye.lengthSq()+aim.lengthSq()+fov))
    assert.ok(eye.y>ground(eye.x,eye.z)+.2)
    return {eye:eye.clone(),aim:aim.clone(),fov}
  })
  if(scene.id==='s06-open') {
    const end=player.set.pose('car',scene.total),chase=makeView()
    chaseView({...end,h:end.y,bearing:end.yaw,speed:scene.handoff.speed},lens,ground,chase)
    assert.ok(chase.eye.distanceTo(view.eye)<.05&&chase.aim.distanceTo(view.aim)<.05)
    assert.equal(view.fov,chase.fov)
    assert.equal(player.set.speed(scene.handoff.liveAt),scene.handoff.speed)
    // Sample the fingers in book space. The camera can see the red
    // circles even when the fingertips have slipped underneath the paper.
    for(const [t,x,z] of [[4.53,-.24,0],[5.51,.076,-.055],[6.56,.25,.113]]) {
      player.frame(t)
      ctx.root.updateMatrixWorld(true)
      const book=ctx.root.getObjectByName('Ferðabókin')!
      const local=book.matrixWorld.clone().invert(),p=new Vector3(),mark=new Vector3(x,.055,z)
      let nearest=Infinity,under=Infinity
      ctx.root.traverseVisible(hand=>{
        if(!(hand instanceof Mesh)||hand.name!=='Acting hand')return
        const pos=hand.geometry.getAttribute('position')
        const matrix=local.clone().multiply(hand.matrixWorld)
        for(let i=0;i<pos.count;i++) {
          p.fromBufferAttribute(pos,i).applyMatrix4(matrix)
          nearest=Math.min(nearest,mark.distanceTo(p))
          under=Math.min(under,p.y)
        }
      })
      assert.ok(nearest<.03&&under>.04,'Fingers above the open book at '+t+' s, gap '+nearest+' and height '+under)
    }
  }
  if(scene.id==='s06-end') {
    // The hip settles on painted metal, with the bonnet moving under it.
    const ray=new Raycaster(),panels:Mesh[]=[]
    player.set.driver!.root.traverse(o=>{if(o instanceof Mesh)panels.push(o)})
    const body=ctx.root.getObjectByName('Logi Bróðir · figure') as SkinnedMesh
    const pilot=ctx.root.getObjectByName('Gummi í Ástúni · figure') as SkinnedMesh
    const lens=new PerspectiveCamera(33,16/9,.1,3000)
    const v=new Vector3()
    for(const t of [5.1,5.2,5.4,6,7.8,8.45]) {
      player.frame(t)
      ctx.root.updateMatrixWorld(true)
      // Both hands point across the frame. Leave the pilot's face free
      // while he delivers the punchline.
      lens.position.copy(view.eye);lens.lookAt(view.aim);lens.updateMatrixWorld()
      const face=pilot.skeleton.getBoneByName('head')!.getWorldPosition(v).project(lens).x
      for(const side of ['indexR','indexL']) {
        const hand=body.skeleton.getBoneByName(side)!.getWorldPosition(v).project(lens).x
        assert.ok(hand-face>.15,'Hand across Gummi at '+t)
      }
      const p=player.set.pose('logi',t)
      ray.set(new Vector3(p.x,p.y+2,p.z),new Vector3(0,-1,0))
      const paint=ray.intersectObjects(panels,false)[0]
      assert.ok(paint&&Math.abs(paint.point.y-p.y-.8)<.04,'Missed the bonnet at '+t)
      // Skin the trouser legs, since bind-pose bounds describe a standing
      // figure even after the animated hips have settled on the Lancer.
      let seat=Infinity,heels=Infinity
      for(let i=0;i<body.geometry.getAttribute('position').count;i++) {
        body.getVertexPosition(i,v).applyMatrix4(body.matrixWorld)
        const dist=Math.hypot(v.x-p.x,v.z-p.z)
        if(dist<.19)seat=Math.min(seat,v.y)
        if(v.y<p.y+.635)heels=Math.min(heels,dist)
      }
      assert.ok(Math.abs(seat-paint.point.y)<.018,'Seat at '+t+' s, gap '+(seat-paint.point.y))
      assert.ok(heels>.38&&heels<.74,'Heels clear of the bumper at '+t)
    }
  }
  for(let i=times.length-1;i>=0;i--) {
    player.frame(times[i])
    assert.ok(frames[i].eye.distanceTo(view.eye)<1e-6&&frames[i].aim.distanceTo(view.aim)<1e-6)
    assert.equal(frames[i].fov,view.fov)
  }
  player.update(.1,{joi:0,aron:1})
  for(let i=0;i<8;i++)player.update(.1,{joi:1,aron:1})
  assert.ok(player.skipped&&player.done)
  assert.equal(player.time,scene.total)
  player.dispose()
})

test('a clue lands once and returning to the same page preserves the finished leg',()=>{
  let saved=''
  const store=()=>({getItem:()=>saved,setItem:(_k:string,v:string)=>{saved=v}})
  const a=new ClueBook(store)
  for(const n of [1,2,3] as const){assert.ok(a.take(n));assert.ok(!a.take(n))}
  a.finish('haywing')
  const b=new ClueBook(store)
  assert.ok(b.done('haywing')&&!b.done('heli')&&b.has(3)&&!b.has(4))
  for(const n of [4,5] as const)assert.ok(b.take(n))
  b.finish('heli')
  const c=new ClueBook(store)
  assert.ok(c.done('heli')&&clueStops.every(({id})=>c.has(id)))
  for(saved of ['?','null','{"found":"1","done":"heli"}']) {
    const invalid=new ClueBook(store)
    assert.ok(!invalid.has(1)&&!invalid.done('heli'))
  }
  const refused=new ClueBook(()=>{throw new Error('unavailable')})
  assert.ok(refused.take(3)&&refused.has(3))
})

test('the five pictures and the two chalk crosses keep the third suspect in play',()=>{
  const crosses=(bike:boolean,ducks:boolean)=>suspectsPage(bike,ducks).match(/M16 24L80 84/g)?.length??0
  assert.equal(crosses(false,false),0)
  assert.equal(crosses(true,false),1)
  assert.equal(crosses(true,true),2)
  assert.equal(new Set(clueStops.map(({id})=>cluePicture(id))).size,5)
  const note=clueNote()
  assert.equal(note.geometry.parameters.width,.24)
  assert.equal(note.geometry.parameters.height,.16)
  note.geometry.dispose();note.material.dispose()
})

test('a pedal alone reaches the five clues and the camera sees a closed oval around the real runway',()=>{
  for(const {id,at} of clueStops) {
    const p=clueRoad(id,at)
    assert.ok(gap(p,clueRoad(id,at-1.1))<2)
    assert.ok(Number.isFinite(ground(p.x,p.z)))
  }
  assert.ok(gap(road624.at(6930).position,stone)<.01)
  assert.ok(gap(ovalPoint(0),ovalPoint(Math.PI*2))<.01)
  assert.ok(gap(ovalPoint(0),ovalPoint(Math.PI))>300)
  assert.ok(Math.abs(gap(marksA4['astun.shape'],runway.at(60))-200)<.01)
})


test('a greeting at the rock earns a Free Roam star on exactly the same clock as the next pickup',()=>{
  const book=new RoamDiscoveries(()=>({getItem:()=>null,setItem(){}}))
  const car={...stone,recovered:false,nitro:.6} as RoamDrive
  const items=makeRoamTreasures({ground,root:new Group(),light:'sunset'},roamFinds,book)
  items.update(0,car)
  courtesyStar(car)
  assert.equal(book.streak,1)
  assert.equal(car.nitro,.85)
  const star=roamFinds.find(f=>f.kind==='star')!
  car.x=star.x;car.z=star.z
  assert.equal(book.update(19,car),star)
  assert.equal(book.streak,2)
  assert.equal(car.nitro,1)
  book.update(20,car)
  assert.equal(book.streak,2)
  book.update(.01,car)
  assert.equal(book.streak,0)
  assert.equal(book.count,0)
})

test('one small pedal from the helper finds every clue, returns to the flight and leaves both skip routes open',t=>{
  const hud=miniDocument(t) as unknown as HTMLElement
  markSeen('s06-open');finishRung(4,false)
  t.after(forgetSeen)
  const spoken:string[]=[],sounds:string[]=[]
  let played=0,exits=0,advances=0,firstFrames=0
  const host=document.createElement('div')
  hud.append(host)
  const root=new Group(),plane=new Group()
  root.add(plane)
  const ctx={root,hud,ground,track:road624,light:'sunset',winter:false,motion:true,
    car:cars.find(c=>c.id==='cx30')!,tune:makeTune,end(){},heroPedals:()=>({aron:0,joi:.46}),
    draw:(eye,aim)=>{assert.ok(Number.isFinite(eye.lengthSq()+aim.lengthSq()))},
    sceneCue:name=>{sounds.push(name)},
    film:()=>({voice:{play(id:string){spoken.push(id)},clear(){},position:undefined},frame(){},stop(){exits++}})} as FieldContext
  const input={throttle:0,steer:0,brake:0,handbrake:false,boost:false,reset:false,clutch:0,shiftUp:false,shiftDown:false}
  const begin=(mission:'haywing'|'heli')=>{
    const field:FamilyField={phase:'intro',advance(){advances++},update(dt){if(dt)played++;else firstFrames++},dispose(){}}
    searchLeg({field,ctx,mission,moment:'intro',step:0,say(){}})
    assert.ok(field.sagaBusy)
    assert.equal(host.style.display,'none')
    assert.equal(plane.visible,false)
    return field
  }
  for(const mission of ['haywing','heli'] as const) {
    const field=begin(mission)
    const phases=new Set<string>()
    let ovalFrame=0
    for(let i=0;i<1300&&field.sagaBusy;i++) {
      field.update(.1,input)
      const beat=hud.querySelector<HTMLElement>('.sporin')?.dataset.beat
      if(beat)phases.add(beat)
      if(beat==='oval') {
        ovalFrame++
        assert.equal(spoken.includes('s06-mid-10'),ovalFrame/10>=ovalReveal,'Question on rise frame '+ovalFrame)
      }
    }
    assert.equal(field.sagaBusy,false)
    assert.equal(plane.visible,true)
    assert.equal(hud.querySelector('.sporin'),null)
    assert.deepEqual([...phases],mission==='haywing'?['milk','road']:['runway','hall','ducks','flashes','oval'])
    field.update(.1,input);field.advance()
  }
  assert.equal(played,2)
  assert.equal(firstFrames,2)
  assert.equal(advances,2)
  assert.equal(sounds.filter(n=>n==='clue').length,5)
  assert.deepEqual(spoken,['s06-mid-7','s06-mid-1','visa-ghost-arelia','s06-mid-2','s06-mid-3','visa-ghost-kristjan',
    's06-mid-4','s06-mid-5','s06-mid-8','s06-mid-9','s06-mid-10'])
  const skipped=begin('heli')
  skipped.advance()
  assert.equal(skipped.sagaBusy,false)
  const brake=begin('haywing')
  for(let i=0;i<12;i++)brake.update(.1,{...input,brake:1})
  assert.equal(brake.sagaBusy,false)
  assert.equal(exits,4)
  assert.equal(hud.children.length,1)
})


test('the live drone inherits the last lens from the tablet, clears the fog and returns the camera on exit',t=>{
  markSeen('s06-open');t.after(forgetSeen)
  const world=new Scene(),root=new Group(),fog=new FogExp2(0xeeffff,.0013)
  world.fog=fog;world.add(root)
  const view=makeView(),goal=makeView()
  const draw:FieldContext['draw']=(eye,aim,fov)=>{view.eye.copy(eye);view.aim.copy(aim);view.fov=fov}
  const ctx={root,ground,draw,track:road624,motion:true,car:cars.find(c=>c.id==='cx30')!,tune:makeTune,
    hud:{} as HTMLElement,...worldLight(filmsA4[0].scene.world!),end(){}} as FieldContext
  const [{scene,set,chapter}]=filmsA4
  const player=new CutscenePlayer(ctx,scene,set,{framing:framing(chapter!)})
  player.viewAt(scene.total,goal);player.dispose()
  const testEye=new Vector3(47,17,18),testAim=new Vector3(20,10,6)
  const field:FamilyField={advance(){},update(dt){ctx.draw(testEye,testAim,51,dt)},dispose(){}}
  const spoken:string[]=[]
  const start=()=>firstLight({ctx,field,say:id=>spoken.push(id),mission:'shepherd',moment:'intro',step:0})
  const input={throttle:0,steer:0,brake:0,handbrake:false,boost:false,reset:false,clutch:0,shiftUp:false,shiftDown:false}
  start()
  field.update(.016,input)
  assert.ok(goal.eye.distanceTo(view.eye)<.05&&goal.aim.distanceTo(view.aim)<.05)
  assert.equal(view.fov,goal.fov)
  assert.ok(fog.density>.02)
  for(let i=0;i<101;i++)field.update(.1,input)
  assert.deepEqual(spoken,['utkall-answer-gummi'])
  assert.equal(ctx.draw,draw);assert.equal(fog.density,.0013)
  assert.deepEqual(view.eye,testEye);assert.deepEqual(view.aim,testAim)
  start();field.update(.03,input);field.dispose()
  assert.equal(ctx.draw,draw);assert.equal(fog.density,.0013)
})


test('the helicopter stays clear of the notebook and the camera fits every hoofprint before it cuts',()=>{
  const lens=new PerspectiveCamera(54,4/3,.01,3000)
  const set=flightClues({ground,draw(eye,aim,fov){
    lens.position.copy(eye);lens.lookAt(aim);lens.fov=fov
    lens.updateProjectionMatrix();lens.updateMatrixWorld()
  }})
  const heli=set.root.getObjectByName('Brekka · Hringur')!
  const shadows=set.root.getObjectByName('Sporin · sunset shadows') as InstancedMesh
  const complete=shadows.count
  for(let frame=0;frame<=60;frame++) {
    set.frame('oval',frame/10,.1)
    const h=heli.position.clone().project(lens)
    assert.ok(Math.abs(h.x)<.5&&h.y<.55&&h.y>-.3)
    assert.equal(shadows.count===complete,frame/10>=ovalReveal)
    if(frame/10<ovalReveal)continue
    for(let i=0;i<180;i++) {
      const {x,z}=ovalPoint(i*Math.PI/90)
      const p=new Vector3(x,ground(x,z),z).project(lens)
      assert.ok(Math.abs(p.x)<.99&&Math.abs(p.y)<.55,'Oval endpoint outside frame at '+i+' ('+p.x+', '+p.y+')')
    }
  }
})
