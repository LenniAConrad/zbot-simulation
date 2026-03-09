import { clampPistonCount, clampRpm } from '../simulation/engineModel'
import {
  clampBodyRotationSpeedDeg,
  MAX_BODY_ROTATION_SPEED_DEG,
  MIN_BODY_ROTATION_SPEED_DEG,
} from '../simulation/loop'

export interface ControlCallbacks {
  onToggleRunning: () => void
  onResetAngle: () => void
  onRpmChange: (rpm: number) => void
  onSetCrankAngle: (angleDeg: number) => void
  onPistonCountChange: (pistonCount: number) => void
  onBodyRotationSpeedChange: (speedDeg: number) => void
  onToggleSyncRightExtension: () => void
  onToggleMaxExtensionCircles: () => void
  onToggleHooks: () => void
}

export interface ControlInitialState {
  rpm: number
  crankAngleDeg: number
  pistonCount: number
  bodyRotationSpeedDeg: number
  syncRightExtended: boolean
  showMaxExtensionCircles: boolean
  showHooks: boolean
  running: boolean
}

export interface ControlBindings {
  updateRunning: (running: boolean) => void
  updateRpm: (rpm: number) => void
  updateCrankAngle: (angleDeg: number) => void
  updateBodyRotationSpeed: (speedDeg: number) => void
  updateSyncRightExtended: (enabled: boolean) => void
  updateShowMaxExtensionCircles: (enabled: boolean) => void
  updateShowHooks: (enabled: boolean) => void
  destroy: () => void
}

