import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import * as T from 'three'
import { begin, type Jolakafbatur } from '../src/missions/jolakafbatur/mission'
import { bed, cod, ice } from '../src/missions/jolakafbatur/fjord'
import { holeIn, holeOut, house, snowSkin } from '../src/missions/jolakafbatur/shore'
import { parked, trackAt, windSnow } from '../src/missions/jolakafbatur/snow'
import { route } from '../src/missions/jolakafbatur/heath'
import { readTrip } from '../src/missions/jolakafbatur/trip'
import { cars, makeTune } from '../src/cars'
import { road624 } from '../src/road-624'
import { terrainFor } from '../src/terrain-height'
import type { FieldContext } from '../src/field'
import type { MissionKit } from '../src/mission-kit'
import type { Drive } from '../src/types'
import { active, backwardsLiterals } from './shader-text'

const step=1/30, land=terrainFor(road624), car=cars.find(c=>c.id==='motorbike')!
const kept=new Map<string,string>()
Object.assign(globalThis,{localStorage:{getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>{kept.set(k,v)},removeItem:(k:string)=>{kept.delete(k)}}})
const pedals=(throttle=1,steer=0):Drive=>({steer,throttle,brake:0,boost:false,handbrake:false,item:false,itemHold:false,reset:false}) as Drive
function visit({resume=false,seats}:{resume?:boolean,seats?:()=>{driver:Drive,helper:Drive}}={}) {
  const world=new T.Scene(), root=new T.Group(), ends:string[]=[], cues:string[]=[], notes:number[]=[], under:boolean[]=[]
  world.add(root)
  const seen={eye:new T.Vector3(),aim:new T.Vector3(),fov:0,far:0,frames:0}
  const ctx={root,hud:undefined,car,tune:makeTune,light:'aurora',winter:true,motion:true,track:road624,seats,
    ground:(x:number,z:number)=>land.height(x,z),chime:(hz:number)=>notes.push(hz),sceneCue:(id:string)=>{cues.push(id)},submerge:(on:boolean)=>under.push(on),
    draw(eye:T.Vector3,aim:T.Vector3,fov:number,_dt:number,driver?:{root:T.Object3D}) {
      assert.ok(!driver||driver.root.isObject3D,'only a machine can be the driver')
      assert.ok(Number.isFinite(eye.x+eye.y+eye.z+aim.x+aim.y+aim.z+fov),'the lens is somewhere')
      seen.far=seen.frames++?eye.distanceTo(seen.eye):0;seen.eye.copy(eye);seen.aim.copy(aim);seen.fov=fov
    },end:(summary:string)=>ends.push(summary)} as unknown as FieldContext
  return {mission:begin(ctx,resume,()=>'') as Jolakafbatur,ends,cues,notes,world,seen,under}
}
type Visit=ReturnType<typeof visit>
/** Plays until something is so. Returns the seconds it took. */
function play({mission}:Visit,until:()=>boolean,{most,input=pedals(),each}:{most:number,input?:Drive,each?:(t:number)=>void}) {
  let t=0
  // The frame speaks the lines and lets them end, as in the game.
  const {kit}=mission as unknown as {kit:MissionKit}
  for(;t<most&&!until();t+=step) {kit.frame(step,input);mission.update(step,input);each?.(t)}
  return t
}

test('the room: W alone wraps three parcels in 30 to 36 seconds',()=>{
  const v=visit(), t=play(v,()=>v.mission.pack.done,{most:60})
  assert.ok(t>30&&t<36,'it took '+t)
  assert.deepEqual([...new Set(v.cues)].sort(),['paper','thump'])
  v.mission.dispose()
})

