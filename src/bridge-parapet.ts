import { MeshStandardMaterial, type Texture } from 'three'
import { bridge, descentWidth } from './descent'
import type { Batch, Frame } from './road'
import { terrainFor } from './terrain-height'
import type { Track } from './types'

/** The low walls of the bridge as a car meets them: metres from the middle of the lane to the inner face, how thick, and how high over the deck. */
export const parapet = { inner: descentWidth(bridge)/2+.035, thick: .27, high: .55 }

type Fittings = { steel: Batch, lenses: Batch }

// Shear the printed strips vertically to keep both ends flush with
// the black face. A rotated box would stick out into the air.
function marker({ steel, lenses }: Fittings, row: Frame, x: number, side: number) {
  steel.add(row,[x,.66,0],[.31,1.34,.35],0x1c2731)
  steel.add(row,[x,.195,0],[.324,.10,.385],0x59616a)
  steel.add(row,[x,1.348,0],[.33,.043,.374],0xa9b5ba)
  steel.add(row,[x,1.23,.175],[.287,.154,.028],0x596775)
  lenses.add(row,[x,1.23,.194],[.255,.099,.015],0xe0fcff)
  for (const y of [.445,.705,.965]) {
    lenses.add(row,[x,y,.179],[.295,.119,.012],0xffb628)
    lenses.matrices[lenses.matrices.length-1].elements[1] = side*.195
  }
}

function stageFrame(track: Track, d: number): Frame {
  const { position, right, curvature } = track.at(d)
  return {
    yaw: Math.atan2(-right.z,right.x), curvature,
    point(x,y,z=0) {
      return position.clone().set(position.x + right.x*x - right.z*z,
        position.y+y,position.z + right.z*x + right.x*z)
    },
  }
}

// Keep the existing deck over Áin. Low concrete walls and four yellow
// corner posts follow the drive footage. Profiles and finishes are estimated.
export function stageBridge(track: Track, {steel,lenses}: Fittings) {
  const terrain = terrainFor(track)
  const deck = stageFrame(track,bridge)
  const edge = descentWidth(bridge)/2
  steel.add(deck,[0,-.19,0],[2*edge+.42,.33,8],0x777977)
  for (const side of [-1,1]) {
    const x = side*(edge+.17)
    // The old stringer sits behind a recessed drip edge.
    steel.add(deck,[x-side*.205,-.52,0],[.30,.64,8],0x6a655b)
    steel.add(deck,[x-side*.205,-.802,0],[.36,.10,8.01],0x504f49)
    steel.add(deck,[x,-.195,0],[.34,.174,8.02],0x777366)
    steel.add(deck,[x+side*.14,-.077,0],[.036,.07,8],0x47443c)

    // Narrow offsets along the casting give the crest a light edge
    // and the wet foot a deeper tone. The inside stays clear of the lane.
    steel.add(deck,[x,.206,0],[.27,.532,8],0x736d63)
    steel.add(deck,[x,.008,0],[.312,.141,8.01],0x625b50)
    steel.add(deck,[x,.451,0],[.291,.043,8.01],0x574e44)
    steel.add(deck,[x,.501,0],[.32,.075,8.026],0x908679)
    steel.add(deck,[x,.544,0],[.282,.022,8.011],0x998f81)
    for (const z of [-2,0,2]) {
      steel.add(deck,[x,.225,z],[.278,.429,.019],0x504b44)
      steel.add(deck,[x,.502,z],[.327,.079,.017],0x7b7264)
    }
    for (const z of [-3.88,3.88]) {
      steel.add(deck,[x,.248,z],[.28,.376,.14],0x696258)
      steel.add(deck,[x,.494,z],[.326,.071,.16],0x837b6a)
      steel.add(deck,[x,.564,z],[.154,.026,.165],0x464239)
      steel.add(deck,[x,.6,z],[.103,.069,.093],0x453b30)
      steel.add(deck,[x,.877,z],[.087,.507,.063],0xffb313)
      steel.add(deck,[x,1.132,z],[.089,.021,.068],0xe59d16)
      lenses.add(deck,[x,1.043,z],[.09,.092,.069],0xfff2bf)
      lenses.add(deck,[x,.956,z],[.09,.048,.069],0xff6919)
    }
    const end = stageFrame(track,bridge+side*4.47)
    const p = end.point(0,0)
    let depth = 2
    for (const dx of [-2.005,2.005]) for (const dz of [-.49,.49]) {
      const corner = end.point(dx,0,dz)
      depth = Math.max(depth,p.y-terrain.height(corner.x,corner.z)+.4)
    }
    steel.add(end,[0,-.05-depth/2,0],[4.01,depth,.98],0x747672)
    steel.add(end,[0,-.212,0],[4.09,.301,1.05],0x888980)
  }
}

