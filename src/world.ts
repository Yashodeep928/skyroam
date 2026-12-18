import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { projection, type Region } from './geo.ts'

import { classify, inside as within, surfaceColors } from './registry.ts'
import { maharashtraProfile, featureSeed } from './regionalScenery.ts'
import { SceneryMaterialLibrary } from './sceneryMaterials.ts'
import { buildingOverrideRegistry } from './buildingOverrides.ts'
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
  sharedMaterials?: SceneryMaterialLibrary,
) {
  const group = new T.Group()
  const materials = sharedMaterials ?? new SceneryMaterialLibrary()
  if (!sharedMaterials) group.userData.materialLibrary = materials
  const batches = new Map<string, T.BufferGeometry[]>()
  function batch(name: string, geometry: T.BufferGeometry) {
    if (!batches.has(name)) batches.set(name, [])
    batches.get(name)!.push(geometry)
  }
  const roadPaths = all
    .filter((feature) => classify(feature.t, feature.path.length === 1) === 'road')
    .map((feature) => feature.path)
  function segmentDistance(point: T.Vector2, a: T.Vector2, b: T.Vector2) {
    const segment = b.clone().sub(a)
    const amount = segment.lengthSq()
      ? T.MathUtils.clamp(point.clone().sub(a).dot(segment) / segment.lengthSq(), 0, 1)
      : 0
    return point.distanceTo(a.clone().addScaledVector(segment, amount))
  }
  function streetEdge(path: Path) {
    let selected = 1,
      best = Infinity
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      if (a.distanceTo(b) < 2) continue
      const midpoint = a.clone().lerp(b, 0.5)
      let distance = Infinity
      for (const road of roadPaths)
        for (let j = 1; j < road.length; j++)
          distance = Math.min(distance, segmentDistance(midpoint, road[j - 1], road[j]))
      if (distance < best) {
        selected = i
        best = distance
      }
    }
    return selected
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
      const bounds = new T.Box2().setFromPoints(path)
      const size = bounds.getSize(new T.Vector2())
      const profile = maharashtraProfile(t, id, {
        area: Math.abs(T.ShapeUtils.area(path)),
        width: Math.min(size.x, size.y),
        depth: Math.max(size.x, size.y),
      })
      const frontEdge = detail >= 2 ? streetEdge(path) : 1
      const override = buildingOverrideRegistry.get(id)
      if (override) {
        const model = override.build({ id, t, path, holes, center }, floor)
        model.userData.buildingEvidence = override.evidence
        model.userData.referenceUrls = override.referenceUrls
        group.add(model)
        continue
      }
      const base = floor(center.x, center.y)
      const bottom = Number(t.min_height) || 0
      const top = Math.max(bottom + 1, Math.min(900, height(t, defaultHeight)))
      const pitched =
        ['gabled', 'hipped', 'pyramidal'].includes(profile.roofShape) &&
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
        profile.wall,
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
          profile.roofShape === 'hipped'
            ? 0.2
            : profile.roofShape === 'pyramidal'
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
        batch(profile.roof, roof)
      } else
        batch(
          profile.roof,
          new T.ShapeGeometry(shape)
            .rotateX(Math.PI / 2)
            .translate(0, high + top + 0.04, 0),
        )
      if (!rise && detail >= 2 && profile.parapet)
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1],
            b = path[i],
            len = a.distanceTo(b),
            yaw = -Math.atan2(b.y - a.y, b.x - a.x)
          batch(
            'cement',
            new T.BoxGeometry(len, 0.7, 0.18)
              .rotateY(yaw)
              .translate((a.x + b.x) / 2, high + top + 0.37, (a.y + b.y) / 2),
          )
        }
      if (!rise && detail >= 2 && profile.waterTank) {
        const tankHeight = 1.5 + (featureSeed(id) % 4) * 0.15
        batch(
          '#384d57',
          new T.CylinderGeometry(0.75, 0.8, tankHeight, 10).translate(
            center.x,
            high + top + tankHeight / 2 + 0.12,
            center.y,
          ),
        )
        if (detail === 3)
          for (const offset of [-0.35, 0, 0.35])
            batch(
              'metal',
              new T.CylinderGeometry(0.82, 0.82, 0.045, 12).translate(
                center.x,
                high + top + tankHeight / 2 + 0.12 + offset,
                center.y,
              ),
            )
      }
      if (!rise && detail >= 2 && profile.stairHeadroom) {
        const w = Math.min(3.2, Math.max(1.8, size.x * 0.22))
        const d = Math.min(3.8, Math.max(2.2, size.y * 0.24))
        batch(
          profile.wall,
          new T.BoxGeometry(w, 2.35, d).translate(
            center.x + size.x * 0.16,
            high + top + 1.2,
            center.y + size.y * 0.12,
          ),
        )
        if (detail === 3)
          batch(
            'cement',
            new T.BoxGeometry(w + 0.18, 0.12, d + 0.18).translate(
              center.x + size.x * 0.16,
              high + top + 2.42,
              center.y + size.y * 0.12,
            ),
          )
      }
      if (detail >= 2)
        for (let i = 1; i < path.length; i++) {
          const a = path[i - 1],
            b = path[i],
            len = a.distanceTo(b)
          const yaw = -Math.atan2(b.y - a.y, b.x - a.x)
          const nx = (b.y - a.y) / len,
            nz = -(b.x - a.x) / len
          const wallFloor = floor((a.x + b.x) / 2, (a.y + b.y) / 2)
          if (i === frontEdge && len > 2 && !bottom)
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
          if (detail === 3 && i === frontEdge && len > 3) {
            const serviceHeight = Math.max(2.4, eaves - bottom - 0.35)
            batch(
              'drain-pipe',
              new T.CylinderGeometry(0.055, 0.065, serviceHeight, 6).translate(
                a.x + nx * 0.12,
                wallFloor + bottom + serviceHeight / 2,
                a.y + nz * 0.12,
              ),
            )
            if ((featureSeed(id) >>> 4) % 3 === 0)
              batch(
                'metal',
                new T.CylinderGeometry(0.025, 0.025, serviceHeight * 0.72, 5).translate(
                  b.x - (b.x - a.x) * 0.14 + nx * 0.1,
                  wallFloor + bottom + serviceHeight * 0.38,
                  b.y - (b.y - a.y) * 0.14 + nz * 0.1,
                ),
              )
          }
          for (let h = bottom + 2.45; h < eaves - 0.5; h += 3.2) {
            if (profile.balconies && h > 4 && len > 5 && i === frontEdge) {
              batch(
                'cement',
                new T.BoxGeometry(3, 0.2, 1.9)
                  .rotateY(yaw)
                  .translate((a.x + b.x) / 2, high + h - 1, (a.y + b.y) / 2),
              )
              if (detail === 3) {
                batch(
                  'metal',
                  new T.BoxGeometry(3, 0.065, 0.065)
                    .rotateY(yaw)
                    .translate(
                      (a.x + b.x) / 2 + nx * 0.92,
                      high + h - 0.26,
                      (a.y + b.y) / 2 + nz * 0.92,
                    ),
                )
                for (let rail = -2; rail <= 2; rail++)
                  batch(
                    'metal',
                    new T.BoxGeometry(0.055, 0.68, 0.055)
                      .rotateY(yaw)
                      .translate(
                        (a.x + b.x) / 2 + ((b.x - a.x) * rail) / 12 + nx * 0.92,
                        high + h - 0.6,
                        (a.y + b.y) / 2 + ((b.y - a.y) * rail) / 12 + nz * 0.92,
                      ),
                  )
              } else
                batch(
                  'metal',
                  new T.BoxGeometry(3, 0.72, 0.06)
                    .rotateY(yaw)
                    .translate(
                      (a.x + b.x) / 2 + nx * 0.92,
                      high + h - 0.6,
                      (a.y + b.y) / 2 + nz * 0.92,
                    ),
                )
            }
            if (len < 2) continue
            const window = new T.PlaneGeometry(len * 0.78, 1).rotateY(
              -Math.atan2(b.y - a.y, b.x - a.x),
            )
            for (let j = 0; j < 4; j++)
              window.attributes.uv.setX(
                j,
                (window.attributes.uv.getX(j) * len) / 3,
              )
              const seedOffset = (featureSeed(id) % 997) / 997
              for (let j = 0; j < 4; j++) {
                window.attributes.uv.setX(
                  j,
                  window.attributes.uv.getX(j) + seedOffset,
                )
                window.attributes.uv.setY(
                  j,
                  window.attributes.uv.getY(j) + h / 3.2,
                )
              }
              batch(
              'facade',
              window.translate(
                (a.x + b.x) / 2 + (0.05 * (b.y - a.y)) / len,
                high + h,
                (a.y + b.y) / 2 - (0.05 * (b.x - a.x)) / len,
              ),
              )
              if (detail === 3) {
                batch(
                  'cement',
                  new T.BoxGeometry(Math.min(len * 0.8, 3.1), 0.09, 0.18)
                    .rotateY(yaw)
                    .translate(
                      (a.x + b.x) / 2 + nx * 0.09,
                      high + h - 0.56,
                      (a.y + b.y) / 2 + nz * 0.09,
                    ),
                )
                if (
                  i === frontEdge &&
                  h > 3 &&
                  ((featureSeed(id) + Math.round(h * 10)) % 4 === 0)
                ) {
                  const along = ((featureSeed(id) >>> 8) % 3 - 1) * Math.min(1.25, len * 0.18)
                  batch(
                    'ac-unit',
                    new T.BoxGeometry(0.92, 0.62, 0.38)
                      .rotateY(yaw)
                      .translate(
                        (a.x + b.x) / 2 + ((b.x - a.x) * along) / len + nx * 0.25,
                        high + h - 0.88,
                        (a.y + b.y) / 2 + ((b.y - a.y) * along) / len + nz * 0.25,
                      ),
                  )
                  batch(
                    'metal',
                    new T.BoxGeometry(0.55, 0.34, 0.025)
                      .rotateY(yaw)
                      .translate(
                        (a.x + b.x) / 2 + ((b.x - a.x) * along) / len + nx * 0.46,
                        high + h - 0.88,
                        (a.y + b.y) / 2 + ((b.y - a.y) * along) / len + nz * 0.46,
                      ),
                  )
                }
              }
              if (profile.sunshades && h > bottom + 2.5)
                batch(
                  'cement',
                  new T.BoxGeometry(Math.min(len * 0.82, 3.2), 0.12, 0.55)
                    .rotateY(yaw)
                    .translate(
                      (a.x + b.x) / 2 + (0.27 * (b.y - a.y)) / len,
                      high + h + 0.68,
                      (a.y + b.y) / 2 - (0.27 * (b.x - a.x)) / len,
                    ),
                )
          }
          if (i === frontEdge && profile.shopfront && len > 4 && !bottom) {
            batch(
              profile.kind === 'old-city-mixed' ? 'corrugated-metal' : 'glass',
              new T.BoxGeometry(Math.min(len * 0.72, 7), 2.45, 0.12)
                .rotateY(yaw)
                .translate(
                  (a.x + b.x) / 2 + (0.07 * (b.y - a.y)) / len,
                  high + 1.35,
                  (a.y + b.y) / 2 - (0.07 * (b.x - a.x)) / len,
                ),
            )
            batch(
              'aluminium',
              new T.BoxGeometry(Math.min(len * 0.78, 7.5), 0.62, 0.22)
                .rotateY(yaw)
                .translate(
                  (a.x + b.x) / 2 + (0.13 * (b.y - a.y)) / len,
                  high + 3.05,
                  (a.y + b.y) / 2 - (0.13 * (b.x - a.x)) / len,
                ),
            )
          }
          if (i === frontEdge && profile.kind === 'industrial' && len > 8 && !bottom)
            batch(
              'corrugated-metal',
              new T.BoxGeometry(Math.min(len * 0.45, 7), 4.2, 0.16)
                .rotateY(yaw)
                .translate(
                  (a.x + b.x) / 2 + (0.09 * (b.y - a.y)) / len,
                  high + 2.1,
                  (a.y + b.y) / 2 - (0.09 * (b.x - a.x)) / len,
                ),
            )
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
        const unpaved = ['gravel', 'ground', 'dirt', 'unpaved', 'sand'].includes(
          t.surface,
        )
        if (kind === 'road' && detail === 2 && width >= 6 && !unpaved) {
          const angle = -Math.atan2(tangent.y, tangent.x)
          for (let d = 2; d < length - 1; d += 8) {
            const dash = Math.min(4, length - d)
            const point = a.clone().addScaledVector(tangent, d + dash / 2)
            const mark = new T.BoxGeometry(dash, 0.025, 0.12)
              .rotateY(angle)
              .translate(point.x, 0, point.y)
            const vertices = mark.attributes.position
            for (let k = 0; k < vertices.count; k++)
              vertices.setY(
                k,
                vertices.getY(k) +
                  floor(vertices.getX(k), vertices.getZ(k)) +
                  lift +
                  0.035,
              )
            batch('#ddd4b7', mark)
          }
        }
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
            batch('metal', track)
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
            ? 'railbed'
            : ['gravel', 'ground', 'dirt', 'unpaved', 'sand'].includes(
                  t.surface,
                )
              ? 'dirt'
              : width < 3
                ? 'road-concrete'
                : 'asphalt',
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
    // Semantic material batching combines extrusions, custom roof triangles and
    // primitive details. Normalize index layouts before merging them.
    const normalized = parts.map((part) => {
      const geometry = part.index ? part.toNonIndexed() : part.clone()
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals()
      if (!geometry.getAttribute('uv'))
        geometry.setAttribute(
          'uv',
          new T.Float32BufferAttribute(
            new Float32Array(geometry.getAttribute('position').count * 2),
            2,
          ),
        )
      for (const attribute of Object.keys(geometry.attributes))
        if (!['position', 'normal', 'uv'].includes(attribute))
          geometry.deleteAttribute(attribute)
      return geometry
    })
    const geometry = mergeGeometries(normalized)
    if (!geometry) {
      parts.forEach((part) => part.dispose())
      normalized.forEach((part) => part.dispose())
      continue
    }
    const material =
      name === 'facade'
        ? materials.facade()
        : name === 'lights'
          ? new T.MeshStandardMaterial({
              color: '#fff3d7',
              emissive: '#fff3d7',
              emissiveIntensity: 0,
            })
          : name === 'water'
            ? new T.MeshStandardMaterial({
                color: '#286f86',
                roughness: 0.22,
                metalness: 0.08,
                transparent: true,
                opacity: 0.88,
                side: T.DoubleSide,
              })
            : materials.surface(name)
    const mesh = new T.Mesh(geometry, material)
    mesh.userData.sharedMaterial = name !== 'lights' && name !== 'water'
    mesh.castShadow = detail >= 2 && !['asphalt', 'road-concrete', 'dirt', 'water', 'facade'].includes(name)
    mesh.receiveShadow = true
    mesh.name = name
    group.add(mesh)
    parts.forEach((p) => p.dispose())
    normalized.forEach((part) => part.dispose())
  }
  function nearLine(point: T.Vector2, path: Path, limit: number) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i],
        segment = b.clone().sub(a),
        lengthSq = segment.lengthSq()
      const amount = lengthSq
        ? T.MathUtils.clamp(point.clone().sub(a).dot(segment) / lengthSq, 0, 1)
        : 0
      if (point.distanceTo(a.clone().addScaledVector(segment, amount)) < limit)
        return true
    }
    return false
  }
  const safe = trees.filter(
    (p) =>
      !all.some((f) => {
        const kind = classify(f.t, f.path.length === 1)
        return (
          ((building(f.t) || water(f.t)) && inside(p, f.path)) ||
          ((kind === 'road' || kind === 'rail') && nearLine(p, f.path, 3.2))
        )
      }),
  )
  if (safe.length) {
    const foliage = new T.InstancedMesh(
      new T.IcosahedronGeometry(1, 1),
      materials.surface('foliage'),
      safe.length,
    )
    const trunks = new T.InstancedMesh(
      new T.CylinderGeometry(0.16, 0.28, 1, 6),
      materials.surface('wood'),
      safe.length,
    )
    const quaternion = new T.Quaternion()
    safe.forEach((p, i) => {
      const seed = featureSeed(
        Math.floor(p.x * 17) ^ Math.floor(p.y * 31) ^ i,
      )
      const height = 4.5 + (seed % 35) / 10
      const width = height * (seed % 9 === 0 ? 0.24 : 0.34)
      foliage.setMatrixAt(
        i,
        new T.Matrix4().compose(
          new T.Vector3(p.x, floor(p.x, p.y) + height * 0.72, p.y),
          quaternion,
          new T.Vector3(width, height * 0.38, width),
        ),
      )
      foliage.setColorAt(
        i,
        new T.Color(
          seed % 3 === 0
            ? 0x436f3d
            : seed % 3 === 1
              ? 0x2d6942
              : 0x557a3b,
        ),
      )
      trunks.setMatrixAt(
        i,
        new T.Matrix4().compose(
          new T.Vector3(p.x, floor(p.x, p.y) + height * 0.35, p.y),
          quaternion,
          new T.Vector3(1, height * 0.7, 1),
        ),
      )
    })
    foliage.castShadow = detail >= 2
    foliage.userData.sharedMaterial = true
    foliage.name = 'trees'
    trunks.castShadow = detail >= 2
    trunks.userData.sharedMaterial = true
    trunks.name = 'tree-trunks'
    group.add(trunks, foliage)
  }
  return group
}
type TagsNumber = Record<string, number>
export function dispose(group: T.Object3D) {
  group.traverse((o) => {
    if (o instanceof T.Mesh) {
      if (o instanceof T.InstancedMesh) o.dispose()
      o.geometry.dispose()
      if (!o.userData.sharedMaterial) {
        o.material.map?.dispose()
        o.material.dispose()
      }
    }
  })
  group.removeFromParent()
  ;(group.userData.materialLibrary as SceneryMaterialLibrary | undefined)?.dispose()
}
