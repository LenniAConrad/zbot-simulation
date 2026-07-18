import { strToU8, zipSync } from 'fflate'
import {
  createCircleProfile,
  createRoundedRectangleProfile,
  ensureCounterClockwise,
  getLocalHookProfile,
  getLocalPistonBodyProfile,
  rotateProfile,
  scaleProfile,
  translateProfile,
} from '../geometry/partProfiles'
import { samplePistonTravelProfile } from '../geometry/travelProfile'
import { normalizeEngineConfig, normalizeTheta, type EngineConfig, type Vector2 } from '../simulation/engineModel'
import { DEFAULT_PRINT_EXPORT_CONFIG, normalizePrintExportConfig } from './config'
import { extrudePolygon } from './mesh'
import { meshToBinaryStl } from './stl'
import type { PrintBundleBuildInput, PrintBundleManifest, PrintExportConfig, PrintablePart } from './types'

const SLOT_SAMPLES = 720
const FRAME_POST_COUNT = 4
const MAX_PRINTABLE_PISTONS = 12

interface GeometryContext {
  engineConfig: EngineConfig
  printConfig: PrintExportConfig
  hooksEnabled: boolean
  scaleMmPerUnit: number
  sampledTravel: ReturnType<typeof samplePistonTravelProfile>
  outerRadiusMm: number
  coverOuterRadiusMm: number
  sliderLengthMm: number
  sliderWidthMm: number
  sliderThicknessMm: number
  hookLengthMm: number
  hookWidthMm: number
  rodThicknessMm: number
  hubThicknessMm: number
  sideCoverThicknessMm: number
  washerThicknessMm: number
  pinRadiusMm: number
  pinHoleRadiusMm: number
  framePostRadiusMm: number
  framePostHoleRadiusMm: number
  framePostDistanceMm: number
  framePostLengthMm: number
  axlePinLengthMm: number
  crankPinLengthMm: number
  jointPinLengthMm: number
  slotWidthRearMm: number
  slotWidthFrontMm: number
  axleHoleRadiusMm: number
  internalGapMm: number
  capThicknessMm: number
  capOuterRadiusMm: number
  capHoleRadiusMm: number
  framePostAngles: number[]
}

export interface PrintBundleResult {
  zipData: Uint8Array
  manifest: PrintBundleManifest
  parts: PrintablePart[]
}

