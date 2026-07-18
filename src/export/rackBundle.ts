import { strToU8, zipSync } from 'fflate'
import {
  createCircleProfile,
  createRoundedRectangleProfile,
  ensureCounterClockwise,
  getLocalHookProfile,
  rotateProfile,
  translateProfile,
} from '../geometry/partProfiles'
import { createInvoluteGearProfile } from '../rack-pinion/gearProfile'
import {
  computeRackPinionSnapshot,
  normalizeRackPinionConfig,
  type RackPinionConfig,
  type RackPinionSnapshot,
} from '../rack-pinion/model'
import type { RackPinionState } from '../rack-pinion/loop'
import type { Vector2 } from '../simulation/engineModel'
import { extrudePolygon } from './mesh'
import { meshToBinaryStl } from './stl'
import type { PrintablePart } from './types'

const TAU = Math.PI * 2

export interface RackCadExportSettings {
  carrierThicknessMm: number
  movingPartThicknessMm: number
  fitClearanceMm: number
  fastenerDiameterMm: number
}

export interface RackCadBundleInput {
  config: RackPinionConfig
  state: RackPinionState
  exportSettings?: Partial<RackCadExportSettings>
}

export interface RackCadBundleManifest {
  version: 1
  generatedAt: string
  units: 'millimeters'
  designStatus: string
  mechanismConfig: RackPinionConfig
  exportSettings: RackCadExportSettings
  recordedState: {
    phaseDeg: number
    wheelAngleDeg: number
    wheelRpm: number
    controlMode: 'automatic' | 'sync-right' | 'manual'
    extensions: number[]
  }
  parts: Array<{
    fileName: string
    quantity: number
    description: string
  }>
  purchasedHardware: Array<{
    item: string
    quantity: number
    specification: string
  }>
  requiredValidation: string[]
}

export interface RackCadBundleResult {
  zipData: Uint8Array
  manifest: RackCadBundleManifest
  parts: PrintablePart[]
}

export const DEFAULT_RACK_CAD_EXPORT_SETTINGS: RackCadExportSettings = {
  carrierThicknessMm: 5,
  movingPartThicknessMm: 6,
  fitClearanceMm: 0.25,
  fastenerDiameterMm: 4,
}

export function createRackCadExportBundle(input: RackCadBundleInput): RackCadBundleResult {
  const config = normalizeRackPinionConfig(input.config)
  const settings = normalizeRackCadExportSettings(input.exportSettings)
  const snapshot = computeRackPinionSnapshot(
    config,
    input.state.phase,
    input.state.wheelAngle,
    input.state.extensions,
  )

  if (snapshot.hardware.packagingClearance < 0) {
    throw new Error(
      `Actuator packaging overlaps by ${Math.abs(snapshot.hardware.packagingClearance).toFixed(1)} mm. Reduce hook count or rack travel before exporting.`,
    )
  }

  const parts = createRackCadParts(snapshot, settings)
  const manifest = createRackManifest(input.state, snapshot, settings, parts)
  const archiveEntries: Record<string, Uint8Array> = {
    'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
    'README.md': strToU8(createRackReadme(manifest)),
    'BOM.csv': strToU8(createRackBom(manifest)),
    'production-parameters.scad': strToU8(createRackParameterScad(snapshot, settings)),
    'part-inspection-layout.scad': strToU8(createInspectionScad(parts)),
  }

  for (const part of parts) {
    archiveEntries[`stl/${part.fileName}`] = meshToBinaryStl(
      part.mesh,
      part.fileName.replace(/\.stl$/u, ''),
    )
  }

  return {
    zipData: zipSync(archiveEntries, { level: 0 }),
    manifest,
    parts,
  }
}

export function buildRackCadBundleFileName(date = new Date()): string {
  return `zbot-rack-production-cad-${date.toISOString().replace(/[:.]/g, '-')}.zip`
}

