import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import * as T from 'three'
import type { Track } from '../src/types'
import type { SkyLight } from '../src/sky'

// The path is a variable so the untyped script loads as any.
const stubScript = '../scripts/stub-webgl.mjs'
const { installBrowser } = await import(stubScript)
const { host, restore } = installBrowser({record:true})
after(restore)
const { Stage } = await import('../src/stage')
const { Race } = await import('../src/race')
const { readProfile } = await import('../src/profile')
const { cars, makeTune } = await import('../src/cars')
const { racingTracks } = await import('../src/tracks')
const { terrainFor } = await import('../src/terrain-height')
const { activeGraphics } = await import('../src/graphics')
const { dispose } = await import('../src/scene-assets')
const { uploadSteps } = await import('../src/upload-ahead')
const { aerialUniforms } = await import('../src/aerial-fog')
type Valleys = import('../src/valley').Valleys
type Valley = import('../src/valley').Valley

type Inside = {canvas:Omit<T.WebGLRenderer,'properties'> & {properties:{get(m:unknown):{programs?:Map<string,unknown>}}}, valleys:Valleys, valley?:Valley, filtering:number, stop():void}
const profile = {...readProfile(null),quality:'high' as const}
const stage = new Stage(host,profile), inside = stage as unknown as Inside
const gl = inside.canvas.getContext() as unknown as {recording:boolean, draws:{hash:string}[]}
const {valleys} = inside, {memory} = inside.canvas.info
const course = (id:string) => racingTracks.find(t=>t.id===id)!

// The frames of a fixed-seed race, each as the sorted hashes of its draws.
// Far enough to change the level of detail, the clocks and the set pieces.
function drive(track:Track, light:SkyLight, long=true) {
  const tune = makeTune(cars[0]), race = new Race(track,cars[0],tune,false,'rookie')
  race.items.setSeed(624)
  race.seedGrid(624)
  gl.draws.length = 0
  void stage.start(race,tune,undefined,light)
  const frames:string[][] = []
  const step = (count:number, record:boolean) => {
    for(let i=0;i<count;i++) {
      for(let k=0;k<2;k++) race.step(1/120,{steer:0,throttle:.6,brake:0} as never)
      gl.recording = record
      if(record || i%6===0) stage.drawRace(race,1/60)
      if(record) frames.push(gl.draws.splice(0).map(({hash})=>hash).sort())
    }
    gl.recording = false
  }
  step(5,true)
  if(long) step(900,false)
  step(3,true)
  return frames
}
// The shader variants the valley's materials have been linked as.
const variants = () => [...inside.valley!.assets].reduce((sum,asset)=>sum+((asset as T.Material).isMaterial ? inside.canvas.properties.get(asset).programs?.size ?? 0 : 0),0)
const plan = (track:Track, light:SkyLight) =>
  ({track,light,winter:false,rivals:true,prizes:'all' as const,filter:inside.filtering,profile})

test('the next race on a course drives through the valley of the last one, and it looks like new', () => {
  const track = course('hals')
  drive(track,'day')
  const {valley} = inside
  let freed = 0
  for(const asset of valley!.assets) if('addEventListener' in asset) (asset as unknown as T.Texture).addEventListener('dispose',()=>{freed++})
  inside.stop()
  // The set pieces rewind here as they do on Retry.
  const {stunts} = valley!, rewind = stunts!.reset
  let rewound = 0
  stunts!.reset = () => { rewound++; rewind() }
  const kept = drive(track,'day')
  assert.equal(rewound,1)
  assert.equal(inside.valley,valley)
  assert.deepEqual(valleys.counts,{built:1,reused:1,dropped:0})
  inside.stop()
  assert.equal(freed,0,'the valley lost a buffer or a map')
  valleys.clear()
  assert.ok(freed>100)
  const fresh = drive(track,'day')
  assert.equal(valleys.counts.built,2)
  for(const [i,frame] of fresh.entries()) assert.deepEqual(kept[i],frame,'frame '+i)
  inside.stop()
})

test('every round of a cup copies its course, and still finds the valley and the terrain', () => {
  const track = course('hals')
  valleys.clear()
  const land = terrainFor(track), {built} = valleys.counts
  drive({...track},'day',false)
  inside.stop()
  drive({...track},'day',false)
  inside.stop()
  assert.equal(valleys.counts.built,built+1)
  assert.equal(terrainFor({...track}),land)
  // Another number of laps is another course: its signs and its road say so.
  drive({...track,laps:track.laps+2},'day',false)
  inside.stop()
  assert.equal(valleys.counts.built,built+2)
})

test('a valley built in slices is the one a race would build, and leaves the screen alone meanwhile', () => {
  const track = course('brekka')
  valleys.clear()
  const fresh = drive(track,'sunset',false), linked = variants()
  inside.stop()
  valleys.clear()
  const {shadowMap} = inside.canvas, graphics = activeGraphics()
  const look = () => JSON.stringify([shadowMap.enabled,shadowMap.type,Object.values(aerialUniforms).map(({value})=>value)])
  const before = look(), {built} = valleys.counts
  let slices = 1
  for(;!valleys.prepare(plan(track,'sunset'),0);slices++) {
    assert.equal(look(),before)
    assert.equal(activeGraphics(),graphics)
  }
  assert.ok(slices>100,slices+' slices')
  assert.equal(valleys.prepare(plan(track,'sunset'),0),true)
  const drafted = drive(track,'sunset',false)
  assert.equal(valleys.counts.built,built+1,'the race did not take the draft')
  for(const [i,frame] of fresh.entries()) assert.deepEqual(drafted[i],frame,'frame '+i)
  assert.equal(variants(),linked,'the draft linked shaders no race draws with')
  // The same choice asks for nothing while its race is on the screen.
  assert.equal(valleys.prepare(plan({...track},'sunset'),0),true)
  inside.stop()
  assert.equal(valleys.counts.built,built+1)
})

