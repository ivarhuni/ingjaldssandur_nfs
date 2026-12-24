import * as T from 'three'
import { hasTallCab } from './cars'
import { isRacingTrack, makeTrackFrame } from './tracks'
import { hayRoll, rallyTyre, toolFinish, wrappedParcel } from './track-machinery'
import { pickupModels, prizeFinish, prizeHeight, prizeRadius } from './prize-models'
import { TrackLanes } from './track-lanes'
import { particleDetail } from './particle-detail'
import { activeGraphics } from './graphics'
import { driftOnHold, turboSeconds } from './circuit-drift'
import { rearFootprints, throwsClippings } from './spray'
import { baleTime, itemTime, latestSave, oilFootprint, oilTime, parcelTime, type ItemEvent, type ItemGate, type ItemKind, type ItemShot, type LegacyKind } from './race-items'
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
import { blastRadius, blastSizes, boomMoment, boomPunchReach, homeSpecials, hotLaunch, impactEmits, localBoomReach, quieter, type ItemKind as WeaponKind } from './item-core'
import { running } from './item-seam'
import { itemShows, type BlastView, type CarView, type FrameView, type ItemShow, type ShotView, type ShowLayer } from './item-show'
import { shotItem, showsWeapon } from './item-behaviours'
import { build, fit, MountBatch, stow, type ItemModel, type MountFit } from './item-models'
import { landing, perform } from './item-models/stagecraft'
import { banksWithRider, carrierPose, mountCarrier, mountFor } from './item-mounts'
import type { Car } from './types'
import { HeatFx } from './item-heat-show'
import { StyleFx } from './item-style-show'
import { SmokeBalls } from './smoke-balls'
import { SmokeThreads } from './smoke-thread'
import { Flames, rewindGrains } from './flames'
import { GlowLights } from './glow-lights'
import { aloft } from './aloft'
import { TyreFire, type Tread } from './tyre-fire'
import { BumpShow, type BumpNews } from './bump-show'
import { NitroShow, type NitroState } from './nitro-show'
import { perfectMoment } from './nitro-burn'
import { FordSplash } from './ford-splash'
import { Sparks } from './sparks'
import { styleTag } from './item-style'
import { Lanterns } from './item-lanterns'
import { Worn } from './item-worn'
import { GroundLight, saved } from './item-ground-light'
import { QuietZones, quietPoints } from './item-quiet'
import { boomDelay } from './item-sounds'
import { inRaceLoop } from './race-loops'
import { impacts } from './impact-events'
import { poseLength } from './reaction-pose'
import { isFlight } from './item-flight'
import { FlightFx } from './item-flight-show'

