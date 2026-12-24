import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { blocking, behind, castGestures, castOf, Company, CastFigure, emptySeat, leanOut, partOf, perform, seatInCab, seats, type CastId, type Gesture, type SceneAct } from '../src/cutscene-cast'
import { castMaterial } from '../src/cast-kit'
import { neutral } from '../src/cast-figure'
import { looks } from '../src/cast-people'
import { grip, guitar, held, keys, kollaProps, soot, sunglasses, tossed, weldingMask } from '../src/cast-props'
import { cars, makeTune } from '../src/cars'
import { makeVehicle } from '../src/vehicle'
import { cabinFor } from '../src/vehicle-finish'
import { activateGraphics } from '../src/graphics'
import { bettyFigure, foreman } from '../src/roadworks-crew'
import { Kolla, kollaAt, track, type KollaGesture } from '../src/kolla-ghost'
import { DuvetCover, duvetLong, duvetWide, onKolla, onLine, overArm, overFigure, overPerson, pulledOver, releaseAt, sail, type ClothShape } from '../src/duvet-cover'

const ids=Object.keys(looks) as CastId[], flat=()=>0, material=castMaterial()
// A skin keeps its own inverse of where it stands, and only updateMatrixWorld refreshes it.
const fresh=(o:T.Object3D)=>{let top=o;while(top.parent)top=top.parent;top.updateMatrixWorld(true)}
const size=(o:T.Object3D)=>{fresh(o);return new T.Box3().setFromObject(o,true)}
const meshes=(o:T.Object3D)=>{const found:T.Mesh[]=[];o.traverse(n=>{if((n as T.Mesh).isMesh)found.push(n as T.Mesh)});return found}
const at=(figure:CastFigure,joint:Parameters<CastFigure['joint']>[0])=>{
  fresh(figure.root)
  return figure.joint(joint).getWorldPosition(new T.Vector3())
}
const numbers=(value:unknown):number[]=>typeof value==='number'?[value]:value&&typeof value==='object'?Object.values(value).flatMap(numbers):[]

test('everybody is one draw within the budget, at the height on the card',()=>{
  for(const id of ids) {
    const figure=new CastFigure(id,material), [mesh,...rest]=meshes(figure.root)
    assert.equal(rest.length,0,id+' is one mesh')
    assert.ok(figure.triangles<=2400,id+' has '+figure.triangles+' triangles')
    assert.equal(mesh.geometry.index!.count/3,figure.triangles)
    const positions=mesh.geometry.getAttribute('position').array, {min,max}=size(figure.root)
    assert.ok(positions.every(Number.isFinite),id+' has a broken vertex')
    assert.ok(Math.abs(max.y-figure.height)<.09,id+' stands '+max.y.toFixed(2)+' m')
    assert.ok(Math.abs(min.y)<.02,id+' stands on the ground, not at '+min.y.toFixed(3))
  }
  assert.equal(new CastFigure('logi',material).height,1.84)
  assert.equal(new CastFigure('oskar',material).height,2)
})

test('nobody shares a face: skin, hair, clothes and size differ from person to person',()=>{
  const seen=new Map<string,CastId>()
  for(const id of ids) {
    const figure=new CastFigure(id,material), color=figure.mesh.geometry.getAttribute('color').array
    let sum=0
    for(const value of color)sum+=value
    const key=figure.triangles+':'+sum.toFixed(2)
    assert.equal(seen.get(key),undefined,id+' looks like '+seen.get(key))
    seen.set(key,id)
  }
  assert.equal(new Set(ids.map(id=>looks[id].name)).size,ids.length)
})

test('a performance is a function of time: any second, in any order, gives the same pose',()=>{
  const logi=new CastFigure('logi',material)
  const path=blocking({x:0,z:0,yaw:0},[{t:1,to:[2.4,1.1],face:-1},{t:5,face:1.2}],logi)
  const acts=[{do:'talk' as const,t:.4,dur:2},{do:'point' as const,t:3.4,dur:1,toward:[4,1.4,3] as const},{do:'cheer' as const,t:5.5}]
  const pose=(t:number)=>numbers(perform(logi,acts,t,{blocking:path}))
  const first=[0,1.3,2.7,3.9,6.2].map(pose)
  assert.deepEqual([6.2,3.9,2.7,1.3,0].map(pose).reverse(),first)
  assert.ok(first.flat().every(Number.isFinite))
})

