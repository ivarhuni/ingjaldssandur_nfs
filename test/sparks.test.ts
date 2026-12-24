import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { BlastFilm } from '../src/blast-film'
import { SmokeBalls } from '../src/smoke-balls'
import { Sparks } from '../src/sparks'

test('a pool of sparks never grows, uploads what is new, and sleeps when the last one is out', () => {
  const seconds = {value:0}, sparks = new Sparks(64,'Test','tyre sparks',seconds), {geometry} = sparks.mesh
  const throwOne = () => sparks.add(0,.04,0,seconds.value,0,0,-9,.5,.005,3,.04,1,1,.6,.2,.8)
  assert.equal(sparks.mesh.visible,false)
  for (let i=0; i<10; i++) throwOne()
  sparks.flush()
  assert.ok(sparks.mesh.visible)
  assert.equal(geometry.instanceCount,10)
  const {data} = geometry.getAttribute('birth') as T.InterleavedBufferAttribute
  assert.deepEqual(data.updateRanges,[{start:0,count:160}])
  for (let i=0; i<200; i++) throwOne()
  sparks.flush()
  assert.equal(geometry.instanceCount,64)
  assert.equal(data.array.length,64*16)
  seconds.value = .49
  sparks.flush()
  assert.ok(sparks.mesh.visible)
  seconds.value = .51
  sparks.flush()
  assert.ok(!sparks.mesh.visible)
  assert.equal(geometry.instanceCount,0)
  // Behind the loading screen one that nobody sees links the program.
  sparks.flush(true)
  assert.deepEqual([sparks.mesh.visible,geometry.instanceCount],[true,1])
  sparks.reset()
  assert.equal(sparks.mesh.visible,false)
  assert.ok(data.array.every(v => v===0))
})

test('balls of smoke are laid from far to near for the lens that sees them', () => {
  const balls = new SmokeBalls(8,'Test','blast smoke'), eye = new T.Vector3(0,0,10)
  const spots = () => { const {spot} = balls.mesh.geometry.attributes; return Array.from({length:balls.mesh.geometry.instanceCount},(_,i) => spot.getZ(i)) }
  balls.begin()
  for (const z of [3,-40,0,-7]) balls.puff(0,0,z,1,3,0,.5,0xffffff)
  balls.end(eye)
  assert.deepEqual(spots(),[-40,-7,0,3])
  balls.end(new T.Vector3(0,0,-60))
  assert.deepEqual(spots(),[3,0,-7,-40])
  // What nobody could see is not even listed, and the pool has an end.
  balls.begin()
  assert.equal(balls.puff(0,0,0,1,0,0,.001,0xffffff),false)
  assert.equal(balls.fire(0,0,0,1,1.2,0,0x222222),false)
  for (let i=0; i<20; i++) balls.fire(0,0,-i,1,.3,0,0x222222)
  balls.end(eye)
  assert.equal(balls.count,8)
  assert.equal(balls.mesh.geometry.instanceCount,8)
  balls.begin()
  balls.end(eye)
  assert.equal(balls.mesh.visible,false)
})

test('an explosion burns out into smoke, throws its sparks once, clears away and repeats after a rewind', () => {
  const film = new BlastFilm(), eye = new T.Vector3(0,3,12)
  const blast = (size:'S'|'M'|'L', quiet=false) => ({size,x:1,y:2,z:-5,radius:size==='S' ? 1.2 : size==='M' ? 4 : 6,quiet,surface:0,color:0xffffff,nx:0,ny:1,nz:0,seed:77,heat:0,start:10,thrown:false})
  const frame = (b:ReturnType<typeof blast>, age:number) => {
    film.begin(10+age)
    if (age<2.8) film.draw(b,age)
    film.end(eye)
    const {spot,look} = film.balls.mesh.geometry.attributes, n = film.balls.count
    const all = Array.from({length:n},(_,i) => ({y:spot.getY(i),size:spot.getW(i),picture:look.getX(i)}))
    return {fires:all.filter(b => b.picture<100),dust:all.filter(b => b.picture>=100),sparks:film.sparks.mesh.geometry.instanceCount}
  }
  const boom = blast('L'), first = frame(boom,.06), later = frame(boom,1.2)
  assert.ok(first.fires.length>=1 && first.dust.length>=10 && first.sparks>=200)
  assert.equal(later.sparks,first.sparks,'sparks are thrown once')
  assert.ok(Math.max(...later.fires.map(b => b.picture))>Math.max(...first.fires.map(b => b.picture)),'it has burned on')
  assert.ok(Math.max(...later.fires.map(b => b.y))>Math.max(...first.fires.map(b => b.y)),'it has risen')
  assert.ok(first.fires.every(b => b.size>0 && b.size<12))
  assert.ok(film.live)
  frame(boom,2.79)
  frame(boom,6)
  assert.equal(film.live,false)
  // The smaller it is, the less there is of it. A quiet one is dust alone.
  assert.ok(frame(blast('S'),.06).sparks<frame(blast('M'),.06).sparks)
  film.reset()
  assert.equal(frame(blast('M',true),.1).fires.length,0)
  film.reset()
  // An earlier clock is another race.
  const again = frame(blast('L'),.06)
  assert.equal(again.sparks,first.sparks)
  film.reset()
  assert.equal(film.live,false)
})
