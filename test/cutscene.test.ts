import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FogExp2, Group, InstancedBufferGeometry, Mesh, Scene, Vector3, type Object3D } from 'three'
import { cars, makeTune } from '../src/cars'
import { barsOutAt, captionLines, captionParts, captionRows, sceneActs, sceneCues, sceneFaults, sceneLines, shotIndex, worldLight, type Cutscene, type Line } from '../src/cutscene'
import { makeView } from '../src/cutscene-camera'
import { drawFogIn } from '../src/cutscene-field'
import { CutscenePlayer, type SceneAudio } from '../src/cutscene-player'
import { railDistance, railSpeed, type Rail } from '../src/cutscene-set'
import { lineAt, screenAt, tubeDies, tubeLevel } from '../src/cutscene-timeline'
import { films, reels, reelWorld } from '../src/cutscenes'
import { iFyrra, yearTurns } from '../src/cutscenes/i-fyrra'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { NeonSigns, neonSlots } from '../src/neon-signs'
import { NeonBook } from '../src/neon-save'
import { setLanguage } from '../src/i18n'
import { localGridSize, Race } from '../src/race'
import { road624 } from '../src/road-624'
import { chaseView, framing } from '../src/story-chase'
import { storyCast } from '../src/story-book'
import { racingTracks } from '../src/tracks'
import { storyVoiceClips } from '../src/story-voices'

const surface=drivingSurface(road624)
// The real set, with a lens that only writes down where it was.
function stage(id:string,extra:Partial<FieldContext>={}) {
  const {scene,set}=films[id], car=cars.find(c=>c.id===scene.handoff.vehicle)!
  const seen:{eye:Vector3,aim:Vector3,fov:number,speed:number}[]=[]
  const ctx={root:new Group(),hud:{} as HTMLElement,track:road624,...worldLight(scene.world!),motion:true,
    car,tune:makeTune,ground:surface,end(){},
    draw:(eye,aim,fov,_dt,_model,speed)=>seen.push({eye:eye.clone(),aim:aim.clone(),fov,speed:speed??0}),...extra} as FieldContext
  return {scene,set,ctx,seen}
}
const play=(id:string,options:Partial<ConstructorParameters<typeof CutscenePlayer>[3]>={},extra:Partial<FieldContext>={})=>{
  const {scene,set,ctx,seen}=stage(id,extra)
  return {scene,ctx,seen,player:new CutscenePlayer(ctx,scene,set,{framing:framing('sheep'),seen:false,...options})}
}
const rest={aron:0,joi:0}

test('every film keeps the rules of the house',()=>{
  for(const {scene} of Object.values(films)) {
    const opening=reels.some(r=>r.films[0].scene===scene && (r.at==='opening'||r.at==='before'||scene.id.endsWith('-open')))
    assert.deepEqual(sceneFaults(scene,{opening,clip:cue=>storyVoiceClips[cue]?.duration}),[])
  }
  // The rules themselves notice a mistake.
  const broken={...iFyrra,total:19,shots:iFyrra.shots.map((s,i)=>i===2?{...s,t0:7.6}:s)}
  const faults=sceneFaults(broken)
  assert.ok(faults.some(f=>/shot 3 starts at 7.6/.test(f)),faults.join('\n'))
  assert.ok(faults.some(f=>/total says 19/.test(f)))
})

// One spoken line of the host, meaning what a silent rival says with his horn.
const relay:Line={t:8,cue:'kappakort-logi-boast',who:'sigurvins',via:'radio',is:'Logi glottir: Lancerinn á bikarinn, litli bróðir!',
  en:'Logi grins: The Lancer owns the Cup, little brother!',hold:2.8,
  shown:{who:'logi',is:'Lancerinn á bikarinn, litli bróðir!',en:'The Lancer owns the Cup, little brother!'}}
const relayed=(line:Line,acts=true):Cutscene=>({...iFyrra,cast:[...iFyrra.cast,'logi'],shots:iFyrra.shots.map((s,i)=>i===2?
  {...s,lines:[line],acts:[...s.acts!,...acts?[{who:'logi' as const,at:'hall.yard' as const,t:7.8,do:'arm' as const}]:[]]}:s)})

