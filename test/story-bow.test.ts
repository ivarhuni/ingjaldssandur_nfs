import assert from 'node:assert/strict'
import test from 'node:test'
import { parcelPose } from '../src/story-games-hay'

test('the ninth wrapping turn ties the bow and the last chime leaves it fully tied',()=>{
  for(const motion of [false,true])for(let packed=0;packed<3;packed++) {
    for(let turn=0;turn<3;turn++)for(let i=0;i<=60;i++) {
      const p=i/60
      const pose=parcelPose(packed,turn,p,0,motion)
      assert.equal(pose.ribbon,packed===2 && turn===2 && motion ? p : 0)
    }
    assert.equal(parcelPose(packed,3,0,0,motion).ribbon,Number(packed===2))
  }
})

test('the whole bow clears the wrapper page on the way to the higher winter stack',()=>{
  for(const motion of [false,true])for(let i=0;i<=720;i++){
    const {bx,by,scale,ribbon}=parcelPose(2,3,0,i/720,motion)
    // Local knot at -104. The upper loop and stroke extend at most 54 more.
    assert.ok(by-158*scale>=10)
    assert.equal(ribbon,1)
    if(i===720)assert.deepEqual([bx,by,scale],[751,238,.53])
  }
})
