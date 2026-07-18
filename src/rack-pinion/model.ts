export interface RackPoint {
  x: number
  y: number
}

export interface RackPinionConfig {
  actuatorCount: number
  hookPivotRadius: number
  rackTravel: number
  gearModule: number
  pinionTeeth: number
  pressureAngleDeg: number
  cycleRpm: number
  wheelRpm: number
}

export interface HookMemberSnapshot {
  index: number
  controlIndex: number
  lateralOffset: number
  extension: number
  rackDisplacement: number
  rackStartDistance: number
  rackEndDistance: number
  rackToothOriginDistance: number
  sliderJoint: RackPoint
  hookPivot: RackPoint
  crankPin: RackPoint
  hookAngle: number
  hookAxisAngle: number
  hookAxisUnit: RackPoint
  hookBase: RackPoint
  bodyCenter: RackPoint
  pinionCenter: RackPoint
  pinionAngle: number
  connectingRodLength: number
  linkageClosureError: number
  engaged: boolean
  engagementMargin: number
  atHomeStop: boolean
  atOuterStop: boolean
}

export interface HookActuatorSnapshot {
  index: number
  axisAngle: number
  axisUnit: RackPoint
  rackNormal: RackPoint
  extension: number
  rackDisplacement: number
  rackStartDistance: number
  rackEndDistance: number
  rackToothOriginDistance: number
  sliderJoint: RackPoint
  hookPivot: RackPoint
  crankPin: RackPoint
  hookAngle: number
  hookAxisAngle: number
  hookAxisUnit: RackPoint
  bodyCenter: RackPoint
  hookBase: RackPoint
  pinionCenter: RackPoint
  pinionAngle: number
  connectingRodLength: number
  linkageClosureError: number
  engaged: boolean
  engagementMargin: number
  atHomeStop: boolean
  atOuterStop: boolean
  hookMembers: HookMemberSnapshot[]
}

export interface ProductionHardwareSnapshot {
  rackFaceWidth: number
  rackBodyHeight: number
  pinionShaftDiameter: number
  bearingOuterDiameter: number
  linkPinDiameter: number
  hookPivotDiameter: number
  guideRailStartDistance: number
  guideRailEndDistance: number
  guideBlockLength: number
  sliderTrackStartDistance: number
  sliderTrackEndDistance: number
  endStopClearance: number
  designBacklash: number
  actuatorHousingWidth: number
  packagingPitch: number
  packagingClearance: number
  maximumRackSpeed: number
  maximumPinionRpm: number
}

export interface RackPinionSnapshot {
  center: RackPoint
  phase: number
  wheelAngle: number
  pitchRadius: number
  baseRadius: number
  outsideRadius: number
  rootRadius: number
  circularPitch: number
  rackLength: number
  driveRadius: number
  sliderStartDistance: number
  sliderOffset: number
  hookPivotRadius: number
  crankRadius: number
  crankOffset: number
  connectingRodLength: number
  stowedHookAngle: number
  deployedHookAngle: number
  wheelOuterRadius: number
  maxEnvelopeRadius: number
  hooksPerActuator: number
  totalHookCount: number
  hardware: ProductionHardwareSnapshot
  actuators: HookActuatorSnapshot[]
  warnings: string[]
  config: RackPinionConfig
}

interface LinkageGeometry {
  sliderStartDistance: number
  sliderOffset: number
  hookPivotRadius: number
  crankRadius: number
  crankOffset: number
  connectingRodLength: number
  stowedHookAngle: number
  deployedHookAngle: number
}

const TAU = Math.PI * 2
const PISTON_BODY_HALF_LENGTH = 14
const HOOK_FORWARD_EXTENT = 21
const MIN_ENGAGEMENT_TEETH = 4
const LINKAGE_EPSILON = 1e-8
const HOME_STOP_THRESHOLD = 1e-4
const OUTER_STOP_THRESHOLD = 1 - HOME_STOP_THRESHOLD
const AUTO_STOW_DWELL_END = 0.05
const AUTO_EXTEND_END = 0.45
const AUTO_DEPLOY_DWELL_END = 0.55
const AUTO_RETRACT_END = 0.95
const SMOOTHERSTEP_MAX_SLOPE = 1.875