export function createPrintExportBundle(input: PrintBundleBuildInput): PrintBundleResult {
  const engineConfig = normalizeEngineConfig(input.engineConfig)
  if (engineConfig.pistonCount > MAX_PRINTABLE_PISTONS) {
    throw new Error(`3D print export supports up to ${MAX_PRINTABLE_PISTONS} pistons for an assembleable crank stack.`)
  }

  const printConfig = normalizePrintExportConfig(input.printConfig)
  const sampledTravel = samplePistonTravelProfile(engineConfig, {
    sampleCount: SLOT_SAMPLES,
    includeHooks: input.hooksEnabled,
  })
  const scaleMmPerUnit = printConfig.outerDiameterMm / (sampledTravel.outerEnvelopeRadius * 2)
  const sliderProfile = scaleProfile(getLocalPistonBodyProfile(), scaleMmPerUnit)
  const hookProfile = scaleProfile(getLocalHookProfile(), scaleMmPerUnit)
  const sliderLengthMm = getProfileWidthAlongX(sliderProfile)
  const sliderWidthMm = getProfileWidthAlongY(sliderProfile)
  const hookLengthMm = getProfileWidthAlongX(hookProfile)
  const hookWidthMm = getProfileWidthAlongY(hookProfile)
  const sliderThicknessMm = printConfig.movingPartThicknessMm
  const rodThicknessMm = Math.max(1.6, printConfig.movingPartThicknessMm * 0.55)
  const hubThicknessMm = Math.max(2.4, printConfig.movingPartThicknessMm * 0.8)
  const sideCoverThicknessMm = Math.max(1.2, printConfig.movingPartThicknessMm * 0.5)
  const washerThicknessMm = Math.max(0.6, rodThicknessMm * 0.35)
  const capThicknessMm = Math.max(1.6, rodThicknessMm)
  const pinRadiusMm = printConfig.pinDiameterMm / 2
  const pinHoleRadiusMm = (printConfig.pinDiameterMm + printConfig.pinClearanceMm) / 2
  const axleHoleRadiusMm = pinHoleRadiusMm
  const outerRadiusMm = printConfig.outerDiameterMm / 2
  const coverOuterRadiusMm = outerRadiusMm + 1.2
  const slotWidthRearMm = sliderWidthMm + printConfig.guideClearanceMm * 2
  const slotWidthFrontMm = input.hooksEnabled
    ? hookWidthMm + printConfig.guideClearanceMm * 2
    : slotWidthRearMm
  const framePostRadiusMm = Math.max(pinRadiusMm + 2.5, printConfig.pinDiameterMm * 1.2)
  const framePostHoleRadiusMm = framePostRadiusMm + printConfig.pinClearanceMm * 0.5
  const framePostDistanceMm = outerRadiusMm * 0.78
  const crankStackMm =
    hubThicknessMm +
    engineConfig.pistonCount * rodThicknessMm +
    (engineConfig.pistonCount + 1) * washerThicknessMm
  const internalGapMm = Math.max(sliderThicknessMm + 0.8, crankStackMm + 0.8)
  const framePostLengthMm = internalGapMm + printConfig.guidePlateThicknessMm * 2
  const axlePinLengthMm =
    internalGapMm + printConfig.guidePlateThicknessMm * 2 + sideCoverThicknessMm * 2 + capThicknessMm * 2
  const crankPinLengthMm = crankStackMm + capThicknessMm * 2
  const jointPinLengthMm = sliderThicknessMm + rodThicknessMm + washerThicknessMm * 2 + capThicknessMm * 2
  const capOuterRadiusMm = pinRadiusMm + Math.max(1.6, rodThicknessMm * 0.9)
  const capHoleRadiusMm = Math.max(0.4, pinRadiusMm - printConfig.pinClearanceMm / 3)
  const angleStep = (Math.PI * 2) / engineConfig.pistonCount
  const framePostAngles = Array.from({ length: FRAME_POST_COUNT }, (_, index) => index * (Math.PI / 2) + angleStep / 2)

  const context: GeometryContext = {
    engineConfig,
    printConfig,
    hooksEnabled: input.hooksEnabled,
    scaleMmPerUnit,
    sampledTravel,
    outerRadiusMm,
    coverOuterRadiusMm,
    sliderLengthMm,
    sliderWidthMm,
    sliderThicknessMm,
    hookLengthMm,
    hookWidthMm,
    rodThicknessMm,
    hubThicknessMm,
    sideCoverThicknessMm,
    washerThicknessMm,
    pinRadiusMm,
    pinHoleRadiusMm,
    framePostRadiusMm,
    framePostHoleRadiusMm,
    framePostDistanceMm,
    framePostLengthMm,
    axlePinLengthMm,
    crankPinLengthMm,
    jointPinLengthMm,
    slotWidthRearMm,
    slotWidthFrontMm,
    axleHoleRadiusMm,
    internalGapMm,
    capThicknessMm,
    capOuterRadiusMm,
    capHoleRadiusMm,
    framePostAngles,
  }

  const parts = createPrintableParts(context)
  const manifest = createManifest(input, printConfig, parts)
  const archiveEntries: Record<string, Uint8Array> = {
    'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    'README.md': strToU8(createPrintBundleReadme(manifest)),
    'BOM.csv': strToU8(createPrintBundleBom(manifest)),
    'production-parameters.scad': strToU8(createPrintParameterScad(context)),
    'part-inspection-layout.scad': strToU8(createPrintInspectionScad(parts)),
  }

  for (const part of parts) {
    archiveEntries[part.fileName] = meshToBinaryStl(part.mesh, part.fileName.replace(/\.stl$/u, ''))
  }

  return {
    zipData: zipSync(archiveEntries, { level: 0 }),
    manifest,
    parts,
  }
}

export function buildPrintBundleFileName(date = new Date()): string {
  return `zbot-radial-production-cad-${date.toISOString().replace(/[:.]/g, '-')}.zip`
}

export const buildRadialCadBundleFileName = buildPrintBundleFileName

