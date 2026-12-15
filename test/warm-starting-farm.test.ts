import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { makeScenery } from '../src/scenery'
import { Stage } from '../src/stage'
import { racingTracks } from '../src/tracks'
import { warmStartingFarm } from '../src/warm-starting-farm'

test('Hraun primes the close barn skin and both custom shadow casters even from outside their ranges',()=>{
  const farm=makeScenery(racingTracks.find(t=>t.id==='hraun')!,'sunset')
  const barn=farm.getObjectByName('Hraun · barn')!
  const trees=farm.getObjectByName('Farms · Hraun shelterbelt')!
  const wires=farm.getObjectByName('Farms · wires')!
  const lod=barn.parent
  assert.ok(lod instanceof T.LOD)
  assert.ok(trees.customDepthMaterial && wires.customDepthMaterial)
  const camera=new T.PerspectiveCamera()
  camera.position.copy(lod.position).add(new T.Vector3(0,0,250))
  camera.updateMatrixWorld()
  farm.updateMatrixWorld()
  lod.update(camera)
  assert.equal(barn.visible,false)
  const before=lod.getCurrentLevel()
  warmStartingFarm(farm,()=>{
    assert.equal(lod.autoUpdate,false)
    for(const node of [barn,trees,wires]) {
      assert.equal(node.visible,true)
      assert.equal(node.frustumCulled,false)
    }
  })
  assert.equal(lod.autoUpdate,true)
  assert.equal(lod.getCurrentLevel(),before)
  assert.equal(barn.visible,false)
  for(const node of [barn,trees,wires]) assert.equal(node.frustumCulled,true)
})

for(const interrupted of [false,true]) {
  test('grid warm-up restores farm, clipping and effects after ' + (interrupted?'an interrupted draw':'one loading draw and retry'),()=>{
    const farm=new T.Group()
    const barn=new T.Mesh(), trees=new T.Mesh(), wires=new T.Mesh()
    const lod=new T.LOD().addLevel(barn,0).addLevel(new T.Object3D(),190)
    const manual=new T.LOD().addLevel(wires,0)
    manual.autoUpdate=wires.frustumCulled=barn.visible=false
    const far=new T.Mesh()
    const sector=new T.LOD().addLevel(new T.Group().add(far),0)
    farm.add(lod,trees,manual,sector)
    const effect=new T.Mesh(new T.InstancedBufferGeometry())
    effect.visible=false
    effect.geometry.instanceCount=0
    let clipping=interrupted, starting=true
    const box=new T.Vector4(3,4,20,45)
    const calls:string[]=[]
    function checkRestored() {
      assert.equal(clipping,interrupted)
      assert.deepEqual(box.toArray(),[3,4,20,45])
      assert.equal(effect.visible,false)
      assert.equal(effect.geometry.instanceCount,0)
      assert.ok(lod.autoUpdate && !barn.visible && barn.frustumCulled && trees.frustumCulled)
      assert.ok(!manual.autoUpdate && !wires.frustumCulled)
    }
    // Use the game's actual grid path with a stand-in for the WebGL canvas.
    const stage=Object.assign(Object.create(Stage.prototype),{
      road:{pavement:{markGrid(){}}},chase:{reset(){}},spray:{root:new T.Group().add(effect)},
      canvas:{
        compile(){calls.push('compile')},
        getScissorTest:()=>clipping,
        setScissorTest:(state:boolean)=>{clipping=state},
        getScissor:(v:T.Vector4)=>v.copy(box),
        setScissor:(x:T.Vector4|number,y:number,w:number,h:number)=>
          typeof x==='number'?box.set(x,y,w,h):box.copy(x),
      },
      drawRace(_race:unknown,_dt:number,_replay:unknown,prime:boolean) {
        calls.push(prime?'prime':'display')
        if (!prime) return checkRestored()
        assert.ok(clipping && effect.visible)
        assert.deepEqual(box.toArray(),[0,0,1,1])
        assert.equal(effect.geometry.instanceCount,1)
        assert.equal(barn.visible,starting)
        assert.equal(lod.autoUpdate,!starting)
        assert.equal(trees.frustumCulled,!starting)
        assert.ok(!manual.autoUpdate && !wires.frustumCulled)
        assert.ok(sector.autoUpdate && far.frustumCulled)
        if(interrupted) throw Error('interrupted')
      }
    })
    const load=()=>stage.lineUp({racers:[]},farm)
    if(interrupted) {
      assert.throws(load,/interrupted/)
      assert.deepEqual(calls,['compile','prime'])
    } else {
      load()
      starting=false
      stage.lineUp({racers:[]})
      assert.deepEqual(calls,['compile','prime','display','prime','display'])
    }
    checkRestored()
  })
}
