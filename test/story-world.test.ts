import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { storyBook, type StoryId } from '../src/story-book'
import { StoryPlay } from '../src/story-play'
import { StoryWorld } from '../src/story-world'

function setup(id:StoryId,motion=true,saved?:string,table?:T.Group) {
  const chapter=storyBook.find(c=>c.id===id)!
  const story=new StoryPlay(chapter,!!saved,undefined,{getItem:()=>saved??null,setItem(){}})
  const root=new T.Group()
  const ground=(x:number,z:number)=>x*.07-z*.05
  const world=new StoryWorld({root,ground,motion,light:chapter.light,winter:chapter.winter},story,table)
  if(table)root.add(table)
  const run={x:8,z:2,yaw:1.3,speed:0,recovered:false}
  const node=(label:string)=>{
    const object=root.getObjectByName('Heim · '+label)
    assert.ok(object,label)
    return object
  }
  const instances=(label:string)=>{
    const object=node(label)
    assert.ok(object instanceof T.InstancedMesh)
    return object
  }
  return {story,root,world,ground,node,instances,run}
}

test('every chapter reuses its geometry across goals and leaves teardown to Stage',()=>{
  for(const chapter of storyBook) {
    const {root,story,world,run}=setup(chapter.id)
    world.update(0,run)
    // The light, the ring and the way there are the bird's: test/way-beacon.test.ts.
    assert.equal(root.getObjectByName('Heim · destination'),undefined)
    const meshes=new Set<T.BufferGeometry>()
    root.traverse(o=>{if(o instanceof T.Mesh)meshes.add(o.geometry)})
    story.phase='drive'
    for(const [step,goals] of story.route.entries())for(const [target,g] of goals.entries()) {
      story.step=step
      story.target=target
      run.x=g.x-10
      run.z=g.z
      world.update(1/60,run)
      root.traverse(o=>{
        if(o instanceof T.Mesh)assert.ok(meshes.has(o.geometry))
        if(o instanceof T.InstancedMesh)assert.ok(o.instanceMatrix.array.every(Number.isFinite))
      })
    }
    story.phase='outro'
    world.update(.016,run)
    world.dispose()
    assert.equal(root.children.length,1)
    assert.equal(root.children[0].visible,false)
  }
})

test('Kolla and the other two sheep keep clear even when the car resets on their exact spot',()=>{
  const {story,world,run,instances,ground}=setup('sheep')
  const flock=instances('flock')
  assert.equal(flock.count,3)
  assert.equal(flock.geometry.getAttribute('coat').getZ(0),1)
  const pose=new T.Matrix4()
  story.phase='drive'
  for(let i=0;i<3;i++) {
    story.target=i
    flock.getMatrixAt(i,pose)
    run.x=pose.elements[12]
    run.z=pose.elements[14]
    world.update(0,run)
    for(let j=0;j<flock.count;j++) {
      flock.getMatrixAt(j,pose)
      const [x,y,z]=pose.elements.slice(12)
      assert.ok(Math.hypot(x-run.x,z-run.z)>4.44)
      assert.ok(Math.abs(y-ground(x,z))<.0001)
    }
  }
  story.step=1
  story.target=0
  story.phase='outro'
  run.x=story.goal.x
  run.z=story.goal.z
  for(let i=0;i<480;i++)world.update(1/30,run)
  for(let j=0;j<flock.count;j++) {
    flock.getMatrixAt(j,pose)
    const [x,,z]=pose.elements.slice(12)
    const range=Math.hypot(x-run.x,z-run.z)
    assert.ok(range>4.44&&range<10)
  }
})

function sheepHeights({instances,ground}:ReturnType<typeof setup>) {
  const flock=instances('flock'),shade=instances('hoof shadows')
  const pose=new T.Matrix4()
  return Array.from({length:flock.count},(_,i)=>{
    flock.getMatrixAt(i,pose)
    const [x,y,z]=pose.elements.slice(12)
    shade.getMatrixAt(i,pose)
    const floor=ground(x,z)
    assert.equal(pose.elements[12],x)
    assert.equal(pose.elements[14],z)
    assert.ok(Math.abs(pose.elements[13]-floor-.033)<.0001)
    return Math.abs(y-floor)<.0001 ? 0 : y-floor
  })
}

