import { computeEngineSnapshot, type EngineConfig, type EngineSnapshot, type PistonSnapshot, type Vector2 } from '../simulation/engineModel'
import type { SimulationState } from '../simulation/loop'

interface ScreenTransform {
  scale: number
  centerX: number
  centerY: number
  rotationAngle: number
  maxSlideByPiston: number[]
  maxSlideGlobal: number
  maxPistonHeadRadiusGlobal: number
}

interface MaxSlideProfile {
  key: string
  maxByPiston: number[]
  maxGlobal: number
}

const PISTON_BODY_HALF_LENGTH = 14
const PISTON_BODY_HALF_WIDTH = 7

export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement

  private readonly context: CanvasRenderingContext2D

  private showMaxExtensionCircles = false

  private showHooks = false

  private maxSlideProfile: MaxSlideProfile | null = null

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('Failed to create 2D canvas context.')
    }

    this.canvas = canvas
    this.context = context
  }

  public setShowMaxExtensionCircles(enabled: boolean): void {
    this.showMaxExtensionCircles = enabled
  }

  public setShowHooks(enabled: boolean): void {
    this.showHooks = enabled
  }

  public render(snapshot: EngineSnapshot, state: SimulationState): void {
    this.resizeToDisplaySize()

    const width = this.canvas.clientWidth
    const height = this.canvas.clientHeight

    this.context.setTransform(1, 0, 0, 1, 0, 0)
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)

    const dpr = window.devicePixelRatio || 1
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0)

    this.context.fillStyle = '#ffffff'
    this.context.fillRect(0, 0, width, height)

    const transform = this.createScreenTransform(snapshot, state, width, height)

    this.drawCylinderAxes(snapshot, transform)
    this.drawMaxExtensionRadiusCircle(snapshot, transform)
    this.drawCrankGuides(snapshot, transform)
    this.drawRodsAndPistons(snapshot, transform)
    this.drawCenterAxis(snapshot, transform)
    this.drawBlueprintLabels(snapshot, state)
  }

  private resizeToDisplaySize(): void {
    const dpr = window.devicePixelRatio || 1
    const targetWidth = Math.max(1, Math.round(this.canvas.clientWidth * dpr))
    const targetHeight = Math.max(1, Math.round(this.canvas.clientHeight * dpr))

    if (this.canvas.width !== targetWidth || this.canvas.height !== targetHeight) {
      this.canvas.width = targetWidth
      this.canvas.height = targetHeight
    }
  }

  private createScreenTransform(
    snapshot: EngineSnapshot,
    state: SimulationState,
    width: number,
    height: number,
  ): ScreenTransform {
    const maxSlideProfile = this.getMaxSlideProfile(snapshot.config)
    const maxPistonHeadRadiusGlobal = this.getMaxPistonHeadRadius(maxSlideProfile.maxByPiston)
    const extent = Math.max(220, maxPistonHeadRadiusGlobal + 70)
    const padding = 24
    const scale = Math.min((width - padding * 2) / (extent * 2), (height - padding * 2) / (extent * 2))

    return {
      scale,
      centerX: width / 2,
      centerY: height / 2,
      rotationAngle: state.bodyRotationAngle,
      maxSlideByPiston: maxSlideProfile.maxByPiston,
      maxSlideGlobal: maxSlideProfile.maxGlobal,
      maxPistonHeadRadiusGlobal,
    }
  }

  private drawCylinderAxes(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1

    for (const axis of snapshot.cylinderAxes) {
      const axisLength = transform.maxSlideByPiston[axis.index] ?? transform.maxSlideGlobal
      const start = this.worldToScreen(snapshot.center, transform)
      const end = this.worldToScreen(scale(axis.unit, axisLength), transform)

      this.context.beginPath()
      this.context.moveTo(start.x, start.y)
      this.context.lineTo(end.x, end.y)
      this.context.stroke()
    }
  }

  private drawMaxExtensionRadiusCircle(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    if (!this.showMaxExtensionCircles) {
      return
    }

    const center = this.worldToScreen(snapshot.center, transform)
    const radius = transform.maxPistonHeadRadiusGlobal * transform.scale

    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1.2
    this.context.setLineDash([4, 3])
    this.context.beginPath()
    this.context.arc(center.x, center.y, radius, 0, Math.PI * 2)
    this.context.stroke()

    this.context.setLineDash([])
  }

  private drawCrankGuides(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    const center = this.worldToScreen(snapshot.center, transform)

    this.context.strokeStyle = '#000000'

    this.context.lineWidth = 1
    this.context.beginPath()
    this.context.arc(center.x, center.y, snapshot.config.crankRadius * transform.scale, 0, Math.PI * 2)
    this.context.stroke()

    const crankPin = this.worldToScreen(snapshot.crankPin, transform)

    this.context.lineWidth = 2
    this.context.beginPath()
    this.context.moveTo(center.x, center.y)
    this.context.lineTo(crankPin.x, crankPin.y)
    this.context.stroke()

    this.context.lineWidth = 1
    this.context.beginPath()
    this.context.arc(
      crankPin.x,
      crankPin.y,
      snapshot.config.wristRingRadius * transform.scale,
      0,
      Math.PI * 2,
    )
    this.context.stroke()
  }

  private drawRodsAndPistons(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    for (const piston of snapshot.pistons) {
      const rodStart = this.worldToScreen(piston.wristPin, transform)
      const rodEnd = this.worldToScreen(piston.pistonPin, transform)

      this.context.strokeStyle = '#000000'
      this.context.lineWidth = piston.index === 0 ? 2.4 : 1.4
      this.context.beginPath()
      this.context.moveTo(rodStart.x, rodStart.y)
      this.context.lineTo(rodEnd.x, rodEnd.y)
      this.context.stroke()

      this.drawPistonBody(piston, transform)
      this.drawPistonHook(piston, transform)
      this.drawPin(rodStart)
      this.drawPin(rodEnd)
      this.drawPistonIndex(piston, transform)
    }
  }

  private drawPistonBody(piston: PistonSnapshot, transform: ScreenTransform): void {
    const axis = piston.axisUnit
    const normal = { x: -axis.y, y: axis.x }

    const c1 = add(
      add(piston.pistonPin, scale(axis, PISTON_BODY_HALF_LENGTH)),
      scale(normal, PISTON_BODY_HALF_WIDTH),
    )
    const c2 = add(
      add(piston.pistonPin, scale(axis, PISTON_BODY_HALF_LENGTH)),
      scale(normal, -PISTON_BODY_HALF_WIDTH),
    )
    const c3 = add(
      add(piston.pistonPin, scale(axis, -PISTON_BODY_HALF_LENGTH)),
      scale(normal, -PISTON_BODY_HALF_WIDTH),
    )
    const c4 = add(
      add(piston.pistonPin, scale(axis, -PISTON_BODY_HALF_LENGTH)),
      scale(normal, PISTON_BODY_HALF_WIDTH),
    )

    const s1 = this.worldToScreen(c1, transform)
    const s2 = this.worldToScreen(c2, transform)
    const s3 = this.worldToScreen(c3, transform)
    const s4 = this.worldToScreen(c4, transform)

    this.context.lineWidth = 1.3
    this.context.strokeStyle = '#000000'
    this.context.beginPath()
    this.context.moveTo(s1.x, s1.y)
    this.context.lineTo(s2.x, s2.y)
    this.context.lineTo(s3.x, s3.y)
    this.context.lineTo(s4.x, s4.y)
    this.context.closePath()
    this.context.stroke()
  }

  private drawPistonHook(piston: PistonSnapshot, transform: ScreenTransform): void {
    if (!this.showHooks) {
      return
    }

    const axis = piston.axisUnit
    const normal = scale({ x: -axis.y, y: axis.x }, -1)
    const hookLength = (PISTON_BODY_HALF_LENGTH * 4) / 3
    const hookHalfWidth = PISTON_BODY_HALF_WIDTH * 0.46

    // Anchor the hook directly to the piston's outer face.
    const baseCenter = add(piston.pistonPin, scale(axis, PISTON_BODY_HALF_LENGTH))
    const p0 = localHookPoint(baseCenter, axis, normal, 0.0, hookHalfWidth * 1.0) // bottom-left
    const p1 = localHookPoint(baseCenter, axis, normal, hookLength * 0.16, hookHalfWidth * 1.72)
    const p2 = localHookPoint(baseCenter, axis, normal, hookLength * 0.56, hookHalfWidth * 2.18)
    const p3 = localHookPoint(baseCenter, axis, normal, hookLength * 0.9, hookHalfWidth * 2.0) // top arc
    const p4 = localHookPoint(baseCenter, axis, normal, hookLength * 1.03, hookHalfWidth * 1.95)
    const p5 = localHookPoint(baseCenter, axis, normal, hookLength * 1.08, hookHalfWidth * 1.36)
    const p6 = localHookPoint(baseCenter, axis, normal, hookLength * 0.98, hookHalfWidth * 0.9) // top-right shoulder
    const p7 = localHookPoint(baseCenter, axis, normal, hookLength * 0.9, hookHalfWidth * 0.25)
    const p8 = localHookPoint(baseCenter, axis, normal, hookLength * 0.44, -hookHalfWidth * 0.78)
    const p9 = localHookPoint(baseCenter, axis, normal, 0.0, -hookHalfWidth * 0.66) // bottom-right

    const s0 = this.worldToScreen(p0, transform)
    const s1 = this.worldToScreen(p1, transform)
    const s2 = this.worldToScreen(p2, transform)
    const s3 = this.worldToScreen(p3, transform)
    const s4 = this.worldToScreen(p4, transform)
    const s5 = this.worldToScreen(p5, transform)
    const s6 = this.worldToScreen(p6, transform)
    const s7 = this.worldToScreen(p7, transform)
    const s8 = this.worldToScreen(p8, transform)
    const s9 = this.worldToScreen(p9, transform)

    this.context.strokeStyle = '#000000'
    this.context.fillStyle = '#ffffff'
    this.context.lineWidth = 1.2
    this.context.beginPath()
    this.context.moveTo(s0.x, s0.y)
    this.context.bezierCurveTo(s1.x, s1.y, s2.x, s2.y, s3.x, s3.y)
    this.context.bezierCurveTo(s4.x, s4.y, s5.x, s5.y, s6.x, s6.y)
    this.context.bezierCurveTo(s7.x, s7.y, s8.x, s8.y, s9.x, s9.y)
    this.context.lineTo(s0.x, s0.y)
    this.context.closePath()
    this.context.fill()
    this.context.stroke()
  }

  private drawCenterAxis(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    const hub = this.worldToScreen(snapshot.center, transform)
    const spokeLength = Math.max(12, snapshot.config.crankRadius * 0.75)

    const a = this.worldToScreen(
      {
        x: spokeLength * Math.cos(snapshot.theta),
        y: spokeLength * Math.sin(snapshot.theta),
      },
      transform,
    )

    const b = this.worldToScreen(
      {
        x: spokeLength * Math.cos(snapshot.theta + Math.PI / 2),
        y: spokeLength * Math.sin(snapshot.theta + Math.PI / 2),
      },
      transform,
    )

    this.context.lineWidth = 2.5
    this.context.strokeStyle = '#000000'

    this.context.beginPath()
    this.context.moveTo(hub.x, hub.y)
    this.context.lineTo(a.x, a.y)
    this.context.stroke()

    this.context.beginPath()
    this.context.moveTo(hub.x, hub.y)
    this.context.lineTo(b.x, b.y)
    this.context.stroke()

    this.context.beginPath()
    this.context.arc(hub.x, hub.y, 6, 0, Math.PI * 2)
    this.context.stroke()
  }

  private drawBlueprintLabels(snapshot: EngineSnapshot, state: SimulationState): void {
    this.context.fillStyle = '#000000'
    this.context.font = "12px 'Space Mono', 'Courier New', monospace"

    this.context.fillText('CENTER AXIS', 16, 22)
    this.context.fillText(`CRANK RADIUS: ${snapshot.config.crankRadius.toFixed(1)}`, 16, 40)
    this.context.fillText(`PISTONS: ${snapshot.config.pistonCount}`, 16, 58)
    this.context.fillText(`FPS: ${state.fps.toFixed(1)}`, 16, 76)
    this.context.fillText(`MAX CIRCLES: ${this.showMaxExtensionCircles ? 'ON' : 'OFF'}`, 16, 94)
    this.context.fillText(`HOOKS: ${this.showHooks ? 'ON' : 'OFF'}`, 16, 112)
  }

  private drawPin(position: Vector2): void {
    this.context.fillStyle = '#000000'
    this.context.beginPath()
    this.context.arc(position.x, position.y, 2.4, 0, Math.PI * 2)
    this.context.fill()
  }

  private drawPistonIndex(piston: PistonSnapshot, transform: ScreenTransform): void {
    const axis = piston.axisUnit
    const normal = { x: -axis.y, y: axis.x }
    const labelPoint = add(add(piston.pistonPin, scale(normal, 14)), scale(axis, 8))
    const screenPoint = this.worldToScreen(labelPoint, transform)

    this.context.fillStyle = '#000000'
    this.context.font = "11px 'Space Mono', 'Courier New', monospace"
    this.context.fillText(`#${piston.index}`, screenPoint.x, screenPoint.y)
  }

  private worldToScreen(point: Vector2, transform: ScreenTransform): Vector2 {
    const rotated = rotate(point, transform.rotationAngle)
    return {
      x: transform.centerX + rotated.x * transform.scale,
      y: transform.centerY - rotated.y * transform.scale,
    }
  }

  private getMaxSlideProfile(config: EngineConfig): MaxSlideProfile {
    const key = `${config.pistonCount}|${config.crankRadius}|${config.masterRodLength}|${config.articulatingRodLength}|${config.wristRingRadius}`
    if (this.maxSlideProfile && this.maxSlideProfile.key === key) {
      return this.maxSlideProfile
    }

    const sampleCount = 720
    const maxByPiston = Array.from({ length: config.pistonCount }, () => 0)

    for (let step = 0; step < sampleCount; step += 1) {
      const theta = (step / sampleCount) * Math.PI * 2
      const sample = computeEngineSnapshot(config, theta)
      for (const piston of sample.pistons) {
        maxByPiston[piston.index] = Math.max(maxByPiston[piston.index], piston.distanceAlongAxis)
      }
    }

    const maxGlobal = Math.max(...maxByPiston, 1)
    this.maxSlideProfile = {
      key,
      maxByPiston,
      maxGlobal,
    }

    return this.maxSlideProfile
  }

  private getMaxPistonHeadRadius(maxSlideByPiston: number[]): number {
    let maxRadius = 1

    for (const maxSlide of maxSlideByPiston) {
      const tipDistance = maxSlide + PISTON_BODY_HALF_LENGTH
      const cornerRadius = Math.hypot(tipDistance, PISTON_BODY_HALF_WIDTH)
      maxRadius = Math.max(maxRadius, cornerRadius)
    }

    return maxRadius
  }
}

function add(a: Vector2, b: Vector2): Vector2 {
  return {
    x: a.x + b.x,
    y: a.y + b.y,
  }
}

function scale(point: Vector2, scalar: number): Vector2 {
  return {
    x: point.x * scalar,
    y: point.y * scalar,
  }
}

function rotate(point: Vector2, angle: number): Vector2 {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  return {
    x: point.x * c - point.y * s,
    y: point.x * s + point.y * c,
  }
}

function localHookPoint(base: Vector2, axis: Vector2, normal: Vector2, u: number, v: number): Vector2 {
  return add(add(base, scale(axis, u)), scale(normal, v))
}
