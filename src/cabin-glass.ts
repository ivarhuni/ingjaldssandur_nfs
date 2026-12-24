import { type Material, MathUtils, Vector4 } from 'three'
import type { DriverId } from './driver-roster'

type Point=[number,number,number]
/**
 * The surfaces a cabin is made of, in the shell's coordinates, so an interior
 * can follow them exactly. Shares run 0..1, out is in metres.
 */
export interface Glasshouse {
  /** A side: u from the windscreen to the tail, v from the belt to the gutter. */
  side(s:number,u:number,v:number,out?:number):Point
  /** The windscreen (e = -1) or the tail (e = 1): x across, -1..1, and v up. */
  screen(e:number,x:number,v:number,out?:number):Point
  roof(x:number,u:number):Point
  /** Where the glass itself lies in those shares: a point (0..1, 0..1) of a pane. */
  window(u:number,v:number):readonly [number,number]
  pane(e:number,u:number,v:number):readonly [number,number]
  /** The posts between the side windows: d metres aft of the middle, at height v. */
  posts:readonly {wide:number, at(d:number,v:number):number}[]
  /** Height of the lid the cabin stands on. */
  sill(z:number):number
}

export interface Cabin {
  belt: number, height: number, gutter: number, cowl: number, deck: number,
  roofF: number, roofR: number, pillar: number, backlitHatch?: boolean,
  /** 1 while the driver is out of the seat: the painted helmet leaves the glass. */
  away?: { value: number }
  driver?: DriverId
  house?: Glasshouse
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
  // The close glass follows its sprung parent. The single-draw rival
  // carries the same rigid transform separately in the vertex shader.
  vec3 cabinEye = -modelViewMatrix[3].xyz * mat3(modelViewMatrix);
  #ifdef RIVAL_PANELS
    cabinEye = (cabinEye-rivalBody[3].xyz) * mat3(rivalBody);
  #endif
  paneSight = position - cabinEye;
`
const interior = /* glsl */`
  #define CABIN_GLASS
  uniform vec4 cabinBox;   // half-width, height above belt, cowl and tail
  uniform float backlitHatch;
  uniform float cabinAway; // the driver leans out of the window or stands beside the car
  uniform vec4 cabinDriver; // head centre above belt, portrait (helmet, boy, grandfather)
  uniform vec4 cabinHead; // side radii, extra width and lift through the hatch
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

