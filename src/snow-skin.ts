import { Texture, Vector2, Vector4 } from 'three'

// Snow as the land draws it: what the wind has made of it, and what has been
// driven into it (snow-press.ts). Read by src/season.ts, which puts it into
// the ground of either kind: ground/land.ts on High, terrain-material.ts below.

/** Metres across the near and the far half of the picture of tracks, its texels, and squares a side. */
export const pressAcross = 64, pressFarAcross = 1024, pressTexels = 2048, pressParts = 4
/** A height in eight bits: 128 is untouched, and a step is 1.4 mm. */
export const heightOf = { zero: (128 / 255).toFixed(6), per: (1 / .36).toFixed(6), metres: '.36' }
export type PressProfile = { floor: number, wall: number, rim: number, lip: number, depth: number }

/** Metres from the middle of the near half (pressLens) within which its squares surely show their own place: half the picture less half a square, along either axis. */
export const pressSure = pressAcross / 2 - pressAcross / pressParts / 2
/** Metres from there at which the relief of a track or a bank begins to sink into the snow, and where it has gone. The eye's ray may read a metre and a half further on. */
export const pressFade = [17, 22.5] as const
const places = () => Array.from({ length: pressParts * pressParts }, () => new Vector2(1e6, 1e6))
/** One set for the whole game, as the lamps have: whoever makes a press hangs its picture here. */
export const pressUniforms = {
  snowPress: { value: null as Texture | null },
  /** 0 while nobody has driven off the road. */
  pressOn: { value: 0 },
  /** From x z to x z: here lie marks that the smaller sizes of the picture do not know yet. */
  pressNew: { value: new Vector4(1, 1, 0, 0) },
  pressNear: { value: places() },
  pressFar: { value: places() },
  /** Metres over the untouched snow at which the look into it begins: a rim, or the bank of a ploughed lane when one is near. */
  pressTop: { value: .09 },
  /** The middle of the near half, a little way before the lens (snow-press.ts). */
  pressLens: { value: new Vector2(1e6, 1e6) },
}

/** Across a track: shape is half the floor, the wall, the rim and the lip in whole millimetres with the depth in metres behind the point. */
export const pressProfileGLSL = /* glsl */`
  float crumbAt(vec2 c) { vec3 q = fract(vec3(c.xyx) * .1031); q += dot(q,q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float crumbs(vec2 p) {
    vec2 i = floor(p), f = p - i; f *= f * (3. - 2.*f);
    return mix(mix(crumbAt(i),crumbAt(i + vec2(1.,0.)),f.x),mix(crumbAt(i + vec2(0.,1.)),crumbAt(i + 1.),f.x),f.y);
  }
  // Height so far from the middle: of the rim, or of the floor with its wall. What is no part of it draws nothing.
  float pressHeight(float off, vec4 shape, vec2 spot, bool rim) {
    // What a wheel throws up lies in lumps as big as a fist, and the wall breaks where they fell out.
    float lump = crumbs(spot * 8.), small = crumbs(spot * 27. + 5.) - .5, rough = min(1.,shape.z * 8.);
    float whole = floor(shape.w + .001), depth = shape.w - whole, lip = whole * .001 * (.7 + .6 * lump) + .006 * small * rough;
    off += (.014 * (lump - .5) + .005 * small) * rough;
    float past = off - shape.x - shape.y, wide = shape.z * (.72 + .5 * lump);
    if (past > (rim ? wide : 0.)) discard;
    return rim ? lip * (1. - smoothstep(0.,wide,past)) : mix(-depth + .006 * small,lip,smoothstep(-shape.y,0.,past));
  }
`

/** What a track leaves of the light of the snow: 18 % less on its floor near by, 12 % less from afar, and bluer. */
export const trodden = { near: 'vec3(.77,.83,.92)', far: 'vec3(.82,.88,.97)' }

