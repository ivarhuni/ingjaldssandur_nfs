import * as T from 'three'
import { hasTallCab } from './cars'
import { isRacingTrack, makeTrackFrame } from './tracks'
import { hayRoll, rallyTyre, toolFinish, wrappedParcel } from './track-machinery'
import { cogFinish, pickupCog } from './pickup-art'
import { bladeCount, padFlow, TrackLanes } from './track-lanes'
import { particleDetail } from './particle-detail'
import { activeGraphics } from './graphics'
import { driftOnHold, turboSeconds } from './circuit-drift'
import { rearFootprints, throwsClippings } from './spray'
import { baleTime, itemTime, latestSave, oilFootprint, oilTime, parcelTime, type ItemGate, type ItemKind, type ItemShot, type LegacyKind } from './race-items'
import { localGridSize, type Race } from './race'
import { fordDepth } from './race-fords'
import { forkAt } from './race-forks'
import { raceStunts } from './race-stunts'
import { openGround } from './open-contact'
import { makeJumpPose, stuntFrame } from './stunt-pose'
import type { SceneState } from './replay'
import { skyDirection, type SkyLight } from './sky'
import type { Track } from './types'
import { BlastSurface, ItemBlasts } from './item-blasts'
import { blastRadius, blastSizes, boomMoment, boomPunchReach, hotLaunch, impactEmits, localBoomReach, quieter, type ItemKind as WeaponKind } from './item-core'
import { running } from './item-seam'
import { itemShows, type BlastView, type CarView, type FrameView, type ItemShow, type ShotView, type ShowLayer } from './item-show'
import { shotItem, showsWeapon } from './item-behaviours'
import { build, fit, type ItemModel, type MountFit } from './item-models'
import { banksWithRider, carrierPose, mountCarrier, mountFor } from './item-mounts'
import type { Car } from './types'
import { HeatFx } from './item-heat-show'
import { StyleFx } from './item-style-show'
import { styleTag } from './item-style'
import { Lanterns } from './item-lanterns'
import { QuietZones, quietPoints } from './item-quiet'
import { boomDelay } from './item-sounds'
import { inRaceLoop } from './race-loops'
import { impacts } from './impact-events'
import { poseLength } from './reaction-pose'

const aqua=0x5de8ee, gold=0xffc147, rose=0xff69c1
const alloy=0xd9edff
const prizeColor=(lane:number)=>lane<0?0x1cbeff:lane>0?0xff4438:0xffac18
const paint:Record<LegacyKind,number>={
  bale:0xffde75,oil:0xb063ff,tyre:0xff642c,turbo:gold,shield:aqua,magnet:rose,
  parcel:0xff2744,spring:0xabff41,wool:0xfff3d6,wave:0x10d7ff,jet:0xff6818,
}
// A registered weapon's accent on circuits, then today's paint. The
// Training deck keeps today's paint for the kinds it shares with a weapon.
const paintOf=(kind:string)=>(paint as Partial<Record<string,number>>)[kind] ?? gold
const accent=(item:ItemKind,legacyDeck:boolean)=>showsWeapon(item,legacyDeck) ? itemShows.get(item)?.color : undefined
const tint=(kind:ItemKind,legacyDeck:boolean)=>accent(kind,legacyDeck) ?? paintOf(kind)
const shotTint=(kind:string,legacyDeck:boolean)=>accent(shotItem(kind),legacyDeck) ?? paintOf(kind)
type Writable<V>={-readonly [K in keyof V]:V[K]}
// A bound car: its posed root, its mount fit and one holder per show.
interface BoundCar {root:T.Object3D, fit:MountFit, holder?:T.Group, mounts:(ItemModel|undefined)[], carrier?:T.Object3D, banked?:T.Group}
const tiers=[0xd2e7fa,aqua,gold,0xff83c8]
const across=new T.Vector3(1,0,0),up=new T.Vector3(0,1,0),back=new T.Vector3(0,0,1)
const ground=new T.Quaternion().setFromAxisAngle(across,-Math.PI*.5)
const baleAngle=new T.Quaternion().setFromAxisAngle(up,.985)
const smooth=T.MathUtils.smoothstep
const rimRadius=.943
const enum Stamp {
  Light,Pad,Blast,Slick,Streak,Magnet,Arrow,Warning,Post,Drop,SlickEdge,
  Pickup,Guard,Straw,Tread,Spill,SlickHalo,Assist,LeftFlag,RightFlag,Gleam,Fin,Spark,Fountain,
  Parcel,Fleece,Coil,Surf,Exhaust,
}

function guard() {
  return new T.ShaderMaterial({
    transparent:true, depthWrite:false, toneMapped:false,
    vertexShader:/* glsl */`
      varying vec3 p,n,eye;
      void main(){
        p=position;
        mat3 basis=mat3(instanceMatrix);
        n=normalMatrix*(basis*(normal/vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]))));
        vec4 view=modelViewMatrix*instanceMatrix*vec4(position,1.);
        eye=-view.xyz;
        gl_Position=projectionMatrix*view;
      }`,
    fragmentShader:/* glsl */`
      varying vec3 p,n,eye;
      void main(){
        // Fresnel sides and a segmented double rim leave the view forward clear.
        float edge=pow(1.-clamp(dot(normalize(n),normalize(eye)),0.,1.),1.65);
        float seam=abs(abs(p.y+.04)-.057);
        float arcs=(1.-smoothstep(.009,.025,seam))*smoothstep(.24,.46,cos(atan(p.z,p.x)*8.));
        float rim=clamp(1.24*edge+arcs,0.,1.);
        vec3 glass=mix(vec3(.0,.37,.95),vec3(.33,1.,1.),rim);
        float clearView=1.-smoothstep(.12,.45,p.y)*(.96-.49*abs(p.x));
        gl_FragColor=vec4(glass,(.035+.78*rim)*clearView*smoothstep(.35,1.4,eye.z));
        #include <colorspace_fragment>
      }`
  })
}

