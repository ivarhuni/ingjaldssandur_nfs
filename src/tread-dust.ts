import * as T from 'three'

const section = 'varying vec2 vTreadSection;\n'
const suffix = '-tread-dust-1'

// The axle coordinate and radius stay fixed under rotation. Read recesses
// from the already filtered rubber so dust follows the same exposure as the
// grooves, including the staggered rows on broad agricultural tyres.
function deposit(broad: boolean, powder: boolean) {
  return /* glsl */ `
    #include <roughnessmap_fragment>
    if (treadDust > 0.) {
      float shoulder = smoothstep(.52,.91,abs(vTreadSection.x));
      float running = smoothstep(${broad ? '.747,.845' : '.894,.967'},vTreadSection.y);
      float recess = 1. - smoothstep(${broad ? '.008,.042' : '.004,.020'},diffuseColor.g);
      float layer = running * (${powder ? '.052 + .29*shoulder + .658*recess' : '.33 + .29*shoulder + .38*recess'});
      diffuseColor.rgb += treadPigment * min(treadDust,1.) * layer;
    }
  `
}

export function applyTreadDust(root: T.Group, amount: T.Uniform<number>, wet: boolean, snow=false): void {
  // The road scours snow off the raised rubber while the deep grooves hold it.
  const powder = snow && !wet
  const pigment = powder ? new T.Color(.235,.30,.38)
    : wet ? new T.Color(.009,.006,.004) : new T.Color(.040,.030,.019)
  root.traverse(node => {
    if (!(node instanceof T.Mesh) || node.name !== 'Tire') return
    const mat = node.material
    if (!(mat instanceof T.MeshStandardMaterial)) return
    const key = mat.customProgramCacheKey()
    if (!key.startsWith('rolling-tire') || key.includes(suffix)) return
    const compile = mat.onBeforeCompile
    mat.customProgramCacheKey = () => key + suffix + (powder ? '-powder' : '')
    mat.onBeforeCompile = (shader, renderer) => {
      compile.call(mat, shader, renderer)
      // Some Masseys use narrow road tyres at the front. Identify each wheel
      // by its actual rolling shader, independently of the vehicle body.
      const broad = !!shader.uniforms.treadPhase
      shader.uniforms.treadDust = amount
      shader.uniforms.treadPigment = { value: broad ? pigment : pigment.clone().multiplyScalar(.57) }
      shader.vertexShader = section + shader.vertexShader.replace('#include <project_vertex>', `
        vTreadSection = vec2(position.x,length(position.yz));
        #include <project_vertex>
      `)
      shader.fragmentShader = section + 'uniform float treadDust;\nuniform vec3 treadPigment;\n' +
        shader.fragmentShader.replace('#include <roughnessmap_fragment>', deposit(broad,powder))
    }
    mat.needsUpdate = true
  })
}
