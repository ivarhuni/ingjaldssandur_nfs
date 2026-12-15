import assert from 'node:assert/strict'
import test from 'node:test'
import { ClampToEdgeWrapping, LinearFilter, RGFormat } from 'three'
import { coastRidge } from '../src/coast-ridge'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const saebol = tracks.find(t=>t.id==='saebol')!
const land = terrainFor(saebol)

test('sea horizons follow the visible east and west ridges as the water sample moves',()=>{
  const {coastOrigin,coastMap} = coastRidge(land)
  const {data,width,height} = coastMap.value.image
  assert.ok(data instanceof Uint8Array)
  // Compare exact probe locations with an independent dense walk over
  // the rendered triangle surface. 0 degrees is east and 90 is inland.
  const gaps:number[] = []
  for (const column of [-7,-3,0,3,5]) {
    const x = coastOrigin.value + column*84
    for(const layer of [0,1,2,3,4]) {
      const z = land.shoreline(x) - layer*(layer+1)*19
      const flank:number[] = []
      for(const angle of [0,45,90,135,180]) {
        const phi = angle*Math.PI/180
        const bearing = (width-1)*(angle+45)/270
        const row = (height-1)/2 + column
        const index = 2*(bearing + width*(row + height*layer))
        const sine = data[index]/255
        if (angle===0||angle===180) flank.push(sine)
        let peak = 0
        for(let r=140;r<5600;r+=12) {
          const east=x+r*Math.cos(phi), south=z+r*Math.sin(phi)
          if(Math.abs(east)>=3584||south<=-3584||south>=6208)break
          const h=land.height(east,south)
          if(h>6)peak=Math.max(peak,h/r)
        }
        const actual=peak/Math.sqrt(1+peak*peak)
        gaps.push(Math.abs(actual-sine))
      }
      if(layer===0 && column===-7)assert.ok(flank[1]>.3 && flank[0]<.2)
      if(layer===0 && column===5)assert.ok(flank[0]>.2 && flank[1]<.2)
      if(layer===4 && column===0)assert.equal(flank[0],0)
    }
  }
  gaps.sort((a,b)=>a-b)
  assert.ok(gaps[Math.floor(gaps.length*.95)]<.023)
  coastMap.value.dispose()
})

test('each scene owns its small trilinear sampler while the strand survey survives disposal',()=>{
  const first=coastRidge(land)
  const map=first.coastMap.value
  assert.equal(map.format,RGFormat)
  assert.equal(map.minFilter,LinearFilter)
  assert.equal(map.magFilter,LinearFilter)
  assert.deepEqual([map.wrapS,map.wrapT,map.wrapR],Array(3).fill(ClampToEdgeWrapping))
  assert.equal(map.generateMipmaps,false)
  const {data,width,height,depth}=map.image
  assert.ok(data instanceof Uint8Array && data.byteLength<65536)
  // The open-sea sector preceding the eastern headland has no land
  // reflected along the central, sandy part of the coast.
  for(let k=0;k<depth;k++)for(let j=5;j<height-5;j++) {
    assert.equal(data[2*width*(j+height*k)],0)
  }
  let disposed=false
  map.addEventListener('dispose',()=>{disposed=true})
  map.dispose()
  assert.ok(disposed)
  const track=tracks.find(t=>t.id==='saebol-1')!
  const next=coastRidge({track,shoreline:()=>assert.fail('resampled an existing survey')})
  assert.notEqual(map,next.coastMap.value)
  assert.notEqual(map.source,next.coastMap.value.source)
  assert.notEqual(data,next.coastMap.value.image.data)
  assert.deepEqual(data,next.coastMap.value.image.data)
  const toLongitude=(origin:number,lon:number)=>lon+origin/45400
  assert.equal(toLongitude(next.coastOrigin.value,track.lon),toLongitude(first.coastOrigin.value,saebol.lon))
  next.coastMap.value.dispose()
})
