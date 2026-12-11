---
name: plan-audit
description: "Audit a ce-plan implementation plan for what it will cost to execute, and optionally fix its unit sizing. Use after ce-plan has finished and handed off, before ce-work runs, or when a plan's units look large."
disable-model-invocation: true
---

# Plan Audit

Run this on an implementation-ready plan after `ce-plan` and before `ce-work`. `ce-plan` must finish first: never start this skill between its plan write, its document review and its handoff menu. If the plan request already asked for implementation, `ce-plan` skips the menu and starts `ce-work` at once. Ask for the plan alone to leave room for this audit.

Do not run it while `ce-work` executes the plan. It does not judge if the plan is correct. `ce-doc-review` does that. It judges what the plan will cost to run.

## Why size matters

An agent re-reads its whole context every turn. A unit's cost is about its turns multiplied by its average context, and context grows with every file and command output. So work that goes to workers costs less as several short units than as one long unit.

The orchestrator's context is the most expensive one in a run. `ce-work` keeps authoritative verification and commits there. It also runs a one-unit plan and every chained unit there by default. A chained unit has no other unit in its dependency layer to run beside. Only independent units go to fresh workers, in parallel waves. A wave costs more tokens in total, but it keeps that work out of the orchestrator's context.

## What this skill leaves to others

- **Dispatch and parallel waves.** `ce-work` decides layers, file contention, shared surfaces, worker caps, worker models and batching of small units at dispatch. Do not count parallel units or predict waves.
- **Plan correctness and generic unit quality.** `ce-plan` deepening and `ce-doc-review` cover vague units, missing paths, test categories and U-ID stability.

## Input

Take the plan path from the argument. Otherwise use the newest `*.md` or `*.html` file in `<root>/plans/`. `<root>` is `docs_root` from `.compound-engineering/config.yaml` (never `config.local.yaml`), or `docs` when that is unset. Map the headings first, then read only these sections:

- `## Implementation Units`: each `### U<N>.` unit and its Goal, Dependencies, Files, Approach, Execution note, Test scenarios and Verification. A plan that ships as several PRs groups its units under `### PR<N>:` headings, each with a `Waits on:` line. These headings are not units.
- `## Verification Contract`: the repo commands and gates. Unit `Verification` states outcomes, so commands live here.
- `## Goal Capsule`: its stop conditions and its execution profile, which says if the work ships as one PR or several.
- Any section a unit cites by ID, such as a KTD or an assumption. You cannot count files that a unit names only by reference.

## Unit signals

Note the signals on each unit. A signal is a reason the unit will run long, not a score.

| Signal | Threshold or cue |
|---|---|
| Many files | 10 or more edited files. This is `ce-work`'s own line for work that needs a plan. Count a conditional edit as edited. Do not count files the unit only reads or only regenerates. If `Files` is a predicate ("any file a failing test names"), flag `unbounded` and ask for a list. A unit that does not list every file it touches also loses `ce-work`'s cheaper worker model. |
| Runs inline | The unit is alone in its dependency layer, so no other unit can run beside it. This covers a one-unit plan and each link of a chain. `ce-work` runs it in the orchestrator's context. |
| Many test scenarios | More than 12 (provisional, no measured basis). A scenario is one assertable behaviour, so a bullet that names seven tests counts seven. A scenario deferred to a later unit counts on that unit, once. |
| Broad gate | The Verification Contract maps a full or integration suite to this unit, not a focused build, lint or single-package test. |
| Iterates until green | The unit fixes failures or reconciles a test surface, and the plan does not say which failures already exist on the base branch. Without that baseline the unit debugs inherited breakage and has no stop point. |
| Git, migration or deploy mechanics | Always orchestrator-bound. Weight a rebase by the commits it replays, not by conflicts you predict. |
| Expensive local check | A container-backed, corpus or long-running check that CI already runs. Propose to leave it to CI. Keep it local only if the user says so. |
| No failure bound | Neither the Execution note nor the Goal Capsule stop conditions limit retries, or a retry repeats the strategy that just failed. |

## Flags

A unit can carry any number of these flags.

- **`split`**: the unit has two or more signals other than Runs inline, or its Goal joins separate deliverables ("X, Y and Z" is the seam). Split along the deliverables. Split a chained unit only into independent pieces. Pieces that wait on each other still run inline and save nothing. Do not split below the size that repays a worker's ramp-up, because `ce-work` would batch the pieces again and `ce-plan` rejects micro-steps. For an orchestrator-bound unit with work a worker could do, move that work into its own unit and keep the orchestrator part small.
- **`orchestrator-bound`**: the unit cannot go to a worker, or it runs inline. Name the parts that still could go to a worker.
- **`truncate`**: a Verification Contract command for this unit runs a suite, generator, build or verbose CLI and prints all of its output. Propose the log-file form: write to a log, print one line on success, and `tail` the log only on failure. This always applies to orchestrator-bound units.
- **`unbounded-retry`**: propose the bound in the unit's Execution note. Allow one retry with a different strategy, then return the unit to the orchestrator.

## Plan-level findings

No single unit shows these costs. Report them above the table.

- **Repeated broad gates.** More than two units run the broad suite in the Verification Contract. Prove each unit with focused checks and run the broad suite once, at the end. A plan that ships as several PRs runs it once per PR group. Name the units that should drop to focused checks.
- **Missing preflight.** Nothing confirms generators, migration tools, integration access and the focused test commands before the first unit that needs them. Without that step, a worker finds the broken prerequisite and every unit that already ran pays for rework.
- **Missing baseline.** The plan does not record which checks already fail on the base branch. Every "iterates until green" unit inherits this gap.
- **Needless dependency.** A unit's `Dependencies` names a unit whose files and contracts it does not use. That forces serial work that `ce-work` would otherwise run in parallel, and it pulls the unit into the orchestrator's context. Name the edge to remove.

## Output

1. One line: which units are orchestrator-bound and which part of each could go to a worker.
2. Plan-level findings, one line each.
3. One table with these columns: unit, signals, flags, fix.
4. Nothing else.

## Apply mode

The plan file belongs to `ce-plan`. Apply mode only splits units. Every other finding stays a report for the user or for `ce-plan` deepening.

With `apply`, split each flagged unit in place and follow `ce-plan`'s rules:

- **Markdown only.** An HTML plan carries anchor IDs, TOC links and unit cards. Report its splits and do not edit the file.
- **Settled decisions stay.** If a split would change a decision labeled `session-settled:`, report it and do not split.
- **U-IDs stay stable.** The original unit keeps its U-ID and the first deliverable. Each new unit takes the next unused U-ID. Never renumber.
- **Move, never rewrite.** Each R-ID and each test scenario moves to exactly one of the new units. Keep the Goal, Requirements and Test scenarios text as it was.
- **Re-point.** Update every `Dependencies` entry that named the split unit, so it names the unit whose deliverable it uses. Give each new unit only the dependencies its own deliverable needs. Add a row to the Unit Index if the plan has one.
- **PR groups stay.** Put each new unit in the original unit's PR group, right after it. Do not edit `Waits on:` lines or add a second grouping.
- **Leave no trace.** Do not add audit notes, status fields, metadata, strikethrough or a "resolutions" layer.
- **Touch nothing else.** Dependencies between unsplit units, the Verification Contract, the Goal Capsule, Execution notes and the `Deferred / Open Questions` section stay as they are.

Then report a short diff summary and stop. The split happened after `ce-plan`'s document review, so tell the user to check the diff before `ce-work` runs.
