import * as T from 'three'
import { wireEast } from './brekka-garden'
import { ranged } from './descent-scenery'
import { activeGraphics } from './graphics'
import type { FarmKit, Frame } from './farm-kit'

type Plot = 'saebol' | 'church' | 'west' | 'south' | 'brekka'

function sequence(seed: number) {
  return () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296
}

// Two low sprays fill the gaps between individual leaves. Reserve the
// first four columns for the solid geometry of the taller blades.
function undergrowth() {
  const data = new Uint8Array(96*48*4), random = sequence(3816)
  for (let i=0; i<data.length; i+=4) {
    data[i]=data[i+1]=data[i+2]=172
    if (i%(96*4)<4*4) data.fill(255,i,i+4)
  }
  for (let i=0; i<75; i++) {
    const x = (random()+random()-1)*28, lean = .51*x + (random()-.5)*19
    const h = (19+28*random())*(1-.013*Math.abs(x)), tone = .66+.34*random()
    for (let y=0; y<h; y++) {
      const t = y/h, centre = 52+x+lean*t*(.41+.59*t), w=1.49-1.07*t
      for (let u=Math.ceil(centre-w); u<centre+w; u++) {
        if (u<10 || u>=95) continue
        const j = 4*(96*y+u)
        data[j]=data[j+1]=data[j+2]=tone*(54+195*t)
        data[j+3]=255
      }
    }
  }
  const map = new T.DataTexture(data,96,48)
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.generateMipmaps = map.needsUpdate = true
  return map
}

// A few taller leaves fold out over the shorter, darker basal growth.
// The narrow, pale seed head and its stalk share a bend with the blades.
function tuft() {
  const random = sequence(5921)
  const points:number[] = [], colors:number[] = [], normals:number[] = [], indices:number[] = [], uv:number[] = []
  for (let i=0; i<9; i++) {
    const a = 2.4*i + random()*.57, c = Math.cos(a), s = Math.sin(a)
    const root = random()*.089, lean = .027 + .082*random()
    const height = (i<4 ? .115 : .029) + .093*random()
    const w = .0044 + random()*.0061
    const tone = .59 + .74*random()
    function vertex(r:number, y:number, d:number, shade:number, gold=false) {
      points.push(r*c-d*s,y,r*s+d*c)
      uv.push(.02,.5)
      // Light the volume of the whole tuft, including the backs of the leaves.
      normals.push(c*.53,1,s*.53)
      colors.push(shade*(gold ? 1.48 : 1),shade,shade*.97)
    }
    const j = points.length/3
    if (i===0) {
      vertex(root,-.039,-.003,.08)
      vertex(root,-.039,.003,.08)
      vertex(root+.041,.181,-.002,1.16)
      vertex(root+.041,.181,.002,1.16)
      vertex(root+.05,.207,-.005,1.42,true)
      vertex(root+.05,.207,.005,1.31,true)
      vertex(root+.062,.25,0,1.84,true)
      indices.push(j,j+1,j+2,j+2,j+1,j+3,j+2,j+3,j+4,j+4,j+3,j+5,j+4,j+5,j+6)
    } else {
      vertex(root,-.039,-w,.11)
      vertex(root,-.039,w,.16)
      if (i<4) {
        vertex(root+lean*.26,height*.63,-w*.68,tone*.75)
        vertex(root+lean*.26,height*.63,w*.68,tone)
        indices.push(j,j+1,j+2,j+2,j+1,j+3,j+2,j+3,j+4)
      } else indices.push(j,j+1,j+2)
      vertex(root+lean,height,0,tone*1.5)
    }
  }
  for (const angle of [0,1.81]) {
    const j = points.length/3, c = Math.cos(angle), s = Math.sin(angle)
    for (const y of [0,1]) for (const side of [-1,1]) {
      const r = side*(.137+.078*y)
      points.push(r*c,.192*y-.039,r*s)
      normals.push(c*.42*side,1,s*.42*side)
      uv.push(side>0 ? 1 : .086,y)
      const tone = y ? 1.55 : .13
      colors.push(tone,tone,tone)
    }
    indices.push(j,j+1,j+2,j+2,j+1,j+3)
  }
  const shape = new T.BufferGeometry()
  shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  shape.setAttribute('position',new T.Float32BufferAttribute(points,3))
  shape.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  shape.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  shape.setIndex(indices)
  return shape
}

