import * as T from 'three'
import { builds, type HandLayer, type HandShape, type HeroId, type HeroPose } from './story-acting'
import { actingHand, grips } from './story-acting-hands'
import { brimAt, hats, heroChalk, heroCup, heroHat, heroKey, heroTorch } from './story-acting-props'
import { makeStoryActors } from './story-actors'
import { Figure } from './story-figure'
import { tiers } from './story-aron-head'
import { complexion } from './story-faces'
import type { SuitId } from './story-suits'

// Puts a HeroPose on the two puppets of src/story-actors.ts. It hides their
// fixed hands for hands with fingers, bends their one-piece legs at the hip,
// the knee and the ankle, reaches for real places with both arms, and lets the
// hair move. What is drawn depends on the two last poses alone, never on the
// frames before them.

export interface Hero {
  readonly who:HeroId
  /** Stands on the ground between his soles, in metres, and faces +z. */
  readonly rig:T.Group
  readonly eyeHeight:number
  apply(pose:HeroPose):void
  /** Head, chest and arms only, for a cabin. */
  bust(on:boolean):void
  /** A place in his fist for something a scene brings: +y runs out past the
   *  thumb and the palm is towards +z. 0 is his right hand. Centimetres. */
  hand(side:0|1):T.Group
  /** The glass of his torch. Its +z is the beam, for a light a set owns. */
  readonly lens:T.Object3D
}
export interface HeroPair {
  readonly root:T.Group
  readonly aron:Hero
  readonly joi:Hero
  /** Both at once. One at a time is as good, in either order. */
  apply(poses:Readonly<Record<HeroId,HeroPose>>):void
}
// Where a seat puts him: the eye line the cabin was built round.
const eyeLine={aron:1.02,joi:1.6}

// What the other one's hand can land on, and the call that he has moved.
type Landmarks={shoulder(near:T.Vector3,out:T.Vector3):T.Vector3, lock(out:T.Vector3):T.Vector3, follow():void}

const smooth=T.MathUtils.smoothstep
const clamp=T.MathUtils.clamp
const mix=T.MathUtils.lerp
const find=(name:string,from:T.Object3D)=>{
  const found:T.Object3D[]=[]
  from.traverse(o=>{if(o.name===name)found.push(o)})
  return found
}

// The joints of the legs, in centimetres above the soles.
const limbs={aron:{hip:47,knee:27.5,ankle:9.6},joi:{hip:72,knee:43,ankle:10.5}} as const

// The legs are one mesh with a few long rings. Cut it across at the joints so
// it can bend there, and keep every attribute on the new corners.
function cut(source:T.BufferGeometry,heights:readonly number[],hips:number) {
  const names=Object.keys(source.attributes), sizes=names.map(n=>source.attributes[n].itemSize)
  const data=names.map(n=>Array.from(source.attributes[n].array)), y=names.indexOf('position')
  let triangles=Array.from(source.index!.array), count=source.attributes.position.count
  const legs=count-hips
  for(const h of heights) {
    const made=new Map<string,number>(), next:number[]=[]
    const height=(i:number)=>data[y][3*i+1]
    const between=(a:number,b:number)=>{
      const key=Math.min(a,b)+':'+Math.max(a,b), old=made.get(key)
      if(old!==undefined)return old
      const k=(h-height(a))/(height(b)-height(a))
      for(const [n,size] of sizes.entries())for(let j=0;j<size;j++)data[n].push(mix(data[n][size*a+j],data[n][size*b+j],k))
      made.set(key,count)
      return count++
    }
    for(let i=0;i<triangles.length;i+=3) {
      const corner=[triangles[i],triangles[i+1],triangles[i+2]], above=corner.map(c=>height(c)>h)
      const isHip=corner[0]>=legs && corner[0]<legs+hips
      if(isHip || above.every(a=>a===above[0])){next.push(...corner);continue}
      const single=above.findIndex((a,k)=>a!==above[(k+1)%3] && a!==above[(k+2)%3])
      const [a,b,c]=[0,1,2].map(k=>corner[(single+k)%3])
      if(Math.abs(height(a)-h)<1e-6 || Math.abs(height(b)-h)<1e-6&&Math.abs(height(c)-h)<1e-6){next.push(...corner);continue}
      const ab=between(a,b), ac=between(a,c)
      next.push(a,ab,ac,ab,b,c,ab,c,ac)
    }
    triangles=next
  }
  const g=new T.BufferGeometry()
  for(const [n,name] of names.entries())g.setAttribute(name,new T.Float32BufferAttribute(data[n],sizes[n]))
  g.setIndex(triangles)
  return {geometry:g,isHip:(i:number)=>i>=legs && i<legs+hips}
}