/** Tracks as the lens sees them: reads snowPress. */
export const trenchGLSL = /* glsl */`
  uniform sampler2D snowPress;
  uniform float pressOn, pressTop;
  uniform vec4 pressNew;
  uniform vec2 pressLens;
  uniform vec2 pressNear[${pressParts * pressParts}], pressFar[${pressParts * pressParts}];
  // Whether this square of the picture shows this place now, near the lens and from afar.
  bool pressHere(vec2 q) { vec2 c = floor(q * ${(pressParts / pressAcross).toFixed(6)}); ivec2 s = ivec2(c) & ${pressParts - 1}; return pressNear[s.x + s.y * ${pressParts}] == c; }
  bool pressThere(vec2 q) { vec2 c = floor(q * ${(pressParts / pressFarAcross).toFixed(8)}); ivec2 s = ivec2(c) & ${pressParts - 1}; return pressFar[s.x + s.y * ${pressParts}] == c; }
  float pressLevel(vec2 q, float lod) { return (textureLod(snowPress,q * ${(1 / pressAcross).toFixed(6)},lod).r - ${heightOf.zero}) * ${heightOf.metres}; }
  // slope of what is pressed, how far down (0 to 1), how much sun is left there, and how trodden it looks from afar
  struct Rut { vec2 slope; float down, lit, far; };
  Rut rutAt(vec2 q, vec2 dx, vec2 dy, vec3 look, vec3 sun, float range) {
    Rut rut = Rut(vec2(0.),0.,1.,0.);
    if (pressOn <= 0. || range > 600.) return rut;
    if (!pressThere(q)) return rut;
    float wide = max(length(dx),length(dy)), slim = min(length(dx),length(dy));
    // Most of a field has no track within two metres, and one look at the far half of the picture says so.
    vec2 there = q * ${(1 / pressFarAcross).toFixed(8)};
    float trod = textureLod(snowPress,there,max(0.,log2(2. * wide))).g;
    if (trod < .004) return rut;
    // Further out a square belongs now to one place and now to another: a bank must sink away before that, not step out of the snow sixteen metres at a time.
    float near = pressHere(q) ? (1. - smoothstep(${pressFade.map(m => m.toFixed(1)).join(',')},distance(q,pressLens))) * (1. - smoothstep(40.,48.,range)) : 0.;
    if (near < 1.) rut.far = max(0.,textureGrad(snowPress,there,dx * ${(1 / pressFarAcross).toFixed(8)},dy * ${(1 / pressFarAcross).toFixed(8)}).g - .05) / .95 * (1. - near) * (1. - smoothstep(420.,600.,range));
    if (near <= 0. || trod < .03) return rut;
    // The eye's ray goes down into the trench until it meets the floor or the far wall.
    vec2 run = look.xz / max(.05,-look.y);
    run *= min(1.,5. / max(.001,length(run)));
    // Four looks at squares of a quarter of a metre along the ray: where all of them are flat, so is the snow.
    // A mark that has just been made is in the full size alone.
    bool made = all(greaterThan(q,pressNew.xy)) && all(lessThan(q,pressNew.zw));
    if (!made) {
      float rough = 0.;
      for (float i = 0.; i < 4.; i++) rough = max(rough,abs(pressLevel(q - run * (pressTop - .02 - (pressTop + .15) * .3333 * i),3.)));
      if (rough < .002) return rut;
    }
    float lod = made ? 0. : max(0.,.5 * log2(slim * wide * 1024.)), count = clamp(ceil(length(run) * .28 / max(.045,.8 * wide)),3.,11.), high = pressTop, over = .05;
    for (float i = 1.; i <= count; i++) {
      float down = pressTop - (pressTop + .19) * i / count, gap = down - pressLevel(q - run * down,lod);
      if (gap <= 0.) {
        // Met: the ray and the snow cross between these two looks. Three more halve that and draw a straight line to where.
        for (float n = 0.; n < 3.; n++) {
          float mid = mix(high,down,n < 1. ? .5 : clamp(over / max(1e-4,over - gap),.08,.92)), g = mid - pressLevel(q - run * mid,lod);
          if (g > 0.) { high = mid; over = g; } else { down = mid; gap = g; }
        }
        high = mix(high,down,over / max(1e-4,over - gap));
        break;
      }
      high = down; over = gap;
    }
    q -= run * high;
    if (!pressHere(q)) return rut;
    float e = max(.032,.5 * wide);
    high = pressLevel(q,lod);
    rut.slope = clamp(vec2(pressLevel(q + vec2(e,0.),lod) - pressLevel(q - vec2(e,0.),lod),pressLevel(q + vec2(0.,e),lod) - pressLevel(q - vec2(0.,e),lod)) / (2. * e),-1.8,1.8) * near;
    // Nothing that is seen leans away from the eye further than its ray does: without this the back of a crumb showed as a dark dash.
    float back = dot(rut.slope,run) + .85;
    if (back < 0.) rut.slope -= run * back / max(.01,dot(run,run));
    #ifdef AURORA
      // Under a moon the eye sees less of a crumb than of a wall: each on the rim was a dark blot.
      rut.slope *= mix(.4,1.,max(smoothstep(0.,.02,-high),smoothstep(.05,.09,high)));
    #endif
    rut.down = smoothstep(.012,.065,-high) * near;
    // The wall towards the sun throws its shadow on the floor, sixty centimetres at most.
    float flat_ = max(.05,length(sun.xz)), rise = sun.y / flat_, cover = 0.;
    if (high < -.004) for (float k = 1.; k <= 3.; k++) {
      float away = .06 * k * k + .01;
      cover = max(cover,(pressLevel(q + sun.xz / flat_ * away,lod) - high - away * rise - .004) / (.010 + .05 * away));
    }
    // The lit wall across from it gives the floor back a third of what it lost.
    rut.lit = 1. - .62 * clamp(cover,0.,1.) * smoothstep(.004,.016,-high) * near;
    return rut;
  }
`