test('only the joining ewe springs once, without delaying the trot or moving her shadow off the grass',()=>{
  const live=setup('sheep'),still=setup('sheep',false)
  for(const scene of [live,still]) {
    scene.story.phase='drive'
    scene.world.update(0,scene.run)
  }
  for(let i=0;i<3;i++) {
    for(const scene of [live,still]) {
      if(i<2)scene.story.target++
      else {
        scene.story.step=1
        scene.story.target=0
        assert.ok(scene.story.replayPage())
        scene.world.update(0,scene.run)
        assert.deepEqual(sheepHeights(scene),[0,0,0])
        scene.story.game=undefined
      }
    }
    for(let frame=1;frame<=32;frame++) {
      for(const scene of [live,still])scene.world.update(.025,scene.run)
      const heights=sheepHeights(live)
      assert.deepEqual(sheepHeights(still),[0,0,0])
      assert.deepEqual(live.instances('hoof shadows').instanceMatrix.array,still.instances('hoof shadows').instanceMatrix.array)
      if(frame===14)assert.ok(heights[i]>=.59 && heights[i]<=.61)
      if(frame>=28)assert.equal(heights[i],0)
      assert.ok(heights.every((h,j)=>i===j || h===0))
    }
  }
  assert.ok(live.story.replayPage())
  live.story.game=undefined
  live.world.update(.1,live.run)
  assert.deepEqual(sheepHeights(live),[0,0,0])
})

test('checkpoint loading, zero-time placement, recovery, ending and winter feed keep hooves grounded',()=>{
  const saved=JSON.stringify({active:{id:'sheep',step:1,target:0,game:true}})
  const restored=setup('sheep',true,saved)
  assert.ok(restored.story.game)
  restored.world.update(0,restored.run)
  restored.story.game=undefined
  restored.world.update(.1,restored.run)
  assert.deepEqual(sheepHeights(restored),[0,0,0])
  for(const stop of ['placement','recovery','ending','feed']) {
    const scene=setup(stop==='feed'?'feed':'sheep')
    const {story,world,run}=scene
    story.phase='drive'
    if(stop==='feed')story.step=1
    else story.target=1
    world.update(stop==='placement'?0:.1,run)
    if(stop==='ending')story.phase='outro'
    if(stop==='recovery')run.recovered=true
    world.update(.1,run)
    assert.ok(sheepHeights(scene).every(h=>h===0),stop)
  }
})

test('mowing and raking start on their own row, advance under the tool and retain completed strips',()=>{
  for(const id of ['mow','rake'] as const) {
    const {story,world,instances,run}=setup(id)
    const grass=instances('hay meadow')
    const shader={uniforms:{},vertexShader:T.ShaderLib.lambert.vertexShader,
      fragmentShader:T.ShaderLib.lambert.fragmentShader} as T.WebGLProgramParametersWithUniforms
    grass.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    const edge=shader.uniforms[id==='mow'?'cut':'raked'].value as T.Vector3
    story.phase='drive'
    story.target=2
    run.x=story.goal.x-3
    run.z=story.goal.z
    run.yaw=Math.PI/2
    world.update(.016,run)
    assert.ok(edge.x>13&&edge.x<15)
    assert.ok(edge.y<0&&edge.z<0)
    story.target=5
    world.update(.016,run)
    assert.ok(edge.x>40)
    assert.equal(grass.material.userData.castShadow,false)
  }
})

