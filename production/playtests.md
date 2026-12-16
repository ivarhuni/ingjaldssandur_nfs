# Driving in Ingjaldssandur

12 December 2026 · [Game build](https://github.com/ivarhuni/nfs_ingjaldssandur/commit/356db1371b4b93df8590cb12ee5098eaf25cb395) · [Guide](../docs/play-guide.md) · [Performance](packages.md#frame-times)

Automated drivers used keyboard events in Chrome and took notes from the screen. Each used a disposable profile. The controlled tests below isolate timing and scoring from those drives. These runs give us repeatable examples. A child playing with a real controller may have a different experience.

## Drift

A Codex driver earned 8,722 points while missing every gate. An Opus revision reset the chain after a miss. Codex found that a high-powered tractor could still reach the target by sliding far from the flags. The opening slide now earns at most five points per metre until a gate counts. The final gate also clears the advice about aiming for another one.

| CX-30, Icelandic, 960 × 600 | All ten gates | Miss gate four | Miss every gate |
| --- | ---: | ---: | ---: |
| Flugstöðin Ingjaldssandi at night | 14,799 | 9,312 | 2,199 |
| Fjaran at sunset | 15,493 | 9,739 | 2,316 |

The mixed drives kept banked points and recovered the multiplier by gate six. Retry and reload kept the two records separate. A second pass through 624 simulated runs without a gate found a maximum of 3,294 against the 5,000 target. Existing records remain intact.

## Karmageddon

The first 90-second Fable drive went over the rim seven times. Codex moved the prompt earlier based on outward velocity and made the suggested action depend on where the vehicle is pointing. Fable checked the result.

In eight controlled CX-30 approaches at 26 or 36 m/s, the old warning gave 0.27–0.38 seconds. The new one gave 1.24–1.25 seconds. Starting to turn 400 ms after the cue saved all eight new approaches and none of the old ones. A hard bump near the rim can still put a car over immediately.

A complete follow-up drive at 640 × 360 used all three powers, scored 2,285 and went over three times. Retry, pause, resume, fresh start and exit worked. The eight-driver network simulation delivered 1,860 snapshots and the host and guest agreed at the finish. See [game rules and limits](karmageddon.md).

## Road 624

![The Icelandic brake prompt and recommended corner speed approaching the first hairpin](../docs/images/road-powder/hairpin.jpg)

A Fable driver saw the first recorded brake cue just 40 m before the hairpin at 172 km/h. The new HUD looks across the whole braking window and allows 1.1 seconds to react. The driving model is unchanged.

At a fixed 172 km/h the cue was active by metre 3,715 instead of 3,755. A separate live keyboard replay reached the warning at about 151 km/h with 85 m left. The next split appeared in Icelandic. This replay ended at 4.45 km and covered the hairpin and split only.

## Family races

A winter cup went from Ástún to Sæból to Flugvöllur. The standings progressed from 10/6/4/2 to 20/12/8/4 to 30/18/12/6. The assisted drive exercised reload, retry, saved rounds, rematch and return to the menu. Pass & play handed off the ghost and kept independent records in both the web build and the single HTML file.
