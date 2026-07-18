import { describe, expect, it } from 'vitest'
import { RackPinionSimulationLoop, integrateRackPinionAngle, type RackPinionScheduler } from './loop'
import {
  DEFAULT_RACK_PINION_CONFIG,
  computeRightSynchronizedExtensions,
  getHookControlCount,
} from './model'

class FakeScheduler implements RackPinionScheduler {
  private queue = new Map<number, FrameRequestCallback>()

  private nextId = 0

  private currentTime = 0

  request(callback: FrameRequestCallback): number {
    this.nextId += 1
    this.queue.set(this.nextId, callback)
    return this.nextId
  }

  cancel(handle: number): void {
    this.queue.delete(handle)
  }

  now(): number {
    return this.currentTime
  }

  step(milliseconds: number): void {
    this.currentTime += milliseconds
    const callbacks = [...this.queue.values()]
    this.queue.clear()
    for (const callback of callbacks) {
      callback(this.currentTime)
    }
  }
}

describe('independent rack-and-pinion animation loop', () => {
  it('defaults to the opposite, clockwise wheel direction', () => {
    expect(DEFAULT_RACK_PINION_CONFIG.wheelRpm).toBe(-5)
  })

  it('integrates and wraps mechanism angles', () => {
    expect(integrateRackPinionAngle(Math.PI * 2 - 0.1, 1, 0.2)).toBeCloseTo(0.1, 8)
  })

  it('advances the command phase and wheel angle independently', () => {
    const scheduler = new FakeScheduler()
    const loop = new RackPinionSimulationLoop(
      {
        ...DEFAULT_RACK_PINION_CONFIG,
        cycleRpm: 10,
        wheelRpm: -5,
      },
      () => undefined,
      scheduler,
    )

    loop.start()
    for (let frame = 0; frame < 10; frame += 1) {
      scheduler.step(100)
    }

    expect(loop.getState().phase).toBeCloseTo(Math.PI / 3, 8)
    expect(loop.getState().wheelAngle).toBeCloseTo(Math.PI * 2 - Math.PI / 6, 8)
    expect(loop.getState().extensions).toHaveLength(
      getHookControlCount(DEFAULT_RACK_PINION_CONFIG.actuatorCount),
    )
    expect(loop.getState().extensions.some((extension) => extension > 0)).toBe(true)

    loop.stop()
    const pausedPhase = loop.getState().phase
    scheduler.step(1000)
    expect(loop.getState().phase).toBe(pausedPhase)
  })

  it('allows one hook to move without changing the others', () => {
    const scheduler = new FakeScheduler()
    const loop = new RackPinionSimulationLoop(DEFAULT_RACK_PINION_CONFIG, () => undefined, scheduler)

    loop.setAllExtensions(0)
    loop.setActuatorExtension(3, 0.64)
    const state = loop.getState()

    expect(state.autoSequence).toBe(false)
    expect(state.extensions[3]).toBeCloseTo(0.64)
    expect(state.extensions.filter((value) => value !== 0)).toHaveLength(1)
  })

  it('keeps the right-side deployment pattern fixed while the wheel rotates', () => {
    const scheduler = new FakeScheduler()
    const loop = new RackPinionSimulationLoop(DEFAULT_RACK_PINION_CONFIG, () => undefined, scheduler)

    loop.setSyncRightExtension(true)
    loop.start()
    for (let frame = 0; frame < 10; frame += 1) {
      scheduler.step(100)
    }

    const state = loop.getState()
    expect(state.syncRightExtended).toBe(true)
    expect(state.autoSequence).toBe(false)
    expect(state.wheelAngle).toBeCloseTo(Math.PI * 2 - Math.PI / 6, 8)
    expect(state.extensions).toEqual(
      computeRightSynchronizedExtensions(
        getHookControlCount(DEFAULT_RACK_PINION_CONFIG.actuatorCount),
        state.wheelAngle,
      ),
    )

    loop.setActuatorExtension(0, 0.42)
    expect(loop.getState().syncRightExtended).toBe(false)
    loop.setSyncRightExtension(true)
    loop.setAutoSequence(true)
    expect(loop.getState().syncRightExtended).toBe(false)
  })

  it('updates geometry and restores phase-shifted commands in auto mode', () => {
    const scheduler = new FakeScheduler()
    const loop = new RackPinionSimulationLoop(DEFAULT_RACK_PINION_CONFIG, () => undefined, scheduler)

    loop.setActuatorCount(12)
    loop.setRackTravel(58)
    loop.setCycleRpm(37)
    loop.setWheelRpm(-9)
    loop.setPhaseDegrees(90)
    loop.setAutoSequence(true)

    expect(loop.getConfig()).toMatchObject({
      actuatorCount: 12,
      rackTravel: 58,
      cycleRpm: 37,
      wheelRpm: -9,
    })
    expect(loop.getState().phase).toBeCloseTo(Math.PI / 2, 8)
    expect(loop.getState().extensions).toHaveLength(getHookControlCount(12))
    expect(new Set(loop.getState().extensions.map((value) => value.toFixed(4))).size).toBeGreaterThan(3)
  })
})
