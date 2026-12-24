import assert from 'node:assert/strict'
import test from 'node:test'
import * as T from 'three'
import { builds, heroGestures, heroPose, heroStage, hopSeconds, type HeroAct, type HeroId, type HeroStage } from '../src/story-acting'
import { grips } from '../src/story-acting-hands'
import { brimAt, hats } from '../src/story-acting-props'
import { makeHeroes } from '../src/story-acting-rig'
import { makeStoryActors } from '../src/story-actors'

const both:HeroId[]=['aron','joi'], pair=makeHeroes('rally')
const act=(who:HeroId,what:string,more:Partial<HeroAct>={}):HeroAct=>({who,t:0,do:what,...more})
const named=(root:T.Object3D,name:string)=>{
  const found:T.Object3D[]=[]
  root.traverse(o=>{if(o.name===name)found.push(o)})
  return found
}
const one=(root:T.Object3D,name:string)=>named(root,name)[0]
const shown=(node:T.Object3D)=>{
  for(let n:T.Object3D|null=node;n;n=n.parent)if(!n.visible)return false
  return true
}
type Stages=Partial<Record<HeroId,HeroStage>>
function play(acts:readonly HeroAct[],t:number,stage:Stages={},way={yaw:.4,pitch:-.1},heroes=pair) {
  heroes.apply({aron:heroPose('aron',acts,t,()=>way,Infinity,stage.aron),joi:heroPose('joi',acts,t,()=>way,Infinity,stage.joi)})
  heroes.root.updateMatrixWorld(true)
}
const floorOf=(who:HeroId)=>one(pair[who].rig,'Boots').parent!
/** A place on the hand, in the actor's own centimetres. i is 0 for the right hand. */
function grip(who:HeroId,i:0|1,by:keyof typeof grips) {
  const s=i?1:-1, hand=named(pair[who].rig,'Hand').find(h=>Math.sign(h.parent!.parent!.position.x)===s)!
  const [x,y,z]=grips[by]
  return floorOf(who).worldToLocal(hand.localToWorld(new T.Vector3(s*x,y,z)))
}
const boots=(who:HeroId)=>one(pair[who].rig,'Boots').children[0] as T.Mesh
const near=(a:T.Vector3,b:readonly number[],far:number,what:string)=>{
  const d=a.distanceTo(new T.Vector3(...b))
  assert.ok(d<far,what+' is '+d.toFixed(2)+' cm off')
}

test('the bones in the pose are the bones of the puppets',()=>{
  const actors=makeStoryActors()
  for(const who of both) {
    const rig=actors[who], b=builds[who], body=one(rig,'Body'), shoulder=named(rig,'Shoulder').find(s=>s.position.x>0)!
    assert.ok(Math.abs(body.position.y-b.hip)<.6,'hip '+body.position.y)
    assert.ok(Math.abs(shoulder.position.x-b.shoulder[0])<.05 && Math.abs(shoulder.position.y-b.shoulder[1])<.05,who+' shoulder '+shoulder.position.toArray())
    const elbow=one(shoulder,'Elbow'), hand=one(shoulder,'Hand')
    assert.ok(Math.abs(-elbow.position.y-b.upper)<.05,who+' upper '+elbow.position.y)
    assert.ok(Math.abs(-hand.position.y-b.lower)<.05,who+' lower '+hand.position.y)
    assert.ok(Math.abs(hand.scale.x-b.hand)<1e-6,who+' hand '+hand.scale.x)
    assert.ok(Math.abs(b.hip+one(rig,'Head').position.y-b.neck)<.6,who+' neck '+one(rig,'Head').position.y)
  }
  play([],0)
  for(const who of both) {
    const eye=floorOf(who).worldToLocal(one(pair[who].rig,'Eye').getWorldPosition(new T.Vector3()))
    assert.ok(Math.abs(eye.y-builds[who].eyes)<2.5,who+' eyes at '+eye.y)
    assert.ok(Math.abs(pair[who].eyeHeight*100-eye.y)<5)
  }
})

