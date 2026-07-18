import './style.css'
import {
  DEFAULT_RACK_CAD_EXPORT_SETTINGS,
  buildRackCadBundleFileName,
  createRackCadExportBundle,
} from './export'
import { RackPinionSimulationLoop } from './rack-pinion/loop'
import {
  DEFAULT_RACK_PINION_CONFIG,
  HOOKS_PER_ACTUATOR,
  MAX_ACTUATORS,
  MAX_CYCLE_RPM,
  MAX_RACK_TRAVEL,
  MAX_WHEEL_RPM,
  MIN_ACTUATORS,
  MIN_CYCLE_RPM,
  MIN_RACK_TRAVEL,
  MIN_WHEEL_RPM,
  getHookControlCount,
} from './rack-pinion/model'
import { RackPinionRenderer } from './rack-pinion/renderer'

const DEMO_STEP_DELAY_MS = 4000
const DEMO_RECORD_FPS = 60

export function mountRackPinionApp(root: HTMLElement): { destroy: () => void } {
  root.innerHTML = `
    <div class="engine-app">
      <section class="toolbar" aria-label="Controls and speed readout">
        <div class="version-bar">
          <span>MECHANISM 02 / PRODUCTION RACK + PINION</span>
          <nav class="version-links" aria-label="Mechanism navigation">
            <a class="button-link" href="./">← Back to mechanisms</a>
            <a class="button-link" href="./radial-engine.html">Radial-engine version →</a>
          </nav>
        </div>

        <div class="controls-group">
          <button id="rp-start-stop-btn" type="button">Start</button>
          <button id="rp-demo-sequence-btn" type="button">Run Demo</button>
          <button id="rp-record-demo-btn" type="button">Record Demo</button>
          <button
            id="rp-export-cad-btn"
            class="production-cad-button"
            type="button"
            data-format="STL · SCAD · BOM"
            title="Generate a fabrication-candidate CAD package with STL solids, OpenSCAD parameters, BOM, and validation notes"
          >Generate Production CAD</button>
          <output id="rp-demo-status" class="demo-status" aria-live="polite">Demo ready</output>
          <button id="rp-reset-btn" type="button">Reset</button>
          <button id="rp-auto-btn" type="button">Auto Sequence: ON</button>
          <button id="rp-sync-right-btn" type="button" aria-pressed="false">Sync Right: OFF</button>
          <button id="rp-all-in-btn" type="button">All In</button>
          <button id="rp-all-out-btn" type="button">All Out</button>
          <button id="rp-max-circle-btn" type="button">Max Circle: OFF</button>
          <button id="rp-internals-btn" type="button">Internals: OFF</button>
          <button id="rp-labels-btn" type="button">Labels: ON</button>

          <label class="control-field" for="rp-rpm-slider">
            <span>Cycle RPM</span>
            <input id="rp-rpm-slider" type="range" min="${MIN_CYCLE_RPM}" max="${MAX_CYCLE_RPM}" step="1" />
            <span id="rp-rpm-value" class="mono"></span>
          </label>

          <label class="control-field" for="rp-drive-angle-input">
            <span>Drive Angle</span>
            <input id="rp-drive-angle-input" type="number" step="0.1" />
            <button id="rp-drive-angle-apply-btn" type="button">Set</button>
          </label>

          <label class="control-field" for="rp-wheel-rpm-slider">
            <span>Wheel Rotation</span>
            <input id="rp-wheel-rpm-slider" type="range" min="${MIN_WHEEL_RPM}" max="${MAX_WHEEL_RPM}" step="1" />
            <span id="rp-wheel-rpm-value" class="mono"></span>
          </label>

          <label class="control-field" for="rp-rack-travel-slider">
            <span>Rack Travel</span>
            <input id="rp-rack-travel-slider" type="range" min="${MIN_RACK_TRAVEL}" max="${MAX_RACK_TRAVEL}" step="1" />
            <span id="rp-rack-travel-value" class="mono"></span>
          </label>

          <label class="control-field" for="rp-actuator-count-input">
            <span>Hook Count</span>
            <input
              id="rp-actuator-count-input"
              type="number"
              min="${MIN_ACTUATORS}"
              max="${MAX_ACTUATORS}"
              step="1"
            />
          </label>
        </div>

        <details class="print-settings">
          <summary>Production CAD Settings</summary>
          <div class="print-settings-grid">
            <label class="control-field" for="rp-cad-carrier-thickness-input">
              <span>Carrier Thickness (mm)</span>
              <input id="rp-cad-carrier-thickness-input" type="number" min="2" max="20" step="0.1" value="${DEFAULT_RACK_CAD_EXPORT_SETTINGS.carrierThicknessMm}" />
            </label>
            <label class="control-field" for="rp-cad-moving-thickness-input">
              <span>Moving Part Thickness (mm)</span>
              <input id="rp-cad-moving-thickness-input" type="number" min="2" max="20" step="0.1" value="${DEFAULT_RACK_CAD_EXPORT_SETTINGS.movingPartThicknessMm}" />
            </label>
            <label class="control-field" for="rp-cad-fit-clearance-input">
              <span>Fit Clearance (mm)</span>
              <input id="rp-cad-fit-clearance-input" type="number" min="0" max="2" step="0.05" value="${DEFAULT_RACK_CAD_EXPORT_SETTINGS.fitClearanceMm}" />
            </label>
            <label class="control-field" for="rp-cad-fastener-diameter-input">
              <span>Fastener Diameter (mm)</span>
              <input id="rp-cad-fastener-diameter-input" type="number" min="2" max="10" step="0.5" value="${DEFAULT_RACK_CAD_EXPORT_SETTINGS.fastenerDiameterMm}" />
            </label>
          </div>
          <p class="cad-safety-note">
            STL units are millimeters. Verify process allowances, material, GD&amp;T, and fits before releasing parts.
          </p>
        </details>

        <details class="print-settings actuator-settings" open>
          <summary>Individual Hook Extension</summary>
          <div class="actuator-bank-toolbar">
            Each slider commands one motorized pinion, rack, and hook. Moving a slider turns automatic
            and synchronized control off. Every actuator keeps its own rack/pinion constraint, guides, stops,
            bearings, sensor, and linkage.
          </div>
          <div id="rp-actuator-bank" class="actuator-settings-grid"></div>
          <p class="cad-safety-note">
            CAD export uses the current hook count, rack travel, gear geometry, and mechanism state. Fabrication requires engineering release and process-specific validation.
          </p>
        </details>

        <dl class="readout" aria-live="polite">
          <div><dt>Cycle Rate</dt><dd id="rp-readout-rpm"></dd></div>
          <div><dt>Angular Velocity</dt><dd id="rp-readout-omega"></dd></div>
          <div><dt>Drive Angle</dt><dd id="rp-readout-angle"></dd></div>
          <div><dt>Wheel Rot Speed</dt><dd id="rp-readout-wheel-speed"></dd></div>
          <div><dt>Wheel Rot Angle</dt><dd id="rp-readout-wheel-angle"></dd></div>
          <div><dt>Control Mode</dt><dd id="rp-readout-auto"></dd></div>
          <div><dt>Selected Rack</dt><dd id="rp-readout-selected-rack"></dd></div>
          <div><dt>Selected Pinion</dt><dd id="rp-readout-selected-pinion"></dd></div>
          <div><dt>Selected Hook</dt><dd id="rp-readout-selected-hook"></dd></div>
          <div><dt>Total Hooks</dt><dd id="rp-readout-total-hooks"></dd></div>
          <div><dt>Output Support</dt><dd id="rp-readout-output-support"></dd></div>
          <div><dt>Rack Guidance</dt><dd id="rp-readout-rack-guidance"></dd></div>
          <div><dt>Motion Limit</dt><dd id="rp-readout-motion-limit"></dd></div>
          <div><dt>Packaging</dt><dd id="rp-readout-packaging"></dd></div>
          <div><dt>FPS</dt><dd id="rp-readout-fps"></dd></div>
          <div class="warnings-row"><dt>Warnings</dt><dd id="rp-readout-warnings"></dd></div>
        </dl>
      </section>

      <section class="canvas-shell" aria-label="Production-style independent rack-and-pinion hook simulation">
        <canvas id="engine-canvas"></canvas>
      </section>
    </div>
  `

  const canvas = query<HTMLCanvasElement>(root, '#engine-canvas')
  const startButton = query<HTMLButtonElement>(root, '#rp-start-stop-btn')
  const demoButton = query<HTMLButtonElement>(root, '#rp-demo-sequence-btn')
  const recordButton = query<HTMLButtonElement>(root, '#rp-record-demo-btn')
  const exportCadButton = query<HTMLButtonElement>(root, '#rp-export-cad-btn')
  const demoStatus = query<HTMLOutputElement>(root, '#rp-demo-status')
  const resetButton = query<HTMLButtonElement>(root, '#rp-reset-btn')
  const autoButton = query<HTMLButtonElement>(root, '#rp-auto-btn')
  const syncButton = query<HTMLButtonElement>(root, '#rp-sync-right-btn')
  const allInButton = query<HTMLButtonElement>(root, '#rp-all-in-btn')
  const allOutButton = query<HTMLButtonElement>(root, '#rp-all-out-btn')
  const maxCircleButton = query<HTMLButtonElement>(root, '#rp-max-circle-btn')
  const internalsButton = query<HTMLButtonElement>(root, '#rp-internals-btn')
  const labelsButton = query<HTMLButtonElement>(root, '#rp-labels-btn')
  const rpmSlider = query<HTMLInputElement>(root, '#rp-rpm-slider')
  const rpmValue = query<HTMLElement>(root, '#rp-rpm-value')
  const driveAngleInput = query<HTMLInputElement>(root, '#rp-drive-angle-input')
  const driveAngleApplyButton = query<HTMLButtonElement>(root, '#rp-drive-angle-apply-btn')
  const wheelRpmSlider = query<HTMLInputElement>(root, '#rp-wheel-rpm-slider')
  const wheelRpmValue = query<HTMLElement>(root, '#rp-wheel-rpm-value')
  const rackTravelSlider = query<HTMLInputElement>(root, '#rp-rack-travel-slider')
  const rackTravelValue = query<HTMLElement>(root, '#rp-rack-travel-value')
  const actuatorCountInput = query<HTMLInputElement>(root, '#rp-actuator-count-input')
  const cadCarrierThicknessInput = query<HTMLInputElement>(root, '#rp-cad-carrier-thickness-input')
  const cadMovingThicknessInput = query<HTMLInputElement>(root, '#rp-cad-moving-thickness-input')
  const cadFitClearanceInput = query<HTMLInputElement>(root, '#rp-cad-fit-clearance-input')
  const cadFastenerDiameterInput = query<HTMLInputElement>(root, '#rp-cad-fastener-diameter-input')
  const actuatorBank = query<HTMLElement>(root, '#rp-actuator-bank')
  const rpmReadout = query<HTMLElement>(root, '#rp-readout-rpm')
  const omegaReadout = query<HTMLElement>(root, '#rp-readout-omega')
  const angleReadout = query<HTMLElement>(root, '#rp-readout-angle')
  const wheelSpeedReadout = query<HTMLElement>(root, '#rp-readout-wheel-speed')
  const wheelAngleReadout = query<HTMLElement>(root, '#rp-readout-wheel-angle')
  const autoReadout = query<HTMLElement>(root, '#rp-readout-auto')
  const selectedRackReadout = query<HTMLElement>(root, '#rp-readout-selected-rack')
  const selectedPinionReadout = query<HTMLElement>(root, '#rp-readout-selected-pinion')
  const selectedHookReadout = query<HTMLElement>(root, '#rp-readout-selected-hook')
  const totalHooksReadout = query<HTMLElement>(root, '#rp-readout-total-hooks')
  const outputSupportReadout = query<HTMLElement>(root, '#rp-readout-output-support')
  const rackGuidanceReadout = query<HTMLElement>(root, '#rp-readout-rack-guidance')
  const motionLimitReadout = query<HTMLElement>(root, '#rp-readout-motion-limit')
  const packagingReadout = query<HTMLElement>(root, '#rp-readout-packaging')
  const fpsReadout = query<HTMLElement>(root, '#rp-readout-fps')
  const warningsReadout = query<HTMLElement>(root, '#rp-readout-warnings')

  const renderer = new RackPinionRenderer(canvas)
  const cleanup: Array<() => void> = []
  let showMaxCircle = false
  let showInternals = false
  let showLabels = true
  let selectedControl = 0
  let renderedActuatorCount = 0
  let cancelDemoSequence: (() => void) | null = null
  let mode: 'idle' | 'demo' | 'recording' = 'idle'
  let activeRecording: { recorder: MediaRecorder; stream: MediaStream; chunks: BlobPart[] } | null = null

  const simulation = new RackPinionSimulationLoop(DEFAULT_RACK_PINION_CONFIG, (snapshot, state, config) => {
    selectedControl = Math.min(selectedControl, getHookControlCount(config.actuatorCount) - 1)
    renderer.setSelectedActuator(selectedControl)
    renderer.render(snapshot, state)
    ensureActuatorControls(config.actuatorCount)

    startButton.textContent = state.running ? 'Stop' : 'Start'
    autoButton.textContent = `Auto Sequence: ${state.autoSequence ? 'ON' : 'OFF'}`
    syncButton.textContent = `Sync Right: ${state.syncRightExtended ? 'ON' : 'OFF'}`
    maxCircleButton.textContent = `Max Circle: ${showMaxCircle ? 'ON' : 'OFF'}`
    internalsButton.textContent = `Internals: ${showInternals ? 'CUTAWAY' : 'OFF'}`
    labelsButton.textContent = `Labels: ${showLabels ? 'ON' : 'OFF'}`
    autoButton.setAttribute('aria-pressed', String(state.autoSequence))
    syncButton.setAttribute('aria-pressed', String(state.syncRightExtended))
    maxCircleButton.setAttribute('aria-pressed', String(showMaxCircle))
    internalsButton.setAttribute('aria-pressed', String(showInternals))
    labelsButton.setAttribute('aria-pressed', String(showLabels))

    rpmSlider.value = String(config.cycleRpm)
    rpmValue.textContent = String(config.cycleRpm)
    wheelRpmSlider.value = String(config.wheelRpm)
    wheelRpmValue.textContent = String(config.wheelRpm)
    rackTravelSlider.value = String(config.rackTravel)
    rackTravelValue.textContent = `${config.rackTravel} mm`
    actuatorCountInput.value = String(config.actuatorCount)
    if (document.activeElement !== driveAngleInput) {
      driveAngleInput.value = ((state.phase * 180) / Math.PI).toFixed(1)
    }

    for (let index = 0; index < state.extensions.length; index += 1) {
      const slider = actuatorBank.querySelector<HTMLInputElement>(`[data-actuator-index="${index}"]`)
      const value = actuatorBank.querySelector<HTMLElement>(`[data-actuator-value="${index}"]`)
      if (slider && document.activeElement !== slider) {
        slider.value = String(Math.round(state.extensions[index] * 100))
      }
      if (value) {
        value.textContent = `${Math.round(state.extensions[index] * 100)}%`
      }
    }

    const selectedRackIndex = Math.floor(selectedControl / HOOKS_PER_ACTUATOR)
    const selectedMemberIndex = selectedControl % HOOKS_PER_ACTUATOR
    const selectedRack = snapshot.actuators[selectedRackIndex]
    const selected = selectedRack?.hookMembers[selectedMemberIndex]
    rpmReadout.textContent = `${config.cycleRpm.toFixed(0)} RPM`
    omegaReadout.textContent = `${state.cycleOmega.toFixed(2)} rad/s`
    angleReadout.textContent = `${((state.phase * 180) / Math.PI).toFixed(1)} deg`
    wheelSpeedReadout.textContent = `${config.wheelRpm.toFixed(0)} RPM`
    wheelAngleReadout.textContent = `${((state.wheelAngle * 180) / Math.PI).toFixed(1)} deg`
    autoReadout.textContent = state.syncRightExtended
      ? 'SYNC RIGHT'
      : state.autoSequence
        ? 'AUTO SEQUENCE'
        : 'MANUAL'
    selectedRackReadout.textContent = selected
      ? `#${selectedRackIndex}: ${selected.rackDisplacement.toFixed(1)} mm`
      : 'none'
    selectedPinionReadout.textContent = selected
      ? `${((selected.pinionAngle * 180) / Math.PI).toFixed(1)} deg`
      : 'none'
    selectedHookReadout.textContent = selected
      ? `${((selected.hookAngle * 180) / Math.PI).toFixed(1)} deg`
      : 'none'
    totalHooksReadout.textContent = `${snapshot.totalHookCount} / one per rack and gear`
    outputSupportReadout.textContent = `Ø${snapshot.hardware.pinionShaftDiameter.toFixed(0)} mm / 2 sealed bearings`
    rackGuidanceReadout.textContent = `2 blocks / stops / home`
    motionLimitReadout.textContent = `${snapshot.hardware.maximumRackSpeed.toFixed(0)} mm/s / ${snapshot.hardware.maximumPinionRpm.toFixed(0)} RPM`
    packagingReadout.textContent = snapshot.hardware.packagingClearance >= 0
      ? `${snapshot.hardware.packagingClearance.toFixed(1)} mm clearance`
      : `${Math.abs(snapshot.hardware.packagingClearance).toFixed(1)} mm overlap`
    fpsReadout.textContent = state.running ? state.fps.toFixed(1) : '0.0'
    warningsReadout.textContent = snapshot.warnings.length > 0 ? snapshot.warnings.join(' | ') : 'none'
  })

  const listen = (target: EventTarget, type: string, handler: EventListener): void => {
    target.addEventListener(type, handler)
    cleanup.push(() => target.removeEventListener(type, handler))
  }

  const ensureActuatorControls = (count: number): void => {
    if (renderedActuatorCount === count) {
      return
    }
    renderedActuatorCount = count
    actuatorBank.innerHTML = Array.from({ length: count }, (_, index) => `
      <label class="control-field actuator-control" for="rp-actuator-${index}">
        <span>Hook #${index}</span>
        <input
          id="rp-actuator-${index}"
          type="range"
          min="0"
          max="100"
          step="1"
          value="0"
          data-actuator-index="${index}"
          aria-label="Hook ${index} extension"
        />
        <span class="mono actuator-value" data-actuator-value="${index}">0%</span>
      </label>
    `).join('')
  }

  const setMaxCircle = (enabled: boolean): void => {
    showMaxCircle = enabled
    renderer.setShowMaxExtensionCircle(enabled)
    simulation.renderNow()
  }

  const setLabels = (enabled: boolean): void => {
    showLabels = enabled
    renderer.setShowLabels(enabled)
    simulation.renderNow()
  }

  const setInternals = (enabled: boolean): void => {
    showInternals = enabled
    renderer.setShowInternals(enabled)
    simulation.renderNow()
  }

  const setMode = (nextMode: typeof mode): void => {
    mode = nextMode
    const busy = nextMode !== 'idle'
    for (const control of root.querySelectorAll<HTMLButtonElement | HTMLInputElement>('button, input')) {
      if (control !== demoButton && control !== recordButton) {
        control.disabled = busy
      }
    }
    demoButton.disabled = busy
    recordButton.disabled = busy || !supportsCanvasRecording(canvas)
    demoButton.textContent = nextMode === 'demo' ? 'Demo Running...' : 'Run Demo'
    recordButton.textContent = nextMode === 'recording' ? 'Recording...' : 'Record Demo'
  }

  const resetDemoState = (): void => {
    cancelDemoSequence?.()
    cancelDemoSequence = null
    simulation.stop()
    simulation.setCycleRpm(DEFAULT_RACK_PINION_CONFIG.cycleRpm)
    simulation.setWheelRpm(DEFAULT_RACK_PINION_CONFIG.wheelRpm)
    simulation.setRackTravel(DEFAULT_RACK_PINION_CONFIG.rackTravel)
    simulation.setActuatorCount(DEFAULT_RACK_PINION_CONFIG.actuatorCount)
    simulation.reset()
    selectedControl = 0
    setMaxCircle(false)
    setInternals(false)
    setLabels(true)
  }

  const beginDemo = (onComplete: () => void): void => {
    resetDemoState()
    demoStatus.textContent = 'Preparing guided demo…'
    cancelDemoSequence = startDemoSequence(
      simulation,
      setMaxCircle,
      setInternals,
      (status) => {
        demoStatus.textContent = status
      },
      onComplete,
    )
  }

  const onDemoClick = (): void => {
    setMode('demo')
    beginDemo(() => {
      cancelDemoSequence = null
      setMode('idle')
      demoStatus.textContent = 'Demo complete'
    })
  }

  const onRecordClick = (): void => {
    if (!supportsCanvasRecording(canvas)) {
      window.alert('Recording is not supported in this browser.')
      return
    }
    const mimeType = pickSupportedRecordingMimeType()
    const stream = canvas.captureStream(DEMO_RECORD_FPS)
    const chunks: BlobPart[] = []
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
    activeRecording = { recorder, stream, chunks }

    recorder.addEventListener('dataavailable', (event) => {
      if (event.data.size > 0) {
        chunks.push(event.data)
      }
    })
    recorder.addEventListener('stop', () => {
      const recording = activeRecording
      activeRecording = null
      recording?.stream.getTracks().forEach((track) => track.stop())
      const finalMimeType = recorder.mimeType || mimeType || 'video/webm'
      downloadBlob(new Blob(chunks, { type: finalMimeType }), buildRecordingFileName(finalMimeType))
      if (mode === 'recording') {
        setMode('idle')
        demoStatus.textContent = 'Demo recording saved'
      }
    })

    recorder.start(250)
    setMode('recording')
    beginDemo(() => {
      cancelDemoSequence = null
      if (recorder.state === 'recording') {
        recorder.stop()
      }
    })
  }

  const applyDriveAngle = (): void => {
    const angle = Number.parseFloat(driveAngleInput.value)
    if (Number.isFinite(angle)) {
      simulation.setPhaseDegrees(angle)
    }
  }

  const exportProductionCad = async (): Promise<void> => {
    exportCadButton.disabled = true
    exportCadButton.setAttribute('aria-busy', 'true')
    exportCadButton.textContent = 'Generating CAD…'
    await new Promise<void>((resolve) => window.setTimeout(resolve, 0))

    try {
      const bundle = createRackCadExportBundle({
        config: simulation.getConfig(),
        state: simulation.getState(),
        exportSettings: {
          carrierThicknessMm: Number.parseFloat(cadCarrierThicknessInput.value),
          movingPartThicknessMm: Number.parseFloat(cadMovingThicknessInput.value),
          fitClearanceMm: Number.parseFloat(cadFitClearanceInput.value),
          fastenerDiameterMm: Number.parseFloat(cadFastenerDiameterInput.value),
        },
      })
      const zipBytes = new Uint8Array(bundle.zipData.byteLength)
      zipBytes.set(bundle.zipData)
      downloadBlob(
        new Blob([zipBytes], { type: 'application/zip' }),
        buildRackCadBundleFileName(),
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown export error.'
      window.alert(`Failed to generate production CAD package: ${message}`)
    } finally {
      exportCadButton.setAttribute('aria-busy', 'false')
      exportCadButton.textContent = 'Generate Production CAD'
      exportCadButton.disabled = mode !== 'idle'
    }
  }

  listen(startButton, 'click', () => simulation.toggleRunning())
  listen(demoButton, 'click', onDemoClick)
  listen(recordButton, 'click', onRecordClick)
  listen(exportCadButton, 'click', () => {
    void exportProductionCad()
  })
  listen(resetButton, 'click', () => simulation.reset())
  listen(autoButton, 'click', () => simulation.toggleAutoSequence())
  listen(syncButton, 'click', () => simulation.toggleSyncRightExtension())
  listen(allInButton, 'click', () => simulation.setAllExtensions(0))
  listen(allOutButton, 'click', () => simulation.setAllExtensions(1))
  listen(maxCircleButton, 'click', () => setMaxCircle(!showMaxCircle))
  listen(internalsButton, 'click', () => setInternals(!showInternals))
  listen(labelsButton, 'click', () => setLabels(!showLabels))
  listen(rpmSlider, 'input', () => simulation.setCycleRpm(Number.parseFloat(rpmSlider.value)))
  listen(wheelRpmSlider, 'input', () => simulation.setWheelRpm(Number.parseFloat(wheelRpmSlider.value)))
  listen(rackTravelSlider, 'input', () => simulation.setRackTravel(Number.parseFloat(rackTravelSlider.value)))
  listen(actuatorCountInput, 'change', () => simulation.setActuatorCount(Number.parseFloat(actuatorCountInput.value)))
  listen(driveAngleApplyButton, 'click', applyDriveAngle)
  listen(driveAngleInput, 'keydown', (event) => {
    if ((event as KeyboardEvent).key === 'Enter') {
      event.preventDefault()
      applyDriveAngle()
    }
  })
  listen(actuatorBank, 'input', (event) => {
    const target = event.target
    if (!(target instanceof HTMLInputElement)) {
      return
    }
    const index = Number.parseInt(target.dataset.actuatorIndex ?? '', 10)
    if (!Number.isInteger(index)) {
      return
    }
    selectedControl = index
    renderer.setSelectedActuator(index)
    simulation.setActuatorExtension(index, Number.parseFloat(target.value) / 100)
  })
  listen(actuatorBank, 'focusin', (event) => {
    const target = event.target
    if (!(target instanceof HTMLInputElement)) {
      return
    }
    const index = Number.parseInt(target.dataset.actuatorIndex ?? '', 10)
    if (Number.isInteger(index)) {
      selectedControl = index
      renderer.setSelectedActuator(index)
      simulation.renderNow()
    }
  })
  listen(window, 'resize', () => simulation.renderNow())

  setMode('idle')
  simulation.renderNow()

  return {
    destroy: () => {
      cancelDemoSequence?.()
      if (activeRecording?.recorder.state === 'recording') {
        activeRecording.recorder.stop()
      }
      simulation.stop()
      for (const removeListener of cleanup) {
        removeListener()
      }
      root.innerHTML = ''
    },
  }
}

function startDemoSequence(
  simulation: RackPinionSimulationLoop,
  setMaxCircle: (enabled: boolean) => void,
  setInternals: (enabled: boolean) => void,
  setStatus: (status: string) => void,
  onComplete: () => void,
): () => void {
  const timers: number[] = []
  const schedule = (index: number, action: () => void): void => {
    timers.push(window.setTimeout(action, index * DEMO_STEP_DELAY_MS))
  }

  schedule(0, () => {
    setStatus('1 / 6 · synchronized exterior climb')
    simulation.setSyncRightExtension(true)
    simulation.start()
  })
  schedule(1, () => {
    setStatus('2 / 6 · synchronized rack cutaway')
    setInternals(true)
  })
  schedule(2, () => {
    setStatus('3 / 6 · independent hook positioning')
    simulation.stop()
    simulation.setAllExtensions(0)
    simulation.setActuatorExtension(0, 1)
    simulation.setActuatorExtension(1, 0.65)
    simulation.setActuatorExtension(2, 0.3)
  })
  schedule(3, () => {
    setStatus('4 / 6 · full deployment envelope')
    simulation.setAllExtensions(1)
    setMaxCircle(true)
  })
  schedule(4, () => {
    setStatus('5 / 6 · free-running automatic sequence')
    setMaxCircle(false)
    simulation.setAutoSequence(true)
    simulation.start()
  })
  schedule(5, () => {
    setStatus('6 / 6 · synchronized production view')
    simulation.setSyncRightExtension(true)
    setInternals(false)
  })
  schedule(6, () => {
    simulation.stop()
    onComplete()
  })

  return () => {
    for (const timer of timers) {
      window.clearTimeout(timer)
    }
  }
}

function query<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) {
    throw new Error(`Missing rack-and-pinion UI element: ${selector}`)
  }
  return element
}

function supportsCanvasRecording(canvas: HTMLCanvasElement): boolean {
  return typeof canvas.captureStream === 'function' && typeof window.MediaRecorder !== 'undefined'
}

function pickSupportedRecordingMimeType(): string | null {
  if (typeof window.MediaRecorder === 'undefined') {
    return null
  }
  const candidates = [
    'video/mp4;codecs=avc1.42E01E',
    'video/mp4',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ]
  return candidates.find((candidate) => window.MediaRecorder.isTypeSupported(candidate)) ?? null
}

function buildRecordingFileName(mimeType: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  return `independent-rack-pinion-demo-${stamp}.${mimeType.includes('mp4') ? 'mp4' : 'webm'}`
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const appRoot = document.querySelector<HTMLElement>('#rack-app')
if (appRoot) {
  mountRackPinionApp(appRoot)
}
