import type { Vector2 } from '../simulation/engineModel'

export const PISTON_BODY_HALF_LENGTH = 14
export const PISTON_BODY_HALF_WIDTH = 7

const HOOK_LENGTH = (PISTON_BODY_HALF_LENGTH * 4) / 3
const HOOK_HALF_WIDTH = PISTON_BODY_HALF_WIDTH * 0.46

const LOCAL_HOOK_CURVES = [
  [
    { x: 0.0, y: HOOK_HALF_WIDTH * 1.0 },
    { x: HOOK_LENGTH * 0.16, y: HOOK_HALF_WIDTH * 1.72 },
    { x: HOOK_LENGTH * 0.56, y: HOOK_HALF_WIDTH * 2.18 },
    { x: HOOK_LENGTH * 0.9, y: HOOK_HALF_WIDTH * 2.0 },
  ],
  [
    { x: HOOK_LENGTH * 0.9, y: HOOK_HALF_WIDTH * 2.0 },
    { x: HOOK_LENGTH * 1.03, y: HOOK_HALF_WIDTH * 1.95 },
    { x: HOOK_LENGTH * 1.08, y: HOOK_HALF_WIDTH * 1.36 },
    { x: HOOK_LENGTH * 0.98, y: HOOK_HALF_WIDTH * 0.9 },
  ],
  [
    { x: HOOK_LENGTH * 0.98, y: HOOK_HALF_WIDTH * 0.9 },
    { x: HOOK_LENGTH * 0.9, y: HOOK_HALF_WIDTH * 0.25 },
    { x: HOOK_LENGTH * 0.44, y: -HOOK_HALF_WIDTH * 0.78 },
    { x: 0.0, y: -HOOK_HALF_WIDTH * 0.66 },
  ],
] as const

export function getLocalPistonBodyProfile(): Vector2[] {
  return [
    { x: -PISTON_BODY_HALF_LENGTH, y: -PISTON_BODY_HALF_WIDTH },
    { x: PISTON_BODY_HALF_LENGTH, y: -PISTON_BODY_HALF_WIDTH },
    { x: PISTON_BODY_HALF_LENGTH, y: PISTON_BODY_HALF_WIDTH },
    { x: -PISTON_BODY_HALF_LENGTH, y: PISTON_BODY_HALF_WIDTH },
  ]
}

export function getLocalHookProfile(samplesPerCurve = 10): Vector2[] {
  const points: Vector2[] = []

  for (let segmentIndex = 0; segmentIndex < LOCAL_HOOK_CURVES.length; segmentIndex += 1) {
    const [p0, p1, p2, p3] = LOCAL_HOOK_CURVES[segmentIndex]
    const startStep = segmentIndex === 0 ? 0 : 1

    for (let step = startStep; step <= samplesPerCurve; step += 1) {
      const t = step / samplesPerCurve
      points.push(cubicBezierPoint(p0, p1, p2, p3, t))
    }
  }

  return points
}

export function getPistonBodyWorldProfile(center: Vector2, axis: Vector2): Vector2[] {
  return transformLocalProfile(center, axis, getLeftNormal(axis), getLocalPistonBodyProfile())
}

export function getPistonHookWorldProfile(baseCenter: Vector2, axis: Vector2, samplesPerCurve = 10): Vector2[] {
  return transformLocalProfile(baseCenter, axis, getHookNormal(axis), getLocalHookProfile(samplesPerCurve))
}

export function transformLocalProfile(
  origin: Vector2,
  axis: Vector2,
  normal: Vector2,
  localProfile: Vector2[],
): Vector2[] {
  return localProfile.map((point) => ({
    x: origin.x + axis.x * point.x + normal.x * point.y,
    y: origin.y + axis.y * point.x + normal.y * point.y,
  }))
}

export function getLeftNormal(axis: Vector2): Vector2 {
  return {
    x: -axis.y,
    y: axis.x,
  }
}

export function getHookNormal(axis: Vector2): Vector2 {
  return {
    x: axis.y,
    y: -axis.x,
  }
}

