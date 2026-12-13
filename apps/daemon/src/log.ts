type LogLevel = "debug" | "info" | "warn" | "error";
type Fields = Record<string, unknown>;

export interface Logger {
  debug(message: string, fields?: Fields): void;
  info(message: string, fields?: Fields): void;
  warn(message: string, fields?: Fields): void;
  error(message: string, fields?: Fields): void;
  child(bindings: Fields): Logger;
}

export type LogSink = (line: string) => void;

const errorFields = (value: unknown): unknown =>
  value instanceof Error ? { name: value.name, message: value.message, stack: value.stack } : value;

/** One JSON object per line, so logs can be bundled and searched for Report a problem. */
export function createLogger(sink: LogSink, bindings: Fields = {}): Logger {
  const write = (level: LogLevel, message: string, fields: Fields = {}) => {
    const entries = Object.entries(fields).map(([key, value]) => [key, errorFields(value)]);
    sink(
      JSON.stringify({
        time: new Date().toISOString(),
        level,
        message,
        ...bindings,
        ...Object.fromEntries(entries),
      }),
    );
  };
  return {
    debug: (message, fields) => write("debug", message, fields),
    info: (message, fields) => write("info", message, fields),
    warn: (message, fields) => write("warn", message, fields),
    error: (message, fields) => write("error", message, fields),
    child: (more) => createLogger(sink, { ...bindings, ...more }),
  };
}

export const stderrSink: LogSink = (line) => {
  process.stderr.write(`${line}\n`);
};
