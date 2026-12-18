# Chhatrapati Sambhajinagar building reference

Reviewed 16 December 2026. This document separates mapped facts, observations
from photographs and procedural estimates. Linked project photographs remain
with their publishers; they are not copied into the repository because the
pages do not grant a reusable image licence.

## Visual observations

- Ordinary residential fabric is predominantly low-rise and masonry/concrete,
  with flat reinforced-concrete terraces, parapets, compact street setbacks,
  painted plaster, grilled rectangular openings, slab sunshades and occasional
  projecting balconies. Roof tanks and stair headrooms are common visual
  possibilities, but are not applied to every footprint.
- Dense old-city construction often exposes only one or two façades. Champion
  House documents a small non-rectangular old-city footprint, almost no side
  margins, a relatively flat street façade and light entering from two sides.
- Contemporary bungalows use restrained plaster and exposed-concrete masses,
  deep shade, perforated screens, cantilevers, recessed entrances and selective
  glazing. Argyle House documents heat-conscious orientation, a discrete entry
  canopy and perforated concrete walls. The Vaulted House documents a three-level
  addition, stepped terraces, exposed brick/concrete, perforated roadside panels
  and fewer openings toward hot exposures.
- Commercial buildings use larger openings at ground level, canopies, neutral
  sign bands, shutters/glazing and repeated upper-floor bays. Prozone is treated
  as a building-specific future override rather than a template for ordinary
  shops.
- MIDC industrial archetypes use broad spans, limited windows, concrete lower
  walls, corrugated cladding, wide doors and pitched metal roofs.
- Historic gates and monuments are basalt/stone landmark forms and must never be
  inferred from an untagged residential polygon. Sahapedia documents masonry
  gateways and the distinct urban history. Overrides require a verified OSM
  polygon and photographs.

These are city-level observations, not assertions about individual buildings.
The classifier does not assign a style solely from a neighbourhood name.

## References inspected

- [Reddit Three.js OSM/landmark method](https://www.reddit.com/r/threejs/s/VUt2e2KXzL): OSM base, code-built landmarks corrected against photographs,
  and procedural wall-space window cells. The author states that the showcased
  cinematic scene is not real-time; SkyRoam therefore uses bounded LOD.
- [Champion House](https://portico.co.in/projects/champion-house/)
- [Argyle House](https://portico.co.in/projects/argyle-house/)
- [The Vaulted House](https://www.archdaily.com/1017741/the-vaulted-house-vrushaket-pawar-plus-architects-vp-plus-a)
- [Mangalam](https://interiorlover.in/index.php/2023/07/24/mangalam-rahul-thole-and-associates-aurangabad/)
- [Terracotta jaali house](https://www.surfacesreporter.com/articles/133821/impressive-terracotta-jaali-screen-acts-as-passive-cooling-device-for-this-maharashtra-house-the-design-alley)
- [Prozone Phase 1](https://knsarchitects.com/projects/prozone-aurangabad-phase-1/)
- [Prozone Phase 2](https://knsarchitects.com/projects/prozone-aurangabad-phase-2/)
- [Architecture in Chhatrapati Sambhajinagar](https://www.sahapedia.org/architecture-chhatrapati-sambhajinagar)
- [The City of Gates](https://www.sahapedia.org/city-gates)
- [After Rain Alley process and iteration archive](https://github.com/Frednlo/after-rain-alley)
- [Aurangabad Smart City parking/street study](https://aurangabadsmartcity.in/assets/career/060622_final_draft_policy_%282%29.pdf): CIDCO/TV Centre street widths, G+1 origins, common G+3 additions and mixed commercial frontage.
- [CIDCO N4 bungalow reference](https://bvproperty.in/property/bungalow-for-sale-in-cidco-n4/): compact multi-level plaster house, terrace, grills, gate and incremental massing; visual study only.
- [CIDCO N6 row-house reference](https://bvproperty.in/property/na-44-cidco-house-for-sale-at-mgm-hospital-n-6-aurangabad/): narrow two-storey frontage, exterior stair, balcony rail and exposed utility wiring; visual study only.
- [Garkheda house reference](https://www.realestateindia.com/property-detail/5bkh-individual-houses-villas-for-sale-in-garkheda-aurangabad-2400-sq-ft-2-50-cr-1001471.htm): muted plaster, boundary wall, shaded entrance and upper balconies; visual study only.
- [Garkheda apartment reference](https://buildersandprojects.com/projects/divine-park-aurangabad-garkheda-maharashtra-maharashtra/): repeated rectangular balconies, grills and restrained white/grey exterior; visual study only.

Reusable landmark photography identified but not bundled:

- [Delhi Gate, CC0](https://commons.wikimedia.org/wiki/File:Delhi_Gate,_Aurangabad,_Maharashtra-01.jpg)
- [Bibi ka Maqbara, CC BY-SA 3.0](https://commons.wikimedia.org/wiki/File:Bibi_ka_Maqbara.JPG)

## Data truth model

| Attribute | Priority and meaning |
| --- | --- |
| Position, outline, orientation, holes | Real OSM geometry; never randomized |
| Height, levels, minimum height | OSM value when present; otherwise visibly documented estimate |
| Building use, amenity, shop, office, historic | OSM classification evidence |
| Roof shape/material/height | OSM first; archetype estimate only when absent |
| Wall material/colour | OSM first; regional palette estimate when absent |
| Windows, balconies, sunshades, parapets | Procedural approximation unless an override says otherwise |
| Tanks and stair headrooms | Deterministic optional approximation, never universal |
| Landmark form | Photograph + verified stable OSM identifier only |

`MaharashtraBuildingProfile.evidence` exposes whether classification, height,
roof and material came from OSM or estimation. `BuildingOverrideRegistry` is
intentionally empty until a reference photograph is matched confidently to a
polygon in the loaded extract.

## Rendering and performance

The streaming MapLibre flight layer creates only building geometry from the
bounded OSM extract. It uses full façade/roof detail inside 480 m, simplified
geometry to 900 m and footprint extrusion beyond that. Materials and façade
shaders are shared and geometries are batched by semantic material. MapLibre
placeholder buildings remain visible until all replacement tiers are ready,
are hidden during detailed flight rendering, and are restored in preview or on
generation failure.
