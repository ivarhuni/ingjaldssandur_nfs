import { surroundImage } from './surroundings'

// The programs of the workshop (barn-room.ts). Everything that stands still
// was lit once, offline; these put its materials, its relief, what it mirrors
// and the air of the room on top.

// Black cloth hangs beside the soft boxes, as a film has it: their light stays with the car.
const flags = /* glsl */`
  float flagged(vec2 at) { return mix(1.,.34,smoothstep(2.6,6.4,length(at * vec2(1.,.72)))); }
`

// Old bulbs are orange on their own. Many of them beside white cloth are only warm.
const amber = /* glsl */`
  vec3 warm(vec3 c) { return mix(vec3(dot(c,vec3(.34,.56,.10))),c,vec3(.74)); }
`

/** Distance, air and the evening that leans in through the door. */
export const air = /* glsl */`
  uniform mat3 homeward;      // from the world to the room: x right, z away from the door
  uniform vec3 power;         // how brightly the evening, the bulbs and the cloths shine
  uniform vec3 sky, sun, beam; // what comes through the door: from all of the sky, straight from the sun or moon, and what the dust in it returns
  uniform float clock;
  uniform vec2 half_;         // half the width and the length
  uniform float glare;        // how much of the yard's light comes across: the paint of a car takes less than the lens
  vec3 roomAir(vec3 colour, vec3 eye, vec3 point) {
    vec3 way = point - eye;
    float far = length(way);
    vec3 d = way / max(far,.001);
    colour = mix(colour,vec3(.050,.042,.044) * (.35 + .65 * power.y),1. - exp(-far * .0085));
    // The low sun, a slanted box of light from the door inwards.
    float deep = eye.z + half_.y;
    vec3 a = vec3(eye.x + .46 * deep,eye.y + .115 * deep,deep), r = vec3(d.x + .46 * d.z,d.y + .115 * d.z,d.z);
    r = mix(r,vec3(1e-4),vec3(lessThan(abs(r),vec3(1e-4))));
    vec3 p = (vec3(-2.35,-.2,0.) - a) / r, q = (vec3(2.35,3.45,13.) - a) / r;
    vec3 lo = min(p,q), hi = max(p,q);
    float from = max(max(lo.x,lo.y),max(lo.z,0.)), to = min(min(hi.x,hi.y),min(hi.z,far));
    if (to > from) {
      float sum = 0.;
      for (int i = 0; i < 3; i++) {
        vec3 at = a + r * mix(from,to,(float(i) + .5) / 3.);
        // Dust hangs in it in slow drifts.
        float drift = .72 + .28 * sin(at.x * 2.1 + at.y * 1.3 + clock * .11) * sin(at.z * 1.4 - at.y * 2.3 - clock * .07);
        sum += exp(-at.z * .23) * drift;
      }
      float towards = pow(max(dot(d,normalize(vec3(.46,.115,-1.))),0.),5.);
      colour += beam * power.x * (to - from) * sum * (.0011 + .0062 * towards);
    }
    return colour;
  }
`

