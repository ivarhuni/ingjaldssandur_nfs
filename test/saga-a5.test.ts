import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test, type TestContext } from 'node:test'
import { Group, Mesh, Vector3, type BufferGeometry } from 'three'
import { cars, makeTune } from '../src/cars'
import { captionParts, captionRows, sceneActs, sceneCues, sceneFaults, sceneLines, shotIndex, worldLight, type Line } from '../src/cutscene'
import { CutscenePlayer } from '../src/cutscene-player'
import type { SceneSet } from '../src/cutscene-set'
import { films } from '../src/cutscenes'
import { filmsA5 } from '../src/cutscenes/films-a5'
import { marksA5 } from '../src/cutscenes/marks-a5'
import { tailgate } from '../src/cutscenes/set-a5-airstrip'
import { hverErTha } from '../src/cutscenes/hver-er-tha-tharna'
import { hverErtu } from '../src/cutscenes/hver-ertu'
import { kjallarinn } from '../src/cutscenes/kjallarinn'
import { planA } from '../src/cutscenes/plan-a'
import { vaktin } from '../src/cutscenes/vaktin'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { chaseCalls, GhostChase, chaseLane } from '../src/ghost-chase'
import { road624 } from '../src/road-624'
import { sagaDrives, type SagaDrive } from '../src/saga-beats'
import { beatsA5 } from '../src/saga-beats-a5'
import { framing } from '../src/story-chase'
import type { StoryInput } from '../src/story-controls'
import { storyVoiceClips, voiceParts } from '../src/story-voices'
import { FollowField, FunnelField, OrchardField, trapCalls } from '../src/trap-play'
import { meadow, orchard } from '../src/trap-world'
import { makeVehicle } from '../src/vehicle'

// Signs and plates are painted on a canvas nobody looks at here.
const pen:object=new Proxy({},{get:(_,key)=>key==='canvas'?undefined:(..._args:unknown[])=>key==='measureText'?{width:10}
  :key==='getImageData'?{data:new Uint8ClampedArray(4)}:{addColorStop(){}},set:()=>true})
function page(t:TestContext) {
  for(const [name,value] of Object.entries({
    document:{documentElement:{lang:''},createElement:()=>({getContext:()=>pen,style:{},setAttribute(){},append(){},width:1,height:1})},
    Path2D:function() {return pen},
  })) {
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else Reflect.deleteProperty(globalThis,name)})
  }
}
const ground=drivingSurface(road624), clip=(cue:string)=>storyVoiceClips[cue]?.duration
interface Look {eye:Vector3,aim:Vector3,fov:number}
/** The film on its real set, with the last picture it drew. */
function screening(t:TestContext,id:string) {
  page(t)
  const {scene,set}=films[id], light=scene.world?worldLight(scene.world):{light:'day' as const,winter:false}
  const root=new Group(), look:Look={eye:new Vector3(),aim:new Vector3(),fov:0}, car=cars.find(c=>c.id===scene.handoff.vehicle)!
  const ctx={root,car,track:road624,winter:light.winter,light:light.light,motion:true,tune:makeTune,ground,hud:{},prepareVehicle(){},end(){},trick(){},
    draw(eye:Vector3,aim:Vector3,fov:number) {look.eye.copy(eye);look.aim.copy(aim);look.fov=fov}} as unknown as FieldContext
  const player=new CutscenePlayer(ctx,scene,set,{framing:framing('rally'),seen:false,clip})
  t.after(()=>player.dispose())
  return {scene,player,root,look,set:player.set as SceneSet}
}

test('the films of chapter 7 keep the rules every scene ships under',()=>{
  for(const {scene} of filmsA5) {
    assert.deepEqual(sceneFaults(scene,{opening:scene.id==='s07-open',clip}),[],scene.id)
    for(const {cue,is,who} of sceneLines(scene)) {
      const voice=voiceParts['saga-a5'][cue]
      assert.ok(voice,cue+' has a voice')
      assert.equal(voice.text,is,cue)
      assert.equal(voice.speaker,who,cue)
      assert.ok(existsSync(new URL('../src/story-voices/'+voice.file,import.meta.url)),cue)
    }
    for(const act of sceneActs(scene))if(String(act.at).includes('.'))assert.ok((marksA5 as Record<string,object>)[act.at as string],act.at+' is a mark')
  }
})

