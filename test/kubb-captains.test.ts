import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { Captains, holds } from '../src/kubb-captains'
import { KubbMatch, theirHand } from '../src/kubb-match'

const pedal={throttle:1,item:false}
test('a stick is held by whoever throws next, and by nobody while it flies',()=>{
  const game=new KubbMatch(false,undefined)
  game.advance()
  let ours=0,theirs=0
  for(let i=0;i<4000&&game.phase==='drive';i++) {
    game.update(1/60,pedal)
    const a=holds(game,true),b=holds(game,false)
    assert.ok(!(a&&b))
    ours+=Number(a);theirs+=Number(b)
    if(game.shot&&game.shot.age<game.shot.time)assert.ok(!a&&!b)
    else if(!game.shot&&game.phase==='drive')assert.ok(game.home?a:b)
  }
  assert.ok(ours>60&&theirs>30)
})

test('the captain of the match stands at the far line, the others wait, and they change places on foot',()=>{
  const game=new KubbMatch(false,undefined),root=new T.Group(),grip=new T.Vector3(theirHand.x,.75,theirHand.z)
  const captains=new Captains(root,0,()=>0),names=['Gauja','Gummi í Ástúni','Guðni']
  const at=(i:number)=>root.getObjectByName(names[i])!.position
  game.advance()
  captains.update(game,1/60,grip)
  assert.ok(Math.abs(at(0).x-1.75)<.01&&at(1).z<-8&&at(2).z<-8)
  let waited=0,before=names.map((_,i)=>at(i).clone())
  for(let i=0;i<6000&&game.round===0;i++) {
    game.update(1/60,pedal)
    if(game.phase==='outro'&&++waited>180)game.advance()
    captains.update(game,1/60,grip)
    names.forEach((_,k)=>assert.ok(at(k).distanceTo(before[k])<.06,'nobody jumps'))
    before=names.map((_,k)=>at(k).clone())
    for(const [a,b] of [[0,1],[0,2],[1,2]])assert.ok(before[a].distanceTo(before[b])>.5,'nobody walks through another')
  }
  assert.equal(game.round,1)
  for(let i=0;i<60;i++)captains.update(game,1/60,grip)
  assert.ok(Math.abs(at(1).x-1.75)<.05,'the second captain is at the line when the match begins')
  assert.ok(at(0).z<-5.5)
  captains.leave()
})