test('someone without a voice is captioned with their own name and words, and does something as they mean it',t=>{
  t.after(()=>setLanguage('en'))
  const scene=relayed(relay)
  assert.deepEqual(sceneFaults(scene),[])
  setLanguage('is')
  assert.equal(screenAt(scene,9).caption?.text,'Lancerinn á bikarinn, litli bróðir!')
  assert.equal(screenAt(scene,9).caption?.line.shown?.who,'logi')
  assert.equal(screenAt(scene,9).radio?.line.who,'sigurvins','the voice and the portrait are the host’s')
  setLanguage('en')
  assert.equal(screenAt(scene,9).caption?.text,'The Lancer owns the Cup, little brother!')
  assert.match(sceneFaults(relayed(relay,false)).join(),/shows the words of logi, who does nothing/)
  assert.match(sceneFaults(relayed({...relay,shown:{...relay.shown!,en:' '}})).join(),/lacks a language/)
  // A line never starts over the one before it, also when a recording runs long.
  assert.match(sceneFaults(iFyrra,{clip:cue=>cue==='i-fyrra-betty-1'?1.9:undefined}).join(),/i-fyrra-betty-2 starts before i-fyrra-betty-1 has ended/)
})

test('the closing answer follows the recorded pause without shortening either translation',t=>{
  t.after(()=>setLanguage('en'))
  const line:Line={t:8,cue:'rally-outro-1',who:'arelia',via:'room',hold:4.25,captionBreak:3,
    is:'Aron Máni, nú sé ég hvar markið er. Þar sem allir bíða!',
    en:"Aron Máni, now I see where the finish is. Where everyone's waiting!"}
  const scene=relayed(line),clip=(cue:string)=>storyVoiceClips[cue]?.duration
  assert.deepEqual(sceneFaults(scene,{clip}),[])
  for(const lang of ['is','en'] as const) {
    setLanguage(lang)
    const early=screenAt(scene,10.9,clip).caption!,late=screenAt(scene,11.1,clip).caption!
    assert.equal(early.text+' '+late.text,line[lang])
    assert.equal(early.line,late.line)
    assert.ok(early.text.endsWith('.')&&late.text.endsWith('!'))
    for(const {text} of [early,late])assert.ok(captionRows(text).length<=captionLines)
  }
  assert.match(sceneFaults(relayed({...line,captionBreak:undefined})).join(),/does not fit the lower bar/)
  assert.match(sceneFaults(relayed({...line,captionBreak:5})).join(),/outside the recording/)
  assert.match(sceneFaults(relayed({...line,en:line.en.replace('. ', ' ')})).join(),/needs two sentences/)
})

test('a light the sky does not have yet is shown by the nearest one it has',()=>{
  assert.deepEqual(worldLight({light:'aurora',winter:true}),{light:'aurora',winter:true})
  assert.deepEqual(worldLight({light:'blue',winter:false}),{light:'sunset',winter:false})
  assert.deepEqual(worldLight({light:'nightFog',winter:false}),{light:'aurora',winter:false,fog:60})
  assert.deepEqual(worldLight({light:'storm',winter:false}),{light:'rain',winter:true})
  const world=new Scene(), root=new Group(), fog=world.fog=new FogExp2(0,.0007)
  world.add(root)
  const clear=drawFogIn(root,60)
  assert.ok(Math.exp(-((fog.density*60)**2))<.02,'nothing shows past 60 m')
  clear()
  assert.equal(fog.density,.0007)
  drawFogIn(root)()
  drawFogIn(new Group(),60)()
  assert.equal(fog.density,.0007)
})

test('the film replaces just the hall sign and restores the current lamp and blackout state on exit',()=>{
  const book=new NeonBook(()=>{throw Error('no storage')})
  book.light('hall');book.light('brekka')
  const root=new Group(),land=new Group(),world=new Scene()
  world.add(root,land)
  const signs=new NeonSigns('aurora',{value:1},book)
  land.userData.neon=signs
  for(const id of ['hall','brekka'] as const)signs.mounted.set(id,{id,site:new Vector3(),normal:new Vector3()})
  const {player}=play('i-fyrra',{},{root})
  const [first,count]=neonSlots.hall
  const mask=signs.tubes.covered.value
  assert.deepEqual(mask.toArray(),[first,first+count])
  assert.ok(neonSlots.brekka[0]<mask.x)
  signs.update(1)
  assert.ok(signs.tubes.levels[first]>0)
  book.show({hall:'off'})
  signs.update(2);signs.update(3)
  assert.equal(signs.tubes.levels[first],0)
  player.dispose()
  assert.deepEqual(mask.toArray(),[-1,-1])
  assert.equal(book.state('hall'),'off')
  assert.equal(book.isLit('hall'),true)
  assert.equal(book.state('brekka'),'on')
})

