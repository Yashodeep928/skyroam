# Geographical rendering prototype report

## Corrective diagnosis (15 December 2026)

The application had no `.env` provider configuration. `SatelliteTerrainProvider`
therefore reported itself as unavailable and `selectProvider` resolved both Auto
and Satellite requests to the OpenFreeMap vector style. That style paints opaque
land-use and land-cover polygons, so the result could not contain photographed
ground. The separate regional Three.js renderer also intentionally creates an
opaque procedural terrain mesh; it is now labelled as procedural and is not a
satellite fallback.

The streaming MapLibre renderer did already request a real Terrarium DEM and its
Three.js layer only contains the avatar/effects, not a ground plane. MapLibre and
the avatar are synchronized in Web Mercator coordinates. OSM vector building
footprints were already extruded, but their height is estimated when source tags
are missing; they are not scanned 3D buildings.

## MapTiler satellite provider

Satellite mode reads `VITE_MAPTILER_API_KEY` and loads MapTiler's Satellite
TileJSON endpoint directly in MapLibre. The key is never hardcoded or logged.
If it is absent, Satellite mode stays on a black failure surface, displays an
explicit credential error and does not substitute vector or procedural ground.

The satellite style hides all opaque vector land, water and road layers. Only OSM
building extrusions remain above the imagery. Imagery is no longer replaced by
procedural colours at night; the night treatment is a display filter.

MapTiler and its data contributors are credited through the raster source and
MapLibre attribution control.

Reviewed 15 December 2026. Provider terms, coverage and prices can change;
re-check the linked primary sources before deployment.

## Implemented modes

| Mode | Surface | Buildings and vegetation | Truth label |
| --- | --- | --- | --- |
| Photorealistic 3D Tiles | Provider photogrammetry mesh and textures | Reconstructed mesh where coverage exists | **Scanned mesh** |
| Enhanced satellite | Licensed imagery draped over Terrarium DEM | Actual OSM footprints; mapped height when available, otherwise estimated | **Mapped footprints + estimated detail** |
| Standard map | OpenFreeMap vectors over Terrarium DEM | Actual OSM footprints with mapped or estimated height | **Mapped vectors** |

`src/providers.ts` contains the replaceable provider contract and the
`Photorealistic3DTilesProvider`, `SatelliteTerrainProvider` and
`OpenStreetMapProvider` implementations. Auto mode selects 3D mesh only inside
operator-supplied, recently verified coverage rectangles. It never infers mesh
coverage from population or zoom. Photorealistic selection is blocked for India
because Google's current documentation identifies India as a region without
photorealistic building mesh coverage. Missing 3D credentials cause an explained
satellite fallback, never procedural geometry labelled as scanned.

## Photorealistic provider

Google Photorealistic 3D Tiles use the OGC 3D Tiles format. SkyRoam streams them
with NASA-AMMOS `3d-tiles-renderer` 0.5.4 (Apache-2.0), including implicit tiles,
Draco decoding, screen-space LOD, frustum selection and a 384 MiB/180-tile hard
cache cap. The renderer aggregates the copyright strings of visible glTF tiles
and displays them beside Google Maps attribution.

Google documents the product for immersive 3D visualization and smooth camera
exploration. This prototype uses it only as an end-user visualization: it does
not scrape, prefetch, analyze, trace, export, proxy or persist Google content.
A production owner must still review its Google Maps Platform agreement and,
where necessary, obtain legal or Google Sales approval for the exact game
distribution and recording workflow.

Requirements and restrictions:

- Enable billing and the Map Tiles API, create a browser API key and restrict it
  by web origin and API. Set `VITE_GOOGLE_MAP_TILES_KEY` locally.
