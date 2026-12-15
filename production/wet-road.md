# Wet tarmac and vehicle motion · 12 December 2026

> Historical build report · [Current roads, signs and tractor cabs](countryside.md) · [Current play guide](../docs/play-guide.md)

The wet road, vehicle motion and Vorblóm hall changes landed in 0926417 through 0e6ea8d. See [Valley tour](valley-tour.md) for the next release and [packages](packages.md) for the current build. The previous location update was [Flugvöllur](airfield.md).

## Under the tyres

Select Samkomuhúsið and Aurora. At launch the two red reflections behind each vehicle follow the brake lamps. Boost brings two short blue reflections closer to the exhausts. In the finish replay, look for the white lamps reflected ahead of the car. These are analytic reflections drawn inside the existing road material. The local surface slope, viewing angle, wetness and aggregate all contribute. It approximates the reflected lower body and lamps. It does not mirror the whole scene.

The driver in bumper view, hidden rivals and the Pass & play ghost leave no extra lamp streaks. The bumper camera now keeps the hidden player model up to date, so the car is in the right place when entering Photo mode. All four tyre contact patches follow the axle dimensions, even with neon off.

Paved roads have low fans of mist and fine glints that pick up the following car’s headlights and the emitting car’s tail lamps. The four worn wheel paths carry less water. The effects reuse the original particle pools. Gravel and the old airfield keep their loose stones and dust. The race courses use fictional links and surfaces. The [624 survey](road-624.md) describes the local gravel road.

Across 31 matched camera views of five circuits, all main camera draw counts were unchanged. The largest increase in triangles was 2,164, including moving drivers and spray. The base chase sample at 175 m into Samkomuhúsið went from 494,113 to 495,395 triangles at 158 draws. The comparison logs are `.studio/wet-before.log` and `.studio/wet-integrated.log`. These exclude shadow maps. The new [scene profiler](../scripts/bench-scenes.mjs) reports camera and shadow counts separately.

## Motion

The three open Masseys have a driver who looks into the turn and grips the wheel with both hands. The wheel, arms and helmet share one animated draw. The enclosed builds retain their cabs. All five tractors retain red paint. Wheel shading blends spoke and tread detail as rotational speed rises, with the rim sharp at rest. Rotation still follows the wheel radius.

Acceleration, brake dive and steering now drive damped pitch, roll and suspension travel. Axles stay fixed to the road frame. The combined load forced two small clearance adjustments to the road arches and tractor trim. The final geometry check found no arch or trim intrusions in 25,033,319 tyre vertex samples across 12 vehicles and three kits. This checks geometry before the wheel motion shader. The physical steering, race balance and lap times were outside the animation change.

Track sampling now accepts a reusable output frame. A quarter-metre comparison of the old and new route samplers matched at all 308,612 points. In a four-vehicle chase the camera and spray can reuse nine samples per rendered frame. At 120 Hz this avoids allocating 4,320 frame objects and vectors per second. See `.studio/framealloc/status.md`, `.studio/springs/status.md`, `.studio/steering/status.md`, `.studio/roadspray/status.md` and `.studio/wheelmotion/status.md`.

## Samkomuhúsið

The [2010 heritage survey, p. 43](https://husaskraning.minjastofnun.is/Husakonnun_209.pdf#page=43) and [Regína Hrönn Ragnarsdóttir’s photograph](https://gti.images.tshiftcdn.com/338253/x/0/saebol-at-ingjaldssandur-in-the-westfjords-of-iceland-my-grandmother-s-birthplace-28?ixlib=php-3.3.0&w=883) guide the new façade. Eight windows line one long wall. Two high windows light the opposite side. The rear gable is blank. The Icelandic flag flies from the entrance ridge. The [approach study](vorblom-approach.md) explains the inferred orientation and approximate spacing. The title stays **Samkomuhúsið** and existing results keep their original key.
