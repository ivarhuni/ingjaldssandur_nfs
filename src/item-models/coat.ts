import * as T from 'three'
import { activeGraphics } from '../graphics'
import { surround, surroundImage } from '../surroundings'
import { Forge } from './forge'
import type { Paint } from './paints'

// High paints the prizes as real metal and lacquer under the scene's own
// light. The other presets keep the flat enamel with its light painted in.

export const fineItems = () => {
  const { model, shader } = activeGraphics()
  return model==='high' && shader==='high'
}

/** Colour, roughness, metalness and own light of one of the kit's paints. */
export type Coat = readonly [paint:number, rough:number, metal:number, glow:number]
const coats = new Map<number,Coat>([
  [0x0a142c,[0x12161f,.42,.4,0]],    // ink: black anodised casting
  [0x364c70,[0xaeb8c4,.29,1,0]],     // steel: machined
  [0x97b9dd,[0xdbe4ee,.2,1,0]],      // ice: polished
  [0xfffbe5,[0xf2ede0,.27,0,0]],     // white lacquer
  [0xffb21a,[0xffbb3d,.23,1,0]],     // circuit brass
  [0xff7a3c,[0xff8650,.25,1,0]],     // arena copper
  [0xffed65,[0xffe04a,.45,0,.9]],    // hot core
  [0xfff2c2,[0xfff0b8,.45,0,.9]],
  [0xff6214,[0xff5a10,.5,0,.72]],    // fire: its rim
  [0xfff8e6,[0xfff6dc,.45,0,1]],     // and its core
  [0xff3726,[0xdd1a0c,.22,.15,0]],   // red lacquer
  [0x1262d5,[0x0a49bd,.21,.5,0]],    // blue metallic
  [0x37f6ff,[0x18cfe6,.24,.1,.55]],  // cyan light strips
  [0xff4eae,[0xff2f9c,.26,0,.12]],
])
export const coatOf = (hex:number):Coat => coats.get(hex) ?? [hex,.62,0,0]

/**
 * One lit program for every mount, round in flight and batch on High. The
 * attributes say what a corner is made of (paints.ts, forge.ts):
 * coat = roughness, metalness, own light, open sky (1) to closed corner (0);
 * grain = its kind, two lengths along the surface in metres, wear of an edge.
 */
