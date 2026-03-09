import { describe, expect, it } from 'vitest'
import { DEFAULT_ENGINE_CONFIG } from './engineModel'
import {
  EngineSimulationLoop,
  bodyRotationSpeedDegToOmega,
  integrateTheta,
  type RafScheduler,
} from './loop'

class FakeScheduler implements RafScheduler {
  private queued = new Map<number, FrameRequestCallback>()

  private id = 0

  private nowMs = 0

  request(callback: FrameRequestCallback): number {
    this.id += 1
    this.queued.set(this.id, callback)
    return this.id
  }

  cancel(handle: number): void {
    this.queued.delete(handle)
  }

  now(): number {
    return this.nowMs
  }

  step(deltaMs: number): void {
    this.nowMs += deltaMs
    const callbacks = Array.from(this.queued.values())
    this.queued.clear()

    for (const callback of callbacks) {
      callback(this.nowMs)
    }
  }
}

function angularDistance(a: number, b: number): number {
  const tau = Math.PI * 2
  const delta = Math.abs((((a - b) % tau) + tau) % tau)
  return Math.min(delta, tau - delta)
}

describe('integrateTheta', () => {
  it('integrates and wraps angles into [0, 2pi)', () => {
    expect(integrateTheta(0, Math.PI, 1)).toBeCloseTo(Math.PI)
    expect(integrateTheta(Math.PI * 2 - 0.1, 1, 0.2)).toBeCloseTo(0.1, 6)
  })
})

describe('EngineSimulationLoop', () => {
  it('advances theta while running and stops when paused', () => {
    const scheduler = new FakeScheduler()
    const states: number[] = []

    const loop = new EngineSimulationLoop(
      {
        ...DEFAULT_ENGINE_CONFIG,
        rpm: 60,
      },
      (_snapshot, state) => {
        states.push(state.theta)
      },
      scheduler,
    )

    loop.setBodyRotationSpeed(90)
    loop.start()
    for (let frame = 0; frame < 10; frame += 1) {
      scheduler.step(100)
    }

    const thetaAfterRunning = loop.getState().theta
    const bodyRotationAfterRunning = loop.getState().bodyRotationAngle
    expect(thetaAfterRunning).toBeCloseTo(0, 5)
    expect(bodyRotationAfterRunning).toBeCloseTo(Math.PI / 2, 5)
    expect(states.length).toBeGreaterThan(2)

    loop.stop()
    const thetaBeforePause = loop.getState().theta
    scheduler.step(1000)
    expect(loop.getState().theta).toBe(thetaBeforePause)
  })

  it('updates rpm, piston count, and body rotation speed through setters', () => {
    const scheduler = new FakeScheduler()

    const loop = new EngineSimulationLoop(DEFAULT_ENGINE_CONFIG, () => undefined, scheduler)

    loop.setRpm(200)
    loop.setPistonCount(12)
    loop.setBodyRotationSpeed(-120)
    loop.setCrankAngleDegrees(450)

    expect(loop.getConfig().rpm).toBe(200)
    expect(loop.getConfig().pistonCount).toBe(12)
    expect(loop.getState().bodyRotationSpeedDeg).toBe(-120)
    expect(loop.getState().bodyRotationOmega).toBeCloseTo(bodyRotationSpeedDegToOmega(-120), 8)
    expect(loop.getState().theta).toBeCloseTo(Math.PI / 2, 8)
  })

  it('sync-right mode keeps theta + bodyRotationAngle constant', () => {
    const scheduler = new FakeScheduler()
    const sums: number[] = []

    const loop = new EngineSimulationLoop(
      {
        ...DEFAULT_ENGINE_CONFIG,
        rpm: 120,
      },
      (_snapshot, state) => {
        sums.push(state.theta + state.bodyRotationAngle)
      },
      scheduler,
    )

    loop.toggleSyncRightExtension()
    expect(loop.getState().syncRightExtended).toBe(true)
    expect(loop.getState().bodyRotationSpeedDeg).toBeCloseTo(-720, 5)

    loop.start()
    for (let frame = 0; frame < 6; frame += 1) {
      scheduler.step(100)
    }

    const baseline = sums[0]
    for (const sum of sums) {
      expect(angularDistance(sum, baseline)).toBeLessThan(1e-6)
    }

    const beforeIgnoredChange = loop.getState().bodyRotationSpeedDeg
    loop.setBodyRotationSpeed(50)
    expect(loop.getState().bodyRotationSpeedDeg).toBe(beforeIgnoredChange)

    const phaseBefore = loop.getState().theta + loop.getState().bodyRotationAngle
    loop.setCrankAngleDegrees(33)
    const phaseAfter = loop.getState().theta + loop.getState().bodyRotationAngle
    expect(angularDistance(phaseAfter, phaseBefore)).toBeLessThan(1e-6)
  })
})