export function normalizeRackCadExportSettings(
  input: Partial<RackCadExportSettings> = {},
): RackCadExportSettings {
  return {
    carrierThicknessMm: clamp(input.carrierThicknessMm, 2, 20, DEFAULT_RACK_CAD_EXPORT_SETTINGS.carrierThicknessMm),
    movingPartThicknessMm: clamp(
      input.movingPartThicknessMm,
      2,
      20,
      DEFAULT_RACK_CAD_EXPORT_SETTINGS.movingPartThicknessMm,
    ),
    fitClearanceMm: clamp(input.fitClearanceMm, 0, 2, DEFAULT_RACK_CAD_EXPORT_SETTINGS.fitClearanceMm),
    fastenerDiameterMm: clamp(
      input.fastenerDiameterMm,
      2,
      10,
      DEFAULT_RACK_CAD_EXPORT_SETTINGS.fastenerDiameterMm,
    ),
  }
}

function createRackCadParts(
  snapshot: RackPinionSnapshot,
  settings: RackCadExportSettings,
): PrintablePart[] {
  const count = snapshot.config.actuatorCount
  const linkPinHoleRadius = snapshot.hardware.linkPinDiameter / 2 + settings.fitClearanceMm
  const pivotHoleRadius = snapshot.hardware.hookPivotDiameter / 2 + settings.fitClearanceMm
  const shaftHoleRadius = snapshot.hardware.pinionShaftDiameter / 2 + settings.fitClearanceMm
  const rodOuterRadius = linkPinHoleRadius + 3

  return [
    createCarrierPart('wheel-carrier-front.stl', true, snapshot, settings),
    createCarrierPart('wheel-carrier-rear.stl', false, snapshot, settings),
    createActuatorBackplate(snapshot, settings),
    {
      fileName: 'rack.stl',
      quantity: count,
      description: 'Straight involute-compatible rack with full-stroke engagement allowance.',
      mesh: extrudePolygon(createRackProfile(snapshot), snapshot.hardware.rackFaceWidth),
    },
    {
      fileName: 'pinion-gear.stl',
      quantity: count,
      description: `${snapshot.config.pinionTeeth}-tooth module ${snapshot.config.gearModule.toFixed(1)} involute pinion with output-shaft bore.`,
      mesh: extrudePolygon(
        cleanProfile(createInvoluteGearProfile(snapshot)),
        snapshot.hardware.rackFaceWidth,
        [createCircleProfile(shaftHoleRadius, 48)],
      ),
    },
    {
      fileName: 'hook-body.stl',
      quantity: count,
      description: 'Shared ZBOT hook profile integrated with its guided pivot body.',
      mesh: extrudePolygon(
        createHookBodyProfile(),
        settings.movingPartThicknessMm,
        [createCircleProfile(pivotHoleRadius, 48)],
      ),
    },
    createTwoHoleLinkPart(
      'hook-rocker-arm.stl',
      'Hook pivot-to-crank rocker arm.',
      count,
      snapshot.crankRadius,
      Math.max(pivotHoleRadius, linkPinHoleRadius) + 3,
      pivotHoleRadius,
      linkPinHoleRadius,
      settings.movingPartThicknessMm,
    ),
    createTwoHoleLinkPart(
      'connecting-rod.stl',
      'Fixed-length rack-slider-to-hook-rocker connecting rod.',
      count,
      snapshot.connectingRodLength,
      rodOuterRadius,
      linkPinHoleRadius,
      linkPinHoleRadius,
      settings.movingPartThicknessMm,
    ),
    createTwoHoleLinkPart(
      'rack-link-bracket.stl',
      'Offset bracket connecting the rack carriage to the rod slider joint.',
      count,
      Math.abs(snapshot.sliderOffset + snapshot.hardware.rackBodyHeight / 2),
      rodOuterRadius,
      linkPinHoleRadius,
      linkPinHoleRadius,
      settings.movingPartThicknessMm,
    ),
    createRoundPart(
      'pinion-shaft.stl',
      'Pinion output shaft blank; machine bearing seats after process selection.',
      count,
      snapshot.hardware.pinionShaftDiameter / 2,
      settings.carrierThicknessMm * 2 + snapshot.hardware.rackFaceWidth + 8,
    ),
    createRoundPart(
      'hook-pivot-pin.stl',
      'Hook pivot pin blank.',
      count,
      snapshot.hardware.hookPivotDiameter / 2,
      settings.carrierThicknessMm * 2 + settings.movingPartThicknessMm + 4,
    ),
    createRoundPart(
      'link-pin.stl',
      'Connecting-link shoulder pin blank.',
      count * 3,
      snapshot.hardware.linkPinDiameter / 2,
      settings.movingPartThicknessMm * 2 + 4,
    ),
  ]
}