test('a planted foot never slides, and the body goes where it is sent',()=>{
  for(const id of ['arelia','logi','oskar'] as const) {
    const figure=new CastFigure(id,material)
    const path=blocking({x:1,z:-2,yaw:2},[{t:.5,to:[4.1,.3],face:.4},{t:6,to:[4.1,.9]}],figure)
    for(let t=0;t<path.end+1;t+=1/60) {
      const a=path.at(t), b=path.at(t+1/60)
      a.feet.forEach((foot,i)=>{
        if(foot.lift<.001&&b.feet[i].lift<.001)
          assert.ok(Math.hypot(b.feet[i].x-foot.x,b.feet[i].z-foot.z)<.004,id+' slides at '+t.toFixed(2))
      })
      assert.ok(a.feet.some(f=>f.lift<.012),id+' has both feet in the air at '+t.toFixed(2))
      assert.ok(Math.hypot(b.x-a.x,b.z-a.z)*60<1.6,id+' runs')
      // Neither foot is ever farther from the hips than a leg can reach.
      for(const f of a.feet)assert.ok(Math.hypot(f.x-a.x,f.z-a.z)<figure.hip*.72,id+' overreaches at '+t.toFixed(2))
    }
    const end=path.at(99)
    assert.ok(Math.hypot(end.x-4.1,end.z-.9)<1e-6)
  }
})

test('hands arrive where they are laid: Logi behind Aron, both hands on his shoulders',()=>{
  const logi=new CastFigure('logi',material), {mark,hands}=behind({x:2,z:3,yaw:.6})
  const home=blocking(mark,[],logi)
  logi.pose(perform(logi,[{do:'crouchBehind',t:0},{do:'hold',t:0,at:hands}],3,{blocking:home}))
  for(const side of ['L','R'] as const) {
    const gap=at(logi,('hand'+side) as 'handL').distanceTo(new T.Vector3(...hands[side]))
    assert.ok(gap<.02,side+' hand is '+gap.toFixed(3)+' m off')
  }
  assert.ok(at(logi,'head').y<1.4,'he makes himself small')
  // A pointing hand is on the line to what it points at.
  const arelia=new CastFigure('arelia',material), target=new T.Vector3(3,2.1,4)
  arelia.pose(perform(arelia,[{do:'point',t:0,toward:target.toArray()}],2,{blocking:blocking({x:0,z:0,yaw:0},[],arelia)}))
  const shoulder=at(arelia,'upperL'), hand=at(arelia,'handL')
  assert.ok(hand.sub(shoulder).angleTo(target.sub(shoulder))<.16)
})

test('every gesture moves the figure and keeps it in one piece',()=>{
  const figure=new CastFigure('una',material), home=blocking({x:0,z:0,yaw:0},[],figure), still=numbers(perform(figure,[],1.3,{blocking:home}))
  for(const gesture of castGestures) {
    const pose=perform(figure,[{do:gesture,t:0,toward:[2,1.2,3],at:{L:[.2,1,.4],R:[-.2,1,.4]}}],1.3,{blocking:home})
    assert.notDeepEqual(numbers(pose),still,gesture)
    figure.pose(pose)
    const {min,max}=size(figure.root)
    assert.ok(max.y<2.6&&min.y>-.03&&max.x<1.2&&min.x>-1.2&&max.z<1.3&&min.z>-1.2,gesture+' flies apart '+JSON.stringify({min,max}))
  }
})

test('the company: hired people appear, act and leave with one shadow draw between them',()=>{
  const cast=new Company(['arelia','logi',{id:'gummi',dress:'work',hat:0xffffff}],flat)
  assert.equal(meshes(cast.root).length,4)
  assert.deepEqual(cast.ids,['arelia','logi','gummi'])
  assert.ok(cast.ids.every(id=>!cast.figure(id).root.visible))
  cast.play('logi',2,[{do:'wave',t:1}],{blocking:cast.path('logi',{x:3,z:1,yaw:0})})
  assert.equal(cast.figure('logi').root.visible,true)
  assert.equal(cast.figure('logi').root.position.x,3)
  cast.play('arelia',2,[],{seat:seats.bale})
  assert.ok(at(cast.figure('arelia'),'head').y<1.35,'sitting on a bale')
  cast.only(['arelia'])
  assert.equal(cast.figure('logi').root.visible,false)
  assert.throws(()=>cast.figure('betty'),/not in this company/)
})

