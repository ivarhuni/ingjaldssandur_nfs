import { fastNormals } from './fast-normals'
import * as T from 'three'
import { activeGraphics } from './graphics'
import type { SkyLight } from './sky'
import type { Track } from './types'
import grid from './data/far-coast.json'
import { aerialGLSL } from './aerial-fog'

// ÍslandsDEM v1.0 adapted by clipping and quantisation. Attribution,
// extent, excluded near shore and sample spacing in docs/far-coast.md.
// The long north legs of Háls and Villingadalur now expose the ridge.
// Brekka and Hraun still have no sustained view from the chase camera.
const exposed = new Set(['saebol','saebol-1','saebol-3','airport','astun','vonarland','alfadalur',
  'villingadalur','hals','road-624'])
export function seesFjord(track:Track) { return exposed.has(track.id) }

const elevation = atob(grid.data)
const dx = 45400*(grid.east-grid.west)/(grid.width-1)
const dz = 111500*(grid.north-grid.south)/(grid.height-1)
const centre = {lon:-23.7049,lat:66.05865}
const west = (grid.west-centre.lon)*45400
const north = (centre.lat-grid.north)*111500
const altitude = (i:number,j:number) => elevation.charCodeAt(j*grid.width+i) * grid.metresPerUnit

// Keep the nearest face of the ridge, including the toe of Sauðanes.
// Use a common mesh and local origin for consistent parallax across races.
function headland() {
  // Keep the full resolution at the steep rising tip. A stride of two
  // elsewhere is enough to resolve the long top at road-camera distances.
  const samples = (n:number, first:number, last:number) =>
    Array.from({length:n},(_,i)=>i).filter(i=>i%2===0 || (i>first && i<last))
  const rows = samples(grid.height,152,164)
  const across = samples(grid.width,24,44)
  const columns = across.length
  const heights:number[] = [], indices:number[] = []
  for (const j of rows) {
    for (const i of across) {
      const x = west+i*dx, z = north+j*dz
      heights.push(x,altitude(i,j),z)
      if (!i || !j || x*x+z*z > 13600**2) continue
      const k = heights.length/3-1
      const a = k-columns-1, b = k-columns, c = k-1
      if (heights[a*3+1]+heights[b*3+1]+heights[c*3+1]+heights[k*3+1] === 0) continue
      indices.push(a,c,b,b,c,k)
    }
  }
  // Order the triangles back to front, including on the east-facing
  // view. Water and the opaque foreground occlude this layer even
  // beyond the driving camera's far plane.
  const faces = []
  for (let i=0;i<indices.length;i+=3) {
    const a = indices[i]*3, b = indices[i+1]*3, c = indices[i+2]*3
    const x = heights[a]+heights[b]+heights[c]
    const z = heights[a+2]+heights[b+2]+heights[c+2]
    faces.push({i,d:x*x+z*z})
  }
  faces.sort((a,b)=>b.d-a.d)
  const order = new Uint16Array(indices.length)
  for (let f=0;f<faces.length;f++) {
    const {i}=faces[f]
    order[3*f] = indices[i]
    order[3*f+1] = indices[i+1]
    order[3*f+2] = indices[i+2]
  }
  const position = new T.Float32BufferAttribute(heights,3)
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',position)
  geometry.setIndex(new T.BufferAttribute(order,1))
  fastNormals(geometry)
  return {position, normal:geometry.attributes.normal, index:geometry.index!}
}

let cached:ReturnType<typeof headland>|undefined
// Elevation of the skyline seen from the beach at half-degree bearings.
// One small row is sufficient for the broken reflection of the far ridge.
// The water shader shifts its bearing for parallax over the first 6 km.
const samples = 181
function farProfile() {
  const data = new Uint8Array(samples)
  for(let j=0;j<samples;j++){
    const angle = j*Math.PI*.5/(samples-1)
    const x = Math.sin(angle), z = -Math.cos(angle)
    let rise = 0
    for(let d=3800;d<13500;d+=44) {
      const i = Math.round((d*x-west)/dx), k = Math.round((d*z-north)/dz)
      if(i>=0 && i<grid.width && k>=0 && k<grid.height)
        rise = Math.max(rise,altitude(i,k)/d)
    }
    data[j] = Math.min(255,Math.round(2040*rise/Math.hypot(1,rise)))
  }
  return data
}

let angles:Uint8Array<ArrayBuffer> | undefined
export function farReflection(track:Track) {
  const map = new T.DataTexture((angles ??= farProfile()).slice(),samples,1,T.RedFormat)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  const offset = new T.Vector2((track.lon-centre.lon)*45400,(centre.lat-track.lat)*111500)
  return {farProfile:{value:map}, farOffset:{value:offset}}
}