// The wind of the last storm has worked on the snow. Smooth drifts lie between
// patches of low ridges across it, half a metre apart, two or three centimetres
// high and none longer than three metres. They bend, end and begin again beside
// the last one, and they are gone before they would be finer than a point of the
// picture. What was here before drew its lumps out to twice their breadth and
// more, all one way, and from a car they ran together into streaks. The wind is
// the one that carries the drifting snow (spindrift.ts).
const across = { gap: .55, second: .46, tall: .03, bend: 1.25, long: 2.3 }
export const ridgeGLSL = /* glsl */`
  // c counts the ridges. Each has two ends of its own, less than three metres apart, and a height of its own, and some are not there.
  float ridge(vec2 p, vec2 wind, float c, float salt) {
    float lot = fract(sin(floor(c + .177) * 12.9898 + salt) * 43758.5453), t = fract(dot(p,vec2(-wind.y,wind.x)) * ${(1 / across.long).toFixed(4)} + lot), a = 6.28318 * c;
    // Long on the side the wind came from, short on the other.
    return smoothstep(0.,.3,t) * (1. - smoothstep(.7,1.,t)) * smoothstep(.12,.55,fract(lot * 17.3)) * cos(a + .5*sin(a)) * (1. + .5*cos(a));
  }
`
const windGLSL = ridgeGLSL + /* glsl */`
  // Rise of the snow along x and z in metres a metre. dx and dy are a point of the picture on the ground.
  // old: the tussocks and mounds that lie under it.
  vec2 blownSnow(vec2 p, vec2 dx, vec2 dy, float range, vec2 old) {
    const vec2 wind = vec2(.921,.389), other = vec2(.985,.174);
    vec2 q = askew * p;
    vec4 bend = texture(swell, p / 21., 1.5);       // lumps of a metre and a half: they bend the ridges, and between them they are the drifts, together with rises of four metres
    float lot = texture(slowNoise, q / 150., 1.5).r; // patches of ten metres: ridges of one way, smooth snow, ridges of the other way
    // From afar snow is broad and quiet. Under a low moon every rise of a metre or four draws a bright and a dark stroke, and a whole valley of them is a sea with waves:
    // so nothing finer than a drift of forty metres is left there beyond forty metres, and in the sun beyond forty-five and sixty.
    #ifdef AURORA
      const float high = 0.;
      float away = range / 1.7, close = 1. - smoothstep(11.,24.,away), wide = .010 * (1. - .85 * smoothstep(80.,350.,range));
    #else
      float high = smoothstep(.2,.5,sunWay.y), away = range / mix(1.8,2.5,high), close = 1. - smoothstep(10.,25.,away), wide = mix(.0032,.0055,high) * (1. - .75 * smoothstep(120.,600.,range));
    #endif
    float tall = ${(across.tall * Math.PI).toFixed(5)} * (1. - smoothstep(.15,.6,max(length(dx),length(dy)) * ${(1 / across.gap).toFixed(4)})) * (1. - smoothstep(9.,20.,away));
    vec2 turn = ${across.bend.toFixed(2)} * bend.gb / 21., s = bend.gb * .0022 + texture(swell, q / 64. + .3).gb * .0050 * askew + old;
    float one = smoothstep(.50,.60,lot), two = 1. - smoothstep(.35,.45,lot);
    if (tall > 0. && one > 0.) s += one * ridge(p,wind,dot(p,wind) * ${(1 / across.gap).toFixed(4)} + ${across.bend.toFixed(2)} * bend.r,0.) * tall * (wind * ${(1 / across.gap).toFixed(4)} + turn);
    if (tall > 0. && two > 0.) s += two * ridge(p,other,dot(p,other) * ${(1 / across.second).toFixed(4)} - ${across.bend.toFixed(2)} * bend.r,5.) * tall * (other * ${(1 / across.second).toFixed(4)} - turn);
    // A light near the horizon draws every rise out long.
    #ifndef AURORA
      s *= mix(.85,1.,high);
    #endif
    // Lumps as big as a fist and crumbs, the same in every direction, fewer on the smooth drifts.
    vec2 grain = (texture(swell, q / 2.3).gb * .005 + texture(swell, q / .43).gb * .009) * (.5 + .5 * max(one,two));
    // Whoever kneels in the snow sees the single grains.
    if (range < 9.) grain += textureGrad(swell,q / .11,askew * dx / .11,askew * dy / .11).gb * .013 * (1. - smoothstep(4.,9.,range));
    vec2 broad = textureLod(swell, q / 700., 2.6).gb * wide;
    return (s + grain * askew) * close + broad * askew;
  }
`

