import { ManifoldSolidBrep, parseRepository, type Repository } from "stepts"

type EdgeEntityId = number

export function findInconsistentShellEdges(step: string): EdgeEntityId[] {
  const repo: Repository = parseRepository(step)
  const solid = repo
    .entries()
    .map(([, entity]) => entity)
    .find((entity) => entity instanceof ManifoldSolidBrep) as ManifoldSolidBrep
  const edgeDirections = new Map<EdgeEntityId, boolean[]>()

  for (const faceRef of solid.outer.resolve(repo).faces) {
    const face = faceRef.resolve(repo)
    for (const boundRef of face.bounds) {
      const bound = boundRef.resolve(repo)
      const loop = bound.bound.resolve(repo)
      for (const orientedRef of loop.edges) {
        const oriented = orientedRef.resolve(repo)
        const forward =
          (oriented.orientation === bound.sameSense) === face.sameSense
        const existing = edgeDirections.get(oriented.edge.id) ?? []
        existing.push(forward)
        edgeDirections.set(oriented.edge.id, existing)
      }
    }
  }

  return [...edgeDirections.entries()]
    .filter(([, uses]) => uses.length !== 2 || uses[0] === uses[1])
    .map(([edgeId]) => edgeId)
}
