import * as T from 'three'
import { dispose, generate, type Feature, type Floor } from './world.ts'

import { classify, surfaceColors } from './registry.ts'
import { terrain } from './terrain.ts'
import { SceneryMaterialLibrary } from './sceneryMaterials.ts'

export const size = 192
export const chunk = (value: number) => Math.floor(value / size + 0.5)
// Clip only mapped land surfaces. Buildings retain their complete original rings.
function clip(path: T.Vector2[], cx: number, cz: number) {
  let points = path.slice(0, -1)
  for (const axis of ['x', 'y'] as const)
    for (const sign of [-1, 1]) {
      const limit = (axis === 'x' ? cx : cz) + (sign * size) / 2
      const out: T.Vector2[] = []
      for (let i = 0; i < points.length; i++) {
        const a = points[i],
          b = points[(i + 1) % points.length]
        const keep = (v: T.Vector2) => (v[axis] - limit) * sign <= 0
        if (keep(a)) out.push(a)
        if (keep(a) !== keep(b))
          out.push(a.clone().lerp(b, (limit - a[axis]) / (b[axis] - a[axis])))
      }
      points = out
    }
  if (points.length < 3) return []
  points.push(points[0])
  return points
}
export class Chunks {
  root = new T.Group()
  materials = new SceneryMaterialLibrary()
  active = new Map<string, T.Group>()
  buckets = new Map<string, Feature[]>()
  queue: {
    i: number
    j: number
    key: string
    detail: number
    priority: number
  }[] = []
  last = ''
  failed = false
  obstacles: T.Object3D[] = []
  baseline = false
  constructor(items: Feature[]) {
    const add = (f: Feature) => {
      const key = chunk(f.center.x) + ',' + chunk(f.center.y)
      if (!this.buckets.has(key)) this.buckets.set(key, [])
      this.buckets.get(key)!.push(f)
    }
    for (const f of items) {
      const kind = classify(f.t, f.path.length === 1)
      if (
        kind === 'road' ||
        kind === 'rail' ||
        (kind === 'water' && !f.path[0].equals(f.path.at(-1)!))
      ) {
        // Keep long transport links visible when their midpoint is out of range.
        for (let i = 1; i < f.path.length; i++) {
          const a = f.path[i - 1],
            b = f.path[i]
          const steps = Math.ceil(a.distanceTo(b) / size)
          for (let k = 0; k < steps; k++) {
            const center = a.clone().lerp(b, (k + 0.5) / steps)
            if (Math.max(Math.abs(center.x), Math.abs(center.y)) > 2200)
              continue
            add({
              ...f,
              center,
              path: [
                a.clone().lerp(b, k / steps),
                a.clone().lerp(b, (k + 1) / steps),
              ],
            })
          }
        }
      } else if (
        kind in surfaceColors &&
        f.path.length >= 4 &&
        f.path[0].equals(f.path.at(-1)!)
      ) {
        const { min, max } = new T.Box2().setFromPoints(f.path)
        for (
          let i = Math.max(-10, chunk(min.x));
          i <= Math.min(10, chunk(max.x));
          i++
        )
          for (
            let j = Math.max(-10, chunk(min.y));
            j <= Math.min(10, chunk(max.y));
            j++
          ) {
            const center = new T.Vector2(i * size, j * size)
            const path = clip(f.path, center.x, center.y)
            if (path.length)
              add({
                ...f,
                path,
                center,
                holes: f.holes
                  .map((h) => clip(h, center.x, center.y))
                  .filter((h) => h.length),
              })
          }
      } else add(f)
    }
  }
  update(
    p: T.Vector3,
    direction: T.Vector3,
    r: number,
    floor: Floor,
    items: Feature[],
    quality = 2,
  ) {
    const x = chunk(p.x),
      z = chunk(p.z)
    const center = [x, z, r, quality].join(',')
    if (this.last !== center) {
      this.last = center
      this.queue = []
      const needed = new Set<string>()
      for (let i = x - r; i <= x + r; i++)
        for (let j = z - r; j <= z + r; j++) {
          const key = i + ',' + j
          const d = Math.max(Math.abs(i - x), Math.abs(j - z))
          const detail = Math.min(quality, d <= 1 ? 2 : d < r ? 1 : 0)
          needed.add(key)
          if (this.active.get(key)?.userData.detail !== detail) {
            const priority =
              d - ((i - x) * direction.x + (j - z) * direction.z) * 0.001
            this.queue.push({ i, j, key, detail, priority })
          }
        }
      this.queue.sort((a, b) => a.priority - b.priority)
      for (const [key, group] of this.active)
        if (!needed.has(key)) {
          dispose(group)
          this.active.delete(key)
        }
    }
    // Generate one queued tile per frame. A changed center drops obsolete work.
    const next = this.queue.shift()
    if (!next) return
    const { key, i, j, detail } = next
    const group = new T.Group()
    group.userData.detail = detail
    const tile = terrain(
      floor,
      i * size,
      j * size,
      size,
      detail === 2 ? 24 : 12,
      this.buckets.get(key),
    )
    group.add(tile)
    try {
      const objects = generate(
        this.buckets.get(key) ?? [],
        floor,
        items,
        detail,
        7,
        this.materials,
      )
      group.add(objects)
      // Keep the tile origin explicit for future region rebasing.
      objects.position.set(-i * size, 0, -j * size)
      group.position.set(i * size, 0, j * size)
      tile.position.copy(objects.position)
    } catch {
      this.failed = true
    }
    const old = this.active.get(key)
    if (old) dispose(old)
    this.active.set(key, group)
    this.root.add(group)
    this.applyComparison(group)
    this.obstacles = []
    this.root.traverse((obj) => {
      if (
        obj instanceof T.Mesh &&
        obj.name &&
        !(obj instanceof T.InstancedMesh)
      )
        this.obstacles.push(obj)
    })
  }
  private applyComparison(root: T.Object3D) {
    const detailOnly = new Set([
      'facade',
      'terracotta',
      'corrugated-metal',
      'cement',
      'trees',
      'tree-trunks',
      '#384d57',
      '#ddd4b7',
    ])
    root.traverse((object) => {
      if (object instanceof T.Mesh && detailOnly.has(object.name))
        object.visible = !this.baseline
    })
  }
  setBaseline(enabled: boolean) {
    if (this.baseline === enabled) return
    this.baseline = enabled
    this.materials.setBaseline(enabled)
    this.applyComparison(this.root)
  }
  dispose() {
    dispose(this.root)
    this.materials.dispose()
    this.active.clear()
    this.queue = []
    this.obstacles = []
  }
}