function createPrintableParts(context: GeometryContext): PrintablePart[] {
  const parts: PrintablePart[] = [
    createFrontSideCoverPart(context),
    createRearSideCoverPart(context),
    createGuidePlatePart('guide-front.stl', 'Front guide plate with slider windows and frame-post bores.', true, context),
    createGuidePlatePart('guide-rear.stl', 'Rear guide plate with slider windows and frame-post bores.', false, context),
    createFramePostPart(context),
    createHubCrankPart(context),
    createRodPart('master-rod.stl', 'Primary crank-to-slider link.', 1, context.engineConfig.masterRodLength, context),
    createRodPart(
      'articulating-rod.stl',
      'Secondary crank-to-slider link repeated around the hub.',
      Math.max(0, context.engineConfig.pistonCount - 1),
      context.engineConfig.articulatingRodLength,
      context,
    ),
    createSliderPart(context),
    createAxlePinPart(context),
    createCrankPinPart(context),
    createJointPinPart(context),
    createRetainerCapPart(context),
    createThrustWasherPart(context),
  ]

  if (context.hooksEnabled) {
    parts.splice(9, 0, createHookPart(context))
  }

  return parts
}

function createFrontSideCoverPart(context: GeometryContext): PrintablePart {
  const outer = createCircleProfile(context.coverOuterRadiusMm, 120)
  const holes = [createCircleProfile(context.axleHoleRadiusMm + context.printConfig.pinClearanceMm, 40)]
  return {
    fileName: 'side-cover-front.stl',
    quantity: 1,
    description: 'Glue-on outer skin for the front face of the wheel body.',
    mesh: extrudePolygon(outer, context.sideCoverThicknessMm, holes),
  }
}

function createRearSideCoverPart(context: GeometryContext): PrintablePart {
  const outer = createCircleProfile(context.coverOuterRadiusMm, 120)
  const holes = [createCircleProfile(context.axleHoleRadiusMm + context.printConfig.pinClearanceMm, 40)]
  return {
    fileName: 'side-cover-rear.stl',
    quantity: 1,
    description: 'Glue-on outer skin for the rear face of the wheel body.',
    mesh: extrudePolygon(outer, context.sideCoverThicknessMm, holes),
  }
}

function createGuidePlatePart(
  fileName: string,
  description: string,
  frontSide: boolean,
  context: GeometryContext,
): PrintablePart {
  const outer = createCircleProfile(context.outerRadiusMm, 120)
  const holes: Vector2[][] = [createCircleProfile(context.axleHoleRadiusMm + context.printConfig.pinClearanceMm, 40)]
  const slotHalfLengthMm = (frontSide && context.hooksEnabled ? context.hookLengthMm : context.sliderLengthMm) / 2
  const slotWidthMm = frontSide ? context.slotWidthFrontMm : context.slotWidthRearMm

  for (let index = 0; index < context.engineConfig.pistonCount; index += 1) {
    const angle = (index / context.engineConfig.pistonCount) * Math.PI * 2 - Math.PI / 2
    const minSlideMm =
      context.sampledTravel.minByPiston[index] * context.scaleMmPerUnit - slotHalfLengthMm - context.printConfig.guideClearanceMm
    const maxSlideMm =
      context.sampledTravel.maxByPiston[index] * context.scaleMmPerUnit + slotHalfLengthMm + context.printConfig.guideClearanceMm
    const slotLengthMm = Math.max(slotWidthMm, maxSlideMm - minSlideMm)
    const slotCenterRadiusMm = (minSlideMm + maxSlideMm) / 2
    const slot = translateProfile(
      rotateProfile(createRoundedRectangleProfile(slotLengthMm, slotWidthMm, slotWidthMm / 2, 10), angle),
      {
        x: slotCenterRadiusMm * Math.cos(angle),
        y: slotCenterRadiusMm * Math.sin(angle),
      },
    )
    holes.push(slot)
  }

  for (const angle of context.framePostAngles) {
    holes.push(
      translateProfile(createCircleProfile(context.framePostHoleRadiusMm, 28), {
        x: context.framePostDistanceMm * Math.cos(angle),
        y: context.framePostDistanceMm * Math.sin(angle),
      }),
    )
  }

  return {
    fileName,
    quantity: 1,
    description,
    mesh: extrudePolygon(outer, context.printConfig.guidePlateThicknessMm, holes),
  }
}

