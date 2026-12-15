// High uses the ground's existing grit and flake maps. Deposition is in
// valley coordinates, fixed to the sand as the wash passes over it.
export const coastalSand = /* glsl */`
    {
      float shore = smoothstep(.03,.34,y);
      float dune = dry * smoothstep(.27,.63,.71*wash.r + .36*mottle.g + .66*(turf.g-.43));
      float resolved = 1.-smoothstep(.035,.135,footprint);

      // Short scalloped ridges split and rejoin in the dry patches. Light
      // falls on the windward half of each ripple, leaving a narrow lee.
      float phase = 23.8*base.z - 5.4*base.x + 32.*wash.r + 9.5*turf.r + 5.7*vein.r;
      phase += 1.63*sin(.51*base.x + .78*base.z + 4.2*turf.r);
      float wind = sin(phase+.61*sin(phase)+.23*grit.g);
      float split = sin(phase*.68 + 5.2*base.x + 8.*mottle.g);
      float slope = mix(wind,split,smoothstep(.35,.61,wash.g+.31*(turf.r-.5)));
      sand *= 1. - .046*comb*dry + resolved*dune*(.061*slope - .024*abs(slope));

      // Crushed shell and dark rock grit collect on a few old wash lines.
      // Wider deposits stay visible after their individual chips filter out.
      float driftLine = y + .68*drift + .56*salt + .047*(vein.g-.43);
      float bank = 1.-smoothstep(.014,.108+blur,abs(driftLine-.87-.24*(mottle.r-.5)));
      float line = 1.-smoothstep(.006,.042+blur,abs(driftLine-.48+.21*salt));
      float deposit = smoothstep(.23,.66,turf.g*.66+.53*wash.g+.47*(mottle.r-.5));
      float minerals = (bank*.56+line*.82)*deposit;
      sand *= 1.-vec3(.29,.31,.32)*minerals;
      if (range < 72.) {
        vec2 flakeUV = mat2(.904,.427,-.427,.904)*base.xz/4.27 + .164*wash.rg;
        vec4 chips = texture2D(flakes,flakeUV);
        float glint = dot(chips.rg-.5,moon.xz);
        float fleck = chips.b-.5+.43*glint;
        float ridgeShade = (fleck-.17*chips.a)*(.086+.23*deposit+.53*minerals);
        sand *= 1. + ridgeShade * (1.-smoothstep(22.,72.,range))*shore;
      }

      // The bottom shows through drying sheets before the sand turns pale.
      // Leave the active contact line alone: water and ground share its tint.
      float pools = smoothstep(.073,.26,runup) * (1.-smoothstep(.32,.63,hollow));
      float rivulet = smoothstep(.33,.75,vein.r+.38*(wash.a-.5));
      float depth = pools*(.28+.31*rivulet+.36*(turf.g-.44))*shore;
      sand = mix(sand,wetSand*(.92+.33*(wash.r-.5)),depth);
      float stainEdge = 1.-smoothstep(.003,.024+blur,abs(runup-.29+.06*(vein.r-.5)));
      sand *= 1.-.142*stainEdge*rivulet;

      // A retreat leaves flecks behind the previous high-water mark.
      // Follow the same run-up with a short lag and keep the droplets in
      // the hollows, where they thin into the reflected sky.
      if (y < .36 && range < 320.) {
        float previous = surfWave(point.x,-y/.046,time-.86).x;
        float drain = y - previous + .073*(vein.a-.5) + .094*(wash.g-.43);
        float fringe = 1.-smoothstep(.003,.038+.32*blur,abs(drain));
        float fall = smoothstep(.016,.112,y)*(1.-smoothstep(.2,.36,y));
        float beads = smoothstep(.36,.74,vein.g+.46*(turf.a-.5)+.38*(grit.a-.5));
        float trace = fringe * beads * fall * (1.-smoothstep(85.,320.,range));
        sand = mix(sand,horizon*1.23,.55*trace);
      }
    }
`