  #if NUM_POINT_LIGHTS == 0
  // Trace the sight line to a head-sized ellipsoid in the seat. Its
  // local normal keeps the visor and parting in the same place as the
  // camera orbits through a three-quarter view.
  vec4 driverLight(vec3 p, vec3 slope, float aa, float back) {
    vec3 d = p - cabinDriver.xyz;
    bool family = cabinDriver.w > .5;
    bool child = cabinDriver.w == 1.;
    // Looking through the hatch compresses the depth of the view.
    // Counter its vertical stretch about the *crown*, so the hair still
    // clears the seal and the collar clears the nearer seat back.
    float width = cabinHead.x + cabinHead.z*back;
    float scale = cabinHead.y - cabinHead.w*back;
    d.y -= cabinHead.w*back;
    vec3 size = vec3(width,scale,width+.012);
    vec3 q = d / size;
    vec3 ray = slope / size;
    if (family) {
      // The left crest of the wave sits above the short right part.
      q.y += .078*q.x;
      ray.y += .078*ray.x;
    }
    ray = normalize(ray);
    float along = -dot(ray,q);
    vec3 nearest = q + max(0.,along)*ray;
    float r2 = dot(nearest,nearest);
    float edge = aa / width;
    float head = 1.-smoothstep(1.-edge,1.+edge,r2);
    float across = dot(d.xz,vec2(slope.z,-slope.x));
    float y = d.y-dot(d.xz,slope.xz)*slope.y;
    float reach = child ? .207 : .237;
    float arm = abs(across)/reach;
    float coat = y + scale*.71 + (.063+.036*arm)*arm*arm;
    float shoulders = 1.-smoothstep(-aa,aa,max(coat,abs(across)-reach));
    shoulders *= step(0.,along);
    // Rolled collar and the sloping light panel on each shoulder.
    vec3 suit = child ? vec3(.035,.37,1.32) : vec3(1.13,.085,.074);
    vec3 trim = child ? vec3(.11,1.56,2.65) : vec3(2.06,1.49,1.07);
    float seam = 1.-smoothstep(.008,.016+aa,abs(coat+.023));
    vec3 lit = mix(suit*(1.18-.77*arm),trim,seam*smoothstep(.33,.74,arm));
    // The ear tips break the rear silhouette at the temples. They
    // rotate out of profile as the view moves to the side glass.
    vec3 skin = vec3(2.24,1.14,.63);
    if (family && along > 0.) {
      vec2 ear = vec2(abs(across)-.979*width,(y+.155*scale)*.71);
      float rim = (1.-smoothstep(.013-aa,.017+aa,length(ear))) * smoothstep(.57,.93,abs(slope.z));
      lit = mix(lit,skin*.81,rim);
      shoulders = max(shoulders,rim);
    }
    if (head > 0.) {
      vec3 n = nearest - ray*sqrt(max(0.,1.-r2));
      float top = smoothstep(-.84,.87,n.y);
      vec3 colour;
      if (family) {
        float temple = smoothstep(-.72,.15,n.z);
        float part = n.x + .42*n.y - .38;
        float fringe = .31 + .15*n.x + .17*exp(-36.*part*part);
        float nape = -.52 + .39*n.x*n.x + .086*sin(10.*n.x+1.);
        float line = mix(fringe,nape,temple);
        float hair = smoothstep(line-edge,line+edge,n.y);
        vec3 wave = child ? vec3(2.78,1.62,.425) : vec3(.58,.24,.094);
        float locks = n.y + .39*n.x - .45*n.x*n.x;
        float tip = smoothstep(.28,.85,locks) * (1.-smoothstep(.34,.9,n.x));
        wave += (child ? vec3(1.52,1.46,1.18) : vec3(.59,.45,.38))*tip;
        // Cropped sides and a shaded neckline beneath the brushed wave.
        wave *= (.32+.68*smoothstep(-.56,.27,n.y)) * (1.-.62*smoothstep(.66,.99,abs(n.x)));
        wave *= 1.-.52*(1.-smoothstep(.01,.13,abs(part)))*top*(1.-temple);
        vec2 ear = vec2(n.z+.04,(n.y+.18)*.77);
        hair *= smoothstep(.118,.184+edge,length(ear));
        if (n.z < -.41) {
          // Blue eyes under shallow brows, nose shadow and a closed smile.
          vec2 eye = vec2(abs(n.x)-.37,n.y+.052);
          float iris = length(eye);
          float brow = max(abs(eye.y-.18+.35*eye.x*eye.x),abs(eye.x)-.13);
          float smile = max(abs(n.y+.48-.61*n.x*n.x),abs(n.x)-.242);
          float nose = length((n.xy-vec2(.018,-.27))*vec2(.82,1.));
          float ink = 1.-smoothstep(.012,.038+.35*edge,min(brow,smile));
          skin *= 1.-.32*(1.-smoothstep(.018,.078+edge,nose));
          skin = mix(skin,vec3(3.,2.65,2.29),1.-smoothstep(.044,.085+edge,length(eye*vec2(.57,1.))));
          skin = mix(skin,vec3(.035,.17,.28),1.-smoothstep(.03,.068+.53*edge,iris));
          skin *= 1.-.93*ink;
        }
        colour = mix(skin,wave,hair);
      } else {
        float visor = (1.-smoothstep(.18,.28,abs(n.y-.02))) * (1.-smoothstep(-.22,.22,n.z));
        float stripe = 1.-smoothstep(.09,.21,abs(n.x+.32));
        vec3 enamel = mix(vec3(1.45,1.48,1.41),vec3(2.7,.52,.12),stripe);
        colour = mix(enamel,vec3(.024,.086,.145),visor);
      }
      lit = mix(lit,colour*(.48+.57*top+.17*max(0.,-n.x)),head);
    }
    return vec4(lit,max(head,shoulders));
  }
  #endif