export const coated = new T.MeshStandardMaterial({ name:'Item coat', vertexColors:true, roughness:1, metalness:1, envMapIntensity:1.15 })
coated.customProgramCacheKey = () => 'item-coat-2'
const feel = /* glsl */`
  varying vec4 itemCoat, itemGrain;
  varying vec3 itemAt;
  float itemWorn, itemRise, itemDim, itemRough;
  float itemHash(vec3 p) {
    p = fract(p * vec3(.1031,.1030,.0973));
    p += dot(p,p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float itemNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(mix(itemHash(i),itemHash(i + vec3(1,0,0)),f.x),mix(itemHash(i + vec3(0,1,0)),itemHash(i + vec3(1,1,0)),f.x),f.y),
      mix(mix(itemHash(i + vec3(0,0,1)),itemHash(i + vec3(1,0,1)),f.x),mix(itemHash(i + vec3(0,1,1)),itemHash(i + vec3(1,1,1)),f.x),f.y),f.z);
  }
  // How far a pattern of this period may still be drawn at this distance.
  float itemKeep(vec2 at, float period) {
    vec2 wide = fwidth(at);
    return 1. - smoothstep(.22,.62,max(wide.x,wide.y) / period);
  }
  void itemFeel(inout vec3 colour) {
    float kind = itemGrain.x, wear = itemGrain.w;
    vec2 at = itemGrain.yz;
    itemWorn = 0.; itemRise = 0.; itemDim = 1.; itemRough = itemCoat.x;
    float patchy = itemNoise(itemAt * 31.), fine = itemNoise(itemAt * 167.);
    if (kind < .5) {
      // Enamel: a hand has been here, and every edge has met a wrench.
      itemRough *= .86 + .34 * patchy;
      if (wear > 0. && itemCoat.y < .5) {
        float chip = wear * 1.12 - .40 - .44 * fine - .30 * patchy;
        itemWorn = smoothstep(0.,.05,chip);
        float primer = smoothstep(-.09,-.01,chip) * (1. - itemWorn);
        colour = mix(colour,colour * .30 + vec3(.030,.022,.018),primer * .8);
      }
    } else if (kind < 1.5) {
      // Turned on the lathe: fine rings.
      float keep = itemKeep(at,.0016);
      itemRise = keep * .00006 * sin(at.x * 3927.);
      itemRough *= .84 + .4 * itemNoise(vec3(at.x * 700.,patchy * 2.,0.));
    } else if (kind < 2.5) {
      float keep = itemKeep(at,.0052), cut = abs(sin((at.x + at.y) * 604.)) * abs(sin((at.x - at.y) * 604.));
      itemRise = keep * .0011 * sqrt(cut);
      itemDim = mix(.80,.42 + .75 * sqrt(cut),keep);
    } else if (kind < 3.5) {
      float keep = itemKeep(at,.007);
      float one = sin((at.x + at.y * .8) * 898.), two = sin((at.x - at.y * .8) * 898.), over = max(one * step(0.,sin(at.x * 449.)),two * step(sin(at.x * 449.),0.));
      itemRise = keep * .0007 * over;
      itemDim = mix(.72,.38 + .72 * max(over,0.),keep);
    } else if (kind < 4.5) {
      float keep = itemKeep(at,.005);
      itemRise = keep * .0005 * itemNoise(itemAt * 260.);
      itemRough *= .86 + .3 * fine;
      if (wear > 0.) itemWorn = .5 * smoothstep(.45,.75,wear - .3 * fine);
    } else if (kind < 5.5) {
      // Hot dipped: flowers of zinc.
      vec3 cell = floor(itemAt * 74. + 1.7 * vec3(patchy,fine,patchy)), flower = vec3(itemHash(cell),itemHash(cell + 7.),0.);
      colour *= .80 + .36 * flower.x;
      itemRough *= .72 + .5 * flower.y;
    } else if (kind < 6.5) {
      float ring = itemNoise(vec3(at.x * 7.,at.y * 190.,3.)), pore = itemNoise(vec3(at.x * 40.,at.y * 900.,5.));
      colour *= mix(.62,1.12,ring) * mix(.86,1.05,pore);
      itemRise = itemKeep(at,.003) * .0002 * pore;
    } else if (kind < 7.5) {
      // Straw lies every way, in three layers.
      float light = 0., high = 0.;
      for (int i = 0; i < 3; i++) {
        float turn = .5 + 1.9 * float(i) + 1.3 * itemNoise(vec3(at * 5.,float(i) * 9.));
        vec2 lie = mat2(cos(turn),-sin(turn),sin(turn),cos(turn)) * at;
        float stalk = itemNoise(vec3(lie.x * 13.,lie.y * 260.,float(i) * 17.));
        light += stalk; high = max(high,stalk);
      }
      float keep = itemKeep(at,.012);
      colour *= mix(.92,.34 + .46 * light,mix(.35,1.,keep));
      itemRise = keep * .0030 * high;
    } else if (kind < 8.5) {
      float keep = itemKeep(at,.012), rib = .5 + .5 * sin(at.x * 523.6);
      itemRise = keep * .0028 * rib;
      itemDim = mix(.72,.34 + .72 * rib,keep);
    } else if (kind < 9.5) {
      vec2 wire = abs(fract(at / .012) - .5);
      float line = smoothstep(.27,.36,max(wire.x,wire.y));
      itemDim = mix(.45,.08 + .92 * line,itemKeep(at,.012));
    } else {
      float keep = itemKeep(at,.010), lay = .5 + .5 * sin((at.x * 1.2 + at.y) * 628.);
      itemRise = keep * .0018 * lay;
      itemDim = mix(.80,.50 + .56 * lay,keep);
    }
    if (kind > .5 && wear > 0. && itemCoat.y > .5) {
      // Metal is polished where it is touched.
      itemRough *= 1. - .42 * wear;
      colour = mix(colour,vec3(.74,.75,.76),.22 * wear * step(kind,4.5));
    }
    // What the cloth never reaches stays dull.
    float corner = 1. - itemCoat.w;
    colour *= itemDim * (1. - .42 * corner * (.4 + .6 * patchy));
    itemRough = min(1.,itemRough + .34 * corner * corner);
    colour = mix(colour,vec3(.46,.47,.49),itemWorn);
    itemRough = mix(itemRough,.36 + .2 * fine,itemWorn);
  }
`
// A picture that is not graded (a photograph for the menus) has no exposure of its own.
const plain = '#ifndef TONE_MAPPING\n#define toneMappingExposure 1.\n#endif\n'
coated.onBeforeCompile = shader => {
  Object.assign(shader.uniforms,surround)
  shader.vertexShader = 'attribute vec4 coat, grain;\nvarying vec4 itemCoat, itemGrain;\nvarying vec3 itemAt;\n'+shader.vertexShader
    .replace('#include <begin_vertex>','#include <begin_vertex>\nitemCoat = coat;\nitemGrain = grain;\nitemAt = position;')
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>',()=>'#include <common>\n'+feel+plain+surroundImage)
    .replace('#include <color_fragment>','#include <color_fragment>\nitemFeel(diffuseColor.rgb);')
    .replace('#include <roughnessmap_fragment>','float roughnessFactor = clamp(itemRough,.045,1.);')
    .replace('#include <metalnessmap_fragment>','float metalnessFactor = mix(itemCoat.y,1.,itemWorn);')
    .replace('#include <normal_fragment_maps>',/* glsl */`
      #include <normal_fragment_maps>
      if (itemGrain.x > .5) {
        vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), across = cross(dy,normal), down = cross(normal,dx);
        float area = dot(dx,across);
        vec3 slope = sign(area) * (dFdx(itemRise) * across + dFdy(itemRise) * down);
        normal = normalize(max(abs(area),1e-12) * normal - slope);
      }
    `)
    .replace('#include <emissivemap_fragment>',/* glsl */`
      #include <emissivemap_fragment>
      totalEmissiveRadiance += diffuseColor.rgb * itemCoat.z * 2.6;
      diffuseColor.rgb *= 1. - min(1.,itemCoat.z);
    `)
    // Metal and lacquer look into the picture of what stands round the car.
    .replace('#include <lights_fragment_maps>',/* glsl */`
      #include <lights_fragment_maps>
      if (surroundOn > 0.) {
        vec3 ray = inverseTransformDirection(normalize(mix(reflect(-geometryViewDir,geometryNormal),geometryNormal,roughnessFactor * roughnessFactor)),viewMatrix);
        radiance = surroundLight(cameraPosition - vViewPosition * mat3(viewMatrix),ray,roughnessFactor * 6.);
      }
    `)
    .replace('#include <aomap_fragment>',/* glsl */`
      reflectedLight.indirectDiffuse *= itemCoat.w;
      reflectedLight.indirectSpecular *= itemCoat.w * mix(itemCoat.w,1.,.35);
      reflectedLight.directDiffuse *= mix(1.,itemCoat.w,.45);
      reflectedLight.directSpecular *= mix(1.,itemCoat.w,.7);
    `)
}