test('the heath: W alone reaches the top, at fifty at most, and no parcel moves on the sledge',()=>{
  const v=visit(), {mission}=v, {heath}=mission;mission.skipTo(2)
  const places=()=>mission.gifts.map(g=>[...g.root.position.toArray(),...g.root.quaternion.toArray()].map(n=>n.toFixed(5)).join()).join('|'), was=places()
  let quick=0, off=0, turn=0, before=heath.yaw
  const t=play(v,()=>heath.done,{most:110,each:()=>{quick=Math.max(quick,heath.speed);const p=route.line[heath.way];off=Math.max(off,Math.hypot(heath.x-p.x,heath.z-p.z));turn=Math.max(turn,Math.abs(heath.yaw-before)/step);before=heath.yaw}})
  console.log('heath',t.toFixed(1),'s',(quick*3.6).toFixed(1),'km/h, off the line',off.toFixed(2),'m, way',heath.way,'of',route.length,'turn',turn.toFixed(2))
  assert.ok(t>45&&t<60,'it took '+t);assert.ok(quick*3.6<=50);assert.ok(off<1.2);assert.equal(places(),was)
  assert.ok(heath.track.length>350,'the track stays in the snow')
  mission.dispose()
})
test('the heath: whoever pulls to one side stays on the way, and is back on the line two seconds later',()=>{
  const v=visit(), {mission}=v, {heath}=mission;mission.skipTo(2)
  let off=0
  play(v,()=>heath.driven>30,{most:60,input:pedals(1,1),each:()=>{const p=route.line[heath.way];off=Math.max(off,Math.hypot(heath.x-p.x,heath.z-p.z))}})
  assert.ok(off<5.5,'off by '+off)
  play(v,()=>false,{most:4.5});const p=route.line[heath.way];assert.ok(Math.hypot(heath.x-p.x,heath.z-p.z)<.8)
  mission.dispose()
})

test('under the ice: W alone surfaces in 55 to 65 seconds and touches nothing',()=>{
  const v=visit(), {mission}=v, {fjord}=mission;mission.skipTo(3)
  let floor=9, roof=9, fish=99, side=0, dry=9, wet=-9
  const watch=()=>{
    if(fjord.stage==='sink')dry=Math.min(dry,fjord.eye.y);if(fjord.stage==='rise')wet=Math.max(wet,fjord.eye.y)
    const {x,y,z}=fjord.drive;if(fjord.stage!=='glide')return
    floor=Math.min(floor,y-bed(x,z)-1.45);roof=Math.min(roof,ice(x,z)-(y+2.15));fish=Math.min(fish,Math.hypot(x-cod.x,y-cod.y,z-cod.z)-fjord.school.reach);side=Math.max(side,Math.abs(fjord.drive.side))
    fish=Math.min(fish,Math.hypot(fjord.eye.x-cod.x,fjord.eye.y-cod.y,fjord.eye.z-cod.z)-fjord.school.reach)
  }
  const t=play(v,()=>fjord.done,{most:140,each:watch})
  console.log('fjord',t.toFixed(1),'s, floor',floor.toFixed(2),'ice',roof.toFixed(2),'cod',fish.toFixed(1))
  assert.ok(t>55&&t<65,'it took '+t);assert.ok(floor>1.5&&roof>.4,'floor '+floor+' ice '+roof);assert.ok(fish>15);assert.ok(side<.01)
  assert.deepEqual(v.under.slice(-2),[true,false],'the water closes and opens once')
  assert.ok(dry>-.1&&dry<.05&&wet<-1,'the lens is over the water until it goes under, and under it until it comes out: '+dry+', '+wet)
  for(const steer of [-1,1]) {
    mission.skipTo(3);floor=roof=9;fish=99
    play(v,()=>fjord.done,{most:140,input:pedals(1,steer),each:watch});assert.ok(fjord.done&&floor>1&&roof>.3&&fish>15,'steering '+steer+': floor '+floor+' ice '+roof+' cod '+fish)
    assert.ok(side>4&&side<=6)
  }
  mission.dispose()
})