export const roomVertex = /* glsl */`
  attribute vec4 place;
  attribute vec2 lie, spread;
  attribute vec4 dye, light0, light1, light2;
  uniform vec3 low, size, power, top, sky, sun;
  varying vec3 vRoom, vPoint, vFace, vLight;
  varying vec4 vDye;
  varying vec3 vSkin;
  varying vec2 vLean;
  flat varying float vLayer;
  vec3 lit(vec3 code) { return code * code * sqrt(code); }
  ${flags}
  ${amber}
  void main() {
    float code = floor(place.w * 65535. + .5);
    vLayer = floor(code / 256.);
    vSkin = vec3(spread * (65535. / 4095.),(code - vLayer * 256.) / 255.);
    vRoom = low + place.xyz * size;
    vec3 n = vec3(lie,1. - abs(lie.x) - abs(lie.y));
    if (n.z < 0.) n.xy = (1. - abs(n.yx)) * vec2(n.x < 0. ? -1. : 1.,n.y < 0. ? -1. : 1.);
    vFace = normalize(mat3(modelMatrix) * n);
    vDye = vec4(dye.rgb * dye.rgb * 2.2,dye.a);
    vec3 evening = lit(light0.rgb) * top.x;
    vLight = (sky * evening.r + sun * evening.g) * power.x + warm(lit(light1.rgb)) * top.y * power.y + lit(light2.rgb) * top.z * power.z * flagged(vRoom.xz);
    vLean = (vec2(light0.a,light1.a) * 255. - 128.) / 127.;
    vec4 at = modelMatrix * vec4(vRoom,1.);
    vPoint = at.xyz;
    gl_Position = projectionMatrix * viewMatrix * at;
  }
`
export const roomFragment = /* glsl */`
  precision highp sampler2DArray;
  uniform sampler2DArray colours, forms;
  uniform sampler2D art;
  uniform float lean, waves;
  varying vec3 vRoom, vPoint, vFace, vLight;
  varying vec4 vDye;
  varying vec3 vSkin;
  varying vec2 vLean;
  flat varying float vLayer;
  ${surroundImage}
  ${air}
  void main() {
    vec2 uv = vSkin.xy, dx = dFdx(uv), dy = dFdy(uv);
    float picture = step(200.,vLayer);
    vec3 base, form;
    if (picture > .5) {
      base = textureGrad(art,uv,dx,dy).rgb;
      form = vec3(.5,.5,.55);
    } else {
      base = textureGrad(colours,vec3(uv,vLayer),dx,dy).rgb;
      form = textureGrad(forms,vec3(uv,vLayer),dx,dy).rgb;
    }
    base *= mix(vDye.rgb,vec3(1.),picture);
    vec2 slope = form.rg * 2. - 1.;
    float rough = clamp(form.b + vSkin.z - .5,.06,1.);
    if (vLayer == 2.) {
      rough = max(rough,.46);
      // Corrugated iron: the waves are too many for corners and too regular for a picture.
      float wave = uv.x * waves * 6.2831853, wide = abs(dx.x) + abs(dy.x);
      slope.x += .74 * cos(wave) * exp(-pow(wide * waves * 2.2,2.));
      base *= 1. - .22 * smoothstep(.2,1.,-sin(wave)) * exp(-pow(wide * waves * 1.6,2.));
    }
    // Along u and along v on the surface, as the light was measured.
    vec3 n = normalize(vFace), q0 = dFdx(vPoint), q1 = dFdy(vPoint);
    vec3 q1p = cross(q1,n), q0p = cross(n,q0), along = q1p * dx.x + q0p * dy.x, up = q1p * dx.y + q0p * dy.y;
    float big = max(max(dot(along,along),dot(up,up)),1e-12), unit = inversesqrt(big);
    n = normalize(n + (along * slope.x + up * slope.y) * unit);
    vec3 light = vLight * clamp(1. + dot(vLean,slope) / lean,.12,2.4);
    vec3 eye = normalize(cameraPosition - vPoint);
    float facing = clamp(dot(n,eye),.02,1.), metal = vDye.a * (1. - picture);
    vec3 f0 = mix(vec3(.04),base,metal);
    vec3 fresnel = f0 + (max(vec3(1. - rough),f0) - f0) * pow(1. - facing,5.);
    float open = clamp(dot(light,vec3(.3,.5,.2)) * 3.4,0.,1.);
    vec3 mirrored = light * .8;
    if (surroundOn > 0.) mirrored = surroundLight(vPoint,reflect(-eye,n),rough * 6.6) * .34;
    vec3 fill = base * light * (1. - .82 * metal);
    vec3 shine = mirrored * fresnel * open;
    vec3 colour = roomAir(fill + shine,homeward * cameraPosition,vRoom);
    gl_FragColor = vec4(colour,.68);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** What shines by itself: 0 skylight, 1 bulb, 2 lamp, 3 cloth, 4 tube. */
export const glowVertex = /* glsl */`
  attribute vec3 seat;
  varying vec3 vRoom, vSeat, vFace, vPoint;
  void main() {
    vRoom = position;
    vSeat = seat;
    vFace = mat3(modelMatrix) * normal;
    vec4 at = modelMatrix * vec4(position,1.);
    vPoint = at.xyz;
    gl_Position = projectionMatrix * viewMatrix * at;
  }
