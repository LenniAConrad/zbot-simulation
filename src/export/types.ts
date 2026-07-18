import type { EngineConfig } from '../simulation/engineModel'
import type { SimulationState } from '../simulation/loop'

export interface PrintExportConfig {
  outerDiameterMm: number
  guidePlateThicknessMm: number
  movingPartThicknessMm: number
  pinDiameterMm: number
  pinClearanceMm: number
  guideClearanceMm: number
}

export interface MeshSolid {
  vertices: Array<[number, number, number]>
  faces: Array<[number, number, number]>
}

export interface PrintablePart {
  fileName: string
  quantity: number
  description: string
  mesh: MeshSolid
}

export interface PrintBundleManifestPart {
  fileName: string
  quantity: number
  description: string
}

export interface PrintBundleManifest {
  version: 1
  generatedAt: string
  exportSettings: PrintExportConfig
  engineConfig: EngineConfig
  recordedState: {
    crankAngleDeg: number
    rpm: number
    bodyRotationSpeedDeg: number
    bodyRotationAngleDeg: number
    syncRightExtended: boolean
    hooksEnabled: boolean
  }
  parts: PrintBundleManifestPart[]
  assembly: string[]
}

export interface PrintBundleBuildInput {
  engineConfig: EngineConfig
  state: SimulationState
  printConfig: PrintExportConfig
  hooksEnabled: boolean
}