export const MIN_ACTUATORS = 2
export const MAX_ACTUATORS = 16
export const MIN_CYCLE_RPM = 0
export const MAX_CYCLE_RPM = 60
export const MIN_WHEEL_RPM = -24
export const MAX_WHEEL_RPM = 24
export const MIN_RACK_TRAVEL = 20
export const MAX_RACK_TRAVEL = 60
export const HOOKS_PER_ACTUATOR = 1
export const HOOK_CLUSTER_SPACING = 0

export const DEFAULT_RACK_PINION_CONFIG: RackPinionConfig = {
  actuatorCount: 8,
  hookPivotRadius: 158,
  rackTravel: 56,
  gearModule: 1.5,
  pinionTeeth: 18,
  pressureAngleDeg: 20,
  cycleRpm: 18,
  wheelRpm: -5,
}

export function clampActuatorCount(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_RACK_PINION_CONFIG.actuatorCount
  }
  return Math.max(MIN_ACTUATORS, Math.min(MAX_ACTUATORS, Math.round(value)))
}

export function clampCycleRpm(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_RACK_PINION_CONFIG.cycleRpm
  }
  return Math.max(MIN_CYCLE_RPM, Math.min(MAX_CYCLE_RPM, Math.round(value)))
}

export function clampWheelRpm(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_RACK_PINION_CONFIG.wheelRpm
  }
  return Math.max(MIN_WHEEL_RPM, Math.min(MAX_WHEEL_RPM, Math.round(value)))
}

export function clampRackTravel(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_RACK_PINION_CONFIG.rackTravel
  }
  return Math.max(MIN_RACK_TRAVEL, Math.min(MAX_RACK_TRAVEL, Math.round(value)))
}

export function clampExtension(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }
  return Math.max(0, Math.min(1, value))
}

export function normalizeAngle(angle: number): number {
  return ((angle % TAU) + TAU) % TAU
}

export function rpmToRadiansPerSecond(rpm: number): number {
  return (rpm * TAU) / 60
}

export function normalizeRackPinionConfig(config: RackPinionConfig): RackPinionConfig {
  const gearModule = Math.max(1, Math.min(4, finiteOr(config.gearModule, DEFAULT_RACK_PINION_CONFIG.gearModule)))
  const pinionTeeth = Math.max(
    18,
    Math.min(32, Math.round(finiteOr(config.pinionTeeth, DEFAULT_RACK_PINION_CONFIG.pinionTeeth))),
  )
  const pressureAngleDeg = Math.max(
    14.5,
    Math.min(25, finiteOr(config.pressureAngleDeg, DEFAULT_RACK_PINION_CONFIG.pressureAngleDeg)),
  )

  return {
    actuatorCount: clampActuatorCount(config.actuatorCount),
    hookPivotRadius: Math.max(130, finiteOr(config.hookPivotRadius, DEFAULT_RACK_PINION_CONFIG.hookPivotRadius)),
    rackTravel: clampRackTravel(config.rackTravel),
    gearModule,
    pinionTeeth,
    pressureAngleDeg,
    cycleRpm: clampCycleRpm(config.cycleRpm),
    wheelRpm: clampWheelRpm(config.wheelRpm),
  }
}

export function createRetractedExtensions(count: number): number[] {
  const safeCount = Math.max(1, Math.min(MAX_ACTUATORS * HOOKS_PER_ACTUATOR, Math.round(count)))
  return Array.from({ length: safeCount }, () => 0)
}

export function computeAutomaticExtensions(count: number, phase: number): number[] {
  const safeCount = Math.max(1, Math.min(MAX_ACTUATORS * HOOKS_PER_ACTUATOR, Math.round(count)))
  const normalizedPhase = normalizeAngle(phase)

  return Array.from({ length: safeCount }, (_, index) => {
    const localPhase = normalizeAngle(normalizedPhase - (index / safeCount) * TAU)
    return computeProductionMotionProfile(localPhase / TAU)
  })
}

