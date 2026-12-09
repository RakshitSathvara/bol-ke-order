import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ASSISTANT_MODEL, ASSISTANT_SYSTEM_PROMPT, understoodSchema, type Screen, type Understood } from "@/domain/assistant";
import { ParseError, toParseError, type ParseClient } from "./parseOrder";

/**
 * What the shopkeeper's words mean: which helper, which action, about what.
 * Hides Claude behind one function. Nothing here acts: lib/assistant checks
 * the answer and looks up the real numbers.
 */

export type UnderstandInput = {
  transcript: string;
  screen: Screen;
  today: string;
  recent: string[];
  asked: { question: string; options: string[] } | null;
  waiting_for_yes: string | null;
  bill: string[] | null;
  agencies: string[];
  stock: { label: string; unit: string }[];
};

export interface Understander {
  understand(input: UnderstandInput): Promise<Understood>;
}

const numbered = (all: string[]) => all.map((one, index) => `${index + 1}. ${one}`);

export function claudeUnderstander(options: {
  apiKey: string;
  /** Only for a key that is not tied to one workspace. */
  workspaceId?: string;
  client?: ParseClient;
}): Understander {
  const client: ParseClient =
    options.client ??
    new Anthropic({
      apiKey: options.apiKey,
      timeout: 12_000,
      maxRetries: 1,
      defaultHeaders: options.workspaceId ? { "anthropic-workspace-id": options.workspaceId } : undefined,
    });
  return {
    async understand({ stock, agencies, asked, ...input }) {
      // What changes rarely comes first and is cached: the prompt, then the shop's own list.
      const shop = JSON.stringify({
        agencies: numbered(agencies),
        stock: numbered(stock.map((item) => `${item.label} (${item.unit})`)),
      });
      const said = JSON.stringify({
        ...input,
        asked: asked && { question: asked.question, options: numbered(asked.options) },
      });
      let message;
      try {
        message = await client.beta.messages.parse({
          model: ASSISTANT_MODEL,
          max_tokens: 4000,
          // A short reading task, answered while he waits.
          output_config: { effort: "low", format: betaZodOutputFormat(understoodSchema) },
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: [{ type: "text", text: ASSISTANT_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
          messages: [
            {
              role: "user",
              content: [
                { type: "text", text: shop, cache_control: { type: "ephemeral" } },
                { type: "text", text: said },
              ],
            },
          ],
        });
      } catch (error) {
        throw toParseError(error);
      }
      if (message.stop_reason === "refusal") throw new ParseError("refused");
      if (message.stop_reason === "max_tokens") throw new ParseError("truncated");
      if (!message.parsed_output) throw new ParseError("vendor");
      return message.parsed_output;
    },
  };
}
