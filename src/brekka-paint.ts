// High uses the same nearby surface draw as the other presets. Distances
// to joinery are in metres. The breaks in the whitewash, chalked board
// edges and thin water marks are interpretations of working-era paint.
const walls = /* glsl */ `
  bool shed = vFinish.x > 4.5;
  vec2 delta = vec2(abs(st.x),abs(st.y-vFinish.y)) - vFinish.zw;
  float gap = length(max(delta,0.));
  float under = vFinish.y-vFinish.w-st.y;
  float sill = (1.-smoothstep(-.04,.16,delta.x)) * smoothstep(-.03,.04,under);
  float sillShade = sill * (1.-smoothstep(.02,.33,under));
  float trim = .31*(1.-smoothstep(.0,.086,gap)) + .16*(1.-smoothstep(.0,.32,gap));
  // The fascia of the house drops 38 cm below the hip. On the low
  // wings the gutter sits directly at the top of the cast wall.
  float above = max(.0,-st.y-(shed ? .09 : .38));
  float eave = .32*(1.-smoothstep(.0,.15,above)) + .34*(1.-smoothstep(.0,.66,above));
  float base = vWall.y - (shed ? 0. : .33);
  float contact = 1.-smoothstep(.0,.18,base);
  float splash = 1.-smoothstep(.03,.54,base + .103*wash + .071*streak + .031*fine);
  float trail = abs(delta.x + .02 + .045*wash);
  float runoff = smoothstep(.02,.11,under) * (1.-smoothstep(.16,.96,under))
    * (1.-smoothstep(.0,.088,trail)) * (.66 + .42*streak + .33*wash);
  float paint = (shed ? .21 : .094)*wash + .095*fine + (.072+.047*wet)*streak;
  float shade = (1.-trim)*(1.-eave)*(1.-.42*sillShade)*(1.-(.17+.16*wet)*runoff);
  if (shed) {
    // Whitewashed cast walls, not extra openings. Carry each formwork
    // joint across adjacent quads, right up to the real cuts for doors.
    float x = vWall.x + .16;
    float lift = vWall.y - .41;
    float span = floor(x / 3.1);
    float casting = textureLod(map,(vec2(span,23.)+.5)/128.,0.).r-.5;
    float seam = joint(x,3.1,.54,.038);
    float washLine = smoothstep(.09,.61,lift+.085*wash);
    float jointShade = 1.-smoothstep(.018,.23,abs(lift));
    float foot = smoothstep(-.046,.026,lift);
    float run = 1.-smoothstep(.08,1.43,above-.34*wash-.21*streak);
    paint += .16*casting + .047*streak - run*(.084-.28*streak);
    shade *= seam * joint(lift,1.91,.18,.022);
    shade *= (.67+.33*foot) * (1.-.16*jointShade) * (.83+.17*washLine);
  }
  float damp = shed ? .27 : .082;
  outgoingLight *= (1.+paint) * shade * (1.-(shed ? .46 : .18)*contact);
  outgoingLight *= 1.-vec3(.86,.84,1.) * damp*splash*(1.+.3*wet);
  outgoingLight += skyTint * (.011+wet*.054) * glancing*glancing * shade;
`

const boards = /* glsl */ `
  if (vFinish.x > 8.5) {
    // Satin enamel on the two entrances. Keep the leaf behind the glass,
    // bright metal handle, lower field and kick plate of the solid model.
    vec2 gap = vFinish.yz-abs(st);
    float surround = smoothstep(.0,.106,min(gap.x,gap.y));
    float glass = length(max(abs(st-vec2(.0,vFinish.w))-vec2(.191,.442),0.));
    float panel = length(max(abs(st+vec2(.0,.506))-vec2(.32,.285),0.));
    float relief = smoothstep(.0,.065,min(glass,panel));
    float clear = (.56+.44*surround)*(.66+.34*relief);
    float glaze = .22+.78*glancing*glancing;
    outgoingLight *= clear*(1.+.064*wash+.083*streak+.039*fine);
    outgoingLight += skyTint * (.031+.098*wet)*glaze*clear;
  } else if (vFinish.x > 7.5) {
    // Each gable follows its own pitched bargeboards. Only the lower
    // sheep ranges have a vent casting a shadow over the paint.
    float upper = vFinish.z*(1.-abs(st.x)/vFinish.y) - st.y;
    float verge = 1.-smoothstep(.04,.4,upper);
    float vent = length(max(vec2(abs(st.x)-.33,abs(st.y-.48*vFinish.z)-.42),0.));
    float louvre = (1.-smoothstep(.0,.22,vent))*vFinish.w;
    outgoingLight *= (1.-.49*verge) * (1.-.35*louvre) * (1.+.127*wash+.12*streak+.074*fine);
    outgoingLight *= joint(st.x,.145,.23,.014);
  } else {
    // The tall sliding leaves stand proud of the concrete. The other
    // doors are in shade along the recessed jambs and below their tracks.
    float head = vFinish.y - st.y;
    float jamb = vFinish.z - abs(st.x);
    float reveal = (1.-smoothstep(.0,.165,jamb)) * (vFinish.w > 1.5 ? .18 : .53);
    float lintel = 1.-smoothstep(.02,.47,head);
    float boot = 1.-smoothstep(.076,.51,st.y+.123*wash+.076*streak);
    float plank = floor(st.x/.146);
    float leaf = textureLod(map,(vec2(plank,floor(vWall.x-st.x+.5))+.5)/128.,0.).r;
    float visible = 1.-smoothstep(.043,.109,plankPixel);
    float fade = .17*wash + .24*streak + .33*(leaf-.5)*visible + .097*fine;
    float seam = joint(st.x,.146,.53,.018);
    if (vFinish.w > 1.5) {
      // Raised cover strips on the hay doors shade the boards beside them.
      float edge = abs(fract(st.x/.292+.5)-.5)*.292;
      float batten = (1.-smoothstep(.018,.079,edge))*(1.-smoothstep(.04,.137,plankPixel));
      seam *= (1.-.41*batten) * (.48+.52*smoothstep(.009,.099,abs(st.x)));
    }
    float wear = smoothstep(.18,.41,fade+.37*streak) * (.07+.23*boot);
    outgoingLight *= seam*(1.+fade) * (1.-reveal) * (1.-.46*lintel) * (1.-.43*boot);
    outgoingLight += skyTint * (.019+.098*wet) * glancing*glancing;
    outgoingLight += diffuseColor.rgb * wear;
  }
`

export const brekkaPaint = { walls, boards }
