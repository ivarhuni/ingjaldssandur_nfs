import * as T from 'three'
import type { Frame } from './farm-kit'

// Bend the tube along a circular arc. Varying curvature raises the tail in a
// gust without stretching the bands. Two shorter waves travel towards the exit.
// The shadow caster uses the same curve and the same clock as the visible cloth.
const fabric = /* glsl */ `
  uniform float airTime;
  vec3 windsockPosition(out vec3 fabricNormal) {
    float u = uv.y;
    float t = airTime;
    float wind = dot(modelMatrix[3].xz, vec2(.52,.22)) + 3.45*t;
    float bend = .69 - .275*sin(1.23*t + .61) - .118*sin(wind);
    float a = bend*u;
    vec3 along = vec3(cos(a), -sin(a), 0.);
    vec3 rise = vec3(sin(a), cos(a), 0.);
    vec3 centre = vec3(-along.y, along.x-1., 0.) * (4.1/bend);
    vec2 phase = vec2(7.8,9.2)*t - vec2(9.5,11.3)*u;
    vec2 flutter = vec2(.083,.071)*sin(phase);
    flutter.y += .34*sin(1.64*t - 1.31*u);
    vec2 rate = 2.*u*flutter - u*u*vec2(.083*9.5,.071*11.3)*cos(phase);
    rate.y -= u*u*.34*1.31*cos(1.64*t - 1.31*u);
    centre += u*u * (rise*flutter.x + vec3(0., 0., flutter.y));

    // Turn each fabric ring perpendicular to the instantaneous airflow.
    vec3 axis = normalize(along*(4.1 + bend*u*u*flutter.x) + rise*rate.x + vec3(0.,0.,rate.y));
    vec3 side = normalize(cross(axis,rise));
    vec3 up = cross(side,axis);
    vec2 dir = normalize(position.yz);
    float angle = 6.2831853*uv.x;
    float pleat = angle*5. + u*3.2 + .74*sin(phase.x);
    float crease = angle*3. - 4.3*u - .86*sin(phase.y);
    float loose = smoothstep(0.,.23,u)*(.43+.57*u);
    float flatten = u*u*(.15 + .11*cos(phase.y));
    float fold = loose*(.072*sin(pleat) + .046*sin(crease));
    vec2 scale = vec2(1.-flatten, 1.+.69*flatten);
    vec2 radius = position.yz*scale*(1.+fold);
    float slope = loose*(.36*cos(pleat) + .138*cos(crease));
    vec2 normal2 = dir/scale - vec2(-dir.y,dir.x)*slope;
    fabricNormal = normalize(up*normal2.x + side*normal2.y + .079*axis);
    return centre + up*radius.x + side*radius.y;
  }
`

