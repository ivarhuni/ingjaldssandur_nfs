import { type Material, Vector4 } from 'three'

export interface Cabin {
  belt: number, height: number, gutter: number, cowl: number, deck: number,
  roofF: number, roofR: number, pillar: number, backlitHatch?: boolean
}

// Four panes share an opaque draw with the lamp cups and exhaust trim.
// Project the view through each pane in the sprung shell's coordinates.
// No scene copy, transparent ordering or meshes behind the painted shell.
const shared = /* glsl */`
  varying vec4 panePoint;
  varying vec3 paneSight;
`
const project = /* glsl */`
  #include <begin_vertex>
  // Windscreen, side pair and tail are separate grids. Their normals
  // never cross the threshold, so the selector stays flat over each pane.
  float pane = abs(normal.x) > .45 ? 2. : position.z > 0. ? 3. : 1.;
  panePoint = vec4(position, uv.x < 1. ? 0. : pane);
  paneSight = (modelViewMatrix * vec4(position,1.)).xyz * mat3(modelViewMatrix);
`
const interior = /* glsl */`
  #define CABIN_GLASS
  uniform vec4 cabinBox;   // half-width, height above belt, cowl and tail
  uniform float backlitHatch;
  uniform vec4 cabinSeats; // belt, B pillar, front and rear seat stations

  // Project each pair into a vertical plane across the sight line. The
  // projected width and the distance to each cushion vary with viewing angle.
  // At grazing angles the narrow ends of the head restraints come into view.
  vec2 seatRow(vec3 p, vec3 slope, float station, float lift, float aa) {
    vec2 delta = vec2(-p.x,station - p.z);
    vec2 across = vec2(slope.z,-slope.x);
    vec2 offset = vec2(-1.,1.) * (.56 * cabinBox.x);
    vec2 distanceAlong = dot(delta,slope.xz) + offset*slope.x;
    vec2 x = abs(dot(delta,across) + offset*across.x);
    vec2 y = p.y + distanceAlong*slope.y - lift;
    float side = abs(slope.z);
    float width = .069 + .056*side;
    vec2 dx = max(x - (width - .037),0.);
    vec2 dy = max(abs(y) - .048,0.);
    vec2 cushion = sqrt(dx*dx + dy*dy) - .037;
    vec2 rails = max(abs(x-.058*side)-.007,abs(y+.114)-.036);
    vec2 bolster = max(y+.124 + 2.94*x*x, x-(.076+.148*side));
    vec2 seam = max(-distanceAlong,min(cushion,min(rails,bolster)));
    // Light cannot pass straight through the lower cabin. Fade each
    // seat separately as its projected height falls behind the door.
    vec2 cover = (1.-smoothstep(-aa,aa,seam)) * smoothstep(-.071,.031,y+lift);
    vec2 rim = (1.-smoothstep(.002,.015+aa,abs(seam+.009))) * cover;
    return vec2(max(cover.x,cover.y),max(rim.x,rim.y));
  }

  vec3 cabinLight(vec3 surface, vec3 ambient, float transmission) {
    vec3 p = panePoint.xyz;
    p.y -= cabinSeats.x;
    float lengthXZ = max(.01,length(paneSight.xz));
    vec3 slope = paneSight / lengthXZ;
    float aa = .005 + .0013 * lengthXZ;
    float height = cabinBox.y;

    if (panePoint.w > 2.5) {
      // The rear shelf hides the lower cabin. Trace through the tail
      // glass to the two padded head restraints and their short struts.
      // Keep the sky unbroken elsewhere, including behind the heater wires.
      float depth = (cabinSeats.w-p.z) / min(-.08,slope.z);
      vec2 bench = p.xy + slope.xy*depth;
      vec2 pad = vec2(abs(bench.x)-.50*cabinBox.x,bench.y-.25*height);
      float seam = length(max(abs(pad)-vec2(.078,.036),0.)) - .042;
      float steel = max(abs(abs(pad.x)-.061)-.007,abs(pad.y+.104)-.029);
      float cover = 1.-smoothstep(-aa,aa,min(seam,steel));
      float piping = 1.-smoothstep(.003,.016+aa,abs(seam+.006));
      float rim = piping * smoothstep(-.01,.067,pad.y);
      float shelf = 1.-smoothstep(.011,.048,abs(bench.y-.007));
      float view = smoothstep(.15,.54,-slope.z) * transmission;
      float peak = max(max(surface.r,surface.g),surface.b);
      float shadow = cover * (1.-smoothstep(.14,.64,peak));
      vec3 glass = surface * (1.-view*(.63*shadow+.071*shelf))
        + view*ambient*(.25*rim + .065*shelf);
      if (backlitHatch>.5) {
        // A soft band of daylight falls between the rear headrests. The
        // two supports and the shelf should remain in shadow under it.
        float heightAtGlass = bench.y / height;
        float aperture = smoothstep(.035,.27,heightAtGlass) * (1.-smoothstep(.49,.76,heightAtGlass));
        float opening = aperture * (1.-smoothstep(.51,.84,abs(bench.x)/cabinBox.x));
        vec3 spill = ambient * vec3(.71,.91,1.22) + vec3(.007,.011,.016);
        glass += spill * view * ((.78*opening+.12)*(1.-.95*cover)+.64*rim+.22*shelf);
      }
      return glass;
    }

    // The opposing window vanishes past the door frames or below the
    // belt line. Leave a dark pillar and a soft return from the dash.
    vec2 span = vec2(cabinBox.x - sign(slope.x)*p.x,
      slope.z < 0. ? p.z - cabinBox.z : cabinBox.w - p.z) / max(abs(slope.xz),vec2(.001));
    vec3 hit = p + slope * min(span.x,span.y);
    float frame = max(cabinBox.x - abs(hit.x),min(hit.z-cabinBox.z,cabinBox.w-hit.z));
    float upright = abs(hit.z - cabinSeats.y - .16*hit.y);
    float opening = smoothstep(.026,.081,hit.y) * (1.-smoothstep(height-.143,height-.081,hit.y));
    opening *= smoothstep(.068,.143,frame) * smoothstep(.03,.079,upright);
    float shelf = 1.-smoothstep(.044,.49,abs(hit.y+.205));
    float flank = 1.-smoothstep(cabinBox.x*.55,cabinBox.x,abs(p.x));
    vec2 front = seatRow(p,slope,cabinSeats.z,.45*height,aa);
    vec2 rear = seatRow(p,slope,cabinSeats.w,.318*height,aa);
    vec2 seat = max(front,rear);
    float light = mix(.126 + (.22+.32*flank)*shelf + 1.08*opening,.046,seat.x) + .164*seat.y;
    vec3 shellLight = vec3(0.);
    #if NUM_POINT_LIGHTS == 0
      // The workshop has an empty driver's seat. On the course a helmet,
      // dark visor and shoulders sit forward of the left-hand head restraint.
      vec2 centre = vec2(-.51*cabinBox.x,cabinSeats.z-.18) - p.xz;
      float along = dot(centre,slope.xz);
      float lateral = dot(centre,vec2(slope.z,-slope.x));
      float driverY = p.y + along*slope.y;
      float elevation = driverY - .46*height;
      vec2 shell = vec2(lateral,elevation*.91);
      float helmet = length(shell) - .135;
      float shoulder = max(elevation+.129+1.1*lateral*lateral,abs(lateral)-.239);
      float silhouette = 1.-smoothstep(-aa,aa,max(-along,min(helmet,shoulder)));
      float visor = (1.-smoothstep(.023,.044,abs(elevation-.006))) * smoothstep(-.4,.49,slope.z);
      float crown = smoothstep(.015,.131,elevation);
      // Cream crown with an orange band and a rolled, reflective visor.
      // Keep the driver readable through the tinted windscreen on approach.
      float lip = 1.-smoothstep(.003,.013+aa*.34,abs(elevation-.038+.67*lateral*lateral));
      float stripe = 1.-smoothstep(.008,.032+aa*.36,abs(lateral+.044));
      float driver = .033 + .109*crown + .065*(1.-visor);
      silhouette *= smoothstep(-.071,.031,driverY);
      float occupant = silhouette*(1.-rear.x*smoothstep(-.2,.42,-slope.z));
      light = mix(light,driver,occupant);
      vec3 enamel = mix(vec3(1.66,1.68,1.53),vec3(2.7,.52,.12),stripe);
      float cheek = smoothstep(-.114,-.06,elevation);
      vec3 helmetLight = enamel*(.36+.64*crown)*cheek*(1.-visor);
      shellLight = occupant*ambient*(helmetLight+vec3(.57,.91,1.27)*lip);
    #endif
    // Let white specular returns sit on top of the tinted glass.
    float peak = max(max(surface.r,surface.g),surface.b);
    vec3 reflection = surface*(.49+.51*smoothstep(.076,.51,peak));
    transmission *= .82 + .18*smoothstep(.07,.255,p.y);
    if (panePoint.w > 1.5) {
      // Temper the broad reflection across the side windows. The far
      // belt moulding and door pillar catch diffuse light below it.
      float belt = 1.-smoothstep(.006,.033,abs(hit.y-.051));
      float jamb = 1.-smoothstep(.008,.036,abs(upright-.062));
      light += (.29*belt + .23*jamb*opening) * (1.-seat.x);
      reflection *= .42 + .48*smoothstep(.42,1.4,peak);
      transmission *= 1.19;
    }
    return mix(surface,reflection + ambient*light + shellLight,transmission);
  }
`

export function installCabin(shader: Parameters<Material['onBeforeCompile']>[0], cabin: Cabin) {
  const { belt, height, gutter, cowl, deck, roofF, roofR, pillar } = cabin
  const front = (cowl + roofF) * .5, tail = (deck + roofR) * .5
  shader.uniforms.cabinBox = {value: new Vector4(gutter + .077, height - belt, front, tail)}
  shader.uniforms.backlitHatch = {value: Number(!!cabin.backlitHatch)}
  shader.uniforms.cabinSeats = {value: new Vector4(belt, pillar, pillar - .091, Math.min(1.125, roofR + .072))}
  shader.vertexShader = shared + shader.vertexShader.replace('#include <begin_vertex>', project)
  shader.fragmentShader = shared + interior + shader.fragmentShader
}
