import {
  type RackPinionConfig,
  type RackPinionSnapshot,
  clampActuatorCount,
  clampCycleRpm,
  clampExtension,
  clampRackTravel,
  clampWheelRpm,
  computeAutomaticExtensions,
  computeRackPinionSnapshot,
  computeRightSynchronizedExtensions,
  createRetractedExtensions,
  getHookControlCount,
  normalizeAngle,
  normalizeRackPinionConfig,
  rpmToRadiansPerSecond,
} from './model'

const MAX_DELTA_SECONDS = 0.1
const DEG_TO_RAD = Math.PI / 180

export interface RackPinionState {
  running: boolean
  autoSequence: boolean
  syncRightExtended: boolean
  phase: number
  wheelAngle: number
  cycleOmega: number
  wheelOmega: number
  extensions: number[]
  fps: number
  frameMs: number
  timestamp: number
}

export interface RackPinionScheduler {
  request(callback: FrameRequestCallback): number
  cancel(handle: number): void
  now(): number
}

export type RackPinionFrameCallback = (
  snapshot: RackPinionSnapshot,
  state: RackPinionState,
  config: RackPinionConfig,
) => void

const browserScheduler: RackPinionScheduler = {
  request: (callback) => window.requestAnimationFrame(callback),
  cancel: (handle) => window.cancelAnimationFrame(handle),
  now: () => performance.now(),
}

export function integrateRackPinionAngle(angle: number, omega: number, deltaSeconds: number): number {
  return normalizeAngle(angle + omega * Math.max(0, deltaSeconds))
}

export class RackPinionSimulationLoop {
  private readonly frameCallback: RackPinionFrameCallback

  private readonly scheduler: RackPinionScheduler

  private config: RackPinionConfig

  private state: RackPinionState

  private rafHandle: number | null = null

  private lastTimestamp: number

  constructor(
    config: RackPinionConfig,
    frameCallback: RackPinionFrameCallback,
    scheduler: RackPinionScheduler = browserScheduler,
  ) {
    this.config = normalizeRackPinionConfig(config)
    this.frameCallback = frameCallback
    this.scheduler = scheduler
    this.lastTimestamp = scheduler.now()
    this.state = {
      running: false,
      autoSequence: true,
      syncRightExtended: false,
      phase: 0,
      wheelAngle: 0,
      cycleOmega: rpmToRadiansPerSecond(this.config.cycleRpm),
      wheelOmega: rpmToRadiansPerSecond(this.config.wheelRpm),
      extensions: computeAutomaticExtensions(getHookControlCount(this.config.actuatorCount), 0),
      fps: 0,
      frameMs: 0,
      timestamp: this.lastTimestamp,
    }
  }

  public start(): void {
    if (this.state.running) {
      return
    }
    this.state.running = true
    this.lastTimestamp = this.scheduler.now()
    this.requestNextFrame()
    this.emitFrame()
  }

  public stop(): void {
    if (!this.state.running) {
      return
    }
    this.state.running = false
    this.state.fps = 0
    this.state.frameMs = 0
    if (this.rafHandle !== null) {
      this.scheduler.cancel(this.rafHandle)
      this.rafHandle = null
    }
    this.emitFrame()
  }

  public toggleRunning(): void {
    if (this.state.running) {
      this.stop()
    } else {
      this.start()
    }
  }

  public setAutoSequence(enabled: boolean): void {
    this.state.autoSequence = enabled
    if (enabled) {
      this.state.syncRightExtended = false
      this.updateAutomaticExtensions()
    }
    this.emitFrame()
  }

  public toggleAutoSequence(): void {
    this.setAutoSequence(!this.state.autoSequence)
  }

  public setSyncRightExtension(enabled: boolean): void {
    this.state.syncRightExtended = enabled
    if (enabled) {
      this.state.autoSequence = false
      this.updateSynchronizedExtensions()
    }
    this.emitFrame()
  }

  public toggleSyncRightExtension(): void {
    this.setSyncRightExtension(!this.state.syncRightExtended)
  }

  public setActuatorExtension(index: number, extension: number): void {
    if (!Number.isInteger(index) || index < 0 || index >= this.state.extensions.length) {
      return
    }
    this.state.autoSequence = false
    this.state.syncRightExtended = false
    this.state.extensions[index] = clampExtension(extension)
    this.emitFrame()
  }

