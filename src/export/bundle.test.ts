// @vitest-environment node
import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_ENGINE_CONFIG,
  computeEngineSnapshot,
  normalizeEngineConfig,
  type Vector2,
} from '../simulation/engineModel'
import type { SimulationState } from '../simulation/loop'
import {
  DEFAULT_PRINT_EXPORT_CONFIG,
  createPrintExportBundle,
  normalizePrintExportConfig,
} from './index'
import { meshToBinaryStl } from './stl'
import { extrudePolygon } from './mesh'
import { getLocalHookProfile, getLocalPistonBodyProfile, signedArea } from '../geometry/partProfiles'
import { samplePistonTravelProfile } from '../geometry/travelProfile'

const IDENTITY_STATE: SimulationState = {
  running: false,
  theta: 0,
  omega: 0,
  bodyRotationAngle: 0,
  bodyRotationOmega: 0,
  bodyRotationSpeedDeg: 0,
  syncRightExtended: false,
  fps: 0,
  frameMs: 0,
  timestamp: 0,
}

describe('normalizePrintExportConfig', () => {
  it('applies defaults and clamps invalid values', () => {
    expect(
      normalizePrintExportConfig({
        outerDiameterMm: Number.NaN,
        guidePlateThicknessMm: 0,
        movingPartThicknessMm: -2,
        pinDiameterMm: 0.1,
        pinClearanceMm: -1,
        guideClearanceMm: Number.NaN,
      }),
    ).toEqual({
      ...DEFAULT_PRINT_EXPORT_CONFIG,
      guidePlateThicknessMm: 1,
      movingPartThicknessMm: 1,
      pinDiameterMm: 1,
      pinClearanceMm: 0,
    })
  })
})

describe('samplePistonTravelProfile', () => {
  it('captures full slider stroke for representative piston counts', () => {
    const pistonCounts = [3, 5, 10]

    for (const pistonCount of pistonCounts) {
      const config = normalizeEngineConfig({
        ...DEFAULT_ENGINE_CONFIG,
        pistonCount,
      })
      const sampled = samplePistonTravelProfile(config)

      for (let step = 0; step < sampled.sampleCount; step += 1) {
        const theta = (step / sampled.sampleCount) * Math.PI * 2
        const snapshot = computeEngineSnapshot(config, theta)
        for (const piston of snapshot.pistons) {
          expect(piston.distanceAlongAxis).toBeGreaterThanOrEqual(sampled.minByPiston[piston.index] - 1e-6)
          expect(piston.distanceAlongAxis).toBeLessThanOrEqual(sampled.maxByPiston[piston.index] + 1e-6)
        }
      }
    }
  })
})

describe('part profiles', () => {
  it('returns closed, non-self-intersecting piston and hook profiles', () => {
    const profiles = [getLocalPistonBodyProfile(), getLocalHookProfile()]

    for (const profile of profiles) {
      expect(Math.abs(signedArea(profile))).toBeGreaterThan(1)
      expect(hasSelfIntersections(profile)).toBe(false)
    }
  })
})

describe('meshToBinaryStl', () => {
  it('writes a non-empty binary STL with the expected triangle count', () => {
    const mesh = extrudePolygon(
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ].map(([x, y]) => ({ x, y })),
      3,
    )
    const stl = meshToBinaryStl(mesh, 'square')
    const triangleCount = new DataView(stl.buffer).getUint32(80, true)

    expect(stl.byteLength).toBeGreaterThan(84)
    expect(triangleCount).toBe(mesh.faces.length)
  })
})