test('Jói greets Bettý once in this film, two fingers over the wheel, and her flag answers',()=>{
  const greets=sceneActs(iFyrra).filter(a=>a.do==='greet')
  assert.deepEqual(greets.map(a=>[a.who,a.t,a.dur]),[['joi',13.4,.6]])
  const {player}=play('i-fyrra')
  const named=(name:string,from:Object3D)=>{const all:Object3D[]=[];from.traverse(o=>{if(o.name===name)all.push(o)});return all}
  const wheel=named('Cabin · wheel',player.set.root)[0]
  const hands=named('Acting hand',player.set.root), flag=named('Cutscene · Bettý',player.set.root)[0]
  assert.ok(wheel && hands.length===4 && flag)
  const arm=flag.children.at(-1)!
  // Jói sits on the wheel's side of the cabin.
  const at=(o:Object3D)=>{o.updateWorldMatrix(true,false);return o.getWorldPosition(new Vector3())}
  // The real rig curls five fingers in a single skin. Measure its actual
  // highest fingertip instead of the placeholder's detachable second finger.
  const tip=(o:Object3D)=>{
    o.updateWorldMatrix(true,false)
    const p=(o as Mesh).geometry.getAttribute('position')
    let high=new Vector3(0,-Infinity,0)
    for(let i=0;i<p.count;i++) {
      const point=new Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld)
      if(point.y>high.y)high=point
    }
    return high
  }
  player.frame(13.4)
  const joi=hands.sort((a,b)=>tip(b).y-tip(a).y)[0]
  const [low,still]=[tip(joi),arm.rotation.z]
  player.frame(14)
  const high=tip(joi), rim=at(wheel).y+.16
  assert.equal(joi.visible,true)
  assert.ok(high.y>low.y+.065 && high.y>rim+.08,`fingers at ${high.y.toFixed(3)}, the rim is at ${rim.toFixed(3)}`)
  assert.ok(Math.hypot(high.x-at(wheel).x,high.z-at(wheel).z)<.22,'the hand stays at the wheel')
  player.frame(14.15)
  assert.ok(arm.rotation.z<still-.6,'her flag dips')
  player.frame(14.66)
  assert.ok(Math.abs(tip(joi).y-low.y)<.01,'the fingers fold onto the rim again')
  player.dispose()
})

test('a grid of twelve: five in front, the rest in the lanes and rows of a race, and nobody runs Bettý over',()=>{
  const {player,scene}=play('i-fyrra')
  const ids=scene.shots.length && ['saga','massey','volvo','corolla','lancer','massey-rally','legacy03','cx3','massey-rod','legacy01','toggi','massey-super'] as const
  assert.ok(ids && ids.length===localGridSize)
  const spots=ids.map(id=>player.set.pose(`hall.grid.${id}`,0))
  const car=cars[0], grid=new Race(racingTracks[0],car,makeTune(car),false,'pro',0,false,undefined,undefined,false,localGridSize)
  const places=grid.racers.map(r=>[r.distance,r.lateral]).sort((a,b)=>b[0]-a[0])
  // Rows and lanes as far apart as the race has them.
  const row=places[0][0]-places[3][0], lane=Math.abs(places[0][1]-places[1][1]), step=places[0][0]-places[1][0]
  const back=spots.slice(5)
  for(const [i,p] of back.entries()) {
    assert.ok(Math.abs(p.yaw-Math.PI/2)<1e-9)
    if(i>=3)assert.ok(Math.abs(back[i-3].x-p.x-row)<.01,'row '+i)
    if(i%3) {
      assert.ok(Math.abs(p.z-back[i-1].z-lane)<.01,'lane '+i)
      assert.ok(Math.abs(back[i-1].x-p.x-step)<.01,'step '+i)
    }
  }
  for(const [i,a] of spots.entries())for(const b of spots.slice(i+1))
    assert.ok(Math.abs(a.x-b.x)>4.9 || Math.abs(a.z-b.z)>3.6,'two machines share a place')
  // The Cup's holder wears its gold on both doors, flat on the body.
  const gold:Object3D[]=[]
  player.set.root.traverse(o=>{if(o.name==='Cutscene · gold plate')gold.push(o)})
  assert.equal(gold.length,2)
  for(const plate of gold)assert.ok(Math.abs(plate.position.x)>.7 && Math.abs(plate.position.x)<1.1,'a plate hangs at '+plate.position.x)
  const betty=player.set.pose('betty',0)
  for(const p of spots)assert.ok(Math.abs(p.z-betty.z)>3.5,'a machine starts straight at her')
  player.dispose()
})

