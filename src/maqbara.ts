import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

// Coordinates of the central dome, OSM way 118729412.
export const maqbara = {
  lon: 75.320235,
  lat: 19.901448,
  yaw: -0.16,
  build: buildMaqbara,
}

export function buildMaqbara() {
  const root = new T.Group()
  const stone = new T.MeshStandardMaterial({ color: 0xb69881, roughness: 0.94 })
  const plaster = new T.MeshStandardMaterial({
    color: 0xe2cdb1,
    roughness: 0.88,
  })
  const marble = new T.MeshStandardMaterial({
    color: 0xfff7e6,
    roughness: 0.38,
  })
  const shade = new T.MeshStandardMaterial({ color: 0x715344 })
  const dark = new T.MeshStandardMaterial({ color: 0x342427 })
  const brass = new T.MeshStandardMaterial({
    color: 0xb68032,
    metalness: 0.46,
    roughness: 0.39,
  })
  let parent = root
  function put(
    g: T.BufferGeometry,
    m: T.Material,
    x: number,
    y: number,
    z: number,
  ) {
    const mesh = new T.Mesh(g, m)
    mesh.position.set(x, y, z)
    parent.add(mesh)
    return mesh
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    m: T.Material = plaster,
  ) {
    return put(new T.BoxGeometry(w, h, d), m, x, y + h / 2, z)
  }
  function round(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    m: T.Material = plaster,
    top = r,
    n = 16,
  ) {
    return put(new T.CylinderGeometry(top, r, h, n), m, x, y + h / 2, z)
  }
  function dome(x: number, y: number, z: number, r: number) {
    round(x, y, z, r, 0.24 * r, stone)
    round(x, y + 0.15 * r, z, r * 1.04, 0.09 * r, marble)
    const profile = [
      [1, 0.23],
      [1.03, 0.41],
      [1, 0.63],
      [0.91, 0.84],
      [0.76, 1.03],
      [0.54, 1.18],
      [0.28, 1.28],
      [0.12, 1.32],
      [0, 1.39],
    ]
    put(
      new T.LatheGeometry(
        profile.map(([a, b]) => new T.Vector2(a * r, b * r)),
        r > 4 ? 48 : 24,
      ),
      marble,
      x,
      y,
      z,
    )
    round(x, y + r * 1.31, z, r * 0.06, r * 0.66, brass, 0.012)
    for (let i = 0; i < 3; i++)
      put(
        new T.SphereGeometry(r * (0.106 - 0.022 * i), 12, 8),
        brass,
        x,
        y + r * (1.39 + 0.15 * i),
        z,
      )
  }
  function pavilion(x: number, y: number, z: number, r: number) {
    round(x, y, z, r * 1.2, 0.42, marble, r * 1.2, 8)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        px = x + r * 0.84 * Math.cos(a),
        pz = z + r * 0.84 * Math.sin(a)
      round(px, y, pz, 0.105 * r, 1.33 * r, plaster, 0.085 * r, 8)
      round(px, y + 1.06 * r, pz, 0.1 * r, 0.28 * r, marble, 0.26 * r, 8)
    }
    round(x, y + 1.3 * r, z, r * 1.26, 0.32, stone, r * 1.3, 8)
    dome(x, y + 1.3 * r + 0.32, z, r)
  }
  // A cusped cutout in an extruded rectangular surround leaves a deep reveal.
  function arch(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const s = new T.Shape(),
      r = w * 0.414
    s.moveTo(-w / 2, 0)
    s.lineTo(-w / 2, h)
    s.lineTo(w / 2, h)
    s.lineTo(w / 2, 0)
    s.lineTo(r, 0)
    for (let i = 0; i <= 120; i++) {
      const t = (Math.PI * i) / 120,
        k = 1 + 0.027 * Math.abs(Math.sin(t * 18))
      s.lineTo(
        r * Math.cos(t) * k,
        h * 0.53 +
          h * 0.37 * Math.sin(t) * k -
          h * 0.06 * Math.abs(Math.cos(t)),
      )
    }
    s.lineTo(-r, 0)
    s.closePath()
    put(
      new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }),
      marble,
      x,
      y,
      z,
    )
    box(x, y, z - 0.07, w, h, 0.08, stone)
    box(x, y, z, w * 0.31, h * 0.42, 0.05, dark)
    if (w > 8) {
      for (let row = 0; row < 6; row++)
        for (let col = -6; col <= 6; col++) {
          box(
            x + col * 0.6,
            y + 6.5 + row * 0.6,
            z + 0.035,
            0.37,
            0.37,
            0.045,
            plaster,
          ).rotation.z = Math.PI / 4
        }
      for (const side of [-1, 1]) {
        for (let j = 0; j < 24; j++)
          box(
            side * 5.16,
            y + j * 0.56 + 0.25,
            z + d + 0.11,
            0.24,
            0.24,
            0.04,
            stone,
          ).rotation.z = Math.PI / 4
        box(side * 1.88, y, z + 0.06, 0.2, 6.5, 0.16, marble)
      }
      box(0, y + 6.32, z + 0.05, 4, 0.23, 0.2, marble)
    }
    for (const side of [-1, 1])
      box(x + side * w * 0.47, y, z + d, 0.09, h, 0.1, plaster)
    box(x, y + h - 0.13, z + d, w, 0.14, 0.15, plaster)
  }
  box(0, -3, 0, 61, 7, 62, stone)
  box(0, 3.65, 0, 61.6, 0.5, 62.6, marble)
  box(0, 4, 0, 19, 13, 19)
  round(0, 17, 0, 6.45, 3.1)
  dome(0, 20, 0, 6.42)
  for (let i = 0; i < 4; i++) {
    parent = new T.Group()
    parent.rotation.y = (i * Math.PI) / 2
    root.add(parent)
    box(0, 4, 9.7, 11.2, 15, 1, plaster)
    arch(0, 4.16, 10.2, 11, 14.5, 1.72)
    box(0, 18.76, 11, 11.55, 0.37, 2.4, marble)
    for (let j = -8; j <= 8; j++)
      box(j * 0.66, 19.1, 11.8, 0.34, 0.34, 0.3).rotation.z = Math.PI / 4
    for (const sign of [-1, 1]) {
      for (let j = 0; j < 2; j++)
        arch(sign * 7.67, 4.18 + 6.35 * j, 9.52, 4.12, 6.28, 0.68)
      box(sign * 7.68, 16.8, 9.85, 4.3, 0.45, 1, marble)
    }
    pavilion(8.05, 17, 8.05, 2.32)
    round(10, 4, 10, 0.65, 15.2, plaster, 0.48, 8)
    box(10, 19, 10, 1.65, 0.4, 1.65, stone)
    for (const dx of [-0.48, 0, 0.48])
      for (const dz of [-0.48, 0, 0.48])
        round(10 + dx, 19.4, 10 + dz, 0.095, 1, dark)
    box(10, 20.4, 10, 1.48, 0.24, 1.48, marble)
    round(10, 20.64, 10, 0.18, 1.2, brass, 0)
    for (let j = -10; j <= 10; j++)
      if (Math.abs(j) > 1) {
        box(j * 2.55, 4.15, 30.6, 2.54, 0.82, 0.35, stone)
        for (let k = -2; k <= 2; k++)
          box(
            j * 2.55 + k * 0.44,
            4.43,
            30.8,
            0.23,
            0.23,
            0.1,
            shade,
          ).rotation.z = 0.785
      }
    for (const sign of [-1, 1])
      box(sign * 15.4, 4.97, 30.6, 23, 0.13, 0.48, marble)
    for (const y of [0, 1.4, 3.3]) box(0, y, 31, 61, 0.16, 0.28, plaster)
  }
  parent = root
  for (let i = 0; i < 24; i++)
    box(0, i * 0.174, 37 - i * 0.26, 7, 0.18, 0.34, plaster)
  for (const x of [-28, 28])
    for (const z of [-29, 29]) {
      round(x, 4, z, 2.43, 26, plaster, 1.74, 12)
      for (const y of [5, 13, 22, 29]) {
        const r = 2.47 - (y - 5) * 0.026
        round(x, y, z, r, 0.64, stone, r + 0.56, 12)
        round(x, y + 0.64, z, r + 0.65, 0.2, marble, r + 0.65, 12)
        round(x, y + 0.84, z, r + 0.38, 0.62, plaster, r + 0.38, 12)
        round(x, y + 1.46, z, r + 0.45, 0.11, stone, r + 0.45, 12)
      }
      for (let j = 0; j < 12; j++) {
        const a = ((j + 0.5) * Math.PI) / 6
        const shaft = round(
          x + 2.06 * Math.cos(a),
          5,
          z + 2.06 * Math.sin(a),
          0.09,
          24,
          marble,
          0.055,
          6,
        )
        shaft.rotation.order = 'YXZ'
        shaft.rotation.y = Math.PI / 2 - a
        shaft.rotation.x = -0.027
      }
      pavilion(x, 30.5, z, 1.78)
    }
  // Batch the stationary ornament by finish.
  root.updateMatrixWorld()
  const result = new T.Group()
  for (const material of [stone, plaster, marble, shade, dark, brass]) {
    const parts: T.BufferGeometry[] = []
    root.traverse((o) => {
      if (o instanceof T.Mesh && o.material === material) {
        const g = o.geometry as T.BufferGeometry
        parts.push((g.index ? g.toNonIndexed() : g).applyMatrix4(o.matrixWorld))
      }
    })
    result.add(new T.Mesh(mergeGeometries(parts), material))
  }
  return result
}
