import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BufferAttribute, BufferGeometry, MeshLambertMaterial } from 'three'
import { PloughSpray } from '../src/plough-spray'
import { ploughTracks } from '../src/plough-tracks'

test('both blade ends leave a continuous curtain at the same stations across display rates',()=>{
  const trace=(hz:number)=>{
    const spray=new PloughSpray(),hits:number[]=[]
    for(let i=1;i<=hz*3;i++) {
      const s=i*16/hz
      spray.advance(s,16,behind=>{
        assert.ok(behind>=0 && behind<16/hz+1e-6)
        hits.push(Math.round((s-behind)*100))
      })
    }
    return hits
  }
  const expected=Array.from({length:300},(_,i)=>16*(i+1))
  for(const rate of [30,50,60,90,120,144,165])assert.deepEqual(trace(rate),expected)
})

test('a stop, reversal or recovery never replays the plume from the cleared surface',()=>{
  const spray=new PloughSpray()
  const none=()=>assert.fail('stray powder')
  spray.advance(.5,.2,none)
  spray.advance(.5,10,none)
  spray.advance(.2,-5,none)
  spray.advance(.4,7,none)
  spray.advance(60,10,none)
  let count=0
  spray.advance(60.2,10,()=>count++)
  assert.equal(count,1)
})

test('treads pass through steering offsets and stay in place when the tractor reverses',()=>{
  const lane=new BufferGeometry(),material=new MeshLambertMaterial()
  lane.setAttribute('position',new BufferAttribute(new Float32Array(7*3*3),3))
  const stamp=ploughTracks(lane,material,[-1,0,1])
  const track=lane.getAttribute('uv')
  stamp(0,0)
  stamp(2,.6)
  stamp(4,-.2)
  assert.ok(Math.abs(track.getX(4)+.3)<.0001)
  assert.ok(Math.abs(track.getX(7)+.6)<.0001)
  assert.ok(Math.abs(track.getX(13)-.2)<.0001)
  const before=track.array.slice()
  stamp(2,-1)
  stamp(4,1)
  assert.deepEqual(track.array,before)
  for(let i=0;i<track.count;i++)assert.equal(track.getY(i),Math.floor(i/3))
})
