import assert from 'node:assert/strict'
import test from 'node:test'
import { Box3, InstancedMesh, Matrix4, Mesh, ShaderMaterial, Vector3, type Object3D } from 'three'
import { neon, neonPlaces, NeonBook, type NeonPlace } from '../src/neon-save'
import { neonLevel, NeonSigns, neonSlots, strike, strikeLength, stutter, wrenchTurn } from '../src/neon-signs'
import { channels, neonPower, NeonTubes } from '../src/neon-tubes'
import { findSigns } from '../src/neon-scene'
import { road624 } from '../src/road-624'
import { makeScenery } from '../src/scenery'
import type { SkyLight } from '../src/sky'
import { terrainFor } from '../src/terrain-height'
import { tracks } from '../src/tracks'

const named=(root:Object3D,name:string)=>root.getObjectByName(name) as Mesh|undefined
const track=(id:string)=>tracks.find(t=>t.id===id)!
const signsOf=(root:Object3D)=>findSigns(root)!
const draws=(root:Object3D)=>{
  const found:Mesh[]=[]
  root.traverse(node=>{if(node instanceof Mesh)found.push(node)})
  return found.sort((a,b)=>a.name.localeCompare(b.name))
}

test('every sign has its own switches in the one level list',()=>{
  const taken=new Set<number>()
  for(const id of neonPlaces) {
    const [first,count]=neonSlots[id]
    for(let i=first;i<first+count;i++) {
      assert.ok(i<channels && !taken.has(i),id)
      taken.add(i)
    }
  }
})

test('a sign stutters three times in 1.2 seconds, then holds, and dies at once',()=>{
  assert.equal(strike,1.2)
  let peaks=0,lit=false
  for(let t=0;t<1;t+=.01) {
    const now=stutter(t)>.5
    if(now&&!lit)peaks++
    lit=now
  }
  assert.ok(peaks>=3)
  assert.ok(Math.abs(stutter(9)-1)<.001)
  for(const id of neonPlaces) {
    const last=neonSlots[id][1]-1
    assert.equal(neonLevel(id,last,'on',0,3.3),0,id+' is dark at the switch')
    assert.ok(neonLevel(id,last,'on',strikeLength(id)+1,3.3)>.35,id+' holds')
    assert.equal(neonLevel(id,0,'off',9,3.3),0)
    assert.ok(neonLevel(id,0,'off',.1,3.3)<.12)
    // A level is never negative, and never so high that the gas goes white.
    for(let t=0;t<12;t+=.05)for(let part=0;part<=last;part++)for(const state of ['on','off','stutter'] as const) {
      const level=neonLevel(id,part,state,t,t)
      assert.ok(level>=0&&level<1.7,[id,part,state,t,level].join(' '))
    }
  }
})

test('the parts light one after another, the spanner turns, and one N is lazy until it is mended',()=>{
  for(const id of ['hall','hraun','bales','airstrip','bridge'] as const) {
    const at=.1
    assert.ok(neonLevel(id,0,'on',at,0)>neonLevel(id,neonSlots[id][1]-1,'on',at,0),id)
  }
  assert.equal(wrenchTurn(0),0)
  assert.ok(Math.abs(wrenchTurn(.9)-Math.PI/2)<1e-9)
  assert.ok(Math.abs(wrenchTurn(1.999))<.01)
  assert.equal(wrenchTurn(2.4),wrenchTurn(.4))
  const blinks=(part:number,mended:boolean)=>Array.from({length:70},(_,i)=>neonLevel('hall',part,'on',60,i/10,mended)).some(l=>l<.3)
  assert.equal(blinks(6,false),true)
  assert.equal(blinks(6,true),false)
  for(const part of [0,1,2,3,4,5,7])assert.equal(blinks(part,false),false,'letter '+part)
})

