export type LogLevel =
  | "trace"
  | "debug"
  | "info"
  | "warn"
  | "error"
  | "fatal"
  | "off";
export const LOG_LEVELS: LogLevel[] = [
  "trace",
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
  "off",
];
export function meetsLevel(min: LogLevel, candidate: LogLevel): boolean {
  const a = LOG_LEVELS.indexOf(min);
  const b = LOG_LEVELS.indexOf(candidate);
  return a <= b && candidate !== "off";
}

export interface LogRecord {
  level: LogLevel;
  message: unknown;
  args: unknown[];
  time: Date;
  context?: string;
  tags?: string[];
}

export interface Transport {
  log(entry: LogRecord): void | Promise<void>;
}

export interface LoggerInit {
  level?: LogLevel; // default: 'info'
  context?: string; // optional fixed context
  transports?: Transport[]; // list of transports
}
