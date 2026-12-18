import assert from 'node:assert/strict'
import { Player } from '../src/Player.ts'
const fly = (fps, keys) => {
  const p = new Player()
  keys.forEach((k) => p.keys.add(k))
  for (let i = 0; i < fps * 2; i++) p.update(1 / fps)
  return p
}
const straight = fly(30, ['KeyW']),
  diagonal = fly(120, ['KeyW', 'KeyD'])
assert.ok(
  Math.abs(straight.velocity.length() - diagonal.velocity.length()) < 1e-5,
)
assert.ok(straight.position.distanceTo(fly(144, ['KeyW']).position) < 0.01)
assert.ok(fly(60, ['ControlLeft']).position.y >= 1)
straight.mouse(100, 3000)
assert.equal(straight.pitch, -1.45)
assert.ok(straight.heading > 0)
import { projection, home, search } from '../src/geo.ts'
const map = projection(home)
const point = map.geo(100, -50)
assert.ok(point.lat > home.lat && point.lon > home.lon)
assert.ok(Math.abs(map.local(point).x - 100) < 1e-7)
assert.equal((await search('19.8,75.1')).lat, 19.8)

const v = straight.velocity.length()
straight.hover = true
straight.update(0.1)
assert.ok(straight.velocity.length() > 0 && straight.velocity.length() < v)
assert.ok(fly(60, ['KeyW', 'ShiftLeft']).velocity.length() > v)
import { features, generate, dispose, height } from '../src/world.ts'
import { readFileSync } from 'node:fs'
const items = features({
  place: home,
  data: JSON.parse(readFileSync('public/region.json', 'utf8')),
})
assert.ok(items.length > 1000)
const city = generate(items, () => 0)
assert.ok(city.getObjectByName('facade') && city.getObjectByName('asphalt'))
assert.equal(city.getObjectByName('facade').material.isMeshStandardMaterial, true)
assert.ok(city.getObjectByName('facade').material.roughnessMap)
assert.ok(city.getObjectByName('facade').material.emissiveMap)
assert.ok(city.getObjectByName('asphalt').material.map)
assert.ok(city.getObjectByName('asphalt').material.normalMap)
assert.ok(city.getObjectByName('asphalt').material.roughnessMap)
assert.ok(Math.abs(height({ 'building:levels': '3' }) - 9.6) < 1e-6)
import { maharashtraProfile } from '../src/regionalScenery.ts'
assert.deepEqual(
  maharashtraProfile({ building: 'house' }, 42),
  maharashtraProfile({ building: 'house' }, 42),
)
assert.equal(
  maharashtraProfile({ amenity: 'hospital' }, 5).kind,
  'institutional',
)
assert.equal(
  maharashtraProfile({ building: 'warehouse', 'roof:shape': 'gabled' }, 6).kind,
  'industrial',
)
assert.equal(
  maharashtraProfile({ building: 'apartments', 'building:levels': '5' }, 7)
    .evidence.height,
  'osm',
)
dispose(city)
import { terrain, sample } from '../src/terrain.ts'
const bytes = new Uint8ClampedArray(256 * 256 * 4)
bytes[5] = 8
assert.equal(sample(bytes, 0.5, 0), -32764)
const hill = terrain((x, z) => x + z, 0, 0, 100, 10)
assert.equal(hill.geometry.attributes.position.getY(0), -100)
dispose(hill)
import { Scene, Vector3, Group } from 'three'
import { Environment, defaults } from '../src/Environment.ts'
const scene = new Scene(),
  env = new Environment(scene)