test('a scene in data becomes walks, turns and gestures',()=>{
  const figure=new CastFigure('kristjan',material), marks:Record<string,{x:number,z:number,yaw:number}>={'hall.porch':{x:0,z:0,yaw:0},'hall.board':{x:3,z:0,yaw:1}}
  const acts:SceneAct[]=[{who:'kristjan',at:'hall.porch',t:0,do:'stand'},{who:'logi',at:'hall.board',t:0,do:'wave'},
    {who:'kristjan',at:'hall.board',t:2,do:'stand'},{who:'kristjan',at:'hall.board',t:7,do:'arm',toward:'aron'},{who:'kristjan',at:'hall.board',t:9,do:'drop'}]
  const part=partOf('kristjan',acts,figure,m=>marks[m],()=>[0,1,4])!
  assert.equal(part.blocking.at(1).x,0)
  assert.ok(Math.abs(part.blocking.at(6.9).x-3)<1e-6)
  assert.deepEqual(part.acts.map(a=>[a.do,a.t,a.dur]),[['raise',7,2]])
  assert.equal(partOf('una',acts,figure,m=>marks[m],()=>[0,1,4]),undefined)
})

test('a hand that has something to say lets go of what it holds',()=>{
  const figure=new CastFigure('gudni',material), home=blocking({x:0,z:0,yaw:0},[],figure), grip={L:[.17,1,.4],R:[-.17,1,.4]} as const
  figure.pose(perform(figure,[{do:'hold',t:0,at:grip},{do:'wave',t:2,dur:2,arm:'L'}],3,{blocking:home}))
  assert.ok(at(figure,'handL').y>1.6,'the left hand waves')
  assert.ok(at(figure,'handR').distanceTo(new T.Vector3(...grip.R))<.02,'the right one stays on the wheel')
  figure.pose(perform(figure,[{do:'hold',t:0,at:grip},{do:'wave',t:2,dur:2,arm:'L'}],6,{blocking:home}))
  assert.ok(at(figure,'handL').distanceTo(new T.Vector3(...grip.L))<.02,'and the left goes back to it')
})

test('drivers sit in their own machines: in the cab, or out of a car window',()=>{
  const model=(id:string)=>{const car=cars.find(c=>c.id===id)!;return makeVehicle(car,makeTune(car)).root}
  const massey=model('massey'), cab=seatInCab(massey,'gudni',material), shell=size(massey)
  cab.play(1,[{do:'nod',t:0}])
  assert.equal(massey.getObjectByName('Driver and steering wheel')!.visible,false)
  const head=at(cab.figure,'head')
  assert.ok(shell.containsPoint(head),'his head is inside the cab')
  assert.ok(head.x<.3&&head.x>-.3)
  const wheel=cab.root.getObjectByName('Steering wheel')!.getWorldPosition(new T.Vector3())
  for(const hand of ['handL','handR'] as const)assert.ok(at(cab.figure,hand).distanceTo(wheel)<.26,hand+' is on the wheel')
  const volvo=model('cx30'), halla=leanOut(volvo,'halla',material,{side:.8,sill:.98,ahead:.1})
  halla.play(1,[{do:'wave',t:0,arm:'L'}])
  assert.ok(at(halla.figure,'head').x<-.82,'her head is outside the door')
  // Only arms hang outside the door: the rest of her stays on the seat side of it.
  const {mesh}=halla.figure, joint=mesh.geometry.getAttribute('skinIndex'), point=new T.Vector3()
  for(let i=0;i<joint.count;i++) {
    if(/upper|fore|hand|fingers|index|thumb/.test(mesh.skeleton.bones[joint.getX(i)].name))continue
    mesh.localToWorld(mesh.getVertexPosition(i,point))
    assert.ok(point.y>.94||point.x>-.82,'her coat hangs through the door at '+point.toArray().map(n=>n.toFixed(2)))
  }
  halla.play(1,[],0)
  assert.equal(halla.root.visible,false)
})

