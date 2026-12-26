import * as T from 'three'
import type { SkyLight } from './sky'
import { RoadLights } from './road-reflections'
import { drain, type Steps } from './steps'
import type { valleyReflections } from './valley-reflections'

export type ValleySky = Pick<ReturnType<typeof valleyReflections>, 'sky' | 'ridge' | 'station'> & { lapRow?: T.Vector2 }

// One four-metre sheet, unrolled. The first 100 rows cover the corrugation.
// The remaining strip supplies plain zinc for the backs of posts and tags.
const width = 1024, height = 128
type Plate = { color:Uint8Array<ArrayBuffer>, normal:Uint8Array<ArrayBuffer> }
function* plate():Steps<Plate> {
  const color = new Uint8ClampedArray(width*height*4)
  const normal = new Uint8ClampedArray(color.length)
  const relief = new Float32Array(width*height)
  let state = 12423
  const random = () => (state = (Math.imul(state,1664525)+1013904223)>>>0)/4294967296
  const zinc = new Float32Array(256*32)
  for(let i=0; i<zinc.length; i++) zinc[i] = random()-.5
  const cell = (x:number,y:number) => zinc[(x&255)+(y&31)*256]
  for(let y=0; y<height; y++) {
    if(y%8===0) yield
    const line = random()**5
    const dirt = Math.max(0,1-y*.032)
    for(let x=0; x<width; x++) {
      const i = y*width+x
      const flake = cell(x>>2,y>>2) + cell((x+y)>>4,(y-x)>>5) + .38*cell(x>>1,y>>1)
      const grain = random()-.5
      let base = 212 + grain*20 + flake*13 + line*8
      let oxide = dirt*(23+12*flake+18*grain)
      let h = flake*.12 + grain*.38
      if(y<100) {
        // A short lap, two pairs of seam bolts and a darker coach bolt
        // in the trough of the W. The overlap is just beyond the upright.
        const seam = x-43
        if (seam>=-3 && seam<=6) {
          if (seam<0) base+=50
          else base-=118-18*seam
          h += seam<0?1.6:-.8
          oxide+=13*random()
        }
        if (x<42 || x>width-40) {
          const u = x>width-40 ? x-width : x
          const dx = Math.abs(u)-24
          const dy = Math.abs(y-50)-28
          const rr = Math.min(dx*dx+dy*dy, (u*u+(y-50)**2)*.57)
          if (rr < 61) {
            const r = Math.sqrt(rr)
            if (r<4.6) {
              base += 15 - r*2
              h = 3.1-.116*rr
            } else if (r<6) {
              base -= 48
              h = .5
            } else {
              base -= 68*(7.81-r)*.56
              oxide += 18
            }
          } else if (Math.abs(dx)<4 && dy>7 && y<50) oxide += random()*(23-dy)
        }
      }
      color[4*i]=base-.29*oxide
      color[4*i+1]=base-oxide
      color[4*i+2]=base-1.41*oxide
      color[4*i+3]=255
      relief[i] = h
    }
  }
  for(let y=0; y<height; y++) for(let x=0; x<width; x++) {
    if(x===0 && y%32===0) yield
    const i=y*width+x
    const nx=relief[y*width+((x-1)&1023)] - relief[y*width+((x+1)&1023)]
    const ny=relief[Math.max(0,y-1)*width+x] - relief[Math.min(height-1,y+1)*width+x]
    const f = 127/Math.sqrt(nx*nx+ny*ny+2.25)
    normal[4*i]=128+nx*f
    normal[4*i+1]=128+ny*f
    normal[4*i+2]=128+1.5*f
    normal[4*i+3]=255
  }
  return {color:new Uint8Array(color.buffer),normal:new Uint8Array(normal.buffer)}
}

let print: Plate | undefined
/** The sheet ahead of the first barrier, some rows at a time. */
export function* plateSteps():Steps<void> { print ??= yield* plate() }
function surface(pixels:Uint8Array<ArrayBuffer>) {
  const texture=new T.DataTexture(pixels,width,height)
  texture.wrapS=T.RepeatWrapping
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.anisotropy=4
  texture.needsUpdate=true
  return texture
}

