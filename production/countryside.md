# A countryside race on Ingjaldssandur

[Play the build](packages.md) · [Watch the promo](sandur.html)

The first cut let a smooth, marked road dominate the view of the farms. The same assumption reached the tyre sounds, garage descriptions and wet-weather reflections. Codex, Fable and Opus reviewed the game and film for details that would pull a local player out of the valley. These changes address the highest-impact findings.

## What changed

| Priority | What a driver noticed | Correction |
| --- | --- | --- |
| 1 | The fields were connected by a highway. | [One surface rule](../src/road-kind.ts) covers the ten countryside circuits and 624. Show wheel tracks in mineral fines, displaced gravel, ragged edges and stone spray. Carry the texture through rain and distance. Mix stone impacts under the tyres. Keep the existing racing physics, speed, assists and records. |
| 1 | Several red tractors had exposed seats. | All five Masseys have steel window supports, side rails and roofs. Heritage and Lowboy have empty openings, chipped paint and oxidation. Superstock, Fjall and Redline keep glass. [Geometry tests](../test/tractor-cab.test.ts) check headroom, window openings and metal supports. |
| 1 | Generic plates were out of place. | Eleven [inscriptions](../src/plates.ts) shuffle once per session, with two repeats across thirteen vehicles. See the [plate tests](../test/plates.test.ts) for the full set. |
| 2 | The airport circuit could give a misleading impression of the old strip. | The [historic surface](../docs/airport.md) was gravel. The airport circuit is the one fictional paved exception. |
| 2 | A player driving in circles heard the bridge joint at 6,102 m. | The sound now follows the actual 624 descent. Free Roam distance cannot trigger it. |
| 2 | Farm boards, a bridge width and the name of the hall were misleading. | The hall board reads Samkomuhúsið. Vorblóm is the association. The bridge over Áin has no blue name signs. The name stays on the map and in directions. Farm names use yellow on blue, following [Vegagerðin’s handbook, §714.2](https://wp-beta.vegagerdin.is/wp-content/uploads/2023/06/handbok-um-umferdarmerki-700-vegvisar-og-thjonustumerki-1.pdf#page=9). |

Two [surveyed gravel drives](../docs/field-notes.md#side-roads) now join 624 at Hraun and Samkomuhúsið. Their widths and tyre wear are estimates. At the hall the mapped lane ends about 14 m north of the modelled door axis.

| Heritage | Lowboy |
| --- | --- |
| ![Heritage in daylight with its roof and weathered cab](../docs/images/squall/heritage.jpg) | ![Lowboy with the steel framing around the empty window openings](../docs/images/squall/lowboy.jpg) |

## What stays fictional

Keep **Flugstöðin Ingjaldssandi** as the Drift event title, **Flugvöllur** as the circuit and **Vorblóms Bikarinn** as the cup. The name of the Drift challenge implies no terminal building. The local inscriptions use the family’s wording, including **Siggi á Sæbóli**. The race banners, paths, cue lights and closed circuit links serve play. The [map sources](../docs/geography.md) and [Brekka notes](../docs/brekka-reference.md) distinguish surveyed features from estimates.

## Before filming another build

Start with Brekka in daylight, then rain, then the approach to the hall. Check that a distant bend still looks unpaved. Listen for grit and watch both wheel tracks. Compare the airport circuit directly. Inspect every cab in a front three-quarter view and from behind. Check that the tracks remain visible on a winter drive from Brekka. Watch the finished movie through the plate cuts and verify the letter shapes and accents in the actual encode.
