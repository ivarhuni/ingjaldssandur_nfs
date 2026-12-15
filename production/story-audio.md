# Icelandic voices for Aron og afi

Aron Máni and afi Jói have no spoken lines. Eleven supporting characters address them. The same Icelandic performances play with Icelandic or English captions. Directions work with either player driving, even when the players swap seats mid-chapter. Aron still gives the signal for the final race.

The [voice manifest](../src/story-voices/manifest.json) lists the speaker, Icelandic words, decoded duration in seconds and MP3 file for each cue.

| Where | Clips | When they play |
| --- | ---: | --- |
| [Hringurinn okkar](story.md) | 58 | The opening, driving instructions and ending of each of the ten chapters. A new target within the same task leaves the voice alone. |
| [Valley map](../src/story-atlas.ts) | 14 | Árelía announces each activity and place after focus rests on its marker for 280 ms. |
| [Flights](../src/flight-routes.ts) | 6 | Gummi í Ástúni introduces Þyrlubjörgun, Bettý introduces Flugpóstur and Mummi introduces Heyflug. Each host has two lines before takeoff. |
| [Other adventures](../src/saga.ts) | 15 | Opening greetings for ten activities. Christmas has three lines and roadworks has two. A saved Kubb match uses the current opposing captain. Later hints in these activities remain on screen. |

## Cast and source

Each voice began as a new synthetic reading of one line. The table identifies that first selected performance for each character. Later lines used the same character’s synthetic reading to keep the voice consistent. No recordings of family members or other real people were supplied to the model.

| Character | First selected cue | Model instruction | Seed |
| --- | --- | --- | ---: |
| Árelía | sheep-outro-2 | female, elderly | 3853 |
| Kristján | mow-outro-2 | male, elderly, low pitch | 3055 |
| Guðni | rake-intro-2 | male, elderly | 6153 |
| Una | bale-outro-2 | female, middle-aged | 1955 |
| Mummi | wrap-drive-1 | male, young adult | 8797 |
| Bettý | rubbish-outro-2 | female, elderly | 1953 |
| Mundi | feed-outro-1 | male, elderly, low pitch | 4117 |
| Mummi Sigurvins | bonfire-intro-1 | male, middle-aged | 8811 |
| Halli í Hrauni | snowmobile-intro-1 | male, middle-aged | 7865 |
| Gummi í Ástúni | snowmobile-intro-2 | male, young adult | 5780 |
| Gauja | snowmobile-outro-1 | female, young adult | 2820 |

Voice design and synthesis used [OmniVoice by Han Zhu and collaborators](https://github.com/k2-fsa/OmniVoice#voice-design), version 0.2.1, with [model revision c5fdb5c](https://huggingface.co/k2-fsa/OmniVoice/tree/c5fdb5ccb189668d56333f77ba2629f4cd7535f4). The authors list the [model weights under CC BY-NC](https://huggingface.co/k2-fsa/OmniVoice#license). This production is for the family's private, noncommercial game. The model ran locally on macOS using float32, language `is` and 24 sampling steps. The game ships the finished audio and needs no model, account or network connection.

## Mix and playback

The 93 mono MP3 files total 3,505,440 bytes and about 5 minutes 43 seconds. They use 24 kHz, 80 kb/s constant bitrate. The finished clips measured between −18.3 and −17.1 LUFS integrated, with a maximum true peak of −2.7 dBTP.

[Playback](../src/story-voice.ts) keeps only the current clip. Advancing cancels loading or playback of the previous line. The game can advance to the next caption after a natural ending. The last line waits for the player. A missing clip leaves the captions and controls usable.

The [mixer](../src/audio.ts) routes speech through the effects volume. Pausing, hiding the game or muting effects or master suspends the current dialogue. Leaving an activity clears it. Changing focus stops the old map announcement. During speech the music and engine gains fall to 23% and 32% of their usual values, respectively. These fades leave saved volume settings alone.

## Updating and checking a line

1. Update both readings in the [chapter script](../src/story-book.ts) or the activity's introduction. Check that neither seat assignment contradicts the line.
2. Use the character’s synthetic voice and review the whole new take against the Icelandic text. Listen for cut-off second sentences and check personal names, place names and tractor names. Use short fades at both ends and measure the encoded result.
3. Replace the corresponding MP3 and manifest entry together. Chapter files use the chapter ID, phase and one-based line or step number. Map files use `pin-<activity>`. Greetings use `host-<activity>-<number>`. Keep filenames independent of the caption language.
4. Run `npm run check` and `node_modules/.bin/tsx --test test/story-book.test.ts test/story-voice.test.ts`. The [voice tests](../test/story-voice.test.ts) compare the chapter captions and cast with the manifest, check the MP3 frames, and exercise late loads, pauses, skipped lines, retries and map focus.
5. In a disposable profile with networking disabled, move quickly between map markers, pause mid-sentence, swap seats, resume and skip ahead. Check the other caption language and both volume controls. Return to the menu and listen for stale speech.

On 14 December 2026, isolated macOS audio tests loaded and started all 93 clips in a standalone HTML build and an Electron build using the desktop asset handler. The opening line measured about 7 dB above the road and engine signal in a full-throttle CX-30 sample at 18 m/s. This measures the audio graph. Physical speakers and Windows playback still need a listening check.
