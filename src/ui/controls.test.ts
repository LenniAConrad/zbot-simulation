import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PRINT_EXPORT_CONFIG } from '../export'
import { bindControls } from './controls'

function createControlsMarkup(): void {
  document.body.innerHTML = `
    <button id="start-stop-btn" type="button"></button>
    <button id="reset-angle-btn" type="button"></button>
    <button id="sync-right-btn" type="button"></button>
    <button id="max-extension-circles-btn" type="button"></button>
    <button id="hooks-btn" type="button"></button>
    <button id="internals-btn" type="button"></button>
    <button id="export-print-btn" type="button"></button>
    <input id="rpm-slider" type="range" min="0" max="300" step="10" value="90" />
    <span id="rpm-value"></span>
    <input id="crank-angle-input" type="number" step="0.1" value="0" />
    <button id="crank-angle-apply-btn" type="button">Set</button>
    <input id="engine-rotation-slider" type="range" min="-300" max="300" step="5" value="0" />
    <span id="engine-rotation-value"></span>
    <input id="piston-count-input" type="number" min="1" max="48" step="1" value="5" />
    <input id="print-outer-diameter-input" type="number" value="180" />
    <input id="print-guide-thickness-input" type="number" value="4" />
    <input id="print-moving-thickness-input" type="number" value="3" />
    <input id="print-pin-diameter-input" type="number" value="4" />
    <input id="print-pin-clearance-input" type="number" value="0.25" />
    <input id="print-guide-clearance-input" type="number" value="0.35" />
  `
}

describe('bindControls', () => {
  it('emits clamped values and updates running label', () => {
    createControlsMarkup()

    const onToggleRunning = vi.fn()
    const onResetAngle = vi.fn()
    const onRpmChange = vi.fn()
    const onSetCrankAngle = vi.fn()
    const onPistonCountChange = vi.fn()
    const onBodyRotationSpeedChange = vi.fn()
    const onToggleSyncRightExtension = vi.fn()
    const onToggleMaxExtensionCircles = vi.fn()
    const onToggleHooks = vi.fn()
    const onToggleInternals = vi.fn()
    const onExportPrint = vi.fn()

    const bindings = bindControls(
      document,
      {
        onToggleRunning,
        onResetAngle,
        onRpmChange,
        onSetCrankAngle,
        onPistonCountChange,
        onBodyRotationSpeedChange,
        onToggleSyncRightExtension,
        onToggleMaxExtensionCircles,
        onToggleHooks,
        onToggleInternals,
        onExportPrint,
      },
      {
        rpm: 90,
        crankAngleDeg: 0,
        pistonCount: 5,
        bodyRotationSpeedDeg: 0,
        syncRightExtended: false,
        showMaxExtensionCircles: false,
        showHooks: false,
        showInternals: false,
        running: false,
        exportBusy: false,
        printExportConfig: DEFAULT_PRINT_EXPORT_CONFIG,
      },
    )

    const startStopButton = document.querySelector<HTMLButtonElement>('#start-stop-btn')
    const resetButton = document.querySelector<HTMLButtonElement>('#reset-angle-btn')
    const syncButton = document.querySelector<HTMLButtonElement>('#sync-right-btn')
    const maxCirclesButton = document.querySelector<HTMLButtonElement>('#max-extension-circles-btn')
    const hooksButton = document.querySelector<HTMLButtonElement>('#hooks-btn')
    const internalsButton = document.querySelector<HTMLButtonElement>('#internals-btn')
    const exportButton = document.querySelector<HTMLButtonElement>('#export-print-btn')
    const rpmSlider = document.querySelector<HTMLInputElement>('#rpm-slider')
    const crankAngleInput = document.querySelector<HTMLInputElement>('#crank-angle-input')
    const crankAngleApplyButton = document.querySelector<HTMLButtonElement>('#crank-angle-apply-btn')
    const bodyRotationSlider = document.querySelector<HTMLInputElement>('#engine-rotation-slider')
    const pistonInput = document.querySelector<HTMLInputElement>('#piston-count-input')
    const outerDiameterInput = document.querySelector<HTMLInputElement>('#print-outer-diameter-input')

    if (
      !startStopButton ||
      !resetButton ||
      !syncButton ||
      !maxCirclesButton ||
      !hooksButton ||
      !internalsButton ||
      !exportButton ||
      !rpmSlider ||
      !crankAngleInput ||
      !crankAngleApplyButton ||
      !bodyRotationSlider ||
      !pistonInput ||
      !outerDiameterInput
    ) {
      throw new Error('Missing controls in test DOM')
    }

    startStopButton.click()
    resetButton.click()
    syncButton.click()
    maxCirclesButton.click()
    hooksButton.click()
    internalsButton.click()
    rpmSlider.value = '310'
    rpmSlider.dispatchEvent(new Event('input'))
    crankAngleInput.value = '450'
    crankAngleApplyButton.click()
    bodyRotationSlider.value = '-310'
    bodyRotationSlider.dispatchEvent(new Event('input'))
    pistonInput.value = '50'
    pistonInput.dispatchEvent(new Event('change'))
    outerDiameterInput.value = '210'
    exportButton.click()

    expect(onToggleRunning).toHaveBeenCalledTimes(1)
    expect(onResetAngle).toHaveBeenCalledTimes(1)
    expect(onToggleSyncRightExtension).toHaveBeenCalledTimes(1)
    expect(onToggleMaxExtensionCircles).toHaveBeenCalledTimes(1)
    expect(onToggleHooks).toHaveBeenCalledTimes(1)
    expect(onToggleInternals).toHaveBeenCalledTimes(1)
    expect(onRpmChange).toHaveBeenCalledWith(300)
    expect(onSetCrankAngle).toHaveBeenCalledWith(450)
    expect(onBodyRotationSpeedChange).toHaveBeenCalledWith(-300)
    expect(onPistonCountChange).toHaveBeenCalledWith(48)
    expect(onExportPrint).toHaveBeenCalledWith({
      ...DEFAULT_PRINT_EXPORT_CONFIG,
      outerDiameterMm: 210,
    })

    bindings.updateRunning(true)
    expect(startStopButton.textContent).toBe('Stop')
    bindings.updateSyncRightExtended(true)
    expect(syncButton.textContent).toBe('Sync Right: ON')
    expect(bodyRotationSlider.disabled).toBe(true)
    bindings.updateShowMaxExtensionCircles(true)
    expect(maxCirclesButton.textContent).toBe('Max Circles: ON')
    bindings.updateShowHooks(true)
    expect(hooksButton.textContent).toBe('Hooks: ON')
    bindings.updateShowInternals(true)
    expect(internalsButton.textContent).toBe('Internals: CUTAWAY')
    expect(internalsButton.getAttribute('aria-pressed')).toBe('true')
    bindings.updateExportBusy(true)
    expect(exportButton.textContent).toBe('Generating CAD…')
    expect(exportButton.disabled).toBe(true)
    bindings.updateCrankAngle(90)
    expect(crankAngleInput.value).toBe('90.0')

    bindings.destroy()
  })
})
