import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { RoadworksSite, workLanes, workStations } from '../src/roadworks-site'
import { roadJobs } from '../src/roadworks-play'

const ground=drivingSurface(road624)
function setup() {
  const root=new T.Group()
  const site=new RoadworksSite({track:road624,root,ground})
  const find=(id:string)=>root.getObjectByName('624 · '+id)!
  const bed=find('fill and compaction') as T.Mesh
  const gravel=find('rockfall, spoil and flowing gravel') as T.InstancedMesh
  const signals=find('work signals') as T.InstancedMesh
  const clouds=find('dust at the working edge') as T.Points
  function draw(step:number,target:number,work:number,gap=0) {
    const job=roadJobs[step]
    const {position,right,forward}=road624.at(workStations[target]+job.offset+
      job.pass*(T.MathUtils.smoothstep(work,0,1)-.5)-gap)
    const {x,z}=position.addScaledVector(right,workLanes[target])
    site.update(1/60,step,target,work,{x,z,yaw:Math.atan2(forward.x,-forward.z),speed:0})
  }
  function peak(target:number) {
    const attr=bed.geometry.getAttribute('position')
    const count=attr.count/workStations.length
    let top=-Infinity
    for(let i=count*target;i<count*(target+1);i++)
      top=Math.max(top,attr.getY(i)-ground(attr.getX(i),attr.getZ(i)))
    return top
  }
  return {site,bed,gravel,signals,clouds,root,draw,peak}
}

test('each tool changes only the intended patch and the drum exposes the actual 624 gravel',()=>{
  const {draw,peak,bed}=setup()
  draw(0,0,0)
  const bank=peak(1)
  assert.ok(bank>.24)
  draw(1,1,.89)
  assert.ok(peak(0)<.05&&peak(1)<.05&&peak(2)>.24)
  draw(2,1,1)
  const rock=peak(1)
  assert.ok(rock>.5&&rock<.7)
  draw(3,1,1)
  assert.ok(peak(1)>rock+.25)
  draw(4,1,1)
  assert.ok(peak(1)>.14&&peak(1)<.26)
  draw(5,1,1)
  assert.ok(peak(0)<0&&peak(1)<0&&peak(2)>.14)
  draw(5,2,1)
  assert.equal(bed.visible,false)
  draw(0,0,0)
  assert.equal(bed.visible,true)
  assert.equal(peak(1),bank)
})

test('restore a work site directly from the saved stop without stale effects or stacked draws',()=>{
  const {draw,bed,gravel,signals,clouds,root,site}=setup()
  const original=root.getObjectsByProperty('isMesh',true)
  assert.ok(original.length<=7)
  for(let step=0;step<roadJobs.length;step++)for(let target=0;target<workStations.length;target++){
    draw(step,target,0,10)
    assert.equal(clouds.visible,false)
    const dirt=bed.geometry.getAttribute('position') as T.BufferAttribute
    const version=dirt.version
    draw(step,target,0,3)
    assert.equal(dirt.version,version,'stationary site does not rebuild the bed')
    for(const t of [.33,.48,.65,.79,.96,1]) {
      draw(step,target,t)
      for(const batch of [gravel,signals]){
        assert.ok(batch.count>0&&batch.count<=batch.instanceMatrix.count)
        assert.ok(batch.instanceMatrix.array.every(Number.isFinite))
      }
      if(t===.48)assert.ok(clouds.visible)
      if(t===1)assert.equal(clouds.visible,false)
    }
  }
  const restored=setup()
  restored.draw(3,2,0)
  draw(3,2,0)
  assert.deepEqual(gravel.instanceMatrix.array.slice(0,gravel.count*16),
    restored.gravel.instanceMatrix.array.slice(0,restored.gravel.count*16))
  assert.deepEqual(bed.geometry.getAttribute('position').array,restored.bed.geometry.getAttribute('position').array)
  const current=root.getObjectsByProperty('isMesh',true)
  assert.ok(current.length===original.length&&current.every((v,i)=>v===original[i]))
  site.dispose()
  assert.equal(root.children[0].visible,false)
})

test('a celebration stays over the finished patch and a restored stop starts clean',()=>{
  const active=setup(), resumed=setup()
  active.draw(0,0,.99)
  active.draw(0,0,1)
  active.draw(0,1,0,9)
  resumed.draw(0,1,0,9)
  assert.ok(active.signals.count>resumed.signals.count)
  const pose=new T.Matrix4()
  const first=road624.at(workStations[0]).position
  active.signals.getMatrixAt(active.signals.count-1,pose)
  assert.ok(first.distanceTo(new T.Vector3().setFromMatrixPosition(pose))<5)
  for(let i=0;i<65;i++)active.draw(0,1,0,9)
  assert.equal(active.signals.count,resumed.signals.count)
})
