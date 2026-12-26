import * as T from 'three'
import { gardenDoor, grassEast, gardenEnd, mast } from './brekka-garden'
import { brekkaLawn, lawnSteps, pastureLight } from './brekka-lawn'
import { isDescent } from './descent'
import { parcels } from './farm-parcels'
import { terrainFor } from './terrain-height'
import { surfaceTexture } from './terrain-material'
import { above, lightPlots, plotName, plotOf } from './farm-footing'
import { hasFarmModel } from './farm-models'
import { turfTexture } from './turf'
import { activeGraphics } from './graphics'
import { corners, laySquare, sunOnSheet } from './ground-sheet'
import { followsYardLamp } from './lit-homes'
import { gravelTexture } from './road-gravel'
import type { SkyLight } from './sky'
import type { Steps } from './steps'
import type { Track } from './types'
import { hasYardGravel, sunnyYard, yardGravelGLSL, yardGravelUniforms } from './yard-gravel'

// Use the same local frames as the farm kit, including the offset of the
// working sheep house. The pale yard and narrow worn edge follow the overhead
// reference in docs/brekka-reference.md. Their exact outlines are artistic.
function parcel(track: Track, type: 'brekka'|'garage') {
  const [,lat,lon,bearing,w,d,,dx=0,dz=0] = parcels.find(([kind])=>kind===type)!
  const theta = (180-bearing)*Math.PI/180
  const c = Math.cos(theta), s = Math.sin(theta)
  const x0 = (lon-track.lon)*45400 + c*dx + s*dz
  const z0 = (track.lat-lat)*111500 - s*dx + c*dz
  return {
    w, d,
    world(u:number,v:number) {
      return [x0+c*u+s*v, z0-s*u+c*v]
    },
    local(x:number,z:number) {
      return [c*(x-x0)-s*(z-z0),s*(x-x0)+c*(z-z0)]
    },
  }
}

export const yardName='Brekka | yard gravel and footings'
const warmPool=.47

function yardPalette(light:SkyLight) {
  const turf=light==='day'?[.467,.538,.282]:light==='sunset'?[.396,.329,.193]:
    light==='rain'?[.249,.335,.222]:[.146,.205,.184]
  const stone=light==='day'?[.57,.53,.455]:light==='sunset'?[.49,.389,.327]:[.335,.337,.324]
  return {turf:new T.Vector3(...turf),stone:new T.Vector3(...stone),
    glow:light==='day'?0:light==='sunset'?.36:1}
}

// Myrkrið changes from a winter night to a spring morning in one visit.
// Keep the existing mesh and textures and change the yard with the sky.
export function brekkaYardLight(world:T.Object3D|null) {
  const yard=world?.getObjectByName(yardName)
  const bank=world?.getObjectByName('Brekka | short pasture')
  const plots:T.Object3D[]=[]
  world?.traverse(o=>{ if(o.name===plotName) plots.push(o) })
  let previous:SkyLight|undefined
  return (light:SkyLight)=>{
    if(light===previous)return
    previous=light
    if(yard instanceof T.Mesh && yard.material instanceof T.ShaderMaterial) {
      const {turf,stone,glow}=yardPalette(light)
      const uniforms=yard.material.uniforms
      uniforms.turf.value.copy(turf)
      uniforms.stone.value.copy(stone)
      uniforms.glow.value=glow
      if(uniforms.sunny) uniforms.sunny.value=sunnyYard(light)
    }
    if(bank instanceof T.InstancedMesh && bank.material instanceof T.MeshLambertMaterial)
      bank.material.color.setScalar(pastureLight(light))
    for(const plot of plots) lightPlots(plot,light)
  }
}

/** Drawn over a map of the grass, this takes as much of it away as the yard is worn. The colour stays. */
export function yardWear(yard:T.Mesh<T.BufferGeometry,T.ShaderMaterial>) {
  const {vertexShader,fragmentShader,uniforms,defines}=yard.material
  // The last one: the gravel of High (yard-gravel.ts) has pools of its own.
  const end=fragmentShader.lastIndexOf('float pool =')
  if(end<0) throw Error('The yard shader has changed')
  return new T.ShaderMaterial({name:'Meadow · worn yard',uniforms,defines:{...defines,YARD_GRAVEL:false},vertexShader,
    fragmentShader:fragmentShader.slice(0,end)+'gl_FragColor = vec4(0.,0.,0.,smoothstep(.10,.62,worn) + shadow); }',
    transparent:true,depthTest:false,depthWrite:false,toneMapped:false,blending:T.CustomBlending,
    blendSrc:T.ZeroFactor,blendDst:T.OneFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor})
}

