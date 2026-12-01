import { expect, test } from "bun:test"
import type { CircuitJson } from "circuit-json"
import { parseRepository, tokenizeSTEP } from "stepts"
import { circuitJsonToStep } from "../lib/index"
import { transformStepGeometry } from "../lib/transform-step-geometry"

function buildTestStep(extraEntities = "") {
  return `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('test'),'2;1');
FILE_NAME('test.step','2026-01-01T00:00:00',('a'),('b'),'c','d','e');
FILE_SCHEMA(('AUTOMOTIVE_DESIGN'));
ENDSEC;
DATA;
#1 = CARTESIAN_POINT('origin3d', (1., 2., 3.));
#2 = DIRECTION('z3d', (0., 0., 1.));
#3 = DIRECTION('x3d', (1., 0., 0.));
#4 = AXIS2_PLACEMENT_3D('place3d', #1, #2, #3);
#5 = CARTESIAN_POINT('uvpoint', (0.1, 0.2));
#6 = DIRECTION('uvdir', (1., 0.));
#7 = AXIS2_PLACEMENT_2D('uvplace', #5, #6);
#8 = VECTOR('vec3d', #3, 10.);
#9 = VECTOR('vec2d', #6, 2.);
#10 = CIRCLE('circle3d', #4, 5.);
#11 = CIRCLE('circle2d', #7, 0.5);
#12 = ELLIPSE('ellipse3d', #4, 6., 4.);
#13 = ELLIPSE('ellipse2d', #7, 0.6, 0.4);
${extraEntities}ENDSEC;
END-ISO-10303-21;
`
}

test("transformStepGeometry scales 3D entities but preserves 2D UV vectors, circles, and ellipses", async () => {
  const repo = parseRepository(buildTestStep())
  const entries = [...repo.entries()]
  transformStepGeometry(entries, { x: 10, y: -5, z: 2 }, 25.4)
  const byId = new Map(entries.map(([id, entity]) => [Number(id), entity]))

  const pt3d = byId.get(1) as any
  expect(pt3d.x).toBeCloseTo((1 - 10) * 25.4)
  expect(pt3d.y).toBeCloseTo((2 + 5) * 25.4)
  expect(pt3d.z).toBeCloseTo((3 - 2) * 25.4)

  const pt2d = byId.get(5) as any
  expect(pt2d.x).toBeCloseTo(0.1)
  expect(pt2d.y).toBeCloseTo(0.2)

  // 3D dimensional properties scale by 25.4
  expect((byId.get(8) as any).magnitude).toBeCloseTo(10 * 25.4)
  expect((byId.get(10) as any).radius).toBeCloseTo(5 * 25.4)
  expect((byId.get(12) as any).semiAxis1).toBeCloseTo(6 * 25.4)
  expect((byId.get(12) as any).semiAxis2).toBeCloseTo(4 * 25.4)

  // 2D UV parameter-space entities must keep unscaled UV magnitudes and radii
  expect((byId.get(9) as any).magnitude).toBeCloseTo(2)
  expect((byId.get(11) as any).radius).toBeCloseTo(0.5)
  expect((byId.get(13) as any).semiAxis1).toBeCloseTo(0.6)
  expect((byId.get(13) as any).semiAxis2).toBeCloseTo(0.4)

  // End-to-end check with circuitJsonToStep and model_unit_to_mm_scale_factor
  const solidworksBase = await Bun.file(
    new URL("./basics/basics22/solidworks.step", import.meta.url),
  ).text()
  const augmentedStep = solidworksBase.replace(
    /ENDSEC;\r?\nEND-ISO-10303-21;/,
    `#20004 = AXIS2_PLACEMENT_2D('UVplace',#20000,#20002) ;
#20005 = VECTOR('UVvec',#20002,2.5) ;
#20006 = CIRCLE('UVcircle',#20004,0.75) ;
#20007 = ELLIPSE('UVellipse',#20004,1.5,0.5) ;
ENDSEC;
END-ISO-10303-21;`,
  )
  const circuitJson = [
    {
      type: "source_component",
      source_component_id: "part",
      ftype: "simple_chip",
      name: "PART",
    },
    {
      type: "cad_component",
      cad_component_id: "part_cad",
      source_component_id: "part",
      model_step_url: "./part.step",
      model_unit_to_mm_scale_factor: 25.4,
      position: { x: 0, y: 0, z: 0 },
    },
  ] as CircuitJson
  const exported = await circuitJsonToStep(circuitJson, {
    exportMode: "assembly",
    fsMap: { "./part.step": augmentedStep },
  })
  const exportedEntities = tokenizeSTEP(exported)
  const vec3d = exportedEntities.find(
    (e) => e.type === "VECTOR" && e.args[0] === "''",
  )
  expect(Number(vec3d?.args[2])).toBeCloseTo(25.4)
  const uvVec = exportedEntities.find((e) => e.args[0] === "'UVvec'")
  expect(Number(uvVec?.args[2])).toBeCloseTo(2.5)
  const uvCircle = exportedEntities.find((e) => e.args[0] === "'UVcircle'")
  expect(Number(uvCircle?.args[2])).toBeCloseTo(0.75)
  const uvEllipse = exportedEntities.find((e) => e.args[0] === "'UVellipse'")
  expect(Number(uvEllipse?.args[2])).toBeCloseTo(1.5)
  expect(Number(uvEllipse?.args[3])).toBeCloseTo(0.5)
})

test("transformStepGeometry scales DEGENERATE_TOROIDAL_SURFACE major and minor radii", () => {
  const repo = parseRepository(
    buildTestStep(
      `#14 = TOROIDAL_SURFACE('torus', #4, 10., 2.);
#15 = DEGENERATE_TOROIDAL_SURFACE('degen', #4, 10., 2., .T.);
`,
    ),
  )
  const entries = [...repo.entries()]
  transformStepGeometry(entries, { x: 0, y: 0, z: 0 }, 2.5)
  const byId = new Map(entries.map(([id, entity]) => [Number(id), entity]))

  const torus = byId.get(14) as any
  expect(torus.majorRadius).toBeCloseTo(25)
  expect(torus.minorRadius).toBeCloseTo(5)

  const degen = byId.get(15) as any
  expect(Number(degen.args[2])).toBeCloseTo(25)
  expect(Number(degen.args[3])).toBeCloseTo(5)
})

test("transformStepGeometry rejects non-finite origin coordinates", () => {
  const repo1 = parseRepository(buildTestStep())
  expect(() =>
    transformStepGeometry(
      [...repo1.entries()],
      { x: Number.NaN, y: 0, z: 0 },
      1,
    ),
  ).toThrow("STEP model origin must contain finite coordinates")

  const repo2 = parseRepository(buildTestStep())
  expect(() =>
    transformStepGeometry(
      [...repo2.entries()],
      { x: 0, y: Number.POSITIVE_INFINITY, z: 0 },
      1,
    ),
  ).toThrow("STEP model origin must contain finite coordinates")
})