function planting(type: Plot, clump:(x:number,z:number,size:number)=>void) {
  const random = sequence(921)
  // Broken strips where the mower misses the wall or rail. Keep gaps at
  // the steps, gate, gravel wheel tracks and pale circle in the garden.
  function edge(x:number,z:number,u:number,v:number,size=1,spacing=.91) {
    const span = Math.hypot(u-x,v-z)
    for (let d=random()*.43; d<span; d+=spacing*(.64+random()**2*1.8)) {
      clump(x+(u-x)*d/span,z+(v-z)*d/span,size*(.65+.53*random()))
    }
  }
  if (type==='church') {
    for (const s of [-1,1]) {
      edge(s*1.56,10.15,s*9.96,10.15,1.03,.48)
      edge(s*1.79,10.55,s*9.94,10.47,.69,1.24)
      edge(s*10,-13,s*10,10,.86,1.26)
      edge(s*3.57,-4.9,s*3.57,4.94,.74)
      edge(s*1.57,5.16,s*3.55,5.16,.72)
      edge(s*2.8,11.86,s*10,12.67,.48,2.17)
    }
    edge(-10,-13,10,-13,.77,1.41)
  } else if (type==='saebol') {
    for (let i=0; i<=10; i++) clump(-18.7+4.14*i,22-.14*i,1.18)
    for (let i=1; i<=4; i++) clump(22.7-.34*i,20.6-3.81*i,1.18)
    edge(-18.7,22,22.7,20.6,1.01,.68)
    edge(22.7,20.6,21.34,5.36,.92)
    edge(-18,-12,-18,12,1.04)
    edge(-5.58,-10,-5.58,-6.6,.78)
    edge(-5.58,-3.7,-5.58,10.5,.79)
    edge(-5.1,10.59,5.47,10.59,.87,.66)
    edge(5.59,10.42,5.59,.85,.76)
    edge(5.52,.89,9.12,.89,.78)
    edge(9.12,.39,9.12,-4.24,.76)
    edge(-9,23.1,19,21.73,.61,2.06)
    edge(-7,17.41,9.8,19.3,.55,2.53)
  } else if (type==='west') {
    edge(7.04,-9.28,7.04,1.27,.91,.61)
    edge(7.04,4.23,7.04,9.37,.94,.63)
    edge(-5.54,9.45,6.99,9.45,.82,.71)
    edge(-5.98,2.59,-5.98,8.9,.77)
    edge(9.12,-9.37,8.83,.89,.52,1.77)
    edge(9.34,4.84,9.7,11.33,.64,1.36)
    edge(4.5,11.91,-3.52,12.4,.51,1.69)
  } else if (type==='south') {
    // The deck projects 2.84 m to the west and 2.66 m to the south.
    edge(-9.11,-6.81,-9.11,9.74,.92,.64)
    edge(-9.08,9.79,5.9,9.79,.85,.73)
    edge(6.28,9.51,6.28,-6.57,.84)
    edge(-10.86,-6.1,-11.5,8.13,.62,1.81)
    edge(-9,12.36,4,11.91,.57,1.62)
  } else {
    // The cutter misses a narrow, ragged strip against Brekka's plinth.
    // Thin it into the short pasture to the west, leaving the steps and
    // the worn strip around the south wall clear.
    edge(-3.85,-6.95,-3.85,.83,1.01,.22)
    edge(-3.86,5.18,-3.86,6.97,.91,.24)
    edge(-4.15,-6.87,-4.28,.84,.84,.42)
    edge(-4.53,-7.15,-4.86,.74,.63,.67)
    edge(-5.24,-7.93,-5.15,.68,.55,.77)
    edge(-4.18,5.47,-4.11,6.99,.72,.46)
    edge(-3.73,-8.66,3.37,-8.66,.83,.46)
    edge(-4.47,-9.15,2.39,-9.12,.65,.86)
    edge(-3.49,7.09,2.84,7.09,.61,.41)
    // East of the house the mower runs along the fine wire. The narrow
    // strip of longer tufts breaks at the front walk and the steps.
    for (const x of [3.88,wireEast-.04]) {
      edge(x,-6.56,x,-2.69,.91,.41)
      edge(x,-.24,x,.63,.76,.33)
      edge(x,3.98,x,6.69,.96,.36)
    }
    edge(4.17,9.98,wireEast+.01,9.98,.78,.48)
    // Two low beds leave a clean approach to the wicket.
    for (const side of [-1,1]) {
      edge(side*3.94,7.36,side*3.94,9.94,.94,.29)
      edge(side*3.92,9.91,side*1.08,9.91,.84,.28)
    }
  }
}

// Share the geometry, texture and wind clock within the farm's culling sector.
const batches = new WeakMap<FarmKit,ReturnType<typeof batch>>()

