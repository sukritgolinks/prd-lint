import type { Review } from "./ai.ts";
import type { Finding, LintResult, Severity } from "./lint.ts";

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code: string) => (text: string) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : text);

const bold = paint("1");
const dim = paint("2");
const red = paint("31");
const yellow = paint("33");
const blue = paint("34");
const green = paint("32");
const magenta = paint("35");

const SEVERITY_STYLE: Record<Severity, (s: string) => string> = {
  error: red,
  warning: yellow,
  info: blue,
};

function gradeColor(score: number): (s: string) => string {
  if (score >= 85) return green;
  if (score >= 60) return yellow;
  return red;
}

function formatFinding(f: Finding): string {
  const where = f.line === 0 ? dim("doc ") : dim(`${String(f.line).padStart(4)}`);
  const severity = SEVERITY_STYLE[f.severity](f.severity.padEnd(7));
  return `  ${where}  ${severity} ${f.message} ${dim(f.rule)}`;
}

export function formatLint(file: string, result: LintResult): string {
  const out: string[] = ["", bold(file)];

  if (result.findings.length === 0) {
    out.push(green("  No problems found."));
  } else {
    out.push(...result.findings.map(formatFinding));
  }

  const count = (s: Severity) => result.findings.filter((f) => f.severity === s).length;
  const score = gradeColor(result.score)(bold(`${result.score}/100`));
  out.push(
    "",
    `  Score ${score}  ${red(`${count("error")} errors`)}, ${yellow(`${count("warning")} warnings`)}, ${blue(`${count("info")} notes`)}`,
    "",
  );
  return out.join("\n");
}

const VERDICT: Record<Review["verdict"], string> = {
  ready: green("Ready to build"),
  "needs-work": yellow("Needs another pass"),
  "not-ready": red("Not ready"),
};

const IMPACT: Record<Review["issues"][number]["severity"], (s: string) => string> = {
  high: red,
  medium: yellow,
  low: blue,
};

export function formatReview(review: Review): string {
  const out: string[] = [
    magenta(bold("  Claude's review")) + `  ${VERDICT[review.verdict]}`,
    "",
    `  ${review.summary}`,
    "",
  ];

  review.issues.forEach((issue, i) => {
    out.push(
      `  ${i + 1}. ${IMPACT[issue.severity](issue.severity.toUpperCase())} ${bold(issue.section)}: ${issue.issue}`,
      `     ${dim("→")} ${issue.suggestion}`,
    );
  });

  if (review.questions.length > 0) {
    out.push("", bold("  Questions to expect in the review"));
    out.push(...review.questions.map((q) => `  • ${q}`));
  }
  out.push("");
  return out.join("\n");
}
