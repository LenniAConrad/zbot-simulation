import {
  getPistonBodyWorldProfile,
  getPistonHookWorldProfile,
  PISTON_BODY_HALF_LENGTH,
  PISTON_BODY_HALF_WIDTH,
} from '../geometry/partProfiles'
import { samplePistonTravelProfile } from '../geometry/travelProfile'
import { type EngineConfig, type EngineSnapshot, type PistonSnapshot, type Vector2 } from '../simulation/engineModel'
import type { SimulationState } from '../simulation/loop'

interface ScreenTransform {
  scale: number
  centerX: number
  centerY: number
  rotationAngle: number
  minSlideByPiston: number[]
  maxSlideByPiston: number[]
  minSlideGlobal: number
  maxSlideGlobal: number
  wheelOuterRadius: number
  outerEnvelopeRadius: number
}

interface SlideProfile {
  key: string
  minByPiston: number[]
  maxByPiston: number[]
  minGlobal: number
  maxGlobal: number
  wheelOuterRadius: number
  outerEnvelopeRadius: number
}

const TAU = Math.PI * 2
const HOOK_ENVELOPE_ALLOWANCE = 24

/**
 * Production-style drawing of the original radial-engine kinematics.
 *
 * The exterior view deliberately paints the complete moving mechanism first,
 * then masks everything inside the sealed wheel cover. This makes the hooks
 * the only moving parts visible outside the wheel. Cutaway mode exposes the
 * same geometry together with its guides, stops, bearing support, and carrier.
 */
