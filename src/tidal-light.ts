// The two materials share their original noise, clock and surface geometry.
// Only High compiles the extra slopes, light transport and bed shading.
export const tidalLight=/* glsl */`
      uniform sampler2D tidalFloor;
      uniform sampler2D tidalWaves;
      // The floor on the footprint keeps the smallest moving crests
      // filtered even from a stationary camera right at the waterline.
      vec4 waveTrain(vec2 p, float span, float pixel) {
        float lod = log2(max(.036,pixel)*256./span);
        return textureLod(tidalWaves,p/span,max(0.,lod)) - 128./255.;
      }
      vec2 currentSlope(vec2 q, vec2 bend, float pixel, float t) {
        vec4 roll = waveTrain(q + vec2(.052,1.41)*t + .64*bend,14.6,pixel);
        return roll.rg * vec2(.17,.32) * (1.+.86*roll.b);
      }

      // Project a refracted ray into a local shallow bed. Pebbles stay in
      // place when the current changes. Two drifting lens fields concentrate
      // the key light along their intersections, not in the troughs.
      vec3 refractedBed(vec3 eye, vec3 normal, float depth, vec3 sand, vec3 water,
                    vec3 sun, float pixel, float t, float gravel) {
        vec3 rayBed = refract(eye,normal,.75);
        vec2 ground = point.xz + depth*rayBed.xz/max(.55,-rayBed.y);
        float lod = max(.0,log2(max(.01,pixel)*104.));
        vec4 stone = textureLod(tidalFloor,ground*vec2(.47,.58),lod);
        vec3 pebble = mix(sand*vec3(.51,.56,.62),sand*1.25,stone.g)*(.61+.67*stone.r);
        vec3 bottom = mix(sand*(.88+.23*stone.r),pebble,gravel);
        vec2 lightUV = ground + normal.xz*(.24+.34*depth);
        vec4 lens = textureLod(tidalFloor,lightUV*.127 + vec2(.017,-.044)*t,max(0.,lod-1.8));
        vec4 caustic = textureLod(tidalFloor,mat2(.087,.063,-.063,.087)*lightUV
                               + vec2(-.023,-.019)*t+.072*lens.ra,max(0.,lod-1.7));
        float focus = lens.b*caustic.a + caustic.b*(.16+.63*lens.a);
        focus *= (1.-smoothstep(.038,.27,pixel))*smoothstep(.03,.45,moon.y);
        vec3 clear = exp(-depth*vec3(2.31,1.58,1.71)/max(.56,-rayBed.y));
        return mix(water,bottom,clear) + sun*vec3(.63,.94,1.)*focus*.55*clear;
      }
`

export const riverLight=/* glsl */`
      #ifdef BAY
        uniform highp sampler3D riverProfile;
        uniform vec2 riverOrigin;
        vec3 valleyMirror(vec3 bounce, vec3 horizon, float roughness) {
          vec3 skyRay = vec3(bounce.x,abs(bounce.y),bounce.z);
          vec3 cloud = sRGBTransferOETF(vec4(textureLod(coastSky,skyRay,.56+1.9*roughness).rgb,1.)).rgb;
          vec2 xz = point.xz + riverOrigin;
          vec3 sampleAt = vec3(.5 + atan(bounce.x,bounce.z)*.15915494 + .5/128.,
                               .5 + xz.y/(75.*81.), .5 + xz.x/(395.*3.));
          vec2 ridge = textureLod(riverProfile,sampleAt,0.).rg;
          float disk = .013 + .035*roughness;
          float wall = 1.-smoothstep(ridge.x-disk,ridge.x+disk,skyRay.y);
          float height = clamp(skyRay.y/max(.04,ridge.x),0.,1.);
          vec3 flank = mix(vec3(.48,.48,.26),vec3(.31,.31,.34),smoothstep(.08,.47,height));
          flank *= .96+.11*sin(46.*height+4.*bounce.x);
          flank = mix(flank*horizon,horizon,.38*ridge.y);
          return mix(cloud,flank,wall);
        }
      #endif
`

