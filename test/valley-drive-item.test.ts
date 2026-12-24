import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import { Group } from 'three'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { RoamRides, rideStations } from '../src/roam-rides'
import type { Drive } from '../src/types'
import type { AtlasId } from '../src/story-atlas'

// The drive imports stylesheets through Vite. Load its input rule in Node.
registerHooks({
  resolve:(specifier,context,next)=>specifier.endsWith('.css') ?
    {url:new URL(specifier,context.parentURL).href,shortCircuit:true} : next(specifier,context),
  load:(url,context,next)=>url.endsWith('.css') ? {format:'module',source:'',shortCircuit:true} : next(url,context),
})
const {ValleyDrive,destinationInput}=await import('../src/valley-drive')

const idle:Drive={throttle:0,brake:0,steer:0,handbrake:false,boost:false,clutch:0,
  shiftUp:false,shiftDown:false,reset:false,item:false}
const mazda=cars.find(c=>c.id==='cx30')!

// The real drive with its scene and HUD swapped for the free-roam rides,
// leaving out WebGL and the document.
function begin(to:AtlasId,from?:AtlasId) {
  let rides:RoamRides|undefined
  const ctx={root:new Group(),track:road624,car:mazda,ground:drivingSurface(road624),
    tune:makeTune,driverHero:()=>'aron',prepareVehicle:()=>{},chime:()=>{}} as unknown as FieldContext
  const arrivals:string[]=[]
  const drive=new ValleyDrive(ctx,to,from,[],id=>arrivals.push(id),{
    roam:roamCtx=>{
      const own=rides=new RoamRides(roamCtx)
      return {run:own.run,update:(dt:number,input:Drive)=>own.update(dt,input),dispose(){}}
    },
    stops:()=>()=>{},
    panel:()=>({update(){},dispose(){}}),
  })
  return {drive,arrivals,rides:rides!,run:()=>rides!.run}
}
// Where the shepherd's way begins stands the quad station: a car at rest beside it.
function stopAtQuadStation() {
  const {drive,arrivals,rides}=begin('shepherd')
  const station=rideStations[0]
  rides!.run.x=station.x+5;rides!.run.z=station.z
  drive.update(1/60,idle)
  assert.equal(rides!.offer,'quad')
  assert.equal(drive.route.nearby,undefined)
  return {rides:rides!,drive,arrivals}
}

test('Item on the drive to a destination never swaps the family car for the quad, and the goal stays',()=>{
  const {rides,drive,arrivals}=stopAtQuadStation()
  const first=drive.route.target
  for(let press=0;press<3;press++) {
    drive.update(1/60,{...idle,item:true})
    drive.update(1/60,idle)
    assert.equal(rides.ride,'car')
  }
  assert.equal(drive.route.target,first)
  assert.deepEqual(arrivals,[])
})

test('whoever only holds the throttle is in the visit, once, without another key; whoever touches nothing gets there too',()=>{
  for(const input of [{...idle,throttle:1},idle]) {
    const {drive,arrivals,run}=begin('bakery',input===idle?'six':undefined)
    let t=0
    for(;t<200&&!arrivals.length;t+=1/30) {
      drive.update(1/30,input)
      assert.ok(run().speed<=(input===idle?12:33.5),String(run().speed))
    }
    for(let i=0;i<120;i++)drive.update(1/30,input)
    assert.deepEqual(arrivals,['bakery'],'after '+t)
  }
})

test('the destination filter only clears Item and keeps every other control',()=>{
  const input={...idle,throttle:.4,steer:-1,item:true}
  assert.deepEqual(destinationInput(input),{...input,item:false})
  assert.equal(input.item,true)
  assert.equal(destinationInput(idle),idle)
})