function createCarrierPart(
  fileName: string,
  front: boolean,
  snapshot: RackPinionSnapshot,
  settings: RackCadExportSettings,
): PrintablePart {
  const holes: Vector2[][] = [
    createCircleProfile(snapshot.hardware.bearingOuterDiameter / 2 + settings.fitClearanceMm, 64),
  ]
  const fastenerRadius = settings.fastenerDiameterMm / 2 + settings.fitClearanceMm

  for (let index = 0; index < snapshot.config.actuatorCount; index += 1) {
    const angle = (index / snapshot.config.actuatorCount) * TAU - Math.PI / 2
    for (const lateral of [-12, 12]) {
      holes.push(
        translateProfile(createCircleProfile(fastenerRadius, 32), localPolar(snapshot.wheelOuterRadius - 12, lateral, angle)),
      )
    }
    if (front) {
      const slot = createRoundedRectangleProfile(6, 16, 2.5, 8)
      holes.push(
        translateProfile(
          rotateProfile(slot, angle),
          polar(snapshot.wheelOuterRadius - 4, angle),
        ),
      )
    }
  }

  return {
    fileName,
    quantity: 1,
    description: front
      ? 'Front structural carrier with hook passages, axle bearing seat, and actuator fastener pattern.'
      : 'Rear structural carrier with axle bearing seat and actuator fastener pattern.',
    mesh: extrudePolygon(
      createCircleProfile(snapshot.wheelOuterRadius, 160),
      settings.carrierThicknessMm,
      holes,
    ),
  }
}

function createActuatorBackplate(
  snapshot: RackPinionSnapshot,
  settings: RackCadExportSettings,
): PrintablePart {
  const start = snapshot.hardware.guideRailStartDistance - 10
  const end = snapshot.hookPivotRadius + 12
  const length = end - start
  const height = snapshot.hardware.actuatorHousingWidth + 10
  const centerX = (start + end) / 2
  const fastenerRadius = settings.fastenerDiameterMm / 2 + settings.fitClearanceMm
  const holes: Vector2[][] = [
    translateProfile(
      createCircleProfile(snapshot.hardware.pinionShaftDiameter / 2 + settings.fitClearanceMm, 40),
      { x: snapshot.driveRadius - centerX, y: snapshot.pitchRadius },
    ),
    translateProfile(
      createCircleProfile(snapshot.hardware.hookPivotDiameter / 2 + settings.fitClearanceMm, 40),
      { x: snapshot.hookPivotRadius - centerX, y: 0 },
    ),
  ]

  for (const x of [-length / 2 + 7, length / 2 - 7]) {
    for (const y of [-height / 2 + 7, height / 2 - 7]) {
      holes.push(translateProfile(createCircleProfile(fastenerRadius, 28), { x, y }))
    }
  }

  return {
    fileName: 'actuator-backplate.stl',
    quantity: snapshot.config.actuatorCount,
    description: 'Radial actuator backplate with pinion, hook-pivot, and carrier mounting bores.',
    mesh: extrudePolygon(
      createRoundedRectangleProfile(length, height, 5, 10),
      settings.carrierThicknessMm,
      holes,
    ),
  }
}