export const riverFinish=/* glsl */`
          {
            // Reconstruct the cross-channel tangent from the surveyed flow
            // coordinate. This keeps bank reflections and ripples on the
            // correct side even at the airstrip's winding oxbows.
            vec2 a=dFdx(point.xz), b=dFdy(point.xz);
            vec2 dx = dFdx(coord.x)*vec2(b.y,-b.x) + dFdy(coord.x)*vec2(-a.y,a.x);
            vec2 side = dx*sign(a.x*b.y-a.y*b.x)*inversesqrt(max(1.e-24,dot(dx,dx)));
            vec2 along = vec2(side.y,-side.x);
            float rim = max(channel.z,abs(coord.x)*1.26);
            float shelf = smoothstep(.14,.97,rim + .54*bed.r+.19*bed.g);
            float stream = .6 + .52*turbulence;
            vec2 currentNormal = currentSlope(p,eddy,wavePixel,time)*stream;
            currentNormal += shortSlope*.43 + vec2(.064*bed.a,.59*ripple);
            // A finer shear layer peels away from the banks. Use distance
            // along the channel so the trails round bends with the current.
            vec2 flow = vec2(1.93*downstream.x,.68*downstream.y) + .49*bed.rg;
            vec4 shear = waveTrain(flow,12.7,max(.075,wavePixel*1.31));
            currentNormal += shear.rg*vec2(.126,.086)*(.61+.64*shelf+.76*turbulence);
            vec2 tilt = mat2(side,along)*currentNormal;
            vec3 face = normalize(vec3(tilt.x,1.,tilt.y));
            vec3 view = reflect(ray,face);
            float roughness = smoothstep(.015,.52,wavePixel);
            vec3 mirror = horizon;
            #ifdef BAY
              mirror=valleyMirror(view,horizon,roughness);
            #endif
            float toward = dot(view.xz,side);
            float bankDistance = (1.-sign(toward)*coord.x)*6.5/max(.01,abs(toward));
            float bankHeight = abs(view.y)*bankDistance;
            float wall = 1.-smoothstep(.69,1.87,bankHeight-.4*bed.a-1.6*channel.y);
            vec3 grassy = mix(vec3(.16,.21,.22),vec3(.51,.54,.28),smoothstep(.27,.99,bankHeight));
            mirror = mix(mirror,horizon*grassy,wall);
            float faceOn = max(0.,-dot(ray,face));
            float glass = .056+.84*pow(1.-min(1.,faceOn),3.5);
            vec3 deep = vec3(.034,.171,.192)*(.33+.94*horizon);
            deep += shelf*vec3(.073,.102,.055)*horizon;
            vec3 pool = deep;
            if(wavePixel<.46) {
              float depth = max(.087,mix(1.58,.2,shelf)+.63*bed.g-.49*bed.r);
              vec3 bottom = refractedBed(ray,face,depth,strand*1.53,deep,sparkle,wavePixel,time,1.);
              pool = mix(bottom,pool,smoothstep(.18,.46,wavePixel));
            }
            pool *= 1.04-.18*shelf+1.46*currentNormal.y+.34*shear.b;
            vec3 surface = mix(pool,mirror,glass);
            float alignment = max(0.,dot(view,moon));
            float path = pow(max(0.,dot(normalize(ray.xz),normalize(moon.xz))),46.);
            float crestTip = smoothstep(.031,.11,-dot(tilt,normalize(moon.xz)));
            float glint = (.12*path + .61*pow(alignment,73.) + 2.8*pow(alignment,470.)
                         + path*crestTip*(.26+.51*stream))*(1.-wall);
            // The bank shades the last handspan of water. The surveyed
            // edge follows the narrow channel beneath the bridge, with
            // the ordinary cross-stream coordinate as a fallback.
            float cut = channel.z > 0. ? channel.z : abs(coord.x)*1.26;
            float edgeShade = smoothstep(.73,.98,cut+.073*bed.g+.034*bed.a);
            float poolShade = smoothstep(.46,.94,cut+.12*bed.r);
            surface += sparkle*glint*(1.-roughness)*(1.-.76*poolShade);
            surface = mix(surface,deep*(.79+.17*bed.a),.58*edgeShade);
            if(deckCentre.w>0.) {
              float reflected = spanHit(view,.33+1.72*roughness);
              float shade = spanHit(moon,.96);
              surface = mix(surface,horizon*vec3(.081,.104,.121),reflected*.78);
              surface *= 1.-.46*shade;
            }
            col = mix(surface,col,.055+.12*turbulence+.33*roughness);
            // Break the edge wake into filaments. Faster turbulent pockets
            // churn, but leave long clear windows in the centre of Áin.
            float tears = 1.-smoothstep(.015,.15,abs(white-.61+.17*riffle));
            float flash = smoothstep(.63,.89,white+.074*crossChop*detail);
            float seam = smoothstep(.67,.99,rim+.18*bed.g);
            foam *= .127+.66*seam;
            foam += detail*(tears*.06+flash*.72)*(.67*turbulence+.52*seam);
            float froth = smoothstep(.39,.72,wave.g+.31*streak.a+.16*riffle);
            foam += seam * froth * (.23+.47*turbulence) * detail;
            float braid = smoothstep(.18,.59,shear.b+.38*shear.a+.65*(streak.g-.43)+.48*bed.g);
            float wake = smoothstep(.34,.79,rim+.29*bed.a);
            foam += braid*(.15+.59*wake+.64*turbulence)*detail;
            // Flecks collect on projections and peel off on the lee side.
            // Interrupt the wall of white against the gravel between them.
            float churn = smoothstep(.27,.65,streak.g+.52*shear.b+.38*bed.a+.19*riffle*detail);
            foam *= 1.-poolShade*(.84-.56*churn);
            washTint *= 1.-.47*edgeShade;
          }
`

