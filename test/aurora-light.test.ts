import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Group, Matrix4, Mesh, ShaderMaterial, Vector3 } from 'three'
import { auroraCar } from '../src/aurora-ghost'
import { cars, makeTune } from '../src/cars'

test('the aurora stays on the same panel through turns and elevation changes',()=>{
  const car=cars.find(c=>c.id==='cx30')!
  const shell=auroraCar(car,makeTune(car))
  const stage=new Group()
  stage.add(shell.root)
  const coatings=new Set<ShaderMaterial>()
  shell.root.traverse(node=>{
    if(node instanceof Mesh&&node.material instanceof ShaderMaterial&&node.material.uniforms.strength)
      coatings.add(node.material)
  })
  assert.equal(coatings.size,1,'one depth-writing coat for the entire vehicle')
  const [coat]=coatings
  assert.ok(coat.depthWrite&&!coat.transparent)
  const probe=new Vector3(.64,1.02,-.3)
  const inverse=coat.uniforms.shellFromWorld?.value
  assert.ok(inverse instanceof Matrix4)
  stage.position.set(30,0,-60)
  stage.rotation.y=.13
  for(const distance of [0,4,154,385,1841,7822,8750]) {
    shell.root.position.set(48+distance*.7,220-distance*.02,-distance*.8)
    shell.root.rotation.set(.18*Math.sin(distance),distance*.013,-.04)
    shell.shine(22,.79,.95)
    assert.equal(coat.uniforms.time.value,22)
    assert.equal(coat.uniforms.light.value,.79)
    assert.equal(coat.uniforms.shellFromWorld.value,inverse)
    const at=shell.root.localToWorld(probe.clone()).applyMatrix4(inverse)
    assert.ok(at.distanceTo(probe)<1e-9,'pattern drift at '+distance)
  }
})
