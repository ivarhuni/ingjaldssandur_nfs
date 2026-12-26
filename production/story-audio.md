# Icelandic voices for Aron og afi

Aron Máni and afi Jói have no spoken lines. Fourteen supporting characters address them. The same Icelandic performances play with Icelandic or English captions. Directions work with either player driving, even when the players swap seats mid-chapter. Aron still gives the signal for the final race.

Each mission keeps its voice cues in its own JSON file in [src/story-voices](../src/story-voices/), and [index.ts](../src/story-voices/index.ts) merges them. Every entry lists the speaker, Icelandic words, decoded duration in seconds and MP3 file for one cue. [manifest.json](../src/story-voices/manifest.json) holds 90 of the 97 cues recorded before the split; Þyrlubjörgun's two greetings moved to `heli.json` when they were recorded again, and `host-roadworks-2` and `host-bakery-1` were retired with others that nothing played. `heli.json`, `roadworks.json` and `lummur.json` hold the new cues for those missions. A cue ID may appear in only one file. The game refuses to load a duplicate, and the [manifest test](../test/story-voice-manifest.test.ts) fails on one.

| Where | Clips | When they play |
| --- | ---: | --- |
| [Hringurinn okkar](story.md) | 58 | The opening, driving instructions and ending of each of the ten chapters. A new target within the same task leaves the voice alone. |
| [Valley map](../src/story-atlas.ts) | 14 | Adda Langamma announces each activity and place after focus rests on its marker for 280 ms. |
| [Flights](../src/flight-routes.ts) | 25 | Gummi í Ástúni introduces Þyrlubjörgun, guides the flight over the radio and closes the rescue at Brekka, while Adda Langamma calls over the radio for Kolla’s lamb and guides its rescue home. Bettý introduces Flugpóstur and speaks after the last mail delivery, and Mummi introduces Heyflug. |
| [Vegavinna](../src/roadworks-voice.ts) | 2 | Gummi í Ástúni says after the first look at the slide what the rain has done, and at the end that the road is open. Nobody speaks while the players work. |
| [Baka lummur í Ástúni](../src/bakery-words.ts) | 7 | Gummi í Ástúni says why they are made, what goes into the basin, butter, when to turn them, the toss, what goes on top and whom the first one is for. |
| [Útvarp Sandur](../src/radio-items.ts) | 37 | Mummi Sigurvins hosts the valley radio on drives between missions and in Free Roam: three idents, a farm advert for each lit place, racing news, ghost news and weather. He opens a drive or speaks between two songs, never over a song's first ten seconds, and stops at once for any other voice. |
| [Other adventures](../src/saga.ts) | 23 | Opening greetings for the activities. A saved Kubb match uses the current opposing captain, and he also speaks when it is won. Bettý speaks when the bird album is complete, on every drive to the Christmas lights and when the star lights up; the trail rides and Heyflug end with a line of their own host. |
| [Tasks on the strip](../src/saga.ts) | 35 | The host of the page says a new task once, when it is not already said by the page's own line and nobody has spoken for eight seconds; also the title of every drawn page, the levers, the three birds and the tasks of the two flights. |
| [Smalað í réttina](../src/shepherd-words.ts) | 12 | Kristján over the handset: one line a scene, and the last two tasks. |
| [Ljósin á Sæbóli](../src/plough-play.ts) | 6 | Bettý over the handset and at her door. In the story she ends with `s09-mid-1`. |
| [Kassabíll](../src/missions/kassabill/lines.ts) | 20 | The children of the soap-box race, and Kristján who names each find on the bench. |
| [Veiðiferð](../src/fishing-words.ts) | 3 | The start, the salmon that goes back and the pan. |
| [Missions that wait outside the menu](../src/missions/index.ts) | 36 | Dregið í dilka 2, the cake over the mountain 8, the Christmas submarine 2, the sweater 3, motocross 2, the wind men 3 and the three washing days 16. |
| [Moka fjárhúsin](../src/missions/moka/words.ts) | 7 | Adda Langamma, Una and Guðni: at most six lines in the two parts, Una's only on every second visit. |
| [The celebration](../src/party/words.ts) | 20 | Una, Gummi í Ástúni, Bettý and Halli í Hrauni count one, two, three, one word a throw, and say a line when the two have gone past the blanket or stand there again. |
| [Kappalistinn](../src/story-voices/kappalisti.json) | 26 | Rivals speak before and after their challenges on the ladder. |
| [Rescue crew](../src/rescue-lines.ts) | 9 | Blær, Garpur and Talía say one line on the way in. |
| [Neonnóttin](../src/saga-beats.ts) | 141 | The seven story units supply the voices for the films, radio calls inside the missions and the return to Road 624. |
| [What the story asks on the way](../src/story-voices/story.json) | 3 | Why the lights are lit, the radio in the hut on the heath, and the question where Kolla is. |

