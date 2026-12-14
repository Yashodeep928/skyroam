import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { projection, type Region } from './geo.ts'

import { classify, inside as within, surfaceColors } from './registry.ts'
export type Tags = Record<string, string>
type Path = T.Vector2[]
export type Feature = {
  id: number
  t: Tags
  path: Path
  holes: Path[]
  center: T.Vector2
}
export type Floor = (x: number, z: number) => number
export function features(region: Region) {
  const project = projection(region.place)
  const nodes = new Map<number, T.Vector2>()
  const ways = new Map<number, Path>()
  const used = new Set<number>()
  const output: Feature[] = []
  const seen = new Set<string>()
  const elements = region.data.elements.filter((e) => {
    const key = e.type + '/' + e.id
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  function add(id: number, t: Tags, path: Path, holes: Path[] = []) {
    if (
      !path.length ||
      !t ||
      (classify(t, path.length === 1) === 'unknown' && !t.name && !t['name:en'])
    )
      return
    const center = new T.Box2().setFromPoints(path).getCenter(new T.Vector2())
    output.push({ id, t, path, holes, center })
  }
  for (const e of elements)
    if (e.type === 'node' && Number.isFinite(e.lat) && Number.isFinite(e.lon)) {
      const { x, z } = project.local(e)
      const point = new T.Vector2(x, z)
      nodes.set(e.id, point)
      if (e.tags) add(e.id, e.tags, [point])
    }
  for (const e of elements)
    if (e.nodes?.length && e.nodes.every((id) => nodes.has(id)))
      ways.set(
        e.id,
        e.nodes.map((id) => nodes.get(id)!),
      )
  for (const e of elements)
    if (e.tags?.type === 'multipolygon' && e.members) {
      const members = e.members.filter(
        (m) => m.type === 'way' && ways.has(m.ref),
      )
      function rings(role: string) {
        const parts = members
          .filter((m) => (m.role || 'outer') === role)
          .map((m) => ({ path: ways.get(m.ref)!, ids: [m.ref] }))
        const result: typeof parts = []
        while (parts.length) {
          const ring = parts.pop()!
          while (!closed(ring.path)) {
            const end = ring.path.at(-1)!
            const index = parts.findIndex(
              (p) => p.path[0] === end || p.path.at(-1) === end,
            )
            if (index === -1) break
            const part = parts.splice(index, 1)[0]
            const points =
              part.path[0] === end ? part.path : part.path.slice().reverse()
            ring.path = ring.path.concat(points.slice(1))
            ring.ids.push(...part.ids)
          }
          if (closed(ring.path)) result.push(ring)
        }
        return result
      }
      const holes = rings('inner')
      for (const outer of rings('outer')) {
        const inner = holes.filter((h) => inside(h.path[0], outer.path))
        if (classify(e.tags) === 'unknown') continue
        add(
          e.id,
          e.tags,
          outer.path,
          inner.map((r) => r.path),
        )
        for (const id of outer.ids) used.add(id)
      }
    }
  for (const e of elements)
    if (e.type === 'way' && e.tags && !used.has(e.id) && ways.has(e.id)) {
      used.add(e.id)
      add(e.id, e.tags, ways.get(e.id)!)
    }
  return output
}
const closed = (p: Path) => p.length >= 4 && p[0].equals(p[p.length - 1])
const inside = (p: T.Vector2, path: Path) => within(p.x, p.y, path)
export const building = (t: Tags) => classify(t) === 'building'
const water = (t: Tags) => classify(t) === 'water'
export function height(t: Tags, fallback = 7) {
  return (
    parseFloat(t.height) * (/ft|'/i.test(t.height) ? 0.3048 : 1) ||
    Number(t['building:levels']) * 3.2 ||
    (
      {
        house: 6,
        commercial: 14,
        apartments: 16,
        school: 9,
        hospital: 15,
        temple: 12,
        garage: 3,
      } as Record<string, number>
    )[t.building] ||
    fallback
  )
}
export function generate(
  items: Feature[],
  floor: Floor,
  all = items,
  detail = 2,
  defaultHeight = 7,
) {
  const group = new T.Group()
  const batches = new Map<string, T.BufferGeometry[]>()
  function batch(name: string, geometry: T.BufferGeometry) {
    if (!batches.has(name)) batches.set(name, [])
    batches.get(name)!.push(geometry)
  }
  const trees: T.Vector2[] = []
  for (const { id, t, path, holes, center } of items) {
    const kind = classify(t, path.length === 1)
    if (path.length === 1) {
      const { x, y: z } = center,
        y = floor(x, z)
      if (kind === 'tree') trees.push(center)
      if (kind === 'signal' || kind === 'lamp') {
        const h = kind === 'lamp' ? 5 : 3
        batch(
          '#455160',
          new T.CylinderGeometry(0.08, 0.13, h, 6).translate(x, y + h / 2, z),
        )
        if (kind === 'lamp')
          batch(
            'lights',
            new T.SphereGeometry(0.35, 6, 4).translate(x, y + h, z),
          )
        else {
          batch(
            '#343941',
            new T.BoxGeometry(0.55, 1.3, 0.35).translate(x, y + h, z),
          )
          for (const [i, color] of ['#d84026', '#ffbc42', '#45aa66'].entries())
            batch(
              color,
              new T.SphereGeometry(0.15, 6, 4).translate(
                x,
                y + h + 0.4 - i * 0.4,
                z + 0.16,
              ),
            )
        }
      } else if (kind === 'well') {
        batch(
          '#837564',
          new T.CylinderGeometry(1.6, 1.6, 1, 14).translate(x, y + 0.5, z),
        )
        batch(
          '#234d60',
          new T.CylinderGeometry(1.25, 1.25, 0.04, 14).translate(x, y + 1, z),
        )
      } else if (
        kind === 'marker' &&
        (t.amenity || t.shop || t.tourism || t.historic)
      ) {
        batch('#bc592c', new T.OctahedronGeometry(0.85).translate(x, y + 3, z))
      }
      continue
    }
    if (closed(path) && building(t)) {
      const shape = new T.Shape(path)
      shape.holes = holes.map((h) => new T.Path(h))
      const base = floor(center.x, center.y)
      const bottom = Number(t.min_height) || 0
      const top = Math.max(bottom + 1, Math.min(900, height(t, defaultHeight)))
      const pitched =
        ['gabled', 'hipped', 'pyramidal'].includes(t['roof:shape']) &&
        path.length === 5 &&
        !holes.length
      const rise = pitched
        ? Math.min((top - bottom) * 0.4, parseFloat(t['roof:height']) || 2)
        : 0
      const eaves = top - rise
      const low = Math.min(...path.map((p) => floor(p.x, p.y)))
      const high = Math.max(...path.map((p) => floor(p.x, p.y)))
      const start = bottom ? base + bottom : low - 0.3
      const depth = high + eaves - start
      const walls = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false })
      // Local shape Y maps to world Z. Extrusion points down from the roof.
      walls.rotateX(Math.PI / 2).translate(0, high + eaves, 0)
      batch(
        t.amenity
          ? '#e5aa78'
          : ['#e4d4bd', '#dac6ae', '#f2e3cd', '#c5c9c6'][id % 4],
        walls,
      )
      if (rise) {
        const corners = path.slice(0, 4)
        if (
          corners[0].distanceTo(corners[1]) > corners[1].distanceTo(corners[2])
        )
          corners.push(corners.shift()!)
        const [a, b, c, d] = corners
        const left = a.clone().lerp(b, 0.5),
          right = d.clone().lerp(c, 0.5)
        const inset =
          t['roof:shape'] === 'hipped'
            ? 0.2
            : t['roof:shape'] === 'pyramidal'
              ? 0.5
              : 0
        const vertices = [
          a,
          b,
          c,
          d,
          left.clone().lerp(right, inset),
          right.clone().lerp(left, inset),
        ]
        const roof = new T.BufferGeometry()
        roof.setAttribute(
          'position',
          new T.Float32BufferAttribute(
            [0, 1, 4, 1, 2, 5, 1, 5, 4, 2, 3, 5, 3, 0, 4, 3, 4, 5].flatMap(
              (i) => [
                vertices[i].x,
                high + (i > 3 ? top : eaves),
                vertices[i].y,
              ],
            ),
            3,
          ),
        )
        roof.computeVertexNormals()
        batch('#a1583c', roof)
      } else if (detail > 0)
        batch(
          '#a98f7e',
          new T.ShapeGeometry(shape)
            .rotateX(Math.PI / 2)
            .translate(0, high + top + 0.04, 0),
        )
      if (detail === 2)
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1],
            b = path[i],
            len = a.distanceTo(b)
          const yaw = -Math.atan2(b.y - a.y, b.x - a.x)
          if (i === 1 && len > 2 && !bottom)
            batch(
              '#584539',
              new T.BoxGeometry(1.1, 2.2, 0.18)
                .rotateY(yaw)
                .translate(
                  (a.x + b.x) / 2,
                  floor((a.x + b.x) / 2, (a.y + b.y) / 2) + 1.1,
                  (a.y + b.y) / 2,
                ),
            )
          for (let h = bottom + 2.45; h < eaves - 0.5; h += 3.2) {
            if (t.building === 'apartments' && h > 4 && len > 5 && i === 1)
              batch(
                '#b9b3a7',
                new T.BoxGeometry(3, 0.2, 1.9)
                  .rotateY(yaw)
                  .translate((a.x + b.x) / 2, high + h - 1, (a.y + b.y) / 2),
              )
            if (len < 2) continue
            const window = new T.PlaneGeometry(len * 0.78, 1).rotateY(
              -Math.atan2(b.y - a.y, b.x - a.x),
            )
            for (let j = 0; j < 4; j++)
              window.attributes.uv.setX(
                j,
                (window.attributes.uv.getX(j) * len) / 3,
              )
            batch(
              'windows',
              window.translate(
                (a.x + b.x) / 2 + (0.05 * (b.y - a.y)) / len,
                high + h,
                (a.y + b.y) / 2 - (0.05 * (b.x - a.x)) / len,
              ),
            )
          }
        }
    } else if (
      kind === 'road' ||
      kind === 'rail' ||
      (!closed(path) && t.waterway)
    ) {
      if (t.tunnel && t.tunnel !== 'no') continue
      const width =
        parseFloat(t.width) ||
        Number(t.lanes) * 3 ||
        (water(t)
          ? 10
          : t.railway
            ? 3
            : (
                {
                  motorway: 16,
                  trunk: 13,
                  primary: 10,
                  secondary: 8,
                  footway: 1.6,
                  path: 1.4,
                  service: 3,
                } as TagsNumber
              )[t.highway] || 5)
      const lift =
        (t.bridge && t.bridge !== 'no' ? 3 : 0.16) +
        Math.max(0, Number(t.layer) || 0) * 1.5
      const positions: number[] = []
      for (let i = 1; i < path.length; i++) {
        const a = path[i - 1],
          b = path[i]
        const tangent = b.clone().sub(a).normalize()
        const normal = new T.Vector2(-tangent.y, tangent.x).multiplyScalar(
          width / 2,
        )
        const length = a.distanceTo(b)
        if (kind === 'rail' && detail > 0 && length > 0) {
          const angle = -Math.atan2(tangent.y, tangent.x)
          for (const offset of [-0.72, 0.72]) {
            const point = a
              .clone()
              .lerp(b, 0.5)
              .addScaledVector(normal, (2 * offset) / width)
            const track = new T.BoxGeometry(length, 0.14, 0.12)
              .rotateY(angle)
              .translate(point.x, 0, point.y)
            const v = track.attributes.position
            for (let k = 0; k < v.count; k++)
              v.setY(k, v.getY(k) + floor(v.getX(k), v.getZ(k)) + lift + 0.1)
            batch('#494745', track)
          }
        }
        const steps = Math.ceil(length / 5)
        for (let j = 0; j < steps; j++) {
          const l = a
            .clone()
            .lerp(b, j / steps)
            .addScaledVector(tangent, j === 0 ? 0 : -0.05)
          const r = a
            .clone()
            .lerp(b, (j + 1) / steps)
            .addScaledVector(tangent, j + 1 === steps ? 0 : 0.05)
          for (const [p, sign] of [
            [l, 1],
            [l, -1],
            [r, 1],
            [r, 1],
            [l, -1],
            [r, -1],
          ] as const) {
            const v = p.clone().addScaledVector(normal, sign)
            positions.push(v.x, floor(v.x, v.y) + lift, v.y)
          }
        }
      }
      const strip = new T.BufferGeometry()
      strip.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
      strip.computeVertexNormals()
      strip.setAttribute(
        'uv',
        new T.Float32BufferAttribute(
          new Float32Array((positions.length / 3) * 2),
          2,
        ),
      )
      batch(
        water(t)
          ? 'water'
          : t.railway
            ? '#654e41'
            : ['gravel', 'ground', 'dirt', 'unpaved', 'sand'].includes(
                  t.surface,
                )
              ? '#b79970'
              : width < 3
                ? '#c8bda8'
                : '#737982',
        strip,
      )
    } else if (closed(path) && kind in surfaceColors) {
      const green =
        kind === 'forest' || kind === 'park' || t.landuse === 'orchard'
      if (green) {
        const bounds = new T.Box2().setFromPoints(path)
        const count = Math.min(
          700,
          Math.floor(Math.abs(T.ShapeUtils.area(path)) / 60),
        )
        let seed =
          (id ^ Math.floor(center.x * 97) ^ Math.floor(center.y * 151)) >>> 0
        function random() {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
          return seed / 4294967296
        }
        for (let i = 1; i <= count; i++) {
          const point = bounds.min.clone().lerp(bounds.max, random())
          point.y = bounds.min.y + random() * (bounds.max.y - bounds.min.y)
          if (inside(point, path) && !holes.some((h) => inside(point, h)))
            trees.push(point)
        }
      }
    }
  }
  for (const [name, parts] of batches) {
    const material = new T.MeshStandardMaterial({
      color:
        name === 'lights'
          ? '#fff3d7'
          : name === 'windows'
            ? '#526572'
            : name === 'water'
              ? '#388eba'
              : name,
      side: T.DoubleSide,
    })
    if (name === 'windows') {
      const pixels = new Uint8Array([
        255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 145, 145,
        145, 255,
      ])
      const texture = new T.DataTexture(pixels, 4, 1)
      texture.wrapS = T.RepeatWrapping
      texture.needsUpdate = true
      material.map = texture
    }
    const mesh = new T.Mesh(mergeGeometries(parts), material)
    mesh.castShadow = detail === 2 && name.startsWith('#') && name !== '#737982'
    mesh.receiveShadow = true
    mesh.name = name
    group.add(mesh)
    parts.forEach((p) => p.dispose())
  }
  const safe = trees.filter(
    (p) => !all.some((f) => (building(f.t) || water(f.t)) && inside(p, f.path)),
  )
  if (safe.length) {
    const foliage = new T.InstancedMesh(
      new T.ConeGeometry(2, 6, 7),
      new T.MeshStandardMaterial({ color: 0x337549 }),
      safe.length,
    )
    safe.forEach((p, i) =>
      foliage.setMatrixAt(
        i,
        new T.Matrix4().makeTranslation(p.x, floor(p.x, p.y) + 3, p.y),
      ),
    )
    foliage.castShadow = detail === 2
    foliage.name = 'trees'
    group.add(foliage)
  }
  return group
}
type TagsNumber = Record<string, number>
export function dispose(group: T.Object3D) {
  group.traverse((o) => {
    if (o instanceof T.Mesh) {
      if (o instanceof T.InstancedMesh) o.dispose()
      o.geometry.dispose()
      o.material.map?.dispose()
      o.material.dispose()
    }
  })
  group.removeFromParent()
}
