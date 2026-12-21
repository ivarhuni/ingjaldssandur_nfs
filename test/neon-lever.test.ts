import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3, type Object3D } from 'three'
import { answerAfter, holdTime, leverModel, leverPlay, LeverPlay, neonJingle, silence, type LeverEvent } from '../src/neon-lever'
import { neonPlaces } from '../src/neon-save'
import { leverSuit, neonStages, standOff } from '../src/neon-scene'
import { strikeLength } from '../src/neon-signs'
import { makeStoryActors } from '../src/story-actors'
import { gripHeight } from '../src/story-grip'

const step=1/60
function run(play:LeverPlay,seconds:number,pedals:readonly boolean[]) {
  const heard:[LeverEvent,number][]=[]
  for(let t=step;t<=seconds+1e-9;t+=step)for(const event of play.update(step,pedals))heard.push([event,t])
  return heard
}

test('holding the pedal for one second throws the lever, and the light follows a quarter second of silence',()=>{
  const play=leverPlay('brekka',1)
  run(play,.1,[false])
  const pull=run(play,holdTime+.02,[true])
  assert.deepEqual(pull.map(e=>e[0]),['creak','thunk'])
  assert.ok(Math.abs(pull[1][1]-holdTime)<.03)
  assert.equal(play.held,1)
  // Nothing needs the pedal after the thunk.
  const rest=run(play,9,[false]),at=new Map(rest)
  assert.deepEqual(rest.map(e=>e[0]),['sign','hold','answer','jingle','done'])
  assert.ok(Math.abs(at.get('sign')!-silence)<.05)
  assert.ok(Math.abs(at.get('hold')!-silence-strikeLength('brekka'))<.05)
  assert.ok(Math.abs(at.get('answer')!-answerAfter)<.05)
  assert.ok(at.get('done')!>at.get('jingle')!+1)
  assert.deepEqual(run(play,5,[true]),[])
})

test('a tap only throws sparks, and a child can try for as long as they like',()=>{
  const play=leverPlay('hraun',1)
  run(play,.1,[false])
  for(let i=0;i<20;i++) {
    assert.deepEqual(run(play,.2,[true]).map(e=>e[0]),['creak'])
    assert.deepEqual(run(play,.2,[false]).map(e=>e[0]),['spark'])
  }
  assert.equal(play.thrown,false)
  assert.equal(play.held,0)
  run(play,1.1,[true])
  assert.equal(play.thrown,true)
})

test('a pedal held in from the page before has to be let go first',()=>{
  const play=leverPlay('hall',1)
  assert.deepEqual(run(play,3,[true]),[])
  assert.deepEqual(play.stuck,[true])
  run(play,.05,[false])
  assert.deepEqual(play.stuck,[false])
  run(play,1.1,[true])
  assert.equal(play.thrown,true)
})

test('after a film each seat must lift its own pedal even when the other has started holding',()=>{
  for(const first of [0,1]) {
    const play=leverPlay('alfadalur',2)
    const both=[true,true],oneUp=both.map((_,i)=>i!==first),otherUp=oneUp.map(down=>!down)
    run(play,2,both)
    assert.deepEqual(play.stuck,both)
    run(play,step,oneUp)
    assert.deepEqual(run(play,2,both),[])
    assert.deepEqual(play.stuck,oneUp)
    assert.deepEqual(play.hands,otherUp)
    assert.equal(play.held,0)
    run(play,step,otherUp)
    assert.deepEqual(play.stuck,[false,false])
    assert.deepEqual(run(play,holdTime,both).map(e=>e[0]),['creak','thunk'])
  }
})

test('two players pull together, and one alone is never enough',()=>{
  const play=leverPlay('saebol',2)
  run(play,.1,[false,false])
  assert.deepEqual(run(play,3,[true,false]),[])
  assert.deepEqual(play.hands,[true,false])
  assert.equal(play.held,0)
  const both=run(play,1.1,[true,true])
  assert.deepEqual(both.map(e=>e[0]),['creak','thunk'])
  const other=leverPlay('saebol',2)
  run(other,.1,[false,false])
  run(other,.6,[true,true])
  assert.ok(run(other,.1,[false,true]).some(e=>e[0]==='spark'))
  assert.equal(other.thrown,false)
})

test('every place has four notes of its own and a stage for the family',()=>{
  assert.equal(new Set(neonPlaces.map(id=>neonJingle[id].join())).size,10)
  for(const id of neonPlaces) {
    assert.ok(neonJingle[id].every(note=>note>=60&&note<=86),id)
    assert.ok(neonStages[id])
    assert.equal(neonStages[id].at,id==='gudnabud'?'hall':id)
  }
})

test('the handle stays in Aron’s own hand, from the top to the jaws',()=>{
  for(const kind of ['lever','cord','great'] as const) {
    const model=leverModel(kind)
    let meshes=0,triangles=0
    model.root.traverse(node=>{
      const g=(node as {geometry?:{index?:{count:number}|null,attributes:{position:{count:number}}}}).geometry
      if(g) {meshes++;triangles+=(g.index?.count??g.attributes.position.count)/3}
    })
    assert.ok(meshes<=3,kind)
    assert.ok(triangles<2600,kind+' '+triangles)
    for(const winter of [false,true]) {
      const pair=makeStoryActors(undefined,leverSuit(winter)),hand:Object3D[]=[]
      pair.aron.traverse(node=>{if(node.name==='Hand')hand.push(node)})
      let last=Infinity
      for(let i=0;i<=10;i++) {
        model.set(i/10)
        const g=model.grip(i/10),x=standOff[kind]+g.x
        assert.ok(g.y<last,kind+' comes down')
        last=g.y
        pair.pose(2.1,false,true,0,{x:x+gripHeight*Math.sin(g.lean),y:g.y-gripHeight*Math.cos(g.lean),z:g.z,lean:g.lean,hold:1})
        pair.root.updateMatrixWorld(true)
        // The wrist is a palm's length from what the fingers close round.
        const gap=Math.min(...hand.map(h=>h.getWorldPosition(new Vector3()).distanceTo(new Vector3(x,g.y,g.z))))
        assert.ok(gap<.13,kind+' slips out of the hand at '+i/10+' by '+gap.toFixed(2)+' m')
      }
    }
  }
})
