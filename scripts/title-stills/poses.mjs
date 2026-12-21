// Write poses.json for the Brekka title stills:
// node scripts/title-stills/poses.mjs <shots.json> <raw-dir> <facts-poses.json> <out.json>
// Reads each still's render JSON (raw/<id>.json, from render.mjs) and its data
// check (facts.ts), and adds what each season stands for (seasons.ts).
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
const [plan,raw,factsFile,out]=process.argv.slice(2)
const shots=JSON.parse(readFileSync(plan,'utf8')).filter(s=>s.layers.includes('plate'))
const facts=JSON.parse(readFileSync(factsFile,'utf8'))
const LAT0=66.0346,LON0=-23.6845
const latlon=([x,z])=>[+(LAT0-z/111500).toFixed(6),+(LON0+x/45400).toFixed(6)]
const r2=v=>+v.toFixed(2)
// Dates and lights (facts.md, "Season, preset and date"). Sun and moon by
// the NOAA algorithm and a low-precision lunar ephemeris (see facts.md).
const season={
  spring:{light:'day',date:'2026-05-15',time:'17:20 UTC (local)',sun:{azimuth:246.7,elevation:30.7,real:'247.1°, 30.4° on 15 May 17:20'},
    notes:'Mid-May afternoon: home field green, the slopes still winter-khaki (title-only grade), old snow in the gullies and on benches above about 300 m (title-only snow line; artistic, no snow data for the date). The sun is behind the camera\'s right shoulder and 3.3° off the car\'s visible flank.'},
  summer:{light:'sunset',date:'2026-06-21',time:'23:00 UTC (local)',sun:{azimuth:324.5,elevation:4.5,real:'324.5°, 4.45° on 21 June 23:00, 0.4° over Álfadalsfjall\'s north shoulder from the yard (skyline 4.04°)',
    note:'the title places the key light here (src/sky.ts placeSkyLight); the game\'s sunset preset stays at 321.8°, 9.3°'},
    notes:'Midsummer night: the low sun behind the camera (151° from the lens axis), out of frame; no sun disc, glow or flare is drawn in the frame. The home field green under the warm light (title-only meadow and grass tint, a grade on warm turf, and an olive ground light in place of the preset\'s violet 0x796782).'},
  autumn:{light:'rain',date:'2026-09-25',time:'15:00 UTC (local), overcast',sun:{azimuth:205.2,elevation:20.9,real:'205.2°, 20.9° on 25 Sep 15:00, behind thick cloud',
    note:'the title moves the rain preset\'s hidden sun from 337.4°, 7.8° (impossible in September) to this real position, so the sky brightens only toward the south'},
    notes:'Late September: golden grass and rust heath (title-only tint), a first dusting on the rim above about 500 m (artistic), rain and wet gravel.'},
  winter:{light:'aurora',date:'2026-12-23',time:'08:50 UTC (local), before dawn',sun:{azimuth:116.7,elevation:-14,real:'sun 116.7°, -14.0° (astronomical twilight)'},
    moon:{azimuth:307.7,elevation:13.0,diameter:.52,real:'307.9°, 13.05°, 99% lit, on 23 Dec 2026 08:50 UTC; behind the camera (168° from the lens axis), out of frame; drawn 0.49° across in a test frame (scratch probe, 1440x900 at 8° vertical)'},
    notes:'Þorláksmessa before dawn: the valley under snow (the game\'s winter flag) with the lane showing as two bare wheel tracks; on the face the farm melt no longer lifts the snow (src/terrain-from-ice.ts) and a title-only snow line lets benches above 300 m hold snow while the steep basalt stays dark; aurora; moonlight from behind the camera.'},
}
const stills=shots.map(s=>{
  const r=JSON.parse(readFileSync(join(raw,s.id+'.json'),'utf8'))
  const f=s.frame, vfov=f.fov, hfov=2*Math.atan(Math.tan(vfov*Math.PI/360)*s.width/s.height)*180/Math.PI
  const d=facts[s.id], meta=season[s.season]
  const hidden=d.peaksInFrame.filter(p=>!p.visible).map(p=>p.name)
  return {
    id:s.id, season:s.season,
    files:{still:'stills/'+s.id+'-'+s.width+'x'+s.height+'.png',crop16x9:'stills/'+s.id+'-16x9-'+s.width+'x'+Math.round(s.width*9/16)+'.png',
      plate:'plates/'+s.id+'-plate-'+s.width+'x'+s.height+'.png',carRgba:'car/'+s.id+'-car-rgba-'+s.width+'x'+s.height+'.png',
      matteSources:['raw/'+s.id+'-black.png','raw/'+s.id+'-white.png'],render:'raw/'+s.id+'.json'},
    size:[s.width,s.height], supersample:s.ratio,
    camera:{frame:f.eye,world:r.eye.map(r2),latlon:latlon([f.eye[0],f.eye[1]]),heightAboveGround:f.eye[2],groundGame:r2(r.ground[1]),
      look:f.look,target:r.target.map(r2),vfov,hfov:+hfov.toFixed(1),lensMmFullFrameHorizontal:+(18/Math.tan(hfov*Math.PI/360)).toFixed(1)},
    car:{model:(s.car??'cx30')+' (driver Aron Máni, plate "'+s.plate+'")',frame:f.car,world:r.car.map(r2),latlon:latlon(f.car),groundGame:r2(r.ground[0]),
      heading:f.heading,slideBearing:f.travel??f.heading,steer:f.steer,runIn:f.arrive,wheels:r.wheels},
    // Renders before the behind-the-lens check mirrored the house into the frame.
    screen:{...r.screen,house:d.buildings.brekka.some(c=>c.inFrame)?r.screen.house:null}, light:meta.light, date:meta.date, time:meta.time, sun:meta.sun, ...(meta.moon&&{moon:meta.moon}), notes:meta.notes,
    dataCheck:{source:'tsx scripts/title-stills/facts.ts data/is50v-ornefni-flakar.json poses.json > data/facts-poses.json (ÍslandsDEM via src/elevation.ts, IS 50V place-name polygons, OSM way 279195942, src/farm-parcels.ts)',
      groundGame:d.ground,groundDem:d.demGround,frameBearings:d.frame,
      seaInFrame:d.seaInFrame.length?d.seaInFrame:'none (from the yard the sea shows over the land only on 338-360°)',
      namedOnSkyline:d.peaksInFrame.filter(p=>p.visible).map(p=>({name:p.name,summit:p.h,bearing:p.bearing,dist:p.dist,angle:p.angle})),
      namedHidden:hidden,
      skyline:d.skyline.map(k=>({bearing:k.b,angle:k.skyline,dist:k.dist,crest:k.crest,on:k.names})),
      ain:{...d.river,note:'nearest point of the modelled channel'},
      road624:d.road624, lane:{osm:'way 279195942',samplesInFrame:d.lane.inFrame,inView:d.lane.seen},
      buildings:d.buildings},
  }
})
const doc={spike:'t3/menu-brekka (title scene), fix round 1, 18 Dec 2026',
  how:'Each still is a real-time render of the game\'s own road624 story field (src/stage.ts, high profile, adaptive resolution off) at 2880x1800 with pixel ratio 2 (5760x3600 drawing buffer, downsampled by the browser), in chrome-headless-shell on Metal, by scripts/title-stills/render.mjs + scene.ts on branch t3/menu-brekka. Light is the game\'s preset per season (src/sky.ts) with the sun or moon placed where it really is for the date (placeSkyLight); grass and heath tints, the grade, the ground light and the snow lines are title-only (scripts/title-stills/seasons.ts); winter uses the game\'s winter flag (src/season.ts). The farm lane is the game\'s own (src/descent-drives.ts brekkaLane). The car is the game\'s cx30 model run in along the lane for 1 s so lamps, brake light and body roll are live. Camera and car poses below are in the game frame (origin 66.0346 N, 23.6845 W; x east, z south; heights metres above sea) with lat/lon. No paint-over, no compositing except the menu overlay screenshots in sheet/.',
  frame:{origin:[LAT0,LON0],metresPerDegree:{lon:45400,lat:111500},axes:'x east, z south, y up (metres above sea level)',bearings:'degrees clockwise from true north'},
  brekka:{house:{osm:'way 279195945',frame:[-7.43,-18.35],ground:41.5},outbuildings:{osm:'way 279195940',gameParcels:'src/farm-parcels.ts:14-16 (garage with its -12.2 m offset, sheepFront, sheepBack)'},
    lane:{osm:'way 279195942',game:'src/descent-drives.ts brekkaLane'},yard:'src/brekka-yard.ts:38-46',facts:'facts.md'},
  stills}
writeFileSync(out,JSON.stringify(doc,null,1)+'\n')
console.log(out,stills.length)