test('the rig remembers nothing: seeking about lands on the same picture',()=>{
  const acts=both.flatMap(who=>heroGestures.map((what,i)=>act(who,what,{t:i*1.1,toward:'x'})))
  const other=makeHeroes('rally'), times=Array.from({length:32},(_,i)=>i*1.07)
  const picture=(heroes:typeof pair)=>{
    const out:number[]=[]
    heroes.root.traverse(o=>{
      if(!shown(o))return
      out.push(...o.matrixWorld.elements)
      if(o instanceof T.Mesh && (o.name==='Acting hand'||o.name==='Boots · surface'||o.name==='Head · surface'))
        for(let i=0;i<o.geometry.attributes.position.count;i+=41)out.push(o.geometry.attributes.position.getX(i),o.geometry.attributes.position.getY(i),o.geometry.attributes.position.getZ(i))
    })
    return out
  }
  const first=times.map(t=>{play(acts,t);return picture(pair)})
  assert.ok(first.every(p=>p.every(Number.isFinite)))
  for(const i of [...times.keys()].reverse()) {
    play(acts,times[i],{},undefined,other)
    const again=picture(other)
    assert.equal(again.length,first[i].length,'at '+times[i])
    assert.ok(again.every((v,k)=>Math.abs(v-first[i][k])<1e-4),'at '+times[i])
  }
})

test('the hands get where the scene says they are',()=>{
  for(const who of both) {
    const child=who==='aron', side=child?1:0, stage=heroStage(who)
    play([act(who,'accuse')],1.4)
    const pose=heroPose(who,[act(who,'accuse')],1.4)
    near(grip(who,side,'tip'),pose.hands[side].layers.at(-1)!.shape.at,.3,who+' accuses')
    for(const kind of ['bar','cord','rope'] as const) {
      const pulling:HeroStage={handle:{at:[0,child?72:108,child?27:40],kind,give:8}}
      for(const t of [.4,.9,1.6]) {
        play([act(who,'pull')],t,{[who]:pulling})
        const {hands}=heroPose(who,[act(who,'pull')],t,undefined,Infinity,pulling)
        for(const i of [0,1] as const)if(hands[i].layers.at(-1)!.w>.999)near(grip(who,i,'palm'),hands[i].layers.at(-1)!.shape.at,1.2,who+' '+kind+' at '+t)
      }
    }
    // The chalk touches the board all the way round the drawing.
    for(let t=.95;t<2.8;t+=.1) {
      play([act(who,'chalk')],t)
      near(grip(who,side,'chalk'),heroPose(who,[act(who,'chalk')],t).hands[side].layers.at(-1)!.shape.at,1.6,who+' chalk at '+t.toFixed(2))
      assert.ok(Math.abs(grip(who,side,'chalk').z-stage.board.at[2])<2.4)
    }
  }
  const {wheel:{at:[x,y,z],r}}=heroStage('joi')
  play([act('joi','sit')],.5)
  for(const i of [0,1] as const)assert.ok(Math.abs(grip('joi',i,'knuckles').distanceTo(new T.Vector3(x,y,z))-r)<2,'on the rim')
  play([act('joi','key')],.5)
  near(grip('joi',0,'pinch'),heroStage('joi').key,.4,'the key')
  play([act('joi','dip')],.62)
  const [px,py,pz]=heroStage('joi').pot
  near(grip('joi',0,'tip'),[-px,py,pz],1.5,'the hot water')
})

