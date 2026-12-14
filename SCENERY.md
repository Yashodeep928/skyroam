# Procedural flight scenery

Implemented and verified 15 December 2026. This vertical slice enhances the
regional Three.js renderer while MapLibre remains the continuous geographic
foundation. Press **B** during regional flight to compare the enhanced scene
with a flat-material, reduced-detail baseline without moving the player or
camera.

## Geographical truth

Buildings, roads, railway, water, land-use polygons, mapped trees and
infrastructure retain their OSM coordinates. Terrain continues to use the
existing Terrarium DEM. Procedural work changes appearance and adds detail; it
does not create new building footprints, road alignments, field boundaries or
water boundaries.

The Sambhajinagar sample contains 893 building-tagged ways and 360 highway
ways. The chunk system clips land surfaces and long transportation lines, but
keeps complete building rings and holes. Nearby, medium and distant chunks use
detail levels 2, 1 and 0. Low/Medium/High scenery settings cap those levels.

## Maharashtra architecture profiles

`regionalScenery.ts` deterministically maps OSM tags and feature IDs to visual
profiles for village and traditional houses, modern houses, apartments,
commercial buildings, industrial/warehouse buildings, schools, hospitals and
places of worship. Profiles select restrained plaster, concrete, brick or
stone walls; cement, terracotta or corrugated roofs; tagged or appropriate
fallback roof shapes; parapets; and occasional rooftop water tanks.

Only footprint, explicit height, levels, building category and explicit roof
tags are geographic claims. Facade pattern, untagged roof choice, wall finish,
parapet, tank, door, balcony and window illumination are stable visual
approximations, not observations of the physical building.

## Materials and facade shader

`sceneryMaterials.ts` owns one shared material library per streaming world. It
creates procedural base-colour and normal textures for painted plaster,
concrete, brick, stone, terracotta, cement, corrugated metal, asphalt, concrete
road, dirt, rail bed, metal, wood and foliage. Materials use
`MeshStandardMaterial`, metre-scaled UV repetition, roughness and metalness.
Rain reduces roughness without allocating replacement materials.

No third-party PBR texture or proprietary flight-simulator asset is included,
so there is no texture license or missing-file dependency. All patterns are
generated at runtime. Future Poly Haven or ambientCG assets must be added with
their individual source and CC0 license recorded here.

The facade is a single shared GLSL material, not one mesh per window. Wall-space
UV cells create roughly three-metre bays, frames and glass. A stable building
seed offsets each pattern. At night a cell hash selects dark, warm or cool-lit
windows; existing time and rain systems update shader uniforms. Nearby wall
planes are batched and distant LODs omit facade planes.

This follows the technique described in the supplied
[Three.js procedural city reference](https://www.reddit.com/r/threejs/comments/1yj7tc3/central_london_in_threejs_openstreetmap_buildings/):
OSM footprint extrusion with wall-space window cells, per-building hashing and
night uniforms. SkyRoam's implementation is original real-time code and does
not copy assets from the reference.

## Roads, ground and vegetation

Mapped road strips conform to DEM samples in five-metre segments. Surface tags
select asphalt, concrete or dirt. Detailed roads at least six metres wide gain
batched, terrain-following centre dashes; these markings are visual estimates
unless future OSM lane-marking tags specify them. Railway rails, mapped lamps,
signals, wells and bridge elevation remain supported.

Land-cover textures preserve polygon rings and holes. Fine deterministic grain
breaks up flat green areas, while mapped farmland keeps crop-row patterns.
Terrain geometry supplies slope normals and a high-roughness PBR surface.

Mapped trees and deterministic trees inside mapped forest, park and orchard
polygons use shared instanced trunk and broadleaf canopy geometry with stable
height, width and colour variation. Placement rejects buildings, water and a
buffer around roads and rails. Shapes are regional approximations, not
botanical identification.

## Lighting, weather and comparison

The renderer uses sRGB output, ACES filmic tone mapping, hemisphere/directional
lighting and PCF soft shadows. Existing sun, sunset, moon, stars, fog, clouds,
wind, rain and thunder systems remain. Facade emissive windows and mapped
streetlamp emissive surfaces provide night cues without thousands of lights.
Water retains a low-roughness translucent material and wind-dependent motion.

The comparison toggle keeps location, position, orientation and camera exactly
unchanged. It removes procedural texture/normal maps and hides facade, roof
detail, parapets, tanks, lane marks and vegetation to expose a map-style
baseline. It is not a pixel-identical MapLibre render.

## Verification and limitations

Automated checks cover source-coordinate reconstruction, exact footprint
vertices, deterministic profiles, shader creation, PBR maps, baseline switching,
DEM sampling, land-cover holes, chunk bounds, LOD streaming, provider fallback,
flight movement and camera math. `npm run verify` passes the Node suite and the
production TypeScript/Vite build.

Remaining limitations:

- Incomplete OSM heights, roof tags, parts, sidewalks, crossings and vegetation
  make many visible details estimates.
- Irregular footprints receive accurate flat caps; procedural pitched roofs are
  limited to simple quadrilaterals.
- Lane markings do not yet solve intersection topology or crossing tags.
- Vegetation has instanced near geometry but no distant billboard atlas.
- No external GLB landmark library or screen-space ambient occlusion was added.
- The regional world is a finite extract; global continuous travel remains in
  MapLibre until adjacent controlled tiles and origin rebasing are implemented.
- Sustained-flight GPU memory still needs a longer physical-GPU test. A Chrome
  smoke test rendered the enhanced Sambhajinagar scene and saved a screenshot;
  the production build's large-chunk warning remains.

The supplied [Orbx Mumbai scenery](https://orbxdirect.com/product/msk-productions-vabb-msfs)
is used only as a quality reference for restrained PBR materials, detailed
night appearance, terrain, bridges and accurate ground polygons. No Orbx,
MSK Productions or Microsoft Flight Simulator model, texture or code is used.