test('every film of chapter 7 stands on its set: same time, same picture, and no grown-up on the lens',t=>{
  for(const {scene} of filmsA5) {
    const {player,look,set,root}=screening(t,scene.id), away=new Vector3(), ahead=new Vector3()
    for(let time=0;time<=scene.total;time+=.5) {
      player.frame(time)
      const first={eye:look.eye.clone(),aim:look.aim.clone(),fov:look.fov}
      player.frame(Math.max(0,time-.4))
      player.frame(time)
      assert.ok(first.eye.distanceTo(look.eye)<1e-6&&first.aim.distanceTo(look.aim)<1e-6&&first.fov===look.fov,scene.id+' at '+time)
      assert.ok(look.eye.y>set.ground(look.eye.x,look.eye.z)+.1,`${scene.id} films from under the ground at ${time}`)
      const adults:string[]=[]
      root.traverseVisible(o=>{
        if(o.parent?.name!=='Cast'||(o as Mesh).isMesh)return
        away.copy(o.position).sub(look.eye)
        if(away.dot(ahead.copy(look.aim).sub(look.eye))<=0)return
        adults.push(o.name)
        const far=Math.hypot(away.x,away.z)
        assert.ok(far>=4,`${scene.id}: ${o.name} is ${far.toFixed(1)} m from the lens at ${time}`)
      })
      assert.ok(adults.length<=4,`${scene.id} at ${time}: ${adults}`)
    }
  }
})

test('Vaktin: one howl, in the cabin, inside a silence nobody can tap',()=>{
  const reeds=sceneCues(vaktin).filter(c=>c.cue==='reed')
  assert.deepEqual(reeds.map(({at,take,room,gain})=>({at,take,room,gain})),[{at:18.2,take:1,room:'cabin',gain:.45}])
  const shot=vaktin.shots[shotIndex(vaktin,18.2)]
  assert.deepEqual(shot.still,[18.2,21.3])
  // The bed is down before it, nothing else sounds in it, and nobody speaks.
  assert.ok(sceneCues(vaktin).some(c=>c.cue==='hush'&&c.at===17))
  assert.deepEqual(sceneCues(vaktin).filter(c=>c.at>18.2&&c.at<21.3),[])
  assert.deepEqual(sceneLines(vaktin).filter(l=>l.t>16.8&&l.t<25.5),[])
  // The adults call it a howl. Nothing written down calls it anything else.
  assert.match(sceneLines(vaktin).find(l=>l.cue==='vaktin-betty-2')!.is,/ýlfra/)
  assert.doesNotMatch(JSON.stringify(vaktin),/prump|fart|toot|\bfret/i)
  // One slow finger each, and either seat can raise its own.
  assert.deepEqual(sceneActs(vaktin).filter(a=>a.do==='accuse').map(a=>[a.who,a.t,a.tapBy]),[['aron',23,'aron'],['joi',24,'joi']])
})

test('Vaktin: what crosses the strip stays far off, crosses, and never comes to the lens',t=>{
  const {player,look,set}=screening(t,'s07-open'), at=new Vector3(), far:number[]=[]
  for(let time=34.8;time<37.8;time+=.1) {
    player.frame(time)
    set.look('kolla',time,at)
    far.push(at.distanceTo(look.eye))
  }
  assert.ok(Math.min(...far)>=25,`nearest ${Math.min(...far).toFixed(1)} m`)
  assert.ok(Math.max(...far)<34)
  // It is not in the picture before the notes, and it is gone when the key turns.
  const seen=(time:number)=>{
    player.frame(time)
    let there=false
    player.set.root.traverseVisible(o=>{if(/duvet/i.test(o.name))there=true})
    return there
  }
  assert.deepEqual([18,33,36,38.2,41].map(seen),[false,false,true,false,false])
})

