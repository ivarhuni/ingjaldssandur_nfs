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
import { ValleyRoute } from '../src/valley-sites'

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
// leaving out WebGL and the document. Hold the pedal for one second from
// Brekka towards the shepherd and coast to a stop beside the quad station.
function stopAtQuadStation() {
  let rides:RoamRides|undefined
  const ctx={root:new Group(),track:road624,car:mazda,ground:drivingSurface(road624),
    tune:makeTune,driverHero:()=>'aron',prepareVehicle:()=>{},chime:()=>{}} as unknown as FieldContext
  const arrivals:string[]=[]
  const drive=new ValleyDrive(ctx,'shepherd',undefined,[],id=>arrivals.push(id),()=>'Enter',{
    roam:roamCtx=>{
      const own=rides=new RoamRides(roamCtx)
      return {run:own.run,update:(dt:number,input:Drive)=>own.update(dt,input),dispose(){}}
    },
    stops:()=>()=>{},
    panel:()=>({update(){},dispose(){}}),
  })
  for(let i=0;i<60;i++)drive.update(1/60,{...idle,throttle:1})
  for(let i=0;i<3000 && Math.abs(rides!.run.speed)>2;i++)drive.update(1/60,idle)
  const station=rideStations[0]
  assert.ok(Math.hypot(rides!.run.x-station.x,rides!.run.z-station.z)<=12)
  assert.equal(rides!.offer,'quad')
  assert.equal(drive.route.nearby,undefined)
  return {rides:rides!,drive,arrivals}
}

test('Item on the drive to a destination never swaps the family car for the quad',()=>{
  const {rides,drive,arrivals}=stopAtQuadStation()
  const first=drive.route.target
  for(let press=0;press<3;press++) {
    drive.update(1/60,{...idle,item:true})
    drive.update(1/60,idle)
    assert.equal(rides.ride,'car')
  }
  assert.notEqual(drive.route.target,first)
  assert.deepEqual(arrivals,[])
})

test('the destination filter only clears Item and keeps every other control',()=>{
  const input={...idle,throttle:.4,steer:-1,item:true}
  assert.deepEqual(destinationInput(input),{...input,item:false})
  assert.equal(input.item,true)
  assert.equal(destinationInput(idle),idle)
})
