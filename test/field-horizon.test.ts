import test from 'node:test'
import assert from 'node:assert/strict'
import { airstripFrame } from '../src/airstrip'
import { arenaRadius } from '../src/arena-sim'
import { driftLine } from '../src/drift-line'
import { driftVenues } from '../src/drift-run'
import { elevation } from '../src/elevation'
import { fieldHorizon, type FieldHorizon } from '../src/field-horizon'
import { road624 } from '../src/road-624'
import type { Track } from '../src/types'
import { bearings, skylineAt } from '../src/valley-reflections'

// Read the centre of each bearing using the shader's linear vertical filter.
function sample(field:FieldHorizon,x:number,z:number) {
  const height=field.rows.length/bearings
  const row=field.station(x,z)*height-.5
  assert.ok(row>=0 && row<height-1)
  const i=Math.floor(row), f=row-i
  return Array.from({length:bearings},(_,j)=>
    field.rows[i*bearings+j]*(1-f)+field.rows[(i+1)*bearings+j]*f)
}

function compare(field:FieldHorizon,track:Track,{x,z}:{x:number,z:number}) {
  const exact=new Uint8Array(bearings)
  const y=elevation(track.lat-z/111500,track.lon+x/45400)
  skylineAt(track,x,y,z,exact,0)
  const values=sample(field,x,z)
  const errors=values.map((v,i)=>Math.abs(v-exact[i]))
  const mean=errors.reduce((a,b)=>a+b)/bearings
  const peak=Math.max(...errors)
  assert.ok(mean<1.5 && peak<10,`${track.id} at ${x}, ${z} · mean ${mean}, peak ${peak}`)
}

test('the local ridge follows both drift lines and the raised arena in airstrip coordinates',()=>{
  for(const venue of driftVenues) {
    const line=driftLine(venue), field=fieldHorizon(venue.track)
    for(let i=0;i<=10;i++) {
      compare(field,venue.track,line.at(venue.length*i/10,i%2 ? 5 : -5))
    }
    if(venue.track.id==='airport') {
      const center=airstripFrame(venue.track).at(274)
      compare(field,venue.track,center)
      for(let i=0;i<8;i++) compare(field,venue.track,{
        x:center.x+arenaRadius*Math.cos(i*Math.PI/4),
        z:center.z+arenaRadius*Math.sin(i*Math.PI/4),
      })
    }
  }
})

test('free roam samples positions across the valley directly, including recovery jumps away from the road',()=>{
  const field=fieldHorizon({...road624,at:()=>{ throw new Error('centreline sampled') }})
  const home={x:8,z:2}
  const start=sample(field,home.x,home.z)
  for(const [x,z] of [[8,2],[60,714],[-699,-769],[-712,-1020],[-790,-2200]]) compare(field,road624,{x,z})
  compare(field,road624,road624.at(2200).position)
  assert.deepEqual(sample(field,home.x,home.z),start)
})

test('moving inside a cell reuses one texture and shared edges stay continuous in either direction',()=>{
  const field=fieldHorizon(road624)
  const storage=field.rows
  assert.equal(field.version,0)
  assert.equal(storage.length%bearings,0)
  assert.ok(storage.byteLength<20*1024)
  field.station(-719,-1119)
  assert.equal(field.version,1)
  const first=storage.slice()
  for(let i=0;i<=380;i++) field.station(-719+.1*i,-1119+.1*i)
  assert.equal(field.version,1)
  assert.deepEqual(storage,first)
  for(const [x,z,dx,dz] of [[-680,-1107,1,0],[-694,-1080,0,1],[0,0,1,1]]) {
    const a=sample(field,x-dx*1e-6,z-dz*1e-6)
    const v:number=field.version
    const b=sample(field,x+dx*1e-6,z+dz*1e-6)
    assert.equal(field.version,v+1)
    assert.ok(a.every((value,i)=>Math.abs(value-b[i])<1e-4))
    assert.deepEqual(sample(field,x-dx*1e-6,z-dz*1e-6),a)
    assert.equal(field.version,v+2)
    assert.equal(field.rows,storage)
  }
})