type LegPose=Pick<HeroPose,'drop'|'fore'|'shift'|'air'|'seat'|'seatWeight'|'boots'|'legs'|'legsWeight'>
function bendingLegs(mesh:T.Mesh,who:HeroId,hips:number) {
  const {hip,knee,ankle}=limbs[who], thigh=hip-knee, shin=knee-ankle
  const bends=[-5,-3.4,-1.8,-.4,1,2.6,4.4].map(d=>knee+d).concat([-2.6,-.9,.9,2.6].map(d=>ankle+d))
  const {geometry,isHip}=cut(mesh.geometry,bends,hips)
  mesh.geometry.dispose()
  mesh.geometry=geometry
  const position=geometry.attributes.position as T.BufferAttribute, normal=geometry.attributes.normal as T.BufferAttribute
  position.setUsage(T.DynamicDrawUsage)
  normal.setUsage(T.DynamicDrawUsage)
  const rest=Float32Array.from(position.array), facing=Float32Array.from(normal.array), n=position.count
  // How much of each joint's turn a corner takes. Bending by a share of the
  // angle keeps the cloth round over the knee.
  const share=Float32Array.from({length:3*n},(_,i)=>{
    const v=Math.floor(i/3), y=rest[3*v+1]
    if(isHip(v))return 0
    return i%3===0?1:i%3===1?1-smooth(y,knee-4.6,knee+4.6):1-smooth(y,ankle-2.8,ankle+2.8)
  })
  const planted=Float32Array.from({length:n},(_,v)=>isHip(v)?1:clamp((rest[3*v+1]-ankle)/(hip-ankle),0,1))
  geometry.boundingSphere=new T.Sphere(new T.Vector3(0,hip*.5,0),hip*1.5)
  let drawn='', bentLast=false
  return (pose:LegPose)=>{
    // Rounded first, so that what is drawn depends on this pose alone.
    const [drop,fore,shift,air,...boots]=[pose.drop,pose.fore,pose.shift,pose.air,...pose.boots].map(v=>Math.round(v*500)/500), {seat}=pose
    const fold=typeof seat==='number'?pose.seatWeight:0
    const free=pose.legs?clamp(pose.legsWeight??1,0,1):0, own=free?pose.legs!.map(l=>[l.swing,l.knee,l.out,l.toe??0].map(v=>Math.round(v*500)/500)):undefined
    const now=[drop,fore,shift,air,seat,fold,...boots,free,own].join()
    if(now===drawn)return
    drawn=now
    // The common standing pose only shifts his weight above planted boots.
    // Straight legs keep their original normals, even in the air.
    if(!drop && !fore && !free && seat===undefined) {
      for(let v=0;v<n;v++)position.setXYZ(v,rest[3*v]+shift*planted[v],rest[3*v+1]+air,rest[3*v+2])
      position.needsUpdate=true
      if(bentLast) {
        normal.array.set(facing)
        normal.needsUpdate=true
        bentLast=false
      }
      return
    }
    bentLast=true
    const y0=hip-drop+air, turns=[0,1].map(i=>{
      let ay=ankle+air, az=0
      const dangles=fold>0 && y0-shin>ankle+.5
      if(fold) {
        // Both ankles come down under his hips as his weight leaves the bale.
        az=fold*(fore+thigh*.97+(dangles?shin*Math.sin(boots[i]):thigh*.12))
        if(dangles)ay=mix(ay,y0-.04*thigh-shin*Math.cos(boots[i]),fold)
      }
      // Two bones between the hip and the ankle, with the knee in front.
      const dy=y0-ay, dz=az-fore, far=clamp(Math.hypot(dy,dz),Math.abs(thigh-shin)+.01,thigh+shin)
      const way=Math.atan2(dz,dy), up=Math.acos(clamp((thigh*thigh+far*far-shin*shin)/(2*thigh*far),-1,1))
      const bent=Math.PI-Math.acos(clamp((thigh*thigh+shin*shin-far*far)/(2*thigh*shin),-1,1))
      const h=-(way+up), k=bent, a=(dangles?.16*fold:0)-(h+k)
      if(!own)return {h,k,a,out:0}
      const [swing,knees,out,toe]=own[i]
      return {h:mix(h,-swing,free),k:mix(k,knees,free),a:mix(a,toe,free),out:out*free*(i?1:-1)}
    })
    for(let v=0;v<n;v++) {
      let x=rest[3*v], nx=facing[3*v]
      const i=x>0?1:0, hipShare=share[3*v]
      let y=rest[3*v+1], z=rest[3*v+2]
      let angle=0
      if(hipShare) {
        const {h,k,a}=turns[i]
        for(const [turn,py] of [[a*share[3*v+2],ankle],[k*share[3*v+1],knee],[h,hip]] as const) {
          if(!turn)continue
          const c=Math.cos(turn), s=Math.sin(turn), dy=y-py
          ;[y,z]=[py+dy*c-z*s,dy*s+z*c]
          angle+=turn
        }
      }
      const c=Math.cos(angle), s=Math.sin(angle), ay=facing[3*v+1], az=facing[3*v+2], nz=ay*s+az*c
      let ny=ay*c-az*s
      if(hipShare&&turns[i].out) {
        // Out to his side, round the middle of his own hip.
        const {out}=turns[i], co=Math.cos(out), so=Math.sin(out), px=(i?1:-1)*hip*.09, dx=x-px, dy=y-hip
        x=px+dx*co-dy*so
        y=hip+dx*so+dy*co
        ;[nx,ny]=[nx*co-ny*so,nx*so+ny*co]
      }
      position.setXYZ(v,x+shift*mix(planted[v],1,Math.max(fold,free)),y-drop+air,z+fore)
      normal.setXYZ(v,nx,ny,nz)
    }
    position.needsUpdate=normal.needsUpdate=true
  }
}

