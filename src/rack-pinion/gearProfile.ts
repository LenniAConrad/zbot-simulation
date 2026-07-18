import type { RackPinionSnapshot, RackPoint } from './model'

const TAU = Math.PI * 2

/**
 * Generates the same involute pinion outline used by the simulation renderer
 * and production-CAD exporter.
 */
export function createInvoluteGearProfile(
  snapshot: RackPinionSnapshot,
  rotation = 0,
): RackPoint[] {
  const points: RackPoint[] = []
  const toothPitchAngle = TAU / snapshot.config.pinionTeeth
  const pressureAngle = (snapshot.config.pressureAngleDeg * Math.PI) / 180
  const involuteAtPitch = involuteFunction(pressureAngle)
  const baseHalfThickness = Math.PI / (2 * snapshot.config.pinionTeeth) + involuteAtPitch
  const outsidePressureAngle = Math.acos(snapshot.baseRadius / snapshot.outsideRadius)
  const outsideHalfThickness =
    Math.PI / (2 * snapshot.config.pinionTeeth) +
    involuteAtPitch -
    involuteFunction(outsidePressureAngle)
  const flankSteps = 5
  const tipSteps = 2

  for (let tooth = 0; tooth < snapshot.config.pinionTeeth; tooth += 1) {
    const centerAngle = rotation + tooth * toothPitchAngle
    points.push(polar(snapshot.rootRadius, centerAngle - toothPitchAngle / 2))
    points.push(polar(snapshot.rootRadius, centerAngle - baseHalfThickness))
    points.push(polar(snapshot.baseRadius, centerAngle - baseHalfThickness))

    for (let step = 1; step <= flankSteps; step += 1) {
      const ratio = step / flankSteps
      const radius = snapshot.baseRadius + (snapshot.outsideRadius - snapshot.baseRadius) * ratio
      const localPressureAngle = Math.acos(snapshot.baseRadius / radius)
      const halfThickness =
        Math.PI / (2 * snapshot.config.pinionTeeth) +
        involuteAtPitch -
        involuteFunction(localPressureAngle)
      points.push(polar(radius, centerAngle - halfThickness))
    }

    for (let step = 1; step <= tipSteps; step += 1) {
      const ratio = step / tipSteps
      const angle = centerAngle - outsideHalfThickness + outsideHalfThickness * 2 * ratio
      points.push(polar(snapshot.outsideRadius, angle))
    }

    for (let step = flankSteps - 1; step >= 0; step -= 1) {
      const ratio = step / flankSteps
      const radius = snapshot.baseRadius + (snapshot.outsideRadius - snapshot.baseRadius) * ratio
      const localPressureAngle = Math.acos(snapshot.baseRadius / radius)
      const halfThickness =
        Math.PI / (2 * snapshot.config.pinionTeeth) +
        involuteAtPitch -
        involuteFunction(localPressureAngle)
      points.push(polar(radius, centerAngle + halfThickness))
    }

    points.push(polar(snapshot.rootRadius, centerAngle + baseHalfThickness))
    points.push(polar(snapshot.rootRadius, centerAngle + toothPitchAngle / 2))
  }

  return points
}

function involuteFunction(angle: number): number {
  return Math.tan(angle) - angle
}

function polar(radius: number, angle: number): RackPoint {
  return {
    x: radius * Math.cos(angle),
    y: radius * Math.sin(angle),
  }
}
