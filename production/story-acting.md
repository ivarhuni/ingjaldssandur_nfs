# Directing Aron Máni and Jói afi

Aron and Jói tell their part of the story without speaking. The eyes usually go first, then the head, then the hand. For a side-eye only the eyes move. Afi lifts his index and middle fingers in greeting. Aron copies him with his index and little fingers, glancing at his own hand.

## Staging a shot

Create one pair with [makeHeroes](../src/story-acting-rig.ts). Put both rigs on their marks before applying either pose so a hand can find the other actor’s shoulder or stray lock. The scene uses metres. Each rig faces +Z and stands with the origin between its soles. The [acting controls](../src/story-acting.ts) take points in centimetres relative to that origin. Yaw turns left and pitch turns down, both in radians.

Sample both poses with the same acts and scene time. The actor can seek straight to a frame. Pausing or replaying needs no simulation of the intervening poses. A face named in an act stays until the next one. Aron can close his mouth, smile, grin, set his jaw or make an O. Jói keeps his familiar smile.

| Shot | Staging |
| --- | --- |
| Family car | Give each actor a `sit` act. Call `hero.bust(true)` and place the soles at the seat’s eye mark minus `hero.eyeHeight`. Jói drives by default. |
| Massey close-up | Give Aron `{drives:true}` for ten to two on the larger wheel. A custom wheel takes a centre, radius and X rotation. |
| Bale | Restore `bust(false)`. Set `seat` to the bale height. A 52 cm bale leaves Aron's boots free to swing. Use a `stand` act to unfold the knees over 0.7 seconds. The set owns any change of floor mark. |
| Torch | Give the act a target to turn on the beam. With no target, the torch stays dark. A set light can follow the lens along +Z. |
| Flag, handle or board | Attach the flag to `aron.hand(1)`. Move the handle with `pose.pulled` and paint the strokes from `chalkDrawn(pose.drawn)`. Use `actingBeats(act)` to time contact sounds. |

For an interactive gesture, set `tapBy` and a `window` on the act. Before sampling, pass the accepted tap times in scene seconds to `tappedActs`. An early tap starts the gesture and lengthens its hold to keep the scripted end. The other seat cannot start it. Without an early tap, the scripted time wins. Keep the time since the last press separate for the small answering nod. A `still` hold suppresses that nod, breathing and blinking.

## Checking the performance

Run `npx tsx --test test/story-acting*.test.ts` from the project root. The checks sample both heroes, seek backwards, test contacts against the cabin measurements and follow the vertices of the legs as they unfold.

Use `node scripts/acting-stills.mjs .studio/acting-stills` with the headless shell selected. On the shared machine use the small queue for the tests and the GPU queue for the stills. The [capture script](../scripts/acting-stills.mjs) writes a sheet for every gesture and separate strips showing the motion in daylight and under the aurora. Pass `car`, `pair`, `faces`, `props`, `aron`, `joi` or `all` after the folder to limit the output. The last option makes just the combined sheet.

The props in these checks are simple shapes at the actor’s contact points. Check framing and occlusion again with the chapter's own set, cameras and lighting.
