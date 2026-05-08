"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, Sparkles, Square, AlertCircle, Bot } from "lucide-react";
import type {
  ChatBlock,
  ChatMessage,
  StreamEvent,
  ToolCall,
} from "@/lib/types";
import { MessageView } from "./Message";

interface ApiHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

const SUGGESTIONS = [
  "Cuaca di Jakarta sekarang gimana?",
  "Hitung compound interest 10jt selama 5 tahun, bunga 7% per tahun",
  "Cari kabar AI terbaru hari ini, kasih ringkasan",
  "Sekarang jam berapa di Tokyo dan New York?",
];

function uid() {
  return Math.random().toString(36).slice(2, 10);
}

export function Chat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
  }, [input]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPending(false);
  }, []);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || pending) return;
      setError(null);

      const userMsg: ChatMessage = {
        id: uid(),
        role: "user",
        blocks: [{ type: "text", text: trimmed }],
      };
      const assistantMsg: ChatMessage = {
        id: uid(),
        role: "assistant",
        blocks: [],
      };

      const priorHistory: ApiHistoryMessage[] = messages
        .map((m) => ({
          role: m.role,
          content: m.blocks
            .filter((b) => b.type === "text")
            .map((b) => b.text || "")
            .join("\n")
            .trim(),
        }))
        .filter((m) => m.content.length > 0);
      const apiMessages: ApiHistoryMessage[] = [
        ...priorHistory,
        { role: "user", content: trimmed },
      ];

      setMessages((prev) => [...prev, userMsg, assistantMsg]);
      setInput("");
      setPending(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: apiMessages }),
          signal: controller.signal,
        });

        if (!res.ok || !res.body) {
          const errBody = await res
            .json()
            .catch(() => ({ error: `HTTP ${res.status}` }));
          throw new Error(errBody.error || `HTTP ${res.status}`);
        }

        await readSse(res.body, (event) => {
          applyEvent(assistantMsg.id, event, setMessages);
          if (event.type === "error") {
            setError(event.message);
          }
        });
      } catch (err) {
        if ((err as Error).name === "AbortError") {
          // user stopped
        } else {
          const msg = err instanceof Error ? err.message : String(err);
          setError(msg);
        }
      } finally {
        abortRef.current = null;
        setPending(false);
      }
    },
    [messages, pending]
  );

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  };

  return (
    <div className="flex h-screen flex-col bg-bg-base">
      <header className="border-b border-border-subtle bg-bg-panel/50 backdrop-blur">
        <div className="mx-auto max-w-3xl px-4 py-3 flex items-center gap-3">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 border border-accent/30">
            <Sparkles className="h-4 w-4 text-accent" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-sm font-semibold text-zinc-100">
              Agent Playground
            </h1>
            <p className="text-xs text-zinc-500">
              Claude + tools (search, weather, math, time, fetch)
            </p>
          </div>
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                stop();
                setMessages([]);
                setError(null);
              }}
              className="text-xs text-zinc-500 hover:text-zinc-300 px-2 py-1 rounded-md hover:bg-bg-hover transition"
            >
              Clear
            </button>
          )}
        </div>
      </header>

      <div ref={scrollRef} className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl">
          {messages.length === 0 && <Welcome onPick={send} />}
          {messages.map((m) => (
            <MessageView key={m.id} message={m} />
          ))}
          {pending &&
            messages.length > 0 &&
            messages[messages.length - 1].role === "assistant" &&
            messages[messages.length - 1].blocks.length === 0 && (
              <ThinkingIndicator />
            )}
        </div>
      </div>

      {error && (
        <div className="mx-auto w-full max-w-3xl px-4">
          <div className="mb-2 flex items-start gap-2 rounded-lg border border-red-900/40 bg-red-950/30 px-3 py-2 text-sm text-red-300">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="flex-1">{error}</div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="text-red-400 hover:text-red-200 text-xs"
            >
              dismiss
            </button>
          </div>
        </div>
      )}

      <div className="border-t border-border-subtle bg-bg-panel/50 backdrop-blur">
        <div className="mx-auto max-w-3xl px-4 py-3">
          <div className="flex items-end gap-2 rounded-xl border border-border-subtle bg-bg-card focus-within:border-border-strong transition-colors">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              placeholder={
                pending ? "Agent sedang ngerjain..." : "Ketik pesan..."
              }
              disabled={pending}
              className="flex-1 resize-none bg-transparent px-3.5 py-3 text-sm text-zinc-100 placeholder:text-zinc-600 outline-none disabled:opacity-60"
            />
            <div className="p-2">
              {pending ? (
                <button
                  type="button"
                  onClick={stop}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-700 hover:bg-zinc-600 text-zinc-100 transition"
                  aria-label="Stop"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => send(input)}
                  disabled={!input.trim()}
                  className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-white hover:bg-orange-600 disabled:opacity-40 disabled:cursor-not-allowed transition"
                  aria-label="Send"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
          <div className="mt-2 text-[11px] text-zinc-600 text-center">
            Enter to send, Shift+Enter for newline
          </div>
        </div>
      </div>
    </div>
  );
}

