# The first bend at Brekka

[Driving on High](high-detail.md) · [Play guide](../docs/play-guide.md)

Start a circuit in the CX-30 on High. In daylight the valley rim runs over the shoulder of the car. Watch the side glass as another driver moves alongside. Under the northern lights the roof picks up green and the running lights leave two red pools on the snow. Touch the brake to see the change inside the cups. The raised brake signal responds independently of the colour of the sky.

## At the starting line

The wagon carries a long blade near the roof. The Legacy saloon has swept lights under a low bridge. The Lancer carries its wing on two tall painted feet and lights its two rectangular brake banks separately. The Corolla has a shorter spoiler and swept oval headlamps. The CX-30 keeps its open lamp rings, the CX-3 has closed rings, and the 240 has its stacked lenses. The choice of racing wing, lip or bare deck stays with the player.

Walk around a Massey in the garage. Look through the tow eye and exhausts, then trace the lift arms back to the axle. The five red tractors share the mechanical parts and differ in wing, lights and rear hardware. The enclosed cab, steel frame and open-window choices still fit around them.

## What moves

The sky photograph is taken when the landscape is built. A ridge profile along the course supplies the moving horizon. On High the lacquer and glass also pick up a soft image of up to three close neighbours. This is a geometric approximation using paint, width, lamp spacing and suspension pose. It carries no text or fine detail. The camera car never reflects itself. A hidden bumper driver can still light another car with its headlamps.

The driver behind the glass is drawn by the window material. The pane and the seat restrain the view of the head and shoulders as the camera moves. Each local seat supplies its own driver. The selected number plate is independent of the portrait. The showroom seat stays empty.

On gravel, the initial burst responds to wheelspin. Loose stones follow the slope after impact and a longer-lived cloud curls out behind each tyre. Near the camera the track stays clearer in the middle. In split screen both local vehicles share the extra detail budget, with the view and light sources updated for each lens. The gravel, powder and rain emitters wait for wheel contact before a landing burst.

A prize cog breaks at its actual centre. Brass teeth drop faster than thin flakes of coloured enamel. Their final orientation follows the local road plane. Very close fragments shrink away separately for each seat.

## Repeatable checks

- [Road lights and exhaust clearance](../test/road-signatures.test.ts), [tractor mounting and bore clearance](../test/tractor-linkage.test.ts), [driver visibility](../test/cabin-driver.test.ts) and [passing reflections](../test/pack-light.test.ts) exercise the actual geometry, poses and materials.
- [Wake dynamics](../test/wake-dynamics.test.ts) and [prize fragments](../test/prize-fragments.test.ts) exercise wheel contact, slopes and visibility from the two cameras. Run those cases with the other particle and item tests.
- [Render cadence](../test/render-cadence.test.ts) exercises the countdown, spins, camera and replay. The race still advances in 120 Hz steps. Control edges and recovery snaps stay immediate.

In a scripted 165 Hz display trace with 1 ms timing variation, the old countdown repeated 92 of 338 poses. The live spin repeated 32 of 118 and the slow replay repeated 226 of 248. All three counts fell to zero. Eight solo and split drives at 60, 120, 144 and 165 Hz matched the reference for every racer distance and the sampled race fields over 2,400 ticks. These are measurements of animation continuity with simulated frame intervals. Actual frame rate depends on the display and graphics hardware.
