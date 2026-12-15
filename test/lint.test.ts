import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { lint, type RuleId } from "../src/lint.ts";

const rulesAt = (markdown: string, rule: RuleId) =>
  lint(markdown)
    .findings.filter((f) => f.rule === rule)
    .map((f) => f.line);

const COMPLETE = `# Spec
## Problem
Support tickets about exports doubled in Q3.
## Goals
- Cut export tickets by 40% by March
## Non-goals
- Redesigning the reports page
## Users
Workspace admins.
## Requirements
1. Exports finish in under 30 seconds for 10k rows.
## Risks
Large workspaces may hit the API rate limit.
`;

describe("lint", () => {
  it("gives a complete, concrete spec a perfect score", () => {
    const result = lint(COMPLETE);
    assert.deepEqual(result.findings, []);
    assert.equal(result.score, 100);
  });

  it("reports each missing section once, as a whole-document finding", () => {
    const missing = lint("# Title\nJust some notes.\n").findings.filter(
      (f) => f.rule === "missing-section",
    );
    assert.equal(missing.length, 6);
    assert.ok(missing.every((f) => f.line === 0));
  });

  it("does not count a Non-goals heading as Goals", () => {
    const result = lint("## Non-goals\n- Mobile\n");
    assert.ok(result.sections.includes("non-goals"));
    assert.ok(!result.sections.includes("goals"));
  });

  it("flags goals without a number, and only inside the goals section", () => {
    const md = "## Goals\n- Delight users\n- Reach 50 signups\n## Requirements\n- Delight users\n";
    assert.deepEqual(rulesAt(md, "unmeasurable-goal"), [2]);
  });

  it("flags placeholders as errors", () => {
    const md = "## Problem\nTBD\nOwner: [insert name]\nWhat about ???\n";
    assert.deepEqual(rulesAt(md, "placeholder"), [2, 3, 4]);
  });

  it("matches vague words only as whole words", () => {
    assert.deepEqual(rulesAt("Make it fast.\nWe ate breakfast.\n", "vague-term"), [1]);
  });

  it("ignores code blocks and inline code", () => {
    const md = "```\nTODO: fast easy\n```\nRun `make fast` to build.\n";
    assert.deepEqual(rulesAt(md, "placeholder"), []);
    assert.deepEqual(rulesAt(md, "vague-term"), []);
  });

  it("finds the planted problems in the example PRD", () => {
    const result = lint(readFileSync("examples/sample-prd.md", "utf8"));
    const rules = new Set(result.findings.map((f) => f.rule));
    for (const rule of [
      "missing-section",
      "placeholder",
      "vague-term",
      "unmeasurable-goal",
      "hedge",
      "long-sentence",
    ] as const) {
      assert.ok(rules.has(rule), `expected a ${rule} finding`);
    }
    assert.ok(result.score < 60);
  });
});