  vec3 cabinLight(vec3 surface, vec3 ambient, float transmission) {
    vec3 p = panePoint.xyz;
    p.y -= cabinSeats.x;
    float lengthXZ = max(.01,length(paneSight.xz));
    vec3 slope = paneSight / lengthXZ;
    float aa = min(.030,.004 + .0012 * lengthXZ);
    float height = cabinBox.y;
    // Compress only the vertical parallax through the raked tail glass:
    // otherwise the chase lens looks straight down at the parcel shelf.
    // Keep the full horizontal separation of both rows on a slide.
    float back = smoothstep(.38,.96,-slope.z);
    slope.y = mix(slope.y,slope.y/(1.+36.*abs(slope.y)),back);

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
    vec2 front = seatRow(p,slope,cabinSeats.z,.316*height,aa);
    vec2 rear = seatRow(p,slope,cabinSeats.w,.218*height,aa);
    vec2 seat = max(front,rear);
    float light = mix(.126 + (.22+.32*flank)*shelf + 1.08*opening,.046,seat.x) + .164*seat.y;
    if (panePoint.w > 2.5) {
      // Sky in the far windscreen, dark uprights, and light raking the
      // shelf through the two openings either side of the restraints.
      float windowY = hit.y / height;
      float glow = smoothstep(.018,.32,windowY)*(1.-smoothstep(.58,.94,windowY));
      light += (.43+.43*backlitHatch) * glow * (1.-seat.x);
      // The parcel shelf shades the lower part of the opposite window.
      // Leave the restraints, seated driver and sky reflection at full contrast.
      light *= 1.-.24*(1.-smoothstep(.28,.57,windowY))*(1.-seat.x);
      light += .4*seat.y;
      transmission *= smoothstep(.05,.47,-slope.z);
    }
    vec3 shellLight = vec3(0.);
    float occupied = 0.;
    #if NUM_POINT_LIGHTS == 0
      // A restraint between this pane and the driver occludes the jacket
      // and the lower part of the head. Leave the workshop car unoccupied.
      vec4 pilot = driverLight(p,slope,aa,back);
      occupied = pilot.a * (1.-cabinAway) * (1.-seat.x*smoothstep(.0,.38,-slope.z));
      light *= 1.-occupied;
      float exposure = cabinDriver.w > .5 ? 2.36 : 1.;
      shellLight = exposure*occupied*pilot.rgb*max(ambient,vec3(.056,.052,.052));
    #endif
    // Let white specular returns sit on top of the tinted glass.
    float peak = max(max(surface.r,surface.g),surface.b);
    vec3 reflection = surface*(.49+.51*smoothstep(.076,.51,peak))*(1.-.43*occupied);
    transmission *= .82 + .18*smoothstep(.07,.255,p.y);
    if (panePoint.w > 2.5) {
      reflection *= .54 + .42*smoothstep(.18,.91,peak);
      transmission *= 1.27;
    } else if (panePoint.w > 1.5) {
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
  shader.uniforms.cabinAway = cabin.away ??= {value: 0}
  shader.uniforms.cabinSeats = {value: new Vector4(belt, pillar, pillar - .091, Math.min(1.125, roofR + .072))}
  const portrait = cabin.driver === 'aron' ? 1 : cabin.driver === 'joi' ? 2 : 0
  // With the smaller child on a booster, both crowns stay just below
  // the hatch seal, even on the low CX-3 and Legacy roof lines.
  const lift = (height - belt) * (portrait === 1 ? .445 : .47)
  shader.uniforms.cabinDriver = {value: new Vector4(-.51 * (gutter + .077), lift, pillar - .271, portrait)}
  // Tall, upright vans and the Series III stretch the image less than
  // a low, raked hatch. Calibrate once per shell, outside the fragment.
  const stretch = 1 - .46 * MathUtils.smoothstep(height - belt, .51, .60)
  shader.uniforms.cabinHead = {value: new Vector4(portrait === 1 ? .112 : .125, portrait === 1 ? .134 : .143,
    .028 * stretch, .055 * stretch)}
  shader.vertexShader = shared + shader.vertexShader.replace('#include <begin_vertex>', project)
  shader.fragmentShader = shared + interior + shader.fragmentShader
}