// ground/land-glsl.ts belongs to the ground. The season goes over it on its way
// to the graphics card and gives the snow this surface instead of the combed
// one. test/snow-press.test.ts says so when those lines change.
export const seams = {
  combed: 'vec2 s = crust.slope * (.32 + .26 * (1. - smoothstep(6.,34.,range))) + drift.gb * vec2(.016,.005) + mat2(.92,-.39,.39,.92) * comb.gb * vec2(.024,.011) * combed + (hummock.yz * .5 + tussock.yz * .22) * (1. - mount);',
  lies: 'iced = smoothstep(-.045,.055, lay - stands) * catches',
  roads: '* (1. - roads.x * (.25 + .6 * roads.y));',
  white: 'vec3 white = mix(vec3(.70,.745,.80), vec3(.775,.80,.835), crusted)',
  frosted: 'frost = iced;',
  // Single crystals that light up as the lens moves: winks, and short white strokes in a flat view.
  crystals: 'float hit = smoothstep(.9988,.9999, dot(facet, mid_))',
  sky: 'reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(.80,.95,1.22), iced * .8);',
  lamps: 'vec3 fromLamps = lampDiffuse * mix(1., landOpen, .6);',
}

// Dead grass under the snow. It was pressed down to a tenth of its height, and a
// flat blade under a moon is a black hair on a white field. Fescue now stands
// whole where the wind has blown thin, a quarter of the places, and elsewhere the
// snow covers it. It covers lawns, gardens and leaves. Sedge and the stalks by the
// road have a winter form of their own in those same places (verge-sedge.ts).
export const stands = (root: string) => `smoothstep(.30,.42,.6*sin(${root}.x*.74 + ${root}.z*.43) + .4*sin(${root}.x*.31 - ${root}.z*.57))`
export const stalks: readonly (readonly [file: string, from: string, to: string])[] = [
  ['bank-grass.ts', 'lift *= .29+.22*sin(root.x*.74+root.z*.43);', `lift *= .62*${stands('root')};`],
  // Lower than the snow is deep: from afar their tips were a stain of dots.
  ['brekka-lawn.ts', 'lift = max(0.,lift*.72-.174);', 'lift = 0.;'],
  ['garden-grass.ts', 'blade.y -= height*(.78+.16*sin(root.x*.74+root.z*.43));', 'blade *= 0.;'],
  ['wild-verge-plants.ts', 'fade*=root.w<0.?0.:.62;', 'fade=0.;'],
  ['wild-verge-plants.ts', 'strength*=.26;', 'strength=0.;'],
]

const blown = 'blownSnow(base,dx,dy,range,(hummock.yz * .15 + tussock.yz * .07) * (1. - mount * (1. - whole))) * (1. - .7 * mount * (1. - whole)) * (1. - .8 * roads.x)'