test('Vaktin hands the car over on its mark, rolling, with the boot shut',t=>{
  const {player,root,set}=screening(t,'s07-open'), out=marksA5['astun.vaktin.ut']
  player.frame(44)
  const end=set.pose('car',44)
  assert.ok(Math.hypot(end.x-out.x,end.z-out.z)<.05,`${end.x.toFixed(3)}, ${end.z.toFixed(3)}`)
  assert.equal(end.yaw,out.yaw)
  assert.equal(set.speed(44),vaktin.handoff.speed)
  const lid=root.getObjectByName('CX-30 · tailgate')!
  assert.ok(Math.abs(lid.rotation.x)<.01)
  player.frame(30)
  assert.ok(lid.rotation.x<-1.6,'up, over the roof line')
  player.frame(10)
  assert.ok(lid.rotation.x<-.1&&lid.rotation.x>-.3,'a hand open')
})

test('the tailgate is cut out of the car without losing a scrap of it',t=>{
  page(t)
  const car=cars.find(c=>c.id==='cx30')!, model=makeVehicle(car,makeTune(car)), whole=makeVehicle(car,makeTune(car))
  const area=(root:{traverse(f:(o:object)=>void):void})=>{
    let sum=0
    const a=new Vector3(),b=new Vector3(),c=new Vector3()
    root.traverse(o=>{
      if(!(o instanceof Mesh)||/lining/.test(o.name))return
      const g=o.geometry as BufferGeometry, p=g.attributes.position, index=g.index
      for(let i=0;i<(index?.count??p.count);i+=3) {
        const [j,k,l]=[i,i+1,i+2].map(n=>index?index.getX(n):n)
        a.fromBufferAttribute(p,j);b.fromBufferAttribute(p,k).sub(a);c.fromBufferAttribute(p,l).sub(a)
        sum+=b.cross(c).length()/2
      }
    })
    return sum
  }
  const before=area(whole.root), gate=tailgate(model)
  assert.ok(Math.abs(area(model.root)-before)<before*1e-4)
  gate.open(0)
  assert.equal(gate.boot.visible,false,'nothing of the boot is drawn while it is shut')
  gate.open(1)
  assert.equal(gate.boot.visible,true)
})

test('Kjallarinn: two memories open with an iris, and the note he left is the one in the book',t=>{
  assert.deepEqual(kjallarinn.shots.filter(s=>s.out==='iris').map(s=>s.t0),[3.5,9.35])
  const {player,root}=screening(t,'s07-kjallarinn')
  const drawn=(time:number,name:RegExp)=>{
    player.frame(time)
    let n=0
    root.traverseVisible(o=>{if(name.test(o.name))n++})
    return n
  }
  // On the shelf last week, in the air, and in Aron's fist now. Never in two places.
  assert.deepEqual([4,9.2,10,12].map(time=>drawn(time,/^Teikningin$/)),[0,1,1,1])
  // Three wheels on, one leaning on the trestle.
  assert.equal(drawn(3,/fjórða hjólið/),1)
  // Kolla took the turnip out of the Cup.
  assert.equal(drawn(6.5,/Rófan í bikarnum/),1)
  assert.equal(drawn(7.6,/Rófan í bikarnum/),0)
})

