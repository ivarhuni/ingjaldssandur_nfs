import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { Car } from './types'

type Point = [number, number, number]
interface CabBuilder {
  add(finish: T.Material, geometry: T.BufferGeometry): void
  box(finish: T.Material, size: Point, center: Point, radius?: number, pitch?: number): void
  bar(finish: T.Material, radius: number, start: Point, end: Point, segments?: number): void
  profile(finish: T.Material, x: number, width: number, points: [number,number][]): void
}
type CabFinishes = {
  paint: T.MeshStandardMaterial
  accent: T.Material
  chrome: T.Material
  steel: T.Material
  black: T.Material
  cream: T.Material
  tail: T.Material
  light: T.Material
  amber: T.Material
}
type Badge = (row:number, col:number, w:number, h:number, at:Point, yaw?:number, pitch?:number) => void
type Strip = (finish:T.Material, size:Point, center:Point, radius?:number) => void
const sides = [-1,1] as const

// All dimensions use the sprung chassis frame, with the forward axis at -Z.
// Keep the existing driver, seat, wheel and steering link inside the returns.
export function tractorCab(build:CabBuilder, car:Car, finishes:CabFinishes, badge:Badge, strip:Strip, retro:boolean) {
  const {paint,accent,chrome,steel,black,cream,tail,light,amber} = finishes
  const low = car.id==='massey-rod', race = car.id==='massey-super'
  const roof = low ? 2.19 : race ? 2.57 : 2.61
  const hood = low ? 1.32 : 1.65
  const belt = low ? 1.318 : race ? 1.627 : 1.537
  const width = low || race ? .49 : .54
  const wind = low ? .414 : race ? .38 : .131
  const back = low ? 1.204 : race ? 1.268 : 1.429
  const brow = roof - (low ? .138 : race ? .185 : .142)
  const post = .079, rear = 1.414
  if (retro) wornPaint(paint,low || race,hood,roof,width)

  for (const s of sides) {
    const x = s * width
    build.profile(paint,x,.069,[
      [post,.728],[post,belt],[rear,belt],[rear,belt-.153],
      [.986,belt-.419],[.792,.778],[.616,.704],[.137,.704]
    ])
    build.profile(paint,x,.081,[[post-.044,belt-.04],[post+.044,belt-.04],
      [wind+.038,brow+.045],[wind-.048,brow+.045]])
    build.profile(paint,x,.084,[[rear-.056,belt-.082],[rear+.04,belt-.082],
      [back+.056,brow+.042],[back-.04,brow+.042]])
    build.box(black,[.075,.037,rear-post],[x,belt,(rear+post)/2])
  }
  build.box(paint,[2*width,.132,.096],[0,hood-.055,.075])
  build.box(paint,[2*width,.198,.087],[0,belt-.074,rear])
  // A folded sill closes the lower front corners beneath the glazing.
  build.box(black,[2*width-.065,.05,.882],[0,.7,.633])
  build.box(steel,[2*width,.028,.087],[0,hood+.019,post])
  const roofMid=(wind+back)/2
  for (const s of sides) {
    const x=s*width, edge=s*(width+.036)
    // Narrowest point on both wider rear tyres is x=.575. Above this
    // the inner edge of their rolled guard is x=.539.
    build.box(black,[.011,.055,.593],[edge,.759,.411])
    build.box(steel,[.017,.031,.591],[edge,.771,.411])
    build.box(black,[.008,belt-.768,.013],[edge,(belt+.742)/2,.133])
    build.box(black,[.008,belt-.86,.014],[edge,(belt+.829)/2,.629])
    build.box(black,[.022,.046,.131],[edge,belt-.094,.52])
    build.box(chrome,[.022,.021,.109],[s*(width+.062),belt-.088,.52])
    if (!race) {
      for (const y of [belt-.204,.879]) {
        build.box(steel,[.014,.048,.107],[edge,y,.141])
        build.bar(chrome,.014,[edge,y-.037,.133],[edge,y+.037,.133],7)
      }
    }
    // Side mirrors sit aft of the stack tips even at full suspension roll.
    const y=brow-(low?-.008:.009)
    const z=wind-.013
    const outer=s*(width+(low?.188:.231))
    build.bar(race?black:chrome,.015,[x,y-.032,z],[outer,y,z-.046],7)
    build.box(black,[.135,low?.081:.174,.063],[outer,y-.048,z-.039],.021)
    build.box(chrome,[.109,low?.056:.149,.012],[outer,y-.048,z-.006])
  }

  // Rolled steel surrounds hold the window openings even on a cab whose
  // glass has been taken out. Square rails have narrow, brighter folded
  // edges. Keep the main sightline between the two transom supports.
  const header=brow-.048, cowl=hood+.039, rail=belt+.047
  const frame=low?chrome:steel
  const clear=width-.048
  const beam=(m:T.Material,a:Point,b:Point,w:number,h=w)=>{
    const from=new T.Vector3(...a), to=new T.Vector3(...b)
    const axis=to.clone().sub(from)
    const bar=new T.BoxGeometry(w,axis.length(),h)
    bar.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()))
    const mid=from.lerp(to,.5)
    build.add(m,bar.translate(mid.x,mid.y,mid.z))
  }
  // Feet of the two returns track the lower scuttle. Header rails bridge
  // the corner posts under the roof, the rear one also carrying the lamps.
  build.box(frame,[width*2,.049,.065],[0,cowl,post])
  build.box(frame,[width*2,.056,.068],[0,rail,rear])
  build.box(chrome,[width*2,.009,.017],[0,cowl+.015,post-.028])
  build.box(chrome,[width*2,.01,.015],[0,rail+.018,rear+.031])
  build.box(frame,[width*2,.054,.059],[0,header,wind])
  build.box(frame,[width*2,.052,.061],[0,header,back])
  for (const s of sides) {
    const x=width*s, side=(width+.026)*s
    const forward:Point=[s*clear,cowl,post]
    const crown:Point=[s*clear,header,wind]
    const aft:Point=[s*clear,rail,rear]
    const topRear:Point=[s*clear,header,back]
    beam(frame,forward,crown,.045,.061)
    beam(frame,aft,topRear,.047,.061)
    beam(black,[x,belt+.037,post],[x,belt+.037,rear],.046,.049)
    beam(chrome,[side,belt+.041,post],[side,belt+.041,rear],.012,.021)
    beam(steel,[x,header,wind],[x,header,back],.052,.067)
    const pillar=low?.514:race?.509:.565, rake=low?.059:race?.066:.014
    beam(frame,[x,rail,pillar],[x,header,pillar+rake],low?.035:.046,.042)
    beam(chrome,[side,rail,pillar],[side,header,pillar+rake],.011,.014)
    // The visibly boxed and pinned corners brace the front and back lights.
    const diagonal=low?.103:.154
    const raked=(wind-post)*diagonal/(header-cowl)
    const slope=(rear-back)*diagonal/(header-rail)
    beam(frame,[s*clear,header-diagonal,wind-raked],[s*(clear-diagonal),header,wind],.033,.041)
    beam(frame,[s*clear,header-diagonal,back+slope],[s*(clear-diagonal),header,back],.034,.043)
    for (const z of [post,rear]) {
      const y=z===post?cowl:rail
      build.box(steel,[.022,.103,.104],[side,y,z])
      build.bar(chrome,.019,[side,y,z],[side+.016*s,y,z],6)
    }
    if (!low && !race) {
      // Fixed upper quarter light and narrow vent at the front of the
      // side door. The remaining opening is clear to the steering wheel.
      const y=header-.137
      beam(steel,[x,y,wind-.011],[x,y,back],.035,.039)
      beam(chrome,[side,y,wind-.011],[side,y,back],.009,.016)
      beam(frame,[x,rail,.283],[x,y,.361],.027,.03)
      beam(steel,[s*.444,belt+.064,1.421],[s*.268,belt+.229,1.425],.029,.045)
      beam(chrome,[s*.337,cowl,post],[s*.337,header,wind],.021,.025)
    }
  }
  if(!low&&!race){
    build.box(steel,[clear*2,.035,.041],[0,header-.137,wind-.01])
    build.box(chrome,[clear*2,.014,.024],[0,header-.137,wind-.031])
    build.box(steel,[clear*2,.033,.048],[0,header-.136,back+.012])
  }

  if (!retro) {
    // Four transparent faces are one single-pass material so
    // the operator is legible from either side and in the chase camera.
    const glass=new T.MeshStandardMaterial({
      name:'Polarized glass',color:0x1c536a,transparent:true,opacity:.26,
      depthWrite:false,side:T.DoubleSide,metalness:.53,roughness:.135
    })
    glass.forceSinglePass=true
    const outline: [number,number][]=[[post,hood],[wind,brow],[back,brow],[rear,belt]]
    const pane=(a:Point,b:Point,c:Point,d:Point)=>{
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...d],3))
      geo.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2))
      geo.setIndex([0,1,2,0,2,3])
      fastNormals(geo)
      build.add(glass,geo)
    }
    const point=(s:number,i:number):Point=>[s*width,outline[i][1],outline[i][0]]
    pane(point(-1,0),point(-1,1),point(1,1),point(1,0))
    pane(point(-1,3),point(1,3),point(1,2),point(-1,2))
    for (const s of sides) pane([s*width,belt,post],point(s,3),point(s,2),point(s,1))
  }
  if (race) {
    for (const s of sides) {
      const x=width*s
      build.bar(black,.021,[x,belt,1.087],[x,brow,1.139],6)
      build.profile(black,x,.091,[[.104,hood],[.136,hood],[wind+.071,brow],[wind+.032,brow]])
      build.profile(black,x,.096,[[1.192,belt],[1.39,belt],[back+.032,brow],[back-.103,brow-.034]])
      build.profile(accent,x,.103,[[1.233,belt],[1.269,belt],[back-.042,brow-.138]])
      build.profile(paint,x,.092,[[1.345,belt],[1.447,belt],[1.378,2.108],[1.224,2.28]])
      build.profile(black,s*.543,.112,[[wind-.19,brow+.024],[wind+.082,brow-.045],[back+.266,brow-.028],
        [back+.176,roof-.022],[wind+.123,roof-.065]])
      build.profile(paint,s*.592,.032,[[wind-.19,brow+.03],[wind+.193,brow+.058],
        [back+.135,brow+.056],[back+.251,brow-.034],[back+.156,roof-.059],[wind+.063,roof-.064]])
      build.box(accent,[.019,.016,.813],[s*.611,brow+.052,.886])
      build.box(black,[.06,.068,.721],[s*.311,roof-.063,.865],.019)
      strip(light,[.319,.029,.021],[s*.341,brow+.029,wind-.177])
      strip(tail,[.403,.041,.033],[s*.317,brow+.016,back+.174])
    }
    build.box(black,[1.101,.119,back-wind+.338],[0,brow+.039,roofMid],.047)
    build.profile(paint,0,1.062,[[wind-.16,brow+.058],[wind+.086,roof-.035],[back+.041,roof-.042],
      [back+.173,roof-.114],[back+.172,brow+.047]])
    build.profile(black,0,.477,[[.436,roof-.061],[.426,roof],[.704,roof],[1.285,roof-.039],[1.292,roof-.062]])
    build.box(paint,[.506,.019,.249],[0,roof-.0095,.561],.009)
    build.box(black,[.412,.043,.026],[0,roof-.035,.418])
    for (const x of [-.15,-.075,0,.075,.15]) build.box(chrome,[.009,.04,.023],[x,roof-.035,.401])
    // Bright rear header, with a low graphite brow clearing the helmet.
    build.box(black,[.69,.085,.06],[0,brow-.035,back+.025])
    badge(1,1,.602,.077,[0,brow-.036,back+.057])
  } else if (low) {
    // Lowboy. A forward-dropping visor, an inset dark centre and two
    // hard shoulders echo the scallops on the chopped rear mudguards.
    build.profile(black,0,1.102,[[wind-.236,brow-.017],[wind+.051,brow-.032],
      [back+.204,brow-.005],[back+.168,roof-.073],[wind-.157,brow+.052]])
    build.profile(paint,0,1.137,[[wind-.243,brow+.008],[wind-.189,brow+.062],
      [wind+.242,roof-.013],[back+.19,roof],[back+.235,roof-.062],[back+.14,brow+.046]])
    for (const s of sides) {
      const x=width*s
      build.profile(black,x,.085,[[post+.044,belt],[post+.071,belt],[wind+.075,brow],[wind+.031,brow]])
      build.profile(paint,x,.089,[[1.224,belt],[rear,belt],[back+.025,brow],[back-.041,brow]])
      build.profile(black,x,.091,[[1.27,belt+.052],[1.363,belt+.052],[1.197,brow-.069]])
      for (let i=0;i<3;i++) {
        const z=1.301-.022*i, y=belt+.157+.078*i
        build.box(chrome,[.022,.016,.094-.012*i],[s*.538,y,z],0,-.19)
      }
      build.profile(chrome,s*.569,.01,[[wind-.246,brow+.013],[wind-.209,brow+.042],
        [back+.21,brow+.082],[back+.217,brow+.065]])
      build.profile(cream,s*.138,.032,[[wind-.184,brow+.055],[wind+.248,roof-.009],[back+.19,roof],
        [back+.19,roof-.009],[wind+.249,roof-.019]])
      build.profile(black,s*.089,.049,[[wind-.181,brow+.06],[wind+.25,roof-.009],[back+.19,roof],
        [back+.19,roof-.009],[wind+.249,roof-.019]])
      strip(tail,[.218,.026,.017],[s*.368,roof-.065,back+.237])
      strip(light,[.086,.023,.016],[s*.45,brow+.026,wind-.239])
      build.box(black,[.011,.083,.427],[s*.53,belt-.188,.363])
      build.box(cream,[.014,.019,.43],[s*.531,belt-.155,.362])
    }
    build.box(black,[.52,.088,.067],[0,brow+.018,back+.184])
    badge(1,1,.476,.077,[0,brow+.018,back+.219])
  } else {
    // Heritage. Pressed red roof with rolled channels, ivory drip rail,
    // simple half-doors, work lamps and latches.
    build.box(black,[1.186,.055,1.551],[0,brow,roofMid],.023)
    build.box(cream,[1.285,.038,1.635],[0,brow+.035,roofMid],.017)
    build.box(paint,[1.274,.092,1.616],[0,roof-.052,roofMid],.041)
    for (let i=-2;i<=2;i++) build.box(paint,[.055,.031,1.357],[i*.22,roof-.0155,roofMid])
    build.box(black,[.802,.126,.045],[0,brow-.077,back+.039])
    badge(1,1,.756,.105,[0,brow-.075,back+.064])
    build.box(black,[.675,.065,.056],[0,brow-.028,back+.129])
    strip(tail,[.609,.031,.023],[0,brow-.028,back+.162])
    build.box(cream,[.95,.038,.071],[0,belt-.016,rear])
    for (const s of sides) {
      const x=width*s
      build.box(cream,[.014,.034,.585],[s*.581,belt-.033,.395])
      build.box(black,[.017,.281,.376],[s*.578,belt-.393,.36])
      badge(2,0,.339,.172,[s*.59,belt-.401,.36],s*Math.PI/2)
      for (const z of [.208,.508]) for (const y of [belt-.282,belt-.503]) {
        build.bar(chrome,.009,[s*.584,y,z],[s*.596,y,z],6)
      }
      build.box(paint,[.078,brow-belt,.051],[x,(belt+brow)/2,1.08])
      build.box(cream,[.028,.177,.073],[x,belt+.093,1.09])
      build.bar(chrome,.014,[s*.58,belt-.272,.67],[s*.628,belt-.23,.672],7)
      build.bar(chrome,.014,[s*.628,belt-.23,.672],[s*.628,belt-.029,.669],7)
      build.bar(chrome,.014,[s*.628,belt-.029,.669],[s*.58,belt,.67],7)
      // Compact work lights tuck below the roof edge, far behind the stack.
      build.bar(black,.074,[s*.467,brow-.061,wind-.125],[s*.467,brow-.061,wind+.024],12)
      build.bar(chrome,.064,[s*.467,brow-.061,wind-.136],[s*.467,brow-.061,wind-.124],12)
      strip(light,[.089,.086,.025],[s*.467,brow-.061,wind-.139],.012)
      strip(amber,[.094,.037,.019],[s*.528,roof-.058,back+.158])
    }
  }
}