function railPost(steel: Batch, row: Frame, x: number) {
  steel.add(row,[x,.526,0],[.121,.813,.132],0x6e7c85)
  steel.add(row,[x,.195,0],[.248,.104,.275],0x3b464d)
  steel.add(row,[x,.929,0],[.169,.137,.23],0x95a3ac)
}

export function bridgeSection(track: Track, kit: Fittings, row: Frame, next: Frame,
                              x: number, side: number, atStart: boolean, atEnd: boolean) {
  const { steel } = kit
  const sx = x + side*.09
  if (atStart && atEnd) {
    // The continuous race barrier runs in front of the parapet. Fit
    // each section independently to the grade at both posts.
    steel.beam(row.point(sx,-.285),next.point(sx,-.285),.48,.85,0x83847f)
    steel.beam(row.point(sx,.08),next.point(sx,.08),.515,.135,0xb1b0a5)
    steel.beam(row.point(sx,-.606),next.point(sx,-.606),.51,.151,0x565954)
    steel.beam(row.point(sx,.919),next.point(sx,.919),.132,.117,0x63717c)
    steel.beam(row.point(sx,.989),next.point(sx,.989),.157,.044,0xc3cbcd)
    railPost(steel,row,sx)
  } else if (atStart || atEnd) {
    const end = atStart ? row : next
    const terrain = terrainFor(track)
    let depth = 1.3
    // At an oblique crossing the outer corner drops much farther than
    // the pier centre. Seat the entire foot in the rendered bank.
    for (const dx of [-.37,.49]) for (const dz of [-.83,.83]) {
      const q = end.point(sx+side*dx,.16,dz)
      depth = Math.max(depth,q.y-terrain.height(q.x,q.z)+.5)
    }
    steel.add(end,[sx,.16-depth/2,0],[.70,depth,1.5],0x717574)
    if (depth > 1.5) steel.add(end,[sx+side*.06,.16-depth+.39,0],[.86,.82,1.66],0x555953)
    steel.add(end,[sx+side*.025,-.40,0],[.79,.186,1.57],0x454b4a)
    steel.add(end,[sx+side*.04,-.067,0],[.81,.476,1.65],0x9b9c93)
    if (atStart) railPost(steel,end,sx)
    // Place the striped face beside the top rail, clear of its end.
    marker(kit,end,sx+side*.247,side)
  }
}

// Reuse the road's aggregate at the scale of concrete pores. Work in metres
// across each casting so the long faces get the same grain as the end blocks.
export function bridgeFinish(grit: Texture, wet: boolean) {
  const material = new MeshStandardMaterial({ roughness: wet ? .51 : .75, metalness: .11 })
  material.onBeforeCompile = shader => {
    shader.uniforms.aggregate = { value: grit }
    shader.uniforms.dampness = { value: Number(wet) }
    shader.vertexShader = 'varying vec4 form;\n' + shader.vertexShader.replace('#include <begin_vertex>', /* glsl */`
      #include <begin_vertex>
      vec3 sizeM = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vec3 centreM = instanceMatrix[3].xyz;
      vec3 p = position * sizeM;
      vec2 panel = abs(normal.x) > .5 ? p.zy : (abs(normal.z) > .5 ? p.xy : p.zx);
      panel += vec2(centreM.x*.57+centreM.z*.83,centreM.y);
      form = vec4(panel, position.y+.5, step(.238,sizeM.x) * step(.12,sizeM.z));
    `)
    shader.fragmentShader = /* glsl */`
      uniform sampler2D aggregate;
      uniform float dampness;
      varying vec4 form;
    ` + shader.fragmentShader.replace('#include <color_fragment>', /* glsl */`
      #include <color_fragment>
      vec4 grit = texture2D(aggregate, form.xy*1.6);
      vec4 castStone = texture2D(aggregate, form.xy*.42);
      float stain = texture2D(aggregate, form.xy*vec2(1.9,.12)).a;
      float runoff = smoothstep(.36,.87,stain) * (.3+.7*form.z);
      float foot = (1.-smoothstep(.04,.47,form.z+.15*(castStone.a-.5)));
      float lightEdge = smoothstep(.89,.97,form.z) * (.82+.47*grit.b);
      float tooth = .53*(grit.b-.5) + .29*(castStone.b-.5) + .16*(grit.r-.5);
      vec3 pigment = vec3(.91 + tooth - .24*foot + .064*lightEdge + .18*(castStone.a-.5));
      pigment -= (.78+.34*dampness)*runoff*vec3(.21,.27,.31);
      float concrete = form.w * smoothstep(.02,.18,diffuseColor.g);
      diffuseColor.rgb *= mix(vec3(1.+.22*tooth),pigment,concrete);
      diffuseColor.rgb *= 1.-dampness*(.07+.21*foot)*concrete;
    `)
  }
  return material
}
