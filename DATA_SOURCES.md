# Data sources and accuracy

## Streaming flight

MapLibre requests visible vector tiles from [OpenFreeMap](https://openfreemap.org/)
and Terrarium elevation from [Mapzen on AWS](https://registry.opendata.aws/terrain-tiles/).
Keep the TileJSON credits for OpenFreeMap, OpenMapTiles and
[OpenStreetMap contributors](https://www.openstreetmap.org/copyright) and
the [terrain credits](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)
visible. Requests reveal the viewed region to providers. No bulk downloads.
For deployment review usage terms and capacity. VITE_VECTOR_TILEJSON accepts
an OpenMapTiles-compatible TileJSON URL with attribution. VITE_TERRARIUM_BASE
accepts a Terrarium root without a trailing slash. Update credits for new sources.

Building extrusion uses render_height, then height, then 3.2 m per level or
8 m when unavailable. Providers may supply estimates even in render_height.
Road widths are class estimates. Plain ground color does not indicate mapped
land use. Missing features remain absent. The extracts below are regional.

## OpenStreetMap

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).
The JSON extracts in public are provided under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).
Keep the attribution and make the adapted databases available under the
applicable share-alike terms. They are available as JSON files at the web root.

| File | Source and extent (west, south, east, north) |
| --- | --- |
| region.json | Existing Sambhajinagar OSM map export, 75.335, 19.871, 75.347, 19.881 |
| khuldabad.json | Ellora village near Khuldabad, 75.157, 20.021, 75.171, 20.033 |
| lonavala.json | Bhushi Dam near Lonavala, 73.395, 18.712, 73.409, 18.724 |

The last two are local subsets of the [OSM France Maharashtra PBF](https://download.openstreetmap.fr/extracts/asia/india/maharashtra-latest.osm.pbf)
retrieved 14 December 2026. SHA-256 of the input was
D347B2B3818414302A3E001B317BAEFDC7D23EDA01E2B399DB8CDF502A24B68A.
Two streaming passes with osm-pbf-parser 2.3.0 selected nodes in bounds,
ways touching these nodes, referenced nodes, intersecting multipolygons and
the missing outer ways of woodland relation 12892587. Revision and user
metadata were omitted. Ways crossing an area with no vertex inside can be
absent. The city export has 893 building-tagged ways and 360 highway ways.
Ellora has five building ways, 44 highway ways, two streams and no mapped
farmland in this sample. The dam extract includes a reservoir, a wood
multipolygon, eight highway ways and 32 building ways.

## Geographic features

| OSM tags | Representation |
| --- | --- |
| building, building:part | Closed outlines with complete holes and joined multipolygon rings. No point-based footprint generation |
| height, min_height, building:levels, roof:shape, roof:height | Height first, then levels × 3.2 m, then type estimates, then configurable 7 m default. Simple quadrilateral gabled, hipped and pyramidal roofs. Other roofs are flat |
| highway, width, lanes, surface, bridge, layer, tunnel | Way strips including paths. Numeric widths, then 3 m per lane, then class estimates. Selected unpaved surfaces have dirt tint. Bridges and positive layers have estimated clearance. Tunnels are omitted |
| railway=rail, light_rail, narrow_gauge, tram, subway | Surface track strip with simplified rails |
| highway=traffic_signals, street_lamp, man_made=water_well, natural=tree | Mapped point models |
| landuse=farmland, orchard, vineyard, farmyard, meadow, grass, forest | Mapped surfaces. Crop rows and canopy distribution are illustrative inside polygons |
| natural=wood, grassland, scrub, leisure=park, nature_reserve, boundary=national_park | Surface tint and selected tree cover |
| natural=water, water, landuse=reservoir, waterway=river, stream, canal, drain, ditch, riverbank | Water boundaries on sampled ground or channel strips with estimated width when missing |
| landuse=residential, commercial, retail, industrial, amenity=parking | Land cover tint |
| amenity, shop, tourism, historic, place, natural=peak or hill | Source labels where named. Selected points use diamond markers, areas have site tint, schools, hospitals and temples use mapped buildings when present |

Dimensions, facades, balconies, doors, roofs, materials, crops and generated
foliage are estimates. No decoration is an independently verified landmark.
Incomplete geometry may be omitted. Layer separation, intersections, complex
roofs and building part overlap are approximate. Reservoir surfaces follow
the DEM rather than a measured water-level dataset.

## Elevation

[Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/), Mapzen,
accessed 14 December 2026. SRTM and GMTED2010 data courtesy of the USGS.
See [source credits and individual terms](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).
Global SRTM is public domain. The three Terrarium PNGs come from
https://s3.amazonaws.com/elevation-tiles-prod/terrarium/13/ with paths
5810/3634.png (terrain), 5806/3630.png (khuldabad) and 5766/3662.png
(lonavala). RGB decodes as 256R + G + B/256 − 32768 meters. About 18 m
pixel spacing here does not imply equivalent source accuracy. Heights
are interpolated and clamped at tile edges. Missing DEM means flat zero
ground and no ASL. Unsuitable for navigation.

## Optional providers

Explicit place submissions use [Photon](https://github.com/komoot/photon#demo-server)
for names outside the bundled aliases. First result only, session cache and
1.5 s minimum request spacing. Avoid sensitive queries. Use a dedicated
provider before public deployment. Coordinates use latitude, longitude.

Set VITE_OVERPASS_URL to a permitted CORS-enabled interpreter and
VITE_TERRARIUM_BASE to an authorized Terrarium base URL in .env.local.
Restart Vite. These public settings must contain no private keys.
Unbundled locations otherwise show only available coverage. Map requests
use a small box, cancellation, 15 s timeout, four-second spacing, a six-entry
cache and a 60,000-element acceptance limit. These settings describe regional
data loading. Streaming flight requests additional tiles throughout flight.

Character, weather and audio are procedural. No external models or sound
recordings were introduced.

Scenery PBR maps and facade patterns are also generated procedurally at runtime;
no third-party texture, GLB or proprietary simulator asset is included. See
[SCENERY.md](SCENERY.md) for the actual-versus-estimated distinction.
