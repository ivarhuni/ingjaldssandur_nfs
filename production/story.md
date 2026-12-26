# Hringurinn okkar · Our Lap

“Aron Máni, hvar eigum við að hafa markið?” Great-grandma Adda asks four-year-old Aron Máni where to put the finish line. He points into the field. Three sheep want to race too.

[![Jói Afi and Aron Máni in the family story](../docs/images/next/duo.png)](../media/saman.mp4)

[Watch Saman · 1 min 36 s](../media/saman.mp4) · [Play together](../docs/play-guide.md#aron-and-grandpa) · [Explore the map](#beyond-the-logbook)

Aron and his grandfather Jói spend a year helping around Ingjaldssandur. Kolla the black ewe gets the first page in the driving log Adda Langamma gives them. Each job adds a drawing. When the valley fills with snow, a bow in the book helps Aron find Kolla’s winter feed. At last he gives the signal for the race to Sæból. Bettý waves the flag where everyone is waiting. Adda Langamma shows Jói what Aron drew on the last page. It’s the two of them.

## Playing together

Open **Ævintýri Arons & Afa / Aron & Afi’s Adventures**. On **Hver keyrir? / Who’s driving?**, pick Aron Máni or Jói Afi to drive. The other helps. Open the book at Brekka on the valley map. Start with **Hvar er markið?** for the full story or **För í snjónum** for a winter ride. Hold the accelerator to follow the arrow or steer to take over. A solo player can do both jobs. Two players can [swap roles](../docs/play-guide.md#aron-and-grandpa) in the pause menu. There is no countdown to beat.

**Jói and Aron are silent throughout.** Eleven relatives and friends speak Icelandic. Distant voices crackle over the radio. Leave room for the child playing Aron to answer, point to a gate or count the turns of the bale wrapper.

**Keep rolling.** Drive past the sheep, bales or beach bags. The helper can tap the tool to reach a little farther. Stacking bales, sorting bags and handing over the wood start automatically when you arrive. Tap to help finish sooner.

| Help Kolla over the brook | Wrap her winter feed |
| --- | --- |
| ![Three sheep wait for a stepping stone](../docs/images/saga/kolla.jpg) | ![The last bale gets a red bow](../docs/images/saga/bale.jpg) |

Each chapter pairs a drive with an illustrated game. Either player can tap a target or press the pictured control. Let go of the accelerator first if it was held during the drive. Pause keeps every step. Choose **Spila leikinn aftur / Play this again** to repeat the game without restarting the chapter.

The ten chapters contain 21 driving steps and 58 lines in each language. The book remembers each unfinished job’s next target on this device. An unfinished illustrated game starts over when you return. Completed chapters keep their souvenirs on replay.

| Chapter | What the player does | Drawing in the log |
| --- | --- | --- |
| 1 · Hvar er markið? | Call three sheep in the field at Brekka and guide them to the pen. | Kolla kind |
| 2 · Sláttur á Brekku | Mow three strips in the red Massey and park by the barn. | Grasstrá |
| 3 · Vegur úr heyi | Rake three long rows of hay and return to the barn. | Heyvisk |
| 4 · Hjól handa Kollu | Bale the rows and head back for Una’s pancakes. Aron sees three wheels for Kolla’s car. | Upprúlluð pönnukaka |
| 5 · Vetrarpakkar | Wrap three bales and stack them for winter. | Slaufa handa Kollu |
| 6 · Varadekkið | Borrow Bettý’s Land Rover, collect three bags of beach litter and match each find to a bag. Watch for seals. | Ljós skel |
| 7 · Pakkinn hennar Kollu | Fetch hay at Brekka and fill three racks. Look for Kolla at the first one. | Ullarlagður |
| 8 · Kakó undir stjörnum | Deliver two bundles of clean wood to the adults near Samkomuhúsið. Drive to the lookout for the bonfire and the aurora. | Kakóskegg |
| 9 · För í snjónum | Jump through five snowy gates. Tap in midair to light the sky gold. Return to Hraun for Gauja’s flag. | Fáninn hennar Gauju |
| 10 · Þar sem allir bíða | Opens when all ten signs are lit and the bridge glows. In snow: cross the bridge over Áin, follow seven gates on Road 624 and finish at Sæból. | Við afi |

## Family resemblance

[![Jói Afi and Aron Máni in their racing portraits](../docs/images/next/portraits.png)](../src/driver-art.ts)

Jói Afi is 62 and clean-shaven, with a wave of brown hair and creases at the corners of his eyes. Aron Máni is four and big for his age, with blue eyes and his grandfather's wave in golden blond. Look for the tiny gap in Jói's front teeth in the [3D close-ups](../src/story-faces.ts). Aron smiles with his mouth closed and shows a neat row of small teeth when he waves or grins. Jói wears red. Aron's jacket has a knitted yoke, and he has a [kit in different colours](../src/story-suits.ts) for each chapter and one more for Kubb.

## Family and fiction

The family supplied the relationships. Jói Afi is Jóhannes. He and his grandson are both from Brekka. Kristján and Adda Langamma are Jói’s parents, Aron Máni’s langafi and langamma. The story gives Kristján no surname. The [racing roster](../docs/play-guide.md#choose-a-build) includes two drivers called Kristján, as well as Eyrún Mamma and Logi Bróðir. Guðmundur, Jói’s brother, is Mummi. Jói’s friend with the guitar is Mummi Sigurvins.

In the family’s story, Bettý at Sæból is the only person who stays in the valley year-round. She lends her Land Rover and hosts the finish. The brothers Guðni and Mundi are older farmers in their sixties or seventies. Una is their sister. Halli í Hrauni and his fair-haired sister Gauja host the snow course. Gummi í Ástúni helps with the machinery. The dialogue, Kolla, the drawings, the visits and the festival are invented for the game.

The [valley notes](../docs/geography.md) and [Brekka references](../docs/brekka-reference.md) describe the setting. The working barn as a garage, field layout, sheep pen, hay racks, collection points, bonfire site, snow course and rally gates are creative interpretations. They make no claims about real events, waste services, access or winter travel. The adults handle the vehicles, tools and fire. Aron calls the sheep, spots the route, counts turns and gives the start signal. Litter goes to the skip. The player hands the adults clean wood and watches the fire from a separate stop.

## Reproducing the checks

Run `node_modules/.bin/tsx --test test/story-{book,play,age,afi-art,suits,crew,games,beach-clean,snow-arc,atlas}.test.ts` from the project root in zsh. These checks cover both languages, silent leads, character art, costumes, saves and replays. The driving tests run every chapter on the game terrain at 30, 60 and 120 Hz. A playtest with a child is still needed to judge how the controls feel.

For a hands-on check, start with a disposable profile. Call the first sheep, leave, switch languages and resume. The next target should be the second sheep. Finish, replay, then return to the shelf and check the souvenir. In chapter eight, the last task should only take the player to the lookout. Chapter ten should be shut, with a dark bridge on its page, until the tenth sign is lit; then it is driven in snow and the first gate should come after the bridge.

The [bilingual script](../src/story-book.ts) defines the two leads and eleven speakers in `StoryPerson`. The `StorySpeaker` type excludes Jói and Aron from dialogue in both languages. The [routes and saves](../src/story-play.ts) use stable chapter IDs. The two Fable and two Opus proposals informed the field haircut, pancake, hay parcels, cocoa, logbook and return of the same sheep in winter. The playable sequence follows the actual jobs and closes at Bettý’s finish line.

## Beyond the logbook

[One list](../src/shelf/list.ts) holds every adventure: the ten chapters, the fourteen visits of the map and the missions with a folder of their own. The shelf, its counter and what is offered next all read it, and `test/shelf.test.ts` fails when an adventure is missing from it. After a build, `node scripts/check-shelf.mjs` counts the presses from home and walks every card, and `--open` starts each adventure and comes back to its card.

The 14 pictures on the [playable map](../docs/images/saga/valley.png) group into eleven roadside stops. Drive there follows the 624 landscape. Turnouts, meadow links, signs and the compressed paths between the farms are creative interpretations. The vehicle changes at arrival. A completed visit marks the map and lights the corresponding roadside sign. A single star for the logbook needs all ten chapters.

Ten neon signs gather the book and the visits into [ten parts](../src/saga-chapters.ts). The family holds the pedal to pull a lever or cord at the first nine sites. The wheels light the last sign on the bridge. [One small save](../src/neon-save.ts) remembers which signs are lit. The [signs](../src/neon-signs.ts) are invented. They stand on the farms, the lane to Brekka, the old strip, Guðnabúð and the bridge, and they move no fence, prop or racing line. The tubes are two instanced draws for the whole valley, with no real lights and no extra render pass. After a build, `node scripts/check-neon.mjs` checks the first lever solo and all ten sites with two players.

The [family car](../src/saga-dress.ts) earns a lamp on the first finish of each of the ten book pages and fourteen valley visits. The [lamp record](../src/saga-car.ts) preserves the order across both books. Older saves fill the bars in chapter order. Six, twelve, eighteen and twenty-four lamps change the CX-30's appearance without changing its handling. Films can scrub the same lights without changing the family's record.

The [old airstrip](../docs/airport.md) is the starting point for three flying adventures. The rescue site, air mail routes, landing aids and tractor-powered flying machine are inventions. During testing one player flew while the other searched for two loads, operated the winch, dropped mail and flew a ribbon through the gusts. All 19 jobs and all three landings completed. Players can swap roles in the pause menu. A pilot who releases the controls can wait for the next prompt safely.

In **Þyrlubjörgun**, Gummi í Ástúni waits on the airstrip apron beside his three-wheeled red Massey after a rear wheel rolled down to the sand at Sæbólsvík. Aron Máni and Jói Afi fly the red rescue helicopter out through boost gates, sweep the beach with the light (startling a puffin first), winch the wheel up in three counted pulls and bring it back so the tractor starts. Adda Langamma then calls over the radio because Kolla’s lamb is stuck on a gravel bar in Áin; they follow the river low, lift the lamb in a basket to Brekka’s home field and finish with a victory lap and a counted landing on the pad. The runaway wheel, the stranded lamb, Gummi’s Massey parked at the airstrip, the landing pad in Brekka’s home field and the storybook-size puffin are creative interpretations. Nobody and no animal is hurt or in danger.

The Christmas drive includes four stops and 32 musical rounds. The open trails have 28 goals across the quad, six-wheeler and snowmobile. The three farm teams in Kubb and the lummur in the barn at Ástún have their own saves. Fishing returns each catch to Áin. The bird hunt uses a camera. Jói and Aron leave the bonfire to the grown-ups and take the litter to a sorting skip.

The gathering at Ástún in [this photograph](https://www.flickr.com/photos/olafur/6010344830/in/album-72157627344305752) inspired the timber, corrugated walls and hanging lamp of the kitchen. The room is an interpretation. The photo caption does not identify the building.

## Driver name

New racing profiles start with Aron Máni in the CX-30. Story saves the driver, player count and plate [separately](../src/story-seats.ts). Without a saved Story choice, Aron drives unless Jói is the selected racing driver. Jói Afi and Mummi keep their driver IDs. [Family presets](../src/plates.ts) use their current names. Older versions could not distinguish an identical typed inscription from a preset. New personal inscriptions keep their spelling and capitals.