function createRackProfile(snapshot: RackPinionSnapshot): Vector2[] {
  const length = snapshot.rackLength
  const pitch = snapshot.circularPitch
  const module = snapshot.config.gearModule
  const pressureAngle = (snapshot.config.pressureAngleDeg * Math.PI) / 180
  const addendum = module
  const dedendum = module * 1.25
  const rootY = -dedendum
  const bodyBottom = -snapshot.hardware.rackBodyHeight
  const rootHalfWidth = pitch / 4 + dedendum * Math.tan(pressureAngle)
  const tipHalfWidth = Math.max(module * 0.12, pitch / 4 - addendum * Math.tan(pressureAngle))
  const toothCount = Math.max(1, Math.floor((length - rootHalfWidth * 2) / pitch))
  const toothedLength = toothCount * pitch
  const toothedStart = -toothedLength / 2
  const points: Vector2[] = [
    { x: -length / 2, y: bodyBottom },
    { x: length / 2, y: bodyBottom },
    { x: length / 2, y: rootY },
  ]

  for (let tooth = toothCount - 1; tooth >= 0; tooth -= 1) {
    const center = toothedStart + (tooth + 0.5) * pitch
    points.push(
      { x: center + rootHalfWidth, y: rootY },
      { x: center + tipHalfWidth, y: addendum },
      { x: center - tipHalfWidth, y: addendum },
      { x: center - rootHalfWidth, y: rootY },
    )
  }
  points.push({ x: -length / 2, y: rootY })
  return ensureCounterClockwise(points)
}

function createHookBodyProfile(): Vector2[] {
  const hook = [...getLocalHookProfile(18)].reverse()
  const bodyBack = -28
  const bossRadius = 8
  const lowerJoinIndex = hook.findIndex((point) => Math.hypot(point.x, point.y) >= bossRadius)
  const upperJoinIndex = findLastIndex(hook, (point) => Math.hypot(point.x, point.y) >= bossRadius)
  const lowerJoin = hook[Math.max(0, lowerJoinIndex)]
  const upperJoin = hook[Math.max(0, upperJoinIndex)]
  const lowerAngle = Math.atan2(lowerJoin.y, lowerJoin.x)
  const upperAngle = Math.atan2(upperJoin.y, upperJoin.x)
  const hookOutsideBoss = hook.slice(lowerJoinIndex, upperJoinIndex + 1)

  return cleanProfile(ensureCounterClockwise([
    { x: bodyBack, y: -bossRadius },
    ...createArcProfile(bossRadius, -Math.PI / 2, lowerAngle, 8),
    ...hookOutsideBoss,
    ...createArcProfile(bossRadius, upperAngle, Math.PI / 2, 8),
    { x: bodyBack, y: bossRadius },
  ]))
}

function createArcProfile(
  radius: number,
  startAngle: number,
  endAngle: number,
  segments: number,
): Vector2[] {
  return Array.from({ length: segments + 1 }, (_, index) => {
    const angle = startAngle + (endAngle - startAngle) * (index / segments)
    return polar(radius, angle)
  })
}

function findLastIndex<T>(items: T[], predicate: (item: T) => boolean): number {
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (predicate(items[index])) {
      return index
    }
  }
  return -1
}

function cleanProfile(profile: Vector2[]): Vector2[] {
  const deduplicated: Vector2[] = []
  for (const point of profile) {
    const previous = deduplicated[deduplicated.length - 1]
    if (!previous || Math.hypot(point.x - previous.x, point.y - previous.y) > 1e-8) {
      deduplicated.push(point)
    }
  }
  if (
    deduplicated.length > 1 &&
    Math.hypot(
      deduplicated[0].x - deduplicated[deduplicated.length - 1].x,
      deduplicated[0].y - deduplicated[deduplicated.length - 1].y,
    ) <= 1e-8
  ) {
    deduplicated.pop()
  }

  return deduplicated.filter((point, index, points) => {
    const previous = points[(index - 1 + points.length) % points.length]
    const next = points[(index + 1) % points.length]
    const cross =
      (point.x - previous.x) * (next.y - point.y) -
      (point.y - previous.y) * (next.x - point.x)
    return Math.abs(cross) > 1e-10
  })
}

