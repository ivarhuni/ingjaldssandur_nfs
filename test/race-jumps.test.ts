import assert from 'node:assert/strict'
import test from 'node:test'
import { Mesh, Raycaster, ShaderLib, Vector3, type WebGLRenderer } from 'three'
import { flightPrizes } from '../src/flight-prizes'
import { makeJumpArt } from '../src/race-jump-art'
import { isAirborne, jumpLip, makeJumpPose, sampleJump } from '../src/race-jumps'
import { raceStunts } from '../src/race-stunts'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'

test('each launch has one continuous flight, a level touchdown and a short suspension settle', () => {
  const pose = makeJumpPose()
  for (const track of racingTracks) {
    const {jumps} = raceStunts(track)
    assert.ok(jumps.length)
    for (const {start,end} of jumps) {
      const span = end-start
      let previous = 0, pitch = 0, peak = 0, launches = 0, landings = 0
      let flying = false, noseDown = false, settled = false
      for (let i=0; i<=1000; i++) {
        const d = start+span*i/1000
        const speed = i%2 ? 16 : 60
        assert.equal(sampleJump(track,d,speed,pose),i<1000)
        assert.equal(isAirborne(track,d),pose.airborne)
        assert.ok(pose.lift>=0 && Math.abs(pose.lift-previous)<.001*span*.61,track.id)
        assert.ok(Math.abs(pose.pitch-pitch)<.011,track.id)
        if (pose.airborne && !flying) {
          launches++
          assert.ok(pose.lift>4.8 && pose.pitch>.35)
        }
        if (!pose.airborne && flying) {
          landings++
          assert.ok(previous<.001 && Math.abs(pitch)<.001)
        }
        if (pose.airborne && pose.pitch<-.18) noseDown = true
        if (pose.compression>0) {
          assert.equal(pose.lift,0)
          assert.ok(!pose.airborne && landings===1 && pose.compression<=1)
          if (pose.compression>.85) settled = true
        }
        peak = Math.max(peak,pose.lift)
        previous = pose.lift
        pitch = pose.pitch
        flying = pose.airborne
      }
      assert.deepEqual([launches,landings],[1,1],track.id)
      assert.ok(peak>10 && peak<16 && noseDown && settled,track.id)
      assert.deepEqual(pose,makeJumpPose())
    }
  }
})

test('ghosts, network copies and rewinds share the flight even after a change of speed', () => {
  const a = makeJumpPose(), b = makeJumpPose()
  for (const track of racingTracks) {
    const copy = {...track,laps:1}
    for (const {start,end} of raceStunts(track).jumps) {
      for (const u of [.77,0,.04,.63,.48,.89,.26,jumpLip,.9]) {
        const d = start+u*(end-start)
        assert.ok(sampleJump(track,d,0,a))
        assert.equal(a.airborne,u>jumpLip && u<.9)
        for (const lap of [-1,1,2]) {
          assert.ok(sampleJump(copy,d+lap*track.length,65,b))
          assert.equal(a.airborne,b.airborne)
          assert.equal(isAirborne(copy,d+lap*track.length),a.airborne)
          assert.ok(Math.abs(a.pitch-b.pitch)<1e-9 && Math.abs(a.lift-b.lift)<1e-9)
        }
      }
      assert.equal(sampleJump(copy,end+2*track.length,44,b),false)
      assert.deepEqual(b,makeJumpPose())
    }
  }
  for (const track of [...tracks,road624]) {
    assert.equal(makeJumpArt(track).children.length,0)
    assert.equal(sampleJump(track,450,40,a),false)
    assert.deepEqual(a,makeJumpPose())
  }
})