test('Hver er þá þarna: two seconds of nothing, a light nobody explains, and Logi in time',t=>{
  const lines=sceneLines(hverErTha), cues=sceneCues(hverErTha)
  assert.deepEqual(lines.filter(l=>l.t>2.8&&l.t<9.2),[])
  assert.deepEqual(cues.filter(c=>c.at>3&&c.at<5),[])
  assert.ok(!cues.some(c=>c.cue==='reed'))
  const bends=hverErTha.shots.find(s=>s.props?.includes('bends'))!, hood=sceneActs(hverErTha).find(a=>a.do==='hood')!
  assert.deepEqual(bends.cues??[],[],'it makes no sound at all')
  assert.ok(hood.t-bends.t0<=4,'the relief is there within four seconds')
  // Up there, and only up there: it is not in the yard, and the yard is not told what it is.
  const {player,root}=screening(t,'s07-hver-er-tha')
  const card=root.getObjectByName('Cutscene · black')
  assert.ok(card instanceof Mesh)
  assert.ok(card.material.transparent && !card.material.depthTest && !card.material.depthWrite)
  assert.ok(card.renderOrder>10_001)
  for(const time of [15.49,15.5,15.99,4]) {
    player.frame(time)
    assert.equal(card.visible,time>=15.5)
  }
  const lit=(time:number)=>{
    player.frame(time)
    let there=false
    root.traverseVisible(o=>{if(o.name==='Cutscene · green light on the bends')there=true})
    return there
  }
  assert.deepEqual([4,7,8.8,10,14].map(lit),[false,true,false,false,false])
  assert.doesNotMatch(JSON.stringify(lines),/Högni|huldumað/i)
})

/** How many things with this name the picture shows at a second. */
const shown=({player,root}:Pick<ReturnType<typeof screening>,'player'|'root'>,time:number,name:RegExp)=>{
  player.frame(time)
  let n=0
  root.traverseVisible(o=>{if(name.test(o.name))n++})
  return n
}

test('plan A: a parcel with a bow and a thumb, and somebody 25 m behind it takes one turnip',t=>{
  const film=screening(t,'s07-plan-a'), {player,look,set}=film, at=new Vector3()
  assert.deepEqual([1,2,5.9].map(time=>shown(film,time,/^Slaufa á pakkanum$/)),[0,1,1])
  assert.deepEqual([1,2,5.9].map(time=>shown(film,time,/^Logi · þumall$/)),[0,1,1])
  const seen:[number,number][]=[]
  for(let time=2.4;time<=6;time+=.1) {
    player.frame(time)
    set.look('kolla',time,at)
    seen.push([at.distanceTo(look.eye),at.clone().sub(look.eye).angleTo(look.aim.clone().sub(look.eye))])
  }
  assert.ok(Math.min(...seen.map(([d])=>d))>=25,'never nearer than 25 m, was '+Math.min(...seen.map(([d])=>d)).toFixed(1))
  // One of three is in its mouth, and stays there.
  assert.deepEqual([4,5,5.9].map(time=>shown(film,time,/^Rófa í kjafti$/)),[0,1,1])
  assert.ok(sceneCues(planA).some(c=>c.cue==='button'&&c.at>4.62),'and then we may laugh')
  assert.ok(!sceneCues(planA).some(c=>c.cue==='reed'||c.cue==='bleat'),'nobody is told who it is')
})

test('Hver ertu: a silence, the second howl and its echo, and then nothing is a ghost any more',()=>{
  const cues=sceneCues(hverErtu), lines=sceneLines(hverErtu), acts=sceneActs(hverErtu)
  assert.deepEqual(cues.filter(c=>c.cue==='reed').map(({at,take,room,gain,until})=>({at,take,room,gain,until})),[{at:9.2,take:2,room:'valley',gain:.45,until:undefined}])
  assert.ok(cues.some(c=>c.cue==='hush'&&c.at===8&&c.until===9.2))
  // From the silence until the sheet is in the air nothing else sounds, nobody speaks and no thumb can move anybody.
  assert.deepEqual(cues.filter(c=>c.at>8&&c.at<13.2&&c.cue!=='reed'),[])
  assert.deepEqual(lines.filter(l=>l.t+clip(l.cue)!>8&&l.t<16.2),[])
  assert.deepEqual(hverErtu.shots.map(s=>s.still).filter(Boolean),[[8,11.1],[11.1,13.2]])
  // The mountain answers before she does, and she answers as a sheep.
  assert.deepEqual(cues.filter(c=>c.cue==='bleat').map(c=>c.at),[17])
  assert.deepEqual(hverErtu.shots.filter(s=>s.out==='iris').map(s=>s.t0),[16.2,20,22])
  assert.deepEqual(acts.filter(a=>a.do==='accuse').map(a=>[a.who,a.toward,a.tapBy]),[['aron','joi','aron'],['joi','aron','joi']])
  assert.deepEqual(acts.filter(a=>a.do==='point').map(a=>[a.who,a.toward]),[['aron','kolla'],['joi','kolla']])
  assert.match(lines.find(l=>l.cue==='s07-hver-ertu-2')!.is,/ýlfra/)
  assert.doesNotMatch(JSON.stringify(hverErtu),/prump|fart|toot|\bfret/i)
  // Two in the whole chapter. Nothing that is played makes that sound.
  assert.equal(filmsA5.flatMap(({scene})=>sceneCues(scene)).filter(c=>c.cue==='reed').length,2)
})

