import {
  defineConfig,
  defineRule,
  type DiagnosticLocation,
} from "@boringparts/verule";

function sinkBehaviorGap(at: DiagnosticLocation) {
  return { kind: "sink-behavior", message: "Sink behavior is unknown.", at };
}

const narrowedStringRule = defineRule({
  id: "host-narrowed-string",
  run: async (ctx) => {
    const calls = await ctx.findSyntax({ kinds: ["CallExpression"] });
    const sinks = calls.filter((c) => c.text.startsWith("sink("));
    const targets = sinks
      .map((c) => c.arguments?.[1])
      .filter((x) => x !== undefined);
    if (targets.length === 0) return;
    const types = await ctx.typeAt(targets);
    for (const [i, ty] of types.entries()) {
      const at = sinks[i]!.location;
      ctx.recordGaps([sinkBehaviorGap(at)], { relatedLocation: at });
      if (ty.typeText === "string") {
        ctx.recordGaps(
          [{ kind: "string-format", message: "String format is unknown.", at }],
          { relatedLocation: at },
        );
        ctx.report({
          at,
          message: "sink() received narrowed string",
          findingKey: "narrowed-string",
          basis: [
            {
              kind: "type",
              message: `Narrowed type: ${ty.typeText}`,
              at,
            },
          ],
        });
      }
    }
  },
});

const fastModeRule = defineRule({
  id: "host-fast-mode",
  run: async (ctx) => {
    const calls = await ctx.findSyntax({ kinds: ["CallExpression"] });
    const sinks = calls.filter((c) => c.text.startsWith("sink("));
    const targets = sinks
      .map((c) => c.arguments?.[0])
      .filter((x) => x !== undefined);
    if (targets.length === 0) return;
    const types = await ctx.typeAt(targets);
    for (const [i, ty] of types.entries()) {
      if (ty.isLiteral && ty.literalValue === "fast") {
        const at = sinks[i]!.location;
        ctx.recordGaps(
          [
            sinkBehaviorGap(at),
            {
              kind: "fast-mode\ncost",
              message: "Fast mode cost is unknown.",
              at,
            },
          ],
          { relatedLocation: at },
        );
        ctx.report({
          at,
          message: "sink() called in fast mode",
          findingKey: "fast-mode",
          basis: [
            {
              kind: "type",
              message: `Literal mode: ${ty.typeText}`,
              at,
            },
          ],
        });
      }
    }
  },
});

export default defineConfig({
  tsconfig: "tsconfig.json",
  rules: [narrowedStringRule, fastModeRule],
});
