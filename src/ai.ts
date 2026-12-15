import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";

export const MODEL = "claude-opus-5-5";

const ReviewSchema = z.object({
  verdict: z.enum(["ready", "needs-work", "not-ready"]),
  summary: z.string(),
  issues: z.array(
    z.object({
      severity: z.enum(["high", "medium", "low"]),
      section: z.string(),
      issue: z.string(),
      suggestion: z.string(),
    }),
  ),
  questions: z.array(z.string()),
});

export type Review = z.infer<typeof ReviewSchema>;

const SYSTEM = `You review product requirement documents (PRDs) the way a sharp senior PM and a skeptical engineering lead would in a spec review.

A separate linter already flags vague words, goals without numbers, missing headings and TODOs. Don't repeat those. Look for what a linter can't see:
- a problem that isn't backed by evidence, or a solution that doesn't follow from the problem
- requirements an engineer couldn't build or a tester couldn't verify
- missing edge cases, failure states, permissions, migration or rollout plans
- hidden dependencies, scope that quietly grows, and alternatives nobody considered
- success metrics that could move for reasons unrelated to the feature

Be specific: quote or point to the part of the doc you mean. Give at most 8 issues, most important first. Each suggestion should be something the author can do today.
"questions" are the 3 to 5 questions you'd ask in the review meeting.
Verdict: "ready" if an engineering team could start this week, "needs-work" if it needs a revision pass, "not-ready" if the problem or scope is still unsettled.`;

export async function review(markdown: string): Promise<Review> {
  const client = new Anthropic();

  const response = await client.beta.messages
    .parse({
      model: MODEL,
      // If the model declines, the API retries on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      max_tokens: 16000,
      output_config: {
        effort: "high",
        format: betaZodOutputFormat(ReviewSchema),
      },
      system: SYSTEM,
      messages: [{ role: "user", content: `<prd>\n${markdown}\n</prd>` }],
    })
    .catch((error: unknown) => {
      // Errors that aren't API errors happen before any request is sent: no credentials.
      if (error instanceof Anthropic.APIError) throw error;
      throw new Error(
        "--ai needs Anthropic credentials. Set ANTHROPIC_API_KEY, or run `ant auth login`.",
      );
    });

  if (response.stop_reason === "refusal") {
    throw new Error("Claude declined to review this document.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new Error("Claude's review was cut off. Try a shorter document.");
  }
  if (!response.parsed_output) {
    throw new Error("Claude's review couldn't be read. Try again.");
  }
  return response.parsed_output;
}
