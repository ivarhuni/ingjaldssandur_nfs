# Icelandic voices for Aron og afi

Aron Máni and afi Jói have no spoken lines. Eleven supporting characters address them. The same Icelandic performances play with Icelandic or English captions. Directions work with either player driving, even when the players swap seats mid-chapter. Aron still gives the signal for the final race.

Each mission keeps its voice cues in its own JSON file in [src/story-voices](../src/story-voices/), and [index.ts](../src/story-voices/index.ts) merges them. Every entry lists the speaker, Icelandic words, decoded duration in seconds and MP3 file for one cue. [manifest.json](../src/story-voices/manifest.json) holds 94 of the 97 cues recorded before the split; Þyrlubjörgun's two greetings moved to `heli.json` when they were recorded again, and `host-roadworks-2` was retired. `heli.json`, `roadworks.json` and `bakery.json` hold the new cues for those missions. A cue ID may appear in only one file. The game refuses to load a duplicate, and the [manifest test](../test/story-voice-manifest.test.ts) fails on one.

| Where | Clips | When they play |
| --- | ---: | --- |
| [Hringurinn okkar](story.md) | 58 | The opening, driving instructions and ending of each of the ten chapters. A new target within the same task leaves the voice alone. |
| [Valley map](../src/story-atlas.ts) | 14 | Árelía announces each activity and place after focus rests on its marker for 280 ms. |
| [Flights](../src/flight-routes.ts) | 43 | Gummi í Ástúni introduces Þyrlubjörgun, guides the flight over the radio and closes the rescue at Brekka, while Árelía calls over the radio for Kolla’s lamb and guides its rescue home. Bettý introduces Flugpóstur and speaks after the last mail delivery, and Mummi introduces Heyflug. |
| [Vegavinna](../src/roadworks-voice.ts) | 50 | Gummi í Ástúni runs the road crew: he names each machine and its job, asks for the button, counts the boulder slams and praises the work. Mummi brings the six machines and starts the horn party. Árelía calls twice on the radio from Brekka. A cue director in the mission plays one line at a time. |
| [Brauðbakstur í Ástúni](../src/bakery-voice.ts) | 28 | After his greeting, Gummi í Ástúni speaks at every station of the kitchen, names each stamp, calls for the bell, greets Kolla and closes the feast. |
| [Útvarp Sandur](../src/radio-items.ts) | 37 | Mummi Sigurvins hosts the valley radio on drives between missions and in Free Roam: three idents, a farm advert for each lit place, racing news, ghost news and weather. He opens a drive or speaks between two songs, never over a song's first ten seconds, and stops at once for any other voice. |
| [Other adventures](../src/saga.ts) | 17 | Fourteen opening greetings for ten activities. A saved Kubb match uses the current opposing captain. Bettý also speaks when the bird album is complete, on the last drive to Sæból and when the Christmas star lights up. |
| [Kappalistinn](../src/story-voices/kappalisti.json) | 26 | Rivals speak before and after their challenges on the ladder. |
| [Neonnóttin](../src/saga-beats.ts) | 141 | The seven story units supply the voices for the films, radio calls inside the missions and the return to Road 624. |

## Cast and source

Bettý has 31 synthetic readings of the game script. They use one local Icelandic reference (`clip-2-landscape`) with its supplied transcript. The reference recording, transcript and work files stay outside the game. The family has approved the finished synthetic lines for the noncommercial game and its [public releases](../scripts/release/AGENTS.md).

For the other ten speakers, later lines use the same character’s first synthetic reading as a reference. The table identifies those first performances.

| Character | First selected cue | Model instruction | Seed |
| --- | --- | --- | ---: |
| Árelía | sheep-outro-2 | female, elderly | 3853 |
| Kristján | mow-outro-2 | male, elderly, low pitch | 3055 |
| Guðni | rake-intro-2 | male, elderly | 6153 |
| Una | bale-outro-2 | female, middle-aged | 1955 |
| Mummi | wrap-drive-1 | male, young adult | 8797 |
| Mundi | feed-outro-1 | male, elderly, low pitch | 4117 |
| Mummi Sigurvins | bonfire-intro-1 | male, middle-aged | 8811 |
| Halli í Hrauni | snowmobile-intro-1 | male, middle-aged | 7865 |
| Gummi í Ástúni | snowmobile-intro-2 | male, young adult | 5780 |
| Gauja | snowmobile-outro-1 | female, young adult | 2820 |

Vegavinna's 50 cues (18 December 2026) use audition takes of the same three characters as references: `gummi-6` for Gummi í Ástúni, `brodir-3` for Mummi and `arelia-3` for Árelía, with their transcripts. Each clip was mixed to between −18.3 and −17.1 LUFS integrated with a true peak at or below −2.8 dBTP, in line with the existing clips of each speaker, and stays within its length limit in the mission's text table. `host-roadworks-2` was retired; `host-roadworks-1` is unchanged.