function batch(time: T.Uniform<number>, rain: boolean) {
  const fine = activeGraphics().shader==='high'
  const material = new T.MeshLambertMaterial({
    map:undergrowth(),alphaTest:fine && activeGraphics().msaa>0 ? .16 : .33,
    alphaToCoverage:!fine || activeGraphics().msaa>0,side:T.DoubleSide,vertexColors:true,toneMapped:false,
  })
  if (fine) material.customProgramCacheKey = ()=>'garden-grass-high'
  material.userData.castShadow = false
  material.onBeforeCompile = shader => {
    shader.uniforms.gardenTime = time
    shader.uniforms.gardenGust = {value:rain ? 1.48 : 1}
    if (fine) shader.defines = {...shader.defines,FINE_GARDEN:1}
    shader.vertexShader = 'uniform float gardenTime, gardenGust;\n' + shader.vertexShader.replace(
      '#include <project_vertex>', /* glsl */`
        vec3 root = instanceMatrix[3].xyz;
        vec3 blade = mat3(instanceMatrix) * transformed;
        float height = max(0.,transformed.y*instanceMatrix[1].y);
        float phase = dot(root.xz,vec2(.52,.22)) + 3.45*gardenTime;
        float ripple = dot(root.xz,vec2(1.77,.27)) + 5.07*gardenTime;
        float bend = .13 + gardenGust*(.112*sin(phase)+.052*sin(ripple));
        #ifdef FINE_GARDEN
          #ifdef WINTER
            // Bury the short growth without scaling the slope of its bed.
            blade.y -= height*(.78+.16*sin(root.x*.74+root.z*.43));
            bend *= .22;
          #else
            vColor.rgb *= mix(vec3(.59,.77,.66),vec3(1.23,1.31,1.06),smoothstep(0.,.17,height));
          #endif
        #endif
        blade.xz -= vec2(.92,.39)*height*height*4.3*bend;
        blade.y -= height*bend*bend*.5;
        // Collapse around the fixed root so no flat slivers remain on the
        // slope at the near edge of the plot's LOD transition.
        blade *= 1. - smoothstep(31.,56.,length(cameraPosition-root));
        vec4 mvPosition = modelViewMatrix * vec4(root+blade,1.);
        gl_Position = projectionMatrix * mvPosition;
      `).replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * vec4(root+blade,1.);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;')
  }
  return {shape:tuft(), material}
}

export function gardenGrass(p: Frame, type: Plot) {
  let shared = batches.get(p.kit)
  if (!shared) {
    shared = batch(p.kit.time,p.kit.light==='rain')
    batches.set(p.kit,shared)
  }
  const random = sequence(2147)
  const clumps:[number,number,number,number][] = []
  let count = 0
  planting(type,(x,z,size)=>{
    const n = size>1.1 ? 3 : 2
    clumps.push([x,z,size,n])
    count += n
  })
  const mesh = new T.InstancedMesh(shared.shape,shared.material,count)
  mesh.name = 'Garden grass · '+type
  const pose = new T.Matrix4(), tint = new T.Color()
  const grade = p.kit.light==='day' ? .92 : p.kit.light==='sunset' ? .86 : .52
  let index = 0
  for (const [x,z,size,n] of clumps) {
    // Under larger stands add a soft footprint to the existing farm
    // contact batch. Individual leaves darken towards their buried roots.
    if (size>1.1) p.ground(x,z).shade(.92,.76,.36)
    for (let j=0; j<n; j++) {
      const q = p.point(x+(random()-.5)*.39,0,z+(random()-.5)*.39)
      q.y = p.kit.height(q.x,q.z)
      const width = .74+.59*random(), height = size*(.71+.36*random())
      const a = random()*Math.PI*2, c = width*Math.cos(a), s = width*Math.sin(a)
      // Shear the blade bases onto the grade as well as sampling the
      // centre. An upright tuft can otherwise float at the downhill edge.
      const slopeX = (p.kit.height(q.x+.12,q.z)-p.kit.height(q.x-.12,q.z))/.24
      const slopeZ = (p.kit.height(q.x,q.z+.12)-p.kit.height(q.x,q.z-.12))/.24
      pose.set(c,0,s,q.x, c*slopeX-s*slopeZ,height,s*slopeX+c*slopeZ,q.y, -s,0,c,q.z, 0,0,0,1)
      mesh.setMatrixAt(index,pose)
      tint.setHex(random()<.13 ? 0x9e945d : 0x788e52).multiplyScalar(grade*(.74+.58*random()))
      mesh.setColorAt(index++,tint)
    }
  }
  p.kit.add(ranged(mesh,65))
}
