import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { FlightCraft } from '../src/flight-craft'
import { tandem } from '../src/story-machinery-snowmobile'

// Sample what is actually visible in local coordinates. Reading the whole
// palette would count features hidden by the helmet or headset.
function surface(node:T.Object3D|undefined,z:number) {
  assert.ok(node instanceof T.Mesh)
  const mesh=new T.Mesh(node.geometry as T.BufferGeometry)
  const tint=mesh.geometry.attributes.color
  return (x:number,y:number)=>{
    const hit=new T.Raycaster(new T.Vector3(x,y,z),new T.Vector3(0,0,-Math.sign(z))).intersectObject(mesh)[0]
    assert.ok(hit?.face,'uncovered gap in model')
    const {a,b,c}=hit.face, color=new T.Color(0,0,0)
    for(const i of [a,b,c])color.add(new T.Color(tint.getX(i),tint.getY(i),tint.getZ(i)))
    return color.multiplyScalar(1/3)
  }
}

function helmetView(helmet:T.Group,side:'front'|'rear'='front') {
  assert.equal(helmet.children.length,1)
  return surface(helmet.getObjectByName('Helmet shell'),side==='front'?-.32:.32)
}

test('the microphone booms stay to one side of the pilots’ smiles',()=>{
  const {root}=new FlightCraft('plane','aron','Aron Máni')
  for(const hero of ['Jói','Aron Máni']){
    const head=root.getObjectByName(hero)?.getObjectByName('Pilot head')
    assert.ok(head)
    assert.equal(head.children.length,1)
    const face=surface(head.children[0],32)
    for(const x of [-4,0,4]){
      const sample=face(x,5)
      assert.ok(sample.r>sample.b,hero+' has a microphone in front of the smile')
    }
  }
})

test('both riders are visible inside their helmets, with both chin guards intact',()=>{
  const frame=new T.Group()
  const {adult,junior}=tandem(frame)
  const joi=helmetView(adult),aron=helmetView(junior),back=helmetView(junior,'rear')
  for(const side of [-1,1]){
    for(const face of [joi,aron]){
      const cheek=face(side*.085,-.021)
      assert.ok(cheek.r>cheek.g && cheek.g>cheek.b)
      // Aim at the pupil rather than the white catchlight just beside it.
      const [pupil,row]=face===aron?[.039,.025]:[.053,.008]
      assert.ok(face(side*pupil,row).r<cheek.r*.5,'eye blocked by shell')
    }
    // Probe both edges of the blue iris around the dark pupil. Rays
    // further out hit the whites of the eyes on the smaller face.
    for(const band of [[.029,.031],[.047,.049]]){
      const iris=band.map(x=>aron(side*x,.025))
      assert.ok(iris.some(c=>c.b>c.g && c.g>c.r && c.b>.2),'Aron’s blue eyes')
    }
    // His smile shows below the eyes: his row of teeth inside the dark mouth.
    const tooth=aron(side*.006,-.037), mouth=aron(side*.012,-.039)
    assert.ok(tooth.r>.7 && tooth.g>.7 && tooth.b>.7,'Aron’s teeth')
    assert.ok(mouth.r<.3 && mouth.r>mouth.g,'Aron’s smile')
    const blond=back(.07*side,-.112)
    assert.ok(blond.r>blond.g && blond.g>blond.b && blond.r>.5,'Aron’s blond hair')
  }
  const red=joi(0,-.13),yellow=aron(0,-.13)
  assert.ok(red.r>.45 && red.g<.1)
  assert.ok(yellow.r>.5 && yellow.g>.25)
  let calls=0,triangles=0
  frame.traverse(o=>{
    if(o instanceof T.Mesh){calls++;triangles+=o.geometry.index.count/3}
  })
  assert.equal(calls,5)
  assert.ok(triangles<24500,'trail crew exceeds triangle budget')
})

test('Jói’s brown eyebrows, short sides and cropped hair remain brown under the visor and in chase view',()=>{
  const {adult}=tandem(new T.Group())
  const front=helmetView(adult),rear=helmetView(adult,'rear')
  for(const side of [-1,1]){
    for(const hair of [front(.053*side,.04),front(.12*side,.045),rear(.07*side,-.112)]){
      assert.ok(hair.r>hair.g && hair.g>hair.b && hair.r<.23,'dark brown hair')
    }
  }
})
