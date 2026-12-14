# Geographic exploration

Select **Sambhajinagar**, **Ellora** or **Bhushi Dam**. These are locations.
The previous generated landscapes have been retired. Images in
docs/environments are historical prototype captures and are unsuitable for
geographical validation.

The same generator handles every region. The HUD describes the nearby map
using a 180 m distance falloff. Building density and roads contribute to
built-up areas. Farms and village nodes indicate rural areas. Forests, parks
and water contribute to natural areas. The description changes at thresholds.
Audio gains and night illumination interpolate. No category adds or moves
map objects. Coverage varies sharply within a single extract.

## Compare the data

1. Start flying and press H to hover. Press M for a north-up 500 m OSM inset
   and L for source names. V cycles through views including a development
   orbit. The red arrow represents the player heading, independent of free look.
2. In Sambhajinagar compare streets, blocks and the park. Follow a road with
   W. Orange diamonds are point representations. They do not imply footprints.
3. In Ellora compare the residential boundary, mapped streets and sparse
   structures. A residential polygon supplies a tint, never house positions.
4. At Bhushi Dam compare the shore and forest. Fly north over the reservoir.
   Use P to change hour or weather. Geometry stays anchored to its coordinates.
5. U hides the HUD and overlays. P → Change location returns to search.
   Enter 0,0 with no external providers for a missing-coverage check.

The inset is drawn directly from projected OSM paths before any 3D
extrusion, road widening or clipping. Dark strokes are centerlines, brown
polygons are buildings and blue indicates water. It uses the same input and
projection, so it cannot independently establish survey accuracy. Labels use
name:en or name, are limited to seven within 320 m, and are approximate
screen anchors without occlusion testing. No name is generated.

## Streaming boundary

You can traverse cells continuously inside each region. These three maps
are separate small samples, with no continuous mapped corridor between
them. Outside the sample the HUD indicates lost coverage. Some complete
ways extend past the bounding box. Do not interpret empty ground as evidence
that a place is undeveloped.

## Browser captures

| Region | Source overlay | Midnight with light rain |
| --- | --- | --- |
| City | [Sambhajinagar](docs/geography/Sambhajinagar.jpg) | [Night](docs/geography/SambhajinagarNight.jpg) |
| Village | [Ellora](docs/geography/Ellora.jpg) | [Night](docs/geography/ElloraNight.jpg) |
| Hills | [Bhushi Dam](docs/geography/Bhushi%20Dam.jpg) | [Night](docs/geography/Bhushi%20DamNight.jpg) |