test('Aron and Jói never speak, and every speaker is one the game already has',()=>{
  for(const {scene} of Object.values(films))for(const line of sceneLines(scene)) {
    assert.ok(Object.hasOwn(storyCast,line.who),line.cue)
    assert.ok(!['aron','joi'].includes(line.who),line.cue)
    assert.ok(storyVoiceClips[line.cue] || (line.hold??0)>=.8,line.cue+' has neither a recording nor a reading time')
    for(const text of [line.is,line.en])for(const part of captionParts(line,text))assert.ok(captionRows(part).length<=captionLines)
    if(line.cue==='kappakort-logi-name') {
      assert.equal(line.who,'sigurvins')
      assert.deepEqual([line.is,line.en],['Logi Bróðir!','Logi Bróðir!'])
    } else assert.notEqual(line.is,line.en,line.cue)
  }
})

test('the joke is told twice in the whole saga, and only in chapter 7',()=>{
  const told=Object.values(films).flatMap(({scene})=>sceneCues(scene).filter(c=>c.cue==='reed').map(()=>scene.id))
  assert.ok(told.length<=2)
  for(const id of told)assert.ok(id.startsWith('s07-'),id)
})

test('reels name real films once, in a world of their own when they run ahead of a chapter',()=>{
  assert.equal(new Set(reels.map(r=>r.id)).size,reels.length)
  const placed=reels.filter(r=>r.at!=='standalone')
  assert.equal(new Set(placed.map(r=>r.chapter+r.at)).size,placed.length)
  for(const reel of reels) {
    assert.ok(reel.films.length)
    for(const film of reel.films)assert.equal(films[film.scene.id],film)
    if(reel.at==='before')assert.ok(reel.films[0].scene.world,reel.id)
    assert.ok(reelWorld(reel).light)
  }
  assert.deepEqual(reelWorld(reels[0]),{light:'aurora',winter:true})
})

test('a film is a function of time: the same second gives the same picture',()=>{
  const {player,seen,scene}=play('i-fyrra')
  const times=Array.from({length:80},(_,i)=>i*scene.total/79)
  for(const t of times)player.frame(t)
  const forward=seen.splice(0)
  for(const t of [...times].reverse())player.frame(t)
  seen.reverse()
  for(const [i,a] of forward.entries()) {
    const b=seen[i]
    assert.ok(a.eye.distanceTo(b.eye)<1e-6 && a.aim.distanceTo(b.aim)<1e-6 && Math.abs(a.fov-b.fov)<1e-6,'at '+times[i])
    assert.ok(Number.isFinite(a.eye.lengthSq()+a.aim.lengthSq()+a.fov))
    assert.ok(a.eye.y>surface(a.eye.x,a.eye.z)+.2,'the lens stays out of the ground at '+times[i])
  }
  player.dispose()
})

test('the lens never comes within four metres of a neighbour with a body',()=>{
  const {player,seen,scene}=play('i-fyrra')
  const betty=player.set.look('betty',0,new Vector3())
  for(let t=0;t<=scene.total;t+=.1) {
    player.frame(t)
    const {eye,aim,fov}=seen.at(-1)!
    const to=betty.clone().sub(eye), look=aim.clone().sub(eye).normalize()
    const ahead=to.dot(look), aside=Math.abs(to.dot(look.clone().cross(new Vector3(0,1,0)).normalize()))
    // In the picture: between its sides on a wide window, an arm's reach included.
    if(ahead>0 && aside-.6<ahead*Math.tan(fov*Math.PI/360)*16/9)
      assert.ok(to.length()>=4,`Bettý is ${to.length().toFixed(2)} m away at ${t.toFixed(1)}`)
  }
  player.dispose()
})

