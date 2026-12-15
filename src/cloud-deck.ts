import { Vector3, Vector4, type DataTexture, type IUniform } from 'three'

export type CloudDeck = {
  tile: DataTexture
  time: IUniform<number>
  coverBias: IUniform<number>
  sunset: boolean
}

// The sky and the light reaching the ground share one drifting bank. The
// small turbulent edges visible against the sky dissolve in its penumbra.
export const bankCoordinates = /* glsl */`
  uniform float coverBias;
  vec2 bankWind(float age) {
    return vec2(.00174,.00018)*age;
  }
  vec2 bankPosition(sampler2D field,float az,float h,vec2 wind) {
    vec2 current=vec2(az,h*.22)+wind*.56;
    #ifdef CLOUD_LIGHT
      // Adjacent receivers must see exactly the same flow, even where
      // the wall faces the eye and the ground is seen at a grazing angle.
      vec4 flow=textureLod(field,current,2.);
    #else
      vec4 flow=texture2D(field,current);
    #endif
    return vec2(az*2.,h*.53)+wind+vec2(.064,.43)+.067*(flow.ga-.5);
  }
`

// The visible bank lives on a cylinder centred on the viewer. Lay its
// tangent plane 2 km up the key ray from the starting grid (an art choice).
// Both rows are perpendicular to the light. A gap therefore lights the
// same patch up a wall or down on the road, regardless of the camera.
export function cloudProjection(deck: CloudDeck, sun: Vector3, start: Vector3) {
  const distance = 2000
  const across = new Vector3(-sun.z, 0, sun.x)
  const up = new Vector3(0, 1, 0).addScaledVector(sun, -sun.y)
  const row = (axis: Vector3, centre: number) =>
    ({ value: new Vector4(axis.x, axis.y, axis.z, centre - start.dot(axis)) })
  const azimuth = Math.atan2(sun.x, -sun.z) / (2 * Math.PI)
  across.multiplyScalar(1 / (2 * Math.PI * distance * across.lengthSq()))
  up.multiplyScalar(1 / distance)
  return {
    cloudTile: { value: deck.tile },
    cloudTime: deck.time,
    cloudAzimuth: row(across, azimuth),
    cloudHeight: row(up, sun.y),
    coverBias: deck.coverBias,
    cloudStrength: { value: deck.sunset ? .49 : .70 },
  }
}

export const cloudLightGLSL = /* glsl */`
  #ifdef CLOUD_LIGHT
    ${bankCoordinates}
    uniform sampler2D cloudTile;
    uniform float cloudTime, cloudStrength;
    uniform vec4 cloudAzimuth, cloudHeight;
    float cloudSun(vec3 position) {
      vec4 p = vec4(position,1.);
      vec2 uv = bankPosition(cloudTile, dot(p,cloudAzimuth), dot(p,cloudHeight), bankWind(cloudTime));
      // A fixed footprint integrates the finer crowns over tens of metres.
      // Keep this independent of pixel size so both sides of a seam agree.
      vec3 bank = textureLod(cloudTile,uv,2.).rga;
      float mass = dot(bank,vec3(.30,.54,.16));
      float cover = smoothstep(.476,.636,mass + coverBias);
      return 1. - cloudStrength * cover;
    }
  #endif
`
