# Game code

The owner's rulings on the game itself. The linked doc owns the detail of each topic.

| Topic | Read first |
| --- | --- |
| Story mode | [production/story.md](../production/story.md), [production/story-audio.md](../production/story-audio.md) |
| Kassabíla Karmageddon | [production/karmageddon.md](../production/karmageddon.md) |
| Circuits, cup, items | [production/racing.md](../production/racing.md), [docs/tracks.md](../docs/tracks.md) |
| Drivers, garage, Brekka | [DESIGN.md](../DESIGN.md), [docs/brekka-reference.md](../docs/brekka-reference.md) |
| Controls, music | [docs/controls.md](../docs/controls.md), [docs/music.md](../docs/music.md) |

## Menus and text

- Vorblóms Bikarinn and story mode are the main modes. List them first in the menu and set them apart from the rest.
- One player is the default. Ask for one or two players right after the mode is chosen and before that mode's settings.
- Menus, settings and the garage are animated, never dead still: rims spin on an idle car and screens flow into each other.
- Design and critique UI with the impeccable skill. Keep the menu's established look and feel.
- Write the Icelandic of the farm: a hayfield is mown, "slá tún", never "klippa tún".
- Translate visible and accessible names with `src/i18n.ts`. Keep IDs and saved data language-independent.
- The arena mode is "Kassabíla Karmageddon" in Icelandic and "Karmageddon" in English.
- The menu opens with Riders on the Storm, audible within a second of launch.

## Cast

- Aron Máni and Jói Afi never speak. Other characters talk to them.
- Never label anyone "main character" on screen.
- Driver names are those in `src/driver-roster.ts`. Do not bring back Jói á Brekku, Mummi Bróðir or Kölski.
- Keep the family on the top row of the driver picker.
- Aron Máni stands at most 120 cm and Jói Afi 175 cm. Keep Aron's eyes natural in size and his look a child's, not a baby's. The owner has sent back big eyes twice.

## Play

- Circuit racing follows Mario Kart: items, drift boosts and booster lanes, with an item or a boost about every 5 to 10 seconds.
- Every circuit is 2 to 3 times the length of its layout in release v1.3.0 (16 December 2026) and carries 5 to 10 set-pieces such as loops, jumps, ramps, road splits and water.
- Items and weapons are big and flashy: real weapons such as bazookas and guns, and a showy reveal on pickup.
- Sound must never feel low-budget. Impacts, explosions and items boom on every track. Between them it is calm: no held, gliding, wobbling or repeating tones, no whine or whistle over an engine, nothing that sounds like a siren or an alarm (owner, 23 December 2026: "makes the game insanely hard to play and focus").
- No birds or other creatures lead, follow, lift, cheer or call to a driving player, in any mode (owner, 23 December 2026). Birds stay far off in the landscape and in the missions that are about them.
- In Kassabíla Karmageddon the cars are very durable. Only some elements break, and the player can always tell which by a glow, an outline or another consistent signal.
- Story mode keeps moving. Let the player pick things up on the move and hear the next mission while driving, rather than stopping the vehicle. Improving an existing mission is as welcome as adding one.
- Every mission is one plain sentence a four-year-old would say ("við bökum lummur"), in a few steps with one goal, one sign and one key at a time. Finish a mission or leave it out.
- Story mode gets the same ambition as the circuits. Every mission shows and tells the player what to do with voice instructions, hints and suggestions, and rewards them with big animations and a finisher. Flying must feel great.
- Aircraft, snowmobiles, tractors and every other vehicle that is not a car look as good as the cars. The default aeroplane is a Second World War Spitfire.
- Driver stats use tiers S, A, B and C. Aron Máni and Jói Afi are S and Aron is the strongest. Keep the gaps small enough that a C-tier driver can beat Aron. Vehicles have different stats that stay compatible with each other.

## Graphics

- High is the default preset. Spend its budget on looks: detail, particles, weather and no grain. 100 to 120 FPS on the owner's Mac is enough.
- Off the circuits the valley must look breathtaking, above all from the air. Aim for 2026 AAA graphics and improve them step by step.
- Assume Windows PCs close to gaming PCs. Do not trade looks for Windows frame rate.
