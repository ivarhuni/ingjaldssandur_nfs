import * as T from 'three'
import { fillShare } from '../hdr'
import { surround, surroundImage } from '../surroundings'
import type { Daylight } from './daylight'
import { paneTable, throughGlass } from './panes'
import { digitStep } from './prints'
import { skinStack, tiles } from './skins'
import type { SunMap } from './sunlight'
import type { Pane } from './trim'

// How the trim of a cabin is lit and what it is made of. The sky comes in
// through the windows by the book of light (daylight.ts), each window as
// bright as what now stands before it. The sun comes in along its own ray,
// past the wheel and the arms (sunlight.ts), and from the parts it meets.
// Polished parts mirror the valley where their ray leaves through the glass.

export { maxPanes } from './panes'

export interface CabinLight {
  /** World to cabin. The sprung body carries the cabin. */
  frame:{value:T.Matrix4}
  panes:{value:T.Vector4[]}
  /** What glows after dark: 0 by day, 1 at night. */
  night:{value:number}
  /** The lit faces of the dash: where they are (w their strength) and their colour. */
  lamps:{value:T.Vector4[]}
  tints:{value:T.Color[]}
  /** The way to the sun: in the cabin, and in the world. */
  sun:{value:T.Vector3}
  sunward:{value:T.Vector3}
  /** How dusty the shelves of this machine are, 0..1. */
  dust:{value:number}
  /** A light that flares outside: a boost, a blast. */
  flare:{value:T.Color}
  /** The sheet with everything that is printed in here (prints.ts). */
  print:{value:T.Texture|null}
  /** The colour the printed faces glow in after dark. */
  ink:{value:T.Color}
  /** The lamps that mean something, each 0 dark .. 1 lit (signals.ts). */
  signs:{value:Float32Array}
  /** Rows of lights that fill up: their colour and how far, 0..1. */
  bars:{value:T.Vector4[]}
  /** What the counters show: one step is the next digit of the row. */
  reels:{value:T.Vector4}
}
export const signCount=20, barCount=3

export function cabinLight(panes:readonly Pane[], inside:T.Vector3):CabinLight {
  return { frame:{value:new T.Matrix4()}, panes:{value:paneTable(panes,inside)}, night:{value:0}, lamps:{value:[new T.Vector4(),new T.Vector4()]}, tints:{value:[new T.Color(),new T.Color()]},
    sun:{value:new T.Vector3(0,1,0)}, sunward:{value:new T.Vector3(0,1,0)}, dust:{value:.3}, flare:{value:new T.Color(0,0,0)},
    print:{value:null}, ink:{value:new T.Color(1,1,1)}, signs:{value:new Float32Array(signCount)}, bars:{value:Array.from({length:barCount},()=>new T.Vector4(1,1,1,0))}, reels:{value:new T.Vector4()} }
}

/**
 * Outdoors the lens cuts off everything closer than 32 cm, and a driver sits
 * closer than that to a door. Nothing of the world comes between the driver and
 * the cabin, so its parts take the front of the depth range to themselves:
 * from 6 cm to 3 m, still in their own order.
 */
export const foremost='gl_Position.z = -.408*gl_Position.w-.0355;'
export function inFront<M extends T.Material>(material:M):M {
  const compile=material.onBeforeCompile, key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-foremost'
  material.onBeforeCompile=(shader,renderer)=>{
    compile.call(material,shader,renderer)
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n'+foremost)
  }
  return material
}

const passed=/* glsl */`
  varying vec4 trimmed;      // rough, metal, own light, outdoors
  varying vec4 skinned;      // where on its cover, which cover, how deep
  varying vec3 cabinPoint;
  varying vec4 cabinDay;     // what the windows send, and how much of them it sees
  varying vec4 cabinEcho;    // what the sun lights elsewhere, and the shade of its corner
`