export function bindControls(
  root: ParentNode,
  callbacks: ControlCallbacks,
  initialState: ControlInitialState,
): ControlBindings {
  const startStopButton = queryElement<HTMLButtonElement>(root, '#start-stop-btn')
  const resetButton = queryElement<HTMLButtonElement>(root, '#reset-angle-btn')
  const syncButton = queryElement<HTMLButtonElement>(root, '#sync-right-btn')
  const maxExtensionButton = queryElement<HTMLButtonElement>(root, '#max-extension-circles-btn')
  const hooksButton = queryElement<HTMLButtonElement>(root, '#hooks-btn')
  const rpmSlider = queryElement<HTMLInputElement>(root, '#rpm-slider')
  const rpmValue = queryElement<HTMLElement>(root, '#rpm-value')
  const crankAngleInput = queryElement<HTMLInputElement>(root, '#crank-angle-input')
  const crankAngleApplyButton = queryElement<HTMLButtonElement>(root, '#crank-angle-apply-btn')
  const bodyRotationSlider = queryElement<HTMLInputElement>(root, '#engine-rotation-slider')
  const bodyRotationValue = queryElement<HTMLElement>(root, '#engine-rotation-value')
  const pistonInput = queryElement<HTMLInputElement>(root, '#piston-count-input')

  const onStartStopClick = (): void => callbacks.onToggleRunning()
  const onResetClick = (): void => callbacks.onResetAngle()
  const onSyncClick = (): void => callbacks.onToggleSyncRightExtension()
  const onMaxExtensionClick = (): void => callbacks.onToggleMaxExtensionCircles()
  const onHooksClick = (): void => callbacks.onToggleHooks()

  const onRpmInput = (): void => {
    const rpm = clampRpm(Number.parseFloat(rpmSlider.value))
    rpmSlider.value = String(rpm)
    callbacks.onRpmChange(rpm)
    rpmValue.textContent = String(rpm)
  }

  const onPistonCountInput = (): void => {
    const raw = Number.parseInt(pistonInput.value, 10)
    if (!Number.isFinite(raw)) {
      return
    }

    const clamped = clampPistonCount(raw)
    pistonInput.value = String(clamped)
    callbacks.onPistonCountChange(clamped)
  }

  const onBodyRotationInput = (): void => {
    const speedDeg = clampBodyRotationSpeedDeg(Number.parseFloat(bodyRotationSlider.value))
    bodyRotationSlider.value = String(speedDeg)
    callbacks.onBodyRotationSpeedChange(speedDeg)
    bodyRotationValue.textContent = String(speedDeg)
  }

  const applyCrankAngle = (): void => {
    const value = Number.parseFloat(crankAngleInput.value)
    if (!Number.isFinite(value)) {
      return
    }

    callbacks.onSetCrankAngle(value)
  }

  const onCrankAngleApplyClick = (): void => {
    applyCrankAngle()
  }

  const onCrankAngleKeyDown = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter') {
      return
    }
    event.preventDefault()
    applyCrankAngle()
  }

  startStopButton.addEventListener('click', onStartStopClick)
  resetButton.addEventListener('click', onResetClick)
  syncButton.addEventListener('click', onSyncClick)
  maxExtensionButton.addEventListener('click', onMaxExtensionClick)
  hooksButton.addEventListener('click', onHooksClick)
  rpmSlider.addEventListener('input', onRpmInput)
  crankAngleApplyButton.addEventListener('click', onCrankAngleApplyClick)
  crankAngleInput.addEventListener('keydown', onCrankAngleKeyDown)
  bodyRotationSlider.addEventListener('input', onBodyRotationInput)
  pistonInput.addEventListener('change', onPistonCountInput)
  pistonInput.addEventListener('blur', onPistonCountInput)

  const updateRunning = (running: boolean): void => {
    startStopButton.textContent = running ? 'Stop' : 'Start'
  }

  const updateRpm = (rpm: number): void => {
    const clamped = clampRpm(rpm)
    rpmSlider.value = String(clamped)
    rpmValue.textContent = String(clamped)
  }

  const updateCrankAngle = (angleDeg: number): void => {
    if (document.activeElement === crankAngleInput) {
      return
    }

    const normalized = ((angleDeg % 360) + 360) % 360
    crankAngleInput.value = normalized.toFixed(1)
  }

  const updateBodyRotationSpeed = (speedDeg: number): void => {
    const clamped = clampBodyRotationSpeedDeg(speedDeg)
    bodyRotationSlider.min = String(MIN_BODY_ROTATION_SPEED_DEG)
    bodyRotationSlider.max = String(MAX_BODY_ROTATION_SPEED_DEG)
    bodyRotationSlider.value = String(clamped)
    bodyRotationValue.textContent = String(Math.round(speedDeg))
  }

  const updateSyncRightExtended = (enabled: boolean): void => {
    syncButton.textContent = enabled ? 'Sync Right: ON' : 'Sync Right: OFF'
    bodyRotationSlider.disabled = enabled
  }

  const updateShowMaxExtensionCircles = (enabled: boolean): void => {
    maxExtensionButton.textContent = enabled ? 'Max Circles: ON' : 'Max Circles: OFF'
  }

  const updateShowHooks = (enabled: boolean): void => {
    hooksButton.textContent = enabled ? 'Hooks: ON' : 'Hooks: OFF'
  }

  updateRunning(initialState.running)
  updateRpm(initialState.rpm)
  updateCrankAngle(initialState.crankAngleDeg)
  updateBodyRotationSpeed(initialState.bodyRotationSpeedDeg)
  updateSyncRightExtended(initialState.syncRightExtended)
  updateShowMaxExtensionCircles(initialState.showMaxExtensionCircles)
  updateShowHooks(initialState.showHooks)
  pistonInput.value = String(clampPistonCount(initialState.pistonCount))

  return {
    updateRunning,
    updateRpm,
    updateCrankAngle,
    updateBodyRotationSpeed,
    updateSyncRightExtended,
    updateShowMaxExtensionCircles,
    updateShowHooks,
    destroy: () => {
      startStopButton.removeEventListener('click', onStartStopClick)
      resetButton.removeEventListener('click', onResetClick)
      syncButton.removeEventListener('click', onSyncClick)
      maxExtensionButton.removeEventListener('click', onMaxExtensionClick)
      hooksButton.removeEventListener('click', onHooksClick)
      rpmSlider.removeEventListener('input', onRpmInput)
      crankAngleApplyButton.removeEventListener('click', onCrankAngleApplyClick)
      crankAngleInput.removeEventListener('keydown', onCrankAngleKeyDown)
      bodyRotationSlider.removeEventListener('input', onBodyRotationInput)
      pistonInput.removeEventListener('change', onPistonCountInput)
      pistonInput.removeEventListener('blur', onPistonCountInput)
    },
  }
}

function queryElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) {
    throw new Error(`Missing required control element: ${selector}`)
  }

  return element
}
