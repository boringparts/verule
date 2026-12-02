import assert from "node:assert/strict";

import { defineConfig, defineRule } from "@boringparts/verule";

export default defineConfig({
  tsconfig: "tsconfig.json",
  rules: [
    defineRule({
      id: "no-sync-export",
      run: async (ctx) => {
        const fns = await ctx.findSyntax({ kinds: ["FunctionDeclaration"] });
        for (const fn of fns) {
          if (fn.text.includes("formatDocumented")) {
            const [declaration] = await ctx.resolveDeclarations([fn.ref], {
              select: { documentation: true },
            });
            const doc = declaration?.documentation[0];
            assert.equal(doc?.description, "Formats a delivery mode.");
            assert.equal(doc.tags[0]?.parameterName, "mode");

            const modeParam = fn.parameters?.[0];
            if (modeParam) {
              const [paramType] = await ctx.typeAt([modeParam]);
              // Assert tsrs resolved the JSDoc @param {'alpha' | 'beta'} union type.
              if (paramType?.typeText !== '"alpha" | "beta"') {
                ctx.report({
                  at: fn.location,
                  message: `Lost JSDoc parameter type: ${paramType?.typeText ?? "none"}`,
                });
              }
            }
            ctx.report({
              at: fn.location,
              message: "Sync export disallowed",
            });
          }
        }
      },
    }),
    defineRule({
      id: "no-eval-like",
      run: async (ctx) => {
        const decls = await ctx.findSyntax({ kinds: ["VariableDeclaration"] });
        for (const decl of decls) {
          if (decl.text.startsWith("shim")) {
            ctx.report({
              at: decl.location,
              message: "shim declaration disallowed",
            });
          }
        }
      },
    }),
  ],
});
