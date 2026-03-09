import type { EngineSnapshot } from '../simulation/engineModel'
import type { SimulationState } from '../simulation/loop'

export interface ReadoutBindings {
  update: (snapshot: EngineSnapshot, state: SimulationState, rpm: number) => void
}

export function bindReadout(root: ParentNode): ReadoutBindings {
  const rpmTargetValue = queryElement<HTMLElement>(root, '#readout-rpm')
  const omegaValue = queryElement<HTMLElement>(root, '#readout-omega')
  const angleValue = queryElement<HTMLElement>(root, '#readout-angle')
  const bodyRotationSpeedValue = queryElement<HTMLElement>(root, '#readout-body-rotation-speed')
  const bodyRotationAngleValue = queryElement<HTMLElement>(root, '#readout-body-rotation-angle')
  const syncModeValue = queryElement<HTMLElement>(root, '#readout-sync-mode')
  const frameValue = queryElement<HTMLElement>(root, '#readout-frame')
  const fpsValue = queryElement<HTMLElement>(root, '#readout-fps')
  const warningsValue = queryElement<HTMLElement>(root, '#readout-warnings')

  return {
    update: (snapshot, state, rpm) => {
      rpmTargetValue.textContent = `${rpm.toFixed(0)} RPM`
      omegaValue.textContent = `${state.omega.toFixed(2)} rad/s`
      angleValue.textContent = `${((state.theta * 180) / Math.PI).toFixed(1)} deg`
      bodyRotationSpeedValue.textContent = `${state.bodyRotationSpeedDeg.toFixed(0)} deg/s`
      bodyRotationAngleValue.textContent = `${((state.bodyRotationAngle * 180) / Math.PI).toFixed(1)} deg`
      syncModeValue.textContent = state.syncRightExtended ? 'ON' : 'OFF'
      frameValue.textContent = `${state.frameMs.toFixed(2)} ms`
      fpsValue.textContent = state.fps.toFixed(1)
      warningsValue.textContent = snapshot.warnings.length > 0 ? snapshot.warnings.join(' | ') : 'none'
    },
  }
}

function queryElement<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector)
  if (!element) {
    throw new Error(`Missing required readout element: ${selector}`)
  }

  return element
}