// Keep the panels red under a sparse pattern of exposed primer and iron.
// A seeded, repeating height field lets mipmaps settle the small chips at
// speed. Each car owns its texture object, with immutable pixels shared.
let corrosion: Uint8Array<ArrayBuffer> | undefined
function metalGrain() {
  const n = 256
  if (!corrosion) {
    corrosion = new Uint8Array(n*n)
    let seed = 135
    const noise = new Uint8Array(n*n)
    for (let i=0;i<noise.length;++i) noise[i]=(seed=(Math.imul(seed,1664525)+1013904223)>>>0)>>>24
    const sample = (x:number,y:number,k:number)=>{
      const u=x*k/n, v=y*k/n
      const i=Math.floor(u),j=Math.floor(v)
      const a=u-i,b=v-j
      const left=i, right=(i+1)%k
      const top=j*n, bottom=((j+1)%k)*n
      return ((1-a)*noise[top+left]+a*noise[top+right])*(1-b) +
             ((1-a)*noise[bottom+left]+a*noise[bottom+right])*b
    }
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      const i=y*n+x
      corrosion[i]=Math.round(.36*sample(x,y,7)+.23*sample(x,y,16)+.19*sample(x,y,35)
        +.13*sample(x,y,84)+.09*noise[i])
    }
  }
  const map = new T.DataTexture(corrosion,n,n,T.RedFormat)
  map.name = 'Worn enamel'
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

