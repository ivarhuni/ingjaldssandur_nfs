import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { StarLift } from '../src/star-lift'
import { StarLiftArt } from '../src/star-lift-art'
import { racingTracks } from '../src/tracks'

const track=racingTracks.find(t=>t.id==='alfadalur')!

function ride() {
  const scene=new T.Scene(),art=new StarLiftArt(scene,track),lift=new StarLift(track.length)
  const camera=new T.PerspectiveCamera(60,16/9,.32,6500)
  function draw(at:number,motion=true) {
    const {position,forward}=track.at(at)
    camera.position.copy(position)
    camera.position.y+=3
    camera.lookAt(position.add(forward))
    camera.updateMatrixWorld()
    lift.at=at
    art.update(camera,at+track.length*lift.lap,lift,motion)
    scene.updateMatrixWorld()
  }
  const part=(name:string)=>art.root.getObjectByName(name) as T.Mesh
  return {scene,art,lift,camera,draw,part}
}

test('one visitor rides at the same rear corner across camera lenses and laps',()=>{
  const {art,lift,camera,draw,part}=ride()
  const visitor=part('Silver visitor')
  draw(2120)
  assert.ok(art.root.visible && visitor.visible)
  const start=track.at(2230)
  start.position.addScaledVector(start.right,2)
  start.position.y+=13
  assert.ok(visitor.position.distanceTo(start.position)<1e-8)
  lift.carrying=true
  for(const [lap,fov] of [48,63,82].entries()) {
    lift.lap=lap
    camera.fov=fov
    camera.updateProjectionMatrix()
    draw(2250)
    const centre=visitor.position.clone().project(camera)
    assert.ok(Math.abs(centre.x-.24)<1e-8 && Math.abs(centre.y+.14)<.014)
    assert.ok(!part('Star pendant outline').visible)
    draw(2300)
    assert.ok(part('Star pendant outline').visible && part('Comet pendant outline').visible)
    const paused=visitor.matrixWorld.clone()
    draw(2300)
    assert.ok(paused.equals(visitor.matrixWorld))
  }
})

test('a shallow split keeps the folded passenger beside each car without moving its pickup',()=>{
  const {draw,lift,camera,part}=ride()
  const rider=part('Silver visitor')
  draw(2140)
  const pickup=rider.position.clone()
  for(const height of [195,270]) {
    camera.aspect=(height===195 ? 720 : 960)/height
    camera.updateProjectionMatrix()
    lift.carrying=false
    draw(2140)
    assert.ok(rider.position.distanceTo(pickup)<1e-8)
    lift.carrying=true
    draw(2275,false)
    const centre=rider.position.clone().project(camera)
    const offset=centre.x*camera.aspect*height/2
    const radius=rider.scale.x*camera.projectionMatrix.elements[5]*height/(2*2.8)
    assert.ok(offset>.32*height && offset<.37*height)
    assert.ok(centre.y<-.28 && centre.y>-.30)
    assert.ok(radius>=12 && radius<.13*height)
  }
})

test('a held request leans in anticipation, then only real progress unfurls the streamers',()=>{
  const {draw,lift,part}=ride()
  lift.carrying=true
  const rider=part('Silver visitor'),tail=part('Comet streamers')
  draw(2300)
  const size=rider.scale.x
  lift.pending=true
  draw(2300)
  assert.ok(rider.scale.x>size)
  assert.equal(tail.visible,false)
  lift.pending=false
  lift.fill=.5
  draw(2300)
  assert.equal(tail.visible,true)
  const length=tail.scale.x
  lift.fill=1
  draw(2300)
  assert.ok(tail.scale.x>=length*2)
  lift.cancel()
  draw(2300)
  assert.ok(!rider.visible && !tail.visible)
})

test('one tick short, the streamers fold away before mid-flight while a full comet keeps them',()=>{
  for(const held of [23,24]) {
    const {lift,draw,part}=ride()
    lift.step(2179.75,2180,1/120,false,false,false)
    for(let i=0;i<24;i++) {
      const start=2344+i*.25
      lift.step(start,start+.25,1/120,i<held,i<held,false)
    }
    assert.equal(lift.delivered,held===23?1:2)
    const tail=part('Comet streamers'),star=part('Silver visitor')
    draw(2350)
    assert.ok(tail.visible)
    draw(2353)
    assert.ok(tail.visible)
    const spread=tail.scale.y/star.scale.y
    if(held===23) assert.ok(spread>0 && spread<1)
    else assert.equal(spread,1)
    for(const at of [2355,2358,2360]) {
      draw(at)
      assert.ok(star.visible)
      assert.equal(tail.visible,held===24)
    }
  }
})

test('a smooth return reaches the matching pendant, with a still reply in reduced motion',()=>{
  for(const choice of [1,2] as const) for(const motion of [true,false]) {
    const {lift,draw,part}=ride()
    const pendant=part(choice===1?'Star pendant':'Comet pendant')
    lift.delivered=choice
    lift.mask=choice
    lift.fill=choice===2?1:0
    draw(2351,motion)
    assert.equal(part('Silver visitor').visible,motion)
    assert.equal(pendant.visible,!motion)
    draw(2364,motion)
    assert.equal(part('Silver visitor').visible,false)
    assert.equal(pendant.visible,true)
    assert.equal(part('Delivery glints').visible,motion)
    draw(2375,motion)
    assert.equal(part('Delivery glints').visible,false)
    lift.mask=3
    draw(2375,motion)
    assert.ok(part('Star pendant').visible && part('Comet pendant').visible)
  }
})

test('the star lift reuses one material and draws nothing beyond its bend or during replay',()=>{
  const {art,lift,camera,draw,scene}=ride()
  const paint=new Set()
  lift.carrying=true
  lift.fill=1
  for(const at of [2050,2150,2200,2300,2450]) {
    draw(at)
    let calls=0,triangles=0
    art.root.traverseVisible(piece=>{
      if(!(piece instanceof T.Mesh))return
      paint.add(piece.material)
      calls++
      triangles+=piece.geometry.attributes.position.count/3
    })
    assert.ok(calls<=4 && triangles<256)
    assert.equal(calls===0,at===2050 || at===2450)
  }
  assert.equal(paint.size,1)
  draw(2300)
  art.update(camera,2300,undefined,true)
  assert.equal(art.root.visible,false)
  art.dispose()
  assert.equal(scene.children.length,0)
})
