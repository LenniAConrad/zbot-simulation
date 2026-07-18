// @vitest-environment node
import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { DEFAULT_RACK_PINION_CONFIG, computeAutomaticExtensions, getHookControlCount } from '../rack-pinion/model'
import type { RackPinionState } from '../rack-pinion/loop'
import {
  DEFAULT_RACK_CAD_EXPORT_SETTINGS,
  createRackCadExportBundle,
  normalizeRackCadExportSettings,
} from './rackBundle'

function createState(): RackPinionState {
  return {
    running: false,
    autoSequence: false,
    syncRightExtended: true,
    phase: Math.PI / 3,
    wheelAngle: Math.PI / 7,
    cycleOmega: 0,
    wheelOmega: 0,
    extensions: computeAutomaticExtensions(
      getHookControlCount(DEFAULT_RACK_PINION_CONFIG.actuatorCount),
      Math.PI / 3,
    ),
    fps: 0,
    frameMs: 0,
    timestamp: 0,
  }
}

describe('rack production CAD export', () => {
  it('clamps manufacturing settings', () => {
    expect(
      normalizeRackCadExportSettings({
        carrierThicknessMm: 0,
        movingPartThicknessMm: 100,
        fitClearanceMm: -1,
        fastenerDiameterMm: Number.NaN,
      }),
    ).toEqual({
      ...DEFAULT_RACK_CAD_EXPORT_SETTINGS,
      carrierThicknessMm: 2,
      movingPartThicknessMm: 20,
      fitClearanceMm: 0,
    })
  })

  it('generates STL parts, editable parameters, BOM, notes, and manifest', () => {
    const bundle = createRackCadExportBundle({
      config: DEFAULT_RACK_PINION_CONFIG,
      state: createState(),
    })
    const archive = unzipSync(bundle.zipData)
    const entries = Object.keys(archive)
    const manifest = JSON.parse(strFromU8(archive['manifest.json'])) as {
      units: string
      recordedState: { controlMode: string; wheelRpm: number }
      parts: Array<{ fileName: string; quantity: number }>
      requiredValidation: string[]
    }

    expect(entries).toContain('README.md')
    expect(entries).toContain('BOM.csv')
    expect(entries).toContain('production-parameters.scad')
    expect(entries).toContain('part-inspection-layout.scad')
    expect(entries).toContain('stl/wheel-carrier-front.stl')
    expect(entries).toContain('stl/rack.stl')
    expect(entries).toContain('stl/pinion-gear.stl')
    expect(entries).toContain('stl/hook-body.stl')
    expect(manifest.units).toBe('millimeters')
    expect(manifest.recordedState.controlMode).toBe('sync-right')
    expect(manifest.recordedState.wheelRpm).toBe(-5)
    expect(manifest.requiredValidation.length).toBeGreaterThanOrEqual(5)
    expect(
      manifest.parts.find((part) => part.fileName === 'stl/pinion-gear.stl')?.quantity,
    ).toBe(DEFAULT_RACK_PINION_CONFIG.actuatorCount)

    for (const part of bundle.parts) {
      const stl = archive[`stl/${part.fileName}`]
      expect(stl.byteLength).toBeGreaterThan(84)
      expect(new DataView(stl.buffer, stl.byteOffset, stl.byteLength).getUint32(80, true)).toBe(
        part.mesh.faces.length,
      )
      expect(part.mesh.faces.length).toBeGreaterThan(0)
      expect(
        isClosedTwoManifold(part.mesh.faces),
        `${part.fileName}: ${describeNonManifoldEdges(part.mesh.faces)}`,
      ).toBe(true)
      expect(
        hasOnlyNonDegenerateTriangles(part.mesh.vertices, part.mesh.faces),
        part.fileName,
      ).toBe(true)
    }
  })

  it('rejects configurations with overlapping actuator packaging', () => {
    expect(() =>
      createRackCadExportBundle({
        config: {
          ...DEFAULT_RACK_PINION_CONFIG,
          actuatorCount: 16,
          rackTravel: 60,
        },
        state: {
          ...createState(),
          extensions: Array(getHookControlCount(16)).fill(0),
        },
      }),
    ).toThrow('packaging overlaps')
  })
})

function isClosedTwoManifold(faces: Array<[number, number, number]>): boolean {
  const edgeCounts = new Map<string, number>()
  for (const face of faces) {
    for (const [a, b] of [[face[0], face[1]], [face[1], face[2]], [face[2], face[0]]]) {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`
      edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1)
    }
  }
  return [...edgeCounts.values()].every((count) => count === 2)
}

function describeNonManifoldEdges(faces: Array<[number, number, number]>): string {
  const edgeCounts = new Map<string, number>()
  for (const face of faces) {
    for (const [a, b] of [[face[0], face[1]], [face[1], face[2]], [face[2], face[0]]]) {
      const key = a < b ? `${a}:${b}` : `${b}:${a}`
      edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1)
    }
  }
  const histogram = new Map<number, number>()
  for (const count of edgeCounts.values()) {
    histogram.set(count, (histogram.get(count) ?? 0) + 1)
  }
  const unmatched = [...edgeCounts.entries()].filter(([, count]) => count !== 2).slice(0, 8)
  return `${[...histogram.entries()].map(([count, total]) => `${total} edges used ${count}x`).join(', ')}; first ${unmatched.map(([edge]) => edge).join(' / ')}`
}

function hasOnlyNonDegenerateTriangles(
  vertices: Array<[number, number, number]>,
  faces: Array<[number, number, number]>,
): boolean {
  return faces.every(([aIndex, bIndex, cIndex]) => {
    const a = vertices[aIndex]
    const b = vertices[bIndex]
    const c = vertices[cIndex]
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    const cross = [
      ab[1] * ac[2] - ab[2] * ac[1],
      ab[2] * ac[0] - ab[0] * ac[2],
      ab[0] * ac[1] - ab[1] * ac[0],
    ]
    return Math.hypot(cross[0], cross[1], cross[2]) > 1e-8
  })
}
