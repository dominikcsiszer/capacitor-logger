import { Transport, LogRecord, LogLevel, meetsLevel } from "../types";
import { toLine } from "../format";

export interface ConsoleTransportOptions {
  minLevel?: LogLevel;
}

export function createConsoleTransport(
  opts: ConsoleTransportOptions = {}
): Transport {
  const min = opts.minLevel ?? "debug"; // kérés szerint debug-tól logoljon konzolra
  return {
    log(entry: LogRecord) {
      if (!meetsLevel(min, entry.level)) return;
      const line = toLine(entry);
      switch (entry.level) {
        case "trace":
        case "debug":
          console.debug(line);
          break;
        case "info":
          console.info(line);
          break;
        case "warn":
          console.warn(line);
          break;
        case "error":
        case "fatal":
          console.error(line);
          break;
        default:
          console.log(line);
      }
    },
  };
}
