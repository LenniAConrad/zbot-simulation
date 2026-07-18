import './style.css'
import { RackPinionRenderer } from './rack-pinion/renderer'
import {
  DEFAULT_RACK_PINION_CONFIG,
  computeAutomaticExtensions,
  computeRackPinionSnapshot,
  getHookControlCount,
  rpmToRadiansPerSecond,
} from './rack-pinion/model'
import type { RackPinionState } from './rack-pinion/loop'
import { CanvasRenderer } from './render/canvasRenderer'
import {
  DEFAULT_ENGINE_CONFIG,
  computeEngineSnapshot,
  rpmToOmega,
} from './simulation/engineModel'
import type { SimulationState } from './simulation/loop'

const RADIAL_PREVIEW_ANGLE = Math.PI / 5
const RACK_PREVIEW_PHASE = Math.PI / 3
const RACK_PREVIEW_WHEEL_ANGLE = Math.PI / 18

export interface SelectorPreviews {
  destroy: () => void
  render: () => void
}

export function mountSelectorPreviews(root: ParentNode): SelectorPreviews {
  const radialCanvas = queryCanvas(root, '#radial-selector-canvas')
  const rackCanvas = queryCanvas(root, '#rack-selector-canvas')

  const radialRenderer = new CanvasRenderer(radialCanvas)
  radialRenderer.setShowHooks(true)
  radialRenderer.setShowInternals(true)
  radialRenderer.setShowBlueprintLabels(false)

  const rackRenderer = new RackPinionRenderer(rackCanvas)
  rackRenderer.setShowInternals(true)
  rackRenderer.setShowLabels(true)
  rackRenderer.setShowBlueprintLabels(false)

  const radialSnapshot = computeEngineSnapshot(DEFAULT_ENGINE_CONFIG, RADIAL_PREVIEW_ANGLE)
  const radialState: SimulationState = {
    running: false,
    theta: RADIAL_PREVIEW_ANGLE,
    omega: rpmToOmega(DEFAULT_ENGINE_CONFIG.rpm),
    bodyRotationAngle: 0,
    bodyRotationOmega: 0,
    bodyRotationSpeedDeg: 0,
    syncRightExtended: false,
    fps: 0,
    frameMs: 0,
    timestamp: 0,
  }

  const rackExtensions = computeAutomaticExtensions(
    getHookControlCount(DEFAULT_RACK_PINION_CONFIG.actuatorCount),
    RACK_PREVIEW_PHASE,
  )
  const rackSnapshot = computeRackPinionSnapshot(
    DEFAULT_RACK_PINION_CONFIG,
    RACK_PREVIEW_PHASE,
    RACK_PREVIEW_WHEEL_ANGLE,
    rackExtensions,
  )
  const rackState: RackPinionState = {
    running: false,
    autoSequence: true,
    syncRightExtended: false,
    phase: RACK_PREVIEW_PHASE,
    wheelAngle: RACK_PREVIEW_WHEEL_ANGLE,
    cycleOmega: rpmToRadiansPerSecond(DEFAULT_RACK_PINION_CONFIG.cycleRpm),
    wheelOmega: rpmToRadiansPerSecond(DEFAULT_RACK_PINION_CONFIG.wheelRpm),
    extensions: rackExtensions,
    fps: 0,
    frameMs: 0,
    timestamp: 0,
  }

  const render = (): void => {
    rackRenderer.render(rackSnapshot, rackState)
    radialRenderer.render(radialSnapshot, radialState)
  }

  let resizeObserver: ResizeObserver | null = null
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(render)
    resizeObserver.observe(rackCanvas)
    resizeObserver.observe(radialCanvas)
  } else {
    window.addEventListener('resize', render)
  }

  render()

  return {
    render,
    destroy: () => {
      resizeObserver?.disconnect()
      window.removeEventListener('resize', render)
    },
  }
}

function queryCanvas(root: ParentNode, selector: string): HTMLCanvasElement {
  const canvas = root.querySelector<HTMLCanvasElement>(selector)
  if (!canvas) {
    throw new Error(`Missing selector preview canvas: ${selector}`)
  }
  return canvas
}

const selectorRoot = document.querySelector('#selector-app')
if (selectorRoot) {
  mountSelectorPreviews(selectorRoot)
}