test('the bow travels with the winter stack and each delivery fills one rack',()=>{
  const {story,run,world,instances,node}=setup('feed')
  story.phase='drive'
  world.update(0,run)
  assert.equal(instances('winter stores').count,3)
  assert.equal(node('bow').visible,true)
  story.step=1
  story.target=1
  world.update(.016,run)
  assert.equal(instances('winter stores').count,0)
  assert.equal(node('bow').visible,false)
  assert.equal(instances('winter feed').count,12)
  story.phase='outro'
  world.update(.016,run)
  assert.equal(instances('winter feed').count,36)
})

test('the fire and crowd wait for a full stop, and reduced motion holds the flame silhouette still',()=>{
  for(const id of ['bonfire','rally'] as const) {
    const {story,world,run,node}=setup(id,false)
    const display=node(id==='bonfire'?'bonfire':'stands')
    story.phase='drive'
    story.step=story.route.length-1
    world.update(.5,run)
    assert.equal(display.visible,false)
    story.phase='outro'
    world.update(.5,run)
    assert.equal(display.visible,true)
    if(id==='bonfire') {
      const flame=display.getObjectByName('Plain fire'),lamp=node('firelight')
      assert.ok(flame instanceof T.InstancedMesh&&lamp instanceof T.PointLight)
      const fixed=flame.instanceMatrix.array.slice()
      assert.ok(fixed.some((v,i)=>i%16===5&&v>1),'in full flame at once')
      assert.ok(lamp.visible&&lamp.intensity>100)
      world.update(.7,run)
      assert.deepEqual(flame.instanceMatrix.array,fixed)
      assert.ok(Math.hypot(lamp.position.x-story.goal.x,lamp.position.z-story.goal.z)>20)
    }
  }
})

test('Bettý waves a single pennant with her mitten only after the rally stops',()=>{
  for(const motion of [true,false]) {
    const {node,story,world,run}=setup('rally',motion)
    const stands=node('stands'),flag=node('Bettý')
    assert.equal(flag.parent,stands)
    assert.equal(stands.visible,false)
    const mittens=stands.children.find(child=>child instanceof T.InstancedMesh&&child.geometry instanceof T.CapsuleGeometry)
    assert.ok(mittens instanceof T.InstancedMesh)
    assert.equal(mittens.count,11)
    story.phase='outro'
    const pose=new T.Matrix4()
    const wave=(dt:number)=>{
      world.update(dt,run)
      assert.equal(stands.visible,true)
      // Second neighbour in the near stand. No sliding away from her grip.
      mittens.getMatrixAt(7,pose)
      assert.ok(pose.elements.every((value,i)=>value===Math.fround(flag.matrix.elements[i])))
      return flag.matrix.clone()
    }
    const first=wave(0)
    assert.equal(first.equals(wave(.38)),!motion)
    story.phase='drive'
    world.update(.01,run)
    assert.equal(stands.visible,false)
  }
})

test('both stands face Aron and Jói and leave room behind Jói in the reunion shot',()=>{
  const {node,story,world,run}=setup('rally')
  story.phase='outro'
  world.update(.1,run)
  const heads=node('stands').getObjectByName('Farms · rock')
  assert.ok(heads instanceof T.InstancedMesh)
  // The opening wide shot in StoryCinema, projected onto the actors' plane.
  const pair=new T.Vector3(-915.5,0,-2426),up=new T.Vector3(0,1,0)
  const eye=new T.Vector3(.16,0,4.93).applyAxisAngle(up,-.86).add(pair)
  const pose=new T.Matrix4(),colour=new T.Color()
  let faces=0
  for(let i=0;i<heads.count;i++) {
    heads.getColorAt(i,colour)
    if(colour.getHex()!==0xe7aa7f)continue
    faces++
    heads.getMatrixAt(i,pose)
    const centre=new T.Vector3().setFromMatrixPosition(pose).setY(0)
    const front=new T.Vector3(0,0,1).transformDirection(pose)
    assert.ok(front.dot(pair.clone().sub(centre).normalize())>.99,'looking at the pair')
    assert.ok(front.dot(eye.clone().sub(centre).normalize())>.86,'face visible to the camera')
    const local=centre.sub(pair).applyAxisAngle(up,.86)
    const projected=.16+(local.x-.16)*4.93/(4.93-local.z)
    assert.ok(Math.abs(projected+.48)>.27,'clear of Jói’s silhouette')
  }
  assert.equal(faces,11)
})

