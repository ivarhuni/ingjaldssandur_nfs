import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { PCFSoftShadowMap } from 'three'
import type { SkyLight } from '../src/sky'
import type { Car, Track } from '../src/types'

// The path is a variable so the untyped script loads as any.
const stubScript = '../scripts/stub-webgl.mjs'
const { installBrowser } = await import(stubScript)
const { host, restore } = installBrowser({record:true})
after(restore)
const { Stage } = await import('../src/stage')
const { Race } = await import('../src/race')
const { SplitRace } = await import('../src/split-race')
const { Cup, splitRivals } = await import('../src/cup')
const { readProfile } = await import('../src/profile')
const { cars, makeTune } = await import('../src/cars')
const { racingTracks } = await import('../src/tracks')
const { road624 } = await import('../src/road-624')
const { applyDriverPlate, plateNames } = await import('../src/plates')
const { stockRivals } = await import('../src/rival-store')
const { activateGraphics, activeGraphics } = await import('../src/graphics')
const { NextRaces, nextRace } = await import('../src/next-race')
const { castDone, castTurn } = await import('../src/race-cast')
type Menu = import('../src/next-race').Menu
type Valleys = import('../src/valley').Valleys
type StockRival = import('../src/rival-store').StockRival

const p = {...readProfile(null),quality:'high' as const,light:'sunset' as SkyLight}
const stage = new Stage(host,p), inside = stage as unknown as {valleys:Valleys, canvas:{getContext():unknown, shadowMap:{type:number}}, stop():void}
const gl = inside.canvas.getContext() as {recording:boolean, draws:{hash:string}[]}
const course = (id:string) => racingTracks.find(t=>t.id===id)!
const rounds = ['hals','brekka','hraun'].map(course)
const menu = (more:Partial<Menu>={}):Menu => ({screen:'map',from:'home',track:course('brekka'),car:cars[0],plate:'Ásta',p,
  rounds,passMode:false,saved:()=>undefined,...more})
const built = () => [inside.valleys.counts.built,stockRivals.counts.built]
function ready(next:ReturnType<typeof nextRace>) {
  let frames = 0
  while(!stage.prepareRace(next,0)) assert.ok(frames++<20000,'the idle work never ends')
  return frames
}
// As main.ts makes the race: the driver's plate first, then the grid.
function race(track:Track, rivals?:readonly Car[], turn:0|1=0) {
  applyDriverPlate(cars[0].id,'Ásta','classic')
  const one = new Race(track,cars[0],makeTune(cars[0]),false,p.level,turn,p.assist,rivals)
  if(!turn && one.racers.length>1) { one.items.setSeed(624); one.seedGrid(624) }
  return one
}
function frames(one:InstanceType<typeof Race>, light=p.light) {
  gl.draws.length = 0
  gl.recording = true
  void stage.start(one,makeTune(cars[0]),undefined,light)
  const list = [gl.draws.splice(0)]
  for(let i=0;i<3;i++) {
    one.step(1/120,{steer:0,throttle:1,brake:0} as never)
    stage.drawRace(one,1/60)
    list.push(gl.draws.splice(0))
  }
  gl.recording = false
  return list.map(draws=>draws.map(({hash})=>hash).sort())
}
function forget() {
  inside.stop()
  inside.valleys.clear()
  stockRivals.clear()
}

test('a quick race finds everything the menu built for it, and looks as it would without', () => {
  // First of all, so that no earlier race has set up the renderer.
  const next = nextRace(menu())
  assert.ok(ready(next)>200)
  const before = built()
  const warm = frames(race(course('brekka')))
  assert.deepEqual(built(),before,'the start built a valley or a rival again')
  assert.equal(inside.canvas.shadowMap.type,PCFSoftShadowMap)
  // While it runs, a rematch is ready and asks for no work at all.
  assert.equal(ready(next),0)
  forget()
  const cold = frames(race(course('brekka')))
  // The first list is the warm-up, which has less to upload for cars that wait.
  for(let i=1;i<cold.length;i++) assert.deepEqual(warm[i],cold[i],'frame '+i)
  forget()
})