// Under a low moon a ridge that turns just past its light was cut out as a flat blue patch with black specks: nothing
// multiplied is still nothing. On open ground no crumb turns further away than to a third of what flat snow gets.
const leans = `
        #ifdef AURORA
          float even = dot(up,sunWay), past = .34 * max(0.,even) - dot(bentUp,sunWay);
          if (past > 0.) bentUp = normalize(bentUp + sunWay * past * iced * smoothstep(-.05,0.,even) * (1. - mount));
        #endif`

/** pressed: what is driven into the snow shows as well (snow-press.ts). */
export function blownLand(source: string, pressed = false) {
  if (!source.includes(seams.combed)) return source
  const lines: [string, string][] = [
    ['void main() {', windGLSL + (pressed ? trenchGLSL : '') + 'void main() {'],
    // Where one can walk the snow covers everything. Blades and tussocks that just came through looked like hairs and stains on it. Steeper ground lets go of it in patches, never blade by blade. Rock and ribs swept by the wind stay as they were.
    [seams.lies, `float whole = smoothstep(.90,.965,up.y) * (1. - stony) * (1. - wall);
        lay += .24 * whole;
        catches = mix(catches,smoothstep(mix(.30,.50,mount),mix(.56,.80,mount),up.y + .20 * (small.r - .5)),(1. - stony) * (1. - wall));
        ${seams.lies}`],
    // What a plough keeps open is snow packed hard over gravel: grey, a little darker where the wheels go, with stones in it. Bare gravel there was a black line by night.
    [seams.roads, '* (1. - roads.x * (.20 + .10 * roads.y + .20 * smoothstep(.50,.80,small.b)));'],
    [seams.white, 'vec3 white = mix(vec3(1.),vec3(.64,.66,.69) - .08 * roads.y,roads.x) * mix(vec3(.765,.795,.84), vec3(.835,.85,.865), mix(crusted,.5,smoothstep(12.,45.,range)))'],
    [seams.combed, pressed ? `
        Rut rut = rutAt(p.xz,dx,dy,(p - cameraPosition) / max(range,.01),sunWay,range);
        vec2 s = (${blown}) * (1. - .8 * rut.down) + rut.slope;
        // Snow that is pressed is denser: it swallows more light, and most of all the red.
        g.colour *= mix(vec3(1.),mix(vec3(1.),${trodden.near},rut.down) * mix(vec3(1.),${trodden.far},rut.far),iced);` : `vec2 s = ${blown};`],
    // The shade between the blades of the grass below ends where the snow lies: it came through as pale leaves.
    // The walls of a trench keep part of the sky from its floor, and the one towards the sun keeps the sun from it.
    [seams.frosted, pressed ? `${seams.frosted}${leans}
        shade *= 1. - .16 * rut.down * iced;
        sunlit = mix(sunlit,rut.lit,iced);` : seams.frosted + leans + '\n        sunlit = mix(sunlit,1.,iced);'],
    [seams.crystals, 'float hit = 0.'],
    // Snow that turns to a low sun gives back more than a dull wall does, and there the sun drowns the blue of the sky. What turns away keeps it.
    [seams.sky, `{
        const vec3 luma = vec3(.2126,.7152,.0722);
        reflectedLight.indirectDiffuse *= mix(vec3(1.),vec3(.80,.95,1.22),iced * .8);
        float own = dot(reflectedLight.directDiffuse,luma), sky = dot(reflectedLight.indirectDiffuse,luma);
        float turned = dot(bentUp - up,sunWay);
        #ifdef AURORA
          // The moon stands low and rakes the snow round the lens: every ridge has a bright side and a side that only the sky looks at.
          // From afar the eye sees half of a rise, all of it on a mountain and wherever it is steep.
          float flat_ = dot(up,sunWay), faces = flat_ + turned, raked = (1. - smoothstep(16.,42.,range)) * (1. - mount);
          // A shaded side keeps half of the light of flat snow, and comes to it softly: black troughs between white crests are a sea, not a field.
          float rise = max(mix(.45,1.15,raked),smoothstep(.15,.4,abs(turned)));
          float lit = flat_ + rise * turned, least = max(.04,.5 * flat_);
          lit = mix(max(0.,lit),lit < flat_ ? flat_ - least + least * exp((lit - flat_) / least) : lit,raked);
          // The second light of the night is in this sum too: divided by next to nothing it lit up in blue specks. Where flat snow hardly sees the moon, nothing is left to rake.
          float moonlit = max(mount,smoothstep(0.,.12,flat_)), raking = mix(1.,clamp(lit / max(.012,faces),0.,2.2),moonlit);
          reflectedLight.directDiffuse *= mix(1.,1.15 * raking,iced);
          // Where the ground turns from the moon the curtains alone draw the ridges.
          // In a mountain's own shade the sky and the lit valley show its gullies and ledges: what leans towards the moon's side gets the most.
          float gives = mix(1.7,mix(1.5,3.2,smoothstep(-.55,.2,faces)),mount);
          own = dot(reflectedLight.directDiffuse,luma); sky *= gives * (1. + raked * clamp(mix(3.6,1.7,moonlit) * turned,-.28,.42));
          // Hollows and shade are blue, and green where the curtains look into them. A window or a lamp keeps its own colour on the snow.
          vec3 fill = reflectedLight.indirectDiffuse;
          float dance = smoothstep(-.25,.25,(fill.g - .5 * (fill.r + fill.b)) / max(1e-5,fill.g)) * (1. - mount);
          vec3 pale = mix(mix(mix(vec3(.74,.99,1.42),vec3(.66,1.06,1.22),.45 * dance),vec3(.65,1.,1.65),mount),vec3(.805,.985,1.28),smoothstep(-.20,.04,turned) * smoothstep(.1,.45,own / (own + sky + 1e-5)));
          vec2 cold = .95 * iced * smoothstep(-.1,.1,vec2(reflectedLight.directDiffuse.b - reflectedLight.directDiffuse.r,reflectedLight.indirectDiffuse.b - reflectedLight.indirectDiffuse.r) / max(vec2(1e-5),vec2(reflectedLight.directDiffuse.b,reflectedLight.indirectDiffuse.b)));
          reflectedLight.directDiffuse = mix(reflectedLight.directDiffuse,own * pale,cold.x);
          reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse,sky * pale,cold.y);
        #else
          float high = smoothstep(.2,.5,sunWay.y);
          reflectedLight.directDiffuse *= 1. + iced * (mix(.08,.22,high) + clamp(mix(.9,3.,high) * turned,-.3,.95));
          reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse,vec3(sky),.3 * iced * smoothstep(.35,.75,own / (own + sky + 1e-4)));
        #endif
      }`],
    // A lamp low over the snow finds every crumb of it. A few grains look into the lamp: each lights up as the lens comes round to it and goes out again.
    // They are round in the picture, so a flat view draws no strokes, and nothing but a lamp lights them.
    [seams.lamps, `${seams.lamps}
      #ifdef WINTER
        if (iced > 0. && lampData[2].w + lampData[3].w > 0.) {
          // From the headlamps before the car and from the tail lamps behind it.
          vec3 toLamp = normalize(lampFrom + 1e-5 * up);
          fromLamps *= mix(vec3(1.),vec3(1.07,1.01,.93) * clamp(1. + 3.2 * dot(bentUp - up,toLamp),.3,1.9),iced);
          if (range < 18.) {
            vec2 cell = floor(base * 4.), lot = groundHash(cell), off = base - .25 * (cell + .5 + .5 * (groundHash(cell + 71.) - .5));
            vec2 spot = vec2(off.x * dy.y - off.y * dy.x,dx.x * off.y - dx.y * off.x) / max(1e-9,abs(dx.x * dy.y - dx.y * dy.x));
            float size = max(1.1,.009 / max(1e-5,min(length(dx),length(dy)))), glint = smoothstep(.955,.995,dot(normalize(vec3(lot.x - .5,.16,lot.y - .5)),normalize(toLamp + normalize(cameraPosition - p))));
            fromLamps += vec3(1.,.97,.92) * min(4.,12. * dot(lampDiffuse,vec3(.333))) * glint * (1. - smoothstep(.35 * size,size,length(spot))) * iced * (1. - smoothstep(12.,18.,range));
          }
        }
      #endif`],
  ]
  return lines.reduce((text, [from, to]) => text.replace(from, () => to), source)
}
