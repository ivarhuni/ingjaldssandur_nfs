import { fastNormals } from './fast-normals'
import * as T from 'three'
import { airstrip } from './airstrip'
import { flightPrizes, silkJump, type FlightPrize } from './flight-prizes'
import { Craft, ink, coral, gold, snow } from './race-festival-kit'
import { jumpLip, rampArcs, rampRise } from './race-jumps'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'

const chevronSpan = .73 // fraction of the deck half-width

function rampHalf(track:Track, start:number) {
  const runway = track.id==='airport' && start < airstrip.length-airstrip.start
  return runway ? airstrip.width/2+.35 : track.width/2+1.53
}

// The festival kit batches the frame, reflectors and all the lamps into
// the same draw. Only the top of the deck carries the non-slip print.
function finish(silkLane:T.Vector2) {
  const material = new T.MeshStandardMaterial({vertexColors:true, roughness:.46, metalness:.24})
  material.customProgramCacheKey = () => 'jump-deck'
  material.onBeforeCompile = shader => {
    shader.uniforms.silkLane = {value:silkLane}
    const varyings = 'varying vec4 lamps; varying vec2 deckUV;\n'
    shader.vertexShader = varyings+'attribute vec4 silk;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', /* glsl */`
        #include <begin_vertex>
        lamps=silk;
        deckUV=uv;
      `)
    shader.fragmentShader = varyings+'uniform vec2 silkLane;\n'+shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
        #include <color_fragment>
        totalEmissiveRadiance+=lamps.rgb;
        if(lamps.a!=0.) {
          float across=deckUV.x*2.-1.;
          float x=abs(across);
          float along=deckUV.y;
          float ax=clamp(fwidth(x)*.5,.0004,.04);
          vec3 black=vec3(.004,.012,.025);
          vec3 amber=vec3(1.,.38,.016);
          vec3 white=vec3(1.,.94,.73);
          // Recessed joints, fasteners and raised diamond tread. Fade the
          // fine relief to the panel colour before it shimmers in motion.
          vec2 panel=deckUV*vec2(8.,12.);
          float aa=clamp(max(fwidth(panel.x),fwidth(panel.y))*.5,.001,.15);
          vec2 joint=abs(fract(panel+.5)-.5);
          float edge=min(joint.x,joint.y);
          float detail=1.-smoothstep(.017,.068,aa);
          vec2 tread=abs(fract(vec2(panel.x+panel.y,panel.x-panel.y)*13.)-.5);
          float rib=smoothstep(.32,.46,max(tread.x,tread.y))*(1.-smoothstep(.003,.023,aa));
          float seam=1.-smoothstep(.01-aa,.01+aa,edge);
          float pin=1.-smoothstep(.019-aa,.019+aa,length(joint-.061));
          diffuseColor.rgb*=1.+.34*rib-.66*seam*detail;
          diffuseColor.rgb+=vec3(.29,.31,.32)*pin*detail;

          // Four broad climbing chevrons, with a lit ivory leading edge.
          // Amber separates the jump from the narrower cyan speed lanes.
          float stripe=along*4.+x*.54;
          float w=clamp(fwidth(stripe)*.5,.001,.095);
          float line=fract(stripe)-.705;
          float span=1.-smoothstep(${chevronSpan}-ax,${chevronSpan}+ax,x);
          float frame=span*(1.-smoothstep(.159-w,.159+w,abs(line)));
          float face=span*(1.-smoothstep(.128-w,.128+w,abs(line)));
          float tip=smoothstep(.067-w,.067+w,line);
          vec3 paint=mix(vec3(.88,.055,.004),amber,smoothstep(-.12,.06,line));
          paint=mix(paint,white,tip);
          // Carry the ivory tip back to a warm gold bevel on the side
          // that catches both outer pins. Leave the other arm intact.
          float gleam=smoothstep(abs(lamps.a)-ax,abs(lamps.a)+ax,across*sign(lamps.a));
          vec3 gilt=mix(vec3(1.,.64,.09),white,smoothstep(-.13-w,-.078+w,line));
          paint=mix(paint,gilt,gleam);
          diffuseColor.rgb=mix(mix(diffuseColor.rgb,black,frame),paint,face);
          totalEmissiveRadiance+=paint*face*mix(.44+.65*tip,1.09,gleam);

          // Only the plain apron has lamps.a == 1. Keep the knots in the
          // last open panel between arrows, inside both hazard bands.
          if(silkLane.y>=0. && lamps.a>.999 && x<.77 && stripe<3.55) {
            float split=silkLane.x;
            float lane=sign(across)*step(split,x);
            float bit=lane<0.?1.:lane>0.?4.:2.;
            float won=mod(floor(silkLane.y/bit),2.);
            float centre=lane*(split+.77)*.5;
            // Two lanes split the deck at the centre line and share it out.
            float radius=.90*(split>0. ? min(split,(.77-split)*.5) : .23);
            float full=split>0. ? 7. : 5.;
            vec2 p=vec2((across-centre)/radius,(stripe-3.205)/.29);
            float blur=clamp(max(ax/radius,w/.29),.009,.21);
            vec3 dye=lane<0.?vec3(.98,.008,.138):lane>0.?vec3(.004,.76,.88):vec3(1.,.62,.009);
            if(silkLane.y==full) {
              vec3 pearl=.57+.43*cos(3.8*p.x+2.*stripe+vec3(.1,2.2,4.3));
              dye=mix(dye,pearl,.52);
            }
            // From the second approach, follow the broad, bright threads
            // to the missing colours. Keep a cream tick on each collected bow.
            bool choosing=silkLane.y>0. && silkLane.y<full;
            bool openBow=choosing && won==0.;
            bool kept=choosing && won==1.;
            float stem=.12+.22*(1.-cos((3.2-stripe)*3.6));
            float thread=abs(abs(p.x)-stem);
            float strand=openBow ? .105 : .064;
            float tail=(1.-smoothstep(strand-blur,strand+blur,thread))*
              smoothstep(.05,openBow ? .4 : 1.8,stripe)*(1.-smoothstep(3.05,3.2,stripe))*(1.-frame);
            vec3 yarn=kept ? .42*dye : mix(dye,white,.8*won*smoothstep(.04,.22,p.x));
            diffuseColor.rgb=mix(diffuseColor.rgb,yarn,.72*tail);
            totalEmissiveRadiance+=yarn*tail*(kept ? 0. : openBow ? .82 : .29);

            if(stripe>2.86) {
              // Rounded loops, folded diamonds and double petals. Each
              // silhouette works without colour, including at night.
              float wing=abs(p.x);
              vec2 q=vec2((wing-.53)*2.12,(p.y-.14*wing)/(.49+.48*wing));
              float bow=length(q);
              if(lane==0.) bow=abs(q.x)+.86*abs(q.y);
              if(lane>0.) bow=length(vec2(q.x,(abs(q.y)-.46)*1.85));
              float braid=abs(bow-.67)-.31;
              // Stretch the inset along the slope so it still reads as a
              // check when the low bumper view foreshortens the apron.
              vec2 inset=p*mix(vec2(1.),vec2(1.25,.65),won);
              float knot=length(inset)-mix(.335,.57,won);
              float shape=min(braid*.54,knot);
              float border=(1.-smoothstep(.112-blur,.112+blur,shape))*(1.-frame);
              float hem=(1.-smoothstep(.06-blur,.06+blur,shape))*(1.-frame);
              float fill=1.-smoothstep(-blur,blur,shape);
              float fold=smoothstep(-.16,.16,p.y+.18*p.x);
              vec3 cloth=dye*mix(.59,1.,fold);
              cloth=mix(cloth,mix(dye*(openBow ? .9 : .56),black,.87*won),1.-smoothstep(-blur,blur,knot));
              float tick=abs(inset.y+.23-abs(inset.x+.118));
              float check=won*(1.-smoothstep(.136-blur,.136+blur,tick))*
                (1.-smoothstep(.418-blur,.418+blur,length(inset)));
              vec3 print=kept ? mix(dye,cloth,fill)*.42 : mix(white,cloth,fill);
              print=mix(print,white,check);
              diffuseColor.rgb=mix(mix(diffuseColor.rgb,black,border),print,hem);
              totalEmissiveRadiance+=print*hem*(kept ? .2*check : .49+.58*check);
            }
          }

          // Mirrored hazard bands just inboard of the raised rails.
          float shoulder=1.-smoothstep(.075-ax,.075+ax,abs(x-.858));
          float phase=along*16.+x*3.;
          float filterWidth=clamp(fwidth(phase)*.5,.002,.36);
          float dash=1.-smoothstep(.21-filterWidth,.21+filterWidth,abs(fract(phase)-.5));
          diffuseColor.rgb=mix(diffuseColor.rgb,mix(black,amber,dash),shoulder);
          totalEmissiveRadiance+=amber*shoulder*dash*.19;
        }
      `)
  }
  return material
}

// A deck with no pins on a course whose silk game rides another piece:
// its gleam starts past the far rail and it never wears the silk apron,
// which only the silk game's deck marks 1. Without a silk game every
// deck keeps 1; the lane uniform paints nothing there.
const plainDeck = -1

function ramp(track:Track, start:number, length:number, root:T.Group, paint:T.Material, prize?:FlightPrize, size=1, silk?:boolean) {
  // Cover the full legal wheel path including both gravel shoulders.
  const half = rampHalf(track,start)
  const steps = Math.ceil(length)
  const p = new Craft()
  const deck = new T.BoxGeometry(half*2,.29,length,8,1,steps).translate(0,-.145,-length/2)
  const stamp = p.add(0x364d65,deck)
  // silk.w is zero off the deck, otherwise the signed start of the
  // gleam in deck coordinates. Ordinary ramps start beyond the paint;
  // only the silk game's deck carries the silk apron (w 1).
  // Aim 30 cm inside the actual award boundary to allow for steering.
  const pinSide = Math.sign(prize?.lateral ?? 0)
  const onset = prize ? Math.abs(prize.lateral)-prize.reach+.3 : 0
  const mark = pinSide ? pinSide*onset/half : silk===false ? plainDeck : 1
  for (let i=0; i<stamp.count; i++) {
    if (deck.attributes.normal.getY(i)>.9) stamp.setW(i,mark)
  }

  // Twin edge channels frame the lip. The two swept fins also show
  // where the deck ends when looking uphill from the bumper camera.
  for (const side of [-1,1]) {
    const edge = side*(half-.14)
    p.add(ink, new T.BoxGeometry(.31,.48,length,1,1,steps).translate(edge,-.08,-length/2))
    p.shine(gold,.92)
    p.add(coral, new T.BoxGeometry(.13,.07,length,1,1,steps).translate(edge,.164,-length/2))
    p.shine()
    for (let j=0; j<8; j++) {
      const z = -length*(j+.5)/8
      p.box(0xa6b4c0,[.36,.12,.16],[edge,.19,z])
    }
    const fin = (height:number,width:number,at:number) => [
      [edge-side*.12,at], [edge+side*width,at],
      [edge+side*(width+.66),at+height], [edge+side*.54,at+height],
    ] as [number,number][]
    p.cut(ink,fin(2.62,.59,-.11),-length+.47,.48,.055)
    p.shine(coral,.64)
    p.cut(coral,fin(2.37,.42,.05),-length+.75,.11)
    p.shine(snow,1.16)
    for (let j=0; j<3; j++) {
      const y = .53+j*.72
      const x = edge+side*(.14+y*.25)
      p.bar(snow,.085,[x-side*.27,y,-length+.84],[x+side*.27,y+.21,-length+.84],6)
    }
    p.shine()
  }

  // A luminous threshold and a steel return under its overhang. Keep
  // the lenses flush so the tyres roll off the last tangent cleanly.
  p.box(ink,[2*half,.42,.58],[0,-.206,-length+.29])
  const spacing = (half-.52)/8
  for (let i=-8; i<8; i++) {
    const x = (i+.5)*spacing
    if (pinSide && pinSide*x>=onset && pinSide*x<=half*chevronSpan) p.shine(0xffeebe,2)
    else p.shine(gold,1.28)
    p.box(snow,[spacing-.075,.085,.34],[x,-.031,-length+.29])
  }
  p.shine()

  // Three cross-braced trestles behind the inclined apron. Sink the
  // feet below the gravel instead of leaving a floating wedge on bends.
  for (const f of [.48,.73,.97]) {
    const s = f*length
    const bottom = -rampRise(s,length)*size-.38
    p.box(0x54738a,[2*half-.45,.26,.35],[0,-.36,-s])
    for (let i=-2; i<=2; i++) {
      const x = (half-.6)*i/2
      p.box(ink,[.38,-.3-bottom,.38],[x,(bottom-.3)/2,-s])
      if (i<2) {
        const b = x+(half-.6)/2
        p.bar(coral,.12,[x,bottom+.36,-s],[b,-.43,-s],6)
        p.bar(0x687f91,.1,[x,-.43,-s],[b,bottom+.36,-s],6)
      }
    }
  }

  // Bend the complete assembly once, using the same track samples and
  // quadratic profile as the driver, opponents and lap ghosts.
  const mesh = p.finish(root,'Festival jump ramp',paint)
  const pos = mesh.geometry.attributes.position
  const frame = makeTrackFrame()
  for (let i=0; i<pos.count; i++) {
    const x = pos.getX(i), s = -pos.getZ(i)
    const {position,right} = track.at(start+s,frame)
    // Lift the toe clear of the gravel, then allow for the axle chord
    // spanning the curved deck under a rigid chassis.
    const seat = .006 - .009*T.MathUtils.smoothstep(s,.8,2)
    pos.setXYZ(i, position.x+x*right.x, position.y+rampRise(s,length)*size+pos.getY(i)+seat, position.z+x*right.z)
  }
  fastNormals(mesh.geometry)
  mesh.geometry.computeBoundingSphere()
}

// A ramp deck over a lap span. `size` scales its rise as src/race-jumps.ts
// scales the arc; today's ramps leave it out.
export interface JumpDeck { readonly start: number, readonly end: number, readonly size?: number }

export function makeJumpArt(track:Track, showFlightLane=false, jumps:readonly JumpDeck[]=rampArcs(track)) {
  const root = new T.Group()
  root.name = 'Festival jump ramps'
  const silk = showFlightLane ? silkJump(track) : undefined
  const lane = new T.Vector2(silk ? silk.split/rampHalf(track,silk.start) : 0,-1)
  if (jumps.length) {
    const paint = finish(lane)
    const first = showFlightLane ? flightPrizes(track)[0] : undefined
    for (const {start,end,size} of jumps) {
      const length = jumpLip*(end-start)
      const prize = first && first.distance>start+length && first.distance<end ? first : undefined
      ramp(track,start,length,root,paint,prize,size,silk && Math.abs(silk.start-start)<1e-6)
    }
  }
  function setSilk(mask:number|undefined) {
    lane.y = silk && mask!==undefined ? mask : -1
  }
  return Object.assign(root,{setSilk})
}
