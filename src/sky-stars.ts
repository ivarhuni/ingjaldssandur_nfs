// The dark of a clear night: stars of every size and colour that twinkle low
// down, and the milky way with its dark river. Linear light, for the shader of
// the sky (sky-grand.ts), which brings `time` and the noise `block`.
export const starsGLSL = /* glsl */`
// Stereographic projection keeps the stars continuous at every heading.
vec3 starField(vec3 d) {
  vec3 sum = vec3(0.);
  vec2 flat_ = d.xz/(1. + d.y);
  for (int layer=0;layer<3;layer++) {
    float size = layer == 0 ? 31. : layer == 1 ? 88. : 205.;
    vec2 grid = size*flat_ + float(layer)*17.3;
    vec3 key = fract(floor(grid).xyx*vec3(.1031,.1030,.0973));
    key += dot(key,key.yxz + 33.33);
    vec3 r = fract((key.xxy + key.yxx)*key.zyx);
    float bright = layer == 0 ? pow(r.z,9.)*7. : layer == 1 ? pow(r.z,13.)*2.6 : pow(r.z,9.)*.85;
    if (bright < .004) continue;
    vec2 p = fract(grid) - (.22 + .56*r.xy);
    float wide = max(fwidth(grid.x),fwidth(grid.y));
    // A cell's edge makes the slope jump: nothing there is wider than a point.
    wide = min(wide,.30);
    float radius = max(layer == 0 ? .009 : .017,wide*.50), q = dot(p,p)/(radius*radius);
    float point = exp(-q)*min(1.,(layer == 0 ? .00016 : .00085)/(radius*radius) + .22);
    // The few great ones spill a little.
    if (layer == 0) point += .010/(1. + q*.6)*smoothstep(.45,.10,length(p));
    float low = 1. - d.y, beat = .5 + .5*sin(time*(4. + 9.*r.x) + 40.*r.y), other = .5 + .5*sin(time*(6.3 + 7.*r.y) + 23.*r.x);
    vec3 tone = mix(vec3(1.,.74,.50),vec3(.62,.78,1.),smoothstep(.08,.70,r.y));
    // Low down there is more air: they flicker, and their colours part.
    tone *= mix(vec3(1.),vec3(.55 + .9*beat,.75 + .5*other,1.45 - .9*beat),.55*low*low);
    sum += tone*point*bright*(1. - .55*low*beat);
  }
  return sum;
}
vec3 milkyWay(vec3 d) {
  const vec3 pole = vec3(.6192,.3595,-.6991), to = vec3(-.5022,.8640,-.0005);
  vec4 wide = textureLod(block,d*.41 + .27,1.), middle = textureLod(block,d*1.15 + .61,0.), fine = textureLod(block,d*3.4 + .13,0.);
  float b = dot(d,pole) + .075*(wide.g - .55) + .030*(middle.b - .5), along = dot(d,to);
  float body = exp(-b*b*46.), halo = exp(-b*b*9.), heart = exp(-(along - .72)*(along - .72)*5.);
  float clumps = smoothstep(.30,.78,middle.g*.55 + fine.g*.45);
  // Dust between us and the far arms: a dark river with branches.
  float dust = smoothstep(.46,.74,middle.b*.55 + fine.b*.30 + .42*exp(-(b - .016)*(b - .016)*420.) - .06)*exp(-b*b*60.);
  vec3 cool = vec3(.50,.66,1.), warm = vec3(1.,.80,.62);
  vec3 light = cool*halo*.20 + mix(cool,warm,.25 + .65*heart*body)*body*(.30 + 1.15*clumps)*(.75 + .9*heart);
  return light*(1. - .86*dust);
}
vec3 stars(vec3 d) {
  vec3 way = milkyWay(d);
  // It is made of stars too small to part: more of them stand there.
  return (starField(d)*(.75 + .8*way.g) + way*.030)*smoothstep(.015,.26,d.y);
}
`
