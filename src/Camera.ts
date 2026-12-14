import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { Player } from './Player'

export const modes = ['Follow', 'First person', 'Free look', 'Development']
export class CameraRig {
  distance = 7
  height = 1.6
  roll = 0.22
  fovGain = 10
  last = -1
  ray = new T.Raycaster()
  update(
    p: Player,
    dt: number,
    model: T.Object3D,
    orbit: OrbitControls,
    obstacles: T.Object3D[],
    floor: (x: number, z: number) => number,
  ) {
    const camera = orbit.object as T.PerspectiveCamera
    const changed = this.last !== p.mode
    this.last = p.mode
    model.visible = p.mode !== 1
    orbit.enabled = p.mode === 3
    if (orbit.enabled) {
      if (changed) {
        document.exitPointerLock()
        orbit.target.copy(p.position)
        camera.position.copy(p.position).add(new T.Vector3(7, 6, 13))
        orbit.saveState()
      }
      orbit.update()
      return
    }
    const first = p.mode === 1
    const free = p.mode === 2
    const speed = p.velocity.length() / 66
    const aim = new T.Quaternion().setFromEuler(
      new T.Euler(
        free ? p.lookY : p.pitch,
        free ? p.lookX : p.yaw,
        p.bank * this.roll,
        'YXZ',
      ),
    )
    const head = p.position.clone().add(new T.Vector3(0, 0.65, 0))
    const desired = new T.Vector3(0, this.height, this.distance + speed * 4)
      .applyQuaternion(aim)
      .add(head)
    const smooth = changed ? 1 : 1 - Math.exp(-10 * dt)
    camera.position.lerp(first ? head : desired, first ? 1 : smooth)
    if (!first) {
      // Shorten the camera boom before it passes through a wall.
      const offset = camera.position.clone().sub(head)
      this.ray.far = offset.length()
      this.ray.set(head, offset.normalize())
      const hit = this.ray.intersectObjects(obstacles, false)[0]
      if (hit)
        camera.position
          .copy(head)
          .addScaledVector(offset, Math.max(0, hit.distance - 0.3))
      camera.position.y = Math.max(
        camera.position.y,
        floor(camera.position.x, camera.position.z) + 0.5,
      )
      model.visible = camera.position.distanceTo(head) > 1
    }
    camera.quaternion.slerp(aim, smooth)
    camera.fov = T.MathUtils.damp(camera.fov, 60 + speed * this.fovGain, 4, dt)
    camera.updateProjectionMatrix()
  }
}
