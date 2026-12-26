import type { AheadPart } from '../src/ahead'
import type { Car, Track } from '../src/types'
import type { SkyLight } from '../src/sky'

// The first race of a visit, in a process of its own: Start is pressed before
// the menu has prepared a thing, as main.ts does it, with the real Stage and
// Three over a stub of the graphics card. first-race.test.ts starts it.
//   node --import tsx test/first-race.ts '<what>'
// Prints what became of it as one line of JSON. Whatever throws here would have
// thrown the player back to Home.

export interface FirstRace {
  track:string, quality:'high'|'medium'|'low', seats:1|2, winter:boolean, light:SkyLight
  /** Things ahead of the race that break: each part the so manieth time it is asked to go on. */
  breaks?:Partial<Record<AheadPart,number>>
  /** These break every time. */
  always?:readonly AheadPart[]
  /** The driver refuses every program of a shadow that is handed to it ahead, and draws with it all the same. */
  noShadows?:boolean
  /** This browser cannot wait before the start (no scheduler.yield). */
  cold?:boolean
  /** The menu has had so many slices, and the browser cannot wait either. */
  slices?:number
  /** With the cars and the sheep of the game, and what the lacquer mirrors of the grid. */
  paint?:boolean
}
/** What one side of the cube round a car holds of the cars in sight, the nearest first. rival: it has a copy in one piece, which the two players have not. */
export interface Mirrored { seat:number, side:string, /** The gantry of the start with its lamps. */ start:boolean, cars:{id:string, away:number, rival:boolean, body:boolean, shade:boolean}[] }
export interface Started { started:true, built:number, calls:number[], asked:Partial<Record<AheadPart,number>>, told:string[], paint:Mirrored[] }

const what = JSON.parse(process.argv[2]) as FirstRace, told:string[] = []
console.error = (...x:unknown[])=>{ told.push(x.map(one=>one instanceof Error ? one.message : String(one)).join(' ')) }
const stubScript = '../scripts/stub-webgl.mjs'
const { installBrowser } = await import(stubScript)
const { host } = installBrowser({})
Object.defineProperty(globalThis,'requestAnimationFrame',{configurable:true,value:(then:(now:number)=>void)=>setImmediate(()=>then(performance.now()))})
Object.defineProperty(globalThis,'scheduler',{configurable:true,value:what.cold ? undefined : {yield:()=>new Promise<void>(done=>setImmediate(done))}})

const { Stage } = await import('../src/stage')
const { Race } = await import('../src/race')
const { SplitRace } = await import('../src/split-race')
const { splitRivals } = await import('../src/cup')
const { readProfile } = await import('../src/profile')
const { cars, makeTune } = await import('../src/cars')
const { racingTracks } = await import('../src/tracks')
const { applyDriverPlate } = await import('../src/plates')
const { deliverSkins, warmSkins } = await import('../src/yard-skins')
const { watchAhead } = await import('../src/ahead')
const { readFile } = await import('node:fs/promises')
const T = await import('three')

const bytes = async(path:string)=>{
  const file = await readFile(new URL('../public/'+path,import.meta.url))
  return file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength) as ArrayBuffer
}
// Whatever goes through src/ahead.ts can break here, whoever adds it.
const asked:Partial<Record<AheadPart,number>> = {}
watchAhead(part=>{
  const n = asked[part] = (asked[part] ?? 0)+1
  if(n===what.breaks?.[part] || what.always?.includes(part)) throw Error('Broken on purpose: '+part)
})

const p = {...readProfile(null),quality:what.quality,light:what.light,winter:what.winter}
if(what.paint) {
  const { coaches, deliver } = await import('../src/coachwork'), { keepPack } = await import('../src/creatures/pack')
  for(const id of coaches) deliver(id,await bytes('cars/'+id+'.car'))
  keepPack('sheep',await bytes('animals/sheep.beast'))
}
const stage = new Stage(host,p), canvas = (stage as unknown as {canvas:import('three').WebGLRenderer}).canvas
if(what.noShadows) {
  const { compile } = canvas
  canvas.compile = (...x)=>{
    const [root] = x, target = canvas.getRenderTarget()
    if(target?.width===1 && root.children.some(o=>o instanceof T.Mesh && o.material===o.customDepthMaterial)) throw Error('No program for a shadow')
    return compile.apply(canvas,x)
  }
}
Object.defineProperty(globalThis,'createImageBitmap',{configurable:true,value:async()=>({width:4,height:4,close(){}})})
deliverSkins(await bytes('trackside/yard.skins'))
// The yard is there from the first step wherever steps are counted.
if(what.breaks || what.always) await warmSkins()

