import earcut from 'earcut'
import { ensureClockwise, ensureCounterClockwise, signedArea } from '../geometry/partProfiles'
import type { Vector2 } from '../simulation/engineModel'
import type { MeshSolid } from './types'

export function extrudePolygon(outer: Vector2[], thickness: number, holes: Vector2[][] = []): MeshSolid {
  const normalizedOuter = ensureCounterClockwise(outer)
  const normalizedHoles = holes.map((hole) => ensureClockwise(hole))
  const loops = [normalizedOuter, ...normalizedHoles]

  const vertices2d: number[] = []
  const holeIndices: number[] = []
  let vertexCount = 0

  for (let loopIndex = 0; loopIndex < loops.length; loopIndex += 1) {
    const loop = loops[loopIndex]
    if (loopIndex > 0) {
      holeIndices.push(vertexCount)
    }

    for (const point of loop) {
      vertices2d.push(point.x, point.y)
      vertexCount += 1
    }
  }

  const vertices: Array<[number, number, number]> = []
  for (let index = 0; index < vertices2d.length; index += 2) {
    vertices.push([vertices2d[index], vertices2d[index + 1], 0])
  }

  const topOffset = vertices.length
  for (let index = 0; index < vertices2d.length; index += 2) {
    vertices.push([vertices2d[index], vertices2d[index + 1], thickness])
  }

  const triangulated = earcut(vertices2d, holeIndices, 2)
  const faces: Array<[number, number, number]> = []

  for (let index = 0; index < triangulated.length; index += 3) {
    const a = triangulated[index]
    const b = triangulated[index + 1]
    const c = triangulated[index + 2]
    faces.push([topOffset + a, topOffset + b, topOffset + c])
    faces.push([c, b, a])
  }

  let loopOffset = 0
  for (const loop of loops) {
    const ccw = signedArea(loop) >= 0
    for (let index = 0; index < loop.length; index += 1) {
      const nextIndex = (index + 1) % loop.length
      const bottomA = loopOffset + index
      const bottomB = loopOffset + nextIndex
      const topA = topOffset + bottomA
      const topB = topOffset + bottomB

      if (ccw) {
        faces.push([bottomA, bottomB, topB])
        faces.push([bottomA, topB, topA])
      } else {
        faces.push([bottomA, topB, bottomB])
        faces.push([bottomA, topA, topB])
      }
    }
    loopOffset += loop.length
  }

  return {
    vertices,
    faces,
  }
}

export function mergeMeshes(meshes: MeshSolid[]): MeshSolid {
  const vertices: Array<[number, number, number]> = []
  const faces: Array<[number, number, number]> = []
  let vertexOffset = 0

  for (const mesh of meshes) {
    vertices.push(...mesh.vertices)
    for (const face of mesh.faces) {
      faces.push([face[0] + vertexOffset, face[1] + vertexOffset, face[2] + vertexOffset])
    }
    vertexOffset += mesh.vertices.length
  }

  return {
    vertices,
    faces,
  }
}