env.update(
  0.1,
  new Vector3(),
  { ...defaults, time: 0, rain: 1 },
  scene,
  new Group(),
)
assert.ok(env.night === 1 && env.rain > 0 && env.rain < 1)
env.update(0.1, new Vector3(), defaults, scene, new Group())
assert.equal(env.night, 0)
env.dispose()
import { Character } from '../src/Character.ts'
const avatar = new Character()
avatar.update(diagonal, 0.2, 10)
assert.ok(
  avatar.arms[0].rotation.z < -0.5 &&
    avatar.model.position.equals(diagonal.position),
)
dispose(avatar.model)
import { Chunks, chunk } from '../src/Chunks.ts'
assert.equal(chunk(-97), -1)
const chunks = new Chunks([])
for (let i = 0; i < 120; i++) {
  chunks.update(
    new Vector3(i * 24, 10, 0),
    new Vector3(1, 0, 0),
    2,
    () => 0,
    [],
  )
  assert.ok(chunks.active.size <= 25)
}
assert.ok(!chunks.active.has('0,0'))
chunks.dispose()
assert.equal(chunks.active.size, 0)
import { Vector2, ShapeUtils } from 'three'
const plot = {
  path: [
    [0, 0],
    [10, 0],
    [10, 10],
    [0, 10],
    [0, 0],
  ].map(([x, z]) => new Vector2(x, z)),
  id: 1,
  center: new Vector2(5, 5),
  holes: [],
}
import { landCover } from '../src/terrain.ts'
const pond = landCover(
  [
    {
      ...plot,
      t: { natural: 'water' },
      holes: [plot.path.map((p) => p.clone().multiplyScalar(0.4).addScalar(3))],
    },
  ],
  5,
  5,
  10,
  10,
)
assert.ok(pond.image.data[0] >= 50 && pond.image.data[0] <= 62)
assert.ok(pond.image.data[4 * 55] >= 130 && pond.image.data[4 * 55] <= 148)
pond.dispose()
import { region } from '../src/geo.ts'
const savedFetch = globalThis.fetch
globalThis.fetch = async () => {
  throw Error('offline')
}
assert.equal(
  (await region(home, new AbortController().signal)).data.elements.length,
  0,
)
globalThis.fetch = savedFetch
const ground = fly(30, ['ControlLeft'])
assert.ok(Math.abs(ground.position.y - 1.2) < 0.001)
console.log(
  'Flight, terrain, map, environment, character and streaming checks passed',
)

