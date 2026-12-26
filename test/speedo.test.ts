import assert from 'node:assert/strict'
import test from 'node:test'
import { cars, isTractor } from '../src/cars'
import { formIds, formOf } from '../src/sea-craft-forms'
import { dialOf, SpeedoWorks } from '../src/speedo'
import { speedoAngle, speedoFaces } from '../src/speedo-faces'
import { GlassSea } from '../src/speedo-live'
import { storyBook } from '../src/story-book'

const run=(works:SpeedoWorks,speed:number,seconds:number)=>{for(let i=0;i<seconds*60;i++)works.step(1/60,{speed})}

test('the needle finds the speed, and swings on its way there',()=>{
  const works=new SpeedoWorks('tractor')
  let most=0
  for(let i=0;i<360;i++) {works.step(1/60,{speed:7});most=Math.max(most,works.needle)}
  const share=7*3.6/speedoFaces.tractor.top
  assert.ok(Math.abs(works.needle-share)<.005,'it rests at '+share)
  assert.ok(most>share*1.12,'an old spring goes past first, '+most)
  assert.ok(Math.abs(works.shown-25.2)<.01)
  assert.ok(speedoAngle(0)===-speedoAngle(1))
})

test('it trembles against the end of the scale and not in the middle of it',()=>{
  const amplitude=(speed:number)=>{
    const works=new SpeedoWorks('car')
    run(works,speed,3)
    let most=0
    for(let i=0;i<120;i++) {works.step(1/60,{speed});most=Math.max(most,Math.abs(works.tremble))}
    return most
  }
  assert.ok(amplitude(speedoFaces.car.top/3.6)>4*amplitude(20))
})

test('the water runs to the outside of a bend and comes to rest again',()=>{
  const sea=new GlassSea()
  for(let i=0;i<60;i++)sea.step(1/60,.8,0)
  assert.ok(sea.at(-.9)>sea.at(.9)+.05,'a bend to the right heaps it up on the left')
  for(let i=0;i<900;i++)sea.step(1/60,0,0)
  assert.ok(Math.abs(sea.at(-.9)-sea.at(.9))<.01)
  sea.splash(1)
  sea.step(1/60,0,0)
  assert.ok(sea.height.every(h=>Math.abs(h)<=.22))
})

test('every car and every borrowed ride has a face of its own kind',()=>{
  for(const car of cars)assert.ok(speedoFaces[dialOf(car)])
  const bike=cars.find(car=>car.id==='motorbike')!
  assert.deepEqual([dialOf(bike),dialOf({...bike,voice:'quad'}),dialOf({...bike,voice:'sled'}),dialOf(cars.find(car=>car.id==='massey')!)],
    ['bike','quad','sled','tractor'])
  // Every one of the family's tractors, not only the oldest: bales are rolled and wrapped with the others.
  assert.deepEqual(cars.filter(car=>dialOf(car)==='tractor').map(car=>car.id),cars.filter(isTractor).map(car=>car.id))
  for(const {id,car} of storyBook)if(['mow','rake','bale','wrap','feed'].includes(id))assert.equal(dialOf({id:car}),'tractor',id)
})

test('no boat runs off the end of its dial',()=>{
  for(const id of formIds) {
    const knots=formOf(id,0,0).tune.top*1.94384
    assert.ok(knots<.8*speedoFaces.boat.top,id+' goes '+knots.toFixed(0)+' knots')
  }
})