export const baySurface=/* glsl */`
          float pixel = max(fwidth(p.x),fwidth(p.y));
          // Wind streaks carry more short waves. The long train overtakes
          // them. Keep the swell travelling into the bay (+Z) at all scales.
          float gust = smoothstep(-.19,.23,breeze.r + .57*breeze.g + .35*wind.r);
          #ifdef RAIN
            gust = .38+.79*gust;
          #endif
          vec4 roll = waveTrain(lane + 5.4*wind.rg,93.,pixel);
          mat2 turn = mat2(.887,-.462,.462,.887);
          vec2 run = p + vec2(.38,-.93)*time + .39*big.rg + .74*roll.rg;
          vec4 chop = waveTrain(turn*run,16.7,pixel);
          vec2 tilt = roll.rg * vec2(.166,.281) * (1.+roll.b);
          tilt += (chop.rg * vec2(.119,.196) * turn + .42*shortSlope) * (.55+gust);
          tilt += vec2(.032*wind.g+.14*slope,.54*surface+.034*swell.y) + vec2(.046,.064)*wrinkle;
          #ifdef RAIN
            tilt *= 1.19;
          #endif
          vec3 normal = normalize(vec3(tilt.x,1.,tilt.y));
`

export const bayFinish=/* glsl */`
          // Preserve a real silhouette at grazing angles. Blue light is
          // absorbed last, revealing the green near shore through the sky.
          float up = clamp(-dot(eye,normal),0.,1.);
          float silver = .044+.76*pow(1.-up,3.6);
          float flankHeight = min(1.,above/max(.042,ridge.x));
          vec3 grass = mix(vec3(.44,.48,.24),vec3(.31,.31,.33),smoothstep(.12,.74,flankHeight));
          grass *= .93+.16*sin(flankHeight*34.+7.*bounce.x);
          vec3 basalt = mix(grass*horizon*.84,horizon,.34*mist);
          vec3 image = mix(cloud,basalt,mountain);
          // The sand bottom is stationary even when the wind turns. Vary
          // the optical depth of the shoals along the existing strand.
          float shoal = 0.;
          if (offshore < 185.) {
            vec2 bed = vec2(point.x-coastOrigin,offshore);
            vec4 bars = textureLod(noiseMap,bed/vec2(497.,197.),2.);
            float depth = offshore + 97.*(bars.r-.5) + 27.*(bars.g-.44);
            shoal = (1.-smoothstep(7.,118.,depth)) * (1.-smoothstep(120.,185.,offshore));
          }
          vec3 sound = mix(blue*vec3(.51,.79,.92),teal*vec3(.79,1.04,1.09),shoal);
          float facing = dot(normal.xz,eye.xz);
          sound *= 1.03+.13*swell.x-.87*facing+.23*skin+.43*roll.b-.14*gust;
          vec3 sheet = mix(sound,image,silver);
          // The sky and submerged troughs merge into the same narrow
          // horizon band once a pixel covers several wind waves.
          float diffuse = smoothstep(.38,5.3,pixel);
          sheet *= .59+.41*smoothstep(-.109,.064,bounce.y);
          float share = .39;
          #if defined(DAY) && !defined(WINTER)
            // Tie the dark trough and pale open water to the strand in both views.
            float openSea = mix(.235,.565,smoothstep(285.,1100.,offshore));
            share = mix(share,openSea,smoothstep(185.,285.,offshore));
          #endif
          sheet = mix(sheet,mix(sound,image,share),.72*diffuse);
          colour = mix(colour,sheet,.89);
          #ifdef DAY
            // A pale sand shelf still scatters green light at grazing angles.
            // Shift the shoals with the stationary tidal bars, not the wind.
            vec3 shelfTint = vec3(.045,.405,.427) * (1. + .61*roll.b - .73*facing);
            sheet = mix(sheet,shelfTint,.31*shoal);
            colour = mix(colour,sheet,.9*shoal);
          #endif
          // A few wind-torn tips break out in the rough patches offshore.
          float tip = smoothstep(.48-.084*gust,.76,roll.a+.83*roll.b+.47*chop.a+.34*skin);
          colour += horizon * tip * deep * (.21+.47*gust) * far;
          // Short overlapping gusts dissolve into scattered whitecaps.
          float spume = smoothstep(.21,.44,roll.a+.63*roll.b+.52*chop.a+.18*gust);
          colour += horizon*spume*deep*far*(.11+.32*gust);
          // Let individual facets pick up the moving key, then integrate
          // them into a wider soft lobe as their projected area shrinks.
          float core = pow(angle,mix(1170.,224.,diffuse)) * (1.82-1.34*diffuse);
          float trail = path*path*smoothstep(-.043,.089,facing+.15*chop.a);
          float flare = core + .23*pow(angle,73.) + .29*trail;
          #ifdef RAIN
            flare *= .48;
          #elif defined(SUNSET)
            path *= .85;
          #endif
          colour += sparkle * flare * (1.-mountain)*shelter;
`

