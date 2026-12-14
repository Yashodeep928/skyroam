import { Vector3, Euler, Quaternion, MathUtils } from 'three'

export class Player {
  position = new Vector3(0, 28, 0)
  velocity = new Vector3()
  rotation = new Quaternion()
  keys = new Set<string>()
  yaw = 0
  pitch = -0.18
  sensitivity = 0.002
  active = false
  hover = false
  mode = 0
  lookX = 0
  lookY = 0
  bank = 0
  previousYaw = 0
  speed = 22
  get heading() {
    return (360 - (MathUtils.radToDeg(this.yaw) % 360)) % 360
  }

  mouse(x: number, y: number) {
    const clamp = (a: number) => MathUtils.clamp(a, -1.45, 1.45)
    if (this.mode === 2) {
      this.lookX -= x * this.sensitivity
      this.lookY = clamp(this.lookY - y * this.sensitivity)
    } else if (this.mode !== 3) {
      this.yaw -= x * this.sensitivity
      this.pitch = clamp(this.pitch - y * this.sensitivity)
    }
  }

  update(dt: number, ground = 0) {
    const held = (key: string) => Number(this.keys.has(key))
    this.rotation.setFromEuler(new Euler(this.pitch, this.yaw, 0, 'YXZ'))
    const direction = new Vector3(
      held('KeyD') - held('KeyA'),
      0,
      held('KeyS') - held('KeyW'),
    ).applyQuaternion(this.rotation)
    direction.y +=
      held('Space') -
      Number(this.keys.has('ControlLeft') || this.keys.has('ControlRight'))
    const boost = held('ShiftLeft') || held('ShiftRight')
    const sideways = held('KeyD') - held('KeyA')
    const target = direction
      .normalize()
      .multiplyScalar(
        this.hover || this.mode === 3 ? 0 : this.speed * (boost ? 3 : 1),
      )
    // Integrate linear drag exactly so distance is independent of frame duration.
    const drag = this.hover ? 9 : target.lengthSq() ? 3 : 2
    const decay = Math.exp(-drag * dt)
    this.position
      .addScaledVector(target, dt)
      .addScaledVector(this.velocity.clone().sub(target), (1 - decay) / drag)
    this.velocity.lerp(target, 1 - decay)
    const turn = (this.yaw - this.previousYaw) / Math.max(dt, 0.001)
    this.bank = MathUtils.damp(
      this.bank,
      MathUtils.clamp(turn * 0.2 - sideways * 0.12, -0.45, 0.45),
      6,
      dt,
    )
    this.previousYaw = this.yaw
    if (this.position.y <= ground + 1.2)
      this.velocity.y = Math.max(0, this.velocity.y)
    this.position.y = Math.max(ground + 1.2, this.position.y)
  }
}

export function bindInput(
  canvas: HTMLCanvasElement,
  player: Player,
  signal: AbortSignal,
) {
  const options = { signal }
  const clear = () => player.keys.clear()
  window.addEventListener('blur', clear, options)
  window.addEventListener(
    'keydown',
    (event) => {
      if (!player.active) return
      if (
        !/^(Key[WASDHV]|Space|Control(Left|Right)|Shift(Left|Right)|Escape)$/.test(
          event.code,
        )
      )
        return
      event.preventDefault()
      if (event.repeat) return
      if (event.code === 'Escape') document.exitPointerLock()
      if (event.code === 'KeyH') player.hover = !player.hover
      if (event.code === 'KeyV') player.mode = (player.mode + 1) % 4
      player.keys.add(event.code)
    },
    options,
  )
  window.addEventListener('keyup', (e) => player.keys.delete(e.code), options)
  canvas.addEventListener(
    'click',
    () => {
      if (player.active && player.mode !== 3)
        canvas.requestPointerLock()?.catch(() => clear())
    },
    options,
  )
  document.addEventListener(
    'mousemove',
    (e) => {
      if (
        player.active &&
        (document.pointerLockElement === canvas ||
          (e.target === canvas && e.buttons === 1))
      )
        player.mouse(e.movementX, e.movementY)
    },
    options,
  )
  signal.addEventListener('abort', () => {
    if (document.pointerLockElement === canvas) document.exitPointerLock()
  })
}
