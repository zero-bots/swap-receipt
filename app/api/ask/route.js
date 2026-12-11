import Anthropic from "@anthropic-ai/sdk";
import { facts, grounded, MODEL } from "../../../lib/ask.js";
import { limiter, ipOf } from "../../../lib/limit.js";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
// ~$0.0015 per question on Haiku, so 300/day stays near the $0.5 daily budget.
const allow = limiter({ perHour: 10, perDay: 30, daily: Number(process.env.ASK_DAILY_MAX || 300) });
const client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
const SYSTEM = `You are Swap Receipt. Answer the user's question about their Solana swap costs using only the FACTS given.
- Copy numbers exactly from fact values and put the fact id right after each, like "you paid $1.20 in fees [F5]". Never compute or estimate a number.
- If the facts do not answer the question, say so in one sentence and name what was not measured.
- 1 to 4 short sentences. Practical tips are fine (slippage, priority fee, MEV protection). No price predictions, no advice to buy or sell tokens. Answer in the language of the question.`;

export async function POST(req) {
  const body = await req.json().catch(() => ({}));
  const ask = String(body.question || "").trim().slice(0, 300);
  if (!ask) return Response.json({ error: "Ask a question." }, { status: 400 });
  if (JSON.stringify(body.receipt || "").length > 20000) return Response.json({ error: "Receipt too large." }, { status: 413 });
  if (!client) return Response.json({ error: "AI is not set up on this server." }, { status: 503 });
  if (allow(ipOf(req))) return Response.json({ error: "Question limit reached. Try again later." }, { status: 429 });
  const F = facts(body.receipt);
  const messages = [{ role: "user", content: `FACTS:\n${F.map((f) => `${f.id} | ${f.label} | ${f.value}`).join("\n")}\n\nQUESTION: ${ask}` }];
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await client.messages.create({ model: MODEL, max_tokens: 300, thinking: { type: "disabled" }, output_config: { effort: "low" }, system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }], messages }, { timeout: 20000, maxRetries: 1 });
      const answer = res.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
      const check = grounded(answer, F);
      if (check.ok && answer) return Response.json({ answer, facts: F, by: MODEL });
      messages.push({ role: "assistant", content: answer || "(empty)" }, { role: "user", content: `Rewrite. Problems: ${check.problems.slice(0, 6).join("; ")}. Only copy numbers from fact values, each with its [F#].` });
    } catch { break; }
  }
  return Response.json({ answer: "I could not answer that from this receipt without guessing. The numbers above are all measured; check the Swaps tab.", facts: F, by: "fallback" });
}
