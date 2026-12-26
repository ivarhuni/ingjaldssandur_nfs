import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const rubber = 0x161922, suit = 0x323846, ivory = 0xfff7df, steel = 0xb3bdc6
const tilt = -.496, reach = .265
const ellipsoid = (x:number, y:number, z:number, segments=8) =>
  new T.SphereGeometry(1,segments,Math.ceil(segments*.63)).scale(x,y,z)

function tint(rgb:number, geometry:T.BufferGeometry) {
  const c = new T.Color(rgb)
  const colors = new T.BufferAttribute(new Float32Array(3*geometry.attributes.position.count),3)
  for (let i=0;i<colors.count;i++) colors.setXYZ(i,c.r,c.g,c.b)
  return geometry.setAttribute('color',colors)
}

const nowhere = new T.Vector3()
// Quaternion and place for a whole list of corners, in the words of
// Vector3.applyQuaternion. Returns where the next part begins.
function turn(from:ArrayLike<number>, {x:qx,y:qy,z:qz,w:qw}:T.Quaternion, {x:px,y:py,z:pz}:T.Vector3, to:{[i:number]:number}, start:number) {
  for (let i=0;i<from.length;i+=3,start+=3) {
    const x = from[i], y = from[i+1], z = from[i+2]
    const tx = 2*(qy*z-qz*y), ty = 2*(qz*x-qx*z), tz = 2*(qx*y-qy*x)
    to[start] = x+qw*tx+qy*tz-qz*ty+px
    to[start+1] = y+qw*ty+qz*tx-qx*tz+py
    to[start+2] = z+qw*tz+qx*ty-qy*tx+pz
  }
  return start
}
/** A tractor further off shows its one-piece body and keeps this one hidden. */
function seen(node:T.Object3D|null) {
  for (;node;node=node.parent) if (!node.visible) return false
  return true
}