test('the door: three toys come out, Ragnar Flóki sits in the box, and nobody stands in anybody',()=>{
  const v=visit(), {mission}=v, {door}=mission;mission.skipTo(4)
  const at=(o:T.Object3D)=>door.vidar.root.parent!.worldToLocal(o.getWorldPosition(new T.Vector3()))
  let near=9
  const t=play(v,()=>door.done,{most:70,each:()=>{near=Math.min(near,at(door.vidar.root).distanceTo(at(door.ragnar.root)))}})
  console.log('door',t.toFixed(1),'s, the boys at least',near.toFixed(2),'m apart')
  assert.ok(t>30&&t<48,'it took '+t);assert.ok(near>.3)
  const [tractor,sheep,boat]=door.toys.map(k=>at(k.root))
  assert.ok([tractor,sheep].every(p=>Math.abs(p.y-.34)<.03),'they stand on the boards');assert.ok(boat.y>.7,'and the little submarine is in his arms')
  const box=at(mission.gifts[2].root), small=at(door.ragnar.root);assert.ok(Math.hypot(box.x-small.x,box.z-small.z)<.12,'he sits in the box')
  assert.ok(Math.hypot(at(door.vidar.root).x,at(door.vidar.root).z-holeOut.z)>holeOut.r&&at(door.vidar.root).z<house.z)
  mission.dispose()
})

test('the whole way with W alone, and once more with no key at all, without a jump of the lens',()=>{
  for(const input of [pedals(),pedals(0)]) {
    kept.clear()
    const v=visit(), {mission,seen,notes}=v, parts:number[]=[]
    let far=0, still=0, where=''
    const t=play(v,()=>v.ends.length>0,{most:900,input,each:()=>{
      const {part}=mission, new_=parts.at(-1)!==part;if(new_)parts.push(part)
      // Between two places the lens itself is carried to another spot, where nothing but sky or water is to be seen.
      if(!new_&&!mission.changed&&seen.far>far) {far=seen.far;where='part '+part+' '+mission.fjord.stage+' after '+seen.frames+' frames'}if(mission.phase==='outro')still=seen.far
    }})
    console.log(input.throttle?'W alone':'no key',t.toFixed(0),'s, parts',parts.join(),'largest step of the lens',far.toFixed(2),where)
    assert.deepEqual(parts,[1,2,3,4]);assert.deepEqual(v.ends,['The presents have arrived.']);assert.ok(far<1.2,'the lens jumps '+far+' in '+where);assert.ok(still<.002)
    assert.deepEqual(notes,[523,698,523,698,523,698,523,698]);assert.deepEqual([...new Set(v.cues)].sort(),['kid-ragnar-squeal','kid-vidar-laugh','paper','thump']);assert.ok(v.cues.length<26)
    assert.equal(v.cues.filter(c=>c.startsWith('kid')).length,2,'one laugh and one squeal')
    if(input.throttle)assert.ok(t>180&&t<250,'it took '+t)
    // The first line comes once more to whoever has held nothing for twelve seconds, and to nobody else.
    assert.equal((mission as unknown as {reminded:boolean}).reminded,!input.throttle)
    assert.deepEqual(readTrip(),{part:1,given:true})
    mission.dispose()
  }
})

test('three lines: the errand, why it takes a boat, and the greeting, each once and none on the heels of another',()=>{
  for(const input of [pedals(),pedals(0)]) {
    kept.clear()
    const v=visit(), {mission}=v, said:[string,number,boolean?][]=[], struck:number[]=[], ctx=(mission as unknown as {ctx:FieldContext}).ctx
    let now=0, third=-1, heard=0
    Object.assign(ctx,{say:(id:string,radio?:boolean)=>{said.push([id,now,radio])}})
    play(v,()=>v.ends.length>0,{most:900,input,each:t=>{
      now=t;if(third<0&&mission.part===3)third=t
      if(v.cues.length>heard) {heard=v.cues.length;struck.push(t)}
    }})
    const ice=said.filter(([id])=>id==='sub-xmas-ice')
    assert.equal(ice.length,1);assert.equal(ice[0][2],true,'over the radio')
    assert.ok(ice[0][1]-third>=3,'it comes '+(ice[0][1]-third).toFixed(1)+' s into the third step')
    assert.ok(struck.every(t=>Math.abs(t-ice[0][1])>=.5),'beside an effect: '+struck.map(t=>(t-ice[0][1]).toFixed(2)).filter(s=>Math.abs(+s)<1))
    said.forEach(([id,t],i)=>assert.ok(!i||t-said[i-1][1]>=8,id+' '+(i?t-said[i-1][1]:0).toFixed(1)+' s after the line before it'))
    assert.deepEqual([said[0][0],said.at(-1)![0]],['sub-xmas-start','sub-xmas-end'])
    if(input.throttle)assert.equal(said.length,3)
    console.log(said.map(([id,t])=>id+' '+t.toFixed(1)).join(', '),'third step at',third.toFixed(1))
    mission.dispose()
  }
})

