import { fastNormals } from './fast-normals'
import * as T from 'three'
import type { Roll } from './hay-store'
import type { SkyLight } from './sky'

// Six rings share vertices from the compressed centre of one end to the
// other. The two low points form a short flat where the roll rests on soil.
export function wrappedRoll() {
  const sides = 18
  const section = [[-.74,.437],[-.681,.633],[-.488,.708],[.493,.706],[.683,.631],[.741,.446]]
  const positions:number[] = [], colors:number[] = [], indices:number[] = []
  function vertex(x:number, y:number, z:number) {
    positions.push(x,y,z)
    const shade = T.MathUtils.smoothstep(y,-.02,.59)
    colors.push(.15 + .85*shade, .17 + .83*shade, .115 + .885*shade)
  }
  for(const [z,r] of section) {
    for(let i=0;i<sides;i++) {
      const a = Math.PI/2 + (i+.5) * Math.PI*2/sides
      const radius = r + .009*Math.cos(3*a+z) + .007*Math.sin(7*a-2*z)
      const y = .632 + radius*Math.sin(a)
      vertex(radius*Math.cos(a), Math.max(-.049,y), z+.008*Math.sin(5*a+2*z))
    }
  }
  const end = sides*(section.length-1)
  vertex(.031,.66,-.694)
  vertex(-.048,.608,.697)
  for(let i=0;i<sides;i++) {
    const j=(i+1)%sides
    for(let ring=0;ring<end;ring+=sides) {
      const a = ring+i, b = ring+j
      indices.push(a,b,b+sides, a,b+sides,a+sides)
    }
    indices.push(end+sides,j,i, end+sides+1,end+i,end+j)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.setIndex(indices)
  fastNormals(geometry)
  return geometry
}

const clingFilm = /* glsl */`
  vec3 p = filmPoint.xyz;
  float seed = filmPoint.w;
  float cap = smoothstep(.54,.728,abs(p.z));
  vec2 end = p.xy + p.z*vec2(.065,.044);
  float r = length(end);
  float a = r > .001 ? atan(end.y,end.x) : 0.;
  float roll = smoothstep(.055,.28,r);
  float warp = sin(11.*p.x + 7.*p.y+seed) + .52*sin(16.*p.y-8.*p.z);
  float ripple = sin(5.*a+seed+2.*r) + .6*cos(9.*a-3.*r);
  // The wrapping machine overlaps broad ribbons around the roll. Short
  // irregular pleats build up around the shoulder of the compressed end.
  float t = 3.73*p.z + .048*ripple + .021*warp + .3*sin(a+seed);
  float overlap = 1.-smoothstep(.004,.067,abs(fract(t+.5)-.5));
  float line = sin(157.*p.z + 7.*ripple + 3.*sin(5.*a+8.*p.z)+.86*warp);
  float pleat = sin(19.*a + seed + 1.3*ripple + 5.*r + warp);
  float pinch = 1.-smoothstep(.04,.23,r);
  float gather = smoothstep(.08,.99,pleat) * (.64+.36*sin(8.*a+12.*r)) * roll;
  float band = 2.54*p.x+1.83*p.y+.044*warp+seed;
  float edge = 1.-smoothstep(.014,.122,abs(fract(band+.5)-.5));
  float stretch = sin(33.*p.z + .3*warp + 1.6*ripple + seed);
  float side = .00053*overlap + .0014*stretch + .0041*ripple;
  float fold = .0062*ripple*roll - .0025*gather - .019*pinch + .0011*edge;
  // Recover the film slope in view space. Fine wrinkles merge before
  // the broader overlaps, which still read from the chase camera.
  vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
  float pixel = max(length(dx),length(dy));
  float detail = 1.-smoothstep(.004,.021,pixel);
  float readable = 1.-smoothstep(.018,.077,pixel);
  // Creases along the wrap run around the shoulder towards the pinched
  // centre. Keep the broad folds after the fine crinkles have faded.
  float ridge = sin(8.*a + 3.2*r + .65*warp + seed)*roll;
  float broad = .0034*warp + cap*(.0056*ridge - .009*pinch + .0025*edge);
  float fine = mix(side,fold,cap);
  vec3 along = cross(dy,normal), across = cross(normal,dx);
  float area = max(.0000001,abs(dot(dx,along)));
  vec3 slope = ((dFdx(broad)+detail*dFdx(fine))*along + (dFdy(broad)+detail*dFdy(fine))*across)/area;
  normal = normalize(normal - readable*clamp(slope,vec3(-.31),vec3(.31)));
  float crease = mix(.12*overlap + .018*line + .023*stretch, .12*gather + .133*pinch + .051*edge,cap);
  float seam = fract(2.37*p.z+.021*warp + .041*ripple + .17*seed + .19*sin(a+seed))-.5;
  float tape = 1.-smoothstep(.019,.125,abs(seam));
  float lip = 1.-smoothstep(.024,.116,abs(seam+.098));
  float ribbon = .086*tape-.065*lip+.037*stretch;
  float endFold = .133*pinch + .081*max(0.,ridge) + .065*gather + .065*edge;
  float banding = readable*(mix(ribbon,endFold,cap) + .042*warp);
  // Tiny adhering flecks fade before they become subpixel.
  vec3 key = fract(floor(p * 189.) * vec3(.1031,.103,.0973));
  key += dot(key,key.zyx + 33.33);
  float grit = fract((key.x+key.y)*key.z);
  float dust = (1.-smoothstep(.002,.006,pixel))*grit*grit;
  float mud = 1. - smoothstep(-.585,-.28,p.y + .04*warp);
  diffuseColor.rgb *= (1. - banding - detail*crease - dust*(.036+.15*mud)) * mix(vec3(1.),vec3(.72,.69,.48),mud);
  float sky = max(0.,dot(normal,viewMatrix[1].xyz));
  float grazing = 1.-abs(dot(normal,normalize(vViewPosition)));
  reflectedLight.indirectDiffuse += (.069+.24*sky*grazing*grazing)*diffuseColor.rgb;
`

export function makeBales(frames:readonly (Pick<Roll,'origin'|'yaw'> & Partial<Roll>)[], light:SkyLight): T.Object3D {
  if(!frames.length) return new T.Group()
  const material = new T.MeshPhongMaterial({
    name:'Silage film', vertexColors:true,
    shininess:light==='rain' ? 105 : 35, specular:light==='rain' ? 0x646e78 : 0x424449
  })
  material.customProgramCacheKey=()=>'silage-wrap-2'
  material.onBeforeCompile=shader=>{
    const vars='varying vec4 filmPoint;\n'
    shader.vertexShader=vars+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float seed = fract(dot(instanceMatrix[3].xz,vec2(.1863,.9781))) * 6.28318;
      filmPoint = vec4(position-vec3(0.,.64,0.),seed);
    `)
    shader.fragmentShader=vars+shader.fragmentShader.replace('#include <normal_fragment_maps>',
      '#include <normal_fragment_maps>\n'+clingFilm)
  }
  const bales = new T.InstancedMesh(wrappedRoll(),material,frames.length)
  bales.name='Farms · bales'
  // They answer a car that runs into them (crash-stands.ts).
  bales.userData.rolls=frames
  const matrix=new T.Matrix4(), color=new T.Color(), scale=new T.Vector3()
  frames.forEach(({origin,yaw,straw},i)=>{
    // A softer roll settles wider under its own weight. Scale about the
    // ground, preserving the baler's fixed width along the local Z axis.
    const compression=Math.sin(origin.x*13.7+origin.z*5.8)
    scale.set(1+.054*compression,.988-.068*compression,1)
    bales.setMatrixAt(i,matrix.makeRotationY(yaw).scale(scale).setPosition(origin))
    const age=.5+.5*Math.sin(origin.x*23.1+origin.z*14.7)
    bales.setColorAt(i,straw ? color.setRGB(.62-.09*age,.48-.08*age,.22-.05*age) : color.setRGB(.82-.121*age,.835-.141*age,.817-.213*age))
  })
  return bales
}
