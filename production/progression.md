# A family collection for Hringurinn okkar

**First drive.** Put a name on a plate. Finish one chapter with Aron Máni and Jói Afi or one event anywhere in the valley. The results show the new plate with its own artwork. Open **Veldu ökumann → Útlit plötu** (Choose driver → Plate style), try the design with your own lettering and confirm. A family can pass the controls around and fill one collection on this device.

## Codex and Fable plan · 9 hours

Fable proposed a chapter board, gentle farm jobs, a winter ride and a visible reward for finishing. Codex adapted the reward plan to [the ten chapters](story.md) and the existing races. The estimates below cover the collection work with those modes available. The first seven hours cover the current feature set. The last two are optional extensions.

| Priority | Estimate | Delivery | How to tell it works |
| --- | ---: | --- | --- |
| 1 | 1½ h | Codex connects Fable’s stamps to the story journal, race records and assisted results. | Finish fourth, restart the game and find the first stamp. Replaying that circuit leaves the count unchanged. |
| 2 | 2 h | Codex draws seven designs and adds a plate gallery with Fable’s visible conditions. | A new player can use three designs immediately, read how to earn the rest and see their own name on all seven. |
| 3 | 1 h | Fable pairs chores with souvenirs. Codex shows the souvenir and any new plate together. | A child sees Kolla the sheep and the new Aurora plate after the first chapter. The next button stays focused. |
| 4 | 1½ h | Codex adds Fable’s alternate rewards for Road 624, Drift, Karmageddon and the Cup. | A driver can earn the whole set in racing alone. A child can do the same in five chapters. |
| 5 | 1 h | Codex checks small windows, language changes, controller navigation and recovery. | A second driver can preview a plate, back out and leave the previous driver’s choices intact. |
| 6 · Later | 1 h | Fable sketches a Máni crescent. Codex tries a free plate with the moon emblem. | The name stays legible on the motorcycle and the longest family inscription fits. |
| 7 · Later | 1 h | Codex tries Fable’s parent option to open every style locally. | Switching it off restores the earned collection, including progress made while the option was on. |

## Included in this version

Every chapter has its own souvenir. Plate styles are a separate, shared reward. Start with **Sígild / Classic**, **Rallý / Rally** and **Sólsetur / Sunset**. The gallery lets you preview all seven designs. Choosing a new style preserves your name and driving setup.

| Style | Collect stamps | Another way to earn it |
| --- | ---: | --- |
| Norðurljós / Aurora | 1 | — |
| Jökull / Glacier | 2 | Finish the Road 624 time trial |
| Túrbó / Turbo | 3 | Complete Drift or Karmageddon |
| Meistari / Champion | 5 | Finish all three Cup rounds in any place |

A stamp comes from each different chapter or circuit. Road 624, Drift, Karmageddon and a LAN Circuit round each add one more possible stamp. A Quick race, a Cup round and both Pass & play turns at Brekka share the same Brekka stamp. The Cup bonus still works if every circuit was stamped earlier. Finish a LAN round with the group to participate, including when the round reaches its time limit.

Assists and every finishing place count equally. Five chapters alone or five different circuits alone earn every design. No reward expires. There are no streaks, payments, random drops, daily chores or performance upgrades. Free Roam stays open-ended.

## Later ideas

The crescent and parent switch are still proposals. Beyond the nine-hour plan, Fable suggested plates tied to particular places and jobs. A wool motif could mark Kolla’s return, and a white house with a green roof could reward a visit to Brekka. A sightseeing collection would need a reliable way to recognise visits in Free Roam.

## Persistence and checks

Three more books lie beside the profile, each in a key of its own, so that an older build neither reads nor drops them. [Driver times](../src/driver-times.ts), `sandur.times.v1`: one best time for each layout, board, circuit and driver, from a quick race for one or two and from every round of the Cup. A time with Meðbyr counts there and says so. The records of the profile stay the family's own, by the same rule as before. [Cup finishes](../src/cup-finishes.ts), `sandur.cups.v1`: the best place and points of each cup, for one and for two apart. [The order of play](../src/shelf/played.ts), `sandur.played.v1`: the adventures by when they were last played, without a date. Nothing in them is made up for the time before: up to 1.7.0 the game wrote neither who had driven a record nor which Cup had been finished. A saved Cup also names its first driver now; 1.7.0 passes over the name.

[Progression](../src/progression.ts) stores distinct event IDs, the highest completed chapter count and Cup completion in `sandur.plates.v1`. Names and selected styles live on the [driver card](../src/drivers.ts). The collection reads current and archived circuit results, both assisted tables, the 624 boards, positive Drift bests, completed rounds from a resumable Cup and the story journal. It grants past rewards quietly. Older completed Cups and activities without saved results cannot be inferred. Clearing the device’s local game storage clears the collection. If writing fails, the reward stays usable in the current session and the next result retries the write.

Run `node_modules/.bin/tsx --test test/progression.test.ts` for the [focused tests](../test/progression.test.ts). For a hands-on check use a disposable profile. Finish the first chapter, reopen it and retry. The sheep souvenir and Aurora should appear together on the first finish. Only the souvenir should repeat. Equip Aurora, change language and reopen the gallery. The lettering, style and count should survive. Finish a Cup on three familiar circuits to check the independent Champion bonus.

On 14 December 2026, all nine focused tests passed, including assisted finishes in 24th place and both Cup checkpoint formats. Isolated Chrome checks covered the actual story result and sample race and LAN result layouts from 640 × 360 to 1280 × 720. At 800 × 450, the gallery rejected a locked choice, showed the newly earned plate, then retained its Icelandic lettering and selected design after switching to English and reloading. These checks used temporary profiles and simulated results.