- Google bills root tileset requests. The current global list shows 1,000 free
  monthly events and USD 6.00 per 1,000 in the first paid tier; the India list
  shows a 7,000 free threshold and USD 3.30 in its first paid tier. Verify the
  applicable account region and [live pricing](https://developers.google.com/maps/billing-and-pricing/pricing).
- Do not cache, bulk download, redistribute or derive datasets from the tiles.
  Follow [Map Tiles API policies](https://developers.google.com/maps/documentation/tile/policies)
  and surface every dynamic data credit.
- Google publishes a changing [interactive coverage map](https://developers.google.com/maps/documentation/javascript/3d/coverage),
  not a stable polygon feed. Verify each deployment location. Google's
  [3D overview](https://developers.google.com/maps/documentation/javascript/3d/overview)
  currently says India has terrain imagery but no photorealistic building mesh.

The flight camera uses a local east/up/south metre frame derived from WGS84
ECEF. Loaded mesh is raycast below the player to update clearance. This is not
navigation: holes, temporary coarse LOD and mesh artifacts can give incorrect
clearance. The selected point is the precision origin; very long flights still
need rebasing.

Photographic textures contain baked lighting. Weather, clouds, fog and audio
remain active, but SkyRoam does not claim physically correct night relighting.
Satellite pixels remain present under a dimming filter at night; they are not
replaced by fictional ground. Google also limits promotional Map Tiles videos;
consult the policy before recording
or distributing footage.

## Enhanced satellite provider

The MapTiler option uses satellite TileJSON directly from the browser, so
MapLibre handles visible-tile loading, browser caching, LOD, culling and
attribution. Configure `VITE_MAPTILER_API_KEY`, or provide a licensed custom
TileJSON/XYZ source with required attribution. A raw XYZ template is rejected
unless `VITE_SATELLITE_ATTRIBUTION` is present.

MapTiler requires an account key and visible attribution. Its [Cloud terms](https://www.maptiler.com/terms/cloud/)
limit the free plan to non-commercial use and R&D for commercial products,
prohibit bulk downloads and server-side caching, and require direct end-user
requests. Select a suitable paid/custom plan for production. Imagery dates,
resolution and coverage vary by contributor and location.

Satellite imagery is the ground image, while elevation and geometry are
separate datasets. MapLibre drapes imagery over Terrarium DEM. It suppresses
opaque land-cover, water and road paint at all times to avoid covering the
photograph. OSM building footprints remain; a thin roof cap visually separates
the estimated roof from the wall, but neither material is scanned.

## Standard and open data providers

Standard mode preserves OpenFreeMap/OpenMapTiles vectors, OSM attribution and
Terrarium elevation. Geometry is mapped, not scanned. Building height precedence
is render height, explicit height, levels × 3.2 m, then a fallback estimate. The
regional Three.js view continues to provide procedural roofs, windows,
vegetation and materials described in [DATA_SOURCES.md](DATA_SOURCES.md).

Terrarium tiles combine elevation datasets including SRTM and GMTED2010. They
are suitable for a visual prototype, not aviation or collision safety.

## Test matrix and current limits

| Location | Expected result | Verification status |
| --- | --- | --- |
| Prague sample (50.0890, 14.4196) | Google 3D with a key and verified bounds | Runtime path implemented; live paid request not run in this repository |
| Chhatrapati Sambhajinagar | MapTiler satellite + Terrarium + OSM buildings | Requires a valid local MapTiler key and browser verification |
| Ellora / rural Maharashtra | MapTiler satellite + Terrarium + sparse OSM buildings | Automated regional DEM/OSM coverage test passes |
| Bhushi Dam / Western Ghats | MapTiler satellite over real relief | Automated regional DEM test passes; live flight remains a manual check |

No paid credential is committed. A clean checkout reports that MapTiler is not
configured and does not fake a satellite result. Google photogrammetry is also
not live-tested because no billed key is committed. Browser authentication,
CORS, sustained flight and provider quota tests remain deployment gates.

## Configuration

Copy `.env.example` to `.env.local`, fill only providers you are licensed to
use, restart Vite, and select a renderer on the start screen. Vite variables are
sent to the browser; key restriction and quota limits are mandatory. Do not put
server secrets in a `VITE_` variable.