/**
 * Encoder-synchronized commands that keep the deployment lobe fixed on the
 * wheel's right-hand side while the wheel rotates beneath it.
 */
export function computeRightSynchronizedExtensions(count: number, wheelAngle: number): number[] {
  const phaseForRightSideDeployment = (TAU * 3) / 4 - normalizeAngle(wheelAngle)
  return computeAutomaticExtensions(count, phaseForRightSideDeployment)
}

export function getHookControlCount(rackCount: number): number {
  return clampActuatorCount(rackCount) * HOOKS_PER_ACTUATOR
}

export function computeRackPinionSnapshot(
  inputConfig: RackPinionConfig,
  phase: number,
  wheelAngle: number,
  inputExtensions: number[],
): RackPinionSnapshot {
  const config = normalizeRackPinionConfig(inputConfig)
  const normalizedPhase = normalizeAngle(phase)
  const normalizedWheelAngle = normalizeAngle(wheelAngle)
  const pitchRadius = (config.gearModule * config.pinionTeeth) / 2
  const pressureAngle = (config.pressureAngleDeg * Math.PI) / 180
  const baseRadius = pitchRadius * Math.cos(pressureAngle)
  const outsideRadius = pitchRadius + config.gearModule
  const rootRadius = Math.max(config.gearModule, pitchRadius - 1.25 * config.gearModule)
  const circularPitch = Math.PI * config.gearModule
  const engagementAllowance = Math.max(circularPitch * MIN_ENGAGEMENT_TEETH, config.gearModule * 7)
  const rackLength = config.rackTravel + engagementAllowance * 2
  const linkage = deriveLinkageGeometry(config)
  const driveRadius = linkage.sliderStartDistance - engagementAllowance
  const wheelOuterRadius = config.hookPivotRadius + 10
  const maxEnvelopeRadius = config.hookPivotRadius + PISTON_BODY_HALF_LENGTH + HOOK_FORWARD_EXTENT + 12
  const hardware = deriveProductionHardware(
    config,
    linkage,
    pitchRadius,
    outsideRadius,
    engagementAllowance,
  )
  const extensions = Array.from({ length: getHookControlCount(config.actuatorCount) }, (_, index) =>
    clampExtension(inputExtensions[index] ?? 0),
  )
  const actuators: HookActuatorSnapshot[] = []
  const warnings: string[] = []
  const basePinionAngle = -Math.PI / 2 + Math.PI / config.pinionTeeth

  for (let index = 0; index < config.actuatorCount; index += 1) {
    const axisAngle = normalizedWheelAngle + (index / config.actuatorCount) * TAU - Math.PI / 2
    const axisUnit = unit(axisAngle)
    const rackNormal = { x: -axisUnit.y, y: axisUnit.x }
    const hookMembers = Array.from({ length: HOOKS_PER_ACTUATOR }, (_, memberIndex) => {
      const controlIndex = index * HOOKS_PER_ACTUATOR + memberIndex
      const lateralOffset =
        (memberIndex - (HOOKS_PER_ACTUATOR - 1) / 2) * HOOK_CLUSTER_SPACING
      const extension = extensions[controlIndex]
      const rackDisplacement = config.rackTravel * extension
      const rackEndDistance = linkage.sliderStartDistance + rackDisplacement
      const rackStartDistance = rackEndDistance - rackLength
      const rackToothOriginDistance = driveRadius + rackDisplacement
      const engagementMargin = Math.min(
        driveRadius - rackStartDistance,
        rackEndDistance - driveRadius,
      )
      const engaged =
        engagementMargin + LINKAGE_EPSILON >= circularPitch * MIN_ENGAGEMENT_TEETH
      const sliderJointLocal = {
        x: rackEndDistance,
        y: linkage.sliderOffset + lateralOffset,
      }
      const hookPivotLocal = {
        x: linkage.hookPivotRadius,
        y: lateralOffset,
      }
      const linkageSolve = solveSliderRocker(
        hookPivotLocal,
        sliderJointLocal,
        linkage.crankRadius,
        linkage.connectingRodLength,
      )
      const crankAngle = Math.atan2(
        linkageSolve.crankPin.y - hookPivotLocal.y,
        linkageSolve.crankPin.x - hookPivotLocal.x,
      )
      const hookAngle = normalizeSignedAngle(crankAngle - linkage.crankOffset)
      const hookAxisAngle = axisAngle + hookAngle
      const hookAxisUnit = unit(hookAxisAngle)
      const hookPivot = localToWorld(axisUnit, rackNormal, hookPivotLocal)
      const sliderJoint = localToWorld(axisUnit, rackNormal, sliderJointLocal)
      const crankPin = localToWorld(axisUnit, rackNormal, linkageSolve.crankPin)
      const hookBase = hookPivot
      const bodyCenter = add(hookPivot, scale(hookAxisUnit, -PISTON_BODY_HALF_LENGTH))
      const pinionCenter = localToWorld(axisUnit, rackNormal, {
        x: driveRadius,
        y: pitchRadius + lateralOffset,
      })
      // Every actuator has one pinion, one rack, and one hook linkage.
      const pinionAngle = basePinionAngle + rackDisplacement / pitchRadius

      if (!engaged) {
        warnings.push(`Rack ${index} hook ${memberIndex + 1} has insufficient rack engagement.`)
      }
      if (!linkageSolve.valid) {
        warnings.push(`Rack ${index} hook ${memberIndex + 1} linkage reached an unsolved position.`)
      }

      return {
        index: memberIndex,
        controlIndex,
        lateralOffset,
        extension,
        rackDisplacement,
        rackStartDistance,
        rackEndDistance,
        rackToothOriginDistance,
        sliderJoint,
        hookPivot,
        crankPin,
        hookAngle,
        hookAxisAngle,
        hookAxisUnit,
        hookBase,
        bodyCenter,
        pinionCenter,
        pinionAngle,
        connectingRodLength: linkage.connectingRodLength,
        linkageClosureError: linkageSolve.closureError,
        engaged,
        engagementMargin,
        atHomeStop: extension <= HOME_STOP_THRESHOLD,
        atOuterStop: extension >= OUTER_STOP_THRESHOLD,
      }
    })
    const centerMember = hookMembers[Math.floor(HOOKS_PER_ACTUATOR / 2)]

    actuators.push({
      index,
      axisAngle,
      axisUnit,
      rackNormal,
      extension: centerMember.extension,
      rackDisplacement: centerMember.rackDisplacement,
      rackStartDistance: centerMember.rackStartDistance,
      rackEndDistance: centerMember.rackEndDistance,
      rackToothOriginDistance: centerMember.rackToothOriginDistance,
      sliderJoint: centerMember.sliderJoint,
      hookPivot: centerMember.hookPivot,
      crankPin: centerMember.crankPin,
      hookAngle: centerMember.hookAngle,
      hookAxisAngle: centerMember.hookAxisAngle,
      hookAxisUnit: centerMember.hookAxisUnit,
      bodyCenter: centerMember.bodyCenter,
      hookBase: centerMember.hookBase,
      pinionCenter: centerMember.pinionCenter,
      pinionAngle: centerMember.pinionAngle,
      connectingRodLength: centerMember.connectingRodLength,
      linkageClosureError: centerMember.linkageClosureError,
      engaged: centerMember.engaged,
      engagementMargin: centerMember.engagementMargin,
      atHomeStop: centerMember.atHomeStop,
      atOuterStop: centerMember.atOuterStop,
      hookMembers,
    })
  }

  if (hardware.packagingClearance < 0) {
    warnings.push(
      `Actuator packaging overlaps by ${Math.abs(hardware.packagingClearance).toFixed(1)} mm; reduce hook count or rack travel.`,
    )
  }

  return {
    center: { x: 0, y: 0 },
    phase: normalizedPhase,
    wheelAngle: normalizedWheelAngle,
    pitchRadius,
    baseRadius,
    outsideRadius,
    rootRadius,
    circularPitch,
    rackLength,
    driveRadius,
    sliderStartDistance: linkage.sliderStartDistance,
    sliderOffset: linkage.sliderOffset,
    hookPivotRadius: linkage.hookPivotRadius,
    crankRadius: linkage.crankRadius,
    crankOffset: linkage.crankOffset,
    connectingRodLength: linkage.connectingRodLength,
    stowedHookAngle: linkage.stowedHookAngle,
    deployedHookAngle: linkage.deployedHookAngle,
    wheelOuterRadius,
    maxEnvelopeRadius,
    hooksPerActuator: HOOKS_PER_ACTUATOR,
    totalHookCount: config.actuatorCount * HOOKS_PER_ACTUATOR,
    hardware,
    actuators,
    warnings,
    config,
  }
}

