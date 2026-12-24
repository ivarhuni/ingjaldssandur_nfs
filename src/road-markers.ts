import { fastNormals } from './fast-normals'
import * as T from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { standing, type Standing } from './gives-way'
import { activeGraphics } from './graphics'
import { nightShare } from './lamp-light'
import { descentWidth, isDescent } from './descent'
import type { SkyLight } from './sky'
import { terrainFor } from './terrain-height'
import { makeTrackFrame } from './tracks'
import type { Track } from './types'

// Fold the reflector face down the centre, taper the corners and
// turn the sheet back into a shallow channel. The buried end stays open.
function shell() {
  const outline = [[-.5,.46],[0,.54],[.5,.46],[.44,-.5],[0,-.407],[-.44,-.5]]
  const points:number[] = [], indices:number[] = []
  const cap = (z:number) => 1-(.54-z)*.008
  for (let i=0; i<outline.length; i++) {
    const [x,z] = outline[i], [u,v] = outline[(i+1)%outline.length]
    const k = points.length/3
    points.push(x,0,z, u,0,v, u,cap(v),v, x,cap(z),z)
    indices.push(k,k+1,k+2, k,k+2,k+3)
  }
  const centre = points.length/3
  points.push(0,cap(0),0)
  outline.forEach(([x,z],i)=>{
    points.push(x,cap(z),z)
    indices.push(centre,centre+1+i,centre+1+(i+1)%outline.length)
  })
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setIndex(indices)
  fastNormals(geometry)
  return geometry
}

