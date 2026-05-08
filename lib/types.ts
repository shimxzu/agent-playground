export type ToolName =
  | "calculator"
  | "get_current_time"
  | "fetch_url"
  | "get_weather"
  | "web_search";

export interface ToolCall {
  id: string;
  name: ToolName | string;
  input: Record<string, unknown>;
  result?: unknown;
  error?: string;
  status: "pending" | "running" | "done" | "error";
  durationMs?: number;
}

export type MessageRole = "user" | "assistant";

export interface ChatBlock {
  type: "text" | "tool";
  text?: string;
  tool?: ToolCall;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  blocks: ChatBlock[];
}

export type StreamEvent =
  | { type: "text_delta"; delta: string }
  | { type: "text_done" }
  | { type: "tool_start"; id: string; name: string }
  | { type: "tool_input"; id: string; input: Record<string, unknown> }
  | {
      type: "tool_result";
      id: string;
      result: unknown;
      error?: string;
      durationMs: number;
    }
  | { type: "turn_done" }
  | { type: "error"; message: string };