test('the last frame is the first frame of the drive',()=>{
  const {player,seen,scene}=play('i-fyrra')
  player.frame(scene.total)
  const {eye,aim,fov,speed}=seen.at(-1)!
  const car=player.set.pose('car',scene.total), chase=makeView()
  chaseView({x:car.x,z:car.z,h:car.y,bearing:car.yaw,speed:scene.handoff.speed},framing('sheep'),surface,chase)
  assert.ok(eye.distanceTo(chase.eye)<.05 && aim.distanceTo(chase.aim)<.05)
  assert.equal(fov,chase.fov)
  assert.ok(Math.abs(speed-scene.handoff.speed)<.01)
  // The pedal is live just before, at the speed the drive begins with.
  assert.ok(Math.abs(player.set.speed(scene.handoff.liveAt)-scene.handoff.speed)<.01)
  player.dispose()
})

test('the launch throws powder and bouncing ice from both lanes, tied to film time',()=>{
  const {player}=play('i-fyrra')
  const spray=player.set.root.getObjectByName('Cutscene · snow spray')
  assert.ok(spray instanceof Mesh && spray.geometry instanceof InstancedBufferGeometry)
  const geometry=spray.geometry
  const sample=(t:number)=>{
    player.frame(t)
    const centre=geometry.getAttribute('centre'), look=geometry.getAttribute('look')
    return Array.from({length:geometry.instanceCount},(_,i)=>({
      x:centre.getX(i),y:centre.getY(i),z:centre.getZ(i),ice:look.getZ(i),opacity:look.getY(i),
    }))
  }
  assert.equal(sample(15).length,0)
  const airborne=sample(16.8)
  assert.ok(airborne.every(p=>p.y>=surface(p.x,p.z)))
  for(const mark of ['hall.grid.saga','hall.grid.lancer'] as const) {
    const {z}=player.set.pose(mark,0)
    for(const side of [-1,1]) {
      const wheel=airborne.filter(p=>(p.z-z)*side>.5 && (p.z-z)*side<1.8 && p.opacity>.03)
      assert.ok(wheel.some(p=>p.ice===1),mark+' ice '+side)
      assert.ok(wheel.some(p=>p.ice===0),mark+' powder '+side)
    }
  }
  sample(19.2)
  assert.deepEqual(sample(16.8),airborne)
  player.dispose()
})

test('a vehicle on rails leaves hard and settles, and its speed is the slope of its way',()=>{
  const rail:Rail={launch:15.35,at:19.2,speed:12,jump:9}
  assert.equal(railDistance(rail,15),0)
  for(let t=15.4;t<21;t+=.13) {
    const slope=(railDistance(rail,t+1e-4)-railDistance(rail,t-1e-4))/2e-4
    assert.ok(Math.abs(slope-railSpeed(rail,t))<.01,'at '+t)
  }
  assert.equal(railSpeed(rail,25),12)
})

test('the screen layer follows the timeline: bars, black, captions and cards',()=>{
  const open=screenAt(iFyrra,0)
  assert.equal(open.black,1)
  assert.equal(screenAt(iFyrra,3).black,0)
  assert.equal(screenAt(iFyrra,3).bars,1)
  assert.equal(screenAt(iFyrra,barsOutAt(iFyrra)).bars,1)
  assert.equal(screenAt(iFyrra,iFyrra.total).bars,0)
  const call=screenAt(iFyrra,5)
  setLanguage('is')
  assert.equal(screenAt(iFyrra,5).caption?.text,'Útvarp Sandur. Þetta er Neonnóttin!')
  setLanguage('en')
  assert.equal(screenAt(iFyrra,5).caption?.text,'Radio Sandur! This is the Neon Night!')
  assert.equal(call.radio?.line.who,'sigurvins')
  assert.equal(call.radio?.slide,1)
  assert.equal(screenAt(iFyrra,8).caption,undefined)
  assert.equal(lineAt(iFyrra,15.2)?.line.who,'betty')
  assert.equal(screenAt(iFyrra,15.2).radio,undefined,'she stands in the yard')
  assert.equal(screenAt(yearTurns,1).title?.card.en,'The Neon Night')
  assert.equal(screenAt(yearTurns,4).title?.card.is,'Vorið eftir')
  // The sign nobody lit: one letter tries, dies and stays dark, and Adda Langamma's
  // line is captioned under it. A title that is read aloud has no caption.
  assert.equal(screenAt(yearTurns,1.5).caption?.text,'No lights. No Neon Night.')
  assert.equal(screenAt(yearTurns,4).caption,undefined)
  assert.equal(tubeLevel(.2),0)
  assert.ok(tubeLevel(1.7)>.8)
  for(let t=tubeDies;t<4;t+=.05)assert.equal(tubeLevel(t),0)
  assert.equal(shotIndex(iFyrra,7.5),2,'a cut belongs to the shot that comes')
})

