import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import * as T from 'three'
import type { Car } from '../src/types'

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
const { GridDetail } = await import('../src/grid-detail')
const { activateGraphics } = await import('../src/graphics')
const { isKept, RivalStore, stockRivals } = await import('../src/rival-store')

type Draw = {hash:string, name:string}
type Inside = {vehicles:{root:T.Group}[], canvas:T.WebGLRenderer, valleys:{clear():void}, stop():void}
const profile = {...readProfile(null),quality:'high' as const}
const stage = new Stage(host,profile)
const inside = stage as unknown as Inside
const gl = inside.canvas.getContext() as unknown as {recording:boolean, draws:Draw[], counts:Record<string,number>}

// A fixed-seed start, some driving and the frames of it as sorted draws:
// the renderer sorts opaque draws by material age, which a kept car changes.
function drive(id:string, light:'aurora'|'rain'|'day', car:Car) {
  const track=racingTracks.find(t=>t.id===id)!, tune=makeTune(car)
  const race=new Race(track,car,tune,false,'rookie')
  race.items.setSeed(624)
  race.seedGrid(624)
  const before={...gl.counts}
  gl.draws.length=0
  gl.recording=true
  // Only the cars are compared here. Every race gets a new valley.
  inside.valleys.clear()
  void stage.start(race,tune,undefined,light)
  const uploads=gl.counts.bufferBytes-before.bufferBytes
  const frames=[gl.draws.splice(0)]
  for(let i=0;i<460;i++) {
    const brake=i>30 && i<40 ? 1 : 0
    for(let k=0;k<2;k++) race.step(1/120,{steer:Math.sin(i/9)*.3,throttle:1,brake,clutch:0,boost:i>15 && i<30,shift:0,horn:false} as never)
    gl.recording=i<45 || i>452
    if(gl.recording || i%5===0) stage.drawRace(race,1/60)
    if(gl.recording) frames.push(gl.draws.splice(0))
  }
  gl.recording=false
  const rivals=inside.vehicles.slice(1).map(({root})=>root)
  return {uploads,rivals,frames:frames.map(list=>list.map(({hash})=>hash).sort())}
}
const assets=(root:T.Object3D)=>{
  const found=new Set<T.BufferGeometry|T.Texture>()
  root.traverse(node=>{
    if(!(node instanceof T.Mesh || node instanceof T.Sprite)) return
    if(node instanceof T.Mesh) found.add(node.geometry)
    // The rain puts its own beads on the paint. They go when it stops.
    for(const value of Object.values(node.material)) if(value instanceof T.Texture && !value.isRenderTargetTexture && value.name!=='Rain beads') found.add(value)
  })
  return [...found]
}

// The buffers of the cars alone, each once.
const carBytes=(roots:readonly T.Object3D[])=>{
  const found=new Set<ArrayBufferLike>()
  for(const root of roots) for(const asset of assets(root)) if(asset instanceof T.BufferGeometry)
    for(const buffer of [asset.index,...Object.values(asset.attributes)]) if(buffer) found.add(('data' in buffer ? buffer.data.array : buffer.array).buffer)
  let sum=0
  for(const buffer of found) sum+=buffer.byteLength
  return sum
}

test('a second race takes the same rivals off the shelf and draws what new ones would', () => {
  const first=drive('brekka','rain',cars[0])
  assert.equal(first.rivals.length,11)
  assert.equal(stockRivals.counts.built,11)
  let freed=0
  for(const root of first.rivals) for(const asset of assets(root)) asset.addEventListener('dispose',()=>{freed++})
  inside.stop()
  assert.equal(freed,0,'a stored buffer or texture was freed with the scene')

  const kept=drive('brekka','aurora',cars[0])
  assert.equal(stockRivals.counts.built,11,'a kept rival was built again')
  assert.deepEqual(new Set(kept.rivals),new Set(first.rivals))
  assert.equal(new Set(kept.rivals).size,11,'two seats share one car')
  inside.stop()
  assert.equal(freed,0)

  // The same race again with an empty store: every car comes new.
  stockRivals.clear()
  assert.ok(freed>0)
  const fresh=drive('brekka','aurora',cars[0])
  assert.equal(stockRivals.counts.built,22)
  // The valley is new both times and by far the larger part.
  const saved=fresh.uploads-kept.uploads, own=carBytes(fresh.rivals)
  assert.ok(saved>own*.8,'the kept buffers went to the GPU again: '+[kept.uploads,fresh.uploads,own])
  for(const [i,frame] of fresh.frames.entries()) assert.deepEqual(kept.frames[i],frame,'frame '+i)
  inside.stop()
})

