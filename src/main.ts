import './style.css'
import {
  buildPrintBundleFileName,
  createPrintExportBundle,
  DEFAULT_PRINT_EXPORT_CONFIG,
  type PrintExportConfig,
} from './export'
import { CanvasRenderer } from './render/canvasRenderer'
import { DEFAULT_ENGINE_CONFIG } from './simulation/engineModel'
import { EngineSimulationLoop } from './simulation/loop'
import { bindControls, type ControlBindings } from './ui/controls'
import { bindReadout } from './ui/readout'

const DEMO_STEP_DELAY_MS = 5000
const DEMO_RECORD_FPS = 60

export function mountApp(root: HTMLElement): { destroy: () => void } {
  root.innerHTML = `
    <div class="engine-app">
      <section class="toolbar" aria-label="Controls and speed readout">
        <div class="version-bar">
          <span>MECHANISM 01 / PRODUCTION RADIAL ENGINE</span>
          <nav class="version-links" aria-label="Mechanism navigation">
            <a class="button-link" href="./">← Back to mechanisms</a>
            <a class="button-link" href="./rack-pinion.html">Rack-and-pinion version →</a>
          </nav>
        </div>
        <div class="controls-group">
          <button id="start-stop-btn" type="button">Start</button>
          <button id="demo-sequence-btn" type="button">Run Demo</button>
          <button id="record-demo-btn" type="button">Record Demo</button>
          <button
            id="export-print-btn"
            class="production-cad-button"
            type="button"
            data-format="STL · SCAD · BOM"
            title="Generate a fabrication-candidate CAD package with STL solids, OpenSCAD parameters, BOM, and validation notes"
          >Generate Production CAD</button>
          <button id="reset-angle-btn" type="button">Reset Angle</button>
          <button id="sync-right-btn" type="button">Sync Right: OFF</button>
          <button id="max-extension-circles-btn" type="button">Max Circles: OFF</button>
          <button id="hooks-btn" type="button">Hooks: ON</button>
          <button id="internals-btn" type="button">Internals: OFF</button>

          <label class="control-field" for="rpm-slider">
            <span>RPM</span>
            <input id="rpm-slider" type="range" min="0" max="300" step="10" />
            <span id="rpm-value" class="mono"></span>
          </label>

          <label class="control-field" for="crank-angle-input">
            <span>Crank Angle</span>
            <input id="crank-angle-input" type="number" step="0.1" />
            <button id="crank-angle-apply-btn" type="button">Set</button>
          </label>

          <label class="control-field" for="engine-rotation-slider">
            <span>Engine Rotation</span>
            <input id="engine-rotation-slider" type="range" min="-300" max="300" step="5" />
            <span id="engine-rotation-value" class="mono"></span>
          </label>

          <label class="control-field" for="piston-count-input">
            <span>Piston Count</span>
            <input id="piston-count-input" type="number" min="1" max="48" step="1" />
          </label>
        </div>

        <details class="print-settings">
          <summary>Production CAD Settings</summary>
          <div class="print-settings-grid">
            <label class="control-field" for="print-outer-diameter-input">
              <span>Outer Diameter (mm)</span>
              <input id="print-outer-diameter-input" type="number" min="40" step="1" />
            </label>

            <label class="control-field" for="print-guide-thickness-input">
              <span>Guide Plate Thickness (mm)</span>
              <input id="print-guide-thickness-input" type="number" min="1" step="0.1" />
            </label>

            <label class="control-field" for="print-moving-thickness-input">
              <span>Moving Part Thickness (mm)</span>
              <input id="print-moving-thickness-input" type="number" min="1" step="0.1" />
            </label>

            <label class="control-field" for="print-pin-diameter-input">
              <span>Pin Diameter (mm)</span>
              <input id="print-pin-diameter-input" type="number" min="1" step="0.1" />
            </label>

            <label class="control-field" for="print-pin-clearance-input">
              <span>Pin Clearance (mm)</span>
              <input id="print-pin-clearance-input" type="number" min="0" step="0.01" />
            </label>

            <label class="control-field" for="print-guide-clearance-input">
              <span>Guide Clearance (mm)</span>
              <input id="print-guide-clearance-input" type="number" min="0" step="0.01" />
            </label>
          </div>
          <p class="cad-safety-note">
            Fabrication candidate only — validate loads, materials, fits, GD&amp;T, guarding, and the selected process before production.
          </p>
        </details>

        <dl class="readout" aria-live="polite">
          <div><dt>Target Speed</dt><dd id="readout-rpm"></dd></div>
          <div><dt>Angular Velocity</dt><dd id="readout-omega"></dd></div>
          <div><dt>Crank Angle</dt><dd id="readout-angle"></dd></div>
          <div><dt>Engine Rot Speed</dt><dd id="readout-body-rotation-speed"></dd></div>
          <div><dt>Engine Rot Angle</dt><dd id="readout-body-rotation-angle"></dd></div>
          <div><dt>Sync Mode</dt><dd id="readout-sync-mode"></dd></div>
          <div><dt>Output Support</dt><dd>dual sealed bearings</dd></div>
          <div><dt>Piston Guidance</dt><dd>dual blocks / hard stops</dd></div>
          <div><dt>Home Sensing</dt><dd>one sensor per piston</dd></div>
          <div><dt>Frame Time</dt><dd id="readout-frame"></dd></div>
          <div><dt>FPS</dt><dd id="readout-fps"></dd></div>
          <div class="warnings-row"><dt>Warnings</dt><dd id="readout-warnings"></dd></div>
        </dl>
      </section>

      <section class="canvas-shell" aria-label="Production-style radial crank hook simulation">
        <canvas id="engine-canvas"></canvas>
      </section>
    </div>
  `

  const canvas = root.querySelector<HTMLCanvasElement>('#engine-canvas')
  if (!canvas) {
    throw new Error('Missing canvas element.')
  }
  const demoButton = root.querySelector<HTMLButtonElement>('#demo-sequence-btn')
  if (!demoButton) {
    throw new Error('Missing demo sequence button.')
  }
  const recordDemoButton = root.querySelector<HTMLButtonElement>('#record-demo-btn')
  if (!recordDemoButton) {
    throw new Error('Missing record demo button.')
  }

  const renderer = new CanvasRenderer(canvas)
  const readout = bindReadout(root)
  let showMaxExtensionCircles = false
  let showHooks = true
  let showInternals = false
  const exportBusy = false

  let controls: ControlBindings | null = null

  const simulation = new EngineSimulationLoop(DEFAULT_ENGINE_CONFIG, (snapshot, state, config) => {
    renderer.render(snapshot, state)
    readout.update(snapshot, state, config.rpm)
    controls?.updateRunning(state.running)
    controls?.updateRpm(config.rpm)
    controls?.updateCrankAngle((state.theta * 180) / Math.PI)
    controls?.updateBodyRotationSpeed(state.bodyRotationSpeedDeg)
    controls?.updateSyncRightExtended(state.syncRightExtended)
    controls?.updateShowMaxExtensionCircles(showMaxExtensionCircles)
    controls?.updateShowHooks(showHooks)
    controls?.updateShowInternals(showInternals)
  })

  controls = bindControls(
    root,
    {
      onToggleRunning: () => simulation.toggleRunning(),
      onResetAngle: () => simulation.resetAngle(),
      onRpmChange: (rpm) => simulation.setRpm(rpm),
      onSetCrankAngle: (angleDeg) => simulation.setCrankAngleDegrees(angleDeg),
      onPistonCountChange: (pistonCount) => simulation.setPistonCount(pistonCount),
      onBodyRotationSpeedChange: (speedDeg) => simulation.setBodyRotationSpeed(speedDeg),
      onToggleSyncRightExtension: () => simulation.toggleSyncRightExtension(),
      onToggleMaxExtensionCircles: () => {
        showMaxExtensionCircles = !showMaxExtensionCircles
        renderer.setShowMaxExtensionCircles(showMaxExtensionCircles)
        simulation.renderNow()
      },
      onToggleHooks: () => {
        showHooks = !showHooks
        renderer.setShowHooks(showHooks)
        simulation.renderNow()
      },
      onToggleInternals: () => {
        showInternals = !showInternals
        renderer.setShowInternals(showInternals)
        simulation.renderNow()
      },
      onExportPrint: async (printConfig) => {
        await exportPrintBundle(simulation, printConfig, showHooks, controls)
      },
    },
    {
      rpm: DEFAULT_ENGINE_CONFIG.rpm,
      crankAngleDeg: 0,
      pistonCount: DEFAULT_ENGINE_CONFIG.pistonCount,
      bodyRotationSpeedDeg: 0,
      syncRightExtended: false,
      showMaxExtensionCircles: false,
      showHooks: true,
      showInternals: false,
      running: false,
      exportBusy,
      printExportConfig: DEFAULT_PRINT_EXPORT_CONFIG,
    },
  )

  const setMaxCircles = (enabled: boolean): void => {
    showMaxExtensionCircles = enabled
    renderer.setShowMaxExtensionCircles(enabled)
    simulation.renderNow()
  }

  const setHooks = (enabled: boolean): void => {
    showHooks = enabled
    renderer.setShowHooks(enabled)
    simulation.renderNow()
  }

  const setInternals = (enabled: boolean): void => {
    showInternals = enabled
    renderer.setShowInternals(enabled)
    simulation.renderNow()
  }

  let cancelDemoSequence: (() => void) | null = null
  let mode: 'idle' | 'demo' | 'recording' = 'idle'
  let activeRecording: { recorder: MediaRecorder; stream: MediaStream; chunks: BlobPart[] } | null = null
  const recordingSupported = supportsCanvasRecording(canvas)

  const setMode = (nextMode: 'idle' | 'demo' | 'recording'): void => {
    mode = nextMode
    const busy = nextMode !== 'idle'
    demoButton.disabled = busy
    recordDemoButton.disabled = busy || !recordingSupported
    demoButton.textContent = nextMode === 'demo' ? 'Demo Running...' : 'Run Demo'
    recordDemoButton.textContent = nextMode === 'recording' ? 'Recording...' : 'Record Demo'
  }

  const resetDemoState = (): void => {
    cancelDemoSequence?.()
    cancelDemoSequence = null
    simulation.stop()
    simulation.setSyncRightExtension(false)
    simulation.setRpm(DEFAULT_ENGINE_CONFIG.rpm)
    simulation.setPistonCount(DEFAULT_ENGINE_CONFIG.pistonCount)
    simulation.resetAngle()
    setMaxCircles(false)
    setHooks(true)
    setInternals(false)
  }

  const onDemoClick = (): void => {
    resetDemoState()
    setMode('demo')

    cancelDemoSequence = startDemoSequence({
      simulation,
      setMaxCircles,
      setHooks,
      setInternals,
      onComplete: () => {
        setMode('idle')
        cancelDemoSequence = null
      },
    })
  }

  const onRecordDemoClick = (): void => {
    if (!recordingSupported) {
      window.alert('Recording is not supported in this browser.')
      return
    }

    resetDemoState()

    const mimeType = pickSupportedRecordingMimeType()
    const stream = canvas.captureStream(DEMO_RECORD_FPS)
    const chunks: BlobPart[] = []
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)

    activeRecording = {
      recorder,
      stream,
      chunks,
    }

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
      const blob = new Blob(chunks, { type: finalMimeType })
      downloadBlob(blob, buildRecordingFileName(finalMimeType))
      if (mode === 'recording') {
        setMode('idle')
      }
    })

    recorder.start(250)
    setMode('recording')

    cancelDemoSequence = startDemoSequence({
      simulation,
      setMaxCircles,
      setHooks,
      setInternals,
      onComplete: () => {
        cancelDemoSequence = null
        if (recorder.state === 'recording') {
          recorder.stop()
        }
      },
    })
  }

  demoButton.addEventListener('click', onDemoClick)
  recordDemoButton.addEventListener('click', onRecordDemoClick)

  const onResize = (): void => {
    simulation.renderNow()
  }

  window.addEventListener('resize', onResize)
  setMode('idle')
  simulation.renderNow()

  return {
    destroy: () => {
      cancelDemoSequence?.()
      if (activeRecording && activeRecording.recorder.state === 'recording') {
        activeRecording.recorder.stop()
      }
      simulation.stop()
      controls?.destroy()
      controls = null
      demoButton.removeEventListener('click', onDemoClick)
      recordDemoButton.removeEventListener('click', onRecordDemoClick)
      window.removeEventListener('resize', onResize)
      root.innerHTML = ''
    },
  }
}