test('a car never shows two drivers: the painted one leaves when the real one leans out',()=>{
  activateGraphics({quality:'high'})
  try {
    const car=cars.find(c=>c.id==='rover')!, model=makeVehicle(car,makeTune(car)), other=makeVehicle(car,makeTune(car))
    const pane=model.lamps.frame.getObjectByName('Privacy glass') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0]
    pane.material.onBeforeCompile(shader,{} as T.WebGLRenderer)
    assert.match(shader.fragmentShader,/occupied\s*=\s*pilot\.a\s*\*\s*\(1\.-cabinAway\)/)
    assert.match(shader.fragmentShader,/shellLight\s*=\s*exposure\*occupied\*pilot\.rgb/)
    assert.equal(shader.uniforms.cabinAway.value,0,'a car that races has its driver')
    const betty=leanOut(model.root,'betty',material,{side:.82,sill:1.25,ahead:.06})
    betty.play(1)
    assert.equal(shader.uniforms.cabinAway.value,1)
    betty.play(1,[],0)
    assert.equal(shader.uniforms.cabinAway.value,0,'she sits down again')
    emptySeat(model.root)
    assert.equal(shader.uniforms.cabinAway.value,1,'she stands beside it')
    assert.equal(cabinFor.get(other.lamps.frame)?.away?.value??0,0,'the same car elsewhere keeps its driver')
  } finally {activateGraphics({quality:'low'})}
  const massey=cars.find(c=>c.id==='massey')!, tractor=makeVehicle(massey,makeTune(massey)).root, stock=tractor.getObjectByName('Driver and steering wheel')!
  emptySeat(tractor)
  assert.equal(stock.visible,false)
  emptySeat(tractor,0)
  assert.equal(stock.visible,true)
})

test('props are one mesh each and hang on the joint that carries them',()=>{
  const figure=new CastFigure('sigurvins',material), logi=new CastFigure('logi',material), langafi=new CastFigure('kristjan',material), kolla=new Kolla(material)
  assert.equal(guitar(figure,material).parent,figure.joint('chest'))
  assert.equal(keys(logi,material).parent,logi.joint('handR'))
  const mask=weldingMask(langafi,material)
  const low=(up:number)=>{mask.raise(up);fresh(langafi.root);return new T.Box3().setFromObject(mask.mesh,true).min.y-at(langafi,'eyes').y}
  assert.ok(low(0)<-.08,'down, it covers the face')
  assert.ok(low(1)>.015,'up, it clears the eyes: '+low(1).toFixed(3))
  const {turnip,snow,cup,hay,rope}=kollaProps(kolla,material)
  assert.deepEqual([turnip,snow,cup,hay,rope].map(o=>o.parent),(['jaw','head','neck','head','jaw'] as const).map(j=>kolla.joint(j)))
  kolla.root.updateMatrixWorld(true)
  const nose=kolla.nose.clone(), away=rope.getObjectByName('Rope · lead')!.getWorldPosition(new T.Vector3())
  assert.ok(away.distanceTo(nose)<.35&&away.z>nose.z,'the rope leads away in front of her')
  // Up out of the right hand and down behind the back.
  const from=new T.Vector3(0,1.2,.4), to=new T.Vector3(0,.9,-.3)
  assert.ok(tossed(from,to,.7).y>1.5)
  assert.ok(tossed(from,to,1.3).distanceTo(to)<1e-6)
})

test('every name a scene may call has a body',()=>{
  assert.equal(castOf('eyrun'),'eyrun')
  assert.equal(castOf('kristjanG'),'kristjanG')
  assert.equal(castOf('mamma'),'eyrun')
  assert.equal(castOf('logi'),'logi')
  assert.equal(castOf('aron'),undefined)
  assert.equal(castOf('kolla'),undefined)
})

