import type { PrintExportConfig } from './types'

export const DEFAULT_PRINT_EXPORT_CONFIG: PrintExportConfig = {
  outerDiameterMm: 180,
  guidePlateThicknessMm: 4,
  movingPartThicknessMm: 3,
  pinDiameterMm: 4,
  pinClearanceMm: 0.25,
  guideClearanceMm: 0.35,
}

export function normalizePrintExportConfig(config: Partial<PrintExportConfig>): PrintExportConfig {
  return {
    outerDiameterMm: clampPositive(config.outerDiameterMm, DEFAULT_PRINT_EXPORT_CONFIG.outerDiameterMm, 40),
    guidePlateThicknessMm: clampPositive(
      config.guidePlateThicknessMm,
      DEFAULT_PRINT_EXPORT_CONFIG.guidePlateThicknessMm,
      1,
    ),
    movingPartThicknessMm: clampPositive(
      config.movingPartThicknessMm,
      DEFAULT_PRINT_EXPORT_CONFIG.movingPartThicknessMm,
      1,
    ),
    pinDiameterMm: clampPositive(config.pinDiameterMm, DEFAULT_PRINT_EXPORT_CONFIG.pinDiameterMm, 1),
    pinClearanceMm: clampNonNegative(config.pinClearanceMm, DEFAULT_PRINT_EXPORT_CONFIG.pinClearanceMm),
    guideClearanceMm: clampNonNegative(config.guideClearanceMm, DEFAULT_PRINT_EXPORT_CONFIG.guideClearanceMm),
  }
}

function clampPositive(value: number | undefined, fallback: number, minimum: number): number {
  if (!Number.isFinite(value)) {
    return fallback
  }

  const safeValue = value ?? fallback
  return Math.max(minimum, safeValue)
}

function clampNonNegative(value: number | undefined, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback
  }

  const safeValue = value ?? fallback
  return Math.max(0, safeValue)
}
