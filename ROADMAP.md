# Regional prototype checklist

Checks mark a working initial slice with a passing test and build run. Remaining work is listed below.

- [x] 1. Flight input
- [x] 2. Physics and cameras
- [x] 3. Geographic provider
- [x] 4. Map geometry
- [x] 5. Terrain
- [x] 6. Environment
- [x] 7. Character
- [x] 8. Audio
- [x] 9. Regional streaming
- [x] 10. Interface

## Remaining work

- Flight and cameras — verify native pointer lock and fullscreen on desktop.
  Improve obstacle avoidance and smoothing across view changes.
- Map provider — test a dedicated live provider and place-name searches.
  Add alternate matches and persistent caching.
- Geometry — test more complex nested multipolygons and improve outline and part overlap,
  junctions, bridge decks, landmark models and water leveling. Current support
  covers closed rings, basic holes, road strips and simple mapped features.
- Terrain — add adjacent DEM tiles, better slope conformity for large surfaces,
  and precise clearance across steep grades.
- Environment — replace the simplified sun arc with date-aware positioning.
  Improve cloud, rain, wind and surface effects. Snow is optional future work.
- Character — replace the original placeholder with a licensed rig and clips.
- Audio — audition and tune the procedural mix on physical speakers.
- Streaming — add global tile IDs, asynchronous workers, retry backoff and live
  rebasing. Current streaming generates regional geometry from an in-memory
  extract. The three samples are disconnected. Extend coverage with adjacent extracts.
- UI — improve keyboard shortcut conflicts, small-screen layout and accessibility.
  Touch and gamepad controls remain future work.

## Verification scope

Node checks cover movement, pitch, terrain, coordinate conversion, map meshes,
synthetic water and field polygons, environment transitions, pose, missing data
and cell limits. Headless Edge exercised simultaneous keys, drag steering,
hover, camera cycling, pause, simulated focus loss, resume, audio context
changes, weather selection, canvas resizing, unsupported coordinates and a
simulated offline search. Native pointer capture did not engage. The browser
runner was stopped after it hung on shutdown. No extended GPU memory or
hardware performance measurement has been performed.