test('Hver ertu: a sheet leaves one and lands on another, and the car rolls off after langafi',t=>{
  const film=screening(t,'s07-hver-ertu'), {player,root,set}=film
  let sheet:Mesh|undefined
  root.traverse(o=>{if(o instanceof Mesh&&/duvet/i.test(o.name))sheet??=o})
  const middle=(time:number)=>{
    player.frame(time)
    const p=sheet!.geometry.attributes.position, sum=new Vector3(), v=new Vector3()
    for(let i=0;i<p.count;i++)sum.add(v.fromBufferAttribute(p,i))
    return sheet!.localToWorld(sum.divideScalar(p.count))
  }
  const kolla=marksA5['hall.kerra.kolla'], logi=marksA5['hall.kerra.logi'], over=(p:Vector3,m:{x:number,z:number})=>Math.hypot(p.x-m.x,p.z-m.z)
  assert.ok(over(middle(7),kolla)<.7,'on her')
  assert.ok(middle(14.4).y-ground(logi.x,logi.z)>3,'high over the yard')
  assert.ok(over(middle(16.1),logi)<.7,'on him')
  // Her boot and last winter are only there while they are remembered.
  assert.deepEqual([19,21,23,25].map(time=>shown(film,time,/^Í fyrravetur$/)),[0,0,1,0])
  // The drive behind the quad starts where the film lets go.
  const end=set.pose('car',32.5)
  assert.ok(Math.hypot(end.x-meadow.start.x,end.z-meadow.start.z)<.05,`${end.x.toFixed(2)}, ${end.z.toFixed(2)}`)
  assert.ok(Math.abs(end.yaw-meadow.start.yaw)<1e-4)
  assert.equal(set.speed(32.5),hverErtu.handoff.speed)
  player.frame(24.5)
  assert.ok(set.speed(28)===0,'nobody drives before he comes')
})

// ---------- the play between the films ----------
const idle:StoryInput={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,reset:false,item:false,shiftUp:false,shiftDown:false,kvitta:false,go:false}
/** A drive of chapter 7 at thirty pictures a second, for as long as it lasts or until told. */
function outing<F extends GhostChase|FunnelField|OrchardField|FollowField>(t:TestContext,drive:SagaDrive,hands:(field:F,time:number)=>Partial<StoryInput>,{limit=300,each}:{limit?:number,each?:(field:F,eye:Vector3)=>void}={}) {
  page(t)
  const said:string[]=[], eye=new Vector3()
  let ended='', time=0, down=false, won=-1
  const ctx={kit:{won(){if(won<0)won=time}},root:new Group(),car:cars.find(c=>c.id===drive.car)!,track:road624,winter:false,light:'aurora',motion:true,tune:makeTune,ground,hud:{},prepareVehicle(){},trick(){},
    draw(at:Vector3) {eye.copy(at)},end(text:string) {assert.equal(ended,'','it ends once');ended=text}} as unknown as FieldContext
  const field=drive.build(ctx) as unknown as F, {card}=field as unknown as {card:{call(line:{cue:string}):void}}, call=card.call.bind(card)
  card.call=line=>{if(!said.includes(line.cue))said.push(line.cue);call(line)}
  while(!ended&&time<limit) {
    const now={...idle,...hands(field,time)}, gas=now.throttle>.25
    field.update(1/30,{...now,go:gas&&!down})
    down=gas
    time+=1/30
    each?.(field,eye)
  }
  field.dispose()
  return {field,said,time,ended,won}
}
const {chase,'trap-a':trapA,'trap-b':trapB}=beatsA5.events as Record<string,SagaDrive>, follow=beatsA5.follow!
const sideOfBell=({play,car}:any)=>{
  const {bell}=play as GhostChase['play'], {run}=car, a=Math.atan2(bell.x-run.x,run.z-bell.z)-run.yaw
  return Math.atan2(Math.sin(a),Math.cos(a))
}

