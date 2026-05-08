import { evaluate } from "mathjs";
import * as cheerio from "cheerio";
import type Anthropic from "@anthropic-ai/sdk";

export const tools: Anthropic.Tool[] = [
  {
    name: "calculator",
    description:
      "Evaluate a mathematical expression. Supports arithmetic, trig, exponentials, units, etc. Use this for any math (don't compute in your head).",
    input_schema: {
      type: "object",
      properties: {
        expression: {
          type: "string",
          description:
            'A math expression, e.g. "2 + 2", "sin(pi/4)", "sqrt(144)", "(15% of 320) + 8".',
        },
      },
      required: ["expression"],
    },
  },
  {
    name: "get_current_time",
    description:
      "Get the current date and time. Optionally specify an IANA timezone (e.g. 'Asia/Jakarta', 'America/New_York', 'UTC'). Defaults to UTC.",
    input_schema: {
      type: "object",
      properties: {
        timezone: {
          type: "string",
          description:
            "IANA timezone name. Examples: 'Asia/Jakarta', 'America/New_York', 'Europe/London', 'UTC'.",
        },
      },
      required: [],
    },
  },
  {
    name: "fetch_url",
    description:
      "Fetch the contents of a public URL and return the extracted text. Useful for reading articles, docs, or pages the user references. Returns first ~6000 chars of clean text.",
    input_schema: {
      type: "object",
      properties: {
        url: {
          type: "string",
          description: "Full URL including protocol, e.g. 'https://example.com/article'.",
        },
      },
      required: ["url"],
    },
  },
  {
    name: "get_weather",
    description:
      "Get the current weather for a location by name. Uses Open-Meteo geocoding + forecast (no API key required). Returns temperature, conditions, wind.",
    input_schema: {
      type: "object",
      properties: {
        location: {
          type: "string",
          description: "City or place name, e.g. 'Jakarta', 'Tokyo', 'New York'.",
        },
      },
      required: ["location"],
    },
  },
  {
    name: "web_search",
    description:
      "Search the public web using DuckDuckGo. Returns a list of result titles, URLs, and snippets. Use this to find current information you don't already know.",
    input_schema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description: "The search query.",
        },
        max_results: {
          type: "number",
          description: "Maximum results to return (default 5, max 10).",
        },
      },
      required: ["query"],
    },
  },
];

export async function runTool(
  name: string,
  input: Record<string, unknown>
): Promise<unknown> {
  switch (name) {
    case "calculator":
      return runCalculator(input);
    case "get_current_time":
      return runGetCurrentTime(input);
    case "fetch_url":
      return runFetchUrl(input);
    case "get_weather":
      return runGetWeather(input);
    case "web_search":
      return runWebSearch(input);
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function runCalculator(input: Record<string, unknown>) {
  const expr = String(input.expression ?? "");
  if (!expr.trim()) throw new Error("expression is required");
  const value = evaluate(expr);
  return { expression: expr, result: formatMathResult(value) };
}

function formatMathResult(v: unknown): string | number {
  if (typeof v === "number") return v;
  if (v && typeof v === "object" && "toString" in v) return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

function runGetCurrentTime(input: Record<string, unknown>) {
  const tz = (input.timezone as string | undefined) || "UTC";
  const now = new Date();
  let formatted: string;
  try {
    formatted = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      dateStyle: "full",
      timeStyle: "long",
    }).format(now);
  } catch {
    throw new Error(`Invalid timezone: ${tz}`);
  }
  return {
    iso: now.toISOString(),
    timezone: tz,
    formatted,
    unix_ms: now.getTime(),
  };
}

async function runFetchUrl(input: Record<string, unknown>) {
  const url = String(input.url ?? "");
  if (!/^https?:\/\//i.test(url)) {
    throw new Error("url must start with http:// or https://");
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; AgentToolsBot/1.0; +https://example.com/bot)",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
      redirect: "follow",
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const html = await res.text();
    const $ = cheerio.load(html);
    $("script, style, noscript, svg, iframe").remove();
    const title = $("title").first().text().trim();
    const text = $("body")
      .text()
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 6000);
    return { url, title, text, length: text.length };
  } finally {
    clearTimeout(timeout);
  }
}

