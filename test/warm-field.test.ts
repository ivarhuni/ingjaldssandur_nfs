import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { Stage } from '../src/stage'
import { road624 } from '../src/road-624'

for(const immediate of [true,false]) {
  test('the field queues each material batch before first use with a '+(immediate?'gameplay':'film')+' camera',()=>{
    const calls:string[]=[]
    const scene=new T.Scene(), view=new T.Camera(), rig=new T.Group()
    rig.visible=false
    // Stand in for the WebGL context, keeping the Stage entry points and
    // the real clipped render logic. No GPU or document is needed in Node.
    const stage:Stage=Object.assign(Object.create(Stage.prototype),{
      scene,view,p:{motion:true,quality:'medium'},ratio:1.2,desiredRatio:1.2,world:new T.Group(),road:new T.Group(),
      // Headlamps that hang on no car: this field is drawn by day.
      beams:[new T.Group(),new T.Group()],
      landscape(){},landscapeView(){calls.push('drive')},
      // The resolve passes draw the scene through the same canvas.
      multisample:{draw(s:T.Scene,c:T.Camera){(stage as unknown as {canvas:T.WebGLRenderer}).canvas.render(s,c)}},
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
        render(s:T.Scene,c:T.Camera){
          // The real renderer calls the scene hooks around every draw; the
          // warm-up reveals hidden nodes only inside them.
          const hook=[{},s,c,undefined,undefined,undefined] as unknown as Parameters<T.Scene['onBeforeRender']>
          s.onBeforeRender(...hook)
          assert.equal(rig.visible,true)
          s.onAfterRender(...hook)
          calls.push('clipped')
        }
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

test('a field warm-up that fails starts the field with a plain clipped draw, as the race line-up does',t=>{
  t.mock.method(console,'warn',()=>{})
  const scene=new T.Scene(), view=new T.Camera(), rig=new T.Group()
  rig.visible=false
  scene.add(rig)
  const draws:boolean[]=[]
  let testing=false
  const box=new T.Vector4(3,4,640,360)
  const stage:Stage=Object.assign(Object.create(Stage.prototype),{
    scene,view,
    multisample:{draw(s:T.Scene,c:T.Camera){
      const hook=[{},s,c,undefined,undefined,undefined] as unknown as Parameters<T.Scene['onBeforeRender']>
      s.onBeforeRender(...hook)
      draws.push(rig.visible)
      // A revealed node that cannot be drawn.
      if(rig.visible) throw new Error('cannot draw revealed')
      s.onAfterRender(...hook)
    }},
    canvas:{
      getContext:()=>({flush(){}}),
      getScissorTest:()=>testing,getScissor:(v:T.Vector4)=>v.copy(box),
      setScissorTest(v:boolean){testing=v},
      setScissor(x:T.Vector4|number,y?:number,w?:number,h?:number){
        if(typeof x==='number') box.set(x,y!,w!,h!)
        else box.copy(x)
      },
    }
  })
  stage.prepareField(new T.Group())
  assert.deepEqual(draws,[true,false])
  assert.equal(rig.visible,false)
  assert.equal(testing,false)
  assert.deepEqual(box.toArray(),[3,4,640,360])
})