## Cast and source

Bettý has 31 synthetic readings of the game script. They use one local Icelandic reference (`clip-2-landscape`) with its supplied transcript. The reference recording, transcript and work files stay outside the game. The family has approved the finished synthetic lines for the noncommercial game and its [public releases](../scripts/release/AGENTS.md).

For the other ten speakers, later lines use the same character’s first synthetic reading as a reference. The table identifies those first performances.

| Character | First selected cue | Model instruction | Seed |
| --- | --- | --- | ---: |
| Adda Langamma | sheep-outro-2 | female, elderly | 3853 |
| Kristján | mow-outro-2 | male, elderly, low pitch | 3055 |
| Guðni | rake-intro-2 | male, elderly | 6153 |
| Una | bale-outro-2 | female, middle-aged | 1955 |
| Mummi | wrap-drive-1 | male, young adult | 8797 |
| Mundi | feed-outro-1 | male, elderly, low pitch | 4117 |
| Mummi Sigurvins | bonfire-intro-1 | male, middle-aged | 8811 |
| Halli í Hrauni | snowmobile-intro-1 | male, middle-aged | 7865 |
| Gummi í Ástúni | snowmobile-intro-2 | male, young adult | 5780 |
| Gauja | snowmobile-outro-1 | female, young adult | 2820 |

The rescue crew's voices were designed the same way on 23 December 2026, from a sentence of their own: Blær (captain, about 60) *male, elderly, low pitch*, Garpur (winch man, about 35) *male, young adult*, Talía (winch operator, about 30) *female, young adult*. Several designs were spoken, the one with the right pitch, liveliness and the cleanest words was kept, and Blær and Garpur were made 16% larger by resampling. The recipe is one entry per character in the lab's `cast.json`; no recording of a person was used.

Vegavinna keeps two of its 50 cues of 18 December 2026 (`host-roadworks-1` and `roadworks-open`, both `gummi-6`, between −18.3 and −17.1 LUFS integrated with a true peak at or below −2.8 dBTP); the others went out on 23 December, when nobody speaks any more while the players work.