test('what people hold stands right while they use it',()=>{
  const use=(figure:CastFigure,act:Gesture,arm:'L'|'R'='R')=>{
    figure.pose(perform(figure,[{do:act,t:0,arm}],2,{blocking:blocking({x:0,z:0,yaw:0},[],figure)}))
    figure.root.updateMatrixWorld(true)
  }
  const top=(o:T.Object3D)=>new T.Vector3(0,1,0).applyQuaternion(o.getWorldQuaternion(new T.Quaternion()))
  const host=new CastFigure('sigurvins',material), microphone=held.microphone(host,material)
  use(host,'speak')
  const mouth=at(host,'rest'), head=microphone.localToWorld(new T.Vector3(0,.1,0))
  assert.ok(head.distanceTo(mouth)<.16,'the microphone is '+head.distanceTo(mouth).toFixed(2)+' m from his mouth')
  for(const [who,make,act] of [['siggi',held.mug,'toast'],['kristjanG',held.milk,'toast'],['brodir',held.wrench,'toast']] as const) {
    const figure=new CastFigure(who,material), thing=make(figure,material)
    use(figure,act)
    assert.ok(top(thing).y>.97,thing.name+' stands upright')
    assert.equal(meshes(thing).length,1)
  }
  const betty=new CastFigure('betty',material), pole=held.flag(betty,new T.Group())
  use(betty,'flag')
  assert.ok(top(pole).y>.97)
  const up=at(betty,'handR').y
  betty.pose(perform(betty,[{do:'flag',t:0,dur:2}],1.99))
  const down=at(betty,'handR').y
  assert.ok(up>1.55&&down<up-.45,'the flag drops when the act ends: '+up.toFixed(2)+' to '+down.toFixed(2))
  const gauja=new CastFigure('gauja',material)
  assert.equal(held.clipboard(gauja,material).parent,gauja.joint('handL'))
  assert.equal(grip(gauja,new T.Group(),'raise').parent,gauja.joint('handR'))
  const langafi=new CastFigure('kristjan',material), mask=weldingMask(langafi,material)
  mask.take('R')
  assert.equal(mask.mesh.parent!.parent,langafi.joint('handR'))
  mask.raise(1)
  assert.equal(mask.mesh.parent!.parent,langafi.joint('head'))
})

test('the last plan, one by one: soot that wipes off, dark glasses, a visor, red socks, bathing clothes',()=>{
  const langafi=new CastFigure('kristjan',material), smudge=soot(langafi)
  assert.equal(smudge.mesh.visible,true)
  smudge.wipe(1)
  assert.equal(smudge.mesh.visible,false)
  langafi.pose(perform(langafi,[{do:'wipe',t:0}],.95))
  langafi.root.updateMatrixWorld(true)
  const sleeve=new T.Line3(at(langafi,'foreR'),at(langafi,'handR')), cheek=langafi.joint('head').localToWorld(new T.Vector3(-.07,.08,.12))
  assert.ok(sleeve.closestPointToPoint(cheek,true,new T.Vector3()).distanceTo(cheek)<.14,'the sleeve passes over the cheek')

  const halla=new CastFigure('halla',material), glasses=sunglasses(halla,material), eyes=()=>at(halla,'eyes').y
  const low=()=>size(glasses.mesh).min.y
  assert.ok(low()<eyes(),'on her nose')
  glasses.raise(1)
  assert.ok(low()>eyes()+.02,'in her hair')

  const rider=new CastFigure('kristjanG',material), turn=()=>rider.joint('sway').quaternion.clone()
  const shut=turn()
  rider.pose(perform(rider,[{do:'visor',t:0}],3))
  assert.ok(turn().angleTo(shut)>.8,'the visor goes up and stays up')

  const colours=(f:CastFigure)=>{
    const c=f.mesh.geometry.getAttribute('color'), p=f.mesh.geometry.getAttribute('position'), feet:number[]=[], chest:number[]=[]
    for(let i=0;i<c.count;i++)(p.getY(i)<.3?feet:p.getY(i)>.8&&p.getY(i)<1.2?chest:[]).push(c.getX(i)-c.getZ(i))
    return [feet,chest].map(l=>l.reduce((a,b)=>a+b,0)/l.length)
  }
  const [socks]=colours(new CastFigure('logi',material,{dress:'socks'})), [shoes]=colours(new CastFigure('logi',material))
  assert.ok(socks>shoes+.2,'two red socks')
  for(const id of ['siggi','halla'] as const) {
    const own=new CastFigure(id,material), bath=new CastFigure(id,material,{dress:'bath'})
    assert.ok(bath.triangles<own.triangles)
    assert.equal(bath.height,own.height)
  }
})

