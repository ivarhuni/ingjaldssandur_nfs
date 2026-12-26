# Need For Speed: Ingjaldssandur

Drift past Brekka in a red Massey or take to the skies with Aron Máni and Jói Afi.

[Install on Mac or Windows](docs/install.md) · [How to play](docs/play-guide.md) · [Controllers and wheels](docs/controls.md) · [Build from source](#build-and-test)

| [▶ Saman · Story · 1m 36s](media/saman.mp4) | [▶ Á fullri ferð · Racing · 1m 27s](media/a-fullri-ferd.mp4) |
| --- | --- |
| [![Aron and Jói fly over the valley](docs/images/next/story.jpg)](media/saman.mp4) | [![Two cars airborne above the beach at sunset](docs/images/next/race.jpg)](media/a-fullri-ferd.mp4) |

## Start playing

The game opens in Icelandic. Choose **English** at the top right.

- **[Æfingasvæði · Training Ground](docs/play-guide.md#training-ground)** teaches drifting and items with 15 stars to collect.
- **[Ævintýri Arons & Afa · Aron & Afi’s Adventures](docs/play-guide.md#aron-and-grandpa)** comes first in the menu and starts at Brekka. Answer **Hve margir spila?** (one or two players), pick who drives at **Hver keyrir?** and choose an adventure from the shelf or the map.
- **[Vorblóms Bikarinn · Cup](docs/play-guide.md#circuit-racing)** puts 12 drivers on the grid. Pick three of the [11 circuits](docs/tracks.md) and race three laps on each.

| [Choose a driver and plate](docs/play-guide.md#driver-and-number-plate) | [Collect flight badges over a jump](docs/play-guide.md#circuit-racing) |
| --- | --- |
| [![The 15 drivers with Aron Máni selected](docs/images/harvest/drivers.jpg)](docs/play-guide.md#driver-and-number-plate) | [![A red Mazda lines up for a jump at Brekka](docs/images/harvest/items.jpg)](docs/play-guide.md#circuit-racing) |

[Free Roam](docs/play-guide.md#free-roam) · [Drift](docs/play-guide.md#drift) · [Karmageddon](docs/play-guide.md#karmageddon) · [Pass & play](docs/play-guide.md#pick-a-race) · [Local circuit racing for 2–12](docs/play-guide.md#local-multiplayer) · [Graphics](docs/play-guide.md#graphics) · [Music](docs/music.md)

## Build and test

Use Node 22.12+ and npm. Run these commands from the project root to play on desktop.

```sh
npm ci
npm start
```

Run `npm run dev` for a browser preview or `npm run check && npm test` for type checks and tests.

[Make installers](docs/desktop.md#build-and-verify) · [Test commands](docs/play-guide.md#build-and-test) · [Build notes](production/packages.md) · [Design](DESIGN.md) · [Map sources](docs/geography.md)
