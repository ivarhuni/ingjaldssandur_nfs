import * as T from 'three'
import { activeGraphics } from './graphics'
import { onGravel } from './road-kind'
import { applyTreadDust } from './tread-dust'
import type { Track, VehicleModel } from './types'

// Use the recorded distance so retries, slow motion, finish replays and skipped
// frames agree. The grid is behind zero and the first few metres stay clean.
export function dustLoad(distance:number) {
  const gravel = Math.max(0,distance - 20)
  return gravel / (gravel + 1340)
}

const finishes = new Set([
  'Bodywork','Motorsport wrap','Lower trim','Clear-coated carbon','Coach enamel','Rolled guards',
])

// Project the same two scales of grit across the vinyl, bumper and trim.
// The first follows the tyre spray up and back. The other breaks up the
// edge of the film with mottling and small, isolated grains.
const deposit = (open: boolean) => /* glsl */ `
  #include <metalnessmap_fragment>
  ${open ? `float roadFilm = 0., roadWet = 0., roadPile = 0.;
  bool offRoad = max(dustVerge.x,dustVerge.y) > 0.;
  if (dustAmount > 0. || offRoad) {` : 'if (dustAmount > 0.) {'}
    vec3 point = dustPosition;
    vec2 axle = dustAxles.xy;
    float radius = dustAxles.z;
    float side = abs(point.x);
    float back = smoothstep(axle.y + .16, axle.y + .71, point.z);
    float width = side / dustAxles.w;
    float belt = smoothstep(.4,.92,width);
    vec2 offset = point.z - axle;
    // Fold each quadrant away from its corner. On the curved bumper
    // the long and transverse derivatives add instead of cancelling.
    float along = abs(point.z) - side + .17*point.x;
    vec4 fines = texture2D(dustGrain,vec2(along*.34,(point.y - point.z*.23)*2.07));
    vec4 grit = texture2D(dustGrain,vec2(along,point.y+.117*point.x+.073*point.z)*.96);
    float peak = (fines.a-.5)*.29 + (grit.a-.5)*.125 + (grit.b-.5)*.14;
    // The forward wheel throws a widening fan across the sill. The rear
    // wheels throw a denser band up the outer edges of the hatch.
    float y = point.y + peak;
    vec2 spray = smoothstep(.07,.36,offset) * (1.-smoothstep(.48,2.34,offset));
    float fan = max(spray.x,spray.y);
    float sill = 1.-smoothstep(.12,.42+.22*fan, y);
    // Trailing diagonal streaks climb the first door behind the wheel.
    float trail = abs(y-.24-.24*offset.x);
    float streak = (1.-smoothstep(.02,.18,trail))*spray.x*(.35+1.25*fines.a);
    float arch = 1.-smoothstep(radius+.02,radius+.21,length(vec2(min(abs(offset.x),abs(offset.y)),y-radius)));
    float edge = smoothstep(.11,.72,width);
    float tail = back * (1.-smoothstep(.17+.19*edge,.61+.22*edge,y));
    float film = max(tail, max(sill+.62*streak,arch*.62)*belt);
    // Only the five tractors have rear radii above 60 cm. Their raised
    // guards catch debris near the open ends of the arch.
    if (radius > .6) {
      float ends = smoothstep(.15,.83,abs(offset.y)/radius);
      film = 1.42 * belt * ends * (1.-smoothstep(1.54,2.12,y/radius));
      film += .47*(1.-smoothstep(.73,1.53,y/radius));
      film *= smoothstep(.06,.22,point.y);
    }
    float fleck = smoothstep(.64,.82,grit.r*.48 + grit.b*.41 + fines.a*.24);
    float density = .12 + .24*fines.a + .15*fines.b + .79*fleck;
    float coverage = min(.87,dustAmount * film * density * dustTone.a);
    // The heavier grains around the sill read darker than the powder on
    // the upper edge of the fan. Reuse the two existing noise samples.
    float grade = smoothstep(.18,.77,y/max(.75,radius)) - .46*fleck;
    diffuseColor.rgb = mix(diffuseColor.rgb,dustTone.rgb * (.56+.75*grit.b+.18*grade),coverage);
    roughnessFactor = mix(roughnessFactor,.81,coverage);
    metalnessFactor *= 1.-coverage;
    totalEmissiveRadiance *= 1.-coverage;

    ${open ? fieldFilm : ''}
  }
`

const fieldFilm = /* glsl */ `
    // Fresh earth from the verge sits on top of the older mineral haze.
    // Both axles use the same two filtered road samples as the haze.
    if (offRoad) {
      float load = mix(dustVerge.x,dustVerge.y,smoothstep(-.16,.16,point.x));
      load *= 1.9 - .9*load;
      roadWet = max(dustWeather,0.);
      float salt = max(-dustWeather,0.);
      float tuft = .63*fines.a + .37*grit.a;
      float clot = smoothstep(.47,.71,.69*grit.a+.31*grit.b);
      float chips = smoothstep(.555,.77,.50*grit.b+.29*fines.b+.21*grit.a);

      // Measure height in tyre radii so the spray follows both a saloon's
      // rolled lip and a tractor's raised guards. Two diverging jets rake
      // back from the front opening. The rear throw curls round the hatch.
      float h = point.y/radius;
      float cut = h + .96*(tuft-.5) + .24*(grit.b-.5);
      float rise = smoothstep(.24,1.75,offset.x);
      float sweep = abs(cut - .53 - 1.43*rise);
      float jet = 1.-smoothstep(.015,.24+.32*rise,sweep);
      float wake = 1.-smoothstep(.024,.23+.14*rise,abs(cut-.55-.69*rise));
      float fanTrail = (jet*(.19+.53*clot) + wake*.51) * spray.x;
      float hub = min(abs(offset.x),abs(offset.y))/radius;
      float lip = length(vec2(hub,cut-1.));
      float ridge = 1.-smoothstep(1.10,1.62,lip);
      float low = 1.-smoothstep(.62,1.47,cut);
      float flank = belt * max(low, max(.93*ridge,fanTrail));
      float cheek = smoothstep(.16,.82,width);
      float plume = 1.-smoothstep(.62+.67*cheek,1.32+1.05*cheek,cut);
      float rear = back * (.62+.44*cheek) * plume;
      float body = max(flank,rear);
      // Broken, higher flecks drift above the broad fans. Preserve the
      // roof and glass line even on a loaded pass down a steep bank.
      float fly = max(belt * max(ridge,spray.x), back * cheek);
      float fringe = (1.-smoothstep(1.37,2.85,cut)) * fly;
      float mask = body * (.54+.33*clot+.32*tuft)
                 + fringe * (.31*clot+.81*chips);
      mask *= 1.-smoothstep(2.17,2.76,h);
      if (radius > .6) mask *= belt * (.43+.57*smoothstep(.24,.87,abs(offset.y)/radius));
      #ifdef USE_MAP
        // The number panel and small wordmark are printed into the
        // side vinyl. Feather through both, on each row of the atlas.
        if (radius < .6) {
          vec2 ink = vec2(vMapUv.x,1.-vMapUv.y)*vec2(2048.,1024.);
          vec2 row = min(abs(ink.y-vec2(174.,316.)),abs(ink.y-vec2(558.,700.)));
          vec2 inset = max(abs(ink.x-vec2(606.,740.))/vec2(108.,181.),row/vec2(108.,19.));
          mask *= .21+.79*smoothstep(.78,1.46,min(inset.x,inset.y));
        }
      #endif
      roadFilm = min(.94,load*mask);
      // Coarse cool stones in a warm cut, water-darkened loam, or the
      // pale salt crust left after powder blows off the upper edge.
      vec3 earth = mix(vec3(.316,.195,.087),vec3(.074,.046,.024),roadWet);
      earth = mix(earth,vec3(.54,.664,.758),salt);
      vec3 mineral = mix(vec3(.123,.151,.166),vec3(.048,.057,.062),roadWet);
      earth = mix(earth,mineral,(1.-.67*salt)*(.51*clot+.39*chips));
      earth *= .63+.54*grit.b+.35*tuft+.16*chips;
      diffuseColor.rgb = mix(diffuseColor.rgb,earth,roadFilm);
      roughnessFactor = mix(roughnessFactor,.88-.51*roadWet+.06*salt,roadFilm);
      metalnessFactor *= 1.-roadFilm;
      totalEmissiveRadiance *= 1.-roadFilm;
      roadPile = roadFilm * (.00066+.0023*clot+.0017*chips);
    }
`

const mineralFilm = deposit(false)
const vergeFilm = deposit(true)

// Convert the local change in deposit height (metres) to a slope on the
// panel in view space. A minimum footprint limits relief at grazing angles
// and on close cameras. Larger footprints naturally lose the fine grains.
const relief = /* glsl */ `
  #include <normal_fragment_maps>
  if (offRoad) {
    vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
    vec3 s = cross(dy,normal), t = cross(normal,dx);
    float area = dot(dx,s);
    vec3 slope = dFdx(roadPile)*s + dFdy(roadPile)*t;
    if (roadFilm > 0.)
      normal = normalize(normal - sign(area)*slope/max(abs(area),.000021));
  }
`

const topcoat = /* glsl */ `
  #include <lights_physical_fragment>
  #ifdef USE_CLEARCOAT
    material.clearcoat *= 1.-roadFilm*(.96-.42*roadWet);
    material.clearcoatRoughness = mix(material.clearcoatRoughness,.63-.37*roadWet,roadFilm);
  #endif
`

export function fitRoadDust(car:VehicleModel,track:Track,grain:T.Texture,wet:boolean,winter=false) {
  if(!onGravel(track) && !(track.openSides && activeGraphics().shader==='high')) return
  const {front,rear,radius}=car.axles
  const amount=Object.assign(new T.Uniform(0),{verge:new T.Vector2()})
  // Dry snow catches on the sills with the grit. Leave the warm paint
  // visible through it, especially on the tall red tractor guards.
  // Match the powder coming off the tyres on mixed graphics settings.
  const snow=winter && !wet && activeGraphics().particles==='high'
  const uniforms={
    dustAmount:amount,
    dustVerge:{value:amount.verge},
    dustWeather:{value:snow ? -1 : wet ? 1 : 0},
    dustAxles:{value:new T.Vector4(front,rear,radius,car.lamps.halfWidth)},
    dustTone:{value:snow ? new T.Vector4(.54,.656,.764,.68)
      : wet ? new T.Vector4(.127,.098,.071,.98) : new T.Vector4(.299,.268,.213,1)},
    dustGrain:{value:grain},
  }
  const detailed=track.openSides && activeGraphics().shader==='high'
  applyTreadDust(car.root,amount,wet,snow,detailed ? amount.verge : undefined)
  for(const node of car.lamps.frame.children) {
    if(!(node instanceof T.Mesh)) continue
    const mat=node.material
    if(!(mat instanceof T.MeshStandardMaterial) || !finishes.has(mat.name)) continue
    const compile=mat.onBeforeCompile, key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>key+(detailed?'-dust-2':'-dust-1')
    mat.onBeforeCompile=(shader,renderer)=>{
      compile.call(mat,shader,renderer)
      Object.assign(shader.uniforms,uniforms)
      shader.vertexShader='varying vec3 dustPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        dustPosition=position;
      `)
      shader.fragmentShader=`
        varying vec3 dustPosition;
        uniform sampler2D dustGrain;
        uniform vec4 dustAxles, dustTone;
        uniform float dustAmount;
      `+shader.fragmentShader.replace('#include <metalnessmap_fragment>',detailed ? vergeFilm : mineralFilm)
      if(detailed) shader.fragmentShader=`
        #define ROAD_FILM
        uniform vec2 dustVerge;
        uniform float dustWeather;
      `+shader.fragmentShader
        .replace('#include <normal_fragment_maps>',relief)
        .replace('#include <lights_physical_fragment>',topcoat)
    }
  }
  return amount
}
