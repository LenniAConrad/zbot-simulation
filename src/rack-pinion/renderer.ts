import {
  getPistonBodyWorldProfile,
  getPistonHookWorldProfile,
} from '../geometry/partProfiles'
import { createInvoluteGearProfile } from './gearProfile'
import type { RackPinionState } from './loop'
import {
  HOOKS_PER_ACTUATOR,
  type HookActuatorSnapshot,
  type HookMemberSnapshot,
  type RackPinionSnapshot,
  type RackPoint,
} from './model'

interface ScreenTransform {
  scale: number
  centerX: number
  centerY: number
}

const TAU = Math.PI * 2

export class RackPinionRenderer {
  private readonly canvas: HTMLCanvasElement

  private readonly context: CanvasRenderingContext2D

  private showMaxExtensionCircle = false

  private showLabels = true

  private showInternals = false

  private showBlueprintLabels = true

  private selectedRack = 0

  private selectedMember = 0

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d')
    if (!context) {
      throw new Error('Failed to create the rack-and-pinion canvas context.')
    }
    this.canvas = canvas
    this.context = context
  }

  public setShowMaxExtensionCircle(enabled: boolean): void {
    this.showMaxExtensionCircle = enabled
  }

  public setShowLabels(enabled: boolean): void {
    this.showLabels = enabled
  }

  public setShowInternals(enabled: boolean): void {
    this.showInternals = enabled
  }

  public setShowBlueprintLabels(enabled: boolean): void {
    this.showBlueprintLabels = enabled
  }

  public setSelectedActuator(index: number): void {
    const controlIndex = Math.max(0, Math.round(index))
    this.selectedRack = Math.floor(controlIndex / HOOKS_PER_ACTUATOR)
    this.selectedMember = controlIndex % HOOKS_PER_ACTUATOR
  }

  public render(snapshot: RackPinionSnapshot, state: RackPinionState): void {
    this.resizeToDisplaySize()

    const width = this.canvas.clientWidth || 960
    const height = this.canvas.clientHeight || 620
    const dpr = window.devicePixelRatio || 1

    this.context.setTransform(1, 0, 0, 1, 0, 0)
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.context.setTransform(dpr, 0, 0, dpr, 0, 0)
    this.context.fillStyle = '#ffffff'
    this.context.fillRect(0, 0, width, height)

    const transform = this.createScreenTransform(snapshot, width, height)
    this.drawMaximumEnvelope(snapshot, transform)
    if (this.showInternals) {
      this.drawAxes(snapshot, transform)
      this.drawWheelStructure(snapshot, transform)
      this.drawControlHarness(snapshot, transform)
      this.drawActuators(snapshot, transform, true)
    } else {
      // Render the complete mechanism first, then place an opaque wheel skin
      // over everything inside its radius. Only deployed hook material can
      // remain visible outside the skin.
      this.drawActuators(snapshot, transform, false)
      this.drawExteriorWheel(snapshot, transform)
    }
    this.drawCenterAxis(snapshot, transform)
    if (this.showBlueprintLabels) {
      this.drawBlueprintLabels(snapshot, state, width)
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
    snapshot: RackPinionSnapshot,
    width: number,
    height: number,
  ): ScreenTransform {
    const extent = snapshot.maxEnvelopeRadius + 46
    const padding = 24
    const scale = Math.max(
      0.35,
      Math.min((width - padding * 2) / (extent * 2), (height - padding * 2) / (extent * 2)),
    )

    return {
      scale,
      centerX: width / 2,
      centerY: height / 2,
    }
  }

  private drawAxes(snapshot: RackPinionSnapshot, transform: ScreenTransform): void {
    const center = this.worldToScreen(snapshot.center, transform)
    const selected = snapshot.actuators[this.selectedRack % snapshot.actuators.length]
    if (!selected) {
      return
    }
    const end = this.worldToScreen(scale(selected.axisUnit, snapshot.maxEnvelopeRadius), transform)
    this.context.strokeStyle = '#8c8c88'
    this.context.lineWidth = 0.7
    this.context.setLineDash([4, 4])
    this.context.beginPath()
    this.context.moveTo(center.x, center.y)
    this.context.lineTo(end.x, end.y)
    this.context.stroke()
    this.context.setLineDash([])
  }

  private drawMaximumEnvelope(snapshot: RackPinionSnapshot, transform: ScreenTransform): void {
    if (!this.showMaxExtensionCircle) {
      return
    }
    const center = this.worldToScreen(snapshot.center, transform)
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1.2
    this.context.setLineDash([4, 3])
    this.context.beginPath()
    this.context.arc(center.x, center.y, snapshot.maxEnvelopeRadius * transform.scale, 0, TAU)
    this.context.stroke()
    this.context.setLineDash([])
  }

  private drawWheelStructure(snapshot: RackPinionSnapshot, transform: ScreenTransform): void {
    const center = this.worldToScreen(snapshot.center, transform)
    const guideRingRadius = snapshot.wheelOuterRadius
    const coverSeatRadius = snapshot.wheelOuterRadius - 13
    const serviceOpeningRadius = Math.max(38, snapshot.hardware.guideRailStartDistance - 18)

    this.context.strokeStyle = '#000000'
    this.context.fillStyle = '#f5f5f1'
    this.context.lineWidth = 1.6
    this.context.beginPath()
    this.context.arc(center.x, center.y, guideRingRadius * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.fillStyle = '#ffffff'
    this.context.beginPath()
    this.context.arc(center.x, center.y, serviceOpeningRadius * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.lineWidth = 1
    this.context.beginPath()
    this.context.arc(center.x, center.y, coverSeatRadius * transform.scale, 0, TAU)
    this.context.stroke()

    for (const actuator of snapshot.actuators) {
      const ribStart = serviceOpeningRadius - 1
      const ribEnd = snapshot.hardware.guideRailStartDistance + 4
      const ribHalfWidth = 3.2
      this.drawPolygon([
        this.localToWorld(actuator, ribStart, -ribHalfWidth),
        this.localToWorld(actuator, ribEnd, -ribHalfWidth),
        this.localToWorld(actuator, ribEnd, ribHalfWidth),
        this.localToWorld(actuator, ribStart, ribHalfWidth),
      ], transform, true, 1, '#deded8')

      const fastenerRadius = snapshot.wheelOuterRadius - 7
      this.drawFastener(this.localToWorld(actuator, fastenerRadius, -8), 2.2, transform)
      this.drawFastener(this.localToWorld(actuator, fastenerRadius, 8), 2.2, transform)
    }

    this.drawSlipRing(snapshot, serviceOpeningRadius, transform)
  }

  private drawExteriorWheel(snapshot: RackPinionSnapshot, transform: ScreenTransform): void {
    const center = this.worldToScreen(snapshot.center, transform)
    const outerRadius = snapshot.wheelOuterRadius
    const rimInnerRadius = outerRadius - 13
    const hubRadius = 34

    this.context.fillStyle = '#ffffff'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1.6
    this.context.beginPath()
    this.context.arc(center.x, center.y, outerRadius * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.lineWidth = 1.1
    this.context.beginPath()
    this.context.arc(center.x, center.y, rimInnerRadius * transform.scale, 0, TAU)
    this.context.stroke()

    for (const actuator of snapshot.actuators) {
      const spokeStart = this.worldToScreen(scale(actuator.axisUnit, hubRadius), transform)
      const spokeEnd = this.worldToScreen(scale(actuator.axisUnit, rimInnerRadius), transform)
      this.context.lineWidth = 1.2
      this.context.beginPath()
      this.context.moveTo(spokeStart.x, spokeStart.y)
      this.context.lineTo(spokeEnd.x, spokeEnd.y)
      this.context.stroke()

      for (const member of actuator.hookMembers) {
        const slotWorld = this.localToWorld(actuator, outerRadius - 4, member.lateralOffset)
        const slotCenter = this.worldToScreen(slotWorld, transform)
        const slotHalf = scale(actuator.rackNormal, 7)
        const slotA = this.worldToScreen(add(slotWorld, slotHalf), transform)
        const slotB = this.worldToScreen(add(slotWorld, scale(slotHalf, -1)), transform)
        this.context.fillStyle = '#ffffff'
        this.context.lineWidth = 2.2
        this.context.beginPath()
        this.context.moveTo(slotA.x, slotA.y)
        this.context.lineTo(slotB.x, slotB.y)
        this.context.stroke()
        this.context.fillStyle = '#000000'
        this.context.beginPath()
        this.context.arc(slotCenter.x, slotCenter.y, 1.2, 0, TAU)
        this.context.fill()
      }

      const coverFastener = this.worldToScreen(
        this.localToWorld(actuator, outerRadius - 8, 22),
        transform,
      )
      this.context.fillStyle = '#ffffff'
      this.context.lineWidth = 1
      this.context.beginPath()
      this.context.arc(coverFastener.x, coverFastener.y, 2.2, 0, TAU)
      this.context.fill()
      this.context.stroke()
    }

    this.context.fillStyle = '#ffffff'
    this.context.lineWidth = 1.5
    this.context.beginPath()
    this.context.arc(center.x, center.y, hubRadius * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    for (let bolt = 0; bolt < 6; bolt += 1) {
      const point = add(snapshot.center, polar(22, snapshot.wheelAngle + (bolt / 6) * TAU))
      this.drawFastener(point, 2.1, transform)
    }
  }

  private drawControlHarness(snapshot: RackPinionSnapshot, transform: ScreenTransform): void {
    const harnessRadius = Math.max(30, snapshot.hardware.guideRailStartDistance - 10)
    const center = this.worldToScreen(snapshot.center, transform)
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 0.8
    this.context.setLineDash([2, 2])
    this.context.beginPath()
    this.context.arc(center.x, center.y, harnessRadius * transform.scale, 0, TAU)
    this.context.stroke()
    this.context.setLineDash([])

    for (const actuator of snapshot.actuators) {
      const branchStart = this.worldToScreen(
        this.localToWorld(actuator, harnessRadius, 0),
        transform,
      )
      const branchEnd = this.worldToScreen(
        add(actuator.pinionCenter, scale(actuator.axisUnit, -snapshot.outsideRadius - 5)),
        transform,
      )
      this.context.lineWidth = 0.75
      this.context.beginPath()
      this.context.moveTo(branchStart.x, branchStart.y)
      this.context.lineTo(branchEnd.x, branchEnd.y)
      this.context.stroke()
    }
  }

  private drawSlipRing(
    snapshot: RackPinionSnapshot,
    serviceOpeningRadius: number,
    transform: ScreenTransform,
  ): void {
    const center = this.worldToScreen(snapshot.center, transform)
    this.context.strokeStyle = '#000000'
    this.context.fillStyle = '#ffffff'
    this.context.lineWidth = 1
    for (const radius of [14, 19, 24]) {
      this.context.beginPath()
      this.context.arc(center.x, center.y, radius * transform.scale, 0, TAU)
      this.context.fill()
      this.context.stroke()
    }

    const connectorRadius = Math.min(serviceOpeningRadius - 5, 29)
    for (const actuator of snapshot.actuators) {
      this.drawFastener(scale(actuator.axisUnit, connectorRadius), 1.3, transform)
    }
  }

  private drawActuators(
    snapshot: RackPinionSnapshot,
    transform: ScreenTransform,
    showDiagnostics: boolean,
  ): void {
    for (const actuator of snapshot.actuators) {
      this.drawActuatorHousing(actuator, snapshot, transform)
      for (const member of actuator.hookMembers) {
        this.drawMotorMount(actuator, member, snapshot, transform)
        this.drawRackGuide(actuator, member, snapshot, transform)
        this.drawSliderTrack(actuator, member, snapshot, transform)
        this.drawRack(actuator, member, snapshot, transform)
        this.drawPinion(actuator, member, snapshot, transform)
        this.drawHookLinkage(actuator, member, snapshot, transform)
        this.drawHookAssembly(actuator, member, transform)
      }
      if (showDiagnostics) {
        this.drawIndex(actuator, transform)
      }
    }

    const selectedRack = snapshot.actuators[this.selectedRack % snapshot.actuators.length]
    const selectedMember = selectedRack?.hookMembers[this.selectedMember]
    if (selectedRack && selectedMember && showDiagnostics) {
      this.drawSelectedConstraint(selectedRack, selectedMember, snapshot, transform)
    }
  }

  private drawActuatorHousing(
    actuator: HookActuatorSnapshot,
    snapshot: RackPinionSnapshot,
    transform: ScreenTransform,
  ): void {
    const module = snapshot.config.gearModule
    const start = snapshot.hardware.guideRailStartDistance - 7
    const end = snapshot.hardware.guideRailEndDistance + 7
    const spread = Math.abs(actuator.hookMembers[0]?.lateralOffset ?? 0)
    const bottom = -snapshot.hardware.rackBodyHeight - spread - 5
    const top = snapshot.pitchRadius + snapshot.outsideRadius + spread + 5
    const corner = 3
    const housing = [
      this.localToWorld(actuator, start + corner, bottom),
      this.localToWorld(actuator, end - corner, bottom),
      this.localToWorld(actuator, end, bottom + corner),
      this.localToWorld(actuator, end, top - corner),
      this.localToWorld(actuator, end - corner, top),
      this.localToWorld(actuator, start + corner, top),
      this.localToWorld(actuator, start, top - corner),
      this.localToWorld(actuator, start, bottom + corner),
    ]
    this.drawPolygon(housing, transform, true, actuator.index === this.selectedRack ? 1.5 : 1, '#eeeeea')

    const inset = 3.2
    const cover = [
      this.localToWorld(actuator, start + inset, bottom + inset),
      this.localToWorld(actuator, end - inset, bottom + inset),
      this.localToWorld(actuator, end - inset, top - inset),
      this.localToWorld(actuator, start + inset, top - inset),
    ]
    this.drawPolygon(cover, transform, false, 0.75)

    const fastenerInset = 6
    for (const point of [
      this.localToWorld(actuator, start + fastenerInset, bottom + fastenerInset),
      this.localToWorld(actuator, end - fastenerInset, bottom + fastenerInset),
      this.localToWorld(actuator, start + fastenerInset, top - fastenerInset),
      this.localToWorld(actuator, end - fastenerInset, top - fastenerInset),
    ]) {
      this.drawFastener(point, Math.max(1.3, module), transform)
    }
  }

  private drawMotorMount(
    actuator: HookActuatorSnapshot,
    member: HookMemberSnapshot,
    snapshot: RackPinionSnapshot,
    transform: ScreenTransform,
  ): void {
    const center = this.worldToScreen(member.pinionCenter, transform)
    const motorRadius = snapshot.outsideRadius + 4.5
    this.context.fillStyle = this.isSelectedMember(actuator, member) ? '#c8c8c2' : '#e0e0da'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = this.isSelectedMember(actuator, member) ? 1.5 : 0.8
    this.context.beginPath()
    this.context.arc(center.x, center.y, motorRadius * transform.scale, 0, TAU)
    this.context.fill()
    this.context.stroke()

    this.context.fillStyle = '#f7f7f4'
    this.context.beginPath()
    this.context.arc(
      center.x,
      center.y,
      (snapshot.hardware.bearingOuterDiameter / 2) * transform.scale,
      0,
      TAU,
    )
    this.context.fill()
    this.context.stroke()

    this.context.fillStyle = '#ffffff'
    this.context.beginPath()
    this.context.arc(
      center.x,
      center.y,
      (snapshot.hardware.pinionShaftDiameter / 2) * transform.scale,
      0,
      TAU,
    )
    this.context.fill()
    this.context.stroke()

    const boltRadius = motorRadius - 3.5
    for (const angle of [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4]) {
      const bolt = add(
        member.pinionCenter,
        add(
          scale(actuator.axisUnit, Math.cos(angle) * boltRadius),
          scale(actuator.rackNormal, Math.sin(angle) * boltRadius),
        ),
      )
      this.drawFastener(bolt, 1.2, transform)
    }
  }

  private drawRackGuide(
    actuator: HookActuatorSnapshot,
    member: HookMemberSnapshot,
    snapshot: RackPinionSnapshot,
    transform: ScreenTransform,
  ): void {
    const guideStart = snapshot.hardware.guideRailStartDistance
    const guideEnd = snapshot.hardware.guideRailEndDistance
    const rackBottom = -snapshot.hardware.rackBodyHeight
    const guideBottom = rackBottom - 5
    const guideTop = rackBottom - 1
    const rail = [
      this.memberLocalToWorld(actuator, member, guideStart, guideBottom),
      this.memberLocalToWorld(actuator, member, guideEnd, guideBottom),
      this.memberLocalToWorld(actuator, member, guideEnd, guideTop),
      this.memberLocalToWorld(actuator, member, guideStart, guideTop),
    ]
    this.drawPolygon(rail, transform, true, 1, '#c8c8c2')

    const blockLength = snapshot.hardware.guideBlockLength
    const blockCenters = [guideStart + blockLength / 2, guideEnd - blockLength / 2]
    for (const blockCenter of blockCenters) {
      const block = [
        this.memberLocalToWorld(actuator, member, blockCenter - blockLength / 2, guideBottom - 1),
        this.memberLocalToWorld(actuator, member, blockCenter + blockLength / 2, guideBottom - 1),
        this.memberLocalToWorld(actuator, member, blockCenter + blockLength / 2, -1.2),
        this.memberLocalToWorld(actuator, member, blockCenter - blockLength / 2, -1.2),
      ]
      this.drawPolygon(block, transform, true, 1, '#e1e1dc')
      this.drawFastener(
        this.memberLocalToWorld(actuator, member, blockCenter, guideBottom + 1),
        1.4,
        transform,
      )
    }
  }

  private drawSliderTrack(
    actuator: HookActuatorSnapshot,
    member: HookMemberSnapshot,
    snapshot: RackPinionSnapshot,
    transform: ScreenTransform,
  ): void {
    const start = snapshot.hardware.sliderTrackStartDistance
    const end = snapshot.hardware.sliderTrackEndDistance
    const y = snapshot.sliderOffset
    const trackHalfWidth = 2.7
    const track = [
      this.memberLocalToWorld(actuator, member, start, y - trackHalfWidth),
      this.memberLocalToWorld(actuator, member, end, y - trackHalfWidth),
      this.memberLocalToWorld(actuator, member, end, y + trackHalfWidth),
      this.memberLocalToWorld(actuator, member, start, y + trackHalfWidth),
    ]
    this.drawPolygon(track, transform, true, 1, '#d2d2cc')

    const stopWidth = 3.5
    for (const x of [start - stopWidth / 2, end + stopWidth / 2]) {
      const stop = [
        this.memberLocalToWorld(actuator, member, x - stopWidth / 2, y - 6),
        this.memberLocalToWorld(actuator, member, x + stopWidth / 2, y - 6),
        this.memberLocalToWorld(actuator, member, x + stopWidth / 2, y + 6),
        this.memberLocalToWorld(actuator, member, x - stopWidth / 2, y + 6),
      ]
      this.drawPolygon(stop, transform, true, 1, '#bcbcb6')
    }

    const carriageHalfLength = 5.5
    const carriageHalfWidth = 4.5
    const carriage = [
      this.memberLocalToWorld(actuator, member, member.rackEndDistance - carriageHalfLength, y - carriageHalfWidth),
      this.memberLocalToWorld(actuator, member, member.rackEndDistance + carriageHalfLength, y - carriageHalfWidth),
      this.memberLocalToWorld(actuator, member, member.rackEndDistance + carriageHalfLength, y + carriageHalfWidth),
      this.memberLocalToWorld(actuator, member, member.rackEndDistance - carriageHalfLength, y + carriageHalfWidth),
    ]
    this.drawPolygon(
      carriage,
      transform,
      true,
      this.isSelectedMember(actuator, member) ? 1.5 : 0.8,
      '#ecece7',
    )

    const sensorX = start + 7
    const sensorY = y - 7.5
    const sensor = [
      this.memberLocalToWorld(actuator, member, sensorX - 3.5, sensorY - 2),
      this.memberLocalToWorld(actuator, member, sensorX + 3.5, sensorY - 2),
      this.memberLocalToWorld(actuator, member, sensorX + 3.5, sensorY + 2),
      this.memberLocalToWorld(actuator, member, sensorX - 3.5, sensorY + 2),
    ]
    this.drawPolygon(sensor, transform, true, 0.9, member.atHomeStop ? '#000000' : '#ffffff')
  }

  private drawRack(
    actuator: HookActuatorSnapshot,
    member: HookMemberSnapshot,
    snapshot: RackPinionSnapshot,
    transform: ScreenTransform,
  ): void {
    const module = snapshot.config.gearModule
    const pressureAngle = (snapshot.config.pressureAngleDeg * Math.PI) / 180
    const addendum = module
    const dedendum = 1.25 * module
    const rootY = -dedendum
    const tipY = addendum
    const bodyBottomY = -snapshot.hardware.rackBodyHeight
    const body = [
      this.memberLocalToWorld(actuator, member, member.rackStartDistance, rootY),
      this.memberLocalToWorld(actuator, member, member.rackEndDistance, rootY),
      this.memberLocalToWorld(actuator, member, member.rackEndDistance, bodyBottomY),
      this.memberLocalToWorld(actuator, member, member.rackStartDistance, bodyBottomY),
    ]
    this.drawPolygon(
      body,
      transform,
      true,
      this.isSelectedMember(actuator, member) ? 1.8 : 0.9,
      '#f8f8f5',
    )

    const halfToothAtPitch = snapshot.circularPitch / 4
    const rootHalfWidth = halfToothAtPitch + dedendum * Math.tan(pressureAngle)
    const tipHalfWidth = halfToothAtPitch - addendum * Math.tan(pressureAngle)
    const firstOffset = Math.ceil(
      (member.rackStartDistance + rootHalfWidth - member.rackToothOriginDistance) /
        snapshot.circularPitch,
    )
    const lastOffset = Math.floor(
      (member.rackEndDistance - rootHalfWidth - member.rackToothOriginDistance) /
        snapshot.circularPitch,
    )

    for (let offset = firstOffset; offset <= lastOffset; offset += 1) {
      const center = member.rackToothOriginDistance + offset * snapshot.circularPitch
      const tooth = [
        this.memberLocalToWorld(actuator, member, center - rootHalfWidth, rootY),
        this.memberLocalToWorld(actuator, member, center - tipHalfWidth, tipY),
        this.memberLocalToWorld(actuator, member, center + tipHalfWidth, tipY),
        this.memberLocalToWorld(actuator, member, center + rootHalfWidth, rootY),
      ]
      this.drawPolygon(tooth, transform, true, 0.85, '#f8f8f5')
    }
  }

  private drawPinion(
    actuator: HookActuatorSnapshot,
    member: HookMemberSnapshot,
    snapshot: RackPinionSnapshot,
    transform: ScreenTransform,
  ): void {
    const localProfile = createInvoluteGearProfile(snapshot, member.pinionAngle)
    const worldProfile = localProfile.map((point) =>
      add(
        member.pinionCenter,
        add(scale(actuator.axisUnit, point.x), scale(actuator.rackNormal, point.y)),
      ),
    )
    this.drawPolygon(
      worldProfile,
      transform,
      true,
      this.isSelectedMember(actuator, member) ? 1.8 : 0.9,
      '#f4f4f0',
    )

    const center = this.worldToScreen(member.pinionCenter, transform)
    this.context.fillStyle = '#ffffff'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1.2
    this.context.beginPath()
    this.context.arc(
      center.x,
      center.y,
      Math.max(2.2, (snapshot.hardware.pinionShaftDiameter / 2) * transform.scale),
      0,
      TAU,
    )
    this.context.fill()
    this.context.stroke()

    const markerWorld = add(
      member.pinionCenter,
      add(
        scale(actuator.axisUnit, Math.cos(member.pinionAngle) * snapshot.pitchRadius * 0.65),
        scale(actuator.rackNormal, Math.sin(member.pinionAngle) * snapshot.pitchRadius * 0.65),
      ),
    )
    const marker = this.worldToScreen(markerWorld, transform)
    this.context.beginPath()
    this.context.moveTo(center.x, center.y)
    this.context.lineTo(marker.x, marker.y)
    this.context.stroke()
  }

  private drawHookAssembly(
    actuator: HookActuatorSnapshot,
    member: HookMemberSnapshot,
    transform: ScreenTransform,
  ): void {
    const selected = this.isSelectedMember(actuator, member)
    this.drawPolygon(
      getPistonBodyWorldProfile(member.bodyCenter, member.hookAxisUnit),
      transform,
      true,
      selected ? 1.5 : 0.9,
      selected ? '#dfdfd9' : '#f1f1ed',
    )
    this.drawPolygon(
      getPistonHookWorldProfile(member.hookBase, member.hookAxisUnit),
      transform,
      true,
      selected ? 1.4 : 0.9,
      '#f8f8f5',
    )

    const bodyPin = this.worldToScreen(member.bodyCenter, transform)
    this.context.fillStyle = '#000000'
    this.context.beginPath()
    this.context.arc(bodyPin.x, bodyPin.y, selected ? 2.2 : 1.7, 0, TAU)
    this.context.fill()
  }

  private drawHookLinkage(
    actuator: HookActuatorSnapshot,
    member: HookMemberSnapshot,
    snapshot: RackPinionSnapshot,
    transform: ScreenTransform,
  ): void {
    const rackBracketBase = this.memberLocalToWorld(
      actuator,
      member,
      member.rackEndDistance,
      -snapshot.hardware.rackBodyHeight / 2,
    )
    const selected = this.isSelectedMember(actuator, member)
    const bracketWidth = selected ? 5.5 : 4.5
    const rodWidth = selected ? 6.5 : 5.5
    const rockerWidth = selected ? 8 : 7
    this.drawLinkPlate(rackBracketBase, member.sliderJoint, bracketWidth, transform, '#d7d7d1')
    this.drawLinkPlate(member.sliderJoint, member.crankPin, rodWidth, transform, '#efefeb')
    this.drawLinkPlate(member.hookPivot, member.crankPin, rockerWidth, transform, '#d7d7d1')

    const pivotBoss = this.worldToScreen(member.hookPivot, transform)
    this.context.fillStyle = '#e4e4df'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = selected ? 1.5 : 0.8
    this.context.beginPath()
    this.context.arc(
      pivotBoss.x,
      pivotBoss.y,
      (snapshot.hardware.hookPivotDiameter / 2 + 3) * transform.scale,
      0,
      TAU,
    )
    this.context.fill()
    this.context.stroke()

    this.drawTorsionSpring(actuator, member, snapshot, transform)

    const linkPinRadius = Math.max(2.1, (snapshot.hardware.linkPinDiameter / 2) * transform.scale)
    const hookPinRadius = Math.max(2.7, (snapshot.hardware.hookPivotDiameter / 2) * transform.scale)
    this.drawJoint(this.worldToScreen(member.sliderJoint, transform), linkPinRadius)
    this.drawJoint(this.worldToScreen(member.crankPin, transform), linkPinRadius)
    this.drawJoint(pivotBoss, hookPinRadius)
  }

  private drawTorsionSpring(
    actuator: HookActuatorSnapshot,
    member: HookMemberSnapshot,
    snapshot: RackPinionSnapshot,
    transform: ScreenTransform,
  ): void {
    const pivot = this.worldToScreen(member.hookPivot, transform)
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 0.8
    for (const radius of [5.8, 7.2]) {
      this.context.beginPath()
      this.context.arc(
        pivot.x,
        pivot.y,
        radius * transform.scale,
        member.hookAxisAngle + 0.25,
        member.hookAxisAngle + Math.PI * 1.7,
      )
      this.context.stroke()
    }

    const springTail = this.worldToScreen(
      this.memberLocalToWorld(actuator, member, snapshot.hookPivotRadius - 11, -8),
      transform,
    )
    this.context.beginPath()
    this.context.moveTo(pivot.x, pivot.y)
    this.context.lineTo(springTail.x, springTail.y)
    this.context.stroke()
  }

  private drawIndex(actuator: HookActuatorSnapshot, transform: ScreenTransform): void {
    if (!this.showLabels) {
      return
    }
    const labelWorld = add(actuator.pinionCenter, scale(actuator.axisUnit, -20))
    const point = this.worldToScreen(labelWorld, transform)
    this.context.fillStyle = '#000000'
    const labelSize = Math.max(7, Math.min(10, 8 * transform.scale))
    this.context.font = `${labelSize}px 'Space Mono', 'Courier New', monospace`
    this.context.fillText(`A${actuator.index}`, point.x, point.y)
  }

  private drawSelectedConstraint(
    actuator: HookActuatorSnapshot,
    member: HookMemberSnapshot,
    snapshot: RackPinionSnapshot,
    transform: ScreenTransform,
  ): void {
    const pitchCenter = this.worldToScreen(member.pinionCenter, transform)
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 0.9
    this.context.setLineDash([3, 3])
    this.context.beginPath()
    this.context.arc(pitchCenter.x, pitchCenter.y, snapshot.pitchRadius * transform.scale, 0, TAU)
    this.context.stroke()
    this.context.setLineDash([])

    const contact = this.worldToScreen(
      this.memberLocalToWorld(actuator, member, snapshot.driveRadius, 0),
      transform,
    )
    this.context.fillStyle = '#000000'
    this.context.beginPath()
    this.context.arc(contact.x, contact.y, 2.3, 0, TAU)
    this.context.fill()

    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 0.9
    this.context.setLineDash([3, 3])
    this.context.beginPath()
    const sweepSteps = 20
    for (let step = 0; step <= sweepSteps; step += 1) {
      const hookAngle =
        snapshot.deployedHookAngle +
        (snapshot.stowedHookAngle - snapshot.deployedHookAngle) * (step / sweepSteps)
      const sweepPoint = this.worldToScreen(
        this.memberLocalToWorld(
          actuator,
          member,
          snapshot.hookPivotRadius + Math.cos(hookAngle) * 31,
          Math.sin(hookAngle) * 31,
        ),
        transform,
      )
      if (step === 0) {
        this.context.moveTo(sweepPoint.x, sweepPoint.y)
      } else {
        this.context.lineTo(sweepPoint.x, sweepPoint.y)
      }
    }
    this.context.stroke()
    this.context.setLineDash([])

  }

  private drawCenterAxis(snapshot: RackPinionSnapshot, transform: ScreenTransform): void {
    const center = this.worldToScreen(snapshot.center, transform)
    const spokeLength = 24
    const a = this.worldToScreen(scale(unit(snapshot.wheelAngle), spokeLength), transform)
    const b = this.worldToScreen(scale(unit(snapshot.wheelAngle + Math.PI / 2), spokeLength), transform)

    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 2.5
    this.context.beginPath()
    this.context.moveTo(center.x, center.y)
    this.context.lineTo(a.x, a.y)
    this.context.stroke()
    this.context.beginPath()
    this.context.moveTo(center.x, center.y)
    this.context.lineTo(b.x, b.y)
    this.context.stroke()
    this.context.beginPath()
    this.context.arc(center.x, center.y, 6, 0, TAU)
    this.context.stroke()
  }

  private drawLinkPlate(
    start: RackPoint,
    end: RackPoint,
    width: number,
    transform: ScreenTransform,
    fillStyle: string,
  ): void {
    const delta = subtract(end, start)
    const magnitude = Math.max(1e-8, Math.hypot(delta.x, delta.y))
    const normal = { x: -delta.y / magnitude, y: delta.x / magnitude }
    const halfWidth = width / 2
    this.drawPolygon([
      add(start, scale(normal, halfWidth)),
      add(end, scale(normal, halfWidth)),
      add(end, scale(normal, -halfWidth)),
      add(start, scale(normal, -halfWidth)),
    ], transform, true, 1, fillStyle)
  }

  private drawFastener(point: RackPoint, radius: number, transform: ScreenTransform): void {
    const screenPoint = this.worldToScreen(point, transform)
    const screenRadius = Math.max(1.1, radius * transform.scale)
    this.context.fillStyle = '#ffffff'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 0.8
    this.context.beginPath()
    this.context.arc(screenPoint.x, screenPoint.y, screenRadius, 0, TAU)
    this.context.fill()
    this.context.stroke()
    this.context.beginPath()
    this.context.moveTo(screenPoint.x - screenRadius * 0.55, screenPoint.y)
    this.context.lineTo(screenPoint.x + screenRadius * 0.55, screenPoint.y)
    this.context.stroke()
  }

  private drawBlueprintLabels(snapshot: RackPinionSnapshot, state: RackPinionState, width: number): void {
    this.context.fillStyle = '#000000'
    const compact = width < 620
    this.context.font = `${compact ? 9 : 12}px 'Space Mono', 'Courier New', monospace`
    this.context.fillText(compact ? 'PRODUCTION RACK + PINION' : 'PRODUCTION-STYLE INDEPENDENT RACK + PINION', 16, 22)
    this.context.fillText(`ACTUATORS: ${snapshot.config.actuatorCount}`, 16, 40)
    this.context.fillText(
      `GEAR: M${snapshot.config.gearModule.toFixed(1)} / ${snapshot.config.pinionTeeth}T / ${snapshot.config.pressureAngleDeg.toFixed(0)} DEG PA`,
      16,
      58,
    )
    this.context.fillText(
      `SHAFT: ${snapshot.hardware.pinionShaftDiameter.toFixed(0)} MM / 2x SEALED BRG / BACKLASH ${snapshot.hardware.designBacklash.toFixed(2)} MM`,
      16,
      76,
    )
    const controlMode = state.syncRightExtended
      ? 'SYNC RIGHT'
      : state.autoSequence
        ? 'AUTO'
        : 'MANUAL'
    this.context.fillText(`MODE: ${controlMode} / INTERNALS: ${this.showInternals ? 'CUTAWAY' : 'HIDDEN'}`, 16, 94)
    this.context.fillText(
      compact
        ? 'GUIDES / STOPS / BUSHED LINKS'
        : 'HARDWARE: DUAL GUIDES / HARD STOPS / HOME SENSOR / BUSHED LINKS',
      16,
      112,
    )
    if (!compact) {
      this.context.fillText(
        `LIMITS: ${snapshot.hardware.maximumRackSpeed.toFixed(0)} MM/S RACK / ${snapshot.hardware.maximumPinionRpm.toFixed(0)} RPM OUTPUT`,
        16,
        130,
      )
      this.context.fillText('NOMINAL KINEMATICS — LOAD / FATIGUE / THERMAL VALIDATION REQUIRED', 16, 148)
      const selectedRack = snapshot.actuators[this.selectedRack % snapshot.actuators.length]
      const selectedMember = selectedRack?.hookMembers[this.selectedMember]
      if (selectedRack && selectedMember && this.showInternals && this.showLabels) {
        this.context.fillText(
          `SELECTED A${selectedRack.index}: RACK ${selectedMember.rackDisplacement.toFixed(1)} MM / HOOK ${((selectedMember.hookAngle * 180) / Math.PI).toFixed(0)} DEG / 4+ TEETH ENGAGED`,
          16,
          166,
        )
      }
    }
  }

  private drawJoint(point: RackPoint, radius: number): void {
    this.context.fillStyle = '#ffffff'
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = 1
    this.context.beginPath()
    this.context.arc(point.x, point.y, radius, 0, TAU)
    this.context.fill()
    this.context.stroke()
  }

  private drawPolygon(
    profile: RackPoint[],
    transform: ScreenTransform,
    fill: boolean,
    lineWidth: number,
    fillStyle = '#ffffff',
  ): void {
    if (profile.length === 0) {
      return
    }
    const first = this.worldToScreen(profile[0], transform)
    this.context.fillStyle = fillStyle
    this.context.strokeStyle = '#000000'
    this.context.lineWidth = lineWidth
    this.context.beginPath()
    this.context.moveTo(first.x, first.y)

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

  private localToWorld(actuator: HookActuatorSnapshot, x: number, y: number): RackPoint {
    return add(scale(actuator.axisUnit, x), scale(actuator.rackNormal, y))
  }

  private memberLocalToWorld(
    actuator: HookActuatorSnapshot,
    member: HookMemberSnapshot,
    x: number,
    y: number,
  ): RackPoint {
    return this.localToWorld(actuator, x, y + member.lateralOffset)
  }

  private isSelectedMember(
    actuator: HookActuatorSnapshot,
    member: HookMemberSnapshot,
  ): boolean {
    return actuator.index === this.selectedRack && member.index === this.selectedMember
  }

  private worldToScreen(point: RackPoint, transform: ScreenTransform): RackPoint {
    return {
      x: transform.centerX + point.x * transform.scale,
      y: transform.centerY - point.y * transform.scale,
    }
  }
}

function polar(radius: number, angle: number): RackPoint {
  return {
    x: radius * Math.cos(angle),
    y: radius * Math.sin(angle),
  }
}

function unit(angle: number): RackPoint {
  return polar(1, angle)
}

function add(a: RackPoint, b: RackPoint): RackPoint {
  return {
    x: a.x + b.x,
    y: a.y + b.y,
  }
}

function subtract(a: RackPoint, b: RackPoint): RackPoint {
  return {
    x: a.x - b.x,
    y: a.y - b.y,
  }
}

function scale(point: RackPoint, scalar: number): RackPoint {
  return {
    x: point.x * scalar,
    y: point.y * scalar,
  }
}