import { regions } from '../src/geo.ts'
import { classify, surroundings } from '../src/registry.ts'
assert.equal(classify({ highway: 'street_lamp' }, true), 'lamp')
assert.equal(classify({ building: 'house' }, true), 'marker')
assert.equal(classify({ building: 'house' }), 'building')
assert.equal(classify({ unknown: '1' }), 'unknown')
for (const place of regions) {
  const data = JSON.parse(
    readFileSync('public/' + place.file + '.json', 'utf8'),
  )
  const list = features({ place, data, bounds: place.bounds })
  const kinds = list.map((f) => classify(f.t, f.path.length === 1))
  const area = surroundings(list, 0, 0).label
  assert.equal(
    area,
    { region: 'Built-up', khuldabad: 'Rural', lonavala: 'Natural' }[place.file],
  )
  console.log(place.name, list.length, area)
  assert.ok(kinds.includes('building') && kinds.includes('road'))
  if (place.file === 'lonavala')
    assert.ok(kinds.includes('forest') && kinds.includes('water'))
  const table = new Map(
    data.elements.filter((e) => e.type === 'node').map((e) => [e.id, e]),
  )
  const coordinates = projection(place)
  for (const kind of ['building', 'road', 'water']) {
    const f = list.find(
      (f, i) => kinds[i] === kind && f.path.length > 1 && !f.t.tunnel,
    )
    if (!f) continue
    const way = data.elements.find((e) => e.type === 'way' && e.id === f.id)
    if (!way) continue
    assert.equal(f.path.length, way.nodes.length)
    f.path.forEach((v, i) => {
      const actual = coordinates.geo(v.x, v.y),
        source = table.get(way.nodes[i])
      assert.ok(
        Math.abs(actual.lat - source.lat) < 1e-9 &&
          Math.abs(actual.lon - source.lon) < 1e-9,
      )
    })
    if (kind === 'water' && f.path[0].equals(f.path.at(-1))) {
      const map = landCover([f], f.center.x, f.center.y, 600, 128)
      const triangles = ShapeUtils.triangulateShape(f.path.slice(), [])
      for (let i = 0; i < 128; i += 7)
        for (let j = 0; j < 128; j += 7) {
          const p = new Vector2(
            f.center.x + 600 * ((i + 0.5) / 128 - 0.5),
            f.center.y + 600 * (0.5 - (j + 0.5) / 128),
          )

          const covered = triangles.some(([a, b, c]) => {
            const side = (a, b) =>
              f.path[b].clone().sub(f.path[a]).cross(p.clone().sub(f.path[a]))
            return side(a, b) >= 0 && side(b, c) >= 0 && side(c, a) >= 0
          })
          assert.equal(map.image.data[4 * (128 * j + i)] < 90, covered)
        }
      map.dispose()
      continue
    }
    const group = generate([f], () => 0)
    const mesh =
      kind === 'road' || kind === 'rail'
        ? group.children.find((child) =>
            ['asphalt', 'dirt', 'road-concrete', 'railbed'].includes(child.name),
          )
        : group.children[0]
    const pos = mesh.geometry.attributes.position
    if (
      kind === 'building' ||
      (kind === 'water' && f.path[0].equals(f.path.at(-1)))
    ) {
      for (const vertex of f.path) {
        let min = Infinity
        for (let i = 0; i < pos.count; i++)
          min = Math.min(
            min,
            Math.hypot(pos.getX(i) - vertex.x, pos.getZ(i) - vertex.y),
          )
        assert.ok(min < 0.005, 'footprint ' + min)
      }
    } else {
      const x = (pos.getX(0) + pos.getX(1)) / 2,
        z = (pos.getZ(0) + pos.getZ(1)) / 2
      assert.ok(Math.hypot(x - f.path[0].x, z - f.path[0].y) < 0.005)
    }
    dispose(group)
  }
  const loaded = new Chunks(list)
  for (let i = 0; i < 25; i++)
    loaded.update(new Vector3(), new Vector3(), 2, () => 0, list)
  assert.equal(loaded.failed, false)
  assert.equal(loaded.active.size, 25)
loaded.setBaseline(true)
let baselineMaterial
loaded.root.traverse((object) => {
  if (!baselineMaterial && object.material?.userData?.proceduralMap)
    baselineMaterial = object.material
})
assert.equal(baselineMaterial?.map, null)
  loaded.dispose()
}
console.log('Regional OSM checks passed')
import { advance, cameraAngles } from '../src/flightGeo.ts'
let cursor = home
for (let i = 0; i < 5000; i++) cursor = advance(cursor, 1, 0)
assert.ok(Math.abs(projection(home).local(cursor).x - 5000) < 0.001)
assert.ok(advance({ lat: 0, lon: 179.9999 }, 50, 0).lon < 0)
assert.equal(cameraAngles(1, 359, 45, 0, 0.5).bearing, 0)
assert.equal(cameraAngles(0, 0, 45, 1, 1).pitch, 80)
assert.equal(cameraAngles(0, 0, 45, -Math.PI / 2, 1).pitch, 5)
console.log('Streaming position and camera checks passed')

import { selectProvider } from '../src/providers.ts'
assert.equal(selectProvider('standard', home).provider.id, 'openstreetmap')
const indiaPhoto = selectProvider('photorealistic', home)
assert.equal(indiaPhoto.provider.id, 'openstreetmap')
assert.match(indiaPhoto.notice, /no photorealistic mesh coverage in India/)
const missingSatellite = selectProvider('satellite', home)
assert.equal(missingSatellite.provider.id, 'satellite-terrain')
assert.match(
  missingSatellite.notice,
  /VITE_MAPTILER_API_KEY/,
)
console.log('Geographical provider fallback checks passed')