const track = racingTracks.find(({id})=>id===what.track) as Track, car = cars[0], other:Car = cars[4], tune = makeTune(car)
applyDriverPlate(car.id,'Ásta','classic')
const race = new Race(track,car,tune,false,p.level,0,p.assist,what.seats===2 ? splitRivals(car,other,track) : undefined)
race.items.setSeed(624)
race.seedGrid(624)
const plan = {track:race.track,light:what.light,cars:race.racers.map(r=>r.car),competitive:race.items.competitive,
  mine:'Ásta',second:what.seats===2 ? 'Elín' : undefined,crew:race.crew} as Parameters<typeof stage.loadGrid>[0]
if(what.slices) for(let i=0;i<what.slices;i++) stage.prepareRace(plan,0)
else await stage.loadGrid(plan,()=>true)
const calls:number[] = [], steer = {steer:0,throttle:1,brake:0} as never
const pair = what.seats===2 ? new SplitRace(race,makeTune(other)) : undefined
if(pair) await stage.startSplit(race,pair.second,tune,makeTune(other),'Elín',what.light,true)
else await stage.start(race,tune,undefined,what.light,true)
const draw = ()=>{
  if(pair) stage.drawSplit(race,pair.second,1/60)
  else stage.drawRace(race,1/60)
}
for(let i=0;i<4;i++) {
  if(pair) pair.step(1/120,steer,steer)
  else race.step(1/120,steer)
  draw()
  calls.push(canvas.info.render.calls)
}

// The grid stands. All of its short shapes are made, and every side is looked at once more.
const sides = new Map<string,Mirrored>()
if(what.paint) {
  const { PaintList } = await import('../src/paint-list'), { shorten } = await import('../src/paint-short')
  const { vehicles, surroundings } = stage as unknown as {vehicles:{root:import('three').Object3D}[], surroundings?:{list:unknown}[]}
  const { gather } = PaintList.prototype, lens = new T.Frustum(), ball = new T.Sphere(), box = new T.Box3(), ahead = new T.Vector3()
  // One of them at a time, and what the first pictures ask for comes later still.
  const rest = ()=>{ for(let i=0;i<400;i++) shorten(1000) }
  for(let i=0;i<20;i++) { rest(); draw() }
  PaintList.prototype.gather = function(scene,camera,eye,spare) {
    const units = gather.call(this,scene,camera,eye,spare), seat = surroundings?.findIndex(one=>one?.list===this) ?? -1
    lens.setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem)
    const seen = vehicles.flatMap(({root},i)=>{
      if(!root.visible) return []
      const whole = root.getObjectByName('Distant rival')
      if(whole instanceof T.Mesh) ball.copy(whole.geometry.boundingSphere!).applyMatrix4(whole.matrixWorld)
      else box.setFromObject(root).getBoundingSphere(ball)
      if(!lens.intersectsSphere(ball)) return []
      const shell = whole ?? root.getObjectByName('Motorsport wrap')
      return [{id:race.racers[i].car.id,away:ball.center.distanceTo(eye),rival:!!whole,body:units.some(o=>o===shell),shade:units.some(o=>o.parent===root && o.name==='Tyre shadows and sill light')}]
    }).sort((a,b)=>a.away-b.away)
    const side = camera.getWorldDirection(ahead).toArray().map(Math.round).join()
    const start = ['Start steel','Start drums'].every(name=>units.some(o=>o.name===name))
    sides.set(seat+' '+side,{seat,side,start,cars:seen})
    return units
  }
  for(let i=0;i<20;i++) draw()
}
const { valleys } = stage as unknown as {valleys:{counts:{built:number}}}
process.stdout.write(JSON.stringify({started:true,built:valleys.counts.built,calls,asked,told,paint:[...sides.values()]} satisfies Started)+'\n')
process.exit(0)