function createTwoHoleLinkPart(
  fileName: string,
  description: string,
  quantity: number,
  holeDistance: number,
  outerRadius: number,
  firstHoleRadius: number,
  secondHoleRadius: number,
  thickness: number,
): PrintablePart {
  const outer = createRoundedRectangleProfile(
    holeDistance + outerRadius * 2,
    outerRadius * 2,
    outerRadius,
    12,
  )
  const holes = [
    translateProfile(createCircleProfile(firstHoleRadius, 40), { x: -holeDistance / 2, y: 0 }),
    translateProfile(createCircleProfile(secondHoleRadius, 40), { x: holeDistance / 2, y: 0 }),
  ]
  return {
    fileName,
    quantity,
    description,
    mesh: extrudePolygon(outer, thickness, holes),
  }
}

function createRoundPart(
  fileName: string,
  description: string,
  quantity: number,
  radius: number,
  length: number,
): PrintablePart {
  return {
    fileName,
    quantity,
    description,
    mesh: extrudePolygon(createCircleProfile(radius, 48), length),
  }
}

function createRackManifest(
  state: RackPinionState,
  snapshot: RackPinionSnapshot,
  settings: RackCadExportSettings,
  parts: PrintablePart[],
): RackCadBundleManifest {
  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    units: 'millimeters',
    designStatus: 'FABRICATION CANDIDATE — engineering release and process-specific validation required',
    mechanismConfig: snapshot.config,
    exportSettings: settings,
    recordedState: {
      phaseDeg: radiansToDegrees(state.phase),
      wheelAngleDeg: radiansToDegrees(state.wheelAngle),
      wheelRpm: snapshot.config.wheelRpm,
      controlMode: state.syncRightExtended
        ? 'sync-right'
        : state.autoSequence
          ? 'automatic'
          : 'manual',
      extensions: state.extensions.map((extension) => Number(extension.toFixed(6))),
    },
    parts: parts.map((part) => ({
      fileName: `stl/${part.fileName}`,
      quantity: part.quantity,
      description: part.description,
    })),
    purchasedHardware: [
      {
        item: 'Sealed radial bearing',
        quantity: snapshot.config.actuatorCount * 2,
        specification: `6 mm shaft / 17 mm maximum envelope; select final bearing width and fit after load validation`,
      },
      {
        item: 'Geared motor and encoder',
        quantity: snapshot.config.actuatorCount,
        specification: 'Torque, duty cycle, ingress protection, braking, and thermal rating are design inputs, not yet released',
      },
      {
        item: 'Carrier fastener',
        quantity: snapshot.config.actuatorCount * 4,
        specification: `${settings.fastenerDiameterMm.toFixed(1)} mm nominal; choose grade and preload from structural analysis`,
      },
    ],
    requiredValidation: [
      'Verify hook, rack, gear-tooth, linkage, shaft, carrier, and fastener stresses under measured net-impact loads.',
      'Specify materials, heat treatment, surface finish, lubrication, corrosion protection, and environmental sealing.',
      'Add datum scheme, GD&T, process-specific shrink/stock allowances, and inspection requirements in released drawings.',
      'Validate backlash, bearing fits, guide clearance, accumulated tolerances, hard stops, sensor placement, and pinch-point guarding.',
      'Run interference, fatigue, thermal, motor-torque, brake-holding, overspeed, and fail-safe analyses before fabrication use.',
      'Treat STL files as tessellated geometry in millimeters; they do not carry material, tolerance, or process metadata.',
    ],
  }
}

