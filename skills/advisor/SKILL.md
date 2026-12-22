---
name: advisor
description: >-
  Consult a stronger read-only model (Gemini Carbon) for critical design,
  database, security, or concurrency decisions without switching the active
  session model or clearing its prompt cache. Use mid-task at hard decision
  forks or after two stuck attempts, not for routine edits or post-commit
  reviews.
---

# Advisor

Get a short, read-only second opinion from a stronger model while keeping your current session on its warm prompt cache.

## When to use

- Database schema, indexing, migration, or locking decisions.
- Auth, security, or concurrency forks where a wrong choice causes rework.
- Ambiguous architecture choices with real long-term tradeoffs.
- Two failed attempts at the same bug or error.

Do not use this skill for routine edits, simple lookups, or post-commit code reviews. Use `/cross-review` after committing a ticket.

## Steps

1. Write a tight brief. Do not paste the whole conversation history. Include:
   - The exact decision or blocker in 1 to 2 sentences.
   - Constraints (scale posture, repo rules, settled user decisions).
   - The specific file paths, spec sections, or error output to inspect.
   - Any options you already considered.

2. Invoke a read-only subagent pinned to Carbon (or the strongest available reasoning model on other harnesses):
   - `TypeName`: `"research"`
   - `Role`: `"Design Advisor"`
   - `Model`: `"Gemini Carbon (High)"` (use `"Gemini Carbon (Medium)"` for smaller forks)
   - `Prompt`: your brief plus these instructions:
     - Stay strictly read-only. Inspect only the cited files and directly connected code.
     - Answer in under 400 words: state one recommended option, list the main tradeoffs in 2 to 4 short bullets, and call out concrete risks or missing invariants.

3. Stop calling tools and wait for the advisor's message without polling.

4. Apply the advice on your current model:
   - If the recommendation is an internal technical choice within settled requirements, proceed and note the key reason briefly.
   - If it changes user-facing behavior, scope, or adds significant complexity, summarize the choice in plain English for the user before coding.
