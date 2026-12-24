import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { deltaE, tapeYellow, tapeZone } from '../src/arena-signal'
import { cars, makeTune } from '../src/cars'
import { toneColour, tones } from '../src/machine-finish'
import { blade } from '../src/plough-blade'
import { makeTractor } from '../src/tractor'

test('the plough keeps its cutting width, ground clearance and front axle mounting points',()=>{
  for(const front of [-1.43,-1.652,-1.77]) {
    const root=blade(front)
    assert.equal(root.name,'Ljósin · blade')
    const {min,max}=new T.Box3().setFromObject(root,true)
    assert.ok(Math.abs(min.x+1.37)<.001 && Math.abs(max.x-1.37)<.001)
    assert.ok(Math.abs(min.y-.185)<.001 && max.y>=1.54 && max.y<=1.56)
    assert.ok(min.z>=front-1.11 && min.z<=front-1.08)
    assert.ok(max.z>=front-.08 && max.z<=front-.045)
    for(const s of [-1,1]) {
      const ray=new T.Raycaster(new T.Vector3(.515*s,.52,front),new T.Vector3(0,0,-1))
      assert.ok(ray.intersectObject(root)[0].distance<=.08,'a push beam must reach each end of the axle')
    }
  }
})

test('the 135 ballast stays behind the back of the mounted steel on acceleration and braking',()=>{
  const car=cars.find(c=>c.id==='massey')!, tractor=makeTractor(car,makeTune(car))
  const body=tractor.lamps.frame, plough=blade(tractor.axles.front)
  tractor.root.add(plough)
  const surfaces=body.children.filter(o=>o instanceof T.Mesh && !o.material.transparent)
  const ray=new T.Raycaster(), sample=new T.Vector3()
  for(const [dt,speed] of [[0,0],[.3,18],[.3,0]]) {
    tractor.update(dt,speed,0,!speed,false)
    tractor.root.updateMatrixWorld()
    // Aim through all nine sprung weights at three heights. Shoot back from
    // the axle too, so a beam buried inside the ballast also fails the test.
    for(let i=-4;i<=4;i++)for(const h of [.68,.59,.54]) {
      const {x,y}=sample.set(i*.089,h,-2.31).applyMatrix4(body.matrixWorld)
      ray.ray.origin.set(x,y,-3)
      ray.ray.direction.set(0,0,1)
      const weight=ray.intersectObjects(surfaces,false)[0]
      assert.ok(weight && weight.point.z < -2.26,'missed front weight '+i)
      ray.ray.origin.set(x,y,tractor.axles.front)
      ray.ray.direction.set(0,0,-1)
      const back=ray.intersectObject(plough)[0]
      assert.ok(back,'missing steel in front of weight '+i)
      const gap=weight.point.z-back.point.z
      assert.ok(gap>.01,'weight '+i+' at '+y.toFixed(3)+' m has '+(gap*1000).toFixed(1)+' mm clearance')
    }
  }
})

test('the toe and rolled lip lead the hollow of the mouldboard with continuous working steel between them',()=>{
  const front=-1.43, root=blade(front)
  root.updateMatrixWorld()
  for(const x of [-1.21,-.7,.1,.7,1.21]) {
    const hit=(y:number)=>new T.Raycaster(new T.Vector3(x,y,front-2),new T.Vector3(0,0,1)).intersectObject(root)[0]
    const low=hit(.39), middle=hit(.68), high=hit(1.02)
    assert.ok(low.point.z<middle.point.z-.07 && high.point.z<middle.point.z-.07)
    assert.ok(low.normal!.y>.35 && Math.abs(middle.normal!.y)<.04 && high.normal!.y<-.4)
    assert.ok(Math.abs(hit(.186).point.z-(front-1.094))<.002,'fixed contact line')
    assert.ok(hit(1.1).point.z<front-.97)
    for(let i=0;i<45;i++)assert.ok(hit(.21+.02*i),'hole in the steel at '+[x,.21+.02*i])
  }
})

test('two lit batches carry the wide red markers without borrowing the breakable tape colour',()=>{
  const root=blade(-1.43), markers=new Set<number>(), colours=new Set<number>(), used=new Set<string>(), c=new T.Color()
  let triangles=0, draws=0
  root.traverse(mesh=>{
    if(!(mesh instanceof T.Mesh))return
    assert.ok(mesh.material instanceof T.MeshStandardMaterial && mesh.material.vertexColors && !mesh.material.transparent)
    const g=mesh.geometry
    draws+=Math.max(1,g.groups.length)
    triangles+=g.index!.count/3
    const {position:p,color,uv}=g.attributes, plain=new T.Color(0xffffff)
    assert.equal(color.count,p.count)
    for(let i=0;i<p.count;i++) {
      // Painted sheet has its colour in the corner, steel and rubber in the tone that uv names (machine-finish.ts).
      const tone=Math.floor(uv.getX(i))
      used.add(tones[tone])
      if(tones[tone]==='own')c.fromBufferAttribute(color,i)
      else toneColour(tone,plain,plain,c)
      colours.add(c.getHex())
      if(p.getY(i)>1.45 && Math.abs(p.getX(i))>1.28 && c.r>.5 && c.g<.08 && c.b<.12)markers.add(Math.sign(p.getX(i)))
    }
  })
  assert.equal(draws,2)
  assert.ok(triangles<17000)
  assert.deepEqual(markers,new Set([-1,1]))
  assert.ok(used.has('steel') && used.has('polished') && used.has('own'))
  for(const hex of colours)assert.ok(deltaE(hex,tapeYellow)>=tapeZone,'#'+hex.toString(16))
})
