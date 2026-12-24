// What a window shows: a room behind the glass, worked out per pixel from the
// direction one looks in. Curtains, a plant and a lamp stand just inside.
// Nothing is modelled, so a house full of rooms costs nothing until its
// windows are on the screen.
export const roomGLSL = /* glsl */`
  float farmHash(float x) { return fract(sin(x * 127.1 + 3.7) * 43758.5453); }
  float farmEdge(float d, float px) { return smoothstep(-px, px, d); }

  // p: metres from the middle of the pane. size: half its width and height.
  // ray: right, up and into the room. style: STYLES in art/blender/farms/parts.py.
  vec3 farmRoom(vec2 p, vec2 size, float seed, vec3 ray, float lit, float style) {
    float a = farmHash(seed), b = farmHash(seed + 1.3), c = farmHash(seed + 2.9), px = fwidth(p.x) + fwidth(p.y);
    float lamp = lit * farmNight;
    bool shed = style > .95;
    vec3 warm = shed ? vec3(.86,.95,1.) : mix(vec3(1.,.56,.24), vec3(1.,.70,.40), b);
    // The room is wider than its window and seen from outside its floor lies low.
    float left = -size.x - .5 - 1.6 * a, right = size.x + .5 + 1.6 * c, low = -size.y - (shed ? 1.1 : .86), high = size.y + (shed ? .5 : .34);
    float deep = shed ? 7. : 2.9 + 1.4 * b;
    vec3 d = ray;
    d.xy += step(abs(d.xy),vec2(1e-4)) * 1e-4;
    float tx = ((d.x > 0. ? right : left) - p.x) / d.x, ty = ((d.y > 0. ? high : low) - p.y) / d.y, tz = deep / d.z;
    float t = min(tx,min(ty,tz));
    vec3 h = vec3(p,0.) + d * t;
    vec3 paint = a < .3 ? vec3(.72,.66,.52) : a < .55 ? vec3(.56,.64,.62) : a < .8 ? vec3(.74,.72,.68) : vec3(.62,.50,.42);
    if (shed) paint = vec3(.42,.40,.36);
    vec3 col = paint;
    if (t == ty) col = d.y > 0. ? vec3(.8) : shed ? vec3(.30,.25,.17) : vec3(.36,.22,.12) * (.8 + .3 * step(.5,fract(h.x * 5.)));
    else if (t == tz) {
      // A picture, a dresser and the dark of a doorway against the far wall.
      vec2 q = h.xy - vec2(mix(left,right,.3 + .4 * c), .25);
      if (!shed) {
        vec2 e = abs(q) - vec2(.34,.25);
        float frame = max(e.x,e.y);
        if (frame < .03) col = frame > 0. ? vec3(.22,.12,.06) : mix(vec3(.24,.36,.30), vec3(.44,.55,.66), smoothstep(-.1,.02,q.y + .06 * sin(q.x * 9.)));
        float board = abs(h.x - mix(left,right,.72 - .5 * b)) - .62;
        if (board < 0. && h.y < low + 1.05) col = vec3(.28,.16,.085) * (.8 + .4 * step(.04,abs(fract((h.y - low) * 2.9) - .5)));
        float way = abs(h.x - mix(left,right,.12 + .76 * step(.5,b))) - .42;
        if (way < 0. && h.y < low + 2.02) col = vec3(.05,.045,.04) + lamp * .10 * warm;
      } else col *= .7 + .3 * step(.06,abs(fract(h.x * .8) - .5));
    }
    // By day the light comes from the window itself and dies in the room.
    vec3 day = farmSkyLight * (.52 / (1. + .7 * h.z * h.z)) * (.55 + .45 * smoothstep(low,high,h.y)) * (shed ? .55 : 1.);
    vec3 at = vec3(mix(left,right,.5) + .3 * (c - .5), high - (shed ? .1 : .62), deep * .46);
    vec3 far = h - at;
    vec3 light = day + warm * lamp * (shed ? 1.1 : 1.25) / (.55 + dot(far,far) * .62);
    col *= light;
    // The shade of the lamp over the table.
    vec3 to = at - vec3(p,0.);
    float along = max(0.,dot(to,d));
    vec3 miss = vec3(p,0.) + d * along - at;
    float shadeAt = length(miss * vec3(1.,1.45,1.)) - (shed ? .07 : .19);
    if (along < t) {
      col = mix(col, mix(vec3(.50,.42,.32) * day * 2.2, warm * 3.2, lamp), 1. - farmEdge(shadeAt,.012 + px));
      if (abs(miss.x) < .008 + px && miss.y > 0.) col *= .6;
    }
    // Curtains hang a hand's breadth inside the glass and move with the view.
    vec2 q = p + d.xy / d.z * .07;
    vec3 cloth = c < .28 ? vec3(.80,.78,.72) : c < .5 ? vec3(.58,.18,.14) : c < .72 ? vec3(.30,.42,.50) : vec3(.72,.56,.28);
    vec3 fall = farmSkyLight * .26 + warm * lamp * .62;
    float inX = size.x - abs(q.x), top = size.y - q.y;
    if (style < .2) {
      // White lace: a frill along the top, a half curtain on a rod below.
      vec2 net = abs(fract(q * vec2(34.,30.)) - .5);
      float holes = mix(.62 + .38 * smoothstep(.16,.34,max(net.x,net.y)), .8, smoothstep(.006,.02,px));
      float scallop = .16 + .022 * abs(sin(q.x * 26.));
      float cover = max(1. - farmEdge(top - scallop,px), 1. - farmEdge(q.y + size.y * .16 + .015 * abs(sin(q.x * 26.)),px));
      float pleat = .82 + .18 * sin(q.x * 78. + 1.5 * sin(q.y * 4.));
      col = mix(col, vec3(.86,.85,.82) * fall * pleat, cover * holes);
    } else if (style < .6) {
      float hang = size.x * (style < .4 ? .34 + .2 * a : .22 + .1 * a) * (1. - .22 * smoothstep(-size.y,size.y * .4,q.y) * smoothstep(size.y,-size.y * .1,q.y));
      float pleat = .72 + .28 * sin(q.x * 62. + 2. * sin(q.y * 1.7 + a * 6.));
      float cover = max(1. - farmEdge(inX - hang,px), 1. - farmEdge(top - .13 - .02 * sin(q.x * 40.),px));
      col = mix(col, cloth * fall * pleat, cover);
    } else if (style < .8) {
      float drop = size.y * (.5 + .9 * a);
      float slat = abs(fract(q.y * 26.) - .5) * 2.;
      if (top < drop) col = mix(col, vec3(.82,.80,.74) * fall * (.7 + .3 * slat), mix(.93,step(.14,slat),smoothstep(.02,.008,px)));
    }
    if (style > .4 && style < .6) {
      // Geraniums on the sill, turned to the light.
      vec2 s = p + d.xy / d.z * .13;
      for (int i = 0; i < 2; i++) {
        float x = s.x - size.x * (i == 0 ? -.34 : .30 + .16 * b), y = s.y + size.y;
        float pot = max(abs(x) - .055 - .10 * y, y - .125);
        if (y > 0. && pot < 0.) col = vec3(.46,.17,.085) * fall * (1.15 - 5. * abs(x + .02));
        vec2 bush = vec2(x, y - .25);
        float leaf = length(bush * vec2(1.,1.15)) - .115 - .035 * sin(atan(bush.y,bush.x) * 7. + float(i) * 2. + a * 9.) - .02 * sin(bush.x * 95.) * sin(bush.y * 88.);
        if (leaf < 0. && y > .115) {
          float bloom = smoothstep(.32,.44,sin(bush.x * 61. + a * 8.) * sin(bush.y * 57. + float(i)));
          col = mix(vec3(.10,.25,.07) * (.7 + 4. * (bush.y + .1)), b < .6 ? vec3(.82,.05,.07) : vec3(.88,.40,.55), bloom * step(-.03,bush.y)) * fall * 1.3;
        }
      }
    } else if (style > .2 && style < .4 && a > .45) {
      // A small lamp in the window, as in every other house on a dark day.
      vec2 s = p + d.xy / d.z * .12 - vec2(size.x * .1, -size.y);
      float shadeTop = max(abs(s.x) - .10 + .22 * (s.y - .20), max(.17 - s.y, s.y - .33));
      float foot = max(abs(s.x) - .014 - .035 * step(s.y,.03), max(-s.y, s.y - .18));
      if (foot < 0.) col = vec3(.30,.22,.12) * fall;
      if (shadeTop < 0.) col = mix(vec3(.72,.62,.46) * fall, warm * 2.6, lamp);
    }
    if (shed) {
      // Dust in the corners, and a web nobody has minded.
      float dust = smoothstep(.16,0.,min(size.x - abs(p.x), size.y - abs(p.y)));
      col = mix(col, vec3(.26,.25,.21) * (farmSkyLight * .5 + warm * lamp * .2), .25 + .45 * dust);
    }
    return col;
  }
`
