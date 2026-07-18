import type { EngineConfig, Vector2 } from '../simulation/engineModel'
import { computeEngineSnapshot } from '../simulation/engineModel'
import {
  getPistonBodyWorldProfile,
  getPistonHookWorldProfile,
  PISTON_BODY_HALF_LENGTH,
} from './partProfiles'

export interface SampledTravelProfile {
  sampleCount: number
  minByPiston: number[]
  maxByPiston: number[]
  maxGlobal: number
  outerEnvelopeRadius: number
}

export interface SampledTravelOptions {
  sampleCount?: number
  includeHooks?: boolean
}

export function samplePistonTravelProfile(
  config: EngineConfig,
  options: SampledTravelOptions = {},
): SampledTravelProfile {
  const sampleCount = options.sampleCount ?? 720
  const includeHooks = options.includeHooks ?? false
  const minByPiston = Array.from({ length: config.pistonCount }, () => Number.POSITIVE_INFINITY)
  const maxByPiston = Array.from({ length: config.pistonCount }, () => Number.NEGATIVE_INFINITY)
  let outerEnvelopeRadius = 1

  for (let step = 0; step < sampleCount; step += 1) {
    const theta = (step / sampleCount) * Math.PI * 2
    const snapshot = computeEngineSnapshot(config, theta)

    for (const piston of snapshot.pistons) {
      minByPiston[piston.index] = Math.min(minByPiston[piston.index], piston.distanceAlongAxis)
      maxByPiston[piston.index] = Math.max(maxByPiston[piston.index], piston.distanceAlongAxis)

      outerEnvelopeRadius = Math.max(
        outerEnvelopeRadius,
        getMaxRadius(getPistonBodyWorldProfile(piston.pistonPin, piston.axisUnit)),
      )

      if (includeHooks) {
        const baseCenter = add(piston.pistonPin, scale(piston.axisUnit, PISTON_BODY_HALF_LENGTH))
        outerEnvelopeRadius = Math.max(
          outerEnvelopeRadius,
          getMaxRadius(getPistonHookWorldProfile(baseCenter, piston.axisUnit)),
        )
      }
    }
  }

  return {
    sampleCount,
    minByPiston,
    maxByPiston,
    maxGlobal: Math.max(...maxByPiston, 1),
    outerEnvelopeRadius,
  }
}

function getMaxRadius(profile: Vector2[]): number {
  let maxRadius = 0

  for (const point of profile) {
    maxRadius = Math.max(maxRadius, Math.hypot(point.x, point.y))
  }

  return maxRadius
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