function decals(fine:boolean,polished:boolean) {
  const g=new T.PlaneGeometry(2,2)
  const max=352
  const detail=new T.InstancedBufferAttribute(new Float32Array(max*2),2).setUsage(T.DynamicDrawUsage)
  g.setAttribute('detail',detail)
  const material=new T.ShaderMaterial({
    defines:{...(fine?{FINE_SPARK:1}:{}),...(polished?{POLISHED:1}:{})},
    transparent:true,depthWrite:false,toneMapped:false,polygonOffset:true,polygonOffsetUnits:-2,
    vertexShader:/* glsl */`
      attribute vec2 detail;
      varying vec2 q,stamp;
      varying vec3 tint;
      void main(){
        stamp=detail;
        tint=instanceColor;
        q=position.xy;
        // The long axis follows the spark's flight. Turn just its width
        // towards the eye, even when the lens looks straight down a skid.
        if((detail.x>21.5 && detail.x<23.5) || detail.x>25.5){
          vec4 view=modelViewMatrix*instanceMatrix[3];
          vec3 ray=mat3(modelViewMatrix)*instanceMatrix[1].xyz;
          vec3 across=cross(view.xyz,ray);
          float w=length(instanceMatrix[0].xyz)/max(length(across),.00001);
          gl_Position=projectionMatrix*(view+vec4(ray*q.y+across*(w*q.x),0.));
          // A rival may cross the centre of the view. Mirror new wakes
          // by the actual emitting side, carried in the opacity sign.
          if(detail.x>25.5){
            stamp.y=abs(detail.y);
            if(detail.y<0.)q.x=-q.x;
          }else if(detail.x>22.5 && view.x<0.)q.x=-q.x;
          return;
        }
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:/* glsl */`
      varying vec2 q,stamp;
      varying vec3 tint;
      #ifdef POLISHED
      uniform vec3 markerSun, markerKey;
      #endif
      void main(){
        float d=length(q), kind=stamp.x, a=0.;
        vec3 c=tint;
        if(kind<.5){
          a=pow(max(0.,1.-d*d),3.);
        }else if(kind<1.5){
          float aa=clamp(fwidth(d)*.4,.015,.12);
          float band=1.-smoothstep(.06-aa,.06+aa,abs(d-.71));
          float dots=smoothstep(-.28,.05,sin(atan(q.y,q.x)*8.));
          float arc=dots*(1.-smoothstep(.047-aa,.047+aa,abs(d-.894)));
          #ifdef POLISHED
          float socket=1.-smoothstep(.084-aa,.102+aa,abs(d-.797));
          a=.58*(1.-smoothstep(.13,.79,d))+.85*socket+band+arc;
          c=mix(tint,vec3(.003,.012,.043),socket);
          c=mix(c,mix(tint,vec3(1.),.68),band);
          c=mix(c,tint,arc);
          #else
          a=.48*(1.-smoothstep(.29,.81,d))+band+arc;
          c=mix(c,vec3(1.),band*.73);
          #endif
        }else if(kind<2.5){
          a=1.-smoothstep(.025,.11,abs(d-.76));
          a+=.26*(1.-smoothstep(.12,.83,d));
        }else if(kind<3.5){
          // A dark lubricating film with a scalloped edge and chromatic fringes.
          float w=d+.048*sin(q.x*12.+q.y*7.)+.064*cos(q.y*15.-q.x*4.);
          c=vec3(.012,.009,.021)+vec3(.106,.11,.162)*(.5+.5*cos(vec3(0.,2.3,4.)+w*25.))
            *smoothstep(.37,.75,w);
          c=mix(c,vec3(.44,.057,.88),1.-smoothstep(.034,.076,abs(w-.787)));
          c+=vec3(.68,.5,.85)*(1.-smoothstep(.013,.039,abs(w-.829)));
          // The ring follows the growing film while the end stops mark
          // the width it will cover once the slippery period starts.
          float rim=d-${rimRadius};
          float line=smoothstep(-.237,-.143,rim)*(1.-smoothstep(-.08,-.019,rim));
          // A continuous dark keyline outside the light catches on snow.
          float outline=smoothstep(-.125,-.065,rim)*(1.-smoothstep(.017,.053,rim));
          c=mix(c,vec3(.003,.001,.009),outline);
          // The broken chalk ring joins up once the slick takes grip.
          if(tint.r<.5)line*=.18+.82*smoothstep(-.69,-.36,sin(atan(q.y,q.x)*12.));
          c=mix(c,vec3(1.,.93,.99),line);
          a=max(1.-smoothstep(.845,.885,w),max(line,outline));
        }else if(kind<4.5){
          float k=abs(q.x)/(1.05+.8*q.y);
          a=(1.-smoothstep(.1,.52,k))*(1.-smoothstep(.57,.995,abs(q.y)));
          c=mix(c,vec3(1.),.67*(1.-smoothstep(.02,.16,k)));
        }else if(kind<5.5){
          a=(1.-smoothstep(.008,.034,abs(d-.83)))*smoothstep(.15,.31,abs(q.x));
        }else if(kind<6.5){
          // The real lane is nearly edge-on when viewed from a bumper.
          vec2 p=abs(q);
          // Two folded blades with square-cut tails. Keep the navy keyline
          // crisp to the ends and both white leading edges clear at speed.
          float rise=q.y+p.x*.65-.263;
          float blade=abs(rise)-.364;
          float aa=clamp(.46*fwidth(rise),.008,.127);
          float edge=max(abs(blade+.021)-.256,p.x-.871);
          float face=max(abs(blade)-.168,p.x-.797);
          float lift=sign(rise)*blade;
          #ifdef POLISHED
          // A folded reflector over a luminous enamel inset. Bend the
          // reflection at the keel and pick up the sky on the facing wing.
          vec3 sun=mat3(viewMatrix)*markerSun;
          float side=smoothstep(-aa,aa,q.x)*2.-1.;
          float key=clamp(.46+.39*side*sun.x+.19*sun.z,.08,1.);
          float closeup=1.-smoothstep(.024,.062,aa);
          float tip=smoothstep(.65-aa,.675+aa,p.x)*closeup;
          float fold=1.-smoothstep(.012,.13+aa,p.x);
          float streak=1.-smoothstep(.014,.112,abs(p.x+.4*lift-.43-.31*side*sun.x));
          vec3 chrome=mix(vec3(.18,.39,.59),markerKey,key);
          vec3 ice=mix(vec3(.0,.22,.59),vec3(.0,.9,1.),smoothstep(-.157-aa,-.034+aa,lift));
          ice*=.8+.46*key;
          ice+=vec3(.42,.74,.93)*(fold*.71+streak*.35*closeup);
          float facet=1.-smoothstep(-.076-aa,-.058+aa,lift);
          ice*=1.-.48*facet*closeup;
          // An inset dark return grounds the small nickel wing tips.
          float seam=1.-smoothstep(.007,.021+aa,abs(p.x-.66));
          ice=mix(ice,chrome*(.61-.45*facet),tip);
          ice*=1.-.85*seam*closeup;
          ice=mix(ice,chrome+vec3(.29,.29,.26)+.67*streak,smoothstep(.035-aa,.066+aa,lift));
          ice+=vec3(.32,.63,.71)*(1.-smoothstep(.008,.021+aa,abs(lift-.07)));
          ice+=vec3(.13,.51,.68)*closeup*(1.-smoothstep(.005,.018+aa,abs(lift+.127)));
          #else
          float lip=(1.-smoothstep(-.157,-.056,lift))*(1.-smoothstep(.038,.092,aa));
          vec3 ice=mix(vec3(.003,.85,1.),vec3(.0,.27,.62),lip);
          ice=mix(ice,vec3(1.,.965,.813),smoothstep(.025-aa,.054+aa,lift));
          ice*=.8+.2*smoothstep(-.024,.024,q.x);
          ice+=vec3(.54,.62,.7)*(1.-smoothstep(.012,.16,p.x));
          #endif
          c=mix(vec3(.002,.007,.026),ice,1.-smoothstep(-aa,aa,face));
          a=1.-smoothstep(-aa,aa,edge);
        }else if(kind<7.5){
          // A sliding car above two curved tracks. The amber diamond is
          // distinct from the open chevrons even on a monochrome display.
          float edge=abs(q.x)+abs(q.y);
          float aa=clamp(.39*fwidth(edge),.014,.081);
          // Keep two separate tracks and a broad windscreen at 32 px.
          float small=smoothstep(.042,.067,fwidth(q.x));
          vec2 p=vec2(abs(q.x+.21*(q.y-.19)),q.y-.19);
          float body=max(p.x-.452,abs(p.y+.073)-.128);
          float roof=max(p.x+.36*p.y-.382,abs(p.y-.145)-.147);
          float glass=max(p.x+.36*p.y-.267,abs(p.y-.141)-.073-.013*small);
          float car=max(min(body,roof),-glass);
          float wheel=max(abs(p.x-.318)-.073,abs(p.y+.182)-.083);
          float path=abs(abs(q.x-(.122-.054*small)*sin(10.*q.y))-.265-.18*q.y)-.058-.024*small;
          float tracks=max(path,abs(q.y+.303)-.277);
          float ink=min(min(car,wheel),tracks);
          a=1.-smoothstep(1.-aa,1.+aa,edge);
          vec3 board=mix(tint,vec3(1.,.63,.055),.48+.42*q.y);
          c=mix(board,vec3(.012,.006,.003),max(smoothstep(.809-aa,.809+aa,edge),1.-smoothstep(-aa,aa,ink)));
          c=mix(c,vec3(1.,.93,.72),smoothstep(.914-aa,.914+aa,edge));
        }else if(kind<8.5){
          float aa=clamp(fwidth(q.x),.05,.5);
          a=(1.-smoothstep(.73,.84+aa,abs(q.x)))*smoothstep(-1.,-.18,q.y);
          c=mix(tint,vec3(.003,.008,.017),smoothstep(.28,.43+aa*.5,abs(q.x)));
        }else if(kind<9.5){
          // A dark outer keyline against snow, a pale inner one against
          // gravel. Keep the droplet distinct from the octagonal cogs.
          vec2 p=vec2(abs(q.x),q.y+.212);
          float edge=(p.y<.366?length(p):dot(vec2(.793,.609),p))-.6;
          float aa=clamp(.46*fwidth(edge),.012,.11);
          a=1.-smoothstep(.155-aa,.155+aa,edge);
          float gleam=1.-smoothstep(.055,.118,length((q-vec2(-.29,-.32))*vec2(1.,.47)));
          c=mix(tint,vec3(.96,.85,1.),max(gleam,smoothstep(-.119-aa,-.119+aa,edge)));
          c=mix(c,vec3(.013,.004,.033),smoothstep(-.026-aa,-.026+aa,edge));
          // The hollow outline fills with violet at the activation tick.
          // This changes shape even when all animation is switched off.
          if(tint.r==0.)a*=smoothstep(-.19-aa,-.19+aa,edge);
        }else if(kind<10.5){
          // Viewed edge-on, a ground ring can be less than a pixel tall.
          // Raised end stops show both limits of the slippery surface.
          vec2 p=vec2(abs(q.x),q.y);
          float edge=min(.992-p.x,min(p.y+.97,max(.01-p.y,p.x-.69)));
          float aa=clamp(.34*fwidth(edge),.035,.17);
          a=smoothstep(-aa,aa,edge)*(1.-smoothstep(.74,.98,p.y));
          c=mix(vec3(.022,.003,.046),tint,smoothstep(.0,.1,edge));
          c=mix(c,vec3(1.,.84,.98),smoothstep(.34,.41,edge));
          if(tint.r==0.)a*=smoothstep(.1,.23,abs(sin(8.*q.x)));
        }else if(kind>25.5){
          // Keep each wake broadside to the lens along its trajectory.
          float u=.5+.5*q.y, x=abs(q.x);
          float aa=clamp(.46*fwidth(q.x),.018,.19);
          float fade=smoothstep(.0,.085,u)*(1.-smoothstep(.65,1.,u));
          if(kind<26.5){
            // An open helical spring, bright on the near turns.
            float turn=u*19.;
            float wire=abs(q.x-.65*sin(turn));
            float nearSide=.5+.5*cos(turn);
            float line=1.-smoothstep(.12-aa,.12+aa,wire);
            c=mix(tint*.34,mix(tint,vec3(1.),.55*line),nearSide);
            a=fade*(line+.42*(1.-smoothstep(.08,.36,wire)));
          }else if(kind<27.5){
            // An outward breaking wave, a white lip and receding foam.
            float curl=sin(u*5.4)*.39;
            float water=q.x-curl;
            float rim=abs(water);
            float crest=1.-smoothstep(.33-aa,.38+aa,rim);
            float lip=1.-smoothstep(.026,.11,abs(rim-.282-.032*sin(u*38.)));
            float foam=smoothstep(.18,.44,water)*smoothstep(-.95,.5,sin(74.*u));
            c=mix(vec3(.004,.083,.53),tint,smoothstep(-.3,.1,water));
            c=mix(c,vec3(.89,1.,1.),max(lip,foam));
            a=fade*(.84*crest+.46*(1.-smoothstep(.24,.54,rim)));
          }else{
            // The narrowing plume has a white core and three bright cells.
            float cell=abs(fract(u*3.4)-.5);
            float throat=(.7-.44*cell)*(1.-u);
            float flame=1.-smoothstep(throat-aa,throat+aa,x);
            float core=1.-smoothstep(.14,.5,x+.51*cell+.28*u);
            c=mix(tint,vec3(1.,.95,.72),core);
            a=fade*(flame+.54*(1.-smoothstep(.13,.97,x)));
          }
        }else if(kind>24.5){
          // A scalloped tuft with a shaded underside. Also used for foam.
          float tuft=d-.77-.105*cos(7.*atan(q.y,q.x));
          float aa=clamp(.5*fwidth(tuft),.012,.12);
          a=1.-smoothstep(-aa,aa,tuft);
          c=tint*mix(vec3(.41,.54,.73),vec3(1.),smoothstep(-.76,.26,q.y));
          c=mix(c,vec3(.033,.07,.13),.61*smoothstep(-.14-aa,-.14+aa,tuft));
        }else if(kind>23.5){
          // Match the raised lid and paired bow loops of the solid parcel.
          vec2 p=vec2(abs(q.x),q.y);
          float box=max(p.x-.68,abs(p.y+.27)-.53);
          float lid=max(p.x-.78,abs(p.y-.24)-.16);
          float loop=abs(length(vec2(p.x-.27,p.y-.515))-.21)-.096;
          float shape=min(loop,min(lid,box));
          float aa=clamp(.44*fwidth(shape),.012,.1);
          a=1.-smoothstep(.083-aa,.083+aa,shape);
          float band=min(p.x-.128,loop);
          c=mix(tint,vec3(1.,.73,.08),1.-smoothstep(-aa,aa,band));
          c=mix(c,vec3(.01,.008,.024),smoothstep(-.022-aa,-.022+aa,shape));
        }else if(kind>22.5){
          // A fine line of light spanning the whole rail-to-star trajectory.
          // A broad pool at its foot separates it from the pale gravel.
          float u=.5+.5*q.y;
          float w=abs(q.x-1.55*u*(1.-u));
          float aa=clamp(.43*fwidth(q.x),.006,.135);
          float root=1.-smoothstep(.0,.26,u);
          float beam=1.-smoothstep(.065-aa,.065+aa,w);
          float halo=1.-smoothstep(.01,.66+.32*root,w);
          c=mix(tint*tint,vec3(.76,1.,1.),beam);
          // A bright foot and tip, a translucent thread across the
          // middle distance where rival vehicles and signs appear.
          float endFade = smoothstep(.29,.48,abs(u-.46));
          a=(.35+.35*endFade)*beam+(.13+.17*endFade)*halo*halo+.47*root*halo;
        }else if(kind>21.5){
          float u=.5+.5*q.y;
          #ifdef FINE_SPARK
          // A hot filament, coloured sleeve and diffused halo. Resolve the
          // core at small projected widths without widening the entire fan.
          float w=abs(q.x);
          float aa=clamp(.45*fwidth(q.x),.009,.19);
          float core=.057*(1.-.7*u);
          float hot=1.-smoothstep(core-aa,core+aa,w);
          float sleeve=1.-smoothstep(.035,.23-.11*u,w);
          float glow=1.-smoothstep(.04,.97,w);
          float fade=smoothstep(.0,.065,u)*(1.-smoothstep(.26,1.,u));
          c=mix(tint*tint,tint,sleeve);
          c=mix(c,vec3(1.,.97,.9),hot*.92);
          a=fade*(.84*sleeve+.25*glow*glow);
          #else
          float edge=abs(q.x)+.47*u;
          float fade=smoothstep(.0,.12,u)*(1.-smoothstep(.64,1.,u));
          float core=1.-smoothstep(.04,.29,edge);
          float hot=1.-smoothstep(.23,.43,edge);
          a=fade*(hot+.68*(1.-smoothstep(.28,.96,edge)));
          c=mix(tint*tint,tint,hot);
          c=mix(c,vec3(1.),core);
          #endif
        }else if(kind>20.5){
          // Tapered blades of light projecting from a pad's side rails.
          float u=.5+.5*q.y;
          float edge=abs(q.x)+.74*u;
          a=(1.-smoothstep(.31,.94,edge))*(1.-smoothstep(.14,.99,u));
          c=mix(vec3(1.),tint,smoothstep(.0,.52,edge));
        }else if(kind>19.5){
          vec2 p=abs(q);
          float edge=max(p.x,p.y)+2.8*min(p.x,p.y);
          float star=1.-smoothstep(.72,1.,edge);
          a=max(star,.54*(1.-smoothstep(.01,.81,d)));
          c=mix(tint,vec3(1.),star);
        }else if(kind>17.5){
          // Pennants point in over the sill. A dark border survives snow
          // glare and the white stripe is readable without the gold hue.
          float x=kind>18.5?-q.x:q.x;
          float pole=max(abs(x+.74)-.074,abs(q.y+.016)-.956);
          float cloth=max(-.72-x,abs(q.y-.54)+.235*x-.194);
          float edge=min(cloth,pole);
          float aa=clamp(.48*fwidth(edge),.012,.115);
          a=1.-smoothstep(.054-aa,.054+aa,edge);
          float stripe=1.-smoothstep(.042-aa,.042+aa,abs(x+.4));
          c=mix(mix(tint,vec3(1.,1.,.87),stripe),vec3(.009,.012,.02),smoothstep(-.012-aa,-.012+aa,edge));
        }else if(kind>16.5){
          // Two leaves on a round mint seal for an assisted escape. Keep
          // the checked blue shield exclusive to a real guard or immunity.
          vec2 leaf=vec2(abs(q.x)-.27,q.y-.05);
          float u=.76*leaf.x+.65*leaf.y;
          float v=.76*leaf.y-.65*leaf.x;
          float leaves=length(vec2(u,abs(v)+.22))-.436;
          float stem=max(abs(q.x)-.068,abs(q.y+.316)-.21);
          float aa=clamp(.45*fwidth(d),.018,.085);
          a=1.-smoothstep(.85-aa,.85+aa,d);
          c=mix(tint,vec3(.004,.018,.03),max(smoothstep(.67-aa,.67+aa,d),
            1.-smoothstep(-aa,aa,min(leaves,stem))));
        }else if(kind>15.5){
          // At warning range the physical patch projects to a fraction
          // of a pixel vertically. Encircle the true width marker with
          // a luminous oval, using dark ink against frost and wet glare.
          float edge=abs(d-.692);
          float aa=clamp(.45*fwidth(d),.026,.126);
          float halo=1.-smoothstep(.16,.33,edge);
          float band=1.-smoothstep(.107-aa,.107+aa,edge);
          a=1.-smoothstep(.26-aa,.26+aa,edge);
          c=mix(vec3(.006,.002,.019),tint,.18*halo);
          c=mix(c,vec3(1.,.86,1.),band);
          c=mix(c,vec3(.004,.002,.009),1.-smoothstep(.28,.51,d));
          a=max(a,.92*(1.-smoothstep(.28,.52,d)));
        }else{
          // A bright four-point glint, checked guard, or torn-edged impact.
          // These stay at the rear quarter of the vehicle even if the road
          // below the original event has already passed behind the camera.
          vec2 p=abs(q);
          vec3 ink=vec3(.008,.006,.024);
          float shape,mark;
          if(kind<11.5){
            shape=max(p.x,p.y)+1.66*min(p.x,p.y)-.93;
            mark=max(p.x,p.y)+1.25*min(p.x,p.y)-.39;
          }else if(kind<12.5){
            shape=max(max(p.x-.76,q.y+.22*p.x-.84),-q.y+.68*p.x-.91);
            mark=max(abs(q.y+.3-abs(q.x+.14)*.94)-.115,p.x-.47);
          }else{
            if(kind<13.5){
              // Wrapped bale with its spiral end.
              float angle=atan(q.y,q.x);
              shape=d-.84-.125*cos(9.*angle);
              float wind=abs(fract(d*4.75-angle*.15915)-.5);
              mark=min(abs(d-.429)-.06,max(.28-wind,d-.338));
            }else if(kind<14.5){
              // A smooth rubber sidewall and five alloy spokes, without
              // the brass colour or teeth of a collectible cog.
              vec2 hub=q-vec2(.207,0.);
              float r=length(hub);
              float speedLines=max(abs(q.x+.62)-.37+.35*p.y,
                min(p.y,abs(p.y-.36))-.112);
              shape=min(r-.743,speedLines);
              float spoke=max(abs(r-.292)-.115,.05-cos(5.*atan(hub.y,hub.x)));
              mark=min(spoke,min(abs(r-.114)-.032,abs(r-.551)-.068));
            }else{
              // Droplet profile with a smaller negative-space drop.
              vec2 drop=vec2(p.x,q.y+.186);
              float liquid=drop.y<.37?length(drop):dot(vec2(.815,.58),drop);
              shape=liquid-.657;
              mark=liquid-.343;
            }
          }
          float aa=clamp(fwidth(shape)*.39,.013,.11);
          a=1.-smoothstep(-aa,aa,shape);
          #ifdef POLISHED
          // Fold the two wings of the rail stars towards the sky. Keep
          // the white heart and the dark silhouette against bright clouds.
          if(kind<11.5 && tint.b>tint.r){
            vec2 sun=(mat3(viewMatrix)*markerSun).xy;
            vec2 facets=2.*smoothstep(vec2(-aa),vec2(aa),q)-1.;
            float facing=clamp(.5+.65*dot(facets,sun)+.17*facets.y,0.,1.);
            float ridge=1.-smoothstep(.022,.063+aa,min(p.x,p.y));
            float lip=smoothstep(-.32-aa,-.19+aa,shape);
            c=tint*(.49+.56*facing)+.35*ridge;
            c=mix(c,markerKey+.14,lip*(.16+.61*facing));
          }
          #endif
          c=mix(c,ink,smoothstep(-.14-aa,-.14+aa,shape));
          vec3 fill=kind<11.5?vec3(1.,1.,.96):ink;
          c=mix(c,fill,1.-smoothstep(-.02,.02,mark));
        }
        gl_FragColor=vec4(c,clamp(a,0.,1.)*stamp.y);
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.InstancedMesh(g,material,max)
  mesh.renderOrder=3
  // Set up the instanceColor attribute before the first program compilation.
  mesh.setColorAt(0,new T.Color())
  mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
  return {mesh,detail}
}

function liveRange(mesh:T.InstancedMesh,buffer:T.InstancedBufferAttribute) {
  // Three clears ranges after a partial update, but not the initial allocation.
  buffer.onUpload(()=>buffer.clearUpdateRanges())
  return {mesh,buffer,range:{start:0,count:0}}
}

// Pooled meshes, with no per-frame allocations or independent effect clocks.
// The finish replay records wheel poses but no item state, so the caller
// suppresses these effects there rather than showing the last live projectiles.
export class TrackPowers {
  readonly root=new T.Group()
  private readonly racing:boolean
  private readonly polished=activeGraphics().shader==='high'
  private readonly finish=cogFinish(this.polished)
  private readonly lanes:TrackLanes
  private readonly fine=activeGraphics().particles==='high'
  private readonly marks=decals(this.fine,this.polished)
  private readonly silhouettes=new T.InstancedBufferAttribute(new Float32Array(24*2),2).setUsage(T.DynamicDrawUsage)
  private readonly cogs
  private readonly bales
  private readonly tyres
  private readonly parcels
  private readonly shields
  private readonly sparks
  private readonly pool:T.InstancedMesh[]=[]
  private readonly uploads:ReturnType<typeof liveRange>[]=[]
  private readonly sample=makeTrackFrame()
  private readonly viewer=makeTrackFrame()
  private readonly jump=makeJumpPose()
  private readonly origin=new T.Vector3()
  private readonly pull=new T.Vector3()
  private readonly pos=new T.Vector3()
  private readonly basis=new T.Quaternion()
  private readonly axis=new T.Quaternion()
  private readonly tilt=new T.Quaternion()
  private readonly normal=new T.Vector3()
  private readonly backward=new T.Vector3()
  private readonly matrix=new T.Matrix4()
  private readonly tint=new T.Color()
  private readonly density=particleDetail()
  private readonly tyreClippings:boolean
  private readonly size=new T.Vector3()
  private readonly luminosity:number
  // The effects kit draws every boom, pop and cog smash (decision §2.7).
  readonly blasts=new ItemBlasts()
  // Each event sounds and moves a camera once, however many views draw it.
  private readonly heardWorld=new Float64Array(64).fill(-1)
  private readonly heardSeat=new Float64Array(64).fill(-1)
  private heardCursor=[0,0]
  // One session per race: a Retry builds a new race and starts afresh. In
  // split-screen the second seat's race is a view of the host's.
  private session?:object
  // Each seat's clock; the kit runs on the later one, so a finisher's
  // frozen clock never winds it back.
  private readonly clocks=[-Infinity,-Infinity]
  private readonly eyes=[new T.Vector3(),new T.Vector3()]
  private readonly landed=[0,0]
  private quiet?:QuietZones
  // The registered weapon shows, fixed for this scene, and the scratch
  // views every hook call reuses.
  private readonly shows:readonly ItemShow[]=itemShows.all()
  private readonly carShows=this.shows.filter(show=>show.mount!==undefined || !!show.car)
  private readonly showCache=[0,1,2,3].map(()=>new Map<string,ItemShow|null>())
  private readonly memories=new Map<string,unknown>()
  private readonly layer:ShowLayer={root:this.root,blasts:this.blasts,
    memory:<M>(kind:ItemKind,create:()=>M)=>{
      if(!this.memories.has(kind))this.memories.set(kind,create())
      return this.memories.get(kind) as M
    }}
  private readonly frameView:Writable<FrameView>={seat:0,prime:false,motion:false,time:0,layer:this.layer}
  private readonly shotView:Writable<ShotView>={...this.frameView,gap:0,own:false,origin:this.origin,basis:this.basis,normal:this.normal,
    at:new T.Vector3()}
  private readonly blastView:Writable<BlastView>={...this.frameView,own:false,origin:this.origin,basis:this.basis,normal:this.normal,
    quiet:false,surface:BlastSurface.Dust,water:false}
  private readonly carView:Writable<CarView>={...this.frameView,index:0,own:false,hidden:false,root:this.root,fit:{height:0,z:0,halfSpan:0,tail:[0,0,0]}}
  private cars:BoundCar[]=[]
  private readonly styleFx=new StyleFx(localGridSize)
  private readonly lanterns=new Lanterns(localGridSize)
  private readonly heat=new HeatFx()
  constructor(private readonly track:Track,light:SkyLight,private readonly winter=false) {
    this.racing=isRacingTrack(track)
    this.tyreClippings=throwsClippings(track,light,winter)
    this.root.name='Festival pickups and tools'
    this.luminosity=light==='aurora'?.74:light==='rain'?.86:1
    this.lanes=new TrackLanes(track,light,winter)
    if(this.polished){
      // Share the environment across the route signs and inlays. The light colours
      // the metal while the cyan cores and question marks stay luminous.
      const key=light==='sunset'?0xffa25e:light==='day'?0xfff1cf:0xcbe6ff
      const markerSun={value:skyDirection(track,light)}
      const markerKey={value:new T.Color(key).multiplyScalar(this.luminosity)}
      for(const mat of [this.finish,this.marks.mesh.material,this.lanes.mesh.material]){
        Object.assign(mat.uniforms,{markerSun,markerKey})
      }
    }
    this.root.add(this.lanes.mesh)
    const enamel=this.polished?toolFinish(track,light):new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
    const cog=pickupCog().setAttribute('silhouette',this.silhouettes)
    this.cogs=this.group('Turned brass cogs',new T.InstancedMesh(cog,this.finish,this.silhouettes.count))
    this.cogs.setColorAt(0,this.tint)
    this.cogs.instanceColor!.setUsage(T.DynamicDrawUsage)
    this.bales=this.group('Rolling hay',new T.InstancedMesh(hayRoll(this.polished),enamel,32))
    this.tyres=this.group('Loose wheels',new T.InstancedMesh(rallyTyre(this.polished),enamel,32))
    this.parcels=this.group('Wrapped parcels',new T.InstancedMesh(wrappedParcel(this.polished),enamel,32))
    this.shields=this.group('Blue guard',new T.InstancedMesh(new T.SphereGeometry(1,28,16),guard(),localGridSize))
    const spark=new T.CylinderGeometry(.14,.56,1,4).rotateX(Math.PI/2)
    this.sparks=this.group('Stubble and sparks',new T.InstancedMesh(spark,new T.MeshBasicMaterial({toneMapped:false}),352))
    this.sparks.setColorAt(0,this.tint)
    this.sparks.instanceColor!.setUsage(T.DynamicDrawUsage)
    this.group('Glints and ground effects',this.marks.mesh)
    for(const mesh of this.pool){
      this.uploads.push(liveRange(mesh,mesh.instanceMatrix))
      if(mesh.instanceColor)this.uploads.push(liveRange(mesh,mesh.instanceColor))
    }
    this.uploads.push(liveRange(this.marks.mesh,this.marks.detail),liveRange(this.cogs,this.silhouettes))
    this.root.add(this.blasts.root,this.lanterns.root,this.heat.root,this.styleFx.root)
    for(const show of this.shows)show.attach?.(this.layer)
  }

  // The show registered for an item, or for the item that launched a shot,
  // when that item is the weapon on this deck. Cached per scene.
  private showFor(kind:string,legacyDeck:boolean,shot=false) {
    if(!this.shows.length)return undefined
    const cache=this.showCache[(legacyDeck?1:0)+(shot?2:0)]
    let show=cache.get(kind)
    if(show===undefined){
      const item=shot?shotItem(kind):kind as ItemKind
      show=showsWeapon(item,legacyDeck) ? itemShows.get(item) ?? null : null
      cache.set(kind,show)
    }
    return show ?? undefined
  }

  // Each renderer hands over its cars once, after building them and before
  // the line-up, in its own racer order. Mount models are built and fitted
  // here (not on the first equip) and live under this root, so the warm-up
  // compiles them and the finish replay hides them with the rest.
  bindCars(cars:readonly {root:T.Object3D,id:Car['id']}[]) {
    for(const car of this.cars){
      for(const model of car.mounts)model?.dispose()
      car.holder?.removeFromParent()
    }
    this.cars=[]
    if(!this.carShows.length)return
    this.cars=cars.map(({root,id})=>{
      const fitted=mountFor(id,root), carrier=mountCarrier(root,fitted)
      let holder:T.Group|undefined, banked:T.Group|undefined
      const mounts=this.carShows.map(show=>{
        if(show.mount===undefined)return undefined
        const model=typeof show.mount==='function'?show.mount():build(show.mount)
        fit(model,fitted)
        model.root.name=show.kind+' mount'
        model.root.visible=false
        if(!holder){
          holder=new T.Group()
          holder.name='Weapon mounts '+id
          this.root.add(holder)
        }
        // A rider's side cases bank with the bike; see mountCarrier.
        if(carrier && banksWithRider(model,fitted)){
          if(!banked){
            banked=new T.Group()
            banked.name='Banked mounts '+id
            banked.matrixAutoUpdate=false
            holder.add(banked)
          }
          banked.add(model.root)
        } else holder.add(model.root)
        return model
      })
      return {root,fit:fitted,holder,mounts,carrier,banked}
    })
  }

  // After the renderer posed its cars for this view. Car i of the bound
  // order is seat-1's racer 1-i for the first two in split screen.
  private updateCars(race:Race,seat:number,motion:boolean,time:number,prime:boolean) {
    if(!this.cars.length)return
    const host=race.splitHost ?? race
    const states=host.items.states, legacy=host.items.legacyDeck
    const v=this.carView
    v.seat=seat;v.prime=prime;v.motion=motion;v.time=time
    this.styleFx.begin()
    this.lanterns.begin()
    for(let c=0;c<this.cars.length;c++){
      const car=this.cars[c], state=states[c]
      if(!state)continue
      const index=seat && c<2 ? 1-c : c
      let mounted=false
      for(let k=0;k<this.carShows.length;k++){
        const show=this.carShows[k], model=car.mounts[k]
        const armed=showsWeapon(show.kind,legacy)
        if(model){
          const shown=armed && ((state.held===show.kind && state.rolling<=0 && !state.trail) || !!running(state,show.kind))
          model.root.visible=shown
          if(shown){
            mounted=true
            model.animate(time,0,state.charges)
          }
        }
        if(!armed || !show.car)continue
        v.index=index;v.own=index===race.items.playerIndex;v.hidden=!car.root.visible
        v.root=car.root;v.fit=car.fit;v.model=model
        show.car(state,v)
      }
      if(car.holder){
        car.holder.visible=mounted && car.root.visible
        car.holder.position.copy(car.root.position)
        car.holder.quaternion.copy(car.root.quaternion)
        car.holder.scale.copy(car.root.scale)
        // A hot launch kicks the mount out against the slide.
        const kick=this.heat.recoil(index)
        if(kick)car.holder.position.add(this.pos.set(kick,0,Math.abs(kick)).applyQuaternion(car.root.quaternion))
        if(car.banked && car.holder.visible)carrierPose(car.root,car.carrier!,car.banked.matrix)
      }
      this.styleFx.car(car.root,car.fit,state,this.cars[state.wake]?.root,
        index===race.items.playerIndex ? race.items.catchOf() : undefined,
        race.racers[index]?.steer ?? 0,race.items.events,index,time)
      this.lanterns.carry(car,state.rack,kind=>tint(kind,legacy),time)
      this.heat.car(index,car.root,car.fit,this.blasts,!car.root.visible)
    }
    this.styleFx.end(prime)
    this.lanterns.end(prime)
  }
  private group(name:string,mesh:T.InstancedMesh) {
    mesh.name=name
    mesh.frustumCulled=false
    mesh.count=0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    this.pool.push(mesh)
    this.root.add(mesh)
    return mesh
  }
  // The gate sockets stay on the road. Drivers, projectiles and their
  // effects follow the same lifted and banked path as the visible chassis.
  private samplePath(distance:number,lateral:number,speed?:number,frame=this.sample) {
    this.track.at(distance,frame)
    const stunt=this.racing && speed!==undefined && stuntFrame(this.track,distance,lateral,speed,frame,this.jump)
    if(this.track.openSides && !stunt){
      const {position:p,right}=frame
      p.y=openGround(this.track,distance,lateral,p.x+right.x*lateral,p.z+right.z*lateral,p.y)
    }
    return stunt
  }
  private locate(distance:number,lateral:number,yaw=0,speed?:number) {
    const stunt=this.samplePath(distance,lateral,speed)
    const {position,forward,right}=this.sample
    this.normal.crossVectors(right,forward).normalize()
    this.backward.copy(forward).negate()
    this.basis.setFromRotationMatrix(this.matrix.makeBasis(right,this.normal,this.backward))
    if(yaw)this.basis.multiply(this.tilt.setFromAxisAngle(up,-yaw))
    this.origin.copy(position).addScaledVector(right,lateral)
    return stunt
  }
  private place(mesh:T.InstancedMesh,x:number,y:number,z:number,w:number,h=w,d=w) {
    if(mesh.count>=mesh.instanceMatrix.count)return
    this.pos.set(x,y,z).applyQuaternion(this.basis).add(this.origin)
    this.matrix.compose(this.pos,this.axis,this.size.set(w,h,d))
    mesh.setMatrixAt(mesh.count++,this.matrix)
  }
  private mark(kind:Stamp,color:number,alpha:number,x:number,y:number,z:number,w:number,h=w,flat=true,spin=0) {
    const {mesh,detail}=this.marks,i=mesh.count
    if(i>=detail.count || alpha<=.001)return
    this.axis.copy(this.basis)
    if(flat)this.axis.multiply(ground)
    if(spin)this.axis.multiply(this.tilt.setFromAxisAngle(back,spin))
    mesh.setColorAt(i,this.tint.setHex(color))
    detail.setXY(i,kind,alpha)
    this.place(mesh,x,y,z,w,h,1)
  }
  private chip(color:number,x:number,y:number,z:number,length:number,width:number,spin:number,pitch:number) {
    const mesh=this.sparks
    if(mesh.count>=mesh.instanceMatrix.count)return
    this.axis.copy(this.basis).multiply(this.tilt.setFromAxisAngle(up,spin))
    this.axis.multiply(this.tilt.setFromAxisAngle(across,pitch))
    mesh.setColorAt(mesh.count,this.tint.setHex(color))
    this.place(mesh,x,y,z,width,width,length)
  }

  private cog(time:number,phase:number,gain:number,lane:number,lift:number,gap:number,twin=false) {
    const t=time*2.4+phase
    // Raise the row into view above traffic on approach. The bases stay
    // pinned to the actual choice lanes, even with a pack between cars.
    const range=smooth(gap,20,84)
    let h=1.29+.078*Math.sin(t)+lift+.94*range
    // Limit the face's apparent growth in the final car lengths so
    // traffic stays visible. The full-size lane ring still marks the gate.
    const approach=.7+.3*smooth(gap,4,20)
    // Cogs stand 1.35 times their old size under a 6 m beam (§2.4).
    const w=(1.127+.46*range)*gain*approach*1.35
    // Raise the larger face so its lower edge keeps the old roof clearance.
    h+=.175*(1.127+.46*range)
    const color=prizeColor(lane)
    this.mark(Stamp.Light,0x101322,.81*gain,0,.039,0,1.77,1.16)
    this.mark(Stamp.Pad,twin?gold:color,.98*gain,0,.051,0,1.49,1.58,true,.61*time)
    // A double cog: a second gear meshes with the first, both rimmed in gold.
    if(twin)this.mark(Stamp.Pad,gold,.8*gain,0,.055,0,1.92,2.03,true,-.43*time)
    this.mark(Stamp.Light,color,.58*gain,0,.63,0,1.27,1.18,false)
    this.mark(Stamp.Light,color,.3*gain*this.luminosity,0,3,0,.42,3,false)
    this.mark(Stamp.Light,color,(1-.51*this.luminosity)*gain,0,h,-.204,w*1.46,w*1.46,false)
    // Turn the prize towards the approach around a bend so that even
    // the far lane has a readable face. Keep the socket on the road.
    const sight=this.pos.copy(this.viewer.position).sub(this.origin)
    const facing=Math.atan2(sight.dot(this.sample.right),sight.dot(this.backward))
    const yaw=facing*smooth(gap,8,49)+(.44-.21*range)*Math.sin(t*.74)
    this.axis.copy(this.basis).multiply(this.tilt.setFromAxisAngle(up,yaw))
    this.axis.multiply(this.tilt.setFromAxisAngle(back,.087*Math.sin(t*1.12)))
    // Seed the reflection from the lane and station. Removing a collected
    // cog changes its neighbours' instance slots, never their glint phase.
    this.silhouettes.setXY(this.cogs.count,2+Math.sign(lane),phase*1.618)
    this.cogs.setColorAt(this.cogs.count,this.tint.setHex(color))
    this.place(this.cogs,twin?-.5*w:0,twin?h-.22*w:h,0,twin?w*.86:w)
    if(twin){
      // Teeth meet teeth: the second turns the other way, half a tooth on.
      this.mark(Stamp.Light,gold,.8*gain,0,h,-.22,w*2.1,w*1.7,false)
      this.axis.copy(this.basis).multiply(this.tilt.setFromAxisAngle(up,yaw))
      this.axis.multiply(this.tilt.setFromAxisAngle(back,Math.PI/10-.087*Math.sin(t*1.12)))
      this.silhouettes.setXY(this.cogs.count,2+Math.sign(lane),phase*1.618+.7)
      this.cogs.setColorAt(this.cogs.count,this.tint.setHex(gold))
      this.place(this.cogs,.52*w,h+.42*w,-.12,w*.86)
    }
    // Counterweighted glints never pass over the question mark.
    for(let side=-1;side<=1;side+=2){
      const pulse=.5+.5*Math.sin(t*1.13+side*1.7)
      const r=w*(.14+.21*pulse)
      const x=side*w*(.78+.17*Math.sin(t*.57))
      const y=h+side*w*(.68+.19*Math.cos(t*.84))
      this.mark(Stamp.Gleam,color,gain*(.57+.43*pulse),x,y,.39*w,r,1.2*r,false,.17*Math.sin(t))
    }
  }

  private burst(event:number,age:number,originY:number,color:number,scale:number,size:number,rim=0) {
    const f=age/.69
    if(f>=1)return
    const count=Math.round(13*this.density.density)
    for(let i=0;i<count;i++){
      const a=event+i*2.4, t=f*(.78+.2*Math.sin(3.1*i))
      const v=scale*(2.9+1.5*Math.cos(event+5.07*i))
      // A rival can collect the very same prize that is still offered to
      // us. Send their fragments out past the teeth, clear of the symbol.
      const side=Math.sin(a)
      const x=side*t*v+(side<0?-rim:rim), z=Math.cos(a)*t*v
      const vy=3.53+1.52*Math.sin(i+event)
      const y=originY+t*(vy-8*t)
      if(y<.05)continue
      this.chip(i%4?color:0xfff9d2,x,y,z,(1-f)*.41*size,.096*this.density.width*size,a,-Math.atan2(vy-16*t,v))
    }
  }

  // The leading light is pulled from the actual pickup socket into the
  // moving car. A short chain of filings bends up over the intervening road.
  private attract(age:number,driver:SceneState['player']) {
    if(age>.24)return
    this.samplePath(driver.distance,driver.lateral,driver.speed)
    const {position,right}=this.sample
    const d=this.pull.copy(position).addScaledVector(right,driver.lateral).sub(this.origin)
      .applyQuaternion(this.tilt.copy(this.basis).invert())
    const span=Math.hypot(d.x,d.z)
    if(span<2.25)return
    const side=d.x<0?1:-1
    for(let i=0;i<9;i++){
      const t=(age-i*.009)/.17
      if(t<0||t>1)continue
      const arc=t*(1-t)
      const x=d.x*t+side*6.1*arc,y=1.24+d.y*t+6.2*arc,z=d.z*t
      const spin=Math.atan2(d.x+side*6.1*(1-2*t),d.z)
      const pitch=-Math.atan2(d.y+6.2*(1-2*t),span)
      this.chip(i?i%2?rose:aqua:0xffed94,x,y,z,.055*span,.23-.014*i,spin,pitch)
      if(!i)this.mark(Stamp.Light,gold,.94,x,y,z,.82,.82,false)
    }
  }

  private parcel(shot:ItemShot,gap:number,rival:boolean,motion:boolean) {
    const age=parcelTime.life-shot.life
    const flying=shot.speed>0
    const ready=!flying && age>=parcelTime.prime
    const f=T.MathUtils.clamp(age/(flying?parcelTime.cast:parcelTime.prime),0,1)
    // The cast follows a parabola. A drop settles straight down. Both
    // touch the road on the same tick as the first possible collision.
    const lift=flying?10*f*(1-f):.64*(1-f*f)
    const gain=smooth(gap,-6,-3)*Math.min(1,shot.life*4)
    if(gain<=.001)return
    const color=paint.parcel
    const {halfWidth,halfLength}=oilFootprint
    if(!this.jump.airborne){
      this.mark(Stamp.Light,0x190627,gain*(.93-.19*lift),0,.058,0,1.57,1.44)
      if(ready)this.mark(Stamp.Blast,color,.9*gain,0,.081,0,halfWidth/.76,halfLength/.76)
    }
    this.axis.copy(this.basis).multiply(this.tilt.setFromAxisAngle(up,.32+(motion&&flying?f*Math.PI*2:0)))
    if(motion&&flying)this.axis.multiply(this.tilt.setFromAxisAngle(back,.27*Math.sin(f*Math.PI*2)))
    this.place(this.parcels,0,.018+lift,0,gain)
    if(rival && ready){
      // Pin both hazard stops to the collision width. A gift is a trap,
      // so keep it clear of the gold cogs and their floating star glints.
      const alpha=smooth(gap,1,8)*(1-smooth(gap,94,133))*gain
      const h=.19+.61*smooth(gap,12,89)
      this.mark(Stamp.SlickEdge,color,alpha,0,h+.042,0,halfWidth,h,false)
      const scale=1+.022*gap
      this.mark(Stamp.Parcel,color,alpha*smooth(gap,15,32),0,1.62*scale,0,scale,scale,false)
    }
    if(motion&&flying)for(let i=0;i<6;i++){
      const t=(age*4+i*.37)%1
      this.chip(i%2?gold:color,Math.sin(i*8)*(.21+t*.62),lift+.54-.31*t,.5+t*2.2,
        .36*(1-t)*gain,.113,i*.52,t*5)
    }
  }

  private boostDuration(items:Race['items'],seat:number) {
    // Spending a spring during a longer boost preserves that boost's
    // timer. Let the new item own the wake for its initial flourish.
    for(let j=items.events.length-1;j>=0;j--){
      const event=items.events[j]
      if(event.age>.75)break
      if(event.kind!=='use'||event.racer!==seat)continue
      const k=event.item
      if(k==='spring'||k==='wool'||k==='wave'||k==='jet')return itemTime[k]
      break
    }
    return items.choiceAt(seat).turboDuration
  }

  // Use the same six decals as a pair of high-detail turbo wakes.
  // A still silhouette survives reduced motion, even in bumper view.
  private prizeWake(side:number,wheel:number,time:number,duration:number,power:number,bonnet:boolean,motion:boolean) {
    const spring=duration===itemTime.spring,wool=duration===itemTime.wool,wave=duration===itemTime.wave
    const color=spring?paint.spring:wool?paint.wool:wave?paint.wave:paint.jet
    const rear=bonnet?-4.55:wheel<.5?.91:1.73
    const x=side*(bonnet?1.53:wheel)
    const pulse=Math.sin(time*(wave?8:19))*.084
    const span=bonnet?.46:1
    this.mark(Stamp.Light,color,.72*power,x,.063,rear+.91*span,.86*span,1.82*span)
    if(wool){
      for(let i=0;i<2;i++){
        const t=(time*2.6+.5*i+.13)%1
        const radius=(.55-.25*t)*span
        this.mark(Stamp.Fleece,color,power*smooth(t,0,.1)*(1-smooth(t,.63,1)),x+side*span*(.49+.63*t),
          .27+span*(.22+.69*t),rear+1.73*t*span,radius,radius,false,side*t)
      }
      return
    }
    const length=(spring?2.4:wave?2.27:2.87)*(1+pulse)*span
    const height=(spring?.42:wave?.64:.28)*span
    this.spark(color,power,x,.25,rear,side*(wave?1.03:.26)*span,height,length,
      (spring?.42:wave?.63:.53)*span,spring?Stamp.Coil:wave?Stamp.Surf:Stamp.Exhaust)
    if(wave){
      const t=(time*2.8+.21)%1
      const size=(.25-.08*t)*span
      this.mark(Stamp.Fleece,0xe9ffff,power*smooth(t,0,.14)*(1-t),x+side*span*(.58+.77*t),
        .24+height*(1+t),rear+length*(.39+.61*t),size,size,false,t)
      if(motion)for(let i=0;i<5;i++){
        const foam=(time*2.8+i*.37)%1
        const lift=foam*(1-foam)*(.66+.47*Math.sin(i*5))
        this.chip(i%2?color:0xebffff,x+side*span*(.34+foam*(.86+.42*Math.cos(i))),
          .21+height*foam+lift*span,rear+length*foam,.21*(1-foam)*span*power,.083*span,side*.38,foam-.5)
      }
    }else this.mark(Stamp.Light,color,.82*power,x,.26,rear+.24*span,.51*span,.41*span,false)
  }

  private wake(s:number,time:number,color:number,power:number,motion:boolean) {
    const rear=Math.abs(s)<.5?.89:1.54
    if(this.fine && motion) {
      this.mark(Stamp.Light,color,.59*power,s,.16,rear,.47,.34,false)
      this.mark(Stamp.Light,color,.48*power,s,.045,rear+.54,.48,1.18)
      // Budget the same three decals per wheel, even with a full grid.
      // Detached embers stay in the solid grit batch.
      this.spark(color,.92*power,s,.114,rear,0,.125,2.19,.26)
      for(let i=0;i<8;i++){
        const t=(time*4.9+i*.386+3+s)%1
        const span=.31*Math.sin((i+1)*s*3.66)
        const lift=.52+.25*Math.sin((i+1)*s*10)
        this.chip(i%3?color:0xfff6d5,s+span*t,.14+t*(lift-t*.44),rear+2.22*t,
          (.13+.19*Math.sin(2.6*t))*(1-t)*power,.021,span*.45,(.88*t-lift)*.45)
      }
      return
    }
    this.mark(Stamp.Light,color,.94*power,s,.19,rear,.56,.487,false)
    this.mark(Stamp.Light,color,.51*power,s,.045,rear+.2,.6,1.96)
    if(!motion)return
    this.mark(Stamp.Streak,color,power*.86,s,.139,rear+1.3,.49,1.56)
    const count=Math.round(7*this.density.density)
    for(let i=0;i<count;i++){
      const t=(time*4.9+i*.386+3+s)%1
      const d=(i+1)*s
      const x=s+.23*t*Math.sin(d*3.66)
      const y=.14+t*(.44+.32*Math.sin(d*10)-t*.39)
      if(y>.03)this.chip(i%3?color:0xfff6d5,x,y,rear-.12+t*3.43,
          (.5+.39*Math.sin(d))*(1-t)*power,.075*this.density.width,s*.097,.16*t-.09)
    }
  }

  private spark(color:number,alpha:number,x:number,y:number,z:number,dx:number,dy:number,dz:number,width:number,kind=Stamp.Spark) {
    const {mesh,detail}=this.marks,i=mesh.count
    if(i>=detail.count || alpha<=.001)return
    const ray=this.pull.set(dx,dy,dz)
    const length=ray.length()
    if(length<.001)return
    this.axis.copy(this.basis).multiply(this.tilt.setFromUnitVectors(up,ray.multiplyScalar(1/length)))
    mesh.setColorAt(i,this.tint.setHex(color))
    detail.setXY(i,kind,kind>=Stamp.Coil && dx<0?-alpha:alpha)
    this.place(mesh,x+dx*.5,y+dy*.5,z+dz*.5,width,length*.5,1)
  }

  private drift(race:Race,driver:SceneState['player'],time:number,motion:boolean,launch:boolean) {
    const contact=rearFootprints[driver.car.id]
    const rear=contact[0],halfTrack=contact[1],tread=contact[2]
    const tier=launch?race.miniTurboTier:race.driftTier
    const color=tiers[tier]
    const power=launch?smooth(race.miniTurbo,0,.16):.47+.53*race.driftCharge
    const y=.073+(motion?.16*race.hop:0)
    if(power<.001)return
    // Match the spray's signed slip. The tail trails the actual path of
    // the car while the first sparks still point along the rolling tyre.
    const slip=Math.sin(driver.yaw)-driver.sideSpeed/Math.max(8,driver.speed)
    const kick=motion && launch?1-smooth(turboSeconds[tier]-race.miniTurbo,.04,.32):0
    const fine=this.fine && motion
    if(kick)this.mark(Stamp.Blast,color,(fine?.48:.84)*kick,0,.13,rear,.72+(1-kick)*(2.4+.35*tier))
    const seedTime=driver.distance*.09+time*1.94
    for(let side=halfTrack?-1:0;side<=1;side+=2){
      const x=side*halfTrack
      const radius=(.63+.083*tier+.08*kick)*power*(fine?.76:1)
      const glow=fine?.73*power:power
      this.mark(Stamp.Light,color,.8*glow,x,.04,rear+.39,radius+.23,launch?(fine?1.72:2.42):1.38)
      this.mark(Stamp.Light,color,.86*glow,x+side*tread*.51,y+.08,rear+.29,radius,radius*.76,false)
      if(launch){
        if(fine)this.mark(Stamp.Streak,color,.53*power,x,y,rear+1.01,.29+.029*tier,1.14)
        else this.mark(Stamp.Streak,color,power,x,y,rear+1.65,.44+.05*tier+.15*kick,1.78)
      }

      // Each chime adds one long spoke at the contact patch. At release
      // the same colours pull into nearly parallel trails.
      const pulse=motion?.5+.5*Math.sin(24*time+side):.5
      for(let i=0;i<tier;i++){
        // The bike has a single fan centred on one tread.
        const spoke=side?side*(1-.35*i):i-.5*(tier-1)
        const dx=launch?(side?side*(.12+.17*i):.44*spoke)+spoke*kick*1.37:.91*slip+1.33*spoke
        const dz=launch?3.36:2.39-1.08*Math.abs(spoke)
        if(!motion){
          // Fixed lamp bars still show the number of levels without
          // moving glints, loose sparks or the expanding launch ring.
          if(!launch)this.mark(Stamp.Streak,color,power,x+dx*.5,y,rear+dz*.5,
            .24,Math.hypot(dx,dz)*.5,true,Math.atan2(dx,dz))
          continue
        }
        const dy=launch?.08+.11*Math.abs(spoke):.24+.12*pulse*(i+1)
        if(fine){
          const reach=launch?.59+.084*kick:1
          this.spark(color,power*(launch?.77+.23*kick:1),x,y,rear,dx*.86,dy*.83,dz*reach,.165+.017*tier+.025*kick)
        }else this.spark(color,power*(launch?.51+.49*kick:1),x,y,rear,dx,dy,dz,.16+.044*tier+.09*kick)
      }
      if(!motion)continue
      const size=(.21+.04*tier+.1*kick)*(.8+.4*pulse)*(side?1:.77)*(fine?.41:1)
      this.mark(fine?Stamp.Light:Stamp.Gleam,fine?0xfff7e6:color,power,
        x+side*(tread*.5+.11),y+.11,rear+.39,size,size,false,.29*side)

      // Use distance as well as time so the hot grit sweeps backwards
      // faster on a quick exit without a phase jump when speed changes.
      const count=Math.round((4+2*tier)*this.density.density)
      const fan=launch?.38+.47*kick:.97+.21*tier
      for(let i=0;i<count;i++){
        const seed=i+13*side
        const phase=seedTime*(1+.15*Math.sin(seed*9))+i*.618+side*.27
        const t=phase-Math.floor(phase)
        const sign=side||(i%2?-1:1)
        const reach=launch?(fine?2.54:3.6):1.98+.35*Math.cos(seed*4)
        const dx=sign*fan*(.88+.59*Math.sin(seed*4))+.95*slip
        const lift=(.88+.41*Math.cos(seed*11))*(launch?.72:power)
        const height=y+t*(lift-.74*t)
        if(height<.04)continue
        const trail=Math.min(t,(fine?.17:.29)+.07*Math.cos(seed))
        const start=t-trail
        this.spark(color,power*(1-t*t),x+start*dx,y+start*(lift-.74*start),rear+start*reach,
          dx*trail,trail*(lift-.74*(start+t)),reach*trail,(.088+.017*tier)*this.density.width)
        if(i%3===0)this.chip(0xfff8eb,x+t*dx,height,rear+t*reach,(fine?.096:.21)*power*(1-t),
          (fine?.022:.047)*this.density.width,Math.atan2(dx,reach),Math.atan2(1.48*t-lift,reach))
      }
    }
  }

  // Only the nearby strip needs upright lights. Sample each pair on the
  // real curve, so the flares follow the rails over crests and down dips.
  private runners(gate:ItemGate,gap:number,time:number,bumper:boolean) {
    const levels=bladeCount(gate.length)
    const start=gate.distance-gate.length*.5
    for(let i=0;i<levels;i++) {
      const t=(i+.5)/levels
      const ahead=gap+(t-.5)*gate.length
      const gain=smooth(ahead,bumper?2:-6,bumper?6:-2)*(1-smooth(ahead,32,65))
      if(gain<=.001)continue
      const wave=.5+.5*Math.cos(Math.PI*2*(t-padFlow(time)))
      const height=.23+.34*wave*wave
      this.locate(start+gate.length*t,gate.lateral)
      for(let side=-1;side<=1;side+=2) {
        const x=gate.width*.406*side
        this.mark(Stamp.Light,0x139fc2,(.33+.28*wave)*gain,x,.19,0,.68,.59,false)
        this.mark(Stamp.Fin,aqua,.95*gain,x,.14+height,0,.21,height,false)
      }
    }
  }

  // Two fountains follow the real runners over a crest. Sample ahead of
  // the driver so a close pass naturally occludes the trails. Reel them
  // in before the lane ends, even on a fast or very late entrance.
  private padReward(driver:SceneState['player'],gate:ItemGate,age:number,bumper:boolean,motion:boolean) {
    const remaining=this.gap(gate.distance,driver.distance)+gate.length*.5
    const ahead=Math.min(remaining-.48,bumper?10.5:7.5)
    const alpha=(1-smooth(age,.31,.58))*smooth(ahead,bumper?5.9:3.9,bumper?9.5:6.8)
    if(alpha<=.001)return
    this.locate(driver.distance+ahead,gate.lateral)
    const rise=motion?1-(1-Math.min(1,age/.265))**2:1
    const pop=motion?smooth(age,.04,.15)*(1-smooth(age,.15,.29)):0
    const tall=hasTallCab(driver.car)||driver.car.id==='rover'
    const lift=.27+rise*(bumper?2.07:tall?4.86:4.19)
    const z=(ahead-(bumper?6.34:5.7))*rise
    const size=(bumper?.182:tall?.47:.41)*(.39+.61*rise+.19*pop)
    for(let side=-1;side<=1;side+=2) {
      const foot=side*gate.width*.406
      const target=driver.lateral-gate.lateral+side*(bumper?1.81:3.87)
      const dx=(target-foot)*rise
      const x=foot+dx,y=.17+lift
      this.spark(aqua,(motion?.87:.52)*alpha,foot,.17,0,dx,lift,z,bumper?.134:.21,Stamp.Fountain)
      if(this.fine&&motion){
        const r=size*(.27+.18*pop)
        this.mark(Stamp.Gleam,aqua,alpha,foot,.19,0,r*2,r*1.54,false,side*rise)
      }
      this.mark(Stamp.Pickup,aqua,alpha,x,y,z,size,size*1.14,false,-side*.24*rise)
    }
  }

  // Only the outside tyre reaches the hayfield. Peat kicks up at both
  // rear contacts, then clears as the tread recovers. Reuse the spark pool.
  private cuttings(time:number,speed:number,wheel:number,side:number,amount:number,mud:boolean,motion:boolean) {
    const rear=wheel<.5?.95:1.68
    if(!motion) {
      const tread=mud?0x542915:this.winter?0xd4eaff:0x829034
      this.mark(Stamp.Light,tread,.89*amount,side*wheel,.08,rear+.82,.56,1.41)
      return
    }
    if(mud)this.mark(Stamp.Light,0x432512,.77*amount,side*wheel,.073,rear+.87,.57,1.57)
    const count=Math.round((mud?15:11)*amount*this.density.density)
    const speedFactor=Math.min(1,speed/34)
    for(let i=0;i<count;i++){
      const id=i+13*side
      const t=(time*(3.4+Math.sin(id)*.35)+i*.618)%1
      const x=side*(wheel+t*(.53+.38*Math.cos(id*11)))
      const y=.05+t*(((mud?1.54:1)+.67*Math.cos(id*17))*speedFactor-1.61*t)
      if(y<0)continue
      const z=rear+t*(1.2+speedFactor*2.83)
      const tint=mud?(i%3?0x3f251a:0x79502d):this.winter?(i%2?0x93a9c5:0xf4fbff):(i%2?0x758a26:0xc1c556)
      const stem=!mud&&!this.winter
      const blade=this.track.openSides?.55+.16*Math.sin(id*3.1):1
      const width=stem?.061*blade:mud?.14+.043*Math.sin(id*1.7):.11
      this.chip(tint,x,y,z,(stem?.32*blade:mud?.187:.15)*(1-t*.65),width*this.density.width,id+7*t,11*t)
    }
  }

  private sign(gate:ItemGate,gap:number,eye:T.Vector3,notice:number,speed:number,guided:boolean,pickupGap:number,paired:boolean,reveal:number) {
    const {distance,lateral}=gate,pad=gate.kind==='pad'
    const fast=smooth(speed,30,64)
    // Hand off to the rails as the lane comes into view. At racing speed
    // the face withdraws from 60 m, leaving the actual bend unobstructed.
    // The overhead signs show both fork choices. On a bend a distant
    // boost arrow can appear beneath the opposite sign until the split.
    const fork=pad && this.racing && forkAt(raceStunts(this.track).forks,distance)
    const fade=fork?smooth(gap,50,64):smooth(gap,notice,notice+42)
    const gain=smooth(gap,9,19)*(1-fade)*reveal
    const preview=smooth(gap,15+12*fast,40+20*fast)
    if(preview<=.001 || gain<=.001)return gain
    // Preserve ink contrast until the ground rails are clearly readable.
    // Collapse towards the pointer first, then fade in the last few metres.
    const alpha=smooth(gap,15+12*fast,23+16*fast)*gain
    const far=T.MathUtils.lerp(smooth(gap,42,82),smooth(gap,19,72),fast)
    // On quick approaches grow the symbol until about a second before the
    // crossing. Its post stays rooted in the exact centre of the usable lane.
    const normal=T.MathUtils.clamp((gap-42)*.025,0,3.45)
    const help=guided?fast*smooth(gap,86,178):0
    const scale=1+T.MathUtils.lerp(normal,3.45*smooth(gap,12,89),fast)+2.93*help
    this.locate(distance,lateral)
    this.matrix.lookAt(eye,this.origin,up)
    this.basis.setFromRotationMatrix(this.matrix)
    const right=this.sample.right
    const projected=lateral*(right.x*this.matrix.elements[0]+right.z*this.matrix.elements[2])
    // Paired surfaces start at the same station. Spread the previews
    // across the two verges, keeping each pointer on its true lane.
    const offset=paired?Math.max(13.5,2.36*scale):(1.72+.09*help)*scale
    const spread=paired?smooth(gap,28,58):far
    const x=spread*(Math.sign(lateral)*offset-projected)
    // Keep the faces above the road horizon even when the turn ahead is
    // projected behind one of them. Only a slim pointer reaches the lane.
    // Separate the far strip from the intervening prize row.
    const stack=smooth(pickupGap,-54,0)*(1-smooth(pickupGap,14,67))
    const lift=(.042+.024*smooth(gap,108,156))*gap+(this.racing?0:21-help*10)*stack
    const baseY=((pad?1.25:1.11)+.48*far)*scale+T.MathUtils.lerp(1.3,lift,fast)
      +(this.racing?.086*gap*stack:0)
    // The closed diamond occupies more of its rectangle than the open
    // chevrons. Taper it sooner so a tight bend stays visible underneath.
    const face=scale*(.38+.62*preview)*(pad?1:.87+.13*smooth(gap,62,83))
    // Keep the skid pictogram legible at ordinary Rookie speeds. Lift
    // the enlarged face by its extra height to preserve the road below.
    const minimum=pad?0:.049*(gap+7)*smooth(gap,26,40)*(1-smooth(gap,58,84))
    const w=Math.max(minimum,(pad?1.62:1.06+.56*far)*face)
    const baseH=(pad?1.04+.64*far:1+.68*far)*face
    const h=Math.max(minimum,baseH),y=baseY+h-baseH
    const color=pad?aqua:0xff7223
    if(spread>.01) {
      const rise=y-h*.44
      this.mark(Stamp.Post,color,alpha*spread*(.7-.16*stack),x*.5,rise*.5,0,
        (.16+.055*stack)*face,Math.hypot(x,rise)*.5,false,-Math.atan2(x,rise))
    }
    this.mark(pad?Stamp.Arrow:Stamp.Warning,color,alpha,x,y,0,w,h,false)
    return gain
  }

  private gap(d:number,at:number) {
    return d-at-this.track.length*Math.round((d-at)/this.track.length)
  }

  private once(log:Float64Array,cursor:number,key:number) {
    if(log.includes(key))return false
    log[this.heardCursor[cursor]]=key
    this.heardCursor[cursor]=(this.heardCursor[cursor]+1)%log.length
    return true
  }

  // Today's bale, tyre and parcel hits are M booms, a guard's block is an S
  // pop and a collected cog shatters. Each blast sends one boom through the
  // impact bus; the seat on camera also feels its own hit, a near blast and
  // its own cog smash (decision §2.8). The kit never shakes a camera itself.
  private itemBlasts(race:Race,frame:SceneState,motion:boolean,prime:boolean,eye:T.Vector3) {
    const {items}=race
    const host=race.splitHost
    const seat=host && host!==race ? 1 : 0
    // A new race (a Retry, or a clock that went back) starts with no memory
    // of the last one: its event ids start again from one.
    if((host ?? race)!==this.session || frame.time<this.clocks[seat]-.25)this.restart(host ?? race)
    this.clocks[seat]=frame.time
    this.eyes[seat].copy(eye)
    this.quiet??=new QuietZones(this.track,quietPoints(this.scene()))
    const local=(index:number|undefined)=>index===items.playerIndex || (!!host && index===1-items.playerIndex)
    const legacy=items.legacyDeck
    for(const e of items.events){
      // A weapon's own blast event carries its radius; its size follows the item.
      const burst=e.kind==='blast' && !!e.item
      // A weapon's hit carries only the seat's reaction: the detonation's
      // blast event booms once, however many cars it reaches (§2.8).
      const struck=e.kind==='hit' && !!e.item && showsWeapon(e.item,legacy)
      const boom=(e.kind==='hit' && !!e.item && e.item!=='oil' && !struck) || burst
      const pop=e.kind==='block', smash=e.kind==='pickup'
      const show=e.item && !smash ? this.showFor(e.item,legacy) : undefined
      const used=e.kind==='use' && !!show && (!!show.use || !!show.launch)
      if(!boom && !pop && !smash && !struck && !used)continue
      this.locate(e.distance,e.lateral,0,0)
      const o=this.origin, own=e.racer===items.playerIndex
      const quiet=this.quiet.at(e.distance)
      if(smash)this.blasts.smash(e.id,o.x+this.normal.x*1.3,o.y+this.normal.y*1.3,o.z+this.normal.z*1.3,
        prizeColor(e.lateral),e.age,this.normal)
      else if(!struck){
        const ford=fordDepth(this.track,e.distance,e.lateral)>0
        const surface=ford?BlastSurface.Spray:this.winter?BlastSurface.Snow:BlastSurface.Dust
        const view=this.blastView
        view.own=own;view.motion=motion;view.time=frame.time;view.seat=seat;view.prime=prime
        view.quiet=quiet;view.surface=surface;view.water=ford
        if(used)show!.use?.(e,view)
        else {
          const drawn=e.tags!==styleTag.block && !!show?.blast && show.blast(e,view)
          const weapon=e.item as WeaponKind
          if(!drawn)this.blasts.blast(e.id,burst?blastSizes[weapon]?.size ?? 'M':boom?'M':'S',e.item ?? '',o.x,o.y,o.z,
            burst?e.radius ?? blastRadius(weapon):boom?4:1.5,'circuit',quiet,e.age,surface,ford,this.normal)
          if(own && e.tags!==styleTag.block)this.blasts.hideWord(e.id,seat)
          if(burst && e.heat)this.blasts.hot(e.id,e.heat)
        }
      }
      if(prime)continue
      if(used){
        // The user's own launch: a light boom on their seat only.
        if(show!.launch && own && this.once(this.heardSeat,1,e.id*2+seat)){
          const m=hotLaunch(e.heat ?? 0)
          impacts.emit({kind:m.kind,intensity:quiet?quieter(m.intensity):m.intensity,audio:m.audio,seat,
            shake:m.shake,kick:m.kick,x:o.x,y:o.y,z:o.z,cause:'blast',delay:boomDelay(e.item,'fire')})
        }
        continue
      }
      if(!smash && !struck && this.once(this.heardWorld,0,e.id)){
        const moment=impactEmits[burst && e.heat===3?'boomL':burst?boomMoment(e.item as WeaponKind):boom?'boomM':'pop']
        let {x,y,z}=o
        // One listener hears both seats: place the sound at the distance
        // from the nearer seat. A blast a local seat caused stays within 40 m.
        const near=host ? Math.min(o.distanceTo(this.eyes[0]),o.distanceTo(this.eyes[1])) : o.distanceTo(eye)
        const reach=Math.min(near,local(e.owner)?localBoomReach:Infinity)
        const from=host ? this.eyes[0] : eye, gap=o.distanceTo(from)
        if(gap>reach+.01){
          const k=reach/gap
          x=from.x+(o.x-from.x)*k
          y=from.y+(o.y-from.y)*k
          z=from.z+(o.z-from.z)*k
        }
        impacts.emit({kind:moment.kind,intensity:quiet?quieter(moment.intensity):moment.intensity,x,y,z,cause:'blast',
          delay:burst?boomDelay(e.item,'hit'):0})
      }
      // One softer answer to a pink blast, timed by the race and shared
      // across both views. Negative keys cannot collide with event ids.
      if(burst && e.heat===3 && e.age>=.09 && e.age<.3 && this.once(this.heardWorld,0,-2-e.id)){
        impacts.emit({kind:impactEmits.boomL.kind,intensity:quieter(impactEmits.boomL.intensity),x:o.x,y:o.y,z:o.z,cause:'blast'})
      }
      if(!this.once(this.heardSeat,1,e.id*2+seat))continue
      if(smash){
        if(own){
          const m=impactEmits.smash
          impacts.emit({kind:m.kind,intensity:m.intensity,audio:false,seat,shake:m.shake,punch:m.punch,x:o.x,y:o.y,z:o.z})
        }
        continue
      }
      if(!boom && !struck)continue
      const punch=impactEmits.boomM.punch
      const reaction=e.reaction==='bounce'||e.reaction==='spin'||e.reaction==='flip'?impactEmits[e.reaction]:undefined
      if(own && reaction)impacts.emit({kind:reaction.kind,intensity:reaction.intensity,audio:false,seat,
        shake:reaction.shake,punch,x:o.x,y:o.y,z:o.z})
      else if(boom && o.distanceTo(eye)<=boomPunchReach)
        impacts.emit({kind:'crash',intensity:.05,audio:false,seat,shake:1e-6,punch,x:o.x,y:o.y,z:o.z})
    }
    // A flip lands at the end of its airborne part: a touchdown thump. A
    // flip that only wobbles (Motion off, in a loop or a ford) never lands.
    const state=items.states[items.playerIndex]
    const mark=state?.reaction
    const player=race.racers[items.playerIndex]
    const air=mark?.kind==='flip' && motion && player && !inRaceLoop(this.track,player.distance) &&
      !(fordDepth(this.track,player.distance,player.lateral)>0) ? .6*poseLength(mark) : Infinity
    if(!prime && mark && this.landed[seat]<air && state.react>=air){
      const m=impactEmits.touchdown
      impacts.emit({kind:m.kind,intensity:m.intensity,audio:m.audio,seat,cause:'landing',x:eye.x,y:eye.y,z:eye.z})
    }
    this.landed[seat]=mark?state.react:0
    if(prime)this.blasts.prime()
    else this.blasts.update(Math.max(this.clocks[0],this.clocks[1]),undefined,motion,seat)
  }

  private restart(session:object) {
    this.session=session
    this.heardWorld.fill(-1)
    this.heardSeat.fill(-1)
    this.heardCursor=[0,0]
    this.clocks.fill(-Infinity)
    this.landed.fill(0)
    this.blasts.reset()
    this.heat.reset()
  }

  // The topmost node this kit hangs under: the race scene once it is built.
  private scene() {
    let top:T.Object3D=this.root
    while(top.parent)top=top.parent
    return top
  }

  update(race:Race,frame:SceneState,motion:boolean,prime=false,bumper=false) {
    const {items}=race
    const at=frame.player.distance, time=motion?frame.time:0
    this.root.visible=items.enabled
    if(!items.enabled)return
    this.lanes.update(items.gates,time)
    this.finish.uniforms.clock.value=time
    for(const mesh of this.pool)mesh.count=0
    // Assisted Rookie has another second to interpret the distant symbols.
    // Cap the preview to avoid stacking multiple rows on top of one another.
    const guided=race.assisted&&race.difficulty==='rookie'
    const notice=T.MathUtils.clamp(frame.player.speed*(guided?3.5:2.5),80,260)
    this.samplePath(at,frame.player.lateral,frame.player.speed,this.viewer)
    const eye=this.viewer.position.addScaledVector(this.viewer.right,frame.player.lateral)

    let pickupGap=Infinity,signGap=Infinity,reveal=1
    const gates=items.gates
    // Dense choices need only the next row of signs. Include the other
    // lane at that same station and wrap the preview across the lap line.
    if(this.racing)for(const g of gates)if(g.kind!=='crate'){
      const gap=this.gap(g.distance,at)
      if(gap>23 && gap<signGap)signGap=gap
      if(gap>0 && gap<=23)reveal=1-smooth(gap,0,23)
    }
    for(let gateIndex=0;gateIndex<gates.length;gateIndex++){
      const g=gates[gateIndex]
      const gap=this.gap(g.distance,at)
      if(g.kind!=='crate'){
        if(this.racing && g.kind==='pad' && gap>-g.length*.5-6 && gap<65+g.length*.5) {
          this.runners(g,gap,time,bumper)
        }
        if(g===race.padHop?.target && race.padHop.offered) {
          const entry=gap-g.length*.5
          const gain=smooth(entry,bumper?1:-3,bumper?5:1)*(1-smooth(entry,notice*.69,notice))
          if(gain>.001) {
            this.locate(g.distance-g.length*.5,g.lateral)
            const ready=race.padHop.cue==='hop'
            // Keep both flags below the line of sight to the next
            // bend, including on the downhill approach at Háls.
            const height=ready?1.04:.87
            for(let side=-1;side<=1;side+=2) {
              const x=side*(g.width*.5-.49)
              this.mark(side<0?Stamp.LeftFlag:Stamp.RightFlag,gold,gain,x,height,0,.59,height,false)
              if(ready)this.mark(Stamp.Light,gold,.68*gain,x,.26,0,.89,.86,false)
            }
          }
        }
        if(gap>9&&gap<notice+42 && (!this.racing || gap<=signGap)) {
          const paired=gates[gateIndex-1]?.distance===g.distance||gates[gateIndex+1]?.distance===g.distance
          const gain=this.sign(g,gap,eye,notice,frame.player.speed,guided,pickupGap,paired,gap>23?reveal:1)
          const entry=gap-g.length*.49
          if(entry>1) {
            const light=gain*smooth(entry,1,12)
            const pad=g.kind==='pad'
            this.locate(g.distance-g.length*.49,g.lateral)
            for(let side=-1;side<=1;side+=2) {
              const x=g.width*.46*side
              this.mark(Stamp.Light,pad?aqua:0xff7328,light*.84,x,.2,0,.53,.78,false)
              this.mark(Stamp.Streak,pad?0xc9ffff:0xff8c31,light,x,.32,0,.27,.39,false,Math.PI)
            }
          }
        }
        continue
      }
      // Gates are in course order. Use the row even on cooldown so another
      // car collecting a prize cannot make the lane guidance jump.
      if(!g.field)pickupGap=gap
      if(g.cooldown>0)continue
      if(gap<=-4||gap>232)continue
      if(this.racing&&items.collected(g))continue
      // With a full slot no prize is claimed. Retract it before it could
      // clip through the roof or pass between the chase camera and driver.
      const near=bumper?2.6:Math.abs(g.lateral-frame.player.lateral)<2?-1:-4
      const gain=smooth(gap,near,bumper?7:near+2.5)*(1-smooth(gap,163,232))
      if(gain<.001)continue
      this.locate(g.distance,g.lateral)
      // The collecting car's roof only reaches a gear in the final metres.
      // Keep the row level during the decision, then clear the spoiler
      // directly ahead without moving the socket or collision rectangle.
      const lift=bumper?0:(hasTallCab(frame.player.car)?1.74:.96)
        *(1-smooth(gap,7,19))*(1-smooth(Math.abs(g.lateral-frame.player.lateral),1.1,2.5))
      this.cog(time,g.lateral*.29+g.distance*.04,gain,g.lateral,lift,gap,g.twin && items.pockets>1)
    }
    const seat=race.splitHost && race.splitHost!==race ? 1 : 0
    const legacy=items.legacyDeck
    this.heat.begin(items.events,index=>race.racers[index]?.steer ?? 0,index=>seat && index<2 ? 1-index : index,
      frame.time,this.blasts.lensOf(seat) ?? eye,!!race.splitHost)
    if(this.shows.length){
      const view=this.frameView
      view.seat=seat;view.prime=prime;view.motion=motion;view.time=time
      for(const show of this.shows)show.frame?.(view)
    }
    for(const shot of items.shots) {
      const gap=this.gap(shot.distance,at)
      if(gap< -8 || gap>182)continue
      const direction=shot.speed<0?-1:1
      this.locate(shot.distance,shot.lateral,direction*Math.atan2(shot.sideSpeed,Math.abs(shot.speed)),shot.speed)
      const show=this.showFor(shot.kind,legacy,true)
      if(show?.projectile){
        const view=this.shotView
        view.gap=gap;view.own=shot.owner===items.playerIndex;view.motion=motion;view.time=time;view.seat=seat;view.prime=prime
        // A show that names the middle of its shot gets the fire of a hot one.
        view.at!.x=NaN
        show.projectile(shot,view)
        if(!prime && shot.heat && view.at!.x===view.at!.x)this.heat.shot(shot,view.at!,this.basis)
        if(!prime && shot.air && view.own && shot.target>=0){
          const target=race.racers[shot.target]
          this.locate(target.distance,target.lateral)
          this.heat.landing(this.origin,this.basis)
        }
        continue
      }
      if(shot.kind==='parcel'){
        this.parcel(shot,gap,shot.owner!==items.playerIndex,motion)
        continue
      }
      if(shot.kind==='oil'){
        // The film spreads out over its harmless interval, reaching full
        // width at the same simulation instant that contact can cost speed.
        const age=oilTime.life-shot.life
        const ready=age>=oilTime.prime
        const spread=motion?.44+.56*smooth(age,0,oilTime.prime):1
        const opacity=Math.min(ready?.97:.86,shot.life*3)
        const {halfWidth,halfLength}=oilFootprint
        this.mark(Stamp.Slick,ready?0xffffff:0,opacity,0,.051,0,halfWidth*spread/rimRadius,halfLength*spread/rimRadius)
        if(shot.owner!==items.playerIndex&&gap>6&&gap<150) {
          const scale=1+2.49*smooth(gap,15,95)
          const alpha=smooth(gap,6,14)*(1-smooth(gap,108,150))*Math.min(1,shot.life*3)
          const height=.24+.85*smooth(gap,14,86)
          const road=this.tilt.copy(this.basis)
          this.basis.setFromRotationMatrix(this.matrix.lookAt(eye,this.origin,up))
          const far=smooth(gap,25,47)
          // The halo is a range cue. The smaller upright end stops always
          // span the exact slippery width, including while the slick spreads.
          const radius=(gap+7)*.08
          this.mark(Stamp.SlickHalo,paint.oil,alpha*far,0,.18+.188*radius,0,radius,.188*radius,false)
          const cue=ready?paint.oil:0
          this.mark(Stamp.Drop,cue,alpha,0,1.75*scale+.66*far,0,1.18*scale,1.08*scale,false)
          this.basis.copy(road)
          this.mark(Stamp.SlickEdge,cue,ready?alpha:.48*alpha,0,.04+height,0,halfWidth,height,false)
        }
        continue
      }
      const hay=shot.kind==='bale',color=shotTint(shot.kind,legacy)
      // Airborne bales are harmless. Keep their flight legible even with
      // decorative movement disabled, and land at the collision arm time.
      const air=hay?T.MathUtils.clamp((baleTime.life-shot.life)/baleTime.launch,0,1):0
      const lift=air*(1-air)*4.8
      if(!this.jump.airborne)this.mark(Stamp.Light,0x111522,.77-lift*.23,0,.045,0,hay?1.42:.84,1.2)
      this.axis.copy(this.basis)
      if(hay)this.axis.multiply(baleAngle)
      else {
        // A loose wheel wobbles across its path. Expose the orange bead
        // and open centre even when a player looks straight along the road.
        const tilt=motion?Math.sin(shot.distance*.47):0
        this.axis.multiply(this.tilt.setFromAxisAngle(up,-.78-.13*tilt))
        this.axis.multiply(this.tilt.setFromAxisAngle(back,-.17+.08*tilt))
      }
      if(motion)this.axis.multiply(this.tilt.setFromAxisAngle(across,-shot.distance/.72))
      this.place(hay?this.bales:this.tyres,0,.73+lift,0,1)
      this.mark(Stamp.Light,color,.42,0,.086+lift,direction*1.03,.61,1.25)
      if(motion)for(let i=0;i<6;i++) {
        const t=(time*5.1+i*.37)%1
        this.chip(color,Math.sin(i*8)*(.19+t*.57),.16+lift+.32*Math.abs(Math.sin(t*3+i)),direction*(.75+t*1.9),
          .19*(1-t),.046,direction<0?Math.PI:0,-.16)
      }
    }
    for(let i=0;i<frame.racers.length;i++) {
      const r=frame.racers[i],s=items.states[i]
      if(!s || r.finished!==null)continue
      const onCamera=i===items.playerIndex
      const relative=onCamera?0:this.gap(r.distance,at)
      if(Math.abs(relative)>143)continue
      const charge=!i&&race.driftCharge>0
      const mini=!i&&race.miniTurbo>0&&!driftOnHold(race)
      // Let the two physical contact patches take over from the single
      // outside-wheel strip. Mud still belongs to the item that caused it.
      const soil=!i&&r.speed>4&&(s.slow>0||race.grass>.2&&!(motion&&this.tyreClippings))
      if(!s.shield && !s.magnet && !s.turbo && !s.pad && !s.slip && !s.hit && !charge && !mini && !soil)continue
      const stunt=this.locate(r.distance,r.lateral,r.yaw,r.speed)
      const tractor=r.car.id.startsWith('massey'),bike=r.car.id==='motorbike'
      const wheel=tractor?1.12:bike?.24:.81
      if(soil && !stunt && !fordDepth(this.track,r.distance,r.lateral)){
        if(s.slow>0) {
          const amount=Math.min(1,s.slow*1.72)
          this.cuttings(time,r.speed,wheel,-1,amount,true,motion)
          this.cuttings(time,r.speed,wheel,1,amount,true,motion)
        } else this.cuttings(time,r.speed,wheel,Math.sign(r.lateral),race.grass,false,motion)
      }
      if(s.shield && (i||!bumper)) {
        this.axis.copy(this.basis)
        if(hasTallCab(r.car))this.place(this.shields,0,.81,0,2.27,1.61,3.38)
        else if(bike)this.place(this.shields,0,.52,0,.93,1.19,1.74)
        else this.place(this.shields,0,.58,0,1.65,1.22,2.86)
      }
      if(s.magnet && (onCamera || relative > -3)) {
        // Dim a rival's magnet as it passes underneath the chase camera.
        // At that distance the visible arc would otherwise span the lane.
        const glow=onCamera?1:smooth(relative,-3,4)
        this.mark(Stamp.Magnet,rose,.92*glow,0,.11,0,2.31,3.42,true,Math.sin(time*3.5)*.21)
        if(motion)for(let j=0;j<8;j++){
          const t=(time+j*.28)%1,sign=j%2?1:-1
          const x=sign*(2.82-t*1.59)
          this.chip(sign<0?rose:aqua,x,.18+.37*Math.sin(t*Math.PI),2.1*Math.sin(j*3.7),
            .56*t*glow,.083*glow,Math.PI*.5*sign,.08)
        }
      }
      if(charge || mini)this.drift(race,r,time,motion,mini)
      else if(s.turbo || s.pad) {
        const power=Math.min(1,Math.max(s.pad,s.turbo)*5)
        const duration=s.turbo?this.boostDuration(items,i):0
        const special=duration===itemTime.spring || duration===itemTime.wool ||
          duration===itemTime.wave || duration===itemTime.jet
        for(let side=-1;side<=1;side+=2){
          if(special)this.prizeWake(side,wheel,time,duration,Math.min(1,s.turbo*5),bumper&&onCamera,motion)
          else this.wake(side*wheel,time,s.turbo?gold:aqua,power,motion)
        }
      }
    }
    const flash=race.padHop?.flash
    if(flash) {
      this.locate(at,frame.player.lateral,0,frame.player.speed)
      const rise=motion?Math.sqrt(1-flash):.5
      this.mark(Stamp.Blast,gold,.95*flash,0,.14,0,2.84+rise*2.4)
      for(let side=-1;side<=1;side+=2) {
        const x=side*(bumper?1.16:2.12+rise*.64), y=bumper?.61:.71+rise*1.2
        const z=bumper?-3.82:1.37, size=bumper?.26:.66
        this.mark(Stamp.Pickup,gold,Math.min(1,flash*2),x,y,z,size,size,false)
      }
    }
    for(const e of items.events) {
      const gap=this.gap(e.distance,at)
      // A turned rack and a full one speak in the HUD, not on the road.
      if(e.age>.69 || e.kind==='warning' || e.kind==='switch' || e.kind==='full' || Math.abs(gap)>90)continue
      // A Hvellur pop is the user's blast: its show draws sparks, not a guard.
      if(e.kind==='block' && e.item==='shockwave')continue
      // Yield the save marker to a new warning. A second hazard can
      // arrive while the original assist event is still fading.
      if(e.deflected && (e.age>.4 || items.states[e.racer]?.warning || latestSave(items.events,e.racer)!==e))continue
      this.locate(e.distance,e.lateral,0,0)
      const collect=e.kind==='pickup',impact=e.kind==='hit'||e.kind==='block'
      const color=e.deflected?0x94ffaf:e.kind==='block'||e.kind==='pad'?aqua:e.kind==='mud'?0x9f632f:collect?gold:e.item?tint(e.item,legacy):gold
      const radius=motion?.63+Math.sqrt(e.age)*3.19:1.5
      if(!collect&&!impact) {
        // Acknowledge our throw in gold. The armed parcel still warns in red.
        const ownParcel=e.kind==='use' && e.racer===items.playerIndex && e.item==='parcel'
        this.mark(Stamp.Blast,ownParcel?gold:color,(1-e.age/.69)*.84*(ownParcel?.62:1),0,.116,0,radius)
      }
      if(motion&&collect&&items.states[e.racer]?.magnet&&frame.racers[e.racer])this.attract(e.age,frame.racers[e.racer])
      // Shrink fragments before they reach the chase lens. The award
      // stays beside the car for the full confirmation interval.
      const size=smooth(gap,bumper?2:-5.6,bumper?4:-2)
      if(motion && size>0) {
        const shared=collect && e.racer!==items.playerIndex && this.racing
        this.burst(e.id,e.age,collect?1.21:impact?.93:.26,
          collect?prizeColor(e.lateral):color,impact?1.37:1,shared?.63*size:size,
          shared?.82+.43*smooth(gap,6,48):0)
      }
      const driver=frame.racers[e.racer]
      if(e.kind==='pad' && e.racer===items.playerIndex && driver &&
        !flash && !items.player.warning && !items.player.hit) {
        // Network play transmits the crossing event, without the local
        // choice reference. Resolve either from the shared gate layout.
        for(const gate of gates)if(gate.kind==='pad' &&
          Math.abs(this.gap(gate.distance,e.distance))<=gate.length*.5+.61 &&
          Math.abs(gate.lateral-e.lateral)<gate.width*.5+.71) {
          this.padReward(driver,gate,e.age,bumper,motion)
          break
        }
      }
      if((collect||impact)&&driver){
        const stamp=collect?Stamp.Pickup:e.deflected?Stamp.Assist:e.kind==='block'?Stamp.Guard:
          e.item==='tyre'?Stamp.Tread:e.item==='oil'?Stamp.Spill:e.item==='parcel'?Stamp.Parcel:Stamp.Straw
        const bonnet=bumper&&driver===frame.player
        this.locate(driver.distance,driver.lateral,bonnet?0:driver.yaw,driver.speed)
        const x=hasTallCab(driver.car)?2.02:driver.car.id==='motorbike'?1:1.62
        const scale=motion?1+.14*(1-smooth(e.age,0,.21)):1
        const opacity=1-(e.deflected?smooth(e.age,.24,.4):smooth(e.age,impact?itemTime.hit:.32,.65))
        // A rear-quarter badge is behind the bumper camera. Keep its
        // outlined silhouette above the right edge of the bonnet instead.
        const size=(bonnet?(impact?.304:.206):.61)*scale
        this.mark(stamp,stamp===Stamp.Tread?alloy:color,opacity,
          bonnet?1.16:x,bonnet?.52:.8,bonnet?-3.83:1.13,size,size,false)
      }
    }
    this.updateCars(race,seat,motion,time,prime)
    this.itemBlasts(race,frame,motion,prime,eye)
    this.heat.end(prime)
    for(const mesh of this.pool){
      // The hay primes the identical material and attribute layout used
      // by the parcels. No need to submit a second empty warm-up draw.
      if(prime&&!mesh.count&&mesh!==this.parcels) {
        this.matrix.makeTranslation(0,-9999,0)
        mesh.setMatrixAt(0,this.matrix)
        mesh.count=1
      }
      mesh.visible=mesh.count>0
    }
    // Every draw is repacked from slot zero. Replace any skipped draw's
    // range with the current prefix, including after hiding or shrinking.
    for(const {mesh,buffer,range} of this.uploads){
      if(!mesh.count)continue
      range.count=mesh.count*buffer.itemSize
      buffer.updateRanges[0]=range
      buffer.needsUpdate=true
    }
  }
}
