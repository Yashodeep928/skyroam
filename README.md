# SkyRoam

Start above Chhatrapati Sambhajinagar and follow real roads into the countryside.
MapLibre streams mapped features and elevation over the internet. The Three.js
character shares the map camera and canvas. Coverage varies and heights can
be estimated. See [renderer comparison and flight tests](RENDERERS.md).

![Follow camera over Chhatrapati Sambhajinagar](docs/streaming/mapFly.jpg)

## Run

Use Node 24 LTS with npm and a WebGL 2 browser. From the project root run

```sh
npm ci
npm run dev
```

Open the URL Vite prints, normally http://localhost:5173. Choose a location,
by name or latitude, longitude, then select **Start Flying**. Press **V** to
switch between follow and first person. For local extracts select **Use regional
Three.js view**. In that view press **M** for source paths and **L** for names. See
[environment comparisons and data sources](ENVIRONMENTS.md).
Drag to steer if mouse capture is unavailable. W follows your pitch, so level
the view to fly horizontally. Press P for settings. Choose **Change location**
to search or switch extracts. The regional view supports three offline locations after setup.

| Script | Action |
| --- | --- |
| npm test | Node logic checks using native TypeScript stripping |
| npm run typecheck | Check application and Vite types |
| npm run build | Type-check and build dist |
| npm run verify | Test and build |
| npm run preview | Serve a previously built dist locally |

React, TypeScript and Tailwind handle the UI. MapLibre and Three.js handle rendering.
Vite provides development and production builds. No credentials are needed
for the bundled sample. Place search requires connectivity outside local aliases
and coordinate entry. In regional mode other regions require a configured map provider to show
mapped buildings. Unsupported locations display the coverage status and available terrain.

Read [controls](CONTROLS.md), [vision](VISION.md), [architecture](ARCHITECTURE.md),
[progress](ROADMAP.md), [sources and licensing](DATA_SOURCES.md) and
[performance](PERFORMANCE.md).