function createFramePostPart(context: GeometryContext): PrintablePart {
  return {
    fileName: 'frame-post.stl',
    quantity: FRAME_POST_COUNT,
    description: 'Rigid spacer post glued through the guide plates to set the wheel body thickness.',
    mesh: extrudePolygon(createCircleProfile(context.framePostRadiusMm, 32), context.framePostLengthMm),
  }
}

function createHubCrankPart(context: GeometryContext): PrintablePart {
  const crankOffsetMm = context.engineConfig.crankRadius * context.scaleMmPerUnit
  const centerRadiusMm = Math.max(context.axleHoleRadiusMm + 3, context.outerRadiusMm * 0.1)
  const crankRadiusMm = Math.max(context.pinHoleRadiusMm + 2.4, centerRadiusMm * 0.72)
  const outer = createHullFromCircles([
    { center: { x: 0, y: 0 }, radius: centerRadiusMm },
    { center: { x: crankOffsetMm, y: 0 }, radius: crankRadiusMm },
  ])
  const holes = [
    createCircleProfile(context.axleHoleRadiusMm, 40),
    translateProfile(createCircleProfile(context.pinHoleRadiusMm, 32), { x: crankOffsetMm, y: 0 }),
  ]

  return {
    fileName: 'hub-crank.stl',
    quantity: 1,
    description: 'Central rotating hub with axle bore and crank-pin bore.',
    mesh: extrudePolygon(outer, context.hubThicknessMm, holes),
  }
}

function createRodPart(
  fileName: string,
  description: string,
  quantity: number,
  rodLengthUnits: number,
  context: GeometryContext,
): PrintablePart {
  const holeDistanceMm = rodLengthUnits * context.scaleMmPerUnit
  const outerRadiusMm = context.pinHoleRadiusMm + 2.1
  const outer = createHullFromCircles([
    { center: { x: 0, y: 0 }, radius: outerRadiusMm },
    { center: { x: holeDistanceMm, y: 0 }, radius: outerRadiusMm },
  ])
  const holes = [
    createCircleProfile(context.pinHoleRadiusMm, 32),
    translateProfile(createCircleProfile(context.pinHoleRadiusMm, 32), { x: holeDistanceMm, y: 0 }),
  ]

  return {
    fileName,
    quantity,
    description,
    mesh: extrudePolygon(outer, context.rodThicknessMm, holes),
  }
}

function createSliderPart(context: GeometryContext): PrintablePart {
  const outer = createRoundedRectangleProfile(
    context.sliderLengthMm,
    context.sliderWidthMm,
    Math.min(context.sliderWidthMm / 3, context.sliderLengthMm / 6),
    10,
  )

  return {
    fileName: 'piston-slider.stl',
    quantity: context.engineConfig.pistonCount,
    description: 'Radial slider block that rides between the guide plates.',
    mesh: extrudePolygon(outer, context.sliderThicknessMm, [createCircleProfile(context.pinHoleRadiusMm, 32)]),
  }
}

function createHookPart(context: GeometryContext): PrintablePart {
  const rawProfile = scaleProfile(getLocalHookProfile(), context.scaleMmPerUnit)
  const minX = Math.min(...rawProfile.map((point) => point.x))
  const centeredProfile = translateProfile(rawProfile, { x: -minX + 1.2, y: 0 })

  return {
    fileName: 'hook.stl',
    quantity: context.engineConfig.pistonCount,
    description: 'Optional front-side accessory hook template to glue after core assembly validation.',
    mesh: extrudePolygon(ensureCounterClockwise(centeredProfile), context.sliderThicknessMm),
  }
}

function createAxlePinPart(context: GeometryContext): PrintablePart {
  return {
    fileName: 'axle-pin.stl',
    quantity: 1,
    description: 'Center axle pin that the hub-crank rotates around.',
    mesh: extrudePolygon(createCircleProfile(context.pinRadiusMm, 32), context.axlePinLengthMm),
  }
}

function createCrankPinPart(context: GeometryContext): PrintablePart {
  return {
    fileName: 'crank-pin.stl',
    quantity: 1,
    description: 'Long crank pin sized for the hub plus full rod stack.',
    mesh: extrudePolygon(createCircleProfile(context.pinRadiusMm, 32), context.crankPinLengthMm),
  }
}

