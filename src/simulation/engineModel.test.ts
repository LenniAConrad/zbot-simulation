import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ENGINE_CONFIG,
  MAX_PISTONS,
  MIN_PISTONS,
  clampPistonCount,
  clampRpm,
  computeEngineSnapshot,
  normalizeEngineConfig,
} from './engineModel'

const TOLERANCE = 1e-6

describe('engineModel clamps', () => {
  it('clamps piston count to supported limits', () => {
    expect(clampPistonCount(-10)).toBe(MIN_PISTONS)
    expect(clampPistonCount(4.8)).toBe(5)
    expect(clampPistonCount(999)).toBe(MAX_PISTONS)
  })

  it('clamps rpm to supported limits', () => {
    expect(clampRpm(-5)).toBe(0)
    expect(clampRpm(140.2)).toBe(140)
    expect(clampRpm(9999)).toBe(300)
  })
})

describe('engineModel geometry', () => {
  it('returns valid snapshots for representative piston counts', () => {
    const pistonCounts = [1, 2, 3, 4, 5, 8, 9, 24, 48]

    for (const pistonCount of pistonCounts) {
      const config = normalizeEngineConfig({
        ...DEFAULT_ENGINE_CONFIG,
        pistonCount,
      })

      const snapshot = computeEngineSnapshot(config, 1.15)
      expect(snapshot.pistons).toHaveLength(pistonCount)
      expect(snapshot.cylinderAxes).toHaveLength(pistonCount)

      for (const piston of snapshot.pistons) {
        expect(Number.isFinite(piston.pistonPin.x)).toBe(true)
        expect(Number.isFinite(piston.pistonPin.y)).toBe(true)
        expect(Number.isFinite(piston.wristPin.x)).toBe(true)
        expect(Number.isFinite(piston.wristPin.y)).toBe(true)

        const rodError = Math.abs(piston.rodLengthActual - piston.rodLengthTarget)
        expect(rodError).toBeLessThan(1e-4)
      }
    }
  })

  it('holds rod-length constraints across 10k frames', () => {
    const config = normalizeEngineConfig({
      ...DEFAULT_ENGINE_CONFIG,
      pistonCount: 9,
      rpm: 180,
    })

    let theta = 0

    for (let frame = 0; frame < 10_000; frame += 1) {
      theta += 0.01
      const snapshot = computeEngineSnapshot(config, theta)

      for (const piston of snapshot.pistons) {
        const rodError = Math.abs(piston.rodLengthActual - piston.rodLengthTarget)
        expect(rodError).toBeLessThan(TOLERANCE)
      }
    }
  })

  it('uses equal piston stroke envelopes in default configuration', () => {
    const config = normalizeEngineConfig({
      ...DEFAULT_ENGINE_CONFIG,
      pistonCount: 9,
    })

    const minByPiston = Array.from({ length: config.pistonCount }, () => Number.POSITIVE_INFINITY)
    const maxByPiston = Array.from({ length: config.pistonCount }, () => Number.NEGATIVE_INFINITY)

    for (let step = 0; step < 1440; step += 1) {
      const theta = (step / 1440) * Math.PI * 2
      const snapshot = computeEngineSnapshot(config, theta)
      for (const piston of snapshot.pistons) {
        minByPiston[piston.index] = Math.min(minByPiston[piston.index], piston.distanceAlongAxis)
        maxByPiston[piston.index] = Math.max(maxByPiston[piston.index], piston.distanceAlongAxis)
      }
    }

    const spans = maxByPiston.map((maxDistance, index) => maxDistance - minByPiston[index])
    const reference = spans[0]
    for (const span of spans) {
      expect(Math.abs(span - reference)).toBeLessThan(1e-4)
    }
  })
})
