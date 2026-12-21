import * as T from 'three'
import { isDescent } from './descent'
import { onBrekkaLane } from './descent-drives'
import { ranged } from './descent-scenery'
import type { terrainFor } from './terrain-height'
import type { SkyLight } from './sky'
import { drain, type Steps } from './steps'

function sequence(seed:number) {
  return () => (seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296
}

const width = 192, height = 96

// The approach in docs/brekka-reference.md has fine yellow-green rushes
// and drifts of little white flowers. Four prints share one mip chain.
// The two flowering prints have grass-only counterparts for winter.
function* meadow():Steps<Uint8Array<ArrayBuffer>> {
  const random = sequence(64821)
  const data = new Uint8Array(4*width*height*4)
  for (let i=0; i<data.length; i+=4) {
    data[i]=131
    data[i+1]=154
    data[i+2]=70
  }
  for (let patch=0; patch<4; patch++) {
    function ink(x:number,y:number,r:number,g:number,b:number) {
      if (x<1 || x>=width-1 || y<0 || y>=height) return
      const j = 4*((y|0)*4*width+patch*width+(x|0))
      data[j]=r
      data[j+1]=g
      data[j+2]=b
      data[j+3]=255
    }
    // Bend the narrow tips more than the sheaths. A few dry stems break
    // through the green, especially where the grass is left a little longer.
    for (let blade=0; blade<151; blade++) {
      if (blade%50===0) yield
      const knot = blade%7
      const x = 17+26*knot+12*(random()+random()-1)
      const fan = Math.min(1,x/66,(width-x)/66)
      const clump = Math.sin(knot*5.1 + patch)
      const h = (16 + 66*random()**1.55)*(.21+.79*fan)*(.84+.23*clump)
      const lean = (random()-.60)*42
      const straw = random() < (patch%2 ? .14 : .036)
      const shade = .69+.31*random()
      for (let y=0; y<h; y++) {
        const t = y/h, u = x + t*t*lean
        const head = straw && t>.81
        const light = (.59+.41*Math.sqrt(t))*shade
        const w = head ? 1.32 : 1.76-t*1.31
        for (let k=Math.ceil(u-w); k<u+w; k++) {
          const v = light*(k<u ? .91 : 1.06)
          ink(k,y,v*(straw ? 225 : 164),v*(straw ? 203 : 194),v*(head ? 128 : 82))
        }
      }
    }
    if (patch<2) continue
    for (let i=0; i<7; i++) {
      const x=23+23*i+random()*12
      const h=56+random()*30, lean=15*(random()-.66)
      for (let y=0; y<h; y++) {
        const t = y/h
        ink(x+t*t*lean,y,74+84*t,96+78*t,37+40*t)
      }
      // White, loosely clustered florets and occasional warm yellow buds.
      const white = patch===3 || random()<.24
      for (let flower=0; flower<(white ? 4 : 1); flower++) {
        const cx=x+lean+(random()-.5)*5, cy=h+random()*3
        const size=white ? 3.27 : 4.2
        for (let v=-size;v<=size;v++) for (let u=-size;u<=size;u++) {
          if (u*u+v*v>size*size) continue
          const edge = 1-.17*Math.max(0,-v/size)
          ink(cx+u,cy+v,250*edge,(white ? 248 : 195)*edge,(white ? 215 : 34)*edge)
        }
        ink(cx,cy,214,166,62)
      }
    }
  }
  return data
}

let print:Uint8Array<ArrayBuffer> | undefined

function surface(time:T.Uniform<number>) {
  const map = new T.DataTexture(print ??= drain(meadow()),4*width,height)
  map.colorSpace = T.SRGBColorSpace
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.generateMipmaps = map.needsUpdate = true
  const material = new T.MeshLambertMaterial({
    map, alphaTest:.385, alphaToCoverage:true, side:T.DoubleSide, toneMapped:false,
  })
  material.userData.castShadow = false
  material.onBeforeCompile = shader => {
    shader.uniforms.windTime = time
    shader.vertexShader = 'uniform float windTime;\nattribute float printIndex;\n' + shader.vertexShader.replace(
      '#include <uv_vertex>', /* glsl */`
        #include <uv_vertex>
        float panel = printIndex;
        #ifdef WINTER
          panel = mod(panel,2.);
        #endif
        vMapUv.x = (panel+.012+.976*vMapUv.x)*.25;
      `).replace('#include <project_vertex>', /* glsl */`
        vec3 root = instanceMatrix[3].xyz;
        float range = length(cameraPosition-root);
        float wave = sin(dot(root.xz,vec2(.52,.22)) + windTime*3.45);
        float flutter = sin(dot(root.xz,vec2(1.77,.27)) + windTime*5.07);
        float bend = .16 + .15*wave + .053*flutter;
        float lift = position.y*instanceMatrix[1].y;
        #ifdef WINTER
          lift = max(0.,lift*.72-.174);
        #endif
        lift *= 1. - smoothstep(36.,68.,range);
        vec3 blade = position.x * instanceMatrix[0].xyz;
        blade.xz -= vec2(.92,.39)*bend*lift;
        blade.y += lift*(1.-.5*bend*bend);
        vec4 mvPosition = modelViewMatrix * vec4(root+blade,1.);
        gl_Position = projectionMatrix * mvPosition;
      `).replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * vec4(root+blade,1.);')
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\n normal *= faceDirection;')
  }
  return material
}

type Terrain = ReturnType<typeof terrainFor>
type Parcel = {world:(u:number,v:number)=>number[],local:(x:number,z:number)=>number[]}

type Planting = {bounds:T.Box3, poses:Float32Array, colors:Float32Array, prints:Uint8Array}
function* planting(land:Terrain, home:Parcel, barn:Parcel):Steps<Planting> {
  const random = sequence(62442)
  const {height,track} = land
  // The farm lane up the bank to Hlaða stays bare gravel in the story valley.
  const lane = (x:number,z:number) => isDescent(track) && onBrekkaLane(x,z,.7)
  const matrix = new T.Matrix4(), tint = new T.Color()
  const bounds = new T.Box3(), point = new T.Vector3()
  const poses:number[] = [], colors:number[] = [], prints:number[] = []
  function plant(x:number,z:number,w:number,h:number,yaw:number) {
    const dx=w*Math.cos(yaw), dz=w*Math.sin(yaw)
    // Match both ends of every strip to the same DEM triangles as the
    // tyres. Sink the roots through creases, never bridge a hollow.
    const left=height(x-dx*.5,z-dz*.5), right=height(x+dx*.5,z+dz*.5)
    const slope=right-left
    const y=Math.min((left+right)*.5,height(x,z),
      height(x-dx*.25,z-dz*.25)+.25*slope,height(x+dx*.25,z+dz*.25)-.25*slope)
    bounds.expandByPoint(point.set(x,y,z))
    matrix.set(dx,0,-dz,x, slope,h,0,y-.027, dz,0,dx,z, 0,0,0,1)
    matrix.toArray(poses,poses.length)
  }
  // Stagger the cuts in metres in the shared Brekka and road 624 frame.
  for (let z0=-38; z0<5; z0+=.274) for (let x0=-30; x0<8; x0+=.274) {
    if (x0===-30) yield
    const x=x0+.273*random(), z=z0+.273*random()
    const [u,v]=home.local(x,z)
    const edge=Math.max(-u-16,Math.abs(v)-16,u-6)
    if (edge>3.8*random() || (u>2 && v<10) ||
        (u> -7.3 && u< -3 && Math.abs(v-2.3)<1.75) ||
        (u> -6 && u<5 && Math.abs(v)>6 && Math.abs(v)<9.65)) continue
    const [a,b]=barn.local(x,z)
    if ((a<0 && a> -14 && Math.abs(b)<15) || land.inYard(x,z) ||
        land.nearbyRoad(x,z)<track.width/2+3.8 || land.wet(x,z) || lane(x,z)) continue
    // A short apron in front of the house gives way to an uneven fringe
    // on the bank. Leave narrow gaps in the longer undergrowth.
    const bank = T.MathUtils.smoothstep(Math.max(-u-8,Math.abs(v)-8)+.67*Math.sin(v+u),0,5)
    const swale = .5+.24*Math.sin(.83*u-.63*v)+.26*Math.cos(.91*v+.29*u)
    if (random()<.08+.34*bank*(1-swale)) continue
    const bloom = swale>.52 && random()<.069+.194*bank
    const w=(bloom ? .373 : .285)+.178*random()+bank*.27, yaw=Math.PI*random()
    const h=(bloom ? .29 : .165)+.102*random()+bank*(.053+.143*swale)
    plant(x,z,w,h,yaw)
    tint.setRGB(1,1,.96).multiplyScalar(.7+.53*random()-.17*swale)
    tint.toArray(colors,colors.length)
    prints.push(bloom ? random()<.64 ? 3 : 2 : random()<.22+.46*bank ? 1 : 0)
  }
  // A low, interrupted band of rushes on the bank in front of the
  // sheep house. The curve follows the crest, not the level door apron.
  for (let i=0; i<220; i++) {
    const v=16.9+10.7*random()
    const crest=14.1-2.6*T.MathUtils.smoothstep(v,18.4,22.7)
    const u=crest+1.98*(random()-.5)+.31*Math.sin(v*2.45)
    const [x,z]=barn.world(u,v)
    if (land.inYard(x,z) || land.wet(x,z) || land.nearbyRoad(x,z)<track.width/2+4 || lane(x,z)) continue
    const tuft=.5+.32*Math.sin(v*3.16)+.18*Math.cos(u*4.2)
    if (random()<.38*(1-tuft)) continue
    plant(x,z,.34+.33*random(),.16+.216*tuft+.18*random(),Math.PI*random())
    tint.setRGB(.74,.76,.59).multiplyScalar(.69+.49*random())
    tint.toArray(colors,colors.length)
    prints.push(random()<.59 ? 0 : 1)
  }
  // Include the highest tips, full width and maximum wind bend.
  return {bounds:bounds.expandByScalar(1), poses:new Float32Array(poses),
    colors:new Float32Array(colors), prints:new Uint8Array(prints)}
}

// Changing sky or season rebuilds the stage, but leaves the terrain intact.
// Reuse the placement while letting the renderer dispose its own GPU assets.
const beds = new WeakMap<Terrain,Planting>()
/** The print and the placement ahead of the mesh, a few rows at a time. */
export function* lawnSteps(land:Terrain, home:Parcel, barn:Parcel):Steps<void> {
  print ??= yield* meadow()
  if (!beds.has(land)) beds.set(land,yield* planting(land,home,barn))
}

export function pastureLight(light:SkyLight) {
  return light==='day' ? .93 : light==='sunset' ? .86 : light==='rain' ? .46 : .25
}

export function brekkaLawn(land:Terrain, light:SkyLight, home:Parcel, barn:Parcel) {
  if (!beds.has(land)) beds.set(land,drain(planting(land,home,barn)))
  const {bounds,poses,colors,prints}=beds.get(land)!
  const clump = new T.PlaneGeometry().translate(0,.5,0)
  // Light both faces as upright turf, including their backs at the turnoff.
  for (let i=0; i<4; i++) clump.attributes.normal.setXYZ(i,0,1,0)
  clump.setAttribute('printIndex',new T.InstancedBufferAttribute(prints,1))
  const mesh = new T.InstancedMesh(clump,surface(land.time),prints.length)
  mesh.material.color.setScalar(pastureLight(light))
  mesh.name='Brekka | short pasture'
  mesh.boundingBox=bounds.clone()
  mesh.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
  mesh.instanceMatrix.array.set(poses)
  mesh.instanceColor = new T.InstancedBufferAttribute(colors,3)
  return ranged(mesh,78)
}