function createRackReadme(manifest: RackCadBundleManifest): string {
  return `# ZBOT rack-and-pinion production CAD candidate

Generated: ${manifest.generatedAt}
Units: millimeters
Status: ${manifest.designStatus}

## Package contents

- \`stl/\`: one watertight tessellated solid per manufactured part type
- \`production-parameters.scad\`: editable design and manufacturing parameters
- \`part-inspection-layout.scad\`: imports every STL into an OpenSCAD inspection layout
- \`BOM.csv\`: manufactured and purchased-part quantities
- \`manifest.json\`: machine-readable configuration, state, parts, and validation requirements

The STL solids reproduce the simulation's module, tooth count, rack stroke, linkage lengths, hook profile, carrier envelope, bores, and clearances. They are not a signed engineering release. Complete every item in \`requiredValidation\` and issue controlled drawings before production.
`
}

function createRackBom(manifest: RackCadBundleManifest): string {
  const rows = ['category,item,quantity,specification']
  for (const part of manifest.parts) {
    rows.push(csvRow(['manufactured', part.fileName, String(part.quantity), part.description]))
  }
  for (const item of manifest.purchasedHardware) {
    rows.push(csvRow(['purchased', item.item, String(item.quantity), item.specification]))
  }
  return `${rows.join('\n')}\n`
}

function createRackParameterScad(
  snapshot: RackPinionSnapshot,
  settings: RackCadExportSettings,
): string {
  return `// ZBOT rack-and-pinion production parameters — units: millimeters
// Generated geometry remains a fabrication candidate pending engineering release.
actuator_count = ${snapshot.config.actuatorCount};
wheel_outer_radius = ${formatNumber(snapshot.wheelOuterRadius)};
hook_pivot_radius = ${formatNumber(snapshot.hookPivotRadius)};
rack_travel = ${formatNumber(snapshot.config.rackTravel)};
rack_length = ${formatNumber(snapshot.rackLength)};
rack_face_width = ${formatNumber(snapshot.hardware.rackFaceWidth)};
gear_module = ${formatNumber(snapshot.config.gearModule)};
pinion_teeth = ${snapshot.config.pinionTeeth};
pressure_angle_deg = ${formatNumber(snapshot.config.pressureAngleDeg)};
pinion_shaft_diameter = ${formatNumber(snapshot.hardware.pinionShaftDiameter)};
link_pin_diameter = ${formatNumber(snapshot.hardware.linkPinDiameter)};
hook_pivot_diameter = ${formatNumber(snapshot.hardware.hookPivotDiameter)};
connecting_rod_length = ${formatNumber(snapshot.connectingRodLength)};
carrier_thickness = ${formatNumber(settings.carrierThicknessMm)};
moving_part_thickness = ${formatNumber(settings.movingPartThicknessMm)};
fit_clearance = ${formatNumber(settings.fitClearanceMm)};
fastener_diameter = ${formatNumber(settings.fastenerDiameterMm)};
packaging_clearance = ${formatNumber(snapshot.hardware.packagingClearance)};
`
}

function createInspectionScad(parts: PrintablePart[]): string {
  const imports = parts.map((part, index) => {
    const column = index % 4
    const row = Math.floor(index / 4)
    return `translate([${column * 130}, ${row * 130}, 0]) import("stl/${part.fileName}", convexity=10);`
  })
  return `// STL inspection layout — units: millimeters
$fn = 96;
${imports.join('\n')}
`
}

function localPolar(radial: number, lateral: number, angle: number): Vector2 {
  return {
    x: Math.cos(angle) * radial - Math.sin(angle) * lateral,
    y: Math.sin(angle) * radial + Math.cos(angle) * lateral,
  }
}

function polar(radius: number, angle: number): Vector2 {
  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius,
  }
}

function radiansToDegrees(radians: number): number {
  return Number((((radians % TAU) + TAU) % TAU * 180 / Math.PI).toFixed(6))
}

function formatNumber(value: number): string {
  return Number(value.toFixed(6)).toString()
}

function clamp(value: number | undefined, minimum: number, maximum: number, fallback: number): number {
  if (!Number.isFinite(value)) {
    return fallback
  }
  return Math.max(minimum, Math.min(maximum, value ?? fallback))
}

function csvRow(values: string[]): string {
  return values.map((value) => `"${value.replace(/"/gu, '""')}"`).join(',')
}
