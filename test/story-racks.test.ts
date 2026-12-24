import assert from 'node:assert/strict'
import test from 'node:test'
import { Group, InstancedMesh, Matrix4, PerspectiveCamera, ShaderLib, Vector3,
  type Material, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three'
import { OBB } from 'three/addons/math/OBB.js'
import { cars, makeTune } from '../src/cars'
import type { FieldContext } from '../src/field'
import { drivingSurface } from '../src/field-session'
import { road624 } from '../src/road-624'
import { RoamDrive } from '../src/roam-drive'
import { storyBook } from '../src/story-book'
import { StoryCinema } from '../src/story-cinema'
import { makeStoryVehicle } from '../src/story-machinery'
import { StoryPlay } from '../src/story-play'
import { feedRack } from '../src/story-racks'
import { flock } from '../src/story-world-flock'
import { terrainFor } from '../src/terrain-height'

const chapter=storyBook.find(c=>c.id==='feed')!
const car=cars.find(c=>c.id===chapter.car)!
const ground=drivingSurface(road624)
const tune={...makeTune(car),wing:false,neon:false}

function rackFrames(story:StoryPlay) {
  return story.route[1].map((goal,i)=>{
    const {x,z,yaw}=feedRack(goal,i)
    return new Matrix4().makeRotationY(yaw).setPosition(x,0,z)
  })
}

test('the assisted tractor and pivoting feed trailer clear all three racks',()=>{
  const model=makeStoryVehicle(car,tune,'feed')
  const trailer=model.root.getObjectByName('Farm implement')!
  const body=new OBB()
  for(const hz of [30,60,120])for(const helper of [false,true])for(const motion of [false,true]){
    const story=new StoryPlay(chapter,false)
    const run=new RoamDrive(terrainFor(road624),car,tune)
    story.place(run)
    model.resetMotion?.()
    while(story.phase==='intro')story.advance()
    const input={throttle:1,steer:0,brake:0,clutch:0,boost:false,handbrake:false,
      shiftUp:false,shiftDown:false,reset:false,helper,item:false}
    // Keep 25 cm outside the timbers. Test plan views, including the
    // hitch yaw that follows the turn with motion enabled.
    const racks=rackFrames(story).map(frame=>{
      const box=new OBB(new Vector3(),new Vector3(2.2+.25,1,.605+.25))
      return box.applyMatrix4(frame)
    })
    function check(matrix:Matrix4,width:number,front:number,rear:number,label:string) {
      body.center.set(0,0,(front+rear)/2).applyMatrix4(matrix)
      body.rotation.setFromMatrix4(matrix)
      body.halfSize.set(width/2,1,(rear-front)/2)
      for(const [i,rack] of racks.entries())assert.ok(!rack.intersectsOBB(body),
        label+' at rack '+(i+1)+' '+hz+' Hz helper='+helper+' motion='+motion)
    }
    for(let i=0;i<45*hz && story.phase==='drive';i++){
      input.item=helper&&story.canHelp
      run.update(1/hz,story.controls(1/hz,run,input))
      story.update(1/hz,run,input)
      if(story.game)continue
      model.root.position.set(run.x,0,run.z)
      model.root.rotation.y=-run.yaw
      model.update(1/hz,run.speed,run.steer,run.braking,run.boosting,motion)
      trailer.updateWorldMatrix(true,false)
      check(model.root.matrixWorld,2.7,-2.33,2.24,'Massey')
      check(trailer.matrixWorld,2.56,-.04,4.91,'trailer')
    }
    assert.equal(story.phase,'outro')
    assert.equal(story.streak,5)
  }
})

test('the ewes face the filled rails and the ending frames Kolla from across her rack',()=>{
  const story=new StoryPlay(chapter,false)
  story.phase='outro'
  const root=new Group(),camera=new PerspectiveCamera(45,16/9,.05,3500)
  const ctx:FieldContext={
    root,ground,track:road624,car,tune:makeTune,light:chapter.light,winter:chapter.winter,
    hud:{} as HTMLElement,end(){},
    draw(eye,aim,fov){
      camera.position.copy(eye)
      camera.lookAt(aim)
      camera.fov=fov
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    },
  }
  const scene=flock(ctx,story)
  const frames=rackFrames(story)
  const sheep=root.getObjectByName('Heim · flock')
  const rails=root.getObjectByName('Farms · box')
  assert.ok(sheep instanceof InstancedMesh && rails instanceof InstancedMesh)
  assert.equal(sheep.count,9)
  // Park facing west as on the assisted approach, with the trailer
  // behind the tractor and clear of the last three feeding positions.
  for(let i=0;i<240;i++)scene({x:39,z:47,yaw:-Math.PI/2,speed:0},1/60,i/60)
  const pose=new Matrix4()
  for(const [i,rack] of frames.entries()){
    const local=rack.clone().invert()
    rails.getMatrixAt(i*5+4,pose)
    pose.premultiply(local)
    assert.ok(Math.hypot(pose.elements[12],pose.elements[14])<.001)
    assert.ok(Math.abs(pose.elements[0]-4.36)<.001)
    for(let k=0;k<3;k++){
      if(i===0&&k===1)continue
      sheep.getMatrixAt(i*3+k,pose)
      pose.premultiply(local)
      assert.ok(Math.abs(pose.elements[12]-(k-1)*1.28)<.001)
      assert.ok(Math.abs(pose.elements[14]-1.23)<.001)
      assert.ok(Math.abs(pose.elements[8])<.001 && pose.elements[10]<0)
    }
  }
  const movie=new StoryCinema(ctx,story,makeStoryVehicle(car,tune,'feed',ground))
  movie.draw(0,0)
  const pair=root.getObjectByName('Heim · parked family')!
  const local=frames[0].clone().invert()
  for(const name of ['Jói','Aron Máni']){
    const foot=pair.getObjectByName(name)!.getWorldPosition(new Vector3()).applyMatrix4(local)
    assert.ok(Math.abs(foot.x)>3.2 || Math.abs(foot.z)>1.605)
  }
  // Kolla stands in front of her hay, clear of the boards, and turns her face to the pair and the lens.
  sheep.getMatrixAt(1,pose)
  const beside=new Vector3().setFromMatrixPosition(pose).applyMatrix4(local)
  assert.ok(Math.abs(beside.x)<2.2 && beside.z<-1.05 && beside.z>-1.5)
  const nose=new Vector3(0,0,1).transformDirection(pose)
  const aron=pair.getObjectByName('Aron Máni')!.getWorldPosition(new Vector3()).sub(new Vector3().setFromMatrixPosition(pose)).setY(0).normalize()
  assert.ok(nose.dot(aron)>.7 && nose.x<-.3)
  const face=new Vector3(0,.8,.75).applyMatrix4(pose)
  for(const dt of [2.11,1,1.07]){
    movie.draw(dt,0)
    assert.ok(camera.position.clone().applyMatrix4(local).z<-.605)
    const p=face.clone().project(camera)
    assert.ok(Math.abs(p.x)<.6 && Math.abs(p.y)<.6 && p.z<1)
    // Both of them stand there from top to toe, clear of the speaker's plate on the left.
    for(const [name,tall] of [['Jói',1.86],['Aron Máni',1.2]] as const)for(const y of [0,tall]){
      const q=pair.getObjectByName(name)!.getWorldPosition(new Vector3()).add(new Vector3(0,y,0)).project(camera)
      assert.ok(q.x>-.2 && q.x<.92 && Math.abs(q.y)<.95,name)
    }
  }
})

test('the rack pose follows each ewe to the hay and back, including her shadow',()=>{
  const story=new StoryPlay(chapter,false)
  story.phase='drive'
  story.step=1
  const root=new Group()
  const scene=flock({root,ground,light:chapter.light,winter:true},story)
  const sheep=root.getObjectByName('Heim · flock')
  assert.ok(sheep instanceof InstancedMesh)
  const stride=sheep.geometry.getAttribute('stride')
  const run={x:39,z:47,yaw:-Math.PI/2,speed:0}
  scene(run,0,0)
  assert.equal(stride.itemSize,4)
  assert.equal(stride.getZ(1),0)
  story.target=1
  let approaching=false
  for(let i=1;i<=180;i++){
    scene(run,1/60,i/60)
    const blend=stride.getZ(1)
    approaching ||= blend>0 && blend<1
  }
  assert.ok(approaching)
  const pose=new Matrix4()
  for(let i=0;i<9;i++){
    assert.equal(stride.getZ(i),Number(i<3))
    sheep.getMatrixAt(i,pose)
    const size=Math.hypot(pose.elements[0],pose.elements[2])
    assert.ok(Math.abs(size*stride.getW(i)-1)<.001)
  }
  sheep.getMatrixAt(1,pose)
  scene({...run,x:pose.elements[12],z:pose.elements[14]},0,3)
  assert.equal(stride.getZ(1),0,'the tractor displaced Kolla')
  story.phase='outro'
  for(let i=0;i<=190;i++)scene(run,1/60,3+i/60)
  assert.deepEqual([stride.getZ(0),stride.getZ(1),stride.getZ(2)],[1,0,1],'she has eaten and holds her head up, her friends eat on')
  function program(material:Material,pass:'lambert'|'depth'){
    const shader={...ShaderLib[pass],uniforms:{}} as WebGLProgramParametersWithUniforms
    material.onBeforeCompile(shader,{} as WebGLRenderer)
    assert.match(shader.vertexShader,/attribute vec4 stride/)
    assert.match(shader.vertexShader,/down \*= mix.*stride\.z.*\s+down = mix.*coat\.z \* attention/)
    assert.match(shader.vertexShader,/sheep\.yz \+= neck \* stride\.z/)
    return shader
  }
  const color=program(sheep.material,'lambert'),depth=program(sheep.customDepthMaterial!,'depth')
  assert.equal(color.uniforms.attention,depth.uniforms.attention)
  assert.equal(color.uniforms.attention.value,0)
})