// The hair is part of the head. The wave nods from the crown, the stray lock
// turns about its root, and a hat presses everything above its brim flat.
function movingHair(mesh:T.Mesh,who:HeroId) {
  const g=mesh.geometry, position=g.attributes.position as T.BufferAttribute, normal=g.attributes.normal as T.BufferAttribute, surf=g.attributes.surf
  const up=mesh.position.y, child=who==='aron', hat=hats[who], rest=Float32Array.from(position.array), facing=Float32Array.from(normal.array)
  const [rows,around]=tiers.L0.lock, locks=child?(rows+1)*around+2:0, first=position.count-locks
  const hairs:number[]=[]
  for(let i=0;i<position.count;i++)if(surf.getX(i)===2 && (rest[3*i+1]+up>15 || i>=first))hairs.push(i)
  const root=new T.Vector3(), middle=new T.Vector3()
  for(let i=first;i<first+around && locks;i++)root.add(new T.Vector3().fromArray(rest,3*i).divideScalar(around))
  for(let i=first;i<position.count;i++)middle.add(new T.Vector3().fromArray(rest,3*i).divideScalar(locks))
  if(hairs.length) {
    position.setUsage(T.DynamicDrawUsage)
    normal.setUsage(T.DynamicDrawUsage)
  }
  const from=hairs[0]??0, span=(hairs.at(-1)??0)-from+1
  let drawn=''
  return {middle,move(...next:[crest:number,lock:number,on:number]) {
    const [crest,lock,on]=next.map(v=>Math.round(v*250)/250), now=[crest,lock,on].join()
    if(now===drawn)return
    drawn=now
    const py=child?25:27, pz=-6
    // Pressed down it would show the crown behind it, so it springs up further.
    const nod=crest*(crest<0?.03:.085)
    for(const i of hairs) {
      let x=rest[3*i], y=rest[3*i+1]+up, z=rest[3*i+2], ny=facing[3*i+1], nz=facing[3*i+2]
      const turn=(a:number,cy:number,cz:number)=>{
        const c=Math.cos(a), s=Math.sin(a), dy=y-cy, dz=z-cz
        y=cy+dy*c-dz*s
        z=cz+dy*s+dz*c
        ;[ny,nz]=[ny*c-nz*s,ny*s+nz*c]
      }
      if(i>=first) {
        // From its root outwards the lock turns further, so it curls back over the wave.
        const along=Math.min(1,Math.floor((i-first)/around)/rows)
        turn(-lock*(1+1.25*along),root.y+up,root.z)
      }
      // The front of the wave goes furthest; the hairline holds still.
      const loose=smooth(y,child?22.6:24,child?29:31)*smooth(z,-7,7)
      if(loose)turn(-nod*loose,py,pz)
      if(on) {
        const inside=smooth(y-brimAt(hat,x,z),-.5,1), q=Math.hypot(x/hat.rx,(y-hat.cy)/hat.ry,(z-hat.cz)/hat.rz)
        if(q>.95) {
          const k=mix(1,.95/q,inside*on)
          x*=k
          y=hat.cy+(y-hat.cy)*k
          z=hat.cz+(z-hat.cz)*k
        }
        // What is left outside is squeezed out under the brim in front.
        const out=(1-inside)*smooth(z,4,10)*on
        z+=1.1*out
        y-=.5*out
      }
      position.setXYZ(i,x,y-up,z)
      normal.setXYZ(i,facing[3*i],ny,nz)
    }
    for(const a of [position,normal]) {
      a.clearUpdateRanges()
      a.addUpdateRange(3*from,3*span)
      a.needsUpdate=true
    }
  }}
}