export function wornPaint(paint:T.MeshStandardMaterial,lightWear:boolean,hood:number,roof:number,width:number) {
  paint.map=metalGrain()
  paint.roughness=lightWear?.34:.43
  const compile=paint.onBeforeCompile
  const key=paint.customProgramCacheKey()
  paint.customProgramCacheKey=()=>key+'-weathered-135'
  paint.onBeforeCompile=(shader,renderer)=>{
    compile.call(paint,shader,renderer)
    shader.uniforms.wearProfile={value:new T.Vector4(hood,roof,width,lightWear?.646:.6)}
    const varying='varying vec3 enamelPoint, enamelAxis;\n'
    shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      enamelPoint=position;
      enamelAxis=normal;
    `)
    // Do the pigment pass before the shared road dust. Keep the standard
    // shader insertion points for the clearcoat, rain and pack lights.
    shader.fragmentShader=varying+'uniform vec4 wearProfile;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',/* glsl */`
        vec3 ep=enamelPoint;
        vec2 metalUV=vec2(ep.x+.73*ep.z,ep.y-.39*ep.x-.71*ep.z);
        vec3 blend=abs(enamelAxis);
        blend*=blend;
        blend*=blend;
        blend/=max(dot(blend,vec3(1.)),.0001);
        float paintNoise=dot(blend,vec3(texture2D(map,ep.zy*.94).r,
          texture2D(map,ep.xz*.94).r,texture2D(map,ep.xy*.94).r));
        float pitting=texture2D(map,vec2(-metalUV.y,metalUV.x)*4.21).r;
        float seam=1.-smoothstep(.003,.034,min(abs(ep.y-wearProfile.x+.023),abs(ep.y-wearProfile.y+.047)));
        float lip=step(wearProfile.y-.18,ep.y)*smoothstep(wearProfile.z-.044,wearProfile.z+.069,abs(ep.x));
        float stepEdge=1.-smoothstep(.01,.11,abs(ep.y-.739));
        float scuff=max(max(lip,stepEdge),seam);
        float distress=.77*paintNoise+.23*pitting+.079*scuff-wearProfile.w;
        float weathering=smoothstep(-.018,.011,distress);
        float iron=smoothstep(-.003,.029,distress);
        vec3 oxide=mix(vec3(.044,.011,.006),vec3(.39,.098,.029),smoothstep(.34,.69,pitting));
        vec3 fleck=mix(vec3(.22,.135,.079)*(.61+pitting),oxide,iron);
        diffuseColor.rgb=mix(diffuseColor.rgb*(.85+.28*paintNoise),fleck,weathering);
        totalEmissiveRadiance*=1.-weathering;
      `)
      .replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=mix(roughnessFactor,.86,weathering);
      `)
      .replace('#include <normal_fragment_begin>',`
        metalnessFactor*=1.-.82*iron;
        #include <normal_fragment_begin>
      `)
  }
}