// Rigid parts share one indexed draw, including the helmet and both arms.
// Update just positions and normals so shadow maps and ghost views get the
// same pose without a special skinning shader or a separate bone texture.
export function tractorDriver(body:T.Group, eye:number, red:number) {
  const joints:{part:T.BufferGeometry, pose:T.Object3D}[] = []
  function joint(...parts:T.BufferGeometry[]) {
    const pose = new T.Object3D()
    joints.push({part:mergeGeometries(parts),pose})
    return pose
  }
  // Adjacent arcs give the helmet a clean stripe with no overlapping shells.
  const band = (from:number, to:number, n:number) =>
    new T.SphereGeometry(1,24,n,0,2*Math.PI,from,to-from)
      .rotateZ(-Math.PI/2).scale(.205,.209,.225)
  const edge = Math.PI/2-.107
  const helmet = joint(
    tint(red,band(0,edge,6)),
    tint(ivory,band(edge,Math.PI-edge,2)),
    tint(red,band(Math.PI-edge,Math.PI,6)),
    // The visor follows a band of the shell around the front of the face.
    tint(0x15263d,new T.SphereGeometry(1,18,5,3.22,2.985,1.12,.727).scale(.214,.217,.235)),
    tint(0x4c7191,new T.SphereGeometry(1,18,1,3.36,2.705,1.171,.046).scale(.215,.218,.237)),
    ...[-1,1].flatMap(s=>[0,1,2].map(i=>
      tint(rubber,new T.SphereGeometry(1,4,1,Math.PI*1.5+s*.529-.147,.294, 1.971+i*.092,.047)
        .scale(.211,.215,.232)))),
    ...[-1,1].map(s=>tint(steel,ellipsoid(.015,.034,.034).translate(.207*s,.024,.002)))
  )
  const rim = joint(
    tint(rubber,new T.TorusGeometry(.195,.019,6,28)),
    tint(ivory,new T.TorusGeometry(.195,.021,6,4,.19).rotateZ(Math.PI*.5-.095)),
    ...[.13,Math.PI-.13,Math.PI*1.5].map(turn=>
      tint(steel,new T.BoxGeometry(.177,.028,.015).translate(.091,0,0).rotateZ(turn))),
    tint(rubber,new T.CylinderGeometry(.052,.051,.067,12).rotateX(Math.PI*.5)),
    tint(red,new T.CylinderGeometry(.032,.032,.014,12).rotateX(Math.PI*.5).translate(0,0,.037)),
    ...[-1,1].flatMap(s=>[
      tint(ivory,ellipsoid(.057,.067,.051).translate(s*.195,0,.009)),
      ...[-.042,-.014,.014,.042].map(y=>
        tint(ivory,ellipsoid(.038,.016,.024,6).translate(s*.184,y,-.031))),
      tint(ivory,ellipsoid(.028,.052,.029).rotateZ(-s*.46).translate(s*.159,.022,.029)),
      tint(red,ellipsoid(.009,.048,.031).translate(s*.245,0,.01)),
    ])
  )
  rim.position.set(0,eye-.33,.414)
  const arms = [-1,1].map(side=>({
    side, shoulder:new T.Vector3(side*.203,eye-.28,.82),
    upper:joint(
      tint(red,new T.SphereGeometry(.078,10,4,0,Math.PI*2,Math.PI/2,Math.PI/2).rotateY(Math.PI/2)),
      tint(red,new T.CylinderGeometry(.076,.078,.037,10,1,true).translate(0,.0185,0)),
      tint(suit,new T.CylinderGeometry(.061,.076,reach-.037,10,1,true).translate(0,(reach+.037)*.5,0)),
      tint(suit,ellipsoid(.072,.072,.072).translate(0,reach,0))
    ),
    lower:joint(
      tint(suit,new T.CylinderGeometry(.052,.061,reach,9,1,true).translate(0,reach*.5,0)),
      tint(red,new T.CylinderGeometry(.058,.061,.05,9).translate(0,reach-.049,0)),
      tint(ivory,new T.CylinderGeometry(.059,.06,.011,9,1,true).translate(0,reach-.03,0))
    )
  }))
  const geometry = mergeGeometries(joints.map(j=>j.part))
  geometry.deleteAttribute('uv')
  // Only bind positions and normals are needed to animate each part.
  for (const {part} of joints) {
    part.deleteAttribute('uv').deleteAttribute('color')
    part.setIndex(null)
  }
  const mesh = new T.Mesh(geometry,new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.23}))
  mesh.name = 'Driver and steering wheel'
  mesh.castShadow = mesh.receiveShadow = true
  geometry.boundingSphere = new T.Sphere(new T.Vector3(0,eye-.21,.695),.58)
  body.add(mesh)
  const positions = (geometry.getAttribute('position') as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
  const normals = (geometry.getAttribute('normal') as T.BufferAttribute).setUsage(T.DynamicDrawUsage)
  const up = new T.Vector3(0,1,0)
  const wrist = new T.Vector3(), axis = new T.Vector3(), elbow = new T.Vector3()
  function poseArm(section:T.Object3D, from:T.Vector3, to:T.Vector3) {
    section.position.copy(from)
    section.quaternion.setFromUnitVectors(up,axis.subVectors(to,from).normalize())
  }
  let look = 0, nod = 0, previous = NaN, stale = false
  function update(dt:number, steer:number, speed:number, brake:boolean, boost:boolean) {
    const drive = Math.min(1,Math.abs(speed)/12)
    const follow = 1 - Math.exp(-dt*9)
    const turn = steer*drive
    const pitch = drive*(brake ? 1 : boost ? -.47 : 0)
    if (steer===previous && Math.abs(look-turn)<.0001 && Math.abs(nod-pitch)<.0001) return
    previous = steer
    look += (turn-look)*follow
    nod += (pitch-nod)*follow
    helmet.position.set(.034*look,eye-.009*nod,.812-.022*nod)
    helmet.rotation.set(-.098*nod,-.327*look,-.087*look,'YXZ')
    rim.rotation.set(tilt,0,-steer*1.08)
    stale = true
  }
  // Only a driver who shows needs his vertices moved. Three rebuilds the
  // matrices of what it is about to draw, so this runs in time for both the
  // colour and the shadow pass.
  function pose() {
    stale = false
    for (const {side,shoulder,upper,lower} of arms) {
      wrist.set(side*.192,0,.022).applyQuaternion(rim.quaternion).add(rim.position)
      // Equal-length sleeves meet on the circle halfway from shoulder to
      // glove. Bias the bend outwards and down, clear of the steering column.
      axis.subVectors(wrist,shoulder)
      const bend = Math.sqrt(Math.max(0,reach*reach-axis.lengthSq()*.25))
      axis.normalize()
      elbow.set(side*.83,-1,.12)
      elbow.addScaledVector(axis,-elbow.dot(axis)).setLength(bend)
        .addScaledVector(shoulder,.5).addScaledVector(wrist,.5)
      poseArm(upper,shoulder,elbow)
      poseArm(lower,elbow,wrist)
    }
    let offset = 0
    for (const {pose,part} of joints) {
      turn(part.attributes.position.array,pose.quaternion,pose.position,positions.array,offset)
      offset = turn(part.attributes.normal.array,pose.quaternion,nowhere,normals.array,offset)
    }
    positions.needsUpdate = normals.needsUpdate = true
  }
  mesh.updateMatrixWorld = force => {
    if (stale && seen(mesh)) pose()
    T.Mesh.prototype.updateMatrixWorld.call(mesh,force)
  }
  update(0,0,0,false,false)
  pose()
  function renew() {
    look = nod = 0
    previous = NaN
    update(0,0,0,false,false)
  }
  return Object.assign(update,{renew})
}
