import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { ArenaRound, arenaDuration, arenaLayout, arenaRate, arenaReady, towerPoints, unitPoints } from '../src/arena-sim'
import { townPlan } from '../src/arena-town-plan'
import type { BreakEvent } from '../src/arena-breakables'
import { cars } from '../src/cars'
import type { Car, Drive } from '../src/types'

// A recorded input trace for the ring: steering, pedals, boost and every
// edge-triggered tap, at three refresh rates, for a solo and a full room.
// The hash was taken on the ring before the town existed; any change to
// the ring's arithmetic or event order moves it.
const idle:Drive={steer:0,throttle:0,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
function lcg(seed:number) {
  let s=seed>>>0
  return ()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/2**32
}
function ringTrace(roster:Car['id'][], humans:number, seed:number, make=(r:Car['id'][])=>new ArenaRound(r)) {
  const game=make(roster), random=lcg(seed), hash=createHash('sha256')
  const steps=[1/60,1/144,1/30,1/120]
  const pads:Drive[]=Array.from({length:humans},()=>({steer:0,throttle:0,brake:0,clutch:0,boost:false,
    handbrake:false,shiftUp:false,shiftDown:false,reset:false}))
  for(let frame=0;!game.done && frame<20000;frame++) {
    for(const pad of pads) {
      if(random()<.08) pad.steer=Math.round((random()*2-1)*100)/100
      if(random()<.05) pad.throttle=random()<.8?1:0
      if(random()<.03) pad.brake=random()<.2?1:0
      pad.boost=random()<.15
      pad.handbrake=random()<.02
      pad.shiftUp=random()<.03
      pad.shiftDown=random()<.02
      pad.reset=random()<.004
    }
    game.advance(steps[frame%steps.length],pads)
    hash.update(JSON.stringify(game.snapshot()))
  }
  return hash.digest('hex')
}

test('ring snapshots stay byte-identical for a recorded input trace',()=>{
  assert.deepEqual([
    ringTrace(['cx30'],1,624),
    ringTrace(['massey-max','rover','cx30','lancer','volvo','legacy01','cx3','corolla'],3,1104),
  ],[
    'eb4c31f93c992b002885d86504846053f672e05fb54a4579ff74a7fd36d31a40',
    'c8cdf2aa088920110bc4e5aaa581f7772c916dfd0cc100d7e5336676a168f411',
  ])
})

const gas:Drive={steer:0,throttle:1,brake:0,clutch:0,boost:false,handbrake:false,shiftUp:false,shiftDown:false,reset:false}
function town(roster:Car['id'][]=['cx30'], seed=0) {
  const game=new ArenaRound(roster,'town',seed)
  game.tick=arenaReady*arenaRate
  return game
}

test('a LAN room always plays the ring and a town round never replicates (G6)',()=>{
  assert.equal(arenaLayout(undefined,false),'town')
  assert.equal(arenaLayout('ring',false),'ring')
  for(const requested of [undefined,'town','ring'] as const) assert.equal(arenaLayout(requested,true),'ring')
  const ring=new ArenaRound(['cx30'])
  assert.equal(ring.layout,'ring')
  assert.equal(ring.town,undefined)
  const round=new ArenaRound(['cx30'],'town')
  assert.equal(round.layout,'town')
  assert.equal(round.receive(ring.snapshot()),false)
})

test('holding the accelerator from GO breaks a first yellow thing within 3 s in every car (G3)',()=>{
  for(const car of cars) {
    const game=town([car.id])
    const me=game.field[0]
    while(!me.units && game.time<3) game.advance(1/60,[gas])
    assert.ok(me.units>0,car.id+' broke nothing within 3 s')
    assert.ok(me.score>=unitPoints)
  }
})

test('the stick-centred assist keeps a gas-only child breaking things all round',()=>{
  for(const car of ['cx30','massey-max','toggi'] as const) {
    const game=town([car])
    const me=game.field[0]
    let at=game.time, x=me.x, z=me.z, pinned=0, half=0
    while(!game.done) {
      game.advance(1/120,[gas])
      if(Math.hypot(me.x-x,me.z-z)>2) { x=me.x; z=me.z; at=game.time }
      pinned=Math.max(pinned,game.time-at)
      if(game.time<=arenaDuration/2) half=me.units
    }
    assert.ok(pinned<3,car+' pinned '+pinned.toFixed(2)+' s')
    assert.ok(half>10 && me.units-half>10,car+' scored '+half+' then '+(me.units-half))
  }
})

test('on the gas alone a child flies the big jump in most rounds and loops the loop in many',()=>{
  const choices:Car['id'][]=['cx30','massey-super','rover','legacy01','lancer','massey-max','volvo','cx3','corolla',
    'toggi','motorbike','lundi']
  let jumped=0, looped=0
  for(let seed=0;seed<20;seed++) {
    const game=town(Array.from({length:6},(_,s)=>choices[(seed*5+s*(1+seed%5))%choices.length]),seed)
    const me=game.field[0]
    while(!game.done) game.advance(1/arenaRate,[gas])
    if(me.jumps) jumped++
    if(me.loops) looped++
  }
  // 100 seeds: a big jump in 92 rounds, a loop in 55.
  assert.ok(jumped>=16 && looped>=8,'big jump in '+jumped+' of 20 rounds, loop in '+looped)
})

test('after backing out of a pocket the assist measures progress from where it stopped, as a bot does',()=>{
  for(const human of [true,false]) {
    const game=town(['cx30','rover'])
    const me=game.field[0]
    game.advance(1/arenaRate,human ? [gas] : [])
    Object.assign(me,{x:10,z:10,vx:0,vz:0,anchorX:0,anchorZ:0,anchorAt:0,backUntil:game.time+.5/arenaRate})
    game.advance(1/arenaRate,human ? [gas] : [])
    const label=human ? 'the assist' : 'a bot'
    assert.equal(me.backUntil,0,label+' still backing out')
    assert.ok(me.anchorAt>game.time && Math.hypot(me.anchorX-me.x,me.anchorZ-me.z)<.5,label+' kept its old anchor')
  }
})

// Stuck means held within 2 m for over 3 s. A rival's scoring bump (impact
// rising) restarts the clock: that is the derby, not a set-piece trap.
test('a hundred seeded bot rounds: nobody stuck over 3 s, on or off a set-piece, a score every few seconds, the wall holds',()=>{
  const nx=Array.from({length:8},(_,n)=>Math.cos(n*Math.PI/4)), nz=nx.map((_,n)=>Math.sin(n*Math.PI/4))
  let outside=0
  const choices:Car['id'][]=['cx30','massey-super','rover','legacy01','lancer','massey-max','volvo','cx3','corolla',
    'toggi','motorbike','lundi']
  const median=(v:number[])=>v.sort((a,b)=>a-b)[Math.floor(v.length/2)]
  const gaps=(times:number[],from:number)=>{
    const t=[from,...times.filter(v=>v>=from),arenaDuration]
    return t.slice(1).map((v,i)=>v-t[i])
  }
  let longest=0, worstGap=0, worstLate=0, loops=0, stunts=0
  const driven=new Set<string>()
  for(let seed=0;seed<100;seed++) {
    const roster=Array.from({length:6},(_,s)=>choices[(seed*5+s*(1+seed%5))%choices.length])
    const game=town(roster,seed)
    const anchors=game.field.map(d=>({x:d.x,z:d.z,t:0,impact:0}))
    const scored=game.field.map(()=>[] as number[]), last=game.field.map(d=>d.score)
    while(!game.done) {
      game.advance(1/arenaRate,[])
      for(const d of game.field) {
        if(d.score!==last[d.slot]) { scored[d.slot].push(game.time); last[d.slot]=d.score }
        // No car leaves the octagon.
        for(let n=0;n<8;n++) if(d.x*nx[n]+d.z*nz[n]>townPlan.apothem-d.radius+1e-6) outside++
        // Which set-pieces the bots drive on: all of them, and nobody sticks there either.
        const ground=game.town!.world.ground(d.x,d.z), pad=game.town!.world.pad(d.x,d.z)
        if(ground.surface && !d.air) driven.add(ground.surface)
        if(pad) driven.add(pad.id)
        const a=anchors[d.slot], bumped=d.impact>a.impact+.02
        a.impact=d.impact
        if(bumped || Math.hypot(d.x-a.x,d.z-a.z)>2) { a.x=d.x; a.z=d.z; a.t=game.time }
        longest=Math.max(longest,game.time-a.t)
      }
    }
    loops+=game.field.reduce((sum,d)=>sum+d.loops,0)
    stunts+=game.field.reduce((sum,d)=>sum+d.loops+d.jumps,0)
    for(const times of scored) {
      worstGap=Math.max(worstGap,median(gaps(times,0)))
      worstLate=Math.max(worstLate,median(gaps(times,arenaDuration-30)))
    }
  }
  assert.equal(outside,0)
  assert.deepEqual([...townPlan.surfaces,...townPlan.pads].map(s=>s.id).filter(id=>!driven.has(id)),[],'set-pieces no bot drove on')
  assert.ok(loops>0,'no bot rode the loop')
  // Bots take the jump and the loop on purpose: one or more a round each.
  assert.ok(stunts>=6*100,'bots flew '+(stunts/600).toFixed(2)+' big jumps and loops a round')
  assert.ok(longest<=3,'a bot stayed within 2 m for '+longest.toFixed(2)+' s')
  assert.ok(worstGap<=6 && worstLate<=6,'median gaps '+worstGap.toFixed(2)+' and '+worstLate.toFixed(2)+' s')
})

test('a town round is deterministic and scores each unit once per generation (G2)',()=>{
  const a=town(['rover'],7), b=town(['rover'],7)
  const t=a.town!, breaks:BreakEvent[]=[]
  let cursor=1
  for(let i=0;i<40*60;i++) {
    a.advance(1/60,[gas]); b.advance(1/60,[gas])
    // Read the ring as the presentation does, every frame.
    for(const e of t.breakables.events.since(cursor)) if(e.kind==='break') breaks.push(e)
    cursor=t.breakables.events.head
  }
  assert.deepEqual(a.field.map(d=>[d.score,d.units,d.towers,d.y]),b.field.map(d=>[d.score,d.units,d.towers,d.y]))
  const credited=a.field.reduce((sum,d)=>sum+d.units,0)
  assert.ok(credited>0 && credited<=breaks.length)
  for(const d of a.field) assert.equal(d.score%50,0)
  // The ledger refuses a second claim on the same unit and generation.
  const first=breaks[0]
  assert.equal(t.ledger.claim(first),false)
})

test('blast, shot and launch break yellow only, stop at solids and hand control back (K9 entry points)',()=>{
  const game=town()
  const t=game.town!, b=t.breakables
  const [me,rival]=game.field
  // Blast the keep: every unit in the radius breaks and scores for its owner.
  const keep=b.sites.findIndex(s=>s.id==='castle-keep')
  const before=me.score
  const broken=game.blast(0,0,2.5,0)
  assert.equal(broken,b.members[keep].length)
  assert.ok(b.members[keep].every(u=>!b.standing(u)))
  assert.equal(me.score-before,broken*unitPoints+towerPoints)
  // Solids are never in the breakables: the world is unchanged.
  assert.equal(t.world.solids.length,townPlan.solids.filter(s=>s.kind!=='tyreWall').length)
  // A shot from behind a painted wall never reaches the crates beyond it.
  const wall=townPlan.solids.find(s=>s.id==='north-wall')!.shape
  assert.equal(game.shot(wall.x,wall.z+3,0,-1,0),-1)
  const open=game.shot(0,-21,0,1,0)
  assert.ok(open>=0 && !b.standing(open))
  // A launch throws a car and gives control back well within 1.5 s (A8).
  Object.assign(rival,{x:0,z:15,vx:0,vz:0})
  assert.ok(game.launch(1,1,0,30,0))
  assert.ok(rival.vx>20 && rival.shoveUntil-game.time<=1.5)
  assert.equal(game.launch(1,1,0,NaN,0),false)
})

test('walls and solids bounce a car and report the hit; a slow touch never drives through a crate',()=>{
  const game=town()
  const t=game.town!
  const me=game.field[0]
  // Beside the loop, which runs along the middle of the north flat.
  Object.assign(me,{x:13,z:-36,yaw:0,vx:0,vz:-14})
  for(let i=0;i<30;i++) game.advance(1/arenaRate,[idle])
  assert.ok(me.vz>0,'bounced off the north wall')
  assert.ok(t.hits.some(h=>h.solid==='wall-6' && h.slot===0 && h.speed>10))
  // Creep into a castle tower at walking pace: it wobbles and pushes back.
  const unit=t.units.findIndex(u=>u.site===1)
  const u=t.units[unit]
  const standing=t.breakables.standingCount
  Object.assign(me,{x:u.x,z:u.z+u.d/2+me.radius+.05,yaw:0,vx:0,vz:-.5})
  for(let i=0;i<60;i++) { me.vz=-.5; game.advance(1/arenaRate,[idle]) }
  assert.equal(t.breakables.standingCount,standing)
  assert.ok(me.z>u.z+u.d/2+me.radius-.02)
})
