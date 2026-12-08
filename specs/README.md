# Specs

The web frontend is built **spec-first**: every feature starts as a written spec, then a technical plan,
then small tasks. Design (Pencil) and code are derived from the spec, never the other way round.

## Flow for one feature

```
spec.md  ──►  design (Pencil)  ──►  plan.md  ──►  tasks.md  ──►  code + tests
 WHAT/WHY       HOW IT LOOKS        HOW (tech)      STEPS          one task = one small PR/commit
```

1. **spec.md** — what and why, from the user's point of view. No frameworks, no components.
   User stories + acceptance criteria in Given/When/Then. Every criterion must be testable.
2. **Design** — screens and states for every story (empty, loading, error, success) in Pencil.
3. **plan.md** — how we build it: routes, components, state, API calls, error mapping, tests.
4. **tasks.md** — ordered checklist of small tasks, each with a "done when".
5. **Code** — one task at a time. Acceptance criteria become tests (unit or e2e).

A spec is **Draft** while it is being written, **Approved** once reviewed, and is updated
(not silently ignored) when the implementation teaches us something new.

## Layout

```
specs/
  _templates/          spec.md, plan.md, tasks.md to copy
  000-product/spec.md  the product: goal, users, MVP scope, non-goals
  001-auth/            one folder per feature, numbered in build order
  002-...
```

Start a feature: copy the three templates from `_templates/` into a new `NNN-name/` folder.