test('every step and every line of the play in chapter 7 is there',()=>{
  for(const id of ['chase','trap-a','trap-b'] as const)assert.equal(sagaDrives[id],beatsA5.events?.[id],id)
  for(const {cue,is,who} of [...Object.values(trapCalls),...Object.values(chaseCalls)]) {
    const voice=voiceParts['saga-a5'][cue]
    assert.equal(voice?.text,is,cue)
    assert.equal(voice?.speaker,who,cue)
  }
  // Two short rows at a time, in both languages; the verse turns in its own pause.
  for(const line of [...Object.values(trapCalls),...Object.values(chaseCalls)])for(const text of [line.is,line.en])
    for(const part of captionParts(line as unknown as Line,text))assert.ok(captionRows(part).length<=2,line.cue+': '+part)
  for(const {scene,at,relief} of beatsA5.relief!) {
    assert.ok(films[scene],scene)
    assert.ok(relief-at<=4,scene+' lets go within four seconds')
  }
})

test('one pedal gets a family to Álfadalur, and the ghost is never near',t=>{
  let near=Infinity, far=0
  const {field:{play},said,time,ended,won}=outing<GhostChase>(t,chase,()=>({throttle:1}),{each:({play,...field})=>{
    if(play.lights<.1)return
    const {bell}=play, {run}=(field as any).car, d=Math.hypot(bell.x-run.x,bell.z-run.z)
    near=Math.min(near,d);far=Math.max(far,d)
  }})
  assert.ok(ended)
  assert.ok(won>0&&time-won>1.3,'the mark on the trail is made when it slips away, '+(time-won).toFixed(1)+' s before the end')
  assert.ok(time>90&&time<180,`about two and a half minutes, was ${time.toFixed(0)} s`)
  assert.ok(near>=25&&far<=40,`25 to 40 m ahead, was ${near.toFixed(1)} to ${far.toFixed(1)}`)
  assert.deepEqual(said,['s07-play-1','s07-play-2','s07-play-4'])
  assert.equal(play.wrongs,0)
  assert.ok(play.caught.every(at=>at!==undefined),'a bulb, a bell and a clothes peg')
})

test('an ear finds every fork, and a wrong one leads back to the same place',t=>{
  const heard=outing<GhostChase>(t,chase,field=>{
    if(field.play.stage!=='fork')return {throttle:1}
    const a=sideOfBell(field)
    return Math.abs(a)>.12?{steer:Math.sign(a)}:{throttle:1}
  })
  assert.equal(heard.field.play.wrongs,0)
  assert.ok(!heard.said.includes('s07-play-2')&&!heard.said.includes('s07-play-3'),'nobody has to help')
  const loops:number[]=[]
  let from:number|undefined, at=0
  const lost=outing<GhostChase>(t,chase,({play})=>play.stage==='fork'&&!play.misses?{steer:-play.next!.good,throttle:Math.abs(play.turn)>.4?1:0}
    :play.stage==='fork'?{steer:play.next!.good,throttle:Math.abs(play.turn)>.4?1:0}:{throttle:1},{each:({play})=>{
    if(play.stage==='loop'&&from===undefined) {from=play.time;at=play.fork}
    if(play.stage==='fork'&&from!==undefined) {loops.push(play.time-from);from=undefined;assert.equal(play.fork,at,'the same fork')}
  }})
  assert.equal(lost.field.play.wrongs,3)
  assert.equal(loops.length,3)
  assert.ok(loops.every(s=>s<11.5),'back in no time: '+loops.map(s=>s.toFixed(1)))
  assert.equal(lost.said.filter(cue=>cue==='s07-play-3').length,1)
  assert.ok(lost.ended)
})

