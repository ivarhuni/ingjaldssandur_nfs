import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { GridDetail } from '../src/grid-detail'
import { Race } from '../src/race'
import { racingTracks } from '../src/tracks'
import { valleyReflections } from '../src/valley-reflections'

const grid=()=>new GridDetail(new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'pro'))
test.afterEach(()=>activateGraphics({quality:'low'}))

test('the distant towing eye stays bright and both pipe rims surround recessed throats',()=>{
  activateGraphics({quality:'high'})
  const detail=grid()
  for(const [i,car] of cars.filter(isTractor).entries()) {
    const {root,lamps}=detail.rival(car,i+1)
    root.updateMatrixWorld()
    const shell=root.getObjectByName('Distant rival')!
    const stripe=root.getObjectByName('Pinstripes')
    assert.ok(stripe instanceof T.Mesh)
    const probe=(x:number,y:number)=>new T.Raycaster(
      new T.Vector3(x,y,3),new T.Vector3(0,0,-1)
    ).intersectObject(shell,false)[0]
    const eyeY=root.getObjectByName('Rear spindle')!.position.y-.302
    const ring=probe(.088,eyeY)
    assert.ok(Math.abs(ring.uv!.x+stripe.material.roughness)<1e-5,car.id)
    assert.ok(Math.abs(ring.uv!.y-stripe.material.metalness)<1e-5,car.id)
    assert.ok(ring.point.z>probe(0,eyeY).point.z+.02,car.id)
    const [x,y]=lamps.exhaust
    for(const side of [-1,1]) {
      const bore=probe(side*x,y)
      assert.ok(bore.point.z<2.075,car.id)
      const lip=probe(side*x,y+(car.id==='massey-max' ? .145 : .098))
      assert.ok(lip.point.z>bore.point.z+.02,car.id)
    }
  }
})

test('all five High tractor rivals use the near sky and ridge on their painted panels',()=>{
  activateGraphics({quality:'high'})
  const renderer={
    coordinateSystem:T.WebGLCoordinateSystem,xr:{enabled:false},
    getRenderTarget:()=>null,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(){},render(){}
  } as unknown as T.WebGLRenderer
  const scene=valleyReflections(renderer,new T.Group(),racingTracks[0],'rain')
  const detail=grid()
  for(const [i,car] of cars.filter(isTractor).entries()) {
    const {root}=detail.rival(car,i+1)
    const shell=root.getObjectByName('Distant rival')
    assert.ok(shell instanceof T.Mesh && shell.material instanceof T.MeshStandardMaterial)
    const {uv,lamp,position,normal}=shell.geometry.attributes
    const near=root.getObjectByName('Coach enamel')
    assert.ok(near instanceof T.Mesh)
    let coat=0,steel=0,roof=0
    for(let j=0;j<position.count;j++) {
      if(uv.getX(j)>-5) continue
      assert.equal(lamp.getX(j),0)
      if(uv.getY(j)<0) {
        assert.ok(Math.abs(-uv.getY(j)-near.material.metalness)<1e-5)
        assert.ok(Math.abs(-uv.getX(j)-5-near.material.roughness)<1e-5)
        coat++
        if(position.getY(j)>2 && normal.getY(j)>.85) roof++
      } else if(uv.getY(j)>.75) steel++
    }
    assert.ok(coat>0 && steel>0,car.id)
    if(car.id!=='massey-rally') assert.ok(roof>0,car.id)
    assert.equal(shell.geometry.groups.length,0)
    scene.apply(root)
    const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
    shell.material.onBeforeCompile(shader,renderer)
    assert.equal(shader.defines?.FIELD_TRACTOR,1)
    assert.equal(shader.uniforms.paintedSky.value,scene.sky)
    assert.equal(shader.uniforms.ridgeAngles.value,scene.ridge)
    assert.equal(shader.uniforms.roadStation.value,scene.station.value)
    assert.equal(shader.uniforms.packLamp,undefined)
    assert.ok(shader.uniforms.rivalBrake && shader.uniforms.tractorHubs)
  }
  scene.dispose()
})

