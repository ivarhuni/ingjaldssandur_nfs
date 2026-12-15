// The pass is broken stone around the orange shelter, grading into a
// shallow olive cover in the lee. Fractures at three sizes stay in
// metre space. Keep the buried shoulder and the last snow tongues clear.
export const passScree = /* glsl */`
    #if defined(DESCENT) && !defined(WINTER)
    {
      float openStone = smoothstep(258.,365.,altitude) * (1. - snow)
                      * smoothstep(-.55,.47,coverage.y) * smoothstep(3.,6.,coverage.z);
      // The projection runs across the pass. A second rotation breaks
      // up the fine print at the road as discrete stones become visible.
      vec2 across = mat2(.858,-.514,.514,.858) * base + vec2(.29,.17) * altitude;
      vec2 rubbleUV = (across + .91 * mottle.rg + .104 * rubble.gr) / vec2(32.,23.);
      vec2 chipUV = (mat2(.57,-.822,.822,.57) * across + .17 * rubble.rg) / vec2(9.7,8.2);
      vec2 fanX = dFdx(rubbleUV), fanY = dFdy(rubbleUV);
      vec2 chipX = dFdx(chipUV), chipY = dFdy(chipUV);
      if (openStone > 0.) {
        // Deep shadow under the exposed split. Closer to the road
        // the same shelf becomes a chain of detached, lit edges.
        float split = smoothstep(.083,.41,-spall - .14*recess + .17*(joint.r-.5));
        float edge = smoothstep(.038,.34,spall + .13*(joint.r-.5));
        float crown = smoothstep(.017,.21,1. - faceNormal.y + .32*shoulder);
        float cut = (.92 * edge - .86 * split) * (.41 + .56 * crown);
        vec3 colour = col * (1. + .436 * cut);
        colour += vec3(.049,.054,.061) * edge * crown;
        float apron = (1. - smoothstep(132.,522.,range)) * smoothstep(.68,.96,n.y);
        if (apron > 0.) {
          vec4 blocks = textureGrad(brokenRock,rubbleUV,fanX,fanY) - vec4(.5,.5,.583,.5);
          vec2 key = vec2(dot(moon.xz,vec2(.858,.514)),dot(moon.xz,vec2(-.514,.858)));
          float plane = dot(blocks.rg,key);
          float splitRock = .94 * blocks.a + .71 * blocks.b + .74 * plane;
          float fragments = smoothstep(.063,.41,blocks.a - .37 * plane);
          float grit = 0.;
          if (range < 117.) {
            vec4 chips = textureGrad(brokenRock,chipUV,chipX,chipY) - vec4(.5,.5,.583,.5);
            vec2 crossKey = mat2(.57,-.822,.822,.57) * key;
            grit = (.94 * chips.a + .74 * chips.b + .84 * dot(chips.rg,crossKey))
                 * (1. - smoothstep(31.,117.,range));
          }
          float cover = smoothstep(.13,.66,.39 + .63 * (rubble.g - .43) - .23 * lichen + .32 * spall);
          float fleck = clamp(splitRock + grit,-.71,.84);
          vec3 basalt = mix(colour,packedStone * vec3(.753,.794,.762),.178 + .228 * cover);
          #ifdef SUNSET
            // Sun-warmed fracture faces against the cold shadow. Keep the
            // shoulder earth coloured through the last cobalt sky light.
            float hue = smoothstep(.076,.39,.38 * blocks.b - .37 * plane + .24 * lichen + .19 * grit);
            basalt *= mix(vec3(.96,1.037,.985),vec3(1.081,1.024,.936),hue);
          #endif
          basalt *= 1. + fleck * (.361 + .347 * cover);
          basalt += vec3(.058,.052,.039) * fragments * (.32 + .68 * sun);
          colour = mix(colour,basalt,apron);
        }
        col = mix(col,colour,openStone);
      }
    }
    #endif
`