function computeProductionMotionProfile(cyclePosition: number): number {
  const position = ((cyclePosition % 1) + 1) % 1
  if (position <= AUTO_STOW_DWELL_END || position >= AUTO_RETRACT_END) {
    return 0
  }
  if (position < AUTO_EXTEND_END) {
    return smootherStep(
      (position - AUTO_STOW_DWELL_END) / (AUTO_EXTEND_END - AUTO_STOW_DWELL_END),
    )
  }
  if (position <= AUTO_DEPLOY_DWELL_END) {
    return 1
  }
  return 1 - smootherStep(
    (position - AUTO_DEPLOY_DWELL_END) / (AUTO_RETRACT_END - AUTO_DEPLOY_DWELL_END),
  )
}

function smootherStep(value: number): number {
  const clamped = Math.max(0, Math.min(1, value))
  return clamped * clamped * clamped * (clamped * (clamped * 6 - 15) + 10)
}

function deriveProductionHardware(
  config: RackPinionConfig,
  linkage: LinkageGeometry,
  pitchRadius: number,
  outsideRadius: number,
  engagementAllowance: number,
): ProductionHardwareSnapshot {
  const endStopClearance = 2.5
  const guideRailStartDistance = linkage.sliderStartDistance - engagementAllowance * 2 + endStopClearance
  const guideRailEndDistance = linkage.sliderStartDistance - endStopClearance
  const guideRailSpan = guideRailEndDistance - guideRailStartDistance
  const guideBlockLength = Math.max(7, Math.min(11, (guideRailSpan - 7) / 2))
  const sliderTrackStartDistance = linkage.sliderStartDistance
  const sliderTrackEndDistance = linkage.sliderStartDistance + config.rackTravel
  const packagingRadius = (sliderTrackStartDistance + sliderTrackEndDistance) / 2
  const linkagePackagingPitch = 2 * packagingRadius * Math.sin(Math.PI / config.actuatorCount)
  const pinionPackagingPitch =
    2 * (linkage.sliderStartDistance - engagementAllowance) * Math.sin(Math.PI / config.actuatorCount)
  const gearHousingWidth = outsideRadius * 2 + 12
  const linkageEnvelopeWidth = Math.abs(linkage.sliderOffset) + 12
  const actuatorHousingWidth = Math.max(gearHousingWidth, linkageEnvelopeWidth)
  const packagingPitch = Math.min(linkagePackagingPitch, pinionPackagingPitch)
  const packagingClearance = Math.min(
    linkagePackagingPitch - linkageEnvelopeWidth,
    pinionPackagingPitch - gearHousingWidth,
  )
  const motionStrokeFraction = AUTO_EXTEND_END - AUTO_STOW_DWELL_END
  const maximumRackSpeed =
    config.rackTravel *
    (SMOOTHERSTEP_MAX_SLOPE / motionStrokeFraction) *
    (config.cycleRpm / 60)
  const maximumPinionRpm = (maximumRackSpeed / pitchRadius) * (60 / TAU)

  return {
    rackFaceWidth: 9,
    rackBodyHeight: 6,
    pinionShaftDiameter: 6,
    bearingOuterDiameter: 17,
    linkPinDiameter: 5,
    hookPivotDiameter: 8,
    guideRailStartDistance,
    guideRailEndDistance,
    guideBlockLength,
    sliderTrackStartDistance,
    sliderTrackEndDistance,
    endStopClearance,
    designBacklash: 0.15,
    actuatorHousingWidth,
    packagingPitch,
    packagingClearance,
    maximumRackSpeed,
    maximumPinionRpm,
  }
}