const appRoot = document.querySelector<HTMLElement>('#app')
if (appRoot) {
  mountApp(appRoot)
}

interface DemoSequenceDeps {
  simulation: EngineSimulationLoop
  setMaxCircles: (enabled: boolean) => void
  setHooks: (enabled: boolean) => void
  setInternals: (enabled: boolean) => void
  onComplete: () => void
}

function startDemoSequence({
  simulation,
  setMaxCircles,
  setHooks,
  setInternals,
  onComplete,
}: DemoSequenceDeps): () => void {
  const timers: number[] = []

  const schedule = (stepIndex: number, action: () => void): void => {
    const timerId = window.setTimeout(action, stepIndex * DEMO_STEP_DELAY_MS)
    timers.push(timerId)
  }

  schedule(0, () => {
    simulation.start()
  })

  schedule(1, () => {
    simulation.setPistonCount(10)
  })

  schedule(2, () => {
    simulation.stop()
    simulation.start()
  })

  schedule(3, () => {
    simulation.setPistonCount(12)
  })

  schedule(4, () => {
    simulation.setRpm(10)
  })

  schedule(5, () => {
    simulation.setSyncRightExtension(true)
  })

  schedule(6, () => {
    setInternals(true)
  })

  schedule(7, () => {
    setHooks(true)
    setMaxCircles(true)
  })

  // Keep hooks visible for one full delay interval before considering demo complete.
  schedule(8, () => {
    onComplete()
  })

  return () => {
    for (const timerId of timers) {
      window.clearTimeout(timerId)
    }
  }
}

