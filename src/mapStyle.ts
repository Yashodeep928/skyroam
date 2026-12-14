import type {
  StyleSpecification,
  LayerSpecification,
  ExpressionSpecification,
} from 'maplibre-gl'

const roads: ExpressionSpecification = [
  'match',
  ['get', 'class'],
  'motorway',
  16,
  'trunk',
  12,
  'primary',
  10,
  'secondary',
  8,
  'path',
  1.6,
  'track',
  3,
  5,
]
export function flightStyle(): StyleSpecification {
  const layers: LayerSpecification[] = [
    {
      id: 'ground',
      type: 'background',
      paint: { 'background-color': '#a4b47d' },
    },
    {
      id: 'districts',
      type: 'fill',
      source: 'osm',
      'source-layer': 'landuse',
      paint: {
        'fill-color': [
          'match',
          ['get', 'class'],
          ['farmland', 'farm', 'orchard', 'vineyard'],
          '#c4bd72',
          'residential',
          '#c6c4a9',
          ['commercial', 'industrial', 'retail'],
          '#bdafa4',
          '#a3b779',
        ],
      },
    },
    {
      id: 'cover',
      type: 'fill',
      source: 'osm',
      'source-layer': 'landcover',
      paint: {
        'fill-color': [
          'match',
          ['get', 'class'],
          'wood',
          '#497956',
          'grass',
          '#91ae60',
          'rock',
          '#ac9a83',
          'farmland',
          '#c5b66a',
          '#86aa61',
        ],
      },
    },
    {
      id: 'parks',
      type: 'fill',
      source: 'osm',
      'source-layer': 'park',
      paint: { 'fill-color': '#60954e', 'fill-opacity': 0.6 },
    },
    {
      id: 'water',
      type: 'fill',
      source: 'osm',
      'source-layer': 'water',
      paint: { 'fill-color': '#388da7' },
    },
    {
      id: 'streams',
      type: 'line',
      source: 'osm',
      'source-layer': 'waterway',
      paint: {
        'line-color': '#388da7',
        'line-width': [
          'interpolate',
          ['exponential', 2],
          ['zoom'],
          13,
          1,
          19,
          35,
        ],
      },
    },
    {
      id: 'roads',
      type: 'line',
      source: 'osm',
      'source-layer': 'transportation',
      filter: ['!=', ['get', 'brunnel'], 'tunnel'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': [
          'match',
          ['get', 'class'],
          ['path', 'track'],
          '#cda878',
          ['rail', 'transit'],
          '#524b46',
          ['motorway', 'primary', 'trunk'],
          '#5e6669',
          '#808585',
        ],
        'line-width': [
          'interpolate',
          ['exponential', 2],
          ['zoom'],
          12,
          ['*', 0.055, roads],
          21,
          ['*', 28.16, roads],
        ],
      },
    },
    {
      id: 'buildings',
      type: 'fill-extrusion',
      source: 'osm',
      'source-layer': 'building',
      minzoom: 13,
      paint: {
        'fill-extrusion-color': [
          'match',
          ['get', 'class'],
          'commercial',
          '#becbd1',
          'industrial',
          '#c2b9ab',
          '#e6d7bb',
        ],
        'fill-extrusion-base': [
          'max',
          0,
          ['to-number', ['get', 'render_min_height'], 0],
        ],
        'fill-extrusion-height': [
          'max',
          1,
          [
            'to-number',
            ['get', 'render_height'],
            ['get', 'height'],
            ['*', 3.2, ['to-number', ['get', 'building:levels'], 2.5]],
          ],
        ],
        'fill-extrusion-vertical-gradient': true,
      },
    },
  ]
  return {
    version: 8,
    sources: {
      osm: {
        type: 'vector',
        url:
          import.meta.env.VITE_VECTOR_TILEJSON ||
          'https://tiles.openfreemap.org/planet',
      },
      heights: {
        type: 'raster-dem',
        tiles: [
          (import.meta.env.VITE_TERRARIUM_BASE ||
            'https://s3.amazonaws.com/elevation-tiles-prod/terrarium') +
            '/{z}/{x}/{y}.png',
        ],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 13,
        attribution:
          '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Mapzen / USGS</a>',
      },
    },
    terrain: { source: 'heights', exaggeration: 1 },
    sky: {
      'sky-color': '#88c6ea',
      'horizon-color': '#d0e4ea',
      'fog-color': '#ccdfe3',
      'sky-horizon-blend': 0.55,
      'horizon-fog-blend': 0.5,
      'fog-ground-blend': 0.35,
    },
    layers,
  }
}