test('another driver gets other plates on the same cars', () => {
  stockRivals.clear()
  drive('brekka','day',cars[3])
  inside.stop()
  const built=stockRivals.counts.built
  const kept=drive('brekka','day',cars[0])
  // The cast changes with the driver's car. Whoever was there before is reused.
  assert.ok(stockRivals.counts.built-built<=3)
  inside.stop()
  stockRivals.clear()
  const fresh=drive('brekka','day',cars[0])
  for(const [i,frame] of fresh.frames.entries()) assert.deepEqual(kept.frames[i],frame,'frame '+i)
  inside.stop()
})

test('cars of one model on one grid share static buffers and nothing that moves', () => {
  stockRivals.clear()
  activateGraphics(profile)
  const grid=()=>new GridDetail(new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'pro'))
  const first=grid(), a=first.rival(cars[1],1), b=first.rival(cars[1],2)
  assert.notEqual(a.root,b.root)
  first.release()
  const second=grid(), c=second.rival(cars[1],2), d=second.rival(cars[1],1)
  assert.deepEqual(new Set([c.root,d.root]),new Set([a.root,b.root]))
  assert.equal(c.root,b.root,'the seat with the same plate gets its own car back')
  const paint=(root:T.Object3D)=>(root.getObjectByName('Lettering') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>)
  assert.equal(paint(c.root).geometry,paint(d.root).geometry)
  assert.notEqual(paint(c.root).material,paint(d.root).material)
  assert.notEqual(paint(c.root).material.map,paint(d.root).material.map)
  second.release()
})

test('the shelf has an end, and another preset clears it', () => {
  stockRivals.clear()
  activateGraphics(profile)
  const build=(store:InstanceType<typeof RivalStore>,car:Car)=>{
    const grid=new GridDetail(new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'pro'))
    grid.rival(car,1)
    const rival=(grid as unknown as {entries:{rival:Parameters<typeof store.add>[0]}[]}).entries[0].rival
    stockRivals.abandon(rival)
    return store.add(rival)
  }
  const roomy=new RivalStore(2**30), one=build(roomy,cars[1])
  const limit=roomy.bytes*1.5
  roomy.abandon(one)
  const store=new RivalStore(limit), a=build(store,cars[1]), b=build(store,cars[2])
  store.giveBack(a)
  assert.ok(isKept(a.close.getObjectByName('Bodywork') instanceof T.Mesh ? a.distant.geometry : {}))
  store.giveBack(b)
  assert.ok(store.bytes<=limit)
  assert.equal(store.has(cars[1].id),false,'the oldest car leaves first')
  assert.equal(store.has(cars[2].id),true)
  assert.equal(isKept(a.distant.geometry),false)
  const lent=store.take(cars[2].id,b.label,b.style)!
  activateGraphics({...profile,quality:'low'})
  assert.equal(store.has(cars[2].id),false)
  store.giveBack(lent)
  assert.equal(store.size,0)
  activateGraphics(profile)
})

test('lowering quality in the menu releases cars the grid already gave back', () => {
  stockRivals.clear()
  activateGraphics(profile)
  // Stage.stop returns the fleet before the new graphics take effect.
  const grid=new GridDetail(new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'pro'))
  grid.rival(cars[1],1)
  grid.release()
  assert.equal(stockRivals.size,1)
  const before=stockRivals.bytes
  assert.ok(before>0)
  try {
    stage.applyGraphics()
    assert.equal(stockRivals.bytes,before,'same settings keep the prepared grid')
    Object.assign(profile,{quality:'low'})
    stage.applyGraphics()
    assert.equal(stockRivals.size,0)
    assert.equal(stockRivals.bytes,0)
  } finally {
    Object.assign(profile,{quality:'high'})
    stage.applyGraphics()
    stockRivals.clear()
  }
})
