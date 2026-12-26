import type { SkyLight } from './sky'

// The edge of a road that a plough has kept open. The land's snow ends in tongues
// that reach ten to forty centimetres into the road and draw back again, with lumps
// lying loose in front of them. One line for near and far, fixed to the road: what
// is finer than a point of the picture melts into the tone around it, and the long
// waves of it stay to the horizon.

/** Ground: how far into the snow this place is, in metres, and how much of it is white. After the gravel and before the chalk (season.ts). */
export const laidSnow = /* glsl */ `
  #if defined(DESCENT) && defined(UNSEALED) && !defined(RAIN)
    #define SNOW_EDGE
    float side = x < 0. ? 1. : 2.7;
    float lies = edge - .34 + .15 * sin(.163 * y + 2.1 * side) + .09 * sin(.447 * y + 4. * side + 1.7 * sin(.071 * y))
      + .75 * (water.a - .5) + .75 * (chip.a - .5) + .42 * (grit.a - .5) + .10 * (grit.b - .5);
    float ragged = .03 + px + .35 * min(py,1.);
    float snowEdge = smoothstep(-ragged,ragged,lies);
    // Lumps off the blade: fewer and fewer towards the wheels.
    float lumps = .60 * grit.a + .34 * chip.a + .12 * (grit.b - .5) - .69 + .16 * smoothstep(-1.3,0.,lies);
    float loose_ = .05 + px + min(py,.5);
    lumps = .86 * smoothstep(-.3 * loose_,loose_,lumps) * smoothstep(-1.4,-.7,lies);
    // They and the edge stand a few centimetres proud, and the road beside them is in their shade.
    diffuseColor.rgb *= 1. - .34 * smoothstep(-.17,-.01,lies) * (1. - smoothstep(.04,.2,px));
    snowEdge = max(snowEdge,lumps);
    // Pushed snow is never one tone: crumbs, clods and hollows of a metre.
    vec3 fallen = vec3(.80,.8225,.8525) * (1. + .34 * (grain - .5) + .20 * (chip.a - .5) + .20 * (grit.a - .5) + .16 * (tar.a - .5));
    diffuseColor.rgb = mix(diffuseColor.rgb,fallen,snowEdge);
    verge = max(verge,snowEdge);
    dirt = max(dirt,snowEdge);
    shine *= 1. - snowEdge;
    #if defined(GRAVEL_RELIEF) || defined(MEDIUM_GRAVEL)
      snowCover = max(snowCover,snowEdge);
    #endif
  #endif
`

/** The shoulder falls away as the land behind it does, and the lip of the snow looks at the road. Before the sheen. */
export const raisedSnow = /* glsl */ `
  #ifdef SNOW_EDGE
    // How much of the sun comes through what stands in its way: the look into the shadow map that the road takes anyway (shadow-edge.ts).
    float sunReaches = 1.;
    #define ROAD_SUN sunReaches =
    // Which way is out: the slope of a straight line over a flat place, so no picture and no step of one comes into it.
    vec2 toEast = dFdx(ground), toSouth = dFdy(ground), across = vec2(dFdx(x),dFdy(x));
    vec2 away = vec2(across.x * toSouth.y - across.y * toEast.y,across.y * toEast.x - across.x * toSouth.x)
      * sign(toEast.x * toSouth.y - toEast.y * toSouth.x) * sign(x);
    away /= max(1e-9,length(away));
    vec3 snowUp = vec3(0.,1.,0.), snowFace = snowUp;
    if (snowEdge > 0.) {
      vec3 bed = vNormal * mat3(viewMatrix), beside = vec3(away.x,0.,away.y);
      snowUp = normalize(normalize(bed - beside * dot(bed,beside)) + beside * .30 * smoothstep(.3,1.6,edge));
      float t = clamp((lies + .06) / .34,0.,1.);
      snowFace = normalize(snowUp - beside * 1.25 * t * (1. - t) * (1. - smoothstep(.02,.09,max(px,py))));
      normal = normalize(mix(normal,mat3(viewMatrix) * snowFace,snowEdge));
    }
  #endif
`

/** What a plough leaves on the road by night is snow packed over gravel: grey under the moon and the curtains, a tone below the field and never black. */
const packedRoad = /* glsl */ `
  #ifdef SNOW_EDGE
    {
      const vec3 luma = vec3(.2126,.7152,.0722);
      float packed = (1. - snowEdge) * (1. - paint);
      #ifdef GRAVEL_RELIEF
        vec3 key = openKey, lamps = vec3(0.);
        #if NUM_SPOT_LIGHTS == 2
          lamps = lampDiffuse;
          key -= lamps;
        #endif
        // Where the wheels and the blade have reached the gravel, frost still sits between the stones.
        float bare = max(.02,dot(diffuseColor.rgb,luma)), frozen = clamp(mix(bare,.46 + .22 * (grain - .5),.72) / bare,1.,6.);
        float own = .92 * frozen * dot(key,luma), all = own + 1.36 * frozen * dot(openSky,luma);
        vec3 pale = mix(vec3(.80,1.,1.42),vec3(.87,.99,1.20),smoothstep(.1,.45,own / (all + 1e-5)));
        packed *= .85 + .10 * snowCover;
        reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse,pale * own + .62 * lamps,packed);
        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse,pale * (all - own),packed);
      #else
        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse,dot(reflectedLight.indirectDiffuse,luma) * vec3(.90,1.,1.18),.8 * packed);
      #endif
    }
  #endif
`

