import { expect } from "bun:test"
import {
  ManifoldSolidBrep,
  type Repository,
  StyledItem,
  parseRepository,
} from "stepts"

const getStyledColor = (repo: Repository, styledItem: StyledItem) => {
  const usage = styledItem.styles[0]!.resolve(repo).items[0]!.resolve(repo)
  const fill = usage.style.resolve(repo).styles[0]!.resolve(repo)
  const { r, g, b } = fill.style
    .resolve(repo)
    .items[0]!.resolve(repo)
    .colour.resolve(repo)
  return [r, g, b]
}

/** Every color a STEP file assigns through a STYLED_ITEM. */
export const getStyledColors = (step: string) => {
  const repo = parseRepository(step)
  return repo
    .entries()
    .flatMap(([, entity]) =>
      entity instanceof StyledItem ? [getStyledColor(repo, entity)] : [],
    )
}

/** The colors styling each solid and its faces, by solid name. */
export const getSolidColors = (step: string) => {
  const repo = parseRepository(step)
  const colorsByItem = new Map<number, number[][]>()
  for (const [, entity] of repo.entries()) {
    if (!(entity instanceof StyledItem)) continue
    const id = Number(entity.item.id)
    colorsByItem.set(id, [
      ...(colorsByItem.get(id) ?? []),
      getStyledColor(repo, entity),
    ])
  }
  const solids = new Map<string, { solid: number[][]; faces: number[][] }>()
  for (const [id, entity] of repo.entries()) {
    if (!(entity instanceof ManifoldSolidBrep)) continue
    const faces = entity.outer.resolve(repo).faces
    solids.set(entity.name, {
      solid: colorsByItem.get(Number(id)) ?? [],
      faces: faces.flatMap((face) => colorsByItem.get(Number(face.id)) ?? []),
    })
  }
  return solids
}

export const expectColor = (actual: number[], expected: number[]) => {
  expect(actual).toHaveLength(3)
  for (const [index, value] of actual.entries())
    expect(value).toBeCloseTo(expected[index]!, 6)
}
