import { Vector3, type PerspectiveCamera } from 'three'
import type { Feature, Floor } from './world'
import { classify, distance, surfaceColors } from './registry'

// Draw OSM paths directly, without using any generated meshes or external tiles.
export function drawOverlay(
  canvas: HTMLCanvasElement,
  items: Feature[],
  floor: Floor,
  camera: PerspectiveCamera,
  player: Vector3,
  heading: number,
  labels: boolean,
  compare: boolean,
) {
  const ctx = canvas.getContext('2d')!
  const w = canvas.clientWidth,
    h = canvas.clientHeight
  if (!w || !h) return
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  ctx.clearRect(0, 0, w, h)
  const nearby = items
    .map((f) => ({ f, d: distance(f, player.x, player.z) }))
    .filter((a) => a.d < 450)
  if (compare) {
    const size = Math.min(340, w * 0.43, h * 0.6)
    ctx.save()
    ctx.translate(w - size / 2 - 20, h - size / 2 - 54)
    ctx.fillStyle = '#e4eadc'
    ctx.fillRect(-size / 2, -size / 2, size, size)
    ctx.beginPath()
    ctx.rect(-size / 2, -size / 2, size, size)
    ctx.clip()
    ctx.save()
    ctx.scale(size / 500, size / 500)
    ctx.translate(-player.x, -player.z)
    for (const { f } of nearby) {
      const kind = classify(f.t, f.path.length === 1)
      if (f.path.length === 1) {
        ctx.fillStyle = '#a2481c'
        ctx.beginPath()
        ctx.arc(f.center.x, f.center.y, 2.4, 0, Math.PI * 2)
        ctx.fill()
        continue
      }
      const color =
        kind === 'building'
          ? '#805f4f'
          : kind === 'road' || kind === 'rail'
            ? '#353e44'
            : surfaceColors[kind as keyof typeof surfaceColors] || '#7e898d'
      ctx.beginPath()
      for (const path of [f.path, ...f.holes]) {
        ctx.moveTo(path[0].x, path[0].y)
        for (const p of path.slice(1)) ctx.lineTo(p.x, p.y)
      }
      ctx.strokeStyle = color
      ctx.lineWidth = kind === 'road' ? 2.4 : 1
      if (f.path[0].equals(f.path.at(-1)!)) {
        ctx.fillStyle = color
        ctx.globalAlpha = kind === 'building' ? 0.85 : 0.36
        ctx.fill('evenodd')
        ctx.globalAlpha = 1
      }
      ctx.stroke()
    }
    ctx.restore()
    ctx.save()
    ctx.rotate((heading * Math.PI) / 180)
    ctx.fillStyle = '#d73214'
    ctx.strokeStyle = '#fff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(0, -12)
    ctx.lineTo(8, 8)
    ctx.lineTo(0, 4)
    ctx.lineTo(-8, 8)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
    ctx.restore()
    ctx.fillStyle = '#102430'
    ctx.fillRect(-size / 2, -size / 2, size, 25)
    ctx.fillStyle = 'white'
    ctx.font = '12px system-ui'
    ctx.fillText(
      'OSM paths   ·   500 m   ·   N ↑',
      -size / 2 + 10,
      -size / 2 + 17,
    )
    ctx.restore()
  }
  if (!labels) return
  const shown = new Set<string>()
  const boxes: number[][] = []
  ctx.font = '600 13px system-ui'
  for (const { f, d } of nearby.sort((a, b) => a.d - b.d)) {
    const name = f.t['name:en'] || f.t.name
    if (!name || shown.has(name) || d > 320) continue
    const anchor =
      f.path.length > 1 && !f.path[0].equals(f.path.at(-1)!)
        ? f.path[Math.floor(f.path.length / 2)]
        : f.center
    const p = new Vector3(
      anchor.x,
      floor(anchor.x, anchor.y) + 8,
      anchor.y,
    ).project(camera)
    if (Math.abs(p.z) > 1) continue
    const width = ctx.measureText(name).width + 16,
      x = ((p.x + 1) * w) / 2 - width / 2,
      y = ((1 - p.y) * h) / 2
    if (
      x < 6 ||
      x + width > w - 6 ||
      y < 120 ||
      y > h - 75 ||
      (compare && x + width > w * 0.54)
    )
      continue
    if (
      boxes.some(
        ([l, r, top]) => Math.abs(top - y) < 30 && x < r && x + width > l,
      )
    )
      continue
    boxes.push([x, x + width, y])
    ctx.fillStyle = 'rgba(12,28,37,.82)'
    ctx.fillRect(x, y, width, 24)
    ctx.fillStyle = 'white'
    ctx.fillText(name, x + 8, y + 17)
    shown.add(name)
    if (shown.size >= 7) break
  }
}