function createJointPinPart(context: GeometryContext): PrintablePart {
  return {
    fileName: 'joint-pin.stl',
    quantity: context.engineConfig.pistonCount,
    description: 'Link pin connecting each rod to its slider.',
    mesh: extrudePolygon(createCircleProfile(context.pinRadiusMm, 32), context.jointPinLengthMm),
  }
}

function createRetainerCapPart(context: GeometryContext): PrintablePart {
  return {
    fileName: 'retainer-cap.stl',
    quantity: (context.engineConfig.pistonCount + 2) * 2,
    description: 'Press-fit retaining cap for axle, crank, and slider joint pins.',
    mesh: extrudePolygon(
      createCircleProfile(context.capOuterRadiusMm, 32),
      context.capThicknessMm,
      [createCircleProfile(context.capHoleRadiusMm, 24)],
    ),
  }
}

function createThrustWasherPart(context: GeometryContext): PrintablePart {
  return {
    fileName: 'thrust-washer.stl',
    quantity: context.engineConfig.pistonCount * 3 + 3,
    description: 'Low-profile washer used to separate moving layers on axle, crank, and slider joints.',
    mesh: extrudePolygon(
      createCircleProfile(context.pinRadiusMm + 1.5, 32),
      context.washerThicknessMm,
      [createCircleProfile(context.pinHoleRadiusMm, 24)],
    ),
  }
}

function createManifest(
  input: PrintBundleBuildInput,
  printConfig: PrintExportConfig,
  parts: PrintablePart[],
): PrintBundleManifest {
  const assembly = [
    `Print the guide plates, covers, and moving parts flat. Use exactly ${FRAME_POST_COUNT} frame posts to set the body thickness.`,
    'Glue the frame posts into the rear guide plate first, keeping the post ends flush with the outer rear face.',
    'Install the hub-crank on the axle pin with thrust washers so the hub is centered inside the body cavity and spins freely.',
    'Build the crank stack on the crank pin using one washer between each adjacent moving layer before fitting the retainer caps.',
    'Pin each rod to one slider with a joint pin and two thrust washers, then place the sliders into the guide slots before closing the front plate.',
    'Glue the front guide plate onto the frame posts only after the full mechanism cycles freely by hand.',
    'Glue the front and rear side covers onto the outer faces last to seal the body and trap the frame-post ends.',
  ]

  if (input.hooksEnabled) {
    assembly.push('Hooks are exported as optional accessory pieces; glue them on only after verifying the enclosed core mechanism.')
  }

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    exportSettings: printConfig,
    engineConfig: normalizeEngineConfig(input.engineConfig),
    recordedState: {
      crankAngleDeg: (normalizeTheta(input.state.theta) * 180) / Math.PI,
      rpm: input.engineConfig.rpm,
      bodyRotationSpeedDeg: input.state.bodyRotationSpeedDeg,
      bodyRotationAngleDeg: (normalizeTheta(input.state.bodyRotationAngle) * 180) / Math.PI,
      syncRightExtended: input.state.syncRightExtended,
      hooksEnabled: input.hooksEnabled,
    },
    parts: parts.map((part) => ({
      fileName: part.fileName,
      quantity: part.quantity,
      description: part.description,
    })),
    assembly,
  }
}

function getProfileWidthAlongX(profile: Vector2[]): number {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY

  for (const point of profile) {
    min = Math.min(min, point.x)
    max = Math.max(max, point.x)
  }

  return max - min
}

function getProfileWidthAlongY(profile: Vector2[]): number {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY

  for (const point of profile) {
    min = Math.min(min, point.y)
    max = Math.max(max, point.y)
  }

  return max - min
}

function createHullFromCircles(circles: Array<{ center: Vector2; radius: number }>): Vector2[] {
  const points: Vector2[] = []

  for (const circle of circles) {
    const sampled = createCircleProfile(circle.radius, 48)
    for (const point of sampled) {
      points.push({
        x: point.x + circle.center.x,
        y: point.y + circle.center.y,
      })
    }
  }

  return monotonicHull(points)
}