// In local metres from the crown. The same 165 mm prism tape sits on
// short markers and tall poles, irrespective of the buried shaft length.
function finishMaterial(stage:boolean, light:SkyLight) {
  const material = new T.MeshStandardMaterial({
    color:stage ? 0xffb514 : 0xffb30a, roughness:light==='rain' ? .34 : .53, metalness:.18,
  })
  const share = nightShare[light]
  // The film's own glow in the light of this sky, without a lamp on it.
  const idle = share ? .16 : 1
  material.customProgramCacheKey = () => 'marker-' + idle
  material.onBeforeCompile = shader => {
    shader.uniforms.collar = {value:new T.Color(stage ? 0x172329 : 0x161c22)}
    // Collar centre and half-height, then reflector centre and half-height.
    shader.uniforms.sleeve = {value:stage ? new T.Vector4(.242,.17,.24,.0825) : new T.Vector4(.204,.157,.2,.083)}
    const varyings = 'varying vec4 post; varying vec2 strip;\n'
    shader.vertexShader = varyings+'attribute vec4 marker;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>', /* glsl */`
        #include <begin_vertex>
        float height = instanceMatrix[1].y;
        post = vec4(position.x*marker.x,(1.-position.y)*height,position.z,position.y*height-marker.z);
        strip = marker.yw;
      `)
    shader.fragmentShader = varyings + /* glsl */`
      uniform vec3 collar;
      uniform vec4 sleeve;
      float grit(vec2 p) {
        vec3 t = fract(vec3(floor(p).xyx)*vec3(.1031,.11369,.13787));
        t += dot(t,t.yzx+19.19);
        return fract((t.x+t.y)*t.z);
      }
    ` + shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */`
        // The instance colour belongs to the reflector alone. Filter its
        // border and facets before they get small enough to flash at speed.
        float pixel = max(.0001,max(fwidth(post.x),fwidth(post.y)));
        float aa = min(.013,pixel*.57);
        float fine = 1.-smoothstep(.002,.009,pixel);
        float band = abs(post.y-sleeve.x)-sleeve.y;
        float black = 1.-smoothstep(-aa,aa,band);
        float groove = 1.-smoothstep(.001,.003,abs(band+.009));
        // Streaks down the paint and darker grit kicked up at the foot.
        vec2 grain = vec2(post.x+.057*post.z+strip.y,post.w);
        float scuff = grit(grain*vec2(360.,22.))-.5;
        float dust = grit(grain*163.)-.5;
        float fleck = grit(grain*405.)-.5;
        float ground = post.w+fine*(.036*scuff+.048*dust+.069*fleck);
        float stain = smoothstep(.0,.2,ground);
        float speck = fine*smoothstep(.33,.55,fleck+.37*dust)*(1.-smoothstep(.04,.56,post.w));
        vec3 paint = diffuseColor.rgb * (.95+.05*strip.y+(.057*scuff+.069*fleck)*fine);
        paint = mix(vec3(.067,.04,.013),paint,(.09+.91*stain)*(1.-.66*speck));
        float edgeLine = 1.-smoothstep(.001,.003,abs(post.y-.021));
        diffuseColor.rgb = mix(paint,collar,black)*(1.-(.51*groove+.23*edgeLine)*fine);

        vec2 p = vec2(post.x,post.y-sleeve.z);
        float front = step(.42,post.z);
        vec2 edge = abs(p)-vec2(strip.x,sleeve.w)+.007;
        float rim = min(max(edge.x,edge.y),0.)+length(max(edge,0.))-.007;
        float lens = front*(1.-smoothstep(-aa,aa,rim));
        float lip = front*fine*(1.-smoothstep(.001,.003,abs(rim-.003)));
        float bevel = .31-.2*(p.y/sleeve.w)*sign(rim-.003);
        // The rivets have a dark mandrel hole and bright rolled rim.
        vec2 screw = vec2(p.x,p.y-(p.y>0. ? .117 : -.117));
        float r = length(screw);
        float bolt = front*fine*(1.-smoothstep(.0043,.0057,r))*smoothstep(.001,.002,r);
        diffuseColor.rgb += vec3(.24,.27,.29)*(bolt*(.83-118.*screw.y)+lip*bevel);
      `)
      .replace('#include <colorspace_fragment>', /* glsl */`
        // Retroreflective film keeps its route colour even in shadow.
        // Two triangular facets return light at slightly different angles.
        vec3 film = vColor.rgb;
        if (lens>0. && fine>0.) {
          vec2 tile = vec2(p.x-.577*p.y,1.1547*p.y)*108.;
          vec2 cell = fract(tile);
          float facet = smoothstep(.93,1.07,cell.x+cell.y);
          vec2 border = min(cell,1.-cell);
          float seam = min(min(border.x,border.y),abs(1.-cell.x-cell.y));
          float glint = max(0.,dot(normalize(vViewPosition),normal));
          float prism = .73+.29*pow(glint,6.) + .3*(facet-.5) + .17*(grit(tile)-.5)
                        - .27*(1.-smoothstep(.0,.1,seam));
          float bevelShade = 1.-.38*smoothstep(-.006,0.,rim);
          float facets = 1.-smoothstep(.001,.004,pixel);
          film *= mix(1.,prism,facets)*mix(1.,bevelShade,fine);
          film += fine*vec3(.16,.13,.12)*exp(-550.*abs(rim+.003))*(.55-.45*clamp(p.y/sleeve.w,-1.,1.));
        }
        #if NUM_SPOT_LIGHTS == 2
          // The lamps come back to the driver: a spark from 150 metres that
          // is wider than its few pixels, plain film beside the bonnet.
          vec3 stands = cameraPosition - vViewPosition * mat3(viewMatrix);
          float far = length(vViewPosition);
          film *= ${idle.toFixed(2)} + .10 * dot(lampWash,vec3(.33)) + lampReturn(stands,cameraPosition) * (1.1 + 3.4 * smoothstep(45.,160.,far));
        #endif
        gl_FragColor.rgb = mix(gl_FragColor.rgb,film,lens);
        #include <colorspace_fragment>
      `)
  }
  return material
}