test('the valley road carries all ten signs in four draws, each small and on its own site',()=>{
  const root=makeScenery(road624,'aurora'),signs=signsOf(root)
  assert.deepEqual(new Set(signs.mounted.keys()),new Set(neonPlaces))
  const group=named(root,'Neonnóttin')!
  assert.deepEqual(draws(group).map(c=>c.name),
    ['Heyljósin · bales','Neon · glass','Neon · glow','Neon · light on the ground'])
  const tubes=named(root,'Neon · glass')!.geometry
  const shine=tubes.getAttribute('shine'),pools=named(root,'Neon · light on the ground')!.geometry
  const slot=pools.getAttribute('slot'),index=pools.index!
  for(const id of neonPlaces) {
    const [first,count]=neonSlots[id],mine=(s:number)=>s>=first&&s<first+count
    let glass=0,ground=0
    for(let i=0;i<shine.count;i++)if(mine(shine.getX(i)))glass++
    for(let i=0;i<index.count;i+=3)if(mine(slot.getX(index.getX(i))))ground++
    assert.ok(glass>0&&ground>0,id)
    // Two triangles for the glass of a piece and two for its glow.
    assert.ok(glass*4<=600,id+': '+glass*4+' triangles in the sign')
    assert.ok(ground<=600,id+': '+ground+' triangles of light on the ground')
  }
  assert.equal((named(root,'Heyljósin · bales') as InstancedMesh).count,neonSlots.bales[1])
  // Sites apart from each other, above the ground, with a level face.
  const land=terrainFor(road624),all=[...signs.mounted.values()]
  for(const {id,site,normal} of all) {
    assert.ok(site.y>land.height(site.x,site.z)+.1,id)
    assert.ok(Math.abs(normal.length()-1)<1e-6&&Math.abs(normal.y)<1e-6,id)
    for(const other of all)if(other.id!==id)assert.ok(site.distanceTo(other.site)>20,id+' and '+other.id)
  }
})

test('no bale, chevron or post of a sign stands on a road a family races',()=>{
  for(const t of [road624,...tracks]) {
    const land=terrainFor(t),root=makeScenery(t,'aurora'),group=named(root,'Neonnóttin')
    if(!group)continue
    const tubes=named(root,'Neon · glass')!.geometry,a=tubes.getAttribute('a'),shine=tubes.getAttribute('shine')
    const [bales,count]=neonSlots.bales,[strip,chevrons]=neonSlots.airstrip
    for(let i=0;i<a.count;i++) {
      const s=shine.getX(i),roll=s>=bales&&s<bales+count,arrow=s>=strip&&s<strip+chevrons
      if(!roll&&!arrow)continue
      const gap=land.distance(a.getX(i),a.getZ(i))-t.width/2
      assert.ok(gap>(roll?.5:0),t.id+' '+(roll?'bale':'chevron')+' '+gap.toFixed(2)+' m from the road')
    }
  }
})

test('the home tracks of the signs show them, and the brightness follows the sky',()=>{
  const home:Partial<Record<string,readonly NeonPlace[]>>={
    brekka:['brekka','bales'],astun:['astun'],saebol:['saebol'],airport:['airstrip'],vonarland:['hall'],hraun:['hraun'],alfadalur:['alfadalur']}
  for(const [id,expected] of Object.entries(home)) {
    const mounted=signsOf(makeScenery(track(id),'aurora')).mounted
    for(const place of expected!)assert.ok(mounted.has(place),place+' on '+id)
  }
  assert.ok(neonPower.aurora>neonPower.rain&&neonPower.rain>neonPower.sunset&&neonPower.sunset>neonPower.day)
  // By day the glass has its colour, and there is no glow in the air or on the grass.
  const day=named(makeScenery(road624,'day'),'Neonnóttin')!
  assert.deepEqual(draws(day).map(c=>c.name),['Heyljósin · bales','Neon · glass'])
  for(const light of ['aurora','rain','sunset'] as SkyLight[])
    assert.equal(draws(named(makeScenery(track('brekka'),light),'Neonnóttin')!).length,4,light)
})