export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement

  private readonly context: CanvasRenderingContext2D

  private showMaxExtensionCircles = false

  private showHooks = true

  private showInternals = false

  private showBlueprintLabels = true

  private slideProfile: SlideProfile | null = null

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

  public setShowInternals(enabled: boolean): void {
    this.showInternals = enabled
  }

  public setShowBlueprintLabels(enabled: boolean): void {
    this.showBlueprintLabels = enabled
  }

  public render(snapshot: EngineSnapshot, state: SimulationState): void {
    this.resizeToDisplaySize()

    const width = this.canvas.clientWidth || 960
    const height = this.canvas.clientHeight || 620

    this.context.setTransform(1, 0, 0, 1, 0, 0)
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)

    const dpr = window.devicePixelRatio || 1
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.context.fillStyle = '#ffffff'
    this.context.fillRect(0, 0, width, height)

    const transform = this.createScreenTransform(snapshot, state, width, height)

    this.drawMaximumEnvelope(snapshot, transform)
    if (this.showInternals) {
      this.drawCarrierPlate(snapshot, transform)
      this.drawCylinderAxes(snapshot, transform)
      this.drawControlHarness(snapshot, transform)
      this.drawGuideAssemblies(snapshot, transform)
      this.drawCrankAssembly(snapshot, transform)
      this.drawRodsAndPistons(snapshot, transform, true)
    } else {
      // Paint the mechanism before the opaque wheel skin. Material inside the
      // wheel radius is hidden, so only deployed hook material can be seen.
      this.drawRodsAndPistons(snapshot, transform, false)
      this.drawExteriorWheel(snapshot, transform)
    }

    this.drawCenterAxis(snapshot, transform)
    if (this.showBlueprintLabels) {
      this.drawBlueprintLabels(snapshot, state)
    }
  }

  private resizeToDisplaySize(): void {
    const dpr = window.devicePixelRatio || 1
    const cssWidth = this.canvas.clientWidth || 960
    const cssHeight = this.canvas.clientHeight || 620
    const targetWidth = Math.max(1, Math.round(cssWidth * dpr))
    const targetHeight = Math.max(1, Math.round(cssHeight * dpr))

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
    const slideProfile = this.getSlideProfile(snapshot.config)
    const extent = Math.max(220, slideProfile.outerEnvelopeRadius + 46)
    const padding = 24
    const scaleValue = Math.min(
      (width - padding * 2) / (extent * 2),
      (height - padding * 2) / (extent * 2),
    )

    return {
      scale: Math.max(0.28, scaleValue),
      centerX: width / 2,
      centerY: height / 2,
      rotationAngle: state.bodyRotationAngle,
      minSlideByPiston: slideProfile.minByPiston,
      maxSlideByPiston: slideProfile.maxByPiston,
      minSlideGlobal: slideProfile.minGlobal,
      maxSlideGlobal: slideProfile.maxGlobal,
      wheelOuterRadius: slideProfile.wheelOuterRadius,
      outerEnvelopeRadius: slideProfile.outerEnvelopeRadius,
    }
  }

  private drawMaximumEnvelope(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    if (!this.showMaxExtensionCircles) {
      return
    }

    const center = this.worldToScreen(snapshot.center, transform)
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1.2
    this.context.setLineDash([4, 3])
    this.context.beginPath()
    this.context.arc(center.x, center.y, transform.outerEnvelopeRadius * transform.scale, 0, TAU)
    this.context.stroke()
    this.context.setLineDash([])
  }

  private drawCarrierPlate(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    const center = this.worldToScreen(snapshot.center, transform)
    const outerRadius = transform.wheelOuterRadius
    const coverSeatRadius = outerRadius - 12
    const serviceOpeningRadius = Math.max(52, snapshot.config.crankRadius + 27)

    this.context.fillStyle = '#f4f4f0'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1.6
    this.context.beginPath()
    this.context.arc(center.x, center.y, outerRadius * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.fillStyle = '#ffffff'
    this.context.lineWidth = 1.2
    this.context.beginPath()
    this.context.arc(center.x, center.y, serviceOpeningRadius * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.lineWidth = 0.9
    this.context.beginPath()
    this.context.arc(center.x, center.y, coverSeatRadius * transform.scale, 0, TAU)
    this.context.stroke()

    for (const axis of snapshot.cylinderAxes) {
      const normal = leftNormal(axis.unit)
      const ribStart = serviceOpeningRadius - 2
      const ribEnd = Math.max(ribStart + 12, (transform.minSlideByPiston[axis.index] ?? transform.minSlideGlobal) - 27)
      const ribHalfWidth = 4
      this.drawPolygon(
        [
          localPoint(axis.unit, normal, ribStart, -ribHalfWidth),
          localPoint(axis.unit, normal, ribEnd, -ribHalfWidth),
          localPoint(axis.unit, normal, ribEnd, ribHalfWidth),
          localPoint(axis.unit, normal, ribStart, ribHalfWidth),
        ],
        transform,
        true,
        0.9,
        '#dcdcd6',
      )

      const fastenerRadius = outerRadius - 8
      this.drawFastener(localPoint(axis.unit, normal, fastenerRadius, -10), 2, transform)
      this.drawFastener(localPoint(axis.unit, normal, fastenerRadius, 10), 2, transform)
    }
  }

  private drawCylinderAxes(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    const center = this.worldToScreen(snapshot.center, transform)
    this.context.strokeStyle = '#858581'
    this.context.lineWidth = 0.65
    this.context.setLineDash([4, 4])

    for (const axis of snapshot.cylinderAxes) {
      const end = this.worldToScreen(scale(axis.unit, transform.wheelOuterRadius), transform)
      this.context.beginPath()
      this.context.moveTo(center.x, center.y)
      this.context.lineTo(end.x, end.y)
      this.context.stroke()
    }

    this.context.setLineDash([])
  }

  private drawControlHarness(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    const center = this.worldToScreen(snapshot.center, transform)
    const harnessRadius = Math.max(72, snapshot.config.crankRadius + 48)

    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 0.75
    this.context.setLineDash([2, 2])
    this.context.beginPath()
    this.context.arc(center.x, center.y, harnessRadius * transform.scale, 0, TAU)
    this.context.stroke()

    for (const axis of snapshot.cylinderAxes) {
      const minSlide = transform.minSlideByPiston[axis.index] ?? transform.minSlideGlobal
      const branchStart = this.worldToScreen(scale(axis.unit, harnessRadius), transform)
      const branchEnd = this.worldToScreen(
        add(scale(axis.unit, minSlide - 18), scale(leftNormal(axis.unit), -12)),
        transform,
      )
      this.context.beginPath()
      this.context.moveTo(branchStart.x, branchStart.y)
      this.context.lineTo(branchEnd.x, branchEnd.y)
      this.context.stroke()
    }

    this.context.setLineDash([])
  }

  private drawGuideAssemblies(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    for (const axis of snapshot.cylinderAxes) {
      const normal = leftNormal(axis.unit)
      const minSlide = transform.minSlideByPiston[axis.index] ?? transform.minSlideGlobal
      const maxSlide = transform.maxSlideByPiston[axis.index] ?? transform.maxSlideGlobal
      const guideStart = minSlide - PISTON_BODY_HALF_LENGTH - 11
      const guideEnd = maxSlide + PISTON_BODY_HALF_LENGTH + 5
      const housingHalfWidth = PISTON_BODY_HALF_WIDTH + 5

      this.drawPolygon(
        [
          localPoint(axis.unit, normal, guideStart, -housingHalfWidth),
          localPoint(axis.unit, normal, guideEnd, -housingHalfWidth),
          localPoint(axis.unit, normal, guideEnd, housingHalfWidth),
          localPoint(axis.unit, normal, guideStart, housingHalfWidth),
        ],
        transform,
        true,
        axis.index === 0 ? 1.4 : 0.85,
        '#eeeeea',
      )

      const railInset = housingHalfWidth - 2.7
      for (const side of [-1, 1]) {
        const start = this.worldToScreen(localPoint(axis.unit, normal, guideStart + 3, railInset * side), transform)
        const end = this.worldToScreen(localPoint(axis.unit, normal, guideEnd - 3, railInset * side), transform)
        this.context.strokeStyle = '#000000'
        this.context.lineWidth = 0.8
        this.context.beginPath()
        this.context.moveTo(start.x, start.y)
        this.context.lineTo(end.x, end.y)
        this.context.stroke()
      }

      const guideBlockCenters = [guideStart + 11, guideEnd - 11]
      for (const blockCenter of guideBlockCenters) {
        const blockHalfLength = 6
        this.drawPolygon(
          [
            localPoint(axis.unit, normal, blockCenter - blockHalfLength, -housingHalfWidth - 1),
            localPoint(axis.unit, normal, blockCenter + blockHalfLength, -housingHalfWidth - 1),
            localPoint(axis.unit, normal, blockCenter + blockHalfLength, housingHalfWidth + 1),
            localPoint(axis.unit, normal, blockCenter - blockHalfLength, housingHalfWidth + 1),
          ],
          transform,
          true,
          0.9,
          '#d7d7d1',
        )
        this.drawFastener(localPoint(axis.unit, normal, blockCenter, -housingHalfWidth + 2), 1.35, transform)
        this.drawFastener(localPoint(axis.unit, normal, blockCenter, housingHalfWidth - 2), 1.35, transform)
      }

      for (const stopDistance of [guideStart - 2, guideEnd + 2]) {
        this.drawPolygon(
          [
            localPoint(axis.unit, normal, stopDistance - 2, -housingHalfWidth - 2),
            localPoint(axis.unit, normal, stopDistance + 2, -housingHalfWidth - 2),
            localPoint(axis.unit, normal, stopDistance + 2, housingHalfWidth + 2),
            localPoint(axis.unit, normal, stopDistance - 2, housingHalfWidth + 2),
          ],
          transform,
          true,
          0.9,
          '#bdbdb7',
        )
      }

      const sensorCenter = localPoint(axis.unit, normal, guideStart + 8, -housingHalfWidth - 5)
      this.drawPolygon(
        [
          add(sensorCenter, add(scale(axis.unit, -3.5), scale(normal, -2))),
          add(sensorCenter, add(scale(axis.unit, 3.5), scale(normal, -2))),
          add(sensorCenter, add(scale(axis.unit, 3.5), scale(normal, 2))),
          add(sensorCenter, add(scale(axis.unit, -3.5), scale(normal, 2))),
        ],
        transform,
        true,
        0.8,
        '#ffffff',
      )
    }
  }

  private drawCrankAssembly(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    const center = this.worldToScreen(snapshot.center, transform)
    const crankPin = this.worldToScreen(snapshot.crankPin, transform)
    const crankDiscRadius = snapshot.config.crankRadius + 12

    this.context.fillStyle = '#ddddD7'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1.5
    this.context.beginPath()
    this.context.arc(center.x, center.y, crankDiscRadius * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.lineWidth = 0.8
    this.context.setLineDash([3, 3])
    this.context.beginPath()
    this.context.arc(center.x, center.y, snapshot.config.crankRadius * transform.scale, 0, TAU)
    this.context.stroke()
    this.context.setLineDash([])

    this.drawLinkPlate(snapshot.center, snapshot.crankPin, 13, transform, '#c6c6c0', 1.2)

    this.context.fillStyle = '#f5f5f1'
    this.context.lineWidth = 1.25
    this.context.beginPath()
    this.context.arc(crankPin.x, crankPin.y, 10 * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.fillStyle = '#ffffff'
    this.context.beginPath()
    this.context.arc(crankPin.x, crankPin.y, 5.2 * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()
  }

  private drawRodsAndPistons(
    snapshot: EngineSnapshot,
    transform: ScreenTransform,
    showDiagnostics: boolean,
  ): void {
    for (const piston of snapshot.pistons) {
      this.drawLinkPlate(
        piston.wristPin,
        piston.pistonPin,
        piston.index === 0 ? 8.5 : 6.5,
        transform,
        piston.index === 0 ? '#cecec8' : '#e7e7e2',
        piston.index === 0 ? 1.5 : 0.9,
      )

      this.drawPistonBody(piston, transform)
      this.drawPistonHook(piston, transform)
      this.drawJoint(this.worldToScreen(piston.wristPin, transform), piston.index === 0 ? 3.3 : 2.6)
      this.drawJoint(this.worldToScreen(piston.pistonPin, transform), piston.index === 0 ? 3 : 2.4)

      if (showDiagnostics && (snapshot.config.pistonCount <= 12 || piston.index === 0)) {
        this.drawPistonIndex(piston, transform)
      }
    }
  }

  private drawPistonBody(piston: PistonSnapshot, transform: ScreenTransform): void {
    this.drawPolygon(
      getPistonBodyWorldProfile(piston.pistonPin, piston.axisUnit),
      transform,
      true,
      piston.index === 0 ? 1.5 : 0.9,
      piston.index === 0 ? '#d5d5cf' : '#f0f0ec',
    )
  }

  private drawPistonHook(piston: PistonSnapshot, transform: ScreenTransform): void {
    if (!this.showHooks) {
      return
    }

    const baseCenter = add(piston.pistonPin, scale(piston.axisUnit, PISTON_BODY_HALF_LENGTH))
    this.drawPolygon(
      getPistonHookWorldProfile(baseCenter, piston.axisUnit),
      transform,
      true,
      piston.index === 0 ? 1.4 : 0.9,
      '#f8f8f5',
    )
  }

  private drawExteriorWheel(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    const center = this.worldToScreen(snapshot.center, transform)
    const outerRadius = transform.wheelOuterRadius
    const rimInnerRadius = outerRadius - 13
    const hubRadius = Math.max(34, snapshot.config.crankRadius + 5)

    this.context.fillStyle = '#ffffff'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1.7
    this.context.beginPath()
    this.context.arc(center.x, center.y, outerRadius * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.lineWidth = 1
    this.context.beginPath()
    this.context.arc(center.x, center.y, rimInnerRadius * transform.scale, 0, TAU)
    this.context.stroke()

    for (const axis of snapshot.cylinderAxes) {
      const normal = leftNormal(axis.unit)
      const spokeStart = this.worldToScreen(scale(axis.unit, hubRadius), transform)
      const spokeEnd = this.worldToScreen(scale(axis.unit, rimInnerRadius), transform)
      this.context.lineWidth = axis.index === 0 ? 1.5 : 1.1
      this.context.beginPath()
      this.context.moveTo(spokeStart.x, spokeStart.y)
      this.context.lineTo(spokeEnd.x, spokeEnd.y)
      this.context.stroke()

      const slotCenterDistance = outerRadius - 3
      const slotHalfLength = 8
      this.drawPolygon(
        [
          localPoint(axis.unit, normal, slotCenterDistance - 3, -slotHalfLength),
          localPoint(axis.unit, normal, slotCenterDistance + 3, -slotHalfLength),
          localPoint(axis.unit, normal, slotCenterDistance + 3, slotHalfLength),
          localPoint(axis.unit, normal, slotCenterDistance - 3, slotHalfLength),
        ],
        transform,
        true,
        0.8,
        '#f4f4f0',
      )

      this.drawFastener(localPoint(axis.unit, normal, outerRadius - 8, 22), 2.1, transform)
    }

    this.context.fillStyle = '#ffffff'
    this.context.lineWidth = 1.5
    this.context.beginPath()
    this.context.arc(center.x, center.y, hubRadius * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    for (let bolt = 0; bolt < 6; bolt += 1) {
      const angle = snapshot.theta + (bolt / 6) * TAU
      this.drawFastener(polar(hubRadius * 0.62, angle), 2.1, transform)
    }
  }

  private drawCenterAxis(snapshot: EngineSnapshot, transform: ScreenTransform): void {
    const hub = this.worldToScreen(snapshot.center, transform)
    const bearingOuterRadius = Math.max(11, snapshot.config.crankRadius * 0.42)

    this.context.fillStyle = '#f1f1ed'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1.5
    this.context.beginPath()
    this.context.arc(hub.x, hub.y, bearingOuterRadius * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.fillStyle = '#ffffff'
    this.context.lineWidth = 1.2
    this.context.beginPath()
    this.context.arc(hub.x, hub.y, 7 * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    const keyEnd = this.worldToScreen(polar(bearingOuterRadius - 2, snapshot.theta), transform)
    this.context.lineWidth = 1.5
    this.context.beginPath()
    this.context.moveTo(hub.x, hub.y)
    this.context.lineTo(keyEnd.x, keyEnd.y)
    this.context.stroke()
  }

  private drawBlueprintLabels(snapshot: EngineSnapshot, state: SimulationState): void {
    this.context.fillStyle = '#000000'
    this.context.font = "12px 'Space Mono', 'Courier New', monospace"

    this.context.fillText('RADIAL CRANK / PRODUCTION CONCEPT', 16, 22)
    this.context.fillText(`VIEW: ${this.showInternals ? 'CUTAWAY' : 'SEALED EXTERIOR'}`, 16, 40)
    this.context.fillText(`PISTONS: ${snapshot.config.pistonCount} / HOOKS: ${this.showHooks ? 'ON' : 'OFF'}`, 16, 58)
    this.context.fillText(`CRANK: R${snapshot.config.crankRadius.toFixed(1)} / DUAL BEARING SUPPORT`, 16, 76)
    this.context.fillText('GUIDANCE: DUAL BLOCKS / HARD STOPS / HOME SENSORS', 16, 94)
    this.context.fillText(`MAX ENVELOPE: ${this.showMaxExtensionCircles ? 'ON' : 'OFF'} / FPS: ${state.fps.toFixed(1)}`, 16, 112)
  }

  private drawLinkPlate(
    start: Vector2,
    end: Vector2,
    width: number,
    transform: ScreenTransform,
    fillStyle: string,
    lineWidth: number,
  ): void {
    const direction = normalize(subtract(end, start), { x: 1, y: 0 })
    const normal = leftNormal(direction)
    const halfWidth = width / 2
    this.drawPolygon(
      [
        add(start, scale(normal, -halfWidth)),
        add(end, scale(normal, -halfWidth)),
        add(end, scale(normal, halfWidth)),
        add(start, scale(normal, halfWidth)),
      ],
      transform,
      true,
      lineWidth,
      fillStyle,
    )

    for (const point of [start, end]) {
      const screen = this.worldToScreen(point, transform)
      this.context.fillStyle = fillStyle
      this.context.strokeStyle = '#000000'
      this.context.lineWidth = lineWidth
      this.context.beginPath()
      this.context.arc(screen.x, screen.y, halfWidth * transform.scale, 0, TAU)
      this.context.fill()
      this.context.stroke()
    }
  }

  private drawFastener(position: Vector2, radius: number, transform: ScreenTransform): void {
    const point = this.worldToScreen(position, transform)
    const screenRadius = Math.max(1.1, radius * transform.scale)
    this.context.fillStyle = '#ffffff'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 0.8
    this.context.beginPath()
    this.context.arc(point.x, point.y, screenRadius, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.beginPath()
    this.context.moveTo(point.x - screenRadius * 0.65, point.y)
    this.context.lineTo(point.x + screenRadius * 0.65, point.y)
    this.context.stroke()
  }

  private drawJoint(position: Vector2, radius: number): void {
    this.context.fillStyle = '#ffffff'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1
    this.context.beginPath()
    this.context.arc(position.x, position.y, radius, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.fillStyle = '#000000'
    this.context.beginPath()
    this.context.arc(position.x, position.y, Math.max(1, radius * 0.34), 0, TAU)
    this.context.fill()
  }

  private drawPistonIndex(piston: PistonSnapshot, transform: ScreenTransform): void {
    const normal = leftNormal(piston.axisUnit)
    const labelPoint = add(add(piston.pistonPin, scale(normal, 15)), scale(piston.axisUnit, 8))
    const screenPoint = this.worldToScreen(labelPoint, transform)

    this.context.fillStyle = '#000000'
    this.context.font = "10px 'Space Mono', 'Courier New', monospace"
    this.context.fillText(`P${piston.index}`, screenPoint.x, screenPoint.y)
  }

  private drawPolygon(
    profile: Vector2[],
    transform: ScreenTransform,
    fill: boolean,
    lineWidth = 1.2,
    fillStyle = '#ffffff',
  ): void {
    if (profile.length === 0) {
      return
    }

    const firstPoint = this.worldToScreen(profile[0], transform)
    this.context.lineWidth = lineWidth
    this.context.strokeStyle = '#000000'
    this.context.fillStyle = fillStyle
    this.context.beginPath()
    this.context.moveTo(firstPoint.x, firstPoint.y)

    for (let index = 1; index < profile.length; index += 1) {
      const point = this.worldToScreen(profile[index], transform)
      this.context.lineTo(point.x, point.y)
    }

    this.context.closePath()
    if (fill) {
      this.context.fill()
    }
    this.context.stroke()
  }

  private worldToScreen(point: Vector2, transform: ScreenTransform): Vector2 {
    const rotated = rotate(point, transform.rotationAngle)
    return {
      x: transform.centerX + rotated.x * transform.scale,
      y: transform.centerY - rotated.y * transform.scale,
    }
  }

  private getSlideProfile(config: EngineConfig): SlideProfile {
    const key = `${config.pistonCount}|${config.crankRadius}|${config.masterRodLength}|${config.articulatingRodLength}|${config.wristRingRadius}`
    if (this.slideProfile && this.slideProfile.key === key) {
      return this.slideProfile
    }

    const sampled = samplePistonTravelProfile(config)
    const wheelOuterRadius = sampled.outerEnvelopeRadius + 1

    this.slideProfile = {
      key,
      minByPiston: sampled.minByPiston,
      maxByPiston: sampled.maxByPiston,
      minGlobal: Math.min(...sampled.minByPiston),
      maxGlobal: sampled.maxGlobal,
      wheelOuterRadius,
      outerEnvelopeRadius: wheelOuterRadius + HOOK_ENVELOPE_ALLOWANCE,
    }

    return this.slideProfile
  }
}

function add(a: Vector2, b: Vector2): Vector2 {
  return {
    x: a.x + b.x,
    y: a.y + b.y,
  }
}

function subtract(a: Vector2, b: Vector2): Vector2 {
  return {
    x: a.x - b.x,
    y: a.y - b.y,
  }
}

function scale(point: Vector2, scalar: number): Vector2 {
  return {
    x: point.x * scalar,
    y: point.y * scalar,
  }
}

function normalize(point: Vector2, fallback: Vector2): Vector2 {
  const pointLength = Math.hypot(point.x, point.y)
  if (pointLength < 1e-9) {
    return fallback
  }
  return scale(point, 1 / pointLength)
}

function leftNormal(axis: Vector2): Vector2 {
  return {
    x: -axis.y,
    y: axis.x,
  }
}

function localPoint(axis: Vector2, normal: Vector2, radial: number, lateral: number): Vector2 {
  return add(scale(axis, radial), scale(normal, lateral))
}

function polar(radius: number, angle: number): Vector2 {
  return {
    x: radius * Math.cos(angle),
    y: radius * Math.sin(angle),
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
