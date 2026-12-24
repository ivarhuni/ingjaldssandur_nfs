import * as T from 'three'

const section = 'varying vec2 vTreadSection;\n'
const suffix = '-tread-dust-1'

// The uneven edge turns with the actual wheel. Fade the clods into a band
// when rotation or distance hides them. The bike has a single contact line
// and no shutter uniform, so its filtered tread supplies all the variation.
function pickup(broad: boolean, bike: boolean) {
  return /* glsl */ `
      if (treadPickup > 0.) {
        float r = vTreadSection.y;
        float mottling = 0.;
        ${bike ? '' : `
        float visible = (1. - smoothstep(1.5,10.,wheelSpin)) *
                        (1. - smoothstep(.04,.17,length(fwidth(vRubber))));
        vec2 swirl = vec2(dot(vRubber,vec2(14.,11.)),dot(vRubber,vec2(-21.,16.)));
        mottling = visible * (.19*sin(swirl.x + 34.*r) + .14*sin(swirl.y - 52.*r));`}

        // Leave the tips burnished. Pack the valleys and hang a broken
        // tide line on the outer casing without painting over the stamp.
        float wall = smoothstep(${broad ? '.606,.805' : '.778,.947'},r + .14*mottling);
        float shoulderDirt = wall * shoulder * (.34 + mottling);
        float gap = ${broad ? '(1. - smoothstep(.855,.965,r)) * (1. - smoothstep(4.,37.,wheelSpin))' : '0.'};
        float trapped = running * (.065 + .48*recess + .18*gap);
        float fill = max(shoulderDirt,trapped) + .13 * min(shoulderDirt,trapped);
        float dirt = min(.78, fill * treadPickup * (1.8 - .8*treadPickup));
        diffuseColor.rgb = mix(diffuseColor.rgb,treadEarth.rgb,dirt);
        roughnessFactor = mix(roughnessFactor,treadEarth.a,dirt);
      }
  `
}

// The axle coordinate and radius stay fixed under rotation. Read recesses
// from the already filtered rubber so dust follows the same exposure as the
// grooves, including the staggered rows on broad agricultural tyres.
function deposit(broad: boolean, powder: boolean, fresh: string) {
  return /* glsl */ `
    #include <roughnessmap_fragment>
    if (treadDust > 0.${fresh ? ' || treadPickup > 0.' : ''}) {
      float shoulder = smoothstep(.52,.91,abs(vTreadSection.x));
      float running = smoothstep(${broad ? '.747,.845' : '.894,.967'},vTreadSection.y);
      float recess = 1. - smoothstep(${broad ? '.008,.042' : '.004,.020'},diffuseColor.g);
      float layer = running * (${powder ? '.052 + .29*shoulder + .658*recess' : '.33 + .29*shoulder + .38*recess'});
      ${broad ? '' : `// A road tyre rolls through what it throws up: the wall goes as grey as the road, most of all towards the shoulder.
      float wall_ = smoothstep(.66,.98,vTreadSection.y) * (1. - running);
      layer = ${powder ? 'layer + .10 * wall_' : '3.0 * layer + 2.1 * wall_ * (.72 + .28 * sin(vTreadSection.y * 71.))'};`}
      diffuseColor.rgb += treadPigment * min(treadDust,1.) * layer;
      ${fresh}
    }
  `
}

export function applyTreadDust(root: T.Group, amount: T.Uniform<number>, wet: boolean, snow=false, verge?: T.Vector2): void {
  // The road scours snow off the raised rubber while the deep grooves hold it.
  const powder = snow && !wet
  const pigment = powder ? new T.Color(.235,.30,.38)
    : wet ? new T.Color(.009,.006,.004) : new T.Color(.040,.033,.024)
  const earth = verge && (powder ? new T.Vector4(.46,.565,.656,.94)
    : wet ? new T.Vector4(.079,.046,.026,.31) : new T.Vector4(.234,.15,.074,.9))
  root.traverse(node => {
    if (!(node instanceof T.Mesh) || node.name !== 'Tire') return
    const mat = node.material
    if (!(mat instanceof T.MeshStandardMaterial)) return
    const key = mat.customProgramCacheKey()
    if (!key.startsWith('rolling-tire') || key.includes(suffix)) return
    const compile = mat.onBeforeCompile
    // makeWheel mirrors the entire wheel about its local axle. Its sign
    // survives steering, suspension travel and an overturned parent car.
    const bike = key.startsWith('rolling-tire-bike')
    const left = (node.parent?.scale.x ?? 1) < 0
    mat.customProgramCacheKey = () => key + suffix + (powder ? '-powder' : '') + (verge ? '-verge' : '')
    mat.onBeforeCompile = (shader, renderer) => {
      compile.call(mat, shader, renderer)
      // Some Masseys use narrow road tyres at the front. Identify each wheel
      // by its actual rolling shader, independently of the vehicle body.
      const broad = !!shader.uniforms.treadPhase
      shader.uniforms.treadDust = amount
      shader.uniforms.treadPigment = { value: broad ? pigment : pigment.clone().multiplyScalar(.57) }
      if (verge) {
        shader.uniforms.treadPickup = { get value() {
          return bike ? Math.max(verge.x,verge.y) : left ? verge.x : verge.y
        } }
        shader.uniforms.treadEarth = { value: earth }
      }
      const varyings = section + (verge && !bike ? 'varying vec2 vRubber;\n' : '')
      shader.vertexShader = varyings + shader.vertexShader.replace('#include <project_vertex>', `
        vTreadSection = vec2(position.x,length(position.yz));
        ${verge && !bike ? 'vRubber = position.yz;' : ''}
        #include <project_vertex>
      `)
      shader.fragmentShader = varyings + 'uniform float treadDust;\nuniform vec3 treadPigment;\n' +
        (verge ? 'uniform float treadPickup;\nuniform vec4 treadEarth;\n' : '') +
        shader.fragmentShader.replace('#include <roughnessmap_fragment>', deposit(broad,powder,verge ? pickup(broad,bike) : ''))
    }
    mat.needsUpdate = true
  })
}
