import assert from 'node:assert/strict'
import test from 'node:test'
import { Float32BufferAttribute, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, ShaderLib, Sprite, Vector3, type WebGLRenderer } from 'three'
import { cars, isTractor, makeTune } from '../src/cars'
import { activateGraphics } from '../src/graphics'
import { GridDetail } from '../src/grid-detail'
import { Race } from '../src/race'
import { caliper, rimCell, samplePanels } from '../src/rival-panels'
import { bonnetHalos } from '../src/rival-glow'
import { racingTracks } from '../src/tracks'

const grid=()=>new GridDetail(new Race(racingTracks[0],cars[0],makeTune(cars[0]),false,'pro'))

test('panel reduction keeps opposite seams separate, the original winding and each thin ring',()=>{
  const vertices:number[]=[], indices:number[]=[]
  const first=7
  samplePanels([{start:2,cols:25,rows:11},{start:314,cols:20,rows:2}],'Bodywork',
    first,indices,i=>vertices.push(i))
  const split=vertices.indexOf(314)
  assert.ok(split>0 && split<312)
  for(const corner of [2,27,288,313]) assert.ok(vertices.includes(corner))
  assert.deepEqual(vertices.slice(split),Array.from({length:63},(_,i)=>314+i))
  for(let i=0;i<indices.length;i+=3) {
    const face=indices.slice(i,i+3).map(j=>vertices[j-first])
    const [a,b,c]=face
    const strip=a>=314
    assert.ok(face.every(j=>Number.isInteger(j) && (j>=314)===strip))
    const stride=strip?21:26
    const x=(v:number)=>(v-(strip?314:2))%stride
    assert.ok((x(b)-x(a))*(c-a)-(x(c)-x(a))*(b-a)>0)
  }
})

test('rims retain separate spokes and brake patches face outward on both axles and sides',()=>{
  const pos=new Float32BufferAttribute([1,.55,0,1,0,.55,1,.78,0,-1,.55,0],3)
  assert.equal(new Set([0,1,2,3].map(i=>rimCell(pos,i))).size,4)
  const edge=new Float32BufferAttribute([.9,.55,.010,.9,.55,.011],3)
  assert.equal(rimCell(edge,0),rimCell(edge,1))
  assert.notEqual(rimCell(edge,0,true),rimCell(edge,1,true))
  for(const side of [-1,1]) for(const axle of [-1,1]) {
    const matrix=new Matrix4().makeScale(side*.12,.36,.36).setPosition(0,0,axle)
    const points:Vector3[]=[], index:number[]=[]
    caliper(matrix,0,index,(p,n)=>{
      assert.equal(Math.sign(n.x),side)
      assert.ok((p.z-axle)*axle<0)
      points.push(p.clone())
    })
    for(let i=0;i<index.length;i+=3) {
      const [a,b,c]=index.slice(i,i+3).map(j=>points[j])
      assert.equal(Math.sign(b.clone().sub(a).cross(c.clone().sub(a)).x),side)
    }
  }
})

test('High road rivals retain independent brake signals in one batch with packed surface data',t=>{
  activateGraphics({quality:'high'})
  t.after(()=>activateGraphics({quality:'low'}))
  const detail=grid()
  for(const [i,car] of cars.entries()) {
    const model=detail.rival(car,i+1)
    const body=model.root.getObjectByName('Distant rival')
    assert.ok(body instanceof Mesh && body.material instanceof MeshStandardMaterial)
    const {position,normal,color,uv,lamp}=body.geometry.attributes
    if(isTractor(car)||car.id==='motorbike') {
      assert.equal(lamp.itemSize,1)
      continue
    }
    assert.ok(lamp.array instanceof Uint8Array && lamp.itemSize===4)
    for(const attr of [normal,color,uv,lamp]) assert.equal(attr.count,position.count)
    assert.ok(normal.array.every(Number.isFinite))
    assert.ok(body.geometry.index.array.every((j:number)=>j<position.count))
    const surfaces=new Set<number>()
    for(let j=0;j<lamp.count;j++) surfaces.add(lamp.getW(j))
    assert.ok(surfaces.has(1) && surfaces.has(2),car.id)
    const shader={...ShaderLib.standard,uniforms:{}} as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
    body.material.onBeforeCompile(shader,{} as WebGLRenderer)
    assert.equal(shader.uniforms.rivalBody.value,model.lamps.frame.matrix)
    for(const [part,key] of [['Stop lamps','rivalStop'],['Running lamps','rivalRunning']]) {
      const lens=model.root.getObjectByName(part)
      assert.ok(lens instanceof Mesh,car.id)
      assert.equal(shader.uniforms[key].value,lens.material.color)
    }
    for(let j=0;j<lamp.count;j++) {
      if(lamp.getX(j)===3 || lamp.getX(j)===4)
        assert.ok(color.getX(j)===1 && color.getY(j)===1 && color.getZ(j)===1)
    }
    assert.ok(detail.glow)
    assert.equal(shader.uniforms.rivalBeam,undefined)
    assert.doesNotMatch(shader.fragmentShader,/rivalBeam/)
    assert.ok(shader.uniforms.cabinSeats,car.id)
    assert.equal(shader.uniforms.backlitHatch.value, Number(car.id === 'cx30'), car.id)
    const pane=model.lamps.frame.getObjectByName('Privacy glass')
    assert.ok(pane instanceof Mesh && pane.material.userData.uprightGlass,car.id)
    const close={...ShaderLib.standard,uniforms:{}} as Parameters<MeshStandardMaterial['onBeforeCompile']>[0]
    pane.material.onBeforeCompile(close,{} as WebGLRenderer)
    assert.deepEqual(close.uniforms.cabinSeats.value,shader.uniforms.cabinSeats.value)
    assert.deepEqual(close.uniforms.cabinBox.value,shader.uniforms.cabinBox.value)
    assert.equal(shader.defines?.RIVAL_PANELS,1)
  }
})