The words of Baka lummur í Ástúni are of 24 December 2026: the seven `lummur-*` (`gummi-6`'s character, Gummi í Ástúni), `pin-bakery` (Adda Langamma), `radio-ad-2` (Mummi Sigurvins) and `s05-open-5` (Gauja), made the same way as every later line. They measure between −18.0 and −17.4 LUFS integrated with a peak at or below −3.9 dBFS. One word is weaker than it should be: the ll of *Allar* in `lummur-toss` (fault 0.23). Nobody has listened to them yet.

Útvarp Sandur's 37 cues (21 December 2026; those that were spoken again later, `radio-ad-2` among them, on 24 December) are all Mummi Sigurvins, from his audition take `sigurvins-4` (the reference behind `bonfire-intro-1`) with the same model, settings, speed (1.043) and mix. Up to four takes were made per item, and the closest transcript (whisper large, Icelandic fine-tune) under the item's length limit was kept: the worst chosen take differs from its text by 3.7% of the letters. Each clip measures between −18.0 and −17.1 LUFS integrated with a true peak at or below −2.8 dBTP. Nobody has listened to them yet. The files hold the clean voice; the game adds the radio band while they play.

Voice design and synthesis used [OmniVoice by Han Zhu and collaborators](https://github.com/k2-fsa/OmniVoice#voice-design), version 0.2.1, with [model revision c5fdb5c](https://huggingface.co/k2-fsa/OmniVoice/tree/c5fdb5ccb189668d56333f77ba2629f4cd7535f4). The authors list the [model weights under CC BY-NC](https://huggingface.co/k2-fsa/OmniVoice#license). The family game is noncommercial. The model ran locally on macOS using float32, language `is` and 24 sampling steps. The game ships the finished audio and needs no model, account or network connection.

## Double consonants

Icelandic keeps *bakaði* and *bakkaði*, *Hali* and *Halli* apart by length and by what happens before the consonant. The voice model learned that badly: against a native Icelandic reading voice saying the same 414 lines, its double consonants lasted about 70% as long, *ekki* often lost its breath and *veggur* its silence. The rules, in the words a listener would use:

| Written | Sound | Example | What must be heard |
| --- | --- | --- | --- |
| pp tt kk | breath, then a closed stop | ekki [ɛhcɪ], upp, rétt | the vowel is cut short, a puff of breath, a silence |
| bb dd gg | long stop without breath | veggur [vɛkːʏr], Adda, labba | the vowel is cut short, a long silence, no breath |
| ll | t and l in one | fjall [fjatl], alla, Kolla, bolla, fallegt | a short stop that opens at the side of the tongue |
| ll in pet names and loans | long l | Halli, Halló, Corolla, rúlla | no stop at all |
| nn after á é í ó ú ý æ au ei ey | t and n in one | einn [eitn], steinn, Sveinn | a stop that opens through the nose; the article stays plain (*brúnni*) |
| nn mm ss rr ff | the same sound held | amma, finna, hress, kyrr | a short vowel, a long consonant |
| the unstressed article and endings | plain | vagninn, sinni, bænum | length is free |
| llt nnt mmt kkt before t | short and voiceless | allt, vannst | one sound |
| two words that meet | two sounds | Neonnóttin | nothing |

Sources: Eiríkur Rögnvaldsson, [Icelandic Phonetic Transcription](https://eirikur.hi.is/ipv.pdf); Flego and Berkson, [A Phonetic Illustration of the Sound System of Icelandic](https://scholarworks.iu.edu/journals/index.php/iulcwp/article/download/30216/35407/75263), whose table 4 has *krapa* with 187 ms of vowel and 149 ms of consonant against *krabba* with 89 and 213; the 2025 NoDaLiDa study of [length in Icelandic speech](https://aclanthology.org/2025.nodalida-1.56.pdf), where the share of the vowel tells *-ala* from *-alla* in 98% of cases.

The caption always keeps the right spelling. Only the text given to the voice model changes: *ekkki* brings back the breath, *Hal-li* and *Mum-mi* hold the sound, *kadlar* closes the ll. bb, dd and gg stay as they are, since kk would add a breath that is wrong.

[test/voice-doubles.json](../test/voice-doubles.json) holds the measured vowel, breath, closure and length of every double consonant in every recording, tied to the bytes of its MP3. The [test](../test/voice-doubles.test.ts) fails when a recording is replaced without being measured, when a critical word goes wrong, or when more lines are faulty than before.

## The children

Eight children laugh, giggle, squeal, shout *Jibbí!* and say *Vá!*: Vala, Vésteinn, Sóley, Gísli, Dísa and Bjössi of the soap-box race, Viðar (4) and Ragnar Flóki (2). Their 40 clips lie in [src/kid-voices](../src/kid-voices/) and are ordinary scene sounds: `ctx.prepareCue?.('kid-disa-laugh')` while the place is made, then `ctx.sceneCue?.('kid-disa-laugh',{pan,distance})`. The voices are designed; no child was recorded. A child never says more than one word.

## Mix and playback

The 476 mono MP3 files total 13,598,880 bytes and play for about 22 minutes. They use 24 kHz, 80 kb/s constant bitrate. Bettý’s original 15 encoded cues measured between −17.5 and −17.2 LUFS integrated, with a maximum true peak of −3.2 dBTP. Þyrlubjörgun's 38 cues (Gummi from `snowmobile-intro-2`, Adda Langamma from `sheep-outro-2`) measured between −18.4 and −17.3 LUFS integrated, with a maximum true peak of −3.9 dBTP, and each fits the time its moment in the flight allows.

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