const lamp = new T.Vector3(-.49,.84,.21).normalize()
/** Turn what a forge drew into a geometry with everything the lit program reads. */
export function forged(draw:(f:Forge)=>void, near:boolean, swap?:(p:Paint)=>Paint) {
  const forge = new Forge(near,swap), g = new T.BufferGeometry()
  draw(forge)
  const {position,normal,color,coat,grain,index} = forge.shape
  if (!index.length) throw Error('Nothing was drawn')
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setAttribute('coat',new T.Float32BufferAttribute(coat,4))
  g.setAttribute('grain',new T.Float32BufferAttribute(grain,4))
  g.setIndex(new T.Uint32BufferAttribute(index,1))
  return g
}
/** Below High the light and the shade of its corners are part of the paint. */
export function flatten(g:T.BufferGeometry) {
  const {normal,color,coat} = g.attributes
  for (let i=0;i<color.count;i++) {
    const metal=coat.getY(i), glow=coat.getZ(i), open=coat.getW(i), y=normal.getY(i)
    const key=normal.getX(i)*lamp.x+y*lamp.y+normal.getZ(i)*lamp.z
    const paint=.44+.70*T.MathUtils.smoothstep(key,-.45,.95), mirror=.42+.86*T.MathUtils.smoothstep(y,-.22,.42)-.2*T.MathUtils.smoothstep(y,.55,1)
    const light=glow>0 ? 1 : (paint+(mirror-paint)*metal)*(.42+.58*open)
    color.setXYZ(i,color.getX(i)*light,color.getY(i)*light,color.getZ(i)*light)
  }
  for (const name of ['normal','coat','grain']) g.deleteAttribute(name)
}