function deriveLinkageGeometry(config: RackPinionConfig): LinkageGeometry {
  const hookPivotRadius = config.hookPivotRadius
  const geometryScale = config.rackTravel / DEFAULT_RACK_PINION_CONFIG.rackTravel
  const crankRadius = 16 * geometryScale
  const crankOffset = (95 * Math.PI) / 180
  const stowedHookAngle = Math.PI / 2
  const deployedHookAngle = 0
  const sliderOffset = -42 * geometryScale
  const stowedCrankPin = {
    x: hookPivotRadius + crankRadius * Math.cos(stowedHookAngle + crankOffset),
    y: crankRadius * Math.sin(stowedHookAngle + crankOffset),
  }
  const deployedCrankPin = {
    x: hookPivotRadius + crankRadius * Math.cos(deployedHookAngle + crankOffset),
    y: crankRadius * Math.sin(deployedHookAngle + crankOffset),
  }
  const deployedShiftedX = deployedCrankPin.x - config.rackTravel
  const stowedSquared = stowedCrankPin.x * stowedCrankPin.x +
    (stowedCrankPin.y - sliderOffset) * (stowedCrankPin.y - sliderOffset)
  const deployedSquared = deployedShiftedX * deployedShiftedX +
    (deployedCrankPin.y - sliderOffset) * (deployedCrankPin.y - sliderOffset)
  const denominator = 2 * (stowedCrankPin.x - deployedShiftedX)
  const sliderStartDistance = (stowedSquared - deployedSquared) / denominator
  const connectingRodLength = distance(stowedCrankPin, { x: sliderStartDistance, y: sliderOffset })

  return {
    sliderStartDistance,
    sliderOffset,
    hookPivotRadius,
    crankRadius,
    crankOffset,
    connectingRodLength,
    stowedHookAngle,
    deployedHookAngle,
  }
}