describe('createPrintExportBundle', () => {
  it('omits hook.stl when hooks are disabled', () => {
    const bundle = createPrintExportBundle({
      engineConfig: DEFAULT_ENGINE_CONFIG,
      state: IDENTITY_STATE,
      printConfig: DEFAULT_PRINT_EXPORT_CONFIG,
      hooksEnabled: false,
    })
    const archive = unzipSync(bundle.zipData)

    expect(Object.keys(archive)).not.toContain('hook.stl')
    expect(Object.keys(archive)).toContain('side-cover-front.stl')
    expect(Object.keys(archive)).toContain('side-cover-rear.stl')
    expect(Object.keys(archive)).toContain('frame-post.stl')
    expect(Object.keys(archive)).toContain('axle-pin.stl')
    expect(Object.keys(archive)).toContain('manifest.json')
    expect(Object.keys(archive)).toContain('README.md')
    expect(Object.keys(archive)).toContain('BOM.csv')
    expect(Object.keys(archive)).toContain('production-parameters.scad')
    expect(Object.keys(archive)).toContain('part-inspection-layout.scad')
  })

  it('includes manifest quantities for hook-enabled 10-piston bundles', () => {
    const bundle = createPrintExportBundle({
      engineConfig: {
        ...DEFAULT_ENGINE_CONFIG,
        pistonCount: 10,
      },
      state: {
        ...IDENTITY_STATE,
        theta: Math.PI / 4,
      },
      printConfig: DEFAULT_PRINT_EXPORT_CONFIG,
      hooksEnabled: true,
    })
    const archive = unzipSync(bundle.zipData)
    const manifest = JSON.parse(strFromU8(archive['manifest.json'])) as {
      parts: Array<{ fileName: string; quantity: number }>
    }

    expect(Object.keys(archive)).toContain('hook.stl')
    expect(findQuantity(manifest.parts, 'frame-post.stl')).toBe(4)
    expect(findQuantity(manifest.parts, 'articulating-rod.stl')).toBe(9)
    expect(findQuantity(manifest.parts, 'piston-slider.stl')).toBe(10)
    expect(findQuantity(manifest.parts, 'hook.stl')).toBe(10)
    expect(findQuantity(manifest.parts, 'side-cover-front.stl')).toBe(1)
    expect(findQuantity(manifest.parts, 'side-cover-rear.stl')).toBe(1)
    expect(findQuantity(manifest.parts, 'axle-pin.stl')).toBe(1)
    expect(findQuantity(manifest.parts, 'crank-pin.stl')).toBe(1)
    expect(findQuantity(manifest.parts, 'joint-pin.stl')).toBe(10)
    expect(findQuantity(manifest.parts, 'retainer-cap.stl')).toBe(24)
    expect(findQuantity(manifest.parts, 'thrust-washer.stl')).toBe(33)
  })

  it('rejects piston counts above the printable crank-stack limit', () => {
    expect(() =>
      createPrintExportBundle({
        engineConfig: {
          ...DEFAULT_ENGINE_CONFIG,
          pistonCount: 13,
        },
        state: IDENTITY_STATE,
        printConfig: DEFAULT_PRINT_EXPORT_CONFIG,
        hooksEnabled: false,
      }),
    ).toThrow('supports up to 12 pistons')
  })
})

function hasSelfIntersections(profile: Vector2[]): boolean {
  for (let index = 0; index < profile.length; index += 1) {
    const a1 = profile[index]
    const a2 = profile[(index + 1) % profile.length]

    for (let compareIndex = index + 1; compareIndex < profile.length; compareIndex += 1) {
      if (Math.abs(index - compareIndex) <= 1) {
        continue
      }
      if (index === 0 && compareIndex === profile.length - 1) {
        continue
      }

      const b1 = profile[compareIndex]
      const b2 = profile[(compareIndex + 1) % profile.length]
      if (segmentsIntersect(a1, a2, b1, b2)) {
        return true
      }
    }
  }

  return false
}

function segmentsIntersect(a1: Vector2, a2: Vector2, b1: Vector2, b2: Vector2): boolean {
  const d1 = direction(a1, a2, b1)
  const d2 = direction(a1, a2, b2)
  const d3 = direction(b1, b2, a1)
  const d4 = direction(b1, b2, a2)

  return d1 * d2 < 0 && d3 * d4 < 0
}

function direction(a: Vector2, b: Vector2, c: Vector2): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function findQuantity(parts: Array<{ fileName: string; quantity: number }>, fileName: string): number {
  const match = parts.find((part) => part.fileName === fileName)
  if (!match) {
    throw new Error(`Missing manifest part: ${fileName}`)
  }

  return match.quantity
}