test('feeding sheep step clear of the full trailer even on a reset',()=>{
  const {story,run,world,instances}=setup('feed')
  story.phase='drive'
  const flock=instances('flock')
  const pose=new T.Matrix4()
  flock.getMatrixAt(1,pose)
  run.yaw=Math.PI/2
  run.x=pose.elements[12]+5.9
  run.z=pose.elements[14]
  world.update(0,run)
  for(let i=0;i<flock.count;i++) {
    flock.getMatrixAt(i,pose)
    const [x,,z]=pose.elements.slice(12)
    const closest=T.MathUtils.clamp(x,run.x-5.9,run.x)
    assert.ok(Math.hypot(x-closest,z-run.z)>4.44)
  }
})

test('the burst belongs to the goal just completed and is absent with motion off or at a pickup',()=>{
  const {story,world,run,instances}=setup('snowmobile')
  const first=story.goal
  story.phase='drive'
  world.update(.03,run)
  story.spark=1
  story.target=1
  world.update(.02,run)
  const burst=instances('celebration')
  assert.equal(burst.visible,true)
  assert.equal(burst.position.x,first.x)
  story.spark=.2
  world.update(.02,run)
  assert.equal(burst.position.z,first.z)
  story.spark=0
  world.update(.02,run)
  assert.equal(burst.visible,false)
  assert.equal(setup('sheep',false).root.getObjectByName(burst.name),undefined)
  // Where a load comes aboard, the load is the answer.
  const farm=setup('sheep')
  farm.story.phase='drive'
  farm.world.update(.03,farm.run)
  farm.story.spark=1
  farm.story.target=1
  farm.world.update(.02,farm.run)
  assert.equal(farm.instances('celebration').visible,false)
})

test('wrapping retains the same stubble without allocating the cut grass a second time',()=>{
  const wrap=setup('wrap')
  const bale=setup('bale')
  assert.equal(wrap.root.getObjectByName('Heim · hay meadow'),undefined)
  const bed=wrap.node('stubble'),reference=bale.node('stubble')
  assert.ok(bed instanceof T.Mesh && reference instanceof T.Mesh)
  for(const name of ['position','color','normal','bed'])
    assert.deepEqual(bed.geometry.getAttribute(name).array,reference.geometry.getAttribute(name).array)
})

test('unchanged bales keep their buffers while visibility, size and film remain live',()=>{
  for(const id of ['bale','wrap'] as const) {
    const {story,world,run,instances}=setup(id)
    const rolls=instances('hay rolls')
    const film=rolls.geometry.getAttribute('film') as T.InstancedBufferAttribute
    story.phase='drive'
    story.progress=.25
    world.update(.01,run)
    const pose=rolls.instanceMatrix.version,colour=film.version
    assert.equal(rolls.count,id==='wrap'?3:1)
    run.x=900
    world.update(.01,run)
    assert.equal(rolls.visible,false)
    run.x=20
    world.update(.01,run)
    assert.equal(rolls.visible,true)
    assert.equal(rolls.instanceMatrix.version,pose)
    assert.equal(film.version,colour)
    story.progress=.75
    world.update(.01,run)
    assert.equal(rolls.instanceMatrix.version,pose+Number(id==='bale'))
    assert.equal(film.version,colour+Number(id==='wrap'))
    assert.equal(film.getX(0),id==='wrap'?.75:0)
    story.target=1
    world.update(.01,run)
    assert.equal(rolls.count,id==='wrap'?3:2)
    if(id==='wrap')assert.equal(film.getX(1),.75)
  }
})

