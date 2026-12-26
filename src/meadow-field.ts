import { layAcross } from './meadow-lay'
import { front, gustGLSL } from './meadow-gusts'
import { bloom, species } from './meadow-herbs'

// What everything that grows in the meadow shares: the lots a plant draws from
// its place in the valley, the wind that crosses it, the cars that part and
// flatten it, and the shadow it stands in.

export const maxCars = 12

/** Tracks in the grass (meadow-tracks.ts): metres across the map, its texels, and squares a side. */
export const trodAcross = 128, trodTexels = 512, trodParts = 4

const f = (x: number) => x.toFixed(4)

export const fieldGLSL = /* glsl */`
  uniform float time, breeze;
  uniform vec2 origin;
  uniform vec3 sun, sunlight, petals;
  uniform sampler2D noiseMap;
  uniform sampler2D layMap;
  uniform vec4 cars[${maxCars}], bodies[${maxCars}];
  uniform int parked;
  uniform float trod;      // 0 while no wheel has left the road
  uniform highp sampler2D trodden;
  uniform vec2 owners[${trodParts * trodParts}];
  uniform float now;
  uniform float rolled;    // the same for the tracks of wheels, which count metres too
  uniform float silvering; // how far the great gust turns the field to silver (meadow-gusts.ts)
  uniform vec4 rotor;      // the wind of a helicopter: x, z, how hard, how far (rescue-wash.ts)
  uniform vec3 sightFrom;  // the lens of a race
  uniform vec4 sight;      // and its own car: x, z, how high its sills are, half its breadth. No breadth, no car
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
    uniform mat4 directionalShadowMatrix[NUM_DIR_LIGHT_SHADOWS];
    uniform highp sampler2DShadow directionalShadowMap[NUM_DIR_LIGHT_SHADOWS];
  #endif

  // Four lots from a place in the valley. Integers, so they never blur.
  uvec4 lots(vec2 cell, uint salt) {
    uvec4 v = uvec4(uint(int(cell.x)),uint(int(cell.y)),salt,salt*31u+7u) * 1664525u + 1013904223u;
    v.x += v.y*v.w; v.y += v.z*v.x; v.z += v.x*v.y; v.w += v.y*v.z;
    v ^= v >> 16u;
    v.x += v.y*v.w; v.y += v.z*v.x; v.z += v.x*v.y; v.w += v.y*v.z;
    return v;
  }
  vec4 chance(vec2 cell, uint salt) { return vec4(lots(cell,salt)) * (1./4294967296.); }

  // How the nearest tuft lies: its height as a tussock, which way it leans, its number.
  vec4 layAt(vec2 root) {
    vec4 lay = textureLod(layMap,root * ${f(1 / layAcross)},0.);
    return vec4(lay.r,(lay.gb*255.-128.)/127.,lay.a);
  }

  // The gusts that cross the painted hayfields, and smaller ones inside them. xy is the wind, z how hard it blows here.
  vec3 windAt(vec2 root, float phase) {
    vec2 base = root + origin, along = mat2(.921,-.39,.39,.921) * base;
    vec2 swell = textureLod(noiseMap,(along + vec2(time*6.1,0.))/vec2(74.,205.),1.).rg;
    float gust = smoothstep(.4,.72,swell.r + .27*(swell.g-.43));
    // The great gust, ragged at its front and long in dying down.
    float late = fract((along.x + time*${f(front.speed)} + 60.*(swell.g - .5)) * ${(1 / front.apart).toFixed(10)}) * ${f(front.apart)};
    float wall = smoothstep(0.,7.,late) * smoothstep(${f(front.deep)},14.,late);
    gust = max(gust,wall);
    float ripple = textureLod(noiseMap,(along + vec2(time*4.3,.7*time))/vec2(23.,41.),1.).r - .5;
    float blow = breeze * (.16 + .74*gust + .9*ripple*(1. - .7*wall) + .42*wall);
    float shiver = sin(time*(4.6 + 5.*phase) + 6.28*phase + root.x*1.7) * (.03 + .095*gust) * breeze;
    vec2 wash = vec2(0.);
    if (rotor.z > 0.) {
      vec2 fan = root - rotor.xy;
      float far = length(fan), down = rotor.z * (1. - smoothstep(rotor.w*.3,rotor.w,far));
      wash = fan/max(far,.6) * down * (1.2 + .4*sin(far*1.3 - time*19. + phase*2.5));
      gust = max(gust,.9*down);
    }
    return vec3(vec2(-.921,-.39) * blow + vec2(.39,-.921) * shiver + wash,gust + 1.2*wall*silvering);
  }

  ${gustGLSL}
  // How high something may stand here so that a driver still sees his own car: under the line from the lens to its sills.
  float underSight(vec2 root, float ground) {
    if (sight.w <= 0.) return 9.;
    vec2 line = sight.xy - sightFrom.xz, off = root - sightFrom.xz;
    float long2 = max(.01,dot(line,line)), way = dot(off,line) / long2;
    if (way < -.3 || way > 1.) return 9.;
    float aside = abs(off.x*line.y - off.y*line.x) * inversesqrt(long2);
    return max(.09,mix(sightFrom.y,sight.z,clamp(way,0.,1.)) - ground) + 1.3*max(0.,aside - sight.w*(.35 + .65*max(0.,way)));
  }

  // laid: how much of it lies at its length under the feet of a flock.
  struct Touch { vec2 push; float pressed, most, laid; };
  // Cars flatten what is below them, brush what is beside them and drag the air behind them. Their tracks stay for a while.
  // company has a bit for every car that may reach this square of the field. For most squares none can.
  Touch touched(vec2 root, float ground, float phase, float company) {
    Touch hit = Touch(vec2(0.),0.,9.,0.);
    if (trod > 0.) {
    vec2 cell = floor(root * ${f(trodParts / trodAcross)}), slot = cell - ${f(trodParts)} * floor(cell / ${f(trodParts)});
    if (owners[int(slot.x + slot.y * ${f(trodParts)})] == cell) {
      vec4 track = texelFetch(trodden,ivec2(floor(root * ${f(trodTexels / trodAcross)})) & ${trodTexels - 1},0);
      if (track.a > .6 && track.a < .75) {
        // Where a flock went every blade lies at its length along its way, the more of them have gone the flatter, and is up again within two minutes.
        hit.laid = (.4 + .6*clamp((track.a - .62)*16.7,0.,1.)) * (1. - smoothstep(5.,124.,now - track.r));
        hit.push = track.gb * 5.2 * hit.laid;
        hit.pressed = .45 * hit.laid;
      } else {
        // What only the belly brushed over is up again in five seconds, the wheel tracks stay.
        float down = track.a * (track.a > .75 ? 1. - smoothstep(9.,40.,rolled - track.r) : 1. - smoothstep(1.2,5.,rolled - track.r));
        hit.push = track.gb * 1.7 * down;
        hit.pressed = .84 * down;
      }
    }
    }
    if (stirred.x + stirred.y > 0.) hit.pressed = max(hit.pressed,stir(root,phase,hit.push));
    int guests = int(company);
    if (guests != 0) for (int i=0;i<parked;i++) {
      if ((guests >> i & 1) == 0) continue;
      vec4 car = cars[i], body = bodies[i];
      vec2 d = root - car.xy;
      float far2 = dot(d,d);
      if (far2 > 900. || abs(ground - body.w) > 1.8) continue;
      vec2 here = vec2(d.x*car.w + d.y*car.z,d.y*car.w - d.x*car.z);
      vec2 beyond = abs(here) - body.xy;
      float gap = max(beyond.x,beyond.y);
      float under = 1. - smoothstep(-.18,.10,gap);
      // Flat below it and a good foot round it, then no higher than lets one see its tyres on the ground from behind.
      hit.most = min(hit.most,.09 + .30*max(0.,gap - .4));
      float brush = (1. - smoothstep(0.,1.5,gap)) * (1. - under) * min(1.,.12 + body.z*.055);
      vec2 away = normalize(d + vec2(1e-3));
      hit.push = mix(hit.push + away*brush*1.25,away*1.5,under);
      hit.pressed = max(hit.pressed,under);
      float behind = here.y - body.y;
      if (behind > -2. && behind < 28. && body.z > 6.) {
        // The slipstream: drawn along behind the car, and whipped to both sides.
        float wake = min(1.,body.z*.022) * smoothstep(-2.,1.,behind) * exp(-max(0.,behind)*.11) * (1. - smoothstep(.8,4.8,abs(here.x) - body.x));
        vec2 travel = vec2(car.z,-car.w);
        float whip = sin(now*21. + 6.28*phase + behind*1.3 + here.x);
        hit.push += wake * (travel * (.75 + .55*whip) + vec2(travel.y,-travel.x) * sign(-here.x) * (.45 + .5*sin(now*17. + 9.*phase)));
      }
    }
    return hit;
  }

  float litAt(vec3 at) {
    float lit = 1.;
    #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
      vec4 thrown = directionalShadowMatrix[0] * vec4(at,1.);
      thrown.xyz /= thrown.w;
      vec2 rim = abs(thrown.xy-.5);
      if (max(rim.x,rim.y) < .5) {
        // A blade takes its light from one texel, even with linear PCF.
        vec2 texels = vec2(textureSize(directionalShadowMap[0],0));
        vec2 centre = (floor(thrown.xy * texels) + .5) / texels;
        lit = textureLod(directionalShadowMap[0],vec3(centre, thrown.z - .0006),0.);
        lit = mix(1.,lit,1. - smoothstep(.41,.5,max(rim.x,rim.y)));
      }
    #endif
    return lit;
  }
`

const linear = (v: number) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4
const hex = (c: number) => 'vec3(' + [c >> 16 & 255, c >> 8 & 255, c & 255].map(v => linear(v / 255).toFixed(4)).join() + ')'
/** The colour a species gives to a field, for the blades that carry it far from the lens. */
export const bloomGLSL = /* glsl */`
  const vec3 blooms[${species.length}] = vec3[](${species.map(s => hex(bloom[s])).join()});
`
