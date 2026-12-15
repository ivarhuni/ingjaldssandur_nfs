import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { warmField } from '../src/warm-field'
import { Stage } from '../src/stage'
import { road624 } from '../src/road-624'

for (const fails of [false, true]) {
  test('field warm-up restores visibility, counts and clipping after ' + (fails ? 'an interrupted' : 'a successful') + ' draw', () => {
    const scene = new T.Scene()
    const camera = new T.Camera()
    const field = new T.Group()
    const hidden = new T.Group()
    const light = new T.PointLight()
    const scenery = new T.Mesh()
    const dust = new T.Mesh(new T.InstancedBufferGeometry())
    const ring = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 4)
    const cars = new T.InstancedMesh(new T.BoxGeometry(), new T.MeshBasicMaterial(), 4)
    hidden.visible = light.visible = scenery.visible = false
    cars.frustumCulled = false
    ring.count = dust.geometry.instanceCount = 0
    hidden.add(ring, dust, light)
    field.add(hidden, cars)
    scene.add(field, scenery)
    let draws = 0
    let testing = fails
    const box = new T.Vector4(11, 12, 320, 256)
    const renderer = {
      getScissorTest: () => testing,
      getScissor: (target:T.Vector4) => target.copy(box),
      setScissorTest: (v:boolean) => { testing = v },
      setScissor: (x:T.Vector4|number,y:number,w:number,h:number) =>
        typeof x === 'number' ? box.set(x,y,w,h) : box.copy(x),
      render(s:T.Scene,c:T.Camera) {
        draws++
        assert.equal(s,scene)
        assert.equal(c,camera)
        assert.ok(testing && hidden.visible && !light.visible && !scenery.visible)
        assert.deepEqual(box.toArray(),[0,0,1,1])
        assert.equal(scenery.frustumCulled,false)
        assert.deepEqual([ring.count,dust.geometry.instanceCount,cars.count],[1,1,4])
        if(fails) throw new Error('draw interrupted')
      }
    } as unknown as T.WebGLRenderer
    const warm = () => warmField(renderer,scene,camera,field)
    if(fails) assert.throws(warm,/draw interrupted/)
    else warm()
    assert.equal(draws,1)
    assert.equal(testing,fails)
    assert.deepEqual(box.toArray(),[11,12,320,256])
    assert.deepEqual([hidden.visible,light.visible,scenery.visible,field.visible],[false,false,false,true])
    assert.deepEqual([scenery.frustumCulled,ring.frustumCulled,cars.frustumCulled],[true,true,false])
    assert.deepEqual([ring.count,dust.geometry.instanceCount,cars.count],[0,0,4])
  })
}

for(const immediate of [true,false]) {
  test('the field queues each material batch before first use with a '+(immediate?'gameplay':'film')+' camera',()=>{
    const calls:string[]=[]
    const scene=new T.Scene(), view=new T.Camera(), rig=new T.Group()
    rig.visible=false
    // Stand in for the WebGL context, keeping the Stage entry points and
    // the real clipped render logic. No GPU or document is needed in Node.
    const stage:Stage=Object.assign(Object.create(Stage.prototype),{
      scene,view,p:{motion:true,quality:'medium'},ratio:1.2,desiredRatio:1.2,world:new T.Group(),road:new T.Group(),
      landscape(){},landscapeView(){calls.push('drive')},
      shadows:{prepare(root:T.Object3D){calls.push(root===scene?'ground shadows':'rig shadows')}},
      canvas:{
        compile(object:T.Object3D,camera:T.Camera,target?:T.Scene){
          assert.equal(camera,view)
          if(object===scene) {
            assert.equal(scene.children.length,0)
            calls.push('landscape')
          } else {
            assert.equal(target,scene)
            assert.equal(object.parent,scene)
            assert.equal(object.children[0],rig)
            assert.equal(rig.visible,false)
            calls.push('vehicles')
          }
        },
        getContext:()=>({flush(){calls.push('flush')}}),
        getScissorTest:()=>false,getScissor:(v:T.Vector4)=>v,setScissorTest(){},setScissor(){},
        render(){assert.equal(rig.visible,true);calls.push('clipped')}
      }
    })
    const root=stage.field(road624,'day')
    root.add(rig)
    const draw=()=>stage.drawField(new T.Vector3(),new T.Vector3(),60,1/60)
    if(immediate) draw()
    stage.prepareField(root)
    draw()
    draw()
    assert.deepEqual(calls,[
      'ground shadows','landscape','flush','rig shadows','vehicles','flush',
      ...(immediate?['drive']:[]),'clipped','flush','drive','drive'
    ])
    assert.equal(rig.visible,false)
  })
}
