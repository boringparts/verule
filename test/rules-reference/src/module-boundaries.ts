import { defineRule, type ModuleDependency } from "@boringparts/verule";

const domainRoot = "src/domain/";
const infrastructureRoot = "src/infrastructure/";

type ResolvedDependency = Extract<ModuleDependency, { status: "resolved" }>;

function privateCrossSliceTarget(dep: ResolvedDependency): boolean {
  const sourceSlice = /^src\/domain\/([^/]+)\//u.exec(dep.file)?.[1];
  const targetSlice = /^src\/domain\/([^/]+)\//u.exec(dep.targetFile)?.[1];
  return (
    !dep.isTypeOnly &&
    sourceSlice !== undefined &&
    targetSlice !== undefined &&
    sourceSlice !== targetSlice &&
    dep.targetFile !== `${domainRoot}${targetSlice}/index.ts`
  );
}

/**
 * Example package policy: domain modules cannot depend on infrastructure.
 * Runtime dependencies between domain slices go through the target slice's
 * index.ts. Type-only dependencies can reach another slice's private modules.
 */
export const moduleBoundariesRule = defineRule({
  id: "module-boundaries",
  description: "Keep domain modules independent and use public slice entries.",
  async run(ctx) {
    const dependencies = await ctx.moduleDependencies({
      files: ctx.project.sourceFiles.filter((file) =>
        file.startsWith(domainRoot),
      ),
    });
    const candidates: ResolvedDependency[] = [];

    for (const dep of dependencies) {
      if (dep.status === "inconclusive") {
        // The query has already recorded the gap for this dependency.
        ctx.checkpoint("module-boundary", dep, "info", () => ({
          status: dep.status,
        }));
        continue;
      }
      if (dep.status === "external") {
        ctx.checkpoint("module-boundary", dep, "exclude", () => ({
          status: dep.status,
        }));
        continue;
      }

      const message = dep.targetFile.startsWith(infrastructureRoot)
        ? `Domain modules cannot depend on infrastructure module ${dep.targetFile}.`
        : privateCrossSliceTarget(dep)
          ? `Use the target slice's public entry instead of ${dep.targetFile}.`
          : undefined;
      if (message !== undefined) {
        ctx.checkpoint("module-boundary", dep, "pass", () => ({ message }));
        ctx.report({ at: dep.location, message, basis: [dep] });
      } else {
        candidates.push(dep);
      }
    }

    // The single-hop target decides facade access. Resolve bound symbols
    // separately so a permitted entry cannot hide an infrastructure origin.
    const bindings = candidates.flatMap((dep) =>
      dep.bindings.map((binding) => ({ dep, syntax: binding.syntax })),
    );
    const declarations =
      bindings.length === 0
        ? []
        : await ctx.resolveDeclarations(
            bindings.map((binding) => binding.syntax),
            { select: { location: true } },
          );
    const originByDependency = new Map<
      ResolvedDependency,
      (typeof declarations)[number]
    >();
    for (const [index, declaration] of declarations.entries()) {
      const { dep } = bindings[index]!;
      if (
        declaration.location?.file.startsWith(infrastructureRoot) &&
        !originByDependency.has(dep)
      ) {
        originByDependency.set(dep, declaration);
      }
    }

    for (const dep of candidates) {
      const origin = originByDependency.get(dep);
      if (origin === undefined) {
        ctx.checkpoint("module-boundary", dep, "exclude", () => ({
          target: dep.targetFile,
          typeOnly: dep.isTypeOnly,
        }));
        continue;
      }

      const message = `${dep.targetFile} re-exports a symbol from infrastructure.`;
      ctx.checkpoint("module-boundary", dep, "pass", () => ({ message }));
      ctx.report({ at: dep.location, message, basis: [dep, origin] });
    }
  },
});