async function runGetWeather(input: Record<string, unknown>) {
  const location = String(input.location ?? "").trim();
  if (!location) throw new Error("location is required");

  const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
  geoUrl.searchParams.set("name", location);
  geoUrl.searchParams.set("count", "1");
  geoUrl.searchParams.set("language", "en");
  const geoRes = await fetch(geoUrl, { headers: { Accept: "application/json" } });
  if (!geoRes.ok) throw new Error(`Geocoding failed: HTTP ${geoRes.status}`);
  const geo = (await geoRes.json()) as {
    results?: Array<{
      name: string;
      latitude: number;
      longitude: number;
      country?: string;
      admin1?: string;
      timezone?: string;
    }>;
  };
  const place = geo.results?.[0];
  if (!place) throw new Error(`Location not found: ${location}`);

  const fxUrl = new URL("https://api.open-meteo.com/v1/forecast");
  fxUrl.searchParams.set("latitude", String(place.latitude));
  fxUrl.searchParams.set("longitude", String(place.longitude));
  fxUrl.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m"
  );
  fxUrl.searchParams.set("timezone", "auto");
  const fxRes = await fetch(fxUrl, { headers: { Accept: "application/json" } });
  if (!fxRes.ok) throw new Error(`Forecast failed: HTTP ${fxRes.status}`);
  const fx = (await fxRes.json()) as {
    current: {
      time: string;
      temperature_2m: number;
      relative_humidity_2m: number;
      apparent_temperature: number;
      is_day: number;
      weather_code: number;
      wind_speed_10m: number;
    };
    current_units: Record<string, string>;
  };

  return {
    location: [place.name, place.admin1, place.country].filter(Boolean).join(", "),
    coordinates: { lat: place.latitude, lon: place.longitude },
    observed_at: fx.current.time,
    temperature_c: fx.current.temperature_2m,
    feels_like_c: fx.current.apparent_temperature,
    humidity_pct: fx.current.relative_humidity_2m,
    wind_kmh: fx.current.wind_speed_10m,
    is_day: fx.current.is_day === 1,
    condition: weatherCodeToText(fx.current.weather_code),
  };
}

function weatherCodeToText(code: number): string {
  const m: Record<number, string> = {
    0: "Clear sky",
    1: "Mainly clear",
    2: "Partly cloudy",
    3: "Overcast",
    45: "Fog",
    48: "Depositing rime fog",
    51: "Light drizzle",
    53: "Moderate drizzle",
    55: "Dense drizzle",
    61: "Slight rain",
    63: "Moderate rain",
    65: "Heavy rain",
    71: "Slight snow",
    73: "Moderate snow",
    75: "Heavy snow",
    80: "Rain showers",
    81: "Moderate rain showers",
    82: "Violent rain showers",
    95: "Thunderstorm",
    96: "Thunderstorm with slight hail",
    99: "Thunderstorm with heavy hail",
  };
  return m[code] ?? `Unknown (code ${code})`;
}

async function runWebSearch(input: Record<string, unknown>) {
  const query = String(input.query ?? "").trim();
  if (!query) throw new Error("query is required");
  const max = Math.max(1, Math.min(10, Number(input.max_results ?? 5)));

  const url = new URL("https://html.duckduckgo.com/html/");
  url.searchParams.set("q", query);

  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
      Accept: "text/html",
    },
  });
  if (!res.ok) throw new Error(`Search failed: HTTP ${res.status}`);
  const html = await res.text();
  const $ = cheerio.load(html);

  const results: Array<{ title: string; url: string; snippet: string }> = [];
  $("div.result").each((_, el) => {
    if (results.length >= max) return;
    const a = $(el).find("a.result__a").first();
    const title = a.text().trim();
    let href = a.attr("href") || "";
    try {
      const u = new URL(href, "https://duckduckgo.com");
      const target = u.searchParams.get("uddg");
      if (target) href = decodeURIComponent(target);
    } catch {
      /* keep as-is */
    }
    const snippet = $(el).find(".result__snippet").text().trim();
    if (title && href) results.push({ title, url: href, snippet });
  });

  return { query, count: results.length, results };
}
