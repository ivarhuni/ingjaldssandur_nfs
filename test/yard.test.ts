import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Box3, Mesh, MeshStandardMaterial, PerspectiveCamera, Vector3, type BufferAttribute, type WebGLRenderer } from 'three'
import { jumpLip, rampRise } from '../src/race-jumps'
import { cars, makeTune } from '../src/cars'
import { Race } from '../src/race'
import { forkAt } from '../src/race-forks'
import { raceStunts } from '../src/race-stunts'
import { racingTracks } from '../src/tracks'
import { bar, iBeam, world, Yard, yardMesh, type P3 } from '../src/yard-kit'
import { boardOver, buildPad, padKerb, padLift } from '../src/yard-pads'
import { buildRamp, rampStyles } from '../src/yard-ramp'
import { deliverSkins, skinNames, skinSize } from '../src/yard-skins'

test('every solid the yard makes shows its outside', () => {
  // The signed volume of a closed body is positive when its faces look out.
  const volume = (make:(y:Yard)=>void) => {
    const y = new Yard(1)
    make(y)
    const g = y.geometry(), p = g.attributes.position as BufferAttribute, n = g.attributes.normal as BufferAttribute, i = g.index!
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), at = new Vector3(), up = new Vector3()
    let sum = 0
    for(let k=0;k<i.count;k+=3) {
      a.fromBufferAttribute(p,i.getX(k)); b.fromBufferAttribute(p,i.getX(k+1)); c.fromBufferAttribute(p,i.getX(k+2))
      sum += a.dot(at.crossVectors(b,c))/6
      const area = at.subVectors(b,a).cross(c.clone().sub(a))
      if(area.length()<1e-7) continue
      up.fromBufferAttribute(n,i.getX(k)).add(new Vector3().fromBufferAttribute(n,i.getX(k+1))).add(new Vector3().fromBufferAttribute(n,i.getX(k+2)))
      assert.ok(up.dot(area)>0,'a face is lit from behind')
    }
    return sum
  }
  const near = (got:number,want:number,what:string) => assert.ok(Math.abs(got-want)<.02*want,what+' '+got)
  near(volume(y=>y.skin('concrete').box([1,2,3],[2,3,4])),24,'box')
  const beam = iBeam(.2,.3,.02,.01), area = 2*.2*.02+.01*.26
  const ways:[P3,P3][] = [[[0,0,0],[3,0,0]],[[0,0,0],[0,3,0]],[[0,0,0],[0,0,3]],[[1,1,1],[2,3,-1]]]
  for(const [from,to] of ways) {
    const long = Math.hypot(to[0]-from[0],to[1]-from[1],to[2]-from[2])
    near(volume(y=>y.skin('oxide').member(from,to,beam)),area*long,'I-beam')
    near(volume(y=>y.skin('oxide').member(from,to,bar(.1,.2))),.02*long,'bar')
  }
  for(const axis of ['x','y','s'] as const) {
    const got = volume(y=>y.skin('buoy').lathe([0,0,0],[[0,-1],[1,-1],[1,1],[0,1]],48,{axis,smooth:false}))
    near(got,2*Math.PI,'barrel '+axis)
  }
  assert.ok(volume(y=>y.skin('stone').stone([0,0,0],[1,1,1],.4))>.5)
  for(const at of ['x','y','s'] as const) for(const way of [1,-1]) volume(y=>y.skin('zinc').bolt([0,0,0],at,way))
  assert.deepEqual(world.point(1,2,3,new Vector3()).toArray(),[1,2,-3])
})

test('the deck keeps the shape every car drives on, whatever stands under it', () => {
  const track = racingTracks[0], [jump] = raceStunts(track).jumps, length = jumpLip*(jump.end-jump.start), half = track.width/2+1.53
  for(const style of rampStyles) for(const detail of [true,false]) {
    const g = buildRamp({track,start:jump.start,length,size:1,half,mark:1,gilded:()=>false,seed:3,style},detail).geometry()
    const {uv,silk,position} = g.attributes, frame = track.at(jump.start)
    let seen = 0
    for(let i=0;i<uv.count;i++) {
      if(silk.getW(i)!==1) continue
      const s = uv.getY(i)*length
      track.at(jump.start+s,frame)
      assert.ok(Math.abs(position.getY(i)-frame.position.y-rampRise(s,length))<.012,style)
      seen++
    }
    assert.ok(seen>500,style)
    for(const name of ['position','normal','skinUv','silk']) assert.ok((g.attributes[name].array as Float32Array).every(Number.isFinite),style+' '+name)
    // Nothing stands where a car can be.
    const box = new Box3().setFromBufferAttribute(position as BufferAttribute)
    assert.ok(box.max.y-box.min.y<32 && g.index!.count/3<130000)
  }
})

