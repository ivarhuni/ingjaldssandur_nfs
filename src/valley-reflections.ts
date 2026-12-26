import * as T from 'three'
import type { FieldHorizon } from './field-horizon'
import { elevation } from './elevation'
import { aside } from './cloudscape'
import { halves } from './light-formats'
import type { grandSky } from './sky-show'
import { activeGraphics } from './graphics'
import { isDescent } from './descent'
import { PackLights, packUniforms, packLight } from './pack-light'
import { passingLight, passingUniforms } from './passing-paint'
import { setRunningLight } from './road-lamps'
import type { SkyLight } from './sky'
import { drain, type Steps } from './steps'
import type { Track, Vehicle } from './types'

// Each row is the apparent height of the ridge in all compass directions.
// Interpolate the nearest two rows as the car follows the course. Sharing the
// player's horizon across a pack keeps the cost independent of rival count.
export const bearings = 128
export function skylineAt(track:Track,x:number,y:number,z:number,data:Uint8Array,offset:number) {
  const lat=track.lat-z/111500, lon=track.lon+x/45400
  for(let j=0;j<bearings;j++) {
    const theta = (j+.5)*Math.PI*2/bearings
    const dx = Math.cos(theta)/45400, dz = Math.sin(theta)/111500
    let rise = 0
    for(let r=88;r<4900;r*=1.19) {
      rise=Math.max(rise,(elevation(lat-dz*r,lon+dx*r)-y-1.35)/r)
    }
    data[offset+j]=Math.round(255*rise/Math.sqrt(1+rise*rise))
  }
}
// The survey walks the elevation model thousands of times and never changes.
const surveys = new WeakMap<Track['at'], Uint8Array<ArrayBuffer>>()
export function skyline(track: Track) {
  return drain(skylineSteps(track))
}
export function* skylineSteps(track: Track): Steps<Uint8Array<ArrayBuffer>> {
  const known = surveys.get(track.at)
  if (known) return known
  const count = Math.ceil(track.length / 74)
  const data = new Uint8Array((count+1)*bearings)
  const from = track.at(0)
  for(let i=0;i<=count;i++) {
    const {position:p}=track.at(track.length*i/count,from)
    skylineAt(track,p.x,p.y,p.z,data,i*bearings)
    if(i%4===3) yield
  }
  surveys.set(track.at,data)
  return data
}

export const reflective: ReadonlySet<string> = new Set([
  'Bodywork','Coach enamel','Rolled guards','Motorsport wrap','Privacy glass','Polarized glass','Clear-coated carbon'
])
// These unpainted parts should read like metal in the open air. Keep them
// out of the lacquer, rain droplet and headlight spill shader variants.
const polished = new Set(['Polished steel','Polished alloy','Wheel and hub'])

