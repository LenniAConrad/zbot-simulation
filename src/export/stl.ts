import type { MeshSolid } from './types'

export function meshToBinaryStl(mesh: MeshSolid, solidName = 'mesh'): Uint8Array {
  const triangleCount = mesh.faces.length
  const buffer = new ArrayBuffer(84 + triangleCount * 50)
  const view = new DataView(buffer)
  const header = new Uint8Array(buffer, 0, 80)
  const nameBytes = new TextEncoder().encode(solidName.slice(0, 80))
  header.set(nameBytes)
  view.setUint32(80, triangleCount, true)

  let offset = 84

  for (const face of mesh.faces) {
    const a = mesh.vertices[face[0]]
    const b = mesh.vertices[face[1]]
    const c = mesh.vertices[face[2]]
    const normal = computeNormal(a, b, c)

    const values = [
      normal[0],
      normal[1],
      normal[2],
      a[0],
      a[1],
      a[2],
      b[0],
      b[1],
      b[2],
      c[0],
      c[1],
      c[2],
    ]

    for (const value of values) {
      view.setFloat32(offset, value, true)
      offset += 4
    }

    view.setUint16(offset, 0, true)
    offset += 2
  }

  return new Uint8Array(buffer)
}

function computeNormal(
  a: [number, number, number],
  b: [number, number, number],
  c: [number, number, number],
): [number, number, number] {
  const ab: [number, number, number] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
  const ac: [number, number, number] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
  const cross: [number, number, number] = [
    ab[1] * ac[2] - ab[2] * ac[1],
    ab[2] * ac[0] - ab[0] * ac[2],
    ab[0] * ac[1] - ab[1] * ac[0],
  ]
  const length = Math.hypot(cross[0], cross[1], cross[2])

  if (length <= 1e-9) {
    return [0, 0, 0]
  }

  return [cross[0] / length, cross[1] / length, cross[2] / length]
}