test('one roll moves from the meadow to the table and back at each wrapping goal',()=>{
  const table=new T.Group()
  const {root,story,world,run,instances,ground}=setup('wrap',true,undefined,table)
  const rolls=instances('hay rolls'),film=rolls.geometry.getAttribute('film') as T.InstancedBufferAttribute
  const pose=new T.Matrix4()
  const position=(i:number)=>{
    rolls.getMatrixAt(i,pose)
    assert.ok(pose.determinant()>.7)
    return new T.Vector3().setFromMatrixPosition(pose)
  }
  root.position.set(16,-3,10)
  root.rotation.y=.56
  world.update(0,run)
  assert.ok(table.visible && table.scale.y===1,'bare demonstration')
  story.phase='drive'
  world.update(.01,run)
  assert.ok(!table.visible && rolls.count===3)
  for(const [i,{x,z}] of story.route[0].entries()) {
    table.position.set(x-2,ground(x,z)+1.36,z)
    table.rotation.y=i===0?-Math.PI/2:Math.PI/2
    story.progress=.06
    world.update(.01,run)
    assert.ok(table.visible && table.scale.y>0 && table.scale.y<1)
    assert.equal(rolls.count,2)
    let slot=0
    for(const [j,g] of story.route[0].entries())if(j!==i) {
      assert.equal(position(slot).x,g.x)
      assert.equal(film.getX(slot++),Number(j<i))
    }
    const loaded=[rolls.instanceMatrix.version,film.version]
    story.progress=.99
    world.update(.01,run)
    assert.deepEqual([rolls.instanceMatrix.version,film.version],loaded)
    story.progress=0
    story.spark=1
    if(i<2)story.target++
    else {
      story.step=1
      story.target=0
      assert.ok(story.replayPage())
    }
    world.update(1/30,run)
    assert.equal(table.visible,false)
    assert.equal(rolls.count,3)
    assert.equal(film.getX(i),1)
    if(i<2) {
      assert.ok(position(i).distanceTo(table.position)<.001)
      const version=film.version
      story.spark=.8
      world.update(.24,run)
      assert.ok(position(i).distanceTo(table.position)>.9)
      const paused=rolls.instanceMatrix.version
      world.update(0,run)
      assert.equal(rolls.instanceMatrix.version,paused)
      assert.equal(film.version,version)
      story.spark=.5
    } else story.game=undefined
    world.update(.36,run)
    assert.ok(position(i).distanceTo(new T.Vector3(x,ground(x,z)+.61,z))<.001)
  }
  story.progress=.7
  world.update(.01,run)
  assert.ok(!table.visible && instances('winter stores').count===2)
  assert.equal(rolls.count,1)
})

test('a checkpoint, recovery, distant pickup or reduced motion never starts a stray tip',()=>{
  for(const reason of ['checkpoint','recovery','distant','still']) {
    const table=new T.Group()
    const saved=reason==='checkpoint'?JSON.stringify({active:{id:'wrap',step:0,target:1}}):undefined
    const {story,world,run,instances}=setup('wrap',reason!=='still',saved,table)
    const rolls=instances('hay rolls')
    const {x,z}=story.route[0][0]
    table.position.set(x-(reason==='distant'?16:2),1,z)
    story.phase='drive'
    if(!saved) {
      story.progress=.5
      world.update(.01,run)
      assert.ok(table.visible)
      story.progress=0
      story.target=1
      story.spark=1
      world.update(.01,run)
      run.recovered=reason==='recovery'
    }
    world.update(saved?0:.01,run)
    assert.ok(!table.visible && rolls.count===3)
    const pose=new T.Matrix4()
    rolls.getMatrixAt(0,pose)
    assert.equal(pose.elements[12],x,reason)
  }
})