function supportsCanvasRecording(canvas: HTMLCanvasElement): boolean {
  return typeof canvas.captureStream === 'function' && typeof window.MediaRecorder !== 'undefined'
}

function pickSupportedRecordingMimeType(): string | null {
  if (typeof window.MediaRecorder === 'undefined') {
    return null
  }

  const candidates = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
  for (const candidate of candidates) {
    if (window.MediaRecorder.isTypeSupported(candidate)) {
      return candidate
    }
  }
  return null
}

function buildRecordingFileName(mimeType: string): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const extension = mimeType.includes('mp4') ? 'mp4' : 'webm'
  return `radial-engine-demo-${stamp}.${extension}`
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function exportPrintBundle(
  simulation: EngineSimulationLoop,
  printConfig: PrintExportConfig,
  showHooks: boolean,
  controls: ControlBindings | null,
): Promise<void> {
  if (!controls) {
    return
  }

  controls.updateExportBusy(true)
  await new Promise<void>((resolve) => {
    window.setTimeout(resolve, 0)
  })

  try {
    const bundle = createPrintExportBundle({
      engineConfig: simulation.getConfig(),
      state: simulation.getState(),
      printConfig,
      hooksEnabled: showHooks,
    })

    const zipBytes = new Uint8Array(bundle.zipData.byteLength)
    zipBytes.set(bundle.zipData)
    downloadBlob(new Blob([zipBytes], { type: 'application/zip' }), buildPrintBundleFileName())
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown export error.'
    window.alert(`Failed to generate production CAD package: ${message}`)
  } finally {
    controls.updateExportBusy(false)
  }
}
