import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { InstancedMesh, LessEqualDepth, Matrix4, ShaderLib, ShaderMaterial, Vector3, type RenderItem } from 'three'
import { solidOrder } from '../src/draw-order'
import { cars, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { Shadows } from '../src/shadows'
import { Race } from '../src/race'
import { Motion } from '../src/replay'
import { makeRoad, setStartLights, updateRoad } from '../src/road'
import { road624 } from '../src/road-624'
import { racingTracks, tracks } from '../src/tracks'
import { makeVehicle } from '../src/vehicle'

function signs(t:TestContext) {
  // Provide the sign painters with a canvas. The actual printed faces are
  // checked separately in the WebGL harness with the HUD overlaid.
  const context = new Proxy({
    createRadialGradient:()=>({addColorStop(){}}),
  },{get:(target,key)=>Reflect.get(target,key) ?? (()=>{})})
  Object.assign(globalThis,{
    document:{createElement:()=>({getContext:()=>context})},Path2D:class {},
  })
  t.after(()=>{
    Reflect.deleteProperty(globalThis,'document')
    Reflect.deleteProperty(globalThis,'Path2D')
  })
}

test('one signal bank lights centre out and bottom up, then holds through pause and retry',t=>{
  signs(t)
  for (const track of [tracks[0],road624]) {
    const road=makeRoad(track,'rain')
    const signals=road.getObjectByName('Start signals')
    assert.ok(signals instanceof InstancedMesh && signals.material instanceof ShaderMaterial)
    const tiers=Array.from(signals.geometry.attributes.tier.array)
    assert.deepEqual(tiers,[2,1,0,1,2,0,1,2,0,1,2,...(track===road624?[0,1,2]:[])])
    const m=new Matrix4()
    if (track===road624) {
      const pilot=track.at(14.5)
      const base=pilot.position.addScaledVector(pilot.right,5.41)
      for (let i=0;i<3;i++) {
        signals.getMatrixAt(i+11,m)
        const eye = new Vector3().setFromMatrixPosition(m).sub(base)
        assert.ok(Math.abs(eye.y - 1.82 - i*.83)<.0001)
        assert.ok(Math.abs(eye.dot(pilot.right))<.0001)
        assert.ok(Math.abs(Math.hypot(eye.x,eye.z)-.728)<.0001)
      }
    }
    const {signalCount,lampAge}=signals.material.uniforms
    assert.equal(signalCount.value,3)
    for(const phase of [2,1,0,3]){
      setStartLights(road,phase)
      assert.equal(signalCount.value,phase)
      assert.equal(lampAge.value,0)
      updateRoad(road,.125)
      setStartLights(road,phase===0?0:phase-.2)
      updateRoad(road,0)
      updateRoad(road,NaN)
      assert.equal(lampAge.value,.125)
      updateRoad(road,0,false)
      assert.equal(lampAge.value,2)
    }
  }
})

test('the hanging housing clears the wide tractor camera on all eleven circuit grades',t=>{
  signs(t)
  const matrix = new Matrix4(), centre = new Vector3(), size = new Vector3()
  for (const track of tracks) {
    const gate = track.at(0)
    let underside=Infinity
    makeRoad(track).traverse(mesh=>{
      if (!(mesh instanceof InstancedMesh) || mesh.name!=='steel') return
      for(let i=0;i<mesh.count;i++){
        mesh.getMatrixAt(i,matrix)
        centre.setFromMatrixPosition(matrix).sub(gate.position)
        size.setFromMatrixScale(matrix)
        if(Math.abs(centre.dot(gate.right)) < .1 && centre.length()<8 && size.x>2.8 && centre.y>4)
          underside=Math.min(underside,centre.y-size.y/2)
      }
    })
    assert.ok(Number.isFinite(underside))
    // Cross the full width of the underhung pod with camera motion off.
    // This is the highest regular approach with no crest or impact kick.
    for(let step=0;step<=50;step++) {
      const frame=track.at(8.8+step*.05)
      const eye=frame.position.addScaledVector(frame.forward,-10.3).sub(gate.position)
      assert.ok(underside-(eye.y+4.95)>.35,track.id)
    }
  }
})

test('revving on the grid loads the body spring, holds for a photo and settles without moving the car',()=>{
  for(const model of [cars[0],cars.find(c=>c.id==='massey-max')!]) {
    const tune = makeTune(model)
    function blip(hz:number) {
      const race = new Race(tracks[0],model,tune,false,'club')
      const motion = new Motion(race)
      const car = makeVehicle(model,tune)
      const input = {throttle:1,brake:0,steer:0,boost:false,handbrake:false,clutch:0,shiftUp:false,shiftDown:false,reset:false}
      const angles:number[]=[]
      for(let i=0;i<hz*2;i++){
        input.throttle=+(i<hz)
        for(let tick=0;tick<120/hz;tick++){
          motion.beforeTick()
          race.step(1/120,input)
        }
        const view = motion.view(.5)
        assert.equal(view.rpm,race.rpm)
        assert.equal(view.player.distance,-17)
        assert.equal(view.player.speed,0)
        car.update(1/hz,0,0,false,false,true,0,view.rpm)
        const angle=car.lamps.frame.rotation.z
        car.update(0,0,0,false,false,true,0,view.rpm)
        assert.equal(car.lamps.frame.rotation.z,angle)
        angles.push(angle)
      }
      assert.ok(Math.max(...angles)>.004 && Math.max(...angles)<.018)
      assert.ok(Math.min(...angles)<-.004)
      assert.ok(Math.abs(angles[hz-1])<.0002)
      car.update(.04,0,0,false,false,true,0,5800)
      car.resetMotion!()
      car.update(0,0,0,false,false,true,0,900)
      assert.equal(car.lamps.frame.rotation.z,0)
      return Math.max(...angles)
    }
    const reference = blip(120)
    for (const hz of [30,60]) assert.ok(Math.abs(blip(hz)-reference)<.0004)
  }
})

test('high circuit signs share a distance fade without dimming any starting lights',t=>{
  signs(t)
  t.after(()=>activateGraphics({quality:'low'}))
  const saebol = racingTracks.find(track=>track.id==='saebol-1')!
  function inspect(track: typeof saebol, quality: 'high' | 'low') {
    activateGraphics({quality})
    const road = makeRoad(track,'rain')
    Shadows.prepare(road)
    function read(name:string) {
      const mesh = road.getObjectByName(name)
      assert.ok(mesh instanceof InstancedMesh && !Array.isArray(mesh.material))
      const shader = {vertexShader:ShaderLib.basic.vertexShader,uniforms:{} as Record<string,{value:number}>}
      Reflect.apply(mesh.material.onBeforeCompile,mesh.material,[shader,null])
      return {mesh,shader}
    }
    let supports = 0
    road.traverse(node=>{
      if (node instanceof InstancedMesh && node.name==='Turn panels') {
        assert.ok(node.castShadow)
        supports += node.count
      }
    })
    return {face:read('direction'),halo:read('halos'),supports}
  }
  const {face,halo,supports} = inspect(saebol,'high')
  assert.equal(supports,face.mesh.count*2)
  const first = halo.shader.uniforms.firstTurn.value
  assert.equal(face.shader.uniforms.firstTurn.value,0)
  assert.equal(first,halo.mesh.count-face.mesh.count)
  assert.equal(first,halo.shader.uniforms.firstSignal.value+halo.shader.uniforms.signalLenses.value)
  assert.match(halo.shader.vertexShader,/vec3 power = ignition/)
  for (const {shader} of [face,halo]) {
    assert.match(shader.vertexShader,/smoothstep\(160\.,290\.,rangeToTurn\)/)
    assert.ok(shader.vertexShader.indexOf('rangeToTurn') < shader.vertexShader.indexOf('#include <project_vertex>'))
  }
  assert.equal(face.mesh.castShadow,false)
  const low = inspect(saebol,'low')
  assert.deepEqual(face.mesh.instanceMatrix.array,low.face.mesh.instanceMatrix.array)
  assert.deepEqual(halo.mesh.instanceMatrix.array,low.halo.mesh.instanceMatrix.array)
  for(const other of [low,inspect(road624,'high')]) {
    assert.equal(other.supports,0)
    assert.equal(other.face.mesh.castShadow,true)
    assert.equal(other.face.shader.uniforms.firstTurn,undefined)
    assert.equal(other.halo.shader.uniforms.firstTurn,undefined)
  }
})

test('printed road signs and lights win depth ties with steel in either shader order',t=>{
  signs(t)
  activateGraphics({quality:'high'})
  t.after(()=>activateGraphics({quality:'low'}))
  for(const track of [road624,tracks.find(site=>site.id==='airport')!,racingTracks.find(site=>site.id==='saebol-1')!]) {
    const road=makeRoad(track,'day')
    const panels:InstancedMesh[]=[]
    const faces:InstancedMesh[]=[]
    road.traverse(node=>{
      if(!(node instanceof InstancedMesh))return
      if(node.name==='steel'||node.name==='Turn panels')panels.push(node)
      if(/^(Locality • |Road 624 · (approaches|finish)|Distance to runway end|Switchback braking distances|direction$|nameplate$|lenses$|Start signals$)/.test(node.name))faces.push(node)
    })
    assert.ok(panels.length)
    const names=faces.map(face=>face.name)
    for(const name of ['direction','nameplate','Start signals','lenses']) assert.ok(names.includes(name),name)
    if(track===road624) {
      for(const name of ['Road 624 · approaches','Road 624 · finish','Switchback braking distances'])assert.ok(names.includes(name),name)
    } else {
      assert.ok(names.some(name=>name.startsWith('Locality • ')))
      if(track.id==='airport')assert.ok(names.includes('Distance to runway end'))
    }
    for(const face of faces) {
      assert.ok(!Array.isArray(face.material))
      assert.ok(face.material.depthTest)
      assert.equal(face.material.depthFunc,LessEqualDepth)
      for(const panel of panels)for(const first of [face,panel]) {
        const compare=solidOrder({get:m=>({currentProgram:{id:m===first.material?1:2}})})
        const item=(mesh:InstancedMesh)=>({material:mesh.material,renderOrder:mesh.renderOrder,groupOrder:0,z:.999,id:mesh.id} as RenderItem)
        assert.ok(compare(item(panel),item(face))<0,face.name+' on '+track.id)
      }
    }
  }
})