  public setAllExtensions(extension: number): void {
    const clamped = clampExtension(extension)
    this.state.autoSequence = false
    this.state.syncRightExtended = false
    this.state.extensions = this.state.extensions.map(() => clamped)
    this.emitFrame()
  }

  public setCycleRpm(value: number): void {
    this.config.cycleRpm = clampCycleRpm(value)
    this.state.cycleOmega = rpmToRadiansPerSecond(this.config.cycleRpm)
    this.emitFrame()
  }

  public setWheelRpm(value: number): void {
    this.config.wheelRpm = clampWheelRpm(value)
    this.state.wheelOmega = rpmToRadiansPerSecond(this.config.wheelRpm)
    this.emitFrame()
  }

  public setActuatorCount(value: number): void {
    const count = clampActuatorCount(value)
    const previous = this.state.extensions
    this.config.actuatorCount = count
    this.state.extensions = Array.from(
      { length: getHookControlCount(count) },
      (_, index) => previous[index] ?? 0,
    )
    if (this.state.syncRightExtended) {
      this.updateSynchronizedExtensions()
    } else if (this.state.autoSequence) {
      this.updateAutomaticExtensions()
    }
    this.emitFrame()
  }

  public setRackTravel(value: number): void {
    this.config.rackTravel = clampRackTravel(value)
    this.emitFrame()
  }

  public setPhaseDegrees(value: number): void {
    if (!Number.isFinite(value)) {
      return
    }
    this.state.phase = normalizeAngle(value * DEG_TO_RAD)
    if (this.state.autoSequence) {
      this.updateAutomaticExtensions()
    }
    this.emitFrame()
  }

  public reset(): void {
    this.state.phase = 0
    this.state.wheelAngle = 0
    this.state.autoSequence = false
    this.state.syncRightExtended = false
    this.state.extensions = createRetractedExtensions(getHookControlCount(this.config.actuatorCount))
    this.emitFrame()
  }

  public renderNow(): void {
    this.emitFrame()
  }

  public getConfig(): RackPinionConfig {
    return { ...this.config }
  }

  public getState(): RackPinionState {
    return {
      ...this.state,
      extensions: [...this.state.extensions],
    }
  }

  private requestNextFrame(): void {
    this.rafHandle = this.scheduler.request((timestamp) => this.onFrame(timestamp))
  }

  private onFrame(timestamp: number): void {
    if (!this.state.running) {
      return
    }

    const rawDeltaSeconds = Math.max(0, (timestamp - this.lastTimestamp) / 1000)
    const deltaSeconds = Math.min(MAX_DELTA_SECONDS, rawDeltaSeconds)
    this.lastTimestamp = timestamp
    this.state.phase = integrateRackPinionAngle(this.state.phase, this.state.cycleOmega, deltaSeconds)
    this.state.wheelAngle = integrateRackPinionAngle(this.state.wheelAngle, this.state.wheelOmega, deltaSeconds)
    if (this.state.syncRightExtended) {
      this.updateSynchronizedExtensions()
    } else if (this.state.autoSequence) {
      this.updateAutomaticExtensions()
    }
    this.state.frameMs = rawDeltaSeconds * 1000
    this.state.fps = rawDeltaSeconds > 0 ? 1 / rawDeltaSeconds : 0
    this.state.timestamp = timestamp
    this.emitFrame()
    this.requestNextFrame()
  }

  private updateAutomaticExtensions(): void {
    this.state.extensions = computeAutomaticExtensions(
      getHookControlCount(this.config.actuatorCount),
      this.state.phase,
    )
  }

  private updateSynchronizedExtensions(): void {
    this.state.extensions = computeRightSynchronizedExtensions(
      getHookControlCount(this.config.actuatorCount),
      this.state.wheelAngle,
    )
  }

  private emitFrame(): void {
    const snapshot = computeRackPinionSnapshot(
      this.config,
      this.state.phase,
      this.state.wheelAngle,
      this.state.extensions,
    )
    this.frameCallback(
      snapshot,
      {
        ...this.state,
        extensions: [...this.state.extensions],
      },
      { ...this.config },
    )
  }
}