const lookUp=/* glsl */`
  attribute vec4 trim, skin; attribute vec2 place;
  uniform mat4 cabinFrame; uniform vec3 cabinSun, cabinSunward;
  uniform highp sampler2D cabinFour, cabinRest, cabinSwing, cabinTint;
  uniform samplerCube surround; uniform float surroundOn;
  uniform float cabinSigns[${signCount}]; uniform vec4 cabinReels;
  ${passed}
  // What a window looks out on, softly: the cube holds the picture as the display shows it.
  vec3 outside(vec3 way) {
    vec3 seen = max(textureLod(surround,way*mat3(cabinFrame),5.6).rgb,0.);
    return mix(pow(seen*.9478672986+.0521327014,vec3(2.4)),seen*.0773993808,vec3(lessThanEqual(seen,vec3(.04045))));
  }
  void daylight(vec3 n) {
    vec4 four; float top; vec4 swing = vec4(0.); vec3 tint = vec3(1.);
    if (place.x > -.5) {
      ivec2 line = ivec2(mod(place.x+.25,${1024}.),floor((place.x+.25)/${1024}.));
      four = texelFetch(cabinFour,line,0); top = texelFetch(cabinRest,line,0).x; swing = texelFetch(cabinSwing,line,0);
      tint = texelFetch(cabinTint,line,0).rgb; tint /= max(dot(tint,vec3(.3333)),1e-5);
    } else {
      // An arm that moves about takes a fair guess, a thing on the dash stands right behind the windscreen.
      four = (place.x < -1.5 ? vec4(.74,.30,.26,.12) : vec4(.40,.22,.18,.10))*max(vec4(-n.z,-n.x,n.x,n.z)*.55+.45,0.); top = 0.;
    }
    cabinDay = vec4(0.,0.,0.,four.x+four.y+four.z+four.w+top);
    if (surroundOn > .5) {
      // A face that looks up sees the sky of a window, one that looks down its road.
      vec3 lean = n*.75+vec3(0.,.16,0.);
      cabinDay.rgb = four.x*outside(vec3(0.,0.,-1.)+lean)+four.y*outside(vec3(-1.,0.,0.)+lean)+four.z*outside(vec3(1.,0.,0.)+lean)+four.w*outside(vec3(0.,0.,1.)+lean)+top*outside(vec3(0.,1.,0.)+lean*.6);
    }
    cabinEcho = vec4(tint*max(0.,swing.x+dot(swing.yzw,cabinSun)),place.y);
  }
`

const sight=/* glsl */`
  ${passed}
  uniform mat4 cabinFrame, cabinSunMap;
  uniform float cabinNight, cabinDust;
  uniform vec3 cabinFlare, cabinInk;
  uniform vec4 cabinLamps[2];
  uniform vec3 cabinTints[2];
  uniform highp sampler2DArray cabinSkins;
  uniform sampler2D cabinPrint;
  uniform vec4 cabinBars[${barCount}];
  uniform highp sampler2DShadow cabinShade;
  float cabinSeen = 1.;
  ${throughGlass}
  ${surroundImage}
  vec3 toCabin(vec3 seen) { return mat3(cabinFrame)*inverseTransformDirection(seen,viewMatrix); }
  // The wheel, the arms and the pillars stand between a point and the sun.
  float pastParts(vec3 from, vec3 facing) {
    vec3 at = (cabinSunMap*vec4(from+facing*.0026,1.)).xyz;
    if (min(min(at.x,at.y),min(1.-at.x,1.-at.y)) < .004) return 1.;
    at.z -= .0011;
    float s = 1.25/${1536}., sum = texture(cabinShade,at)*4.;
    sum += (texture(cabinShade,at+vec3(s,0.,0.))+texture(cabinShade,at-vec3(s,0.,0.))+texture(cabinShade,at+vec3(0.,s,0.))+texture(cabinShade,at-vec3(0.,s,0.)))*2.;
    sum += texture(cabinShade,at+vec3(s,s,0.))+texture(cabinShade,at+vec3(s,-s,0.))+texture(cabinShade,at+vec3(-s,s,0.))+texture(cabinShade,at+vec3(-s,-s,0.));
    return sum*.0625;
  }
  const float cabinTiles[8] = float[8](${tiles.map(t=>(1/t).toFixed(3)).join(',')});
  vec4 cabinCover = vec4(.5,.5,.5,.5);
  // The cut of the cover, laid along the part it is stretched over.
  vec3 covered(vec3 n) {
    int kind = int(skinned.z+.5);
    if (kind > 7) return n;
    vec2 uv = skinned.xy*cabinTiles[kind];
    cabinCover = texture(cabinSkins,vec3(uv,float(kind)));
    if (skinned.w < .01) return n;
    vec2 cut = (cabinCover.xy*2.-1.)*skinned.w;
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), side = cross(dy,n), over = cross(n,dx);
    vec2 ux = dFdx(uv), uy = dFdy(uv);
    vec3 t = side*ux.x+over*uy.x, b = side*ux.y+over*uy.y;
    float scale = inversesqrt(max(max(dot(t,t),dot(b,b)),1e-12));
    return normalize(n+(t*cut.x+b*cut.y)*scale);
  }
`