// Temporary equipment for the race on the closed airstrip.
export function windsock(mast: Frame, time: T.Uniform<number>) {
  const steel = 0x97a4a9, orange = 0xff5319, ivory = 0xf2eee0, iron = 0x424f58
  const height = 6.55
  mast.shade(2.5, 2.5)
  mast.box(0x807e72, 0, .035, 0, 1.16, .37, 1.16)
  mast.box(iron, 0, .24, 0, .72, .056, .72)
  for (const x of [-.28,.28]) for (const z of [-.28,.28]) {
    mast.shape('drum', steel, x, .29, z, .085, .08, .085)
  }
  mast.shape('drum', steel, 0, .46, 0, .38, .42, .38)
  mast.shape('drum', ivory, 0, height / 2, 0, .156, height, .156)
  for (let i = 0; i < 4; ++i) mast.shape('drum', orange, 0, 1.07 + i * 1.5, 0, .166, .75, .166)
  mast.shape('drum', iron, 0, 4.4, 0, .23, .15, .23)
  for (let i = 0; i < 3; ++i) {
    const anchor = mast.at(0, 0, 0, i * 2 * Math.PI / 3).ground(3, 0)
    anchor.shade(1, 1, .43)
    anchor.box(0xa8a798, 0, -.01, 0, .53, .43, .48)
    anchor.box(orange, 0, .25, 0, .18, .096, .23)
    const foot = anchor.point(0, .26, 0), top = mast.point(0, 4.4, 0)
    mast.kit.world.beam(steel, foot.toArray(), top.toArray(), .027)
    mast.kit.world.beam(iron, foot.clone().lerp(top, .02).toArray(), foot.clone().lerp(top, .094).toArray(), .066)
  }
  const pivot = mast.at(0, height, 0)
  pivot.shape('drum', steel, 0, 0, 0, .26, .38, .26)
  for (const sign of [-1, 1]) {
    pivot.shape('drum', iron, 0, sign * .2, 0, .29, .062, .29)
    pivot.beam(steel, [0, sign * .14, 0], [.66, sign * .52, 0], .044)
    pivot.beam(steel, [0, 0, 0], [.66, 0, sign * .52], .033)
  }
  pivot.at(.66, 0, 0, Math.PI / 2).shape('ring', orange, 0, 0, 0, 1.04, 1.04, .49)

  const geometry = new T.CylinderGeometry(.195, .52, 4.1, 20, 24, true)
    .rotateZ(-Math.PI / 2).translate(2.05, 0, 0)
  geometry.boundingSphere = new T.Sphere(new T.Vector3(2, -.7, 0), 2.62)
  const material = new T.MeshLambertMaterial({color: orange, side: T.DoubleSide})
  material.onBeforeCompile = shader => {
    shader.uniforms.airTime = time
    shader.uniforms.ivory = {value: new T.Color(ivory)}
    shader.vertexShader = fabric + 'varying vec2 sleeve;\n' + shader.vertexShader
      .replace('#include <beginnormal_vertex>', /* glsl */ `
        vec3 objectNormal;
        vec3 clothPosition = windsockPosition(objectNormal);
        sleeve = uv;
      `).replace('#include <begin_vertex>', 'vec3 transformed = clothPosition;')
    shader.fragmentShader = 'uniform vec3 ivory; varying vec2 sleeve;\n' + shader.fragmentShader
      .replace('#include <color_fragment>', /* glsl */ `
        // Five signal bands. Soften the joins when they shrink below a pixel.
        float seam = .5 - abs(mod(sleeve.y*5. + .5,2.) - 1.);
        float pixel = max(.001, 2.5*fwidth(sleeve.y));
        float band = smoothstep(-pixel,pixel,seam);
        float binding = 1.-smoothstep(.027-pixel,.027+pixel,abs(seam));
        float hem = 1.-smoothstep(.065-pixel,.065+pixel,5.*min(sleeve.y,1.-sleeve.y));
        float join = abs(fract(2.*sleeve.x+.59)-.5);
        float width = max(.001,fwidth(sleeve.x));
        float piping = (1.-smoothstep(.013-width,.013+width,join))*(1.-smoothstep(.008,.04,width));
        float seams = (.24*binding+.27*hem)*(1.-smoothstep(.06,.31,pixel)) + .19*piping;
        diffuseColor.rgb = mix(ivory,diffuseColor.rgb,band)*(1.-seams);
        if (!gl_FrontFacing) diffuseColor.rgb *= .59;
        totalEmissiveRadiance += diffuseColor.rgb * .32;
      `)
  }
  const cloth = new T.Mesh(geometry, material)
  const shadow = new T.MeshDepthMaterial({depthPacking: T.RGBADepthPacking, side: T.DoubleSide})
  shadow.onBeforeCompile = shader => {
    shader.uniforms.airTime = time
    shader.vertexShader = fabric + shader.vertexShader.replace('#include <begin_vertex>',
      'vec3 unusedNormal; vec3 transformed = windsockPosition(unusedNormal);')
  }
  cloth.customDepthMaterial = shadow
  material.addEventListener('dispose', () => shadow.dispose())
  cloth.name = 'Runway · windsock'
  cloth.position.copy(pivot.point(.66, 0, 0))
  cloth.rotation.y = mast.yaw
  return cloth
}
