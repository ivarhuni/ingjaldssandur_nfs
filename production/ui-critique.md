# Need For Sandur critique · menus, garage and race HUD

12 December 2026. Baseline Git commit `4d9945a`. Opus High synthesized independent Impeccable critiques by Opus High, Fable High and Sonnet High. A separate Codex reviewer checked the rendered UI. The table describes the original build. The update below records changes against that baseline.

## Design health at baseline

Each row is the median of the three design reviews.

| # | Heuristic | Score | Key issue |
|---|---|---|---|
| 1 | Visibility of system status | 3 | The trial checkpoint flash only compares against a saved best, so a first run gets no pace reading |
| 2 | Match system / real world | 3 | "Accel. 9.7 m/s²", "Grip 103", the "624" badge and gear "A" are never explained |
| 3 | User control and freedom | 3 | Restore build has no undo. Back on the Player 1 result ends the match |
| 4 | Consistency and standards | 2 | Focus and primary buttons use the same orange fill |
| 5 | Error prevention | 2 | Left/right on Start changes the track or car. A boost tap can trigger the handoff |
| 6 | Recognition rather than recall | 3 | Paint and livery are unnamed swatches except the stock CX-30 |
| 7 | Flexibility and efficiency | 3 | Device support is strong. Start is 3–6 Down presses from the default focus |
| 8 | Aesthetic and minimalist | 3 | Position and lap sit on top of the gantry wordmark at the start |
| 9 | Error recovery | 3 | The WebGL failure toast clears after 2.15 s and gives no next step |
| 10 | Help and documentation | 2 | Boost, drift recharge and Corner assist are never taught |
| **Total** | | **27/40** | **Acceptable** (top of band) |

The row medians add up to 27. Opus and Fable each scored 27 and Sonnet scored 24.


## What the reviewers saw

The terrain atlas, custom farm signs and red Masseys made the game recognizable. The main risks for a family were losing a first lap during a controller handoff, mistaking a resting Start button for focus and reading small text against the start gantry. The deterministic scan of the original menu and HUD files found no pattern issues. The rendered review covered 51 captures. At 900 × 560 it flagged five small labels, including the 624 badge and the garage stats. Eight shadow and vignette flags were intentional protections over the moving scene.

The original orange was 3.33 to 1 against white. The new focus colour is `#ce3515`, approximately 5 to 1 against white. An orange outline identifies the available primary action. A solid fill with a white leading mark identifies focus.

## Action list and acceptance checks

| Priority | Change applied after review | How to check |
| --- | --- | --- |
| P1 | Give focus its own treatment in every setup menu. | Move from the car selector to Start. Only one row has the solid focus fill. |
| P1 | Require release of held driving buttons during the handoff and protect the first lap. | Finish as Player 1 while holding boost. Release, then use Back. Cancel leaving, start the second lap and check the first time survives. Both drivers keep the same assist setting. |
| P1 | Darken the instruments at the gantry and restore a visible pause target. | Start at Flugvöllur in daylight and rain. Check lap, position, speed, pause and assist against the white markings. |
| P2 | Show a dedicated checkpoint comparison on a first descent. | At the switchbacks and Áin, compare against an even pace for the selected goal. A saved best adds a second line. The ghost gap is live when a session replay exists. |
| P2 | Show a full build in the garage, including the affected part and revised performance. | Preview a spoiler, rotate a turbine wheel and try a nitrous system. Change cars, reload and verify each build separately. All Masseys keep locked red paint. |
| P2 | Make setup changes predictable and reversible. | Press Left and Right on Start. The car and course stay put. Restore a build and use Undo before the next change. Check the 624 badge, paint name and garage metrics at 900 × 560. |
| P2 | Give the game an original valley signature. | Check the 624 route shield in the wordmark, stepped rock faces on the gantry and the in-game Brekka sunset in More modes. |

## Follow-up in the playable build

Opus and Fable reviewed the event screens, controls and guides.

- The Free Roam atlas marks the start at Brekka and nearby landmarks along 624. Drift shows the ten gates of the selected course. Arena shows the ring and a 90-second limit. Each canvas describes the active event for screen readers.
- Cup, Drift and Arena results wait for release of held buttons and ignore controller confirmations for the first 700 ms. This also protects the first driver’s time at handoff. The [controller check](../scripts/check-results.mjs) includes a rapid second press.
- Free Roam has its own sky setting. Drivers can choose their preferred lighting without changing the skies on circuits and time trials.
- From the cup on the main menu, D-pad right reaches the language switch. The [offline check](../scripts/check-languages.mjs) changes language in both directions and verifies saved choices, hit targets and text bounds at four sizes.

[See the event map and driving screens](packages.md#in-the-game).

## Remaining design decisions

The first button opens the three-round cup. A direct Quick race remains immediately below it. The game keeps separate assisted records. Pass & play keeps one car and one assist setting for both players. LAN Circuit lets each driver decide. The title illustration is stylized and the sunset on the second menu is an in-engine capture.

Recheck these decisions with a family sharing physical controllers. The original review score predates these changes. There is no follow-up score yet.
