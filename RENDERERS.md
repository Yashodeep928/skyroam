# Choosing a renderer for SkyRoam

Use MapLibre for continuous geographic exploration. Keep the regional Three.js
renderer for unrestricted views, offline testing and lighting experiments.
If looking up, rolling or flying through narrow streets becomes essential,
test a Three.js-owned camera with streamed geometry before committing to
MapLibre as the sole renderer.

| Question | Regional Three.js | MapLibre with Three.js | [OGC 3D Tiles](https://www.ogc.org/standard/3dtiles/) with a compatible viewer |
| --- | --- | --- | --- |
| Accuracy and availability | Curated OSM and DEM subset, finite bounds | Broad coverage, generalized at distance, depends on mapping | Can capture detailed landmarks, varies by survey, date and region |
| Camera and immersion | Full orientation, limited travel | Continuous travel, downward viewing constraint | Free camera possible, close views expose mesh artifacts |
| Weather and lighting | Mesh materials accept custom lights and shadows | Shared weather particles, separate map shading and sky | Weather depends on viewer, baked sunlight complicates night |
| Performance | Predictable local loads, CPU geometry cost | Built-in tile selection, terrain and network overhead | Level of detail streaming, heavy textures and decoding |
| Integration | Maintain geometry and chunk logic | Synchronize map camera and shared WebGL state | Integrate tile traversal, coordinate frames, depth and budgets |
| Rights and cost | ODbL and DEM credits, storage and processing | Provider terms and attribution, no key for current sources, budget for hosting at scale | Standard defines format only, check each dataset for fees, caching and redistribution |

3D Tiles is an evaluation only. Trial a licensed landmark dataset before
assuming availability across villages. See [sources](DATA_SOURCES.md).

## How flight works

The controller produces east and south displacement in meters. Each step
updates longitude and latitude, wrapping longitude and limiting latitude to
85 degrees. The local origin follows the player to preserve precision.
The [3D custom layer](https://maplibre.org/maplibre-gl-js/docs/API/interfaces/CustomLayerInterface/)
uses the map canvas, depth buffer, projection and local Mercator scale. MapLibre
drives rendering. A damped heading and pitch determine the eye and a point
125 m ahead for [camera placement](https://maplibre.org/maplibre-gl-js/docs/API/classes/Map/#calculatecameraoptionsfromto).
Pitch is limited to 5–80 degrees from straight down. The player can climb
with the camera still facing slightly down. Terrain can obscure the follow
camera. Tile gaps and changes in DEM resolution can affect ground clearance.
There is no building collision system.

Time changes sky, map lighting and brightness. Rain and wind use the existing
simulation. Fog uses sky blending and contrast. Ambient sound uses approximate
surroundings. Forest and water polygons currently have flat colors. Streaming
has no individual trees, animated water, lit windows, streetlights or cast shadows.

## Flight trial

Headless Edge with software WebGL at 780 × 500 loaded the
[city preview](docs/streaming/mapStart.jpg). Ground sampled about 592 m
and the [follow view](docs/streaming/mapFly.jpg) started at about 662 m.
Hold W and Shift to move, then V for [first person](docs/streaming/mapFirst.jpg).
Pause and choose midnight and heavy rain to reproduce [the weather test](docs/streaming/mapRain.jpg).
Switch to the regional view and check that only one canvas remains.

The test observed about 40 m of keyboard travel. A separate simulated
[2.6 km reposition](docs/streaming/mapMove.jpg) increased distinct vector tile
keys from 11 to 13 and returned about 610 m elevation. This checks loading,
not continuous long-distance performance. Software rendering was slow.
Measure frame times on a physical GPU during sustained travel, test pointer
capture and inspect near-building occlusion before claiming smooth flight.
Regional tests compare geometry with local extracts. Live roads and buildings
were inspected visually without a feature-by-feature survey.