export const shoreFinish=/* glsl */`
          {
            float transmitted = (1.-smoothstep(3.,19.,margin))*smoothstep(.04,.57,-ray.y);
            transmitted *= smoothstep(.29,2.4,margin)*(1.-smoothstep(.10,.33,wavePixel));
            vec2 rise = currentSlope(p,eddy,wavePixel,-time)+shortSlope;
            vec3 normal = normalize(vec3(rise.x,1.,rise.y+.066*crests.y));
            if(transmitted>.001) {
              float depth = .046*max(.01,margin);
              vec3 light = refractedBed(ray,normal,depth,strand*1.21,col,sparkle,wavePixel,time,.18);
              col = mix(col,light,.87*transmitted);
            }
            // Let the preceding wave's foam drain seaward while the next
            // crest overtakes it. Break the lip into pockets with a longer
            // envelope along the shore and collapse the fine froth at range.
            vec2 spin = backwash + 1.13*eddy + .14*rise + .28*lace.ga;
            vec4 swirl = waveTrain(spin*vec2(.76,.52),4.7,wavePixel);
            float beads = .32*swirl.a+.91*swirl.b+.46*(lace.a-.5)+.52*fleck;
            float tangle = smoothstep(-.26,.21,beads+.53*(lace.g-.43));
            float curl = 1.-smoothstep(.017,.128+.19*min(.8,wavePixel),abs(beads+.11));
            float riseAlong = sin(.074*p.x-.119*coord.y-.51*time+3.1*wind.r);
            float group = smoothstep(.26,.83,.49+wind.r+riseAlong*.36+.64*(wave.r-.5));
            float line = 1.-smoothstep(.09,.53,abs(edge+.54*beads+.31*(lace.g-.43)));
            float boil = smoothstep(-.72,.42,lip+.57*beads) * (1.-smoothstep(.93,3.65,lip));
            float breakerFoam = face*shallow*boil*(.09+.91*group);
            float foamHead = .42+.47*tangle+.32*curl+.72*fleck;
            foam *= (.68+.31*tangle+.32*curl)*mix(1.,.42+.62*group,smoothstep(4.,13.,margin));
            foam = max(foam,breakerFoam*foamHead);
            foam = max(foam,line*(.45+.32*tangle+.32*curl));
            foam += wash*(.15*curl+.12*tangle) + .11*breakerFoam;
            // Keep foam in the trough when a distant crest has fallen
            // below a pixel. Make cross-shore pockets while the wash drains.
            float lather = 1. - smoothstep(.05,.51,abs(beads+.14*riseAlong-.13));
            float residue = shallow * smoothstep(.0,1.32,lip) * smoothstep(-.2,.36,height);
            foam += residue*(.07+.29*lather+.16*curl)*(.3+.7*group);
            foam *= .74+.54*group;
            col += washTint*breakerFoam*vec3(.016,.098,.084);
            washTint *= .91+.12*tangle+.06*swirl.b;
            #ifdef AURORA
              washTint *= vec3(.78,.84,.91);
            #endif
          }
`
