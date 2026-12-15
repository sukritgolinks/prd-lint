# prd-lint

**A linter for product specs.** Run it on a PRD before you share it. It flags what makes a spec review go sideways: vague words, goals you can't measure, missing sections and leftover TODOs. Add `--ai` to get a second opinion from Claude on what a linter can't catch.

```
$ prd-lint examples/sample-prd.md
examples/sample-prd.md
  doc   warning No "Non-goals" section. Say what you are not doing, so scope doesn't creep. missing-section
  doc   warning No "Users" section. Name who this is for. missing-section
  doc   warning No "Risks / open questions" section. Surface what could go wrong or is still undecided. missing-section
     5  error   Unfinished placeholder "TODO". Fill it in before review. placeholder
     5  info    Hedging: "we think". Commit, or move it to open questions. hedge
     9  warning Vague: "fast", "intuitive". Replace with something you could test. vague-term
     9  warning Goal has no number. Add a target, a baseline or a date. unmeasurable-goal
    11  warning Vague: "improve". Replace with something you could test. vague-term
    11  warning Goal has no number. Add a target, a baseline or a date. unmeasurable-goal
    16  warning Vague: "seamlessly", "various", "etc.". Replace with something you could test. vague-term
    16  info    Hedging: "should be able to". Commit, or move it to open questions. hedge
    17  info    Hedging: "we hope". Commit, or move it to open questions. hedge
    17  info    38-word sentence. Split it so it can be skimmed. long-sentence
    22  error   Unfinished placeholder "[name]". Fill it in before review. placeholder

  Score 52/100  2 errors, 8 warnings, 4 notes
```

## Why

Most comments on a first-draft PRD are the same handful: *"What does 'fast' mean?"*, *"How will we know this worked?"*, *"What's out of scope?"* They're cheap to catch before the review meeting and expensive to catch in it. `prd-lint` catches them in under a second, and can run in CI on a `docs/` folder the same way ESLint runs on code.

## Install

Needs Node 22.18 or later.

```bash
npm install -g github:sukritgolinks/prd-lint
prd-lint my-spec.md
```

Or run it from a clone:

```bash
git clone https://github.com/sukritgolinks/prd-lint && cd prd-lint
npm install
npm run demo
```

## What it checks

| Rule | Severity | Flags |
| --- | --- | --- |
| `missing-section` | error / warning | No Problem, Goals or Requirements section (errors), or no Non-goals, Users or Risks section (warnings). Headings are matched loosely, so "Background", "Success metrics" and "Out of scope" all count. |
| `placeholder` | error | `TODO`, `TBD`, `FIXME`, `???`, `[name]`, `[insert …]`, lorem ipsum |
| `unmeasurable-goal` | warning | A bullet under Goals with no number in it: no target, baseline or date |
| `vague-term` | warning | Words you can't test: *fast, easy, intuitive, seamless, robust, scalable, improve, various, etc.* |
| `hedge` | info | *maybe, probably, we think, we hope, should be able to*: commit to it, or move it to open questions |
| `long-sentence` | info | Sentences over 35 words |

Code blocks and `inline code` are skipped. Each finding costs points (errors 10, warnings 3, notes 1) off a score out of 100.

## Claude review

```bash
export ANTHROPIC_API_KEY=...   # or: ant auth login
prd-lint my-spec.md --ai
```

This sends the spec to Claude Opus 5.5, which reviews it the way a senior PM and a skeptical engineering lead would. It's told to skip what the linter already flags. It looks for requirements nobody could test, missing edge cases and rollout plans, hidden dependencies, and metrics that could move for unrelated reasons. You get back:

- a verdict: *ready to build*, *needs another pass* or *not ready*
- up to 8 issues, most important first, each with a suggested fix
- the 3 to 5 questions you should expect in the review meeting

The response is checked against a Zod schema, so `--json` output is safe to feed into other tools.

## Use in CI

`prd-lint` exits with code 1 when any file has an error, so it can gate pull requests that touch specs:

```bash
npx prd-lint docs/specs/*.md
```

`--json` prints machine-readable results for bots and dashboards.

## Development

```bash
npm test        # rule tests (node:test, no build step)
npm run check   # typecheck + formatting + tests
npm run build   # compile to dist/
```

Written in TypeScript and run directly by Node's built-in type stripping. The rules live in [`src/lint.ts`](src/lint.ts) and the Claude review in [`src/ai.ts`](src/ai.ts).

## License

MIT