test('the results of a cup round prepare the next one while the finish replay runs', () => {
  const cup = new Cup(cars[0],rounds,p.level), cars1 = cup.rivals
  const one = race(cup.raceTrack,cars1)
  frames(one)
  const finish = cup.raceTrack.length*cup.raceTrack.laps
  // Down the road before the lens, seven metres apart: a rival the lens stands in dissolves, and a dozen of them
  // within a dozen metres left little to compare.
  for(const [i,racer] of one.racers.entries()) { racer.distance = finish+20+i*7; racer.finished = 100+i }
  cup.record(one)
  assert.equal(cup.coming,rounds[1])
  const next = nextRace(menu({screen:'finish',cup}))
  assert.equal(next.track,rounds[1])
  const replay = () => {
    gl.draws.length = 0
    gl.recording = true
    stage.drawRace(one,0)
    gl.recording = false
    return gl.draws.splice(0).map(({hash})=>hash)
  }
  // The map below the standing grass takes a frame for each of its last squares.
  for(let i=0;i<20;i++) replay()
  // The ambient light reads the frame before it, so one draw never repeats.
  const last = new Set(replay()), still = replay().filter(hash=>last.has(hash))
  assert.ok(still.length>300)
  const {built:count} = stockRivals.counts
  ready(next)
  const now = new Set(replay())
  assert.deepEqual(still.filter(hash=>!now.has(hash)),[],'the replay changed while the next round was built')
  assert.equal(stockRivals.counts.built,count,'the cars on the screen come along to the next round')
  const before = built()
  assert.ok(cup.next())
  inside.stop()
  frames(race(cup.raceTrack,cup.rivals))
  assert.deepEqual(built(),before)
  forget()
})

test('the results of a quick race prepare the next course, also when this one is run again meanwhile', () => {
  const track = course('brekka'), one = race(track)
  frames(one)
  for(const [i,racer] of one.racers.entries()) { racer.distance = track.length*track.laps+20+i*7; racer.finished = 100+i }
  const next = nextRace(menu({screen:'finish',crew:one.minds && one.crew}))
  assert.equal(next.track,racingTracks[racingTracks.indexOf(track)+1])
  for(let i=0;i<60;i++) assert.equal(stage.prepareRace(next,0),false,'nothing was left to do')
  // Again: the scene stands, and nothing of the draft goes.
  const {counts} = inside.valleys, before = [counts.built,counts.dropped,stockRivals.counts.dropped]
  const again = race(track)
  assert.deepEqual(again.crew,one.crew)
  stage.restart(again)
  stage.drawRace(again,1/60)
  assert.deepEqual([counts.built,counts.dropped,stockRivals.counts.dropped],before)
  const later = nextRace(menu({screen:'finish',crew:again.minds && again.crew}))
  assert.deepEqual(later,next)
  ready(later)
  assert.deepEqual([counts.built,counts.dropped],before.slice(0,2),'the draft started over')
  const waiting = built()
  castDone(again.crew)
  inside.stop()
  const started = race(next.track)
  assert.deepEqual(started.crew,next.crew)
  frames(started)
  assert.deepEqual(built(),waiting,'the start built a valley or a rival again')
  Object.assign(castTurn,{n:0,rests:[]})
  forget()
})

test('an adventure gives back what waited for a race, visit after visit, and links nothing twice', () => {
  const next = nextRace(menu()), {counts} = inside.valleys
  const {memory,programs} = (inside.canvas as unknown as {info:{memory:{geometries:number, textures:number}, programs:unknown[]}}).info
  const visit = () => {
    const root = stage.field(road624,'day')
    assert.equal(stockRivals.size,0,'cars of a race wait while an adventure runs')
    return root
  }
  // What a first visit makes for good is made here.
  ready(next)
  stage.prepareField(visit())
  inside.stop()
  const rows:number[][] = []
  for(let i=0;i<3;i++) {
    const empty = memory.geometries
    ready(next)
    assert.ok(memory.geometries>empty+500,'the race was not on the card: '+(memory.geometries-empty))
    const dropped = counts.dropped, linked = new Set(programs)
    const root = visit()
    assert.equal(counts.dropped,dropped+1,'a valley waits while an adventure runs')
    assert.deepEqual([...linked].filter(program=>!programs.includes(program)),[],'a program went before the first picture')
    stage.prepareField(root)
    inside.stop()
    rows.push([memory.geometries,memory.textures])
  }
  assert.deepEqual(rows[1],rows[0])
  assert.deepEqual(rows[2],rows[0])
  forget()
})

test('a split screen and the descent are prepared as they will be raced', () => {
  const second = cars[4], track = course('brekka')
  ready(nextRace(menu({screen:'split',pair:{source:'map',car:second,card:{plate:'Elín'}}})))
  const before = built(), one = race(track,splitRivals(cars[0],second,track))
  const {second:other} = new SplitRace(one,makeTune(second))
  void stage.startSplit(one,other,makeTune(cars[0]),makeTune(second),'Elín',p.light)
  assert.deepEqual(built(),before)
  forget()
  ready(nextRace(menu({screen:'trial',track:road624})))
  const alone = built()
  frames(race(road624),p.trialLight)
  assert.deepEqual(built(),alone)
  forget()
  ready(nextRace(menu({passMode:true})))
  const turns = built()
  frames(race(track,undefined,1))
  assert.deepEqual(built(),turns)
  forget()
})

