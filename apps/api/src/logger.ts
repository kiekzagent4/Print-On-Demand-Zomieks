/**
 * Structured logger for consistent, machine-parseable log output.
 * All log entries are JSON-encoded for easy ingestion by log aggregators.
 */

type LogLevel = "info" | "warn" | "error";

export function log(
  level: LogLevel,
  module: string,
  message: string,
  data?: Record<string, unknown>,
): void {
  const entry = { ts: new Date().toISOString(), level, module, message, ...data };
  if (level === "error") {
    console.error(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }
}
