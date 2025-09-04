import {
  LoggerInit,
  LogLevel,
  LogRecord,
  Transport,
  meetsLevel,
} from "./types";

export class Logger {
  private _level: LogLevel = "info";
  private _context?: string;
  private _transports: Transport[] = [];

  constructor(init?: LoggerInit) {
    if (init?.level) this._level = init.level;
    if (init?.context) this._context = init.context;
    if (init?.transports) this._transports = [...init.transports];
  }

  setLevel(level: LogLevel) {
    this._level = level;
  }
  setContext(ctx?: string) {
    this._context = ctx;
  }
  addTransport(t: Transport) {
    this._transports.push(t);
  }

  withContext(ctx: string): Logger {
    const child = new Logger({
      level: this._level,
      transports: this._transports,
    });
    child._context = ctx;
    return child;
  }

  trace(msg: unknown, ...args: unknown[]) {
    this._log("trace", msg, args);
  }
  debug(msg: unknown, ...args: unknown[]) {
    this._log("debug", msg, args);
  }
  info(msg: unknown, ...args: unknown[]) {
    this._log("info", msg, args);
  }
  warn(msg: unknown, ...args: unknown[]) {
    this._log("warn", msg, args);
  }
  error(msg: unknown, ...args: unknown[]) {
    this._log("error", msg, args);
  }
  fatal(msg: unknown, ...args: unknown[]) {
    this._log("fatal", msg, args);
  }

  private _log(level: LogLevel, message: unknown, args: unknown[]) {
    if (!meetsLevel(this._level, level)) return;
    const entry: LogRecord = {
      level,
      message,
      args,
      time: new Date(),
      context: this._context,
    };
    for (const t of this._transports) {
      try {
        void t.log(entry);
      } catch {
        /* swallow transport errors */
      }
    }
  }
}