function Welcome({ onPick }: { onPick: (text: string) => void }) {
  return (
    <div className="px-4 py-12 animate-fade-in">
      <div className="text-center mb-8">
        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/15 border border-accent/30 mb-4">
          <Sparkles className="h-6 w-6 text-accent" />
        </div>
        <h2 className="text-xl font-semibold text-zinc-100 mb-1">
          Tanya apa aja
        </h2>
        <p className="text-sm text-zinc-500">
          Agent bisa cari info real-time, hitung, cek cuaca, ambil isi web.
        </p>
      </div>
      <div className="grid sm:grid-cols-2 gap-2">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onPick(s)}
            className="text-left text-sm text-zinc-300 px-3.5 py-3 rounded-xl border border-border-subtle bg-bg-card hover:bg-bg-hover hover:border-border-strong transition-colors"
          >
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}

function ThinkingIndicator() {
  return (
    <div className="flex gap-3 px-4 py-5">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border bg-accent/10 border-accent/30 text-accent">
        <Bot className="h-4 w-4" />
      </div>
      <div className="flex-1 pt-2">
        <div className="dot-typing">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
}

async function readSse(
  body: ReadableStream<Uint8Array>,
  onEvent: (e: StreamEvent) => void
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let idx;
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      const line = raw.split("\n").find((l) => l.startsWith("data: "));
      if (!line) continue;
      const json = line.slice("data: ".length);
      try {
        const event = JSON.parse(json) as StreamEvent;
        onEvent(event);
      } catch {
        // skip malformed
      }
    }
  }
}

function applyEvent(
  assistantId: string,
  event: StreamEvent,
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>
) {
  setMessages((prev) =>
    prev.map((m) => (m.id === assistantId ? reduceMessage(m, event) : m))
  );
}

function reduceMessage(msg: ChatMessage, event: StreamEvent): ChatMessage {
  switch (event.type) {
    case "text_delta": {
      const blocks = [...msg.blocks];
      const last = blocks[blocks.length - 1];
      if (last?.type === "text") {
        blocks[blocks.length - 1] = {
          ...last,
          text: (last.text || "") + event.delta,
        };
      } else {
        blocks.push({ type: "text", text: event.delta });
      }
      return { ...msg, blocks };
    }
    case "text_done":
      return msg;
    case "tool_start": {
      const tool: ToolCall = {
        id: event.id,
        name: event.name,
        input: {},
        status: "running",
      };
      const newBlock: ChatBlock = { type: "tool", tool };
      return { ...msg, blocks: [...msg.blocks, newBlock] };
    }
    case "tool_input": {
      return updateTool(msg, event.id, (t) => ({ ...t, input: event.input }));
    }
    case "tool_result": {
      return updateTool(msg, event.id, (t) => ({
        ...t,
        status: event.error ? "error" : "done",
        result: event.result,
        error: event.error,
        durationMs: event.durationMs,
      }));
    }
    case "turn_done":
    case "error":
      return msg;
    default:
      return msg;
  }
}

function updateTool(
  msg: ChatMessage,
  toolId: string,
  fn: (t: ToolCall) => ToolCall
): ChatMessage {
  return {
    ...msg,
    blocks: msg.blocks.map((b) => {
      if (b.type === "tool" && b.tool && b.tool.id === toolId) {
        return { ...b, tool: fn(b.tool) };
      }
      return b;
    }),
  };
}