export function farCoast(track:Track, light:SkyLight, tile:T.Texture, key:T.Vector3) {
  const {position,normal,index} = cached ??= headland()
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',position)
  geometry.setAttribute('normal',normal)
  geometry.setIndex(index)
  const material = new T.ShaderMaterial({
    name:'Önundarfjörður | distant relief',
    uniforms:{...T.UniformsUtils.clone(T.UniformsLib.fog),stone:{value:tile},sun:{value:key}},
    defines:{[light.toUpperCase()]:1, HIGH_CLIFF:activeGraphics().shader === 'high'},
    depthWrite:false, toneMapped:false, fog:true,
    vertexShader: /* glsl */`
      varying vec3 n;
      varying vec3 p;
      varying vec3 line;
      void main() {
        n = normal;
        p = position;
        vec4 eye = modelViewMatrix * vec4(position,1.);
        line = eye.xyz;
        vec4 clip = projectionMatrix * eye;
        gl_Position = clip.xyww;
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 n;
      varying vec3 p;
      varying vec3 line;
      uniform sampler2D stone;
      uniform vec3 sun;
      uniform vec3 fogColor;
      ${aerialGLSL}
      void main(){
        float range = length(line);
        vec3 face = normalize(n);
        // Strata break under short, steep gullies. Vary the height of
        // the exposed edges along the face, especially below the brow.
        // Face the southwest scarp. Crossing the grain at two angles
        // breaks up the long repetitions visible down the valley.
        vec2 slopeUV = mat2(.806,-.592,.592,.806) * p.xz;
        vec4 slope = texture2D(stone,slopeUV / 2371.) - .5;
        vec2 rock = vec2(.78*p.x + .62*p.z - .25*p.y, p.y + .05*p.x);
        vec4 cut = texture2D(stone,(rock + slope.gr*253.)/vec2(573.,841.)) - .5;
        vec2 rubble = vec2(.54*p.x + .84*p.z + .13*p.y, p.y - .041*p.z);
        vec4 chips = texture2D(stone,(rubble + cut.gr*94. + slope.rg*176.)/vec2(291.,204.)) - .5;
        float wall = 1.-smoothstep(.68,.94,face.y);
        float cap = smoothstep(175.,455.,p.y + 466.*cut.r + 154.*slope.g);
        float crevice = smoothstep(.05,.38, .72*cut.g + .94*cut.r + .65*slope.r + .55*chips.g);
        float shelf = sin(.152*p.y + p.z*.015 + 14.2*slope.r + 7.8*cut.g + 3.2*chips.r);
        float ledge = (1.-smoothstep(.9,3.4,fwidth(p.y)*.152)) * shelf;
        float grass = clamp(.85-.76*cap-.59*wall-.91*crevice + .63*cut.g + .55*chips.r,0.,1.);
        float snow = smoothstep(485.,562.,p.y + 139.*chips.r + 163.*cut.g + 90.*crevice - 126.*wall);
        float lit = max(.0,dot(face,sun));
        float value = .76+.53*lit + 1.06*cut.r + .76*slope.r + .83*chips.r + .67*chips.g
                    + (.027+.09*cap)*ledge - .61*crevice;
        #ifdef HIGH_CLIFF
          // Across the fjord, individual stones occupy a fraction of a
          // pixel. Resolve the broken cap, its narrow lit lip and the
          // stone fans below. Both projections share the valley noise map.
          vec2 plane = vec2(.77*p.x + .64*p.z,p.y);
          vec2 folds = plane / vec2(376.,1146.);
          vec4 furrow = textureGrad(stone,folds + .092*slope.rg, dFdx(folds),dFdy(folds)) - .5;
          vec2 fanUV = plane / vec2(627.,411.);
          vec4 fan = textureGrad(stone,fanUV + .09*cut.gr, dFdx(fanUV),dFdy(fanUV)) - .5;
          float crag = smoothstep(.023,.26,1. - face.y + .18*cap + .19*furrow.r);
          float split = smoothstep(-.017,.237,.93*furrow.g - .49*furrow.r + .46*cut.r);
          float joint = p.y + .038*p.x + 85.*cut.r + 42.*furrow.r + 27.*fan.g;
          float seam = .023*(joint - 91.*smoothstep(165.,384.,joint) + 53.*smoothstep(405.,571.,joint));
          float fade = 1. - smoothstep(.21,.63,fwidth(seam));
          float capstone = smoothstep(.18,.82,.77*cap + .57*wall + .53*fan.r - .51*split);
          float lap = fract(seam);
          float brim = smoothstep(.14,.47,lap) - smoothstep(.51,.69,lap);
          float shadow = smoothstep(.49,.74,lap) - smoothstep(.75,.98,lap);
          float spur = smoothstep(-.043,.114,fan.r + .48*furrow.g - .22*cut.g);
          value += crag * (.81*fan.g + .72*fan.r + .42*furrow.g + .36*furrow.a - .29*split + .104);
          value += capstone * fade * (.24 + .71*spur) * (.25*brim - .37*shadow);
          value = clamp(value,.29,1.58);
          grass *= 1. - .68*capstone;
        #endif
        vec3 cliff = vec3(.348,.32,.322);
        vec3 moss = vec3(.457,.459,.278);
        vec3 tint = vec3(.91,.94,1.);
        float clarity = .95;
        #ifdef SUNSET
          tint = vec3(1.19,.81,.685);
          clarity = .79;
        #elif defined(RAIN)
          tint = vec3(.47,.61,.67);
          clarity = .31 * (1.-.8*smoothstep(178.,514.,p.y + slope.r*350.));
        #elif defined(AURORA)
          tint = vec3(.33,.44,.59);
          clarity = .68;
        #endif
        vec3 land = mix(mix(cliff,moss,grass)*value,vec3(.93),snow)*tint;
        float air = clarity * (1.-smoothstep(4100.,13250.,range));
        air *= .90 + .10*smoothstep(0.,185.,p.y);
        #if defined(HIGH_CLIFF) && defined(SUNSET)
          air = min(.91,air + .052 * crag);
          land += vec3(.079,.088,.139) * crag * split;
        #endif
        // The ridge is kilometres out: its haze leans toward the sun too.
        vec3 haze = aerialColour(fogColor,line * mat3(viewMatrix),1. - air);
        gl_FragColor=vec4(showerVeil(mix(haze,land,air),line * mat3(viewMatrix)),1.);
      }
    `,
  })
  const wall = new T.Mesh(geometry,material)
  wall.name = 'Sauðanes | Önundarfjörður'
  wall.position.set((centre.lon-track.lon)*45400,0,(track.lat-centre.lat)*111500)
  wall.frustumCulled = false
  wall.renderOrder = 10001
  return wall
}
