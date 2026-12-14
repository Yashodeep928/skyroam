import * as T from 'three'
import type { Player } from './Player'

export class Character {
  model = new T.Group()
  arms: T.Group[] = []
  legs: T.Group[] = []
  time = 0
  constructor() {
    const body = this.model
    function part(
      parent: T.Group,
      color: number,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
    ) {
      const mesh = new T.Mesh(
        new T.SphereGeometry(1, 16, 12),
        new T.MeshStandardMaterial({ color }),
      )
      mesh.castShadow = true
      mesh.scale.set(w, h, d)
      mesh.position.set(x, y, z)
      parent.add(mesh)
    }
    const jacket = 0xea522b,
      boots = 0x172e48
    part(body, jacket, 0, 0.18, 0, 0.29, 0.44, 0.19)
    part(body, 0xe6a57a, 0, 0.72, 0, 0.18, 0.22, 0.18)
    part(body, 0x312223, 0, 0.82, 0.025, 0.195, 0.16, 0.19)
    part(body, 0xffca50, 0, 0.51, 0, 0.25, 0.09, 0.22)
    for (const side of [-1, 1]) {
      const arm = new T.Group(),
        leg = new T.Group()
      arm.position.set(side * 0.29, 0.4, 0)
      leg.position.set(side * 0.14, -0.14, 0)
      body.add(arm, leg)
      part(arm, jacket, 0, -0.3, 0, 0.104, 0.38, 0.11)
      part(arm, 0xe6a57a, 0, -0.66, 0, 0.085, 0.12, 0.09)
      part(leg, boots, 0, -0.39, 0, 0.13, 0.49, 0.14)
      part(leg, 0x252831, 0, -0.84, -0.06, 0.12, 0.1, 0.2)
      this.arms.push(arm)
      this.legs.push(leg)
    }
  }
  update(p: Player, dt: number, agl: number) {
    this.time += dt
    const speed = p.velocity.length()
    const fly = T.MathUtils.smoothstep(speed, 0, 22)
    const rising = Math.tanh(p.velocity.y / 12)
    const yaw =
      Math.hypot(p.velocity.x, p.velocity.z) > 0.5
        ? Math.atan2(-p.velocity.x, -p.velocity.z)
        : p.yaw
    const lean = -fly * 1.17 + rising * 0.72
    const orientation = new T.Quaternion().setFromEuler(
      new T.Euler(lean, yaw, p.bank, 'YXZ'),
    )
    this.model.position.copy(p.position)
    this.model.quaternion.slerp(orientation, 1 - Math.exp(-7 * dt))
    const hover = T.MathUtils.smoothstep(agl, 1.2, 2)
    this.arms.forEach((arm, i) => {
      const side = i ? 1 : -1
      const spread =
        0.15 + hover * 0.35 + fly * 0.9 - Math.max(0, speed - 22) * 0.017
      arm.rotation.z = T.MathUtils.damp(
        arm.rotation.z,
        side * spread + p.bank,
        7,
        dt,
      )
      arm.rotation.x = fly * Math.min(2, speed / 30)
      this.legs[i].rotation.x =
        hover * (0.2 + side * 0.14 * Math.sin(this.time * 2)) * (1 - fly)
    })
  }
}