test('a race that comes too early finishes the draft itself', () => {
  const track = course('brekka')
  valleys.clear()
  const fresh = drive(track,'day',false), linked = variants()
  inside.stop()
  // The last is most of the way: with the meadow on High there are no verge cards to build, and the draft is shorter.
  for(const slices of [3,30,420]) {
    valleys.clear()
    const {built} = valleys.counts
    for(let i=0;i<slices;i++) assert.equal(valleys.prepare(plan(track,'day'),0),false)
    const hurried = drive(track,'day',false)
    assert.equal(valleys.counts.built,built+1)
    assert.equal(variants(),linked)
    for(const [i,frame] of fresh.entries()) assert.deepEqual(hurried[i],frame,slices+' slices, frame '+i)
    inside.stop()
  }
})

test('paint and glass mirror something on every preset', () => {
  // Only High catches the sky outside. The others keep the light of the workshop.
  const own = {...profile}, track = course('hals')
  for(const quality of ['performance','low','medium','high'] as const) {
    Object.assign(profile,{quality})
    drive(track,'sunset',false)
    const {scene, reflected} = inside.valley!
    assert.ok(scene.environment?.isRenderTargetTexture,quality)
    assert.equal(scene.environment===reflected.outdoor,quality==='high',quality)
    inside.stop()
  }
  Object.assign(profile,own)
  valleys.clear()
})

test('what a race shares with its valley stays when the race goes', () => {
  const shared = new T.Texture(), own = new T.Texture(), freed:T.Texture[] = []
  for(const map of [shared,own]) map.addEventListener('dispose',()=>{freed.push(map)})
  const car = new T.Group().add(new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial({map:shared,roughnessMap:own})))
  dispose(car,undefined,undefined,new Set([shared]))
  assert.deepEqual(freed,[own])
})

test('another choice drops the draft, and nothing is left on the GPU', () => {
  const track = course('brekka')
  drive(track,'day',false)
  inside.stop()
  valleys.clear()
  const {geometries,textures} = memory
  for(const slices of [4,40,400]) {
    for(let i=0;i<slices;i++) valleys.prepare(plan(track,'rain'),0)
    const {dropped} = valleys.counts
    valleys.prepare(plan(course('hals'),'rain'),0)
    assert.equal(valleys.counts.dropped,dropped+1)
    valleys.clear()
    assert.ok(memory.geometries<=geometries,'geometries after '+slices)
    assert.ok(memory.textures<=textures,'textures after '+slices)
  }
  // Taking turns on two courses holds one valley at a time.
  const after:number[] = []
  for(const id of ['hals','brekka','hals','brekka','hals','brekka']) {
    drive(course(id),'day',false)
    inside.stop()
    after.push(memory.geometries)
  }
  assert.equal(after[5],after[3],'geometries pile up')
})

test('a valley that is dropped while it is sent to the card is let go first, and leaves nothing there', () => {
  const next = plan(course('brekka'),'aurora'), {counts} = inside.canvas.getContext() as unknown as {counts:Record<'bufferData'|'buffersDeleted'|'vaos'|'vaosDeleted',number>}
  const held = () => [counts.bufferData-counts.buffersDeleted,counts.vaos-counts.vaosDeleted,memory.geometries]
  const whole = () => { while(!valleys.waiting(next)) valleys.prepare(next,50) }
  const other = () => valleys.prepare(plan(course('hals'),'rain'),0)
  // What one leaves that nobody has sent anywhere.
  valleys.clear()
  whole()
  other()
  valleys.clear()
  const before = held()
  whole()
  const valley = valleys.waiting(next)!, sending = stage as unknown as {sending?:{valley:Valley, steps:ReturnType<typeof uploadSteps>}}
  // The largest of it goes in pieces: stop between two of them.
  let large:T.Mesh|undefined
  const size = ({geometry}:T.Mesh) => geometry.attributes.position?.count ?? 0
  valley.scene.traverse(node=>{ if(node instanceof T.Mesh && node.visible && !(node instanceof T.BatchedMesh) && (!large || size(node)>size(large))) large = node })
  const steps = uploadSteps(inside.canvas as unknown as T.WebGLRenderer,[large!]), order:string[] = []
  for(let i=0;i<2;i++) assert.ok(!steps.next().done)
  sending.sending = {valley,steps}
  large!.geometry.addEventListener('dispose',()=>order.push('valley'))
  const back = steps.return.bind(steps)
  steps.return = value => { order.push('upload'); return back(value) }
  other()
  assert.deepEqual(order.slice(0,2),['upload','valley'])
  assert.equal(sending.sending,undefined)
  valleys.clear()
  assert.deepEqual(held(),before)
})