function monotonicHull(points: Vector2[]): Vector2[] {
  const sorted = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x))
  if (sorted.length <= 1) {
    return sorted
  }

  const lower: Vector2[] = []
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
      lower.pop()
    }
    lower.push(point)
  }

  const upper: Vector2[] = []
  for (let index = sorted.length - 1; index >= 0; index -= 1) {
    const point = sorted[index]
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
      upper.pop()
    }
    upper.push(point)
  }

  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

function cross(a: Vector2, b: Vector2, c: Vector2): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

function createPrintBundleReadme(manifest: PrintBundleManifest): string {
  return `# ZBOT radial-engine production CAD candidate

Generated: ${manifest.generatedAt}
Units: millimeters
Status: FABRICATION CANDIDATE — engineering release and process-specific validation required

## Package contents

- STL solids for every manufactured part type
- \`production-parameters.scad\` with editable mechanism and manufacturing dimensions
- \`part-inspection-layout.scad\` importing all STL solids for CAD inspection
- \`BOM.csv\` with manufactured-part quantities and unresolved purchased hardware
- \`manifest.json\` with the recorded simulation state, configuration, and assembly sequence

The generated solids preserve the radial crank, fixed rod lengths, sampled full-stroke guide windows, pin clearances, crank stack, hook profile, and wheel envelope. They are not a signed engineering release. Validate loads, motor torque, bearings, fatigue, materials, fits, GD&T, sealing, guarding, and the intended manufacturing process before production.
`
}

function createPrintBundleBom(manifest: PrintBundleManifest): string {
  const rows = ['category,item,quantity,specification']
  for (const part of manifest.parts) {
    rows.push(csvRow(['manufactured', part.fileName, String(part.quantity), part.description]))
  }
  rows.push(
    csvRow([
      'purchased',
      'sealed axle bearing',
      '2',
      'Select bore, width, load rating, fit, sealing, and lubrication after shaft and duty-cycle analysis',
    ]),
    csvRow([
      'purchased',
      'drive motor / gearbox / encoder',
      '1',
      'Torque, braking, overspeed, ingress protection, and thermal rating are not yet released',
    ]),
  )
  return `${rows.join('\n')}\n`
}

function createPrintParameterScad(context: GeometryContext): string {
  return `// ZBOT radial-engine production parameters — units: millimeters
// Generated geometry remains a fabrication candidate pending engineering release.
piston_count = ${context.engineConfig.pistonCount};
outer_diameter = ${formatNumber(context.printConfig.outerDiameterMm)};
guide_plate_thickness = ${formatNumber(context.printConfig.guidePlateThicknessMm)};
moving_part_thickness = ${formatNumber(context.printConfig.movingPartThicknessMm)};
pin_diameter = ${formatNumber(context.printConfig.pinDiameterMm)};
pin_clearance = ${formatNumber(context.printConfig.pinClearanceMm)};
guide_clearance = ${formatNumber(context.printConfig.guideClearanceMm)};
crank_radius_model_units = ${formatNumber(context.engineConfig.crankRadius)};
master_rod_length_model_units = ${formatNumber(context.engineConfig.masterRodLength)};
articulating_rod_length_model_units = ${formatNumber(context.engineConfig.articulatingRodLength)};
model_scale_mm_per_unit = ${formatNumber(context.scaleMmPerUnit)};
internal_gap = ${formatNumber(context.internalGapMm)};
axle_pin_length = ${formatNumber(context.axlePinLengthMm)};
crank_pin_length = ${formatNumber(context.crankPinLengthMm)};
joint_pin_length = ${formatNumber(context.jointPinLengthMm)};
`
}

function createPrintInspectionScad(parts: PrintablePart[]): string {
  const imports = parts.map((part, index) => {
    const column = index % 4
    const row = Math.floor(index / 4)
    return `translate([${column * 130}, ${row * 130}, 0]) import("${part.fileName}", convexity=10);`
  })
  return `// STL inspection layout — units: millimeters
$fn = 96;
${imports.join('\n')}
`
}

function formatNumber(value: number): string {
  return Number(value.toFixed(6)).toString()
}

function csvRow(values: string[]): string {
  return values.map((value) => `"${value.replace(/"/gu, '""')}"`).join(',')
}

export { DEFAULT_PRINT_EXPORT_CONFIG }
