"use client";

import { Bot, User } from "lucide-react";
import type { ChatMessage } from "@/lib/types";
import { MarkdownContent } from "./MarkdownContent";
import { ToolCallCard } from "./ToolCallCard";

export function MessageView({ message }: { message: ChatMessage }) {
  const isUser = message.role === "user";

  return (
    <div className="flex gap-3 px-4 py-5 animate-fade-in">
      <div
        className={
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-md border " +
          (isUser
            ? "bg-bg-card border-border-subtle text-zinc-300"
            : "bg-accent/10 border-accent/30 text-accent")
        }
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>
      <div className="flex-1 min-w-0 pt-1">
        <div className="text-xs font-medium text-zinc-500 mb-1.5">
          {isUser ? "You" : "Agent"}
        </div>
        <div className="space-y-2 text-zinc-100">
          {message.blocks.map((block, idx) => {
            if (block.type === "text") {
              if (!block.text) return null;
              return <MarkdownContent key={idx} text={block.text} />;
            }
            if (block.type === "tool" && block.tool) {
              return <ToolCallCard key={block.tool.id} tool={block.tool} />;
            }
            return null;
          })}
        </div>
      </div>
    </div>
  );
}
