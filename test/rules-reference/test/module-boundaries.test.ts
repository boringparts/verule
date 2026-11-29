import assert from "node:assert/strict";
import { test } from "node:test";

import {
  INLINE_IGNORE_RULE_ID,
  defineConfig,
  openSession,
  runCheck,
} from "@boringparts/verule";
import { moduleBoundariesRule } from "@verule/rules-reference";
import { withTempHost } from "@verule/test-hosts";

const consumer = "src/domain/orders/use.ts";
const facade = "src/domain/payments/index.ts";
const infrastructure = "src/infrastructure/store.ts";
const config = defineConfig({
  tsconfig: "tsconfig.json",
  rules: [moduleBoundariesRule],
});

void test("enforces single-package layer and slice boundaries through the SDK", async () => {
  await withTempHost(
    { host: "rules-reference/module-boundaries" },
    async (host) => {
      await host.typecheck();

      const session = await openSession({ cwd: host.rootDir, config });
      try {
        const report = await session.check();
        assert.deepEqual(
          report.diagnostics.map((diagnostic) => [
            diagnostic.ruleId,
            diagnostic.at.file,
            diagnostic.at.line,
          ]),
          [
            ["module-boundaries", consumer, 1],
            ["module-boundaries", consumer, 3],
            ["module-boundaries", consumer, 5],
            ["module-boundaries", facade, 2],
          ],
        );
        const [, reexport, privateImport] = report.diagnostics;
        assert.ok(privateImport);
        assert.ok(reexport);
        assert.match(privateImport.message, /public entry/u);
        assert.match(reexport.message, /re-exports a symbol/u);
        for (const file of [consumer, facade, infrastructure]) {
          assert.ok(
            reexport.evidence.some((item) => item.at?.file === file),
            JSON.stringify(reexport.evidence),
          );
        }
        const allowed = await session.explain({
          ruleId: moduleBoundariesRule.id,
          at: { file: consumer, line: 2 },
        });
        assert.equal(allowed.explanation.status, "excluded_by_checkpoint");
        assert.equal(
          allowed.explanation.excludedByCheckpoint?.name,
          "module-boundary",
        );

        const suppressed = await session.explain({
          ruleId: moduleBoundariesRule.id,
          at: { file: consumer, line: 7 },
        });
        assert.equal(suppressed.explanation.status, "suppressed_by_ignore");
        assert.equal(suppressed.explanation.inlineIgnore?.commentAt?.line, 6);
        assert.ok(
          suppressed.explanation.queries.some(
            (step) => step.op === "moduleDependencies" && step.matchedTarget,
          ),
        );

        host.replaceText(
          consumer,
          '} from "../payments/internal.js";\nexport const load',
          '} from "../payments/index.js";\nexport const load',
        );
        await session.update({ changed: [consumer] });
        const repaired = await session.check();
        const unused = repaired.diagnostics.find(
          (diagnostic) => diagnostic.ruleId === INLINE_IGNORE_RULE_ID,
        );
        assert.equal(unused?.at.file, consumer);
        assert.equal(unused.at.line, 6);
        assert.match(unused.message, /unused/iu);
        const cold = await runCheck({ cwd: host.rootDir, config });
        assert.deepEqual(repaired.diagnostics, cold.diagnostics);
        assert.deepEqual(repaired.gaps, cold.gaps);
      } finally {
        await session.close();
      }
    },
  );
});

void test("explains unresolved dynamic loading with a module dependency gap", async () => {
  await withTempHost(
    { host: "rules-reference/module-boundaries" },
    async (host) => {
      const session = await openSession({ cwd: host.rootDir, config });
      try {
        const report = await session.check();
        assert.ok(
          report.gaps.some(
            (gap) =>
              gap.kind === "dynamic-module-specifier" &&
              gap.at?.file === consumer &&
              gap.at.line === 11,
          ),
          JSON.stringify(report.gaps),
        );
        const dynamic = await session.explain({
          ruleId: moduleBoundariesRule.id,
          at: { file: consumer, line: 11 },
        });
        assert.equal(dynamic.explanation.status, "blocked_by_gap");
        assert.ok(
          dynamic.explanation.gaps.some(
            (gap) => gap.kind === "dynamic-module-specifier",
          ),
        );
      } finally {
        await session.close();
      }
    },
  );
});