const direct='getDirectionalLightInfo( directionalLight, directLight );'
const shadowed='worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 )'

function gather(source:string) {
  const lights=T.ShaderChunk.lights_fragment_begin, screen='reflectedLight );'
  if (lights.split(direct).length!==2 || !lights.includes(screen)) throw Error('Unexpected Three chunk: lights_fragment_begin')
  return source
    // Everybody else's lamps (lamp-field.ts) hardly find their way in.
    .replace('#include <lights_fragment_begin>',()=>'#define LAMP_OPEN mix(.035,1.,step(.5,trimmed.w))\n'+lights.replace(direct,direct+`
        #if UNROLLED_LOOP_INDEX == 0
        if (trimmed.w < .5) {
          vec3 way = toCabin(directLight.direction);
          float open = dot(geometryNormal,directLight.direction) > 0. ? throughGlass(cabinPoint,way,.0055) : 0.;
          if (open > 0.) open *= pastParts(cabinPoint,toCabin(geometryNormal));
          directLight.color *= open;
        }
        #else
          // The second lamp is there to round off bodies outdoors.
          directLight.color *= trimmed.w;
        #endif`))
    .replace('#include <lights_fragment_maps>',()=>`#include <lights_fragment_maps>
      {
        float shade = cabinEcho.a;
        if (trimmed.w > .5) { irradiance *= shade; iblIrradiance *= shade; }
        else {
          vec3 sky = vec3(0.), ground = vec3(0.), key = vec3(0.);
          #if NUM_HEMI_LIGHTS > 0
            sky = hemisphereLights[0].skyColor; ground = hemisphereLights[0].groundColor;
          #endif
          #if NUM_DIR_LIGHTS > 0
            key = directionalLights[0].color;
            #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
              // The same cloud, gate or cliff that takes the sun takes its echo.
              key *= receiveShadow ? getShadow(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowIntensity,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,vDirectionalShadowCoord[0]) : 1.;
            #endif
          #endif
          vec3 facing = toCabin(geometryNormal);
          vec3 day = surroundOn > .5 ? cabinDay.rgb*PI/toneMappingExposure : mix(ground,sky,.5+.5*facing.y)*cabinDay.a;
          // Light that has been round the cabin more than once.
          vec3 stay = (sky*.55+ground*.45)*vec3(1.04,1.,.95)*(.115+.15*min(1.,cabinDay.a*1.6))+cabinFlare*(.2+cabinDay.a);
          // An eye that sits inside opens up for the inside.
          // It also stops seeing how blue the sky is: white stays white in here.
          day = mix(day,vec3(dot(day,vec3(.2126,.7152,.0722)))*vec3(1.03,1.,.96),.45);
          // The curve of the large picture takes more from the dark end than that of the small settings.
          irradiance = (day*(.35+.65*shade)*4.7+cabinEcho.rgb*key*4.4+stay*3.9)*shade*(surroundOn > .5 ? 1.45 : 1.);
          iblIrradiance = vec3(0.);
          // After dark the instruments light the wheel, the hands and the brow.
          if (cabinNight > 0.) for (int i = 0; i < 2; i++) {
            vec3 ray = cabinLamps[i].xyz-cabinPoint; float far = dot(ray,ray); ray /= sqrt(far);
            irradiance += cabinTints[i]*cabinLamps[i].w*cabinNight*max(0.,dot(facing,ray))*max(0.,-ray.z*.92+ray.y*-.2)/(.018+far)*shade;
          }
          vec3 back = reflect(-geometryViewDir,geometryNormal), way = toCabin(back);
          float open = throughGlass(cabinPoint,way,.008+.42*material.roughness*material.roughness+.05*material.roughness);
          vec3 seen = radiance;
          if (surroundOn > .5 && open > 0.) seen = surroundLight(cameraPosition-vViewPosition*mat3(viewMatrix),inverseTransformDirection(back,viewMatrix),1.+material.roughness*6.);
          radiance = mix(irradiance*.055,seen,open)*mix(1.,shade,.75);
        }
      }`)
    // Cloth and hide are fringed with fibres that catch the light from the side.
    .replace('#include <aomap_fragment>',()=>`#include <aomap_fragment>
      if (trimmed.w < .5) {
        float edge = 1.-saturate(dot(geometryNormal,geometryViewDir)); int kind = int(skinned.z+.5);
        float fringe = kind == 3 || kind == 7 ? .55 : kind == 4 ? .30 : kind == 1 ? .06 : 0.;
        reflectedLight.indirectDiffuse += irradiance*RECIPROCAL_PI*diffuseColor.rgb*fringe*edge*edge*edge*2.2;
      }`)
    // Each part already knows how much daylight reaches it. The shade that the
    // whole picture gets afterwards would take it away a second time.
    .replace(fillShare,()=>fillShare+'\ngl_FragColor.a = mix(gl_FragColor.a,1.,.80*(1.-trimmed.w));\n')
    // Eyes get used to a cabin: its dark plastics keep most of what the toe of
    // the world's curve would take from them (hdr.ts).
    .replace('#include <tonemapping_fragment>',()=>`
      vec3 asOutside = toneMapping(gl_FragColor.rgb);
      gl_FragColor.rgb = mix(gl_FragColor.rgb*toneMappingExposure,asOutside,max(trimmed.w,.40));`)
}