test('transferring rolls at the barn respects each half-bale boundary and final bow',()=>{
  const {story,world,run,instances,node}=setup('wrap')
  const rolls=instances('hay rolls'),stack=instances('winter stores')
  story.phase='drive'
  story.step=1
  for(let i=0;i<3;i++) {
    story.progress=(i+.5)/3-.001
    world.update(.01,run)
    assert.equal(stack.count,i)
    assert.equal(rolls.count,3-i)
    story.progress=(i+.5)/3
    world.update(.01,run)
    assert.equal(stack.count,i+1)
    assert.equal(rolls.count,2-i)
    story.progress+=.001
    world.update(.01,run)
    assert.equal(rolls.count,2-i)
    assert.equal(node('bow').visible,i===2)
  }
  story.progress=0
  story.phase='outro'
  world.update(.01,run)
  assert.equal(rolls.count,0)
  assert.equal(stack.count,3)
})

test('the middle swath follows the hitch at different frame rates and stays on sloping ground',()=>{
  for(const hz of [30,60,120]) {
    const {story,world,run,node,instances}=setup('mow',hz!==30)
    const bed=node('stubble')
    assert.ok(bed instanceof T.Mesh)
    const base=bed.geometry.getAttribute('bed'),straw=bed.geometry.getAttribute('drift')
    const grass=instances('hay meadow'),row=grass.geometry.getAttribute('row')
    const stems=grass.geometry.getAttribute('drift')
    const feet=grass.instanceMatrix.array.slice()
    story.phase='drive'
    for(let n=0;n<6*hz;n++) {
      const u=n*6/hz
      story.target=5+Math.min(4,Math.floor((u+4)/10)+1)
      // Facing west, with the deck 2.85 metres behind the tractor.
      Object.assign(run,{x:98-u-2.85,z:u<23?25:23,yaw:-Math.PI/2,speed:6})
      world.update(1/hz,run)
    }
    const line:number[]=[]
    for(let j=0;j<base.count;j++) {
      const dz=straw.getY(j)
      if(base.getX(j)!==1)assert.equal(dz,0)
      else if(base.getZ(j)===0)line[base.getY(j)]=dz
      assert.ok(Math.abs(straw.getX(j)+.05*dz)<1e-5)
    }
    assert.equal(line[5],0,'let the tractor finish its turn')
    assert.equal(line[20],1)
    assert.equal(line[30],-1)
    assert.equal(line[39],0,'future grass stays in place')
    for(let k=1;k<36;k++)assert.ok(Math.abs(line[k]-line[k-1])<=.5)
    for(let j=0;j<row.count;j++) {
      if(row.getX(j)!==1)continue
      const u=row.getY(j),k=Math.floor(u)
      if(k<0 || k>=35)continue
      assert.ok(Math.abs(stems.getY(j)-T.MathUtils.lerp(line[k],line[k+1],u-k))<1e-5)
      assert.ok(Math.abs(stems.getX(j)+.05*stems.getY(j))<1e-5)
    }
    assert.deepEqual(grass.instanceMatrix.array,feet,'the planted roots never slide')
    const saved=straw.array.slice()
    run.x=98-17-2.85
    world.update(0,run)
    world.update(1/hz,{...run,recovered:true})
    assert.deepEqual(straw.array,saved,'pause and recovery cannot redraw the furrow')
  }
})

test('resuming a checkpoint restores only progress and the other hay jobs keep their original meshes',()=>{
  for(const step of [0,1]) {
    const target=step?0:8
    const snapshot=JSON.stringify({active:{id:'mow',step,target}})
    const {story,world,run,instances}=setup('mow',true,snapshot)
    world.update(0,{...run,x:78,z:25,yaw:-Math.PI/2,recovered:true})
    assert.equal(story.target,target)
    assert.equal(story.step,step)
    assert.ok(instances('hay meadow').geometry.getAttribute('drift').array.every((v:number)=>v===0))
  }
  for(const id of ['rake','bale','wrap'] as const) {
    const {node,instances}=setup(id)
    const bed=node('stubble')
    assert.ok(bed instanceof T.Mesh && !bed.geometry.hasAttribute('drift'))
    if(id!=='wrap')assert.equal(instances('hay meadow').geometry.hasAttribute('drift'),false)
  }
})
