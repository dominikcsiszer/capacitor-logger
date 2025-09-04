import { LogRecord } from "./types";

export function toLine(entry: LogRecord): string {
  // etc. 2025-09-04T10:15:30.000Z INFO [Home] msg {"a":1}
  const ts = entry.time.toISOString();
  const ctx = entry.context ? `[${entry.context}]` : "";
  const msg =
    typeof entry.message === "string" ? entry.message : safeJson(entry.message);
  const rest = entry.args?.length
    ? " " + entry.args.map(safeJson).join(" ")
    : "";
  return `${ts} ${entry.level.toUpperCase()} ${ctx} ${msg}${rest}`.trim();
}

export function safeJson(v: unknown): string {
  try {
    return typeof v === "string" ? v : JSON.stringify(v);
  } catch {
    return String(v);
  }
}