const coat = /* glsl */`
  #if defined(FINISH_HIGH) && defined(USE_MAP) && (defined(RIVAL_PANELS) || defined(FIELD_TRACTOR))
    // A positive atlas UV on an unlit surface identifies the plate and
    // badges. The lamp lenses occupy a different atlas, even in this LOD.
    if (signalKind > .5 && signalKind < 1.5 && vMapUv.x >= 0.) {
      #ifdef RIVAL_PANELS
        if(surfaceFinish.z < .5)
      #endif
      outgoingLight *= printLight;
    }
  #endif
  #ifdef RIVAL_PANELS
    // Near window beading and exhaust rims use the alloy gain from
    // finishPanels instead of lacquer. Keep that return in the pack.
    if(surfaceFinish.z<.5 && vUv.x < -1.5)
      outgoingLight+=((1.49*1.12)/.85-1.)*reflectedLight.indirectSpecular;
    if(surfaceFinish.z>.5 && surfaceFinish.z<2.5) {
      float coatGlass=step(1.5,surfaceFinish.z);
      // The combined material uses paint exposure for all surfaces.
      // Restore the lower specular gain of the tinted glass underneath.
      float paneScale=1.-coatGlass*(1.-(.71*1.24*.49)/.85);
      outgoingLight -= reflectedLight.indirectSpecular * (1.-paneScale);
      reflectedLight.indirectSpecular *= paneScale;
  #elif defined(FIELD_TRACTOR)
    // The dark cab panes share the close glass gain from finishPanels
    // and the valley environment. Give each flat face its own reflection.
    // Bare polished steel keeps the brighter filtered environment.
    if(vUv.x<=-5. && vUv.y>.75) outgoingLight+=.12*reflectedLight.indirectSpecular;
    bool guards=signalKind > -1.5 && signalKind < -.5;
    bool glazing=vUv.x < -6.5;
    if(glazing || guards || (vUv.x<=-5. && vUv.y<0.)) {
      float coatGlass=glazing ? 1. : 0.;
      float gain=glazing ? (1.24*.49) : .85;
      if(!glazing) outgoingLight+=diffuseColor.rgb*(guards ? .15 : .18);
      outgoingLight-=(1.-gain)*reflectedLight.indirectSpecular;
      reflectedLight.indirectSpecular*=gain;
  #endif
  vec3 valleyRay = inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
  float direction = atan(valleyRay.z, valleyRay.x) * .15915494;
  float ridge = texture2D(ridgeAngles, vec2(direction,roadStation)).r;
  float edge = 1. - clamp(dot(normalize(vViewPosition),normal),0.,1.);
  float grazing = edge*edge*edge;
  float feather = .011 + .085 * roughnessFactor;
  float opening = smoothstep(ridge-feather, ridge+feather, valleyRay.y);
  #if defined(FINISH_HIGH) && defined(ROAD_LACQUER) && defined(USE_CLEARCOAT)
    vec3 cloud = textureCube(paintedSky, valleyRay, .05).rgb;
  #else
    vec3 cloud = textureCube(paintedSky, valleyRay, coatGlass > .5 ? .2 : 1.35).rgb;
  #endif
  vec3 rock = vec3(.009,.016,.026) + cloud * .032;
  vec3 sceneTint = mix(rock,cloud,opening);
  // The filtered sky supplies broad reflections. Restrict the sharper
  // moving ridge image to the coat and let the gravel film soften it.
  float gloss = 1. - smoothstep(.27,.76,roughnessFactor);
  #ifndef LACQUER
  // Paint that mirrors its real surroundings (lacquer.ts) needs none of this.
  float glaze = mix(.015+.145*grazing, .145+.32*grazing, coatGlass) * gloss;
  float occlusion = .52 * gloss * (1. - opening) * smoothstep(-.14,.025,valleyRay.y);
  outgoingLight -= reflectedLight.indirectSpecular * occlusion;
  outgoingLight = outgoingLight * (1.-coatGlass*.33) + sceneTint*glaze;
  #ifdef FINISH_HIGH
    // The small specular highlight comes from Three's GGX lobe. A broader
    // response in the coloured base coat rolls across the stamping as the
    // car turns under each directional light. Use the actual light axes,
    // including the fill opposite the sun and the moon key.
    vec3 coatTint = diffuseColor.rgb * (1. - coatGlass);
    float rise = valleyRay.y - ridge;
    vec3 wash = vec3(0.);
    #pragma unroll_loop_start
    for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
      {
        vec3 sun = directionalLights[i].direction * mat3(viewMatrix);
        vec3 delta = (valleyRay - sun) * vec3(1.,.68,1.);
        float lobe = 1. / (1. + 5.9 * dot(delta,delta));
        wash += directionalLights[i].color * (lobe*lobe);
      }
    }
    #pragma unroll_loop_end
    wash *= smoothstep(-.11,.3,rise);
    float skyEdge = 1. / (1. + 128. * rise * rise);
    // The shoulder and road return a diffuse band of light below the
    // skyline. Tighten it at the crown and fall off towards the sill.
    float bounce = 1. - smoothstep(.025,.34,abs(valleyRay.y+.24));
    vec3 contour = (cloud * (.21 + .79 * opening) + vec3(.084,.128,.18)) * skyEdge;
    vec3 enamel = coatTint * (.31 * bounce + .044 * opening);
    outgoingLight += gloss * (enamel + (.082 + .44 * coatTint) * wash
      + (.088 + .17 * coatTint) * contour + (.016 + .14 * grazing) * sceneTint);

    // Resolve the clear topcoat separately from the coloured layer. A
    // reflection seen almost edge-on crosses several pixels of sky per
    // pixel of body. Widen the horizon there instead of drawing a seam.
    float width = .014 + .82 * fwidth(valleyRay.y) + .07 * roughnessFactor;
    float coatOffset = rise / width;
    float fresnel = .035 + .49 * grazing * edge;
    vec3 rimSky = cloud * (.16 + .84 * opening);
    outgoingLight += gloss * fresnel * (rimSky + .12 * contour) / (1. + coatOffset * coatOffset);
    if (auroraGain > 0.) {
      // The curtain is already in the track's sky photograph. The curved
      // roof sees the narrow hem, while the broader lobe on the rolled
      // shoulder picks up the light a little higher up. Both stay fixed
      // to the valley as the car yaws, rolls and crests the pass.
      float lift = smoothstep(-.18,.54,valleyRay.y);
      vec3 silk = textureCube(paintedSky,vec3(valleyRay.x,.106 + .36*lift,valleyRay.z), .45).rgb;
      float band = max(0.,silk.g - .52*silk.r - .48*silk.b);
      float green = max(0.,cloud.g - .52*cloud.r - .48*cloud.b);
      float arc = smoothstep(-.12,.16,rise);
      vec3 light = silk * smoothstep(.002,.088,band) + cloud * smoothstep(.002,.092,green);
      outgoingLight += auroraGain * gloss * arc * (.11 + .65*edge) * light;
    }

    #if defined(ROAD_LACQUER) || defined(RIVAL_PANELS)
      #ifdef RIVAL_PANELS
      if(coatGlass<.5) {
      #endif
      // The sill sees less sky. Follow the local angle of the stamping
      // through the return beneath the waist and along the bumper roll.
      float shoulder = smoothstep(.18,1.02,panelProfile.x);
      // The two halves of the stamped hatch and the left and right
      // wings can have opposite winding. Match Three's double-sided
      // normal before lighting either side of a fold.
      float fold = smoothstep(-.34,.19,panelProfile.y*faceDirection);
      float curve = smoothstep(.025,.29,abs(panelProfile.y));
      float facing = 1. - smoothstep(.3,.86,abs(panelProfile.y));
      float sheen = 1. / (1. + 760. * rise * rise);
      // The verge returns a narrow band of light where the painted
      // panel turns toward the road. Let the seasonal ground colour
      // pick up snow and shade without bleaching the metallic base.
      float horizon = 1. - smoothstep(.01,.208,abs(valleyRay.y+.192));
      vec3 reflectedRoad = vec3(.15);
      #if NUM_HEMI_LIGHTS > 0
        reflectedRoad = hemisphereLights[0].groundColor;
      #endif
      vec3 rollLight = mix(reflectedRoad*.27,cloud,opening) * curve * facing;
      outgoingLight *= mix(1.,.57+.20*shoulder+.32*fold,gloss);
      outgoingLight += gloss * (
        (.18+.18*edge) * sheen * (cloud + .37*wash)
        + (.088 + .51*coatTint) * rollLight
        + (.024 + .46*coatTint) * reflectedRoad * horizon * facing
        + (.22*coatTint + .046) * wash * fold);
      #if defined(ROAD_LACQUER) && defined(USE_CLEARCOAT)
        // The clearest part of the lacquer picks up the bright edges of
        // the same clouds as the back glass, right above the local ridge.
        float pearl = smoothstep(.18,.58,min(cloud.r,cloud.b));
        outgoingLight += cloud*gloss*opening*pearl*(.08+.41*edge);
        // Soul Red has a translucent red layer between the metallic base
        // and clear coat. Keep the warm roll on it, without pulling the
        // whole roof toward amber. Leave the whites and hot glints alone.
        float dye = smoothstep(.058,.27,coatTint.r-max(coatTint.g,coatTint.b));
        float amber = max(0.,outgoingLight.g-outgoingLight.b);
        amber = min(amber,max(0.,outgoingLight.r-outgoingLight.g)*.48);
        outgoingLight.gb += vec2(-.72,.14)*amber*dye;
      #endif
      #ifdef RIVAL_PANELS
      }
      #endif
    #endif

    if (coatGlass > .5 && vUv.x > 1.) {
      // Tint grows denser towards the roof. The ceramic perimeter and the
      // sky glint on the rolled edge follow each pane, including on a slide.
      vec2 pane = vec2(vUv.x - 1.,vUv.y);
      vec2 border = min(pane,1.-pane);
      float inset = min(border.x * 2.8,border.y);
      float lip = 1.-smoothstep(.002,.016,abs(inset-.024));
      float shade = smoothstep(.004,.15,inset) * (1.-.88*smoothstep(.09,1.,pane.y));
      vec3 skylight = cloud * opening + vec3(.049,.069,.087);
      // The glass wraps further round the posts than at its centre.
      // Widen the outer reflection but keep the seal itself dark.
      float roll = 1.-smoothstep(.016,.172,border.x);
      outgoingLight = outgoingLight * (.32 + .64*shade)
        + skylight * (.029 + .23*shade + .13*edge + .24*lip + .47*roll*shade);
      #ifdef CABIN_GLASS
        vec3 cabinFill = vec3(.056,.069,.082);
        #if NUM_HEMI_LIGHTS > 0
          cabinFill = .041*hemisphereLights[0].skyColor + .063*hemisphereLights[0].groundColor;
        #endif
        float clear = smoothstep(.015,.082,inset) * (1. - .83*edge*edge);
        #if defined(UPRIGHT_GLASS) || defined(RIVAL_PANELS)
          // Upright panes face the shaded road. The rolled upper half
          // also catches the brighter band of sky above the actual ridge.
          float steep = 1.-smoothstep(.01,.36,valleyRay.y);
          float y = (panePoint.y-cabinSeats.x)/cabinBox.y;
          float lifted = valleyRay.y+.71*(y-.26);
          float skyline = lifted-.67*ridge;
          float sky = smoothstep(-.018,.023,skyline);
          vec3 highRay = vec3(valleyRay.x,lifted+.12,valleyRay.z);
          vec3 overcast = textureCube(paintedSky,highRay,.72).rgb;
          float silver = 1. / (1. + 2200.*skyline*skyline);
          vec3 terrain = cabinFill * (.20+.29*edge);
          vec3 colour = mix(terrain,overcast*(.11+.16*edge),sky);
          outgoingLight += steep*(clear*(colour + .042*silver*overcast)
            + lip*.061*overcast);
        #endif
        outgoingLight = cabinLight(outgoingLight,cabinFill,.68*clear);
        if (backlitHatch>.5 && panePoint.w>2.5) {
          float pearl = smoothstep(.18,.58,min(cloud.r,cloud.b));
          outgoingLight += cloud*opening*pearl*clear*.42;
        }
      #endif
    }
  #endif
  #endif
  #if defined(RIVAL_PANELS) || defined(FIELD_TRACTOR)
    }
  #endif
  #include <opaque_fragment>
`