// The same post once it flies: about its own middle, the sleeve and the film in
// the colours of its corners. It turns too fast for the wear on its paint.
function loosePost(stage:boolean, height:number) {
  const width = stage ? .141 : .132, depth = stage ? .108 : .123, sleeve = stage ? .24 : .2
  const box = (w:number, h:number, d:number, y:number, z:number, hex:number) => {
    const part = new T.BoxGeometry(w,h,d).translate(0,height/2-y,z), color = new T.Color(hex)
    part.deleteAttribute('uv')
    return part.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:part.attributes.position.count},()=>[color.r,color.g,color.b]).flat(),3))
  }
  return mergeGeometries([
    box(width,height,depth,height/2,0,stage ? 0xffb514 : 0xffb30a),
    box(width*1.02,.33,depth*1.02,sleeve,0,0x161c22),
    box(width*.76,.165,.004,sleeve,depth/2+.003,0xff7a3a),
  ])!
}

// Station and side are supplied by the course. The reflective film, folds
// and fasteners are artistic interpretations. See production/road-624.md.
export class RoadMarkers {
  private readonly frame = makeTrackFrame()
  private readonly matrices:number[] = []
  private readonly strips:number[] = []
  private readonly colours:number[] = []
  private readonly stage:boolean
  private readonly land:ReturnType<typeof terrainFor>

  constructor(private readonly track: Track, private readonly light: SkyLight) {
    this.stage = isDescent(track)
    this.land = terrainFor(track)
  }

  add(distance:number, lateral:number, snow:boolean) {
    const {position,right} = this.track.at(distance,this.frame)
    const x = position.x + right.x*lateral, z = position.z + right.z*lateral
    const width = this.stage ? snow ? .09 : .141 : .132
    const depth = this.stage ? .108 : .123
    const top = position.y + (this.stage ? snow ? 2.04 : .98 : 1.09)
    const ground = this.land.height(x,z)
    const base = ground-.12
    // The 624 poles stand on the inner gravel slope of road-surface.ts.
    // On loops they sit on the steeper outer part of the two-metre shoulder.
    const offset = Math.abs(lateral)-(this.stage ? descentWidth(distance) : this.track.width)/2
    const shoulder = position.y - (offset<.9 ? offset/15 : .06+.2*(offset-.9))
    const w = this.stage ? snow ? .078 : .129 : .104
    this.strips.push(width,w/2,Math.max(ground,shoulder)-base,Math.sin(distance*1.74+lateral))
    this.colours.push(lateral>0 ? 0xe0fcff : this.stage ? 0xff7021 : 0xff591a)
    // World +Y keeps poles plumb. Local +Z looks back up the road.
    this.matrices.push(right.x*width,0,right.z*width,0, 0,top-base,0,0,
      -right.z*depth,0,right.x*depth,0, x,base,z,1)
  }

  finish(group:T.Group) {
    if (!this.colours.length) return
    const geometry = shell()
    geometry.setAttribute('marker',new T.InstancedBufferAttribute(new Float32Array(this.strips),4))
    const mesh = new T.InstancedMesh(geometry,finishMaterial(this.stage,this.light),this.colours.length)
    mesh.name = 'Road markers'
    mesh.instanceMatrix.array.set(this.matrices)
    const colour = new T.Color()
    this.colours.forEach((hex,i)=>mesh.setColorAt(i,colour.setHex(hex)))
    group.add(mesh)
    // A car that runs into one takes it along (gives-way.ts).
    const height = this.stage ? 1.1 : 1.2, none = new T.Matrix4().makeScale(0,0,0)
    standing(mesh,{
      kinds:{'marker post':{geometry:loosePost(this.stage,height),material:new T.MeshStandardMaterial({vertexColors:true,roughness:.5,metalness:.12}),room:32}},
      list:this.colours.map((_,i):Standing => {
        const at = new T.Matrix4().fromArray(this.matrices,i*16), foot = new T.Vector3().setFromMatrixPosition(at)
        const tall = at.elements[5], stood = new T.Matrix4().extractRotation(at).scale(new T.Vector3(1,tall/height,1)).setPosition(foot.x,foot.y+tall/2,foot.z)
        return {x:foot.x,y:foot.y+.12,z:foot.z,reach:.10,part:'marker post',parts:[stood],cause:'fence',weight:.42,
          stand:up => { mesh.setMatrixAt(i,up ? at : none); mesh.instanceMatrix.needsUpdate = true }}
      }),
    })
  }
}