/** High: the snow answers the sky, the moon and the lamps as the same snow does on the land beside it (ground/land-glsl.ts, snow-skin.ts). */
export const litSnow = (light: SkyLight) => /* glsl */ `
  ${light === 'aurora' ? packedRoad : ''}
  #if defined(SNOW_EDGE) && defined(GRAVEL_RELIEF)
    if (snowEdge > 0.) {
      const vec3 luma = vec3(.2126,.7152,.0722);
      vec3 sky = .95 * openSky * mix(vec3(1.),vec3(.80,.95,1.22),.8), key = openKey, lamps = vec3(0.);
      #if NUM_SPOT_LIGHTS == 2
        lamps = lampDiffuse;
        key -= lamps;
        // Out there the bank turns away from the lamps on the road.
        lamps *= 1. - .42 * smoothstep(.6,1.8,edge);
      #endif
      float turned = dot(snowFace - snowUp,gravelKey);
      ${light === 'aurora' ? `
        float level = dot(snowUp,gravelKey), faces = level + turned, own = dot(key,luma) * 1.15 * max(0.,level + mix(.45,1.,smoothstep(.15,.4,abs(turned))) * turned) / max(.04,faces);
        float all = own + 1.7 * dot(sky,luma);
        vec3 pale = mix(vec3(.65,1.,1.65),vec3(.805,.985,1.28),smoothstep(-.38,.02,turned) * smoothstep(.1,.45,own / (all + 1e-5)));
        key = pale * own;
        sky = pale * (all - own);` : `
        float high = smoothstep(.2,.5,gravelKey.y), own = dot(key,luma), all = own + dot(sky,luma);
        key *= 1. + mix(.08,.22,high) + clamp(mix(.9,3.,high) * turned,-.3,.95);
        sky = mix(sky,vec3(dot(sky,luma)),.3 * smoothstep(.35,.75,own / (all + 1e-4)));`}
      reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse,key + lamps,snowEdge);
      reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse,sky,snowEdge);
      reflectedLight.directSpecular = mix(reflectedLight.directSpecular,${light === 'aurora' ? '.7 * ' : ''}openGlint,snowEdge);
      reflectedLight.indirectSpecular *= 1. - .6 * snowEdge;
      totalEmissiveRadiance *= 1. - snowEdge;
    }
  #endif
`

/** Medium and Low paint their land with its light already in the colour. The same paint, and the lamps on it as there (lamp-light.ts, underLamps). */
const painted: Record<'aurora' | 'rain', string> = { aurora: '.635,.75,.866', rain: '.55,.60,.66' }
/** Under a sun the land's paint follows the slope: the sky all round, more of it from above, and the sun (terrain-material.ts, light). One colour for all of it lay beside the evening's blue snow as a pink board. */
export const sunnyLand = {
  day: { sky: '.53,.61,.69', above: '.13', sun: '.72,.659,.535' },
  sunset: { sky: '.525,.517,.593', above: '.19', sun: '1.18,.588,.293' },
} as const
const sunlit = ({ sky, above, sun }: typeof sunnyLand[keyof typeof sunnyLand]) => /* glsl */ `
      vec3 own = vec3(.788,.858,.922);
      #if NUM_DIR_LIGHTS > 0
        // The sun stands so low that the whole fall of the shoulder would be a pink board on one side and a blue one on the other: a third of it.
        vec3 sunWay = directionalLights[0].direction * mat3(viewMatrix), lean = normalize(mix(vec3(0.,1.,0.),snowFace,.35));
        own *= vec3(${sky}) + ${above} * lean.y + max(0.,dot(lean,sunWay)) * vec3(${sun});
        // As deep as the shadows on the land.
        own *= 1. - .33 * (1. - sunReaches);
      #endif
      own *= 1. + .08 * (grain - .5) + .13 * (chip.a - .5) + .10 * (grit.a - .5) + .08 * (tar.a - .5) + .10 * (water.a - .5);
      own = sRGBTransferEOTF(vec4(own,1.)).rgb;
      vec3 left = own;`
export const paintedSnow = (light: SkyLight, share?: readonly [number, number]) => /* glsl */ `
  #if defined(SNOW_EDGE) && !defined(GRAVEL_RELIEF)
    if (snowEdge > 0.) {
      ${light === 'day' || light === 'sunset' ? sunlit(sunnyLand[light]) : `vec3 own = sRGBTransferEOTF(vec4(vec3(${painted[light]}) * (1. + .08 * (grain - .5) + .08 * (chip.a - .5) + .07 * (grit.a - .5) + .06 * (tar.a - .5)),1.)).rgb, left = own;`}
      ${share ? `
        left = mix(own,vec3(.80,1.,1.24) * dot(own,vec3(.16,.60,.24)),.5) * ${(.3 * share[0] + .7 * share[1]).toFixed(3)};
        left /= 1. + 2.6 * dot(left,vec3(.3,.5,.2));` : ''}
      #if NUM_SPOT_LIGHTS == 2
        left += own * 1.146 * lampWash / (1. + 1.6 * dot(own,vec3(.3,.5,.2)));
      #endif
      gl_FragColor.rgb = mix(gl_FragColor.rgb,left,snowEdge);
    }
  #endif
`
