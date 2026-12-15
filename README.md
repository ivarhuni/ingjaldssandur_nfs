# Need For Speed: Ingjaldssandur

Drift past Brekka in a red Massey or take to the skies with Aron Máni and Jói Afi.

[Install on Mac or Windows](docs/install.md) · [How to play](docs/play-guide.md) · [Controllers and wheels](docs/controls.md) · [Build from source](#build-and-test)

| [▶ Saman · Story · 1:36](media/saman.mp4) | [▶ Á fullri ferð · Split-screen racing · 1:36](media/a-fullri-ferd.mp4) |
| --- | --- |
| [![Aron Máni waves the chequered flag with Jói Afi at sunset](docs/images/next/story.jpg)](media/saman.mp4) | [![A red CX-30 launches off the gravel at Brekka](docs/images/next/race.jpg)](media/a-fullri-ferd.mp4) |

## Start playing

The game opens in Icelandic. Choose **English** at the top right.

- **Skiptur skjár · Split screen** starts a quick race for two. For a three-race Cup, choose **Vorblóms Bikarinn → Skiptur skjár**. Player 1 drives on top, Player 2 below. Use two controllers, one controller and a keyboard, or share the keyboard with WASD and the arrow keys.
- **[Æfingasvæði · Training Ground](docs/play-guide.md#training-ground)** teaches drifting and items with 15 stars to collect.
- **[Saga · Story](docs/play-guide.md#aron-and-grandpa)** starts at Brekka. Pick one or two players at **Hver keyrir?** and open the map.
- **[Vorblóms Bikarinn · Cup](docs/play-guide.md#circuit-racing)** puts 12 drivers on the grid. Pick three of the [11 circuits](docs/tracks.md) and race three laps on each.

| [Choose a driver and plate](docs/play-guide.md#driver-and-number-plate) | [Collect flight badges over a jump](docs/play-guide.md#circuit-racing) |
| --- | --- |
| [![The 15 drivers with Aron Máni selected](docs/images/harvest/drivers.jpg)](docs/play-guide.md#driver-and-number-plate) | [![A red Mazda lines up for a jump at Brekka](docs/images/harvest/items.jpg)](docs/play-guide.md#circuit-racing) |

[Free Roam](docs/play-guide.md#free-roam) · [Drift](docs/play-guide.md#drift) · [Karmageddon](docs/play-guide.md#karmageddon) · [Pass & play](docs/play-guide.md#pick-a-race) · [Local circuit racing for 2–12](docs/play-guide.md#local-multiplayer) · [Graphics](docs/play-guide.md#graphics) · [Music](docs/music.md)

The offline soundtrack includes 24 songs. Some have explicit lyrics. Switch off **Lagalisti leiksins / Game playlist** in the music settings for the instrumental score.

## Build and test

Use Node 22.12+ and npm. Run these commands from the project root to play on desktop.

```sh
npm ci
npm start
```

Run `npm run dev` for a browser preview or `npm run check && npm test` for type checks and tests.

[Make installers](docs/desktop.md#build-and-verify) · [Test commands](docs/play-guide.md#build-and-test) · [Build notes](production/packages.md) · [Design](DESIGN.md) · [Map sources](docs/geography.md)
