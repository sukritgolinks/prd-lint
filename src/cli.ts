#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { review } from "./ai.ts";
import { lint } from "./lint.ts";
import { formatLint, formatReview } from "./report.ts";

const HELP = `Usage: prd-lint <file.md> [more files...] [options]

Checks product specs for vague language, goals without numbers,
missing sections and leftover TODOs.

Options:
  --ai        Also get a review from Claude (needs Anthropic credentials)
  --json      Print results as JSON
  -h, --help  Show this help

Exits with code 1 when any file has errors, so it works in CI.`;

async function main(): Promise<number> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      ai: { type: "boolean", default: false },
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (values.help || positionals.length === 0) {
    console.log(HELP);
    return values.help ? 0 : 2;
  }

  let failed = false;
  const jsonOut: unknown[] = [];

  for (const file of positionals) {
    let markdown: string;
    try {
      markdown = readFileSync(file, "utf8");
    } catch {
      console.error(`prd-lint: can't read ${file}`);
      failed = true;
      continue;
    }

    const result = lint(markdown);
    if (result.findings.some((f) => f.severity === "error")) failed = true;

    const aiReview = values.ai ? await review(markdown) : undefined;

    if (values.json) {
      jsonOut.push({ file, ...result, review: aiReview });
    } else {
      console.log(formatLint(file, result));
      if (aiReview) console.log(formatReview(aiReview));
    }
  }

  if (values.json) console.log(JSON.stringify(jsonOut, null, 2));
  return failed ? 1 : 0;
}

main().then(
  (code) => process.exit(code),
  (error: unknown) => {
    if (error instanceof Anthropic.AuthenticationError) {
      console.error(
        "prd-lint: Anthropic credentials are missing or invalid. Set ANTHROPIC_API_KEY.",
      );
    } else if (error instanceof Anthropic.RateLimitError) {
      console.error("prd-lint: rate limited by the Anthropic API. Try again in a minute.");
    } else if (error instanceof Anthropic.APIError) {
      console.error(`prd-lint: Anthropic API error ${error.status}: ${error.message}`);
    } else {
      console.error(`prd-lint: ${error instanceof Error ? error.message : String(error)}`);
    }
    process.exit(2);
  },
);