test('one solid lit mesh per ramp carries the full road width and ends at the launch tangent', () => {
  const ray = new Raycaster(), down = new Vector3(0,-1,0)
  const pose = makeJumpPose()
  for (const track of racingTracks) {
    const art = makeJumpArt(track)
    const {jumps} = raceStunts(track)
    assert.equal(art.children.length,jumps.length)
    for (const [i,{start,end}] of jumps.entries()) {
      const mesh = art.children[i]
      assert.ok(mesh instanceof Mesh)
      const {geometry} = mesh
      assert.ok(geometry.index.count/3<4500 && geometry.groups.length===0)
      assert.ok(geometry.attributes.silk.array.some((x:number)=>x>1))
      for (const name of ['position','normal','silk']) {
        assert.ok(geometry.attributes[name].array.every(Number.isFinite))
      }
      const length = jumpLip*(end-start)
      for (const x of [0,track.width/2+1,-track.width/2-1]) {
        for (const t of [.015,.42,.77,.965,1.15]) {
          const d = start+length*t
          const frame = track.at(d)
          sampleJump(track,d,44,pose,frame,x)
          const top = frame.position.clone().addScaledVector(frame.right,x)
          top.y+=20
          ray.set(top,down)
          const hit = ray.intersectObject(mesh,false)[0]
          if (t>1) {
            assert.ok(!hit && pose.airborne)
            continue
          }
          assert.ok(hit && !pose.airborne)
          assert.ok(Math.abs(hit.point.y-frame.position.y-pose.lift)<.022,track.id)
          if (t>.1) {
            const heading = frame.forward.clone().applyAxisAngle(frame.right,pose.pitch)
            assert.ok(Math.abs(heading.dot(hit.normal!))<.02,track.id)
          }
        }
      }
    }
  }
})

test('only the flight ramp gilds the chevron arm and lip lenses on the five-pin side', () => {
  for (const track of racingTracks) {
    const plain = makeJumpArt(track)
    const lit = makeJumpArt(track,true)
    const [pin] = flightPrizes(track)
    assert.equal(lit.children.length,plain.children.length)
    let marked = 0
    for (const [i,{start,end}] of raceStunts(track).jumps.entries()) {
      const mesh = lit.children[i] as Mesh
      const base = (plain.children[i] as Mesh).geometry
      const {silk,position,uv} = mesh.geometry.attributes
      const ordinary = base.attributes.silk
      assert.equal(mesh.material,(lit.children[0] as Mesh).material)
      assert.equal(mesh.geometry.groups.length,0)
      assert.deepEqual(mesh.geometry.index!.array,base.index!.array)
      assert.deepEqual(position.array,base.attributes.position.array)
      if (pin.distance<start || pin.distance>end) {
        assert.deepEqual(silk.array,ordinary.array)
        continue
      }

      // Measure the actual deck in the driver's frame, including shoulders.
      const lip = track.at(start+jumpLip*(end-start))
      const lateral = (j:number)=>new Vector3().fromBufferAttribute(position,j)
        .sub(lip.position).dot(lip.right)
      const side = Math.sign(pin.lateral)
      let lenses = 0, edge = 0
      for (let j=0;j<silk.count;j++) {
        if (ordinary.getW(j)===1 && uv.getY(j)===1 && uv.getX(j)===1) {
          edge = lateral(j)*silk.getW(j)
        }
        if (silk.getX(j)===ordinary.getX(j)) continue
        assert.ok(silk.getX(j)>ordinary.getX(j))
        assert.ok(side*lateral(j)>0 && Math.abs(lateral(j)-pin.lateral)<pin.reach,track.id)
        lenses++
      }
      assert.ok(lenses>0,track.id)
      assert.ok(Math.abs(edge-(pin.lateral-side*(pin.reach-.3)))<.002,track.id)
      marked++
    }
    assert.equal(marked,1,track.id)
  }
})

test('the deck shader filters the signed flight lane within the existing chevrons',()=>{
  const mesh = makeJumpArt(racingTracks[0],true).children[0] as Mesh
  const material = mesh.material
  assert.ok(!Array.isArray(material))
  const shader = {...ShaderLib.standard} as Parameters<typeof material.onBeforeCompile>[0]
  material.onBeforeCompile(shader,{} as WebGLRenderer)
  assert.match(shader.vertexShader,/lamps=silk/)
  assert.match(shader.fragmentShader,/across=deckUV.x\*2\.-1\./)
  assert.match(shader.fragmentShader,/smoothstep\(abs\(lamps.a\)-ax,abs\(lamps.a\)\+ax,across\*sign\(lamps.a\)\)/)
  assert.match(shader.fragmentShader,/paint\*face\*mix\(.*gleam\)/)
})
