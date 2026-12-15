import { withFacts } from '../dist/docgen'

// An sdkgen with applyFacts computes every fact first; the shape's own then
// replace what it says about the credential.
export function withShape(m: any, shape: any): any {
  withFacts(m)
  const fact = m.main.kit.fact ?? {}
  m.main.kit.fact = { ...fact, ...shape, auth: { ...fact.auth, ...shape.auth },
    env: { ...fact.env, ...shape.env }, quick: { ...fact.quick, readme: { ...fact.quick?.readme, ...shape.quick?.readme } } }
  return m
}