function solveSliderRocker(
  hookPivot: RackPoint,
  sliderJoint: RackPoint,
  crankRadius: number,
  connectingRodLength: number,
): { crankPin: RackPoint; closureError: number; valid: boolean } {
  const delta = subtract(sliderJoint, hookPivot)
  const centerDistance = length(delta)
  const safeDistance = Math.max(centerDistance, LINKAGE_EPSILON)
  const along =
    (crankRadius * crankRadius - connectingRodLength * connectingRodLength + safeDistance * safeDistance) /
    (2 * safeDistance)
  const heightSquared = crankRadius * crankRadius - along * along
  const valid = heightSquared >= -LINKAGE_EPSILON && centerDistance > LINKAGE_EPSILON
  const height = Math.sqrt(Math.max(0, heightSquared))
  const direction = scale(delta, 1 / safeDistance)
  const perpendicular = { x: -direction.y, y: direction.x }
  const midpoint = add(hookPivot, scale(direction, along))
  // This branch matches the reference mechanism: the connecting rod stays on
  // the negative-normal side while the hook swings from +60° to radial.
  const crankPin = subtract(midpoint, scale(perpendicular, height))
  const closureError = Math.abs(distance(crankPin, sliderJoint) - connectingRodLength)

  return {
    crankPin,
    closureError,
    valid,
  }
}

function localToWorld(axis: RackPoint, normal: RackPoint, point: RackPoint): RackPoint {
  return add(scale(axis, point.x), scale(normal, point.y))
}

function normalizeSignedAngle(angle: number): number {
  const normalized = normalizeAngle(angle)
  return normalized > Math.PI ? normalized - TAU : normalized
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback
}

function unit(angle: number): RackPoint {
  return {
    x: Math.cos(angle),
    y: Math.sin(angle),
  }
}

function scale(point: RackPoint, scalar: number): RackPoint {
  return {
    x: point.x * scalar,
    y: point.y * scalar,
  }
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

function length(point: RackPoint): number {
  return Math.hypot(point.x, point.y)
}

function distance(a: RackPoint, b: RackPoint): number {
  return length(subtract(a, b))
}
