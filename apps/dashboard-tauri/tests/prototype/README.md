# Historical scene-prototype tests

These browser tests describe the former interactive Figma scene renderer: fixed people/report counts, sample scoring, per-dialog URLs, and generated scene selectors. They are retained as migration evidence, outside the canonical browser suite. They are not tests of the native Dashboard and are not expected to pass against it.

`tests/e2e/workspace.spec.ts` exercises current native feature journeys. `tests/e2e/design.spec.ts` separately checks the read-only reference rendering and shared mobile geometry; Home, rankings and team lookup keep their focused suites. Route and motion checks now inspect the native controls. Do not restore prototype sample data to make these historical tests green.
