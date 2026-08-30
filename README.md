# SQL Pattern Lab

A guided SQL interview-practice workspace for data engineering roles. It teaches the full problem-solving loop—not only the final query:

**Understand → Clarify → Recognize → Plan → Write → Validate → Optimize → Explain**

## What it includes

- Categorized SQL problems built around recurring interview patterns
- Separate **Current Practice** and **Expanded Library** progress
- Learning Mode with pattern clues and progressive hints
- Interview Mode with hidden patterns, limited assistance, and a timer
- Sample tables and an in-browser read-only SQL evaluator
- Result-based validation that accepts different correct query approaches
- Query-planning workspace focused on grain, joins, filters, aggregation, windows, ties, and NULLs
- Pre-submission checklist for correctness, SQL quality, and edge cases
- Pattern Recognition Center with clue-to-pattern mapping drills
- Dashboard for attempts, independent solves, hint-assisted solves, and mistake trends
- Automatic draft, plan, and progress saving in the browser

## Included practice patterns

- Top-N per group
- Latest row per entity
- Running totals
- Anti-joins
- Deduplication
- Percentage of total
- Sessionization
- Join-multiplication prevention

## Tech stack

- React 19
- TypeScript
- Vinext / Vite
- Tailwind CSS
- Shadcn UI primitives
- SQL.js for isolated browser-side query execution
- Cloudflare-compatible Sites deployment

## Run locally

Requirements:

- Node.js 22.13 or newer
- npm

```bash
npm install
npm run dev
```

Then open the local URL shown in the terminal.

## Validation behavior

The evaluator creates a fresh in-memory database for each run. Submitted SQL is restricted to one read-only `SELECT` or `WITH` statement. Validation checks:

- Output columns
- Row count
- Missing and unexpected rows
- Duplicate rows
- Values and numeric tolerance
- Required ordering
- Common grain, join, and filtering mistakes

## Progress storage

Practice progress, query drafts, planning notes, and completion status are saved locally in the browser. Clearing browser storage resets this local progress.

## Build

```bash
npm run lint
npm run build
```

## Project status

The repository contains the first complete release with eight validated practice problems. Additional patterns and server-backed features can be added without changing the Current Practice sequence.