test('a sheet follows whoever is under it: head, arms and all, and Bettý folds the cover over her arm',()=>{
  const logi=new CastFigure('logi',material,{dress:'socks'}), sheet=new DuvetCover({plain:true,size:1.12}), ray=new T.Raycaster(), v=new T.Vector3(), up=new T.Vector3(0,1,0)
  ;(sheet.mesh.material as T.Material).side=T.DoubleSide
  const place=blocking({x:2,z:1,yaw:.7},[],logi), {position}=logi.mesh.geometry.attributes
  for(const act of ['look','armsOut','tiptoe'] as const) {
    logi.pose(perform(logi,[{do:act,t:0}],1.3,{blocking:place}))
    logi.root.updateMatrixWorld(true)
    sheet.drape(overFigure(logi,1.3),{eyes:1,face:.27,apart:.05})
    sheet.mesh.updateMatrixWorld(true)
    sheet.mesh.geometry.computeBoundingSphere()
    let seen=0, all=0
    for(let i=0;i<position.count;i+=5) {
      logi.mesh.localToWorld(logi.mesh.getVertexPosition(i,v))
      if(v.y<1.1)continue
      all++
      ray.set(v,up)
      if(!ray.intersectObject(sheet.mesh).length)seen++
    }
    assert.ok(seen/all<.02,act+': '+seen+' of '+all+' points show')
    overFigure(logi,1.3)(0,1.4,v)
    assert.ok(v.y>.45,'the red socks show under the hem')
  }
  const betty=new CastFigure('betty',material), cover=new DuvetCover()
  betty.pose(perform(betty,[{do:'carry',t:0,arm:'L'}],1))
  const folded=overArm(betty)
  cover.drape(folded)
  const box=size(cover.mesh), small=box.getSize(new T.Vector3()), arm=at(betty,'foreL').lerp(at(betty,'handL'),.6)
  assert.ok(Math.max(small.x,small.y,small.z)<.7,'folded small: '+small.toArray().map(n=>n.toFixed(2)))
  assert.ok(box.distanceToPoint(arm)<.05,'it hangs on her arm')
  // From her arm to over his own head.
  const ends=(k:number)=>{const shape:ClothShape=pulledOver(folded,logi,k), out=new T.Vector3();shape(.3,.4,out);return out}
  folded(.3,.4,v)
  assert.ok(ends(0).distanceTo(v)<1e-6)
  overFigure(logi)(.3,.4,v)
  assert.ok(ends(1).distanceTo(v)<1e-6)
  assert.ok([.2,.4,.6,.8].every(k=>ends(k).toArray().every(Number.isFinite)))
})

test('Gummi, Mummi and Bettý are the same people in the road crew as in the scenes',()=>{
  const car=cars.find(c=>c.id==='rover')!, rover=makeVehicle(car,makeTune(car)).root
  for(const who of ['gummi','mummi'] as const) {
    const man=foreman(who), [mesh,...rest]=meshes(man.root)
    assert.equal(rest.length,0)
    assert.match(man.root.name,who==='gummi'?/^Gummi/:/^Mummi$/)
    man.update(1,0)
    const before=mesh.parent!.getObjectByName('handR')!.matrix.clone()
    for(let i=0;i<30;i++)man.update(1/30,1)
    assert.ok(!mesh.parent!.getObjectByName('handR')!.matrix.equals(before),'he talks with his hands')
  }
  const betty=bettyFigure(rover)
  for(const t of [0,1.5,3,5,8]) {
    betty.update(t,1)
    rover.updateMatrixWorld(true)
    assert.ok(betty.root.getObjectByName('head')!.getWorldPosition(new T.Vector3()).x<-.82,'she can be seen outside the painted glass')
  }
})