export function galvanized(light:SkyLight, lights = new RoadLights(), sky?:ValleySky) {
  const tile=print??=drain(plate())
  const wet=light==='rain'
  const metal = new T.MeshStandardMaterial({
    vertexColors:true, side:T.DoubleSide, metalness:wet ? .64 : .49, roughness:wet ? .32 : .45,
    map:surface(tile.color), normalMap:surface(tile.normal),
    normalScale:new T.Vector2(.66,.66),
  })
  metal.envMapIntensity=sky ? .54 : .82
  metal.customProgramCacheKey=()=>sky?'barrier-valley':'barrier-tour'
  // The silver and orange reflectors travel with the panel. Light moves
  // across them in car space, including under braking and on a wet lap.
  metal.onBeforeCompile = shader => {
    if(sky) {
      shader.defines = {...shader.defines, BARRIER_SKY:1}
      shader.uniforms.paintedSky={value:sky.sky}
      shader.uniforms.ridgeAngles={value:sky.ridge}
      shader.uniforms.roadStation=sky.station
    }
    shader.uniforms.fronts={value:lights.front}
    shader.uniforms.rears={value:lights.rear}
    shader.uniforms.finish={value:new T.Vector2(light==='day' ? .22 : light==='sunset' ? .54 : 1, wet ? 1.46 : 1)}
    shader.vertexShader = 'attribute float reflector; varying float vReflector;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vReflector = reflector;')
    shader.fragmentShader = /* glsl */`
      #ifdef BARRIER_SKY
        uniform samplerCube paintedSky;
        uniform sampler2D ridgeAngles;
        uniform float roadStation;
      #endif
      uniform vec4 fronts[4];
      uniform vec4 rears[4];
      uniform vec2 finish;
      varying float vReflector;
    ` + shader.fragmentShader.replace('#include <opaque_fragment>', /* glsl */`
      vec3 world = cameraPosition - vViewPosition * mat3(viewMatrix);
      vec3 eyeNormal = normalize(normal * mat3(viewMatrix));
      float distanceFade = 1. - smoothstep(55.,90.,length(vViewPosition));
      #ifdef BARRIER_SKY
        // The same sky capture and ridge horizon as the player's bodywork.
        // The soft lobe broadens away from the wet crests.
        vec3 rayDir = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
        float ridge = texture2D(ridgeAngles,vec2(atan(rayDir.z,rayDir.x)*.15915494,roadStation)).r;
        float openSky = smoothstep(ridge-.09,ridge+.09,rayDir.y);
        vec3 cloud = textureCube(paintedSky,rayDir,2.55).rgb;
        float edge = 1.-clamp(dot(normalize(vViewPosition),normal),0.,1.);
        outgoingLight += mix(.022*cloud,cloud,openSky)*(.085+.25*edge*edge)*finish.y;
      #endif
      float retro = 0.;
      vec3 spill = vec3(0.);
      if (distanceFade > 0.) for (int i=0; i<4; i++) {
        vec4 tail = rears[i];
        vec3 offset = world-tail.xyz;
        if (tail.w==0. || dot(offset,offset)>2500.) continue;
        vec4 nose = fronts[i];
        vec3 axis = normalize(nose.xyz-tail.xyz);
        bool ahead = dot(offset,axis)>0.;
        vec3 ray = ahead ? world-nose.xyz : offset;
        float run = dot(ray,axis) * (ahead ? 1. : -1.);
        if (run < -.5) continue;
        float side = length((ray-axis*dot(ray,axis)).xz) - abs(ahead?nose.w:tail.w);
        float lateral = max(0.,side)/(1.5+max(0.,run)*.35);
        float beam = 1./(1.+lateral*lateral*lateral*lateral);
        float gain = beam * smoothstep(-.5,1.6,run)/(1.+dot(ray,ray)*(ahead?.004:.07));
        float facing = max(.12,-dot(eyeNormal,ray)/max(.2,length(ray)));
        if (ahead) {
          spill += vec3(.70,.88,1.) * gain * facing;
          retro += gain;
        } else {
          spill += vec3(1.,.047,.008) * gain * facing * (tail.w<0.?2.8:.72);
        }
      }
      outgoingLight += spill * distanceFade * finish.x * finish.y;
      if (vReflector>.5) {
        vec2 film = vMapUv * vec2(700.,320.);
        float detail = 1.-smoothstep(.4,1.3,max(fwidth(film.x),fwidth(film.y)));
        float facet = min(fract(film.x+film.y),fract(film.y-film.x));
        float glint = .84 + detail * (facet-.4)*.39;
        outgoingLight = vColor.rgb * glint * (1.24 + 3.8*retro*finish.x*distanceFade);
      }
      #include <opaque_fragment>
    `)
  }
  return metal
}
