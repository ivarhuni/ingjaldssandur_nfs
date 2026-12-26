import { driveAtGLSL } from '../descent-drives'

// The valley's other roads as a race on one of them sees them: 624, the lane to Ástún, the old airstrip, and on the
// pass the drives to the farms. src/airfield-fields.ts draws the first two into the picture this reads.
export const landRoads = /* glsl */`
  uniform sampler2D farms;
  uniform vec4 strip;
  uniform vec2 dimensions;
  #ifdef DESCENT
    ${driveAtGLSL}
  #endif
  // x how much of it is gravel, y how rolled a wheel path is, z the grass that stands on the crown.
  vec3 valleyRoads(vec2 at, vec2 dx, vec2 dy, float frayed, float growth) {
    vec2 north = vec2(strip.w,-strip.z), rel = at - strip.xy;
    float along = dot(rel, north), lateral = dot(rel, strip.zw), pixel = max(length(dx), length(dy));
    vec3 road = vec3(0.);
    if (abs(lateral) < 256. && along > -256. && along < 1280.) {
      vec2 size = vec2(512.,1536.), st = (vec2(lateral,along) + 256.) / size;
      float worn = textureGrad(farms, st, vec2(dot(dx,strip.zw),dot(dx,north)) / size, vec2(dot(dy,strip.zw),dot(dy,north)) / size).r;
      float ends = (1. - smoothstep(180.,256.,abs(lateral))) * smoothstep(-256.,-139.,along) * (1. - smoothstep(1032.,1280.,along));
      float d = (1. - worn) * 5.;
      road = vec3((1. - smoothstep(2.3,3.3,d + .8 * frayed)) * ends, exp(-6. * (d - 1.) * (d - 1.)) * (1. - smoothstep(.5,1.4,pixel)), (1. - smoothstep(.2,.6,d)) * (1. - smoothstep(.4,1.2,pixel)) * growth);
      // The strip: graded gravel, wider at its south end, grass creeping in from the sides and over the far half.
      if (abs(lateral) < 30. && along > -10. && along < dimensions.x + 10.) {
        float flare = 6. * (1. - smoothstep(lateral < 0. ? 30. : 20.,36.,along));
        float edge = max(max(-along,along - dimensions.x),abs(lateral) - dimensions.y * .5 - flare);
        float off = abs(lateral + .8 * sin(along * .011) + .5 * frayed), far = smoothstep(190.,490.,along) * (1. - smoothstep(565.,678.,along));
        // Everything that lands and rolls keeps to the middle: two pale wheel tracks in a worn band, and grass coming in where nobody drives.
        float grown = smoothstep(4.,11.,off + 9. * (growth - .5)) * mix(.45,.85,far);
        float bare = 1. - smoothstep(-.7,.7,edge + 1.7 * frayed);
        float wheels = max(exp(-3.2 * (off - 1.25) * (off - 1.25)), .42 * (1. - smoothstep(2.2,6.,off + 2.4 * frayed))) * (1. - smoothstep(1.2,3.,pixel) * .5);
        road = mix(road, vec3(bare, wheels, max(grown, .30 * growth * (1. - smoothstep(.1,.55,off))) * bare), step(road.x, bare));
      }
    }
    #ifdef DESCENT
      vec2 lane = driveAt(at);
      float off = 1. - smoothstep(lane.y - .1,lane.y + .7,lane.x + .7 * frayed);
      if (off > road.x) road = vec3(off * (1. - smoothstep(3.,9.,pixel)), exp(-9. * (lane.x - .79) * (lane.x - .79)) * (1. - smoothstep(.3,.9,pixel)), (1. - smoothstep(.1,.45,lane.x)) * (1. - smoothstep(.37,1.1,pixel)));
    #endif
    return road;
  }
`