Útvarp Sandur's 37 cues (21 December 2026) are all Mummi Sigurvins, from his audition take `sigurvins-4` (the reference behind `bonfire-intro-1`) with the same model, settings, speed (1.043) and mix. Up to four takes were made per item, and the closest transcript (whisper large, Icelandic fine-tune) under the item's length limit was kept: the worst chosen take differs from its text by 3.7% of the letters. Each clip measures between −18.0 and −17.1 LUFS integrated with a true peak at or below −2.8 dBTP. Nobody has listened to them yet. The files hold the clean voice; the game adds the radio band while they play.

Voice design and synthesis used [OmniVoice by Han Zhu and collaborators](https://github.com/k2-fsa/OmniVoice#voice-design), version 0.2.1, with [model revision c5fdb5c](https://huggingface.co/k2-fsa/OmniVoice/tree/c5fdb5ccb189668d56333f77ba2629f4cd7535f4). The authors list the [model weights under CC BY-NC](https://huggingface.co/k2-fsa/OmniVoice#license). The family game is noncommercial. The model ran locally on macOS using float32, language `is` and 24 sampling steps. The game ships the finished audio and needs no model, account or network connection.

## Mix and playback

The 414 mono MP3 files total 12,627,840 bytes and play for about 20 minutes 28 seconds. They use 24 kHz, 80 kb/s constant bitrate. Bettý’s original 15 encoded cues measured between −17.5 and −17.2 LUFS integrated, with a maximum true peak of −3.2 dBTP. Þyrlubjörgun's 38 cues (Gummi from `snowmobile-intro-2`, Árelía from `sheep-outro-2`) measured between −18.4 and −17.3 LUFS integrated, with a maximum true peak of −3.9 dBTP, and each fits the time its moment in the flight allows.

In the original set of 15 cues, Bettý calls over the [handset](../src/handset.ts) for both beach driving cues, both of her rally lines and the last leg of the Christmas drive. The other ten play in person. Leave room for the radio to open and close. Keep the effects out of the source files. The four activity lines after the introductions never advance the scene or stop the vehicle.

[Playback](../src/story-voice.ts) keeps only the current clip. Útvarp Sandur has its own player beside the story's, and any story or scene line cuts it short. Advancing cancels loading or playback of the previous line. The game can advance to the next caption after a natural ending. The last line waits for the player. A missing clip leaves the captions and controls usable.

The [mixer](../src/sound-studio.ts) routes speech through the effects volume. Pausing, hiding the game or muting effects or master suspends the current dialogue. Leaving an activity clears it. Changing focus stops the old map announcement. During speech the music and engine gains fall to 23% and 32% of their usual values, respectively. These fades leave saved volume settings alone.

## Updating and checking a line

1. Update both readings in the [chapter script](../src/story-book.ts) or the activity's introduction. Check that neither seat assignment contradicts the line.
2. For Bettý, split the existing Icelandic dialogue at sentence boundaries and render three takes per sentence with the same reference. Check the transcripts against the original text. Retake mismatches and review by ear, especially the short questions and place names. Trim repeated breaths without cutting the initial consonants, join the sentences and check the complete cue. For other speakers use their synthetic reference. Use short fades at both ends and measure the encoded result.
3. Replace the corresponding MP3 and its JSON entry together. Put a new mission's cues in its own file, such as `src/story-voices/heli.json`. For a mission that has no file yet, add `<mission>.json` and one import line in its alphabetical place in `src/story-voices/index.ts`, then add the name to `voiceParts`. Chapter files use the chapter ID, phase and one-based line or step number. Map files use `pin-<activity>`. Greetings use `host-<activity>-<number>`. Keep filenames independent of the caption language.
4. Run `npm run check` and `node_modules/.bin/tsx --test test/story-book.test.ts test/story-voice.test.ts test/story-voice-manifest.test.ts`. The [voice tests](../test/story-voice.test.ts) compare the chapter captions and cast with the manifest, check the MP3 frames, and exercise late loads, pauses, skipped lines, retries and map focus.
5. In a disposable profile with networking disabled, move quickly between map markers, pause mid-sentence, swap seats, resume and skip ahead. Check the other caption language and both volume controls. Return to the menu and listen for stale speech.

On 15 December 2026 the macOS audio checks loaded all 97 clips in standalone HTML and through the Electron desktop asset handler. A separate offline playthrough matched the audio bytes and captions of all 15 Bettý cues in chapters 6 and 10, Fuglamyndir, Flugpóstur and Jólaljós. Pause and resume worked during direct speech and a radio call. All 82 other recordings were unchanged.

Two short sentences still merit a listening check after retakes. Automatic transcription split “lánaða” in “Má ég fá ykkur lánaða?” and heard different endings in “Sjáið lundann!” The transcript check cannot determine likeness. Physical speakers and Windows playback have not been assessed.
