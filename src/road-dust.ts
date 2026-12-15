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
const deposit = /* glsl */ `
  #include <metalnessmap_fragment>
  if (dustAmount > 0.) {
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
  }
`

export function fitRoadDust(car:VehicleModel,track:Track,grain:T.Texture,wet:boolean,winter=false) {
  if(!onGravel(track)) return
  const {front,rear,radius}=car.axles
  const amount=new T.Uniform(0)
  // Dry snow catches on the sills with the grit. Leave the warm paint
  // visible through it, especially on the tall red tractor guards.
  // Match the powder coming off the tyres on mixed graphics settings.
  const snow=winter && !wet && activeGraphics().particles==='high'
  const uniforms={
    dustAmount:amount,
    dustAxles:{value:new T.Vector4(front,rear,radius,car.lamps.halfWidth)},
    dustTone:{value:snow ? new T.Vector4(.54,.656,.764,.68)
      : wet ? new T.Vector4(.127,.098,.071,.98) : new T.Vector4(.299,.268,.213,1)},
    dustGrain:{value:grain},
  }
  applyTreadDust(car.root,amount,wet,snow)
  for(const node of car.lamps.frame.children) {
    if(!(node instanceof T.Mesh)) continue
    const mat=node.material
    if(!(mat instanceof T.MeshStandardMaterial) || !finishes.has(mat.name)) continue
    const compile=mat.onBeforeCompile, key=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>key+'-dust-1'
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
      `+shader.fragmentShader.replace('#include <metalnessmap_fragment>',deposit)
    }
  }
  return amount
}
