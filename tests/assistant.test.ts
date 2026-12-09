import { describe, expect, it, vi } from "vitest";
import { ASSISTANT_MODEL, ASSISTANT_SYSTEM_PROMPT, ACTION_KINDS, understoodSchema, type Understood } from "@/domain/assistant";
import type { ParseClient } from "@/lib/adapters/parseOrder";
import { claudeUnderstander, type UnderstandInput } from "@/lib/adapters/understand";
import { ALL_SENTENCES, listSaid, reminderSaid, rupeesSaid, say } from "@/lib/assistant/say";

const understood: Understood = {
  language: "hi",
  actions: [
    {
      kind: "day_accounts",
      words: "Dukaan band kar raha hoon, hisaab batao",
      items: [],
      agency_number: null,
      option_number: null,
      amount: null,
      method: null,
      day: null,
      reason: null,
    },
  ],
  question: null,
};
const input: UnderstandInput = {
  transcript: "Dukaan band kar raha hoon, hisaab batao",
  screen: "order",
  today: "2026-12-09",
  recent: ["app: भेज दूं?"],
  asked: { question: "Maggi किससे?", options: ["Sharma Traders", "Gupta Agency"] },
  waiting_for_yes: null,
  bill: null,
  agencies: ["Sharma Traders", "Gupta Agency"],
  stock: [{ label: "Tata Salt 1 kg", unit: "packet" }],
};

function fake(result: unknown) {
  const parse = vi.fn(async () => result);
  return { client: { beta: { messages: { parse } } } as unknown as ParseClient, parse };
}

describe("claudeUnderstander", () => {
  it("sends the words with what they are said about, and returns the meaning", async () => {
    const { client, parse } = fake({ stop_reason: "end_turn", parsed_output: understood });
    expect(await claudeUnderstander({ apiKey: "k", client }).understand(input)).toEqual(understood);
    const request = parse.mock.calls[0][0 as never] as unknown as {
      model: string;
      messages: { content: { text: string }[] }[];
    };
    expect(request.model).toBe(ASSISTANT_MODEL);
    const [shop, said] = request.messages[0].content.map((part) => JSON.parse(part.text));
    expect(shop).toEqual({ agencies: ["1. Sharma Traders", "2. Gupta Agency"], stock: ["1. Tata Salt 1 kg (packet)"] });
    expect(said).toMatchObject({
      transcript: input.transcript,
      screen: "order",
      asked: { options: ["1. Sharma Traders", "2. Gupta Agency"] },
    });
  });

  it.each([
    [{ stop_reason: "refusal" }, "refused"],
    [{ stop_reason: "max_tokens" }, "truncated"],
    [{ stop_reason: "end_turn", parsed_output: null }, "vendor"],
  ])("fails on %j", async (result, code) => {
    await expect(claudeUnderstander({ apiKey: "k", client: fake(result).client }).understand(input)).rejects.toMatchObject({ code });
  });

  it("explains every action to the model", () => {
    for (const kind of ACTION_KINDS) expect(ASSISTANT_SYSTEM_PROMPT, kind).toMatch(new RegExp(`\\b${kind}\\b`));
    expect(understoodSchema.safeParse(understood).success).toBe(true);
  });
});

describe("what the helpers say", () => {
  it("has the same numbers to fill in every language", () => {
    const names = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort().join();
    for (const [key, { hi, gu, en }] of Object.entries(ALL_SENTENCES)) {
      expect(names(gu), key).toBe(names(en));
      expect(names(hi), key).toBe(names(en));
    }
  });

  it("fills in amounts and lists", () => {
    expect(say("hi", "total", { amount: rupeesSaid("hi", 118) })).toBe("कुल 118 रुपये।");
    expect(listSaid("en", ["Sugar", "Salt", "Tea"])).toBe("Sugar, Salt and Tea");
    expect(listSaid("gu", ["ખાંડ"])).toBe("ખાંડ");
  });

  it("says a reminder with its day", () => {
    const late = { type: "late", keys: ["late:o1:2026-12-07"], values: { agency: "Gupta Agency", day: "2026-12-07" } };
    expect(reminderSaid("en", late, "2026-12-09")).toBe("Your Gupta Agency order is late. It was expected on 7 December.");
  });
});
