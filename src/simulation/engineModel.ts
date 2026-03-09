export interface Vector2 {
  x: number
  y: number
}

export interface EngineConfig {
  pistonCount: number
  crankRadius: number
  masterRodLength: number
  articulatingRodLength: number
  wristRingRadius: number
  rpm: number
}

export interface CylinderAxis {
  index: number
  angle: number
  unit: Vector2
}

export interface PistonSnapshot {
  index: number
  axisAngle: number
  axisUnit: Vector2
  pistonPin: Vector2
  wristPin: Vector2
  distanceAlongAxis: number
  clamped: boolean
  rodLengthTarget: number
  rodLengthActual: number
}

export interface EngineSnapshot {
  center: Vector2
  theta: number
  crankPin: Vector2
  cylinderAxes: CylinderAxis[]
  pistons: PistonSnapshot[]
  warnings: string[]
  config: EngineConfig
}

const TAU = Math.PI * 2
const EPSILON = 1e-9

export const MIN_PISTONS = 1
export const MAX_PISTONS = 48
export const MIN_RPM = 0
export const MAX_RPM = 300

export const DEFAULT_ENGINE_CONFIG: EngineConfig = {
  pistonCount: 5,
  crankRadius: 34,
  masterRodLength: 160,
  articulatingRodLength: 160,
  // Keep zero by default so all pistons share the same stroke envelope.
  // Non-zero values intentionally introduce secondary-piston stroke differences.
  wristRingRadius: 0,
  rpm: 90,
}

interface AxisSolveResult {
  distanceAlongAxis: number
  point: Vector2
  clamped: boolean
}

export function clampPistonCount(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_ENGINE_CONFIG.pistonCount
  }

  return Math.max(MIN_PISTONS, Math.min(MAX_PISTONS, Math.round(value)))
}

export function clampRpm(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_ENGINE_CONFIG.rpm
  }

  return Math.max(MIN_RPM, Math.min(MAX_RPM, Math.round(value)))
}

export function normalizeTheta(theta: number): number {
  return ((theta % TAU) + TAU) % TAU
}

export function rpmToOmega(rpm: number): number {
  return (clampRpm(rpm) * TAU) / 60
}

export function normalizeEngineConfig(config: EngineConfig): EngineConfig {
  return {
    pistonCount: clampPistonCount(config.pistonCount),
    crankRadius: Math.max(1, config.crankRadius),
    masterRodLength: Math.max(1, config.masterRodLength),
    articulatingRodLength: Math.max(1, config.articulatingRodLength),
    wristRingRadius: Math.max(0, config.wristRingRadius),
    rpm: clampRpm(config.rpm),
  }
}

export function computeEngineSnapshot(inputConfig: EngineConfig, theta: number): EngineSnapshot {
  const config = normalizeEngineConfig(inputConfig)
  const normalizedTheta = normalizeTheta(theta)
  const center: Vector2 = { x: 0, y: 0 }
  const crankPin = {
    x: config.crankRadius * Math.cos(normalizedTheta),
    y: config.crankRadius * Math.sin(normalizedTheta),
  }

  const angleStep = TAU / config.pistonCount
  const cylinderAxes: CylinderAxis[] = []

  for (let index = 0; index < config.pistonCount; index += 1) {
    const angle = index * angleStep - Math.PI / 2
    cylinderAxes.push({
      index,
      angle,
      unit: { x: Math.cos(angle), y: Math.sin(angle) },
    })
  }

  const warnings: string[] = []

  const masterAxis = cylinderAxes[0].unit
  const masterSolve = solveAlongAxis(masterAxis, crankPin, config.masterRodLength)
  if (masterSolve.clamped) {
    warnings.push('Master rod geometry clamped at current angle.')
  }

  const masterDirection = normalize(subtract(masterSolve.point, crankPin), masterAxis)
  const baseWristAngle = Math.atan2(masterDirection.y, masterDirection.x)

  const pistons: PistonSnapshot[] = []

  for (let index = 0; index < config.pistonCount; index += 1) {
    const axis = cylinderAxes[index]
    const isMaster = index === 0
    const wristPin = isMaster
      ? crankPin
      : {
          x: crankPin.x + config.wristRingRadius * Math.cos(baseWristAngle + index * angleStep),
          y: crankPin.y + config.wristRingRadius * Math.sin(baseWristAngle + index * angleStep),
        }

    const rodLengthTarget = isMaster ? config.masterRodLength : config.articulatingRodLength
    const solve = isMaster
      ? masterSolve
      : solveAlongAxis(axis.unit, wristPin, rodLengthTarget)

    if (!isMaster && solve.clamped) {
      warnings.push(`Piston ${index} geometry clamped at current angle.`)
    }

    pistons.push({
      index,
      axisAngle: axis.angle,
      axisUnit: axis.unit,
      pistonPin: solve.point,
      wristPin,
      distanceAlongAxis: solve.distanceAlongAxis,
      clamped: solve.clamped,
      rodLengthTarget,
      rodLengthActual: length(subtract(solve.point, wristPin)),
    })
  }

  return {
    center,
    theta: normalizedTheta,
    crankPin,
    cylinderAxes,
    pistons,
    warnings,
    config,
  }
}

function solveAlongAxis(axisUnit: Vector2, anchorPoint: Vector2, rodLength: number): AxisSolveResult {
  const projection = dot(axisUnit, anchorPoint)
  const anchorLengthSquared = dot(anchorPoint, anchorPoint)
  const discriminant = projection * projection - (anchorLengthSquared - rodLength * rodLength)

  let clamped = false
  const safeDiscriminant = discriminant < 0 ? 0 : discriminant
  if (discriminant < -EPSILON) {
    clamped = true
  }

  const root = Math.sqrt(safeDiscriminant)
  const rootA = projection + root
  const rootB = projection - root

  let distanceAlongAxis = Math.max(rootA, rootB)
  if (distanceAlongAxis < 0) {
    distanceAlongAxis = 0
    clamped = true
  }

  return {
    distanceAlongAxis,
    point: scale(axisUnit, distanceAlongAxis),
    clamped,
  }
}

function dot(a: Vector2, b: Vector2): number {
  return a.x * b.x + a.y * b.y
}

function length(vector: Vector2): number {
  return Math.hypot(vector.x, vector.y)
}

function scale(vector: Vector2, scalar: number): Vector2 {
  return {
    x: vector.x * scalar,
    y: vector.y * scalar,
  }
}

function subtract(a: Vector2, b: Vector2): Vector2 {
  return {
    x: a.x - b.x,
    y: a.y - b.y,
  }
}

function normalize(vector: Vector2, fallback: Vector2): Vector2 {
  const vectorLength = length(vector)
  if (vectorLength <= EPSILON) {
    return fallback
  }

  return scale(vector, 1 / vectorLength)
}
