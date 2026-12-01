# Change Notes Convention

Every task writes **ONE new file** `docs/changes/<task-id>.md` (for example `T-303p.md`) with the following sections:

## Progress
What was done and verified, with exit codes.

## Decisions
Each decision with a short title, the decision, and the reason; no numbers.

## Tests
New test names added by the task.

## Limitations
Known limitations or follow-up work.

---

Agents **must not** edit the Progress table (section 14) or Decisions table (section 15) in `AGENTS.md`, nor the status lines in `TASKS.md`. The owner updates those at merge time.

The `npm run docs:log` script concatenates all `docs/changes/*.md` files in task-id order into `docs/PROJECT-LOG.md`, numbering decisions automatically (D-001, D-002, ...) and printing the counts of progress entries and decisions.