export function* captureSky(renderer:T.WebGLRenderer, sky:T.Group) { return (yield* photographSky(renderer,sky)).cube }
/** How many frames a changing sky waits between two pictures of itself. */
const skyRest = 75
function* photographSky(renderer:T.WebGLRenderer, sky:T.Group):Steps<{cube:T.WebGLCubeRenderTarget, follow():void}> {
  // The marched clouds of High are drawn now, for this and for the race.
  const show = sky.userData.sky as ReturnType<typeof grandSky> | undefined
  if(show && !show.scape.ready) {
    yield* show.prepareSteps(renderer)
    yield
  }
  // Photograph only the six faces of the sky once at grid load. At race
  // speed the paint shader needs two lookups and no extra render pass.
  const cube = new T.WebGLCubeRenderTarget(128, {type:halves ? T.HalfFloatType : T.UnsignedByteType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  const probe = new T.CubeCamera(.1,5,cube)
  const backdrop = new T.Scene()
  // The sun itself stays out of the picture: it is a lamp in the scene already.
  if(show) show.material.uniforms.plain.value = 1
  // Three writes userData out as text for a copy, with the whole sky show in it.
  const { userData } = sky
  sky.userData = {}
  backdrop.add(sky.clone())
  sky.userData = userData
  try { probe.update(renderer,backdrop) } finally { if(show) show.material.uniforms.plain.value = 0 }
  let turned = show?.state.turned ?? 0, side = -1, rest = 0
  /** A shower that passes changes what water, glass and paint mirror: one side of it a frame, now and then. */
  function follow() {
    if(!show || (rest>0 && rest--)) return
    if(side<0) {
      if(show.state.turned===turned) return
      turned = show.state.turned
      side = 0
    }
    const { plain } = show.material.uniforms, { texture } = cube
    aside(renderer,()=>{
      plain.value = 1
      texture.generateMipmaps = side===5
      renderer.setRenderTarget(cube,side)
      try { renderer.render(backdrop,probe.children[side] as T.Camera) } finally {
        plain.value = 0
        texture.generateMipmaps = true
      }
    })
    if(++side===6) { side = -1; rest = show.state.restless ? 0 : skyRest }
  }
  return {cube, follow}
}

// Bake directly into a CubeUV target from the existing sky photograph.
// The horizon below the track in that photograph is flat fog colour, which
// makes chrome look lit from underneath. Replace only the lower hemisphere
// for vehicles. Water, road signs and wet tarmac keep the original cube.
function vehicleEnvironment(renderer:T.WebGLRenderer, sky:T.CubeTexture) {
  const geometry = new T.BoxGeometry(2,2,2)
  const material = new T.ShaderMaterial({
    name:'Valley vehicle lighting', side:T.BackSide, depthWrite:false, depthTest:false,
    toneMapped:false, uniforms:{sky:{value:sky}},
    vertexShader:/* glsl */`
      varying vec3 ray;
      void main() {
        ray = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }
    `,
    fragmentShader:/* glsl */`
      varying vec3 ray;
      uniform samplerCube sky;
      void main() {
        vec3 dir = normalize(ray);
        vec3 light = textureCube(sky,dir).rgb;
        vec3 gravel = vec3(.012,.011,.010) + light * vec3(.085,.072,.059);
        gl_FragColor = vec4(mix(gravel,light,smoothstep(-.055,.032,dir.y)),1.);
      }
    `,
  })
  const backdrop = new T.Scene()
  backdrop.add(new T.Mesh(geometry,material))
  const generator = new T.PMREMGenerator(renderer)
  try {
    return generator.fromScene(backdrop,0,.1,5,{size:128})
  } finally {
    generator.dispose()
    geometry.dispose()
    material.dispose()
  }
}

export const valleyReflections = (...of:Parameters<typeof reflectionSteps>) => drain(reflectionSteps(...of))
export function* reflectionSteps(renderer:T.WebGLRenderer, sky:T.Group, track:Track, light?:SkyLight, exposure?:number, field?:FieldHorizon) {
  const high = activeGraphics().shader === 'high'
  // In a solo field the pack is disabled, but the sky still has a name.
  const night = sky.name === 'Aurora' || light === 'aurora'
  const dusk = night ? 1 : sky.name === 'Rain' || light === 'rain' ? .65
    : sky.name === 'Sunset' || light === 'sunset' ? .41 : 0
  const printLight = new T.Color(1-.67*dusk,1-.63*dusk,1-.55*dusk)
  const {cube, follow} = yield* photographSky(renderer,sky)
  let environment:ReturnType<typeof vehicleEnvironment>|undefined, whole = false
  try {
    yield
    if(exposure !== undefined) environment = vehicleEnvironment(renderer,cube.texture)
    yield
    whole = true
  } finally {
    // Another course was chosen in the menu before this one was ready.
    if(!whole) { environment?.dispose(); cube.dispose() }
  }
  const rows = field?.rows ?? skyline(track)
  const height = rows.length / bearings
  const ridge = new T.DataTexture(rows,bearings,height,T.RedFormat)
  ridge.wrapS=T.RepeatWrapping
  ridge.magFilter=ridge.minFilter=T.LinearFilter
  ridge.needsUpdate=true
  const station={value:.5/height}
  // A pool on the lap finds the row of its own place: fract(way) times x, plus y. A field has rows of its own and only the station of the player.
  const lapRow = new T.Vector2((height-1)/height,.5/height)
  if(field) lapRow.set(0,0)
  const open = isDescent(track)
  const attached = new Set<T.MeshStandardMaterial>()
  /** What a machine of a mission had before the sky's fill came to it. */
  const filled = new Map<T.MeshStandardMaterial, Pick<T.MeshStandardMaterial, 'envMap'|'envMapIntensity'>>()
  const pack = light ? new PackLights(light,high) : undefined
  const opaque = '#include <opaque_fragment>'
  const finish = pack ? coat.replace(opaque,(high ? passingLight : '')+packLight+opaque) : coat
  function apply(root:T.Group) {
    const uniforms = pack?.fit(root)
    root.traverse(node=>{
      if(!(node instanceof T.Mesh)) return
      const mat = node.material
      if(high && mat instanceof T.MeshBasicMaterial) {
        if(mat.name==='Lettering' || mat.name==='Enamel lettering') mat.color.copy(printLight)
        if(mat.name==='Running lamps') setRunningLight(mat,dusk)
        if(mat.name==='Brake glow') mat.color.setRGB(1 + .94*dusk,.006 + .017*dusk,.016)
      }
      if(!(mat instanceof T.MeshStandardMaterial) || attached.has(mat)) return
      const tractor = mat.userData.tractorPanels===true
      const distant = tractor || mat.userData.rivalPanels===true
      const lacquer = distant || reflective.has(mat.name)
      if(!lacquer && !polished.has(mat.name)) return
      attached.add(mat)
      const glass=mat.name.endsWith('glass')
      const upright=mat.userData.uprightGlass===true
      if(environment) {
        // Three r180 ignores material intensity for implicit scene maps.
        // An explicit map needs both the sky exposure and the local finish.
        mat.envMap=environment.texture
        mat.envMapIntensity*=(exposure ?? 1)*(tractor ? 1 : glass ? .49 : lacquer ? .85 : 1.12)
      }
      if(!lacquer) return
      const compile=mat.onBeforeCompile, key=mat.customProgramCacheKey()
      mat.customProgramCacheKey=()=>key+(pack?'-valley-clearcoat-pack-2':'-valley-clearcoat-2')+(high?'-high':'')+(upright?'-upright':'')
      mat.onBeforeCompile=(shader,renderer)=>{
        compile.call(mat,shader,renderer)
        if(uniforms && !distant) Object.assign(shader.uniforms,uniforms)
        shader.uniforms.paintedSky={value:cube.texture}
        shader.uniforms.ridgeAngles={value:ridge}
        shader.uniforms.roadStation=station
        if(!distant) shader.uniforms.coatGlass={value:Number(glass)}
        if(upright) shader.defines={...shader.defines,UPRIGHT_GLASS:1}
        if(mat.userData.lacquer) shader.fragmentShader='#define LACQUER\n'+shader.fragmentShader
        if(high) {
          shader.uniforms.auroraGain={value:Number(night)}
          if(distant) shader.uniforms.printLight={value:printLight}
          shader.vertexShader='#define USE_UV\n'+shader.vertexShader
          shader.fragmentShader='#define USE_UV\n#define FINISH_HIGH\nuniform float auroraGain;\nuniform vec3 printLight;\n'+shader.fragmentShader
        }
        shader.fragmentShader=`uniform samplerCube paintedSky;
          uniform sampler2D ridgeAngles;
          uniform float roadStation;
          ${distant ? '' : 'uniform float coatGlass;'}
          ${pack && !distant ? packUniforms + (high ? passingUniforms : '') : ''}` + shader.fragmentShader.replace(opaque,distant ? coat : finish)
      }
    })
  }
  /**
   * The machine a child drives stands between the lens and the sun, and the side he sees has only the sky.
   * Three gives it the sky's light as it gives it to the hills; an eye that looks at it opens. gain is how much
   * more of that light all its parts take, lacquer less, for its reflections would bleach the red. No program changes.
   */
  function fill(root:T.Object3D,gain:number) {
    if(!high || !environment) return
    const sky=environment.texture
    root.traverse(node=>{
      if(!(node instanceof T.Mesh)) return
      for(const mat of [node.material].flat()) {
        if(!(mat instanceof T.MeshStandardMaterial) || mat.transparent || filled.has(mat)) continue
        filled.set(mat,{envMap:mat.envMap,envMapIntensity:mat.envMapIntensity})
        const own=mat.envMap ? 1 : exposure ?? 1
        mat.envMap??=sky
        mat.envMapIntensity*=own*(attached.has(mat) ? 1+(gain-1)*.55 : gain)
      }
    })
  }
  function update(distance:number) {
    const f=distance/track.length
    const s=open ? Math.max(0,Math.min(1,f)) : f-Math.floor(f)
    station.value=(s*(height-1)+.5)/height
  }
  function updateField(x:number,z:number) {
    if(!field) return
    const version=field.version
    station.value=field.station(x,z)
    if(field.version!==version) ridge.needsUpdate=true
  }
  function updatePack(cars:readonly Vehicle[],origin?:T.Vector3) { pack?.update(cars,origin) }
  // The next grid brings its own cars. Their materials no longer come here.
  function release() {
    for(const [mat,was] of filled) Object.assign(mat,was)
    filled.clear()
    attached.clear()
    pack?.clear()
  }
  return {apply, fill, release, update, updateField, updatePack, follow, sky:cube.texture, outdoor:high?environment?.texture:undefined, ridge, station, lapRow, dispose(){
    environment?.dispose()
    cube.dispose()
    ridge.dispose()
    release()
  }}
}