`
export const glowFragment = /* glsl */`
  uniform float shown;        // how much of a cloth's light the lens itself sees
  varying vec3 vRoom, vSeat, vFace, vPoint;
  ${air}
  void main() {
    float kind = floor(vSeat.z + .5);
    vec3 c;
    if (kind < .5) c = sky * power.x * mix(.55,1.1,vSeat.y);
    else if (kind < 1.5) {
      float facing = abs(dot(normalize(vFace),normalize(cameraPosition - vPoint)));
      c = mix(vec3(1.,.36,.08) * 1.6,vec3(1.,.66,.30) * 9.,smoothstep(.35,1.,facing)) * power.y;
    } else if (kind < 2.5) c = vec3(1.,.66,.34) * 7. * power.y;
    else if (kind < 3.5) {
      // Sailcloth with two tubes behind it, sewn from four lengths.
      vec2 q = vSeat.xy;
      float tube = exp(-pow((abs(q.x - .5) - .22) * 7.,2.)), seam = smoothstep(.004,.0015,abs(fract(q.y * 4. + .5) - .5) / 4.);
      float weave = .985 + .03 * sin(q.y * 95. + 3. * sin(q.x * 9.));
      c = vec3(1.,.955,.89) * (1.55 + 1.55 * tube) * weave * (1. - .22 * seam) * power.z * shown;
    } else c = vec3(.86,.95,1.) * 5. * power.z * shown;
    gl_FragColor = vec4(roomAir(c,homeward * cameraPosition,vRoom),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

/** The yard at Brekka and the evening over the mountain, fifteen metres behind the door. */
export const eveningFragment = /* glsl */`
  uniform sampler2D evening;
  uniform vec4 curtain;       // gain, what bright things gain on top, how far the northern lights breathe, the row they end at
  varying vec3 vRoom, vSeat, vFace, vPoint;
  ${air}
  void main() {
    vec2 at = vSeat.xy;
    vec3 c = texture2D(evening,at).rgb;
    float bright = dot(c,vec3(.3,.55,.15));
    // The picture stopped at white. The evening did not.
    c *= power.x * glare * (curtain.x + curtain.y * smoothstep(.30,.92,bright));
    // Northern lights hang in folds that light up one after the other.
    float fold = curtain.z * (1. - smoothstep(curtain.w - .14,curtain.w,at.y)) * smoothstep(.0,.05,c.g - c.r * 1.25) * smoothstep(.16,.36,bright);
    c *= 1. + fold * (.55 * sin(at.x * 34. - clock * .42 + 2.2 * sin(at.x * 11. + clock * .13)) + .30 * sin(at.x * 83. + clock * .77));
    gl_FragColor = vec4(roomAir(c,homeward * cameraPosition,vRoom),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const floorVertex = /* glsl */`
  uniform mat4 mirrorMatrix;
  varying vec3 vRoom, vPoint;
  varying vec4 vMirror;
  void main() {
    vRoom = position;
    vec4 at = modelMatrix * vec4(position,1.);
    vPoint = at.xyz;
    vMirror = mirrorMatrix * at;
    gl_Position = projectionMatrix * viewMatrix * at;
  }
`
export const floorFragment = /* glsl */`
  precision highp sampler2DArray;
  uniform sampler2DArray colours, forms;
  uniform sampler2D ground0, ground1, ground2, floorColour, floorForm;
  uniform vec3 floorTop;
  uniform vec4 car;           // half its width and length, how much light it takes, 1 while one stands there
  uniform vec4 stand;         // where: x, z, the cosine and sine of its turn
  uniform vec4 front, rear;   // a tyre of each axle: out to the side, along, width, radius
  uniform vec3 sill;          // the strips below the sills
  uniform vec2 table;         // the radius of the turntable and its turn
  uniform sampler2D mirror, mirrorDepth;
  uniform vec4 mirrorView;    // near, far, rows, 1 while there is one
  varying vec3 vRoom, vPoint;
  varying vec4 vMirror;
  ${surroundImage}
  ${air}
  vec3 lit(vec3 code) { return code * code * sqrt(code); }
  ${flags}
  ${amber}
  vec3 bright(vec3 c) { return mix(pow(c * .9478672986 + .0521327014,vec3(2.4)),c * .0773993808,vec3(lessThanEqual(c,vec3(.04045)))); }
  // Rubber closes the floor off where it stands and dims it all round (body-ground.ts).
  float tread(vec2 p, vec4 tyre) {
    vec2 d = vec2(abs(p.x) - tyre.x,p.y - tyre.y);
    vec2 u = d / vec2(.5 * tyre.z + .012,.045 + .27 * tyre.w), s = d / vec2(.54 * tyre.z + .11,.11 + .50 * tyre.w);
    float core = u.x * u.x * u.x * u.x + u.y * u.y, shoulder = dot(s,s);
    return 1. - (1. - .99 / (1. + core * core)) * (1. - .80 / (1. + shoulder * shoulder));
  }
  float depthAt(vec2 uv) {
    float z = texture2D(mirrorDepth,uv).r;
    return mirrorView.x * mirrorView.y / max(mirrorView.y - z * (mirrorView.y - mirrorView.x),1e-4);
  }
  void main() {
    vec2 p = vRoom.xz, uv = p / (2. * half_) + .5;
    float r = length(p), c = cos(table.y), s = sin(table.y);
    vec2 turned = mat2(c,-s,s,c) * p;
    float pixel = fwidth(r) + 1e-5, on = 1. - smoothstep(table.x - pixel,table.x + pixel,r);

    vec3 evening = lit(texture2D(ground0,uv).rgb) * floorTop.x;
    vec3 light = (sky * evening.r + sun * evening.g) * power.x
      + warm(lit(texture2D(ground1,uv).rgb)) * floorTop.y * power.y + lit(texture2D(ground2,uv).rgb) * floorTop.z * power.z * flagged(p);

    // The slab, with grain for whoever stands close.
    vec3 base = texture2D(floorColour,uv).rgb;
    vec3 form = texture2D(floorForm,uv).rgb;
    vec2 slope = (form.rg - .5);
    vec3 grain = texture(colours,vec3(p / 1.7,5.)).rgb, grit = texture(forms,vec3(p / .83,9.)).rgb;
    base *= .55 * (grain / .5) * .5 + .55 * .72;
    slope += (grit.rg - .5) * .22;
    float rough = clamp(form.b * .60 + (grit.b - .3) * .10,.08,1.), f0 = .105, metal = 0.;

    // The turntable: steel plate from the old slurry tank, oiled for sixty years.
    if (on > 0.) {
      vec3 plate = texture(colours,vec3(turned / .9,1.)).rgb, press = texture(forms,vec3(turned / .9,1.)).rgb;
      vec3 wide = texture(colours,vec3(turned.yx / 2.9 + .3,9.)).rgb;
      float a = atan(turned.y,turned.x) / 6.2831853 * 12.;
      float seam = abs(fract(a + .5) - .5) / 12. * 6.2831853 * r, hub = abs(r - .52);
      float line = min(min(seam,hub),abs(r - 1.92)), w = fwidth(line) + 1e-4;
      float cut = 1. - smoothstep(.0035,.0035 + w * 1.4,line);
      // Bolts along the seams.
      vec2 cell = vec2((fract(a + .5) - .5) / 12. * 6.2831853 * r,mod(r - .08,.28) - .14);
      float bolt = length(vec2(abs(cell.x) - .055,cell.y));
      float head = (1. - smoothstep(.013,.013 + w * 1.4,bolt)) * step(.62,r) * step(r,table.x - .14);
      vec3 steel = vec3(.082,.084,.088) * (.35 + 1.3 * plate.g) * (.55 + .8 * wide.g);
      // Two tracks where the tyres have scrubbed it bright.
      float track = exp(-pow((abs(turned.x) - .78) * 5.2,2.)) * smoothstep(2.6,1.6,abs(turned.y));
      steel *= 1. + .55 * track;
      steel = mix(steel,vec3(.012),max(cut,.55 * (1. - smoothstep(.013,.019,abs(bolt - .004))) * (1. - head)) * .9);
      steel = mix(steel,vec3(.22,.21,.20),head * .6);
      // Its rim, a turned ring with a gap round it.
      float ring = smoothstep(table.x - .075,table.x - .075 + pixel,r);
      steel = mix(steel,vec3(.30,.295,.28) * (.6 + .5 * plate.g),ring);
      base = mix(base,steel,on);
      slope = mix(slope,(press.rg - .5) * .20 + (grit.rg - .5) * .10,on);
      rough = mix(rough,clamp(.085 + .26 * press.b + .20 * (wide.g - .5) - .06 * track + .3 * cut,.10,.8),on);
      f0 = mix(f0,.36 + .12 * ring,on);
      metal = on;
    }
    float gap = 1. - smoothstep(.012,.012 + pixel * 1.5,abs(r - table.x - .010));
    base *= 1. - .92 * gap;

    // The car keeps the light of the cloths and the bulbs from the floor below it.
    vec2 own = p - stand.xy;
    own = mat2(stand.z,stand.w,-stand.w,stand.z) * own;
    vec2 q = abs(own) - car.xy;
    float out_ = length(max(q,0.)) + min(max(q.x,q.y),0.);
    float tyres = car.w * max(tread(own,front),tread(own,rear));
    light *= 1. - car.w * car.z * (1. - smoothstep(-.60,.95,out_));
    light *= 1. - car.w * .90 * (1. - smoothstep(-.42,.10,out_));
    // Light from below the sills falls on the floor beside them and dies away within half a metre.
    // The tyres cut their shadows into it.
    float strip = (abs(own.x) - car.x * .90) / .34;
    vec3 under = sill * car.w * exp(-strip * strip) * (1. - smoothstep(.34,.86,abs(own.y) / car.y)) * (1. - tyres);
    light *= 1. - tyres;

    vec3 n = normalize(vec3(slope.x,1.,slope.y)), eye = homeward * normalize(cameraPosition - vPoint);
    float facing = clamp(dot(n,eye),.03,1.), sheen = f0 + (max(1. - rough,f0) - f0) * pow(1. - facing,5.);
    vec3 seen;
    if (mirrorView.w > 0.) {
      vec2 at = vMirror.xy / vMirror.w;
      float here = vMirror.w;
      at += slope * vec2(1.,.6) * .055 / (1. + .12 * here);
      // The further a thing is from the floor, the softer its image.
      float there = min(depthAt(at),min(depthAt(at + vec2(0.,.012)),depthAt(at - vec2(0.,.02))));
      float gone = clamp((there - here) / max(there,.1),0.,1.);
      float soft = .0012 + rough * rough * .62 * gone + rough * .018;
      float lod = max(0.,log2(soft * mirrorView.z * .42));
      vec3 sum = vec3(0.);
      float weight = 0.;
      for (int i = -4; i <= 4; i++) {
        float t = float(i) / 4., k = exp(-t * t * 2.2);
        vec2 to = at + vec2(soft * .34 * (mod(float(i + 8),2.) < .5 ? -1. : 1.) * (1. - abs(t) * .5),soft * 1.15 * t);
        sum += bright(max(textureLod(mirror,to,lod).rgb,0.)) * k;
        weight += k;
      }
      seen = min(sum / weight,24.) / toneMappingExposure;
    } else {
      // Without a second picture: the two cloths, the door and the ceiling, worked out.
      vec3 ray = reflect(-eye,n);
      ray.y = max(ray.y,.03);
      float up = 3.42 / ray.y;
      vec2 hit = p + ray.xz * up;
      float blur = .16 + rough * up * .30;
      float cloth = (1. - smoothstep(-blur,blur,abs(abs(hit.x) - 2.02) - .40)) * (1. - smoothstep(-blur,blur,abs(hit.y) - 3.7));
      seen = vec3(1.,.95,.88) * 2.4 * power.z * cloth * .6 / (.6 + blur);
      seen += vec3(.055,.040,.030) * power.y;
      if (ray.z < 0.) {
        float away = (-half_.y - p.y) / ray.z;
        vec2 door = vec2(p.x + ray.x * away,ray.y * away);
        float edge = .2 + rough * away * .45;
        seen += (sky + sun * .15) * .26 * power.x * (1. - smoothstep(-edge,edge,abs(door.x) - 2.35)) * (1. - smoothstep(-edge,edge,door.y - 3.4));
      }
      seen *= 1. - .85 * car.w * (1. - smoothstep(-.2,.5,out_));
    }
    seen *= 1. - .85 * tyres * tyres;
    vec3 tint = mix(vec3(1.),vec3(1.,.97,.93),metal);
    vec3 fill = base * light * (1. - .45 * metal) + under * (.30 + 2.6 * base) * .62;
    vec3 colour = fill + seen * sheen * tint * (1. - .9 * gap);
    colour = roomAir(colour,homeward * cameraPosition,vRoom);
    gl_FragColor = vec4(colour,1. - .55 * clamp(dot(fill,vec3(.33)) / max(dot(colour,vec3(.33)),1e-4),0.,1.));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`

export const dustVertex = /* glsl */`
  attribute vec4 mote;
  uniform float clock, tall;
  uniform vec3 power, beam;
  uniform vec2 half_;
  varying vec4 vGlow;
  void main() {
    vec3 p = position;
    float t = clock * (.012 + .02 * mote.x) + mote.y;
    p += vec3(sin(t * 6.1 + mote.z * 9.),.7 * sin(t * 3.7 + mote.y * 7.),cos(t * 4.9 + mote.x * 5.)) * .35;
    vec4 at = viewMatrix * modelMatrix * vec4(p,1.);
    gl_Position = projectionMatrix * at;
    float far = -at.z, deep = p.z + half_.y;
    float shaft = (1. - smoothstep(1.7,2.5,abs(p.x + .46 * deep))) * (1. - smoothstep(2.9,3.7,p.y + .115 * deep)) * exp(-deep * .16);
    float cloth = (1. - smoothstep(.3,1.5,abs(abs(p.x) - 2.02))) * (1. - smoothstep(3.3,4.4,abs(p.z))) * smoothstep(.4,3.2,p.y);
    vec3 light = beam * 2.6 * shaft * power.x + vec3(1.,.94,.86) * .55 * cloth * power.z + vec3(1.,.6,.3) * .10 * power.y;
    float wide = tall * (.0020 + .0028 * mote.w) / max(far,.5), shown = min(wide,1.);
    gl_PointSize = max(wide,1.4);
    // Too near and too far away it fades instead of popping.
    vGlow = vec4(light,shown * shown * smoothstep(.7,1.8,far) * (.3 + .7 * sin(t * 11. + mote.w * 6.28) * sin(t * 11. + mote.w * 6.28)));
  }
`
export const dustFragment = /* glsl */`
  varying vec4 vGlow;
  void main() {
    float d = length(gl_PointCoord - .5) * 2.;
    gl_FragColor = vec4(vGlow.rgb,vGlow.a * (1. - smoothstep(.35,1.,d)) * .55);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