test('from the shelf the errand is told too: on a first visit, after a finished one and on another go, and only a later step is resumed',()=>{
  const lines=(resume:boolean,until=(v:Visit,_said:string[])=>v.ends.length>0)=>{
    const v=visit({resume}), said:string[]=[]
    Object.assign((v.mission as unknown as {ctx:FieldContext}).ctx,{say:(id:string)=>{said.push(id)}})
    const {part}=v.mission
    play(v,()=>until(v,said),{most:900});v.mission.dispose()
    return {part,said}
  }
  const whole={part:1,said:['sub-xmas-start','sub-xmas-ice','sub-xmas-end']}
  kept.clear()
  assert.deepEqual(lines(true),whole,'an empty store')
  assert.deepEqual(readTrip(),{part:1,given:true})
  assert.deepEqual(lines(true),whole,'after a finished trip')
  assert.deepEqual(lines(false),whole,'another go')
  // Whoever left in the first step begins it again; whoever left on the ice goes on there and is told no errand.
  const left=visit();play(left,()=>false,{most:9});left.mission.dispose();assert.equal(readTrip().part,1)
  assert.deepEqual(lines(true,(_,said)=>said.length>0),{part:1,said:['sub-xmas-start']},'left at the parcels')
  const later=visit();later.mission.skipTo(3);later.mission.dispose();assert.equal(readTrip().part,3)
  assert.deepEqual(lines(true),{part:3,said:['sub-xmas-ice','sub-xmas-end']})
})

test('nobody speaks within half a second of the sledge coming down, however fast two help each other',()=>{
  const tick=1/60, gaps:string[]=[]
  // Both pedals up for a while, and then both held: the thump falls before, on and after the third second of the step.
  for(let wait=0;wait<=1.4;wait+=.1) {
    let now=0, thump=-1, line=-1
    const v=visit({seats:()=>{const d=pedals(now<wait?0:1);return {driver:d,helper:d}}}), {mission}=v, {kit,ctx}=mission as unknown as {kit:MissionKit,ctx:FieldContext}
    Object.assign(ctx,{say:(id:string)=>{if(id==='sub-xmas-ice')line=now},sceneCue:(id:string)=>{if(id==='thump')thump=now}})
    mission.skipTo(3)
    for(;now<20&&(thump<0||line<0);now+=tick) {kit.frame(tick,pedals());mission.update(tick,pedals())}
    mission.dispose()
    assert.ok(thump>0&&line>=3-tick,'thump at '+thump+', line at '+line)
    assert.ok(Math.abs(line-thump)>=.5-1e-6,'pedals up for '+wait.toFixed(2)+' s: the line comes '+(line-thump).toFixed(3)+' s from the thump')
    gaps.push((line-thump).toFixed(2))
  }
  console.log('from the thump to the line',gaps.join(' '))
  assert.ok(gaps.some(g=>+g<0)&&gaps.some(g=>+g>0),'on both sides of it')
})