test('Kolla: her layers go on one at a time, within the budget of a close-up',()=>{
  const kolla=new Kolla(material)
  assert.ok(kolla.triangles.kolla<=3800,'Kolla has '+kolla.triangles.kolla)
  assert.ok(kolla.triangles.lights<=1200&&kolla.triangles.bells<=700)
  const shown=()=>{const names:string[]=[];kolla.root.traverseVisible(n=>{if((n as T.Mesh).isMesh)names.push(n.name)});return names}
  assert.deepEqual(shown(),['Kolla · figure'])
  kolla.dress({lights:true})
  assert.deepEqual(shown().sort(),['Kolla · fairy lights','Kolla · figure','Kolla · glow'])
  kolla.dress({bells:1})
  assert.deepEqual(shown(),['Kolla · figure','Kolla · bells'])
  kolla.pose(kollaAt([],1))
  const bells=[0,1,2,3,4].map(i=>kolla.joint(('bell'+i) as 'bell0').scale.x>.5)
  assert.deepEqual(bells,[true,false,false,false,false])
  const {min,max}=size(kolla.mesh)
  assert.ok(max.y>1.05&&max.y<1.4,'she stands '+max.y.toFixed(2))
  assert.ok(Math.abs(min.y)<.02)
})

test('Kolla trots without sliding, backs away on the rope, and lies down',()=>{
  const way=track([[0,0],[4,1],[9,-1]]), back=track([[0,0],[0,-3]],true)
  assert.ok(way.length>9)
  for(const [route,speed,gait] of [[way,2.8,'trot'],[way,6.2,'bound'],[back,.6,'walk']] as const) {
    const stage={track:route,distance:(t:number)=>Math.max(0,t-.5)*speed,gait}
    let moved=0
    for(let t=.6;t<route.length/speed;t+=1/60) {
      const a=kollaAt([],t,stage), b=kollaAt([],t+1/60,stage)
      a.feet.forEach((f,i)=>{if(f.lift<1e-4&&b.feet[i].lift<1e-4)assert.ok(Math.hypot(f.x-b.feet[i].x,f.z-b.feet[i].z)<.006,gait+' slides at '+t.toFixed(2))})
      moved+=Math.hypot(a.x-b.x,a.z-b.z)
    }
    assert.ok(moved>2,gait)
  }
  // Going backwards she still faces the way she came from.
  assert.ok(Math.abs(Math.cos(back.at(1).yaw)-1)<.01)
  const kolla=new Kolla(material)
  kolla.pose(kollaAt([{do:'lieDown',t:0}],4))
  assert.ok(size(kolla.mesh).max.y<.95)
  kolla.pose(kollaAt([{do:'sit',t:0}],2))
  assert.ok(size(kolla.mesh).min.y>-.05&&kolla.joint('tail').position.y<.55&&kolla.joint('head').position.y>1,'she sits with her head up')
  for(const gesture of ['headUp','chew','lieDown','tug','look','baa','nod','shake','reach','hop','sit'] as KollaGesture[]) {
    const pose=kollaAt([{do:gesture,t:0,toward:[1,1,3]}],1.4)
    assert.ok(numbers(pose).every(Number.isFinite),gesture)
    assert.deepEqual(numbers(kollaAt([{do:gesture,t:0,toward:[1,1,3]}],1.4)),numbers(pose))
  }
})

