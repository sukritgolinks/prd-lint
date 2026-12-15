export type Severity = "error" | "warning" | "info";

export interface Finding {
  rule: RuleId;
  severity: Severity;
  /** 1-based line number, or 0 for findings about the whole document. */
  line: number;
  message: string;
}

export type RuleId =
  | "missing-section"
  | "placeholder"
  | "vague-term"
  | "unmeasurable-goal"
  | "hedge"
  | "long-sentence";

export interface LintResult {
  findings: Finding[];
  score: number;
  sections: SectionKind[];
}

export type SectionKind = "problem" | "goals" | "non-goals" | "users" | "requirements" | "risks";

interface SectionSpec {
  kind: SectionKind;
  label: string;
  severity: Severity;
  why: string;
  match: RegExp;
}

// Order matters: "non-goals" must be checked before "goals",
// because a "Non-goals" heading also contains the word "goal".
const SECTIONS: SectionSpec[] = [
  {
    kind: "non-goals",
    label: "Non-goals",
    severity: "warning",
    why: "Say what you are not doing, so scope doesn't creep.",
    match: /non[- ]?goals?|out of scope|not doing|anti[- ]?goals?/i,
  },
  {
    kind: "problem",
    label: "Problem",
    severity: "error",
    why: "Explain the problem and why it matters before the solution.",
    match: /problem|background|context|\bwhy\b|motivation|opportunity/i,
  },
  {
    kind: "goals",
    label: "Goals / success metrics",
    severity: "error",
    why: "Define how you'll know this worked.",
    match: /goals?|objectives?|success|metrics?|kpis?|outcomes?/i,
  },
  {
    kind: "users",
    label: "Users",
    severity: "warning",
    why: "Name who this is for.",
    match: /users?|personas?|audience|customers?|\bwho\b/i,
  },
  {
    kind: "requirements",
    label: "Requirements",
    severity: "error",
    why: "List what has to be true for this to ship.",
    match: /requirements?|scope|solution|proposal|spec|user stor(y|ies)|features?/i,
  },
  {
    kind: "risks",
    label: "Risks / open questions",
    severity: "warning",
    why: "Surface what could go wrong or is still undecided.",
    match: /risks?|open questions?|questions|assumptions?|dependenc(y|ies)|unknowns?/i,
  },
];

const PLACEHOLDER =
  /\b(TODO|TBD|TBA|FIXME|XXX)\b|\?\?\?|lorem ipsum|\[(insert|placeholder|link|name)[^\]]*\]/i;

const VAGUE_TERMS = [
  "fast",
  "quickly",
  "easy",
  "easily",
  "simple",
  "intuitive",
  "seamless",
  "seamlessly",
  "user-friendly",
  "robust",
  "scalable",
  "efficient",
  "better",
  "improved?",
  "enhanced?",
  "optimi[sz]ed?",
  "best-in-class",
  "world-class",
  "delightful",
  "modern",
  "powerful",
  "flexible",
  "various",
  "several",
  "a lot of",
  "etc\\.?",
];
const VAGUE = new RegExp(`\\b(${VAGUE_TERMS.join("|")})(?=\\W|$)`, "gi");

const HEDGES =
  /\b(maybe|perhaps|probably|hopefully|might|ideally|we think|we hope|should be able to|kind of|sort of)\b/gi;

const HAS_NUMBER = /\d/;
const LONG_SENTENCE_WORDS = 35;

const WEIGHTS: Record<Severity, number> = { error: 10, warning: 3, info: 1 };

interface Line {
  number: number;
  text: string;
  section: SectionKind | null;
}

function classifyHeading(heading: string): SectionKind | null {
  return SECTIONS.find((s) => s.match.test(heading))?.kind ?? null;
}

/** Splits markdown into prose lines tagged with the section they belong to. Skips code blocks. */
function readLines(markdown: string): { lines: Line[]; sections: Set<SectionKind> } {
  const lines: Line[] = [];
  const sections = new Set<SectionKind>();
  let section: SectionKind | null = null;
  let inCode = false;

  markdown.split(/\r?\n/).forEach((text, i) => {
    if (/^\s*(```|~~~)/.test(text)) {
      inCode = !inCode;
      return;
    }
    if (inCode) return;

    const heading = /^\s{0,3}#{1,6}\s+(.*)$/.exec(text);
    if (heading) {
      section = classifyHeading(heading[1] ?? "");
      if (section) sections.add(section);
      return;
    }
    lines.push({ number: i + 1, text, section });
  });

  return { lines, sections };
}

function stripInlineCode(text: string): string {
  return text.replace(/`[^`]*`/g, "").replace(/\]\([^)]*\)/g, "]");
}

function unique(values: string[]): string[] {
  return [...new Set(values.map((v) => v.toLowerCase()))];
}

export function lint(markdown: string): LintResult {
  const { lines, sections } = readLines(markdown);
  const findings: Finding[] = [];

  for (const spec of SECTIONS) {
    if (!sections.has(spec.kind)) {
      findings.push({
        rule: "missing-section",
        severity: spec.severity,
        line: 0,
        message: `No "${spec.label}" section. ${spec.why}`,
      });
    }
  }

  for (const { number, text, section } of lines) {
    const prose = stripInlineCode(text);
    if (!prose.trim()) continue;

    const placeholder = PLACEHOLDER.exec(prose);
    if (placeholder) {
      findings.push({
        rule: "placeholder",
        severity: "error",
        line: number,
        message: `Unfinished placeholder "${placeholder[0]}". Fill it in before review.`,
      });
    }

    const vague = unique(prose.match(VAGUE) ?? []);
    if (vague.length > 0) {
      findings.push({
        rule: "vague-term",
        severity: "warning",
        line: number,
        message: `Vague: ${vague.map((v) => `"${v}"`).join(", ")}. Replace with something you could test.`,
      });
    }

    const isListItem = /^\s*([-*+]|\d+[.)])\s+/.test(prose);
    if (section === "goals" && isListItem && !HAS_NUMBER.test(prose)) {
      findings.push({
        rule: "unmeasurable-goal",
        severity: "warning",
        line: number,
        message: "Goal has no number. Add a target, a baseline or a date.",
      });
    }

    const hedges = unique(prose.match(HEDGES) ?? []);
    if (hedges.length > 0) {
      findings.push({
        rule: "hedge",
        severity: "info",
        line: number,
        message: `Hedging: ${hedges.map((h) => `"${h}"`).join(", ")}. Commit, or move it to open questions.`,
      });
    }

    for (const sentence of prose.split(/(?<=[.!?])\s+/)) {
      const words = sentence.split(/\s+/).filter(Boolean).length;
      if (words > LONG_SENTENCE_WORDS) {
        findings.push({
          rule: "long-sentence",
          severity: "info",
          line: number,
          message: `${words}-word sentence. Split it so it can be skimmed.`,
        });
      }
    }
  }

  findings.sort((a, b) => a.line - b.line);

  const penalty = findings.reduce((sum, f) => sum + WEIGHTS[f.severity], 0);
  return {
    findings,
    score: Math.max(0, 100 - penalty),
    sections: [...sections],
  };
}
