import {
  type EngineConfig,
  type EngineSnapshot,
  clampPistonCount,
  clampRpm,
  computeEngineSnapshot,
  normalizeEngineConfig,
  normalizeTheta,
  rpmToOmega,
} from './engineModel'

const MAX_DELTA_SECONDS = 0.1
const DEG_TO_RAD = Math.PI / 180

export const MIN_BODY_ROTATION_SPEED_DEG = -300
export const MAX_BODY_ROTATION_SPEED_DEG = 300

export interface SimulationState {
  running: boolean
  theta: number
  omega: number
  bodyRotationAngle: number
  bodyRotationOmega: number
  bodyRotationSpeedDeg: number
  syncRightExtended: boolean
  fps: number
  frameMs: number
  timestamp: number
}

export interface RafScheduler {
  request(callback: FrameRequestCallback): number
  cancel(handle: number): void
  now(): number
}

export type SimulationFrameCallback = (
  snapshot: EngineSnapshot,
  state: SimulationState,
  config: EngineConfig,
) => void

export function integrateTheta(theta: number, omega: number, deltaSeconds: number): number {
  return normalizeTheta(theta + omega * Math.max(0, deltaSeconds))
}

export function clampBodyRotationSpeedDeg(value: number): number {
  if (!Number.isFinite(value)) {
    return 0
  }

  return Math.max(MIN_BODY_ROTATION_SPEED_DEG, Math.min(MAX_BODY_ROTATION_SPEED_DEG, Math.round(value)))
}

export function bodyRotationSpeedDegToOmega(speedDeg: number): number {
  return clampBodyRotationSpeedDeg(speedDeg) * DEG_TO_RAD
}

function omegaToDegPerSec(omega: number): number {
  return (omega * 180) / Math.PI
}

function degToRad(degrees: number): number {
  return degrees * DEG_TO_RAD
}

const browserScheduler: RafScheduler = {
  request: (callback) => window.requestAnimationFrame(callback),
  cancel: (handle) => window.cancelAnimationFrame(handle),
  now: () => performance.now(),
}

export class EngineSimulationLoop {
  private readonly frameCallback: SimulationFrameCallback

  private readonly scheduler: RafScheduler

  private config: EngineConfig

  private state: SimulationState

  private rafHandle: number | null

  private lastTimestamp: number
  private syncPhase: number

  constructor(
    config: EngineConfig,
    frameCallback: SimulationFrameCallback,
    scheduler: RafScheduler = browserScheduler,
  ) {
    this.frameCallback = frameCallback
    this.scheduler = scheduler
    this.config = normalizeEngineConfig(config)
    this.lastTimestamp = this.scheduler.now()
    this.rafHandle = null
    this.syncPhase = 0

    this.state = {
      running: false,
      theta: 0,
      omega: rpmToOmega(this.config.rpm),
      bodyRotationAngle: 0,
      bodyRotationOmega: 0,
      bodyRotationSpeedDeg: 0,
      syncRightExtended: false,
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
      return
    }

    this.start()
  }

  public setRpm(rpm: number): void {
    const clamped = clampRpm(rpm)
    this.config.rpm = clamped
    this.state.omega = rpmToOmega(clamped)
    if (this.state.syncRightExtended) {
      this.state.bodyRotationOmega = -this.state.omega
      this.state.bodyRotationSpeedDeg = omegaToDegPerSec(this.state.bodyRotationOmega)
      this.state.bodyRotationAngle = normalizeTheta(this.syncPhase - this.state.theta)
    }
    this.emitFrame()
  }

  public setPistonCount(pistonCount: number): void {
    this.config.pistonCount = clampPistonCount(pistonCount)
    this.emitFrame()
  }

  public setBodyRotationSpeed(speedDeg: number): void {
    if (this.state.syncRightExtended) {
      return
    }

    const clamped = clampBodyRotationSpeedDeg(speedDeg)
    this.state.bodyRotationSpeedDeg = clamped
    this.state.bodyRotationOmega = bodyRotationSpeedDegToOmega(clamped)
    this.emitFrame()
  }

  public setCrankAngleDegrees(angleDeg: number): void {
    if (!Number.isFinite(angleDeg)) {
      return
    }

    this.state.theta = normalizeTheta(degToRad(angleDeg))
    if (this.state.syncRightExtended) {
      this.state.bodyRotationAngle = normalizeTheta(this.syncPhase - this.state.theta)
    }
    this.emitFrame()
  }

  public toggleSyncRightExtension(): void {
    this.setSyncRightExtension(!this.state.syncRightExtended)
  }

  public setSyncRightExtension(enabled: boolean): void {
    this.state.syncRightExtended = enabled

    if (enabled) {
      this.syncPhase = normalizeTheta(this.state.theta + this.state.bodyRotationAngle)
      this.state.bodyRotationOmega = -this.state.omega
      this.state.bodyRotationSpeedDeg = omegaToDegPerSec(this.state.bodyRotationOmega)
      this.state.bodyRotationAngle = normalizeTheta(this.syncPhase - this.state.theta)
    } else {
      this.state.bodyRotationOmega = bodyRotationSpeedDegToOmega(this.state.bodyRotationSpeedDeg)
    }

    this.emitFrame()
  }

  public resetAngle(): void {
    this.state.theta = 0
    this.state.bodyRotationAngle = 0
    this.syncPhase = 0
    this.emitFrame()
  }

  public renderNow(): void {
    this.emitFrame()
  }

  public getState(): SimulationState {
    return { ...this.state }
  }

  public getConfig(): EngineConfig {
    return { ...this.config }
  }

  private requestNextFrame(): void {
    this.rafHandle = this.scheduler.request((timestamp) => {
      this.tick(timestamp)
    })
  }

  private tick(timestamp: number): void {
    if (!this.state.running) {
      return
    }

    const deltaSeconds = Math.min(Math.max((timestamp - this.lastTimestamp) / 1000, 0), MAX_DELTA_SECONDS)
    this.lastTimestamp = timestamp

    this.state.theta = integrateTheta(this.state.theta, this.state.omega, deltaSeconds)
    if (this.state.syncRightExtended) {
      this.state.bodyRotationOmega = -this.state.omega
      this.state.bodyRotationSpeedDeg = omegaToDegPerSec(this.state.bodyRotationOmega)
      this.state.bodyRotationAngle = normalizeTheta(this.syncPhase - this.state.theta)
    } else {
      this.state.bodyRotationAngle = integrateTheta(
        this.state.bodyRotationAngle,
        this.state.bodyRotationOmega,
        deltaSeconds,
      )
    }
    this.state.frameMs = deltaSeconds * 1000
    this.state.fps = deltaSeconds > 0 ? 1 / deltaSeconds : 0
    this.state.timestamp = timestamp

    this.emitFrame()
    this.requestNextFrame()
  }

  private emitFrame(): void {
    const snapshot = computeEngineSnapshot(this.config, this.state.theta)
    this.frameCallback(snapshot, { ...this.state }, { ...this.config })
  }
}