test('the duvet cover lies, hangs, sails and lands in one piece at every second',()=>{
  const kolla=new Kolla(material), cover=new DuvetCover(), point=new T.Vector3(), next=new T.Vector3()
  kolla.pose(kollaAt([],0,{stand:{x:2,z:1,yaw:.4}}))
  assert.ok(cover.triangles<=1800)
  assert.equal(meshes(cover.mesh).length,1)
  const on:readonly [number,number,number]=[6,0,3]
  const shapes=[onKolla(kolla,1),onKolla(kolla,1,3,2),onLine([0,2,0],[2.2,2,0],1,.9),sail([0,3,0],{t:2}),overPerson(on,1.84),
    ...[0,.6,1.4,2,2.6,3.4,4.4,5.6,6.2,6.6,7,8].map(t=>releaseAt(kolla,{t:0,on,height:1.84},t).shape)]
  for(const [n,shape] of shapes.entries()) {
    for(let x=-duvetWide/2;x<duvetWide/2-.05;x+=.1)for(let z=-duvetLong/2;z<duvetLong/2-.05;z+=.1) {
      shape(x,z,point)
      shape(x+.02,z+.02,next)
      assert.ok(point.toArray().every(Number.isFinite),'shape '+n)
      assert.ok(point.y>-.01,'shape '+n+' goes through the ground: '+point.y.toFixed(2))
      assert.ok(point.distanceTo(next)<.22,'shape '+n+' tears at '+x.toFixed(2)+', '+z.toFixed(2)+': '+point.distanceTo(next).toFixed(3))
    }
  }
  // Worn, it covers her back and hides her nose; landed, it covers his head.
  const worn=onKolla(kolla,1)
  cover.drape(worn,{glow:1,eyes:1})
  const box=size(cover.mesh), her=size(kolla.mesh)
  assert.ok(box.max.y>=her.max.y-.02,'the crown is covered')
  assert.ok(box.min.y>0&&box.min.y<.35,'the hem hangs near the ground')
  releaseAt(kolla,{t:0,on,height:1.84},9).shape(0,0,point)
  assert.ok(point.y>1.84&&Math.hypot(point.x-on[0],point.z-on[2])<.05)
})

test('nothing of Kolla shows through the cover while she wears it or while it swells',()=>{
  const kolla=new Kolla(material), cover=new DuvetCover(), ray=new T.Raycaster(), up=new T.Vector3(0,1,0), v=new T.Vector3()
  ;(cover.mesh.material as T.Material).side=T.DoubleSide
  const points=kolla.mesh.geometry.getAttribute('position').count
  for(const t of [0,.6,1.3,2.1]) {
    kolla.pose(kollaAt([{do:'look',t:0,toward:[3,1,3]}],t,{covered:true}),undefined,t)
    kolla.root.updateMatrixWorld(true)
    for(const shape of [onKolla(kolla,t,2.6,t*9),...t<1.7?[releaseAt(kolla,{t:0,on:[3,0,1],height:1.84},t).shape]:[]]) {
      cover.drape(shape)
      cover.mesh.updateMatrixWorld(true)
      cover.mesh.geometry.computeBoundingSphere()
      for(let i=0;i<points;i+=7) {
        kolla.mesh.localToWorld(kolla.mesh.getVertexPosition(i,v))
        if(v.y<.66)continue
        ray.set(v,up)
        assert.ok(ray.intersectObject(cover.mesh).length,'she shows at '+v.toArray().map(n=>n.toFixed(2))+' at '+t)
      }
    }
  }
})

test('a pose left alone stands up straight',()=>{
  const pose=neutral()
  assert.deepEqual([pose.lean,pose.tilt,pose.drop,pose.mouth],[0,0,0,'rest'])
})

test('Gummi is the thinnest man in the valley, and his glasses slide down his nose until he tosses his head',()=>{
  const wide=(id:CastId)=>looks[id].build.girth??1
  for(const id of ['siggi','mundi','brodir','halli'] as const)assert.ok(wide('gummi')<wide(id)*.85,id)
  const man=new CastFigure('gummi',material), pose=neutral()
  man.pose(pose)
  const up=at(man,'sway'), head=at(man,'head')
  pose.slide=1
  man.pose(pose)
  const down=at(man,'sway')
  assert.ok(up.y-down.y>.015&&up.y-down.y<.025,'they slide '+(up.y-down.y))
  assert.ok(down.y>head.y,'and stay on his face')
  const slides:number[]=[]
  for(let t=0;t<16;t+=.1)slides.push(perform(man,[],t).slide)
  assert.ok(Math.max(...slides)>.95&&Math.min(...slides)<.05)
  // They creep down and are back up in no time.
  const falls=slides.slice(1).filter((v,i)=>v>slides[i]+1e-6).length, tosses=slides.slice(1).filter((v,i)=>v<slides[i]-1e-6).length
  assert.ok(falls>tosses*8,falls+' down, '+tosses+' up')
  assert.equal(perform(new CastFigure('siggi',material),[],6).slide,0)
})