/** The one program every interior shares. */
export function trimMaterial(light:CabinLight, day:Daylight, sun:SunMap) {
  const m=new T.MeshStandardMaterial({ name:'Cockpit trim', vertexColors:true, roughness:1, metalness:1, envMapIntensity:1 })
  m.userData.castShadow=false
  m.customProgramCacheKey=()=>'cockpit-trim-6'
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,surround,{ cabinFrame:light.frame, cabinPanes:light.panes, cabinNight:light.night, cabinLamps:light.lamps, cabinTints:light.tints, cabinSun:light.sun, cabinSunward:light.sunward, cabinDust:light.dust, cabinFlare:light.flare, cabinPrint:light.print, cabinInk:light.ink, cabinSigns:light.signs, cabinBars:light.bars, cabinReels:light.reels,
      cabinFour:day.pages.four, cabinRest:day.pages.rest, cabinSwing:day.pages.swing, cabinTint:day.pages.tint, cabinShade:sun.map, cabinSunMap:sun.frame, cabinSkins:{value:skinStack()} })
    const casting=T.ShaderChunk.shadowmap_vertex
    if (!casting.includes(shadowed)) throw Error('Unexpected Three chunk: shadowmap_vertex')
    shader.vertexShader=lookUp+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
      trimmed = trim; skinned = skin;
      // A lamp takes the light its sign gives it. A digit lies as far along the row as its counter says.
      if (trim.z > 9. && trim.z < 90.) trimmed.z = cabinSigns[int(trim.z-9.5)]*1.5+1e-4;
      if (skin.z > 8.5) { skinned.x += cabinReels[int(skin.z-8.5)]*${digitStep.toFixed(8)}; skinned.z = 8.; }
      mat4 into = cabinFrame*modelMatrix;
      cabinPoint = (into*vec4(position,1.)).xyz;
      daylight(normalize(mat3(into)*normal));`)
      .replace('#include <project_vertex>','#include <project_vertex>\n'+foremost)
      // The body of the car itself is no shade: its windows are known better
      // than the map of the valley can tell. Whatever stands above it is.
      .replace('#include <shadowmap_vertex>',()=>casting.replace(shadowed,'worldPosition + vec4(mix(cabinSunward*2.7,shadowWorldNormal*directionalLightShadows[ i ].shadowNormalBias,trim.w),0.)'))
    shader.fragmentShader=gather(shader.fragmentShader)
      .replace('#include <common>',()=>'#include <common>\n'+sight)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nnormal = covered(normal);')
      .replace('#include <roughnessmap_fragment>','float roughnessFactor = trimmed.x;')
      .replace('#include <metalnessmap_fragment>','float metalnessFactor = trimmed.y;')
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        vec2 inkX = dFdx(skinned.xy), inkY = dFdy(skinned.xy);
        if (skinned.z > 7.5) {
          vec4 ink = textureGrad(cabinPrint,skinned.xy,inkX,inkY);
          diffuseColor.rgb *= ink.rgb;
          // Printed faces are lit from behind after dark.
          totalEmissiveRadiance += ink.rgb*skinned.w*(.30+.62*cabinNight)*mix(vec3(1.),cabinInk,cabinNight);
          if (trimmed.z > 0. && trimmed.z < 9.) { totalEmissiveRadiance += ink.rgb*trimmed.z; diffuseColor.rgb *= .16; }
        } else if (skinned.w > .01) {
          int kind = int(skinned.z+.5);
          float deep = min(1.,skinned.w), worn = cabinCover.a-.5;
          // Threads differ in colour, hides in gloss. Deep in a pore there is no light.
          diffuseColor.rgb *= 1.+worn*deep*(kind == 3 || kind == 7 ? .75 : kind == 4 ? .22 : kind == 5 ? .16 : .06);
          diffuseColor.rgb *= mix(1.,.50+.72*cabinCover.b,deep*(kind == 0 || kind == 5 || kind == 6 ? 0. : .85));
          roughnessFactor = clamp(roughnessFactor+worn*deep*(kind == 0 ? .16 : kind == 5 ? .20 : kind == 6 ? .26 : .22),.03,1.);
        }
        // Dust settles on what faces up, most of all along the edges and in corners.
        if (trimmed.w < .5 && trimmed.z == 0.) {
          float up = smoothstep(.45,.95,toCabin(normalize(vNormal)).y), film = texture(cabinSkins,vec3(cabinPoint.xz*1.9,0.)).a, spot = texture(cabinSkins,vec3(cabinPoint.zx*6.3,0.)).a;
          float dust = up*cabinDust*(.30+.9*film*spot+1.1*(1.-cabinEcho.a));
          diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.30,.265,.22),min(.85,dust*.42));
          roughnessFactor = mix(roughnessFactor,.95,min(.9,dust*.9));
        }
        // Below zero a strip only wakes after dark.
        float own = trimmed.z < 0. ? -trimmed.z*cabinNight : skinned.z > 7.5 ? 0. : trimmed.z;
        if (trimmed.z > 99.) {
          // A row of lights: those below the mark are lit, the last one in part.
          int row = clamp(int(trimmed.z*.01+.002)-1,0,${barCount-1}); float at = trimmed.z-100.*float(row+1);
          vec4 bar = cabinBars[row]; float lit = smoothstep(at-.015,at+.03,bar.a*1.045-.01);
          // The rev band runs from green over yellow to red.
          vec3 hue = row > 0 ? bar.rgb : bar.r*(at < .55 ? vec3(.06,.85,.20) : at < .80 ? vec3(1.,.62,.03) : vec3(1.,.05,.03));
          totalEmissiveRadiance += hue*lit*1.7; diffuseColor.rgb = mix(diffuseColor.rgb+hue*.035,vec3(.02),lit); own = 0.;
        }
        totalEmissiveRadiance += diffuseColor.rgb*own;
        diffuseColor.rgb *= 1.-min(1.,own);`)
  }
  return m
}
