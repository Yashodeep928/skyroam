# Bibi Ka Maqbara

Search **Bibi Ka Maqbara** in streaming OSM mode and start flying. The search
point is on the south approach so the camera faces the building. For isolated
comparisons run npm run dev and open /landmark.html.

![Four model views](docs/maqbara.png)

## Evidence and estimates

[London workflow](https://www.reddit.com/r/threejs/comments/1yj7tc3/central_london_in_threejs_openstreetmap_buildings/).
[OSM contributors](https://www.openstreetmap.org/copyright), ODbL.
The [central way](https://www.openstreetmap.org/way/118729412) measures
roughly 13 m across and anchors the scene at 19.901448 N, 75.320235 E.
The four smaller circular ways 118729416, 118729419, 118729420 and
118729429 indicate the corner domes. Pillar nodes 13545523558–13545523561
give roughly 56 by 58 m spacing and a north axis about 9 degrees east of north.
The footprint is composite. The model regularizes the measured positions.
The 61 × 62 m platform, 4 m podium, 19 m core and approximately 33 m
central and 37 m tower heights are visual estimates. Terrain uses a single
DEM sample with a buried skirt. No surveyed heights or foundations.

Commons references used for observation only, linked to their author and license records.

- Sandypharma007, [axial view](https://commons.wikimedia.org/wiki/File:0_bibi_ka_maqbara.jpg) and [oblique side](https://commons.wikimedia.org/wiki/File:2_bibi_ka_maqbara.jpg), CC BY-SA 4.0.
- Ghumakkar Punit, [elevated view](https://commons.wikimedia.org/wiki/File:Bibi_ka_Maqbara_-_Bird%27s_eye_view.JPG), CC BY-SA 3.0. Distant view from above, no vertical aerial survey.
- Damodar.reddy82, [portal detail](https://commons.wikimedia.org/wiki/File:A_close-up_of_Bibi-Ka-Maqbara_also_known_as_Taj_of_Deccan_in_Aurangabad.jpg), CC BY-SA 4.0.

The first low view concealed too much marble behind the portal. The revision
raised the dome 2 m, added shaft ribs, opened the stair parapet and added
lantern posts and relief. Finials, plaster tracery, masonry joints, jali,
stairways and weathering remain simplified. Materials use constant colors and
roughness. No interior, mosque or garden reconstruction.

## Reuse

Measure component ways and anchor in WGS84. Build in metres around a local
origin with +Z facing south. Batch static geometry by material. Register the
builder and yaw in mapFlight, scope the mapStyle exclusion to the relevant
building ways and compare the four development cameras against photographs.
The current exclusion is spatial and may need revision if mapping changes.
Only the streaming MapLibre flight layer renders the replacement. The preview,
regional and photoreal renderers have separate lifecycles.