test('Series III rival keeps separate glazing for the sliding doors, quarters and split screen',t=>{
  activateGraphics({quality:'high'})
  t.after(()=>activateGraphics({quality:'low'}))
  const car=cars.find(c=>c.id==='rover')!
  const model=grid().rival(car,1)
  for(const name of ['Privacy glass','Distant rival']) {
    const mesh=model.root.getObjectByName(name)
    assert.ok(mesh instanceof Mesh)
    const {position,normal,uv,lamp}=mesh.geometry.attributes
    const panes=new Set<string>()
    for(let i=0;i<uv.count;i++) {
      if((lamp && lamp.getW(i)!==2) || uv.getX(i)<1) continue
      const x=position.getX(i), z=position.getZ(i)
      assert.ok(Math.abs(x)<.85,'exclude mirrors')
      assert.ok(position.getY(i)>1.2 && position.getY(i)<1.75,'exclude lights and trim')
      const side=x>0 ? 'right' : 'left'
      if(Math.abs(normal.getX(i))>.45) panes.add(side+(z>.4 ? ' quarter' : ' door'))
      else if(z<0) panes.add(side+' screen')
      else panes.add(Math.abs(x)<.4 ? 'gate' : side+' corner')
    }
    assert.equal(panes.size,9,name)
  }
})

test('a lower model or shader setting retains the lightweight rival path',t=>{
  t.after(()=>activateGraphics({quality:'low'}))
  for(const graphics of [{model:'medium'},{shader:'low'}] as const) {
    activateGraphics({quality:'high',graphics})
    const detail=grid()
    const body=detail.rival(cars[0],1).root.getObjectByName('Distant rival')
    assert.equal(detail.glow,undefined)
    assert.ok(body instanceof Mesh)
    assert.equal(body.geometry.attributes.lamp.itemSize,1)
    assert.equal(body.material.userData.rivalPanels,undefined)
  }
})

test('by day a rival has no halo on its bonnet either, and keeps those behind',t=>{
  activateGraphics({quality:'high'})
  t.after(()=>activateGraphics({quality:'low'}))
  // Twice: the second race takes the car of the first out of the store.
  for(const light of ['day','sunset','day'] as const) {
    const detail=grid(), car=detail.rival(cars[1],1), glow=detail.glow!, camera=new PerspectiveCamera(), mesh=glow.under(light)
    // What Stage.finishVehicle does with every car once the grid has it.
    if(!bonnetHalos(light)) for(const halo of car.root.getObjectsByProperty('name','Headlight glow')) halo.visible=false
    // He looks back at it: it comes towards the lens.
    car.root.position.set(1,0,-10)
    car.root.rotation.y=Math.PI
    car.update(.12,24,0,true,false,true)
    glow.update(camera)
    // By day the two behind, which the car itself covers. At sunset the two that look into the lens.
    assert.equal(mesh.geometry.instanceCount,2,light)
    const {centre}=mesh.geometry.attributes
    car.root.updateMatrixWorld()
    for(let i=0;i<2;i++) assert.equal(car.root.worldToLocal(new Vector3().fromBufferAttribute(centre,i)).z>0,light==='day',light)
    detail.release()
  }
})

test('the same rival glows track the sprung and baked lenses, braking, camera occlusion and retry',t=>{
  activateGraphics({quality:'high'})
  t.after(()=>activateGraphics({quality:'low'}))
  const detail=grid()
  const car=detail.rival(cars[1],1)
  const glow=detail.glow!
  const {mesh}=glow
  const camera=new PerspectiveCamera()
  car.root.position.set(1,0,-10)
  car.lamps.frame.position.y=.08
  car.update(.12,24,0,true,false,true)
  const sprites=car.lamps.frame.children.filter(o=>o instanceof Sprite)
  assert.equal(sprites.length,4)
  assert.ok(sprites.every(s=>!s.visible && s.material.map===mesh.material.map))
  const {centre,color}=mesh.geometry.attributes
  glow.update(camera)
  assert.equal(mesh.geometry.instanceCount,4)
  car.root.updateMatrixWorld()
  for(const [i,s] of sprites.entries()) {
    const p=new Vector3().fromBufferAttribute(centre,i)
    assert.ok(p.distanceTo(s.getWorldPosition(new Vector3()))<1e-5)
    assert.equal(color.getW(i),Math.fround(s.material.opacity))
  }
  car.root.getObjectByName('Racing detail')!.visible=false
  car.update(1/60,25,.3,true,false,true)
  glow.update(camera)
  for(const [i,s] of sprites.entries()) {
    const p=new Vector3().fromBufferAttribute(centre,i)
    assert.ok(p.distanceTo(s.getWorldPosition(new Vector3()))<1e-5)
  }
  car.root.visible=false
  glow.update(camera)
  assert.equal(mesh.visible,false)
  car.root.visible=true
  car.root.position.z=10
  glow.update(camera)
  assert.equal(mesh.geometry.instanceCount,0)
  car.root.position.z=-10
  car.resetMotion!()
  glow.update(camera)
  assert.ok(mesh.visible)
  const tail=sprites.findIndex(s=>s.name==='Taillight glow')
  assert.equal(color.getW(tail),Math.fround(.225))
})
