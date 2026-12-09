import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  PARSE_MODEL,
  PARSE_SYSTEM_PROMPT,
  parsedOrderSchema,
} from "@/domain/prompts";
import type { OrderLine, ParsedOrder } from "@/domain/schema";

/**
 * Transcript to order lines. Hides Claude behind one function so a fallback
 * or a mock is a one-file swap. The caller validates the result in code
 * (lib/parse/validate.ts); nothing here decides what is sent.
 */

export type CatalogueCandidate = {
  catalogue_item_id: string;
  label: string;
  score: number;
};

/** A line already on the order, as the model is told about it. */
export type CurrentLine = OrderLine & {
  /** Still waiting on the shopkeeper: it has an open question, or no catalogue match. */
  unresolved?: boolean;
};

export type ParseOrderInput = {
  transcript: string;
  /** Lines already on this order, so a correction or a removal can point at one. */
  currentLines: CurrentLine[];
  /** The shop's previous order, so "wahi jo pichhli baar" resolves. */
  lastOrderLines: OrderLine[];
  /** Top five catalogue candidates for each noun phrase, from the matcher. */
  candidates: Record<string, CatalogueCandidate[]>;
};

export type ParseErrorCode =
  | "credit" // prepaid credit has run out
  | "key" // wrong or missing key
  | "rate_limit"
  | "timeout"
  | "refused" // the model declined the request
  | "truncated" // output hit max_tokens
  | "vendor"; // anything else

export class ParseError extends Error {
  constructor(
    readonly code: ParseErrorCode,
    readonly status?: number,
    /** Vendor's error message, for server logs only. Never sent to the client. */
    readonly detail?: string,
  ) {
    super(`parse failed: ${code}${status ? ` (${status})` : ""}`);
    this.name = "ParseError";
  }
}

export interface OrderParser {
  parseOrder(input: ParseOrderInput): Promise<ParsedOrder>;
}

/** The slice of the SDK this adapter uses; tests pass a fake. */
export type ParseClient = {
  beta: { messages: Pick<Anthropic["beta"]["messages"], "parse"> };
};

/** Keeps only the fields the model needs; no shop names or phone numbers. */
function slimLine(line: CurrentLine) {
  return {
    brand: line.brand,
    item: line.item,
    variant: line.variant,
    pack_size: line.pack_size,
    quantity: line.quantity,
    unit: line.unit,
    catalogue_item_id: line.catalogue_item_id,
    // Sent only when true, so most lines look exactly as they did before.
    ...(line.unresolved ? { unresolved: true } : {}),
  };
}

export function toParseError(error: unknown): ParseError {
  if (error instanceof ParseError) return error;
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return new ParseError("timeout");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new ParseError("rate_limit", 429);
  }
  if (
    error instanceof Anthropic.AuthenticationError ||
    error instanceof Anthropic.PermissionDeniedError
  ) {
    return new ParseError("key", error.status);
  }
  if (error instanceof Anthropic.PaymentRequiredError) {
    return new ParseError("credit", 402);
  }
  if (error instanceof Anthropic.BadRequestError) {
    // A drained prepaid balance comes back as a 400 that mentions the balance.
    return new ParseError(
      /credit balance/i.test(error.message) ? "credit" : "vendor",
      400,
      error.message.slice(0, 400),
    );
  }
  if (error instanceof Anthropic.APIError) {
    return new ParseError("vendor", error.status, error.message.slice(0, 400));
  }
  return new ParseError("vendor");
}

export function claudeOrderParser(options: {
  apiKey: string;
  /** Only for a key that is not tied to one workspace. */
  workspaceId?: string;
  client?: ParseClient;
  model?: string;
  /**
   * "between_tools" switches extended thinking off (Claude Sonnet 5.5 only).
   * Left unset, the model decides how much to think.
   */
  thinking?: "between_tools";
}): OrderParser {
  const client: ParseClient =
    options.client ??
    // One retry, then the route falls back to showing the raw transcript.
    new Anthropic({
      apiKey: options.apiKey,
      timeout: 12_000,
      maxRetries: 1,
      defaultHeaders: options.workspaceId
        ? { "anthropic-workspace-id": options.workspaceId }
        : undefined,
    });
  const model = options.model ?? PARSE_MODEL;

  return {
    async parseOrder({ transcript, currentLines, lastOrderLines, candidates }) {
      // The transcript travels inside a JSON value, as data, never as prompt text.
      const payload = JSON.stringify({
        transcript,
        current_lines: currentLines.map(slimLine),
        last_order_lines: lastOrderLines.map(slimLine),
        candidates,
      });

      let message;
      try {
        message = await client.beta.messages.parse({
          model,
          max_tokens: 4000,
          // Short, mechanical extraction: low effort keeps it fast. Raise it only
          // if the phrase set shows it helps.
          output_config: {
            effort: "low",
            format: betaZodOutputFormat(parsedOrderSchema),
          },
          ...(options.thinking ? { thinking: { type: options.thinking } } : {}),
          // If the model's safety check declines a request, Anthropic re-runs it
          // on a fallback model inside the same call. Haiku has no such fallback.
          ...(model.includes("haiku")
            ? {}
            : {
                betas: ["server-side-fallback-2026-07-01"],
                fallbacks: "default" as const,
              }),
          system: [
            {
              type: "text",
              text: PARSE_SYSTEM_PROMPT,
              // The prompt is identical on every call, so it is cached once it
              // (plus, later, the catalogue slice) is long enough to qualify.
              cache_control: { type: "ephemeral" },
            },
          ],
          messages: [{ role: "user", content: payload }],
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

/** Returns one unmatched line holding the whole transcript. */
export function mockOrderParser(): OrderParser {
  return {
    async parseOrder({ transcript }) {
      return {
        lines: [
          {
            raw_phrase: transcript,
            brand: null,
            item: transcript,
            variant: null,
            pack_size: null,
            quantity: null,
            unit: "piece",
            needs_quantity: true,
            catalogue_item_id: null,
            confidence: 0,
            replaces_line_index: null,
          },
        ],
        clarifications: [],
        removes_line_indexes: [],
      };
    },
  };
}
