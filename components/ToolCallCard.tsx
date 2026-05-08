"use client";

import { useState } from "react";
import {
  Calculator,
  Clock,
  Globe,
  CloudSun,
  Search,
  Wrench,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Loader2,
} from "lucide-react";
import type { ToolCall } from "@/lib/types";

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  calculator: Calculator,
  get_current_time: Clock,
  fetch_url: Globe,
  get_weather: CloudSun,
  web_search: Search,
};

const FRIENDLY_NAMES: Record<string, string> = {
  calculator: "Calculator",
  get_current_time: "Current Time",
  fetch_url: "Fetch URL",
  get_weather: "Weather",
  web_search: "Web Search",
};

export function ToolCallCard({ tool }: { tool: ToolCall }) {
  const [open, setOpen] = useState(false);
  const Icon = ICONS[tool.name] || Wrench;
  const friendly = FRIENDLY_NAMES[tool.name] || tool.name;

  const summary = renderSummary(tool);

  return (
    <div className="my-2 rounded-lg border border-border-subtle bg-bg-card overflow-hidden animate-slide-up">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-bg-hover transition-colors text-left"
      >
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-bg-panel border border-border-subtle">
          <Icon className="h-3.5 w-3.5 text-zinc-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium text-zinc-200">{friendly}</span>
            <StatusBadge status={tool.status} durationMs={tool.durationMs} />
          </div>
          {summary && (
            <div className="text-xs text-zinc-500 truncate mt-0.5">
              {summary}
            </div>
          )}
        </div>
        {open ? (
          <ChevronDown className="h-4 w-4 text-zinc-500 shrink-0" />
        ) : (
          <ChevronRight className="h-4 w-4 text-zinc-500 shrink-0" />
        )}
      </button>

      {open && (
        <div className="border-t border-border-subtle px-3 py-3 space-y-3 bg-bg-panel/50">
          <Section label="Input">
            <pre className="text-xs text-zinc-300 bg-bg-base/60 border border-border-subtle rounded-md p-2.5 overflow-x-auto">
              {JSON.stringify(tool.input, null, 2)}
            </pre>
          </Section>
          {tool.status === "done" && (
            <Section label="Result">
              <pre className="text-xs text-zinc-300 bg-bg-base/60 border border-border-subtle rounded-md p-2.5 overflow-x-auto max-h-72 overflow-y-auto">
                {formatResult(tool.result)}
              </pre>
            </Section>
          )}
          {tool.status === "error" && tool.error && (
            <Section label="Error">
              <pre className="text-xs text-red-300 bg-red-950/30 border border-red-900/40 rounded-md p-2.5 overflow-x-auto">
                {tool.error}
              </pre>
            </Section>
          )}
        </div>
      )}
    </div>
  );
}

function Section({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-zinc-500 mb-1 font-semibold">
        {label}
      </div>
      {children}
    </div>
  );
}

function StatusBadge({
  status,
  durationMs,
}: {
  status: ToolCall["status"];
  durationMs?: number;
}) {
  if (status === "running" || status === "pending") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
        <Loader2 className="h-3 w-3 animate-spin" />
        running
      </span>
    );
  }
  if (status === "done") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-500/80">
        <CheckCircle2 className="h-3 w-3" />
        {durationMs != null ? `${durationMs}ms` : "done"}
      </span>
    );
  }
  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] text-red-400">
        <XCircle className="h-3 w-3" />
        error
      </span>
    );
  }
  return null;
}

function renderSummary(tool: ToolCall): string {
  const i = tool.input || {};
  switch (tool.name) {
    case "calculator":
      return String(i.expression ?? "");
    case "get_current_time":
      return String(i.timezone ?? "UTC");
    case "fetch_url":
      return String(i.url ?? "");
    case "get_weather":
      return String(i.location ?? "");
    case "web_search":
      return String(i.query ?? "");
    default:
      return "";
  }
}

function formatResult(result: unknown): string {
  if (result == null) return "null";
  if (typeof result === "string") return result;
  try {
    return JSON.stringify(result, null, 2);
  } catch {
    return String(result);
  }
}