test('the wheel grips match the actual cabin, including the greeting and a change of driver',()=>{
  // makeCabin places the wheel in metres, +z ahead. Its top leans back
  // towards the driver. A sphere-to-knuckle distance misses the opposite tilt.
  const rim=new T.Vector3(.37,.915,.36), seat=new T.Vector3(.36,1.265,-.06)
  seat.y-=pair.joi.eyeHeight
  const wheelDistance=(v:T.Vector3)=>{
    const pt=v.multiplyScalar(.01).add(seat).sub(rim).applyAxisAngle(new T.Vector3(1,0,0),.42)
    return Math.hypot(Math.hypot(pt.x,pt.y)-.17,pt.z)*100
  }
  const sit=act('joi','sit'), greet=act('joi','greet',{t:1})
  for(const t of [0,1.35,1.9,2.6]) {
    play([sit,greet],t)
    const contact=wheelDistance(grip('joi',0,t>1&&t<2?'palm':'knuckles'))
    assert.ok(contact<2,'right hand '+contact.toFixed(2)+' cm off the rim at '+t)
    assert.ok(wheelDistance(grip('joi',1,'knuckles'))<2,'left hand off the rim at '+t)
  }
  // In the Massey close-up, Aron has both hands at ten to two.
  const wheel={at:[0,75,26] as const,r:20,tilt:-.65}
  play([act('aron','sit')],.9,{aron:{drives:true}})
  for(const i of [0,1] as const) {
    const at=grip('aron',i,'knuckles').sub(new T.Vector3(...wheel.at))
      .applyAxisAngle(new T.Vector3(1,0,0),-wheel.tilt)
    near(at,[(i?1:-1)*wheel.r*Math.sin(Math.PI/3),wheel.r*.5,0],1.8,'Aron on the Massey wheel')
  }
})

test('both heads pass under the roof rails and clear the window sills in Vaktin',()=>{
  const vertex=new T.Vector3()
  for(const who of both) {
    const hero=pair[who], child=who==='aron', head=one(hero.rig,'Head · surface') as T.Mesh
    const p=head.geometry.attributes.position
    const acts=[act(who,'sit',{t:-1}),act(who,'leanOut',{dur:.4})]
    const offset=new T.Vector3(child?-.36:.36,(child?1.13:1.265)-hero.eyeHeight,child?-.03:-.06)
    let far=0
    for(let i=0;i<=32;i++) {
      const t=i/20
      play(acts,t)
      const local=hero.rig.matrixWorld.clone().invert().multiply(head.matrixWorld)
      for(let j=0;j<p.count;j++) {
        const {x,y,z}=vertex.fromBufferAttribute(p,j).applyMatrix4(local).add(offset)
        if(Math.abs(x)<.63 && z<.18)assert.ok(y<1.43,who+' meets the roof at '+t)
        if(Math.abs(x)>.74)assert.ok(y>.98,who+' meets the door at '+t)
        far=Math.max(far,Math.abs(x))
      }
    }
    assert.ok(far>.92,who+' must get his head outside')
  }
})

test('afi finds the near shoulder and the stray lock, wherever Aron stands',()=>{
  for(const [apart,raised] of [[.62,0],[.72,.275],[.5,.1]]) {
    pair.aron.rig.position.set(-apart/2,raised,0)
    pair.joi.rig.position.set(apart/2,0,0)
    play([act('joi','handOnShoulder')],1)
    const cap=named(pair.aron.rig,'Shoulder').find(s=>s.position.x>0)!.getWorldPosition(new T.Vector3())
    const palm=floorOf('joi').localToWorld(grip('joi',0,'palm'))
    assert.ok(palm.distanceTo(cap)<.07 && palm.y>cap.y+.02,'the palm is '+palm.distanceTo(cap).toFixed(3)+' m from the shoulder at '+apart)
    play([act('joi','tuckHair')],.55)
    const tip=floorOf('joi').localToWorld(grip('joi',0,'tip')), head=one(pair.aron.rig,'Head').localToWorld(new T.Vector3(0,22,12))
    assert.ok(tip.distanceTo(head)<.09,'two fingers are '+tip.distanceTo(head).toFixed(3)+' m from the lock at '+apart)
  }
  pair.aron.rig.position.set(0,0,0)
  pair.joi.rig.position.set(0,0,0)
})