test('a film that brings its own VONALAND takes the painted letters of the hall away as well',()=>{
  const world=makeScenery(track('vonarland'),'aurora'),signs=signsOf(world),{site}=signs.mounted.get('hall')!
  // Everything of the size of a letter's stroke on the ridge of the hall.
  const strokes=()=>{
    let n=0
    const pose=new Matrix4(),at=new Vector3(),size=new Vector3()
    world.traverse(node=>{
      if(!(node instanceof InstancedMesh)||!/Farms · box$/.test(node.name))return
      for(let i=0;i<node.count;i++) {
        node.getMatrixAt(i,pose)
        size.setFromMatrixScale(pose)
        if(at.setFromMatrixPosition(pose).distanceTo(site)<6&&Math.abs(size.x-.24)<1e-3&&Math.abs(size.z-.14)<1e-3)n++
      }
    })
    return n
  }
  const all=strokes()
  assert.ok(all>40,'the letters are painted: '+all)
  const first=signs.cover('hall'),second=signs.cover('hall')
  assert.equal(strokes(),0)
  first();first()
  assert.equal(strokes(),0,'the other film still has its own')
  second()
  assert.equal(strokes(),all)
  signs.cover('brekka')()
  assert.equal(strokes(),all)
})

test('signs follow the saved book, light with a stutter and can show another valley',()=>{
  const book=new NeonBook(()=>{throw Error('denied')})
  book.light('brekka')
  const signs=new NeonSigns('aurora',{value:0},book)
  const level=(id:NeonPlace)=>signs.tubes.levels[neonSlots[id][0]]
  for(const id of neonPlaces)signs.mounted.set(id,{id,site:new Vector3(),normal:new Vector3(0,0,1)})
  signs.update(10,0)
  assert.ok(level('brekka')>.9,'a saved sign has been lit for hours')
  assert.equal(level('astun'),0)
  book.light('astun')
  signs.update(10.1,.1)
  assert.ok(level('astun')>.5,'the first flash comes with the switch')
  signs.update(10.3,.3)
  assert.ok(level('astun')<.1,'and the gas loses it again')
  signs.update(13,3)
  assert.ok(level('astun')>.9)
  book.show({brekka:'off'})
  signs.update(13.5,3.5)
  signs.update(14.6,4.6)
  assert.equal(level('brekka'),0)
  assert.equal(book.isLit('brekka'),true)
  book.show()
  signs.update(15,5)
  signs.update(18,8)
  assert.ok(level('brekka')>.9)
  assert.ok(Math.abs(signs.tubes.angle[1]+8*Math.PI/2)<1e-5,'the beacon sweeps once in four seconds')
  // The lazy N of the hall is dark a tenth of the time, but never from high over the valley, where the photograph is taken.
  book.light('hall')
  signs.update(20,10)
  const word=(across:number)=>{
    signs.across=across
    return Math.min(...Array.from({length:70},(_,i)=>{signs.update(40+i/10,14+i/10);return signs.tubes.levels[neonSlots.hall[0]+6]}))
  }
  assert.ok(word(1)<.3)
  assert.ok(word(3.4)>.9)
  assert.equal(signs.tubes.across.value,3.4)
})

test('one bent tube is one instanced strip with a true neighbour at every joint',()=>{
  const tubes=new NeonTubes(),p=[0,1,2].map(i=>new Vector3(i,i%2,0))
  tubes.stroke(p,{channel:3,color:0xff0000})
  assert.equal(tubes.count,2)
  tubes.stroke(p,{channel:4,color:0x00ff00},true)
  assert.equal(tubes.count,5)
  const [glow,glass]=tubes.meshes('aurora')
  assert.equal(glow.geometry,glass.geometry)
  assert.equal((glow.material as ShaderMaterial).uniforms.across,tubes.across)
  const before=glass.geometry.getAttribute('before'),after=glass.geometry.getAttribute('after')
  assert.deepEqual([before.getX(0),after.getX(1)],[0,2],'an open end is its own neighbour')
  assert.deepEqual([before.getX(2),after.getX(4)],[2,1],'a closed tube goes round')
  assert.equal(new Box3().setFromBufferAttribute(glass.geometry.getAttribute('position') as never).max.x,1)
  assert.equal(neon.showing,false)
})
