import type { OcctMesh } from "../../utils/occt/importer"

export function computeMeshVolume(mesh: OcctMesh): number {
  const positions = mesh.attributes.position.array
  const indices = mesh.index.array
  let signedVolume = 0
  for (let offset = 0; offset < indices.length; offset += 3) {
    const i0 = indices[offset]! * 3
    const i1 = indices[offset + 1]! * 3
    const i2 = indices[offset + 2]! * 3
    const ax = positions[i0]!
    const ay = positions[i0 + 1]!
    const az = positions[i0 + 2]!
    const bx = positions[i1]!
    const by = positions[i1 + 1]!
    const bz = positions[i1 + 2]!
    const cx = positions[i2]!
    const cy = positions[i2 + 1]!
    const cz = positions[i2 + 2]!
    signedVolume +=
      (ax * (by * cz - bz * cy) +
        ay * (bz * cx - bx * cz) +
        az * (bx * cy - by * cx)) /
      6
  }
  return Math.abs(signedVolume)
}
