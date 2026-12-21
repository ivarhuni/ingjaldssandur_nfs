import assert from 'node:assert/strict'
import { test } from 'node:test'
import { type Color, Mesh, Raycaster, ShaderMaterial, Vector3 } from 'three'
import { makeCabin } from '../src/cutscenes/cabin'
import { iFyrra } from '../src/cutscenes/i-fyrra'

test('the five lamp uniforms repeat a short string of lights and go dark with no bulbs',()=>{
  const glow=(colours:number[])=>{
    const pane=makeCabin(colours).root.getObjectByName('Cabin · glass')
    assert.ok(pane instanceof Mesh && pane.material instanceof ShaderMaterial)
    return pane.material.uniforms.hues.value.map((c:Color)=>c.getHex())
  }
  const warm=0xff923a, green=0xa7e846
  assert.deepEqual(glow([warm,green,warm]),[warm,green,warm,warm,green])
  assert.deepEqual(glow([]),[0,0,0,0,0])
  assert.deepEqual(glow([1,2,3,4,5,6]),[1,2,3,4,5])
})

test('both sight lines stay clear under the festoon strip through the whole wink shot',()=>{
  const cabin=makeCabin([0xffcf70,0x6584ff,0xff3355,0x43ff66,0xfa78ea])
  const pane=cabin.root.getObjectByName('Cabin · glass')
  assert.ok(pane instanceof Mesh && pane.material instanceof ShaderMaterial)
  const {time,clearBand}=pane.material.uniforms
  const band=clearBand.value
  assert.ok(0<band.x && band.x<band.y && band.y<band.z && band.z<band.w && band.w<.8)
  const shot=iFyrra.shots.find(s=>s.cam.kind==='close' && s.props?.includes('cabin'))!
  const {from,to}=shot.cam
  assert.ok(from && to)
  const ray=new Raycaster()
  for (let i=0;i<=8;i++) {
    const u=i/8, t=shot.t0+u*shot.dur
    cabin.frame(t)
    assert.equal(time.value,t)
    const eye=new Vector3().fromArray(from).lerp(new Vector3().fromArray(to),u)
    for(const seat of Object.values(cabin.seats)) {
      ray.set(eye,seat.clone().sub(eye).normalize())
      const hit=ray.intersectObject(pane)[0]
      assert.ok(hit?.uv && hit.normal)
      assert.ok(hit.uv.y>=band.y && hit.uv.y<=band.z,`t=${t}, height=${hit.uv.y}`)
      assert.ok(Math.abs(hit.normal.dot(ray.ray.direction))>=.52)
    }
  }
})
