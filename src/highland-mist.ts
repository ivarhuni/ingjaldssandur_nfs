// Reuse the cloud deck and the survey shadow in both materials. Mountain
// streams are separate meshes. Leaving them out draws a dark line across
// the mist even when the stream is less than one pixel wide.
export const highlandMist = /* glsl */`
  #ifdef CLOUD_LIGHT
    uniform vec2 mistOrigin;
  #endif
  void lowCloud(inout vec3 col, vec3 viewRay, float range, float altitude, float clearance) {
    #if defined(CLOUD_LIGHT) && defined(VALLEY_LIGHT) && (defined(DAY) || defined(SUNSET))
      // At the head of the valley, drift shreds of low cloud in front
      // of the rock. Each layer stays at its own depth as we round the
      // bend. A broad, smooth footprint keeps the mist from sparkling.
      float pathMask = smoothstep(260.,890.,range) * smoothstep(14.,86.,altitude)
                     * clearance * (1. - smoothstep(2950.,4700.,range));
      if (pathMask > 0.) {
        vec2 windward = vec2(6.4,2.7) * cloudTime;
        float sunMass = 0., fogMass = 0.;
        for (int layer = 0; layer < 2; layer++) {
          float outer = float(layer);
          float reach = 508. + 718. * outer;
          vec3 sampleAir = cameraPosition + reach * viewRay;
          vec2 site = sampleAir.xz + mistOrigin + windward;
          vec2 roll = textureLod(noiseMap,(site + sampleAir.y * .82) * .00087,2.).rg;
          vec2 fleece = textureLod(noiseMap,(site + 148. * roll + vec2(.16,1.)*sampleAir.y)
                                     * vec2(.0041,.0019),2.).rg;
          float band = sampleAir.y - 82. - 84. * outer
                     - 136. * (roll.x-.5) - 49. * (fleece.y-.44);
          float weight = (1. - smoothstep(4.,49. + outer*38.,abs(band)))
                       * smoothstep(.31,.616,.47*roll.y + .53*fleece.x)
                       * smoothstep(reach*.61,reach*1.34,range);
          // Reuse the 40 m survey and cloud projection. Feather a
          // shadow crossing to avoid drawing a hard contour in the air.
          if (weight > 0.) sunMass += weight * valleyTransmission(sampleAir,36. + 44. * outer);
          fogMass += weight;
        }
        float backlit = max(0.,dot(viewRay,moon));
        float toward = backlit * backlit;
        // Shadow from the wall cools the air as well as the grass.
        // The lower sun catches translucent wisps against dark slopes.
        vec3 fogTint = vec3(.452,.566,.72);
        #ifdef SUNSET
          vec3 sunTint = vec3(1.,.678,.366);
          float strength = .414 + .33 * toward;
        #else
          vec3 sunTint = vec3(.944,.944,.905);
          float strength = .422 + .153 * toward;
          #ifndef WINTER
            // Keep the near summer grass in clear air. Wisps against
            // the far wall still catch the full light of the sky.
            strength *= .21 + .79 * smoothstep(1630.,3400.,range);
          #endif
        #endif
        float thin = 1. / (1. + .52 * fogMass);
        col += pathMask * strength * thin * ((fogTint-col)*fogMass + (sunTint-fogTint)*sunMass);
      }
    #endif
  }
`
