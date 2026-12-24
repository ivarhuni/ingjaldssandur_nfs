// Water on a window, for the shader of the windscreen and of the side windows.
// p is a place on the glass in metres, dry the seconds since it was wiped.
export const water=/* glsl */`
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
  vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q += dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
  // Beads: xy the slope of the water, z its cover.
  vec3 beads(vec2 p, float size, float dry, float seed) {
    vec2 cell = floor(p/size), at = fract(p/size)-.5;
    vec2 r = hash2(cell+seed);
    float born = .10+.95*hash(cell*1.7+seed), grown = smoothstep(born,born+.35,dry)*step(.32,r.x+.2*r.y);
    vec2 d = at-(r-.5)*.52;
    float big = mix(.11,.30,hash(cell+seed+7.))*grown;
    if (big < .02) return vec3(0.);
    d.x *= 1.+.25*r.y;
    float far = length(d)/big;
    return vec3(d/big,smoothstep(1.,.80,far));
  }
  // Runners along y: the wind pushes them on and they leave a broken trail. gone is how far it has carried them by now.
  vec3 runner(vec2 p, float dry, float gone, float wind) {
    vec2 size = vec2(.036,.23);
    float lane = floor(p.x/size.x);
    p.y -= gone*(.6+.8*hash(vec2(lane,3.)))+hash(vec2(lane,9.));
    vec2 cell = vec2(lane,floor(p.y/size.y)), at = vec2(fract(p.x/size.x)-.5,fract(p.y/size.y));
    vec2 r = hash2(cell+41.);
    if (r.x < .45) return vec3(0.);
    float bend = .16*sin(at.y*9.+r.y*6.)+.05*sin(at.y*31.), x = at.x-(r.y-.5)*.4-bend*.5;
    float head = wind > 0. ? .86 : .14, along = (at.y-head)*size.y/size.x;
    float drop = smoothstep(1.,.75,length(vec2(x,along*.8))/.17);
    float tail = (wind > 0. ? smoothstep(.0,.8,at.y)*step(at.y,head) : smoothstep(1.,.2,at.y)*step(head,at.y))*smoothstep(.055,.02,abs(x))*step(.3,hash(vec2(lane,floor(at.y*26.))+cell.y));
    float cover = max(drop,tail*.7)*smoothstep(.12,.4,dry);
    return vec3(vec2(x/.17,drop > tail ? along*.8/.17 : 0.),cover);
  }
  // A drop is a small lens: it holds the world upside down.
  vec3 throughDrop(vec2 slope, vec3 sky, vec3 ground, vec3 sun) {
    float far = min(1.,length(slope)), flip = smoothstep(-.55,.55,-slope.y);
    return mix(ground*.55,sky*1.05,flip)*(1.-.55*smoothstep(.62,1.,far))+(sky*1.6+sun*.8)*smoothstep(.34,.12,length(slope-vec2(-.28,.36)));
  }
`