// Every race throws the same sparks for the same driving.
const firstSeed=624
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
  Light,Pad,Blast,Slick,Streak,Magnet,Drop=9,SlickEdge,
  Pickup,Guard,Straw,Tread,Spill,SlickHalo,Assist,Gleam=20,Spark=22,
  Parcel=24,Fleece,Coil,Surf,Exhaust,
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
        if((detail.x>21.5 && detail.x<22.5) || detail.x>25.5){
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
          }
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
          // A steel ring let into the gravel, with a line of light round it.
          float aa=clamp(fwidth(d)*.5,.012,.14);
          float ring=1.-smoothstep(.095-aa,.095+aa,abs(d-.83));
          float line=1.-smoothstep(.026-.5*aa,.03+aa,abs(d-.83));
          float bolt=1.-smoothstep(.035,.035+aa,length(vec2(abs(fract(atan(q.y,q.x)*1.2732)-.5)*.66,d-.895)));
          c=mix(vec3(.12,.135,.15)*(1.+.45*q.y)*(1.-.6*bolt),tint*2.2,line);
          a=ring;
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
        }else if(kind>19.5){
          vec2 p=abs(q);
          float edge=max(p.x,p.y)+2.8*min(p.x,p.y);
          float star=1.-smoothstep(.72,1.,edge);
          a=max(star,.54*(1.-smoothstep(.01,.81,d)));
          c=mix(tint,vec3(1.),star);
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
  private readonly finish
  private readonly lanes:TrackLanes
  private readonly fine=activeGraphics().particles==='high'
  private readonly marks=decals(this.fine,this.polished)
  // Which prize, its phase, how long ago it broke and how hard it was hit.
  private readonly silhouettes=new T.InstancedBufferAttribute(new Float32Array(48*4),4).setUsage(T.DynamicDrawUsage)
  // Where the sun puts the shadow of something a metre up, east and south of it.
  private readonly cast=new T.Vector2()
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
  // Sparks with a flight of their own. The lens decides how long each one streaks.
  private readonly embers=this.fine ? new Sparks(6144,'Tyre sparks','tyre sparks') : undefined
  private readonly owed=new Float32Array(2*localGridSize)
  private readonly emberTime=[NaN,NaN]
  private emberDt=0
  private emberSeed=firstSeed
  private readonly tyreClippings:boolean
  private readonly size=new T.Vector3()
  private readonly luminosity:number
  private readonly night:number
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
  private readonly smoke=this.polished ? new SmokeBalls(720,'Item smoke and fire','item smoke') : undefined
  private readonly flames=this.polished ? new Flames(96,'Item flames','flames') : undefined
  private readonly threads=this.polished && this.embers ? new SmokeThreads(2048,'Item smoke threads','threads',this.embers.seconds) : undefined
  // What burns lights the road, the cars and the dust (glow-lights.ts).
  private readonly glow=this.polished ? new GlowLights() : undefined
  private readonly fire=this.embers && this.flames && this.glow ? new TyreFire(this.embers,this.flames,this.glow,this.density.density) : undefined
  private readonly tread:Tread={at:new T.Vector3(),back:new T.Vector3(),out:new T.Vector3()}
  /** What the bottles do: jets, burning lines, pressed air (nitro-show.ts). */
  readonly nitro=this.embers && this.flames && this.glow ? new NitroShow(this.flames,this.embers,this.glow,this.threads,localGridSize,this.density.density) : undefined
  /** Car against car (bump-show.ts). */
  readonly bumps:BumpShow | undefined
  private readonly met:Race['racers'][number][]=[]
  private metIn?:Race
  private metSeat:0|1=0
  private readonly metNews:BumpNews={
    mended:c=>(this.metIn!.items.states[this.metSeat && c<2 ? 1-c : c]?.pad ?? 0)>0,
    shoves:c=>this.metBy(c)?.shove.count ?? 0,
    perfect:c=>!!this.metBy(c)?.shove.perfect,
    played:c=>!!this.metBy(c),
  }
  private nitroTime=NaN
  private readonly nitroState:Writable<NitroState>={boosting:false,speed:0}
  private readonly layer:Writable<ShowLayer>={root:this.root,blasts:this.blasts,smoke:this.smoke,threads:this.threads,flames:this.flames,sparks:this.embers,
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
  private racks?:MountBatch
  private readonly styleFx=new StyleFx(localGridSize)
  private readonly lanterns=new Lanterns(localGridSize)
  /** With real light a guard answers on the gravel, not with a badge beside the car. */
  private readonly saves=this.polished ? new GroundLight('Save rings on the road',8) : undefined
  private readonly worn=new Worn([...this.lanterns.meshes,...this.styleFx.pools])
  private readonly heat=new HeatFx(this.smoke)
  private readonly flown=new FlightFx(this.layer,()=>this.origin.y)
  constructor(private readonly track:Track,light:SkyLight,private readonly winter=false) {
    this.racing=isRacingTrack(track)
    this.tyreClippings=throwsClippings(track,light,winter)
    this.root.name='Festival pickups and tools'
    this.luminosity=light==='aurora'?.74:light==='rain'?.86:1
    this.lanes=new TrackLanes(track,light,winter)
    this.finish=prizeFinish(light,true)
    this.night=light==='aurora'?1:light==='rain'?.35:light==='sunset'?.3:0
    if(light==='day' || light==='sunset'){
      const sun=skyDirection(track,light)
      this.cast.set(sun.x,sun.z).multiplyScalar(-1/Math.max(.32,sun.y))
    }
    this.nitro?.against(light,winter)
    if(this.glow)this.glow.night=light==='aurora'
    if(this.polished){
      // Share the environment across the route signs and inlays. The light colours
      // the metal while the cyan cores and question marks stay luminous.
      const key=light==='sunset'?0xffa25e:light==='day'?0xfff1cf:0xcbe6ff
      const markerSun={value:skyDirection(track,light)}
      const markerKey={value:new T.Color(key).multiplyScalar(this.luminosity)}
      Object.assign(this.marks.mesh.material.uniforms,{markerSun,markerKey})
    }
    this.root.add(this.lanes.root)
    const enamel=this.polished?toolFinish(track,light):new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
    const cog=pickupModels().setAttribute('silhouette',this.silhouettes)
    this.cogs=this.group('Shields, cogs and stars',new T.InstancedMesh(cog,this.finish,this.silhouettes.count))
    this.cogs.receiveShadow=true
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
    if(this.embers)this.root.add(this.embers.mesh)
    if(this.smoke)this.root.add(this.smoke.mesh)
    if(this.threads)this.root.add(this.threads.mesh)
    if(this.flames)this.root.add(this.flames.mesh)
    if(this.glow)this.root.add(this.glow.mesh)
    if(this.nitro)this.root.add(this.nitro.root)
    if(this.embers && this.glow){
      this.bumps=new BumpShow(track,light,this.embers,this.glow,this.density.density)
      for(const mesh of this.bumps.parts.meshes)this.group(mesh.name,mesh)
      this.root.add(this.bumps.root)
    }
    if(this.saves)this.root.add(this.saves.mesh)
    for(const mesh of this.pool){
      this.uploads.push(liveRange(mesh,mesh.instanceMatrix))
      if(mesh.instanceColor)this.uploads.push(liveRange(mesh,mesh.instanceColor))
    }
    this.uploads.push(liveRange(this.marks.mesh,this.marks.detail),liveRange(this.cogs,this.silhouettes))
    this.root.add(this.blasts.root,this.lanterns.root,this.heat.root,this.styleFx.root)
    if(this.embers && this.polished && homeSpecials[track.id]==='wave'){
      const lit=light==='sunset' ? {foam:0xffe6cf,shine:.9} : light==='rain' ? {foam:0xe4eef4,shine:.6} : light==='aurora' ? {foam:0xbfe0ee,shine:.22} : {foam:0xf6fdff,shine:1}
      this.layer.water=new FordSplash(this.embers.seconds,new T.Color(lit.foam),lit.shine,'Wave')
      this.root.add(this.layer.water.root)
    }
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
  bindCars(cars:readonly {root:T.Object3D,id:Car['id'],paint?:T.Color,halfWidth?:number,halfLength?:number,body?:T.Object3D}[]) {
    for(const car of this.cars){
      for(const model of car.mounts)model?.dispose()
      car.holder?.removeFromParent()
    }
    this.racks?.leave()
    this.racks=undefined
    this.cars=[]
    this.nitro?.bind(cars)
    this.bumps?.bind(cars)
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
    const carried=this.cars.flatMap(car=>car.mounts.filter(m=>m!==undefined))
    if(carried.length)this.root.add(this.racks=new MountBatch(carried))
  }

  /** What a car carries, while it shows. A lens that hides the car hides this with it. */
  carriedBy(root:T.Object3D) {
    this.worn.leaveOut(root)
    const holder=this.cars.find(car=>car.root===root)?.holder
    return holder?.visible ? holder : undefined
  }

  // After the renderer posed its cars for this view. Car i of the bound
  // order is seat-1's racer 1-i for the first two in split screen.
  private updateCars(race:Race,seat:number,motion:boolean,time:number,prime:boolean) {
    if(!this.cars.length)return
    const host=race.splitHost ?? race
    const states=host.items.states, legacy=host.items.legacyDeck
    const v=this.carView
    v.seat=seat;v.prime=prime;v.motion=motion;v.time=time;v.dt=this.emberDt
    this.styleFx.begin()
    this.lanterns.begin()
    this.worn.begin()
    for(let c=0;c<this.cars.length;c++){
      const car=this.cars[c], state=states[c]
      if(!state)continue
      const index=seat && c<2 ? 1-c : c
      let mounted=false, folding=car.mounts.findIndex((m,k)=>m?.root.visible && states[c].held!==this.carShows[k].kind)
      for(let k=0;k<this.carShows.length;k++){
        const show=this.carShows[k], model=car.mounts[k]
        const armed=showsWeapon(show.kind,legacy)
        if(model){
          let shot:number|undefined
          for(const e of race.items.events)if(e.kind==='use' && e.racer===index && e.item===show.kind && !(shot!==undefined && shot<e.age))shot=e.age
          // It folds away after the last shot, and what comes next waits for it.
          const carried=state.held===show.kind && state.rolling<=0 && !state.trail, busy=!!running(state,show.kind)
          const shown=armed && (model.act ? perform(model.act,{carried,running:busy,shot,wait:folding>=0 && folding!==k,rush:!!state.held && !carried,time}) : carried || busy)
          model.root.visible=shown
          if(shown){
            mounted=true
            // Up out of the rack, and down into it again.
            const size=model.act ? landing(model.act.arrive) : 1, at=model.anchors.emitter && car.fit.hoop || car.fit
            model.root.scale.setScalar(size)
            model.root.position.set(0,('y' in at ? at.y : at.height)*(1-size),at.z*(1-size))
            stow(model,car.fit,index===race.items.playerIndex)
            model.animate(time,0,state.charges)
          }
        }
        if(!armed || !show.car)continue
        v.index=index;v.own=index===race.items.playerIndex;v.hidden=!car.root.visible;v.speed=race.racers[index]?.speed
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
      this.worn.open()
      this.styleFx.car(car.root,car.fit,state,
        index===race.items.playerIndex ? race.items.catchOf() : undefined,
        race.racers[index]?.steer ?? 0,race.items.events,index,time)
      this.lanterns.carry(car,state.rack,kind=>tint(kind,legacy),time)
      this.worn.close(car.root)
      this.heat.car(index,car.root,car.fit,!car.root.visible)
    }
    this.styleFx.end(prime)
    this.lanterns.end(prime)
  }
  // Cars in the air: what they trail, and each time they come down.
  private thrown(race:Race,frame:SceneState,seat:number) {
    const host=race.splitHost ?? race, split=race.splitHost!==undefined || !!seat, states=host.items.states
    this.flown.begin()
    for(let c=0;c<this.cars.length;c++){
      const state=states[c], {root}=this.cars[c]
      if(!state)continue
      const r=host.racers[c]
      if(state.reaction && r)this.locate(r.distance,r.lateral)
      this.flown.car(root,state.reaction,state.react,r?.speed ?? 0,frame.time,seat ? 0 : this.emberDt)
    }
    for(const {root,blow,height} of this.flown.touched){
      const c=this.cars.findIndex(car=>car.root===root), {x,y,z}=root.position
      const own=c===0 ? 0 : c===1 && split ? 1 : -1
      if(own>=0)impacts.emit({kind:'landing',intensity:Math.min(1,.62*blow),seat:own,cause:'landing',shake:Math.min(.6,.34*blow+.012*height),punch:2.4*blow,x,y,z})
      // The road spray paints a landing of the world by itself, and nobody hears it.
      else impacts.emit({kind:'landing',intensity:Math.min(.8,.5*blow),cause:'landing',audio:false,x,y,z})
    }
    this.flown.draw(frame.time,this.winter ? 0xf0f5fa : this.track.id==='airport' ? 0x9a958c : 0xab9a80)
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

  // Half a turn a second, a little longer over each face.
  private turned(time:number,phase:number) {
    const a=time?Math.PI*time+phase:0
    return a-.3*Math.sin(2*a)
  }

  private cog(time:number,phase:number,gain:number,lane:number,dodge:number,gap:number,twin=false) {
    const range=smooth(gap,20,84)
    // Life-size where the car meets it, and a little larger far off. Every
    // prize stays below the driver's eyes, clear of the road ahead.
    const w=(prizeRadius+.32*range)*gain*(.88+.12*smooth(gap,4,20))*(twin?.86:1)
    const h=prizeHeight+.075*Math.sin(time*2.1+phase)+dodge
    const color=prizeColor(lane)
    // Its shadow, its colour on the gravel, and the lamp ring set in the road.
    const {right}=this.sample,back=this.backward
    const sx=h*(this.cast.x*right.x+this.cast.y*right.z),sz=h*(this.cast.x*back.x+this.cast.y*back.z)
    this.mark(Stamp.Light,0x05070c,.74*gain,sx,.036,sz,1.25*w,1.1*w)
    this.mark(Stamp.Light,color,(.30+.55*this.night)*gain,0,.043,0,1.9,1.75)
    this.mark(Stamp.Pad,twin?gold:color,gain,0,.051,0,1.49,1.49,true)
    // By night a column of light over it.
    if(this.night)this.mark(Stamp.Light,color,.34*this.night*gain,0,3,0,.5,3,false)
    const sight=this.pos.copy(this.viewer.position).sub(this.origin)
    const yaw=Math.atan2(sight.dot(right),sight.dot(back))+this.turned(time,phase)
    for(let i=0;i<(twin?2:1);i++){
      this.axis.copy(this.basis).multiply(this.tilt.setFromAxisAngle(up,i?-yaw:yaw))
      // The phase belongs to the lane and the station. Removing a collected
      // prize changes its neighbours' slots, never the way they turn.
      this.silhouettes.setXYZW(this.cogs.count,2+Math.sign(lane),phase*1.618+.7*i,0,0)
      this.cogs.setColorAt(this.cogs.count,this.tint.setHex(i?gold:color))
      this.place(this.cogs,twin?(i?.94:-.94)*w:0,h,0,w)
    }
  }

  // The same prize, moments after a car ran into it: its parts fly on ahead
  // of the bumper, land on the gravel and are gone.
  private broken(event:ItemEvent,time:number,speed:number) {
    if(this.cogs.count>=this.silhouettes.count)return
    const {length}=this.track,station=((event.distance%length)+length)%length
    const phase=event.lateral*.29+station*.04
    const yaw=this.turned(Math.max(0,time-event.age),phase)
    this.axis.copy(this.basis).multiply(this.tilt.setFromAxisAngle(up,yaw))
    this.silhouettes.setXYZW(this.cogs.count,2+Math.sign(event.lateral),yaw,Math.max(.001,event.age),Math.min(speed,75))
    this.cogs.setColorAt(this.cogs.count,this.tint.setHex(prizeColor(event.lateral)))
    this.place(this.cogs,0,prizeHeight,0,prizeRadius)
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

  private doused(r:{distance:number, lateral:number}) { return !!this.embers && fordDepth(this.track,r.distance,r.lateral)>.2 }

  private lot() { return (this.emberSeed=Math.imul(this.emberSeed,1664525)+1013904223>>>0)/4294967296 }

  /**
   * Sparks off a tyre, rate of them a second, from the place x and rear on the
   * car that basis and origin describe. They keep a share of its speed.
   */
  private shed(slot:number,rate:number,x:number,rear:number,side:number,speed:number,slip:number,color:number,
    {fan,lift,keep,life,white}:{fan:number,lift:number,keep:number,life:number,white:number}) {
    const embers=this.embers!, now=embers.seconds.value, dt=this.emberDt
    this.tint.setHex(color)
    let owed=this.owed[slot]+rate*this.density.density*dt
    for(;owed>=1;owed--){
      // Between two pictures the tyre has moved on. Leave them along its way.
      const early=dt*this.lot(), share=speed*(keep+.42*this.lot()), throwing=this.lot()
      this.pos.set(x+.2*(this.lot()-.5),.03,rear+speed*early).applyQuaternion(this.basis).add(this.origin)
      const way=(side || (this.lot()<.5?-1:1))*fan*(.12+1.5*throwing*throwing)
      this.pull.set(way+slip*speed*.45,0,-share).applyQuaternion(this.basis)
      const high=this.lot()
      embers.add(this.pos.x,this.pos.y,this.pos.z,now-early,this.pull.x,this.pull.y,this.pull.z,life*(.4+.9*this.lot()),
        .0034+.0046*this.lot()*this.lot(),lift*(.18+1.1*high*high),.04,6.28*this.lot(),this.tint.r,this.tint.g,this.tint.b,white*(.4+.6*this.lot()))
    }
    this.owed[slot]=owed
  }

  // The tyre at x and rear of the car that basis and origin describe.
  private treadAt(x:number,rear:number,side:number) {
    const {at,back,out}=this.tread
    at.set(x,.03,rear).applyQuaternion(this.basis).add(this.origin)
    back.set(0,0,1).applyQuaternion(this.basis)
    out.set(side||1,0,0).applyQuaternion(this.basis)
    return this.tread
  }

  /** Metres between a car and the road under it: over a ramp, or in a jump of the course. */
  private above({distance,lateral}:{distance:number,lateral:number},y:number) {
    const {position,right}=this.track.at(distance,this.under ??= makeTrackFrame())
    return y-position.y-right.y*lateral
  }
  private under?:ReturnType<typeof makeTrackFrame>
  // Every bottle that is open, in the colour of what pushes. Time passes for
  // all of them with the first lens of a frame; each lens sees its own list.
  private jets(race:Race,seat:0|1,time:number,prime:boolean) {
    const nitro=this.nitro!, {items,racers}=race, indexOf=(c:number)=>seat && c<2 ? 1-c : c
    // Two seats, one clock: who is home already stands at his time of arrival.
    if((race.splitHost || race.splitOther) && time<this.nitroTime)time=this.nitroTime
    const dt=time-this.nitroTime
    if(!prime && dt!==0) {
      const s=this.nitroState, host=race.splitHost ?? race
      if(dt>0)for(let c=0;c<nitro.cars.length;c++){
        const racer=racers[indexOf(c)], state=items.states[indexOf(c)]
        if(!racer)continue
        const person=c===0 ? host : c===1 && race.splitHost ? race.splitHost===race ? race.splitOther : race : undefined
        s.boosting=racer.boost
        s.speed=racer.finished===null ? racer.speed : 0
        s.lifted=(racer.air ?? 0)>.12 || !!state?.reaction || inRaceLoop(this.track,racer.distance) || s.boosting && this.above(racer,nitro.cars[c].root.position.y)>.4
        s.wet=fordDepth(this.track,racer.distance,racer.lateral)>.05
        s.alone=!person
        s.perfect=person ? person.perfect>0 : perfectMoment(race.time) && race.countdown<=0
        const at=nitro.cars[c].root.position
        nitro.step(c,Math.min(.05,dt),time,s,aloft.air?.near(at.x,at.z) ?? 1)
      }
      if(dt>0 && this.bumps){
        this.metIn=race
        this.metSeat=seat
        this.met.length=nitro.cars.length
        for(let c=0;c<nitro.cars.length;c++)this.met[c]=racers[indexOf(c)]
        this.bumps.step(Math.min(.05,dt),time,this.met,this.metNews)
      }
      this.nitroTime=time
    }
    nitro.draw(time,this.eyes[seat],c=>indexOf(c)===items.playerIndex,c=>{
      const index=indexOf(c), state=items.states[index], tier=index===items.playerIndex && race.miniTurbo>0 ? race.miniTurboTier : 0
      return tier ? tiers[tier] : state?.turbo ? gold : state?.pad ? aqua : undefined
    })
  }

  /** The race of whoever drives this car on this machine. */
  private metBy(c:number) {
    const race=this.metIn!, host=race.splitHost
    return c===0 ? host ?? race : c===1 && host ? host===race ? race.splitOther : race : undefined
  }

  private wake(s:number,time:number,color:number,power:number,motion:boolean,slot:number,speed:number) {
    const rear=Math.abs(s)<.5?.89:1.54
    if(this.fire && motion) {
      if(slot>=0)this.fire.tyre(slot,this.treadAt(s,rear,Math.sign(s)),this.emberDt,time,{tier:1,power,kick:0,speed,slip:0,color,launch:true},true)
      return
    }
    if(this.embers && motion) {
      this.mark(Stamp.Light,color,.42*power,s,.16,rear,.47,.34,false)
      this.mark(Stamp.Light,color,.40*power,s,.045,rear+.54,.48,1.18)
      if(slot>=0)this.shed(slot,560*power,s,rear,Math.sign(s),speed,0,color,{fan:1.5,lift:2.6,keep:.42,life:.5,white:.75})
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

  private drift(race:Race,driver:SceneState['player'],time:number,motion:boolean,launch:boolean,seat:number) {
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
    if(this.fire && motion){
      if(this.doused(driver))return
      for(let side=halfTrack?-1:0;side<=1;side+=2){
        const at=this.treadAt(side*halfTrack,rear,side)
        this.fire.tyre(2*(seat?1:0)+(side>0?1:0),at,this.emberDt,time,{tier,power,kick,speed:driver.speed,slip,color,launch},!side || side*slip>=0)
      }
      return
    }
    const fine=this.fine && motion
    if(kick)this.mark(Stamp.Blast,color,(fine?.48:.84)*kick,0,.13,rear,.72+(1-kick)*(2.4+.35*tier))
    const seedTime=driver.distance*.09+time*1.94
    for(let side=halfTrack?-1:0;side<=1;side+=2){
      const x=side*halfTrack
      const radius=(.63+.083*tier+.08*kick)*power*(fine?.76:1)
      const glow=fine?.73*power:power
      this.mark(Stamp.Light,color,.8*glow,x,.04,rear+.39,radius+.23,launch?(fine?1.72:2.42):1.38)
      this.mark(Stamp.Light,color,.86*glow,x+side*tread*.51,y+.08,rear+.29,radius,radius*.76,false)
      if(fine){
        // The colour and the size of the shower tell the level. A launch
        // throws the whole charge out behind in one burst.
        const rate=this.doused(driver) ? 0 : launch?200+1900*kick:(110+190*tier)*(.4+.6*power)
        this.shed(2*(seat?1:0)+(side>0?1:0),rate*(side?1:1.6),x,rear,side,driver.speed,slip,color,launch
          ? {fan:1.1+1.6*kick,lift:2.2+2.6*kick,keep:.28,life:.62,white:.8}
          : {fan:1.6+.75*tier,lift:2.1+.7*tier,keep:.40,life:.34+.09*tier,white:.55})
        const spot=(.16+.035*tier+.1*kick)*(side?1:.77)
        this.mark(Stamp.Light,0xfff7e6,.8*power,x+side*(tread*.5+.11),y+.11,rear+.39,spot,spot,false,.29*side)
        continue
      }
      if(launch)this.mark(Stamp.Streak,color,power,x,y,rear+1.65,.44+.05*tier+.15*kick,1.78)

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
        this.spark(color,power*(launch?.51+.49*kick:1),x,y,rear,dx,dy,dz,.16+.044*tier+.09*kick)
      }
      if(!motion)continue
      const size=(.21+.04*tier+.1*kick)*(.8+.4*pulse)*(side?1:.77)
      this.mark(Stamp.Gleam,color,power,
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
        const reach=launch?3.6:1.98+.35*Math.cos(seed*4)
        const dx=sign*fan*(.88+.59*Math.sin(seed*4))+.95*slip
        const lift=(.88+.41*Math.cos(seed*11))*(launch?.72:power)
        const height=y+t*(lift-.74*t)
        if(height<.04)continue
        const trail=Math.min(t,.29+.07*Math.cos(seed))
        const start=t-trail
        this.spark(color,power*(1-t*t),x+start*dx,y+start*(lift-.74*start),rear+start*reach,
          dx*trail,trail*(lift-.74*(start+t)),reach*trail,(.088+.017*tier)*this.density.width)
        if(i%3===0)this.chip(0xfff8eb,x+t*dx,height,rear+t*reach,.21*power*(1-t),
          .047*this.density.width,Math.atan2(dx,reach),Math.atan2(1.48*t-lift,reach))
      }
    }
  }

  // Two stars jump out of the kerbs and ride along over the bonnet's shoulders.
  // Down they go before the lane ends, even on a fast or very late entrance.
  private padReward(driver:SceneState['player'],gate:ItemGate,age:number,bumper:boolean,motion:boolean) {
    const remaining=this.gap(gate.distance,driver.distance)+gate.length*.5
    const ahead=Math.min(remaining-.48,bumper?10.5:7.5)
    const gain=(1-smooth(age,.40,.62))*smooth(ahead,bumper?5.9:3.9,bumper?9.5:6.8)
    if(gain<=.02)return
    this.locate(driver.distance+ahead,gate.lateral)
    const rise=motion?1-(1-Math.min(1,age/.265))**2:1
    const tall=hasTallCab(driver.car)||driver.car.id==='rover'
    const lift=.27+rise*(bumper?2.07:tall?4.86:4.19)
    const z=(ahead-(bumper?6.34:5.7))*rise
    const size=(bumper?.2:tall?.50:.44)*(.39+.61*rise)*gain
    for(let side=-1;side<=1;side+=2) {
      const foot=side*gate.width*.406
      const target=driver.lateral-gate.lateral+side*(bumper?1.81:3.87)
      this.star(aqua,foot+(target-foot)*rise,.17+lift,z,size,motion?side*(.5+age*9):side*.4)
    }
  }

  /** A solid star out of the same batch as the prizes. */
  private star(color:number,x:number,y:number,z:number,size:number,yaw:number) {
    if(this.cogs.count>=this.silhouettes.count)return
    this.axis.copy(this.basis).multiply(this.tilt.setFromAxisAngle(up,yaw))
    this.silhouettes.setXYZW(this.cogs.count,3,yaw,0,0)
    this.cogs.setColorAt(this.cogs.count,this.tint.setHex(color))
    this.place(this.cogs,x,y,z,size)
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
        view.own=own;view.motion=motion;view.time=frame.time;view.seat=seat;view.prime=prime;view.dt=seat ? 0 : this.emberDt
        view.quiet=quiet;view.surface=surface;view.water=ford
        if(used)show!.use?.(e,view)
        else {
          const drawn=e.tags!==styleTag.block && !!show?.blast && show.blast(e,view)
          const weapon=e.item as WeaponKind
          if(!drawn)this.blasts.blast(e.id,burst?blastSizes[weapon]?.size ?? 'M':boom?'M':'S',e.item ?? '',o.x,o.y,o.z,
            burst?e.radius ?? blastRadius(weapon):boom?4:1.5,'circuit',quiet,e.age,surface,ford,this.normal)
          if(burst && e.heat)this.blasts.hot(e.id,e.heat)
          if(e.age<.25 && (boom ? this.reaches(e,race) : pop && own))this.blasts.mine(e.id)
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
    const air=mark?.kind==='flip' && !isFlight(mark.pose) && motion && player && !inRaceLoop(this.track,player.distance) &&
      !(fordDepth(this.track,player.distance,player.lateral)>0) ? .6*poseLength(mark) : Infinity
    if(!prime && mark && this.landed[seat]<air && state.react>=air){
      const m=impactEmits.touchdown
      impacts.emit({kind:m.kind,intensity:m.intensity,audio:m.audio,seat,cause:'landing',x:eye.x,y:eye.y,z:eye.z})
    }
    this.landed[seat]=mark?state.react:0
    if(prime)this.blasts.prime()
    else this.blasts.update(Math.max(this.clocks[0],this.clocks[1]),undefined,motion,seat)
  }

  /** Whether a blast goes off on a person's own car, or so close before it that he drives into it within the next moment. */
  private reaches(e:Pick<ItemEvent,'distance'|'lateral'>, race:Race) {
    for(const c of race.splitHost ? [0,1] : [race.items.playerIndex]) {
      const r=race.racers[c], gap=this.gap(e.distance,r.distance)
      if(gap>-7 && gap<13+.7*r.speed && Math.abs(e.lateral-r.lateral)<6)return true
    }
    return false
  }

  private restart(session:object) {
    this.session=session
    this.heardWorld.fill(-1)
    this.heardSeat.fill(-1)
    this.heardCursor=[0,0]
    this.clocks.fill(-Infinity)
    this.landed.fill(0)
    this.flown.reset()
    this.owed.fill(0)
    this.fire?.reset()
    this.nitro?.reset()
    this.bumps?.reset()
    this.nitroTime=NaN
    this.emberTime.fill(NaN)
    this.emberSeed=firstSeed
    rewindGrains()
    this.embers?.reset()
    this.threads?.reset()
    this.layer.water?.reset()
    this.blasts.reset()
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
    for(const mesh of this.pool)mesh.count=0
    this.samplePath(at,frame.player.lateral,frame.player.speed,this.viewer)
    const eye=this.viewer.position.addScaledVector(this.viewer.right,frame.player.lateral)

    const laden=(items.states[items.playerIndex]?.rack?.length ?? 0)>=items.pockets
    const gates=items.gates
    for(const g of gates){
      const gap=this.gap(g.distance,at)
      if(g.kind!=='crate' || g.cooldown>0)continue
      if(gap<=-4||gap>232)continue
      if(this.racing&&items.collected(g))continue
      // With a full slot no prize is claimed. Retract it before it could
      // clip through the roof or pass between the chase camera and driver.
      const near=bumper?2.6:Math.abs(g.lateral-frame.player.lateral)<2?-1:-4
      const gain=smooth(gap,near,bumper?7:near+2.5)*(1-smooth(gap,163,232))
      if(gain<.001)continue
      this.locate(g.distance,g.lateral)
      // A prize waits where the car runs into it. Only with every pocket
      // full does it hop over the roof, as nothing will be taken.
      const lift=bumper||!laden?0:(hasTallCab(frame.player.car)?1.74:.96)
        *(1-smooth(gap,7,19))*(1-smooth(Math.abs(g.lateral-frame.player.lateral),1.1,2.5))
      this.cog(time,g.lateral*.29+g.distance*.04,gain,g.lateral,lift,gap,g.twin && items.pockets>1)
    }
    const session=race.splitHost ?? race, seat=session!==race ? 1 : 0
    const legacy=items.legacyDeck
    // A new race (a Retry, or a clock that went back) starts with no memory of
    // the last one, before anything is thrown: its event ids start from one.
    if(session!==this.session || frame.time<this.clocks[seat]-.25)this.restart(session)
    if(this.embers){
      const since=frame.time-this.emberTime[seat]
      // A short step back, too: a spark must not wait for its own birth.
      if(since<0){this.embers.reset();this.threads?.reset();this.layer.water?.reset()}
      this.emberDt=motion && !prime && since>0 ? Math.min(.05,since) : 0
      this.emberTime[seat]=this.embers.seconds.value=frame.time
    }
    this.smoke?.begin(seat)
    if(this.flames){
      this.flames.begin(seat)
      this.flames.seconds.value=frame.time
    }
    this.glow?.begin(seat)
    this.saves?.reset()
    if(this.glow)aloft.glow=this.glow
    if(this.threads)aloft.threads=this.threads
    if(this.nitro && motion)this.jets(race,seat,time,prime)
    if(motion)this.bumps?.draw(time,prime)
    this.heat.begin(items.events,index=>race.racers[index]?.steer ?? 0,frame.time,this.blasts.lensOf(seat) ?? eye)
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
        view.gap=gap;view.own=shot.owner===items.playerIndex;view.motion=motion;view.time=time;view.seat=seat;view.prime=prime;view.dt=seat ? 0 : this.emberDt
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
      if(charge || mini)this.drift(race,r,time,motion,mini,seat)
      else if(s.turbo || s.pad) {
        const power=Math.min(1,Math.max(s.pad,s.turbo)*5)
        const duration=s.turbo?this.boostDuration(items,i):0
        const special=duration===itemTime.spring || duration===itemTime.wool ||
          duration===itemTime.wave || duration===itemTime.jet
        for(let side=-1;side<=1;side+=2){
          if(special)this.prizeWake(side,wheel,time,duration,Math.min(1,s.turbo*5),bumper&&onCamera,motion)
          else this.wake(side*wheel,time,s.turbo?gold:aqua,power,motion,
            // In split screen each driver sheds their own sparks, once, and a tyre under water none.
            (seat ? i===0 : !race.splitHost || i!==1) && !this.doused(r) ? 2*(seat && !i ? 1 : i)+(side>0?1:0) : -1,r.speed)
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
        this.star(gold,x,y,z,size*Math.min(1,flash*2),motion?side*(1.2-flash)*7:side*.4)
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
      // Where there is real air, light and stone, a pool of light says it and
      // the item's own show throws the pieces.
      const real=!!this.fire && !!aloft.air
      if(real && motion)this.glow!.add(this.origin.x+this.normal.x*.7,this.origin.y+this.normal.y*.7,this.origin.z+this.normal.z*.7,collect?4.5:6,
        collect?prizeColor(e.lateral):color,(collect?2.4:impact?3.4:1.8)*Math.max(0,1-e.age/.5)**2)
      if(!collect&&!impact&&!real) {
        // Acknowledge our throw in gold. The armed parcel still warns in red.
        const ownParcel=e.kind==='use' && e.racer===items.playerIndex && e.item==='parcel'
        this.mark(Stamp.Blast,ownParcel?gold:color,(1-e.age/.69)*.84*(ownParcel?.62:1),0,.116,0,radius)
      }
      if(motion&&collect)this.broken(e,time,frame.racers[e.racer]?.speed ?? 0)
      if(motion&&collect&&items.states[e.racer]?.magnet&&frame.racers[e.racer])this.attract(e.age,frame.racers[e.racer])
      // Shrink fragments before they reach the chase lens. The award
      // stays beside the car for the full confirmation interval.
      const size=smooth(gap,bumper?2:-5.6,bumper?4:-2)
      if(motion && size>0 && !real) {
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
      // The cog's shards and the thing that hit tell the rest themselves.
      if(real && this.saves){
        if(e.kind!=='block' || !driver)continue
        this.locate(driver.distance,driver.lateral,0,driver.speed)
        const {wide,strength}=motion ? saved(e.age) : {wide:2.6,strength:1-e.age/.69}
        this.matrix.compose(this.pos.copy(this.origin).addScaledVector(this.normal,.07),this.basis,this.size.set(wide,1,wide))
        this.saves.add(this.matrix,color,-1,strength,2)
      // The parts of a prize say it all; the badge stands in for them with motion off.
      }else if(((collect&&!motion)||impact)&&driver){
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
    this.nitro?.end(prime)
    this.embers?.flush(prime)
    this.updateCars(race,seat,motion,time,prime)
    if(motion && !prime)this.thrown(race,frame,seat)
    this.layer.water?.flush(prime)
    this.itemBlasts(race,frame,motion,prime,eye)
    if(motion)this.nitro?.burnOut(time)
    this.heat.end(prime)
    this.smoke?.end(this.blasts.lensOf(seat) ?? eye,prime)
    this.threads?.flush(prime)
    this.flames?.end(prime)
    this.glow?.end(prime)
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
