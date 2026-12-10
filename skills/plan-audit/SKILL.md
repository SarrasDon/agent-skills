---
name: plan-audit
description: "Audit a ce-plan implementation plan for execution cost before ce-work runs: oversized or orchestrator-bound units, unbounded failure paths, verbose-output accumulation, repeated broad gates, and parallelism. Use after a plan is written, before implementation, or when a plan's units look large. Reports findings and can apply sizing fixes to the plan file."
---

# Plan Audit

Run on an implementation-ready plan after `ce-plan` and before `ce-work`. Never run it on a plan that `ce-work` is currently executing. This does **not** judge whether the plan is correct — `ce-doc-review` owns that. It judges what the plan will cost to run.

## Why size matters

An agent re-reads its entire context every turn, so a dispatch costs roughly turns × average context, and context grows with every file and command output it reads. Cost therefore grows faster than linearly with a unit's length: one long unit costs more than the same work done as several short ones. The orchestrator's own context is the most expensive in any run, so work that stays in the session costs more than the same work in a worker.

## Input

Plan path as an argument; otherwise the newest file in `docs/plans/`. Read `## Implementation Units` and `## Verification Contract`, plus any section a unit points at by name (a KTD checklist, an Assumptions entry) — you cannot count files a unit describes by reference otherwise. Skip the rest.

## Size signals

Note which of these each unit carries. A signal is a reason the unit will run long, not a score; several together make the case for a split.

- **Many files.** Count files the unit edits — exclude generated files it only regenerates and files it only reads; count a conditional edit ("only if X needs a change") as edited. If `Files:` is a predicate ("any file a failing test points at") rather than a list, flag `unbounded` — the plan should enumerate.
- **Many test scenarios.** A scenario is one assertable behaviour: a bullet naming seven tests counts seven, a bullet naming a test family counts its members (open the test file if you must). Scenarios deferred to a later unit belong to that unit; overlapping deferrals to the same unit count once.
- **Broad suite.** `Verification` runs a full or integration suite rather than a targeted build, vet, or single-package test.
- **Iterates until green** (fix failures, reconcile a test surface). Strongest when the plan does not state which failures already exist on clean `origin/main`: with no baseline the unit debugs inherited breakage as its own and has no point at which it knows to stop. Skip when the git signal applies — mechanics already imply iteration.
- **Git, migration, or deploy mechanics.** Heavier for every commit the rebase can pause on; count commits replayed, not predicted conflicts — a conflict-free autosquash is one command, not one stop per commit. Always orchestrator-bound.
- **Expensive local check CI already covers** — container-backed, corpus, or long-running. Local checks should be the focused static, generator, and query-shape ones; propose deferring the expensive evidence to CI and say so in the unit's `Verification`. Keeping it local needs an explicit user override.
- **Unbounded failure path.** No stated retry limit, or a retry that repeats the strategy that just failed. A bounded path is one retry with a materially different approach, then the slice returns to the orchestrator. Chained recovery dispatches (`retry`, then `reclaimed`, then `execute-now`) are the same unit paid for three times at full context.

## Verdicts

Four independent flags, not one enum. A unit may carry all four.

- **`split`** — the unit carries several signals, or its title or Goal joins several deliverables ("X, Y and Z" is the seam). Split along the deliverables. An orchestrator-bound unit with a dispatchable interior (run the suite in session, fix clusters in workers, fold in session) is split too: pull the workers out and keep the session part small.
- **`truncate`** — `Verification` or `Approach` runs a suite, generator, build, or verbose CLI with untruncated output. Propose the log-file form: write to a log, echo on success, `tail` only on failure. Always applies to orchestrator-bound units.
- **`orchestrator-bound`** — cannot be dispatched. Name which parts could still go to a worker.
- **`unbounded-retry`** — no bound on failure. Propose the bound: one retry with a different strategy, then hand back.

## Parallelism

Read `Dependencies:`. Two units can run in parallel only when neither depends on the other and they share no file. Report how many units are parallelisable. If the chain is strictly serial, say so and do not flag file contention — it costs nothing when nothing could have run side by side anyway.

## Plan-level findings

Two costs no single unit shows. Report them above the table — either one outweighs any individual unit's flags.

- **Repeated broad gates.** Count the units whose `Verification` runs the broad suite. More than two is one gate placed wrong, not N independent costs: prove each slice with focused checks, review once the core is assembled, then one remediation pass and one final gate. Say which units should drop to focused checks.
- **Missing preflight.** Generators, migration tooling, integration access, and the focused test commands are confirmed once, before any unit that depends on them dispatches. Without that, a broken prerequisite is discovered inside a worker and paid for as rework across every unit that already ran.

## Output

Headline first: which units are orchestrator-resident, and for a unit with a dispatchable interior, which part. Then plan-level findings, if any. Then one table — unit, signals, flags, one-line reason. Then proposed edits. Nothing else.

## Apply mode

With `apply`, edit the plan in place: split flagged units into lettered sub-units keeping the U-ID prefix (`U4a`, `U4b`) and carrying dependencies forward; rewrite verbose commands to the log-file form. Never alter a unit's Goal, Requirements, or Test Scenarios. Report a diff summary and stop.