test('a film runs to its end once, tells the voice what to say and never overlaps two lines',()=>{
  const said:string[]=[], clears:string[]=[], at:number[]=[]
  const audio:SceneAudio={frame:t=>{at.push(t)},stop(){clears.push('sound')},
    voice:{play:(id,_end,radio)=>{said.push(id+(radio?' radio':''))},clear(){clears.push('voice')},position:undefined}}
  const motors:number[]=[]
  const {player,scene}=play('i-fyrra',{audio},{motor:(_dt,speed)=>{motors.push(speed)}})
  let n=0
  while(player.update(1/30,rest))n++
  assert.ok(Math.abs(n/30-scene.total)<.1)
  assert.deepEqual(said,['i-fyrra-arelia-1','i-fyrra-sigurvins-1 radio','i-fyrra-betty-1','i-fyrra-betty-2'])
  assert.deepEqual(player.unheard,[])
  assert.equal(player.skipped,false)
  assert.ok(at.every((t,i)=>!i||t>at[i-1]))
  assert.ok(motors.length>100 && Math.abs(motors.at(-1)!-scene.handoff.speed)<.01,'the engine runs from the flag to the hand-off')
  assert.equal(player.update(1/30,rest),false)
  player.dispose()
  assert.deepEqual(clears,['sound','voice'])
})

test('a tap answers and never skips; a hold does, after three seconds the first time',()=>{
  const horns:string[]=[]
  const {player,scene}=play('i-fyrra',{},{horn:voice=>{horns.push(voice)}})
  const dt=1/30
  for(let i=0;i<30*6;i++)player.update(dt,{aron:i%20<4?1:0,joi:0})
  assert.equal(player.done,false)
  assert.ok(horns.length>=3 && horns.length<=4,'one answer in 1.5 s at most, got '+horns.length)
  assert.equal(player.ring,0)
  player.dispose()
  // Either seat. Held from the first frame it must be let go first.
  const held=play('i-fyrra').player
  for(let i=0;i<30*8;i++)held.update(dt,{aron:0,joi:1})
  assert.equal(held.done,false,'a pedal from the drive before skips nothing')
  held.update(dt,rest)
  let n=0
  while(held.update(dt,{aron:0,joi:1}))n++
  assert.ok(Math.abs(n*dt-1.5)<.1,'the first time takes 1.5 s, took '+n*dt)
  assert.ok(held.skipped)
  assert.equal(held.time,scene.total)
  assert.deepEqual(held.unheard.map(l=>l.cue),['i-fyrra-betty-1','i-fyrra-betty-2'])
  held.dispose()
  const early=play('i-fyrra').player
  early.update(dt,rest)
  for(let i=0;i<30*2.9;i++)early.update(dt,{aron:1,joi:0})
  assert.equal(early.ring,0,'nothing fills in the first three seconds')
  early.dispose()
  const again=play('i-fyrra',{seen:true}).player
  again.update(dt,rest)
  for(n=0;again.update(dt,{aron:1,joi:0});n++);
  assert.ok(Math.abs(n*dt-.6)<.1,'a film they know leaves in .6 s')
  again.dispose()
})

test('one seat can skip while the other holds from the drive, and two short presses never add up',()=>{
  const dt=1/30
  const held=play('i-fyrra',{seen:true}).player
  for(let i=0;i<30;i++)held.update(dt,{aron:1,joi:0})
  assert.equal(held.ring,0)
  for(let i=0;i<20;i++)held.update(dt,{aron:1,joi:1})
  assert.ok(held.skipped,'a fresh hold by Jói can skip even if Aron never lifts')
  held.dispose()

  const taps=play('i-fyrra',{seen:true}).player
  taps.update(dt,rest)
  for(let i=0;i<12;i++)taps.update(dt,{aron:1,joi:0})
  for(let i=0;i<12;i++)taps.update(dt,{aron:0,joi:1})
  assert.equal(taps.done,false,'neither pedal was held for .6 seconds')
  assert.ok(Math.abs(taps.ring-2/3)<.01)
  taps.dispose()
})

// A scene can also live in a chapter's own world.
export const small=(over:Partial<Cutscene>={}):Cutscene=>({...iFyrra,id:'small',world:undefined,...over})