/** One casting for an instanced pool, as fine and as lit as the graphics in force want it. */
export function casting(draw:(f:Forge)=>void) {
  const fine=fineItems(), g=forged(draw,fine)
  if (!fine) flatten(g)
  return g
}

const crease = Math.cos(39*Math.PI/180)
/** Fill in the normals left open (NaN) by plain faces: round across a shallow fold, sharp at an edge. */
export function creaseNormals(positions:readonly number[], normals:number[]) {
  const flat:number[] = [], corners = new Map<string,number[]>()
  const a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3()
  const place = (i:number) => positions[3*i].toFixed(4)+' '+positions[3*i+1].toFixed(4)+' '+positions[3*i+2].toFixed(4)
  const count = positions.length/3
  for (let i=0;i<count;i+=3) {
    if (!Number.isNaN(normals[3*i])) continue
    a.fromArray(positions,3*i)
    b.fromArray(positions,3*i+3).sub(a)
    c.fromArray(positions,3*i+6).sub(a)
    // The length weighs a large facet over the sliver beside it.
    b.cross(c)
    for (let k=0;k<3;k++) {
      flat[3*(i+k)]=b.x; flat[3*(i+k)+1]=b.y; flat[3*(i+k)+2]=b.z
      const key = place(i+k), list = corners.get(key)
      if (list) list.push(i+k)
      else corners.set(key,[i+k])
    }
  }
  for (const list of corners.values()) for (const i of list) {
    a.fromArray(flat,3*i).normalize()
    c.set(0,0,0)
    for (const j of list) {
      b.fromArray(flat,3*j)
      if (b.dot(a) > crease*b.length()) c.add(b)
    }
    c.normalize().toArray(normals,3*i)
  }
}

type Corner = readonly [T.Vector3,T.Vector3]
export type Emit = (hex:number, worn:boolean, ...corners:Corner[]) => void

/**
 * A turned casting: smooth round its axis, with a small rolled edge wherever
 * the profile folds. cuts are [distance, radius, colour of the strip before].
 */
export function lathe(emit:Emit, frame:T.Matrix4, sides:number, cuts:readonly (readonly [number,number,number?])[], phase=0) {
  type Strip = { d0:number, r0:number, d1:number, r1:number, hex:number, nr:number, nd:number, n0:[number,number], n1:[number,number] }
  const strips:Strip[] = []
  for (let j=1;j<cuts.length;j++) {
    const [d0,r0]=cuts[j-1], [d1,r1,hex]=cuts[j], length=Math.hypot(d1-d0,r1-r0)
    if (length<1e-6) continue
    const nr=(d1-d0)/length, nd=(r0-r1)/length
    strips.push({d0,r0,d1,r1,hex:hex!,nr,nd,n0:[nr,nd],n1:[nr,nd]})
  }
  const rings:[from:[number,number],n0:[number,number],to:[number,number],n1:[number,number],hex:number,worn:boolean][] = []
  const size = (s:Strip) => Math.hypot(s.d1-s.d0,s.r1-s.r0)
  const plain = strips.map(size)
  for (let j=0;j+1<strips.length;j++) {
    const p=strips[j], q=strips[j+1], fold=p.nr*q.nr+p.nd*q.nd
    if (p.r1<1e-6) continue
    if (fold>.81) {
      const l=Math.hypot(p.nr+q.nr,p.nd+q.nd)
      p.n1=q.n0=[(p.nr+q.nr)/l,(p.nd+q.nd)/l]
    }
  }
  for (let j=0;j<strips.length;j++) {
    const s=strips[j], next=strips[j+1]
    rings.push([[s.d0,s.r0],s.n0,[s.d1,s.r1],s.n1,s.hex,false])
    if (!next || s.r1<1e-6 || s.nr*next.nr+s.nd*next.nd>.81) continue
    const roll=Math.min(.0075,plain[j]*.3,plain[j+1]*.3)
    const end=rings[rings.length-1][2]
    end[0]=s.d1-roll*(s.d1-s.d0)/size(s)
    end[1]=s.r1-roll*(s.r1-s.r0)/size(s)
    const l=size(next)
    const start:[number,number]=[next.d0+roll*(next.d1-next.d0)/l,next.r0+roll*(next.r1-next.r0)/l]
    rings.push([[end[0],end[1]],[s.nr,s.nd],start,[next.nr,next.nd],s.hex,true])
    next.d0=start[0]
    next.r0=start[1]
  }
  const point = (d:number,r:number,a:number) => new T.Vector3(r*Math.cos(a),r*Math.sin(a),d).applyMatrix4(frame)
  const facing = ([nr,nd]:[number,number],a:number) => new T.Vector3(nr*Math.cos(a),nr*Math.sin(a),nd).transformDirection(frame)
  for (const [from,n0,to,n1,hex,worn] of rings) for (let i=0;i<sides;i++) {
    const u=phase+i*2*Math.PI/sides, v=phase+(i+1)*2*Math.PI/sides
    const at = (p:[number,number],n:[number,number],angle:number):Corner => {
      // A closed end meets on the axis: a dome turns to it, a spike keeps its slope.
      const lean:[number,number] = p[1]<1e-6 && Math.abs(n[1])>.72 ? [0,Math.sign(n[1])] : n
      return [point(p[0],p[1],angle),facing(lean,angle)]
    }
    const a=at(from,n0,u), b=at(from,n0,v), c=at(to,n1,v), d=at(to,n1,u)
    if (from[1]<1e-6) emit(hex,worn,a,c,d)
    else if (to[1]<1e-6) emit(hex,worn,a,b,c)
    else emit(hex,worn,a,b,c,d)
  }
}