test('lighter models and road rivals retain their own reflection paths',()=>{
  const tractor=cars.find(isTractor)!
  for(const graphics of [{model:'medium'},{shader:'low'},{}] as const) {
    activateGraphics({quality:'high',graphics})
    const car=Object.keys(graphics).length ? tractor : cars[0]
    const body=grid().rival(car,1).root.getObjectByName('Distant rival')
    assert.ok(body instanceof T.Mesh)
    assert.equal(body.material.userData.tractorPanels,undefined)
  }
})

test('the tinted Rally and Max cabs keep each flat pane and its own surface normal',()=>{
  activateGraphics({quality:'high'})
  const detail=grid()
  for(const [i,car] of cars.filter(isTractor).entries()) {
    const {root,lamps}=detail.rival(car,i+1)
    const shell=root.getObjectByName('Distant rival')
    assert.ok(shell instanceof T.Mesh)
    const glass=lamps.frame.getObjectByName('Polarized glass')
    const {uv,normal}=shell.geometry.attributes
    const tinted=car.id==='massey-rally'||car.id==='massey-max'
    let count=0
    for(let j=0;j<uv.count;j++) {
      if(uv.getX(j)>-6.5) continue
      assert.ok(tinted && glass instanceof T.Mesh && !glass.material.transparent)
      assert.ok(Math.abs(-uv.getX(j)-7-glass.material.roughness)<1e-5)
      assert.ok(Math.abs(uv.getY(j)-glass.material.metalness)<1e-5)
      const expected=new T.Vector3().fromBufferAttribute(glass.geometry.attributes.normal,count++)
      assert.ok(expected.distanceTo(new T.Vector3().fromBufferAttribute(normal,j))<1e-5)
    }
    if(tinted) {
      assert.ok(glass instanceof T.Mesh)
      assert.equal(count,glass.geometry.attributes.position.count)
    } else assert.equal(count,0)
    assert.equal(shell.children.length,car.id==='massey-super'?1:0)
  }
})

test('clear Super windows stay on their own sprung cab across the detail switch',()=>{
  const model=cars.find(c=>c.id==='massey-super')!
  activateGraphics({quality:'high'})
  const detail=grid()
  const a=detail.rival(model,1), b=detail.rival(model,2)
  const glass=a.lamps.frame.getObjectByName('Polarized glass')
  const panes=a.root.getObjectByName('Distant cab glass')
  const other=b.root.getObjectByName('Distant cab glass')
  assert.ok(glass instanceof T.Mesh && panes instanceof T.Mesh && other instanceof T.Mesh)
  assert.equal(panes.parent,a.root.getObjectByName('Distant rival'))
  assert.equal(panes.matrix,a.lamps.frame.matrix)
  assert.equal(panes.geometry,glass.geometry)
  assert.equal(panes.material,glass.material)
  assert.ok(panes.material.transparent && !panes.material.depthWrite)
  assert.notEqual(panes.material,other.material)
  assert.notEqual(panes.matrix,other.matrix)
  a.root.position.set(18,2,25)
  a.root.rotation.y=.7
  a.root.getObjectByName('Racing detail')!.visible=false
  panes.parent!.visible=true
  const before=panes.matrix.clone()
  for(let step=0;step<12;step++) {
    a.update(1/60,22,.75,true,false)
    a.root.updateMatrixWorld()
    assert.ok(glass.matrixWorld.equals(panes.matrixWorld))
  }
  assert.ok(!panes.matrix.equals(before))
  for(const graphics of [{model:'medium'},{shader:'low'}] as const) {
    activateGraphics({quality:'high',graphics})
    assert.equal(grid().rival(model,1).root.getObjectByName('Distant cab glass'),undefined)
  }
})
