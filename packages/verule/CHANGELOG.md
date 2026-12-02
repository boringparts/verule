# @boringparts/verule

## 0.2.2

### Patch Changes

- Require `tssae@^0.2.3` so rules can select TSDoc and JSDoc documentation on declarations and signatures and project declarations by `DeclarationRef`. The engine now recognizes visible external declarations when resolving calls and uses the implementation project to resolve imports across package boundaries.
- Show diagnostics first in `verule check` and summarize analysis gaps by kind. Use `--show-gaps` for the full list, `--at` for gaps affecting one location, or `--output json` for the complete report and project scope.

## 0.2.1

### Patch Changes

- Expose the `moduleDependencies` query to rules for inspecting direct module targets, tracing imported bindings, and reporting dependency evidence.

## 0.2.0

### Minor Changes

- Adopt `tssae@^0.2.0` and support Node `>=24.0.0`.
