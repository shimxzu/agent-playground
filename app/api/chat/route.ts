import Anthropic from "@anthropic-ai/sdk";
import { NextRequest } from "next/server";
import { runTool, tools } from "@/lib/tools";
import type { StreamEvent } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-5";
const MAX_AGENT_STEPS = 8;

const SYSTEM_PROMPT = `You are an agent embedded in a web playground. You have access to tools that let you do real work: math, current time, weather, fetching URLs, and web search.

Guidelines:
- Use tools whenever the user's question requires current information, computation, or external data. Don't guess.
- Prefer multiple small tool calls over one giant one. You can call multiple tools in parallel in a single turn.
- After getting tool results, summarize findings clearly. Cite URLs when you use web_search or fetch_url.
- Use Markdown formatting (lists, code blocks, bold) when it helps readability.
- Be concise and direct. Match the user's language (Indonesian or English).`;

interface IncomingMessage {
  role: "user" | "assistant";
  content: string;
}

export async function POST(req: NextRequest) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "Missing ANTHROPIC_API_KEY in environment" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  let body: { messages: IncomingMessage[] };
  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  if (!body?.messages || !Array.isArray(body.messages)) {
    return new Response(
      JSON.stringify({ error: "messages[] required" }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const baseURL = process.env.ANTHROPIC_BASE_URL || undefined;
  const client = new Anthropic({ apiKey, baseURL });

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: StreamEvent) => {
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
        );
      };

      const messages: Anthropic.MessageParam[] = body.messages.map((m) => ({
        role: m.role,
        content: m.content as Anthropic.MessageParam["content"],
      }));

      try {
        for (let step = 0; step < MAX_AGENT_STEPS; step++) {
          const finalMessage = await client.messages.create({
            model: MODEL,
            system: SYSTEM_PROMPT,
            max_tokens: 4096,
            tools,
            messages,
          });

          for (const block of finalMessage.content) {
            if (block.type === "text" && block.text) {
              send({ type: "text_delta", delta: block.text });
            }
          }

          messages.push({ role: "assistant", content: finalMessage.content });
          send({ type: "text_done" });

          const toolUses = finalMessage.content.filter(
            (b): b is Anthropic.ToolUseBlock => b.type === "tool_use"
          );

          if (toolUses.length === 0) {
            send({ type: "turn_done" });
            controller.close();
            return;
          }

          for (const tu of toolUses) {
            send({ type: "tool_start", id: tu.id, name: tu.name });
            send({
              type: "tool_input",
              id: tu.id,
              input: (tu.input ?? {}) as Record<string, unknown>,
            });
          }

          const toolResults = await Promise.all(
            toolUses.map(async (tu) => {
              const startedAt = Date.now();
              try {
                const result = await runTool(
                  tu.name,
                  (tu.input ?? {}) as Record<string, unknown>
                );
                const durationMs = Date.now() - startedAt;
                send({
                  type: "tool_result",
                  id: tu.id,
                  result,
                  durationMs,
                });
                return { tu, result, error: null as string | null };
              } catch (err) {
                const durationMs = Date.now() - startedAt;
                const message =
                  err instanceof Error ? err.message : String(err);
                send({
                  type: "tool_result",
                  id: tu.id,
                  result: null,
                  error: message,
                  durationMs,
                });
                return { tu, result: null, error: message };
              }
            })
          );

          const toolResultBlocks: Anthropic.ToolResultBlockParam[] =
            toolResults.map(({ tu, result, error }) => ({
              type: "tool_result",
              tool_use_id: tu.id,
              content: error
                ? `Error: ${error}`
                : JSON.stringify(result, null, 2),
              is_error: error ? true : undefined,
            }));

          messages.push({ role: "user", content: toolResultBlocks });
        }

        send({
          type: "error",
          message: `Reached maximum agent steps (${MAX_AGENT_STEPS}).`,
        });
        controller.close();
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        send({ type: "error", message });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
