import assert from "node:assert/strict";
import { test } from "node:test";

import {
  defineConfig,
  defineRule,
  openSession,
  type ModuleDependency,
  type ModuleDependencyBinding,
  type ModuleDependencyKind,
  type ModuleDependencyOptions,
  type SyntaxKind,
} from "@boringparts/verule";
import { withTempHost } from "@verule/test-hosts";

void test("exposes module dependencies and their evidence through the rule context", async () => {
  await withTempHost(
    {
      files: {
        "tsconfig.json": JSON.stringify({
          compilerOptions: { module: "NodeNext" },
          include: ["src/**/*.ts"],
        }),
        "src/consumer.ts": 'import { value } from "./entry.js";\nvoid value;\n',
        "src/entry.ts": 'export { value } from "./implementation.js";\n',
        "src/implementation.ts": "export const value = 1;\n",
      },
    },
    async (host) => {
      const importKind: ModuleDependencyKind = "import";
      const options: ModuleDependencyOptions = {
        files: ["src/consumer.ts"],
        kinds: [importKind],
      };
      const rule = defineRule({
        id: "inspect-module-entry",
        async run(ctx) {
          const dependencies: readonly ModuleDependency[] =
            await ctx.moduleDependencies(options);
          assert.equal(dependencies.length, 1);
          const dep = dependencies[0]!;
          assert.equal(dep.status, "resolved");
          assert.equal(dep.targetFile, "src/entry.ts");
          const [binding]: readonly ModuleDependencyBinding[] = dep.bindings;
          assert.equal(binding?.importedName, "value");

          const kind: SyntaxKind = "ExportDeclaration";
          const reexports = await ctx.findSyntax({
            files: [dep.targetFile],
            kinds: [kind],
          });
          assert.equal(reexports.length, 1);

          ctx.report({
            at: dep.location,
            message: "Imports through the module entry.",
            basis: [dep],
          });
        },
      });

      const session = await openSession({
        cwd: host.rootDir,
        config: defineConfig({ tsconfig: "tsconfig.json", rules: [rule] }),
      });
      try {
        const report = await session.check({ observe: "detail" });
        const [diagnostic] = report.diagnostics;
        assert.equal(diagnostic?.at.file, "src/consumer.ts");
        assert.equal(diagnostic.at.line, 1);
        assert.ok(
          diagnostic.evidence.some((item) => item.at?.file === "src/entry.ts"),
          JSON.stringify(diagnostic.evidence),
        );
        assert.ok(
          report.observation?.details?.some(
            (item) =>
              item.kind === "query" && item.name === "moduleDependencies",
          ),
        );

        const explained = await session.explain({
          ruleId: "inspect-module-entry",
          at: "src/consumer.ts:1",
        });
        assert.equal(explained.explanation.status, "reported");
        assert.ok(
          explained.explanation.queries.some(
            (step) => step.op === "moduleDependencies" && step.matchedTarget,
          ),
        );
      } finally {
        await session.close();
      }
    },
  );
});