test('the legs bend without a seam, the soles stay flat on the ground and both boots leave it together',()=>{
  const bottom=(who:HeroId,s:number)=>{
    const p=boots(who).geometry.attributes.position, hips=8
    let low=Infinity
    for(let i=0;i<p.count;i++)if(Math.sign(p.getX(i))===s && Math.abs(p.getX(i))>hips/2)low=Math.min(low,p.getY(i))
    return low
  }
  const size=(g:T.BufferGeometry)=>{
    const p=g.attributes.position, index=g.index!, [a,b,c]=[0,1,2].map(()=>new T.Vector3())
    let sum=0
    for(let i=0;i<index.count;i+=3) {
      a.fromBufferAttribute(p,index.getX(i))
      b.fromBufferAttribute(p,index.getX(i+1)).sub(a)
      c.fromBufferAttribute(p,index.getX(i+2)).sub(a)
      sum+=b.cross(c).length()/2
    }
    return sum
  }
  const before=makeStoryActors(undefined,'rally')
  before.pose(0,false,true)
  for(const who of both) {
    play([],0)
    const old=size((one(before[who],'Boots').children[0] as T.Mesh).geometry)
    assert.ok(Math.abs(size(boots(who).geometry)/old-1)<.01,who+' has the same cloth as before')
    const flat=[-1,1].map(s=>bottom(who,s))
    for(const [what,t] of [['bounce',.1],['pull',1],['dip',.6],['nod',.15]] as const) {
      play([act(who,what)],t)
      for(const [k,s] of [-1,1].entries())assert.ok(Math.abs(bottom(who,s)-flat[k])<.35,who+' '+what+' lifts a sole '+bottom(who,s))
    }
    const high=[]
    for(let t=0;t<hopSeconds;t+=.02) {
      play([act(who,'hop')],t)
      const [a,b]=[-1,1].map(s=>bottom(who,s))
      assert.ok(Math.abs(a-b)<.05,'one boot first at '+t)
      high.push(a)
    }
    assert.ok(Math.max(...high)>4 && Math.max(...high)<10)
  }
})

test('he sits on the bale and not in it, and the boots hang clear of the ground',()=>{
  for(const [who,seat] of [['aron',52],['joi',60]] as const) {
    play([act(who,'sit',{face:who==='aron'?'smile':undefined})],2.3,{[who]:{seat}})
    const p=boots(who).geometry.attributes.position
    let under=Infinity, sole=Infinity
    for(let i=0;i<p.count;i++) {
      // Over the bale, which ends under the knees, and below it.
      if(p.getZ(i)<(who==='aron'?8:14))under=Math.min(under,p.getY(i))
      sole=Math.min(sole,p.getY(i))
    }
    assert.ok(under>seat-3.2 && under<seat+3,who+' sits at '+under.toFixed(1)+' on '+seat)
    if(who==='aron')assert.ok(sole>8,'the boots hang at '+sole)
    // His hands lie on his knees, on the cloth and not in it.
    for(const i of [0,1] as const) {
      const palm=grip(who,i,'palm')
      let top=-Infinity
      for(let k=0;k<p.count;k++)if(Math.hypot(p.getX(k)-palm.x,p.getZ(k)-palm.z)<4)top=Math.max(top,p.getY(k))
      assert.ok(Math.abs(palm.y-top)<1.6,who+' holds a hand '+(palm.y-top).toFixed(1)+' over his knee')
    }
  }
})

test('one mouth at a time, and a shut eye is a lid and not a flat eyeball',()=>{
  for(const face of ['closed','smile','grin','set','oh'] as const) {
    play([act('aron','blink',{t:-3,face})],1)
    assert.deepEqual(one(pair.aron.rig,'Mouth').children.filter(m=>m.visible).map(m=>m.name),['Mouth · '+face])
  }
  for(const who of both) {
    const open=()=>[named(pair[who].rig,'Eye').map(e=>e.visible),named(pair[who].rig,'Eye closed').map(e=>e.visible)]
    play([act(who,'still',{t:-1,dur:9})],2)
    assert.deepEqual(open(),[[true,true],[false,false]])
    play([act(who,'blink')],.08)
    assert.deepEqual(open(),[[false,false],[true,true]])
    play([act(who,'wink')],.2)
    assert.equal(open()[0].filter(Boolean).length,1)
    assert.notDeepEqual(open()[0],open()[1])
  }
})