export function signedArea(profile: Vector2[]): number {
  let area = 0

  for (let index = 0; index < profile.length; index += 1) {
    const current = profile[index]
    const next = profile[(index + 1) % profile.length]
    area += current.x * next.y - next.x * current.y
  }

  return area / 2
}

export function ensureCounterClockwise(profile: Vector2[]): Vector2[] {
  return signedArea(profile) >= 0 ? [...profile] : [...profile].reverse()
}

export function ensureClockwise(profile: Vector2[]): Vector2[] {
  return signedArea(profile) <= 0 ? [...profile] : [...profile].reverse()
}

export function scaleProfile(profile: Vector2[], scale: number): Vector2[] {
  return profile.map((point) => ({
    x: point.x * scale,
    y: point.y * scale,
  }))
}

export function translateProfile(profile: Vector2[], offset: Vector2): Vector2[] {
  return profile.map((point) => ({
    x: point.x + offset.x,
    y: point.y + offset.y,
  }))
}

export function rotateProfile(profile: Vector2[], angle: number): Vector2[] {
  const cosine = Math.cos(angle)
  const sine = Math.sin(angle)

  return profile.map((point) => ({
    x: point.x * cosine - point.y * sine,
    y: point.x * sine + point.y * cosine,
  }))
}

export function createCircleProfile(radius: number, segments = 40): Vector2[] {
  const safeRadius = Math.max(radius, 0.01)
  const points: Vector2[] = []

  for (let step = 0; step < segments; step += 1) {
    const theta = (step / segments) * Math.PI * 2
    points.push({
      x: safeRadius * Math.cos(theta),
      y: safeRadius * Math.sin(theta),
    })
  }

  return points
}

export function createRoundedRectangleProfile(
  width: number,
  height: number,
  radius: number,
  cornerSegments = 6,
): Vector2[] {
  const safeWidth = Math.max(width, 0.1)
  const safeHeight = Math.max(height, 0.1)
  const safeRadius = Math.max(0, Math.min(radius, safeWidth / 2, safeHeight / 2))
  const halfWidth = safeWidth / 2
  const halfHeight = safeHeight / 2

  if (safeRadius <= 0.001) {
    return [
      { x: -halfWidth, y: -halfHeight },
      { x: halfWidth, y: -halfHeight },
      { x: halfWidth, y: halfHeight },
      { x: -halfWidth, y: halfHeight },
    ]
  }

  const corners = [
    { center: { x: halfWidth - safeRadius, y: -halfHeight + safeRadius }, start: -Math.PI / 2, end: 0 },
    { center: { x: halfWidth - safeRadius, y: halfHeight - safeRadius }, start: 0, end: Math.PI / 2 },
    { center: { x: -halfWidth + safeRadius, y: halfHeight - safeRadius }, start: Math.PI / 2, end: Math.PI },
    { center: { x: -halfWidth + safeRadius, y: -halfHeight + safeRadius }, start: Math.PI, end: (Math.PI * 3) / 2 },
  ]

  const points: Vector2[] = []

  for (const corner of corners) {
    for (let step = 0; step <= cornerSegments; step += 1) {
      if (points.length > 0 && step === 0) {
        continue
      }

      const t = step / cornerSegments
      const angle = corner.start + (corner.end - corner.start) * t
      points.push({
        x: corner.center.x + Math.cos(angle) * safeRadius,
        y: corner.center.y + Math.sin(angle) * safeRadius,
      })
    }
  }

  return points
}

function cubicBezierPoint(p0: Vector2, p1: Vector2, p2: Vector2, p3: Vector2, t: number): Vector2 {
  const mt = 1 - t
  const mt2 = mt * mt
  const t2 = t * t

  return {
    x: p0.x * mt2 * mt + 3 * p1.x * mt2 * t + 3 * p2.x * mt * t2 + p3.x * t2 * t,
    y: p0.y * mt2 * mt + 3 * p1.y * mt2 * t + 3 * p2.y * mt * t2 + p3.y * t2 * t,
  }
}
