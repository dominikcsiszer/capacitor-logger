import { Transport, LogRecord, LogLevel, meetsLevel } from "../types";

export interface HttpTransportOptions {
  url: string;
  headers?: Record<string, string>;
  minLevel?: LogLevel; // default: 'warn'
  timeoutMs?: number; // fetch timeout (abort)
}

export function createHttpTransport(opts: HttpTransportOptions): Transport {
  const min = opts.minLevel ?? "warn";
  return {
    async log(entry: LogRecord) {
      if (!meetsLevel(min, entry.level)) return;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 5000);
      try {
        await fetch(opts.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(opts.headers ?? {}),
          },
          body: JSON.stringify({
            level: entry.level,
            message: entry.message,
            args: entry.args,
            time: entry.time.toISOString(),
            context: entry.context,
          }),
          signal: ctrl.signal,
        });
      } catch {
        /* ignore network errors */
      } finally {
        clearTimeout(t);
      }
    },
  };
}
