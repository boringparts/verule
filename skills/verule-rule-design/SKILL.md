---
name: verule-rule-design
description: Verule rule design and tool boundaries. Use when deciding how to enforce a codebase constraint or prevent a bug class, writing or reviewing a Verule rule, or triaging noisy diagnostics and repeated inline ignores.
---

# Verule Rule Design

Decide **whether** a constraint belongs in Verule before deciding **how** to encode it. Read installed package types and `--help` output directly for SDK signatures, configuration fields, and CLI flags.

## Gate: Climb the prevention ladder

Enforce a constraint at the lowest rung that holds at proportionate cost:

1. **Make it unrepresentable (Architecture & Types)**: Reshape the module interface, narrow package `exports`, or encode preconditions in types (capability tokens, branded values, discriminated unions) so invalid states fail to compile or cannot be expressed. Eliminating an error path structurally beats policing it with diagnostics.
2. **Configure stock static checks (`tsc` & Linter)**: Enable compiler flags or built-in linter rules (`oxlint`, ESLint) for single-file syntax shapes, idiom checks, and direct import-path restrictions. Reuse existing static checks before maintaining custom analysis code.
3. **Lock down closed seams with Tests**: Verify runtime values, state transitions, edge cases, and single-site bug regressions with unit or integration tests at the module's public interface.
4. **Enforce with a Verule rule**: Reserve Verule for **semantic invariants across open call sites**—constraints that future independent callers can violate while existing tests stay green, and that depend on cross-file symbol identity, call resolution, control-flow or cleanup coverage, value propagation, or domain library semantics beyond stock linter rules.

**Completion criterion**: Before writing or keeping a rule, state (1) the domain **invariant** independent of any single bug report, (2) why rungs 1–3 each fall short or cost disproportionately more right now, and (3) the **unseen caller**—how a new module or call site could reintroduce the bug with existing tests passing. When rung 1, 2, or 3 holds at reasonable cost, implement or recommend that rung instead and stop.

## Rule design

Every principle below applies when authoring, reviewing, or revising a rule that passes the gate:

- **Invariant over incident**: Express a relationship between semantic roles (such as resource owner and disposable, query projection and validator, or slice public entry and consumer). Keep universal **mechanism** in the rule and accept project **vocabulary** (roots, contract names, domain extractors) through rule options, behavior summaries, or shared domain libraries, leaving historical bug paths, local variable names, and one-off AST shapes out of the rule. Pass the **unseen-caller check**: confirm the rule catches the same mistake in a new module with different local names and helper wrappers while staying silent on **valid siblings** (such as coexisting child resources vs. mutually exclusive slot replacements).
- **Proved violations vs. explicit gaps**: Treat static analysis as three-valued: violation proved, safety proved, or undetermined. Call `report` only when query evidence proves the violation, and surface dynamic dispatch, unmodeled external calls, or partial shapes as explicit **gaps** (`recordGaps` or query-emitted gaps). Reporting undetermined paths as violations breeds false positives that train developers to ignore the suite; dropping gaps hides blind spots.
- **Declarative semantics at the library seam**: Model external libraries and framework wrappers through behavior summaries or shared domain libraries built on typed queries, rather than matching identifier substrings or raw expression text inside a rule. Reuse semantic queries across rules so symbol resolution, aliasing, and re-exports behave uniformly.
- **Batch queries and minimal projections**: Query whole candidate sets per pass with narrow `select` projections and chain typed `ProgramRef` handles across steps, keeping query round-trips proportional to rule stages rather than candidate count.
- **Call-site waivers as design signal**: Record legitimate one-off exceptions at the offending call site with `verule-ignore-next-code-line <rule-id> -- <reason>` so unused or ambiguous waivers fail checks automatically, keeping path or symbol allowlists out of rule logic. When a rule accumulates repeated waivers, treat that churn as feedback to narrow the invariant, supply a missing behavior summary, or refactor the underlying module.
- **Actionable spans and explainable filters**: Anchor `at` on the narrowest span where an author fixes or intentionally waives the violation (one unambiguous primary span per line), and pass the cross-file causal chain in `basis`. Instrument rule-level TypeScript filtering branches with lazy `checkpoint` calls so `verule explain` traces why a candidate passed or was excluded.
- **Three-way rule verification**: Verify every rule through the SDK against a small fixture project covering three cases: (1) a **proved violation** at the exact `at` span with expected evidence, (2) a **valid sibling** that shares surface syntax yet satisfies the invariant, and (3) an **undetermined path** (unmodeled call or dynamic shape) that records a gap with zero false positives.