test('Kvitta makes the bell answer and the lights come on in the fog',t=>{
  let dark=1, bright=0, honked=false
  outing<GhostChase>(t,chase,({play})=>{
    const now=play.stage==='fork'&&play.waited>2&&!honked
    if(now)honked=true
    return {throttle:play.stage==='fork'?0:1,kvitta:now}
  },{limit:33,each:({play})=>{
    if(play.stage!=='fork')return
    if(!honked)dark=play.lights
    else bright=Math.max(bright,play.lights)
  }})
  assert.ok(honked&&dark<.1,'out before the fork')
  assert.ok(bright>.8,'and on when it is called')
  const {lane,forks}=chaseLane()
  assert.equal(forks.length,3)
  for(const f of forks)assert.ok(f.at>100&&f.at<lane.length-100)
})

test('plan A takes three touches, a small hand or none, and catches Logi',t=>{
  const quick=outing<FunnelField>(t,trapA,({play})=>({throttle:play.stage==='bales'?1:0,kvitta:play.stage==='horn'&&play.waited>1,item:play.stage==='throw'&&play.waited>.5||play.stage==='plan'&&play.waited>2}))
  assert.ok(quick.ended&&quick.time<45)
  assert.ok(quick.field.play.rolled.every(at=>at!==undefined))
  assert.deepEqual(quick.said,['s07-mid-1','s07-play-5','s07-play-6','visa-ghost-gauja','s07-play-7'])
  const slow=outing<FunnelField>(t,trapA,()=>({throttle:1}))
  assert.ok(slow.ended&&slow.time<=75,'the pedal alone in '+slow.time.toFixed(0)+' s')
})

test('plan B asks for nothing at all, and gets it',t=>{
  let near=Infinity
  const quiet=outing<OrchardField>(t,trapB,({play})=>({throttle:play.stage==='lay'?1:0}),{each:({play},eye)=>{
    if(!play.dark)return
    const {x,z}=orchard.walk.at(play.ghost)
    near=Math.min(near,Math.hypot(x-eye.x,z-eye.z))
  }})
  assert.ok(near>=25,'never nearer than 25 m, was '+near.toFixed(1))
  assert.equal(quiet.field.play.left,0)
  assert.deepEqual(quiet.said,['s07-play-8','s07-play-9'])
  // A foot that will not leave the pedal gets there three seconds later.
  const busy=outing<OrchardField>(t,trapB,()=>({throttle:1}))
  assert.ok(busy.ended&&busy.time-quiet.time>2&&busy.time-quiet.time<4.5)
})

test('the ride behind the quad ends at the cellar, and every drive can be left',t=>{
  const ride=outing<FollowField>(t,follow,()=>({throttle:1})), {x,z}=(ride.field as any).car.run, door=marksA5['alfadalur.hlad']
  assert.ok(ride.ended&&ride.time<40)
  assert.deepEqual(ride.said,['s07-mid-2'])
  assert.ok(Math.hypot(x-door.x,z-door.z)<12)
  for(const drive of [chase,trapA,trapB,follow]) {
    const left=outing(t,drive,(_,time)=>({brake:time>.5?1:0}),{limit:12})
    assert.ok(left.ended&&left.time<9,drive.title()+' in '+left.time.toFixed(1)+' s')
  }
})