test('a boost lane is as wide and long as the lane that pushes, flat on the road, with nothing in the way above it', () => {
  let boards = 0
  for(const track of racingTracks) {
    const race = new Race(track,cars[0],makeTune(cars[0]),false,'rookie',0,true)
    for(const gate of race.items.gates.filter(g=>g.kind==='pad')) for(const detail of [true,false]) {
      const from = gate.distance-gate.length/2, frame = track.at(from), foot = frame.position.y-.4
      const {position,uv,silk} = buildPad(track,gate,()=>foot,3,detail).geometry().attributes
      const p = new Vector3(), wide = [0,0], long = [1e9,-1e9]
      let lowest = 1e9
      for(let i=0;i<position.count;i++) {
        p.fromBufferAttribute(position as BufferAttribute,i)
        if(silk.getW(i)) {
          const s = uv.getY(i), side = uv.getX(i)
          track.at(from+s,frame)
          const over = p.y-frame.position.y
          if(Math.abs(side)<=gate.width/2-padKerb+.001) assert.ok(Math.abs(over-padLift)<.035,track.id+' '+over)
          else assert.ok(over<.17)
          const across = p.sub(frame.position).dot(frame.right)-gate.lateral
          wide[0] = Math.min(wide[0],across); wide[1] = Math.max(wide[1],across)
          long[0] = Math.min(long[0],s); long[1] = Math.max(long[1],s)
        } else if(p.y-foot>1.2) {
          // Masts, wires and the board: over the road only high up.
          track.at(from+1.2,frame)
          const across = Math.abs(p.sub(frame.position).dot(frame.right))
          if(across<track.width/2 && Math.abs(p.dot(frame.forward))<1) lowest = Math.min(lowest,p.y)
        }
      }
      assert.ok(Math.abs(wide[0]+gate.width/2)<.12 && Math.abs(wide[1]-gate.width/2)<.12,track.id+' '+wide)
      assert.deepEqual(long,[0,gate.length])
      assert.equal(lowest<1e9,boardOver(track,gate))
      if(lowest<1e9) boards++
      // Where the road parts the gantry says it.
      if(forkAt(raceStunts(track).forks,gate.distance)) assert.ok(!boardOver(track,gate))
      assert.ok(lowest>5.4,track.id+' '+lowest)
    }
  }
  assert.ok(boards>racingTracks.length*2*2)
})

test('one draw shows the close copy near by and the plain one far off', () => {
  const y = new Yard(2)
  y.skin('oxide')
  y.near(()=>{ y.box([0,0,0],[1,1,1]); y.box([2,0,0],[1,1,1]) })
  y.far(()=>y.box([1,0,0],[3,1,1]))
  y.box([0,5,0],[1,1,1])
  const g = y.geometry(), mesh = yardMesh(g,new MeshStandardMaterial(),50), camera = new PerspectiveCamera()
  const drawn = (z:number, target:{width:number}|null = null) => {
    camera.position.set(0,0,z)
    camera.updateMatrixWorld()
    mesh.onBeforeRender({getRenderTarget:()=>target} as unknown as WebGLRenderer,null!,camera,g,mesh.material as MeshStandardMaterial,null!)
    const {start,count} = g.drawRange
    mesh.onAfterRender(null!,null!,camera,g,mesh.material as MeshStandardMaterial,null!)
    assert.deepEqual(g.drawRange,{start:0,count:Infinity})
    return [start/3,count/3]
  }
  assert.deepEqual(drawn(10),[12,36])
  assert.deepEqual(drawn(200),[0,24])
  assert.deepEqual(drawn(10,{width:512}),[0,24])
  assert.ok(mesh instanceof Mesh)
  const low = new Yard(2,false)
  low.near(()=>assert.fail('built what nobody sees'))
  low.box([0,0,0],[1,1,1])
  assert.deepEqual(low.geometry().userData.runs,{far:[0,36],near:[0,36]})
})

test('the file of surfaces holds every surface the code names', () => {
  const file = readFileSync(new URL('../public/trackside/yard.skins',import.meta.url)), bytes = file.buffer.slice(file.byteOffset,file.byteOffset+file.length) as ArrayBuffer
  deliverSkins(bytes)
  assert.throws(()=>deliverSkins(new ArrayBuffer(16)))
  const n = new DataView(bytes).getUint32(4,true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,8,n)))
  assert.deepEqual(head.layers.map((l:{name:string})=>l.name),[...skinNames])
  for(const layer of head.layers) for(const [at,size] of [layer.a,layer.b]) {
    assert.equal(new TextDecoder().decode(new Uint8Array(bytes,8+n+at,4)),'RIFF')
    assert.ok(8+n+at+size<=bytes.byteLength)
  }
  assert.deepEqual(Object.keys(skinSize),[...skinNames])
})