/** A pressed plate or block: a convex outline carried along an axis, with every edge and corner rolled. */
export function prism(emit:Emit, outline:readonly T.Vector3[], axis:T.Vector3, half:number, roll:number, side:(edge:number)=>number, cap:number) {
  const w=axis.clone().normalize(), n=outline.length
  const turn=new T.Vector3()
  for (let i=0;i<n;i++) turn.add(new T.Vector3().crossVectors(outline[i],outline[(i+1)%n]))
  const flip=turn.dot(w)<0
  const p=flip ? [...outline].reverse() : outline
  const paint=(i:number)=>side(flip ? (2*n-2-i)%n : i)
  const e=p.map((a,i)=>p[(i+1)%n].clone().sub(a).normalize())
  const out=e.map(d=>new T.Vector3().crossVectors(d,w))
  const inset=p.map((a,i)=>{
    const before=out[(i+n-1)%n], after=out[i]
    return a.clone().addScaledVector(before.clone().add(after),-roll/Math.max(.2,1+before.dot(after)))
  })
  const lift=(a:T.Vector3,h:number)=>a.clone().addScaledVector(w,h)
  const slide=(i:number,edge:number)=>p[i].clone().addScaledVector(e[edge],inset[i].clone().sub(p[i]).dot(e[edge]))
  const high=half-Math.min(roll,half*.8)
  for (const s of [1,-1]) {
    const up=w.clone().multiplyScalar(s)
    for (let i=1;i+1<n;i++) {
      const face:Corner[]=[inset[0],inset[i],inset[i+1]].map(a=>[lift(a,s*half),up] as const)
      if (s<0) face.reverse()
      emit(cap,false,...face)
    }
  }
  for (let i=0;i<n;i++) {
    const j=(i+1)%n, a=slide(i,i), b=slide(j,i), hex=paint(i), before=(i+n-1)%n
    emit(hex,false,[lift(a,-high),out[i]],[lift(b,-high),out[i]],[lift(b,high),out[i]],[lift(a,high),out[i]])
    // The rolled edge towards each cap, then the upright one, then two corners.
    const c=slide(i,before)
    for (const s of [1,-1]) {
      const up=w.clone().multiplyScalar(s)
      const strip:Corner[]=[[lift(a,s*high),out[i]],[lift(b,s*high),out[i]],[lift(inset[j],s*half),up],[lift(inset[i],s*half),up]]
      const corner:Corner[]=[[lift(c,s*high),out[before]],[lift(a,s*high),out[i]],[lift(inset[i],s*half),up]]
      if (s<0) { strip.reverse(); corner.reverse() }
      emit(hex,true,...strip)
      emit(hex,true,...corner)
    }
    emit(hex,true,[lift(c,-high),out[before]],[lift(a,-high),out[i]],[lift(a,high),out[i]],[lift(c,high),out[before]])
  }
}
