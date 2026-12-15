import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { makeStoryActors } from '../src/story-actors'
import type { StoryGrip } from '../src/story-grip'

const terrain=drivingSurface(road624)
const smooth=T.MathUtils.smoothstep
const marks=[
  {id:'snowmobile',x:60,z:706,yaw:-.16,outro:true},
  {id:'rally',x:108,z:251,yaw:.1,outro:false},
] as const

for(const {id,x,z,yaw,outro} of marks) {
  test(id+' grip stays on the planted shaft through cuts, reverse seeks and release',()=>{
    const {root,aron,pose}=makeStoryActors(undefined,id)
    const floor=(u:number,v:number)=>terrain(x+u*Math.cos(yaw)+v*Math.sin(yaw),
      z-u*Math.sin(yaw)+v*Math.cos(yaw))-terrain(x,z)
    aron.position.y=floor(aron.position.x,0)+.005
    root.position.set(x,terrain(x,z),z)
    root.rotation.y=yaw
    const parent=new T.Group()
    parent.position.set(-32,1,10)
    parent.rotation.set(.15,-1.2,.01)
    parent.scale.setScalar(.79)
    parent.add(root)

    const joint=(name:string)=>aron.getObjectsByProperty('name',name)[1]
    const shoulder=joint('Shoulder'),elbow=joint('Elbow'),hand=joint('Hand')
    const local=(node:T.Object3D,p=new T.Vector3())=>root.worldToLocal(node.localToWorld(p))
    const pieces=['Hand','Index','Fingers','Thumb'].map(name=>
      hand.getObjectByName(name+' · surface') as T.Mesh)
    const grip:StoryGrip={x:.83,y:floor(.83,.12),z:.12,hold:0,lean:0}
    const foot=new T.Vector3(grip.x,grip.y,grip.z)
    const axis=new T.Vector3(),point=new T.Vector3()
    function frame(t:number) {
      grip.hold=outro?smooth(t,1.1,1.5):1-smooth(t,1.62,2.08)
      grip.lean=Math.PI/18*(outro?smooth(t,4.2,5.34):1-smooth(t,1.11,1.6))
      pose(t,outro,true,0,grip)
      parent.updateMatrixWorld(true)
      axis.set(-Math.sin(grip.lean),Math.cos(grip.lean),0)
      const target=foot.clone().addScaledVector(axis,.635)
      const grasp=local(hand,new T.Vector3(0,-4.5,6.8))
      const upper=local(elbow).sub(local(shoulder))
      const lower=local(hand).sub(local(elbow))
      const palm=local(hand,new T.Vector3(0,-1,0)).sub(local(hand))
      assert.ok(Math.abs(upper.length()-.138)<1e-8 && Math.abs(lower.length()-.128)<1e-8)
      assert.ok(lower.angleTo(palm)<T.MathUtils.degToRad(30))
      if(grip.hold===1) {
        assert.ok(grasp.distanceTo(target)<1e-7)
        assert.ok(upper.angleTo(lower)<T.MathUtils.degToRad(125))
      }
      // Check actual skin contact on both sides of the 26 mm radius shaft.
      // The marker alone would also pass with an open hand.
      if(grip.hold===0 || grip.hold===1) for(const mesh of pieces) {
        const matrix=new T.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld)
        const vertices=mesh.geometry.getAttribute('position')
        let nearest=Infinity
        for(let i=0;i<vertices.count;i++) {
          point.fromBufferAttribute(vertices,i).applyMatrix4(matrix).sub(foot)
          nearest=Math.min(nearest,point.cross(axis).length())
        }
        assert.ok(grip.hold ? nearest>=.023 && nearest<=.026 : nearest>.08,
          mesh.name+' at '+t+' s, radius '+nearest)
      }
      return grasp
    }
    const samples=Array.from({length:385},(_,i)=>frame(i/60))
    for(let i=1;i<samples.length;i++)assert.ok(samples[i].distanceTo(samples[i-1])<.03)
    for(let i=samples.length-1;i>=0;i--)assert.ok(frame(i/60).distanceTo(samples[i])<1e-9)
  })
}

test('a flag cut leaves the normal pointing hand and the other actors untouched',()=>{
  const {root,pose,aron,joi}=makeStoryActors(undefined,'snowmobile')
  function snapshot(grip?:StoryGrip) {
    pose(1.67,true,true,0,grip)
    root.updateMatrixWorld(true)
    const matrices:number[]=[]
    root.traverse(node=>matrices.push(...node.matrixWorld.elements))
    return matrices
  }
  const unoccupied=()=>[joi,aron.getObjectByName('Head')!,aron.getObjectByName('Shoulder')!].flatMap(group=>{
    const result:number[]=[]
    group.traverse(node=>result.push(...node.matrixWorld.elements))
    return result
  })
  const original=snapshot(),other=unoccupied()
  const grip={x:.83,y:0,z:.12,lean:0,hold:1}
  const holding=snapshot(grip)
  assert.notDeepEqual(holding,original)
  assert.deepEqual(unoccupied(),other)
  assert.deepEqual(snapshot(grip),holding)
  assert.deepEqual(snapshot(),original)
  assert.notDeepEqual(snapshot({...grip,hold:0}),original)
  assert.deepEqual(snapshot(grip),holding)
  assert.deepEqual(snapshot(),original)
})

test('Aron lets go without pointing through the staff, then cheers with both arms',()=>{
  const {aron,pose}=makeStoryActors(undefined,'rally')
  const [left,right]=aron.getObjectsByProperty('name','Shoulder')
  const released={x:.83,y:.04,z:.12,lean:0,hold:0}
  pose(2.08,false,true,0,released)
  const rest=right.rotation.z
  assert.ok(rest<.2)
  pose(4.55,false,true,0,released)
  assert.ok(right.rotation.z>rest+.1)
  assert.ok(Math.abs(left.rotation.z+right.rotation.z)<1e-7)
})