test('a cup of cocoa stands upright before his chest, in the hand he does not wave with, also while he waves',()=>{
  for(const who of both) {
    const acts=[act(who,'cup',{t:-9,dur:99}),act(who,'wave',{t:.5})], cup=one(pair[who].rig,'Cup'), {hip}=builds[who]
    for(let t=0;t<4;t+=.1) {
      play(acts,t)
      assert.ok(shown(cup))
      const up=new T.Vector3(0,1,0).transformDirection(cup.matrixWorld), at=floorOf(who).worldToLocal(cup.getWorldPosition(new T.Vector3()))
      assert.ok(up.y>.985,who+' spills it at '+t.toFixed(1)+': '+up.y.toFixed(3))
      assert.ok(at.z>14&&at.z<36&&Math.abs(at.x)<14&&at.y>hip+6&&at.y<builds[who].neck-10,who+' '+at.toArray().map(v=>v.toFixed(1)))
    }
    play([],0)
    assert.ok(!shown(cup))
  }
})
test('the torch beam runs where he points it and is dark until the click',()=>{
  for(const who of both) {
    const lit=act(who,'torch',{toward:'x',dur:2}), way={yaw:who==='aron'?-.3:.3,pitch:.1}
    play([lit],.45,{},way)
    assert.ok(!named(pair[who].rig,'Torch beam').some(shown))
    play([lit],1.2,{},way)
    assert.equal(named(pair[who].rig,'Torch beam').filter(shown).length,1)
    const beam=pair[who].lens.getWorldDirection(new T.Vector3()), aim=new T.Vector3(Math.cos(way.pitch)*Math.sin(way.yaw),-Math.sin(way.pitch),Math.cos(way.pitch)*Math.cos(way.yaw))
    assert.ok(beam.angleTo(aim)<.04,who+' is '+beam.angleTo(aim)+' off')
    assert.ok(shown(pair[who].lens))
    play([],1)
    assert.ok(!['Torch','Chalk','Car key','Woolly hat'].some(name=>named(pair[who].rig,name).some(shown)))
  }
})

test('under the hat no hair comes through the wool, and the wave shows under the brim',()=>{
  for(const who of both) {
    play([],1,{[who]:{hat:true}})
    const hair=one(pair[who].rig,'Head · surface') as T.Mesh, p=hair.geometry.attributes.position, surf=hair.geometry.attributes.surf, hat=hats[who]
    let through=0, below=0
    for(let i=0;i<p.count;i++) {
      if(surf.getX(i)!==2)continue
      const x=p.getX(i), y=p.getY(i)+hair.position.y, z=p.getZ(i)
      if(y<brimAt(hat,x,z)+1){if(z>8 && y>15)below++;continue}
      if(Math.hypot(x/hat.rx,(y-hat.cy)/hat.ry,(z-hat.cz)/hat.rz)>1.01)through++
    }
    assert.equal(through,0,who+' hair through the hat')
    if(who==='aron')assert.ok(below>20,'the wave pops out')
    play([],1)
  }
})

test('the pair costs no more to draw than the story rig does today',()=>{
  const draws=(root:T.Object3D)=>{
    let calls=0, triangles=0
    root.traverse(o=>{
      if(!(o instanceof T.Mesh) || !shown(o))return
      calls++
      triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3
    })
    return {calls,triangles}
  }
  const story=makeStoryActors(undefined,'rally')
  story.root.visible=true
  story.pose(0,false,true)
  for(const who of both) {
    play([],1)
    const now=draws(pair[who].rig), old=draws(story[who])
    assert.ok(now.calls<=old.calls,who+' '+now.calls+' draws, '+old.calls+' before')
    assert.ok(now.triangles<old.triangles+6000,who+' '+now.triangles+' triangles, '+old.triangles+' before')
    // Every cloth, skin and hair surface still shares one material.
    const materials=new Set<T.Material>()
    pair[who].rig.traverse(o=>{if(o instanceof T.Mesh && !o.name.startsWith('Torch ') && o.name!=='Contact')materials.add(o.material as T.Material)})
    assert.ok(materials.size<=2,who+' has '+materials.size+' materials')
  }
})