test('coming back resumes the step with the work before it done; playing again begins at home',()=>{
  for(const part of [1,2,3,4]) {
    kept.clear()
    const a=visit();a.mission.skipTo(part);play(a,()=>false,{most:6});a.mission.dispose()
    assert.equal(readTrip().part,part)
    const b=visit({resume:true});assert.equal(b.mission.part,part);play(b,()=>false,{most:2});b.mission.dispose()
    const c=visit();assert.equal(c.mission.part,1);c.mission.dispose()
  }
})

test('two seats: each does half of the work, and one alone gets there too',()=>{
  const both=visit({seats:()=>({driver:pedals(),helper:pedals()})}), t2=play(both,()=>both.mission.pack.done,{most:60});both.mission.dispose()
  const one=visit({seats:()=>({driver:pedals(0),helper:pedals()})}), t1=play(one,()=>one.mission.pack.done,{most:60});one.mission.dispose()
  assert.ok(t2<t1-4&&t1<36,'two '+t2+', one '+t1)
})

test('the names are spelt as their mother spells them',()=>{
  const dir=new URL('../src/missions/jolakafbatur/',import.meta.url)
  for(const f of readdirSync(dir))for(const m of readFileSync(new URL(f,dir),'utf8').matchAll(/['"„`](?:[^'"`\n]*?)\b(Vi[dð]ar\w*|Ragnar\w*)(?: (Fl[oó]k\w*))?/g)) {
    assert.match(m[1],/^(Viðar|Viðars|Ragnar|Ragnars)$/,f+': '+m[0]);if(m[1].startsWith('Ragnar'))assert.match(m[2]??'',/^(Flóki|Flóka)$/,f+': '+m[0])
  }
})

test('the snowmobile stands at the end of its own track, which comes out of its tail and keeps clear of the hole',()=>{
  assert.deepEqual([trackAt(parked.x,parked.z).along,trackAt(parked.x,parked.z).off].map(n=>Math.abs(+n.toFixed(6))),[0,0])
  // Five metres behind it, the way it looks away from.
  const back={x:parked.x-Math.sin(parked.yaw)*5,z:parked.z+Math.cos(parked.yaw)*5}, there=trackAt(back.x,back.z)
  assert.ok(Math.abs(there.along-5)<1e-6&&Math.abs(there.off)<.2)
  let near=Infinity
  for(let a=0;a<2*Math.PI;a+=.02) {const t=trackAt(holeIn.x+holeIn.r*1.1*Math.cos(a),holeIn.z+holeIn.r*1.1*Math.sin(a));if(t.along>-1)near=Math.min(near,Math.abs(t.off))}
  assert.ok(near>.85,'the track passes the water at '+near)
  // The lines of three's own program that the snow hangs on are there.
  // As the ice wears it: under the wind lies the light of the sea floor, which brings the place and the picture the ridges are read from.
  const material=windSnow(snowSkin()), shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}} as T.WebGLProgramParametersWithUniforms
  material.onBeforeCompile(shader,{} as T.WebGLRenderer)
  const lit=active(shader.fragmentShader,{STANDARD:1,NUM_DIR_LIGHTS:1})
  assert.match(lit,/float pressedAt\(vec2 q\)[\s\S]*snowRut = smoothstep[\s\S]*directDiffuse \*= snowShade/)
  for(const name of ['bedTile','subHome','holes']) {
    const told=[...lit.matchAll(new RegExp('uniform [^;]*\\b'+name+'\\b','g'))]
    assert.equal(told.length,1,name+' is declared once')
    assert.equal(lit.search(new RegExp('\\b'+name+'\\b')),told[0].index+told[0][0].length-name.length,name+' is declared before it is read')
    assert.ok(shader.uniforms[name],name+' has a value')
  }
  const ridges=lit.indexOf('normal = normalize(normal - (viewMatrix*vec4(s.x')
  assert.ok(ridges>=0,'the ridges turn the normal')
  assert.ok(ridges<lit.indexOf('vec3 subN = '),'the lamps down here find the ridges')
  assert.match(material.customProgramCacheKey(),/snow-1.*wind-1/)
  assert.deepEqual(backwardsLiterals(shader.fragmentShader),[])
})
