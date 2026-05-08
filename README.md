# Agent Playground

Next.js 14 app dengan Claude-powered agent yang bisa pake **tools beneran**: web search, weather, URL fetching, math, current time.

Agent loop-nya: Claude pilih tool yang mau dipake, server eksekusi parallel, hasilnya balik ke Claude, ulang sampe selesai. Semua streaming ke UI real-time.

## Features

- **5 tools, ga butuh API key tambahan:**
  - `web_search` - DuckDuckGo HTML scrape
  - `get_weather` - Open-Meteo (gratis, geocoding + forecast)
  - `fetch_url` - Fetch + readable text extraction pake cheerio
  - `calculator` - `mathjs` buat safe math eval
  - `get_current_time` - IANA timezone apa aja
- **Streaming UI** - Token-by-token text + tool call cards live
- **Parallel tool execution** - Multiple tools jalan bareng kalo Claude minta
- **Multi-step agent loop** - Sampe 8 step per turn
- **Stop button** - Bisa abort request yang lagi jalan
- **Dark UI** - Tailwind, lucide icons, no shadcn dependency

## Setup

```bash
npm install
cp .env.example .env.local
# isi ANTHROPIC_API_KEY
npm run dev
```

Buka http://localhost:3000.

## Configuration

| Env | Default | Description |
|-----|---------|-------------|
| `ANTHROPIC_API_KEY` | _(required)_ | Get one at https://console.anthropic.com |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-5` | Any Claude model that supports tool use |

## How it works

```
user message
    |
    v
+------------------------------+
|  /api/chat (agent loop)      |
|                              |
|  loop step <= 8:             |
|   1. Stream Claude response  |
|   2. If tool_use blocks ->   |
|        run tools in parallel |
|        feed results back     |
|   3. Else -> done            |
+------------------------------+
    | SSE stream
    v
client renders text + tool cards
```

Streaming protocol pake Server-Sent Events dengan event types: `text_delta`, `text_done`, `tool_start`, `tool_input`, `tool_result`, `turn_done`, `error`. See `lib/types.ts`.

## Adding new tools

1. Define schema di `lib/tools.ts` array `tools` (Anthropic tool format).
2. Tambah handler function dan wire ke `runTool()`.
3. Optional: tambah icon di `components/ToolCallCard.tsx`.

Selesai - ga perlu ubah yang lain. Claude akan lihat tool baru di call berikutnya.

## Try these prompts

- "Cari kabar AI terbaru hari ini, kasih ringkasan singkat"
- "Bandingin cuaca Jakarta vs Bandung sekarang"
- "Hitung berapa cicilan KPR 800jt, tenor 20 tahun, bunga 8.5% per tahun"
- "Sekarang jam berapa di Tokyo, London, sama LA?"
- "Buka https://news.ycombinator.com dan kasih top 5 headline"

## Project structure

```
app/
  api/chat/route.ts    Agent loop + SSE streaming
  page.tsx             Mounts <Chat />
  layout.tsx
  globals.css
components/
  Chat.tsx             Top-level chat shell, SSE parser, state
  Message.tsx          Per-message renderer
  ToolCallCard.tsx     Expandable tool call UI
  MarkdownContent.tsx
lib/
  tools.ts             Tool schemas + handlers
  types.ts             Shared types
```
