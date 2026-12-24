import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { Frame } from './farm-kit'
import type { SkyLight } from './sky'

// Local Y is up, +Z points to the muzzle. A single indexed skin carries the
// fleece, four fixed legs, the flexible neck and the small features of the face.
function sheepSkin() {
  const positions: number[] = [], colors: number[] = [], parts: number[] = [], indices: number[] = []
  const color = new T.Color()
  // part.xyz encodes neck influence, motion group (0 fixed, 1 ribs, 2 ears,
  // 3 eyes, 4 jaw) and how strongly the individual coat tints this vertex.
  function point(x: number, y: number, z: number, tint: number, neck = 0, feature = 0, wool = 0, shade = 1) {
    const i = positions.length / 3
    positions.push(x,y,z)
    color.setHex(tint).multiplyScalar(shade)
    colors.push(color.r,color.g,color.b)
    parts.push(neck,feature,wool)
    return i
  }

  // Join cross sections from pole to pole. Keep the seams welded for soft
  // lighting along the fleece and down the bridge of the nose.
  function skin(sides: number, rows: number, start: number | null, end: number, ring: (row: number, x: number, y: number, i: number) => number) {
    let prev: number[] = []
    for (let r = 0; r < rows; ++r) {
      const row = Array.from({length:sides}, (_, i) => {
        const a = 2 * Math.PI * i / sides
        return ring(r,Math.cos(a),Math.sin(a),i)
      })
      for (let i = 0; i < sides; ++i) {
        const j = (i + 1) % sides
        if (r) indices.push(prev[i],prev[j],row[i], prev[j],row[j],row[i])
        else if (start !== null) indices.push(start,row[j],row[i])
        if (r === rows-1) indices.push(end,row[i],row[j])
      }
      prev = row
    }
  }

  const cream = 0xfff5e1, face = 0xe5ccb2, hoof = 0x473932
  // The lower locks hang in unequal points. Vary both the silhouette and
  // the warm grey between folds, with darker wool under the belly.
  const coat = [
    [.257,.252,.441,.51], [.327,.354,.573,.69], [.5,.389,.633,.85],
    [.705,.39,.64,.97], [.882,.333,.563,1], [.994,.202,.423,1],
  ]
  skin(16,coat.length,point(0,.235,0,cream,0,0,1,.4),point(0,1.034,0,cream,0,0,1), (r,x,z,i) => {
    const [y,w,d,shade] = coat[r]
    const curl = Math.sin(9.7*i + 3.7*r)
    const scale = 1 + .032*curl + .035*(i%2) + .036*z
    const drape = r === 1 ? (i%2 ? -.072 : .02) : .018*curl
    return point(x*w*scale,y+drape,-z*d*scale,cream,0,1,1,shade*(.94+.095*curl))
  })
  for (const side of [-1,1]) for (const front of [-1,1]) {
    const x = side*.171, z = front*.362 + side*.027
    const leg = [[-.045,.049,.022,hoof],[.066,.042,0,hoof],[.198,.039,-front*.025,0xc4b097],[.451,.068,-front*.014,0xd7c4ac]]
    // The hoof sole stays below grade and needs no bottom cap.
    skin(4,4,null,point(x,.55,z,face), (r,u,v) => {
      const [y,radius,offset,tint] = leg[r]
      return point(x+u*radius,y,z-v*radius*1.35+offset,tint,0,0,r>1?1:0)
    })
  }

  // Neck, poll, cheeks, bridge and muzzle. Tilt the last cross sections
  // forward so the nose meets the grass as the sheep lowers its head.
  const profile = [
    [.652,.36,.19,.23,0,cream,0], [.76,.538,.175,.195,0,cream,.42],
    [.807,.654,.159,.174,.24,face,1], [.777,.763,.143,.148,.61,face,1],
    [.688,.844,.098,.108,.82,face,1], [.612,.919,.087,.079,.82,0xd1b89a,1],
    [.59,.944,.073,.049,.82,0x554037,1],
  ]
  skin(8,profile.length,point(0,.644,.292,cream),point(0,.573,.966,0x42312b,1), (r,u,v) => {
    const [y,z,w,h,bend,tint,neck] = profile[r]
    const jaw = r >= 4 && v < -.6
    return point(w*u,y+h*v*Math.cos(bend),z+h*v*Math.sin(bend),tint,neck,jaw?4:0,r<2?1:.95,.88+v*.12)
  })
  // Small tapered volumes for the tail, ears and nostrils.
  function tuft(x:number,y:number,z:number,w:number,h:number,d:number,tint:number,neck:number,feature:number,wool:number,sides:number,tilt=0) {
    const tip = (dy:number) => point(x,y+dy,z,tint,neck,feature,wool)
    skin(sides,1,tip(-h),tip(h), (_,u,v) =>
      point(x+w*u,y+tilt*u,z-d*v,tint,neck,feature,wool))
  }
  skin(7,2,point(0,.85,.689,cream,1,0,1),point(0,.983,.684,cream,1,0,1), (r,u,v,i) =>
    point(u*(r ? .097 : .146),(r ? .958 : .902)+.012*Math.sin(i*5),.685-(r ? .083 : .131)*v,cream,1,0,1))
  tuft(0,.579,-.649,.084,.147,.083,cream,0,0,1,5)
  for (const s of [-1,1]) {
    tuft(s*.201,.887,.676,.123,.043,.071,0xe5b191,1,2,.81,8,.049*s)
    // The iris and the sky reflected in it share the blinking joint.
    skin(5,2,point(s*.111,.804,.769,0xffffff,1,3),point(s*.154,.804,.769,0xffffff,1,3), (r,u,v) => {
      const size = r ? .7 : 1
      return point(s*(r ? .152 : .128)-size*v*.010,.804+size*u*.026,.769+s*size*v*.037,0xffffff,1,3)
    })
    tuft(s*.044,.611,.967,.016,.011,.012,0x251e1a,1,0,0,4)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setAttribute('part',new T.Float32BufferAttribute(parts,3))
  geometry.setIndex(indices)
  fastNormals(geometry)
  return geometry
}

const attributes = 'uniform float pastureTime; attribute vec3 coat; attribute vec3 part;\n'
// Match the three woven ties from Across the brook. Let the band dip
// under the chin and rise across the back so it reads from the chase car.
const collarVaryings = 'varying vec4 vBand; varying vec3 vDye;\n'
const collar = /* glsl */`
  // Coral, teal and violet in linear RGB. Only the fleece carries yarn.
  vDye = stride.w < .5 ? vec3(1.,.105,.056) :
         stride.w < 1.5 ? vec3(.016,.337,.314) : vec3(.15,.127,.539);
  vBand = vec4(position.y+.18*position.z-.71,position.x+.38*position.z,
               part.y == 1. ? 1. : 0.,stride.z);
`
const weave = /* glsl */`
  float across = abs(vBand.x);
  float soft = max(.001, .5*fwidth(vBand.x));
  float ribbon = 1.-smoothstep(.145-soft,.145+soft,across);
  float selvedge = smoothstep(.112-soft,.112+soft,across);
  // Resolve the diagonal stitches into a plain hem at driving distance.
  float stitch = 15.*vBand.y+8.*across;
  float pick = (1.-smoothstep(.15,.6,fwidth(stitch))) *
               (1.-smoothstep(.19,.35,abs(fract(stitch)-.5)));
  vec3 yarn = vDye*(.89+.25*f+.48*vBand.w);
  vec3 trim = mix(vec3(.045,.024,.04),vec3(1.,.78,.38),pick);
  diffuseColor.rgb = mix(diffuseColor.rgb,mix(yarn,trim,selvedge),ribbon*vBand.z);
`

function grazing(brook:boolean) {
  return /* glsl */`
#ifndef SHEEP_DEPTH
  ${brook?collar:''}
  vLock = vec4(position + coat.y, part.z * (part.x == 0.0 ? 1.0 : 0.32));
  // Eyes are separate islands without fleece. Reuse its coordinates
  // before the head turns, so the markings stay put during the blink.
  if (part.y == 3.0) vLock = vec4((position.zy-vec2(.769,.804))/vec2(.037,.026),0.,-1.);
  vAxis = normal * normal;
#endif
  vec3 sheep = position;
  float t = pastureTime * (0.83 + 0.28 * coat.y) + coat.x;
  if (part.y == 1.0) {
    // Subtle breathing above the fixed forelegs.
    sheep.x *= 1.0 + 0.014 * sin(t*2.1);
  }
  if (part.x > 0.0) {
    float down = smoothstep(-0.79, 0.22, sin(t*0.59) + 0.16*sin(t*1.72));
    ${brook?'down *= 1.-stride.z;':''}
    float yaw = (0.29 - down*0.14) * sin(t*1.32) + 0.12 * sin(t*0.55);
    float pitch = 0.65*down + 0.044*sin(t*3.2);
    mat2 nod = mat2(cos(pitch),sin(pitch),-sin(pitch),cos(pitch));
    mat2 turn = mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw));
    if (part.y == 2.0) {
      float twitch = t*3.65 + sign(sheep.x)*1.8;
      sheep.y += (abs(sheep.x)-0.11)*0.24*sin(4.0*twitch)*smoothstep(0.60,1.0,sin(twitch));
      ${brook?/* glsl */`
      // Open each ear from its own root. Lift the head with it so both
      // tips clear the fleece even when a small ewe is running away.
      float perk = stride.z;
      float reach = max(0.,abs(sheep.x)-.084);
      sheep.y += perk*(.98*reach+.52*(sheep.y-.887));
      sheep.x -= sign(sheep.x)*.19*perk*reach;`:''}
    }
    if (part.y == 3.0) {
      sheep.y = mix(0.804,sheep.y,smoothstep(0.0,0.008,1.0-cos(t*1.73)));
    }
    if (part.y == 4.0) {
      sheep.y -= 0.008 * (1.0 + sin(t*10.4));
      sheep.x += 0.006 * cos(t*10.4);
    }
    vec3 head = sheep - vec3(0.0,0.815,0.693);
    head.yz = nod * head.yz;
    head.z += 0.153 + 0.05*down;
    head.zx = turn * head.zx;
    head += vec3(0.0,0.844-0.443*down+0.009*sin(8.5*t),0.54);
    ${brook?'head.y += .135*stride.z;':''}
    sheep = mix(sheep,head,part.x);
#ifndef SHEEP_DEPTH
    vec3 n = objectNormal;
    n.yz = nod * n.yz;
    n.zx = turn * n.zx;
    objectNormal = mix(objectNormal,n,part.x);
#endif
  }
#ifndef SHEEP_DEPTH
  // A few pale sheep have smoky cheeks and a darker bridge.
  float mask = (1.0-coat.z) * smoothstep(0.65,0.94,coat.y) * smoothstep(0.75,0.86,position.z);
  vColor *= 1.0 - 0.55*mask*part.z;
  // The short hair on the dark ewes' faces reflects more light than
  // the fleece. Keep the poll black and shade the nose below the bridge.
  float cheek = part.y == 2.0 ? 0.0 : part.x * smoothstep(0.54,0.74,position.z) * (1.0-smoothstep(0.83,0.89,position.y));
  vec3 black = mix(vec3(0.106,0.091,0.087),vec3(0.17,0.14,0.125),cheek);
  vColor *= mix(vec3(1.0),mix(vec3(0.93+0.10*coat.y,0.88+0.16*coat.y,0.81+0.19*coat.y),
                             black,coat.z),part.z);
#endif
`
}

const fieldGraze = grazing(false), brookGraze = grazing(true)

// A small, tileable comb of overlapping locks. Bake once into a single
// channel, retaining mipmaps so the fine fibres disappear at racing distance.
function fleeceTile() {
  const n = 128
  const pixels = new Uint8Array(n*n).fill(121)
  let seed = 83
  const random = () => (seed = seed*16807 % 2147483647) / 2147483647
  for (let i = 0; i < 186; ++i) {
    const x = Math.floor(random()*n), y = Math.floor(random()*n)
    const w = 5 + 6*random(), h = 7 + 6*random(), phase = 5*random()
    for (let dy = -13; dy <= 13; ++dy) for (let dx = -13; dx <= 13; ++dx) {
      const v = dy/h, u = dx/w + .18*Math.sin(phase+3*v)
      const radius = u*u + v*v
      if (radius > 1) continue
      const idx = ((y+dy+n)%n)*n + (x+dx+n)%n
      const fibre = 23*Math.sin(31*u+6*v) + 62*(random()-.5)
      const value = 181 + 44*v - radius*131 + fibre
      pixels[idx] = T.MathUtils.clamp(.21*pixels[idx] + .79*value,0,255)
    }
  }
  return pixels
}
let tile: Uint8Array | undefined

const locks = /* glsl */`
  vec3 a = vAxis / max(0.001,dot(vAxis,vec3(1.0)));
  vec3 uvw = vLock.xyz * vec3(1.66,1.08,1.66);
  float f = dot(a, vec3(texture2D(map,uvw.zy).r,
                        texture2D(map,uvw.xz).r,
                        texture2D(map,uvw.xy).r));
  vec2 eye = vLock.xy;
  float aa = clamp(.5*length(fwidth(eye)),.02,.44);
  if (vLock.w < -.5) {
    vec3 lid = vec3(.025,.014,.009);
    float iris = 1.-smoothstep(.74-aa,.74+aa,length(eye));
    float pupil = 1.-smoothstep(.24-aa,.24+aa,length(eye*vec2(.45,1.)));
    float glint = 1.-smoothstep(.19-aa,.19+aa,length(eye-vec2(.25,.34)));
    glint *= 1.-smoothstep(.10,.25,aa);
    vec3 amber = mix(vec3(.53,.24,.07),vec3(.19,.065,.016),smoothstep(-.6,.48,eye.y));
    vec3 marking = mix(mix(lid,amber,iris),vec3(.009,.006,.004),pupil);
    // Collapse to the dark rim below a couple of pixels. All markings
    // use the same light as the surrounding coat, even at night.
    diffuseColor.rgb *= mix(mix(marking,vec3(1.,.96,.85),glint),lid,smoothstep(.25,.44,aa));
  } else {
    diffuseColor.rgb *= 1.0 + vLock.w * (f-0.49)*0.82;
  }
`

export function makeSheep(flock: readonly {p:Frame, black:boolean}[], light: SkyLight, time: T.Uniform<number>, brook=false): T.Object3D {
  const graze = brook ? brookGraze : fieldGraze
  const geometry = sheepSkin()
  const coat = new T.InstancedBufferAttribute(new Float32Array(flock.length*3),3)
  geometry.setAttribute('coat',coat)
  const map = new T.DataTexture(tile ??= fleeceTile(),128,128,T.RedFormat)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  const material = new T.MeshLambertMaterial({map, vertexColors:true, color: light === 'day' ? 0xf6f4f0 : 0xffffff})
  material.onBeforeCompile = shader => {
    shader.uniforms.pastureTime = time
    const varyings = 'varying vec4 vLock; varying vec3 vAxis;\n'+(brook?collarVaryings:'')
    shader.fragmentShader = varyings + shader.fragmentShader.replace('#include <map_fragment>', locks)
    if(brook) shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n'+weave)
    shader.vertexShader = varyings + attributes +
      shader.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n'+graze)
        .replace('#include <begin_vertex>', 'vec3 transformed = sheep;')
  }
  const mesh = new T.InstancedMesh(geometry,material,flock.length)
  mesh.name = 'Farms · sheep'
  // Keep the moving silhouette in sync with the lit pass. The normal and
  // fleece branches are stripped from the depth program at compile time.
  const shadow = new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  shadow.onBeforeCompile = shader => {
    shader.uniforms.pastureTime = time
    shader.vertexShader = '#define SHEEP_DEPTH\n' + attributes +
      shader.vertexShader.replace('#include <begin_vertex>',graze+'\nvec3 transformed = sheep;')
  }
  mesh.customDepthMaterial = shadow
  material.addEventListener('dispose', () => shadow.dispose())
  const pose = new T.Matrix4()
  flock.forEach(({p,black}, i) => {
    // Keep the hooves on the local plane, even on sloping ground. The pose
    // and animation phase depend on the field, never on sector draw order.
    pose.makeRotationY(p.yaw).setPosition(p.origin)
    pose.elements[1] = p.ground(.5,0).origin.y - p.ground(-.5,0).origin.y
    pose.elements[9] = p.ground(0,.5).origin.y - p.ground(0,-.5).origin.y
    mesh.setMatrixAt(i,pose)
    const seed = p.origin.x*3.19 + p.origin.z*7.21 + p.yaw
    coat.setXYZ(i,23*Math.sin(seed),.5+.5*Math.cos(7.79*seed),black?1:0)
  })
  // Culling sees the rest pose, so allow room for the neck to extend.
  mesh.computeBoundingSphere()
  mesh.boundingSphere!.radius += .43
  return mesh
}

/** Where the sheep of the farms belong, one instance each, with nothing to draw. */
export function sheepPosts(flock: readonly {p:Frame, black:boolean}[]) {
  const mesh = new T.InstancedMesh(new T.BufferGeometry(), new T.MeshBasicMaterial(), flock.length), pose = new T.Matrix4()
  mesh.geometry.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(9),3))
  mesh.name = 'Farms · sheep'
  mesh.visible = false
  mesh.userData.warm = false
  flock.forEach(({p}, i) => mesh.setMatrixAt(i, pose.makeRotationY(p.yaw).setPosition(p.origin)))
  mesh.computeBoundingSphere()
  return mesh
}