test('for a cabin the legs and the shadow on the ground go away',()=>{
  pair.aron.bust(true)
  assert.ok(!shown(boots('aron')) && !shown(one(pair.aron.rig,'Contact')) && shown(one(pair.aron.rig,'Body')))
  pair.aron.bust(false)
  assert.ok(shown(boots('aron')))
  // A flag pole for a scene goes into his fist.
  assert.equal(pair.aron.hand(1).name,'In his hand')
  assert.ok(floorOf('aron').worldToLocal(pair.aron.hand(1).getWorldPosition(new T.Vector3())).x>0)
})

test('the cabin skips hidden legs and restores only the latest pose on the next cut',()=>{
  for(const who of both) {
    const body=pair[who], {position,normal}=boots(who).geometry.attributes as Record<string,T.BufferAttribute>
    const hop=act(who,'hop')
    play([hop],.25)
    const air=position.array.slice()
    play([],0)
    const versions=[position.version,normal.version]
    body.bust(true)
    try {
      play([act(who,'sit'),act(who,'leanOut')],1)
      play([hop],.25)
      assert.deepEqual([position.version,normal.version],versions)
    } finally {
      body.bust(false)
    }
    assert.ok(position.version>versions[0])
    assert.deepEqual(position.array,air)
  }
})

test('a standing sway leaves normals alone and straightening after a jump restores them',()=>{
  for(const who of both) {
    const {position,normal}=boots(who).geometry.attributes as Record<string,T.BufferAttribute>
    play([],0)
    const upright=normal.array.slice(), before=normal.version, rest=position.version
    play([],1)
    assert.equal(normal.version,before)
    assert.ok(position.version>rest)
    play([act(who,'hop')],.1)
    assert.ok(normal.version>before)
    play([],0)
    assert.deepEqual(normal.array,upright)
  }
})

test('standing from a bale unfolds both legs without snapping the boots flat',()=>{
  for(const who of both) {
    const acts=[act(who,'sit',{t:-1,face:'smile'}),act(who,'stand')]
    const stage={[who]:{seat:who==='aron'?52:60}}
    const p=boots(who).geometry.attributes.position
    play(acts,0,stage)
    let before=p.array.slice(), jump=0
    for(let i=1;i<=60;i++) {
      play(acts,i/60,stage)
      for(let j=0;j<p.array.length;j+=3) {
        const dy=p.array[j+1]-before[j+1], dz=p.array[j+2]-before[j+2]
        jump=Math.max(jump,dy*dy+dz*dz)
      }
      before=p.array.slice()
    }
    assert.ok(jump<16,who+' snaps '+Math.sqrt(jump).toFixed(1)+' cm in one frame')
  }
})

test('both of Jói’s lapels follow the chest and collar up to the shoulder seam',()=>{
  const jacket=one(pair.joi.rig,'Body · surface') as T.Mesh
  const {position,color}=jacket.geometry.attributes, faces=jacket.geometry.index!
  const tint=new T.Color()
  const colours=Array.from({length:color.count},(_,i)=>tint.fromBufferAttribute(color,i).getHex())
  const cloth:T.Triangle[]=[]
  for(let i=0;i<faces.count;i+=3) {
    const a=faces.getX(i)
    if(colours[a]===0xe53234 || colours[a]===0x192239)
      cloth.push(new T.Triangle().setFromAttributeAndIndices(position,a,faces.getX(i+1),faces.getX(i+2)))
  }
  const point=new T.Vector3(), nearest=new T.Vector3()
  for(const side of [0xff4e36,0xb8232d]) {
    let maxGap=0, minY=Infinity, maxY=0
    for(const [i,tint] of colours.entries())if(tint===side) {
      point.fromBufferAttribute(position,i)
      let gap=Infinity
      for(const triangle of cloth)gap=Math.min(gap,triangle.closestPointToPoint(point,nearest).distanceTo(point))
      maxGap=Math.max(gap,maxGap)
      minY=Math.min(minY,point.y)
      maxY=Math.max(maxY,point.y)
    }
    assert.ok(maxY-minY>=19,'the lapel reaches from the zip to the collar')
    assert.ok(maxGap<1,'lapel lifts '+maxGap.toFixed(2)+' cm clear of the jacket')
  }
})
