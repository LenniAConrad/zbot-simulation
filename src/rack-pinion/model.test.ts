import { describe, expect, it } from 'vitest'
import {
  DEFAULT_RACK_PINION_CONFIG,
  HOOK_CLUSTER_SPACING,
  HOOKS_PER_ACTUATOR,
  MAX_ACTUATORS,
  MIN_ACTUATORS,
  clampActuatorCount,
  clampCycleRpm,
  clampExtension,
  clampRackTravel,
  clampWheelRpm,
  computeAutomaticExtensions,
  computeRackPinionSnapshot,
  getHookControlCount,
} from './model'

const DEFAULT_HOOK_COUNT = getHookControlCount(DEFAULT_RACK_PINION_CONFIG.actuatorCount)

describe('independent rack-and-pinion model', () => {
  it('clamps interactive values to supported ranges', () => {
    expect(clampActuatorCount(-4)).toBe(MIN_ACTUATORS)
    expect(clampActuatorCount(999)).toBe(MAX_ACTUATORS)
    expect(clampCycleRpm(-1)).toBe(0)
    expect(clampCycleRpm(100)).toBe(60)
    expect(clampWheelRpm(-100)).toBe(-24)
    expect(clampWheelRpm(100)).toBe(24)
    expect(clampRackTravel(1)).toBe(20)
    expect(clampRackTravel(100)).toBe(60)
    expect(clampExtension(-1)).toBe(0)
    expect(clampExtension(2)).toBe(1)
  })

  it('derives standard pitch, base, root, and outside radii', () => {
    const snapshot = computeRackPinionSnapshot(
      DEFAULT_RACK_PINION_CONFIG,
      0,
      0,
      Array(DEFAULT_HOOK_COUNT).fill(0),
    )
    const module = DEFAULT_RACK_PINION_CONFIG.gearModule
    const teeth = DEFAULT_RACK_PINION_CONFIG.pinionTeeth
    const pressureAngle = (DEFAULT_RACK_PINION_CONFIG.pressureAngleDeg * Math.PI) / 180

    expect(snapshot.pitchRadius).toBeCloseTo((module * teeth) / 2, 10)
    expect(snapshot.baseRadius).toBeCloseTo(snapshot.pitchRadius * Math.cos(pressureAngle), 10)
    expect(snapshot.outsideRadius).toBeCloseTo(snapshot.pitchRadius + module, 10)
    expect(snapshot.rootRadius).toBeCloseTo(snapshot.pitchRadius - 1.25 * module, 10)
    expect(snapshot.circularPitch).toBeCloseTo(Math.PI * module, 10)
  })

  it('enforces rack travel = pitch radius times pinion rotation for every hook channel', () => {
    const extensions = Array.from({ length: DEFAULT_HOOK_COUNT }, (_, index) =>
      index / (DEFAULT_HOOK_COUNT - 1),
    )
    const snapshot = computeRackPinionSnapshot(DEFAULT_RACK_PINION_CONFIG, 0.4, 1.2, extensions)
    const basePinionAngle = -Math.PI / 2 + Math.PI / snapshot.config.pinionTeeth

    for (const actuator of snapshot.actuators) {
      for (const member of actuator.hookMembers) {
        const pinionRotation = member.pinionAngle - basePinionAngle
        expect(pinionRotation * snapshot.pitchRadius).toBeCloseTo(member.rackDisplacement, 10)
        expect(member.rackDisplacement).toBeCloseTo(
          extensions[member.controlIndex] * snapshot.config.rackTravel,
          10,
        )
        expect(member.engaged).toBe(true)
        expect(member.engagementMargin).toBeGreaterThanOrEqual(snapshot.circularPitch * 4 - 1e-8)
      }
    }
    expect(snapshot.warnings).toEqual([])
  })

  it('keeps each hook command independent', () => {
    const extensions = Array(DEFAULT_HOOK_COUNT).fill(0)
    extensions[3] = 0.81
    const snapshot = computeRackPinionSnapshot(DEFAULT_RACK_PINION_CONFIG, 0, 0, extensions)

    expect(snapshot.actuators[3].hookMembers[0].extension).toBeCloseTo(0.81)
    expect(snapshot.actuators[3].hookMembers[0].rackDisplacement).toBeGreaterThan(0)
    for (const actuator of snapshot.actuators) {
      for (const member of actuator.hookMembers) {
        if (member.controlIndex !== 3) {
          expect(member.rackDisplacement).toBe(0)
          expect(member.hookAngle).toBeCloseTo(snapshot.stowedHookAngle, 10)
        }
      }
    }
  })

  it('uses one hook, rack, and pinion gear per actuator', () => {
    const snapshot = computeRackPinionSnapshot(
      DEFAULT_RACK_PINION_CONFIG,
      0,
      0,
      Array(DEFAULT_HOOK_COUNT).fill(0.42),
    )

    expect(snapshot.hooksPerActuator).toBe(HOOKS_PER_ACTUATOR)
    expect(snapshot.totalHookCount).toBe(
      DEFAULT_RACK_PINION_CONFIG.actuatorCount * HOOKS_PER_ACTUATOR,
    )

    for (const actuator of snapshot.actuators) {
      expect(actuator.hookMembers).toHaveLength(1)
      expect(actuator.hookMembers[0].lateralOffset).toBe(HOOK_CLUSTER_SPACING)
      expect(actuator.hookMembers[0].hookPivot).toEqual(actuator.hookPivot)
      expect(actuator.hookMembers[0].crankPin).toEqual(actuator.crankPin)
      expect(actuator.hookMembers[0].pinionCenter).toEqual(actuator.pinionCenter)
      expect(actuator.hookMembers[0].controlIndex).toBe(actuator.index)
    }
  })

  it('solves a fixed-length slider-link-rocker hook path', () => {
    const extensions = Array.from({ length: DEFAULT_HOOK_COUNT }, (_, index) =>
      index / (DEFAULT_HOOK_COUNT - 1),
    )
    const snapshot = computeRackPinionSnapshot(DEFAULT_RACK_PINION_CONFIG, 0, 0, extensions)

    expect((snapshot.actuators[0].hookMembers[0].hookAngle * 180) / Math.PI).toBeCloseTo(90, 8)
    expect((snapshot.actuators[7].hookMembers[0].hookAngle * 180) / Math.PI).toBeCloseTo(0, 8)
    for (const actuator of snapshot.actuators) {
      for (const member of actuator.hookMembers) {
        expect(member.linkageClosureError).toBeLessThan(1e-8)
        expect(member.connectingRodLength).toBeCloseTo(snapshot.connectingRodLength, 10)
        expect(member.hookAngle).toBeGreaterThanOrEqual(snapshot.deployedHookAngle - 1e-8)
        expect(member.hookAngle).toBeLessThanOrEqual(snapshot.stowedHookAngle + 1e-8)
      }
    }
    expect(snapshot.warnings).toEqual([])
  })

  it('keeps the linkage solvable throughout every supported rack travel', () => {
    for (const rackTravel of [20, 32, 48, 56, 60]) {
      for (let step = 0; step <= 100; step += 1) {
        const snapshot = computeRackPinionSnapshot(
          { ...DEFAULT_RACK_PINION_CONFIG, rackTravel },
          0,
          0,
          Array(DEFAULT_HOOK_COUNT).fill(step / 100),
        )
        expect(snapshot.warnings).toEqual([])
        for (const actuator of snapshot.actuators) {
          for (const member of actuator.hookMembers) {
            expect(member.linkageClosureError).toBeLessThan(1e-8)
          }
        }
      }
    }
  })

  it('generates bounded, phase-shifted commands for optional auto mode', () => {
    const extensions = computeAutomaticExtensions(8, 0.9)
    expect(extensions).toHaveLength(8)
    expect(new Set(extensions.map((value) => value.toFixed(4))).size).toBeGreaterThan(3)
    for (const extension of extensions) {
      expect(extension).toBeGreaterThanOrEqual(0)
      expect(extension).toBeLessThanOrEqual(1)
    }
  })

  it('uses a smooth extend-dwell-retract production motion profile', () => {
    expect(computeAutomaticExtensions(2, 0)[0]).toBe(0)
    expect(computeAutomaticExtensions(2, Math.PI / 2)[0]).toBeCloseTo(0.5, 10)
    expect(computeAutomaticExtensions(2, Math.PI)[0]).toBe(1)
    expect(computeAutomaticExtensions(2, (Math.PI * 3) / 2)[0]).toBeCloseTo(0.5, 10)
    expect(computeAutomaticExtensions(2, Math.PI * 1.98)[0]).toBe(0)
  })

  it('keeps the rack captured by two guides and reports production packaging conflicts', () => {
    const snapshot = computeRackPinionSnapshot(
      DEFAULT_RACK_PINION_CONFIG,
      0,
      0,
      Array(DEFAULT_HOOK_COUNT).fill(0),
    )

    expect(snapshot.hardware.guideRailStartDistance).toBeLessThan(snapshot.hardware.guideRailEndDistance)
    expect(snapshot.hardware.guideBlockLength).toBeGreaterThanOrEqual(7)
    expect(snapshot.hardware.pinionShaftDiameter).toBe(6)
    expect(snapshot.hardware.bearingOuterDiameter).toBe(17)
    expect(snapshot.hardware.packagingClearance).toBeGreaterThan(0)
    const channels = snapshot.actuators.flatMap((actuator) => actuator.hookMembers)
    expect(channels.every((member) => member.atHomeStop)).toBe(true)
    expect(channels.every((member) => !member.atOuterStop)).toBe(true)

    for (const actuator of snapshot.actuators) {
      for (const member of actuator.hookMembers) {
        expect(member.rackStartDistance).toBeLessThan(snapshot.hardware.guideRailStartDistance)
        expect(member.rackEndDistance).toBeGreaterThan(snapshot.hardware.guideRailEndDistance)
      }
    }

    const overcrowded = computeRackPinionSnapshot(
      { ...DEFAULT_RACK_PINION_CONFIG, actuatorCount: 16, rackTravel: 60 },
      0,
      0,
      Array(getHookControlCount(16)).fill(0),
    )
    expect(overcrowded.hardware.packagingClearance).toBeLessThan(0)
    expect(overcrowded.warnings.some((warning) => warning.includes('packaging overlaps'))).toBe(true)
  })
})
