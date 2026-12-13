# Bolo Register

Voice-first ANC register for ASHA workers (React 19 + TypeScript + Vite, plain CSS, Vitest). `npm test`, `npm run build`, `npm run dev`. Research and design notes: `finals-plan.md`.

## Plans: "execute latest plan"

Major plans live in `plans/`, one file each, named `YYYY-MM-DD-HHMM-<slug>.md`, with a `Status:` line near the top: `draft`, `approved`, `in progress` or `done`.

When the user says **"execute latest plan"**:
1. Open the newest file in `plans/` (by the date and time in its name) whose status is `approved`, or `in progress` to resume one that stopped. Never execute a `draft`. If an **older** plan is still `in progress`, stop and ask the user first: it may be running in another conversation in this same folder.
2. Set its status to `in progress` and follow it step by step, including its ground rules (branch, model, commits, keys).
3. Tick each step off in the file (`- [x]`) when its check passes; write down anything skipped and why.
4. Set its status to `done` at the end and report what works and what was skipped.

When planning, write the approved plan as a new file in `plans/` this way, so the user can run it in a fresh conversation with "execute latest plan".

## Amends: "execute latest amend"

Small changes (a wording fix, one bug, a tweak to one screen: roughly under 20 minutes and a few files) don't get a full plan. They go in `plans/amends/` as a short file named `YYYY-MM-DD-HHMM-<slug>.md` with a `Status:` line (`approved`, `in progress`, `done`) and only: what to change and why, the files, the branch, and one check.

When the user says **"execute latest amend"**:
1. Open the newest file in `plans/amends/` whose status is `approved` (or `in progress` to resume). Same safety rule as plans: if a plan or an older amend is still `in progress`, stop and ask the user first.
2. Make the change, run its check plus `npm test` and `npm run build`, commit on the branch it names, push that branch.
3. Set its status to `done` and report in a few lines.

When the user asks for a change, decide: a plan for anything bigger or riskier, an amend for a small change. Say which one you wrote.

## Rules
- Keys go only in `.env` (git-ignored) or the hosting dashboard, typed by the user. Never commit `.env` or `.data/`.
- Demo logins are in `src/data/demoUsers.ts`. The demo never dials real 102/108.
- Commit only on the branch the plan names; the user merges to `main` themselves.