function hero(rig:T.Group,who:HeroId,suit:SuitId):Hero&Landmarks&{partner?:Landmarks} {
  const child=who==='aron', build=builds[who], size=build.hand
  const torso=find('Body',rig)[0] as T.Group, head=find('Head',rig)[0] as T.Group, legs=find('Boots',rig)[0] as T.Group
  const floor=legs.parent!, contact=find('Contact',rig)[0] as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>
  const trousers=legs.children[0] as T.Mesh, material=trousers.material as T.Material
  const walk=bendingLegs(trousers,who,legs.userData.hips as number)
  const hair=movingHair(find('Head · surface',rig)[0] as T.Mesh,who)
  const mouths=new Map(find('Mouth',rig)[0]?.children.map(m=>[m.name.replace('Mouth · ',''),m]))
  const lids=find('Eye closed',rig), irises=find('Iris',rig), brows=find('Brow',rig)
  // Afi's puppet only flattens its eyes. A shut eye of his is one dark line,
  // so that a wink is read across a room.
  if(!child)for(const eye of find('Eye',rig)) {
    const f=new Figure(material,true)
    f.line(0x4e3227,.27,...[-1,-.55,0,.55,1].map((u):[number,number,number]=>[2.5*u,-.42-.6*(1-u*u)-.1*u*Math.sign(eye.position.x),.08+.95*Math.sqrt(1-.92*u*u)]))
    const lid=f.joint(head,'Eye closed',...eye.position.toArray())
    lid.rotation.copy(eye.rotation)
    lid.visible=false
    lids.push(lid)
  }
  const eyes=find('Eye',rig).map((eye,i)=>({eye,iris:irises[i],brow:brows[i],lid:lids[i],
    s:Math.sign(eye.position.x),high:brows[i].position.y,tilt:brows[i].rotation.z}))
  // His right arm, then his left.
  const arms=find('Shoulder',rig).map(shoulder=>{
    const at=(name:string)=>find(name,shoulder)[0], s=Math.sign(shoulder.position.x)
    const elbow=at('Elbow'), hand=at('Hand')
    for(const o of hand.children)o.visible=false
    const own=actingHand(material,complexion(child),s), fist=new T.Group()
    own.mesh.castShadow=true
    fist.name='In his hand'
    fist.position.set(...grips.fist)
    fist.position.x*=s
    // +y of what he holds runs out past the thumb.
    fist.rotation.z=-s*Math.PI/2
    hand.add(own.mesh,fist)
    return {shoulder,elbow,hand,own,fist,s,upper:-elbow.position.y,lower:-hand.position.y}
  }).sort((a,b)=>a.s-b.s)
  const torches=[0,1].map(i=>{
    const torch=heroTorch(material,(child?.86:1)/size)
    arms[i].fist.add(torch.root)
    return torch
  })
  const chalk=heroChalk(material), chalkHand=arms[child?1:0], key=heroKey(material), hat=heroHat(material,who,suit)
  const cup=heroCup(material,child?0xd6402f:0x2fb3bd,(child?1.15:1.3)/size)
  arms[child?0:1].fist.add(cup)
  for(const [prop,arm] of [[chalk,chalkHand],[key.root,arms[0]]] as const) {
    prop.position.set(arm.s*grips.pinch[0],grips.pinch[1],grips.pinch[2])
    arm.hand.add(prop)
  }
  // The chalk comes out of the pinch towards the board; the key runs on past the fingertips.
  chalk.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(...grips.chalk).sub(new T.Vector3(...grips.pinch)).multiply(new T.Vector3(chalkHand.s,1,1)).normalize())
  key.root.rotation.set(Math.PI-.15,0,0)
  key.root.scale.setScalar(1/size)
  head.add(hat)
  for(const prop of [...torches.map(t=>t.root),cup,chalk,key.root,hat])prop.traverse(o=>{if(o instanceof T.Mesh && o.material===material)o.castShadow=true})

  const p=new T.Vector3(), goal=new T.Vector3(), pole=new T.Vector3(), from=new T.Vector3(), to=new T.Vector3()
  const v=new T.Vector3(), fingersWay=new T.Vector3(), palmWay=new T.Vector3(), across=new T.Vector3()
  const q=new T.Quaternion(), turn=new T.Quaternion(), upperTurn=new T.Quaternion(), lowerTurn=new T.Quaternion()
  const basis=new T.Matrix4(), chest=new T.Matrix4(), skull=new T.Matrix4(), toFloor=new T.Matrix4()
  const along=new T.Vector3(), bend=new T.Vector3(), elbowAt=new T.Vector3()
  const headTurn=new T.Quaternion(), still=new T.Quaternion(), near=new T.Vector3()
  // His own pose, while a hand of his lies on the other one.
  let touching:HeroPose|undefined, pendingLegs:LegPose|undefined
  const self:Hero&Landmarks&{partner?:Landmarks}={
    who,rig,eyeHeight:eyeLine[who],apply,lens:torches[0].lens,
    bust(on) {
      trousers.visible=!on
      contact.visible=!on
      if(!on && pendingLegs) {
        walk(pendingLegs)
        pendingLegs=undefined
      }
    },
    hand:side=>arms[side].fist,
    shoulder(near,out) {
      let best=Infinity
      for(const {shoulder} of arms) {
        shoulder.updateWorldMatrix(true,false)
        v.set(0,0,0).applyMatrix4(shoulder.matrixWorld)
        if(v.distanceTo(near)<best) {
          best=v.distanceTo(near)
          out.copy(v)
        }
      }
      return out.y+=.01*(child?4.2:7.2),out
    },
    lock(out) {
      head.updateWorldMatrix(true,false)
      return out.copy(hair.middle).applyMatrix4(head.matrixWorld)
    },
    follow() {
      if(touching)for(const [i,{layers}] of touching.hands.entries())reach(i,layers)
    },
  }

  /** Where the wrist goes for a shape, and how the hand lies there, in the floor's frame. */
  function resolve(shape:HandShape,i:number,shoulder:T.Vector3):boolean {
    const {of,at,by='palm'}=shape, arm=arms[i]
    let frame=still
    goal.set(...at)
    switch(of) {
      case 'arm':
        if(!shape.level)frame=torso.quaternion
        goal.multiplyScalar(arm.upper+arm.lower).applyQuaternion(frame).add(shoulder)
        break
      case 'chest':goal.applyMatrix4(chest);frame=torso.quaternion;break
      case 'head':goal.applyMatrix4(skull);frame=headTurn;break
      case 'shoulder':case 'lock': {
        if(!self.partner)return false
        floor.updateWorldMatrix(true,false)
        toFloor.copy(floor.matrixWorld).invert()
        if(of==='lock')self.partner.lock(v)
        else self.partner.shoulder(near.copy(shoulder).applyMatrix4(floor.matrixWorld),v)
        goal.add(v.applyMatrix4(toFloor))
      }
    }
    fingersWay.set(...shape.fingers).normalize().applyQuaternion(frame)
    palmWay.set(...shape.palm).applyQuaternion(frame)
    palmWay.addScaledVector(fingersWay,-palmWay.dot(fingersWay)).normalize()
    fingersWay.negate()
    across.crossVectors(fingersWay,palmWay)
    turn.setFromRotationMatrix(basis.makeBasis(across,fingersWay,palmWay))
    const grip=grips[by]
    goal.sub(v.set(arm.s*grip[0],grip[1],grip[2]).multiplyScalar(size).applyQuaternion(turn))
    bend.set(...shape.elbow).normalize().applyQuaternion(frame)
    return true
  }
  function reach(i:number,layers:readonly HandLayer[]) {
    const {shoulder,elbow,hand,upper,lower}=arms[i]
    from.copy(shoulder.position).applyQuaternion(torso.quaternion).add(torso.position)
    for(const [k,{shape,w,arc}] of layers.entries()) {
      if(!resolve(shape,i,from))continue
      if(!k) {
        p.copy(goal)
        q.copy(turn)
        pole.copy(bend)
        continue
      }
      const u=clamp(w,0,1)
      p.lerp(goal,w)
      if(arc)p.addScaledVector(v.set(...arc),Math.sin(Math.PI*u))
      q.slerp(turn,u)
      pole.lerp(bend,u)
    }
    // Two bones from the shoulder to the wrist, with the elbow on the pole's side.
    along.subVectors(p,from)
    const far=clamp(along.length(),Math.abs(upper-lower)+.5,(upper+lower)*.9995)
    along.normalize()
    bend.copy(pole).addScaledVector(along,-pole.dot(along)).normalize()
    const a=(upper*upper-lower*lower+far*far)/(2*far)
    elbowAt.copy(along).multiplyScalar(a).addScaledVector(bend,Math.sqrt(Math.max(0,upper*upper-a*a)))
    to.copy(along).multiplyScalar(far).sub(elbowAt).normalize()
    elbowAt.normalize()
    across.crossVectors(along,bend)
    for(const [way,out] of [[elbowAt,upperTurn],[to,lowerTurn]] as const) {
      fingersWay.copy(way).negate()
      out.setFromRotationMatrix(basis.makeBasis(across,fingersWay,palmWay.crossVectors(across,fingersWay)))
    }
    shoulder.quaternion.copy(torso.quaternion).invert().multiply(upperTurn)
    elbow.quaternion.copy(upperTurn).invert().multiply(lowerTurn)
    hand.quaternion.copy(lowerTurn).invert().multiply(q)
  }

  function apply(pose:HeroPose) {
    torso.position.set(pose.shift,build.hip-pose.drop+pose.air+pose.breath,pose.fore)
    torso.rotation.set(pose.lean,pose.twist,-pose.sway)
    head.rotation.order='YXZ'
    head.rotation.set(pose.pitch,pose.yaw,pose.roll)
    torso.updateMatrix()
    head.updateMatrix()
    chest.copy(torso.matrix)
    skull.multiplyMatrices(chest,head.matrix)
    headTurn.copy(torso.quaternion).multiply(head.quaternion)
    if(trousers.visible)walk(pose)
    else pendingLegs=pose
    const sits=typeof pose.seat==='number'
    contact.material.opacity=1/(1+.16*pose.air)*(sits?.45:1)
    for(const [kind,mouth] of mouths)mouth.visible=kind===pose.face
    for(const {eye,iris,brow,lid,s,high,tilt} of eyes) {
      const i=s<0?0:1, shut=clamp(pose.lids[i],0,1), raised=pose.brows[i]
      eye.visible=shut<.5
      lid.visible=shut>=.5
      if(child) {
        // Aron's eyeball turns behind two lids, and a shut eye is the lids met.
        iris.rotation.set(pose.eyePitch,pose.eyeYaw,0)
        brow.position.y=high+.68*raised+(s<0?.14:0)-(pose.face==='set'?.22:0)
        brow.rotation.z=tilt+s*(.02-.03*raised+(pose.face==='set'?.07:0))
      } else {
        eye.scale.y=1-.94*shut
        iris.position.x=clamp(pose.eyeYaw*1.6,-.8,.8)
        iris.position.y=clamp(-pose.eyePitch*1.2,-.42,.42)
        brow.position.y=high+1.05*raised
        brow.rotation.z=-s*.08*(1+raised)
      }
    }
    for(const [i,arm] of arms.entries()) {
      const hand=pose.hands[i]
      reach(i,hand.layers)
      arm.own.curl(hand.curl)
      torches[i].root.visible=pose.torch?.hand===i
    }
    if(pose.torch) {
      torches[pose.torch.hand].show(pose.torch.on,pose.torch.press)
      ;(self as {lens:T.Object3D}).lens=torches[pose.torch.hand].lens
    }
    chalk.visible=!!pose.chalk
    cup.visible=!!pose.cup
    key.root.visible=pose.key!==undefined
    key.charm.rotation.z=.5*(pose.key??0)
    hat.visible=pose.hat!==undefined
    const on=pose.hat??0
    if(hat.visible) {
      // Between both hands until it is down over the ears.
      hat.position.set(0,0,0)
      hat.rotation.set(0,0,0)
      if(on<1) {
        to.set(0,0,0)
        for(const {shoulder,elbow,hand,s} of arms) {
          hand.updateMatrix()
          elbow.updateMatrix()
          shoulder.updateMatrix()
          to.addScaledVector(v.set(s*grips.pinch[0],grips.pinch[1],grips.pinch[2]).applyMatrix4(hand.matrix).applyMatrix4(elbow.matrix).applyMatrix4(shoulder.matrix),.5)
        }
        to.applyMatrix4(basis.copy(head.matrix).invert()).sub(v.set(0,hats[who].front+1,0)).multiplyScalar(1-smooth(on,.3,1))
        hat.position.copy(to)
        hat.rotation.x=-.25*(1-on)
      }
    }
    hair.move(pose.crest,pose.lock,smooth(on,.6,1))
    touching=pose.hands.some(h=>h.layers.some(l=>l.shape.of==='shoulder'||l.shape.of==='lock'))?pose:undefined
    self.partner?.follow()
  }
  return self
}

export function makeHeroes(suit:SuitId):HeroPair {
  const actors=makeStoryActors(undefined,suit)
  actors.root.name='Cutscene · heroes'
  actors.root.visible=true
  // The puppets' own clock at zero gives every joint its rest.
  actors.pose(0,false,true)
  const aron=hero(actors.aron,'aron',suit), joi=hero(actors.joi,'joi',suit)
  joi.partner=aron
  aron.partner=joi
  return {root:actors.root,aron,joi,apply(poses) {
    aron.apply(poses.aron)
    joi.apply(poses.joi)
  }}
}
