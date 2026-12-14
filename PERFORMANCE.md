# Performance

For streaming performance and test limits see [the flight trial](RENDERERS.md).

## Regional Three.js view

The default three-cell radius keeps up to 49 active 192 m cells. Radius two
and four allow 25 and 81. Footprints have one owner. Lines are split and land cover is clipped to cells. Tile queues
prioritize distance and travel direction. Only one tile builds per frame.
Nearby terrain has 24 subdivisions, distant terrain 12. Boundary samples
match at shared coarse vertices. Near buildings get window strips. Distant
geometry omits those strips and some roof details.

Geometry is merged by surface per chunk and trees are instanced. Three.js
frustum culling remains enabled for static meshes. Rain reuses a fixed buffer.
The sun uses a local shadow volume. Lower pixel ratio and tile radius first
on slower GPUs. The raw region cache holds six entries and name cache 64.

The logic test checks active cell bounds over 120 updates. This does not
measure GPU memory. Dense cells, raycasts, draw calls and parsing can stall
the main thread. Headless software WebGL is unsuitable for desktop FPS claims.
Vite warns about the main bundle size. Profile on hardware before splitting
modules, moving generation to workers or adding buffer pools.

For global delivery preprocess licensed regional extracts and elevation grids
into versioned vector and height tiles. Serve through a controlled origin and
CDN with attribution, stable feature IDs, boundary clipping, bounded requests,
cancellation and retry backoff. Avoid public Overpass polling. Add a geographic
origin shift and a long-flight heap and GPU regression test before expanding.