test('every rival waits with the plate its seat will show', () => {
  // The second driver picked the plate of a rival, who takes a spare one, and
  // the menu runs on another preset than the race.
  applyDriverPlate(cars[0].id,'Ásta','classic')
  const second = cars[4], track = course('brekka'), rivals = splitRivals(cars[0],second,track)
  const taken = plateNames[rivals[3].id], plates = {...plateNames}
  activateGraphics({...p,quality:'low'})
  const screen = activeGraphics()
  ready(nextRace(menu({screen:'split',pair:{source:'map',car:second,card:{plate:taken}}})))
  assert.equal(activeGraphics(),screen,'a draft left its preset behind')
  assert.deepEqual({...plateNames},plates,'a draft left its plate behind')
  // Nobody repaints a plate at the start, so the labels before and after are the same.
  const {free,lent} = stockRivals as unknown as {free:{rival:StockRival}[], lent:Map<StockRival,unknown>}
  const labels = (rivals:StockRival[]) => rivals.map(({id,label,style})=>[id,label,style].join(' ')).sort()
  const waiting = labels(free.map(({rival})=>rival))
  const before = built(), one = race(track,rivals), {second:other} = new SplitRace(one,makeTune(second))
  void stage.startSplit(one,other,makeTune(cars[0]),makeTune(second),taken,p.light)
  assert.deepEqual(built(),before)
  assert.deepEqual(labels([...lent.keys()]),waiting)
  forget()
})

test('the menu guesses the race its first button starts', () => {
  const saved = new Cup(cars[2],['astun','saebol','hals'].map(course),'club')
  assert.equal(nextRace(menu({screen:'cup'})).track,rounds[0])
  assert.deepEqual(nextRace(menu({screen:'cup',saved:()=>saved})).cars,[saved.player,...saved.rivals])
  assert.equal(nextRace(menu({screen:'garage',from:'cup'})).track,rounds[0])
  assert.equal(nextRace(menu({screen:'garage',from:'map'})).track.id,'brekka')
  assert.equal(nextRace(menu({screen:'trial',track:road624})).cars.length,1)
  assert.equal(nextRace(menu({passMode:true})).competitive,false)

  const ahead = new NextRaces(), first = ahead.look(menu())
  assert.equal(ahead.look(menu()),first)
  // Choosing a driver and the title page leave the draft alone.
  for(const screen of ['driver','players','home']) assert.equal(ahead.look(menu({screen,focus:'cup'})),first)
  const other = ahead.look(menu({track:course('hals')}))
  assert.equal(other.track.id,'hals')
  // The title has begun on the first round of the cup, and Settings go on with it, whatever course is chosen for a single race.
  const title = new NextRaces(), cup = title.look(menu({screen:'home',focus:'cup',track:course('hraun')}))
  assert.equal(cup.track.id,'hals')
  const settings = (more:Partial<Menu>={}) => title.look(menu({screen:'settings',track:course('hraun'),...more}))
  assert.equal(settings(),cup)
  assert.equal(settings(),cup)
  const harder = settings({p:{...p,level:'pro'}})
  assert.notEqual(harder,cup,'another level asks for its own rivals')
  assert.equal(harder.track.id,'hals','on the same course')
  assert.equal(title.look(menu({screen:'home',track:course('hraun')})),harder)
  assert.equal(NextRaces.idle('race'),false)
  assert.equal(NextRaces.idle('controls'),false)
})

test('an early Start finishes the draft in tasks and stops on cancellation or eviction', async t => {
  const plan = nextRace(menu())
  let turns = 0
  const previous = Object.getOwnPropertyDescriptor(globalThis,'scheduler')
  Object.defineProperty(globalThis,'scheduler',{configurable:true,value:{async yield(){ turns++ }}})
  t.after(()=>{
    if(previous) Object.defineProperty(globalThis,'scheduler',previous)
    else Reflect.deleteProperty(globalThis,'scheduler')
    forget()
  })
  forget()
  await stage.loadGrid(plan,()=>turns===0)
  assert.equal(turns,1,'a cancelled start kept building')
  const valleys = inside.valleys.counts.built
  await stage.loadGrid(plan,()=>true)
  assert.ok(turns>1)
  assert.equal(inside.valleys.counts.built,valleys,'the remaining draft started over')
  const prepared = built(), complete = turns
  await stage.loadGrid(plan,()=>true)
  assert.equal(turns,complete,'a ready grid waited another task')
  frames(race(plan.track))
  assert.deepEqual(built(),prepared,'the start missed the grid it had just prepared')
  const prepare = t.mock.method(stage,'prepareRace',()=>{
    stockRivals.counts.dropped++
    return false
  })
  await stage.loadGrid(plan,()=>prepare.mock.callCount()<2)
  assert.equal(prepare.mock.callCount(),1,'an evicted car would be drafted endlessly')
})
