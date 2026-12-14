# Runtime architecture

Streaming is the default. App lazy-loads MapScene, which mounts one mapFlight
session per location. mapStyle defines the tile layers and flightGeo handles
motion and camera angles. See [shared rendering and tradeoffs](RENDERERS.md).

`providers.ts` resolves Auto, Photorealistic, Satellite and Standard requests.
It fails closed when credentials, attribution or confirmed 3D coverage are
missing. Satellite and Standard use the existing MapLibre flight loop.
`photorealFlight.ts` owns a Three.js camera and NASA-AMMOS tile traversal for
WGS84/ECEF 3D Tiles, retaining the same Player, Character, Environment, Audio
and settings interfaces. See [provider report](GEOGRAPHY_PROVIDERS.md).

## Regional Three.js view

- App.tsx owns submitted searches and cancels superseded requests. React
  mounts one GameScene effect for the selected region. Its cleanup cancels
  animation, aborts input handlers and releases controls, audio and GPU objects.
- Player.ts keeps position, velocity, attitude and held keys. Normalized input
  sets a target velocity. Integration uses exponential drag and short time steps.
  The frame delta is capped at 100 ms to avoid jumps after stalls.
- Camera.ts owns flight views. Only development mode updates OrbitControls.
  A ray shortens the follow boom near geometry. The player can pass through
  buildings. Character.ts drives independent procedural poses from motion.
- geo.ts projects around the selected latitude. X points east, Y up, negative
  Z north. Positions are meters. The inverse transform feeds the HUD.
- world.ts reconstructs OSM features. terrain.ts samples a separate raster.
  registry.ts classifies tags and measures nearby mapped features. mapOverlay.ts
  draws labels and a source comparison. Chunks.ts clips land polygons, splits
  line features and keeps buildings intact. It builds the closest pending cell in
  the existing frame loop. Each chunk owns and disposes its render resources.
- regionalScenery.ts chooses deterministic Maharashtra profiles without moving
  footprints. sceneryMaterials.ts shares procedural PBR maps and the batched
  facade shader across active chunks. Chunks cap detail through the
  Low/Medium/High setting and expose a same-camera map-style baseline.
- Environment.ts advances the simulated sky, lighting, clouds and rain.
  Audio.ts mixes generated noise and oscillator sounds after a user gesture.
- Settings mutate per-session configuration. The HUD writes text at most
  about seven times per second. React does not receive per-frame state.

The local projection is appropriate for this small region. A future rebase
can convert a local point back to latitude and longitude, select another
origin and project again. The running app does not yet shift origins.