/** The lawn ahead of the rest of the yard. */
export function* yardSteps(track:Track):Steps<void> {
  if (track.id === 'brekka' || isDescent(track)) yield* lawnSteps(terrainFor(track),parcel(track,'brekka'),parcel(track,'garage'))
}

export function brekkaYard(track:Track, light:SkyLight, grain?:T.Texture, stems?:T.Texture, flakes?:T.Texture): T.Group {
  const group = new T.Group()
  group.name = 'Brekka | home field'
  if (track.id !== 'brekka' && !isDescent(track)) return group
  const land = terrainFor(track)
  const detailed = activeGraphics().shader === 'high', stones = detailed && hasYardGravel()
  const home = parcel(track,'brekka'), barn = parcel(track,'garage')
  const points:number[] = [], coords:number[] = [], indices:number[] = []
  // On the terrain's own triangles (ground-sheet.ts).
  // Clip the whole patch before the circuit shoulder.
  const corner = corners((x,z) => {
    points.push(x,land.height(x,z),z)
    coords.push(...home.local(x,z),...barn.local(x,z))
  })
  for (let z=-60;z<6;z+=2) for (let x=-30;x<56;x+=2)
    if (land.nearbyRoad(x+1,z+1)>=track.width/2+4) laySquare(land.height,x,z,corner,indices)
  const pad = new T.BufferGeometry()
  pad.setAttribute('position',new T.Float32BufferAttribute(points,3))
  pad.setAttribute('yards',new T.Float32BufferAttribute(coords,4))
  pad.setIndex(indices)
  const palette=yardPalette(light)
  const ground = new T.Mesh(pad,new T.ShaderMaterial({
    defines:{ YARD_DETAIL:detailed, YARD_GRAVEL:stones, WET_YARD:detailed && light==='rain' }, lights:true,
    uniforms:{
      ...T.UniformsUtils.clone(T.UniformsLib.fog), ...sunOnSheet.uniforms(),
      grain:{value:grain ?? surfaceTexture()},
      stems:{value:stems ?? turfTexture()},
      ...(detailed && !stones && {chips:{value:flakes ?? gravelTexture()}}),
      ...(stones && yardGravelUniforms(light)),
      walls:{value:new T.Vector4(home.w/2,home.d/2,barn.w/2,barn.d/2)},
      // The bent neck sits 1.4 m from the pole, turned -.8 rad in the
      // farmhouse frame. Project onto exactly the same triangles as the lawn.
      mast:{value:new T.Vector2(...mast)},
      garden:{value:new T.Vector3(grassEast,gardenEnd,gardenDoor)},
      bulb:{value:new T.Vector2(13+1.4*Math.cos(-.8),3.9-1.4*Math.sin(-.8))},
      // The house and the long barn bring their own shade, fitted to their walls.
      fitted:{value:Number(['brekka','brekka-garage'].every(id=>plotOf(id) && hasFarmModel(id)))},
      // What the lamp gives the gravel under it. The snow asks for the light of the yard (glow) by itself, and keeps it.
      glow:{value:palette.glow}, pooled:{value:warmPool}, turf:{value:palette.turf}, stone:{value:palette.stone},
    },
    transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1,
    polygonOffsetUnits:-1, fog:true, toneMapped:false,
    vertexShader:/* glsl */`
      attribute vec4 yards;
      varying vec4 local;
      varying float range;
      ${stones ? 'varying vec2 spot;' : ''}
      ${sunOnSheet.vertexHead}
      #include <fog_pars_vertex>
      void main() {
        ${sunOnSheet.vertex}
        ${stones ? 'spot = position.xz;' : ''}
        local = yards;
        vec4 mvPosition = modelViewMatrix * vec4(position,1.);
        range = length(mvPosition.xyz);
        ${above}
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader:/* glsl */`
      varying vec4 local;
      varying float range;
      uniform sampler2D grain;
      uniform sampler2D stems;
      #if defined(YARD_DETAIL) && !defined(YARD_GRAVEL)
        uniform sampler2D chips;
      #endif
      uniform vec4 walls;
      uniform vec3 stone;
      uniform vec3 turf;
      uniform vec2 bulb;
      uniform vec2 mast;
      uniform vec3 garden;
      uniform float glow;
      uniform float pooled;
      uniform float fitted;
      ${sunOnSheet.fragmentHead}
      ${stones ? yardGravelGLSL : ''}
      #include <fog_pars_fragment>
      float rectangle(vec2 p,vec2 b) {
        return length(max(abs(p)-b,vec2(0.)));
      }
      void main() {
        vec2 h=local.xy, b=local.zw;
        vec4 stonework=texture2D(grain,h*.24);
        vec4 grass=texture2D(grain,h*.043);
        float rough = (grass.r-.5)*1.17 + (stonework.g-.44)*.47 + (stonework.a-.5)*.23;
        float foundation = min(rectangle(h,walls.xy),rectangle(b,walls.zw));
        // The joined low wings share a single footprint perpendicular to
        // the spine. Keep the wall contact dark all the way to the doors.
        foundation=min(foundation,rectangle(b-vec2(walls.z+12.25,-8.25),vec2(12.25,9.75)));
        float shadow = .66*(1.-smoothstep(.0,.58,foundation)) + .14*(1.-smoothstep(.33,1.34,foundation));
        float threshold = min(
          rectangle(h-vec2(-walls.x-.58,2.3),vec2(.68,.87)),
          rectangle(h-vec2( walls.x+.58,-1.5),vec2(.68,.87)));
        float stair=rectangle(h-vec2(0.,-walls.y-.85),vec2(3.33,.8));
        shadow=max(shadow,.61*(1.-smoothstep(.0,.53,stair)));
        shadow=max(shadow,.77*(1.-smoothstep(.01,.42,threshold)));
        float pole = min(length(h-mast),length(h-vec2(13.,3.9)));
        float alone=.73*(1.-smoothstep(.04,.53,pole));
        shadow=max(shadow,alone);

        // Work yard west of the tall wing. Let grass break through along
        // the low-traffic edges, especially around the south wall.
        float apron=rectangle(b+vec2(walls.z+4.6,-1.3),vec2(4.6,walls.w-1.3));
        // The seven sheep windows face local +Z. The two rows of doors
        // face +X across the short strip of trampled gravel at the gables.
        float gates=rectangle(b-vec2(walls.z+26.1,-8.25),vec2(1.65,9.75));
        float entry=rectangle(b-vec2(0.,walls.w+1.5),vec2(2.55,2.35));
        float worn = 1.-smoothstep(.11,3.4,min(apron,min(entry,gates)) + 3.7*rough);
        #ifdef YARD_DETAIL
          // The foreground bank hides the concrete foot of the long shed.
          // A little worn turf and broken shade run along the raised lip.
          float crest = 14.1-2.6*smoothstep(18.4,22.7,b.y);
          float ridge = length(vec2((b.x-crest)*.44,(b.y-22.)*.16));
          float tread = 1.-smoothstep(.24,1.15,ridge+.72*rough);
          shadow=max(shadow,.24*tread);
          alone=max(alone,.24*tread);
          worn=max(worn,.44*tread);
        #endif
        float front=rectangle(h-vec2(walls.x+3.2,-1.5),vec2(2.81,walls.y+.12));
        worn=max(worn,.86*(1.-smoothstep(.01,2.32,front+2.64*rough)));
        float cross=rectangle(h-vec2(10.5,.34),vec2(3.25,4.24));
        worn=max(worn,.76*(1.-smoothstep(.21,3.45,cross+3.71*rough)));
        float rim = 1.-smoothstep(.47,1.39,abs(rectangle(h,walls.xy)-1.41)+.86*rough);
        float turn = smoothstep(2.12,4.37,h.y)*(1.-smoothstep(5.,6.84,h.y));
        float stoop = 1.-smoothstep(.24,1.7,threshold+.78*rough);
        worn=max(worn,max(.8*rim*turn,.77*stoop));
        // Keep a grass border between the house and parking, with the
        // worn path leading directly from the blue-grey door to the wicket.
        float gardenEdge=max(max(h.x-garden.x,-walls.y-h.y),h.y-garden.y);
        float grassSide=smoothstep(walls.x-.24,walls.x+.26,h.x) *
          (1.-smoothstep(-.20,.57,gardenEdge+.68*rough));
        float path=1.-smoothstep(.46,.84,abs(h.y-garden.z)+.22*rough);
        worn=mix(worn,.88*path,grassSide);
        // The eaves keep the rain off a strip of gravel along the walls, and the drip line ends it.
        float dry=fitted*(1.-smoothstep(.34,.56,rectangle(h,walls.xy)+.22*rough));
        worn=max(worn,.82*dry);
        float gravel=.89+.33*(stonework.b-.5)+.53*(stonework.a-.5)+.64*(grass.g-.42);
        float dirt=.66+.3*smoothstep(.12,.83,worn)+.13*dry;
        vec3 col=stone * gravel * dirt, shade=underSun();
        #ifdef YARD_DETAIL
          // Two scales of the field's basalt, with the larger fragments
          // pushed out of the tractor ruts. The tread path is an estimate
          // in the barn's local metres, clear of the lawn and parking gate.
          float apronRun = b.y-walls.w;
          float lane = b.x+.044*pow(max(0.,apronRun-.8),2.)+.047*(grass.g-.43);
          float wheel = abs(abs(lane)-.88);
          float press = (1.-smoothstep(.10,.31,wheel)) *
                        smoothstep(-.15,.31,apronRun)*(1.-smoothstep(3.1,6.6,apronRun));
          // The daily round: along the barn to the tank and the silage, and a
          // turn round the lamp. The middle of a pair of ruts stays loose.
          float way = b.x+walls.z+5.1-1.1*sin(b.y*.11+.6)+.05*(grass.g-.43);
          float rut = abs(abs(way)-.87);
          float daily = (1.-smoothstep(.12,.36,rut+.12*rough))*smoothstep(-walls.w-1.,-walls.w+4.,b.y)*(1.-smoothstep(walls.w-1.,walls.w+5.,b.y));
          float turnRound = length(b-vec2(-walls.z-12.6,9.4))-7.1;
          float bend = abs(abs(turnRound)-.87);
          daily = max(daily,.72*(1.-smoothstep(.10,.33,bend+.14*rough))*smoothstep(-walls.z-15.,-walls.z-9.,b.x));
          float before = press;
          press = max(press,.9*daily);
          float along = before>daily ? apronRun*3.68+wheel*2.1 : b.y*3.68+rut*2.1;
          float print = abs(fract(along)-.5);
          float lip = (1.-smoothstep(.074,.22,print))*(1.-smoothstep(.013,.061,fwidth(apronRun)));
          #ifdef YARD_GRAVEL
            float high;
            vec3 pebbles = yardGravel(press,shade.r,high);
            vec4 rock = vec4(.5,.5,.477 + .4*(pebbles.g-.97),high);
            float pitch = 0., facets = 0.;
          #else
            vec2 stones = mat2(.87,.493,-.493,.87)*h + (grass.rg-.5)*.147;
            vec4 rock = texture2D(chips,stones*.156);
            vec4 fines = texture2D(chips,h*.389);
            float pitch = dot(rock.rg-.5,vec2(-.61,.44));
            float facets = 1.19*(rock.b-.477)+pitch+.59*(fines.b-.477);
          #endif
          vec3 ash = mix(stone,vec3(dot(stone,vec3(.25,.65,.10))),.49*rock.a);
          ash *= dirt*(.96+.22*(stonework.g-.44)+.23*(grass.g-.43)+.30*(stonework.a-.5));
          // Weeds stand between the ruts, where no wheel has been.
          float weeds = (1.-smoothstep(.10,.46,abs(way)+.5*rough))*smoothstep(-walls.w-1.,-walls.w+4.,b.y)*(1.-smoothstep(walls.w-3.,walls.w+3.,b.y));
          ash *= clamp(1.+facets*(1.-.69*press)-press*(.19+.20*lip),.46,1.58);
          #ifdef YARD_GRAVEL
            ash *= pebbles;
          #endif
          ash = mix(ash,turf*(.80+.5*(grass.g-.42)),.62*weeds*smoothstep(-.10,.22,stonework.g-.40));
          #ifdef WET_YARD
            float damp = smoothstep(.40,.74,grass.r + .42*press+.18*(stonework.g-.44));
            ash = mix(ash*(1.-.27*damp),vec3(.41,.502,.573),damp*damp*(1.-.86*rock.a)*.48);
          #endif
          float shown = (1.-smoothstep(34.,86.,range))*smoothstep(.09,.66,worn);
          #ifdef WINTER
            // Snow driven hard, with stones coming through in the wheel tracks
            // and a trodden path from the door. The season tints what follows.
            float trod = 1.-smoothstep(.28,.62,abs(h.y-garden.z+.35*sin(h.x*.6))+.3*rough);
            trod *= smoothstep(walls.x,walls.x+.5,h.x)*(1.-smoothstep(walls.x+17.,walls.x+19.,h.x));
            float bare = smoothstep(.30,.95,press*(.95+.25*lip)+.55*(rock.b-.477)+.35*rough);
            vec3 pack = stone*vec3(1.50,1.67,2.02)*(.97+.10*(stonework.g-.44)+.12*(grass.g-.43)+.07*pitch);
            pack *= 1.-.10*press-.13*trod*(.6+.8*stonework.a);
            pack = mix(pack,ash*vec3(.70,.70,.76),.82*bare);
            ash = pack/(vec3(1.18,1.39,1.59)*(1.21-.29*worn));
            col = ash;
          #endif
          col = mix(col,ash,shown);
        #endif
        float alpha=.87*worn;
        #ifdef YARD_GRAVEL
          alpha=.87*yardEdge(worn,high,range);
        #endif
        #ifndef WINTER
          // Uncut green under the taller stems on the bank. A subtle change
          // in the lay of the cut grass runs parallel to the west wall.
          float lawn = max(max(-h.x-14.,abs(h.y)-13.),h.x-4.);
          float meadow = max(grassSide,1.-smoothstep(-1.,4.8,lawn + 3.6*rough));
          float swale = .24*sin(.83*h.x-.63*h.y)+.26*cos(.91*h.y+.29*h.x);
          float cut = 1. - smoothstep(0.,5.,max(-h.x-8.,abs(h.y)-8.));
          float lay = cos(3.34*h.x+.19*h.y + .83*rough);
          vec2 tips = texture2D(stems,h*.56).rg;
          vec2 bent = texture2D(stems,mat2(.90,.44,-.44,.90)*h*.31).rg;
          float stemsLight = .84*(tips.r-.397)+.68*(bent.r-.397);
          vec3 leaf = turf * (.945+.18*rough+.19*(stonework.a-.5)
            + .31*(stonework.g-.44)+.043*lay*cut-.18*swale+stemsLight
            + vec3(.26,.13,-.18)*(tips.g+bent.g-.095));
          float cover = (.69+.14*grassSide) * meadow * (1.-alpha);
          col = (leaf*cover+col*alpha)/max(.001,alpha+cover);
          alpha += cover;
        #endif
        float pool = max(0.,1.-dot(h-bulb,h-bulb)/37.);
        col *= shade;
        float warmth = glow * pool * pool * pooled;
        float lit = warmth+alpha*(1.-warmth);
        col = mix(col*alpha,vec3(.82,.54,.245)*(.81+.2*gravel),warmth);
        shadow=mix(shadow,alone,fitted);
        float opacity=shadow+lit*(1.-shadow);
        col*=(1.-shadow)/max(opacity,.001);
        gl_FragColor=sRGBTransferEOTF(vec4(col,opacity*(1.-smoothstep(98.,240.,range))));
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  }))
  ground.name=yardName
  followsYardLamp(ground,'brekka',k=>{ground.material.uniforms.pooled.value=warmPool*k})
  ground.renderOrder=-2
  // Both passes disappear completely before their draw calls are culled.
  function addPatch(mesh:T.Mesh,bounds:T.Sphere,range:number) {
    const patch=new T.LOD()
    patch.position.copy(bounds.center)
    mesh.position.copy(patch.position).negate()
    patch.addLevel(mesh,0)
    patch.addLevel(new T.Object3D(),range + bounds.radius + 1)
    group.add(patch)
  }
  pad.computeBoundingSphere()
  addPatch(ground,pad.boundingSphere!,240)
  group.add(brekkaLawn(land,light,home,barn))
  return group
}
