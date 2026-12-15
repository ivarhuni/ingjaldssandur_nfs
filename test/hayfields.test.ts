import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { airstrip, airstripFrame } from '../src/airstrip'
import { fieldTexture } from '../src/airfield-fields'
import { parcels } from '../src/farm-parcels'
import { plots } from '../src/hay-plots'
import { hayTexture, prepareHay } from '../src/hayfields'
import { ain } from '../src/terrain-hydrography'
import { turfTexture } from '../src/turf'

test('menu slices can hand off to an immediate race without exposing a partial valley',()=>{
  assert.equal(prepareHay(0),false)
  for(let i=0;i<3;i++)assert.equal(prepareHay(0),false)
  const a=hayTexture()
  assert.ok(prepareHay(0))
  const b=hayTexture()
  assert.notEqual(a.source,b.source)
  assert.equal(a.image.data,b.image.data)
  assert.equal(a.image.data.length,4*1024*1024)
  a.dispose()
  assert.equal(b.image.data,hayTexture().image.data)
  for(const map of [b,fieldTexture(),turfTexture()]) {
    assert.ok(map.generateMipmaps)
    assert.equal(map.minFilter,T.LinearMipmapLinearFilter)
    assert.equal(map.colorSpace,T.NoColorSpace)
  }
  assert.equal(fieldTexture().image.data.byteLength,512*1536)
})

// Independent point-in-polygon and segment projection. Check the final
// print against the source rings, including their concave corners and gaps.
test('all 46 hayfields fit the atlas and retain their heading, margin distance and cut',()=>{
  const {data,width,height}=hayTexture().image
  assert.equal(new Set(plots.map(p=>p[0])).size,46)
  const seen=new Set<string>()
  for(const [name,axis,warmth,cut,points] of plots) {
    assert.ok(axis[0] || axis[1])
    assert.ok(cut>0 && cut<=1 && warmth>0 && warmth<=1,name)
    for(const [x,z] of points) {
      const u=(x-.32*z+384)*.5, v=(z+160)*.5
      assert.ok(u>=4 && u<width-4 && v>=4 && v<height-4,name)
    }
  }
  for(let row=1;row<height;row+=11)for(let col=0;col<width;col+=9) {
    const z=row*2-159, x=col*2+.32*z-383
    let expected=0, heading=0, tone=0, strength=0, owner=''
    for(const [name,[dx,dz],warmth,cut,ring] of plots) {
      let inside=false,d=Infinity
      for(let i=0;i<ring.length;i++) {
        const [a,b]=ring[i], [u,v]=ring[(i+1)%ring.length]
        if((a>x)!==(u>x) && z<b+(v-b)*(x-a)/(u-a)) inside=!inside
        const t=T.MathUtils.clamp(((x-a)*(u-a)+(z-b)*(v-b))/((u-a)**2+(v-b)**2),0,1)
        d=Math.min(d,(x-a-t*(u-a))**2+(z-b-t*(v-b))**2)
      }
      if(inside) {
        assert.equal(owner,'',name+' overlaps '+owner)
        owner=name
        seen.add(name)
      }
      const r=Math.min(255,Math.round(50+(inside?10:-10)*Math.sqrt(d)))
      if(r<=expected)continue
      expected=r
      heading=Math.round((Math.atan2(dz,dx)/Math.PI+.5)*127)
      tone=Math.round(warmth*255)
      strength=Math.round(cut*255)
    }
    const j=4*(row*width+col)
    assert.deepEqual([data[j],data[j+1],data[j+2],data[j+3]],[expected,heading,tone,strength])
  }
  assert.equal(seen.size,plots.length)
})

test('the print leaves the runway, building pins and the full centreline of Áin untouched',()=>{
  const {width,height,data}=hayTexture().image
  const origin={lat:66.0572,lon:-23.7049}
  const frame=airstripFrame(origin)
  function clear(x:number,z:number) {
    const i=Math.floor((x-.32*z+384)/2), j=Math.floor((z+160)/2)
    if(i>=0 && j>=0 && i<width && j<height)assert.equal(data[4*(j*width+i)],0)
  }
  for(let d=0;d<=airstrip.length;d++)for(let u=-14;u<=14;u++) {
    const q=frame.at(d,u)
    clear(q.x,q.z)
  }
  for(const [,lat,lon] of parcels)clear((lon-origin.lon)*45400,(origin.lat-lat)*111500)
  for(let i=1;i<ain.length;i++) {
    const [a,b]=ain[i-1], [c,d]=ain[i]
    const length=Math.ceil(Math.hypot((c-a)*45400,(d-b)*111500))
    for(let j=0;j<=length;j++)clear((a+(c-a)*j/length-origin.lon)*45400,(origin.lat-b-(d-b)*j/length)*111500)
  }
})

test('bent stems filter to a neutral average with some dry straw and shaded roots',()=>{
  const map=turfTexture()
  const {data}=map.image
  assert.equal(data.byteLength,131072)
  assert.equal(map.anisotropy,2)
  assert.equal(map.wrapS,T.RepeatWrapping)
  assert.equal(map.wrapT,T.RepeatWrapping)
  let shade=0,tips=0,light=0
  for(let i=0;i<data.length;i+=2) {
    if(data[i]<60)shade++
    if(data[i+1]>140)tips++
    light+=data[i]
  }
  assert.ok(shade>2400 && tips>500)
  assert.ok(Math.abs(light/65536/255-.387)<.003)
})
